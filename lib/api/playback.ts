import AsyncStorage from "@react-native-async-storage/async-storage";

import { api, ApiError } from "./_client";
import { SCREEN_LIMIT } from "@/lib/playback-model";

const DEVICE_KEY = "evotv.playbackDevice";
let cached: Promise<string> | null = null;

/** This install, as one device. Random and names nobody, so it needs no secure storage. */
function deviceId(): Promise<string> {
  cached ??= (async () => {
    const fresh = Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    try {
      const stored = await AsyncStorage.getItem(DEVICE_KEY);
      if (stored) return stored;
      await AsyncStorage.setItem(DEVICE_KEY, fresh);
    } catch {
      /* one id for this run of the app */
    }
    return fresh;
  })();
  return cached;
}

export type SeatAnswer = { ok: true; code: string | null } | { ok: false; message: string };

/** Take or refresh this device's screen. Throws on anything that is not an answer, which is not a refusal. */
export async function claimSeat(): Promise<SeatAnswer> {
  try {
    const res = await api<{ data: { code: string | null } }>("/api/playback/seat", {
      method: "POST",
      body: { deviceId: await deviceId() },
    });
    return { ok: true, code: res.data.code };
  } catch (err) {
    const body = err instanceof ApiError ? (err.body as { code?: string; message?: string } | null) : null;
    if (body?.code === SCREEN_LIMIT && body.message) return { ok: false, message: body.message };
    throw err;
  }
}

export async function releaseSeat(): Promise<void> {
  await api("/api/playback/seat", { method: "DELETE", body: { deviceId: await deviceId() } });
}
