/**
 * The ALTCHA proof of work, in plain JavaScript so it ships by OTA.
 * No imports beyond the hash, so a test can run it under Node.
 */
import { sha256 } from "@noble/hashes/sha2.js";

export interface BotChallenge {
  algorithm: "SHA-256";
  challenge: string;
  maxnumber: number;
  salt: string;
  signature: string;
}

// Hermes is slow at hashing, so hand the UI a frame now and then.
const YIELD_EVERY = 1000;

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Salt and number are ASCII, and Hermes cannot be relied on for TextEncoder. */
function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/** The n in 0..maxnumber where sha256(salt + n) equals the challenge. */
export async function findNumber(
  c: Pick<BotChallenge, "challenge" | "salt" | "maxnumber">,
): Promise<number | null> {
  const target = hexToBytes(c.challenge.toLowerCase());
  if (target.length !== 32) return null;
  for (let n = 0; n <= c.maxnumber; n++) {
    const digest: Uint8Array = sha256(asciiBytes(c.salt + n));
    if (digest.every((byte, i) => byte === target[i])) return n;
    if (n % YIELD_EVERY === YIELD_EVERY - 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return null;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64Ascii(text: string): string {
  const bytes = asciiBytes(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : B64[c & 63];
  }
  return out;
}

/** The value of the `x-bot-check` header. */
export function botCheckHeader(c: BotChallenge, number: number): string {
  const { algorithm, challenge, salt, signature } = c;
  return base64Ascii(
    JSON.stringify({ algorithm, challenge, number, salt, signature }),
  );
}
