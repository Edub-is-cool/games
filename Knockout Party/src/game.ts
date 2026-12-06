// Match flow: rounds for Brawl and Crews, waves for Horde.
import * as THREE from 'three';
import { Physics, STEP, MAX_FIGHTERS, GRAVITY } from './physics';
import { Fighter, FighterContext, FighterSpec } from './fighter';
import type { Hat, Face, Outfit } from './cosmetics';
import { ARENAS, ArenaDef, ArenaInstance } from './arenas';
import { Bot, Difficulty } from './ai';
import { Renderer, Particles } from './render';
import { device, namesHeld, FighterInput } from './input';
import { sfx } from './sfx';

export type Mode = 'brawl' | 'crews' | 'horde';

export interface RosterEntry {
  name: string;
  color: number;
  team: number;        // brawl: unique per fighter; crews: 0-3; horde: 0
  isBot: boolean;
  deviceId?: string;
  hat: Hat;
  face: Face;
  outfit: Outfit;
  royal?: boolean;      // developer powers (see admin.ts)
  strongGrip?: boolean;
}

export interface MatchConfig {
  mode: Mode;
  roundsToWin: number;
  difficulty: Difficulty;
  arena: string;        // arena id or 'random'
  demo?: boolean;       // title-screen background match
}

export const TEAM_COLORS = [0xff4d4d, 0x3d8bff, 0x3ccf5a, 0xffc933];
export const TEAM_NAMES = ['Red', 'Blue', 'Green', 'Yellow'];
export const HORDE_BLUE = 0x3d8bff;

export interface MatchResult { title: string; lines: string[]; winners?: string[]; } // winners: names on the winning side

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
    this.hud = document.getElementById('hud')!;
    this.banner = document.getElementById('banner')!;
    this.feed = document.getElementById('feed')!;
    this.hud.classList.toggle('hidden', !!cfg.demo);
    this.feed.innerHTML = '';
    this.startRound();
  }

  // ---------------- rounds / waves ----------------

  private pickArena(): ArenaDef {
    if (this.cfg.arena !== 'random') return ARENAS.find((a) => a.id === this.cfg.arena) ?? ARENAS[0];
    const pool = ARENAS.filter((a) => a.id !== this.lastArena);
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
  }

  startRound() {
    this.clearWorld();
    this.round++;
    this.physics = new Physics();
    this.arenaDef = this.pickArena();
    this.lastArena = this.arenaDef.id;
    this.arena = this.arenaDef.build(this.physics, this.r.scene);
    this.physics.world.gravity = { x: 0, y: this.arenaDef.gravity ?? GRAVITY, z: 0 };
    this.emit?.({ t: 'round', arena: this.arenaDef.id });
    this.r.setSky(...this.arenaDef.sky);
    this.r.camDir.copy(this.arena.cameraDir ?? Renderer.DEFAULT_CAM);
    this.simT = 0; this.roundT = 0; this.acc = 0;
    const spawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    this.roster.forEach((e, i) => {
      const color = this.cfg.mode === 'crews' ? TEAM_COLORS[e.team] : this.cfg.mode === 'horde' ? HORDE_BLUE : e.color;
      this.spawn({ name: e.name, color, team: e.team, isBot: e.isBot, deviceId: e.deviceId, hat: e.hat, face: e.face, outfit: e.outfit, royal: e.royal, strongGrip: e.strongGrip }, spawns[i % spawns.length], i);
    });
    if (this.cfg.mode === 'horde') {
      this.wave = 0;
      this.nextWave(true);
    } else {
      this.setPhase('countdown');
    }
    const focus = this.fighters.map((f) => f.pos());
    this.r.updateCamera(focus, 1, 9, true);
    this.renderHud();
    if (!this.cfg.demo) this.toast(`${this.arenaDef.name} — ${this.arenaDef.hazard}`);
  }

  private freeSlot(): number {
    const used = new Set(this.fighters.filter((f) => !f.removed).map((f) => f.slot));
    for (let i = 0; i < MAX_FIGHTERS; i++) if (!used.has(i)) return i;
    return -1;
  }

  private spawn(spec: FighterSpec, at: THREE.Vector3, rosterIndex = -1, drop = 0): Fighter | null {
    const slot = this.freeSlot();
    if (slot < 0) return null;
    const pos = at.clone(); pos.y += drop;
    const yaw = Math.atan2(this.arena.center.x - pos.x, this.arena.center.z - pos.z);
    const f = new Fighter(this.physics, this.r.scene, spec, slot, pos, yaw);
    this.fighters.push(f);
    this.emit?.({ t: 'spawn', id: f.id, spec: { ...spec, deviceId: undefined } });
    if (spec.isBot) {
      const bot = new Bot(f, spec.kind === 'boss' ? 'hard' : this.cfg.difficulty);
      bot.winsOf = (o) => this.winsFor(o);
      this.bots.set(f, bot);
      if (rosterIndex >= 0 && this.cfg.mode !== 'horde') {
        // Compare this bot's side with the average of all bot sides.
        const sides = this.roster.map((e, i) => (e.isBot ? (this.cfg.mode === 'crews' ? this.wins[e.team] : this.wins[i]) : null)).filter((x): x is number => x !== null);
        const avg = sides.reduce((a, b) => a + b, 0) / Math.max(1, sides.length);
        const mine = this.cfg.mode === 'crews' ? this.wins[spec.team] : this.wins[rosterIndex];
        bot.setBoost(THREE.MathUtils.clamp(1 - 0.15 * (mine - avg), 0.55, 1.25));
      }
    }
    if (rosterIndex >= 0) this.rosterFighter.set(rosterIndex, f);
    return f;
  }

  private nextWave(first = false) {
    this.wave++;
    // Bring back everyone on the player team who fell out.
    const spawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    this.roster.forEach((e, i) => {
      const f = this.rosterFighter.get(i);
      if (!first && (!f || !f.alive)) {
        const kos = f?.koCount ?? 0; // in Horde, knockouts add up over the whole game, not per wave
        if (f && !f.removed) f.destroy(this.r.scene);
        this.fighters = this.fighters.filter((x) => x !== f);
        const nf = this.spawn({ name: e.name, color: HORDE_BLUE, team: 0, isBot: e.isBot, deviceId: e.deviceId, hat: e.hat, face: e.face, outfit: e.outfit, royal: e.royal, strongGrip: e.strongGrip }, spawns[i % spawns.length], i, 4);
        if (nf) nf.koCount = kos;
      }
    });
    this.fighters = this.fighters.filter((f) => !f.removed);
    const room = MAX_FIGHTERS - this.fighters.length;
    const boss = this.wave % 5 === 0;
    const goons = Math.min(room - (boss ? 1 : 0), boss ? Math.floor(this.wave / 5) : Math.min(7, 1 + this.wave));
    const edgeSpawns = [...this.arena.spawns].sort(() => Math.random() - 0.5);
    const enemyNames = ['Grumble', 'Lump', 'Knuckles', 'Bonk', 'Sludge', 'Moss', 'Grit', 'Thud', 'Wobble', 'Clod'];
    for (let i = 0; i < goons; i++) {
      this.spawn({ name: enemyNames[i % enemyNames.length], color: 0x84a35c, team: 1, isBot: true, kind: 'goon', hat: 'brow', face: 'goon' }, edgeSpawns[i % edgeSpawns.length], -1, 5 + i * 0.6);
    }
    if (boss) this.spawn({ name: 'Big Boss Brute', color: 0x7a3cc2, team: 1, isBot: true, kind: 'boss', hat: 'crown', face: 'goon' }, this.arena.center.clone().add(new THREE.Vector3(0, 0, -1)), -1, 7);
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
        f.layoutSharesLift = (d as { layout?: string } | undefined)?.layout === 'switch';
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
      if (frozen) { f.input.moveX = 0; f.input.moveY = 0; f.input.armL = f.input.armR = false; f.input.jump = false; f.input.headbutt = f.input.kick = false; }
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
        announce: (t) => { if (!this.cfg.demo) this.toast(t); },
        roundTime: () => this.roundT,
        horde: () => this.cfg.mode === 'horde',
        sound: (name) => this.snd(name as keyof typeof sfx),
        draw: () => { if (this.phase === 'fight' && this.cfg.mode !== 'horde') this.finishRound(undefined); },
        splash: (at, big) => { this.particles.burst(at, 0xdff4ff, big ? 16 : 6, big ? 5 : 2.5, 'puff'); },
        burst: (at, color, n) => this.particles.burst(at, color, n, 4),
        eliminate: (f, how) => { this.eliminate(f, how); if (how === 'burn' || how === 'grind' || how === 'acid' || how === 'train' || how === 'lava') { this.snd('crush'); this.shake(0.5); } if (how === 'shark') { this.snd('chomp'); this.shake(0.4); } },
      });
      this.physics.step();
    }
    if (steps === 4) this.acc = 0;
    this.unstepped = steps === 0;

    this.checkOuts(dt);
    if (this.phase === 'fight' || this.phase === 'countdown') this.roundT += dt;
    this.runPhase(dt);
    this.render(dt);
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
        if (this.cfg.demo) return;
        this.snd('punch', Math.min(1.2, power));
        if (ko) { this.snd('ko'); this.shake(0.5); if (!this.cfg.demo) this.log(`${a.name} knocked out ${t.name}!`); }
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

  private checkOuts(dt: number) {
    for (const f of this.fighters) {
      if (f.removed) continue;
      if (f.alive && f.pos().y < this.arena.killY) this.eliminate(f);
      if (!f.alive) {
        f.outTimer += dt;
        if (f.outTimer > 1.5) f.destroy(this.r.scene);
      }
    }
  }

  // Round wins of a fighter's side (0 in Horde or for fighters not in the roster).
  winsFor(f: Fighter): number {
    if (this.cfg.mode === 'horde') return 0;
    if (this.cfg.mode === 'crews') return this.wins[f.team] ?? 0;
    for (const [i, rf] of this.rosterFighter) if (rf === f) return this.wins[i] ?? 0;
    return 0;
  }

  // Take a fighter out of the round: fell off, drowned, ground up or burned.
  eliminate(f: Fighter, how?: string) {
    if (!f.alive) return;
    f.alive = false;
    f.outTimer = 0;
    for (const o of this.fighters) o.dropFighter(f);
    f.dropAll();
    f.label.visible = false;
    if (!this.cfg.demo) {
      this.snd('gong'); // every time someone is out
      const by = f.lastHitBy && f.lastHitBy !== f && f.sinceHit < 6 ? f.lastHitBy : null;
      this.log(this.arena.outMsg ? this.arena.outMsg(f.name, by?.name ?? null, how) : by ? `${by.name} sent ${f.name} flying!` : `${f.name} fell off!`);
    }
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
      const word = this.cfg.mode === 'horde' ? `Wave ${this.wave}` : 'BRAWL!';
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
      const sides = this.aliveSides();
      if (sides.length <= 1) {
        this.endCheckT += dt;
        if (this.endCheckT > 1.2) this.finishRound(sides[0]);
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

  private sideName(team: number) {
    if (this.cfg.mode === 'crews') return `${TEAM_NAMES[team]} Crew`;
    const i = this.roster.findIndex((e) => e.team === team);
    return this.roster[i]?.name ?? '?';
  }

  private finishRound(team: number | undefined) {
    if (this.cfg.demo) { this.setPhase('roundEnd'); this.phaseT = 1.5; return; }
    if (team === undefined) {
      this.setBanner('Draw!', 'go');
      this.setPhase('roundEnd');
      return;
    }
    const idx = this.cfg.mode === 'crews' ? team : this.roster.findIndex((e) => e.team === team);
    this.wins[idx]++;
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
      this.onEnd({ title: 'Horde over', lines: [`Waves survived: ${survived}`, `Best: ${Math.max(best, survived)}`] });
    }, 2600);
  }

  private endMatch(team: number) {
    if (this.ended) return;
    this.ended = true;
    const lines: string[] = [];
    if (this.cfg.mode === 'crews') {
      for (let t = 0; t < 4; t++) if (this.roster.some((e) => e.team === t)) lines.push(`${TEAM_NAMES[t]} Crew — ${this.wins[t]}`);
    } else {
      this.roster.map((e, i) => ({ e, w: this.wins[i] })).sort((a, b) => b.w - a.w).forEach(({ e, w }) => lines.push(`${e.name} — ${w}`));
    }
    this.onEnd({ title: `${this.sideName(team)} wins!`, lines, winners: this.roster.filter((e) => e.team === team).map((e) => e.name) });
  }

  // ---------------- drawing ----------------

  private render(dt: number) {
    for (const f of this.fighters) if (!f.removed) f.syncMeshes(dt);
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
    const chip = (name: string, color: number, value: string, out: boolean) =>
      `<div class="chip${out ? ' out' : ''}" style="--c:#${color.toString(16).padStart(6, '0')}"><span class="dot"></span>${esc(name)}<b>${value}</b></div>`;
    let html = '';
    if (this.cfg.mode === 'horde') {
      const enemies = this.fighters.filter((f) => f.alive && f.team === 1).length;
      html = `<div class="hud-title">Horde · Wave ${this.wave} · ${enemies} enemies left</div><div class="chips">` +
        this.roster.map((e, i) => chip(e.name, HORDE_BLUE, this.rosterFighter.get(i)?.alive ? '' : 'out', !this.rosterFighter.get(i)?.alive)).join('') + '</div>';
    } else if (this.cfg.mode === 'crews') {
      html = `<div class="hud-title">Crews · Round ${this.round} · first to ${this.cfg.roundsToWin}</div><div class="chips">`;
      for (let t = 0; t < 4; t++) {
        if (!this.roster.some((e) => e.team === t)) continue;
        const alive = this.fighters.filter((f) => f.alive && f.team === t).length;
        html += chip(`${TEAM_NAMES[t]} (${alive})`, TEAM_COLORS[t], '★'.repeat(this.wins[t]) || '–', alive === 0);
      }
      html += '</div>';
    } else {
      html = `<div class="hud-title">Brawl · Round ${this.round} · first to ${this.cfg.roundsToWin}</div><div class="chips">` +
        this.roster.map((e, i) => chip(e.name, e.color, '★'.repeat(this.wins[i]) || '–', !this.rosterFighter.get(i)?.alive)).join('') + '</div>';
    }
    this.hud.innerHTML = html;
    this.emit?.({ t: 'hud', html });
  }

  private setBanner(text: string, cls = '') {
    if (this.banner.dataset.text === text) return;
    showBanner(text, cls);
    this.emit?.({ t: 'banner', text, cls });
  }

  private log(text: string) {
    feedLog(text);
    this.emit?.({ t: 'feed', text });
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

  dispose() {
    this.ended = true;
    this.clearWorld();
    this.setBanner('');
    this.hud.innerHTML = '';
    this.feed.innerHTML = '';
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

export function feedLog(text: string) {
  const feed = document.getElementById('feed')!;
  const el = document.createElement('div');
  el.className = 'feed-item';
  el.textContent = text;
  feed.prepend(el);
  while (feed.children.length > 5) feed.lastChild!.remove();
  setTimeout(() => el.classList.add('fade'), 3500);
  setTimeout(() => el.remove(), 4300);
}
