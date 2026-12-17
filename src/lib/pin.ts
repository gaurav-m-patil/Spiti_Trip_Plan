/**
 * Client-side 4-digit PIN hashing (SHA-256 via Web Crypto with deterministic fallback).
 * Never stores plaintext PINs in Firestore or localStorage.
 */

export const DEMO_PIN = "1234";
export const DEMO_PIN_HASH =
  "acc0f1e6a5c8f2696f01df37c62573d961b1af41890abda048b14aedbbafbeb5";

export async function hashPin(pin: string): Promise<string> {
  const normalized = `spiti_pin_v1:${pin.trim()}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = new TextEncoder().encode(normalized);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Deterministic fallback for non-secure contexts
  let h1 = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    h1 ^= normalized.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

export async function verifyPin(pin: string, expectedHash?: string): Promise<boolean> {
  const actual = await hashPin(pin);
  if (!expectedHash) {
    return actual === DEMO_PIN_HASH || pin.trim() === DEMO_PIN;
  }
  return actual === expectedHash;
}

const VAULT_KEY = "spiti_m1_vault_2027";

export function encodeAdminPin(pin: string): string {
  const clean = pin.trim();
  const bytes = Array.from(clean).map(
    (ch, idx) => ch.charCodeAt(0) ^ VAULT_KEY.charCodeAt(idx % VAULT_KEY.length)
  );
  return btoa(String.fromCharCode(...bytes));
}

export function decodeAdminPin(encoded?: string): string | null {
  if (!encoded) return null;
  try {
    const raw = atob(encoded);
    const decoded = Array.from(raw)
      .map((ch, idx) =>
        String.fromCharCode(ch.charCodeAt(0) ^ VAULT_KEY.charCodeAt(idx % VAULT_KEY.length))
      )
      .join("");
    return /^\d{4}$/.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}
