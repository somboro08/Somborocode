import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { applicationUrl } from "@/lib/notification-email-utils";
import { z } from "zod";

const inviteInput = z.object({ clientId: z.string().min(1).max(64) });
const acceptInput = z.object({ token: z.string().min(43).max(43).regex(/^[A-Za-z0-9_-]+$/) });

async function staffSql(userId: string) {
  const { requireStaff } = await import("@/lib/auth/require-staff.server");
  await requireStaff(userId);
  const { getSql } = await import("@/lib/db");
  return getSql();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

/** Create and deliver a seven-day invitation for an unlinked client. */
export const inviteClient = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(inviteInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const clients = await sql<{ id: string; display_name: string; email: string; user_id: string | null }>`
      select id, display_name, email, user_id
      from client_accounts where id = ${data.clientId} limit 1
    `;
    const client = clients[0];
    if (!client) throw new Error("Client introuvable.");
    if (client.user_id) throw new Error("Ce client possède déjà un compte associé.");

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();
    const appUrl = applicationUrl(process.env.APP_URL?.trim());
    if (!apiKey || !from || !appUrl) {
      throw new Error("L'envoi d'invitations nécessite RESEND_API_KEY, EMAIL_FROM et APP_URL configurés côté serveur.");
    }

    const { createInvitationToken, hashInvitationToken } = await import("@/lib/client-invitation-utils");
    const token = createInvitationToken();
    const tokenHash = hashInvitationToken(token);
    const invitationId = globalThis.crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await sql`
      update client_invitations
      set status = 'revoked', revoked_at = now()
      where client_id = ${client.id} and status = 'pending'
    `;
    await sql`
      insert into client_invitations
        (id, client_id, invited_email, token_hash, created_by, expires_at)
      values
        (${invitationId}, ${client.id}, ${client.email.toLowerCase()}, ${tokenHash},
         ${context.userId}, ${expiresAt.toISOString()})
    `;

    const invitationUrl = new URL("/invitation-client", appUrl);
    invitationUrl.searchParams.set("token", token);
    const safeName = escapeHtml(client.display_name);
    const safeUrl = escapeHtml(invitationUrl.toString());
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": invitationId,
        },
        body: JSON.stringify({
          from,
          to: [client.email],
          subject: "Votre accès à l'espace client Somboro Code",
          html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f4ef;padding:32px 16px;font-family:Arial,sans-serif;color:#171923"><main style="max-width:560px;margin:auto;background:#fff;padding:32px;border-radius:14px"><p style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#68705c">SOMBORO CODE</p><h1 style="font-size:22px">Bienvenue ${safeName}</h1><p style="line-height:1.7">Votre espace client est prêt. Ouvrez le lien ci-dessous, puis connectez-vous avec le compte dont l'adresse e-mail est ${escapeHtml(client.email)}.</p><p style="margin:28px 0"><a href="${safeUrl}" style="background:#c8f169;color:#111827;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Activer mon accès client</a></p><p style="font-size:13px;color:#777">Ce lien est personnel, utilisable une seule fois et expire dans 7 jours. Si vous n'attendiez pas cette invitation, ignorez cet e-mail.</p></main></body></html>`,
          text: `Bonjour ${client.display_name},\n\nVotre espace client Somboro Code est prêt. Ouvrez ce lien puis connectez-vous avec ${client.email} :\n${invitationUrl}\n\nCe lien est personnel, à usage unique et expire dans 7 jours.`,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new Error(`Resend HTTP ${response.status}: ${detail}`);
      }
    } catch (error) {
      const message = (error instanceof Error ? error.message : "Erreur d'envoi").slice(0, 800);
      await sql`update client_invitations set delivery_error = ${message} where id = ${invitationId}`;
      throw new Error("L'invitation a été préparée mais l'e-mail n'a pas pu être envoyé. Vérifiez Resend puis renvoyez l'invitation.");
    }
    return { ok: true as const, expiresAt: expiresAt.toISOString() };
  });

/** Accept only when the signed-in Better Auth email is verified and matches the invitation. */
export const acceptClientInvitation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(acceptInput)
  .handler(async ({ data, context }) => {
    const { hashInvitationToken, isValidInvitationToken } = await import("@/lib/client-invitation-utils");
    if (!isValidInvitationToken(data.token)) throw new Error("Invitation invalide ou expirée.");
    const sql = await (await import("@/lib/db")).getSql();
    const tokenHash = hashInvitationToken(data.token);
    const rows = await sql<{ client_id: string }>`
      with candidate as (
        select i.id as invitation_id, i.client_id
        from client_invitations i
        inner join client_accounts c on c.id = i.client_id
        inner join "user" u on u.id = ${context.userId}
          and lower(u.email) = lower(i.invited_email)
          and u."emailVerified" = true
        where i.token_hash = ${tokenHash}
          and i.status = 'pending'
          and i.expires_at > now()
          and (c.user_id is null or c.user_id = ${context.userId})
        for update of i, c
      ),
      linked as (
        update client_accounts c
        set user_id = ${context.userId}, updated_at = now()
        from candidate x
        where c.id = x.client_id and (c.user_id is null or c.user_id = ${context.userId})
        returning c.id as client_id, x.invitation_id
      ),
      accepted as (
        update client_invitations i
        set status = 'accepted', accepted_at = now(), delivery_error = null
        from linked l
        where i.id = l.invitation_id and i.status = 'pending'
        returning l.client_id
      )
      select client_id from accepted limit 1
    `;
    if (!rows[0]) {
      throw new Error("Cette invitation est invalide, expirée, déjà utilisée ou ne correspond pas à l'adresse vérifiée de votre compte.");
    }
    return { ok: true as const, clientId: rows[0].client_id };
  });


/** Revoke the current pending invitation for a client. */
export const revokeClientInvitation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(inviteInput)
  .handler(async ({ data, context }) => {
    const sql = await staffSql(context.userId);
    const rows = await sql<{ id: string }>`
      update client_invitations
      set status = 'revoked', revoked_at = now()
      where client_id = ${data.clientId} and status = 'pending'
      returning id
    `;
    return { revoked: rows.length > 0 };
  });
