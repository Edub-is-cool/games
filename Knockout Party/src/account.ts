// Accounts and friends, with no server of our own.
// Your account lives in this browser (localStorage): a name, a friend code, friends and some stats.
// While the game is open you're "online": we claim a well-known PeerJS id made from your friend code,
// so friends can see you're online, see the game you're hosting and get your invites. Friend requests,
// accepts and invites travel peer to peer, like online play. A backup code moves an account to another
// browser or computer.
import Peer, { DataConnection } from 'peerjs';
import { Admin, CreatorKey, isGranted, makeCreatorKey, revokeText, signForCreator, verifyProof } from './admin';

const KEY = 'kp-account';
const PREFIX = 'knockout-party-user-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O

export interface Friend { code: string; name: string; }
export interface ModeStats { matches: number; wins: number; }
export interface Stats {
  matches: number; wins: number;               // all modes
  rounds: number;                              // rounds won (Brawl / Crews)
  kos: number;                                 // knockouts you landed
  outs: number;                                // times you were knocked off / out
  brawl: ModeStats; crews: ModeStats; hill: ModeStats;
  horde: { matches: number; bestWave: number };
}
export function emptyStats(): Stats {
  return { matches: 0, wins: 0, rounds: 0, kos: 0, outs: 0, brawl: { matches: 0, wins: 0 }, crews: { matches: 0, wins: 0 }, hill: { matches: 0, wins: 0 }, horde: { matches: 0, bestWave: 0 } };
}
// Older accounts only had matches/wins: fill in the rest.
const fixStats = (s: any): Stats => { const e = emptyStats(); return { ...e, ...(s ?? {}), brawl: { ...e.brawl, ...(s?.brawl ?? {}) }, crews: { ...e.crews, ...(s?.crews ?? {}) }, hill: { ...e.hill, ...(s?.hill ?? {}) }, horde: { ...e.horde, ...(s?.horde ?? {}) } }; };
export interface Account {
  code: string;        // 8 letters, your friend code
  name: string;
  friends: Friend[];
  incoming: Friend[];  // requests waiting for you to accept
  outgoing: Friend[];  // requests you sent that haven't been accepted yet
  stats: Stats;
  shareStats?: boolean; // friends can see your stats (default yes)
  creator?: CreatorKey; // the YouTube Creator tag (only counts with a grant signed by the developer)
  look?: Record<string, string | number>; // your fighter's costume (one item per slot) and color
}
export interface FriendStatus { online: boolean; name?: string; hosting?: string | null; creator?: boolean; }
export interface Invite { from: Friend; room: string; }

export const prettyCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);

function newCode() {
  let c = '';
  for (let i = 0; i < 8; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

export function loadAccount(): Account | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!a?.code) return null;
    return { friends: [], incoming: [], outgoing: [], ...a, stats: fixStats(a.stats) };
  } catch { return null; }
}

type Msg = { t: string; [k: string]: any };

export class Accounts {
  acct: Account | null = loadAccount();
  status = new Map<string, FriendStatus>();
  peer: Peer | null = null;
  online = false;        // we hold our presence id (false if offline, or the account is open in another tab)
  hosting: () => string | null = () => null; // the room code we're hosting, if any
  onChange: () => void = () => {};
  onInvite: (inv: Invite) => void = () => {};
  onRequest: (from: Friend) => void = () => {};
  onCreator: (got: boolean) => void = () => {};
  isCreator = false;     // we hold a genuine YouTube Creator tag

  constructor() { this.checkCreator(); }
  private async checkCreator() {
    const k = this.acct?.creator, ok = await isGranted(k);
    if (this.acct?.creator !== k) return; // changed meanwhile
    if (this.isCreator !== ok) { this.isCreator = ok; this.onChange(); }
  }
  // Our own key pair for the tag (made the first time it's needed).
  private async creatorKey(): Promise<CreatorKey | null> {
    const a = this.acct; if (!a) return null;
    if (!a.creator) { const k = await makeCreatorKey(); a.creator ??= k; if (this.acct === a) this.save(); }
    return a.creator!;
  }
  private async takeGrant(grant: string): Promise<boolean> {
    const k = this.acct?.creator;
    if (!k || !(await isGranted({ ...k, grant })) || this.acct?.creator !== k) return false;
    const isNew = !this.isCreator;
    k.grant = grant; this.isCreator = true; this.save();
    if (isNew) this.onCreator(true);
    return true;
  }
  private async takeRevoke(sig: string): Promise<boolean> {
    const k = this.acct?.creator;
    if (!k || !(await verifyProof(revokeText(k.x, k.y), sig)) || this.acct?.creator !== k) return false;
    this.dropCreator(); this.onCreator(false);
    return true;
  }
  private dropCreator() { if (!this.acct) return; delete this.acct.creator; this.isCreator = false; this.save(); }
  // Developer: give a friend (or with no code, ourselves) the tag, or take it away. Returns whether it worked.
  async setCreator(admin: Admin, on: boolean, code?: string): Promise<boolean> {
    if (!code) {
      if (!on) { this.dropCreator(); return true; }
      const k = await this.creatorKey(), grant = k && await signForCreator(admin, k.x, k.y);
      return !!grant && this.takeGrant(grant);
    }
    const k = await this.ask(code, { t: 'creator-key?' });
    if (k?.t !== 'creator-key') return false;
    const sig = await signForCreator(admin, k.x, k.y, !on);
    if (!sig) return false;
    const r = await this.ask(code, { t: on ? 'creator-grant' : 'creator-revoke', sig });
    if (r?.t !== 'creator-ok') return false;
    const s = this.status.get(code); if (s) s.creator = on;
    this.onChange();
    return true;
  }

  // ---------------- the account ----------------

  create(name: string) {
    this.acct = { code: newCode(), name: name.trim().slice(0, 16) || 'Player', friends: [], incoming: [], outgoing: [], stats: emptyStats() };
    this.save();
    this.goOnline();
  }
  save() { if (this.acct) localStorage.setItem(KEY, JSON.stringify(this.acct)); this.onChange(); }
  rename(name: string) { if (!this.acct) return; this.acct.name = name.trim().slice(0, 16) || this.acct.name; this.save(); }
  saveLook(look: Record<string, string | number>) {
    if (!this.acct) return;
    const next = { ...this.acct.look, ...look };
    if (JSON.stringify(next) === JSON.stringify(this.acct.look)) return;
    this.acct.look = next;
    this.save();
  }
  backupCode() { return this.acct ? btoa(unescape(encodeURIComponent(JSON.stringify(this.acct)))) : ''; }
  restore(code: string): boolean {
    try {
      const a = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      if (!a?.code || typeof a.code !== 'string') return false;
      this.peer?.destroy(); this.peer = null; this.online = false;
      this.acct = { friends: [], incoming: [], outgoing: [], ...a, stats: fixStats(a.stats) };
      this.isCreator = false; this.checkCreator();
      this.save();
      this.goOnline();
      return true;
    } catch { return false; }
  }
  // Delete the account for good: tell online friends to drop us, go offline and forget everything.
  async deleteAccount() {
    const a = this.acct; if (!a) return;
    await Promise.all(a.friends.map((f) => this.ask(f.code, { t: 'bye' }, false)));
    this.peer?.destroy(); this.peer = null; this.online = false;
    this.status.clear();
    localStorage.removeItem(KEY);
    this.acct = null; this.isCreator = false;
    this.onChange();
  }
  recordMatch(mode: string, won: boolean, wave = 0) {
    if (!this.acct) return;
    const s = this.acct.stats;
    s.matches++;
    if (won) s.wins++;
    if (mode === 'horde') { s.horde.matches++; s.horde.bestWave = Math.max(s.horde.bestWave, wave); }
    else if (mode === 'brawl' || mode === 'crews' || mode === 'hill') { s[mode].matches++; if (won) s[mode].wins++; }
    this.save();
  }
  // Little things counted during a match (only for the account owner's fighter).
  count(what: 'kos' | 'outs' | 'rounds') { if (!this.acct) return; this.acct.stats[what]++; this.save(); }

  // ---------------- being online ----------------

  goOnline() {
    if (!this.acct || this.peer) return;
    const peer = new Peer(PREFIX + this.acct.code.toLowerCase());
    this.peer = peer;
    peer.on('open', () => { this.online = true; this.onChange(); this.refresh(); });
    peer.on('error', (e: any) => {
      // "Could not connect to peer …-user-abcdefgh": that friend is offline.
      const m = /user-([a-z]+)/.exec(String(e?.message ?? ''));
      if (e?.type === 'peer-unavailable' && m) { this.status.set(m[1].toUpperCase(), { online: false }); this.onChange(); return; }
      if (e?.type === 'unavailable-id') { this.online = false; this.onChange(); } // open in another tab
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* ignore */ } });
    peer.on('connection', (c) => c.on('data', (d) => this.receive(c, d as Msg)));
  }

  private receive(c: DataConnection, m: Msg) {
    const a = this.acct;
    if (!a || !m?.t) return;
    const from: Friend = { code: cleanCode(String(m.from ?? '')), name: String(m.name ?? 'Player').slice(0, 16) };
    if (from.code.length !== 8 || from.code === a.code) return;
    const isFriend = a.friends.some((f) => f.code === from.code);
    if (m.t === 'hello?') {
      // They count us as a friend and we asked them: that's an accept.
      if (m.friend && a.outgoing.some((f) => f.code === from.code)) this.makeFriend(from);
      if (isFriend) this.renameFriend(from);
      const friendNow = a.friends.some((f) => f.code === from.code);
      c.send({ t: 'hello', name: a.name, friend: friendNow, hosting: friendNow ? this.hosting() : null, creator: this.isCreator });
      setTimeout(() => c.close(), 800);
    } else if (m.t === 'friend-req') {
      if (isFriend) c.send({ t: 'friend-ok', from: a.code, name: a.name });
      else if (a.outgoing.some((f) => f.code === from.code)) { this.makeFriend(from); c.send({ t: 'friend-ok', from: a.code, name: a.name }); } // we'd both asked
      else if (!a.incoming.some((f) => f.code === from.code)) { a.incoming.push(from); this.save(); this.onRequest(from); }
      setTimeout(() => c.close(), 800);
    } else if (m.t === 'friend-ok') {
      if (a.outgoing.some((f) => f.code === from.code) || isFriend) this.makeFriend(from);
      c.close();
    } else if (m.t === 'stats?') {
      // A friend wants to see our stats: only friends ask, and only if we share them (on unless turned off).
      const share = a.shareStats !== false;
      c.send({ t: 'stats', name: a.name, share: isFriend && share, stats: isFriend && share ? a.stats : null });
      setTimeout(() => c.close(), 800);
    } else if (isFriend && m.t === 'creator-key?') {
      this.creatorKey().then((k) => { if (k) c.send({ t: 'creator-key', x: k.x, y: k.y }); setTimeout(() => c.close(), 800); });
    } else if (isFriend && (m.t === 'creator-grant' || m.t === 'creator-revoke')) {
      // Only counts if it's signed with the developer's master key.
      const sig = String(m.sig ?? '');
      (m.t === 'creator-grant' ? this.takeGrant(sig) : this.takeRevoke(sig)).then((ok) => { c.send({ t: ok ? 'creator-ok' : 'creator-no' }); setTimeout(() => c.close(), 800); });
    } else if (m.t === 'bye') {
      // They deleted their account: take them off our lists.
      a.friends = a.friends.filter((f) => f.code !== from.code);
      a.incoming = a.incoming.filter((f) => f.code !== from.code);
      a.outgoing = a.outgoing.filter((f) => f.code !== from.code);
      this.status.delete(from.code); this.save();
      c.close();
    } else if (m.t === 'invite' && isFriend && typeof m.room === 'string') {
      this.onInvite({ from, room: m.room.slice(0, 5) });
      c.close();
    }
  }

  private makeFriend(f: Friend) {
    const a = this.acct!;
    a.outgoing = a.outgoing.filter((x) => x.code !== f.code);
    a.incoming = a.incoming.filter((x) => x.code !== f.code);
    if (!a.friends.some((x) => x.code === f.code)) a.friends.push(f);
    this.save();
  }
  private renameFriend(f: Friend) {
    const a = this.acct!, cur = a.friends.find((x) => x.code === f.code);
    if (cur && f.name && cur.name !== f.name) { cur.name = f.name; this.save(); }
  }

  // Send one message to someone's presence id; resolves with their reply (or null if they're offline).
  private ask(code: string, m: Msg, wantReply = true): Promise<Msg | null> {
    return new Promise((res) => {
      if (!this.peer || !this.online || !this.acct) { res(null); return; }
      let done = false;
      const c = this.peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
      const finish = (r: Msg | null) => { if (done) return; done = true; clearTimeout(timer); if (!wantReply || r) setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 300); res(r); };
      const timer = setTimeout(() => finish(null), 6000);
      c.on('open', () => { c.send({ ...m, from: this.acct!.code, name: this.acct!.name }); if (!wantReply) finish({ t: 'sent' }); });
      c.on('data', (d) => finish(d as Msg));
      c.on('error', () => finish(null));
    });
  }

  // ---------------- friends ----------------

  // Returns an error to show, or '' if the request went out (or is waiting until they're online).
  async addFriend(raw: string, nameHint = ''): Promise<string> {
    const a = this.acct;
    if (!a) return 'Make an account first.';
    const code = cleanCode(raw);
    if (code.length !== 8) return 'A friend code has 8 letters (like ABCD-EFGH).';
    if (code === a.code) return "That's your own code!";
    if (a.friends.some((f) => f.code === code)) return "You're already friends.";
    const waiting = a.incoming.find((f) => f.code === code);
    if (waiting) { await this.accept(code); return ''; }
    if (!a.outgoing.some((f) => f.code === code)) { a.outgoing.push({ code, name: nameHint || prettyCode(code) }); this.save(); }
    const r = await this.ask(code, { t: 'friend-req' });
    if (r?.t === 'friend-ok') this.makeFriend({ code, name: String(r.name ?? prettyCode(code)) });
    return '';
  }
  async accept(code: string) {
    const a = this.acct; if (!a) return;
    const f = a.incoming.find((x) => x.code === code); if (!f) return;
    this.makeFriend(f);
    await this.ask(code, { t: 'friend-ok' }, false); // if they're offline, they'll find out next time they check on us
  }
  decline(code: string) { const a = this.acct; if (!a) return; a.incoming = a.incoming.filter((x) => x.code !== code); this.save(); }
  remove(code: string) {
    const a = this.acct; if (!a) return;
    a.friends = a.friends.filter((x) => x.code !== code); a.outgoing = a.outgoing.filter((x) => x.code !== code);
    this.status.delete(code); this.save();
  }
  setShareStats(on: boolean) { if (!this.acct) return; this.acct.shareStats = on; this.save(); }
  // Ask a friend for their stats: { name, stats } if they share them, { name, stats: null } if not, or null if they're offline.
  async friendStats(code: string): Promise<{ name: string; stats: Stats | null } | null> {
    const r = await this.ask(code, { t: 'stats?' });
    if (r?.t !== 'stats') return null;
    return { name: String(r.name ?? 'Friend').slice(0, 16), stats: r.share && r.stats ? fixStats(r.stats) : null };
  }
  async invite(code: string, room: string) { await this.ask(code, { t: 'invite', room }, false); }

  // Check on every friend (and resend waiting requests).
  async refresh() {
    const a = this.acct; if (!a || !this.online) return;
    await Promise.all([
      ...a.friends.map(async (f) => {
        const r = await this.ask(f.code, { t: 'hello?', friend: true });
        if (r?.t === 'hello') { this.status.set(f.code, { online: true, name: r.name, hosting: r.hosting ?? null, creator: !!r.creator }); this.renameFriend({ code: f.code, name: String(r.name ?? f.name).slice(0, 16) }); }
        else this.status.set(f.code, { online: false });
      }),
      ...a.outgoing.map(async (f) => {
        const r = await this.ask(f.code, { t: 'hello?', friend: false });
        if (r?.t === 'hello' && r.friend) this.makeFriend({ code: f.code, name: String(r.name ?? f.name).slice(0, 16) });
        else if (r?.t === 'hello') await this.ask(f.code, { t: 'friend-req' }); // they're online now: deliver the request
      }),
    ]);
    this.onChange();
  }
}
