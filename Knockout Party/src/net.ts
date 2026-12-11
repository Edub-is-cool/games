// Online play transport. Peer-to-peer over WebRTC (PeerJS). One player hosts and runs the
// match; the others send button presses and receive what to draw.
// PeerJS's free public server is only used to introduce players (exchange connection info).
import Peer, { DataConnection } from 'peerjs';
import { FighterInput, emptyInput } from './input';

const PREFIX = 'knockout-party-room-';
// Public games: a host also claims one of a few well-known ids so others can find it by trying them all.
const PUBLIC_PREFIX = 'knockout-party-public-';
export const PUBLIC_SLOTS = 16;

export interface PublicGame { code: string; host: string; players: number; max: number; mode: string; arena: string; }
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O (look like 1 and 0)

export function makeCode() {
  let c = '';
  for (let i = 0; i < 5; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

// Inputs are packed small: [localIndex, moveX, moveY, buttonBits].
const BITS: (keyof FighterInput)[] = ['jump', 'sprint', 'lift', 'armL', 'armR', 'headbutt', 'kick', 'duck', 'slam', 'throw'];
export function packInput(i: number, inp: FighterInput): number[] {
  let b = 0;
  BITS.forEach((k, n) => { if (inp[k]) b |= 1 << n; });
  return [i, Math.round(inp.moveX * 100) / 100, Math.round(inp.moveY * 100) / 100, b];
}
export function unpackInput(a: number[], into: FighterInput = emptyInput()): FighterInput {
  into.moveX = a[1]; into.moveY = a[2];
  BITS.forEach((k, n) => { (into as any)[k] = !!(a[3] & (1 << n)); });
  return into;
}

export type Msg = { t: string; [k: string]: any };

function waitOpen(peer: Peer): Promise<string> {
  return new Promise((res, rej) => {
    peer.on('open', (id) => res(id));
    peer.on('error', (e: any) => rej(e));
  });
}

export class NetHost {
  peer!: Peer;
  code = '';
  conns = new Map<string, DataConnection>();
  inputs = new Map<string, FighterInput>(); // 'net:<peer>:<i>' -> latest input
  onMessage: (peer: string, m: Msg) => void = () => {};
  onJoin: (peer: string) => void = () => {};
  onLeave: (peer: string) => void = () => {};
  onError: (text: string) => void = () => {};

  async start(): Promise<string> {
    for (let attempt = 0; attempt < 4; attempt++) {
      this.code = makeCode();
      this.peer = new Peer(PREFIX + this.code.toLowerCase());
      try {
        await waitOpen(this.peer);
        break;
      } catch (e: any) {
        this.peer.destroy();
        if (e?.type !== 'unavailable-id' || attempt === 3) throw new Error(friendlyError(e));
      }
    }
    this.peer.on('connection', (c) => {
      c.on('open', () => { this.conns.set(c.peer, c); this.onJoin(c.peer); });
      c.on('data', (d) => this.receive(c.peer, d as Msg));
      c.on('close', () => this.drop(c.peer));
      c.on('error', () => this.drop(c.peer));
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* ignore */ } });
    this.peer.on('error', (e: any) => this.onError(friendlyError(e)));
    return this.code;
  }

  private receive(peer: string, m: Msg) {
    if (m.t === 'in') {
      for (const a of m.d as number[][]) {
        const key = `net:${peer}:${a[0]}`;
        this.inputs.set(key, unpackInput(a, this.inputs.get(key)));
      }
      return;
    }
    this.onMessage(peer, m);
  }

  private drop(peer: string) {
    if (!this.conns.has(peer)) return;
    this.conns.delete(peer);
    for (const k of [...this.inputs.keys()]) if (k.startsWith(`net:${peer}:`)) this.inputs.delete(k);
    this.onLeave(peer);
  }

  // ---- public listing ----
  publicPeer: Peer | null = null;
  publicSlot = -1;
  publicInfo: () => PublicGame = () => ({ code: this.code, host: 'Host', players: 0, max: 8, mode: 'brawl', arena: 'Random' });

  async setPublic(on: boolean): Promise<boolean> {
    if (!on) { this.publicPeer?.destroy(); this.publicPeer = null; this.publicSlot = -1; return true; }
    if (this.publicPeer) return true;
    for (let slot = 0; slot < PUBLIC_SLOTS; slot++) {
      const peer = new Peer(PUBLIC_PREFIX + slot);
      try { await waitOpen(peer); } catch { peer.destroy(); continue; } // slot taken: try the next one
      peer.on('connection', (c) => {
        // Someone browsing public games: tell them about this game, then hang up (they join with the code).
        c.on('data', (d) => { if ((d as Msg)?.t === 'info?') { c.send({ t: 'info', ...this.publicInfo() }); setTimeout(() => c.close(), 500); } });
      });
      peer.on('error', () => {});
      peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* ignore */ } });
      this.publicPeer = peer; this.publicSlot = slot;
      return true;
    }
    return false; // all public spots taken
  }

  send(peer: string, m: Msg | ArrayBuffer) { const c = this.conns.get(peer); if (c?.open) c.send(m); }
  broadcast(m: Msg | ArrayBuffer) { for (const c of this.conns.values()) if (c.open) c.send(m); }
  count() { return this.conns.size; }

  close() {
    for (const c of this.conns.values()) c.close();
    this.conns.clear();
    this.publicPeer?.destroy(); this.publicPeer = null;
    this.peer?.destroy();
  }
}

// Ask every public spot whether a game is there.
export async function findPublicGames(): Promise<PublicGame[]> {
  const peer = new Peer();
  await waitOpen(peer).catch((e) => { throw new Error(friendlyError(e)); });
  const found: PublicGame[] = [];
  const pending = new Map<number, () => void>();
  peer.on('error', (e: any) => {
    // "Could not connect to peer knockout-party-public-3": that spot is empty.
    const m = /public-(\d+)/.exec(String(e?.message ?? ''));
    if (m) pending.get(Number(m[1]))?.();
  });
  await Promise.all(Array.from({ length: PUBLIC_SLOTS }, (_, i) => new Promise<void>((res) => {
    let done = false;
    const c = peer.connect(PUBLIC_PREFIX + i, { reliable: true });
    const finish = () => { if (done) return; done = true; clearTimeout(timer); try { c.close(); } catch { /* ignore */ } res(); };
    const timer = setTimeout(finish, 5000);
    pending.set(i, finish);
    c.on('open', () => c.send({ t: 'info?' }));
    c.on('data', (d) => { const m = d as Msg; if (m?.t === 'info' && m.code) found.push(m as unknown as PublicGame); finish(); });
    c.on('error', finish);
  })));
  peer.destroy();
  return found;
}

export class NetClient {
  peer!: Peer;
  conn!: DataConnection;
  code = '';
  onMessage: (m: Msg) => void = () => {};
  onSnapshot: (buf: ArrayBuffer) => void = () => {};
  onClose: (why: string) => void = () => {};
  private closed = false;

  async join(code: string): Promise<void> {
    this.code = code.toUpperCase();
    this.peer = new Peer();
    await waitOpen(this.peer).catch((e) => { throw new Error(friendlyError(e)); });
    await new Promise<void>((res, rej) => {
      const c = this.peer.connect(PREFIX + this.code.toLowerCase(), { reliable: true });
      this.conn = c;
      const timer = setTimeout(() => rej(new Error('No game found with that code.')), 10000);
      c.on('open', () => { clearTimeout(timer); res(); });
      c.on('error', () => { clearTimeout(timer); rej(new Error('Could not connect to that game.')); });
      this.peer.on('error', (e: any) => { clearTimeout(timer); rej(new Error(friendlyError(e))); });
    });
    this.conn.on('data', (d) => {
      if (d instanceof ArrayBuffer) this.onSnapshot(d);
      else if (ArrayBuffer.isView(d)) this.onSnapshot((d as Uint8Array).slice().buffer);
      else this.onMessage(d as Msg);
    });
    this.conn.on('close', () => this.finish('The host left the game.'));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* ignore */ } });
  }

  private finish(why: string) {
    if (this.closed) return;
    this.closed = true;
    this.onClose(why);
  }

  send(m: Msg) { if (this.conn?.open) this.conn.send(m); }

  close() {
    this.closed = true;
    this.conn?.close();
    this.peer?.destroy();
  }
}

function friendlyError(e: any): string {
  const t = e?.type;
  if (t === 'peer-unavailable') return 'No game found with that code.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error') return "Couldn't reach the online service. Check your internet connection.";
  if (t === 'browser-incompatible') return "This browser doesn't support online play.";
  return e?.message || 'Something went wrong with the connection.';
}
