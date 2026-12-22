/**
 * The app's side of the self-hosted bot check (R68). The server owns the rule;
 * this only answers its puzzle.
 */
import { api, ApiError } from "@/lib/api/_client";
import { botCheckHeader, findNumber, type BotChallenge } from "./bot-check-solve";

export async function solveBotCheck(): Promise<string> {
  const res = await api<{ status: "ok"; data: BotChallenge }>(
    "/api/bot-check/challenge",
  );
  const number = await findNumber(res.data);
  if (number === null) {
    throw new ApiError(403, { code: "BOT_CHECK_FAILED" });
  }
  return botCheckHeader(res.data, number);
}
