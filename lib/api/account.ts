import { api } from "./_client";

/** Whether an address already has an account, to pick sign-in or sign-up. */
export async function getEmailStatus(email: string): Promise<boolean> {
  const res = await api<{ status: "ok"; data: { exists: boolean } }>(
    "/api/account/email-status",
    { method: "POST", body: { email } },
  );
  return res.data.exists;
}
