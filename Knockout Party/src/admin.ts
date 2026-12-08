// The developer's master account: extra permissions proven with a digital signature (no server needed).
// The game only contains the PUBLIC half of a key pair. The secret master key stays with the developer
// (it is never in this repo); once it's loaded into a browser, that browser can sign a random challenge
// from any host, and every copy of the game can check the signature with the public key below.
// Powers: a verified 🛡️ Developer badge, royal headbutt / unlimited grip on demand (also in other
// people's games, because their host checks the proof), and kicking players from any online game.

import { GRANT_IDS, TagId } from './tags';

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

// ---------------- tags (Moderator, YouTube Creator, ...; see tags.ts) ----------------
// Only the developer can hand them out. The person's account makes its own key pair; the developer signs the
// public half plus the tag's name with the master key (the grant). To use a tag in a game, their browser signs
// the host's challenge with its private half, so seeing someone's grant isn't enough to copy their tag.
// (Messages are still called creator-*, and YouTube's grant has its own text, because that tag came first.)

const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const;
export interface TagKey { x: string; y: string; d: string; grant?: string; grants?: Partial<Record<TagId, string>>; }

// Tags taken away for good: put the `x` of someone's key here and no updated copy of the game accepts their tags.
const REVOKED: string[] = [];

const isCoord = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
// What the master key signs. (Host challenges it signs always end in ":<peer id>", so they can never match these.)
export const grantText = (tag: TagId, x: string, y: string) => (tag === 'youtube' ? `creator-grant:${x}.${y}` : `tag-grant:${tag}:${x}.${y}`);
export const revokeText = (tag: TagId, x: string, y: string) => (tag === 'youtube' ? `creator-revoke:${x}.${y}` : `tag-revoke:${tag}:${x}.${y}`);

export async function makeTagKey(): Promise<TagKey> {
  const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { x: j.x!, y: j.y!, d: j.d! };
}
// Which tags this key really holds (each grant checked against the developer's public key).
export async function grantedTags(k: any): Promise<TagId[]> {
  if (!k || !isCoord(k.x) || !isCoord(k.y) || REVOKED.includes(k.x)) return [];
  const ok = await Promise.all(GRANT_IDS.map((t) => {
    const g = t === 'youtube' ? k.grant : k.grants?.[t];
    return typeof g === 'string' && verifyProof(grantText(t, k.x, k.y), g);
  }));
  return GRANT_IDS.filter((_, i) => ok[i]);
}
// The developer's side: sign a grant (or the order to take it away) for someone's public key.
export async function signTag(admin: Admin, tag: TagId, x: unknown, y: unknown, revoke = false): Promise<string | null> {
  return isCoord(x) && isCoord(y) ? admin.sign(revoke ? revokeText(tag, x, y) : grantText(tag, x, y)) : null;
}
export async function tagProof(k: TagKey, text: string) {
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d }, EC, false, ['sign']);
  return { x: k.x, y: k.y, grant: k.grant, grants: k.grants, sig: toB64(await crypto.subtle.sign(ALG, key, new TextEncoder().encode(text))) };
}
// The tags a joined player has proven (none if the proof is bad).
export async function verifyTags(p: any, text: string): Promise<TagId[]> {
  try {
    const tags = await grantedTags(p);
    if (!tags.length) return [];
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: p.x, y: p.y, ext: true }, EC, false, ['verify']);
    return (await crypto.subtle.verify(ALG, key, fromB64(String(p.sig ?? '')), new TextEncoder().encode(text))) ? tags : [];
  } catch { return []; }
}
