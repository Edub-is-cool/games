// Accounts and friends, with no server of our own.
// Your account lives in this browser (localStorage): a name, a friend code, friends and some stats.
// While the game is open you're "online": we claim a well-known PeerJS id made from your friend code,
// so friends can see you're online, see the game you're hosting and get your invites. Friend requests,
// accepts and invites travel peer to peer, like online play. A backup code moves an account to another
// browser or computer.
import Peer, { DataConnection } from 'peerjs';
import { Admin, TagKey, grantedTags, grantText, makeTagKey, revokeText, signTag, verifyProof } from './admin';
import { TagId, cleanTags, isTag } from './tags';
import { AchievementId, cleanAchievements, hasAll, isComplete } from './achievements';

const KEY = 'kp-account', ACH_KEY = 'kp-achievements';
// Every account used in this browser, by friend code, so swapping accounts never loses one's friends
// (a backup code is only a snapshot: loading an old one used to bring back an old friends list).
const VAULT = 'kp-accounts';
function readVault(): Record<string, Account> { try { return JSON.parse(localStorage.getItem(VAULT) || '{}') ?? {}; } catch { return {}; } }
function writeVault(v: Record<string, Account>) { localStorage.setItem(VAULT, JSON.stringify(v)); }
// Bigger number wins, all the way down (stats only go up).
function maxStats(a: any, b: any): any {
  if (typeof a === 'number' || typeof b === 'number') return Math.max(Number(a) || 0, Number(b) || 0);
  const out: any = { ...(b ?? {}) };
  for (const k of Object.keys(a ?? {})) out[k] = maxStats(a[k], b?.[k]);
  return out;
}
const byCode = (...lists: Friend[][]) => { const m = new Map<string, Friend>(); for (const l of lists) for (const f of l ?? []) if (f?.code) m.set(f.code, { ...m.get(f.code), ...f }); return [...m.values()]; };
// Put two copies of the same account together: everyone either copy has as a friend, the best stats, every achievement.
function mergeAccounts(keep: Account, other: Account): Account {
  const friends = byCode(other.friends, keep.friends);
  const isF = (f: Friend) => friends.some((x) => x.code === f.code);
  return {
    ...other, ...keep,
    friends,
    incoming: byCode(other.incoming, keep.incoming).filter((f) => !isF(f)),
    outgoing: byCode(other.outgoing, keep.outgoing).filter((f) => !isF(f)),
    stats: fixStats(maxStats(keep.stats, other.stats)),
    achievements: [...new Set([...(keep.achievements ?? []), ...(other.achievements ?? [])])],
    maps: [...new Set([...(keep.maps ?? []), ...(other.maps ?? [])])],
    creator: keep.creator ?? other.creator,
  };
}
const PREFIX = 'knockout-party-user-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O

export interface Friend { code: string; name: string; }
export interface ModeStats { matches: number; wins: number; }
export interface Stats {
  matches: number; wins: number;               // all modes
  rounds: number;                              // rounds won (Brawl / Crews)
  kos: number;                                 // knockouts you landed
  outs: number;                                // times you were knocked off / out
  brawl: ModeStats; crews: ModeStats; hill: ModeStats; ctf: ModeStats;
  caps: number;                                // flags captured (Capture the Flag)
  horde: { matches: number; bestWave: number };
}
export function emptyStats(): Stats {
  return { matches: 0, wins: 0, rounds: 0, kos: 0, outs: 0, brawl: { matches: 0, wins: 0 }, crews: { matches: 0, wins: 0 }, hill: { matches: 0, wins: 0 }, ctf: { matches: 0, wins: 0 }, caps: 0, horde: { matches: 0, bestWave: 0 } };
}
// Older accounts only had matches/wins: fill in the rest.
const fixStats = (s: any): Stats => { const e = emptyStats(); return { ...e, ...(s ?? {}), brawl: { ...e.brawl, ...(s?.brawl ?? {}) }, crews: { ...e.crews, ...(s?.crews ?? {}) }, hill: { ...e.hill, ...(s?.hill ?? {}) }, ctf: { ...e.ctf, ...(s?.ctf ?? {}) }, horde: { ...e.horde, ...(s?.horde ?? {}) } }; };
export interface Account {
  code: string;        // 8 letters, your friend code
  name: string;
  friends: Friend[];
  incoming: Friend[];  // requests waiting for you to accept
  outgoing: Friend[];  // requests you sent that haven't been accepted yet
  stats: Stats;
  shareStats?: boolean; // friends can see your stats (default yes)
  creator?: TagKey;     // our tags' key and grants (a tag only counts with a grant signed by the developer)
  achievements?: AchievementId[];
  maps?: string[]; // arenas played on (for World Tour)
  look?: Record<string, string | number>; // your fighter's costume (one item per slot) and color
}
export interface RecordEntry { code: string; name: string; stats: Stats; me: boolean; at: number; live: boolean; }
export interface FriendStatus { online: boolean; name?: string; hosting?: string | null; tags?: TagId[]; }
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
  onTag: (tag: TagId, got: boolean) => void = () => {};
  tags = new Set<TagId>(); // the genuine tags this account holds

  constructor() { this.checkTags(); if (this.acct) { const v = readVault(); v[this.acct.code] = this.acct.code in v ? mergeAccounts(this.acct, v[this.acct.code]) : this.acct; writeVault(v); } }
  private async checkTags() {
    const k = this.acct?.creator, tags = await grantedTags(k);
    if (this.acct?.creator !== k) return; // changed meanwhile
    this.tags = new Set(tags);
    if (tags.length) this.onChange();
  }
  // Our own key pair for tags (made the first time it's needed).
  private async tagKey(): Promise<TagKey | null> {
    const a = this.acct; if (!a) return null;
    if (!a.creator) { const k = await makeTagKey(); a.creator ??= k; if (this.acct === a) this.save(); }
    return a.creator!;
  }
  private async takeGrant(tag: TagId, sig: string): Promise<boolean> {
    const k = this.acct?.creator;
    if (!k || !(await verifyProof(grantText(tag, k.x, k.y), sig)) || this.acct?.creator !== k) return false;
    const isNew = !this.tags.has(tag);
    if (tag === 'youtube') k.grant = sig; else k.grants = { ...k.grants, [tag]: sig };
    this.tags.add(tag); this.save();
    if (isNew) this.onTag(tag, true);
    return true;
  }
  private async takeRevoke(tag: TagId, sig: string): Promise<boolean> {
    const k = this.acct?.creator;
    if (!k || !(await verifyProof(revokeText(tag, k.x, k.y), sig)) || this.acct?.creator !== k) return false;
    this.dropTag(tag); this.onTag(tag, false);
    return true;
  }
  private dropTag(tag: TagId) {
    const k = this.acct?.creator; if (!k) return;
    if (tag === 'youtube') delete k.grant; else if (k.grants) delete k.grants[tag];
    this.tags.delete(tag); this.save();
  }
  // Developer: give a friend (or with no code, ourselves) a tag, or take it away. Returns whether it worked.
  async setTag(admin: Admin, tag: TagId, on: boolean, code?: string): Promise<boolean> {
    if (!code) {
      if (!on) { this.dropTag(tag); return true; }
      const k = await this.tagKey(), sig = k && await signTag(admin, tag, k.x, k.y);
      return !!sig && this.takeGrant(tag, sig);
    }
    const k = await this.ask(code, { t: 'creator-key?' });
    if (k?.t !== 'creator-key') return false;
    const sig = await signTag(admin, tag, k.x, k.y, !on);
    if (!sig) return false;
    const r = await this.ask(code, { t: on ? 'creator-grant' : 'creator-revoke', sig, tag });
    if (r?.t !== 'creator-ok') return false;
    const s = this.status.get(code); if (s) s.tags = on ? [...new Set([...(s.tags ?? []), tag])] : (s.tags ?? []).filter((x) => x !== tag);
    this.onChange();
    return true;
  }

  // ---------------- the account ----------------

  create(name: string) {
    this.acct = { code: newCode(), name: name.trim().slice(0, 16) || 'Player', friends: [], incoming: [], outgoing: [], stats: emptyStats() };
    this.save();
    this.goOnline();
  }
  save() {
    if (this.acct) {
      localStorage.setItem(KEY, JSON.stringify(this.acct));
      const v = readVault(); v[this.acct.code] = this.acct; writeVault(v);
    }
    this.onChange();
  }
  // The other accounts saved in this browser (for switching back to them).
  otherAccounts(): { code: string; name: string }[] {
    return Object.values(readVault()).filter((a) => a?.code && a.code !== this.acct?.code).map((a) => ({ code: a.code, name: a.name }));
  }
  switchTo(code: string): boolean {
    const a = readVault()[code];
    return a ? this.use(a) : false;
  }
  rename(name: string) { if (!this.acct) return; this.acct.name = name.trim().slice(0, 16) || this.acct.name; this.save(); }
  // Achievements earned on this account (and any earned in this browser before making one).
  achievements(): AchievementId[] {
    let local: unknown = [];
    try { local = JSON.parse(localStorage.getItem(ACH_KEY) || '[]'); } catch { /* ignore */ }
    return [...new Set([...cleanAchievements(this.acct?.achievements), ...cleanAchievements(local)])];
  }
  onProgress: () => void = () => {}; // something achievements count has changed
  // Every tag: the developer's, plus Completionist for earning every achievement.
  mapCount = 0; // how many maps there are (set by the UI), for World Tour
  // Completionist: every achievement earned, and still meeting each one's requirement as it is now.
  complete() { return isComplete(this.achievements(), this.acct, this.mapCount); }
  allTags(): TagId[] { return [...this.tags, ...(this.complete() ? ['completionist' as const] : [])]; }
  visit(arena: string) {
    if (!this.acct || this.acct.maps?.includes(arena)) return;
    this.acct.maps = [...(this.acct.maps ?? []), arena];
    this.save(); this.onProgress();
  }
  // Returns true if it's new.
  earn(id: AchievementId): boolean {
    const have = this.achievements();
    if (have.includes(id)) return false;
    if (this.acct) { this.acct.achievements = [...have, id]; this.save(); } else localStorage.setItem(ACH_KEY, JSON.stringify([...have, id]));
    return true;
  }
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
      return this.use(a);
    } catch { return false; }
  }
  // Switch to an account. If this browser already knows it, the two copies are merged, so an old backup
  // code never makes it forget friends (or stats, or achievements) it has gained since.
  private use(a: any): boolean {
    const clean = (x: any): Account => ({ friends: [], incoming: [], outgoing: [], ...x, stats: fixStats(x.stats) });
    const known = readVault()[a.code] ?? (this.acct?.code === a.code ? this.acct : null);
    this.peer?.destroy(); this.peer = null; this.online = false;
    this.status.clear();
    this.acct = known ? mergeAccounts(clean(known), clean(a)) : clean(a);
    this.tags.clear(); this.checkTags();
    this.save();
    this.goOnline();
    return true;
  }
  // Delete the account for good: tell online friends to drop us, go offline and forget everything.
  async deleteAccount() {
    const a = this.acct; if (!a) return;
    await Promise.all(a.friends.map((f) => this.ask(f.code, { t: 'bye' }, false)));
    this.peer?.destroy(); this.peer = null; this.online = false;
    this.status.clear();
    localStorage.removeItem(KEY);
    const v = readVault(); delete v[a.code]; writeVault(v);
    this.acct = null; this.tags.clear();
    this.onChange();
  }
  recordMatch(mode: string, won: boolean, wave = 0) {
    if (!this.acct) return;
    const s = this.acct.stats;
    s.matches++;
    if (won) s.wins++;
    if (mode === 'horde') { s.horde.matches++; s.horde.bestWave = Math.max(s.horde.bestWave, wave); }
    else if (mode === 'brawl' || mode === 'crews' || mode === 'hill' || mode === 'ctf') { s[mode].matches++; if (won) s[mode].wins++; }
    this.save(); this.onProgress();
  }
  // Little things counted during a match (only for the account owner's fighter).
  count(what: 'kos' | 'outs' | 'rounds' | 'caps') { if (!this.acct) return; this.acct.stats[what]++; this.save(); this.onProgress(); }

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
      // They still count us as a friend but we lost them (an older copy of this account): show it as a
      // friend request, so one tap puts them back.
      else if (m.friend && !isFriend && !a.incoming.some((f) => f.code === from.code)) { a.incoming.push(from); this.save(); this.onRequest(from); }
      if (isFriend) this.renameFriend(from);
      const friendNow = a.friends.some((f) => f.code === from.code);
      c.send({ t: 'hello', name: a.name, friend: friendNow, hosting: friendNow ? this.hosting() : null, tags: this.allTags() });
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
      this.tagKey().then((k) => { if (k) c.send({ t: 'creator-key', x: k.x, y: k.y }); setTimeout(() => c.close(), 800); });
    } else if (isFriend && (m.t === 'creator-grant' || m.t === 'creator-revoke')) {
      // Only counts if it's signed with the developer's master key.
      const sig = String(m.sig ?? ''), tag = isTag(m.tag) ? m.tag : 'youtube';
      (m.t === 'creator-grant' ? this.takeGrant(tag, sig) : this.takeRevoke(tag, sig)).then((ok) => { c.send({ t: ok ? 'creator-ok' : 'creator-no' }); setTimeout(() => c.close(), 800); });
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
    this.save(); this.onProgress();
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
  // The friends leaderboard (Records): you plus every friend who shares their stats. Online friends are asked now;
  // offline ones show the stats we last got from them (kept in localStorage `kp-friend-stats`), marked with when.
  async leaderboard(): Promise<RecordEntry[]> {
    const a = this.acct; if (!a) return [];
    let cache: Record<string, { name: string; stats: Stats; at: number }> = {};
    try { cache = JSON.parse(localStorage.getItem('kp-friend-stats') || '{}'); } catch { /* start over */ }
    const rows: RecordEntry[] = [{ code: a.code, name: a.name, stats: a.stats, me: true, at: Date.now(), live: true }];
    await Promise.all(a.friends.map(async (fr) => {
      const r = this.online ? await this.friendStats(fr.code) : null;
      if (r && r.stats) { cache[fr.code] = { name: r.name, stats: r.stats, at: Date.now() }; rows.push({ code: fr.code, name: r.name, stats: r.stats, me: false, at: Date.now(), live: true }); }
      else if (r) delete cache[fr.code]; // they made their stats private
      else if (cache[fr.code]) rows.push({ code: fr.code, name: cache[fr.code].name, stats: fixStats(cache[fr.code].stats), me: false, at: cache[fr.code].at, live: false });
    }));
    for (const code of Object.keys(cache)) if (!a.friends.some((f) => f.code === code)) delete cache[code]; // not friends any more
    localStorage.setItem('kp-friend-stats', JSON.stringify(cache));
    return rows;
  }
  async invite(code: string, room: string) { await this.ask(code, { t: 'invite', room }, false); }

  // Check on every friend (and resend waiting requests).
  async refresh() {
    const a = this.acct; if (!a || !this.online) return;
    await Promise.all([
      ...a.friends.map(async (f) => {
        const r = await this.ask(f.code, { t: 'hello?', friend: true });
        if (r?.t === 'hello') { this.status.set(f.code, { online: true, name: r.name, hosting: r.hosting ?? null, tags: cleanTags(r.tags) }); this.renameFriend({ code: f.code, name: String(r.name ?? f.name).slice(0, 16) }); }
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
