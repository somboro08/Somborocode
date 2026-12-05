import { getSql } from "@/lib/db";
import { authConfigured, DEV_USER_ID } from "./verify.server";

export type StaffRole = "owner" | "admin" | "manager" | "member";

/**
 * Enforce explicit staff membership for every internal CRM operation.
 * A valid customer account is not sufficient to access agency data.
 */
export async function requireStaff(userId: string): Promise<StaffRole> {
  // The shared dev identity is allowed only on the ephemeral PGlite fallback.
  // Real databases must always use authenticated, explicitly provisioned staff.
  const hasRealDatabase = Boolean(process.env.DATABASE_URL?.trim());
  if (!authConfigured && !hasRealDatabase && userId === DEV_USER_ID) return "owner";

  const sql = await getSql();
  const rows = await sql<{ role: StaffRole }>`
    select role from staff_members where user_id = ${userId} limit 1
  `;
  const role = rows[0]?.role;
  if (!role) {
    const error = new Error("Forbidden");
    Object.assign(error, { status: 403 });
    throw error;
  }
  return role;
}
