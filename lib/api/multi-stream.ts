/**
 * Multi-stream (Premium Plus). The server decides who may use it, how many tiles
 * a device gets and which playback URL each tile may have; this only asks.
 */
import { api } from "./_client";

export type DeviceClass = "phone" | "desktop";

export interface LiveOption {
  id: string;
  title: string;
  streamerName: string;
  thumbnailUrl: string;
  isPremium: boolean;
}

export interface MultiStreamHome {
  access: { signedIn: boolean; allowed: boolean; planName: string; onSale: boolean };
  limits: Record<DeviceClass, number>;
  live: LiveOption[];
}

export type Tile =
  | (LiveOption & { state: "live"; hlsUrl: string; cappedUrl: string })
  | (LiveOption & { state: "ended" | "locked" })
  | { id: string; state: "gone" };

interface Envelope<T> {
  status: "ok";
  data: T;
}

export async function getMultiStream(): Promise<MultiStreamHome> {
  return (await api<Envelope<MultiStreamHome>>("/api/multi-stream")).data;
}

export async function getMultiStreamTiles(ids: string[], device: DeviceClass): Promise<Tile[]> {
  const res = await api<Envelope<{ tiles: Tile[] }>>("/api/multi-stream/tiles", {
    query: { ids: ids.join(","), device },
  });
  return res.data.tiles;
}

/** Whether this account may watch several streams, for showing the way in. */
export async function canMultiStream(): Promise<boolean> {
  const res = await api<{ multiStream?: boolean }>("/api/me/entitlements");
  return Boolean(res.multiStream);
}
