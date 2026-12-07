// The developer's master account: extra permissions proven with a digital signature (no server needed).
// The game only contains the PUBLIC half of a key pair. The secret master key stays with the developer
// (it is never in this repo); once it's loaded into a browser, that browser can sign a random challenge
// from any host, and every copy of the game can check the signature with the public key below.
// Powers: a verified 🛡️ Developer badge, royal headbutt / unlimited grip on demand (also in other
// people's games, because their host checks the proof), and kicking players from any online game.

const PUBLIC_JWK: JsonWebKey = { kty: 'EC', crv: 'P-256', x: 'omfk2dxwrTJBeKL3O5fUg0nVpnp1ACyiS5kZuGevlc0', y: 'jOyf0iwgmLZK7dDVLItiM2FCXKmIxGuyn3hFG4cpy-k', ext: true };
const KEY = 'kp-master-key', PREFS = 'kp-admin-prefs';
const ALG = { name: 'ECDSA', hash: 'SHA-256' } as const;

export interface AdminPrefs { royal: boolean; grip: boolean; }

let publicKey: Promise<CryptoKey> | null = null;
const pub = () => (publicKey ??= crypto.subtle.importKey('jwk', PUBLIC_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']));
const toB64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Anyone's signature check (hosts use this on joined players' proofs).
export async function verifyProof(text: string, sig: string): Promise<boolean> {
  try { return await crypto.subtle.verify(ALG, await pub(), fromB64(sig), new TextEncoder().encode(text)); } catch { return false; }
}

export class Admin {
  private key: CryptoKey | null = null;
  valid = false; // this browser holds the real master key
  prefs: AdminPrefs = { royal: false, grip: false, ...JSON.parse(localStorage.getItem(PREFS) || '{}') };

  // Load the saved key (if any) and check it's the real one.
  async init() { const k = localStorage.getItem(KEY); if (k) await this.load(k, false); }

  // Returns true if the pasted master key is genuine (then it's remembered in this browser).
  async load(text: string, remember = true): Promise<boolean> {
    try {
      const raw = text.trim().split(/\s+/).pop() ?? '';
      const jwk = JSON.parse(atob(raw));
      if (jwk.x !== PUBLIC_JWK.x || jwk.y !== PUBLIC_JWK.y || !jwk.d) return false;
      const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      // Prove the private part really matches the public key.
      const test = 'check-' + Math.random();
      const sig = toB64(await crypto.subtle.sign(ALG, key, new TextEncoder().encode(test)));
      if (!(await verifyProof(test, sig))) return false;
      this.key = key; this.valid = true;
      if (remember) localStorage.setItem(KEY, raw);
      return true;
    } catch { return false; }
  }
  forget() { localStorage.removeItem(KEY); this.key = null; this.valid = false; }
  setPref(k: keyof AdminPrefs, v: boolean) { this.prefs[k] = v; localStorage.setItem(PREFS, JSON.stringify(this.prefs)); }

  async sign(text: string): Promise<string | null> {
    if (!this.key) return null;
    return toB64(await crypto.subtle.sign(ALG, this.key, new TextEncoder().encode(text)));
  }
}

// ---------------- the YouTube Creator tag ----------------
// Only the developer can hand it out. The creator's account makes its own key pair; the developer signs the
// public half with the master key (the grant). To show the tag in a game, the creator's browser signs the host's
// challenge with its private half, so seeing someone's grant isn't enough to copy their tag.

const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const;
export interface CreatorKey { x: string; y: string; d: string; grant?: string; }

const isCoord = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
// What the master key signs. (Host challenges it signs always end in ":<peer id>", so they can never match these.)
export const grantText = (x: string, y: string) => `creator-grant:${x}.${y}`;
export const revokeText = (x: string, y: string) => `creator-revoke:${x}.${y}`;

export async function makeCreatorKey(): Promise<CreatorKey> {
  const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { x: j.x!, y: j.y!, d: j.d! };
}
export async function isGranted(k: { x?: unknown; y?: unknown; grant?: unknown } | undefined): Promise<boolean> {
  return !!k && isCoord(k.x) && isCoord(k.y) && typeof k.grant === 'string' && verifyProof(grantText(k.x, k.y), k.grant);
}
// The developer's side: sign a grant (or the order to take it away) for a creator's public key.
export async function signForCreator(admin: Admin, x: unknown, y: unknown, revoke = false): Promise<string | null> {
  return isCoord(x) && isCoord(y) ? admin.sign(revoke ? revokeText(x, y) : grantText(x, y)) : null;
}
export async function creatorProof(k: CreatorKey, text: string) {
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d }, EC, false, ['sign']);
  return { x: k.x, y: k.y, grant: k.grant, sig: toB64(await crypto.subtle.sign(ALG, key, new TextEncoder().encode(text))) };
}
export async function verifyCreator(p: any, text: string): Promise<boolean> {
  try {
    if (!(await isGranted(p))) return false;
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: p.x, y: p.y, ext: true }, EC, false, ['verify']);
    return await crypto.subtle.verify(ALG, key, fromB64(String(p.sig ?? '')), new TextEncoder().encode(text));
  } catch { return false; }
}
