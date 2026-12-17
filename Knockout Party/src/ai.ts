// Computer players. Each bot fills in a FighterInput, just like a controller would.
import * as THREE from 'three';
import { KIND_STATS, type Fighter } from './fighter';
import type { ArenaInstance } from './arenas';
import { RAPIER } from './physics';

export type Difficulty = 'easy' | 'normal' | 'hard';

// Bots hesitate, miss and wander so people can keep up with them.
// power = damage dealt, sprint = whether they run, pause = chance per second to stop and hang back.
const TUNING = {
  easy:   { dumb: 0.12, throwPower: 0.55, throwAim: 0.7, react: 0.85, punchGap: 1.6, grabChance: 0.1, aim: 0.45, headbutt: 0, power: 0.6, sprint: false, pause: 0.5 },
  normal: { dumb: 0.05, throwPower: 0.7, throwAim: 0.5, react: 0.5,  punchGap: 1.0, grabChance: 0.25, aim: 0.7, headbutt: 0.06, power: 0.8, sprint: true, pause: 0.3 },
  hard:   { dumb: 0.02, throwPower: 0.85, throwAim: 0.3, react: 0.28, punchGap: 0.6, grabChance: 0.45, aim: 0.9, headbutt: 0.18, power: 1, sprint: true, pause: 0.12 },
};

type Antic = 'none' | 'yolo' | 'edgewalk' | 'flail' | 'charge' | 'lap';

export class Bot {
  target: Fighter | null = null;
  think = 0;
  punchT = 0;
  stuckT = 0;
  plan: 'chase' | 'grab' | 'carry' | 'recover' = 'chase';
  planT = 0;
  side = 0;
  wander = new THREE.Vector3();

  pauseT = 0;
  close = false;
  climbPhase = 0;
  crossing = false;
  climbing = false; // climbing up after a target that's up on something high (a box, a deck, a roof)
  climbT = 0;
  climbCd = 0;
  blockT = 0;
  ledge: THREE.Vector3 | null = null;
  // Capture the Flag (set by the match every frame): a spot to head for, someone to hunt, and `run` = carrying their
  // flag home (don't stop to fight).
  ctf: { goal: THREE.Vector3 | null; chase: Fighter | null; run: boolean; press?: boolean } | null = null; // press: on a mission (their flag): only fight someone right in the way
  hill: { pos: THREE.Vector3; r: number } | null = null; // King of the Hill: where the hill is (set by the match) // a spot at the edge above someone hanging on: stand there and punch down
  boost = 1;                              // comeback balance: < 1 when ahead, > 1 when behind
  winsOf: (f: Fighter) => number = () => 0; // round wins of a fighter's side (set by the match)
  antic: Antic = 'none';
  anticT = 0;
  anticDir = new THREE.Vector3(1, 0, 0);
  anticBrake = true; // most charges stop at the edge; only some go over
  carryLimit = 1.5 + Math.random() * 3; // bots sometimes throw too early and miss
  duckFor = 0;      // which hazard (arena.duckNow id) this bot last decided about
  duckMiss = false; // ...and whether it forgot to duck for it

  // `again`: a bot getting its body back after a person drove it (its strength was already set).
  constructor(public f: Fighter, public diff: Difficulty, again = false) {
    if (f.kind === 'normal' && !again) f.power *= TUNING[diff].power;
    f.throwPower = TUNING[diff].throwPower;
    f.throwAim = TUNING[diff].throwAim;
  }

  update(dt: number, fighters: Fighter[], arena: ArenaInstance) {
    const f = this.f, inp = f.input, T = TUNING[this.diff];
    inp.jump = false; inp.headbutt = false; inp.kick = false; inp.duck = false; inp.slam = false;
    if (!f.alive) return;
    // Forget a target that's out of the round (its physics bodies may already be gone).
    if (this.target && (!this.target.alive || this.target.removed || arena.ignore?.(this.target))) this.target = null; // or one the map has taken (Prize Grab's claw)
    const me = f.pos();

    // Being held: grab the holder with one hand and punch / headbutt them until they're knocked out.
    if (f.grabbedBy > 0 && !f.isKO()) {
      const holder = fighters.find((o) => o !== f && o.alive && o.holds(f));
      if (holder) {
        this.target = holder;
        const d = holder.pos().sub(me).setY(0);
        if (d.lengthSq() > 1e-4) { d.normalize(); inp.moveX = d.x * 0.2; inp.moveY = -d.z * 0.2; }
        inp.armL = true;   // hang on to them
        inp.sprint = false; inp.lift = false;
        this.punchT -= dt;
        if (this.punchT <= 0) {
          this.punchT = T.punchGap * 0.6 * (0.7 + Math.random() * 0.6);
          if (Math.random() < T.headbutt * 2) { inp.headbutt = true; inp.armR = true; }
          else inp.armR = !inp.armR;
        }
        return;
      }
    }
    if (f.isKO()) { inp.armL = inp.armR = false; inp.moveX = inp.moveY = 0; return; }
    // Standing on something that's about to fall (Lost & Found): run for the nearest safe thing and jump over to it.
    const esc = arena.escape?.(f.pos());
    if (esc) {
      const me0 = f.pos(), d = esc.to.clone().sub(me0).setY(0);
      if (d.lengthSq() > 0.01) d.normalize();
      inp.moveX = d.x; inp.moveY = -d.z; inp.sprint = true;
      inp.armL = inp.armR = false; inp.lift = false;
      if (f.grounded && (esc.edge < 0.9 || esc.falling)) inp.jump = true;
      return;
    }

    // Something low is about to sweep under (Laser Grid's low beams): hop over it (keep doing everything else).
    const hop = !!arena.jumpNow?.(me) && f.grounded && Math.random() > T.dumb * 4;
    // Something low is about to sweep over (Rush Hour's road signs): lie flat. Dumber bots sometimes forget.
    const duckId = arena.duckNow?.(me) ?? 0;
    if (duckId) {
      if (duckId !== this.duckFor) { this.duckFor = duckId; this.duckMiss = Math.random() < T.dumb * 1.4; }
      if (!this.duckMiss) {
        inp.duck = true; inp.moveX = inp.moveY = 0; inp.sprint = false; inp.lift = false;
        if (!f.holdingAnything()) inp.armL = inp.armR = false;
        return;
      }
    }

    // In the water (or down on the subway tracks): head for the edge, reach for it, and climb out once holding on.
    if (f.swimming || (arena.climbOut && me.y < (arena.floorY ?? 0) + 0.5 && arena.edgeDist(me) < 0.5)) {
      const dir = safeDir(arena, me);
      inp.moveX = dir.x; inp.moveY = -dir.z;
      // Hold jump and swap hands to climb out hand over hand: one hand always stays on
      // while the other lets go and grabs again (L, R, L, R). Not holding anything: keep jumping at the edge.
      inp.jump = f.holdingAnything() || performance.now() % 600 < 300;
      // Holding on to the wrong side (a tall wall behind us instead of the edge we're climbing out to)?
      // That goes nowhere: let go and reach for the right side.
      const wrongSide = f.arms.some((a) => a.joint && f.handPos(a).sub(me).setY(0).dot(dir) < -0.15);
      if (wrongSide) { inp.armL = inp.armR = false; inp.jump = false; inp.lift = false; inp.sprint = false; return; }
      if (f.holdingAnything()) {
        this.punchT -= dt;
        if (this.punchT <= 0) { this.punchT = 0.3; this.climbPhase = (this.climbPhase + 1) % 4; }
        inp.armL = this.climbPhase !== 2;
        inp.armR = this.climbPhase !== 0;
      } else { inp.armL = inp.armR = true; }
      inp.lift = false; inp.sprint = false;
      return;
    }

    // Someone knocked out close by? That's the moment to grab them: no stunts or hanging back now.
    const koNear = fighters.some((o) => o !== f && o.alive && !o.removed && o.team !== f.team && o.isKO() && !arena.ignore?.(o) && o.pos().distanceTo(me) < 5);
    if (koNear) { this.antic = 'none'; this.pauseT = 0; if (!this.target?.isKO()) this.think = Math.min(this.think, 0.1); } // and notice them right away
    // Dumb, risky stunts now and then (more often on lower difficulties).
    else if (!this.ctf && this.antics(dt, fighters, arena, T.dumb)) return; // (no stunts in Capture the Flag: bots there have a job)

    // Chasing a bot that's wandered off while a human is still around? Think again soon (bots prefer people).
    if (this.target?.isBot && this.target.pos().distanceTo(me) > 3 && this.think > 0.3 && fighters.some((o) => !o.isBot && o.alive && !o.removed && o.team !== f.team)) this.think = 0.3;
    this.think -= dt;
    if (this.think <= 0) {
      this.think = (T.react / this.boost) * (0.7 + Math.random() * 0.6);
      this.pickTarget(fighters, arena);
    }
    // Capture the Flag: hunt whoever the plan says (the enemy carrying our flag, an intruder at our base...).
    if (this.ctf?.chase && this.ctf.chase.alive && !this.ctf.chase.removed) this.target = this.ctf.chase;
    // Sometimes stop and hang back for a moment instead of attacking nonstop.
    this.pauseT -= dt;
    if (this.pauseT <= 0 && !koNear && Math.random() < T.pause * dt) this.pauseT = 0.6 + Math.random() * 1.2;
    this.close = false;
    // Someone below the floor (subway tracks, a grinder pit, outside the ring)? Don't follow them down.
    // But if they're hanging on at the edge within reach, go and stand over them and punch them off.
    this.ledge = null;
    if (arena.climbOut && this.target && this.target.pos().y < (arena.floorY ?? 0) + 0.5 && me.y > (arena.floorY ?? 0) + 0.7) {
      const tp = this.target.pos();
      if (tp.y > (arena.floorY ?? 0) - 1.8 && arena.edgeDist(tp) > -1.4) {
        const spot = tp.clone();
        for (let i = 0; i < 12 && arena.edgeDist(spot) < 0.45; i++) spot.addScaledVector(safeDir(arena, spot), 0.2);
        spot.y = me.y;
        if (arena.edgeDist(spot) >= 0.3) this.ledge = spot;
      }
      if (!this.ledge) this.target = null;
    }
    const edge = arena.edgeDist(me);
    // (Toward the arena's waypoint if it has one: on Island Hop the next rock, not the target across open sea.)
    const via = this.target ? (arena.waypoint?.(me, this.target.pos(), f.id) ?? this.target.pos()) : null;
    this.crossing = !!via && !f.isHolding() && pathTo(arena, me, via) === 'gap';
    let goal: THREE.Vector3 | null = null;
    let sprint = false;
    const holding = f.isHolding();

    // Target up on something high (a crate, the rooftop deck, a cabin roof) and we're stuck at the bottom of it?
    // Climb up after them: reach up, grab the top edge, and pull up hand over hand (user request).
    this.climbCd -= dt;
    {
      const tgt = this.target;
      const tp = tgt?.pos();
      const above = tgt && tp && !holding && !tgt.swimming && Math.abs(tgt.vel().y) < 1.5 ? tp.y - me.y : 0;
      const hd = tp ? Math.hypot(tp.x - me.x, tp.z - me.z) : 99;
      if (!this.climbing) {
        const v0 = f.vel();
        if (above > 0.7 && hd < 3 && this.climbCd <= 0 && !f.swimming && Math.hypot(v0.x, v0.z) < 0.6) this.blockT += dt; else this.blockT = 0;
        if (this.blockT > 0.5) { this.climbing = true; this.climbT = 0; this.blockT = 0; }
      } else {
        this.climbT += dt;
        const done = !tgt || above < 0.35 || hd > 4.5 || !!holding;
        if (done || this.climbT > (this.diff === 'easy' ? 4 : 7)) { this.climbing = false; if (!done) this.climbCd = 3; } // couldn't get up: try again in a bit
      }
    }

    if (holding) {
      // Carry the victim toward the nearest edge, lift, then let go to throw.
      this.plan = 'carry';
      // Walk toward the danger (edge, water, grinder, fire): the opposite of the safe direction.
      goal = me.clone().addScaledVector(safeDir(arena, me), -3);
      inp.lift = true;
      sprint = true;
      this.planT += dt;
      if (edge < 1.2 || this.planT > this.carryLimit) {
        inp.armL = inp.armR = false; // release = throw (lift is held)
        this.plan = 'chase'; this.planT = 0; this.carryLimit = 1.5 + Math.random() * 3;
      } else { inp.armL = inp.armR = true; }
    } else if (edge < 1.1 && !this.crossing && !this.ledge && this.antic !== 'yolo') {
      // Too close to the edge: get back toward the middle.
      this.plan = 'recover';
      goal = me.clone().addScaledVector(safeDir(arena, me), 3);
      sprint = true;
      inp.armL = inp.armR = false; inp.lift = false;
    } else if (this.climbing && this.target) {
      const to = this.target.pos().sub(me).setY(0);
      if (to.lengthSq() > 1e-4) to.normalize();
      inp.moveX = to.x; inp.moveY = -to.z;
      if (f.holdingAnything()) {
        // Hanging on to the side: hold jump to pull up, swapping hands one at a time (one always stays on).
        inp.lift = false; inp.jump = true;
        this.punchT -= dt;
        if (this.punchT <= 0) { this.punchT = 0.35; this.climbPhase = (this.climbPhase + 1) % 4; }
        inp.armL = this.climbPhase !== 2; inp.armR = this.climbPhase !== 0;
      } else {
        // Arms up to reach the top edge, with a hop now and then to get a hand on it.
        inp.lift = true; inp.armL = inp.armR = true;
        if (f.grounded && this.climbT > 0.3 && Math.random() < dt * 2) inp.jump = true;
      }
    } else if (this.pauseT > 0) {
      inp.armL = inp.armR = false; inp.lift = false;
      goal = null; inp.moveX = 0; inp.moveY = 0;
    } else if (this.target && this.ledge) {
      // Standing at the edge over someone hanging on: punch (and now and then kick) down at them.
      inp.lift = false;
      goal = this.ledge;
      const d = Math.hypot(this.ledge.x - me.x, this.ledge.z - me.z);
      this.close = false;
      if (d < 0.5) {
        goal = null;
        const to = this.target.pos().sub(me).setY(0).normalize();
        inp.moveX = to.x * 0.18; inp.moveY = -to.z * 0.18; // just face them
        this.punchT -= dt;
        if (this.punchT <= 0) {
          this.punchT = (T.punchGap * 0.7 / this.boost) * (0.7 + Math.random() * 0.6);
          if (Math.random() < 0.2) inp.kick = true; else if (Math.random() < 0.5) inp.armL = !inp.armL; else inp.armR = !inp.armR;
        } else if (this.punchT < T.punchGap * 0.35) { inp.armL = false; inp.armR = false; }
      } else { inp.armL = inp.armR = false; }
    } else if (this.target) {
      inp.lift = false;
      const tp = this.target.pos();
      const d = Math.hypot(tp.x - me.x, tp.z - me.z);
      goal = tp.clone();
      // Circle a little so bots don't all stack in a line.
      if (d > 3.5) goal.add(new THREE.Vector3(Math.cos(this.side) * 0.8, 0, Math.sin(this.side) * 0.8));
      this.close = d < (this.target.isDown() ? 0.9 : 1.15);
      sprint = d > 4;
      // Is there water/void between us and them? Jump short gaps; go round through the middle if it's too wide.
      const wp = arena.waypoint?.(me, tp, f.id);
      if (wp) { goal = wp; this.close = false; }
      const path = pathTo(arena, me, wp ?? tp);
      if (path === 'blocked' && me.distanceTo(arena.center) > 2) goal = arena.center.clone();
      if (path === 'gap') sprint = true;
      const wantGrab = this.target.isKO() || this.plan === 'grab';
      if (d < 1.5) {
        if (wantGrab) {
          // Stuck holding the floor or a crate instead of them? Let go for a moment and grab again.
          const wrongHold = f.holdingAnything() && !f.holds(this.target);
          inp.armL = inp.armR = !wrongHold;
          this.planT += dt;
          if (this.planT > 2) { this.plan = 'chase'; this.planT = 0; }
        } else if (this.target.isDown()) {
          // Someone's on the floor: stand over them and punch / kick down at their body.
          this.punchT -= dt;
          if (this.punchT <= 0) {
            this.punchT = (T.punchGap * 0.8 / this.boost) * (0.7 + Math.random() * 0.6);
            if (T.headbutt > 0 && Math.random() < 0.12) inp.slam = true; // flop onto them (not easy bots)
            else if (Math.random() < 0.35) inp.kick = true;
            else if (Math.random() < 0.5) inp.armL = !inp.armL; else inp.armR = !inp.armR;
          } else if (this.punchT < T.punchGap * 0.4) { inp.armL = false; inp.armR = false; }
        } else {
          this.punchT -= dt;
          if (this.punchT <= 0) {
            this.punchT = (T.punchGap / this.boost) * (0.7 + Math.random() * 0.6);
            if (Math.random() < T.headbutt) inp.headbutt = true;
            else if (Math.random() < T.headbutt * 0.4) inp.slam = true;
            else if (Math.random() < (arena.diggable ? 0.55 : 0.15)) inp.kick = true; // on Snow Spleef, kicking breaks the floor under them
            else if (Math.random() < 0.5) inp.armL = !inp.armL; else inp.armR = !inp.armR;
            if (Math.random() < T.grabChance * 0.2) { this.plan = 'grab'; this.planT = 0; }
          } else if (this.punchT < T.punchGap * 0.5) { inp.armL = false; inp.armR = false; }
        }
      } else {
        inp.armL = inp.armR = false;
        if (this.plan === 'grab' && d > 3) this.plan = 'chase';
      }
    } else {
      inp.armL = inp.armR = false; inp.lift = false;
      if (this.wander.lengthSq() === 0 || Math.random() < dt * 0.3) {
        this.wander.set((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6).add(arena.center);
      }
      goal = this.wander;
    }

    if (goal) {
      const dir = goal.clone().sub(me).setY(0);
      const dist = dir.length();
      if (this.close && this.plan !== 'carry' && this.plan !== 'recover') {
        // Right next to the target: don't shove into it, just turn to face it (a tiny push only sets facing).
        dir.normalize();
        inp.moveX = dir.x * 0.18; inp.moveY = -dir.z * 0.18;
      } else if (dist > 0.6) {
        dir.normalize();
        // Steer away from the edge when walking near it (unless carrying someone).
        if (this.plan !== 'carry' && edge < 2.2 && !this.crossing && !this.ledge && this.antic !== 'yolo') {
          dir.lerp(safeDir(arena, me), (2.2 - edge) / 2.2).normalize();
        }
        const wobble = (1 - T.aim) * 0.6;
        dir.x += (Math.random() - 0.5) * wobble; dir.z += (Math.random() - 0.5) * wobble;
        dir.normalize();
        inp.moveX = dir.x; inp.moveY = -dir.z;
      } else { inp.moveX = 0; inp.moveY = 0; }
    }
    // King of the Hill: get onto the hill, and fight whoever's on it (or about to be).
    if (this.hill && this.plan !== 'carry' && !this.ledge && this.plan !== 'recover' && !this.climbing) {
      const hp = this.hill.pos, r = this.hill.r;
      const meIn = Math.hypot(me.x - hp.x, me.z - hp.z) < r * 0.75;
      const t = this.target, tNear = t && t.alive && Math.hypot(t.pos().x - hp.x, t.pos().z - hp.z) < r + 1.5;
      if (!tNear) {
        if (!meIn) {
          const d = hp.clone().sub(me).setY(0); const dist = d.length(); d.normalize();
          inp.moveX = d.x; inp.moveY = -d.z; inp.sprint = T.sprint && dist > 3;
          inp.armL = inp.armR = false;
        } else { inp.moveX = inp.moveY = 0; } // hold the hill
      }
    }
    // Capture the Flag: head for the plan's spot (their flag, our dropped flag, our base when carrying), unless there's
    // a fight right here (carriers don't stop to fight). Bridges and the like through the arena's waypoint.
    // (Goes by the edge right now, not by `plan`: 'recover' stays set after a bot steps back from an edge, and used to
    // leave attackers standing at Twin Forts' moat for good.)
    // A jumpable gap on the way (Island Hop's rocks) counts too: then the bot sprints at the edge and jumps it.
    const ctfGoal = this.ctf?.goal ? (arena.waypoint?.(me, this.ctf.goal, f.id) ?? this.ctf.goal) : null;
    const ctfHop = !!ctfGoal && !arena.indoor && pathTo(arena, me, ctfGoal) === 'gap';
    if (this.ctf && ctfGoal && !holding && (edge > 0.9 || this.ctf.run || ctfHop) && !this.climbing) {
      const tNear = this.target && this.target.alive && !this.target.removed && this.target.pos().distanceTo(me) < (this.ctf.press ? 1.1 : 2.2);
      if (this.ctf.run || !tNear) {
        const g = ctfGoal;
        const d = g.clone().sub(me).setY(0), dist = d.length();
        if (dist > 0.5) {
          d.normalize();
          if (edge < 2.2 && !this.crossing && !ctfHop) d.lerp(safeDir(arena, me), ((2.2 - edge) / 2.2) * 0.6).normalize();
          inp.moveX = d.x; inp.moveY = -d.z; inp.sprint = (T.sprint || this.ctf.run || ctfHop) && (dist > 2.5 || ctfHop);
          if (ctfHop && edge < 0.8 && f.grounded) inp.jump = true;
          if (this.ctf.run || !holding) { inp.armL = inp.armR = false; inp.lift = false; }
        } else { inp.moveX = inp.moveY = 0; }
      }
    }
    // Walls count like edges: steer away from any wall close by (but keep going if the goal is right there).
    if ((Math.abs(inp.moveX) + Math.abs(inp.moveY)) > 0.3 && this.plan !== 'carry' && !this.crossing && !this.climbing) {
      const push = wallPush(f, me);
      const goalNear = goal && Math.hypot(goal.x - me.x, goal.z - me.z) < 1.4;
      if (push.lengthSq() > 0.0025 && !goalNear) {
        const d = new THREE.Vector3(inp.moveX, 0, -inp.moveY);
        const len = d.length();
        d.normalize().lerp(push.clone().normalize(), Math.min(0.85, push.length())).normalize().multiplyScalar(len);
        inp.moveX = d.x; inp.moveY = -d.z;
      }
    }
    // Sprint-jump across a gap when we reach the edge.
    if (this.crossing) { sprint = true; if (edge < 0.8 && f.grounded) inp.jump = true; }
    inp.sprint = sprint && (T.sprint || this.crossing);

    // Jump if we're trying to move but not getting anywhere (stuck on a box).
    const v = f.vel();
    const blockedByFighter = this.target && this.target.pos().distanceTo(me) < 2;
    if (!blockedByFighter && !this.climbing && (Math.abs(inp.moveX) + Math.abs(inp.moveY)) > 0.5 && Math.hypot(v.x, v.z) < 0.4) {
      this.stuckT += dt;
      if (this.stuckT > 0.8) { inp.jump = true; this.stuckT = 0; }
    } else this.stuckT = 0;
    if (hop) inp.jump = true;
  }

  // Returns true if a stunt is driving the bot this frame.
  private antics(dt: number, fighters: Fighter[], arena: ArenaInstance, chance: number): boolean {
    const f = this.f, inp = f.input, me = f.pos();
    if (this.antic === 'none') {
      if (f.isHolding() || Math.random() > chance * dt) return false;
      const pick: Antic[] = ['yolo', 'edgewalk', 'flail', 'charge', 'lap'];
      this.antic = pick[Math.floor(Math.random() * pick.length)];
      this.anticT = 1.5 + Math.random() * 2;
      this.anticDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      this.anticBrake = Math.random() < 0.8;
    }
    this.anticT -= dt;
    if (this.anticT <= 0 || f.isHolding()) { this.antic = 'none'; return false; }
    const go = (d: THREE.Vector3, run = false) => { inp.moveX = d.x; inp.moveY = -d.z; inp.sprint = run; };
    const edge = arena.edgeDist(me);
    switch (this.antic) {
      case 'yolo': return false; // normal chasing, but with edge safety switched off (see update)
      case 'edgewalk': {
        // Wander right up to the danger and goof around there.
        const out = safeDir(arena, me).multiplyScalar(-1);
        if (edge > 0.5) go(out);
        else { go(out.multiplyScalar(0.2)); if (Math.random() < dt * 0.6) inp.jump = true; inp.armL = Math.random() < 0.5; inp.armR = Math.random() < 0.5; }
        return true;
      }
      case 'flail':
        inp.moveX = inp.moveY = 0;
        inp.armL = Math.sin(performance.now() / 90) > 0; inp.armR = !inp.armL;
        if (Math.random() < dt * 1.5) inp.jump = true;
        return true;
      case 'charge':
        // Sprint flat out in one direction, headbutting the air. Usually skids to a stop at the edge; sometimes doesn't.
        if (this.anticBrake && edge < 1.6) { this.antic = 'none'; return false; }
        go(this.anticDir, true);
        if (Math.random() < dt * 1.2) inp.headbutt = true;
        return true;
      case 'lap': {
        // Run a lap around the middle of the arena without looking.
        const toC = arena.center.clone().sub(me).setY(0);
        const side = new THREE.Vector3(-toC.z, 0, toC.x).normalize();
        go(side.lerp(toC.normalize().multiplyScalar(-0.3), 0.3).normalize(), true);
        if (Math.random() < dt * 0.8) inp.jump = true;
        return true;
      }
    }
    return false;
  }

  // Comeback balance: bots ahead of the pack get a bit slower and weaker; bots behind get a little boost.
  setBoost(b: number) {
    const f = this.f, base = TUNING[this.diff];
    this.boost = b;
    // (a random size keeps its own strength: this used to reset a baby or big man bot to a regular one's)
    f.power = (f.kind === 'normal' ? base.power * KIND_STATS[f.spec.size ?? 'normal'].power : f.power) * b;
    f.throwPower = base.throwPower * b;
  }

  private pickTarget(fighters: Fighter[], arena: ArenaInstance) {
    const me = this.f.pos();
    let best: Fighter | null = null, bestScore = Infinity;
    // Bots prefer people a lot, but a bot right next to them (or one that just hit them) gets a fight too.
    const enemies = fighters.filter((o) => o !== this.f && o.alive && !o.removed && o.team !== this.f.team && !arena.ignore?.(o));
    for (const o of enemies) {
      const dist = o.pos().distanceTo(me);
      let score = dist;
      if (!o.isBot) score *= 0.3;                              // people first...
      else if (dist < 1.3) score *= 0.6;                       // ...but not if a bot's in your face
      if (this.f.lastHitBy === o && this.f.sinceHit < 1.2) score *= 0.6; // hit back (briefly)
      score /= 1 + 0.3 * Math.max(0, this.winsOf(o) - this.winsOf(this.f)); // gang up on whoever's ahead
      if (this.hill) { const hp = this.hill.pos, d = Math.hypot(o.pos().x - hp.x, o.pos().z - hp.z); score *= d < this.hill.r + 1 ? 0.3 : 2.5; } // King of the Hill: whoever's on the hill
      if (o.isKO()) score *= 0.1;                  // knocked out (bot or person): grab them and throw them off, before anyone still standing
      else if (o.isDown()) score *= 0.55;          // lying down: go after them
      if (o === this.target) score *= o.isBot ? 0.9 : 0.75; // stick with the current target a bit (less so with bots)
      if (score < bestScore) { bestScore = score; best = o; }
    }
    if (best !== this.target) this.side = Math.random() * Math.PI * 2;
    this.target = best;
  }
}

// Away from walls: look in 8 directions at chest height; every wall (a solid, upright, unmoving or
// kinematic surface) within reach pushes us away from it, harder the closer it is. Slopes (the moon's
// curve, ramps) and loose things (crates, fighters) don't count.
const WALL_REACH = 2.2;
const WALL_DIRS = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
function wallPush(f: Fighter, me: THREE.Vector3): THREE.Vector3 {
  const w = f.physics.world, out = new THREE.Vector3();
  for (const d of WALL_DIRS) {
    const ray = new RAPIER.Ray({ x: me.x, y: me.y, z: me.z }, { x: d.x, y: 0, z: d.z });
    const hit = w.castRayAndGetNormal(ray, WALL_REACH, true, undefined, undefined, undefined, undefined, (c) => {
      const b = c.parent();
      return !c.isSensor() && !!b && (b.isFixed() || b.isKinematic());
    });
    if (!hit || Math.abs(hit.normal.y) > 0.5) continue; // nothing there, or a slope rather than a wall
    out.addScaledVector(d, -(WALL_REACH - hit.timeOfImpact) / WALL_REACH);
  }
  return out;
}

// Direction that gets farther from danger (the slope of the arena's danger distance).
function safeDir(arena: ArenaInstance, p: THREE.Vector3): THREE.Vector3 {
  const e = 0.4;
  const gx = arena.edgeDist(p.clone().setX(p.x + e)) - arena.edgeDist(p.clone().setX(p.x - e));
  const gz = arena.edgeDist(p.clone().setZ(p.z + e)) - arena.edgeDist(p.clone().setZ(p.z - e));
  const d = new THREE.Vector3(gx, 0, gz);
  if (d.lengthSq() < 1e-6) d.copy(arena.center).sub(p).setY(0);
  if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
  return d.normalize();
}

// Walk the straight line toward `to`: 'clear' (all floor), 'gap' (a jumpable stretch of water/void,
// up to ~2 m), or 'blocked' (too wide to jump).
function pathTo(arena: ArenaInstance, from: THREE.Vector3, to: THREE.Vector3): 'clear' | 'gap' | 'blocked' {
  if (arena.indoor) return 'clear'; // indoors the only "gap" is the hazard itself: never jump it
  const dir = to.clone().sub(from).setY(0);
  const dist = Math.min(dir.length(), 9);
  if (dist < 0.5) return 'clear';
  dir.normalize();
  let gapStart = -1;
  for (let k = 0.4; k <= dist; k += 0.3) {
    const inside = arena.edgeDist(from.clone().addScaledVector(dir, k)) > 0.15;
    if (!inside && gapStart < 0) gapStart = k;
    if (inside && gapStart >= 0) return k - gapStart <= 2 ? 'gap' : 'blocked';
  }
  return gapStart < 0 ? 'clear' : 'blocked';
}
