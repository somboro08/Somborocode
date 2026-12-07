import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { BrandMark } from "@/components/brand/logo";
import { acceptClientInvitation } from "@/lib/client-invitation-actions";
import { authClient, authEnabled, GROK_PROVIDERS, signIn } from "@/lib/auth/client";

export const Route = createFileRoute("/invitation-client")({
  validateSearch: z.object({ token: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Invitation client — Somboro Code" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ClientInvitationPage,
});

function ClientInvitationPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const [status, setStatus] = useState<"idle" | "accepting" | "accepted" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const attemptedToken = useRef<string | null>(null);

  useEffect(() => {
    if (!session?.user?.id || !token || attemptedToken.current === token) return;
    attemptedToken.current = token;
    setStatus("accepting");
    setMessage(null);
    acceptClientInvitation({ data: { token } })
      .then(() => {
        setStatus("accepted");
        setMessage("Votre accès client est activé. Vous pouvez maintenant consulter vos projets.");
      })
      .catch((error: unknown) => {
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Impossible d'activer cette invitation.");
      });
  }, [session?.user?.id, token]);

  const callbackURL = token
    ? `/invitation-client?token=${encodeURIComponent(token)}`
    : "/invitation-client";

  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-5 py-10 text-paper">
      <section className="w-full max-w-md rounded-xl border border-paper/10 bg-ink-soft p-7">
        <BrandMark />
        <p className="mt-8 font-mono text-xs uppercase tracking-[0.18em] text-lime">Accès client</p>
        <h1 className="mt-2 font-display text-3xl tracking-[-0.03em]">Votre espace Somboro Code</h1>
        {!token ? (
          <p role="alert" className="mt-5 text-sm text-danger">Le lien d'invitation est incomplet. Demandez une nouvelle invitation à votre interlocuteur.</p>
        ) : isPending ? (
          <p className="mt-5 text-sm text-mist">Vérification de votre session…</p>
        ) : !session?.user ? (
          <>
            <p className="mt-4 text-sm leading-relaxed text-mist">
              Connectez-vous avec le compte associé à l'adresse qui a reçu cette invitation. L'accès sera activé uniquement si l'adresse e-mail de votre compte est vérifiée et correspond à l'invitation.
            </p>
            <div className="mt-6 grid gap-2">
              {authEnabled ? GROK_PROVIDERS.map((provider) => (
                <button key={provider.providerId} type="button"
                  onClick={() => void signIn(provider.providerId, { callbackURL, errorCallbackURL: callbackURL })}
                  className="h-11 rounded-full border border-paper/15 px-4 text-sm hover:border-lime/50">
                  Continuer avec {provider.label}
                </button>
              )) : <p className="text-sm text-mist">La connexion n'est pas encore activée sur ce déploiement.</p>}
            </div>
          </>
        ) : (
          <div className="mt-5">
            <p className="text-sm text-mist">{session.user.email}</p>
            {status === "accepting" ? <p className="mt-4 text-sm text-mist">Activation de votre accès…</p> : null}
            {message ? <p role={status === "error" ? "alert" : "status"} className={`mt-4 text-sm ${status === "error" ? "text-danger" : "text-lime"}`}>{message}</p> : null}
            {status === "accepted" ? (
              <button type="button" onClick={() => void navigate({ to: "/espace-client" })}
                className="mt-6 h-11 w-full rounded-full bg-lime px-4 text-sm font-semibold text-ink">
                Ouvrir mon espace client
              </button>
            ) : null}
          </div>
        )}
        <p className="mt-7 text-sm"><Link to="/" className="text-lime hover:underline">Retour au site</Link></p>
      </section>
    </main>
  );
}
