// Menus: title, lobby (join, match settings, bots), pause, results, controls, settings.
// Everything works with a controller alone, a keyboard, or the mouse.
import { allDevices, Device, setLayout, PAD_LAYOUTS, LAYOUT_NAMES, BUTTON_NAMES, PadLayout, KEY_ACTIONS, KbId, KeyAction, bindKey, captureKey, keyOf, resetKeys, namesOn, toggleNames, PAD_ACTIONS, PadMap, padMapOf, setPadMap, hasCustomMap, capturePadButton } from './input';
import { isRoyalName } from './fighter';
import { Match, MatchConfig, Mode, RosterEntry, TEAM_COLORS, TEAM_NAMES, esc, teamMode } from './game';
import { Renderer, Quality } from './render';
import { ARENAS } from './arenas';
import type { Difficulty } from './ai';
import { SLOTS, SlotKey, Hat, Face, Outfit, Bottom, Gloves, Suit, Facial, previewImage } from './cosmetics';
import { sfx, setSfx, sfxOn } from './sfx';
import { NetHost, NetClient, Msg, packInput, findPublicGames } from './net';
import { NetView, buildSnapshot } from './netview';
import { Accounts, prettyCode, Friend, Invite, Stats, RecordEntry } from './account';
import { Admin, verifyProof, AdminPrefs, tagProof, verifyTags } from './admin';
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, AchievementId, LOCKED, cleanAchievements, hasAll, isAchievement, stillMet } from './achievements';
import { GRANT_IDS, TAGS, TAG_IDS, TagId, badges, cleanTags, isTag, TagStyle, loadTagStyle, saveTagStyle, cleanStyle, chatTagOf, trailOf } from './tags';

const COLOR_NAMES: Record<number, string> = {
  0xff5d73: 'Pink', 0xff9f43: 'Orange', 0xffd23f: 'Yellow', 0x7bd389: 'Mint', 0x2ec4b6: 'Teal', 0x4dabf7: 'Blue',
  0x7c6cff: 'Indigo', 0xc77dff: 'Purple', 0xff7eb6: 'Rose', 0xf8f9fa: 'White', 0x8d6e63: 'Brown', 0x37d67a: 'Green',
  0xd4a017: 'Gold', 0xb8c0cc: 'Silver', 0xb06a32: 'Bronze', 0x2b2b36: 'Black', 0xb3122e: 'Crimson', 0x1f3a93: 'Navy', 0xb6ff3b: 'Lime', 0xff2fa3: 'Magenta', 0x9fe7ff: 'Sky',
  0x6d7d8b: 'Slate', 0xc98840: 'Tan', 0x8a9a3a: 'Olive', 0x7a2a5a: 'Plum', 0x2f6f6a: 'Pine', 0xf2b8a0: 'Peach', 0xc4552b: 'Rust', 0x2360b8: 'Denim',
};
const PALETTE = [0xff5d73, 0xff9f43, 0xffd23f, 0x7bd389, 0x2ec4b6, 0x4dabf7, 0x7c6cff, 0xc77dff, 0xff7eb6, 0xf8f9fa, 0x8d6e63, 0x37d67a];
// Extra colors for whoever has the Completionist tag (every achievement earned on that computer).
const EXTRA_COLORS = [0xd4a017, 0xb8c0cc, 0xb06a32, 0x2b2b36, 0xb3122e, 0x1f3a93, 0xb6ff3b, 0xff2fa3, 0x9fe7ff];
const ALL_COLORS = [...PALETTE, ...EXTRA_COLORS];
// Bots' own colors (user request): only bots wear these; no player can pick them, not even the developer or a
// Completionist (they're in neither list above). All-bot teams get one too.
const BOT_COLORS = [0x6d7d8b, 0xc98840, 0x8a9a3a, 0x7a2a5a, 0x2f6f6a, 0xf2b8a0, 0xc4552b, 0x2360b8];
const colorsFor = (complete: boolean) => (complete ? ALL_COLORS : PALETTE); // Completionist's extra colors
const BOT_NAMES = ['Bonkers', 'Wobbles', 'Noodle', 'Biscuit', 'Pudding', 'Turbo', 'Mochi', 'Gizmo'];
const MAX = 8;
const SUGGEST_EMAIL = 'ephraim.wahlstedt@icloud.com'; // where Recommendations go (visible in the page)

interface LobbyPlayer { deviceId: string; remote?: string; name: string; custom: boolean; color: number; team: number; hat: Hat; face: Face; outfit: Outfit; bottom: Bottom; gloves: Gloves; suit: Suit; facial: Facial; slot: number; row: number; owner?: boolean; lookT?: number; }

// Some pieces have to be earned first.
const canWear = (slot: string, item: string, have: AchievementId[]) => { const need = LOCKED[`${slot}:${item}`]; return !need || have.includes(need); };
// A saved look (from an account or an online player): keep only items that exist in this version of the game.
function checkLook(look: any, have: AchievementId[], colors: number[] = PALETTE): Partial<LobbyPlayer> {
  const out: any = {};
  for (const s of SLOTS) if (s.items.includes(look?.[s.key]) && canWear(s.key, look[s.key], have)) out[s.key] = look[s.key];
  if (colors.includes(look?.color)) out.color = look.color;
  return out;
}
const costumeOf = (p: any): Record<string, string> => Object.fromEntries(SLOTS.map((s) => [s.key, p[s.key]]));

// Each computer player always gets the same look.
// Starting looks for people who join (the item lists are alphabetical, so don't just take the first ones).
const START_LOOKS: { hat: Hat; face: Face; outfit: Outfit; bottom: Bottom }[] = [
  { hat: 'party', face: 'happy', outfit: 'tshirt', bottom: 'jeans' }, { hat: 'cap', face: 'grin', outfit: 'hoodie', bottom: 'shorts' },
  { hat: 'beanie', face: 'cool', outfit: 'stripes', bottom: 'sweats' }, { hat: 'headphones', face: 'happy', outfit: 'jersey', bottom: 'cargo' },
  { hat: 'propeller', face: 'surprised', outfit: 'overalls', bottom: 'none' }, { hat: 'bow', face: 'sleepy', outfit: 'sweater', bottom: 'skirt' },
  { hat: 'cowboy', face: 'grin', outfit: 'scarf', bottom: 'jeans' }, { hat: 'tophat', face: 'cool', outfit: 'tux', bottom: 'none' },
];
const BOT_LOOKS: { hat: Hat; face: Face; outfit: Outfit; bottom: Bottom; gloves: Gloves; suit: Suit; facial?: Facial }[] = [
  { hat: 'cowboy', face: 'grin', outfit: 'scarf', bottom: 'jeans', gloves: 'driving', suit: 'none', facial: 'handlebar' }, { hat: 'propeller', face: 'surprised', outfit: 'overalls', bottom: 'none', gloves: 'none', suit: 'none' },
  { hat: 'chef', face: 'happy', outfit: 'apron', bottom: 'cargo', gloves: 'oven', suit: 'none', facial: 'mustache' }, { hat: 'none', face: 'angry', outfit: 'none', bottom: 'none', gloves: 'none', suit: 'shark' },
  { hat: 'flower', face: 'sleepy', outfit: 'stripes', bottom: 'skirt', gloves: 'none', suit: 'none' }, { hat: 'tophat', face: 'cool', outfit: 'tux', bottom: 'none', gloves: 'cartoon', suit: 'none' },
  { hat: 'none', face: 'grin', outfit: 'none', bottom: 'none', gloves: 'none', suit: 'bear' }, { hat: 'bucket', face: 'happy', outfit: 'hawaiian', bottom: 'trunks', gloves: 'none', suit: 'none', facial: 'beard' },
];
const cycle = <T,>(list: T[], v: T, dir = 1) => list[(list.indexOf(v) + dir + list.length) % list.length];

type Screen = 'maps' | 'title' | 'lobby' | 'controls' | 'settings' | 'online' | 'game' | 'results' | 'netlobby' | 'suggest' | 'friends' | 'stats' | 'achievements';

// A simple focus list for a menu panel.
class FocusList {
  i = 0;
  constructor(public root: HTMLElement) {}
  items() { return [...this.root.querySelectorAll<HTMLElement>('[data-act]')].filter((e) => !e.classList.contains('disabled')); }
  draw() {
    const it = this.items();
    this.i = Math.max(0, Math.min(this.i, it.length - 1));
    it.forEach((e, k) => e.classList.toggle('focus', k === this.i));
  }
  handle(d: Device, act: (name: string, el: HTMLElement) => void) {
    const it = this.items();
    if (!it.length) return;
    if (d.menu.down) { this.i = (this.i + 1) % it.length; sfx.click(); }
    if (d.menu.up) { this.i = (this.i - 1 + it.length) % it.length; sfx.click(); }
    if (d.menu.down || d.menu.up) it[this.i]?.scrollIntoView({ block: 'nearest' }); // long screens scroll along with the controller
    if (d.menu.confirm) { const el = it[this.i]; if (el) act(el.dataset.act!, el); }
    this.draw();
  }
}

export class UI {
  screen: Screen = 'title';
  match: Match | null = null;
  demo: Match | null = null;
  cfg: MatchConfig = {
    mode: (localStorage.getItem('kp-mode') as Mode) || 'brawl',
    roundsToWin: Number(localStorage.getItem('kp-rounds') || 3),
    difficulty: (localStorage.getItem('kp-diff') as Difficulty) || 'normal',
    arena: localStorage.getItem('kp-arena') || 'random',
    playlist: (() => { try { const v = JSON.parse(localStorage.getItem('kp-playlist') || 'null'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : ARENAS.map((a) => a.id); } catch { return ARENAS.map((a) => a.id); } })(),
    hillPoints: Number(localStorage.getItem('kp-hill') || 60),
    ctfCaps: Number(localStorage.getItem('kp-ctf') || 3),
    takeover: localStorage.getItem('kp-takeover') === '1',
    randomSize: localStorage.getItem('kp-size') === '1',
  };
  bots = Number(localStorage.getItem('kp-bots') ?? 3);
  crewTeams = Number(localStorage.getItem('kp-crewteams') || 2);
  botTeamOverride: number[] = [];
  players: LobbyPlayer[] = [];
  lastRoster: RosterEntry[] = [];
  private el = (id: string) => document.getElementById(id)!;
  private panels: Record<string, HTMLElement> = {};
  private focus: Record<string, FocusList> = {};
  private pauseFocus: FocusList;
  private resultsFocus: FocusList;
  private pausedBy = '';
  // Online
  net: NetHost | null = null;        // we're hosting
  client: NetClient | null = null;   // we joined someone else's game
  view: NetView | null = null;       // what a joined player sees during a match
  private snapT = 0;
  private clientLocal = new Map<string, number>(); // our device -> player index in the host's game
  private clientColor = false;
  private clientLobby: any = null;
  private netPaused = false;
  private chatLast = new Map<string, number>(); // sender -> last message time (rate limit)
  private publicBusy = false;
  controlsLayout: PadLayout = 'xbox';
  // Account and friends (see account.ts)
  accounts = Object.assign(new Accounts(), { mapCount: ARENAS.length }); // World Tour needs every map there is now
  // Developer master account (see admin.ts)
  admin = new Admin();
  private adminPeers = new Set<string>();                 // hosting: joined players who proved they hold the master key
  private peerTags = new Map<string, TagId[]>();          // ...and the tags joined players have proven
  private peerStyle = new Map<string, TagStyle>();       // joined players' picks: which tag colors their chat, which trail
  private tagStyle = loadTagStyle();
  private lookTimer = 0;
  private wasComplete: boolean | null = null; // Completionist the last time we checked (null = not checked yet)
  private peerComplete = new Map<string, boolean>(); // joined players: whether they still meet every achievement (Completionist)
  private peerAch = new Map<string, AchievementId[]>();   // ...and the achievements they say they have (for unlocked faces)
  private mutedPeers = new Set<string>();                 // ...players a moderator or developer muted in chat
  private tagsFor: string | null = null;                  // Friends screen: whose tags the developer is editing
  private adminPeerPrefs = new Map<string, AdminPrefs>(); // ...and the powers they've switched on
  private challenges = new Map<string, string>();         // hosting: the random challenge we sent each peer
  private bannedPeers = new Set<string>();
  private accountPeers = new Set<string>(); // hosting: joined computers that sent an account (needed to play)
  private friendMsg = '';
  private confirmDelete = false;
  private records: { rows: RecordEntry[]; loading: boolean } | null = null; // the friends leaderboard on the Stats screen
  private viewingStats: { name: string; code: string; stats: Stats | null } | null = null; // a friend's stats on the Stats screen

  constructor(public r: Renderer) {
    for (const id of ['title', 'lobby', 'controls', 'settings', 'online', 'results', 'pause', 'netlobby', 'netpause', 'suggest', 'friends', 'stats', 'achievements', 'maps']) {
      this.panels[id] = this.el('scr-' + id);
      this.focus[id] = new FocusList(this.panels[id]);
    }
    this.pauseFocus = this.focus.pause;
    this.resultsFocus = this.focus.results;
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el || el.classList.contains('disabled')) return;
      this.action(el.dataset.act!, el, null);
    });
    document.addEventListener('mouseover', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el) return;
      for (const f of Object.values(this.focus)) {
        const idx = f.items().indexOf(el);
        if (idx >= 0) { f.i = idx; f.draw(); }
      }
    });
    this.startDemo();
    this.show('title');
    // Accounts: be online for friends while the game is open, and check on them now and then.
    this.accounts.hosting = () => this.net?.code ?? null;
    this.accounts.onChange = () => { if (this.screen === 'friends') this.renderFriends(); };
    this.accounts.onRequest = (f) => this.notify(`<b>${esc(f.name)}</b> wants to be friends`, [['Accept', `fr-accept" data-code="${f.code}`], ['Later', 'notify-close']]);
    this.accounts.onInvite = (inv) => this.notify(`<b>${esc(inv.from.name)}</b> invited you to their game`, [['Join', `fr-join" data-room="${esc(inv.room)}`], ['No thanks', 'notify-close']]);
    this.accounts.onProgress = () => this.checkAchievements();
    this.checkAchievements();
    this.accounts.onTag = (tag, got) => this.notify(got ? `You got the ${badges([tag])} tag! ${TAGS[tag].perm}.` : `Your ${TAGS[tag].label} tag was removed.`, [['OK', 'notify-close']]);
    this.accounts.goOnline();
    this.admin.init().then(() => { if (this.screen === 'friends') this.renderFriends(); });
    let tick = 0;
    setInterval(() => { tick++; if (this.screen === 'friends' || tick % 3 === 0) this.accounts.refresh(); }, 10000); // every 10 s on the Friends screen, else every 30 s
    // Chat: Enter (or T) opens the chat box when online; Enter sends, Esc cancels.
    const box = this.el('chat-input') as HTMLInputElement;
    window.addEventListener('keydown', (e) => {
      if (!(this.net || this.client) || this.el('chat').classList.contains('hidden')) return;
      const t = (e.target as HTMLElement)?.tagName;
      if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
      if (e.code === 'Enter' || e.code === 'KeyT') { e.preventDefault(); box.focus(); }
    });
    box.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') { e.preventDefault(); this.sendChat(box.value); box.value = ''; box.blur(); }
      if (e.code === 'Escape') { box.value = ''; box.blur(); }
    });
  }

  // ---------------- online chat ----------------

  private myChatName(): string {
    if (this.net) { const p = this.players.find((x) => !x.remote); return p ? this.nameOf(p) : 'Host'; }
    const mine = this.clientLobby?.players?.find((p: any) => this.client && String(p.key).startsWith(`net:${this.client.peer.id}:`));
    return mine?.name ?? 'Player';
  }
  private myChatColor(): number {
    if (this.net) { const p = this.players.find((x) => !x.remote); return p?.color ?? 0xffd23f; }
    const mine = this.clientLobby?.players?.find((p: any) => this.client && String(p.key).startsWith(`net:${this.client.peer.id}:`));
    return mine?.color ?? 0xffd23f;
  }

  sendChat(text: string) {
    const clean = cleanChat(text);
    if (!clean) return;
    if (this.client) this.client.send({ t: 'chat', from: this.myChatName(), text: clean, color: this.myChatColor() });
    else if (this.net) this.relayChat('host', this.myChatName(), clean, this.myChatColor());
  }

  // Host: check, show and pass a chat message on to everyone.
  private relayChat(peer: string, from: string, text: string, color?: number) {
    if (this.mutedPeers.has(peer)) { this.net?.send(peer, { t: 'chat', from: 'Game', text: "You're muted, so nobody else can see your messages.", color: 0xff5d73 }); return; }
    const now = performance.now();
    if (now - (this.chatLast.get(peer) ?? 0) < 800) return; // one message every 0.8 s per player
    this.chatLast.set(peer, now);
    const clean = cleanChat(text);
    let name = cleanChat(from).slice(0, 16) || 'Player';
    const dev = peer === 'host' ? this.admin.valid : this.adminPeers.has(peer); // a verified developer
    if (dev) name = '🛡️ ' + name;
    const tags = peer === 'host' ? this.accounts.allTags() : this.tagsOfPeer(peer); // verified tags
    if (!clean) return;
    const c = color ?? this.players.find((p) => p.deviceId.startsWith(`net:${peer}:`))?.color ?? 0xffd23f;
    const chatTag = chatTagOf(tags, peer === 'host' ? this.tagStyle : this.peerStyle.get(peer) ?? cleanStyle({}));
    this.showChat(name, clean, c, dev, tags, chatTag);
    this.net?.broadcast({ t: 'chat', from: name, text: clean, color: c, admin: dev, tags, chatTag, creator: tags.includes('youtube') });
  }

  // A developer's message is gold, and plays a trumpet fanfare for everyone. A YouTube creator's is red, with a chime; other tags have their own colors.
  private showChat(from: string, text: string, color = 0xffd23f, dev = false, tags: TagId[] = [], chatTag?: TagId) {
    const log = this.el('chat-log');
    const line = document.createElement('div');
    const first = chatTag && tags.includes(chatTag) ? chatTag : TAG_IDS.find((t) => tags.includes(t)); // their pick, or the top tag, picks the color
    line.className = dev ? 'chat-line dev' : first === 'youtube' ? 'chat-line yt' : first ? `chat-line tagged t-${first}` : 'chat-line';
    if (dev) sfx.trumpet(); else if (tags.includes('youtube')) sfx.creator();
    line.style.setProperty('--c', hex(color));
    line.innerHTML = `${badges(tags)} <b>${esc(from)}:</b> ${esc(text)}`;
    log.appendChild(line);
    while (log.children.length > 7) log.firstChild!.remove();
    setTimeout(() => line.classList.add('old'), 12000);
    setTimeout(() => line.remove(), 13500);
  }

  // ---------------- screens ----------------

  show(s: Screen) {
    this.screen = s;
    captureKey(null); this.binding = null;
    for (const [id, p] of Object.entries(this.panels)) if (id !== 'pause' && id !== 'netpause') p.classList.toggle('hidden', id !== s);
    this.panels.pause.classList.add('hidden');
    this.panels.netpause.classList.add('hidden');
    document.body.classList.toggle('guest', !!this.client);
    this.el('chat').classList.toggle('hidden', !(this.net || this.client) || !['lobby', 'netlobby', 'game', 'results'].includes(s));
    document.body.classList.toggle('in-game', s === 'game');
    if (s === 'lobby') this.renderLobby();
    if (s === 'netlobby') this.renderNetLobby();
    if (s !== 'settings' && this.padSetup) { this.padSetup = null; capturePadButton(null); }
    if (s === 'settings') this.renderSettings();
    if (s === 'controls') this.renderControls();
    if (s === 'friends') { this.renderFriends(); this.accounts.refresh(); }
    if (s === 'stats') this.renderStats();
    if (s === 'achievements') this.renderAchievements();
    if (s === 'maps') this.renderMaps();
    this.focus[s]?.draw();
  }

  private startDemo() {
    if (this.demo) return;
    const roster: RosterEntry[] = BOT_NAMES.slice(0, 5).map((n, i) => ({ name: n, color: BOT_COLORS[i], team: i, isBot: true, ...BOT_LOOKS[i] }));
    this.demo = new Match(this.r, { mode: 'brawl', roundsToWin: 99, difficulty: 'normal', arena: 'random', demo: true }, roster, () => {});
  }
  private stopDemo() { this.demo?.dispose(); this.demo = null; }

  update(dt: number) {
    const devs = allDevices();
    if (this.screen === 'settings' && devs.filter((d) => d.layout).length !== this.padCount) this.renderSettings();
    if ((this.net || this.client) && !this.el('chat').classList.contains('hidden')) {
      for (const d of devs) {
        if (!d.layout) continue;
        const q = d.dpad.up && this.screen === 'results' ? 'GG!' : d.dpad.right ? 'Nice one!' : d.dpad.left ? 'Ha ha!' : ''; // up is throw in matches
        if (q && (this.screen === 'game' || this.screen === 'results')) this.sendChat(q);
      }
    }
    if (this.client) { this.clientUpdate(dt, devs); return; }
    if (this.net && this.match && (this.screen === 'game' || this.screen === 'results') && this.net.count()) {
      this.snapT += dt;
      if (this.snapT >= 1 / 30) { this.snapT = 0; this.net.broadcast(buildSnapshot(this.match)); }
    }
    if (this.screen === 'game' && this.match) {
      if (!this.match.paused) {
        for (const d of devs) if (d.pause && (this.isJoined(d.id) || d.id === 'kb1')) { this.openPause(d.id); break; }
      } else {
        for (const d of devs) {
          if (d.pause || (d.menu.back && d.id === this.pausedBy)) { this.closePause(); break; }
          this.pauseFocus.handle(d, (a, el) => this.action(a, el, d));
        }
      }
      if (this.match && this.match.arenaDef.id !== this.lastMap) { this.lastMap = this.match.arenaDef.id; this.accounts.visit(this.lastMap); }
      this.simButton(dt, devs);
      this.match?.update(dt);
      return;
    }
    if (this.screen === 'results') {
      for (const d of devs) this.resultsFocus.handle(d, (a, el) => this.action(a, el, d));
      this.match?.update(dt);
      return;
    }
    this.demo?.update(dt);
    if (this.screen === 'lobby') { this.lobbyInput(devs); return; }
    for (const d of devs) {
      // Screens that are mostly things to read (achievements, stats, records, controls): up / down scroll them, since
      // there's almost nothing to move the focus to (user report: couldn't scroll the achievements with a controller).
      if (['achievements', 'stats', 'controls'].includes(this.screen) && (d.menu.up || d.menu.down)) {
        this.panels[this.screen].scrollBy({ top: d.menu.down ? 220 : -220, behavior: 'smooth' });
        d.menu.up = d.menu.down = false;
      }
      // ...and left / right move between their buttons instead.
      if (['achievements', 'stats', 'controls'].includes(this.screen) && (d.menu.left || d.menu.right)) { d.menu.down = d.menu.right; d.menu.up = d.menu.left; }
      if (d.menu.back && this.screen === 'maps') { this.show('lobby'); sfx.click(); return; }
      if (d.menu.back && this.screen !== 'title') { this.show('title'); sfx.click(); return; }
      this.focus[this.screen]?.handle(d, (a, el) => this.action(a, el, d));
    }
  }

  // Everyone's out and only bots are fighting: show the Sim button (click, or the top button / R / P).
  private simT = 0;
  private lastMap = '';
  private simButton(dt: number, devs: Device[]) {
    const on = !!this.match?.canSim(), btn = this.el('sim-btn');
    if (on && this.simT === 0) {
      const pads = this.players.map((p) => devs.find((d) => d.id === p.deviceId)).filter((d): d is Device => !!d);
      const keys = pads.map((d) => (d.layout ? { xbox: 'Y', playstation: '△', switch: 'X' }[d.layout as string] ?? 'Y' : d.id === 'kb1' ? 'R' : 'P'));
      btn.querySelector('small')!.textContent = [...new Set(keys)].join(' / ');
    }
    this.simT = on ? this.simT + dt : 0;
    btn.classList.toggle('hidden', !on);
    // Wait a second before buttons count, so mashing as you get knocked out doesn't skip by accident.
    if (this.simT > 1 && devs.some((d) => d.menu.y && this.isJoined(d.id))) { sfx.click(); this.match!.sim(); }
  }

  private action(act: string, el: HTMLElement, d: Device | null) {
    sfx.click();
    switch (act) {
      case 'local': this.show('lobby'); break;
      case 'online': this.show('online'); this.needAccount(true); break;
      case 'host': if (this.needAccount()) this.hostGame(); break;
      case 'join': if (this.needAccount()) this.joinGame(); break;
      case 'find-public': if (this.needAccount()) this.findPublic(); break;
      case 'quick-chat': this.sendChat(el.dataset.text ?? ''); break;
      case 'join-public': if (!this.needAccount()) break; (this.el('join-code') as HTMLInputElement).value = el.dataset.code ?? ''; this.joinGame(); break;
      case 'net-resume': this.netPaused = false; this.panels.netpause.classList.add('hidden'); break;
      case 'net-leave': this.leaveOnline('You left the game.'); break;
      case 'net-cmd': {
        // A joined player clicking their own card: ask the host to change their color/team or looks.
        if (el.dataset.c === 'mine' && el.dataset.i === '0') this.clientColor = true;
        this.client?.send({ t: 'cmd', i: Number(el.dataset.i), c: el.dataset.c, dir: Number(el.dataset.dir || 1) });
        sfx.click();
        break;
      }
      case 'controls': this.show('controls'); break;
      case 'friends': this.friendMsg = ''; this.show('friends'); break;
      case 'achievements': this.show('achievements'); break;
      case 'maps': this.show('maps'); break;
      case 'maps-done': this.show('lobby'); break;
      case 'map-toggle': case 'maps-all': case 'maps-none': {
        const id = el.dataset.id!, list = this.cfg.playlist ?? [];
        this.cfg.playlist = act === 'maps-all' ? [...new Set([...list, ...ARENAS.filter((a) => this.arenaFits(a)).map((a) => a.id)])] : act === 'maps-none' ? list.filter((id) => { const a = ARENAS.find((x) => x.id === id); return !a || !this.arenaFits(a); }) : list.includes(id) ? list.filter((x) => x !== id) : ARENAS.map((a) => a.id).filter((x) => x === id || list.includes(x));
        localStorage.setItem('kp-playlist', JSON.stringify(this.cfg.playlist));
        this.renderMaps(); break;
      }
      case 'stats': this.viewingStats = null; this.records = null; this.show('stats'); break;
      case 'stats-back': this.viewingStats = null; this.records = null; this.show('friends'); break;
      case 'records': {
        this.viewingStats = null; this.records = { rows: [], loading: true }; this.show('stats');
        this.accounts.leaderboard().then((rows) => { if (!this.records) return; this.records = { rows, loading: false }; if (this.screen === 'stats') this.renderStats(); });
        break;
      }
      case 'stats-share': this.accounts.setShareStats(this.accounts.acct?.shareStats === false); this.renderStats(); break;
      case 'fr-stats': {
        const code = el.dataset.code!;
        this.friendMsg = 'Getting their stats…'; this.renderFriends();
        this.accounts.friendStats(code).then((r) => {
          if (!r) { this.friendMsg = "Couldn't reach them (they may have gone offline)."; this.renderFriends(); return; }
          this.friendMsg = ''; this.viewingStats = { name: r.name, code, stats: r.stats }; this.show('stats');
        });
        break;
      }
      case 'acct-create': this.accounts.create((this.el('acct-new-name') as HTMLInputElement).value);
        { const p = this.players.find((x) => x.owner); if (p) this.accounts.saveLook({ ...costumeOf(p), color: p.color }); } // keep what they're already wearing
        sfx.join(); break;
      case 'acct-copy': navigator.clipboard?.writeText(prettyCode(this.accounts.acct?.code ?? '')); this.friendMsg = 'Friend code copied!'; this.renderFriends(); break;
      case 'acct-backup': navigator.clipboard?.writeText(this.accounts.backupCode()); this.friendMsg = 'Backup code copied. Paste it into Load backup on another computer to use this account there.'; this.renderFriends(); break;
      case 'acct-restore': {
        const v = (this.el('acct-restore-code') as HTMLInputElement).value;
        if (this.accounts.restore(v)) {
          this.friendMsg = 'Account loaded!';
          const p = this.players.find((x) => x.owner), look = checkLook(this.accounts.acct?.look, this.admin.valid ? [...ACHIEVEMENT_IDS] : this.accounts.achievements(), colorsFor(this.accounts.complete()));
          if (p) { if (this.players.some((o) => o !== p && o.color === look.color)) delete look.color; Object.assign(p, look); }
        } else this.friendMsg = "That backup code didn't work.";
        this.renderFriends(); break;
      }
      case 'fr-add': {
        const inp = this.el('fr-code') as HTMLInputElement;
        this.friendMsg = 'Sending…';
        const code = inp.value; inp.value = ''; this.renderFriends();
        this.accounts.addFriend(code).then((err) => { this.friendMsg = err || 'Friend request sent! They have to accept it (it gets delivered when they\'re online).'; this.renderFriends(); });
        break;
      }
      case 'fr-accept': this.accounts.accept(el.dataset.code!); this.closeNotify(el); sfx.join(); break;
      case 'fr-decline': this.accounts.decline(el.dataset.code!); break;
      case 'fr-remove': this.accounts.remove(el.dataset.code!); break;
      case 'fr-refresh': this.friendMsg = 'Checking…'; this.renderFriends(); this.accounts.refresh().then(() => { this.friendMsg = ''; this.renderFriends(); }); break;
      case 'fr-invite': if (this.net) { this.accounts.invite(el.dataset.code!, this.net.code); this.friendMsg = 'Invite sent!'; this.renderFriends(); } break;
      case 'fr-join': {
        this.closeNotify(el);
        if (this.client || this.net || this.match) break; // finish what you're doing first
        (this.el('join-code') as HTMLInputElement).value = el.dataset.room ?? '';
        this.show('online'); this.joinGame(); break;
      }
      case 'notify-close': this.closeNotify(el); break;
      case 'admin-load': {
        const v = (this.el('admin-key') as HTMLInputElement).value;
        this.friendMsg = 'Checking…'; this.renderFriends();
        this.admin.load(v).then((ok) => { this.friendMsg = ok ? '🛡️ Master key loaded: developer powers on.' : "That isn't the master key."; if (ok) (this.el('admin-key') as HTMLInputElement | null)?.blur(); this.renderFriends(); });
        break;
      }
      case 'tag-chat': this.setTagStyle({ ...this.tagStyle, chat: cleanStyle({ chat: el.dataset.v }).chat }); break;
      case 'tag-trail': this.setTagStyle({ ...this.tagStyle, trail: cleanStyle({ trail: el.dataset.v }).trail }); break;
      case 'acct-switch': {
        if (this.accounts.switchTo(el.dataset.code!)) {
          this.friendMsg = `Switched to ${this.accounts.acct?.name ?? 'that account'}.`;
          const p = this.players.find((x) => x.owner), look = checkLook(this.accounts.acct?.look, this.admin.valid ? [...ACHIEVEMENT_IDS] : this.accounts.achievements(), colorsFor(this.accounts.complete()));
          if (p) { if (this.players.some((o) => o !== p && o.color === look.color)) delete look.color; Object.assign(p, look); }
        }
        this.renderFriends(); break;
      }
      case 'acct-delete': this.confirmDelete = true; this.renderFriends(); break;
      case 'acct-delete-no': this.confirmDelete = false; this.renderFriends(); break;
      case 'acct-delete-yes':
        this.confirmDelete = false; this.friendMsg = 'Deleting…'; this.renderFriends();
        this.accounts.deleteAccount().then(() => { this.friendMsg = 'Your account was deleted.'; this.renderFriends(); });
        break;
      case 'admin-forget': this.admin.forget(); this.friendMsg = 'Master key removed from this computer.'; this.renderFriends(); break;
      case 'admin-pref': {
        const k = el.dataset.k as keyof AdminPrefs;
        this.admin.setPref(k, !this.admin.prefs[k]);
        this.client?.send({ t: 'admin-prefs', ...this.admin.prefs }); // tell the host we're playing with (if we've joined a game)
        this.renderFriends(); break;
      }
      case 'tags-open': this.tagsFor = this.tagsFor === el.dataset.code ? null : el.dataset.code!; sfx.click(); this.renderFriends(); break;
      case 'admin-tag': {
        // Give or take a tag (no code = our own account).
        const code = el.dataset.code || undefined, on = el.dataset.on === '1', tag = el.dataset.tag;
        if (!isTag(tag)) break;
        const who = code ? this.accounts.acct?.friends.find((x) => x.code === code)?.name ?? 'Your friend' : 'You';
        sfx.click(); this.friendMsg = 'Working…'; this.renderFriends();
        this.accounts.setTag(this.admin, tag, on, code).then((ok) => {
          this.friendMsg = !ok ? "That didn't work. They need to be online with the newest version of the game open." : `${who} ${on ? (code ? 'now has' : 'now have') : (code ? 'lost' : 'took off')} the ${TAGS[tag].label} tag.`;
          if (this.screen === 'friends') this.renderFriends();
        });
        break;
      }
      case 'skip-round': this.closePause(); if (this.canSkipRounds()) this.match?.skipRound(); break;
      case 'admin-mute': this.client?.send({ t: 'admin-cmd', c: 'mute', key: el.dataset.key }); sfx.click(); break;
      case 'admin-kick': this.client?.send({ t: 'admin-cmd', c: 'kick', key: el.dataset.key }); sfx.click(); break;
      case 'suggest': this.show('suggest'); this.el('sg-status').textContent = ''; break;
      case 'sg-send': this.sendSuggestion(); break;
      case 'sg-copy': this.copySuggestion(); break;
      case 'settings': this.show('settings'); break;
      case 'back': if (this.screen === 'lobby' && this.net) this.stopHosting(); this.show('title'); break;
      case 'quality': {
        const order: Quality[] = ['low', 'medium', 'high'];
        const q = order[(order.indexOf(this.r.quality) + 1) % 3];
        this.r.applyQuality(q); localStorage.setItem('kp-quality', q);
        this.renderSettings(); this.renderPause(); break;
      }
      case 'sound': setSfx(!sfxOn()); this.renderSettings(); this.renderPause(); break;
      // lobby
      case 'set': this.changeSetting(el.dataset.key!, Number(el.dataset.dir || 1)); break;
      case 'bot-team': this.cycleBotTeam(Number(el.dataset.i)); break;
      case 'start': this.startMatch(); break;
      case 'me': {
        const p = this.players.find((x) => x.deviceId === el.dataset.dev);
        if (p) this.changeMine(p, 1);
        break;
      }
      case 'look': {
        // Clicking a costume row: select that slot and change it.
        const p = this.players.find((x) => x.deviceId === el.dataset.dev);
        const k = el.dataset.slot as SlotKey;
        if (p) { p.slot = Math.max(0, SLOTS.findIndex((x) => x.key === k)); this.cycleLook(p, k, Number(el.dataset.dir || 1)); }
        break;
      }
      case 'leave': this.leave(el.dataset.dev!); break;
      case 'set-layout': {
        const dev = allDevices().find((x) => x.id === el.dataset.dev);
        if (dev?.layout) { setLayout(dev, el.dataset.l as PadLayout); sfx.click(); }
        if (this.screen === 'settings') this.renderSettings(); else this.renderLobby();
        break;
      }
      case 'layout': {
        const dev = allDevices().find((x) => x.id === el.dataset.dev);
        if (dev?.layout) { setLayout(dev, cycle(PAD_LAYOUTS, dev.layout)); this.renderLobby(); }
        break;
      }
      case 'ctl-layout': this.controlsLayout = el.dataset.l as PadLayout; this.renderControls(); break;
      // pause
      case 'keys-open': this.keysOpen = !this.keysOpen; captureKey(null); this.binding = null; sfx.click(); this.renderSettings(); break;
      case 'keys-reset': resetKeys(); captureKey(null); this.binding = null; sfx.click(); this.renderSettings(); break;
      case 'key-bind': {
        const id = el.dataset.kb as KbId, a = el.dataset.k as KeyAction;
        this.binding = `${id}:${a}`;
        captureKey((code) => {
          this.binding = null;
          if (code !== 'Escape' || a === 'pause') { bindKey(id, a, code); sfx.join(); }
          this.renderSettings();
        });
        sfx.click(); this.renderSettings();
        break;
      }
      case 'pad-setup': {
        this.padSetup = { dev: el.dataset.dev!, step: 0, map: padMapOf(el.dataset.dev!) };
        capturePadButton(this.padSetup.dev, (b) => this.padNext(b));
        sfx.click(); this.renderSettings(); break;
      }
      case 'pad-skip': this.padNext(null); break;
      case 'pad-cancel': this.padSetup = null; capturePadButton(null); sfx.click(); this.renderSettings(); break;
      case 'pad-reset': { const dev = allDevices().find((x) => x.id === el.dataset.dev); if (dev?.padName) setPadMap(dev.padName, null); sfx.click(); this.renderSettings(); break; }
      case 'names': toggleNames(); sfx.click(); this.renderSettings(); this.renderPause(); break;
      case 'sim': el.blur(); this.match?.sim(); break;
      case 'resume': this.closePause(); break;
      case 'restart': this.closePause(); this.startMatch(this.lastRoster); break;
      case 'to-lobby': this.endGame(); this.net?.broadcast({ t: 'lobby-screen' }); this.show('lobby'); break;
      case 'to-title': this.endGame(); this.stopHosting(); this.show('title'); break;
      // results
      case 'rematch': this.startMatch(this.lastRoster); break;
    }
  }

  // ---------------- lobby ----------------

  private isJoined(id: string) { return this.players.some((p) => p.deviceId === id); }

  private rows(): string[] {
    const r = ['me', 'mode'];
    if (this.cfg.mode !== 'horde') r.push('rounds');
    // Same order as the rows on screen, so up / down on a controller visits every one of them.
    r.push('bots', 'difficulty');
    r.push('takeover', 'size');
    if (this.cfg.mode === 'crews') r.push('teams');
    r.push('arena');
    if (this.net) r.push('public');
    r.push('start');
    return r;
  }

  private lobbyInput(devs: Device[]) {
    let dirty = false;
    for (const d of devs) {
      const p = this.players.find((x) => x.deviceId === d.id);
      if (!p) {
        if (d.anyPressed && !d.menu.back && this.players.length < MAX) { this.join(d); dirty = true; }
        else if (d.menu.back && this.players.length === 0) { this.stopHosting(); this.show('title'); return; }
        continue;
      }
      const rows = this.rows();
      // Only the first player on this computer changes the match settings (mode, arena, bots…);
      // everyone else stays on their own fighter (color and costume).
      const first = p === this.players.find((x) => !x.remote);
      p.row = first ? Math.min(p.row, rows.length - 1) : 0;
      if (d.menu.back) { this.leave(d.id); return; }
      if (d.menu.start) { this.startMatch(); return; }
      if (first && d.menu.down) { p.row = (p.row + 1) % rows.length; dirty = true; sfx.click(); }
      if (first && d.menu.up) { p.row = (p.row - 1 + rows.length) % rows.length; dirty = true; sfx.click(); }
      const row = rows[p.row];
      const dir = d.menu.right ? 1 : d.menu.left ? -1 : 0;
      if (dir) {
        sfx.click();
        if (row === 'me') this.changeMine(p, dir);
        else if (row !== 'start') this.changeSetting(row, dir);
        dirty = true;
      }
      if (d.select && d.layout) { setLayout(d, cycle(PAD_LAYOUTS, d.layout)); sfx.click(); dirty = true; }
      // Costume: Y picks the next slot (head, face, top, bottom, gloves, suit), A / X change it forward / back.
      if (d.menu.x) { this.cycleLook(p, SLOTS[p.slot].key, -1, false); sfx.click(); dirty = true; }
      if (d.menu.y) { p.slot = (p.slot + 1) % SLOTS.length; this.touchLook(p); sfx.click(); dirty = true; }
      if (d.menu.confirm) {
        if (row === 'start') { this.startMatch(); return; }
        if (row === 'arena' && this.cfg.arena === 'playlist' && p === this.players.find((x) => !x.remote)) { this.show('maps'); return; }
        if (row === 'me') { this.cycleLook(p, SLOTS[p.slot].key, 1, false); sfx.click(); dirty = true; }
        else { this.changeSetting(row, 1); dirty = true; }
      }
    }
    if (dirty) this.renderLobby();
  }

  private join(d: Device) { this.addPlayer(d.id); }

  private addPlayer(deviceId: string, remote?: string, remoteLook?: unknown) {
    const used = new Set(this.players.map((p) => p.color));
    // The first player on this computer is the account owner: they get the account's name and saved look.
    const owner = !remote && !this.players.some((p) => p.owner);
    const acct = owner ? this.accounts.acct : null;
    const look = checkLook(remote ? remoteLook : acct?.look, this.wardrobeOf(deviceId), colorsFor(this.completeOf(deviceId)));
    const color = look.color !== undefined && !used.has(look.color) ? look.color : PALETTE.find((c) => !used.has(c)) ?? PALETTE[0];
    const teamCounts = [0, 1, 2, 3].map((t) => this.players.filter((p) => p.team === t).length);
    const team = teamCounts.indexOf(Math.min(...teamCounts.slice(0, Math.max(2, this.crewTeams))));
    const n = this.players.length;
    this.players.push({ deviceId, remote, name: acct?.name ?? '', custom: !!acct, team, ...START_LOOKS[n % START_LOOKS.length], gloves: 'none', suit: 'none', facial: 'none', slot: 0, row: 0, owner, ...look, color });
    this.bots = Math.min(this.bots, MAX - this.players.length);
    sfx.join();
  }

  private leave(id: string) {
    this.players = this.players.filter((p) => p.deviceId !== id);
    this.renderLobby();
  }

  private changeMine(p: LobbyPlayer, dir: number) {
    if (this.cfg.mode === 'brawl' || this.cfg.mode === 'hill' || this.cfg.mode === 'horde') { // (Horde: the team wears the top player's color)
      // Skip colors other players already have: no two players share a color in Brawl (or King of the Hill).
      const taken = new Set(this.players.filter((o) => o !== p).map((o) => o.color));
      let c = p.color;
      const colors = colorsFor(this.completeOf(p.deviceId));
      for (let i = 0; i < colors.length; i++) { c = cycle(colors, c, dir); if (!taken.has(c)) break; }
      p.color = c;
      if (p.owner) this.accounts.saveLook({ color: c });
    } else if (this.cfg.mode === 'crews') {
      p.team = (p.team + dir + 4) % 4;
    } else if (this.cfg.mode === 'ctf') {
      p.team = (p.team + 1) % 2; // Red or Blue
    }
    this.renderLobby();
  }

  // What a computer can wear: its achievements' rewards, or all of them for the developer (only the clothes:
  // the achievements themselves and the Completionist tag still have to be earned).
  private wardrobeOf(deviceId: string): AchievementId[] {
    const dev = deviceId.startsWith('net:') ? this.adminPeers.has(deviceId.split(':')[1]) : this.admin.valid;
    return dev ? [...ACHIEVEMENT_IDS] : this.achievementsOf(deviceId);
  }
  private completeOf(deviceId: string): boolean {
    if (!deviceId.startsWith('net:')) return this.accounts.complete();
    const peer = deviceId.split(':')[1];
    return hasAll(this.peerAch.get(peer) ?? []) && this.peerComplete.get(peer) !== false;
  }
  private achievementsOf(deviceId: string): AchievementId[] { return deviceId.startsWith('net:') ? this.peerAch.get(deviceId.split(':')[1]) ?? [] : this.accounts.achievements(); }
  // Someone on this computer earned an achievement.
  private earn(id: AchievementId) {
    if (!this.accounts.earn(id)) return;
    const a = ACHIEVEMENTS[id];
    this.notify(`${a.icon} Achievement: <b>${a.name}</b>!<br>You unlocked: ${a.reward}`, [['OK', 'notify-close']]);
    sfx.win();
    if (this.accounts.complete() && !this.wasComplete) this.notify(`🌟 You earned EVERY achievement! You got the ${badges(['completionist'])} tag: ${TAGS.completionist.perm}.`, [['OK', 'notify-close']]);
    this.wasComplete = this.accounts.complete();
    if (this.screen === 'achievements') this.renderAchievements();
  }
  // Achievements that count things on the account.
  private checkAchievements() {
    const a = this.accounts.acct; if (!a) return;
    const have = this.accounts.achievements();
    for (const id of ACHIEVEMENT_IDS) {
      const p = ACHIEVEMENTS[id].progress?.(a, ARENAS.length);
      if (p && p[0] >= p[1] && !have.includes(id)) this.earn(id);
    }
    // Completionist back after catching up on something new (like the new maps for World Tour).
    const now = this.accounts.complete();
    if (now && this.wasComplete === false) this.notify(`🌟 You're a ${badges(['completionist'])} again!`, [['OK', 'notify-close']]);
    this.wasComplete = now;
  }
  // Capture the Flag plays only its own maps; every other mode can play every map, those included (user request).
  private arenaFits(a: (typeof ARENAS)[number]) { return this.cfg.mode !== 'ctf' || !!a.ctfOnly; }
  private playlist() { return (this.cfg.playlist ?? []).map((id) => ARENAS.find((a) => a.id === id)).filter((a): a is (typeof ARENAS)[number] => !!a && this.arenaFits(a)); }
  private arenaLabel() {
    if (this.cfg.arena === 'random') return 'Random';
    if (this.cfg.arena === 'playlist') { const n = this.playlist().length; return n ? `🔁 My maps (${n})` : '🔁 My maps (none)'; }
    return ARENAS.find((a) => a.id === this.cfg.arena)?.name ?? 'Random';
  }
  // Pick several maps to cycle through, one per round (user request).
  private renderMaps() {
    const on = new Set(this.cfg.playlist ?? []);
    this.panels.maps.innerHTML = `<h2>Pick maps</h2><div class="hint">The match goes through the picked maps in order, one per round${this.cfg.mode === 'horde' ? ' (one per wave)' : ''}, then starts over.</div>
      <div class="map-pick">${ARENAS.filter((a) => this.arenaFits(a)).map((a) => `<button class="ui-clickable map-opt${on.has(a.id) ? ' on' : ''}" data-act="map-toggle" data-id="${a.id}" title="${esc(a.hazard)}">${on.has(a.id) ? '✅' : '⬜'} ${esc(a.name)}</button>`).join('')}</div>
      <div class="map-btns"><button class="ui-clickable tiny" data-act="maps-all">All</button><button class="ui-clickable tiny" data-act="maps-none">None</button><button class="ui-clickable big" data-act="maps-done">Done (${this.playlist().length} picked)</button></div>`;
    this.focus.maps.draw();
  }

  private renderAchievements() {
    const a = this.accounts.acct, have = this.accounts.achievements();
    // Completion: earned = 100%; counted ones show how far along you are; one-time ones are 0% until done.
    const pct = (id: AchievementId) => {
      if (have.includes(id)) return 100;
      const p = a ? ACHIEVEMENTS[id].progress?.(a, ARENAS.length) : undefined;
      return p ? Math.min(99, Math.floor((p[0] / Math.max(1, p[1])) * 100)) : 0;
    };
    const met = stillMet(have, a, ARENAS.length);
    // Earned, but it's been made harder since (new maps for World Tour): still yours, but Completionist waits for it.
    const behind = (id: AchievementId) => { if (!have.includes(id) || met.includes(id)) return ''; const p = ACHIEVEMENTS[id].progress!(a!, ARENAS.length); return `<div class="ach-pct">🆕 Something new to do: ${p[0]} of ${p[1]} for Completionist</div>`; };
    const box = (icon: string, name: string, how: string, reward: string, got: boolean, done: number, extra = '') => `<div class="stat-box ach${got ? ' got' : ''}"><div class="stat-title">${got ? '✅' : '🔒'} ${icon} ${name}</div><div>${got ? how : 'How to get it: ???'}</div><div><b>Unlocks: ${reward}</b></div><div class="ach-pct">${done}% complete</div>${extra}</div>`;
    this.panels.achievements.innerHTML = `<h2>Achievements</h2><div>${have.length} of ${ACHIEVEMENT_IDS.length} earned</div>
      ${a ? '' : '<p>Make an account on the Friends screen: achievements that count things need one.</p>'}
      <div class="stat-grid">${ACHIEVEMENT_IDS.map((id) => { const x = ACHIEVEMENTS[id]; return box(x.icon, x.name, x.how, x.reward, have.includes(id), pct(id), behind(id)); }).join('')}
      ${box('🌟', 'Completionist', 'Earn every achievement', badges(['completionist']) + ' tag: rainbow chat, a rainbow trail and 9 extra colors (gold, silver, bronze, black, crimson, navy, lime, magenta, sky)', hasAll(met), Math.floor((ACHIEVEMENT_IDS.filter((id) => met.includes(id)).length / ACHIEVEMENT_IDS.length) * 100))}</div>
      <button class="ui-clickable back-btn" data-act="back">◀ Back</button>`;
    this.focus.achievements.draw();
  }

  private cycleLook(p: LobbyPlayer, what: string, dir: number, render = true) {
    const slot = SLOTS.find((x) => x.key === what);
    if (slot) (p as any)[slot.key] = cycle((slot.items as string[]).filter((x) => canWear(slot.key, x, this.wardrobeOf(p.deviceId))), (p as any)[slot.key], dir);
    if (p.owner) this.accounts.saveLook(costumeOf(p));
    this.touchLook(p);
    if (render) this.renderLobby();
  }

  private changeSetting(key: string, dir: number) {
    const cyc = <T,>(list: T[], v: T) => list[(list.indexOf(v) + dir + list.length) % list.length];
    if (key === 'mode') {
      this.cfg.mode = cyc<Mode>(['brawl', 'crews', 'ctf', 'horde', 'hill'], this.cfg.mode);
      // Capture the Flag: only Red and Blue, and only maps that stay put.
      if (this.cfg.mode === 'ctf') { for (const p of this.players) p.team %= 2; this.botTeamOverride = this.botTeamOverride.map((t) => t % 2); }
      // Capture the Flag only has its own maps: an arena that isn't one goes back to Random.
      { const a = ARENAS.find((x) => x.id === this.cfg.arena); if (a && !this.arenaFits(a)) this.cfg.arena = 'random'; }
    }
    if (key === 'rounds' && this.cfg.mode === 'ctf') { this.cfg.ctfCaps = Math.max(1, Math.min(10, (this.cfg.ctfCaps ?? 3) + dir)); localStorage.setItem('kp-ctf', String(this.cfg.ctfCaps)); }
    else if (key === 'rounds' && this.cfg.mode === 'hill') { this.cfg.hillPoints = cyc([30, 45, 60, 90, 120], this.cfg.hillPoints ?? 60); localStorage.setItem('kp-hill', String(this.cfg.hillPoints)); }
    else if (key === 'rounds') this.cfg.roundsToWin = Math.max(1, Math.min(10, this.cfg.roundsToWin + dir));
    if (key === 'bots') this.bots = Math.max(0, Math.min(MAX - this.players.length, this.bots + dir));
    if (key === 'difficulty') this.cfg.difficulty = cyc<Difficulty>(['easy', 'normal', 'hard'], this.cfg.difficulty);
    if (key === 'arena') this.cfg.arena = cyc(['random', 'playlist', ...ARENAS.filter((a) => this.arenaFits(a)).map((a) => a.id)], this.cfg.arena);
    if (key === 'public' && this.net) {
      const on = !this.net.publicPeer;
      this.publicBusy = true;
      this.net.setPublic(on).then((ok) => { this.publicBusy = false; this.renderLobby(ok ? '' : 'All public spots are taken right now. Try again later, or share the code.'); });
    }
    if (key === 'size') { this.cfg.randomSize = !this.cfg.randomSize; localStorage.setItem('kp-size', this.cfg.randomSize ? '1' : '0'); }
    if (key === 'takeover' && this.cfg.mode !== 'hill' && this.cfg.mode !== 'ctf') { this.cfg.takeover = !this.cfg.takeover; localStorage.setItem('kp-takeover', this.cfg.takeover ? '1' : '0'); }
    if (key === 'teams') { this.crewTeams = Math.max(2, Math.min(4, ((this.crewTeams - 2 + dir + 3) % 3) + 2)); this.botTeamOverride = []; }
    localStorage.setItem('kp-mode', this.cfg.mode);
    localStorage.setItem('kp-rounds', String(this.cfg.roundsToWin));
    localStorage.setItem('kp-bots', String(this.bots));
    localStorage.setItem('kp-diff', this.cfg.difficulty);
    localStorage.setItem('kp-arena', this.cfg.arena);
    localStorage.setItem('kp-crewteams', String(this.crewTeams));
    this.renderLobby();
  }

  private cycleBotTeam(i: number) {
    const teams = this.botTeams();
    this.botTeamOverride[i] = (teams[i] + 1) % (this.cfg.mode === 'ctf' ? 2 : 4);
    this.renderLobby();
  }

  // Bot teams in Crews: manual picks first, then fill whichever team is smallest.
  private botTeams(): number[] {
    const counts = [0, 0, 0, 0];
    for (const p of this.players) counts[this.cfg.mode === 'ctf' ? p.team % 2 : p.team]++;
    const allowed = new Set<number>();
    const nTeams = this.cfg.mode === 'ctf' ? 2 : this.crewTeams; // Capture the Flag: always Red and Blue
    for (let t = 0; t < nTeams; t++) allowed.add(t);
    for (const p of this.players) allowed.add(this.cfg.mode === 'ctf' ? p.team % 2 : p.team);
    const out: number[] = [];
    for (let i = 0; i < this.bots; i++) if (this.botTeamOverride[i] !== undefined) counts[this.botTeamOverride[i]]++;
    for (let i = 0; i < this.bots; i++) {
      if (this.botTeamOverride[i] !== undefined) { out.push(this.cfg.mode === 'ctf' ? this.botTeamOverride[i] % 2 : this.botTeamOverride[i]); continue; }
      let best = -1;
      for (const t of allowed) if (best < 0 || counts[t] < counts[best]) best = t;
      counts[best]++;
      out.push(best);
    }
    return out;
  }

  private buildRoster(): RosterEntry[] {
    const roster: RosterEntry[] = this.players.map((p) => { const pw = this.powersOf(p); return { name: this.nameOf(p), color: p.color, team: p.team, isBot: false, deviceId: p.deviceId, hat: p.hat, face: p.face, outfit: p.outfit, bottom: p.bottom, gloves: p.gloves, suit: p.suit, facial: p.facial, royal: !!pw?.royal, strongGrip: !!pw?.grip, dev: this.isAdminPlayer(p), tags: this.tagsOf(p), trail: trailOf(this.tagsOf(p), this.styleOf(p)) }; });
    const used = new Set(roster.map((e) => e.color));
    const bt = this.botTeams();
    for (let i = 0; i < this.bots; i++) {
      const color = BOT_COLORS[i % BOT_COLORS.length]; // bots' own colors (user request)
      used.add(color);
      roster.push({ name: BOT_NAMES[i], color, team: bt[i], isBot: true, ...BOT_LOOKS[i] });
    }
    if (this.cfg.mode === 'brawl' || this.cfg.mode === 'hill') roster.forEach((e, i) => (e.team = i)); // everyone for themselves
    if (this.cfg.mode === 'horde') roster.forEach((e) => (e.team = 0));
    if (this.cfg.mode === 'ctf') roster.forEach((e) => (e.team %= 2));
    return roster;
  }

  private startProblem(): string {
    if (!this.players.length) return this.net ? 'Waiting for players: share the room code, or press a button to join here too' : 'Press a button on a controller (or Space) to join';
    const total = this.players.length + this.bots;
    if (this.cfg.mode !== 'horde' && total < 2) return 'Add a computer player or another player';
    if (this.cfg.mode === 'crews') {
      const teams = new Set(this.buildRoster().map((e) => e.team));
      if (teams.size < 2) return 'Crews needs at least 2 teams with someone on them';
    }
    if (this.cfg.mode === 'ctf') {
      const teams = new Set(this.buildRoster().map((e) => e.team));
      if (teams.size < 2) return 'Capture the Flag needs someone on Red and on Blue (add a computer player)';
    }
    return '';
  }

  private startMatch(roster?: RosterEntry[]) {
    if (!roster) {
      const problem = this.startProblem();
      if (problem) { this.renderLobby(problem); return; }
      // Keep typed names.
      this.panels.lobby.querySelectorAll<HTMLInputElement>('input[data-dev]').forEach((inp) => {
        const p = this.players.find((x) => x.deviceId === inp.dataset.dev);
        if (p) this.takeTyped(p, inp.value, inp.dataset.auto);
      });
      roster = this.buildRoster();
    }
    this.lastRoster = roster;
    this.endGame();
    this.stopDemo();
    const net = this.net;
    net?.broadcast({ t: 'start' });
    let outs = 0; // times the account owner went out this match (for Untouchable)
    const mode = this.cfg.mode, toWin = this.cfg.roundsToWin;
    const look = teamMode(this.cfg.mode) || this.cfg.mode === 'horde' ? this.teamLook() : null;
    this.match = new Match(this.r, { ...this.cfg, teamColors: look?.colors, teamNames: look?.names }, roster, (res) => { const me = roster.find((e) => !e.isBot && !e.deviceId?.startsWith('net:')); if (me && outs === 0 && toWin >= 3 && (mode === 'brawl' || mode === 'crews') && res.winners?.includes(me.name)) this.earn('untouchable'); net?.broadcast({ t: 'end', title: res.title, lines: res.lines, winners: res.winners, wave: res.wave }); this.recordStats(res.winners, roster.find((e) => !e.isBot && !e.deviceId?.startsWith('net:'))?.name, this.cfg.mode, res.wave); this.showResults(res.title, res.lines); },
      net ? { emit: (ev) => net.broadcast(ev), netInput: (id) => net.inputs.get(id) } : undefined);
    // Knockouts / times out / rounds won count for the account owner (the first player on this computer).
    const owner = roster.find((e) => !e.isBot && !e.deviceId?.startsWith('net:'))?.deviceId;
    this.match.onAchieve = (id, dev) => {
      if (!dev.startsWith('net:')) { this.earn(id); return; }
      const peer = dev.split(':')[1];
      this.peerAch.set(peer, [...new Set([...(this.peerAch.get(peer) ?? []), id])]);
      net?.send(peer, { t: 'achieve', id });
    };
    this.match.onStat = (what, dev) => { if (owner && dev === owner) { this.accounts.count(what); if (what === 'outs') outs++; } };
    this.show('game');
  }

  private endGame() {
    this.match?.dispose();
    this.match = null;
    this.startDemo();
  }

  // Account stats: one more match, and a win if the account owner (first player on this computer) was on the winning side.
  private recordStats(winners: string[] | undefined, ownerName: string | undefined, mode: string, wave = 0) {
    if (!ownerName || !this.accounts.acct) return;
    this.accounts.recordMatch(mode, !!winners?.includes(ownerName), wave);
  }

  private showResults(title: string, lines: string[]) {
    this.el('res-title').textContent = title;
    this.el('res-lines').innerHTML = lines.map((l) => `<div>${esc(l)}</div>`).join('');
    sfx.win();
    this.show('results');
  }

  private renderLobby(problem = '') {
    if (this.screen !== 'lobby') return;
    // Keep anything typed into the name boxes before redrawing.
    this.panels.lobby.querySelectorAll<HTMLInputElement>('input[data-dev]').forEach((inp) => {
      const p = this.players.find((x) => x.deviceId === inp.dataset.dev);
      if (p) this.takeTyped(p, inp.value, inp.dataset.auto);
    });
    const rows = this.rows();
    const cursorsOn = (row: string) => this.players.filter((p) => !p.remote && rows[p.row] === row)
      .map((p) => `<span class="cursor" style="--c:${hex(p.color)}">P${this.players.indexOf(p) + 1}</span>`).join('');
    const arenaName = this.arenaLabel();
    const modeDesc = { brawl: 'Everyone for themselves. Last one standing wins the round.', crews: 'Up to 4 teams. Last crew standing wins the round.', ctf: 'Red vs Blue. Grab the other team\'s flag and bring it to your base while your own flag is home. Knocked out of the arena? You\'re back at your base in 5 s.', horde: 'Team up against waves of goons. A boss every 5th wave.', hill: 'Stand on the hill alone to score a point a second. First to the target wins. The hill moves!' }[this.cfg.mode];
    const setting = (key: string, label: string, value: string) => `
      <div class="row" data-row="${key}">
        <span class="lbl">${label}</span>
        <span class="val"><button class="arrow ui-clickable" data-act="set" data-key="${key}" data-dir="-1">◀</button><b>${value}</b><button class="arrow ui-clickable" data-act="set" data-key="${key}" data-dir="1">▶</button></span>
        <span class="cursors">${cursorsOn(key)}</span>
      </div>`;
    let html = `<h2>Lobby</h2>`;
    if (this.net) html += `<div class="room">Room code<b>${this.net.code}</b>· ${this.net.count()} online · ${this.net.publicPeer ? '🌍 public: anyone can find this game' : 'share the code so friends can join'}</div>`;
    html += `<div class="lobby-grid"><div class="settings">`;
    // The hat / face / outfit buttons, if every local player uses the same ones; otherwise each card shows its own.
    const local = this.players.filter((p) => !p.remote).map((p) => this.lookKeys(p.deviceId));
    const same = local.length > 0 && local.every((k) => k.hat === local[0].hat && k.face === local[0].face && k.outfit === local[0].outfit);
    const chip = (k: 'hat' | 'face' | 'outfit', what: string) => `<span class="hint-chip">${same ? `<kbd>${local[0][k]}</kbd>` : ''}${what}</span>`; // hat key = change, face key = back, outfit key = next part
    html += `<div class="row me-row" data-row="me"><span class="lbl">Your fighter</span><span class="chips">${
      this.cfg.mode === 'horde' ? '<span class="hint-chip">◀ ▶ color</span>' : `<span class="hint-chip">◀ ▶ ${teamMode(this.cfg.mode) ? 'team' : 'color'}</span>`}${chip('outfit', 'next part')}${chip('hat', 'change')}${chip('face', 'back')}</span><span class="cursors">${cursorsOn('me')}</span></div>`;
    const p1 = this.players.find((x) => !x.remote);
    if (this.players.filter((x) => !x.remote).length > 1 && p1) html += `<div class="mode-desc">Only P${this.players.indexOf(p1) + 1} can change the settings below.</div>`;
    html += setting('mode', 'Mode', { brawl: 'Brawl', crews: 'Crews', ctf: 'Capture the Flag', horde: 'Horde', hill: 'King of the Hill' }[this.cfg.mode]);
    html += `<div class="mode-desc">${modeDesc}</div>`;
    if (this.cfg.mode === 'hill') html += setting('rounds', 'Points to win', String(this.cfg.hillPoints ?? 60));
    else if (this.cfg.mode === 'ctf') html += setting('rounds', 'Captures to win', String(this.cfg.ctfCaps ?? 3));
    else if (this.cfg.mode !== 'horde') html += setting('rounds', 'Rounds to win', String(this.cfg.roundsToWin));
    html += setting('bots', 'Bots', `${this.bots}`);
    html += setting('difficulty', 'Bot difficulty', this.cfg.difficulty[0].toUpperCase() + this.cfg.difficulty.slice(1));
    // Always listed (user report: it looked like Random sizes had replaced it), but people come back in Hill and CTF, so it isn't used there.
    html += setting('takeover', 'Take over a bot', this.cfg.mode === 'hill' || this.cfg.mode === 'ctf' ? 'Not in this mode' : this.cfg.takeover ? '🎮 On' : 'Off');
    if (this.cfg.mode !== 'hill' && this.cfg.mode !== 'ctf' && this.cfg.takeover) html += `<div class="mode-desc">When you're out, you take over a bot that's still in${this.cfg.mode === 'brawl' ? '' : ' on your side'}.</div>`;
    html += setting('size', 'Random sizes', this.cfg.randomSize ? '🎲 On' : 'Off');
    if (this.cfg.randomSize) html += `<div class="mode-desc">Everyone is a random size each time they spawn: regular, baby, big man, or very rarely boss-sized.</div>`;
    if (this.cfg.mode === 'crews') html += setting('teams', 'Bot teams', `${this.crewTeams}`);
    html += setting('arena', 'Arena', arenaName ?? 'Random');
    if (this.cfg.arena === 'playlist') {
      const names = this.playlist().map((a) => a.name);
      html += `<div class="mode-desc">${names.length ? `🔁 ${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? ` +${names.length - 4} more` : ''}` : 'No maps picked: random ones'} <button class="tiny ui-clickable" data-act="maps">Pick maps…</button></div>`;
    }
    if (this.net) html += setting('public', 'Public game', this.publicBusy ? '…' : this.net.publicPeer ? '🌍 On' : 'Off');
    html += `<div class="row start-row" data-row="start"><button class="big ui-clickable" data-act="start">Start match</button><span class="cursors">${cursorsOn('start')}</span></div>`;
    const prob = problem || this.startProblem();
    html += `<div class="problem">${esc(prob)}</div>`;
    html += `</div><div class="cards-col"><div class="cards">`;
    const bt = teamMode(this.cfg.mode) ? this.botTeams() : [];
    const tl = this.teamLook();
    this.players.forEach((p, i) => {
      const color = teamMode(this.cfg.mode) ? tl.colors[this.cfg.mode === 'ctf' ? p.team % 2 : p.team] : this.cfg.mode === 'horde' ? tl.colors[0] : p.color;
      const img = previewImage({ color, hat: p.hat, face: p.face, outfit: p.outfit, bottom: p.bottom, gloves: p.gloves, suit: p.suit, facial: p.facial });
      html += `<div class="card" style="--c:${hex(color)}">
        <img class="avatar ui-clickable" data-act="me" data-dev="${p.deviceId}" src="${img}" alt="" />
        <input class="name ui-clickable" data-dev="${p.deviceId}" value="${esc(this.nameOf(p))}" data-auto="${esc(p.custom ? '' : this.nameOf(p))}" maxlength="16" />
        ${this.isAdminPlayer(p) ? '<div class="royal dev-badge">🛡️ Developer</div>' : ''}${badges(this.tagsOf(p))}${p.remote && this.mutedPeers.has(p.deviceId.split(':')[1]) ? '<div class="dev">🔇 Muted</div>' : ''}${isRoyalName(this.nameOf(p)) ? '<div class="royal">👑 Royal headbutt unlocked</div>' : ''}${this.lookNow(p)}
        <button class="tiny ui-clickable" data-act="leave" data-dev="${p.deviceId}">Leave</button>
      </div>`;
    });
    for (let i = 0; i < this.bots; i++) {
      const color = teamMode(this.cfg.mode) ? tl.colors[bt[i]] : this.cfg.mode === 'horde' ? tl.colors[0] : BOT_COLORS[i % BOT_COLORS.length];
      const teamLine = teamMode(this.cfg.mode) ? `<button class="team tiny ui-clickable" data-act="bot-team" data-i="${i}" style="color:${hex(tl.colors[bt[i]])}">${tl.names[bt[i]]} ${this.cfg.mode === 'ctf' ? 'Team' : 'Crew'} ⟳</button>` : '';
      const img = previewImage({ color, ...BOT_LOOKS[i] });
      html += `<div class="card bot" style="--c:${hex(color)}"><img class="avatar" src="${img}" alt="" />
        <div class="name">${BOT_NAMES[i]}</div>${teamLine}<div class="dev">Computer · ${this.cfg.difficulty}</div></div>`;
    }
    for (let i = this.players.length + this.bots; i < MAX; i++) {
      const first = i === this.players.length + this.bots;
      html += `<div class="card empty${first ? ' first' : ''}"><div class="plus">+</div>${first ? '<div class="join">Press any button<br/>to join</div>' : ''}</div>`;
    }
    html += `</div><div class="lobby-tips">
      <span><b>Join</b> any controller button · Space or / on the keyboard</span>
      <span><b>Leave</b> B · Esc</span><span><b>Start</b> Start · +</span>
      <span><b>Controller type</b> buttons on your card, or Settings</span></div>`;
    html += `</div></div><button class="ui-clickable back-btn" data-act="back">◀ Back</button>`;
    // Redrawing while someone is typing a name must not move their cursor or change their text.
    const typing = keepTyping(this.panels.lobby, 'data-dev');
    const scrollX = this.panels.lobby.querySelector('.cards')?.scrollLeft ?? 0; // the cards row scrolls sideways: keep its place
    this.panels.lobby.innerHTML = html;
    typing?.();
    { const row = this.panels.lobby.querySelector('.cards'); if (row) row.scrollLeft = scrollX; }
    for (const p of this.players) {
      if (!p.remote) this.panels.lobby.querySelector(`[data-row="${rows[p.row]}"]`)?.classList.add('active');
    }
    this.net?.broadcast({ t: 'lobby', s: this.lobbyState() });
  }

  // A player's name: what they typed, or else their color ("Pink"; in Crews the team: "Red", "Red 2").
  nameOf(p: LobbyPlayer): string {
    if (p.custom && p.name.trim()) return p.name;
    if (teamMode(this.cfg.mode)) {
      const mates = this.players.filter((o) => o.team === p.team && !(o.custom && o.name.trim()));
      const i = mates.indexOf(p);
      return this.teamLook().names[this.cfg.mode === 'ctf' ? p.team % 2 : p.team] + (i > 0 ? ' ' + (i + 1) : '');
    }
    return COLOR_NAMES[p.color] ?? 'Player';
  }

  // `auto` is the color name the box was showing; if it's unchanged, the name keeps following the color.
  private takeTyped(p: LobbyPlayer, value: string, auto?: string) {
    const v = value.trim().slice(0, 16);
    if (!v) { p.custom = false; return; }
    if (v === auto || v === this.nameOf(p)) return;
    p.name = v; p.custom = true;
  }

  // One button per costume slot (icon + what's on). The selected slot is highlighted for local players.
  // Under the name there's only the tags now (user request): while someone changes their look, one line shows which
  // part and what it is for a couple of seconds, then it goes away again.
  private lookNow(p: LobbyPlayer) {
    if (!p.lookT || performance.now() - p.lookT > 2500) return '';
    const sl = SLOTS[p.slot];
    return `<div class="look-now">${sl.icon} ${sl.label}: <b>${sl.names[(p as any)[sl.key] ?? 'none'] ?? '?'}</b></div>`;
  }
  private touchLook(p: LobbyPlayer) {
    p.lookT = performance.now();
    clearTimeout(this.lookTimer);
    this.lookTimer = window.setTimeout(() => { if (this.screen === 'lobby') this.renderLobby(); }, 2600);
  }

  private costumeRows(p: { [k: string]: any; slot?: number }, attrs: (k: SlotKey) => string, showSel: boolean) {
    const suit = p.suit && p.suit !== 'none';
    return SLOTS.map((sl, i) => {
      const covered = suit && (sl.key === 'hat' || sl.key === 'outfit' || sl.key === 'bottom' || (p.suit === 'knight' && sl.key === 'gloves')); // the suit covers these
      return `<button class="look ui-clickable${showSel && p.slot === i ? ' sel' : ''}${covered ? ' covered' : ''}" ${attrs(sl.key)}><span class="look-ic">${sl.icon}</span>${sl.names[p[sl.key] ?? 'none'] ?? '?'}</button>`;
    }).join('');
  }

  // Which buttons change hat / face / outfit for this device.
  private lookKeys(devId: string) {
    const dev = allDevices().find((d) => d.id === devId);
    if (dev?.layout) { const n = BUTTON_NAMES[dev.layout]; return { hat: n.confirm, face: n.headbutt, outfit: n.lift }; }
    return devId === 'kb2' ? { hat: '/', face: 'L', outfit: 'P' } : { hat: '␣', face: 'F', outfit: 'R' };
  }

  // "P1 · Keyboard" or a button to pick the controller type (Xbox / PlayStation / Switch).
  private deviceLine(devId: string, i: number) {
    const dev = allDevices().find((d) => d.id === devId);
    const pl = this.players.find((p) => p.deviceId === devId);
    if (pl?.remote) return `<div class="dev">P${i + 1} · 🌐 ${esc(pl.remote)}</div>`;
    if (!dev?.layout) return `<div class="dev">P${i + 1} · ${esc(dev?.label ?? devId)}</div>`;
    const sel = BUTTON_NAMES[dev.layout].select;
    return `<div class="dev">P${i + 1} · 🎮 controller type <span class="sel-hint">(or ${sel})</span></div>${this.layoutButtons(devId)}`;
  }

  private renderControls() {
    const L = this.controlsLayout, n = BUTTON_NAMES[L];
    const tabs = PAD_LAYOUTS.map((l) => `<button class="tab ui-clickable${l === L ? ' on' : ''}" data-act="ctl-layout" data-l="${l}">${LAYOUT_NAMES[l]}</button>`).join('');
    const k1 = (a: KeyAction) => keyOf('kb1', a), k2 = (a: KeyAction) => keyOf('kb2', a);
    const rows: [string, string, string, string][] = [
      ['Move', 'Left stick', `${k1('up')} ${k1('left')} ${k1('down')} ${k1('right')}`, `${k2('up')} ${k2('left')} ${k2('down')} ${k2('right')}`],
      ['Jump', `${n.jump} (tap)`, k1('jump'), k2('jump')],
      ['Sprint', `Hold ${n.jump} while moving`, `Hold ${k1('jump')} (or ${k1('sprint')})`, `Hold ${k2('jump')} (or ${k2('sprint')})`],
      ['Climb / pull yourself up', `Hold on to something and hold ${n.jump} (swap ${n.armL} / ${n.armR} to climb faster)`, `Hold on, hold ${k1('jump')} (swap ${k1('armL')} / ${k1('armR')})`, `Hold on, hold ${k2('jump')} (swap ${k2('armL')} / ${k2('armR')})`],
      ['Grip', "Runs out if you hold on too long (hands flash red)", '', ''],
      ['Left arm: punch / grab', `${n.armL} (tap / hold)`, `${k1('armL')} or left mouse`, k2('armL')],
      ['Right arm: punch / grab', `${n.armR} (tap / hold)`, `${k1('armR')} or right mouse`, k2('armR')],
      ["Lift (what you're holding)", `Hold ${n.lift}`, k1('lift'), k2('lift')],
      ['Throw', `Hold ${n.lift}, then let go of the arms`, `Hold ${k1('lift')}, let go`, `Hold ${k2('lift')}, let go`],
      ['Throw (while holding something)', 'D-pad up', k1('throw'), k2('throw')],
      ['Headbutt', n.headbutt, k1('headbutt'), k2('headbutt')],
      ['Kick', n.kick, k1('kick'), k2('kick')],
      ['Body slam (run into it to hit harder)', 'D-pad down', k1('slam'), k2('slam')],
      ['Lie down', `Hold ${n.lie}`, k1('duck'), k2('duck')],
      ['Show names', `Hold ${n.names}`, k1('names'), k2('names')],
      ['Pause', n.pause, k1('pause'), k2('pause')],
    ];
    this.el('controls-tabs').innerHTML = tabs;
    this.el('controls-table').innerHTML = `<tr><th></th><th>${LAYOUT_NAMES[L]} controller</th><th>Keyboard (WASD)</th><th>Keyboard (arrows)</th></tr>` +
      rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
  }

  // ---------------- recommendations (sent by email) ----------------

  private suggestionText(): { subject: string; body: string } | null {
    const text = (this.el('sg-text') as HTMLTextAreaElement).value.trim();
    if (!text) { this.el('sg-status').textContent = 'Write your idea first!'; return null; }
    const kind = (this.el('sg-kind') as HTMLSelectElement).value;
    const name = (this.el('sg-name') as HTMLInputElement).value.trim();
    return {
      subject: `Knockout Party idea: ${kind}`,
      body: `${text}\n\n— ${name || 'Anonymous'}\n(Sent from the Knockout Party Recommendations screen)`,
    };
  }

  private sendSuggestion() {
    const sg = this.suggestionText();
    if (!sg) return;
    window.location.href = `mailto:${SUGGEST_EMAIL}?subject=${encodeURIComponent(sg.subject)}&body=${encodeURIComponent(sg.body)}`;
    this.el('sg-status').textContent = 'Your email app should open with your idea filled in. Press send there. Thanks!';
  }

  private async copySuggestion() {
    const sg = this.suggestionText();
    if (!sg) return;
    try {
      await navigator.clipboard.writeText(`To: ${SUGGEST_EMAIL}\nSubject: ${sg.subject}\n\n${sg.body}`);
      this.el('sg-status').textContent = `Copied! Paste it into an email to ${SUGGEST_EMAIL}.`;
    } catch {
      this.el('sg-status').textContent = `Couldn't copy automatically. Email your idea to ${SUGGEST_EMAIL}.`;
    }
  }

  // ---------------- online: hosting ----------------

  private status(text: string) { this.el('online-status').textContent = text; }

  // Online play needs an account. Returns true if there is one; otherwise says so (unless quiet) and offers to make one.
  private needAccount(quiet = false): boolean {
    const ok = !!this.accounts.acct;
    this.el('need-acct').classList.toggle('hidden', ok);
    if (!ok && !quiet) this.status('You need an account to play online. Make one on the Friends screen: it only takes a name.');
    else if (!ok) this.status('You need an account to play online.');
    else if (quiet) this.status('');
    return ok;
  }

  private async hostGame() {
    if (this.net || this.client) return;
    this.status('Starting a room…');
    const net = new NetHost();
    try { await net.start(); } catch (e: any) { this.status(e.message); return; }
    this.net = net;
    net.onJoin = (peer) => {
      if (this.bannedPeers.has(peer)) { net.send(peer, { t: 'kicked' }); setTimeout(() => net.conns.get(peer)?.close(), 300); return; }
      // Ask every newcomer to prove they're the developer (only the real master key can answer).
      const ch = Math.random().toString(36).slice(2) + Date.now();
      this.challenges.set(peer, ch);
      net.send(peer, { t: 'challenge', n: ch });
      sfx.join();
      net.send(peer, { t: 'lobby', s: this.lobbyState() });
      if (this.match && (this.screen === 'game' || this.screen === 'results')) this.syncLateJoiner(peer);
      this.renderLobby();
    };
    net.onLeave = (peer) => {
      this.players = this.players.filter((p) => !p.deviceId.startsWith(`net:${peer}:`));
      this.renderLobby();
    };
    net.onError = (text) => this.renderLobby(text);
    net.onMessage = (peer, m) => this.hostMessage(peer, m);
    net.publicInfo = () => ({
      code: net.code, host: this.players[0] ? this.nameOf(this.players[0]) : 'Host', players: this.players.length + this.bots, max: MAX,
      mode: this.cfg.mode, arena: this.arenaLabel(),
    });
    this.status('');
    this.show('lobby');
  }

  private stopHosting() {
    if (!this.net) return;
    this.net.setPublic(false);
    this.net.close();
    this.net = null;
    this.players = this.players.filter((p) => !p.remote);
  }

  // A friend joined while a match is running: show them the current round right away.
  // The developer's players: a joined player who proved the master key, or our own first player if this browser has it.
  // Team modes (Crews, Capture the Flag, Horde; user request): each team wears the color of its top real player,
  // ranked developer > host > most tags > best tag > random; an all-bot team gets a random color nobody else has.
  // The team is named after its color ("Pink Crew"). Random picks are steady for the session (`teamSeed`).
  private teamSeed = Math.floor(Math.random() * 1e9);
  private teamLook(): { colors: number[]; names: string[] } {
    const mode = this.cfg.mode;
    const teamOf = (p: LobbyPlayer) => (mode === 'horde' ? 0 : mode === 'ctf' ? p.team % 2 : p.team);
    const teams = mode === 'horde' ? [0] : mode === 'ctf' ? [0, 1] : [...new Set([...this.players.map(teamOf), ...this.botTeams()])].sort();
    let seed = this.teamSeed;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const hash = (str: string) => { let h = this.teamSeed; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 1000003; return h; };
    const rank = (p: LobbyPlayer): number[] => {
      const tags = this.tagsOf(p);
      const best = tags.length ? Math.min(...tags.map((t) => TAG_IDS.indexOf(t))) : 99;
      const host = !p.remote && p.owner ? 1 : 0;
      return [this.isAdminPlayer(p) ? 1 : 0, host, tags.length, -best, hash(p.deviceId)];
    };
    const better = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
    // Each team's top player (null for an all-bot team); higher-ranked teams pick first, so they keep their color.
    const tops = teams.map((t) => ({ t, p: this.players.filter((p) => teamOf(p) === t).reduce<LobbyPlayer | null>((a, p) => (!a || better(rank(p), rank(a)) ? p : a), null) }));
    tops.sort((a, b) => (a.p && b.p ? (better(rank(a.p), rank(b.p)) ? -1 : 1) : a.p ? -1 : b.p ? 1 : a.t - b.t));
    const colors: number[] = [...TEAM_COLORS], names: string[] = [...TEAM_NAMES], used = new Set<number>();
    for (const { t, p } of tops) {
      let c = p && !used.has(p.color) ? p.color : -1;
      if (c < 0) { const free = (p ? PALETTE : BOT_COLORS).filter((x) => !used.has(x)); /* an all-bot team wears a bot color */ c = free[Math.floor(rnd() * free.length)] ?? TEAM_COLORS[t]; }
      used.add(c); colors[t] = c; names[t] = COLOR_NAMES[c] ?? TEAM_NAMES[t];
    }
    return { colors, names };
  }

  private isAdminPlayer(p: LobbyPlayer) {
    if (p.remote) return this.adminPeers.has(p.deviceId.split(':')[1]);
    return this.admin.valid && p === this.players.find((x) => !x.remote);
  }
  // The tags of a computer's account owner (its first player).
  private tagsOf(p: LobbyPlayer): TagId[] {
    if (p.remote) return p.deviceId.endsWith(':0') ? this.tagsOfPeer(p.deviceId.split(':')[1]) : [];
    return p.owner ? this.accounts.allTags() : [];
  }
  // A player's tag picks (chat color, trail): the computer's own for local players, what joined players sent.
  private styleOf(p: LobbyPlayer): TagStyle { return p.remote ? this.peerStyle.get(p.deviceId.split(':')[1]) ?? cleanStyle({}) : this.tagStyle; }
  private tagsOfPeer(peer: string): TagId[] { return [...(this.peerTags.get(peer) ?? []), ...(this.completeOf('net:' + peer) ? ['completionist' as const] : [])]; }
  // A moderator (or developer) may act on that player: not on developers, moderators or the host's own players.
  private modMay(peer: string, key: string) {
    if (!key.startsWith('net:')) return false;
    const target = key.split(':')[1];
    return !!this.peerTags.get(peer)?.includes('moderator') && !this.adminPeers.has(target) && !this.peerTags.get(target)?.includes('moderator');
  }
  private mute(key: string) {
    if (!key.startsWith('net:')) return;
    const peer = key.split(':')[1];
    if (this.adminPeers.has(peer)) return;
    if (!this.mutedPeers.delete(peer)) this.mutedPeers.add(peer);
    this.renderLobby();
  }
  private canSkipRounds() { return this.admin.valid || this.accounts.tags.has('tester'); }
  // Developer powers that player has switched on (only the developer's first player gets them).
  private powersOf(p: LobbyPlayer): AdminPrefs | null {
    if (!this.isAdminPlayer(p)) return null;
    if (p.remote) return p.deviceId.endsWith(':0') ? this.adminPeerPrefs.get(p.deviceId.split(':')[1]) ?? null : null;
    return this.admin.prefs;
  }
  // Developer kick (hosting): remove that computer's players, close their connection, don't let them back in.
  private kick(key: string) {
    if (key.startsWith('net:')) {
      const peer = key.split(':')[1];
      if (this.adminPeers.has(peer)) return; // developers can't kick each other
      this.bannedPeers.add(peer);
      this.net?.send(peer, { t: 'kicked' });
      setTimeout(() => this.net?.conns.get(peer)?.close(), 300);
      this.players = this.players.filter((p) => !p.deviceId.startsWith(`net:${peer}:`));
      if (this.match) for (const f of this.match.fighters) if (f.alive && f.spec.deviceId?.startsWith(`net:${peer}:`)) this.match.eliminate(f, 'kick');
    } else this.players = this.players.filter((p) => p.deviceId !== key);
    this.renderLobby();
  }

  private syncLateJoiner(peer: string) {
    const m = this.match!, net = this.net!;
    net.send(peer, { t: 'start' });
    net.send(peer, { t: 'round', arena: m.arenaDef.id, c: m.cfg.teamColors });
    for (const f of m.fighters) if (!f.removed) net.send(peer, { t: 'spawn', id: f.id, spec: { ...f.spec, deviceId: undefined, color: f.color } });
  }

  private hostMessage(peer: string, m: Msg) {
    const key = (i: number) => `net:${peer}:${i}`;
    if (m.t === 'acct') {
      if (/^[A-Z]{8}$/.test(String(m.code ?? ''))) { this.accountPeers.add(peer); this.peerAch.set(peer, cleanAchievements(m.ach)); if (typeof m.complete === 'boolean') this.peerComplete.set(peer, m.complete); this.peerStyle.set(peer, cleanStyle(m.style)); }
      return;
    } else if (m.t === 'join') {
      if (!this.accountPeers.has(peer)) { this.net?.send(peer, { t: 'need-account' }); return; }
      if (this.screen !== 'lobby' || this.players.length >= MAX || this.players.some((p) => p.deviceId === key(m.i))) return;
      this.addPlayer(key(m.i), `Online · ${String(m.label ?? 'player').slice(0, 30)}`, m.look);
    } else if (m.t === 'leave') {
      this.players = this.players.filter((p) => p.deviceId !== key(m.i));
    } else if (m.t === 'cmd') {
      const p = this.players.find((x) => x.deviceId === key(m.i));
      if (!p || this.screen !== 'lobby') return;
      const dir = m.dir === -1 ? -1 : 1;
      if (m.c === 'mine') this.changeMine(p, dir);
      else if (m.c === 'slot') { p.slot = (p.slot + 1) % SLOTS.length; this.touchLook(p); }
      else if (m.c === 'item') this.cycleLook(p, SLOTS[p.slot].key, dir, false);
      else { const i = SLOTS.findIndex((x) => x.key === m.c); if (i >= 0) { p.slot = i; this.cycleLook(p, SLOTS[i].key, dir, false); } }
    } else if (m.t === 'admin-proof') {
      const ch = this.challenges.get(peer);
      if (ch) verifyProof(`${ch}:${peer}`, String(m.sig ?? '')).then((ok) => { if (ok) { this.adminPeers.add(peer); this.renderLobby(); } });
      return;
    } else if (m.t === 'creator-proof') {
      const ch = this.challenges.get(peer);
      if (ch) verifyTags(m, `creator:${ch}:${peer}`).then((tags) => { if (tags.length) { this.peerTags.set(peer, tags); this.renderLobby(); } });
      return;
    } else if (m.t === 'admin-prefs') {
      this.adminPeerPrefs.set(peer, { royal: !!m.royal, grip: !!m.grip });
      return;
    } else if (m.t === 'admin-cmd') {
      const k = String(m.key ?? '');
      if (this.adminPeers.has(peer) || this.modMay(peer, k)) { if (m.c === 'kick') this.kick(k); else if (m.c === 'mute') this.mute(k); }
      return;
    } else if (m.t === 'tag-style') {
      this.peerStyle.set(peer, cleanStyle(m.style));
      return;
    } else if (m.t === 'chat') {
      this.relayChat(peer, String(m.from ?? 'Player'), String(m.text ?? ''));
      return;
    } else if (m.t === 'name') {
      const p = this.players.find((x) => x.deviceId === key(m.i));
      if (p) this.takeTyped(p, String(m.name ?? ''), this.nameOf(p));
    } else return;
    this.renderLobby();
  }

  private lobbyState() {
    const bt = teamMode(this.cfg.mode) ? this.botTeams() : [];
    const tl = this.teamLook();
    const shown = (p: LobbyPlayer) => (teamMode(this.cfg.mode) ? tl.colors[this.cfg.mode === 'ctf' ? p.team % 2 : p.team] : this.cfg.mode === 'horde' ? tl.colors[0] : p.color);
    return {
      code: this.net?.code, mode: this.cfg.mode, rounds: this.cfg.mode === 'ctf' ? this.cfg.ctfCaps ?? 3 : this.cfg.roundsToWin, hillPoints: this.cfg.hillPoints, difficulty: this.cfg.difficulty,
      arena: this.arenaLabel(),
      problem: this.startProblem(),
      players: this.players.map((p) => ({ key: p.deviceId, name: this.nameOf(p), color: shown(p), team: p.team, hat: p.hat, face: p.face, outfit: p.outfit, bottom: p.bottom, gloves: p.gloves, suit: p.suit, facial: p.facial, slot: p.slot, pick: p.color, admin: this.isAdminPlayer(p), tags: this.tagsOf(p), muted: !!p.remote && this.mutedPeers.has(p.deviceId.split(':')[1]),
        label: p.remote ? p.remote.replace(/^Online · /, '') : (allDevices().find((d) => d.id === p.deviceId)?.label ?? 'Host') + ' (host)' })),
      bots: Array.from({ length: this.bots }, (_, i) => ({ name: BOT_NAMES[i], color: teamMode(this.cfg.mode) ? tl.colors[bt[i]] : this.cfg.mode === 'horde' ? tl.colors[0] : BOT_COLORS[i % BOT_COLORS.length], team: bt[i] ?? 0, ...BOT_LOOKS[i] })),
    };
  }

  // ---------------- online: joining someone's game ----------------

  private async joinGame() {
    if (this.net || this.client) return;
    const code = (this.el('join-code') as HTMLInputElement).value.trim().toUpperCase();
    if (code.length !== 5) { this.status('Type the 5-letter room code first.'); return; }
    this.status('Connecting…');
    const c = new NetClient();
    try { await c.join(code); } catch (e: any) { c.close(); this.status(e.message); return; }
    this.client = c;
    this.clientLocal.clear(); this.clientColor = false; this.clientLobby = null;
    c.onMessage = (m) => this.clientMessage(m);
    c.onSnapshot = (buf) => this.view?.onSnapshot(buf);
    c.onClose = (why) => this.leaveOnline(why);
    c.send({ t: 'acct', code: this.accounts.acct?.code ?? '', name: this.accounts.acct?.name ?? '', ach: this.accounts.achievements(), complete: this.accounts.complete(), style: this.tagStyle }); // hosts only let players with an account in
    this.status('');
    this.show('netlobby');
  }

  private async findPublic() {
    const list = this.el('public-list');
    this.status('Looking for public games…');
    list.innerHTML = '';
    try {
      const games = await findPublicGames();
      this.status(games.length ? `Found ${games.length} public game${games.length > 1 ? 's' : ''}:` : 'No public games right now. Host one and make it public!');
      list.innerHTML = games.map((g) => `<div class="public-game"><div class="info"><b>${esc(g.host)}'s game</b> · ${esc(String(g.mode))} · ${esc(String(g.arena))} · ${g.players}/${g.max} fighters</div>` +
        (g.players >= g.max ? '<span>Full</span>' : `<button class="ui-clickable" data-act="join-public" data-code="${esc(g.code)}">Join</button>`) + '</div>').join('');
      this.focus.online.draw();
    } catch (e: any) { this.status(e.message); }
  }

  private leaveOnline(why: string) {
    this.view?.dispose(); this.view = null;
    this.client?.close(); this.client = null;
    this.netPaused = false;
    this.startDemo();
    this.show('online');
    this.status(why);
  }

  // In someone else's game: remember what our first player is wearing. (`pick` is missing from older hosts,
  // which don't know about saved looks and would give us a default one.) The color is only saved if we
  // changed it ourselves, since the host gives us another one when ours is taken.
  private saveClientLook() {
    const me = this.client && this.clientLobby?.players?.find((p: any) => p.key === `net:${this.client!.peer.id}:0`);
    if (!me || me.pick === undefined) return;
    const look = checkLook(me, this.admin.valid ? [...ACHIEVEMENT_IDS] : this.accounts.achievements());
    delete look.color;
    this.accounts.saveLook({ ...(look as Record<string, string>), ...(this.clientColor && colorsFor(this.accounts.complete()).includes(me.pick) ? { color: me.pick } : {}) });
  }

  private clientMessage(m: Msg) {
    switch (m.t) {
      case 'lobby': this.clientLobby = m.s; this.saveClientLook(); if (this.screen === 'netlobby') this.renderNetLobby(); break;
      case 'chat': this.showChat(m.from, m.text, m.color, !!m.admin, m.tags ? cleanTags(m.tags) : m.creator ? ['youtube'] : [], isTag(m.chatTag) ? m.chatTag : undefined); break;
      case 'challenge':
        // Prove our tags too, with our own key.
        if (this.accounts.tags.size && this.client) {
          const c = this.client;
          tagProof(this.accounts.acct!.creator!, `creator:${m.n}:${c.peer.id}`).then((p) => c.send({ t: 'creator-proof', ...p })).catch(() => {});
        }
        // The host wants proof we're the developer: sign their challenge with the master key (if we have it).
        if (this.admin.valid && this.client) {
          const c = this.client;
          this.admin.sign(`${m.n}:${c.peer.id}`).then((sig) => { if (sig) { c.send({ t: 'admin-proof', sig }); c.send({ t: 'admin-prefs', ...this.admin.prefs }); } });
        }
        break;
      case 'achieve': if (isAchievement(m.id)) this.earn(m.id); break;
      case 'kicked': this.leaveOnline('A developer or moderator removed you from this game.'); break;
      case 'need-account': this.leaveOnline('You need an account to play online. Make one on the Friends screen.'); break;
      case 'start':
        this.view?.dispose();
        this.stopDemo();
        this.view = new NetView(this.r);
        this.show('game');
        break;
      case 'end': {
        // Our first player's name in the host's lobby (for account stats).
        const me = this.client ? this.clientLobby?.players?.find((p: any) => p.key === `net:${this.client!.peer.id}:0`) : null;
        if (me) this.recordStats(m.winners, me.name, this.clientLobby?.mode ?? 'brawl', m.wave ?? 0);
        this.el('res-title').textContent = m.title;
        this.el('res-lines').innerHTML = (m.lines as string[]).map((l) => `<div>${esc(l)}</div>`).join('');
        sfx.win();
        this.show('results');
        break;
      }
      case 'lobby-screen':
        this.view?.dispose(); this.view = null;
        this.startDemo();
        this.show('netlobby');
        break;
      default:
        if (m.t === 'round' && ARENAS.some((x) => x.id === m.arena)) this.accounts.visit(m.arena);
        this.view?.onMessage(m);
    }
  }

  private clientUpdate(dt: number, devs: Device[]) {
    const c = this.client!;
    if (this.screen === 'game' || this.screen === 'results') {
      // Send our players' buttons to the host every frame.
      const d: number[][] = [];
      for (const [id, i] of this.clientLocal) {
        const dev = devs.find((x) => x.id === id);
        if (dev) d.push(packInput(i, this.netPaused ? { moveX: 0, moveY: 0, jump: false, sprint: false, lift: false, armL: false, armR: false, headbutt: false, kick: false, duck: false, slam: false, throw: false } : dev.input));
      }
      if (d.length) c.send({ t: 'in', d });
      for (const dev of devs) {
        if (dev.pause && (this.clientLocal.has(dev.id) || dev.id === 'kb1')) {
          this.netPaused = !this.netPaused;
          this.panels.netpause.classList.toggle('hidden', !this.netPaused);
          this.focus.netpause.i = 0; this.focus.netpause.draw();
        } else if (this.netPaused) this.focus.netpause.handle(dev, (a, el) => this.action(a, el, dev));
        if (this.screen === 'results') this.resultsFocus.handle(dev, (a, el) => this.action(a, el, dev));
      }
      this.view?.update(dt);
      return;
    }
    this.demo?.update(dt);
    if (this.screen !== 'netlobby') return;
    for (const dev of devs) {
      const i = this.clientLocal.get(dev.id);
      if (i === undefined) {
        if (dev.anyPressed && !dev.menu.back) {
          // Lowest free spot: number 0 is the account owner (so leaving and rejoining keeps it).
          const taken = new Set(this.clientLocal.values());
          let n = 0; while (taken.has(n)) n++;
          if (n === 0) this.clientColor = false;
          this.clientLocal.set(dev.id, n);
          c.send({ t: 'join', i: n, label: dev.label, look: n === 0 ? this.accounts.acct?.look : undefined });
          if (n === 0 && this.accounts.acct) c.send({ t: 'name', i: 0, name: this.accounts.acct.name }); // the account owner
          sfx.join();
        } else if (dev.menu.back && this.clientLocal.size === 0) { this.leaveOnline(''); return; }
        continue;
      }
      if (dev.menu.back) { c.send({ t: 'leave', i }); this.clientLocal.delete(dev.id); continue; }
      const dir = dev.menu.right ? 1 : dev.menu.left ? -1 : 0;
      if (dir) { c.send({ t: 'cmd', i, c: 'mine', dir }); if (i === 0) this.clientColor = true; }
      if (dev.menu.confirm) c.send({ t: 'cmd', i, c: 'item', dir: 1 });
      if (dev.menu.x) c.send({ t: 'cmd', i, c: 'item', dir: -1 });
      if (dev.menu.y) c.send({ t: 'cmd', i, c: 'slot' });
      if (dir || dev.menu.confirm || dev.menu.x || dev.menu.y) sfx.click();
    }
  }

  private renderNetLobby() {
    const st = this.clientLobby, c = this.client;
    const el = this.panels.netlobby;
    if (!st || !c) { el.innerHTML = `<h2>Joining…</h2>`; return; }
    const mine = new Set([...this.clientLocal.values()].map((i) => `net:${c.peer.id}:${i}`));
    const modeName = { brawl: 'Brawl', crews: 'Crews', ctf: 'Capture the Flag', horde: 'Horde', hill: 'King of the Hill' }[st.mode as Mode];
    let html = `<h2>Online lobby</h2><div class="room">Room code<b>${esc(st.code ?? c.code)}</b>· the host picks the settings and starts the match</div>`;
    html += `<div class="netinfo">${modeName}${st.mode === 'hill' ? ` · first to ${st.hillPoints ?? 60} points` : st.mode !== 'horde' ? ` · first to ${st.rounds}` : ''} · ${st.bots.length} computer players (${st.difficulty}) · Arena: ${esc(st.arena ?? 'Random')}</div>`;
    html += `<div class="cards wide-cards">`;
    st.players.forEach((p: any, i: number) => {
      const isMine = mine.has(p.key);
      const idx = isMine ? Number(p.key.split(':').pop()) : -1;
      html += `<div class="card${isMine ? ' mine' : ''}" style="--c:#${p.color.toString(16).padStart(6, '0')}">
        <img class="avatar" src="${previewImage({ color: p.color, hat: p.hat, face: p.face, outfit: p.outfit, bottom: p.bottom, gloves: p.gloves, suit: p.suit, facial: p.facial })}" alt="" />
        ${isMine ? `<input class="name ui-clickable" data-netname="${idx}" value="${esc(p.name)}" maxlength="16" />` : `<div class="name">${esc(p.name)}</div>`}
        ${p.admin ? '<div class="royal dev-badge">🛡️ Developer</div>' : ''}${badges(cleanTags(p.tags))}${p.muted ? '<div class="dev">🔇 Muted</div>' : ''}<div class="dev">P${i + 1} · ${esc(p.label)}${isMine ? ' · you' : ''}</div>
        ${!isMine && !p.admin && (this.admin.valid || (this.accounts.tags.has('moderator') && p.key.startsWith('net:') && !cleanTags(p.tags).includes('moderator'))) ? `<button class="ui-clickable tiny" data-act="admin-kick" data-key="${esc(p.key)}">🔨 Kick</button>${p.key.startsWith('net:') ? `<button class="ui-clickable tiny" data-act="admin-mute" data-key="${esc(p.key)}">${p.muted ? '🔊 Unmute' : '🔇 Mute'}</button>` : ''}` : ''}
        ${isMine ? `<div class="looks">
          ${st.mode === 'horde' ? '' : `<div class="mine-row"><button class="arrow ui-clickable" data-act="net-cmd" data-i="${idx}" data-c="mine" data-dir="-1">◀</button><span>${st.mode === 'crews' || st.mode === 'ctf' ? 'Team' : 'Color'}</span><button class="arrow ui-clickable" data-act="net-cmd" data-i="${idx}" data-c="mine" data-dir="1">▶</button></div>`}
          ${this.costumeRows(p, (k) => `data-act="net-cmd" data-i="${idx}" data-c="${k}"`, true)}
        </div>` : ''}
      </div>`;
    });
    for (const b of st.bots) html += `<div class="card bot" style="--c:#${b.color.toString(16).padStart(6, '0')}"><img class="avatar" src="${previewImage({ color: b.color, hat: b.hat, face: b.face, outfit: b.outfit, bottom: b.bottom, gloves: b.gloves, suit: b.suit, facial: b.facial })}" alt="" /><div class="name">${esc(b.name)}</div><div class="dev">Computer</div></div>`;
    html += `</div>`;
    html += `<div class="problem">${esc(st.problem ?? '')}</div>`;
    html += `<div class="hint">${this.clientLocal.size ? 'Click your card (or ◀ ▶ · A · X · Y) to change your look · B leaves' : 'Press a button on your controller (or Space) to join the match'} · More people on this computer can join too.</div>`;
    html += `<button class="ui-clickable back-btn" data-act="net-leave">◀ Leave</button>`;
    const typing = keepTyping(el, 'data-netname');
    const scrollX = el.querySelector('.cards')?.scrollLeft ?? 0;
    el.innerHTML = html;
    typing?.();
    { const row = el.querySelector('.cards'); if (row) row.scrollLeft = scrollX; }
    el.querySelectorAll<HTMLInputElement>('input[data-netname]').forEach((inp) => {
      // Send the name as it's typed (shortly after each keystroke), not only when the box loses focus.
      let timer = 0;
      const send = () => c.send({ t: 'name', i: Number(inp.dataset.netname), name: inp.value });
      inp.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(send, 300); });
      inp.addEventListener('change', send);
    });
  }

  // ---------------- friends ----------------

  private renderFriends() {
    const el = this.panels.friends, A = this.accounts, a = A.acct;
    const keepFocus = this.focus.friends.i;
    let html = `<h2>Friends</h2>`;
    // Developer: a button per tag (yellow = they have it).
    const tagButtons = (has: TagId[], code = '') => `<div class="fr-row tag-row">${GRANT_IDS.map((t) => `<button class="ui-clickable tiny${has.includes(t) ? ' on' : ''}" data-act="admin-tag" data-tag="${t}" data-code="${code}" data-on="${has.includes(t) ? 0 : 1}" title="${TAGS[t].perm}">${has.includes(t) ? '✓ ' : ''}${TAGS[t].icon} ${TAGS[t].label}</button>`).join('')}</div>`;
    if (!a) {
      html += `<p>Make an account to add friends, see when they're online, join their games and send them invites. Your account is saved in this browser: no email or password needed.</p>
        <div class="join-row name-row"><input id="acct-new-name" class="ui-clickable" maxlength="16" placeholder="Your name" autocomplete="off" /><button class="ui-clickable" data-act="acct-create">Make account</button></div>
        <div class="acct-restore"><input id="acct-restore-code" class="ui-clickable" placeholder="…or paste a backup code" autocomplete="off" /><button class="ui-clickable tiny" data-act="acct-restore">Load backup</button></div>${this.otherAccountsHtml()}`;
    } else {
      const st = a.stats;
      html += `<div class="acct-card">
        <div><input id="acct-name" class="ui-clickable" maxlength="16" value="${esc(a.name)}" />${badges(A.allTags())}<div class="acct-stats">${st.matches} match${st.matches === 1 ? '' : 'es'} · ${st.wins} win${st.wins === 1 ? '' : 's'} <button class="ui-clickable tiny" data-act="stats">📊 Stats</button> <button class="ui-clickable tiny" data-act="records">🏅 Records</button> · ${A.online ? '<span class="dot on"></span>online' : '<span class="dot"></span>offline (open in another tab?)'}</div></div>
        <div class="acct-code"><span>Your friend code</span><b>${prettyCode(a.code)}</b><button class="ui-clickable tiny" data-act="acct-copy">Copy</button></div>
      </div>
${this.tagStyleHtml()}
      <div class="join-row"><input id="fr-code" class="ui-clickable" maxlength="9" placeholder="FRIEND CODE" autocomplete="off" spellcheck="false" /><button class="ui-clickable" data-act="fr-add">Add friend</button></div>`;
      html += `<p class="status">${esc(this.friendMsg)}</p><div class="fr-list">`;
      for (const f of a.incoming) html += `<div class="fr-row req"><span class="dot req"></span><b>${esc(f.name)}</b><span class="code">${prettyCode(f.code)}</span><span class="grow">wants to be friends</span><button class="ui-clickable tiny" data-act="fr-accept" data-code="${f.code}">Accept</button><button class="ui-clickable tiny" data-act="fr-decline" data-code="${f.code}">Decline</button></div>`;
      const sorted = [...a.friends].sort((x, y) => Number(!!A.status.get(y.code)?.online) - Number(!!A.status.get(x.code)?.online));
      for (const f of sorted) {
        const s = A.status.get(f.code);
        const what = !s ? 'checking…' : !s.online ? 'offline' : s.hosting ? 'hosting a game' : 'online';
        html += `<div class="fr-row"><span class="dot${s?.online ? ' on' : ''}"></span><b>${esc(f.name)}</b><span class="code">${prettyCode(f.code)}</span><span class="grow">${what}</span>
          ${s?.hosting && !this.net && !this.client ? `<button class="ui-clickable tiny" data-act="fr-join" data-room="${esc(s.hosting)}">Join</button>` : ''}
          ${s?.online && this.net ? `<button class="ui-clickable tiny" data-act="fr-invite" data-code="${f.code}">Invite</button>` : ''}
          ${s?.online ? `<button class="ui-clickable tiny" data-act="fr-stats" data-code="${f.code}" title="See their stats">📊</button>` : ''}
          ${badges(s?.tags ?? [])}
          ${s?.online && this.admin.valid ? `<button class="ui-clickable tiny" data-act="tags-open" data-code="${f.code}">🏷️ Tags</button>` : ''}
          <button class="ui-clickable tiny" data-act="fr-remove" data-code="${f.code}">Remove</button></div>`;
        if (s?.online && this.admin.valid && this.tagsFor === f.code) html += tagButtons(s.tags ?? [], f.code);
      }
      for (const f of a.outgoing) html += `<div class="fr-row"><span class="dot"></span><b>${esc(f.name)}</b><span class="code">${prettyCode(f.code)}</span><span class="grow">request sent, waiting…</span><button class="ui-clickable tiny" data-act="fr-remove" data-code="${f.code}">Cancel</button></div>`;
      if (!a.friends.length && !a.incoming.length && !a.outgoing.length) html += `<p class="hint">No friends yet. Share your friend code, or type a friend's code above.</p>`;
      html += `</div>
      <div class="menu row-menu"><button class="ui-clickable" data-act="fr-refresh">Refresh</button><button class="ui-clickable" data-act="acct-backup">Copy backup code</button></div>
      <div class="acct-restore"><input id="acct-restore-code" class="ui-clickable" placeholder="Paste a backup code to load another account" autocomplete="off" /><button class="ui-clickable tiny" data-act="acct-restore">Load backup</button></div>${this.otherAccountsHtml()}
      ${this.confirmDelete
        ? `<div class="delete-box">Delete <b>${esc(a.name)}</b> for good? Your friends list and stats are erased and your friends lose you from their lists. This can't be undone (unless you saved a backup code).<div class="notice-btns"><button class="ui-clickable tiny danger" data-act="acct-delete-yes">Yes, delete it</button><button class="ui-clickable tiny" data-act="acct-delete-no">Cancel</button></div></div>`
        : `<button class="ui-clickable tiny danger" data-act="acct-delete">Delete account</button>`}
      <p class="hint">Friends see when you're online and can join the game you're host of. When you're hosting, an Invite button shows next to friends who are online.</p>`;
    }
    // The developer's master account.
    if (this.admin.valid) {
      const pr = this.admin.prefs, onOff = (b: boolean) => (b ? 'On' : 'Off');
      html += `<div class="admin-box"><b>🛡️ Master account</b>
        <div class="admin-row"><span>Royal headbutt (every headbutt is a knockout)</span><button class="ui-clickable tiny" data-act="admin-pref" data-k="royal">${onOff(pr.royal)}</button></div>
        <div class="admin-row"><span>Unlimited grip</span><button class="ui-clickable tiny" data-act="admin-pref" data-k="grip">${onOff(pr.grip)}</button></div>
        ${a ? `<div><b>My tags</b> (for friends who are online, press 🏷️ Tags next to their name)</div>${tagButtons([...A.tags])}<div class="hint">${GRANT_IDS.map((t) => `${TAGS[t].icon} ${TAGS[t].label}: ${TAGS[t].perm}`).join('<br>')}</div>` : ''}
        <div class="hint">Works in your games and in other people's (their game checks your key). You also get a 🛡️ Developer badge, and a Kick button on other players' cards in online games.</div>
        <button class="ui-clickable tiny" data-act="admin-forget">Forget the master key on this computer</button></div>`;
    } else {
      html += `<div class="acct-restore admin-load"><input id="admin-key" class="ui-clickable" type="password" placeholder="Master key (developer only)" autocomplete="off" /><button class="ui-clickable tiny" data-act="admin-load">Load</button></div>`;
    }
    html += `<button class="ui-clickable back-btn" data-act="back">◀ Back</button>`;
    const typed = new Map([...el.querySelectorAll<HTMLInputElement>('input[id]')].map((i) => [i.id, i.value] as const));
    const typing = keepTyping(el, 'id');
    el.innerHTML = html;
    for (const [id, v] of typed) { const i = el.querySelector<HTMLInputElement>('#' + id); if (i && id !== 'acct-name') i.value = v; } // keep half-typed codes
    typing?.();
    this.focus.friends.i = keepFocus; this.focus.friends.draw();
    const nameBox = el.querySelector<HTMLInputElement>('#acct-name');
    nameBox?.addEventListener('change', () => this.accounts.rename(nameBox.value));
  }

  // The full stats screen, by category.
  private renderStats() {
    const a = this.accounts.acct, el = this.panels.stats, v = this.viewingStats;
    const back = `<button class="ui-clickable back-btn" data-act="stats-back">◀ Back</button>`;
    if (!a) { el.innerHTML = `<h2>Stats</h2><p>Make an account on the Friends screen to keep stats.</p>${back}`; return; }
    if (this.records) { this.renderRecords(); return; }
    if (v && !v.stats) { el.innerHTML = `<h2>${esc(v.name)}'s stats</h2><p>🔒 ${esc(v.name)} keeps their stats private.</p>${back}`; this.focus.stats.draw(); return; }
    const s = v ? v.stats! : a.stats;
    const rate = (w: number, m: number) => (m ? `${Math.round((100 * w) / m)}%` : '–');
    const box = (title: string, icon: string, rows: [string, string | number][]) =>
      `<div class="stat-box"><div class="stat-title">${icon} ${title}</div>${rows.map(([k, v]) => `<div class="stat-row"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    const mode = (m: { matches: number; wins: number }) => [['Matches', m.matches], ['Wins', m.wins], ['Win rate', rate(m.wins, m.matches)]] as [string, string | number][];
    el.innerHTML = `<h2>${v ? `${esc(v.name)}'s stats` : 'Stats'}</h2><div class="stat-name">${esc(v ? v.name : a.name)} <span>${prettyCode(v ? v.code : a.code)}</span></div>
      <div class="stat-grid">
        ${box('Overall', '🏆', [['Matches', s.matches], ['Wins', s.wins], ['Win rate', rate(s.wins, s.matches)], ['Rounds won', s.rounds], ['Knockouts landed', s.kos], ['Times knocked off', s.outs]])}
        ${box('Brawl', '🥊', mode(s.brawl))}
        ${box('Crews', '👥', mode(s.crews))}
        ${box('King of the Hill', '⛰️', mode(s.hill))}
        ${box('Capture the Flag', '🚩', [...mode(s.ctf), ['Flags captured', s.caps]])}
        ${box('Horde', '🧟', [['Games', s.horde.matches], ['Best wave', s.horde.bestWave]])}
      </div>
      ${v ? '' : `<button class="ui-clickable tiny" data-act="records">🏅 Records: you vs your friends</button>`}
      ${v ? '' : `<div class="admin-row share-row"><span>Let friends see my stats</span><button class="ui-clickable tiny" data-act="stats-share">${a.shareStats === false ? 'No' : 'Yes'}</button></div>
      <p class="hint">Stats count for the first player on this computer (or the first player you add when joining online). Rounds, knockouts and times knocked off count in games on this computer and games you host.</p>`}
      ${back}`;
    this.focus.stats.draw();
  }

  // Records: a leaderboard of you and your friends (no server, so not the whole world; user request).
  private renderRecords() {
    const el = this.panels.stats, R = this.records!;
    const back = `<button class="ui-clickable back-btn" data-act="stats-back">◀ Back</button>`;
    if (R.loading) { el.innerHTML = `<h2>🏅 Records</h2><p>Asking your friends for their stats…</p>${back}`; this.focus.stats.draw(); return; }
    const MIN = 25; // games needed for the win-rate record
    const ago = (t: number) => { const d = Math.floor((Date.now() - t) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
    const board = (title: string, icon: string, val: (s: Stats) => number, show: (n: number) => string, keep: (s: Stats) => boolean = (s) => val(s) > 0, note = '') => {
      const rows = R.rows.filter((r) => keep(r.stats)).sort((x, y) => val(y.stats) - val(x.stats) || y.stats.matches - x.stats.matches);
      const top = rows.slice(0, 5);
      const mine = rows.findIndex((r) => r.me);
      if (mine >= 5) top.push(rows[mine]); // always show where you are
      const medal = (i: number) => ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
      const list = top.map((r) => {
        const i = rows.indexOf(r);
        return `<div class="stat-row rec-row${r.me ? ' me' : ''}"><span>${medal(i)} ${esc(r.name)}${r.live || r.me ? '' : ` <small title="Offline: their stats from ${ago(r.at)}">· ${ago(r.at)}</small>`}</span><b>${show(val(r.stats))}</b></div>`;
      }).join('') || `<div class="stat-row"><span>Nobody yet</span><b>–</b></div>`;
      return `<div class="stat-box"><div class="stat-title">${icon} ${title}</div>${note ? `<div class="rec-note">${note}</div>` : ''}${list}</div>`;
    };
    const me = R.rows.find((r) => r.me)?.stats;
    const need = me && me.matches < MIN ? ` You need ${MIN - me.matches} more.` : '';
    const friends = R.rows.length - 1;
    el.innerHTML = `<h2>🏅 Records</h2><div class="stat-name">You and ${friends} friend${friends === 1 ? '' : 's'}</div>
      <div class="stat-grid">
        ${board('Best Horde wave', '🧟', (s) => s.horde.bestWave, (n) => `Wave ${n}`)}
        ${board('Most wins', '🏆', (s) => s.wins, (n) => `${n}`)}
        ${board('Best win rate', '📈', (s) => (s.matches ? s.wins / s.matches : 0), (n) => `${Math.round(n * 100)}%`, (s) => s.matches >= MIN, `${MIN}+ games to count.${need}`)}
        ${board('Most knockouts', '💥', (s) => s.kos, (n) => `${n}`)}
        ${board('Most rounds won', '🎯', (s) => s.rounds, (n) => `${n}`)}
        ${board('Most flags captured', '🚩', (s) => s.caps, (n) => `${n}`)}
        ${board('Most games played', '🎮', (s) => s.matches, (n) => `${n}`)}
      </div>
      <p class="hint">Friends who keep their stats private aren't shown. Offline friends show the stats they had the last time you saw them. A true world record would need a server, which the game doesn't have.</p>
      ${back}`;
    this.focus.stats.draw();
  }

  // A small popup in the corner (friend requests, invites) with buttons.
  private notify(html: string, buttons: [string, string][]) {
    const box = document.createElement('div');
    box.className = 'notice';
    box.innerHTML = `<div>${html}</div><div class="notice-btns">${buttons.map(([label, act]) => `<button class="ui-clickable tiny" data-act="${act}">${label}</button>`).join('')}</div>`;
    this.el('notify').appendChild(box);
    sfx.join();
    setTimeout(() => box.remove(), 20000);
  }
  private closeNotify(el: HTMLElement) { el.closest('.notice')?.remove(); }

  // ---------------- pause ----------------

  private openPause(by: string) {
    if (!this.match) return;
    this.match.paused = true;
    this.pausedBy = by;
    this.renderPause();
    this.panels.pause.classList.remove('hidden');
    this.pauseFocus.i = 0;
    this.pauseFocus.draw();
    sfx.click();
  }
  private closePause() {
    if (this.match) this.match.paused = false;
    this.panels.pause.classList.add('hidden');
  }
  private renderPause() {
    const skip = this.canSkipRounds() && !!this.match?.canSkip(), sk = this.el('pause-skip');
    sk.classList.toggle('hidden', !skip); sk.classList.toggle('disabled', !skip);
    this.el('pause-names').textContent = `Show names: ${namesOn() ? 'Always' : 'Hold button'}`;
    const q = this.el('pause-quality'); if (q) q.textContent = `Graphics: ${cap(this.r.quality)}`;
    const s = this.el('pause-sound'); if (s) s.textContent = `Sound effects: ${sfxOn() ? 'On' : 'Off'}`;
  }

  private renderSettings() {
    this.el('set-names').textContent = `Show names: ${namesOn() ? 'Always' : 'Hold button'}`;
    this.el('set-quality').textContent = `Graphics: ${cap(this.r.quality)}`;
    this.el('set-sound').textContent = `Sound effects: ${sfxOn() ? 'On' : 'Off'}`;
    // Controllers: set each one's type by hand (Xbox / PlayStation / Switch); remembered per controller.
    const pads = allDevices().filter((d) => d.layout);
    this.padCount = pads.length;
    this.el('set-pads').innerHTML = `<div class="stat-title">🎮 Controllers</div>` + (pads.length
      ? pads.map((d, i) => `<div class="pad-row"><span title="${esc(d.padName ?? '')}">Controller ${i + 1} <small>${esc((d.padName ?? '').replace(/\s*\(.*$/, '').slice(0, 32))}</small></span>${this.layoutButtons(d.id)}</div>` + this.padSetupRow(d)).join('') +
        `<p class="hint">Buttons doing the wrong thing? Press Set buttons and press each button when it's asked for.</p>`
      : `<p class="hint">No controller connected. Plug one in (or pair it by Bluetooth) and press a button on it.</p>`);
    // Keyboard keys: click one, then press the new key.
    const keyBtn = (id: KbId, a: KeyAction) => { const on = this.binding === `${id}:${a}`; return `<button class="ui-clickable tiny key-btn${on ? ' on' : ''}" data-act="key-bind" data-kb="${id}" data-k="${a}">${on ? 'Press a key…' : esc(keyOf(id, a))}</button>`; };
    this.el('set-keys').innerHTML = `<div class="stat-title">⌨️ Keyboard keys <button class="ui-clickable tiny" data-act="keys-open">${this.keysOpen ? 'Hide' : 'Change'}</button></div>` + (!this.keysOpen ? '' :
      `<div class="pad-row key-row"><b></b><b>Player on WASD</b><b>Player on arrows</b></div>` +
      KEY_ACTIONS.map(([a, label]) => `<div class="pad-row key-row"><span>${label}</span>${keyBtn('kb1', a)}${keyBtn('kb2', a)}</div>`).join('') +
      `<p class="hint">Click a key, then press the new one (Esc cancels). If that key is already used, the two swap. Menus and the lobby keep their normal keys, and the mouse buttons always work as the WASD player's arms.</p>
      <button class="ui-clickable tiny" data-act="keys-reset">Reset all keys</button>`);
    this.focus.settings.draw();
  }
  // Setting a controller's buttons by hand, one action at a time.
  private padSetup: { dev: string; step: number; map: PadMap } | null = null;
  private padSetupRow(d: Device) {
    const custom = d.padName && hasCustomMap(d.padName);
    const st = this.padSetup?.dev === d.id ? this.padSetup : null;
    if (!st) return `<div class="pad-row"><span></span><span><button class="ui-clickable tiny" data-act="pad-setup" data-dev="${d.id}">Set buttons</button>${custom ? ` <button class="ui-clickable tiny" data-act="pad-reset" data-dev="${d.id}">Reset buttons</button>` : ''}</span></div>`;
    const [a, label] = PAD_ACTIONS[st.step];
    const skip = a === 'slam' ? 'Use D-pad down' : 'Skip (keep it)';
    return `<div class="pad-row"><span><b>Press the button for: ${esc(label)}</b> <small>(${st.step + 1} of ${PAD_ACTIONS.length})</small></span><span><button class="ui-clickable tiny" data-act="pad-skip">${skip}</button> <button class="ui-clickable tiny" data-act="pad-cancel">Cancel</button></span></div>`;
  }
  private padNext(button: number | null) {
    const st = this.padSetup; if (!st) return;
    const [a] = PAD_ACTIONS[st.step];
    if (button !== null) st.map[a] = button; else if (a === 'slam') st.map.slam = -1;
    st.step++;
    if (st.step >= PAD_ACTIONS.length) {
      const dev = allDevices().find((x) => x.id === st.dev);
      if (dev?.padName) setPadMap(dev.padName, st.map);
      this.padSetup = null; capturePadButton(null); sfx.join();
    } else { capturePadButton(st.dev, (b) => this.padNext(b)); sfx.click(); }
    this.renderSettings();
  }
  // Pick which of your tags colors your chat and which trail you run with (only shown when there's a choice).
  private tagStyleHtml() {
    const tags = this.accounts.allTags(), st = this.tagStyle;
    const btn = (act: string, v: string, label: string, on: boolean) => `<button class="ui-clickable tiny${on ? ' on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;
    let html = '';
    if (tags.length > 1) {
      const cur = st.chat !== 'auto' && tags.includes(st.chat) ? st.chat : 'auto';
      html += `<div class="pad-row"><span>Chat color</span><span>${btn('tag-chat', 'auto', 'Auto', cur === 'auto')}${TAG_IDS.filter((t) => tags.includes(t)).map((t) => btn('tag-chat', t, `${TAGS[t].icon} ${TAGS[t].label}`, cur === t)).join('')}</span></div>`;
    }
    const trails = (['completionist', 'vip'] as const).filter((t) => tags.includes(t));
    if (trails.length) {
      const cur = st.trail === 'none' ? 'none' : st.trail !== 'auto' && tags.includes(st.trail) ? st.trail : 'auto';
      html += `<div class="pad-row"><span>Trail</span><span>${btn('tag-trail', 'auto', 'Auto', cur === 'auto')}${trails.map((t) => btn('tag-trail', t, t === 'vip' ? '💎 Sparkles' : '🌟 Rainbow', cur === t)).join('')}${btn('tag-trail', 'none', 'Off', cur === 'none')}</span></div>`;
    }
    return html ? `<div class="tag-style"><div class="stat-title">🏷️ My tag style</div>${html}${this.admin.valid ? '<p class="hint">Your chat is always developer gold while the master key is loaded.</p>' : ''}</div>` : '';
  }
  private setTagStyle(next: TagStyle) {
    this.tagStyle = next; saveTagStyle(next);
    this.client?.send({ t: 'tag-style', style: next });
    sfx.click(); this.renderFriends();
  }
  // Other accounts used in this browser, each with a Switch button (their friends and stats are kept).
  private otherAccountsHtml() {
    const list = this.accounts.otherAccounts();
    if (!list.length) return '';
    return `<div class="acct-others"><div class="hint">Other accounts on this browser:</div>${list.map((a) => `<div class="pad-row"><span>${esc(a.name)} <small>${prettyCode(a.code)}</small></span><button class="ui-clickable tiny" data-act="acct-switch" data-code="${esc(a.code)}">Switch</button></div>`).join('')}</div>`;
  }
  private keysOpen = false;
  private binding: string | null = null; // the key being changed ("kb1:jump")
  private padCount = -1;

  // Xbox / PlayStation / Switch buttons for one controller (the current type is highlighted).
  private layoutButtons(devId: string) {
    const dev = allDevices().find((d) => d.id === devId);
    return `<span class="layout-pick">${PAD_LAYOUTS.map((l) => `<button class="ui-clickable tiny${dev?.layout === l ? ' on' : ''}" data-act="set-layout" data-dev="${devId}" data-l="${l}">${LAYOUT_NAMES[l]}</button>`).join('')}</span>`;
  }
}

// If a name box inside `root` has focus, remember its text and cursor; returns a function that puts
// them back on the redrawn box (so redraws never scramble what someone is typing).
function keepTyping(root: HTMLElement, attr: string): (() => void) | null {
  const a = document.activeElement as HTMLInputElement | null;
  if (!a || a.tagName !== 'INPUT' || !root.contains(a) || !a.hasAttribute(attr)) return null;
  const key = a.getAttribute(attr)!, value = a.value, s0 = a.selectionStart, s1 = a.selectionEnd;
  return () => {
    const n = root.querySelector<HTMLInputElement>(`input[${attr}="${key}"]`);
    if (!n) return;
    n.value = value;
    n.focus();
    if (s0 !== null && s1 !== null) n.setSelectionRange(s0, s1);
  };
}

// Chat filter: trims, shortens, and masks a list of rude words.
const RUDE = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'nigger', 'nigga', 'fag', 'retard', 'damn', 'crap', 'piss'];
function cleanChat(text: string): string {
  let t = text.replace(/\s+/g, ' ').trim().slice(0, 120);
  for (const w of RUDE) t = t.replace(new RegExp(w.split('').join('[\\W_]*'), 'gi'), (m) => '*'.repeat(m.length));
  return t;
}


function hex(c: number) { return '#' + c.toString(16).padStart(6, '0'); }
function cap(s: string) { return s[0].toUpperCase() + s.slice(1); }
