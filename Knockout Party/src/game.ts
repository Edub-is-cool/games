// Match flow: rounds for Brawl and Crews, waves for Horde, captures for Capture the Flag.
import * as THREE from 'three';
import { Physics, STEP, MAX_FIGHTERS, GRAVITY, RAPIER, worldGroups, tag } from './physics';
import { makeFlag, waveFlag, pulseBase, disposeFlag, FlagMesh } from './ctf';
import { Fighter, FighterContext, FighterSpec } from './fighter';
import { TagId } from './tags';
import { AchievementId, isAchievement } from './achievements';
import type { Hat, Face, Outfit, Bottom, Gloves, Suit, Facial } from './cosmetics';
import { ARENAS, ArenaDef, ArenaInstance, setTeamTint, Prop } from './arenas';
import { Bot, Difficulty } from './ai';
import { Renderer, Particles } from './render';
import { device, namesHeld, FighterInput } from './input';
import { sfx } from './sfx';

export type Mode = 'brawl' | 'crews' | 'ctf' | 'horde' | 'hill';
// Modes with teams of people and bots (Crews: up to 4; Capture the Flag: Red and Blue).
export const teamMode = (m: Mode) => m === 'crews' || m === 'ctf';

export interface RosterEntry {
  name: string;
  color: number;
  team: number;        // brawl: unique per fighter; crews: 0-3; horde: 0
  isBot: boolean;
  deviceId?: string;
  hat: Hat;
  face: Face;
  outfit: Outfit;
  bottom?: Bottom;
  gloves?: Gloves;
  suit?: Suit;
  facial?: Facial;
  tags?: TagId[];       // account tags (Champion and VIP show effects in a match)
  trail?: 'vip' | 'completionist' | null; // the trail they picked
  royal?: boolean;      // developer powers (see admin.ts)
  strongGrip?: boolean;
  dev?: boolean;        // the developer (master key): keeps control when Graved on Spooky Graveyard
}

export interface MatchConfig {
  mode: Mode;
  roundsToWin: number;
  difficulty: Difficulty;
  arena: string;        // arena id, 'random', or 'playlist' (cycle through the maps picked in `playlist`)
  playlist?: string[];  // arena ids picked for 'playlist' (user request: choose several maps to cycle through)
  randomSize?: boolean; // every fighter (people and bots, not goons) is a random size each time they spawn (user request)
  takeover?: boolean;   // when a person is out, they take over one of the bots still in (user request)
  ctfCaps?: number;     // Capture the Flag: captures to win
  teamColors?: number[]; // team modes: each team's color (its top real player's color; random for an all-bot team) ...
  teamNames?: string[];  // ... and the matching name ("Pink")
  hillPoints?: number;  // King of the Hill: points to win (1 point per second alone on the hill)
  demo?: boolean;       // title-screen background match
}

export const TEAM_COLORS = [0xff4d4d, 0x3d8bff, 0x3ccf5a, 0xffc933];
export const TEAM_NAMES = ['Red', 'Blue', 'Green', 'Yellow'];
export const HORDE_BLUE = 0x3d8bff;
// Spooky Graveyard's Grave team (gray bots who were people): its own side, or the goons' side in Horde.
const GRAVE_COLOR = 0x8a8f98, GRAVE_TEAM = 9;

export interface MatchResult { title: string; lines: string[]; winners?: string[]; wave?: number; } // winners: names on the winning side

type Phase = 'countdown' | 'fight' | 'roundEnd' | 'matchEnd' | 'waveBreak';

export class Match {
  physics!: Physics;
  arena!: ArenaInstance;
  arenaDef!: ArenaDef;
  fighters: Fighter[] = [];
  bots = new Map<Fighter, Bot>();
  rosterFighter = new Map<number, Fighter>(); // roster index -> fighter this round
  wins: number[];                             // per roster index (brawl) or per team (crews)
  round = 0;
  wave = 0;
  phase: Phase = 'countdown';
  phaseT = 0;
  simT = 0;
  roundT = 0;
  acc = 0;
  paused = false;
  particles: Particles;
  ended = false;
  private endCheckT = 0;
  private unstepped = false;
  // Online: set by the host to send events to other players; inputs for online players come from `netInput`.
  emit?: (ev: { t: string; [k: string]: any }) => void;
  netInput?: (deviceId: string) => FighterInput | undefined;
  private lastArena = '';
  private hud: HTMLElement;
  // King of the Hill
  hillScore: number[] = [];
  zone: { pos: THREE.Vector3; r: number } | null = null;
  private zoneMesh: THREE.Group | null = null;
  private zoneRing: THREE.MeshBasicMaterial | null = null;
  private zoneColumn: THREE.MeshBasicMaterial | null = null;
  private zoneT = 0;
  private zoneWarned = false;
  private hudT = 0;
  private respawns: { i: number; t: number }[] = [];
  private zoneState = { color: 0xffffff, contested: false };
  // Capture the Flag (user request): one flag per team at its base; grab theirs, bring it home while yours is home.
  bases: THREE.Vector3[] = [];
  flags: { team: number; pos: THREE.Vector3; state: 'home' | 'carried' | 'dropped'; carrier: Fighter | null; droppedT: number; fm: FlagMesh; vy: number }[] = [];
  private flagSig = '';
  private flagSendT = 0;
  private noScoreHint = new Map<number, number>();
  // Account stats: called with a fighter's device when it lands a knockout, gets knocked out of the round, or its side wins a round.
  // A fighter earned an achievement (see achievements.ts).
  onAchieve?: (id: AchievementId, deviceId: string) => void;
  private crowAt = -99; // round time when Mama Crow last took someone (Crow's Nest)
  onStat?: (what: 'kos' | 'outs' | 'rounds' | 'caps', deviceId: string | undefined) => void;
  private banner: HTMLElement;
  private feed: HTMLElement;

  constructor(public r: Renderer, public cfg: MatchConfig, public roster: RosterEntry[], public onEnd: (res: MatchResult) => void,
    net?: { emit: (ev: { t: string; [k: string]: any }) => void; netInput: (deviceId: string) => FighterInput | undefined }) {
    this.emit = net?.emit;
    this.netInput = net?.netInput;
    this.particles = new Particles(r.scene);
    const burst = this.particles.burst.bind(this.particles);
    this.particles.burst = (pos, color, count = 10, speed = 4, kind = 'star') => {
      burst(pos, color, count, speed, kind);
      this.emit?.({ t: 'fx', a: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2), color, count, speed, kind] });
    };
    this.wins = new Array(Math.max(roster.length, 4)).fill(0);
    this.hillScore = new Array(roster.length).fill(0);
    this.hud = document.getElementById('hud')!;
    this.banner = document.getElementById('banner')!;
    this.feed = document.getElementById('feed')!;
    this.hud.classList.toggle('hidden', !!cfg.demo);
    this.feed.innerHTML = '';
    this.startRound();
  }

  // ---------------- rounds / waves ----------------

  private pickArena(): ArenaDef {
    const ok = (a: ArenaDef) => this.cfg.mode !== 'ctf' || !!a.ctfOnly; // Capture the Flag plays only its own maps (the other modes can play every map)
    if (this.cfg.arena === 'playlist') {
      // The picked maps in order, one per round (Horde: per wave), starting over after the last.
      const list = (this.cfg.playlist ?? []).map((id) => ARENAS.find((a) => a.id === id)).filter((a): a is ArenaDef => !!a && ok(a));
      if (list.length) return list[(list.findIndex((a) => a.id === this.lastArena) + 1) % list.length];
    } else if (this.cfg.arena !== 'random') return ARENAS.find((a) => a.id === this.cfg.arena) ?? ARENAS[0];
    const pool = ARENAS.filter((a) => a.id !== this.lastArena && ok(a));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private clearWorld() {
    for (const f of this.fighters) f.destroy(this.r.scene);
    this.fighters = [];
    this.bots.clear();
    this.rosterFighter.clear();
    this.arena?.dispose();
    this.physics?.free();
    this.particles.clear();
    if (this.zoneMesh) { this.r.scene.remove(this.zoneMesh); this.zoneMesh.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
    this.zoneMesh = null; this.zone = null; this.respawns = []; this.graveWas.clear();
    for (const fl of this.flags) disposeFlag(fl.fm, this.r.scene);
    this.flags = []; this.bases = [];
  }

  // ---------------- King of the Hill ----------------

  // Put the hill somewhere new: one of the arena's standing spots (or its middle), safely away from the edge.
  private placeZone() {
    const old = this.zone?.pos;
    const cands = [this.arena.center.clone(), ...this.arena.spawns.map((s) => s.clone())].filter((p) => this.arena.edgeDist(p.clone().setY(p.y + 0.5)) > 1.2);
    const pool = cands.length ? cands : [this.arena.center.clone()];
    const far = old ? pool.filter((p) => p.distanceTo(old) > 4) : pool;
    const pos = (far.length ? far : pool)[Math.floor(Math.random() * (far.length ? far : pool).length)].clone();
    const r = 2.3;
    this.zone = { pos, r };
    this.zoneT = 25; this.zoneWarned = false;
    if (!this.zoneMesh) {
      const g = new THREE.Group();
      this.zoneRing = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      this.zoneColumn = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 48), this.zoneRing); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3, 48, 1, true), this.zoneColumn); col.position.y = 1.5; g.add(col);
      this.r.scene.add(g); this.zoneMesh = g;
    }
    this.zoneMesh.position.copy(pos);
    this.emit?.({ t: 'zone', x: pos.x, y: pos.y, z: pos.z, r, c: 0xffffff, k: 0 });
  }
  private inZone(f: Fighter) {
    if (!this.zone || !f.alive || f.removed || f.isKO()) return false;
    const p = f.pos(), z = this.zone.pos;
    return Math.hypot(p.x - z.x, p.z - z.z) < this.zone.r && p.y > z.y - 0.5 && p.y < z.y + 3;
  }
  private rosterIndexOf(f: Fighter) { for (const [i, rf] of this.rosterFighter) if (rf === f) return i; return -1; }

  private updateHill(dt: number) {
    if (!this.zone) return;
    // The hill moves every 25 s (with a warning).
    this.zoneT -= dt;
    if (this.zoneT < 3 && !this.zoneWarned) { this.zoneWarned = true; this.alert('⛰️ The hill is about to move!'); }
    if (this.zoneT <= 0) { this.placeZone(); this.snd('beep', true); }
    // One fighter alone on the hill scores; two or more = contested, nobody scores.
    const inside = this.fighters.filter((f) => this.inZone(f));
    const contested = inside.length > 1;
    let color = 0xffffff;
    if (inside.length === 1) {
      const f = inside[0], i = this.rosterIndexOf(f);
      color = f.color;
      if (i >= 0) {
        const before = Math.floor(this.hillScore[i]);
        this.hillScore[i] += dt;
        if (Math.floor(this.hillScore[i]) !== before && Math.floor(this.hillScore[i]) % 10 === 0) this.snd('beep', false);
        if (this.hillScore[i] >= (this.cfg.hillPoints ?? 60)) {
          this.setPhase('matchEnd');
          this.setBanner(`${f.name} is King of the Hill!`, 'win');
          this.snd('win');
          setTimeout(() => this.endMatch(this.roster[i].team), 2600);
        }
      }
    } else if (contested) color = 0xff3b3b;
    const pulse = contested ? 0.55 + 0.45 * Math.sin(this.simT * 14) : inside.length ? 0.95 : 0.75;
    this.zoneRing!.color.setHex(color); this.zoneRing!.opacity = pulse;
    this.zoneColumn!.color.setHex(color); this.zoneColumn!.opacity = inside.length ? 0.2 : 0.1;
    this.zoneMesh!.rotation.y += dt * 0.5;
    // Bots need to know where the hill is.
    for (const b of this.bots.values()) b.hill = this.zone;
    // HUD and online players' hill a few times a second.
    this.hudT -= dt;
    if (this.hudT <= 0 || color !== this.zoneState.color || contested !== this.zoneState.contested) {
      if (this.hudT <= 0) { this.hudT = 0.25; this.renderHud(); }
      this.zoneState = { color, contested };
      const z = this.zone.pos;
      this.emit?.({ t: 'zone', x: z.x, y: z.y, z: z.z, r: this.zone.r, c: color, k: contested ? 1 : inside.length ? 2 : 0 });
    }
  }

  // ---------------- Capture the Flag ----------------

  // Where the two bases go: the arena's own (Twin Forts), or else the two standing spots farthest apart (Red on the left).
  private setupCtf() {
    const a = this.arena;
    let bases = a.bases?.map((b) => b.clone());
    if (!bases) {
      const cands = [a.center.clone(), ...a.spawns.map((p) => p.clone())].filter((p) => a.edgeDist(p.clone().setY(p.y + 0.5)) > 1.5);
      const pool = cands.length >= 2 ? cands : [a.center.clone().add(new THREE.Vector3(-4, 0, 0)), a.center.clone().add(new THREE.Vector3(4, 0, 0))];
      let best: THREE.Vector3[] = [pool[0], pool[1]], bd = -1;
      for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
        const d = Math.hypot(pool[i].x - pool[j].x, pool[i].z - pool[j].z);
        if (d > bd) { bd = d; best = [pool[i], pool[j]]; }
      }
      bases = best.sort((p, q) => p.x - q.x || p.z - q.z).map((p) => p.clone().setY(p.y - 0.1)); // spawn spots are 0.1 above the floor
    }
    this.bases = bases;
    this.flags = [0, 1].map((t) => {
      const fm = makeFlag(this.tc(t), this.r.scene);
      fm.base.position.copy(bases![t]); fm.group.position.copy(bases![t]);
      return { team: t, pos: bases![t].clone(), state: 'home' as const, carrier: null, droppedT: 0, fm, vy: 0 };
    });
  }

  // A spawn spot near a team's base (the k-th closest of the ones on its side).
  private nearBase(team: number, k: number): THREE.Vector3 {
    const mine = this.bases[team], theirs = this.bases[1 - team];
    const hd = (p: THREE.Vector3, q: THREE.Vector3) => Math.hypot(p.x - q.x, p.z - q.z);
    let side = this.arena.spawns.filter((p) => hd(p, mine) < hd(p, theirs) && hd(p, mine) > 1.2);
    if (!side.length) side = [...this.arena.spawns];
    side.sort((p, q) => hd(p, mine) - hd(q, mine));
    return side[k % side.length].clone();
  }

  // Where the floor is under a point (or null if there's nothing there: the flag fell off the map).
  private groundBelow(p: THREE.Vector3): number | null {
    const ray = new RAPIER.Ray({ x: p.x, y: p.y + 0.6, z: p.z }, { x: 0, y: -1, z: 0 });
    const hit = this.physics.world.castRay(ray, 6, true, undefined, (0xffff << 16) | 0x0001, undefined, undefined, (c) => !c.isSensor() && !c.parent()?.isDynamic());
    return hit ? p.y + 0.6 - hit.timeOfImpact : null;
  }

  private returnFlag(fl: (typeof this.flags)[number], by: Fighter | null, quiet = false) {
    if (fl.carrier) fl.carrier.speedMul = 1;
    fl.state = 'home'; fl.carrier = null; fl.droppedT = 0; fl.pos.copy(this.bases[fl.team]);
    if (by) { this.log(`🏳️ ${by.name} returned the ${this.tn(fl.team)} flag!`); this.snd('beep', true); }
    else if (!quiet) this.log(`🏳️ The ${this.tn(fl.team)} flag went back home`);
  }

  // The carrier was knocked out or went out: the flag falls where they were (or goes home if that's off the map).
  private dropFlag(fl: (typeof this.flags)[number], c: Fighter | null) {
    const at = c ? c.pos() : fl.pos.clone();
    if (c) c.speedMul = 1;
    fl.carrier = null;
    const g = c && c.alive && !c.removed ? this.groundBelow(at) : null;
    if (g === null || this.arena.edgeDist(at) < -0.2) { this.returnFlag(fl, null); return; }
    fl.state = 'dropped'; fl.droppedT = 0; fl.pos.set(at.x, g, at.z);
    this.log(`⚠️ ${c?.name ?? 'Someone'} dropped the ${this.tn(fl.team)} flag!`);
  }

  private ctfBannerT = 0;
  private updateCtf(dt: number) {
    if (this.flags.length < 2) return;
    const t = this.simT;
    const live = this.fighters.filter((f) => f.alive && !f.removed);
    const hd = (p: THREE.Vector3, q: THREE.Vector3) => Math.hypot(p.x - q.x, p.z - q.z);
    for (const fl of this.flags) {
      // Carried: it rides on the carrier's back; dropped if they're knocked out or go out.
      if (fl.state === 'carried') {
        const c = fl.carrier;
        if (!c || !c.alive || c.removed || c.isKO()) this.dropFlag(fl, c);
        else { const p = c.pos(); fl.pos.set(p.x - c.facing.x * 0.35, p.y + 0.15, p.z - c.facing.z * 0.35); }
      }
      // Dropped: it goes home by itself after 15 s.
      if (fl.state === 'dropped') { fl.droppedT += dt; if (fl.droppedT > 15) this.returnFlag(fl, null); }
      // Touching a flag that's lying about or at its base: the other team takes it, your own team returns it.
      if (fl.state !== 'carried') {
        for (const f of live) {
          if (f.isKO()) continue;
          const p = f.pos();
          if (hd(p, fl.pos) > 1.3 || p.y < fl.pos.y - 0.6 || p.y > fl.pos.y + 2.6) continue;
          if (f.team !== fl.team) {
            fl.state = 'carried'; fl.carrier = f; fl.droppedT = 0; f.speedMul = 0.9;
            this.alert(`🚩 ${f.name} has the ${this.tn(fl.team)} flag!`);
            break;
          } else if (fl.state === 'dropped') { this.returnFlag(fl, f); break; }
        }
      }
    }
    // Scoring: bring their flag to your base while your own flag is home.
    for (const fl of this.flags) {
      const c = fl.carrier;
      if (fl.state !== 'carried' || !c) continue;
      const base = this.bases[c.team], p = c.pos();
      if (hd(p, base) > 2.0 || Math.abs(p.y - base.y) > 2.6) continue;
      if (this.flags[c.team].state !== 'home') {
        if ((this.noScoreHint.get(c.id) ?? 0) < t) { this.noScoreHint.set(c.id, t + 4); this.log(`🚩 ${c.name}: get your own flag back home to score!`, true); }
        continue;
      }
      const team = c.team;
      this.wins[team]++;
      this.returnFlag(fl, null, true);
      this.log(`🚩 ${c.name} captured the ${this.tn(fl.team)} flag!`);
      if (!c.isBot && !c.controlledBy) this.onStat?.('caps', c.spec.deviceId);
      this.snd('win'); this.shake(0.4);
      this.particles.burst(base.clone().setY(base.y + 1.5), this.tc(team), 30, 7);
      if (this.wins[team] >= (this.cfg.ctfCaps ?? 3)) {
        this.setPhase('matchEnd');
        this.setBanner(`${this.tn(team)} Team wins!`, 'win');
        setTimeout(() => this.endMatch(team), 2600);
      } else { this.setBanner(`🚩 ${this.tn(team)} scores! ${this.wins[0]} – ${this.wins[1]}`, 'go'); this.ctfBannerT = 2.2; }
      this.renderHud();
    }
    if (this.ctfBannerT > 0) { this.ctfBannerT -= dt; if (this.ctfBannerT <= 0 && this.phase === 'fight') this.setBanner(''); }
    // Looks: flags flutter, carried ones lean back; a base pulses while its flag is away.
    for (const fl of this.flags) {
      fl.fm.group.position.copy(fl.pos);
      fl.fm.group.rotation.z = fl.state === 'carried' ? 0.35 : 0;
      if (fl.state === 'carried' && fl.carrier) fl.fm.group.rotation.y = Math.atan2(-fl.carrier.facing.x, -fl.carrier.facing.z) + Math.PI / 2;
      waveFlag(fl.fm, t, fl.state === 'carried');
      pulseBase(fl.fm, t, fl.state === 'home');
    }
    // HUD when a flag changes hands, and online players' flags ten times a second.
    const sig = this.flags.map((fl) => fl.state + (fl.carrier?.id ?? '')).join(',');
    if (sig !== this.flagSig) { this.flagSig = sig; this.renderHud(); }
    this.flagSendT -= dt;
    if (this.flagSendT <= 0) {
      this.flagSendT = 0.1;
      this.emit?.({ t: 'flags', c: [this.tc(0), this.tc(1)], b: this.bases.flatMap((b) => [b.x, b.y, b.z]), f: this.flags.flatMap((fl) => [fl.pos.x, fl.pos.y, fl.pos.z, fl.state === 'home' ? 0 : fl.state === 'carried' ? 1 : 2, fl.carrier ? Math.atan2(-fl.carrier.facing.x, -fl.carrier.facing.z) + Math.PI / 2 : 0]) });
    }
    this.planCtfBots();
  }

  // What each bot does: run home with their flag, hunt whoever has ours, pick ours up, escort our carrier,
  // or (by turns) attack their flag / guard our base.
  private planCtfBots() {
    const live = this.fighters.filter((f) => f.alive && !f.removed);
    const hd = (p: THREE.Vector3, q: THREE.Vector3) => Math.hypot(p.x - q.x, p.z - q.z);
    for (const team of [0, 1]) {
      const mine = this.flags[team], theirs = this.flags[1 - team], base = this.bases[team];
      const bots = [...this.bots.entries()].filter(([f]) => f.alive && !f.removed && f.team === team).sort((a, b) => a[0].id - b[0].id);
      const enemies = live.filter((f) => f.team !== team && !f.isKO());
      bots.forEach(([f, bot], i) => {
        let plan: { goal: THREE.Vector3 | null; chase: Fighter | null; run: boolean; press?: boolean } = { goal: null, chase: null, run: false };
        if (theirs.carrier === f) plan = { goal: base.clone(), chase: null, run: true };
        else if (mine.state === 'carried' && mine.carrier && (i % 2 === 0 || hd(f.pos(), mine.carrier.pos()) < 7)) plan = { goal: null, chase: mine.carrier, run: false }; // about half the team hunts the carrier (more made scoring nearly impossible)
        else if (mine.state === 'dropped') plan = { goal: mine.pos.clone(), chase: null, run: false, press: true };
        else if (theirs.state === 'carried' && theirs.carrier && i % 2 === 1) {
          // Escort our carrier: stay close and fight whoever comes near them.
          const c = theirs.carrier.pos();
          const near = enemies.filter((e) => hd(e.pos(), c) < 4).sort((a, b) => hd(a.pos(), c) - hd(b.pos(), c))[0] ?? null;
          plan = near ? { goal: null, chase: near, run: false } : { goal: c.clone(), chase: null, run: false };
        } else if (bots.length > 1 && i % 2 === 1) {
          // Guard: stay near our base, fight anyone who comes close to it.
          const intruder = enemies.filter((e) => hd(e.pos(), base) < 7).sort((a, b) => hd(a.pos(), base) - hd(b.pos(), base))[0] ?? null;
          const toMid = this.bases[1 - team].clone().sub(base).setY(0).normalize().multiplyScalar(2.5);
          plan = intruder ? { goal: null, chase: intruder, run: false } : { goal: base.clone().add(toMid), chase: null, run: false };
        } else plan = { goal: theirs.state === 'carried' ? null : theirs.pos.clone(), chase: null, run: false, press: true }; // attack: go for their flag
        bot.ctf = plan;
      });
    }
  }

  // King of the Hill: fallen fighters come back after a few seconds.
  private updateRespawns(dt: number) {
    for (const rs of [...this.respawns]) {
      rs.t -= dt;
      if (rs.t > 0) continue;
      this.respawns = this.respawns.filter((x) => x !== rs);
      const e = this.roster[rs.i], old = this.rosterFighter.get(rs.i);
      if (old && !old.removed) old.destroy(this.r.scene);
      this.fighters = this.fighters.filter((x) => x !== old);
      const spawns = this.arena.spawns.filter((p) => !this.zone || p.distanceTo(this.zone.pos) > 2.5);
      // Capture the Flag: back in near your own base.
      const at = this.cfg.mode === 'ctf' && this.bases.length ? this.nearBase(e.team, Math.floor(Math.random() * 4)) : (spawns.length ? spawns : this.arena.spawns)[Math.floor(Math.random() * (spawns.length ? spawns.length : this.arena.spawns.length))];
      this.spawn({ name: e.name, color: this.cfg.mode === 'ctf' ? this.tc(e.team) : e.color, team: e.team, isBot: e.isBot, deviceId: e.deviceId, hat: e.hat, face: e.face, outfit: e.outfit, bottom: e.bottom, gloves: e.gloves, suit: e.suit, facial: e.facial, royal: e.royal, strongGrip: e.strongGrip, tags: e.tags, trail: e.trail }, at, rs.i, 2);
      this.renderHud();
    }
  }

  startRound() {
    this.clearWorld();
    this.round++;
    this.physics = new Physics();
    this.arenaDef = this.pickArena();
    this.lastArena = this.arenaDef.id;
    setTeamTint(this.cfg.teamColors);
    this.arena = this.arenaDef.build(this.physics, this.r.scene);
    Fighter.slip = this.arena.slippery ?? 1;
    this.physics.world.gravity = { x: 0, y: this.arenaDef.gravity ?? GRAVITY, z: 0 };
    this.emit?.({ t: 'round', arena: this.arenaDef.id, c: this.cfg.teamColors });
    this.r.setSky(...this.arenaDef.sky);
    this.r.camDir.copy(this.arena.cameraDir ?? Renderer.DEFAULT_CAM);
    this.r.camMinY = this.arena.camMinY ?? -2;
    this.simT = 0; this.roundT = 0; this.acc = 0; this.crowAt = -99;
    const spawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    if (this.cfg.mode === 'ctf') this.setupCtf();
    const perTeam = [0, 0];
    this.roster.forEach((e, i) => {
      const color = teamMode(this.cfg.mode) ? this.tc(e.team) : this.cfg.mode === 'horde' ? this.tc(0) : e.color;
      const at = this.cfg.mode === 'ctf' ? this.nearBase(e.team, perTeam[e.team]++) : spawns[i % spawns.length]; // Capture the Flag: each team starts at its base
      this.spawn({ name: e.name, color, team: e.team, isBot: e.isBot, deviceId: e.deviceId, hat: e.hat, face: e.face, outfit: e.outfit, bottom: e.bottom, gloves: e.gloves, suit: e.suit, facial: e.facial, royal: e.royal, strongGrip: e.strongGrip, tags: e.tags, trail: e.trail }, at, i);
    });
    if (this.cfg.mode === 'horde') {
      this.wave = 0;
      this.nextWave(true);
    } else {
      this.setPhase('countdown');
    }
    if (this.cfg.mode === 'hill') this.placeZone();
    const focus = this.fighters.map((f) => f.pos());
    this.r.updateCamera(focus, 1, 9, true);
    this.renderHud();
    if (!this.cfg.demo) this.alert(`${this.arenaDef.name}: ${this.arenaDef.hazard}`, false);
  }

  private freeSlot(): number {
    const used = new Set(this.fighters.filter((f) => !f.removed).map((f) => f.slot));
    for (let i = 0; i < MAX_FIGHTERS; i++) if (!used.has(i)) return i;
    return -1;
  }

  // The standing spot farthest from any danger (the Horde boss drops in here: the middle of some maps is a crater,
  // a moat, a river or a grinder; user report).
  private safestSpot(): THREE.Vector3 {
    const spots = [this.arena.center.clone(), ...this.arena.spawns.map((p) => p.clone())];
    return spots.reduce((a, c) => (this.arena.edgeDist(c.clone().setY(c.y + 0.5)) > this.arena.edgeDist(a.clone().setY(a.y + 0.5)) ? c : a));
  }

  private spawn(spec: FighterSpec, at: THREE.Vector3, rosterIndex = -1, drop = 0): Fighter | null {
    const slot = this.freeSlot();
    if (slot < 0) return null;
    // Random sizes (lobby setting, user request): regular about half the time, a baby or a big man a quarter each,
    // and very rarely (1 in 100) boss-sized, never two at once. It's rolled for every fighter, so with 8 of them
    // 1 in 20 meant a boss in a third of all rounds (user report: too common). Your own costume stays; only the size and its strengths change.
    if (this.cfg.randomSize && !this.cfg.demo && rosterIndex >= 0 && (spec.kind ?? 'normal') === 'normal') {
      const r = Math.random();
      const bossIn = this.fighters.some((f) => f.alive && !f.removed && f.spec.size === 'boss');
      const size = r < 0.01 && !bossIn ? 'boss' : r < 0.26 ? 'baby' : r < 0.51 ? 'bigman' : undefined;
      spec = { ...spec, size };
      if (size === 'boss') this.log(`👑 ${spec.name} is BOSS-sized!`);
    }
    // Never spawn anyone over a hazard (the middle of Moon Crater is a crater): take the nearest safe spawn spot instead.
    if (this.arena.edgeDist(at.clone().setY(at.y + 0.5)) < 0.4) {
      const ok = this.arena.spawns.filter((p) => this.arena.edgeDist(p.clone().setY(p.y + 0.5)) >= 0.4);
      if (ok.length) at = ok.reduce((a, c) => (c.distanceTo(at) < a.distanceTo(at) ? c : a));
    }
    const pos = at.clone(); pos.y += drop;
    const yaw = Math.atan2(this.arena.center.x - pos.x, this.arena.center.z - pos.z);
    const f = new Fighter(this.physics, this.r.scene, spec, slot, pos, yaw);
    // A person coming back (next Horde wave) stops driving any bot they took over: it goes back to its own brain.
    if (!spec.isBot && spec.deviceId) for (const o of this.fighters) if (o.controlledBy === spec.deviceId) {
      o.giveBack();
      const bot = new Bot(o, this.cfg.difficulty, true); bot.winsOf = (x) => this.winsFor(x); this.bots.set(o, bot);
      this.emit?.({ t: 'rename', id: o.id, name: o.name, color: o.color });
    }
    this.fighters.push(f);
    this.emit?.({ t: 'spawn', id: f.id, spec: { ...spec, deviceId: undefined } });
    if (spec.isBot) {
      const bot = new Bot(f, spec.kind === 'boss' ? 'hard' : this.cfg.difficulty);
      bot.winsOf = (o) => this.winsFor(o);
      this.bots.set(f, bot);
      if (rosterIndex >= 0 && this.cfg.mode !== 'horde') {
        // Compare this bot's side with the average of all bot sides.
        const sides = this.roster.map((e, i) => (e.isBot ? (teamMode(this.cfg.mode) ? this.wins[e.team] : this.wins[i]) : null)).filter((x): x is number => x !== null);
        const avg = sides.reduce((a, b) => a + b, 0) / Math.max(1, sides.length);
        const mine = teamMode(this.cfg.mode) ? this.wins[spec.team] : this.wins[rosterIndex];
        bot.setBoost(THREE.MathUtils.clamp(1 - 0.15 * (mine - avg), 0.55, 1.25));
      }
    }
    if (rosterIndex >= 0) this.rosterFighter.set(rosterIndex, f);
    return f;
  }

  private nextWave(first = false) {
    this.wave++;
    // Anyone driving a bot (Take over a bot) gets their own fighter back this wave: the bot gets its brain back first,
    // whatever happens below (user report: people stayed stuck in the bot).
    if (!first) for (const o of this.fighters) if (o.controlledBy) {
      o.giveBack();
      if (o.alive && !o.removed) { const bot = new Bot(o, this.cfg.difficulty, true); bot.winsOf = (x) => this.winsFor(x); this.bots.set(o, bot); }
      this.emit?.({ t: 'rename', id: o.id, name: o.name, color: o.color });
    }
    // Clear out everyone who went out last wave (goons too) before bringing players back: they still held their
    // places, and with a full party plus goons there was no room left, so fallen players never came back.
    const kosOf = new Map<number, number>(); // in Horde, knockouts add up over the whole game, not per wave
    if (!first) {
      this.roster.forEach((_, i) => { const f = this.rosterFighter.get(i); if (f) kosOf.set(i, f.koCount); });
      for (const f of this.fighters) if (!f.alive && !f.removed) { this.bots.delete(f); f.destroy(this.r.scene); }
      this.fighters = this.fighters.filter((f) => !f.removed);
    }
    // Bring back everyone on the player team who fell out.
    const spawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    this.roster.forEach((e, i) => {
      const f = this.rosterFighter.get(i);
      if (!first && (!f || !f.alive)) {
        const kos = kosOf.get(i) ?? 0;
        if (f && !f.removed) f.destroy(this.r.scene);
        this.fighters = this.fighters.filter((x) => x !== f);
        const nf = this.spawn({ name: e.name, color: this.tc(0), team: 0, isBot: e.isBot, deviceId: e.deviceId, hat: e.hat, face: e.face, outfit: e.outfit, bottom: e.bottom, gloves: e.gloves, suit: e.suit, facial: e.facial, royal: e.royal, strongGrip: e.strongGrip, tags: e.tags, trail: e.trail }, spawns[i % spawns.length], i, 4);
        if (nf) { nf.koCount = kos; nf.showWear(); }
      }
    });
    this.fighters = this.fighters.filter((f) => !f.removed);
    const room = MAX_FIGHTERS - this.fighters.length;
    const boss = this.wave % 5 === 0;
    const goons = Math.min(room - (boss ? 1 : 0), boss ? Math.floor(this.wave / 5) : Math.min(7, 1 + this.wave));
    const edgeSpawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    const enemyNames = ['Grumble', 'Lump', 'Knuckles', 'Bonk', 'Sludge', 'Moss', 'Grit', 'Thud', 'Wobble', 'Clod'];
    // About 2 in 5 goons are girls: a pink bow and giant eyelashes (user request).
    const girlNames = ['Gertie', 'Bertha', 'Madge', 'Brunhilda', 'Mildred', 'Ethel', 'Dot', 'Gladys'];
    // From wave 2 some goons are babies (tiny, quick, weak, with a pacifier), from wave 4 some are big men
    // (big, slow, hit hard, with a beard): user request.
    for (let i = 0; i < goons; i++) {
      const r = Math.random();
      const kind = boss ? 'bigman' : this.wave >= 4 && r < 0.18 ? 'bigman' : this.wave >= 2 && r < 0.45 ? 'baby' : 'goon';
      const girl = kind !== 'bigman' && Math.random() < 0.4;
      const base = girl ? girlNames[(i + this.wave) % girlNames.length] : enemyNames[i % enemyNames.length];
      const name = kind === 'baby' ? `Lil' ${base}` : kind === 'bigman' ? `Big ${base}` : base;
      const color = kind === 'baby' ? 0xa6c97a : kind === 'bigman' ? 0x5f7d3e : 0x84a35c;
      this.spawn({ name, color, team: 1, isBot: true, kind, hat: girl ? 'bow' : kind === 'baby' ? 'none' : 'brow', face: girl ? 'goonlash' : kind === 'baby' ? 'pacifier' : 'goon', facial: kind === 'bigman' ? 'beard' : undefined }, edgeSpawns[i % edgeSpawns.length], -1, 5 + i * 0.6);
    }
    if (boss) this.spawn({ name: 'Big Boss Brute', color: 0x7a3cc2, team: 1, isBot: true, kind: 'boss', hat: 'crown', face: 'goon' }, this.safestSpot(), -1, 7);
    this.setPhase('countdown');
    this.roundT = 0; // each Horde wave counts as a fresh round for the hungry sharks
    this.renderHud();
    this.snd('beep', true);
  }

  private setPhase(p: Phase) {
    this.phase = p;
    this.phaseT = 0;
    this.endCheckT = 0;
  }

  // ---------------- per frame ----------------

  update(dt: number) {
    if (this.paused) { this.render(0); return; }
    dt = Math.min(dt, 0.1);
    this.phaseT += dt;

    // Inputs: humans from their devices, bots from their brains.
    const frozen = this.phase === 'countdown' && this.phaseT < 2.4;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (f.isBot) {
        this.bots.get(f)?.update(dt, this.fighters, this.arena);
        if (this.cfg.demo && Math.random() < 0.002) f.input.jump = true;
      } else if (f.spec.deviceId) {
        const d = device(f.spec.deviceId) ?? (this.netInput ? { input: this.netInput(f.spec.deviceId) } : undefined);
        if (d?.input) {
          // If no physics step ran since the last frame (fast monitors), keep presses so taps aren't lost.
          const keep = this.unstepped;
          for (const k of Object.keys(d.input) as (keyof FighterInput)[]) {
            const v = d.input[k];
            (f.input as any)[k] = typeof v === 'boolean' ? v || (keep && (f.input as any)[k]) : v;
          }
          // The stick is screen-relative: if this arena's camera looks from another side (Rush Hour looks from
          // behind the trucks), turn it so "up" still means up the screen. Bots already steer in world directions.
          const cd = this.arena.cameraDir;
          if (cd) {
            const lx = -cd.x, lz = -cd.z, len = Math.hypot(lx, lz) || 1; // the way the camera looks, flat
            const Lx = lx / len, Lz = lz / len, Rx = -Lz, Rz = Lx;       // ...and screen right
            const wx = Rx * f.input.moveX + Lx * f.input.moveY, wz = Rz * f.input.moveX + Lz * f.input.moveY;
            f.input.moveX = wx; f.input.moveY = -wz;
          }
        }
      }
      if (frozen) { f.input.moveX = 0; f.input.moveY = 0; f.input.armL = f.input.armR = false; f.input.jump = false; f.input.headbutt = f.input.kick = f.input.slam = f.input.throw = false; }
    }

    // Fixed-step physics.
    this.acc += dt;
    const ctx = this.ctx();
    let steps = 0;
    while (this.acc >= STEP && steps < 4) {
      this.acc -= STEP; steps++;
      this.simT += STEP;
      for (const f of this.fighters) f.update(STEP, ctx);
      this.arena.update(STEP, this.simT, this.fighters, {
        shake: (n) => this.shake(n),
        hazardHit: (f, at) => { this.particles.burst(at, 0xffffff, 14, 5); this.snd('crush'); this.shake(0.6); this.log(`${f.name} got squashed!`); },
        feed: (t) => { if (!this.cfg.demo) this.log(t, true); }, // knockouts by the map: a small kill-feed line
        toGrave: (f) => this.toGrave(f),
        achieve: (f, id) => { if (!this.cfg.demo && !f.isBot && !f.controlledBy && f.spec.deviceId && isAchievement(id)) this.onAchieve?.(id, f.spec.deviceId); },
        announce: (t) => { if (!this.cfg.demo) this.alert(t); }, // map alerts: big, on the right, with an alarm
        roundTime: () => this.roundT,
        horde: () => this.cfg.mode === 'horde',
        calm: () => this.betweenWaves(),
        // Map sounds come with no settings; 'punch' needs a strength (it crashed the game without one: user report).
        sound: (name) => this.snd(name as keyof typeof sfx, ...(name === 'punch' ? [0.7] : [])),
        draw: () => { if (this.phase === 'fight' && this.cfg.mode !== 'horde') this.finishRound(undefined); },
        splash: (at, big) => { this.particles.burst(at, 0xdff4ff, big ? 16 : 6, big ? 5 : 2.5, 'puff'); },
        burst: (at, color, n) => this.particles.burst(at, color, n, 4),
        eliminate: (f, how) => { this.eliminate(f, how); if (how === 'crow') { this.crowAt = this.roundT; this.shake(0.5); } if (how === 'burn' || how === 'grind' || how === 'acid' || how === 'train' || how === 'lava') { this.snd('crush'); this.shake(0.5); } if (how === 'shark') { this.snd('chomp'); this.shake(0.4); if (!f.isBot && f.spec.deviceId) this.onAchieve?.('fishfood', f.spec.deviceId); } },
      });
      this.physics.step();
    }
    if (steps === 4) this.acc = 0;
    this.unstepped = steps === 0;

    this.vipSparkles(dt);
    if (!this.cfg.demo) this.propHits(dt);
    this.checkOuts(dt);
    if (this.phase === 'fight' || this.phase === 'countdown') this.roundT += dt;
    this.runPhase(dt);
    this.render(dt);
  }

  // ---------------- props as weapons (user request) ----------------
  // Boxes, balls, barrels and the rest hurt whoever they slam into, swung or thrown, harder the faster and heavier
  // they are; each hit wears the prop down, and after PROP_HITS hits it breaks and is gone for the round.
  private propSize = new WeakMap<Prop, number>();
  private propHeld = new WeakMap<Prop, { by: Fighter; t: number }>();
  private propCd = new Map<string, number>(); // "prop index:fighter id" -> time left before it can hit them again
  private propHits(dt: number) {
    if (this.phase !== 'fight') return;
    const PROP_HITS = 4;
    for (const [k, t] of this.propCd) { if (t - dt <= 0) this.propCd.delete(k); else this.propCd.set(k, t - dt); }
    const props = this.arena.props;
    props.forEach((pr, idx) => {
      if (pr.sturdy || pr.broken || (tag(pr.rb)?.heavy)) return;
      // Who has it (or last had it): they get the credit, and it never hurts them while they hold it.
      let holder: Fighter | null = null;
      for (const f of this.fighters) if (f.alive && !f.removed && f.arms.some((a) => a.grabbed === pr.rb)) { holder = f; break; }
      if (holder) this.propHeld.set(pr, { by: holder, t: this.roundT });
      const v = pr.rb.linvel(), speed = Math.hypot(v.x, v.y, v.z);
      if (speed < 4.5) return;
      let r = this.propSize.get(pr);
      if (r === undefined) { const bs = new THREE.Box3().setFromObject(pr.mesh).getBoundingSphere(new THREE.Sphere()); r = Math.min(1.6, bs.radius * 0.8); this.propSize.set(pr, r); }
      const t = pr.rb.translation(), pp = new THREE.Vector3(t.x, t.y, t.z);
      const last = this.propHeld.get(pr), by = last && this.roundT - last.t < 4 ? last.by : null;
      for (const f of this.fighters) {
        if (!f.alive || f.removed || f === holder) continue;
        if (f === by && this.roundT - last!.t < 0.6) continue; // not your own throw as it leaves your hands
        const key = `${idx}:${f.id}`;
        if (this.propCd.has(key)) continue;
        let hit: { part: (typeof f.parts)[number]; d: number } | null = null;
        for (const part of f.parts) {
          const q = part.rb.translation(), d = Math.hypot(q.x - pp.x, q.y - pp.y, q.z - pp.z);
          if (d < r + part.radius + 0.12 && (!hit || d < hit.d)) hit = { part, d };
        }
        if (!hit) continue;
        const q = hit.part.rb.translation(), pv = hit.part.rb.linvel();
        const nx = q.x - pp.x, ny = q.y - pp.y, nz = q.z - pp.z, nl = Math.hypot(nx, ny, nz) || 1;
        const closing = ((v.x - pv.x) * nx + (v.y - pv.y) * ny + (v.z - pv.z) * nz) / nl; // how fast it's coming at them
        if (closing < 4) continue;
        this.propCd.set(key, 0.6);
        const mass = pr.rb.mass();
        const dmg = Math.min(80, (closing - 3) * 9 * Math.sqrt(Math.max(0.4, mass)) * (hit.part.name === 'head' ? 1.5 : 1));
        const ko = f.takeHit(dmg, by && by !== f ? by : null);
        const at = new THREE.Vector3(q.x, q.y, q.z);
        this.particles.burst(at, ko ? 0xffe14d : 0xffffff, ko ? 16 : 8, ko ? 6 : 4);
        this.snd('punch', Math.min(1.2, dmg / 35));
        if (ko) {
          this.snd('ko'); this.shake(0.4);
          if (by && by !== f) { this.log(`${by.name} knocked out ${f.name} with a flying object!`); this.onStat?.('kos', by.spec.deviceId); }
        }
        pr.hits = (pr.hits ?? 0) + 1;
        if (pr.hits >= PROP_HITS) { this.breakProp(pr); return; }
      }
    });
  }
  // A worn-out prop smashes to bits and is gone for the rest of the round (user request: it doesn't come back).
  // It stays in the props list (online snapshots go by index), parked far ABOVE with its body switched off (maps send
  // props that fall too low back up top, which would bring it back).
  private breakProp(pr: Prop) {
    pr.broken = true;
    for (const f of this.fighters) f.dropBody((b) => b === pr.rb);
    const t = pr.rb.translation();
    this.particles.burst(new THREE.Vector3(t.x, t.y, t.z), 0xc98a4b, 22, 5);
    this.particles.burst(new THREE.Vector3(t.x, t.y, t.z), 0xffffff, 10, 3, 'puff');
    this.snd('crush');
    pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, false); pr.rb.setAngvel({ x: 0, y: 0, z: 0 }, false);
    pr.rb.setTranslation({ x: 0, y: 500, z: 0 }, false);
    pr.rb.setEnabled(false);
    pr.mesh.visible = false;
  }

  private ctx(): FighterContext {
    return {
      physics: this.physics,
      fighters: this.fighters,
      friendlyFire: false,
      onHit: (a, t, at, power, ko) => {
        this.particles.burst(at, ko ? 0xffe14d : 0xffffff, ko ? 18 : 7, ko ? 6 : 3.5);
        // The easter-egg royal headbutt shows off (gold burst + kill-feed line); the developer's version is quiet.
        if (a.superHeadbutt && power > 2 && !a.spec.royal) { this.particles.burst(at, 0xffc93c, 30, 9); this.shake(0.8); if (!this.cfg.demo) this.log(`👑 ${a.name} used the royal headbutt!`); }
        if (ko && a.spec.tags?.includes('champion')) this.particles.burst(at, 0xffc93c, 34, 8); // 🏆 Champion: gold explosion
        if (this.cfg.demo) return;
        this.snd('punch', Math.min(1.2, power));
        if (ko) { this.snd('ko'); this.shake(0.5); if (!this.cfg.demo) this.log(`${a.name} knocked out ${t.name}!`); this.onStat?.('kos', a.spec.deviceId); }
        else if (power > 1.1) this.shake(0.15);
      },
      onFallKO: (f, at) => {
        this.particles.burst(at, 0xffe14d, 14, 4);
        this.particles.burst(at.clone().setY(at.y - 0.6), 0xd8d0c0, 8, 2.5, 'puff');
        this.snd('ko'); this.shake(0.35);
        if (!this.cfg.demo) this.log(`${f.name} hit the ground hard!`);
      },
      onStomp: (by, victim, at) => {
        this.particles.burst(at, 0xffe14d, 18, 5);
        this.snd('ko'); this.shake(0.4);
        if (!this.cfg.demo) this.log(`${by.name} landed right on ${victim.name}!`);
      },
      onSwing: () => { if (!this.cfg.demo && Math.random() < 0.5) this.snd('whoosh'); },
    };
  }

  // 💎 VIP: a trail of sparkles while running. 🌟 Completionist: a rainbow one.
  private sparkleT = 0;
  private vipSparkles(dt: number) {
    this.sparkleT -= dt;
    if (this.sparkleT > 0) return;
    this.sparkleT = 0.2;
    for (const f of this.fighters) {
      const trail = f.spec.trail === undefined ? (f.spec.tags?.includes('completionist') ? 'completionist' : f.spec.tags?.includes('vip') ? 'vip' : null) : f.spec.trail;
      if (!f.alive || f.removed || f.isKO() || !trail) continue;
      const v = f.body.rb.linvel();
      if (Math.hypot(v.x, v.z) > 1.5) this.particles.burst(f.pos(), trail === 'completionist' ? new THREE.Color().setHSL((this.simT * 0.5) % 1, 1, 0.6).getHex() : 0xc77dff, 3, 1.5);
    }
  }

  // 🧪 Tester: end this round as a draw (Brawl and Crews).
  canSkip() { return this.phase === 'fight' && (this.cfg.mode === 'brawl' || this.cfg.mode === 'crews'); }
  skipRound() { if (this.canSkip()) { this.log('🧪 A tester skipped the round'); this.finishRound(undefined); } }

  private checkOuts(dt: number) {
    for (const f of this.fighters) {
      if (f.removed) continue;
      // (Swimmers are safe between Horde waves: they float back up.)
      if (f.alive && f.pos().y < this.arena.killY && !(f.swimming && this.betweenWaves())) this.eliminate(f);
      if (!f.alive) {
        f.outTimer += dt;
        if (f.outTimer > 1.5) f.destroy(this.r.scene);
      }
    }
  }

  // Horde, from the moment the last enemy is out until the next wave's countdown ends.
  private betweenWaves() {
    if (this.cfg.mode !== 'horde') return false;
    if (this.phase !== 'fight') return this.phase === 'waveBreak' || this.phase === 'countdown';
    return !this.fighters.some((f) => f.alive && f.team === 1);
  }

  // Round wins of a fighter's side (0 in Horde or for fighters not in the roster).
  winsFor(f: Fighter): number {
    if (this.cfg.mode === 'horde') return 0;
    if (teamMode(this.cfg.mode)) return this.wins[f.team] ?? 0;
    if (this.cfg.mode === 'hill') { const i = this.rosterIndexOf(f); return i >= 0 ? Math.floor(this.hillScore[i] / 15) : 0; } // bots gang up on whoever's ahead
    for (const [i, rf] of this.rosterFighter) if (rf === f) return this.wins[i] ?? 0;
    return 0;
  }

  // Take a fighter out of the round: fell off, drowned, ground up or burned.
  eliminate(f: Fighter, how?: string, quiet = false) {
    if (!f.alive) return;
    f.alive = false;
    f.outTimer = 0;
    for (const o of this.fighters) o.dropFighter(f);
    f.dropAll();
    f.label.visible = false;
    if (this.cfg.mode === 'hill' || this.cfg.mode === 'ctf') { const i = this.rosterIndexOf(f); if (i >= 0) this.respawns.push({ i, t: 5 }); }
    if (!this.cfg.demo) this.onStat?.('outs', f.spec.deviceId);
    if (!this.cfg.demo && !quiet) {
      this.snd('gong'); // every time someone is out
      const by = f.lastHitBy && f.lastHitBy !== f && f.sinceHit < 6 ? f.lastHitBy : null;
      this.log(this.arena.outMsg ? this.arena.outMsg(f.name, by?.name ?? null, how) : by ? `${by.name} sent ${f.name} flying!` : `${f.name} fell off!`);
    }
    this.renderHud();
    // Spooky Graveyard: anyone who goes out climbs back out of a grave as a Grave team bot, and the Grave team itself
    // keeps coming back (not in Horde, where it fights for the goons: a wave would never end).
    const wasGrave = f.grave;
    if (this.arena.riseSpot && !this.cfg.demo && this.phase === 'fight' && (!wasGrave || this.cfg.mode !== 'horde') && (f.team !== this.graveTeam() || wasGrave)) this.riseFromGrave(f);
    if (this.cfg.takeover && !this.cfg.demo && !f.isBot && f.spec.deviceId && this.phase === 'fight' && this.cfg.mode !== 'hill' && this.cfg.mode !== 'ctf') this.takeOverBot(f);
  }

  // ---------------- Spooky Graveyard's Grave team (user request) ----------------
  private isDev(f: Fighter) { return !!f.spec.deviceId && this.roster.some((e) => e.dev && e.deviceId === f.spec.deviceId); }
  private graveTeam() { return this.cfg.mode === 'horde' ? 1 : GRAVE_TEAM; }
  // Whoever goes out climbs back out of a grave as a gray Grave team bot (it isn't them: a bot). No cap (user request).
  // What each Grave team member was before (its fighter spec and roster slot), for the 1-in-20 comeback.
  private graveWas = new Map<Fighter, { spec: FighterSpec; i: number }>();
  private wasBefore(f: Fighter) {
    if (f.grave) return this.graveWas.get(f);
    return { spec: f.controlledBy ? { ...f.spec, deviceId: undefined } : f.spec, i: this.rosterIndexOf(f) };
  }
  private riseFromGrave(f: Fighter) {
    const at = this.arena.riseSpot!();
    const was = this.wasBefore(f);
    // 1 time in 20 a Grave team member who goes out comes back as whatever they were before (user request): their own
    // color, side and name, and a person gets control back. Not if their slot is already back in some other way.
    if (f.grave && was && Math.random() < 1 / 20) {
      const live = was.i >= 0 ? this.rosterFighter.get(was.i) : undefined;
      const pending = this.respawns.some((r) => r.i === was.i);
      if ((!live || live === f || !live.alive) && !pending) {
        const back = this.spawn(was.spec, at, was.i, 1.5);
        if (back) { this.log(`✨ ${back.name} broke free of the graveyard!`); this.particles.burst(at.clone().setY(0.4), 0xfff1a8, 18, 4, 'puff'); return; }
      }
    }
    const dev = this.isDev(f); // the developer climbs out still in control of it (user request)
    const g = this.spawn({ ...f.spec, name: `Grave ${f.spec.name.replace(/^Grave /, '')}`, color: GRAVE_COLOR, team: this.graveTeam(), isBot: !dev, deviceId: dev ? f.spec.deviceId : undefined, kind: f.kind === 'boss' ? 'goon' : f.kind, royal: false, strongGrip: false, tags: [], trail: null }, at, -1, 1.5);
    if (g) { g.grave = true; g.tintGrave(GRAVE_COLOR); this.emit?.({ t: 'grave', id: g.id, color: GRAVE_COLOR }); if (was) this.graveWas.set(g, was); this.log(`🪦 ${g.name} climbed out of a grave!`); this.particles.burst(at.clone().setY(0.4), 0x6b5a4a, 14, 4, 'puff'); }
  }
  // Touched by the ghost: this fighter turns into one of the Grave team right where it stands (a bot drives it now;
  // the person who was playing it is out).
  private toGrave(f: Fighter) {
    if (!f.alive || f.removed || f.team === this.graveTeam() || this.phase !== 'fight' || this.cfg.demo) return;
    const i = this.rosterIndexOf(f);
    if (i >= 0) { this.rosterFighter.delete(i); if (this.cfg.mode === 'hill' || this.cfg.mode === 'ctf') this.respawns.push({ i, t: 5 }); }
    if (!f.isBot) this.onStat?.('outs', f.spec.deviceId);
    for (const o of this.fighters) o.dropFighter(f);
    f.dropAll();
    this.bots.delete(f);
    // The developer keeps control of their (now gray) fighter (user request); anyone else's is driven by a bot.
    const dev = this.isDev(f);
    this.graveWas.set(f, { spec: f.controlledBy ? { ...f.spec, deviceId: undefined } : f.spec, i });
    f.toGrave(this.graveTeam(), GRAVE_COLOR, dev);
    if (!dev) { const bot = new Bot(f, this.cfg.difficulty); bot.winsOf = (x) => this.winsFor(x); this.bots.set(f, bot); }
    this.emit?.({ t: 'grave', id: f.id, color: GRAVE_COLOR });
    this.emit?.({ t: 'rename', id: f.id, name: f.name, color: GRAVE_COLOR });
    this.snd('gong'); this.renderHud();
  }

  // The person who just went out takes over a bot that's still in: any bot in Brawl, one on their own side in Crews
  // and Horde (never a goon). Bots still standing come first.
  private takeOverBot(f: Fighter) {
    const pool = this.fighters.filter((b) => b.alive && !b.removed && b.isBot && b.kind === 'normal' && (this.cfg.mode === 'brawl' || b.team === f.team));
    if (!pool.length) return;
    const up = pool.filter((b) => !b.isKO());
    const list = up.length ? up : pool;
    const b = list[Math.floor(Math.random() * list.length)];
    this.bots.delete(b);
    b.takeOver(f);
    this.emit?.({ t: 'rename', id: b.id, name: `${b.name} (${f.name})`, color: b.color });
    this.log(`🎮 ${f.name} took over ${b.name}!`);
    this.renderHud();
  }

  private aliveSides(): number[] {
    const sides = new Set<number>();
    for (const f of this.fighters) if (f.alive) sides.add(f.team);
    return [...sides];
  }

  private runPhase(dt: number) {
    const demo = this.cfg.demo;
    if (this.phase === 'countdown') {
      const n = 3 - Math.floor(this.phaseT / 0.8);
      const word = this.cfg.mode === 'horde' ? `Wave ${this.wave}` : this.cfg.mode === 'hill' ? 'TAKE THE HILL!' : this.cfg.mode === 'ctf' ? 'CAPTURE THE FLAG!' : 'BRAWL!';
      if (!demo) this.setBanner(n > 0 ? String(n) : word, n > 0 ? '' : 'go');
      if (!demo && Math.floor(this.phaseT / 0.8) !== Math.floor((this.phaseT - dt) / 0.8) && n >= 0) this.snd('beep', n === 0);
      if (this.phaseT > 3.0) { this.setPhase('fight'); this.setBanner(''); }
      return;
    }
    if (this.phase === 'fight') {
      if (this.cfg.mode === 'horde') {
        const players = this.fighters.some((f) => f.alive && f.team === 0);
        const enemies = this.fighters.some((f) => f.alive && f.team === 1);
        if (!players) { this.endCheckT += dt; if (this.endCheckT > 1) this.finishHorde(); }
        else if (!enemies) { this.endCheckT += dt; if (this.endCheckT > 1) { this.setPhase('waveBreak'); this.setBanner(`Wave ${this.wave} cleared!`, 'go'); this.snd('win'); } }
        else this.endCheckT = 0;
        return;
      }
      if (this.cfg.mode === 'hill') { this.updateHill(dt); this.updateRespawns(dt); return; }
      if (this.cfg.mode === 'ctf') { this.updateCtf(dt); this.updateRespawns(dt); return; }
      // (Spooky Graveyard's Grave team keeps coming back, so it doesn't count: the round ends when one real side is left,
      // and if only the Grave team is left it's a draw.)
      const all = this.aliveSides(), sides = all.filter((t) => t !== GRAVE_TEAM);
      if (sides.length <= 1) {
        this.endCheckT += dt;
        if (this.endCheckT > 1.2) this.finishRound(sides[0] ?? (all.includes(GRAVE_TEAM) ? GRAVE_TEAM : undefined));
      } else this.endCheckT = 0;
      return;
    }
    if (this.phase === 'waveBreak') {
      if (this.phaseT > 2.5) { this.setBanner(''); this.nextWave(); }
      return;
    }
    if (this.phase === 'roundEnd') {
      if (this.phaseT > 3.2) {
        this.setBanner('');
        this.startRound();
      }
      return;
    }
  }

  // Only bots left fighting (every person is out), so there's something to skip.
  // Not in King of the Hill, where people come back after a few seconds.
  canSim(): boolean {
    if (this.cfg.demo || this.paused || this.phase !== 'fight' || this.cfg.mode === 'hill' || this.cfg.mode === 'ctf') return false;
    return !this.fighters.some((f) => f.alive && !f.isBot) && this.aliveSides().length > 1;
  }
  // The Sim button: decide the bots' fight right now. Every bot still in is one "ticket" for its side (a boss is three).
  sim() {
    if (!this.canSim()) return;
    const tickets = this.fighters.filter((f) => f.alive).flatMap((f) => Array(f.spec.kind === 'boss' ? 3 : f.spec.kind === 'bigman' ? 2 : 1).fill(f.team) as number[]);
    const winner = tickets[Math.floor(Math.random() * tickets.length)];
    this.log('⏩ Skipped the bots\' fight');
    if (this.cfg.mode !== 'horde') { this.finishRound(winner); return; }
    if (winner !== 0) { this.finishHorde(); return; }
    // Horde: the bots on the players' side won, so the wave is cleared and everyone comes back.
    for (const f of this.fighters) if (f.alive && f.team === 1) this.eliminate(f, undefined, true);
    this.setPhase('waveBreak'); this.setBanner(`Wave ${this.wave} cleared!`, 'go'); this.snd('win');
  }

  // A team's color and name for this match (team modes pick them in the lobby; the old fixed ones otherwise).
  tc(t: number) { return this.cfg.teamColors?.[t] ?? TEAM_COLORS[t]; }
  tn(t: number) { return this.cfg.teamNames?.[t] ?? TEAM_NAMES[t]; }

  private sideName(team: number) {
    if (this.cfg.mode === 'crews') return `${this.tn(team)} Crew`;
    if (this.cfg.mode === 'ctf') return `${this.tn(team)} Team`;
    const i = this.roster.findIndex((e) => e.team === team);
    return this.roster[i]?.name ?? '?';
  }

  private finishRound(team: number | undefined) {
    if (this.cfg.demo) { this.setPhase('roundEnd'); this.phaseT = 1.5; return; }
    if (team === GRAVE_TEAM) { this.setBanner('🪦 The graveyard wins this one!', 'go'); this.setPhase('roundEnd'); return; } // only the Grave team left: nobody scores
    if (team === undefined) {
      this.setBanner('Draw!', 'go');
      this.setPhase('roundEnd');
      return;
    }
    if (this.arenaDef.id === 'cheese') for (const f of this.fighters) if (f.alive && f.team === team && !f.isBot && !f.controlledBy && f.spec.deviceId) this.onAchieve?.('bigcheese', f.spec.deviceId);
    if (this.arenaDef.id === 'pinball') for (const f of this.fighters) if (f.alive && f.team === team && !f.isBot && !f.controlledBy && f.spec.deviceId) this.onAchieve?.('pinwizard', f.spec.deviceId);
    // Comeback Kid: won the round after being knocked out 3+ times in it.
    for (const f of this.fighters) if (f.alive && f.team === team && !f.isBot && !f.controlledBy && f.spec.deviceId && f.koCount >= 3) this.onAchieve?.('comeback', f.spec.deviceId);
    // Mama Crow just decided the round: whoever she left standing is a Mommy's Boy.
    if (this.roundT - this.crowAt < 2) {
      for (const f of this.fighters) if (f.alive && f.team === team && !f.isBot && !f.controlledBy && f.spec.deviceId) { this.log(`🍼 ${f.name} is a Mommy's Boy!`); this.onAchieve?.('mommysboy', f.spec.deviceId); }
    }
    const idx = this.cfg.mode === 'crews' ? team : this.roster.findIndex((e) => e.team === team);
    this.wins[idx]++;
    for (const e of this.roster) if (e.team === team) this.onStat?.('rounds', e.deviceId);
    this.renderHud();
    this.snd('win');
    if (this.wins[idx] >= this.cfg.roundsToWin) {
      this.setPhase('matchEnd');
      this.setBanner(`${this.sideName(team)} wins the match!`, 'win');
      setTimeout(() => this.endMatch(team), 2600);
    } else {
      this.setBanner(`${this.sideName(team)} wins the round!`, 'go');
      this.setPhase('roundEnd');
    }
  }

  private finishHorde() {
    this.setPhase('matchEnd');
    this.setBanner(`Wiped out on wave ${this.wave}`, 'win');
    const best = Number(localStorage.getItem('kp-horde-best') || 0);
    const survived = this.wave - 1;
    if (survived > best) localStorage.setItem('kp-horde-best', String(survived));
    setTimeout(() => {
      if (this.ended) return;
      this.ended = true;
      this.onEnd({ title: 'Horde over', lines: [`Waves survived: ${survived}`, `Best: ${Math.max(best, survived)}`], wave: survived });
    }, 2600);
  }

  private endMatch(team: number) {
    if (this.ended) return;
    this.ended = true;
    const lines: string[] = [];
    if (this.cfg.mode === 'crews') {
      for (let t = 0; t < 4; t++) if (this.roster.some((e) => e.team === t)) lines.push(`${this.tn(t)} Crew — ${this.wins[t]}`);
    } else if (this.cfg.mode === 'ctf') {
      for (let t = 0; t < 2; t++) lines.push(`${this.tn(t)} Team — ${this.wins[t]} capture${this.wins[t] === 1 ? '' : 's'}`);
    } else if (this.cfg.mode === 'hill') {
      this.roster.map((e, i) => ({ e, w: Math.floor(this.hillScore[i]) })).sort((a, b) => b.w - a.w).forEach(({ e, w }) => lines.push(`${e.name} — ${w} points`));
    } else {
      this.roster.map((e, i) => ({ e, w: this.wins[i] })).sort((a, b) => b.w - a.w).forEach(({ e, w }) => lines.push(`${e.name} — ${w}`));
    }
    this.onEnd({ title: `${this.sideName(team)} wins!`, lines, winners: this.roster.filter((e) => e.team === team).map((e) => e.name) });
  }

  // ---------------- drawing ----------------

  private koSig = '';
  private render(dt: number) {
    for (const f of this.fighters) if (!f.removed) f.syncMeshes(dt);
    // Redraw the scoreboard when anyone's knockout count changes (for the knockout pips).
    const sig = this.fighters.map((f) => f.koCount).join(',');
    if (sig !== this.koSig) { this.koSig = sig; this.renderHud(); }
    for (const p of this.arena.props) {
      const t = p.rb.translation(), q = p.rb.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    this.particles.update(dt);
    const showNames = !this.cfg.demo && (namesHeld() || (this.phase === 'countdown' && this.phaseT < 2.4));
    for (const f of this.fighters) if (!f.removed) f.label.visible = showNames && f.alive;
    let focus = this.fighters.filter((f) => f.alive && f.pos().y > this.arena.killY + 2).map((f) => f.pos());
    if (!focus.length) focus = [this.arena.center.clone()];
    this.r.updateCamera(focus, dt);
    this.r.render();
  }

  // ---------------- HUD ----------------

  private renderHud() {
    if (this.cfg.demo) return;
    // Knockout pips: one dot per knockout this round (wear and tear at a glance).
    const pips = (i: number) => { const n = this.rosterFighter.get(i)?.koCount ?? 0; return n ? `<span class="ko-pips" title="Knockouts this round">${n > 5 ? `●×${n}` : '●'.repeat(n)}</span>` : ''; };
    const chip = (name: string, color: number, value: string, out: boolean, i = -1) =>
      `<div class="chip${out ? ' out' : ''}" style="--c:#${color.toString(16).padStart(6, '0')}"><span class="dot"></span>${esc(name)}${i >= 0 ? pips(i) : ''}<b>${value}</b></div>`;
    let html = '';
    if (this.cfg.mode === 'horde') {
      const enemies = this.fighters.filter((f) => f.alive && f.team === 1).length;
      html = `<div class="hud-title">Horde · Wave ${this.wave} · ${enemies} enemies left</div><div class="chips">` +
        this.roster.map((e, i) => chip(e.name, this.tc(0), this.rosterFighter.get(i)?.alive ? '' : 'out', !this.rosterFighter.get(i)?.alive, i)).join('') + '</div>';
    } else if (this.cfg.mode === 'crews') {
      html = `<div class="hud-title">Crews · Round ${this.round} · first to ${this.cfg.roundsToWin}</div><div class="chips">`;
      for (let t = 0; t < 4; t++) {
        if (!this.roster.some((e) => e.team === t)) continue;
        const alive = this.fighters.filter((f) => f.alive && f.team === t).length;
        html += chip(`${this.tn(t)} (${alive})`, this.tc(t), '★'.repeat(this.wins[t]) || '–', alive === 0);
      }
      html += '</div>';
    } else if (this.cfg.mode === 'ctf') {
      // Scores, and where each team's flag is.
      const where = (t: number) => { const fl = this.flags[t]; return !fl ? '' : fl.state === 'home' ? '🏠 home' : fl.state === 'carried' ? `🏃 ${esc(fl.carrier?.name ?? '?')}` : '⚠️ dropped'; };
      html = `<div class="hud-title">Capture the Flag · first to ${this.cfg.ctfCaps ?? 3}</div><div class="chips">`;
      for (let t = 0; t < 2; t++) html += `<div class="chip" style="--c:#${this.tc(t).toString(16).padStart(6, '0')}"><span class="dot"></span>${this.tn(t)} 🚩 ${where(t)}<b>${this.wins[t]}</b></div>`;
      html += '</div>';
    } else if (this.cfg.mode === 'hill') {
      const goal = this.cfg.hillPoints ?? 60;
      html = `<div class="hud-title">King of the Hill · first to ${goal} points</div><div class="chips">` +
        this.roster.map((e, i) => chip(e.name, e.color, String(Math.floor(this.hillScore[i])), !this.rosterFighter.get(i)?.alive, i)).join('') + '</div>';
    } else {
      html = `<div class="hud-title">Brawl · Round ${this.round} · first to ${this.cfg.roundsToWin}</div><div class="chips">` +
        this.roster.map((e, i) => chip(e.name, e.color, '★'.repeat(this.wins[i]) || '–', !this.rosterFighter.get(i)?.alive, i)).join('') + '</div>';
    }
    this.hud.innerHTML = html;
    this.emit?.({ t: 'hud', html });
  }

  private setBanner(text: string, cls = '') {
    if (this.banner.dataset.text === text) return;
    showBanner(text, cls);
    this.emit?.({ t: 'banner', text, cls });
  }

  private log(text: string, minor = false) {
    feedLog(text, minor);
    this.emit?.({ t: 'feed', text, minor });
  }

  // Sounds and camera shake also go to online players.
  snd(name: keyof typeof sfx, ...args: any[]) {
    (sfx[name] as (...a: any[]) => void)(...args);
    this.emit?.({ t: 'snd', name, args });
  }
  shake(n: number) {
    this.r.addShake(n);
    this.emit?.({ t: 'shake', n });
  }

  private toast(text: string) { this.log(text); }
  // A map alert (train coming, low sign, sharks…): big on the right of the screen, with an alarm sound.
  private alert(text: string, sound = true) {
    showAlert(text, sound);
    this.emit?.({ t: 'alert', text, snd: sound });
  }

  dispose() {
    this.ended = true;
    Fighter.slip = 1;
    this.clearWorld();
    this.setBanner('');
    this.hud.innerHTML = '';
    this.feed.innerHTML = '';
    document.getElementById('alerts')!.innerHTML = '';
  }
}

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

// ---------- shared HUD helpers (used by the match and by online players' screens) ----------

export function showBanner(text: string, cls = '') {
  const banner = document.getElementById('banner')!;
  if (banner.dataset.text === text) return;
  banner.dataset.text = text;
  banner.textContent = text;
  banner.className = text ? 'show ' + cls : '';
}

let lastAlarm = 0;
export function showAlert(text: string, sound = true) {
  const box = document.getElementById('alerts')!;
  const el = document.createElement('div');
  el.className = 'alert-item';
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild!.remove();
  // The alarm, but not more than once every 1.5 s (several alerts at once shouldn't blare on and on).
  const now = performance.now();
  if (sound && now - lastAlarm > 1500) { lastAlarm = now; sfx.alert(); }
  setTimeout(() => el.classList.add('fade'), 4500);
  setTimeout(() => el.remove(), 5300);
}

export function feedLog(text: string, minor = false) {
  const feed = document.getElementById('feed')!;
  const el = document.createElement('div');
  el.className = minor ? 'feed-item minor' : 'feed-item';
  el.textContent = text;
  feed.prepend(el);
  while (feed.children.length > 5) feed.lastChild!.remove();
  setTimeout(() => el.classList.add('fade'), 3500);
  setTimeout(() => el.remove(), 4300);
}
