/**
 * Client-side 4-digit PIN hashing (SHA-256 via Web Crypto with deterministic fallback).
 * Never stores plaintext PINs in Firestore or localStorage.
 */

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

export async function verifyPin(pin: string, expectedHash: string): Promise<boolean> {
  const actual = await hashPin(pin);
  return actual === expectedHash;
}
