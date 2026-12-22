import { api, BASE_URL } from "./_client";
import type { SyncState } from "@/lib/parties-sync";

/** Watch parties: the website's /api/parties routes. Each answers `{ status, data }`. */

export type TargetType = "stream" | "vod" | "episode";

export type MediaLock =
  | "sign_in"
  | "premium"
  | "purchase"
  | "early_access"
  | "unaired"
  | "coming_soon"
  | "off_air"
  | "gone";

export const LOCK_SENTENCE: Record<MediaLock, string> = {
  sign_in: "Sign in to watch.",
  premium: "This one is for Premium members. Your own plan decides what plays for you.",
  purchase: "This one is sold on its own. You need to buy it to watch; joining does not open it.",
  early_access: "This episode is early access. It is not on demand for your plan yet.",
  unaired: "This episode has not aired yet.",
  coming_soon: "This video is not out yet.",
  off_air: "The channel is off air.",
  gone: "This video is no longer available.",
};

export interface PartyRoom {
  token: string;
  name: string;
  ended: boolean;
  host: { name: string; handle: string | null; avatarUrl: string | null };
  media: {
    type: TargetType;
    id: string;
    title: string;
    thumbnailUrl: string;
    isPremium: boolean;
    isLive: boolean;
    src: string | null;
    locked: MediaLock | null;
  };
  memberCount: number;
  maxMembers: number;
  /** No seat can be had, idle ones included. */
  full: boolean;
  viewer: { signedIn: boolean; isHost: boolean; isMember: boolean; removed: boolean };
  members: Array<{ userId: string; name: string; avatarUrl: string | null; isHost: boolean; here: boolean }>;
  sync: SyncState | null;
}

export interface PartyMessage {
  id: string;
  userId: string;
  body: string;
  userName: string;
}

export interface MyParty {
  token: string;
  name: string;
  isHost: boolean;
  hostName: string;
  memberCount: number;
  thumbnailUrl: string;
}

export type PartyFrame =
  | { type: "hello"; sync: SyncState | null }
  | ({ type: "sync" } & SyncState)
  | { type: "message"; message: PartyMessage }
  | { type: "members" | "removed" | "ended" };

/** The website, which is where an invite link opens. In production the API is `api.` in front of it. */
const SITE_URL = BASE_URL.replace("//api.", "//").replace(/\/+$/, "");
/** An invite token as the website makes them. Anything else in a link is not one and is never sent on (R85). */
export const isInviteToken = (token: unknown): token is string =>
  typeof token === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(token);

export const inviteLink = (token: string) => `${SITE_URL}/watch-parties/${token}`;

async function data<T>(path: string, opts?: Parameters<typeof api>[1]): Promise<T> {
  return (await api<{ data: T }>(path, opts)).data;
}

const at = (token: string) => `/api/parties/${encodeURIComponent(token)}`;

export const getRoom = (token: string) => data<PartyRoom>(at(token));
export const getMyParties = () => data<MyParty[]>("/api/parties");
export const startParty = (targetType: TargetType, targetId: string) =>
  data<{ token: string }>("/api/parties", { method: "POST", body: { targetType, targetId } });
export const joinRoom = (token: string) => data<PartyRoom>(`${at(token)}/join`, { method: "POST" });
export const leaveRoom = (token: string) => data(`${at(token)}/leave`, { method: "POST" });
export const endRoom = (token: string) => data(at(token), { method: "DELETE" });
export const removeGuest = (token: string, userId: string) =>
  data(`${at(token)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" });
export const sendHostState = (token: string, playing: boolean, positionSec: number) =>
  data(`${at(token)}/sync`, { method: "POST", body: { playing, positionSec } });
export const getPartyMessages = (token: string) => data<PartyMessage[]>(`${at(token)}/messages`);
export const sendPartyChat = (token: string, body: string) =>
  data<PartyMessage>(`${at(token)}/messages`, { method: "POST", body: { body } });
export const partyEventsUrl = (token: string) => `${BASE_URL}/api/sse/party/${encodeURIComponent(token)}`;
