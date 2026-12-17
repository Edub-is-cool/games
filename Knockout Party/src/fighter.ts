// A fighter is an "active ragdoll": six physics bodies (body, head, two arms, two legs)
// joined at the joints. Forces push it to stand upright, walk, swing its arms and legs.
// When it gets knocked out those forces switch off and it goes limp.
import { TagId } from './tags';
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RAPIER, Physics, fighterGroups, GRAVITY, tag, BodyTag } from './physics';
import { FighterInput, emptyInput } from './input';
import { P, buildVisual, setWear, graveTint, Hat, Face, Outfit, Bottom, Gloves, Suit, Facial, Visual } from './cosmetics';

export type FighterKind = 'normal' | 'goon' | 'boss' | 'baby' | 'bigman';
// Size, hitting power, daze resistance and walking speed of each kind (Horde has babies and big men too, user request).
export const KIND_STATS: Record<FighterKind, { s: number; power: number; toughness: number; speed: number }> = {
  normal: { s: 1, power: 1, toughness: 1, speed: 1 },
  goon: { s: 0.95, power: 0.8, toughness: 0.9, speed: 1 },
  boss: { s: 1.55, power: 1.8, toughness: 3, speed: 1 },
  baby: { s: 0.6, power: 0.3, toughness: 0.4, speed: 1.45 },   // tiny, quick, weak and easy to throw
  bigman: { s: 1.3, power: 1.75, toughness: 2.6, speed: 0.85 },  // big, slow, hits hard and takes a beating
};
export type { Hat, Face, Outfit };

export interface FighterSpec {
  name: string;
  color: number;
  team: number;
  isBot: boolean;
  deviceId?: string;
  kind?: FighterKind;
  size?: FighterKind; // Random sizes (lobby setting): a baby's, big man's or boss's size and stats, keeping your own look
  hat?: Hat;
  face?: Face;
  outfit?: Outfit;
  bottom?: Bottom;
  gloves?: Gloves;
  suit?: Suit;
  facial?: Facial;
  tags?: TagId[];
  trail?: 'vip' | 'completionist' | null; // which tag trail to run with (the player's pick)
  royal?: boolean;      // developer power: royal headbutt
  strongGrip?: boolean; // developer power: grip never runs out
}

// Things the fighter needs from the match each step.
export interface FighterContext {
  physics: Physics;
  fighters: Fighter[];
  friendlyFire: boolean;
  onHit(attacker: Fighter, target: Fighter, at: THREE.Vector3, power: number, ko: boolean): void;
  onSwing(f: Fighter): void;
  onFallKO(f: Fighter, at: THREE.Vector3): void;
  onStomp(by: Fighter, victim: Fighter, at: THREE.Vector3): void;
}

type V = { x: number; y: number; z: number };
const v3 = (p: V) => new THREE.Vector3(p.x, p.y, p.z);
const q4 = (q: { x: number; y: number; z: number; w: number }) => new THREE.Quaternion(q.x, q.y, q.z, q.w);
const UP = new THREE.Vector3(0, 1, 0);
// Headbutt timing (seconds): wind-up, strike (hits count), and the whole move including recovery.
const HB_WIND = 0.35, HB_STRIKE = 0.3, HB_END = 1.25;
// Body slam (D-pad down): hop up, flop forward belly-first, then lie there a moment to get up.
const SLAM_HOP = 0.22, SLAM_DIVE = 1.2, SLAM_REST = 0.6, SLAM_CD = 2.2;

interface Part { rb: RAPIER.RigidBody; mesh: THREE.Object3D; mass: number; radius: number; half: number; name: string; }

interface Arm {
  side: number;             // -1 left, +1 right
  part: Part;
  held: boolean;
  holdT: number;
  punchT: number;
  hitIds: Set<number>;
  spam: boolean;           // this punch came right after another one: it hits much softer
  joint: RAPIER.ImpulseJoint | null;
  grabbed: RAPIER.RigidBody | null;
  grabCd: number;
  noGrab: boolean; // just threw with the throw button: no grabbing again until this arm's button is let go
}

let nextId = 0;


// Easter egg: a player named "Da (fake) Queen" or "Da (fake) King" (only the letters count) gets the royal headbutt.
export function isRoyalName(name: string) {
  const n = name.toLowerCase().replace(/[^a-z]/g, '');
  return n === 'dafakequeen' || n === 'dafakeking';
}

export class Fighter {
  static slip = 1; // how much grip the ground gives (1 = normal; Ice Rink's ice is much less), set by the match per arena
  id: number;
  slot: number;
  spec: FighterSpec;
  name: string;
  team: number;
  color: number;
  isBot: boolean;
  kind: FighterKind;
  speedKind = 1;
  s: number;              // size scale
  power: number;          // damage multiplier
  toughness: number;      // daze resistance
  parts: Part[] = [];
  body!: Part; head!: Part; legs: Part[] = [];
  arms: Arm[] = [];
  group = new THREE.Group();
  label: CSS2DObject;
  labelEl: HTMLDivElement;
  private dazeBar!: HTMLElement;
  // Knockout damage marks for this round (call after changing koCount from outside, e.g. Horde waves).
  showWear() { setWear(this.visual, this.koCount); }
  badge: CSS2DObject;
  badgeEl: HTMLDivElement;
  input: FighterInput = emptyInput();
  prev: FighterInput = emptyInput();
  facing = new THREE.Vector3(0, 0, 1);
  alive = true;          // still in the round
  removed = false;
  outTimer = 0;
  daze = 0;
  koT = 0;
  koCount = 0;
  falling = false;  // in the air (for fall knockouts)
  peakY = 0;        // highest body height since leaving the ground
  caughtT = 0;      // set by a hazard that's dragging us in (grinder rollers): no standing up, but we can jump to struggle free
  fallSafeT = 3;    // no fall knockouts right after spawning (Horde drops fighters in from the sky)      // knockouts so far this round
  staggerT = 0;
  sinceHit = 99;
  jumpCd = 0;
  hbT = -1; headbuttCd = 0; // hbT: seconds into the current headbutt (-1 = not headbutting)
  headbuttHits = new Set<number>(); headbuttMomentum = 0;
  kickT = 0; kickCd = 0; kickHits = new Set<number>();
  slamPhase = 0; slamT = 0; slamCd = 0; slamHits = new Set<number>(); slamMomentum = 0; // phase: 0 none, 1 hop, 2 dive, 3 getting up
  grounded = false;
  private prevThrow = false;
  phase = 0;
  grabbedBy = 0;
  superHeadbutt = false; // easter egg
  sincePunch = 9;   // seconds since the last punch (either hand)
  throwPower = 1;   // bots throw weaker than people
  throwAim = 0;     // random sideways error on throws (radians)
  grip = 100;       // grip strength: drains while holding on; at 0 your hands let go
  freeT = 0;        // how long both hands have been free (grip only comes back after a proper let-go)
  climbT = 0;       // time left on the current hand-over-hand climb pull
  waterT = 0;       // seconds spent in the water (swim, then drown)
  swimming = false; // set by ocean arenas each step
  liftedT = 0;
  speedMul = 1;
  launchedT = 0;
  private wasLaunched = false;    // flying from a launcher (Moon Crater's jump pads): no walk control braking you in mid-air     // set by the match (Capture the Flag: carrying a flag slows you a little)
  lastHitBy: Fighter | null = null;
  totalMass = 0;
  private visual!: Visual;

  constructor(public physics: Physics, scene: THREE.Scene, spec: FighterSpec, slot: number, pos: THREE.Vector3, yaw: number) {
    this.id = nextId++;
    this.slot = slot;
    this.spec = spec;
    this.name = spec.name;
    this.team = spec.team;
    this.color = spec.color;
    this.isBot = spec.isBot;
    this.kind = spec.kind ?? 'normal';
    const ks = KIND_STATS[spec.size ?? this.kind];
    this.speedKind = KIND_STATS[spec.size ?? this.kind].speed;
    this.s = ks.s; this.power = ks.power; this.toughness = ks.toughness;
    // Easter egg: a player named "Da (fake) Queen" has a super headbutt.
    // (Forgiving: only the letters count, so capitals, spaces and brackets don't matter.)
    this.superHeadbutt = !spec.isBot && (isRoyalName(spec.name) || !!spec.royal);
    this.facing.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.build(pos, yaw);
    this.buildMeshes();
    scene.add(this.group);

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'nametag';
    // Name, and under it a daze bar (how close to a knockout) shown with the names.
    this.labelEl.innerHTML = `<span class="nt-name"></span><div class="nt-daze"><i></i></div>`;
    this.labelEl.querySelector('.nt-name')!.textContent = this.name;
    this.dazeBar = this.labelEl.querySelector('.nt-daze i') as HTMLElement;
    this.labelEl.style.setProperty('--c', '#' + this.color.toString(16).padStart(6, '0'));
    this.label = new CSS2DObject(this.labelEl);
    this.label.position.set(0, 0.62 * this.s, 0);
    this.head.mesh.add(this.label);
    // A big badge over the head (used for the boxing ring-out countdown).
    this.badgeEl = document.createElement('div');
    this.badgeEl.className = 'badge';
    this.badge = new CSS2DObject(this.badgeEl);
    this.badge.position.set(0, 0.95 * this.s, 0);
    this.badge.visible = false;
    this.head.mesh.add(this.badge);
    this.label.visible = false;
  }

  // ---------------- construction ----------------

  private makePart(name: string, desc: RAPIER.ColliderDesc, pos: THREE.Vector3, rot: THREE.Quaternion, mass: number, radius: number, half: number): Part {
    const w = this.physics.world;
    const rb = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(rot)
        .setLinearDamping(0.15)
        .setAngularDamping(name === 'body' ? 1.2 : 0.6)
        .setCcdEnabled(name === 'body' || name === 'head'),
    );
    rb.userData = { kind: 'fighter', fighterId: this.id, part: name } satisfies BodyTag;
    desc.setMass(mass).setFriction(name.startsWith('leg') ? 1.1 : 0.6).setRestitution(0.05).setCollisionGroups(fighterGroups(this.slot));
    w.createCollider(desc, rb);
    const p: Part = { rb, mesh: new THREE.Group(), mass, radius, half, name };
    this.parts.push(p);
    return p;
  }

  private build(feet: THREE.Vector3, yaw: number) {
    const s = this.s, s3 = s * s * s;
    const rot = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    const at = (x: number, y: number, z: number) => new THREE.Vector3(x * s, y * s, z * s).applyQuaternion(rot).add(feet);

    this.body = this.makePart('body', RAPIER.ColliderDesc.capsule(P.body.half * s, P.body.r * s), at(0, P.body.y, 0), rot, P.body.mass * s3, P.body.r * s, P.body.half * s);
    this.head = this.makePart('head', RAPIER.ColliderDesc.ball(P.head.r * s), at(0, P.head.y, 0), rot, P.head.mass * s3, P.head.r * s, 0);
    const armY = P.body.y + P.arm.sy - P.arm.top;
    const aL = this.makePart('armL', RAPIER.ColliderDesc.capsule(P.arm.half * s, P.arm.r * s), at(-P.arm.sx - 0.05, armY, 0), rot, P.arm.mass * s3, P.arm.r * s, P.arm.half * s);
    const aR = this.makePart('armR', RAPIER.ColliderDesc.capsule(P.arm.half * s, P.arm.r * s), at(P.arm.sx + 0.05, armY, 0), rot, P.arm.mass * s3, P.arm.r * s, P.arm.half * s);
    const legY = P.body.y + P.leg.hy - P.leg.top;
    const lL = this.makePart('legL', RAPIER.ColliderDesc.capsule(P.leg.half * s, P.leg.r * s), at(-P.leg.hx, legY, 0), rot, P.leg.mass * s3, P.leg.r * s, P.leg.half * s);
    const lR = this.makePart('legR', RAPIER.ColliderDesc.capsule(P.leg.half * s, P.leg.r * s), at(P.leg.hx, legY, 0), rot, P.leg.mass * s3, P.leg.r * s, P.leg.half * s);
    this.legs = [lL, lR];
    this.totalMass = this.parts.reduce((a, p) => a + p.mass, 0);

    const w = this.physics.world;
    const join = (a: Part, b: Part, ax: number, ay: number, bx: number, by: number) => {
      const j = w.createImpulseJoint(RAPIER.JointData.spherical({ x: ax * s, y: ay * s, z: 0 }, { x: bx * s, y: by * s, z: 0 }), a.rb, b.rb, true);
      j.setContactsEnabled(false);
    };
    join(this.body, this.head, 0, P.head.neckBody, 0, P.head.neckHead);
    join(this.body, aL, -P.arm.sx, P.arm.sy, 0, P.arm.top);
    join(this.body, aR, P.arm.sx, P.arm.sy, 0, P.arm.top);
    join(this.body, lL, -P.leg.hx, P.leg.hy, 0, P.leg.top);
    join(this.body, lR, P.leg.hx, P.leg.hy, 0, P.leg.top);

    for (const [part, side] of [[aL, -1], [aR, 1]] as [Part, number][]) {
      this.arms.push({ side, part, held: false, holdT: 0, punchT: 0, hitIds: new Set(), spam: false, joint: null, grabbed: null, grabCd: 0, noGrab: false });
    }
  }

  private buildMeshes() {
    const sp = this.spec;
    this.visual = buildVisual({ color: this.color, hat: sp.hat ?? 'none', face: sp.face ?? 'happy', outfit: sp.outfit ?? 'none', bottom: sp.bottom, gloves: sp.gloves, suit: sp.suit, facial: sp.facial, kind: this.kind }, this.s);
    const v = this.visual;
    const map: [Part, THREE.Group][] = [[this.body, v.body], [this.head, v.head], [this.arms[0].part, v.arms[0]], [this.arms[1].part, v.arms[1]], [this.legs[0], v.legs[0]], [this.legs[1], v.legs[1]]];
    for (const [part, g] of map) { part.mesh = g; this.group.add(g); }
    this.syncMeshes();
  }

  // Show big text over the head (or hide it with null).
  setBadge(text: string | null) {
    this.badge.visible = !!text;
    if (text && this.badgeEl.textContent !== text) this.badgeEl.textContent = text;
  }

  setColor(hex: number) {
    this.color = hex;
    this.visual.main.color.set(hex);
    this.visual.light.color.set(new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.4));
    this.visual.hand.color.copy(this.visual.light.color);
    this.labelEl.style.setProperty('--c', '#' + hex.toString(16).padStart(6, '0'));
  }

  // ---------------- helpers ----------------

  // Once removed from the world the physics bodies are gone, so answer from the last known spot.
  private lastPos = new THREE.Vector3();
  private lastHead = new THREE.Vector3();
  pos(): THREE.Vector3 { return this.removed ? this.lastPos.clone() : v3(this.body.rb.translation()); }
  headPos(): THREE.Vector3 { return this.removed ? this.lastHead.clone() : v3(this.head.rb.translation()); }
  vel(): THREE.Vector3 { return this.removed ? new THREE.Vector3() : v3(this.body.rb.linvel()); }
  isKO() { return this.koT > 0; }
  // Knocked out or lying on the floor.
  isDown() { return this.koT > 0 || (!this.removed && UP.clone().applyQuaternion(q4(this.body.rb.rotation())).y < 0.55); }
  isHolding(): Fighter | null {
    for (const a of this.arms) {
      const t = a.grabbed && tag(a.grabbed);
      if (t?.kind === 'fighter') {
        const f = this.ctxFighters?.find((x) => x.id === t.fighterId);
        if (f) return f;
      }
    }
    return null;
  }
  holdingAnything() { return this.arms.some((a) => a.joint); }
  holds(f: Fighter) { return this.arms.some((a) => a.grabbed && tag(a.grabbed)?.fighterId === f.id); }
  owns(body: RAPIER.RigidBody) { return tag(body)?.fighterId === this.id; }

  private ctxFighters: Fighter[] | null = null;

  private worldPoint(part: Part, lx: number, ly: number, lz = 0): THREE.Vector3 {
    return new THREE.Vector3(lx, ly, lz).applyQuaternion(q4(part.rb.rotation())).add(v3(part.rb.translation()));
  }
  handPos(a: Arm) { return this.worldPoint(a.part, 0, -P.arm.top * this.s); }
  // Points that are hitting right now (fists mid-punch, foot mid-kick, head mid-headbutt): used by arena objects like vines.
  strikePoints(): THREE.Vector3[] {
    if (!this.alive || this.removed) return [];
    const pts: THREE.Vector3[] = [];
    for (const a of this.arms) if (a.punchT > 0) pts.push(this.handPos(a));
    if (this.kickT > 0) pts.push(this.footPos(this.legs[1]));
    if (this.hbT >= HB_WIND && this.hbT < HB_WIND + HB_STRIKE) pts.push(this.headPos());
    if (this.slamPhase === 2) pts.push(v3(this.body.rb.translation()));
    return pts;
  }
  footPos(l: Part) { return this.worldPoint(l, 0, -P.leg.top * this.s); }

  private pointVel(part: Part, p: THREE.Vector3) {
    const c = v3(part.rb.translation());
    const w = v3(part.rb.angvel());
    return v3(part.rb.linvel()).add(w.cross(p.clone().sub(c)));
  }

  private push(part: Part, f: THREE.Vector3, dt: number, at?: THREE.Vector3) {
    const imp = { x: f.x * dt, y: f.y * dt, z: f.z * dt };
    if (at) part.rb.applyImpulseAtPoint(imp, at, true);
    else part.rb.applyImpulse(imp, true);
  }

  applyImpulseAll(v: THREE.Vector3) {
    for (const p of this.parts) p.rb.applyImpulse({ x: v.x * p.mass, y: v.y * p.mass, z: v.z * p.mass }, true);
  }

  // Launched through the air (a jump pad): everything moves off at exactly this speed, along with whatever
  // we're holding (its weight would drag us down), and nothing slows us for `time` seconds.
  launch(v: THREE.Vector3, time: number) {
    const go = { x: v.x, y: v.y, z: v.z };
    for (const p of this.parts) p.rb.setLinvel(go, true);
    const held = this.isHolding();
    if (held) { for (const p of held.parts) p.rb.setLinvel(go, true); held.launchedT = time; held.fallSafeT = time + 0.6; }
    for (const a of this.arms) if (a.grabbed?.isDynamic() && tag(a.grabbed)?.kind !== 'fighter') a.grabbed.setLinvel(go, true);
    this.launchedT = time; this.fallSafeT = time + 0.6; // landing from a jump pad doesn't knock you out
  }
  // Moving our own arms and legs. In a launch the body gets the equal and opposite push, or swinging limbs
  // act like a brake in mid-air (user reports: jump pads too weak).
  private pushLimb(part: Part, f: THREE.Vector3, dt: number, at: THREE.Vector3) {
    this.push(part, f, dt, at);
    if (this.launchedT > 0) this.push(this.body, f.clone().negate(), dt);
  }

  // ---------------- per-step control ----------------

  update(dt: number, ctx: FighterContext) {
    if (!this.alive) return;
    this.ctxFighters = ctx.fighters;
    const inp = this.input, prev = this.prev;
    const s = this.s, M = this.totalMass, g = -this.physics.world.gravity.y; // arenas can change gravity (the moon)
    const rb = this.body.rb;

    this.sinceHit += dt;
    this.jumpCd -= dt; this.headbuttCd -= dt; this.kickCd -= dt; this.slamCd -= dt; this.climbT -= dt; this.sincePunch += dt; this.fallSafeT -= dt; this.caughtT -= dt;
    // Launched (jump pad): no air drag either, so the flight follows the arc it was aimed on (it used to fall short).
    const flying = this.launchedT > 0;
    if (flying !== this.wasLaunched) { for (const pt of this.parts) pt.rb.setLinearDamping(flying ? 0 : 0.15); this.wasLaunched = flying; }
    this.launchedT -= dt;
    this.staggerT -= dt; this.liftedT -= dt;
    if (this.koT > 0) {
      this.koT -= dt;
      if (this.koT <= 0) this.daze = 35;
    }
    if (this.sinceHit > 1.6) this.daze = Math.max(0, this.daze - 14 * dt);

    const ko = this.koT > 0;
    let strength = ko ? 0 : this.staggerT > 0 ? 0.35 : 1;
    if (this.liftedT > 0 && !ko) strength *= 0.25;

    // No button-mashing escape: to get free, grab whoever is holding you and knock them out.

    const p = v3(rb.translation());
    const v = v3(rb.linvel());
    const q = q4(rb.rotation());
    const up = UP.clone().applyQuaternion(q);

    // --- ground check: ray down from the body center, ignoring ourselves ---
    const standH = P.body.y * s;
    if (ko) this.slamPhase = 0;
    const slamming = this.slamPhase === 2; // diving belly-first: no standing spring, no steering
    const lying = (inp.duck || this.slamPhase >= 2) && !ko; // lie down flat (and crawl slowly)
    const ray = new RAPIER.Ray({ x: p.x, y: p.y, z: p.z }, { x: 0, y: -1, z: 0 });
    // Things we're holding (and fighters holding us) don't count as ground: pushing off something that's
    // attached to us would lift both of us into the air.
    const tied = new Set(ctx.fighters.filter((o) => o !== this && (this.holds(o) || o.holds(this))).map((o) => o.id));
    const attached = (b: RAPIER.RigidBody) => b.isDynamic() && (this.arms.some((a) => a.grabbed?.handle === b.handle) || tied.has(tag(b)?.fighterId ?? -1));
    const hit = this.physics.world.castRay(ray, standH + 0.6 * s, true, undefined, undefined, undefined, undefined,
      (c) => !c.isSensor() && !this.owns(c.parent()!) && !attached(c.parent()!));
    const toi = hit ? hit.timeOfImpact : 99;
    this.grounded = toi < standH + 0.18 * s && up.y > 0.4;

    // --- falling from higher than your own height knocks you out when you land (water doesn't count) ---
    const airborne = toi > standH + 0.35 * s;
    if (this.swimming || !airborne) {
      if (this.falling && !this.swimming && toi < 50) {
        const drop = this.peakY - (p.y - toi + standH); // how far above standing height we were
        // Landed on another fighter after a real fall? They're knocked out and we're fine.
        const under = hit ? tag(hit.collider.parent()!) : undefined;
        const victim = under?.kind === 'fighter' && under.fighterId !== this.id ? ctx.fighters.find((o) => o.id === under.fighterId && o.alive && !o.removed) : undefined;
        // Fighters just dropped in (a new Horde wave, a respawn) land harmlessly: no stomp knockouts.
        if (victim && this.fallSafeT > 0) {
          // landed on someone right after spawning: nothing happens
        } else if (victim && this.peakY - p.y > 1.0 * s && !ko) {
          if (!victim.isKO()) victim.knockOut(3);
          victim.lastHitBy = this; victim.sinceHit = 0;
          ctx.onStomp(this, victim, victim.headPos());
        } else if (drop * (g / -GRAVITY) > 5.4 * s && !ko && this.fallSafeT <= 0) {
          // Landing hurts less in low gravity (the moon).
          this.knockOut(2.5); ctx.onFallKO(this, p.clone());
        }
      }
      this.falling = false;
      this.peakY = p.y;
    } else {
      this.falling = true;
      this.peakY = Math.max(this.peakY, p.y);
    }

    // --- hover spring keeps the body at standing height (only when upright-ish) ---
    if (strength > 0 && !lying && this.caughtT <= 0 && toi < standH + 0.45 * s && up.y > 0.2) {
      const err = standH - toi;
      let fy = M * g * 0.92 + (err * 90 - v.y * 11) * M;
      fy = THREE.MathUtils.clamp(fy, 0, M * 70) * strength;
      this.push(this.body, new THREE.Vector3(0, fy, 0), dt);
    }

    // --- movement ---
    const move = new THREE.Vector3(inp.moveX, 0, -inp.moveY);
    const moving = move.lengthSq() > 0.02 && strength > 0;
    if (moving) this.facing.copy(move).normalize();
    const carrying = this.isHolding() ? 0.8 : 1;
    const speed = (lying ? 1.0 : inp.sprint ? 4.3 : 3.0) * Math.sqrt(s) * this.speedKind * carrying * this.speedMul * (this.hbT >= HB_WIND + HB_STRIKE ? 0.45 : 1);
    if (strength > 0 && !slamming && this.launchedT <= 0) {
      const want = moving ? move.clone().multiplyScalar(speed) : new THREE.Vector3();
      // Standing on something that moves by itself (a truck, a raft): move along with it.
      const under = hit && toi < standH + 0.45 * s ? hit.collider.parent() : null;
      if (under && under.isKinematic()) {
        // Its speed right where you stand: spinning ground (Record Scratch's turntable) carries you round with it.
        const gv = v3(under.linvel()).add(v3(under.angvel()).cross(this.pos().sub(v3(under.translation()))));
        want.x += gv.x; want.z += gv.z;
      }
      const dv = want.sub(new THREE.Vector3(v.x, 0, v.z));
      const accel = this.grounded || lying ? 10 * Fighter.slip : 2.2;
      const f = dv.multiplyScalar(accel * M);
      f.clampLength(0, M * 26);
      this.push(this.body, f.multiplyScalar(strength), dt);
    }

    // --- stay upright and turn to face where we're going ---
    if (strength > 0) {
      const lean = moving ? move.clone().normalize().multiplyScalar(inp.sprint ? 0.22 : 0.12) : new THREE.Vector3();
      if (this.hbT >= 0) {
        // Headbutt pose: lean back to wind up, snap forward, then a slow straighten-up.
        const k = this.hbT < HB_WIND ? -0.6 : this.hbT < HB_WIND + HB_STRIKE ? 1.1 : 0.4;
        lean.add(this.facing.clone().multiplyScalar(k));
      }
      const wantUp = lying ? this.facing.clone().add(new THREE.Vector3(0, 0.15, 0)).normalize() : UP.clone().add(lean).normalize(); // lying: tip forward onto your belly, head first
      const axis = up.clone().cross(wantUp);
      const sinA = axis.length();
      const angle = Math.atan2(sinA, up.dot(wantUp));
      if (sinA > 1e-5) axis.divideScalar(sinA);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
      const yawErr = Math.atan2(fwd.clone().cross(this.facing).y, fwd.dot(this.facing));
      const I = 0.45 * Math.pow(s, 5);
      const w = v3(rb.angvel());
      const tau = axis.multiplyScalar(angle * 60 * I).add(new THREE.Vector3(0, yawErr * 30 * I, 0)).sub(w.multiplyScalar(7 * I));
      tau.multiplyScalar(strength);
      rb.applyTorqueImpulse({ x: tau.x * dt, y: tau.y * dt, z: tau.z * dt }, true);
    }

    // --- head follows the body (a bit wobbly) ---
    {
      const qh = q4(this.head.rb.rotation());
      const qe = q.clone().multiply(qh.clone().invert());
      if (qe.w < 0) { qe.x *= -1; qe.y *= -1; qe.z *= -1; qe.w *= -1; }
      const ang = 2 * Math.acos(Math.min(1, qe.w));
      const ax = new THREE.Vector3(qe.x, qe.y, qe.z);
      if (ax.lengthSq() > 1e-8) ax.normalize();
      const Ih = 0.4 * this.head.mass * this.head.radius * this.head.radius;
      const rel = v3(this.head.rb.angvel()).sub(v3(rb.angvel()));
      const k = ko ? 0.15 : 1;
      const t = ax.multiplyScalar(ang * 260 * Ih * k).sub(rel.multiplyScalar(14 * Ih));
      this.head.rb.applyTorqueImpulse({ x: t.x * dt, y: t.y * dt, z: t.z * dt }, true);
    }

    // --- jump ---
    if (inp.jump && !prev.jump && this.grounded && !lying && this.jumpCd <= 0 && strength > 0.5) {
      rb.applyImpulse({ x: 0, y: M * 6.2 * Math.sqrt(s), z: 0 }, true);
      this.jumpCd = 0.45;
    } else if (inp.jump && !prev.jump && this.caughtT > 0 && !ko && this.jumpCd <= 0 && !this.holdingAnything()) {
      // Caught in a grinder: every jump is a hop up and toward where we're steering (spam it to struggle out).
      rb.applyImpulse({ x: move.x * M * 1.2, y: M * 4.8 * Math.sqrt(s), z: move.z * M * 1.2 }, true);
      for (const lg of this.legs) lg.rb.applyImpulse({ x: 0, y: lg.mass * 4, z: 0 }, true);
      this.jumpCd = 0.25;
    }

    // --- legs: simple walk cycle, or a kick ---
    const hv = Math.hypot(v.x, v.z);
    this.phase += dt * (1.2 + hv * 1.45); // slower, longer steps
    if (inp.kick && !prev.kick && this.kickCd <= 0 && strength > 0.5) {
      this.kickT = 0.3; this.kickCd = 0.75; this.kickHits.clear(); ctx.onSwing(this);
    }
    this.kickT -= dt;
    const bodyRight = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    this.legs.forEach((leg, i) => {
      if (strength <= 0 || lying) return;
      const side = i === 0 ? -1 : 1;
      const hip = p.clone().addScaledVector(bodyRight, side * P.leg.hx * s).addScaledVector(up, P.leg.hy * s);
      const foot = this.footPos(leg);
      let target: THREE.Vector3;
      let k = 70, c = 7;
      if (side === 1 && this.kickT > 0) {
        target = hip.clone().addScaledVector(this.facing, 0.7 * s).addScaledVector(UP, 0.15 * s);
        k = 700; c = 25;
      } else if (!this.grounded) {
        target = hip.clone().addScaledVector(UP, -0.42 * s).addScaledVector(this.facing, 0.1 * s);
      } else {
        const ph = this.phase + (side === 1 ? Math.PI : 0);
        const stride = Math.min(1, hv / 3) * 0.42 * s;
        target = hip.clone().addScaledVector(UP, -0.46 * s + Math.max(0, Math.cos(ph)) * 0.12 * s * Math.min(1, hv / 1.5))
          .addScaledVector(this.facing, Math.sin(ph) * stride);
      }
      const fv = this.pointVel(leg, foot);
      if (this.launchedT > 0) fv.sub(v); // flying: steady the leg against the body, not the ground
      const f = target.sub(foot).multiplyScalar(k * leg.mass).sub(fv.multiplyScalar(c * leg.mass));
      f.clampLength(0, leg.mass * 500);
      this.pushLimb(leg, f.multiplyScalar(strength), dt, foot);
      if (side === 1 && this.kickT > 0) this.checkHits(ctx, foot, 0.16 * s, fv, this.kickHits, 18, 'kick');
    });

    // --- body slam: hop up, then dive forward belly-first. Hits whoever the body lands on or flies into;
    // running into it hits harder. Then you lie there a moment before getting up. ---
    if (inp.slam && !prev.slam && this.slamCd <= 0 && this.slamPhase === 0 && this.hbT < 0 && strength > 0.5 && !inp.duck) {
      this.slamCd = SLAM_CD; this.slamHits.clear(); this.slamT = 0;
      this.slamMomentum = Math.max(0, v.x * this.facing.x + v.z * this.facing.z);
      if (this.grounded) {
        this.slamPhase = 1;
        rb.applyImpulse({ x: this.facing.x * M * 1.6, y: M * 4.6 * Math.sqrt(s), z: this.facing.z * M * 1.6 }, true);
        this.jumpCd = 0.45;
      } else {
        this.slamPhase = 1; this.slamT = SLAM_HOP; // already in the air: straight into the dive
      }
    }
    if (this.slamPhase > 0) {
      const before = this.slamT;
      this.slamT += dt;
      if (this.slamPhase === 1 && this.slamT >= SLAM_HOP) {
        this.slamPhase = 2; this.slamT = 0;
        // Throw the body forward and down; the head leads.
        rb.applyImpulse({ x: this.facing.x * M * 2.2, y: -M * 3.2, z: this.facing.z * M * 2.2 }, true);
        this.head.rb.applyImpulse(this.facing.clone().multiplyScalar(2.5 * this.head.mass * Math.sqrt(s)), true);
        ctx.onSwing(this);
      } else if (this.slamPhase === 2) {
        const bv = v3(rb.linvel());
        if (strength > 0) {
          const at = p.clone().addScaledVector(UP, -0.1 * s);
          this.checkHits(ctx, at, this.body.radius + 0.12 * s, bv.lengthSq() > 1 ? bv : this.facing.clone().multiplyScalar(4), this.slamHits, 45, 'slam', 1.2);
        }
        // Landed (on the floor or on someone), or dove too long (off the edge): lie there, then get up.
        const landed = before > 0.12 && (toi < 0.7 * s || (bv.y > -0.4 && toi < standH + 0.3 * s));
        if (landed || this.slamT > SLAM_DIVE) { this.slamPhase = 3; this.slamT = 0; }
      } else if (this.slamPhase === 3 && this.slamT >= SLAM_REST) {
        this.slamPhase = 0;
      }
    }

    // --- headbutt: wind up (lean back), lunge head-first, then recover. No punching or another
    // headbutt until it's over, so it can't be spammed. ---
    if (inp.headbutt && !prev.headbutt && this.headbuttCd <= 0 && this.hbT < 0 && this.slamPhase === 0 && strength > 0.5) {
      this.hbT = 0; this.headbuttCd = HB_END + 0.25; this.headbuttHits.clear();
      this.headbuttMomentum = Math.max(0, v.x * this.facing.x + v.z * this.facing.z); // run into it for a harder hit
      this.head.rb.applyImpulse(this.facing.clone().multiplyScalar(-1.6 * this.head.mass * Math.sqrt(s)), true); // pull the head back
    }
    if (this.hbT >= 0) {
      const before = this.hbT;
      this.hbT += dt;
      if (before < HB_WIND && this.hbT >= HB_WIND && strength > 0) {
        // Lunge the whole upper body forward, head first.
        this.head.rb.applyImpulse(this.facing.clone().multiplyScalar(6.5 * this.head.mass * Math.sqrt(s)), true);
        rb.applyImpulse(this.facing.clone().multiplyScalar(2.6 * this.body.mass), true);
        ctx.onSwing(this);
      }
      if (this.hbT >= HB_WIND && this.hbT < HB_WIND + HB_STRIKE && strength > 0) {
        const hp = this.headPos();
        const hvv = v3(this.head.rb.linvel());
        const target = this.isHolding();
        const bonus = target && this.arms.every((a) => a.grabbed && tag(a.grabbed)?.fighterId === target.id) ? 2 : 1;
        // The head is heavy and tied to the body, so it moves slower than a fist: count any solid contact.
        const front = hp.clone().addScaledVector(this.facing, 0.25 * s); // just in front of the face, so bodies bumping first doesn't block it
        this.checkHits(ctx, front, this.head.radius + 0.15 * s, hvv.lengthSq() > 1 ? hvv : this.facing.clone().multiplyScalar(4), this.headbuttHits, this.superHeadbutt ? 1000 : 45 * bonus, 'head', 0.8);
      }
      if (this.hbT >= HB_END) this.hbT = -1;
    }

    // --- arms: tap = punch, hold = reach and grab ---
    const chest = p.clone().addScaledVector(up, 0.18 * s);
    // Throw button (D-pad up, user request): let go of whatever you're holding and throw it, even with the arm
    // buttons still held (they don't grab again until they're let go).
    const throwNow = inp.throw && !this.prevThrow;
    this.prevThrow = inp.throw;
    if (throwNow && !ko && strength > 0 && this.holdingAnything()) {
      for (const a of this.arms) if (a.joint) { this.release(a, true); a.noGrab = true; }
    }
    for (const a of this.arms) {
      // The fighter faces +z, so the arm on the -x side (side -1) is its RIGHT hand: R moves it, L the other one
      // (they were the wrong way round).
      const pressed = (a.side < 0 ? inp.armR : inp.armL) && !ko && this.hbT < 0; // no punching mid-headbutt
      const was = a.held;
      a.held = pressed;
      a.grabCd -= dt;
      if (pressed && !was) {
        a.punchT = 0.2; a.holdT = 0; a.hitIds.clear(); ctx.onSwing(this);
        a.spam = this.sincePunch < 0.45; // mashing punches = weak punches
        this.sincePunch = 0;
      }
      if (pressed) a.holdT += dt;
      else a.noGrab = false;
      if (!pressed && was) this.release(a, inp.lift && strength > 0);
      a.punchT -= dt;

      const hand = this.handPos(a);
      const hvel = this.pointVel(a.part, hand);
      const shoulder = p.clone().addScaledVector(bodyRight, a.side * P.arm.sx * s).addScaledVector(up, P.arm.sy * s);
      let target: THREE.Vector3 | null = null;
      let k = 260, c = 20;
      if (a.punchT > 0) {
        target = shoulder.clone().addScaledVector(this.facing, 0.78 * s).addScaledVector(bodyRight, -a.side * 0.12 * s).addScaledVector(UP, 0.04 * s);
        const near = this.closestPartInFront(ctx, chest, 1.3 * s);
        if (near) target.lerp(near, near.y < chest.y - 0.25 * s ? 0.85 : 0.3); // punch down at someone on the floor
        k = 950; c = 32;
      } else if (pressed) {
        if (inp.lift) target = shoulder.clone().addScaledVector(UP, 0.56 * s).addScaledVector(this.facing, 0.12 * s);
        else if (a.joint) target = shoulder.clone().addScaledVector(this.facing, 0.42 * s).addScaledVector(UP, 0.05 * s);
        else if (inp.jump && this.holdingAnything()) target = shoulder.clone().addScaledVector(UP, 0.7 * s).addScaledVector(this.facing, 0.35 * s); // reach higher to climb
        else if (this.swimming) target = shoulder.clone().addScaledVector(this.facing, 0.45 * s).addScaledVector(UP, 0.5 * s); // reach up for a ledge
        else {
          target = shoulder.clone().addScaledVector(this.facing, 0.55 * s).addScaledVector(UP, 0.1 * s);
          // Gentle auto-aim at the closest opponent in front.
          const koPart = this.nearestKOPart(chest, 1.4 * s);
          const koPos = koPart ? v3(koPart.rb.translation()) : null;
          if (koPos && this.inFront(koPos, p)) target.copy(koPos); // reach right for a knocked-out fighter in front
          else if (koPos && !moving) this.facing.copy(koPos.clone().sub(p).setY(0).normalize()); // behind you: turn around first
          else {
            const near = this.closestPartInFront(ctx, chest, 1.3 * s);
            if (near) target.lerp(near, near.y < chest.y - 0.3 * s ? 0.9 : 0.6); // reach down for fighters on the floor
          }
        }
      }
      else if (inp.lift) target = shoulder.clone().addScaledVector(UP, 0.56 * s).addScaledVector(this.facing, 0.12 * s); // lift with empty hands: arms up
      if (target && strength > 0) {
        const f = target.sub(hand).multiplyScalar(k * a.part.mass).sub((this.launchedT > 0 ? hvel.clone().sub(v) : hvel.clone()).multiplyScalar(c * a.part.mass));
        f.clampLength(0, a.part.mass * 650);
        this.pushLimb(a.part, f.multiplyScalar(Math.max(strength, 0.3)), dt, hand);
      }
      if (a.punchT > 0 && strength > 0) this.checkHits(ctx, hand, 0.12 * s, hvel, a.hitIds, a.spam ? 2 : 9, 'punch');

      // Grab whatever the hand touches.
      // Grip has to come back past 30 before you can grab again (no dangling forever at almost no grip).
      if (pressed && !a.noGrab && !a.joint && a.holdT > 0.08 && a.grabCd <= 0 && strength > 0 && this.grip > (this.holdingAnything() ? 0 : 30)) this.tryGrab(a, hand);

    }

    // --- lift: hold Y to carry what we're holding up over our head ---
    // No lifting while someone is lifting us (two fighters lifting each other would launch both). Bots also can't while
    // they're being held; people can, or a bot that grabs you back would switch your lift button off.
    if (inp.lift && strength > 0 && (!this.isBot || this.grabbedBy === 0) && this.liftedT <= 0) {
      const held = this.arms.find((a) => a.joint && a.grabbed && a.grabbed.isDynamic() && !tag(a.grabbed)?.heavy)?.grabbed; // heavy things don't lift
      if (held) {
        const t = tag(held);
        const f = t?.kind === 'fighter' ? ctx.fighters.find((x) => x.id === t.fighterId) : undefined;
        const target = f ? f.body.rb : held;
        const mass = f ? f.totalMass : held.mass();
        if (f) f.liftedT = 0.15;
        // Measure from the floor, not our own body, so the held thing can't pull us up with it.
        const baseY = toi < 50 ? p.y - toi + standH : p.y;
        const goal = new THREE.Vector3(p.x, baseY + 1.15 * s, p.z).addScaledVector(this.facing, 0.1 * s);
        const strong = THREE.MathUtils.clamp((M * 1.3) / mass, 0.25, 1); // a boss is hard to lift
        const tp = v3(target.translation()), tv = v3(target.linvel());
        const force = goal.sub(tp).multiplyScalar(32 * mass * strong).sub(tv.multiplyScalar(6 * mass)).add(new THREE.Vector3(0, mass * g * strong, 0));
        force.clampLength(0, mass * 90);
        target.applyImpulse({ x: force.x * dt, y: force.y * dt, z: force.z * dt }, true);
        // Push back down on ourselves a little (the weight of what we're carrying).
        // With no floor under us we take all of it, or lifting in mid-air would fly us upward.
        rb.applyImpulse({ x: 0, y: -Math.max(0, force.y) * (airborne ? 1 : 0.3) * dt, z: 0 }, true);
      }
    }

    // --- climb: hold jump while holding on to hang steady; swap hands (L, R, L, R) and each fresh grab pulls you up a step ---
    // Walls and ledges hold our weight. Fighters and objects don't: pulling up on one pulls it down just as hard
    // (so you can climb up on it if it's standing on something, but you can't fly by pulling on it).
    const gripping = this.arms.filter((a) => a.joint && a.grabbed);
    const solid = gripping.filter((a) => !a.grabbed!.isDynamic());
    const pulling = solid.length ? solid : gripping;
    const anchors = pulling.map((a) => this.handPos(a));
    if (inp.jump && anchors.length && strength > 0) {
      const grip = anchors.reduce((acc, x) => acc.add(x), new THREE.Vector3()).divideScalar(anchors.length);
      const toGrip = grip.clone().sub(p).setY(0);
      if (toGrip.lengthSq() > 0.0025) this.facing.copy(toGrip.normalize());
      let f: THREE.Vector3;
      if (this.climbT > 0 && p.y < grip.y + 0.6 * s) {
        const top = grip.clone().addScaledVector(UP, 0.85 * s).addScaledVector(this.facing, 0.45 * s);
        const step = p.clone().addScaledVector(UP, 0.75 * s).addScaledVector(this.facing, 0.2 * s);
        const target = step.y < top.y ? step : top;
        f = target.sub(p).multiplyScalar(24 * M).sub(v.clone().multiplyScalar(5 * M)).add(new THREE.Vector3(0, M * g, 0));
        f.clampLength(0, M * 70);
      } else {
        // Holding jump while holding on: pull yourself up slowly (swapping hands climbs faster).
        const below = p.y < grip.y + 0.6 * s;
        const wantVy = below ? 0.9 : 0;
        f = new THREE.Vector3(0, M * g + (wantVy - v.y) * 6 * M, 0).add(below ? this.facing.clone().multiplyScalar(0) : this.facing.clone().multiplyScalar(4 * M)).sub(new THREE.Vector3(v.x, 0, v.z).multiplyScalar(3 * M));
      }
      this.push(this.body, f, dt);
      if (!solid.length) {
        for (const a of pulling) {
          const back = f.clone().multiplyScalar(-dt / pulling.length);
          const id = tag(a.grabbed!)?.fighterId;
          const o = id === undefined ? undefined : ctx.fighters.find((x) => x.id === id);
          if (o) o.applyImpulseAll(back.divideScalar(o.totalMass));
          else a.grabbed!.applyImpulse(back, true);
        }
      }
    }

    // --- grip: you can't hold on forever ---
    // Swapping hands doesn't reset it: grip only comes back once both hands have been off for a moment.
    if (this.arms.some((a) => a.joint)) {
      this.freeT = 0;
      if (!this.spec.strongGrip) this.grip -= dt * (inp.lift ? 22 / this.s : 16); // bigger fighters can hold things up for longer
      if (this.grip <= 0) {
        this.grip = 0;
        for (const a of this.arms) { this.release(a, false); a.grabCd = 1.1; }
      }
    } else {
      this.freeT += dt;
      if (this.freeT > 0.5) this.grip = Math.min(100, this.grip + dt * 30);
    }

    this.prev = { ...inp };
  }

  private closestPartInFront(ctx: FighterContext, from: THREE.Vector3, range: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null, bestD = range;
    for (const o of ctx.fighters) {
      if (o === this || !o.alive) continue;
      for (const part of [o.body, o.head]) {
        const pp = v3(part.rb.translation());
        const d = pp.distanceTo(from);
        const flat = pp.clone().sub(from).setY(0);
        if (d < bestD && (flat.length() < 0.35 * this.s || flat.normalize().dot(this.facing) > 0.3)) { bestD = d; best = pp; }
      }
    }
    return best;
  }

  private checkHits(ctx: FighterContext, at: THREE.Vector3, r: number, vel: THREE.Vector3, already: Set<number>, base: number, kind: 'punch' | 'head' | 'kick' | 'slam', minSpeed = 3) {
    const speed = vel.length();
    if (speed < minSpeed) return;
    for (const o of ctx.fighters) {
      if (o === this || !o.alive || already.has(o.id)) continue;
      for (const part of [o.head, o.body, ...o.legs]) {
        const d = distToPart(at, part);
        if (d < r + part.radius + 0.04) {
          already.add(o.id);
          const friendly = o.team === this.team && !ctx.friendlyFire;
          // A headbutt's power comes from how fast you were moving into it: standing ≈ 2/3 of a KO, sprinting
          // into someone's head (or holding them with both hands) = one-hit KO. Other hits scale with fist/foot speed.
          const power = kind === 'head' ? THREE.MathUtils.clamp(0.9 + (this.headbuttMomentum / 4.3) * 0.6, 0.9, 1.5) :
            kind === 'slam' ? THREE.MathUtils.clamp(0.8 + (this.slamMomentum / 4.3) * 0.6, 0.8, 1.4) : Math.min(1.5, Math.max(0.5, speed / 9));
          const dir = vel.clone().normalize();
          dir.y = Math.max(dir.y, 0.15);
          // Knockback: enough to stagger and wobble, not enough to launch people across the map.
          const kb = (kind === 'kick' || kind === 'slam' ? 4 : kind === 'head' ? (this.superHeadbutt ? 9 : 3) : 2.3) * power * this.power * (friendly ? 0.4 : 1);
          o.applyImpulseAll(dir.clone().normalize().multiplyScalar(kb * 0.28));
          part.rb.applyImpulse(dir.multiplyScalar(kb * part.mass * 0.45), true);
          let ko = false;
          if (!friendly) {
            const headMult = part === o.head ? (kind === 'head' ? 1.6 : 1.35) : 1;
            ko = o.takeHit(base * power * headMult * this.power, this);
          }
          ctx.onHit(this, o, at.clone(), power * (kind === 'punch' ? 1 : 1.5) * (kind === 'head' && this.superHeadbutt ? 3 : 1), ko);
          break;
        }
      }
    }
  }

  // Returns true if this hit knocked the fighter out.
  // `by` is null for hits from the map (pinball bumpers): whoever last hit you keeps the credit.
  takeHit(amount: number, by: Fighter | null): boolean {
    if (by) { this.lastHitBy = by; this.sinceHit = 0; }
    this.staggerT = 0.28;
    if (this.koT > 0) { this.koT = Math.min(this.koT + 0.4, 5); return false; }
    // Worn down: each knockout this round makes the next one a little easier (user request). Barely noticeable at
    // first, then more and more: ×1.03 after 1, ×1.15 after 3, ×1.35 after 5, ×1.8 after 8, at most ×2.5.
    const worn = Math.min(2.5, 1 + 0.02 * this.koCount + 0.01 * this.koCount * this.koCount);
    this.daze += (amount * worn) / this.toughness;
    if (this.daze >= 100) { this.knockOut(3.6); return true; }
    return false;
  }

  knockOut(t: number) {
    // Each knockout this round lasts longer than the last (fighters are rebuilt every round).
    // +1.2 s per earlier knockout until it reaches 10 s, then +1 s per knockout (no cap).
    let d = t;
    for (let i = 0; i < this.koCount; i++) d += d < 10 ? 1.2 : 1;
    this.koT = d;
    this.koCount++;
    this.showWear(); // one more mark on the clay
    this.hbT = -1;
    this.slamPhase = 0;
    this.daze = 0;
    for (const a of this.arms) this.release(a, false);
  }

  private tryGrab(a: Arm, hand: THREE.Vector3) {
    // Climbing hand over hand: the free hand only grabs above the hand that's holding on.
    if (this.input.jump) {
      const other = this.arms.find((b) => b !== a && b.joint);
      if (other && hand.y < this.handPos(other).y + 0.08 * this.s) return;
    }
    // Knocked-out fighters lying nearby come first, no exact aim needed (so a hand reaching down
    // for one doesn't end up grabbing the floor next to them).
    const ko = this.nearestKOPart(hand, 1.0 * this.s, true);
    if (ko) {
      const center = v3(ko.rb.translation());
      const toHand = hand.clone().sub(center);
      if (toHand.lengthSq() < 1e-6) toHand.set(0, 1, 0);
      this.attach(a, ko.rb, center.addScaledVector(toHand.normalize(), ko.radius * 0.9));
      return;
    }
    const w = this.physics.world;
    const shape = new RAPIER.Ball(0.14 * this.s);
    let found: RAPIER.Collider | null = null;
    w.intersectionsWithShape(hand, { x: 0, y: 0, z: 0, w: 1 }, shape, (c) => { found = c; return false; },
      undefined, undefined, undefined, undefined, (c) => !c.isSensor() && !!c.parent() && !this.owns(c.parent()!));
    const c = found as RAPIER.Collider | null;
    if (c) { this.attach(a, c.parent()!, hand); return; }
    // Grab assist: snap onto whatever is just in front of the hand. Fighters first, then objects and walls.
    const near = (want: (c: RAPIER.Collider) => boolean) => {
      const pr = w.projectPoint(hand, true, undefined, undefined, undefined, undefined,
        (c) => !c.isSensor() && !!c.parent() && !this.owns(c.parent()!) && want(c));
      if (!pr) return null;
      const pt = v3(pr.point);
      if (pt.distanceTo(hand) > 0.45 * this.s || !this.inFront(pt, this.pos())) return null;
      return { body: pr.collider.parent()!, pt };
    };
    const hit = near((c) => tag(c.parent()!)?.kind === 'fighter') ?? near((c) => tag(c.parent()!)?.kind !== 'fighter');
    if (hit) this.attach(a, hit.body, hit.pt);
  }

  // Is `pt` in front of us (within about 70° either side of where we face)?
  private inFront(pt: THREE.Vector3, from: THREE.Vector3) {
    const d = pt.clone().sub(from).setY(0);
    return d.lengthSq() < 0.04 || d.normalize().dot(this.facing) > 0.35;
  }

  // The closest body or head of a knocked-out opponent within `range` of `from`.
  private nearestKOPart(from: THREE.Vector3, range: number, frontOnly = false): Part | null {
    let best: Part | null = null, bestD = range;
    const chest = this.pos();
    for (const o of this.ctxFighters ?? []) {
      if (o === this || !o.alive || o.removed || !o.isKO()) continue;
      for (const part of [o.body, o.head]) {
        if (frontOnly && !this.inFront(v3(part.rb.translation()), chest)) continue;
        const d = distToPart(from, part) - part.radius;
        if (d < bestD) { bestD = d; best = part; }
      }
    }
    return best;
  }

  // Join our hand to `other` at the world point `at`.
  private attach(a: Arm, other: RAPIER.RigidBody, at: THREE.Vector3) {
    const w = this.physics.world;
    const ot = v3(other.translation());
    const oq = q4(other.rotation());
    const local = at.clone().sub(ot).applyQuaternion(oq.clone().invert());
    const data = RAPIER.JointData.spherical({ x: 0, y: -P.arm.top * this.s, z: 0 }, { x: local.x, y: local.y, z: local.z });
    a.joint = w.createImpulseJoint(data, a.part.rb, other, true);
    a.grabbed = other;
    if (this.input.jump && this.grip > 0) this.climbT = 0.4; // a fresh grab while holding jump = climb a step
    const t = tag(other);
    if (t?.kind === 'fighter') {
      const f = this.ctxFighters?.find((x) => x.id === t.fighterId);
      if (f) f.grabbedBy++;
    }
  }

  release(a: Arm, throwIt: boolean) {
    if (!a.joint) return;
    const other = a.grabbed;
    if (this.physics.world.getImpulseJoint(a.joint.handle)) this.physics.world.removeImpulseJoint(a.joint, true);
    a.joint = null;
    a.grabbed = null;
    if (!other) return;
    const t = tag(other);
    const f = t?.kind === 'fighter' ? this.ctxFighters?.find((x) => x.id === t.fighterId) : undefined;
    if (f) f.grabbedBy = Math.max(0, f.grabbedBy - 1);
    // Throw only once the last hand lets go.
    const stillHolding = this.arms.some((b) => b.grabbed === other || (f && b.grabbed && tag(b.grabbed)?.fighterId === f.id));
    if (throwIt && !stillHolding && other.isDynamic() && !t?.heavy) {
      const dir = this.facing.clone().applyAxisAngle(UP, (Math.random() - 0.5) * 2 * this.throwAim);
      // Size counts (user request): big fighters throw harder, babies barely, and it depends on how heavy whoever you throw
      // is next to you. Objects go by your own size only. Regular throwing regular (or an object) = 1.
      const size = Math.min(1.7, this.power ** 0.5 * (f ? (this.totalMass / f.totalMass) ** 0.25 : this.s ** 0.75));
      const vel = dir.multiplyScalar(10 * size * this.throwPower).add(new THREE.Vector3(0, 5.5 * Math.sqrt(size * this.throwPower), 0));
      if (f) f.applyImpulseAll(vel);
      else other.applyImpulse({ x: vel.x * other.mass(), y: vel.y * other.mass(), z: vel.z * other.mass() }, true);
    }
  }

  // "Take over a bot" (lobby setting, user request): a person who's out drives this bot. It stays the bot: its name,
  // side, strength and wins (user request: the win counts for the bot, you just happen to be controlling it).
  controlledBy: string | null = null;
  grave = false; // on Spooky Graveyard's Grave team (and the other Grave maps) // the device driving this bot, if a person took it over
  takeOver(from: Fighter) {
    this.isBot = false;
    this.controlledBy = from.spec.deviceId ?? null;
    this.spec = { ...this.spec, deviceId: from.spec.deviceId };
    this.labelEl.querySelector('.nt-name')!.textContent = `${this.name} (${from.name})`;
  }
  // Spooky Graveyard (user request): touched by the ghost, this fighter joins the Grave team: gray, a bot drives it.
  toGrave(team: number, color: number, keepControl = false) {
    this.isBot = !keepControl; this.controlledBy = null; this.team = team; this.color = color; this.grave = true;
    this.name = `Grave ${this.name}`;
    this.spec = { ...this.spec, isBot: !keepControl, deviceId: keepControl ? this.spec.deviceId : undefined, team, color, name: this.name };
    graveTint(this.visual, color);
    this.labelEl.querySelector('.nt-name')!.textContent = this.name;
    this.labelEl.style.setProperty('--c', '#' + color.toString(16).padStart(6, '0'));
  }

  // Gray all over (a Grave team member who climbed out of a grave).
  tintGrave(color: number) { graveTint(this.visual, color); }

  // Back to being a plain bot (its driver came back in the next Horde wave).
  giveBack() {
    this.isBot = true;
    this.controlledBy = null;
    this.spec = { ...this.spec, deviceId: undefined };
    this.labelEl.querySelector('.nt-name')!.textContent = this.name;
  }

  // Let go of anything belonging to `body` (used when it gets removed from the world).
  dropBody(pred: (b: RAPIER.RigidBody) => boolean) {
    for (const a of this.arms) if (a.grabbed && pred(a.grabbed)) this.release(a, false);
  }
  dropAll() { for (const a of this.arms) this.release(a, false); }
  dropFighter(f: Fighter, cd = 0) {
    for (const a of this.arms) if (a.grabbed && tag(a.grabbed)?.fighterId === f.id) { this.release(a, false); a.grabCd = cd; }
  }

  syncMeshes(dt = 0) {
    if (this.removed) return;
    if (this.label?.visible) { // (the name tag doesn't exist yet while the fighter is being built)
      const ko = this.koT > 0;
      this.dazeBar.style.width = `${ko ? 100 : Math.min(100, this.daze)}%`;
      this.dazeBar.classList.toggle('ko', ko);
    }
    this.lastPos.copy(v3(this.body.rb.translation()));
    this.lastHead.copy(v3(this.head.rb.translation()));
    // Hands flash red as grip runs out.
    const low = this.grip < 35 && this.holdingAnything();
    this.visual.hand.emissive.setHex(0xff2020);
    this.visual.hand.emissiveIntensity = low ? (0.5 + 0.5 * Math.sin(performance.now() / 70)) * (1 - this.grip / 35) : 0;
    if (this.visual?.spin) this.visual.spin.rotation.y += dt * (6 + this.vel().length() * 6);
    for (const p of this.parts) {
      const t = p.rb.translation(), r = p.rb.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  destroy(scene: THREE.Scene) {
    if (this.removed) return;
    this.removed = true;
    this.dropAll();
    this.head.mesh.remove(this.label);
    this.labelEl.remove();
    this.head.mesh.remove(this.badge);
    this.badgeEl.remove();
    for (const p of this.parts) this.physics.world.removeRigidBody(p.rb);
    scene.remove(this.group);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).geometry.dispose();
      }
    });
  }
}

function distToPart(pt: THREE.Vector3, part: Part): number {
  const c = v3(part.rb.translation());
  if (part.half === 0) return pt.distanceTo(c);
  const axis = UP.clone().applyQuaternion(q4(part.rb.rotation()));
  const a = c.clone().addScaledVector(axis, -part.half);
  const b = c.clone().addScaledVector(axis, part.half);
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(pt.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return pt.distanceTo(a.addScaledVector(ab, t));
}
