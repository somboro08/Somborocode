import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const trackingSchema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^SC-[A-HJ-NP-Z2-9]{6}$/, "Vérifiez votre référence."),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
});

export type InquiryTrackingResult = {
  reference: string;
  kind: "project" | "appointment";
  status: "new" | "in_review" | "replied" | "closed";
  createdAt: string;
  updatedAt: string;
};

/**
 * Public, privacy-preserving request tracking.
 * Requires both the unguessable reference and the exact email address.
 * Rate limited by IP; never returns the prospect's personal information.
 */
export const trackInquiry = createServerFn({ method: "POST" })
  .validator(trackingSchema)
  .handler(async ({ data }) => {
    const guard = await import("@/lib/submit-guard.server");
    await guard.assertRateLimit("tracking");
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{
      reference: string;
      kind: InquiryTrackingResult["kind"];
      status: InquiryTrackingResult["status"];
      created_at: string;
      updated_at: string;
    }>`
      select reference, kind, status, created_at, updated_at
      from inquiries
      where upper(reference) = ${data.reference}
        and lower(email) = ${data.email}
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      reference: row.reference,
      kind: row.kind,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    } satisfies InquiryTrackingResult;
  });
