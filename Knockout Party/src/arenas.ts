// Arenas: each builds its static level, loose props and hazards. All original designs.
import * as THREE from 'three';
import { RAPIER, Physics, worldGroups, BodyTag } from './physics';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { patternTexture, toyMaterial, withOutline } from './render';
import * as PM from './propmodels';
import type { Fighter } from './fighter';

export interface Prop {
  rb: RAPIER.RigidBody; mesh: THREE.Object3D;
  // Thrown or swung props hurt whoever they slam into and break after a few hits, gone for the round (user request).
  // Sturdy ones (the pinball, the puck, the dominoes and their marble, the hot dogs) are part of how a map works:
  // they never break and this doesn't hurt anyone with them (their maps do their own thing).
  sturdy?: boolean; broken?: boolean; hits?: number;
}

export interface ArenaInstance {
  id: string;
  name: string;
  spawns: THREE.Vector3[];
  killY: number;
  center: THREE.Vector3;
  props: Prop[];
  edgeDist(p: THREE.Vector3): number;     // distance to the nearest deadly spot (edge, water, pit, fire); < 0 means in it
  outMsg?(victim: string, by: string | null, how?: string): string; // kill-feed text for this arena
  state?: unknown;           // arena internals, for debugging from the console
  movers?: THREE.Object3D[]; // things the host moves that online players need to see in the same place (sharks)
  indoor?: boolean;
  escape?(p: THREE.Vector3): { to: THREE.Vector3; edge: number; falling: boolean } | null; // the ground under p is about to fall: where to jump (Lost & Found)
  climbOut?: boolean; // bots that end up below the floor (subway tracks, outside the boxing ring) climb back up
  floorY?: number;    // height of the main floor (the boxing ring is raised)
  camMinY?: number; // lowest the camera follows the action (default -2; Snow Spleef's bottom floor is lower)
  cameraDir?: THREE.Vector3; // which way the camera looks from (default: from the front, above)
  waypoint?(from: THREE.Vector3, to: THREE.Vector3, who?: number): THREE.Vector3 | null; // a spot to walk to first (The Recycler's bridges); `who` = the bot's fighter id (Sky Bridges gives each bot its own route)
  ignore?(f: Fighter): boolean; // fighters the map has taken (in Prize Grab's claw): bots leave them alone
  bases?: THREE.Vector3[]; // Capture the Flag: where the Red and Blue flags stand (else the match picks two far-apart spots)
  riseSpot?(): THREE.Vector3; // Spooky Graveyard: where someone who just went out climbs out of a grave (as a Grave team bot)
  slippery?: number; // ground grip for walking (Ice Rink: 0.18); default 1
  diggable?: boolean; // the floor breaks when kicked (Snow Spleef): bots kick more when close to someone
  netState?(): number[];             // extra arena state for online players (Snow Spleef's broken blocks)
  applyNetState?(a: number[]): void;
  jumpNow?(p: THREE.Vector3): boolean; // a fighter here should jump right now (Laser Grid's low beams)
  duckNow?(p: THREE.Vector3): number; // non-zero (a hazard id) when a fighter here should lie flat right now (Rush Hour's signs)
  update(dt: number, t: number, fighters: Fighter[], fx: ArenaFx): void;
  dispose(): void;
}

export interface ArenaFx {
  shake(n: number): void;
  hazardHit(f: Fighter, at: THREE.Vector3): void;
  announce(text: string): void;
  feed(text: string): void; // a small kill-feed line (knockouts by the map), not a big alert
  achieve(f: Fighter, id: string): void; // a map event earned a person an achievement (Toasty!, Sky High…)
  toGrave(f: Fighter): void; // Spooky Graveyard: the ghost turned this fighter into one of the Grave team (a gray bot)
  splash(at: THREE.Vector3, big: boolean): void;
  burst(at: THREE.Vector3, color: number, n: number): void;
  eliminate(f: Fighter, how: string): void;
  roundTime(): number; // seconds into the current round (or Horde wave)
  sound(name: string): void;
  draw(): void; // end the round as a draw (jungle platform fell)
  calm(): boolean;  // between Horde waves: nobody drowns and sharks stay away
  horde(): boolean; // playing Horde (players are team 0, goons team 1)
}

export interface ArenaDef {
  id: string;
  name: string;
  hazard: string;
  sky: [number, number, number]; // top, bottom, fog
  gravity?: number;              // world gravity (default -20; the moon is lower)
  ctfOnly?: boolean;             // a Capture the Flag map: CTF only plays these (the other modes can play them too; user request)
  build(physics: Physics, scene: THREE.Scene): ArenaInstance;
}

// Capture the Flag maps paint their banners, roofs, sails and statues in the two teams' colors (they follow the
// teams' colors, which come from their top players: set before the arena is built, by the match and NetView).
export let teamTint: number[] = [0xff4d4d, 0x3d8bff];
export function setTeamTint(c?: number[]) { teamTint = c && c.length >= 2 ? [c[0], c[1]] : [0xff4d4d, 0x3d8bff]; }

// ---------------- helpers ----------------

class Builder {
  objects: THREE.Object3D[] = [];
  bodies: RAPIER.RigidBody[] = [];
  colliders: RAPIER.Collider[] = [];
  props: Prop[] = [];
  constructor(public physics: Physics, public scene: THREE.Scene) {}

  add<T extends THREE.Object3D>(o: T): T { this.scene.add(o); this.objects.push(o); return o; }

  // A static box: collider on the world body plus a mesh.
  box(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, opts: { rotY?: number; outline?: boolean; collide?: boolean; friction?: number; square?: boolean } = {}) {
    // Rounded edges everywhere for a clean, toy-like look (skip the giant backdrop blocks).
    const big = Math.max(w, h, d) > 30 || !!opts.square;
    const geo = big ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(0.12, Math.min(w, h, d) * 0.25));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (opts.outline) withOutline(mesh, 0.03);
    this.add(mesh);
    if (opts.collide !== false) {
      const q = new THREE.Quaternion().setFromEuler(mesh.rotation);
      const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(q)
        .setFriction(opts.friction ?? 0.9).setCollisionGroups(worldGroups());
      this.colliders.push(this.physics.world.createCollider(desc, this.physics.ground));
    }
    return mesh;
  }

  cylinder(x: number, y: number, z: number, r: number, h: number, mat: THREE.Material, seg = 32, collide = true) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.add(mesh);
    if (collide) {
      const desc = RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y, z).setFriction(0.9).setCollisionGroups(worldGroups());
      this.colliders.push(this.physics.world.createCollider(desc, this.physics.ground));
    }
    return mesh;
  }

  crate(x: number, y: number, z: number, size = 0.7, color = 0xc98a4b) {
    const tex = patternTexture('#' + color.toString(16).padStart(6, '0'), '#8a5a2b', 4, 0.08, 'planks');
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(size, size, size, 3, size * 0.12), toyMaterial(0xffffff, { map: tex, clearcoat: 0.1, roughness: 0.7 }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2).setMass(3 * size), x, y, z);
  }

  barrel(x: number, y: number, z: number, color = 0x3a7bd5) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 20), toyMaterial(color, { metalness: 0.3, roughness: 0.4 }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 24), toyMaterial(0x333344));
    band.rotation.x = Math.PI / 2; mesh.add(band);
    mesh.castShadow = true; mesh.receiveShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.cylinder(0.45, 0.32).setMass(2.5), x, y, z);
  }

  ball(x: number, y: number, z: number, color = 0xff5d73) {
    const mesh = PM.beachBall(0.4, color); // a beach ball, not a plain colored ball (user request)
    return this.prop(mesh, RAPIER.ColliderDesc.ball(0.4).setMass(1.2).setRestitution(0.6), x, y, z);
  }

  // A loose box of any size and weight (Domino Table's dominoes).
  block(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, mass: number) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.15), mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setMass(mass), x, y, z);
  }

  // A loose flat disc (Air Hockey's puck).
  disc(x: number, y: number, z: number, r: number, h: number, mat: THREE.Material, mass: number) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.cylinder(h / 2, r).setMass(mass), x, y, z);
  }

  // A ball of any size and weight (Flipper Frenzy's steel pinball).
  sphere(x: number, y: number, z: number, r: number, mat: THREE.Material, mass: number, bounce = 0.4) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat);
    mesh.castShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.ball(r).setMass(mass).setRestitution(bounce), x, y, z);
  }

  // Swap a prop's look for a proper model (its collider stays the same).
  reskin(p: Prop, look: THREE.Object3D) {
    const t = p.rb.translation();
    look.position.set(t.x, t.y, t.z);
    this.scene.remove(p.mesh);
    this.add(look);
    p.mesh = look;
    return p;
  }

  private prop(mesh: THREE.Object3D, desc: RAPIER.ColliderDesc, x: number, y: number, z: number) {
    const rb = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.1).setAngularDamping(0.3));
    rb.userData = { kind: 'prop' } satisfies BodyTag;
    this.physics.world.createCollider(desc.setFriction(0.7).setCollisionGroups(worldGroups()), rb);
    this.add(mesh);
    const p: Prop = { rb, mesh };
    this.props.push(p);
    this.bodies.push(rb);
    return p;
  }

  kinematic(mesh: THREE.Mesh, desc: RAPIER.ColliderDesc) {
    const rb = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(mesh.position.x, mesh.position.y, mesh.position.z));
    rb.userData = { kind: 'world' } satisfies BodyTag;
    this.physics.world.createCollider(desc.setCollisionGroups(worldGroups()).setFriction(0.8), rb);
    this.add(mesh);
    this.bodies.push(rb);
    return rb;
  }

  dispose() {
    for (const o of this.objects) {
      this.scene.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of mats) { (mt as THREE.MeshStandardMaterial).map?.dispose(); mt.dispose(); }
        }
      });
    }
    for (const c of this.colliders) if (this.physics.world.getCollider(c.handle)) this.physics.world.removeCollider(c, false);
    for (const b of this.bodies) if (this.physics.world.getRigidBody(b.handle)) this.physics.world.removeRigidBody(b);
  }
}

function rectEdgeDist(p: THREE.Vector3, rects: { x: number; z: number; w: number; d: number }[]) {
  let best = -Infinity;
  for (const r of rects) {
    const dx = r.w / 2 - Math.abs(p.x - r.x);
    const dz = r.d / 2 - Math.abs(p.z - r.z);
    best = Math.max(best, Math.min(dx, dz));
  }
  return best;
}

function ringSpawns(n: number, r: number, y = 0.1, cx = 0, cz = 0) {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    out.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r * 0.75));
  }
  return out;
}

function windowTexture(base: string) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 12) for (let x = 4; x < 64; x += 12) {
    g.fillStyle = Math.random() < 0.45 ? '#ffe9a8' : '#2b3550';
    g.fillRect(x, y, 7, 8);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Pushes every fighter part and prop inside a zone with a force (used by wind and conveyors).
function pushZone(fighters: Fighter[], props: Prop[], inZone: (p: THREE.Vector3) => number, force: (p: THREE.Vector3, v: THREE.Vector3) => THREE.Vector3, dt: number) {
  const apply = (rb: RAPIER.RigidBody) => {
    const t = rb.translation();
    const p = new THREE.Vector3(t.x, t.y, t.z);
    const k = inZone(p);
    if (k <= 0) return;
    const lv = rb.linvel();
    const f = force(p, new THREE.Vector3(lv.x, lv.y, lv.z)).multiplyScalar(k * rb.mass() * dt);
    rb.applyImpulse(f, true);
  };
  for (const f of fighters) if (f.alive && !f.removed) for (const part of f.parts) apply(part.rb);
  for (const p of props) apply(p.rb);
}

// ---------------- 1. Rooftop Rumble ----------------

const rooftop: ArenaDef = {
  id: 'rooftop', name: 'Rooftop Rumble', hazard: 'A long drop off every edge',
  sky: [0x3f8cff, 0xffe2c4, 0xffd9c0],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 26, D = 18;
    const roofTex = patternTexture('#a7b0ba', '#9ba5b0', 12, 0.015, 'tiles');
    roofTex.repeat.set(4.5, 3);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: roofTex, clearcoat: 0, roughness: 0.85 }));
    // Building body below the roof.
    const wallTex = windowTexture('#c9b8a6'); wallTex.repeat.set(6, 3);
    b.box(0, -9, 0, W - 0.4, 16, D - 0.4, toyMaterial(0xffffff, { map: wallTex, emissive: 0x222222, emissiveMap: wallTex, emissiveIntensity: 0.6, clearcoat: 0 }), { collide: false });
    // Parapet lips on parts of the edge (gaps let you throw people off).
    const lip = toyMaterial(0xd8cbbb);
    b.box(-W / 2 + 3.5, 0.2, -D / 2 + 0.15, 7, 0.4, 0.3, lip, { outline: true });
    b.box(W / 2 - 3.5, 0.2, -D / 2 + 0.15, 7, 0.4, 0.3, lip, { outline: true });
    b.box(-W / 2 + 0.15, 0.2, 0, 0.3, 0.4, 6, lip, { outline: true });
    b.box(W / 2 - 0.15, 0.2, 3.5, 0.3, 0.4, 5, lip, { outline: true });
    b.box(0, 0.2, D / 2 - 0.15, 5, 0.4, 0.3, lip, { outline: true });
    // AC units to climb on.
    const ac = toyMaterial(0xe7eef2, { metalness: 0.4, roughness: 0.35 });
    b.box(-7, 0.55, -4.5, 1.6, 1.1, 1.2, ac, { outline: true });
    b.box(7.5, 0.55, 4.8, 1.2, 1.1, 1.6, ac, { outline: true });
    b.box(-6, 0.55, 5.5, 1.6, 1.1, 1.2, ac, { outline: true });
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 24), toyMaterial(0x445566));
    fan.position.set(-7, 1.12, -4.5); b.add(fan);
    // Water tower platform: climb up for the high ground.
    const wood = toyMaterial(0x8a5a3b, { roughness: 0.8, clearcoat: 0 });
    for (const [x, z] of [[6, -5.4], [8, -5.4], [6, -3.7], [8, -3.7]]) b.box(x, 0.85, z, 0.22, 1.7, 0.22, wood);
    b.box(7, 1.8, -4.55, 2.6, 0.2, 2.3, wood, { outline: true });
    const tank = b.cylinder(7, 2.75, -4.55, 0.85, 1.7, toyMaterial(0x6fa8dc, { roughness: 0.5 }), 24);
    withOutline(tank, 0.03);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.6, 24), toyMaterial(0x4a78a8));
    cap.position.set(7, 3.9, -4.55); b.add(cap);
    // A small raised deck in the middle with steps up the front and back (user request).
    const deck = toyMaterial(0xc9b79c, { roughness: 0.8, clearcoat: 0 }), trim = toyMaterial(0xffc93c);
    const DECK = 3.2, STEPS = 6, DH = 1.8, STEP = DH / STEPS, TREAD = 0.45; // 1.8 m high (raised from 0.9 at the user's request)
    b.box(0, DH / 2, 0, DECK, DH, DECK, deck, { outline: true });
    b.box(0, DH + 0.02, 0, DECK - 0.3, 0.04, DECK - 0.3, toyMaterial(0xa8957a, { roughness: 0.9, clearcoat: 0 }), { collide: false });
    for (const sz of [-1, 1]) for (let k = 0; k < STEPS; k++) {
      const h = STEP * (k + 1), z = sz * (DECK / 2 + TREAD * (STEPS - 0.5 - k));
      b.box(0, h / 2, z, 1.8, h, TREAD, deck, { outline: true });
      b.box(0, h + 0.01, z + sz * (TREAD / 2 - 0.04), 1.8, 0.02, 0.08, trim, { collide: false }); // yellow edge on each step
    }
    // Loose crates and a beach ball.
    b.crate(-2.5, 0.5, -6); b.crate(-1.6, 0.5, -6, 0.6); b.crate(-10, 0.5, 5, 0.8); b.crate(10, 0.5, -1);
    b.barrel(2, 0.6, 6.5); b.barrel(-3, 0.6, 3); b.ball(-3, 0.6, 1.5); b.ball(4, 0.6, -1, 0x4dabf7);
    // City below.
    const cityCols = ['#7d8fa8', '#a58f84', '#8aa39a', '#b0a08a', '#6f7f99'];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 45;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 6;
      const w = 4 + Math.random() * 6, d = 4 + Math.random() * 6, top = -4 - Math.random() * 22;
      const tex = windowTexture(cityCols[i % cityCols.length]); tex.repeat.set(Math.round(w / 2), 4);
      b.box(x, top - 20, z, w, 40, d, toyMaterial(0xffffff, { map: tex, emissive: 0x333333, emissiveMap: tex, emissiveIntensity: 0.7, clearcoat: 0 }), { collide: false });
    }
    const street = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: 1 }));
    street.rotation.x = -Math.PI / 2; street.position.y = -45; b.add(street);
    return {
      id: 'rooftop', name: 'Rooftop Rumble', killY: -7, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 7),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      update(dt) { fan.rotation.y += dt * 8; },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 2. Conveyor Works ----------------

const conveyor: ArenaDef = {
  id: 'conveyor', name: 'Conveyor Works', hazard: 'A conveyor belt and a crushing press, heading into a pit of acid',
  sky: [0x2a2f38, 0x48524e, 0x343c3a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 18;
    const acid: Rect = { x: 11.5, z: 0, w: 5, d: 8 }; // the belt runs into this
    floorWithHoles(b, W, D, [acid], patternTexture('#7f8997', '#77818f', 16, 0.015, 'checker'));
    room(b, W, D, toyMaterial(0x5d6670, { roughness: 0.85, clearcoat: 0 }), toyMaterial(0xf2a541));
    // The belt: a strip down the middle of the floor that carries everything toward the acid.
    const beltEnd = acid.x - acid.w / 2;
    const beltLen = beltEnd + W / 2;
    const beltTex = patternTexture('#2a2d33', '#3a3e46', 10, 0.05, 'planks');
    beltTex.repeat.set(beltLen / 3, 1);
    b.box(-W / 2 + beltLen / 2, 0.02, 0, beltLen, 0.04, 4, toyMaterial(0xffffff, { map: beltTex, roughness: 0.9, clearcoat: 0 }), { collide: false, square: true });
    const stripeTex = patternTexture('#ffcc00', '#222222', 16, 0.02, 'checker'); stripeTex.repeat.set(beltLen / 2.4, 0.25);
    const stripe = toyMaterial(0xffffff, { map: stripeTex });
    b.box(-W / 2 + beltLen / 2, 0.05, -2.05, beltLen, 0.06, 0.12, stripe, { collide: false, square: true });
    b.box(-W / 2 + beltLen / 2, 0.05, 2.05, beltLen, 0.06, 0.12, stripe, { collide: false, square: true });
    // The acid pit: glowing green goo with bubbles, and hazard stripes round the rim.
    const pitWall = toyMaterial(0x2b302d, { clearcoat: 0 });
    b.box(acid.x, -1.5, acid.z - acid.d / 2 - 0.1, acid.w, 3, 0.2, pitWall, { collide: false });
    b.box(acid.x, -1.5, acid.z + acid.d / 2 + 0.1, acid.w, 3, 0.2, pitWall, { collide: false });
    b.box(acid.x - acid.w / 2 - 0.1, -1.5, acid.z, 0.2, 3, acid.d, pitWall, { collide: false });
    const goo = new THREE.Mesh(new THREE.PlaneGeometry(acid.w, acid.d, 20, 30), new THREE.MeshPhysicalMaterial({ color: 0x5cbf2a, emissive: 0x2a9a00, emissiveIntensity: 0.3, roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.92 }));
    goo.rotation.x = -Math.PI / 2; goo.position.set(acid.x, -1.1, acid.z); b.add(goo);
    const gooPos = goo.geometry.attributes.position as THREE.BufferAttribute;
    const gooBase = Float32Array.from(gooPos.array as Float32Array);
    const acidLight = new THREE.PointLight(0x6dff2a, 6, 9, 1.8); acidLight.position.set(acid.x, 0.5, acid.z); b.add(acidLight);
    const rimTex = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); rimTex.repeat.set(5, 0.3);
    const rim = toyMaterial(0xffffff, { map: rimTex });
    b.box(acid.x, 0.03, acid.z - acid.d / 2 - 0.2, acid.w + 0.8, 0.05, 0.4, rim, { collide: false });
    b.box(acid.x, 0.03, acid.z + acid.d / 2 + 0.2, acid.w + 0.8, 0.05, 0.4, rim, { collide: false });
    b.box(acid.x - acid.w / 2 - 0.2, 0.03, acid.z + 2.4, 0.4, 0.05, 3.2, rim, { collide: false });
    b.box(acid.x - acid.w / 2 - 0.2, 0.03, acid.z - 2.4, 0.4, 0.05, 3.2, rim, { collide: false });
    const sign = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.9, 0.12, 2, 0.06), toyMaterial(0x6abf3a, { emissive: 0x143f00 }));
    sign.position.set(acid.x, 3, D / 2 - 0.4 - D + 0.6); b.add(sign);
    // Machinery to climb on.
    const mach = toyMaterial(0xf2a541, { metalness: 0.2 });
    b.box(-9, 0.7, -6.5, 2, 1.4, 1.4, mach, { outline: true });
    b.box(-3, 0.45, 7, 1.4, 0.9, 1.4, toyMaterial(0x58b368), { outline: true });
    b.box(-12.5, 1.2, 6, 1.2, 2.4, 2.6, toyMaterial(0x5c7cfa), { outline: true });
    b.box(5, 0.7, -6.8, 1.6, 1.4, 1.6, toyMaterial(0x58b368), { outline: true });
    // The press: a heavy block that slams down on the belt.
    const pressX = 3;
    const frame = toyMaterial(0x4b4f58, { metalness: 0.5, roughness: 0.4 });
    b.box(pressX, 2.6, -2.3, 0.4, 5.2, 0.4, frame, { outline: true });
    b.box(pressX, 5.3, -0.6, 0.6, 0.4, 3.8, frame, { outline: true, collide: false });
    const headMesh = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1, 3.6, 3, 0.15), toyMaterial(0xd64545, { metalness: 0.3 }));
    headMesh.castShadow = true; withOutline(headMesh, 0.04);
    headMesh.position.set(pressX, 4.4, 0);
    const press = b.kinematic(headMesh, RAPIER.ColliderDesc.cuboid(1.1, 0.5, 1.8));
    const warn = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.6), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0, depthWrite: false }));
    warn.rotation.x = -Math.PI / 2; warn.position.set(pressX, 0.07, 0); b.add(warn);
    const lamp = new THREE.PointLight(0xffe2b0, 25, 22, 1.6); lamp.position.set(-3, 4, 1); b.add(lamp);
    // Props.
    b.crate(-6, 0.5, -5); b.crate(7, 0.5, 6.5); b.crate(1, 0.5, 5); b.barrel(-4, 0.6, 0, 0xe0533b); b.barrel(0, 0.6, -6.5);
    // Every 20 s the belt gets coated in acid for 3 s (after a 3 s warning): anyone on it is knocked out.
    const ACID_EVERY = 20, ACID_WARN = 14, ACID_ON = 17;
    const beltRect: Rect = { x: -W / 2 + beltLen / 2, z: 0, w: beltLen, d: 4 };
    const coatMat = new THREE.MeshPhysicalMaterial({ color: 0x5cbf2a, emissive: 0x2a9a00, emissiveIntensity: 0.5, roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0, depthWrite: false });
    const coat = new THREE.Mesh(new THREE.PlaneGeometry(beltLen, 4), coatMat);
    coat.rotation.x = -Math.PI / 2; coat.position.set(beltRect.x, 0.07, 0); coat.renderOrder = 2; b.add(coat);
    let roundT = 0, acidWarned = -1;
    const acidPhase = () => roundT % ACID_EVERY;
    const beltDanger = () => roundT > 5 && acidPhase() >= ACID_WARN - 0.5; // bots get off a bit before the warning ends
    const edgeDist = (p: THREE.Vector3) => (beltDanger() ? Math.min(rectDist(p, acid), rectDist(p, beltRect)) : rectDist(p, acid));
    const spawns = [...ringSpawns(30, 6, 0.1, -3), ...ringSpawns(20, 8, 0.1, -3)].filter((p) => rectDist(p, acid) > 2 && Math.abs(p.x) < W / 2 - 1 && Math.abs(p.z) < D / 2 - 1 && Math.abs(p.z) > 2.3).slice(0, 15);
    let pressY = 4.4;
    let bubbleT = 0;
    return {
      id: 'conveyor', name: 'Conveyor Works', killY: -6, center: new THREE.Vector3(-2, 0, 0), props: b.props, indoor: true,
      spawns, edgeDist,
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the acid!` : `${v} rode the belt into the acid!`),
      update(dt, t, fighters, fx) {
        beltTex.offset.x -= dt * 0.5;
        // Acid coating on the belt (the match clock, so online players see it at the same time).
        roundT = t;
        const ph = acidPhase(), cycle = Math.floor(roundT / ACID_EVERY);
        const warning = roundT > 5 && ph >= ACID_WARN && ph < ACID_ON, coated = roundT > 5 && ph >= ACID_ON;
        coatMat.opacity = coated ? 0.85 + Math.sin(t * 6) * 0.05 : warning ? 0.15 + 0.15 * Math.sin(t * 12) : 0;
        if (warning && acidWarned !== cycle && fighters.length) { acidWarned = cycle; fx.announce('🧪 Acid coming down the belt: get off it!'); fx.sound('horn'); }
        if (coated) {
          if (Math.random() < dt * 10) fx.burst(new THREE.Vector3(beltRect.x + (Math.random() - 0.5) * beltLen, 0.1, (Math.random() - 0.5) * 3.6), 0x9dff5a, 2);
          for (const f of fighters) {
            if (!f.alive || f.removed || f.isKO()) continue;
            const p = f.pos();
            if (rectDist(p, beltRect) < 0 && p.y < 1.25 && p.y > -0.3) {
              f.knockOut(3);
              fx.burst(new THREE.Vector3(p.x, 0.2, p.z), 0x7dff3a, 18);
              fx.feed(`🧪 ${f.name} stepped in the acid!`);
            }
          }
        }
        // Belt: drag anything resting on it toward the acid.
        pushZone(fighters, b.props, (p) => (Math.abs(p.z) < 2 && p.x < beltEnd && p.y < 1.4 && p.y > -0.5 ? 1 : 0),
          (_p, v) => new THREE.Vector3((2.4 - v.x) * 6, 0, 0), dt);
        // Bubbling goo.
        for (let i = 0; i < gooPos.count; i++) {
          const x = gooBase[i * 3], y = gooBase[i * 3 + 1];
          gooPos.setZ(i, Math.sin(x * 2.1 + t * 2.4) * 0.05 + Math.cos(y * 1.7 + t * 1.9) * 0.05);
        }
        gooPos.needsUpdate = true;
        bubbleT -= dt;
        if (bubbleT <= 0) { bubbleT = 0.25; fx.burst(new THREE.Vector3(acid.x + (Math.random() - 0.5) * acid.w, -1, acid.z + (Math.random() - 0.5) * acid.d), 0x9dff5a, 2); }
        acidLight.intensity = 6 + Math.sin(t * 3) * 1.2;
        // Anyone who falls in the acid is out.
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (Math.abs(p.x - acid.x) < acid.w / 2 && Math.abs(p.z - acid.z) < acid.d / 2 && p.y < -0.5) {
            fx.burst(new THREE.Vector3(p.x, -0.8, p.z), 0x7dff3a, 22);
            fx.splash(new THREE.Vector3(p.x, -0.9, p.z), true);
            fx.eliminate(f, 'acid');
          }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -0.8) { fx.burst(new THREE.Vector3(tp.x, -0.8, tp.z), 0x7dff3a, 8); pr.rb.setTranslation({ x: -10, y: 3, z: 5 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
        // Press cycle (7 s): wait, warn, slam, hold, rise.
        const c = t % 7;
        let target = 4.4;
        if (c > 4 && c < 5.2) { (warn.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.25 * Math.sin(t * 20); }
        else (warn.material as THREE.MeshBasicMaterial).opacity = 0;
        if (c >= 5.2 && c < 5.5) target = 0.5;
        else if (c >= 5.5 && c < 6) target = 0.5;
        else if (c >= 6) target = 0.5 + (c - 6) * 3.9;
        const prevY = pressY;
        pressY = c >= 5.2 && c < 5.5 ? Math.max(0.5, pressY - dt * 22) : target;
        press.setNextKinematicTranslation({ x: pressX, y: pressY, z: 0 });
        if (prevY > 1.2 && pressY <= 1.2) fx.shake(0.6);
        if (pressY < prevY - 0.05) {
          for (const f of fighters) {
            if (!f.alive || f.removed) continue;
            const hp = f.headPos();
            if (Math.abs(hp.x - pressX) < 1.25 && Math.abs(hp.z) < 1.9 && hp.y > pressY - 0.6 && hp.y < pressY + 0.2 && !f.isKO()) {
              f.knockOut(4);
              fx.hazardHit(f, hp);
            }
          }
        }
        headMesh.position.y = press.translation().y;
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 3. Windy Peak ----------------

const peak: ArenaDef = {
  id: 'peak', name: 'Windy Peak', hazard: 'A giant fan blows everyone toward the edge',
  sky: [0x4f9ef0, 0xcfe6fa, 0xd5e8f8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 12.5;
    const snowTex = patternTexture('#e4ecf6', '#d9e3ef', 8, 0.012, 'checker'); snowTex.repeat.set(4.5, 4.5);
    const top = b.cylinder(0, -0.5, 0, R, 1, toyMaterial(0xffffff, { map: snowTex, roughness: 0.75, clearcoat: 0.05 }), 48);
    withOutline(top, 0.04);
    const rock = toyMaterial(0x8d8f99, { roughness: 0.9, clearcoat: 0 });
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(R + 0.2, 22, 48, 1, true), rock);
    cliff.rotation.x = Math.PI; cliff.position.y = -12; b.add(cliff);
    // Rocks to hide behind.
    const boulder = (x: number, z: number, r: number) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rock);
      m.position.set(x, r * 0.6, z); m.castShadow = true; m.receiveShadow = true; withOutline(m, 0.03); b.add(m);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.ball(r * 0.9).setTranslation(x, r * 0.6, z).setCollisionGroups(worldGroups()), physics.ground));
    };
    boulder(-4, -4, 0.9); boulder(4.2, 3.4, 0.7); boulder(1.8, -7, 0.6); boulder(-5, 5.5, 0.8); boulder(7.5, -2.5, 0.65);
    // The fan, on a tower at the left side.
    const fanX = -R - 1.2;
    b.box(fanX - 0.6, 1.5, 0, 1, 5, 1.6, toyMaterial(0x5a6470, { metalness: 0.5 }), { outline: true, collide: false });
    const fanGroup = new THREE.Group(); fanGroup.position.set(fanX, 2.4, 0); b.add(fanGroup);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.15, 10, 40), toyMaterial(0xff6b4a));
    ring.rotation.y = Math.PI / 2; fanGroup.add(ring);
    const rotor = new THREE.Group(); fanGroup.add(rotor);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.5), toyMaterial(0xe8edf2, { metalness: 0.4 }));
      blade.position.y = 0.95; const pivot = new THREE.Group(); pivot.rotation.x = (i / 4) * Math.PI * 2; pivot.add(blade); rotor.add(pivot);
    }
    // Props.
    b.crate(3, 0.5, -1.5); b.crate(-2, 0.5, -6); b.ball(-1.5, 0.6, 4.5, 0x4fc3f7); b.barrel(6.5, 0.6, -4, 0x7cb342); b.barrel(-7, 0.6, 1, 0xe0533b);
    // Scenery: pine trees and far mountains.
    // Snowy pine trees standing on the platform (solid trunks you can hide behind or bump into).
    const pine = toyMaterial(0x2f7d4a, { clearcoat: 0 });
    const snow = toyMaterial(0xf4f8ff, { clearcoat: 0 });
    const trunkMat = toyMaterial(0x7a5234, { roughness: 0.9, clearcoat: 0 });
    for (const [x, z, sc] of [[-7, 6, 1], [6, 7.5, 0.9], [8.5, -5.5, 1.1], [-3, -8.5, 0.85], [10, 2, 0.8]] as [number, number, number][]) {
      b.cylinder(x, 0.6 * sc, z, 0.22 * sc, 1.2 * sc, trunkMat, 10);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry((1.3 - k * 0.32) * sc, 1.5 * sc, 10), pine);
        cone.position.set(x, (1.6 + k * 0.85) * sc, z); cone.castShadow = true; withOutline(cone, 0.03); b.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry((0.75 - k * 0.2) * sc, 0.6 * sc, 10), snow);
        cap.position.set(x, (2.15 + k * 0.85) * sc, z); b.add(cap);
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.ConeGeometry(18 + Math.random() * 10, 30 + Math.random() * 20, 6), toyMaterial(0xb7c4d6, { clearcoat: 0 }));
      m.position.set(Math.cos(a) * 110, -20, Math.sin(a) * 110 - 30); b.add(m);
    }
    let state: 'idle' | 'warn' | 'blow' = 'idle';
    let spin = 0;
    return {
      id: 'peak', name: 'Windy Peak', killY: -8, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 6.5),
      edgeDist: (p) => R - Math.hypot(p.x, p.z),
      update(dt, t, fighters, fx) {
        const c = t % 10;
        const next = c < 5.5 ? 'idle' : c < 7 ? 'warn' : 'blow';
        if (next === 'warn' && state !== 'warn') fx.announce('💨 Wind incoming!');
        state = next;
        const targetSpin = state === 'blow' ? 30 : state === 'warn' ? 10 : 1.5;
        spin += (targetSpin - spin) * Math.min(1, dt * 2);
        rotor.rotation.x += spin * dt;
        if (state === 'blow') {
          pushZone(fighters, b.props, (p) => (p.y > -2 && p.y < 4 ? Math.max(0, 1 - (p.x - fanX) / 34) : 0),
            () => new THREE.Vector3(19, 0.7, 0), dt); // a bit more oomph (user request; was 14)
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- shared: ocean water you can drown in ----------------

const SWIM_TIME = 4.5; // seconds you can swim before you tire and sink

// ---------- sharks: circle out in the water, then go for anyone who's been swimming a while ----------

function makeShark() {
  const g = new THREE.Group();
  const grey = toyMaterial(0x7d8b99, { roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), grey);
  body.scale.set(0.75, 0.6, 2.2); body.castShadow = true; withOutline(body, 0.03); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 12), toyMaterial(0xe8edf2));
  belly.scale.set(0.68, 0.45, 2); belly.position.y = -0.1; g.add(belly);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 3), grey);
  fin.scale.z = 0.25; fin.position.set(0, 0.55, -0.15); fin.rotation.x = -0.35; withOutline(fin, 0.025); g.add(fin);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 3), grey);
  tail.scale.x = 0.25; tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.1, -1.25); g.add(tail);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 3), grey);
    side.scale.z = 0.3; side.rotation.set(0, 0, sx * 1.9); side.position.set(sx * 0.4, -0.15, 0.3); g.add(side);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    eye.position.set(sx * 0.3, 0.08, 0.85); g.add(eye);
  }
  return g;
}

interface Shark {
  mesh: THREE.Group; angle: number; radius: number; speed: number; target: Fighter | null; rest: number; heading: number;
  // Leaping onto land (when a round drags on): swim to a launch spot, arc through the air, then slide back.
  leap: { victim: Fighter; from: THREE.Vector3; to: THREE.Vector3; t: number; phase: 'approach' | 'air' | 'back' } | null;
  leapCd: number;
}
const FRENZY_AT = 60; // seconds into a round before the sharks start leaping onto land
const SHARKS_AT = 30; // seconds into a round (or Horde wave) before sharks show up at all

function makeSharks(b: Builder, count: number, waterY: number, center: THREE.Vector3, radius: number, edgeDist: (p: THREE.Vector3) => number,
  opts: { activeAt?: number; frenzyAt?: number; onLeap?: (at: THREE.Vector3) => void; leapGap?: number } = {}) {
  const frenzyAt = opts.frenzyAt ?? FRENZY_AT;
  const activeAt = opts.activeAt ?? SHARKS_AT;
  let arrived = false;
  const list: Shark[] = [];
  for (let i = 0; i < count; i++) {
    const mesh = makeShark();
    b.add(mesh);
    list.push({ mesh, angle: (i / count) * Math.PI * 2, radius: radius + (i % 2) * 2.5, speed: 2.2 + i * 0.25, target: null, rest: 0, heading: 0, leap: null, leapCd: 2 + i * 1.5 });
  }
  const y = waterY - 0.3; // fin sticks out above the water
  let warned = false;
  // From a spot on land, walk outward until we're 1.5 m out in the water: where a shark launches from.
  const launchSpot = (p: THREE.Vector3) => {
    const q = p.clone().setY(0);
    for (let i = 0; i < 40 && edgeDist(q) > -1.5; i++) {
      const e = 0.4;
      const g = new THREE.Vector3(edgeDist(q.clone().setX(q.x + e)) - edgeDist(q.clone().setX(q.x - e)), 0, edgeDist(q.clone().setZ(q.z + e)) - edgeDist(q.clone().setZ(q.z - e)));
      if (g.lengthSq() < 1e-6) g.copy(q).sub(center).setY(0);
      q.addScaledVector(g.normalize(), -0.4);
    }
    return q.setY(y);
  };
  const turnTo = (sh: Shark, dx: number, dz: number, rate: number) => {
    const want = Math.atan2(dx, dz);
    let dh = want - sh.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    sh.heading += THREE.MathUtils.clamp(dh, -rate, rate);
  };
  for (const sh of list) sh.mesh.position.set(center.x + Math.cos(sh.angle) * sh.radius, y, center.z + Math.sin(sh.angle) * sh.radius);
  return {
    meshes: list.map((s) => s.mesh),
    update(dt: number, t: number, fighters: Fighter[], fx: ArenaFx) {
      const rt = fx.roundTime();
      // Early in a round there are no sharks: they wait deep down (out of sight) and only arrive later.
      // Between Horde waves they stay away too.
      if (rt < activeAt || fx.calm()) {
        arrived = false;
        for (const sh of list) {
          sh.target = null; sh.leap = null; sh.rest = 0; sh.leapCd = 2 + list.indexOf(sh) * 1.5;
          sh.mesh.position.set(center.x + Math.cos(sh.angle) * sh.radius, waterY - 8, center.z + Math.sin(sh.angle) * sh.radius);
        }
        return;
      }
      if (!arrived) {
        arrived = true;
        for (const sh of list) sh.mesh.position.y = y;
        if (fighters.length) { fx.announce('🦈 Sharks in the water!'); fx.sound('horn'); }
      }
      // In Horde, sharks stay in the water while only 2 or fewer players are left standing.
      const fewLeft = fx.horde() && fighters.filter((f) => f.alive && !f.removed && f.team === 0).length <= 2;
      const frenzy = rt > frenzyAt && !fewLeft;
      if (rt <= frenzyAt) warned = false;
      else if (!warned && fighters.length) { warned = true; fx.announce('🦈 The sharks are getting hungry!'); }
      for (const sh of list) {
        sh.rest -= dt;
        sh.leapCd -= dt;
        const pos = sh.mesh.position;
        // Hungry sharks: pick someone standing near the water and leap at them.
        if (frenzy && !sh.leap && sh.leapCd <= 0 && !sh.target) {
          const reach = 2 + (rt - frenzyAt) / 15; // reaches farther onto land the longer it goes on
          let best: Fighter | null = null, bestD = Infinity;
          for (const f of fighters) {
            if (!f.alive || f.removed || f.swimming || list.some((o) => o.leap?.victim === f)) continue;
            const e = edgeDist(f.pos());
            if (e < reach && e < bestD) { bestD = e; best = f; }
          }
          if (best) sh.leap = { victim: best, from: launchSpot(best.pos()), to: new THREE.Vector3(), t: 0, phase: 'approach' };
          sh.leapCd = Math.max(2.5, 8 - (rt - frenzyAt) / 10) * (opts.leapGap ?? 1);
        }
        if (sh.leap) {
          const L = sh.leap;
          if (L.phase === 'approach' && fewLeft) { sh.leap = null; continue; } // called off: too few players left
          if (L.phase === 'approach') {
            // Swim fast to the launch spot under the victim.
            const to = L.from.clone().sub(pos).setY(0);
            turnTo(sh, to.x, to.z, 4 * dt);
            const step = Math.min(to.length(), 6 * dt);
            pos.x += Math.sin(sh.heading) * step; pos.z += Math.cos(sh.heading) * step; pos.y = y;
            sh.mesh.rotation.set(0, sh.heading, 0);
            if (to.length() < 0.3 || !L.victim.alive) {
              if (!L.victim.alive || L.victim.removed) { sh.leap = null; continue; }
              L.from.copy(pos);
              const vp = L.victim.pos();
              L.to.set(vp.x, 0, vp.z).addScaledVector(vp.clone().sub(pos).setY(0).normalize(), 0.6);
              L.phase = 'air'; L.t = 0;
              fx.splash(new THREE.Vector3(pos.x, waterY + 0.1, pos.z), true);
            }
            continue;
          }
          // Arc from the water onto land (and back again).
          L.t += dt / (L.phase === 'air' ? 0.75 : 0.6);
          const k = Math.min(1, L.t);
          const a = L.phase === 'air' ? L.from : L.to, c = L.phase === 'air' ? L.to : L.from;
          const height = L.phase === 'air' ? 2.2 : 1.2;
          const prev = pos.clone();
          pos.set(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k + Math.sin(k * Math.PI) * height + (L.phase === 'air' ? 0.8 * k : 0.8 * (1 - k)), a.z + (c.z - a.z) * k);
          const vel = pos.clone().sub(prev);
          sh.heading = Math.atan2(c.x - a.x, c.z - a.z);
          sh.mesh.rotation.set(-Math.atan2(vel.y, Math.hypot(vel.x, vel.z) + 1e-4), sh.heading, 0, 'YXZ');
          if (L.phase === 'air' && L.victim.alive && !L.victim.removed && L.victim.pos().distanceTo(pos) < 1.3) {
            const at = L.victim.pos();
            fx.burst(at, 0xffffff, 12);
            fx.eliminate(L.victim, 'shark');
          }
          if (k >= 1) {
            if (L.phase === 'air') { L.phase = 'back'; L.t = 0; opts.onLeap?.(pos.clone()); }
            else { fx.splash(new THREE.Vector3(pos.x, waterY + 0.1, pos.z), true); sh.leap = null; sh.rest = 1.5; pos.y = y; }
          }
          continue;
        }
        // Pick a victim: someone who's been in the water for a moment and isn't already taken.
        if (sh.target && (!sh.target.alive || sh.target.removed || !sh.target.swimming)) sh.target = null;
        if (!sh.target && sh.rest <= 0) {
          let best: Fighter | null = null, bestD = Infinity;
          for (const f of fighters) {
            if (!f.alive || f.removed || !f.swimming || f.waterT < 1 || list.some((o) => o !== sh && o.target === f)) continue;
            const d = f.pos().distanceTo(pos);
            if (d < bestD) { bestD = d; best = f; }
          }
          sh.target = best;
        }
        let goal: THREE.Vector3, speed: number;
        if (sh.target) {
          goal = sh.target.pos();
          speed = 3.4;
        } else {
          sh.angle += (sh.speed / sh.radius) * dt;
          goal = new THREE.Vector3(center.x + Math.cos(sh.angle) * sh.radius, y, center.z + Math.sin(sh.angle) * sh.radius);
          speed = sh.speed * 1.4;
        }
        const to = goal.clone().sub(pos).setY(0);
        const dist = to.length();
        if (dist > 0.01) {
          // Turn smoothly toward the goal, then swim forward.
          const want = Math.atan2(to.x, to.z);
          let dh = want - sh.heading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          sh.heading += THREE.MathUtils.clamp(dh, -3 * dt, 3 * dt);
          const step = Math.min(dist, speed * dt);
          pos.x += Math.sin(sh.heading) * step;
          pos.z += Math.cos(sh.heading) * step;
        }
        pos.y = y + Math.sin(t * 2 + sh.angle) * 0.05;
        sh.mesh.rotation.set(0, sh.heading, Math.sin(t * 6 + sh.angle) * 0.06);
        // Bite!
        if (sh.target && dist < 0.9) {
          const at = sh.target.pos();
          fx.splash(new THREE.Vector3(at.x, waterY + 0.1, at.z), true);
          fx.eliminate(sh.target, 'shark');
          sh.target = null;
          sh.rest = 2;
        }
      }
    },
  };
}

function makeOcean(b: Builder, waterY: number) {
  const geo = new THREE.PlaneGeometry(160, 160, 64, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x1f8fd0, roughness: 0.12, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15, transparent: true, opacity: 0.88 });
  const water = new THREE.Mesh(geo, mat);
  water.position.y = waterY;
  water.receiveShadow = true;
  b.add(water);
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x0b3d66 }));
  deep.rotation.x = -Math.PI / 2; deep.position.y = waterY - 8; b.add(deep);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const base = Float32Array.from(pos.array as Float32Array);
  const inWater = new Set<number>();
  let bubbleT = 0;
  return {
    waterY,
    update(dt: number, t: number, fighters: Fighter[], props: Prop[], fx: ArenaFx) {
      // Gentle waves.
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2];
        pos.setY(i, Math.sin(x * 0.35 + t * 1.3) * 0.12 + Math.cos(z * 0.4 + t * 1.1) * 0.1);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      // Anything in the water gets slowed down and sinks: fighters can't swim, so they drown.
      const sink = (rb: RAPIER.RigidBody, k: number) => {
        const v = rb.linvel(), m = rb.mass();
        rb.applyImpulse({ x: -v.x * m * 3 * dt, y: (-v.y * m * 3 + m * 20 * 0.55 * k) * dt, z: -v.z * m * 3 * dt }, true);
      };
      bubbleT -= dt;
      for (const f of fighters) {
        if (!f.alive || f.removed) continue;
        const p = f.pos();
        const wet = p.y < waterY + 0.3;
        // Stay "swimming" (so climbing out keeps going) until standing on something again.
        if (wet) f.swimming = true;
        else if (f.grounded) f.swimming = false;
        if (!wet) { if (!f.swimming) f.waterT = Math.max(0, f.waterT - dt * 2); inWater.delete(f.id); continue; }
        if (!inWater.has(f.id)) { inWater.add(f.id); fx.splash(new THREE.Vector3(p.x, waterY + 0.1, p.z), true); }
        // Between Horde waves nobody gets tired (or sinks while knocked out), and everyone starts the next wave rested.
        const calm = fx.calm();
        f.waterT = calm ? 0 : f.waterT + dt;
        // Swim for a few seconds, then tire out and sink. Knocked out = can't swim.
        const tired = calm ? 0 : f.isKO() ? 1 : THREE.MathUtils.clamp((f.waterT - SWIM_TIME) / 1.2, 0, 1);
        const M = f.totalMass, keep = 1 - tired;
        const body = f.body.rb, v = body.linvel();
        const lift = (M * 20 + ((waterY + 0.2 - p.y) * 30 - v.y * 6) * M) * keep;
        // Paddle in the direction the stick points (slowly).
        const want = new THREE.Vector3(f.input.moveX, 0, -f.input.moveY).multiplyScalar(1.8);
        const fx2 = (want.x - v.x) * 4 * M * keep, fz2 = (want.z - v.z) * 4 * M * keep;
        body.applyImpulse({ x: fx2 * dt, y: Math.max(0, lift) * dt, z: fz2 * dt }, true);
        for (const part of f.parts) {
          const pv = part.rb.linvel(), m = part.mass;
          part.rb.applyImpulse({ x: -pv.x * m * 1.5 * dt, y: (-pv.y * m * (tired > 0 ? 3 : 1)) * dt, z: -pv.z * m * 1.5 * dt }, true);
        }
        if (bubbleT <= 0 && tired > 0) fx.burst(f.headPos(), 0xcfefff, 2);
        else if (bubbleT <= 0 && Math.random() < 0.3) fx.splash(new THREE.Vector3(p.x, waterY + 0.1, p.z), false);
      }
      if (bubbleT <= 0) bubbleT = 0.15;
      for (const pr of props) {
        const y = pr.rb.translation().y;
        if (y < waterY + 0.2) sink(pr.rb, 1.3); // props float
      }
    },
  };
}

function wetMsg(victim: string, by: string | null, how?: string) {
  if (how === 'shark') return by ? `${by} fed ${victim} to the sharks!` : `${victim} got eaten by a shark!`;
  return by ? `${by} dunked ${victim} in the ocean!` : `${victim} fell in and drowned!`;
}

// A room: tall back and side walls, a low wall at the front so the camera can see in
// (with an invisible tall collider so nobody gets thrown out the front).
function room(b: Builder, W: number, D: number, wallMat: THREE.Material, trimMat: THREE.Material) {
  const H = 4.5;
  b.box(0, H / 2, -D / 2 - 0.25, W + 1, H, 0.5, wallMat);
  b.box(-W / 2 - 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
  b.box(W / 2 + 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
  b.box(0, 0.45, D / 2 + 0.25, W + 1, 0.9, 0.5, trimMat, { outline: true });
  const inv = RAPIER.ColliderDesc.cuboid(W / 2 + 0.5, 4, 0.25).setTranslation(0, 4, D / 2 + 0.25).setCollisionGroups(worldGroups());
  b.colliders.push(b.physics.world.createCollider(inv, b.physics.ground));
  // Trim along the top of the walls.
  b.box(0, H + 0.1, -D / 2 - 0.25, W + 1.2, 0.2, 0.7, trimMat, { collide: false });
  b.box(-W / 2 - 0.25, H + 0.1, 0, 0.7, 0.2, D + 1.2, trimMat, { collide: false });
  b.box(W / 2 + 0.25, H + 0.1, 0, 0.7, 0.2, D + 1.2, trimMat, { collide: false });
}

function flameMesh() {
  const g = new THREE.Group();
  const cols = [0xff3d00, 0xff8a00, 0xffd23f];
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.25 + Math.random() * 0.2, 1 + Math.random() * 0.8, 10),
      new THREE.MeshBasicMaterial({ color: cols[i % 3], transparent: true, opacity: 0.85 }));
    c.position.set((Math.random() - 0.5) * 2.2, 0.5, (Math.random() - 0.5) * 0.8);
    g.add(c);
  }
  return g;
}

// ---------------- 4. Pier Pressure (ocean) ----------------

const pier: ArenaDef = {
  id: 'pier', name: 'Pier Pressure', hazard: 'Fall in the ocean: swim back fast before you drown or the sharks get you',
  sky: [0x3d9bff, 0xd7f1ff, 0xcfeaff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const waterY = -0.6; // high enough to reach up and grab the deck edge from the water
    const plankTex = patternTexture('#b98a5a', '#a87a4c', 10, 0.02, 'planks');
    const deck = (x: number, z: number, w: number, d: number) => {
      const t = plankTex.clone(); t.needsUpdate = true; t.repeat.set(w / 4, d / 4);
      b.box(x, -0.25, z, w, 0.5, d, toyMaterial(0xffffff, { map: t, roughness: 0.8, clearcoat: 0 }));
      const post = toyMaterial(0x6b4a30, { roughness: 0.9, clearcoat: 0 });
      for (let px = x - w / 2 + 0.4; px <= x + w / 2 - 0.3; px += 3) for (const pz of [z - d / 2 + 0.3, z + d / 2 - 0.3]) b.cylinder(px, -2.2, pz, 0.22, 3.6, post, 12, false);
    };
    // A long pier, a wide T-head at the end, and a side jetty.
    const rects = [
      { x: -4, z: 0, w: 20, d: 5 },
      { x: 9, z: 0, w: 6, d: 15 },
      { x: -6, z: 5.5, w: 4, d: 6 },
    ];
    for (const r of rects) deck(r.x, r.z, r.w, r.d);
    // Fishing hut to climb on.
    const hutWall = toyMaterial(0x4f9bd9, { roughness: 0.7 });
    b.box(-9, 1, -0.8, 3, 2, 2.4, hutWall, { outline: true });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 4), toyMaterial(0xd6372e));
    roof.rotation.y = Math.PI / 4; roof.position.set(-9, 2.55, -0.8); roof.castShadow = true; withOutline(roof, 0.03); b.add(roof);
    // A moored boat (its deck is walkable).
    const hull = toyMaterial(0xffffff, { roughness: 0.4 });
    b.box(3, -0.9, -5.2, 7, 1, 2.6, hull, { outline: true });
    b.box(3, -0.35, -5.2, 6.6, 0.12, 2.2, toyMaterial(0xc98a4b, { roughness: 0.8 }));
    rects.push({ x: 3, z: -5.2, w: 7, d: 2.6 });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4, 10), toyMaterial(0x6b4a30)); mast.position.set(3, 1.6, -5.2); b.add(mast);
    // A little pennant flying from the top of the mast (user report: the boat had no flag).
    const pennantGeo = new THREE.PlaneGeometry(1.1, 0.55, 8, 2); pennantGeo.translate(0.55, 0, 0);
    const pennantRest = (pennantGeo.attributes.position.array as Float32Array).slice();
    const pennant = new THREE.Mesh(pennantGeo, toyMaterial(0xff5d73, { side: THREE.DoubleSide, roughness: 0.6, clearcoat: 0 })); pennant.position.set(3.08, 3.25, -5.2); b.add(pennant);
    // Rope rails on part of the T-head.
    const rope = toyMaterial(0xe9d8a6);
    b.box(11.8, 0.4, 0, 0.15, 0.8, 6, rope, { outline: true });
    // Props.
    b.crate(-1, 0.5, 1.2); b.crate(-0.2, 0.5, 1.2, 0.6); b.barrel(8, 0.6, 5, 0xd6372e); b.barrel(9.5, 0.6, -5); b.crate(-13, 0.5, 1.5, 0.8); b.ball(5, 0.6, -1, 0xffd23f);
    // Scenery: lighthouse, rocks.
    const lh = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 12, 20), toyMaterial(0xffffff)); lh.position.set(-30, 4, -35); b.add(lh);
    const lhTop = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.6, 20), toyMaterial(0xd6372e, { emissive: 0x551100 })); lhTop.position.set(-30, 10.8, -35); b.add(lhTop);
    for (let i = 0; i < 10; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 2, 0), toyMaterial(0x7d7f88, { clearcoat: 0 }));
      const a = Math.random() * Math.PI * 2, d = 25 + Math.random() * 30;
      r.position.set(Math.cos(a) * d, waterY, Math.sin(a) * d); b.add(r);
    }
    const ocean = makeOcean(b, waterY);
    const sharks = makeSharks(b, 2, waterY, new THREE.Vector3(0, 0, 0), 15, (p) => rectEdgeDist(p, rects));
    return {
      movers: sharks.meshes,
      id: 'pier', name: 'Pier Pressure', killY: waterY - 3, center: new THREE.Vector3(1, 0, 0), props: b.props,
      spawns: [[-12, 1], [-8, 1.5], [-4, -1], [0, 1], [3, -1.5], [7, 0], [9, 4], [9, -4], [11, 1.5], [-6, 6], [-2, 1.8], [5, 1.5], [-10, -1.8], [10, -2], [8, 2]].map(([x, z]) => new THREE.Vector3(x, 0.1, z)),
      edgeDist: (p) => rectEdgeDist(p, rects),
      outMsg: (v, by, how) => wetMsg(v, by, how),
      update(dt, t, fighters, fx) {
        // The pennant flaps in the breeze.
        const pp = pennantGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pp.count; i++) { const x = pennantRest[i * 3]; pp.setZ(i, Math.sin(x * 5 - t * 7) * 0.09 * x); }
        pp.needsUpdate = true;
        ocean.update(dt, t, fighters, b.props, fx); sharks.update(dt, t, fighters, fx);
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 5. Raft Rumble (ocean) ----------------

const rafts: ArenaDef = {
  id: 'rafts', name: 'Raft Rumble', hazard: 'Bobbing rafts over shark-filled water',
  sky: [0x2f86e8, 0xfff0d6, 0xffe6c8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const waterY = -0.55;
    const list = [{ x: 0, z: 0, r: 3.8 }];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; list.push({ x: Math.cos(a) * 8, z: Math.sin(a) * 7, r: 3 }); }
    const logTex = patternTexture('#c08850', '#a8733f', 8, 0.02, 'planks');
    const bodies: { rb: RAPIER.RigidBody; mesh: THREE.Group; x: number; z: number; ph: number }[] = [];
    list.forEach((r, i) => {
      const g = new THREE.Group(); g.position.set(r.x, 0, r.z);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r.r, r.r, 0.5, 32), toyMaterial(0xffffff, { map: logTex, roughness: 0.8, clearcoat: 0 }));
      top.position.y = -0.25; top.castShadow = true; top.receiveShadow = true; withOutline(top, 0.04); g.add(top);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r.r, 0.22, 10, 40), toyMaterial(i === 0 ? 0xff5d73 : 0xffd23f));
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.35; g.add(ring);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(r.x, 0, r.z));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.25, r.r).setTranslation(0, -0.25, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      b.bodies.push(rb); b.add(g);
      bodies.push({ rb, mesh: g, x: r.x, z: r.z, ph: i * 1.3 });
    });
    // A palm tree and a parasol for decoration, plus props.
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 3, 10), toyMaterial(0x8a5a3b)); trunk.position.set(0.8, 1.5, -0.8);
    bodies[0].mesh.add(trunk);
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), toyMaterial(0x37b24d)); leaf.scale.set(1.2, 0.18, 0.45);
      const a = (i / 6) * Math.PI * 2; leaf.position.set(0.8 + Math.cos(a) * 0.7, 3, -0.8 + Math.sin(a) * 0.7); leaf.rotation.y = -a; bodies[0].mesh.add(leaf);
    }
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.2).setTranslation(0.8, 1.5, -0.8).setCollisionGroups(worldGroups()), bodies[0].rb));
    b.crate(list[1].x, 0.6, list[1].z); b.barrel(list[3].x, 0.7, list[3].z, 0xe0533b); b.ball(list[4].x, 0.7, list[4].z, 0xff5d73);
    const ocean = makeOcean(b, waterY);
    const sharks = makeSharks(b, 3, waterY, new THREE.Vector3(0, 0, 0), 13, (p) => Math.max(...list.map((r) => r.r - Math.hypot(p.x - r.x, p.z - r.z))));
    const spawns: THREE.Vector3[] = [];
    list.forEach((r, i) => { const n = i === 0 ? 5 : 2; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + i; spawns.push(new THREE.Vector3(r.x + Math.cos(a) * r.r * 0.5, 0.4, r.z + Math.sin(a) * r.r * 0.5)); } });
    return {
      movers: sharks.meshes,
      id: 'rafts', name: 'Raft Rumble', killY: waterY - 3, center: new THREE.Vector3(0, 0, 0), props: b.props, spawns,
      edgeDist: (p) => Math.max(...list.map((r) => r.r - Math.hypot(p.x - r.x, p.z - r.z))),
      outMsg: (v, by, how) => wetMsg(v, by, how),
      update(dt, t, fighters, fx) {
        sharks.update(dt, t, fighters, fx);
        for (const r of bodies) {
          const y = Math.sin(t * 1.1 + r.ph) * 0.22;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 0.9 + r.ph) * 0.05, 0, Math.cos(t * 0.8 + r.ph) * 0.05));
          r.rb.setNextKinematicTranslation({ x: r.x, y, z: r.z });
          r.rb.setNextKinematicRotation(q);
          r.mesh.position.y = y; r.mesh.quaternion.copy(q);
        }
        ocean.update(dt, t, fighters, b.props, fx);
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 6. The Recycler (indoor, grinder pit) ----------------

type Rect = { x: number; z: number; w: number; d: number };

// A floor slab with rectangular holes cut out of it, built from as few boxes as possible.
function floorWithHoles(b: Builder, W: number, D: number, holes: Rect[], tex: THREE.Texture) {
  const xs = [...new Set([-W / 2, W / 2, ...holes.flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2])])].sort((a, c) => a - c);
  const zs = [...new Set([-D / 2, D / 2, ...holes.flatMap((h) => [h.z - h.d / 2, h.z + h.d / 2])])].sort((a, c) => a - c);
  const inHole = (x: number, z: number) => holes.some((h) => Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2);
  for (let j = 0; j < zs.length - 1; j++) {
    const z0 = zs[j], z1 = zs[j + 1], zc = (z0 + z1) / 2;
    let start: number | null = null;
    for (let i = 0; i <= xs.length - 1; i++) {
      const solid = i < xs.length - 1 && !inHole((xs[i] + xs[i + 1]) / 2, zc);
      if (solid && start === null) start = xs[i];
      if (!solid && start !== null) {
        const x1 = xs[i];
        // Each piece gets its own copy of the texture, scaled so tiles stay the same size everywhere.
        const t = tex.clone(); t.needsUpdate = true; t.repeat.set((x1 - start) / 7, (z1 - z0) / 7); t.offset.set(start / 7, z0 / 7);
        b.box((start + x1) / 2, -0.5, zc, x1 - start, 1, z1 - z0, toyMaterial(0xffffff, { map: t, roughness: 0.75, clearcoat: 0.05 }), { square: true });
        start = null;
      }
    }
  }
}

function rectDist(p: THREE.Vector3, r: Rect) {
  const dx = Math.abs(p.x - r.x) - r.w / 2, dz = Math.abs(p.z - r.z) - r.d / 2;
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
}

const recycler: ArenaDef = {
  id: 'recycler', name: 'The Recycler', hazard: 'Sticky grinders down the middle and all round the sides: cross on the bridges',
  sky: [0x2b2f3a, 0x4a5060, 0x3a3f4c],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 17;
    // How the grinders work (like the sticky grinders of the genre): each grinder has two solid spiked
    // rollers turning toward each other. They're sticky: anything touching them gets dragged along their
    // surface toward the gap between them, and arms and legs get pulled down into it. Once your body
    // reaches the gap you're pulled through and out. Until then you can escape: jump, or grab the edge,
    // the wall or a friend and climb out.
    // Layout: one long grinder down the middle and grinders along all four sides; two bridges cross the middle.
    const ROLLER_Y = -1.25;  // roller centers (tops ~0.85 m below the floor)
    const GAP = 0.45;        // space between the rollers: arms and legs fit, a body only gets pulled through
    const SURF = 0.85;       // how fast the roller surface moves (m/s)
    const SIDE = 2.0, MID = 2.4;
    type Pit = Rect & { axis: 'x' | 'z' };
    const middle: Pit = { x: 0, z: 0, w: W - 2 * SIDE, d: MID, axis: 'x' };
    const pits: Pit[] = [
      middle,
      { x: 0, z: -(D / 2 - SIDE / 2), w: W, d: SIDE, axis: 'x' },
      { x: 0, z: D / 2 - SIDE / 2, w: W, d: SIDE, axis: 'x' },
      { x: -(W / 2 - SIDE / 2), z: 0, w: SIDE, d: D - 2 * SIDE, axis: 'z' },
      { x: W / 2 - SIDE / 2, z: 0, w: SIDE, d: D - 2 * SIDE, axis: 'z' },
    ];
    const BW = 3.0; // bridge width (wide enough that bots crossing it don't think they're at the edge)
    const bridges = [-5, 5].map((x) => ({ x }));
    floorWithHoles(b, W, D, pits, patternTexture('#8a9099', '#80868f', 14, 0.015, 'tiles'));
    room(b, W, D, toyMaterial(0x6c7a89, { roughness: 0.85, clearcoat: 0 }), toyMaterial(0xf2a541));
    const stripeTex = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); stripeTex.repeat.set(10, 0.3);
    const stripe = toyMaterial(0xffffff, { map: stripeTex });
    const dark = toyMaterial(0x2a2d33, { clearcoat: 0 });
    const drumMat = toyMaterial(0x9aa3ad, { metalness: 0.7, roughness: 0.3 });
    const spikeMat = toyMaterial(0xd0d4da, { metalness: 0.8, roughness: 0.25 });
    // Hazard stripes round the edge of the two floor halves.
    const IW = W - 2 * SIDE, IZ0 = MID / 2, IZ1 = D / 2 - SIDE;
    for (const s of [-1, 1]) {
      const zc = s * (IZ0 + IZ1) / 2, dz = IZ1 - IZ0;
      b.box(0, 0.02, s * (IZ0 + 0.15), IW, 0.05, 0.3, stripe, { collide: false, square: true });
      b.box(0, 0.02, s * (IZ1 - 0.15), IW, 0.05, 0.3, stripe, { collide: false, square: true });
      for (const sx of [-1, 1]) b.box(sx * (IW / 2 - 0.15), 0.02, zc, 0.3, 0.05, dz, stripe, { collide: false, square: true });
    }
    // Bridges over the middle grinder (steel grating with yellow edges).
    const grate = toyMaterial(0x5d6673, { metalness: 0.6, roughness: 0.4 });
    for (const br of bridges) {
      b.box(br.x, -0.2, 0, BW, 0.4, MID + 0.3, grate, { outline: true });
      for (const s of [-1, 1]) b.box(br.x + s * (BW / 2 - 0.1), 0.02, 0, 0.2, 0.05, MID + 0.3, stripe, { collide: false, square: true });
    }
    type Roller = { inner: THREE.Group; dir: number; pit: Pit; c: number; sz: number; rad: number; bodyY: number };
    const rollers: Roller[] = [];
    const glows: THREE.PointLight[] = [];
    for (const pit of pits) {
      const L = pit.axis === 'x' ? pit.w : pit.d, Dd = pit.axis === 'x' ? pit.d : pit.w;
      // Solid pit walls: something to grab and climb out by.
      b.box(pit.x, -2, pit.z - pit.d / 2 - 0.1, pit.w + 0.4, 3, 0.2, dark, { square: true });
      b.box(pit.x, -2, pit.z + pit.d / 2 + 0.1, pit.w + 0.4, 3, 0.2, dark, { square: true });
      for (const sx of [-1, 1]) b.box(pit.x + sx * (pit.w / 2 + 0.1), -2, pit.z, 0.2, 3, pit.d, dark, { square: true });
      // Two spiked rollers running the length of the grinder, turning toward each other.
      // Rollers fill the pit from wall to wall, leaving only the gap in the middle (a slot between a roller and
      // the wall would trap fighters: the outside of a roller turns upward and keeps pushing them up).
      const off = (Dd / 2 + GAP / 2) / 2, rad = (Dd / 2 - GAP / 2) / 2 + 0.02;
      for (const sz of [-1, 1]) {
        const along = pit.axis === 'x';
        const cx = along ? pit.x : pit.x + sz * off, cz = along ? pit.z + sz * off : pit.z;
        b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder((L - 0.2) / 2, rad)
          .setRotation(new THREE.Quaternion().setFromEuler(along ? new THREE.Euler(0, 0, Math.PI / 2) : new THREE.Euler(Math.PI / 2, 0, 0)))
          .setTranslation(cx, ROLLER_Y, cz).setFriction(0.3).setCollisionGroups(worldGroups()), physics.ground));
        // Outer group turns the roller to lie along x or z; the inner group spins (about its own x).
        const outer = new THREE.Group(); outer.position.set(cx, ROLLER_Y, cz); if (!along) outer.rotation.y = -Math.PI / 2;
        const inner = new THREE.Group(); outer.add(inner);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, L - 0.2, 20), drumMat);
        drum.rotation.z = Math.PI / 2; inner.add(drum);
        const rows = Math.max(3, Math.round(L / 1.1));
        const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 0.28, 6), spikeMat, rows * 8);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
        for (let i = 0; i < rows * 8; i++) {
          const a = (i % 8) / 8 * Math.PI * 2, x = -L / 2 + 0.4 + Math.floor(i / 8) * ((L - 0.8) / (rows - 1)) + ((i % 16) < 8 ? 0 : 0.25);
          pos.set(x, Math.cos(a) * (rad + 0.07), Math.sin(a) * (rad + 0.07)); q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
          spikes.setMatrixAt(i, m4.compose(pos, q, one));
        }
        inner.add(spikes);
        b.add(outer);
        // Across-the-grinder coordinate of this roller's center, and which side it's on.
        // bodyY: how high a body rests when it's sunk into the gap between this pair of rollers
        // dir: spin so the tops of both rollers turn inward, toward the gap (a side roller's local frame is turned)
        rollers.push({ inner, dir: along ? -sz : sz, pit, c: along ? cz : cx, sz, rad, bodyY: ROLLER_Y + Math.sqrt(Math.max(0, (rad + 0.3) ** 2 - off ** 2)) }); // (a side roller's local frame is turned, so its spin flips)
      }
      const glow = new THREE.PointLight(0xff3b2f, 0, 7, 2); glow.position.set(pit.x, -0.3, pit.z); b.add(glow); glows.push(glow);
    }
    // Shelves, bins and a platform to climb on.
    b.box(-8, 1, -5.6, 3, 2, 1.2, toyMaterial(0x3d7bd9), { outline: true });
    b.box(8, 0.6, -5.5, 2.4, 1.2, 1.4, toyMaterial(0x58b368), { outline: true });
    b.box(-8.6, 0.45, 4.8, 1.6, 0.9, 1.6, toyMaterial(0xe0533b), { outline: true });
    b.box(6.5, 1.3, 5.2, 4, 0.3, 1.8, toyMaterial(0x8d6e63), { outline: true });
    for (const x of [4.8, 8.2]) b.box(x, 0.6, 5.2, 0.25, 1.2, 0.25, toyMaterial(0x5a4038));
    b.crate(-3.5, 0.5, -4); b.crate(2, 0.5, -3.5); b.crate(-5, 0.5, 4, 0.8); b.barrel(2.5, 0.6, 3.5, 0x3a7bd5); b.barrel(-1.5, 0.6, 4.5);
    for (const x of [-7, 0, 7]) { const lamp = new THREE.PointLight(0xffe2b0, 18, 16, 1.6); lamp.position.set(x, 3.8, 0); b.add(lamp); }
    // Danger distance. On (or right next to) a bridge, the middle grinder only counts past the bridge's sides.
    const bridgeAt = (p: THREE.Vector3) => bridges.find((br) => Math.abs(p.x - br.x) < BW / 2 && Math.abs(p.z) < MID / 2 + 1.5);
    const edgeDist = (p: THREE.Vector3) => {
      let d = Infinity;
      for (const pit of pits) {
        if (pit === middle) { const br = bridgeAt(p); d = Math.min(d, br ? BW / 2 - Math.abs(p.x - br.x) : rectDist(p, pit)); }
        else d = Math.min(d, rectDist(p, pit));
      }
      return d;
    };
    const spawns = [...ringSpawns(30, 6.5), ...ringSpawns(20, 4.5), ...ringSpawns(16, 8)].filter((p) => edgeDist(p) > 1.3 && Math.abs(p.x) < W / 2 - 1 && Math.abs(p.z) < D / 2 - 1).slice(0, 15);
    const grinding = new Map<number, number>(); // fighters being pulled through
    const across = (pit: Pit, x: number, z: number) => (pit.axis === 'x' ? z : x);
    const alongOff = (pit: Pit, x: number, z: number) => (pit.axis === 'x' ? x - pit.x : z - pit.z);
    const pitLen = (pit: Pit) => (pit.axis === 'x' ? pit.w : pit.d);
    const pitCenter = (pit: Pit) => (pit.axis === 'x' ? pit.z : pit.x);
    const inPit = (pit: Pit, x: number, z: number, m = 0) => Math.abs(x - pit.x) < pit.w / 2 + m && Math.abs(z - pit.z) < pit.d / 2 + m;
    return {
      id: 'recycler', name: 'The Recycler', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true, climbOut: true,
      spawns, edgeDist, state: { grinding, rollers },
      // Bots cross the middle grinder on a bridge: head for the nearest one, then over to the other side.
      waypoint: (from, to) => {
        const fs = Math.sign(from.z), ts = Math.sign(to.z);
        if (Math.abs(to.z) < MID / 2 || fs === ts) return null;
        const br = bridges.reduce((a, c) => (Math.abs(c.x - from.x) + Math.abs(c.x - to.x) < Math.abs(a.x - from.x) + Math.abs(a.x - to.x) ? c : a));
        if (Math.abs(from.x - br.x) > 0.5 && Math.abs(from.z) > MID / 2) return new THREE.Vector3(br.x, 0, fs * (MID / 2 + 0.9));
        return new THREE.Vector3(br.x, 0, ts * (MID / 2 + 1.2));
      },
      outMsg: (v, by) => (by ? `${by} fed ${v} to the grinder!` : `${v} fell in the grinder!`),
      update(dt, t, fighters, fx) {
        for (const r of rollers) r.inner.rotation.x += dt * (SURF / r.rad) * r.dir; // drawn spin matches the real pull
        const busyAt: (THREE.Vector3 | null)[] = pits.map(() => null);
        // Sticky rollers: every part touching one is dragged along its surface, toward the gap and down into it.
        const stick = (rb: RAPIER.RigidBody, radius: number, mass: number, isBody: boolean, f: Fighter | null) => {
          const t = rb.translation();
          for (const ro of rollers) {
            const pit = ro.pit;
            if (Math.abs(alongOff(pit, t.x, t.z)) > pitLen(pit) / 2) continue;
            const ry = t.y - ROLLER_Y, rc = across(pit, t.x, t.z) - ro.c, d = Math.hypot(ry, rc);
            if (d > ro.rad + radius + 0.1) continue;
            busyAt[pits.indexOf(pit)] = new THREE.Vector3(t.x, -0.3, t.z);
            if (f) f.caughtT = 0.25; // the rollers have hold of us: no standing up on them
            // Surface direction: over the top toward the gap, then down through it.
            const nY = ry / d, nC = rc / d;
            const tC = -ro.sz * nY, tY = ro.sz * nC;
            const v = rb.linvel(), k = Math.min(1, 7 * dt);
            const vA = pit.axis === 'x' ? v.x : v.z, vC = pit.axis === 'x' ? v.z : v.x;
            const iA = -vA * mass * k * 0.5, iC = (tC * SURF - vC) * mass * k, iY = (tY * SURF - v.y) * mass * k;
            rb.applyImpulse(pit.axis === 'x' ? { x: iA, y: iY, z: iC } : { x: iC, y: iY, z: iA }, true);
            if (Math.random() < 0.15) fx.burst(new THREE.Vector3(t.x, t.y, t.z), f ? (Math.random() < 0.5 ? 0xffd27a : f.color) : 0xffd27a, 1);
            // In the gap itself: arms and legs get pulled down hard; a body that reaches it is done for.
            const cc = across(pit, t.x, t.z) - pitCenter(pit);
            if (Math.abs(cc) < GAP / 2 + 0.15 && t.y < (isBody ? ro.bodyY + 0.2 : ROLLER_Y + ro.rad - 0.1)) {
              if (isBody && f && !grinding.has(f.id)) {
                grinding.set(f.id, pits.indexOf(pit));
                for (const part of f.parts) for (let c = 0; c < part.rb.numColliders(); c++) part.rb.collider(c).setSensor(true); // through the rollers
                fx.shake(0.5);
              } else {
                const pc = -cc * mass * 30 * dt;
                rb.applyImpulse(pit.axis === 'x' ? { x: 0, y: -mass * 40 * dt, z: pc } : { x: pc, y: -mass * 40 * dt, z: 0 }, true);
              }
            }
          }
        };
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const gi = grinding.get(f.id);
          if (gi !== undefined) {
            // Being pulled through: down between the rollers, then out.
            const pit = pits[gi];
            for (const part of f.parts) {
              const t = part.rb.translation();
              part.rb.setLinvel({ x: (pit.x - t.x) * (pit.axis === 'x' ? 0 : 4), y: -1.6, z: (pit.z - t.z) * (pit.axis === 'x' ? 4 : 0) }, true);
            }
            const p = f.pos();
            if (Math.random() < 0.7) fx.burst(new THREE.Vector3(p.x, ROLLER_Y + 0.3, p.z), Math.random() < 0.5 ? 0xffd27a : f.color, 2);
            if (Math.random() < dt * 6) fx.shake(0.2);
            busyAt[gi] = new THREE.Vector3(p.x, -0.3, p.z);
            if (p.y < ROLLER_Y - 0.9) {
              fx.burst(new THREE.Vector3(p.x, 0.3, p.z), f.color, 30); fx.shake(0.6);
              grinding.delete(f.id);
              fx.eliminate(f, 'grind');
            }
            continue;
          }
          if (f.pos().y < 0.6 && pits.some((pt) => inPit(pt, f.pos().x, f.pos().z, 0.5))) {
            // Down in a grinder pit: no standing up (otherwise you could float on top of the rollers on your
            // standing spring without your legs ever touching them). Climb out or get dragged in.
            if (pits.some((pt) => inPit(pt, f.pos().x, f.pos().z, -0.1))) f.caughtT = Math.max(f.caughtT, 0.1);
            for (const part of f.parts) stick(part.rb, part.radius, part.mass, part === f.body, f);
          }
        }
        for (const id of [...grinding.keys()]) if (!fighters.some((f) => f.id === id && f.alive)) grinding.delete(id);
        glows.forEach((g, i) => { const at = busyAt[i]; g.intensity = at ? 25 : 0; if (at) g.position.copy(at); });
        // Props get dragged in too: once one sits in a grinder for a moment it's chewed up and a new one drops in.
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -0.2) {
            stick(pr.rb, 0.35, pr.rb.mass(), false, null);
            if (Math.random() < dt / 1.2 || tp.y < ROLLER_Y - 1) { fx.burst(new THREE.Vector3(tp.x, 0, tp.z), 0xc98a4b, 10); pr.rb.setTranslation({ x: Math.random() < 0.5 ? -3 : 3, y: 3, z: Math.random() < 0.5 ? -4 : 4 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
          }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 7. Furnace Room (indoor, incinerator) ----------------

const furnace: ArenaDef = {
  id: 'furnace', name: 'Furnace Room', hazard: 'A huge incinerator in the floor whose covers slide open',
  sky: [0x2a1e1a, 0x4a2c22, 0x3a2620],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16;
    const pit: Rect = { x: 0, z: -0.5, w: 9, d: 5.5 }; // really big
    floorWithHoles(b, W, D, [pit], patternTexture('#7a6b62', '#6f6058', 12, 0.015, 'tiles'));
    const brick = patternTexture('#9a4a3a', '#7f3a2e', 12, 0.02, 'tiles'); brick.repeat.set(4, 1);
    room(b, W, D, toyMaterial(0xffffff, { map: brick, roughness: 0.9, clearcoat: 0 }), toyMaterial(0x4b4f58, { metalness: 0.5 }));
    // The pit: dark metal walls, a bed of flames far below, and a hazard rim.
    const metal = toyMaterial(0x2b2d33, { metalness: 0.6, roughness: 0.4 });
    b.box(pit.x, -2.5, pit.z - pit.d / 2 - 0.1, pit.w, 4, 0.2, metal, { collide: false });
    b.box(pit.x, -2.5, pit.z + pit.d / 2 + 0.1, pit.w, 4, 0.2, metal, { collide: false });
    b.box(pit.x - pit.w / 2 - 0.1, -2.5, pit.z, 0.2, 4, pit.d, metal, { collide: false });
    b.box(pit.x + pit.w / 2 + 0.1, -2.5, pit.z, 0.2, 4, pit.d, metal, { collide: false });
    const embers = new THREE.Mesh(new THREE.PlaneGeometry(pit.w, pit.d), new THREE.MeshBasicMaterial({ color: 0xff5a10 }));
    embers.rotation.x = -Math.PI / 2; embers.position.set(pit.x, -4, pit.z); b.add(embers);
    const flames: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const f = flameMesh();
      f.position.set(pit.x - pit.w / 2 + 0.9 + (i % 3) * (pit.w - 1.8) / 2, -3.9, pit.z + (i < 3 ? -1.2 : 1.2));
      f.scale.setScalar(1.6);
      b.add(f); flames.push(f);
    }
    const stripeTex = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); stripeTex.repeat.set(6, 0.3);
    const stripe = toyMaterial(0xffffff, { map: stripeTex });
    b.box(pit.x, 0.02, pit.z - pit.d / 2 - 0.2, pit.w + 0.8, 0.05, 0.4, stripe, { collide: false });
    b.box(pit.x, 0.02, pit.z + pit.d / 2 + 0.2, pit.w + 0.8, 0.05, 0.4, stripe, { collide: false });
    b.box(pit.x - pit.w / 2 - 0.2, 0.02, pit.z, 0.4, 0.05, pit.d, stripe, { collide: false });
    b.box(pit.x + pit.w / 2 + 0.2, 0.02, pit.z, 0.4, 0.05, pit.d, stripe, { collide: false });
    const fireLight = new THREE.PointLight(0xff6a1a, 0, 16, 1.4); fireLight.position.set(pit.x, -0.5, pit.z); b.add(fireLight);
    const glowLight = new THREE.PointLight(0xffe2b0, 22, 20, 1.6); glowLight.position.set(0, 4, 3); b.add(glowLight);
    // Two covers hinged on the pit's outer edges. They sit just below floor level (so they never overlap
    // the floor) and swing down into the fire to open.
    const coverMat = toyMaterial(0x8a929c, { metalness: 0.7, roughness: 0.3 });
    const CW = pit.w / 2 - 0.04, CD = pit.d - 0.06, CT = 0.22;
    const covers = [-1, 1].map((side) => {
      const hingeX = pit.x + side * pit.w / 2;
      const g = new THREE.Group(); g.position.set(hingeX, -0.02, pit.z); b.add(g);
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(CW, CT, CD, 3, 0.05), coverMat);
      mesh.position.set(-side * CW / 2, -CT / 2, 0); mesh.castShadow = true; mesh.receiveShadow = true; withOutline(mesh, 0.03);
      for (let k = 1; k < 5; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(CW - 0.3, 0.03, 0.08), toyMaterial(0x5a6068));
        bar.position.set(0, CT / 2 - 0.005, -CD / 2 + (k * CD) / 5); mesh.add(bar);
      }
      g.add(mesh);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(hingeX, -0.02, pit.z));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(CW / 2, CT / 2, CD / 2).setTranslation(-side * CW / 2, -CT / 2, 0).setFriction(0.9).setCollisionGroups(worldGroups()), rb);
      b.bodies.push(rb);
      return { g, rb, side };
    });
    // Pipes, boilers and coal carts to climb on.
    const pipe = toyMaterial(0xc0753a, { metalness: 0.6, roughness: 0.35 });
    for (const x of [-9, -6, 6, 9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4.5, 14), pipe); p.position.set(x, 2.25, -D / 2 + 0.1); b.add(p); }
    b.cylinder(-9.5, 1.1, 5, 1.1, 2.2, toyMaterial(0x6b7480, { metalness: 0.5 }), 24);
    b.box(9.5, 0.5, 5, 2.2, 1, 1.4, toyMaterial(0x4a4a4a), { outline: true });
    b.box(-4, 0.45, 6, 1.4, 0.9, 1.4, toyMaterial(0x58b368), { outline: true });
    b.crate(6, 0.5, -5.5); b.crate(-6.5, 0.5, -5.5); b.crate(3, 0.5, 5, 0.8); b.barrel(8, 0.6, 1, 0x3a7bd5); b.barrel(-8, 0.6, 0.5, 0xe0533b);
    const edgeDist = (p: THREE.Vector3) => rectDist(p, pit);
    const spawns = [...ringSpawns(30, 7.5, 0.1, 0.5), ...ringSpawns(20, 9.5, 0.1, 0.5)].filter((p) => edgeDist(p) > 1.5 && Math.abs(p.x) < W / 2 - 1 && Math.abs(p.z) < D / 2 - 1).slice(0, 15);
    let open = 0;
    let state = '';
    return {
      id: 'furnace', name: 'Furnace Room', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns, edgeDist,
      outMsg: (v, by) => (by ? `${by} threw ${v} in the incinerator!` : `${v} fell in the incinerator!`),
      update(dt, t, fighters, fx) {
        // Cycle (20 s): closed 11 s, warning 2.5 s (covers rattle), open 6.5 s.
        const c = t % 20;
        const next = c < 11 ? 'closed' : c < 13.5 ? 'warn' : 'open';
        if (next !== state) { state = next; if (next === 'warn') fx.announce('🔥 The incinerator is opening!'); }
        const want = state === 'open' ? 1 : 0;
        open += (want - open) * Math.min(1, dt * 1.3); // slow, heavy swing
        // Warning: the covers judder a tiny bit downward (never up, so nobody trips on them).
        const rattle = state === 'warn' ? Math.abs(Math.sin(t * 40)) * 0.04 : 0;
        for (const cv of covers) {
          const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), cv.side * (open * Math.PI * 0.52 + rattle));
          cv.rb.setNextKinematicRotation(q);
          cv.g.quaternion.copy(q);
        }
        fireLight.intensity = 10 + open * 45 + Math.sin(t * 17) * 5;
        flames.forEach((g, i) => g.children.forEach((f, j) => { f.scale.y = 0.8 + 0.35 * Math.sin(t * 9 + i * 1.3 + j * 1.7); }));
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (Math.abs(p.x - pit.x) < pit.w / 2 && Math.abs(p.z - pit.z) < pit.d / 2 && p.y < -0.6) {
            fx.burst(new THREE.Vector3(p.x, 0.2, p.z), 0xff8a00, 20);
            fx.eliminate(f, 'burn');
          }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -1.5) { fx.burst(new THREE.Vector3(tp.x, 0.2, tp.z), 0xff8a00, 8); pr.rb.setTranslation({ x: tp.x > 0 ? 8 : -8, y: 3, z: 5 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 8. Hot Dog Drop (indoor, trapdoors opened by falling hot dogs) ----------------

function makeHotdog() {
  const g = new THREE.Group();
  g.scale.setScalar(4.5); // bigger than a fighter (made bigger at the user's request)
  const bun = toyMaterial(0xe8b56a, { roughness: 0.7, clearcoat: 0.1 });
  for (const sx of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12), bun);
    half.rotation.z = Math.PI / 2; half.position.set(0, -0.02, sx * 0.08); half.castShadow = true; withOutline(half, 0.018);
    g.add(half);
  }
  const sausage = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 6, 12), toyMaterial(0xc4492e, { roughness: 0.35, clearcoat: 0.6 }));
  sausage.rotation.z = Math.PI / 2; sausage.position.y = 0.07; withOutline(sausage, 0.015); g.add(sausage);
  for (let i = 0; i < 4; i++) {
    const dab = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toyMaterial(0xffd23f, { clearcoat: 0.8 }));
    dab.position.set(-0.24 + i * 0.16, 0.14, (i % 2 ? 1 : -1) * 0.02); dab.scale.set(1.6, 0.6, 1); g.add(dab);
  }
  return g;
}

const hotdogs: ArenaDef = {
  id: 'hotdogs', name: 'Hot Dog Drop', hazard: 'Six trapdoors and a safe bar down the middle: four giant hot dogs on a door drops it open',
  sky: [0x2f2a3a, 0x5a4a60, 0x3e3448],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 15;
    const doors: (Rect & { fill: number; open: number; openT: number; rb: RAPIER.RigidBody; mesh: THREE.Group; ring: THREE.MeshPhysicalMaterial })[] = [];
    // Six trapdoors in a 3 × 2 grid, with a solid 3 m bar across the middle between the two rows (user request).
    const BAR = 3;
    const DW = W / 3, DD = (D - BAR) / 2;
    const rects: Rect[] = [0, 1, 2].flatMap((i) => [-1, 1].map((sz) => ({ x: -W / 2 + DW * (i + 0.5), z: sz * (BAR / 2 + DD / 2), w: DW, d: DD })));
    floorWithHoles(b, W, D, rects, patternTexture('#d9c7a0', '#cdb98f', 12, 0.015, 'tiles'));
    // Hazard stripes along both edges of the middle bar.
    const barStripe = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); barStripe.repeat.set(16, 0.3);
    for (const sz of [-1, 1]) b.box(0, 0.02, sz * (BAR / 2 - 0.15), W, 0.04, 0.3, toyMaterial(0xffffff, { map: barStripe }), { collide: false, square: true });
    room(b, W, D, toyMaterial(0xc85a4a, { roughness: 0.85, clearcoat: 0 }), toyMaterial(0xffd23f));
    const pitMat = toyMaterial(0x1d1a22, { clearcoat: 0 });
    for (const r of rects) {
      // Dark shaft under each door.
      b.box(r.x, -2.5, r.z - r.d / 2 - 0.1, r.w, 4, 0.2, pitMat, { collide: false });
      b.box(r.x, -2.5, r.z + r.d / 2 + 0.1, r.w, 4, 0.2, pitMat, { collide: false });
      b.box(r.x - r.w / 2 - 0.1, -2.5, r.z, 0.2, 4, r.d, pitMat, { collide: false });
      b.box(r.x + r.w / 2 + 0.1, -2.5, r.z, 0.2, 4, r.d, pitMat, { collide: false });
      // The door: a trapdoor hinged on its back edge (the group's origin sits on the hinge).
      const hinge = new THREE.Group();
      hinge.position.set(r.x, 0, r.z - r.d / 2);
      const panel = new THREE.Mesh(new RoundedBoxGeometry(r.w - 0.06, 0.2, r.d - 0.06, 3, 0.05), toyMaterial(0x9c6b3e, { roughness: 0.6 }));
      panel.position.set(0, -0.1, r.d / 2); panel.castShadow = true; panel.receiveShadow = true; withOutline(panel, 0.025);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.8, 0.03, 0.18), toyMaterial(0x6b4626));
      cross.position.set(0, 0.11, 0); cross.rotation.y = Math.PI / 4; panel.add(cross);
      const cross2 = cross.clone(); cross2.rotation.y = -Math.PI / 4; panel.add(cross2);
      hinge.add(panel);
      b.add(hinge);
      // Weight meter: a glowing rim that goes green → yellow → red as hot dogs pile on.
      const ringMat = toyMaterial(0x37d67a, { emissive: 0x37d67a, emissiveIntensity: 0.6 });
      for (const [ox, oz, w, d] of [[0, -r.d / 2 + 0.35, r.w - 0.7, 0.12], [0, r.d / 2 - 0.35, r.w - 0.7, 0.12], [-r.w / 2 + 0.35, 0, 0.12, r.d - 0.7], [r.w / 2 - 0.35, 0, 0.12, r.d - 0.7]]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), ringMat);
        strip.position.set(ox, 0.02, oz + r.d / 2); hinge.add(strip); // rides on the door
      }
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(r.x, 0, r.z - r.d / 2));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid((r.w - 0.06) / 2, 0.1, (r.d - 0.06) / 2).setTranslation(0, -0.1, r.d / 2).setFriction(0.9).setCollisionGroups(worldGroups()), rb);
      b.bodies.push(rb);
      doors.push({ ...r, fill: 0, open: 0, openT: 0, rb, mesh: hinge, ring: ringMat });
    }
    // Hot dog signs along the back wall.
    for (const x of [-7, 0, 7]) {
      const sign = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.5, 0.1, 2, 0.05), toyMaterial(0xffd23f, { emissive: 0x553300 }));
      sign.position.set(x, 4.4, -D / 2 + 0.05); b.add(sign);
    }
    // A big pool of hot dogs (props), parked out of sight until they drop.
    const pool: Prop[] = [];
    for (let i = 0; i < 16; i++) {
      const mesh = makeHotdog();
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -30 - i, 0).setLinearDamping(0.2).setAngularDamping(0.4));
      rb.userData = { kind: 'prop' } satisfies BodyTag;
      physics.world.createCollider(RAPIER.ColliderDesc.capsule(1.125, 0.54).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)).setMass(2.4).setFriction(0.8).setCollisionGroups(worldGroups()), rb);
      rb.setGravityScale(0, false); rb.sleep();
      b.add(mesh); b.bodies.push(rb);
      const p: Prop = { rb, mesh, sturdy: true };
      b.props.push(p); pool.push(p);
    }
    const idle = [...pool];
    let dropT = 1;
    const HOTDOG = 2.4, OPEN_AT = 4 * HOTDOG; // four giant hot dogs' worth of weight opens a door
    const doorDanger = (p: THREE.Vector3) => Math.min(...doors.map((d) => rectDist(p, d) + (d.open > 0.2 ? 0 : (1 - d.fill) * 3)));
    // Spread everyone over all six doors (and a few on the bar).
    const spawns = [0, 1, 2].flatMap((k) => rects.map((r) => new THREE.Vector3(r.x + (k - 1) * 1.6, 0.1, r.z + (k % 2 ? 0.8 : -0.8)))).slice(0, 12)
      .concat([-6, 0, 6].map((x) => new THREE.Vector3(x, 0.1, 0)));
    return {
      id: 'hotdogs', name: 'Hot Dog Drop', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns, edgeDist: doorDanger,
      outMsg: (v, by) => (by ? `${by} dropped ${v} through a trapdoor!` : `${v} fell through a trapdoor!`),
      update(dt, t, fighters, fx) {
        // Drop a hot dog from the ceiling now and then (faster as the round goes on).
        dropT -= dt;
        if (dropT <= 0 && idle.length) {
          dropT = Math.max(1.1, 2.6 - fx.roundTime() / 60);
          const hd = idle.shift()!;
          const near = doors[Math.floor(Math.random() * doors.length)];
          const x = near.x + (Math.random() - 0.5) * (near.w - 2.5);
          const z = near.z + (Math.random() - 0.5) * (near.d - 2.5);
          hd.rb.setTranslation({ x, y: 7, z }, true);
          hd.rb.setLinvel({ x: 0, y: -2, z: 0 }, true);
          hd.rb.setAngvel({ x: Math.random() * 4, y: Math.random() * 4, z: 0 }, true);
          hd.rb.setGravityScale(1, true);
          hd.rb.wakeUp();
        }
        // Weigh the hot dogs resting on each door; open when there's enough.
        for (const d of doors) {
          let w = 0;
          if (d.open < 0.05) {
            for (const hd of pool) {
              const p = hd.rb.translation();
              if (Math.abs(p.x - d.x) < d.w / 2 && Math.abs(p.z - d.z) < d.d / 2 && p.y > -0.3 && p.y < 3) w += HOTDOG;
            }
          }
          d.fill += (Math.min(1, w / OPEN_AT) - d.fill) * Math.min(1, dt * 6);
          if (d.openT <= 0 && w >= OPEN_AT) { d.openT = 2.5; fx.shake(0.3); fx.announce('🌭 A trapdoor dropped open!'); }
          d.openT -= dt;
          const want = d.openT > 0 ? 1 : 0;
          d.open += (want - d.open) * Math.min(1, dt * (want ? 9 : 2.5));
          const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), d.open * (Math.PI / 2) * 0.95);
          d.rb.setNextKinematicRotation(q);
          d.mesh.quaternion.copy(q);
          const c = new THREE.Color(0x37d67a).lerp(new THREE.Color(0xffd23f), Math.min(1, d.fill * 1.6)).lerp(new THREE.Color(0xff3030), Math.max(0, d.fill * 2 - 1));
          if (d.open > 0.2) c.set(0xff3030);
          d.ring.color.copy(c); d.ring.emissive.copy(c);
          d.ring.emissiveIntensity = 0.5 + (d.fill > 0.75 || d.open > 0.2 ? 0.5 * Math.sin(t * 14) + 0.5 : 0);
        }
        // Hot dogs that fell through go back to the chutes.
        for (const hd of pool) {
          const p = hd.rb.translation();
          if (p.y < -5 && p.y > -20 && !idle.includes(hd)) { hd.rb.setTranslation({ x: 0, y: -30, z: 0 }, false); hd.rb.setLinvel({ x: 0, y: 0, z: 0 }, false); hd.rb.setGravityScale(0, false); hd.rb.sleep(); idle.push(hd); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 9. Shark Bait (ocean, a small boat the sharks slowly sink) ----------------

const boat: ArenaDef = {
  id: 'boat', name: 'Shark Bait', hazard: 'A boat the sharks keep jumping on, until it sinks',
  sky: [0x3a8fe0, 0xffe0c8, 0xf7d7c0],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const waterY = -0.6;
    // Everything on the boat is one kinematic body, so it can bob, list and sink with fighters on it.
    // About 1.6× the first version: a 13 × 6.5 m deck plus the bow.
    const deck: Rect[] = [{ x: -0.8, z: 0, w: 13, d: 6.5 }, { x: 7.1, z: 0, w: 2.8, d: 4.2 }];
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
    rb.userData = { kind: 'world' } satisfies BodyTag;
    b.bodies.push(rb);
    const g = new THREE.Group(); b.add(g);
    const part = (mesh: THREE.Mesh, x: number, y: number, z: number, collider?: RAPIER.ColliderDesc) => {
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
      if (collider) physics.world.createCollider(collider.setTranslation(x, y, z).setFriction(0.9).setCollisionGroups(worldGroups()), rb);
      return mesh;
    };
    const hullMat = toyMaterial(0xffffff, { roughness: 0.4 });
    const plank = patternTexture('#c99a62', '#b98a52', 8, 0.02, 'planks'); plank.repeat.set(4, 2);
    const hull = part(new THREE.Mesh(new RoundedBoxGeometry(13, 1.5, 6.5, 3, 0.25), hullMat), -0.8, -0.75, 0, RAPIER.ColliderDesc.cuboid(6.5, 0.75, 3.25));
    withOutline(hull, 0.04);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.04, 0.25, 6.54), toyMaterial(0xd6372e)); stripe.position.y = -0.25; hull.add(stripe);
    const bow = part(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.1, 3.4, 3, 1), hullMat), 7.0, -0.75, 0);
    bow.rotation.set(0, 0, -Math.PI / 2); bow.scale.set(1, 1, 0.75); withOutline(bow, 0.03);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.4, 0.75, 2.1).setTranslation(7.1, -0.75, 0).setFriction(0.9).setCollisionGroups(worldGroups()), rb);
    part(new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.06, 6.3), toyMaterial(0xffffff, { map: plank, roughness: 0.8, clearcoat: 0 })), -0.8, 0.01, 0);
    // A little cabin to climb on, a mast, and low rails in a few places.
    const cabin = part(new THREE.Mesh(new RoundedBoxGeometry(3.4, 1.8, 3.6, 3, 0.14), toyMaterial(0x4f9bd9)), -4.6, 0.9, 0, RAPIER.ColliderDesc.cuboid(1.7, 0.9, 1.8));
    withOutline(cabin, 0.03);
    const roof = part(new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.16, 4, 2, 0.05), toyMaterial(0xffd23f)), -4.6, 1.88, 0);
    withOutline(roof, 0.03);
    part(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.5, 10), toyMaterial(0x6b4a30)), 1.6, 2.75, 0, RAPIER.ColliderDesc.cylinder(2.75, 0.13));
    const flag = part(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), toyMaterial(0xff5d73, { side: THREE.DoubleSide })), 2.3, 5, 0);
    flag.castShadow = false;
    const rail = toyMaterial(0xe9d8a6);
    for (const [x, z] of [[2.5, -3.1], [2.5, 3.1], [-1.5, -3.1]]) part(new THREE.Mesh(new THREE.BoxGeometry(3, 0.35, 0.1), rail), x, 0.18, z, RAPIER.ColliderDesc.cuboid(1.5, 0.18, 0.05));
    // A lifeboat-crate stack and coiled rope for cover.
    part(new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.8, 1.4, 2, 0.08), toyMaterial(0x8d6e63)), 4.6, 0.4, 1.8, RAPIER.ColliderDesc.cuboid(0.7, 0.4, 0.7));
    const coil = part(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 8, 20), toyMaterial(0xe9d8a6)), -1.6, 0.14, 2.2); coil.rotation.x = Math.PI / 2;
    b.crate(0.5, 0.6, 1.5); b.crate(-1.2, 0.6, -1.8, 0.6); b.barrel(3.6, 0.7, -1.4, 0xd6372e); b.barrel(-2.4, 0.7, 2.2, 0x3a7bd5); b.ball(-0.4, 0.7, -0.6, 0xffd23f);
    const ocean = makeOcean(b, waterY);
    let damage = 0;
    const sharks = makeSharks(b, 3, waterY, new THREE.Vector3(0, 0, 0), 12.5, (p) => rectEdgeDist(p, deck), {
      activeAt: 25, // they show up a bit sooner here...
      frenzyAt: 35, // ...and get hungry soon after
      leapGap: 1.6,
      onLeap: (at) => { if (Math.abs(at.x) < 9 && Math.abs(at.z) < 4) damage++; },
    });
    let lastDamage = 0;
    return {
      movers: [g, ...sharks.meshes],
      id: 'boat', name: 'Shark Bait', killY: waterY - 3, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [[-1, 2.2], [-1, -2.2], [1.5, 1], [3.5, 2.2], [3.5, -0.6], [-2.4, 0], [5.8, 0], [0.3, -2.4], [-4.6, 0.4], [1, 2.6], [-3, -2.4], [2.5, -2.3]].map(([x, z]) => new THREE.Vector3(x, x === -4.6 ? 2.1 : 0.15, z)),
      edgeDist: (p) => rectEdgeDist(p, deck),
      outMsg: (v, by, how) => wetMsg(v, by, how),
      update(dt, t, fighters, fx) {
        // Each shark landing on the boat damages it; it also slowly takes on water as the round goes on.
        if (damage > lastDamage) { lastDamage = damage; fx.shake(0.5); fx.sound('crush'); if (damage % 3 === 0) fx.announce('🛶 The boat is taking on water!'); }
        const sink = Math.min(1, damage / 14 + Math.max(0, fx.roundTime() - 30) / 150);
        const y = -sink * 2 + Math.sin(t * 1.1) * 0.08;
        const roll = Math.sin(t * 0.9) * 0.035 + sink * 0.1, pitch = Math.cos(t * 0.7) * 0.025 - sink * 0.06;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, 0, pitch));
        rb.setNextKinematicTranslation({ x: 0, y, z: 0 });
        rb.setNextKinematicRotation(q);
        g.position.set(0, y, 0); g.quaternion.copy(q);
        ocean.update(dt, t, fighters, b.props, fx);
        sharks.update(dt, t, fighters, fx);
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 10. Last Stop (underground subway platform, trains on both sides) ----------------

const subway: ArenaDef = {
  id: 'subway', name: 'Last Stop', hazard: 'Trains roar down both tracks, faster and faster. Get knocked into a tunnel and you\'re out',
  sky: [0x1a1c22, 0x2a2d36, 0x22252c],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const L = 30;                                   // platform length (x)
    const plat: Rect = { x: 0, z: 0, w: L, d: 6 };  // island platform between the tracks
    const trackY = -1.3, trackW = 3.6;
    const tracks = [{ z: -(3 + trackW / 2), dir: 1 }, { z: 3 + trackW / 2, dir: -1 }];
    const tiles = patternTexture('#e9e3d6', '#ddd6c6', 10, 0.015, 'tiles'); tiles.repeat.set(6, 1.2);
    b.box(0, -0.5, 0, L, 1, plat.d, toyMaterial(0xffffff, { map: tiles, roughness: 0.6, clearcoat: 0.2 }), { square: true });
    // Yellow safety lines along both platform edges.
    const yellow = toyMaterial(0xffd23f, { roughness: 0.5 });
    for (const sz of [-1, 1]) b.box(0, 0.02, sz * (plat.d / 2 - 0.25), L, 0.04, 0.3, yellow, { collide: false, square: true });
    // Track beds with sleepers and rails, running far into the tunnels both ways.
    const bed = toyMaterial(0x3a3633, { roughness: 1, clearcoat: 0 });
    const sleeper = toyMaterial(0x5a4632, { roughness: 0.9, clearcoat: 0 });
    const railMat = toyMaterial(0xb8bcc8, { metalness: 0.8, roughness: 0.3 });
    for (const tr of tracks) {
      b.box(0, trackY - 0.5, tr.z, 120, 1, trackW, bed, { square: true });
      for (let x = -58; x <= 58; x += 1.2) b.box(x, trackY + 0.06, tr.z, 0.35, 0.12, trackW - 0.6, sleeper, { collide: false, square: true });
      for (const rz of [-0.75, 0.75]) b.box(0, trackY + 0.16, tr.z + rz, 120, 0.1, 0.1, railMat, { collide: false, square: true });
      // (No walls in the tunnels: going into a tunnel is out of bounds.)
    }
    // Walls: tiled back wall with a station sign, a low wall at the front so the camera can see in.
    const wallTiles = patternTexture('#3d8bff', '#e9e3d6', 10, 0.01, 'tiles'); wallTiles.repeat.set(12, 2);
    const backZ = -(3 + trackW) - 0.3, frontZ = 3 + trackW + 0.3;
    b.box(0, 1.5, backZ, 120, 6, 0.6, toyMaterial(0xffffff, { map: wallTiles, roughness: 0.5, clearcoat: 0.3 }), { square: true });
    b.box(0, -0.4, frontZ, 120, 1.8, 0.6, toyMaterial(0x6b7480), { square: true });
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(L / 2 + 2, 4, 0.3).setTranslation(0, 3, frontZ).setCollisionGroups(worldGroups()), physics.ground));
    for (const ex of [-L / 2 - 0.3, L / 2 + 0.3]) b.box(ex, 2, 0, 0.6, 5, plat.d, toyMaterial(0x4a4f5a), { square: true });
    const sign = new THREE.Mesh(new RoundedBoxGeometry(5, 0.9, 0.1, 2, 0.08), toyMaterial(0xffffff, { emissive: 0x222222 }));
    sign.position.set(0, 3, backZ + 0.35); b.add(sign);
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(5.04, 0.18, 0.12), toyMaterial(0xd6372e)); signBar.position.set(0, 3.35, backZ + 0.35); b.add(signBar);
    // Pillars and benches on the platform.
    const tileCol = toyMaterial(0xdcd5c4);
    for (const x of [-9, 0, 9]) b.cylinder(x, 2.2, 0, 0.45, 4.4, tileCol, 20);
    for (const x of [-4.5, 4.5]) {
      b.box(x, 0.45, 0, 2.2, 0.15, 0.7, toyMaterial(0x8d6e63), { outline: true });
      for (const lx of [-0.9, 0.9]) b.box(x + lx, 0.2, 0, 0.12, 0.4, 0.6, toyMaterial(0x4a4a4a), { collide: false });
    }
    b.crate(-12, 0.5, 1.5); b.crate(12, 0.5, -1.5); b.barrel(6.5, 0.6, 1.8, 0x3a7bd5);
    for (const x of [-10, 0, 10]) { const l = new THREE.PointLight(0xfff1d0, 14, 14, 1.6); l.position.set(x, 3.6, 0); b.add(l); }
    // Warning lamps over each track.
    const lamps = tracks.map((tr) => {
      const m = toyMaterial(0x992222, { emissive: 0xff2020, emissiveIntensity: 0 });
      // Back track: lamps on the back wall. Front track: lamps along the top of the low front wall.
      const lz = tr.z < 0 ? backZ + 0.4 : frontZ - 0.35, ly = tr.z < 0 ? 3.8 : 0.65;
      for (const x of [-12, -4, 4, 12]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), m); lamp.position.set(x, ly, lz); b.add(lamp);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), toyMaterial(0x333333)); cap.position.set(x, ly + 0.16, lz); b.add(cap);
      }
      return m;
    });
    // Trains: three cars on one kinematic body per track.
    const CAR = 6.5, CARS = 3, TRAIN = CAR * CARS + (CARS - 1) * 0.3;
    const trains = tracks.map((tr, i) => {
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-200, 0, tr.z));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      b.bodies.push(rb);
      const g = new THREE.Group(); g.position.set(-200, 0, tr.z); b.add(g);
      const body = toyMaterial(i ? 0xff9f43 : 0x2ec4b6, { metalness: 0.3, roughness: 0.35 });
      const win = new THREE.MeshStandardMaterial({ color: 0xfff6c8, emissive: 0xfff0a0, emissiveIntensity: 0.6 });
      for (let c = 0; c < CARS; c++) {
        const cx = -TRAIN / 2 + CAR / 2 + c * (CAR + 0.3);
        const car = new THREE.Mesh(new RoundedBoxGeometry(CAR, 2.8, trackW - 0.6, 3, 0.25), body);
        car.position.set(cx, trackY + 1.6, 0); car.castShadow = true; withOutline(car, 0.04); g.add(car);
        for (let w = 0; w < 4; w++) for (const sz of [-1, 1]) {
          const wm = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.9), win);
          wm.position.set(cx - CAR / 2 + 0.9 + w * 1.6, trackY + 2.1, sz * ((trackW - 0.6) / 2 + 0.01)); if (sz < 0) wm.rotation.y = Math.PI; g.add(wm);
        }
        // A sensor: the train hits you once (see update) instead of shoving you all the way down the line.
        physics.world.createCollider(RAPIER.ColliderDesc.cuboid(CAR / 2, 1.4, (trackW - 0.6) / 2).setTranslation(cx, trackY + 1.6, 0).setSensor(true).setCollisionGroups(worldGroups()), rb);
      }
      for (const end of [-1, 1]) {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffcc }));
        light.position.set(end * (TRAIN / 2 + 0.05), trackY + 0.9, 0.7); g.add(light);
        const l2 = light.clone(); l2.position.z = -0.7; g.add(l2);
      }
      return { rb, g, z: tr.z, dir: tr.dir, state: 'idle' as 'idle' | 'warn' | 'run', timer: 4 + i * 4, x: -200, speed: 0, passes: 0, lamp: lamps[i], name: i ? 'front' : 'back', hit: new Set<number>() };
    });
    const edgeDist = (p: THREE.Vector3) => rectEdgeDist(p, [plat]);
    const spawns = [...ringSpawns(30, 7, 0.1, 0)].map((p) => p.setZ(THREE.MathUtils.clamp(p.z, -2, 2))).filter((p) => Math.abs(p.x) < L / 2 - 1.5 && [-9, 0, 9].every((x) => Math.hypot(p.x - x, p.z) > 1.2)).slice(0, 15);
    return {
      movers: trains.map((tr) => tr.g),
      id: 'subway', name: 'Last Stop', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true, climbOut: true,
      spawns, edgeDist,
      outMsg: (v, by, how) => how === 'tunnel' ? (by ? `${by} sent ${v} down the tunnel!` : `${v} got knocked into the tunnel!`) : (by ? `${by} sent ${v} flying!` : `${v} fell off!`),
      update(dt, t, fighters, fx) {
        for (const tr of trains) {
          tr.timer -= dt;
          if (tr.state === 'idle' && tr.timer <= 0) {
            tr.state = 'warn'; tr.timer = 2.2;
            fx.announce(`🚇 Train coming on the ${tr.name} track!`); fx.sound('horn');
          } else if (tr.state === 'warn' && tr.timer <= 0) {
            tr.state = 'run';
            tr.speed = Math.min(45, 20 + tr.passes * 3); // each train is faster than the last
            tr.x = -tr.dir * (L / 2 + TRAIN / 2 + 25);
          }
          tr.lamp.emissiveIntensity = tr.state === 'warn' ? (Math.sin(t * 18) > 0 ? 2 : 0) : tr.state === 'run' ? 1.2 : 0;
          if (tr.state === 'run') {
            tr.x += tr.dir * tr.speed * dt;
            // Anyone on this track the train reaches gets knocked out and thrown (once per train). Being hit
            // isn't out by itself: you're only out if you get thrown out of bounds (into a tunnel).
            for (const f of fighters) {
              if (!f.alive || f.removed || tr.hit.has(f.id)) continue;
              const p = f.pos();
              if (Math.abs(p.z - tr.z) < trackW / 2 + 0.1 && Math.abs(p.x - tr.x) < TRAIN / 2 + 0.3 && p.y < trackY + 3) {
                tr.hit.add(f.id);
                fx.burst(p.clone(), 0xffffff, 16); fx.shake(0.5); fx.sound('crush');
                if (!f.isKO()) f.knockOut(3); // already knocked out? the train just throws you (your knockout timer keeps going)
                const towardPlatform = -Math.sign(tr.z);
                f.applyImpulseAll(new THREE.Vector3(tr.dir * tr.speed * 0.3, 8, towardPlatform * 7));
                fx.feed(`🚇 ${f.name} got hit by a train!`);
              }
            }
            if (Math.abs(tr.x) > L / 2 + TRAIN / 2 + 30) { tr.state = 'idle'; tr.hit.clear(); tr.passes++; tr.timer = Math.max(2.5, 8 - tr.passes * 0.5); tr.x = -200; }
          }
          tr.rb.setNextKinematicTranslation({ x: tr.x, y: 0, z: tr.z });
          tr.g.position.x = tr.x;
          if (tr.state === 'run' && Math.abs(tr.x) < L / 2 + 6) fx.shake(0.04);
        }
        // Out of bounds: past the end of the station, into a tunnel.
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          if (Math.abs(f.pos().x) > L / 2 + 1) { fx.burst(f.pos(), 0xffffff, 10); fx.eliminate(f, 'tunnel'); }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < trackY - 0.5 || Math.abs(tp.x) > L / 2 + 3) { pr.rb.setTranslation({ x: tp.x > 0 ? 10 : -10, y: 2, z: 0 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 11. Lava Island (volcano, lava waves) ----------------

const volcano: ArenaDef = {
  id: 'volcano', name: 'Lava Island', hazard: 'Lava waves flood the low ground: climb higher! Big waves reach the second step.',
  sky: [0x2a1418, 0x8a3a2a, 0x4a2420],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 11, RING1_R = 7.6, RING2_R = 5.4, TOP_R = 3.3; // four tiers, each ~0.7 m higher
    const rock = patternTexture('#5a4a44', '#4d3f3a', 10, 0.03, 'tiles');
    const rockMat = (rep: number) => { const t = rock.clone(); t.needsUpdate = true; t.repeat.set(rep, rep); return toyMaterial(0xffffff, { map: t, roughness: 0.95, clearcoat: 0 }); };
    // Four tiers: the low ground (floods in every wave), two raised rings, and the high top (always safe).
    const base = b.cylinder(0, -0.6, 0, R, 1.2, rockMat(5), 56); withOutline(base, 0.05);
    const ring1 = b.cylinder(0, 0.35, 0, RING1_R, 0.7, rockMat(3.5), 48); withOutline(ring1, 0.04);
    const ring2 = b.cylinder(0, 0.7, 0, RING2_R, 1.4, rockMat(2.5), 40); withOutline(ring2, 0.04);
    const top = b.cylinder(0, 1.05, 0, TOP_R, 2.1, rockMat(1.8), 32); withOutline(top, 0.04);
    const under = new THREE.Mesh(new THREE.ConeGeometry(R + 0.3, 8, 56, 1, true), toyMaterial(0x3a2e2a, { clearcoat: 0 }));
    under.rotation.x = Math.PI; under.position.y = -5; b.add(under);
    // Glowing cracks on the rock.
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2, r = 8.3 + (i % 3) * 0.9;
      const crack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.08), crackMat);
      crack.position.set(Math.cos(a) * r, 0.012, Math.sin(a) * r); crack.rotation.y = -a + 0.6; b.add(crack);
    }
    // Rocks to hide behind and a couple of loose volcanic boulders.
    const boulder = (x: number, z: number, r: number, y = 0) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), toyMaterial(0x4a3d38, { roughness: 1, clearcoat: 0 }));
      m.position.set(x, y + r * 0.6, z); m.castShadow = true; m.receiveShadow = true; withOutline(m, 0.03); b.add(m);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.ball(r * 0.9).setTranslation(x, y + r * 0.6, z).setCollisionGroups(worldGroups()), physics.ground));
    };
    boulder(-8.6, 3, 0.8); boulder(8.2, -4.5, 0.7); boulder(2, 9.2, 0.6); boulder(-1.2, -1.6, 0.5, 2.1); boulder(4.5, 4.4, 0.5, 0.7);
    b.reskin(b.ball(-6.5, 0.6, -5.5), PM.rock(0.42, 0x3a3030, 2)); b.reskin(b.ball(6.5, 0.6, 5.5), PM.rock(0.42, 0x3a3030, 3)); b.crate(1.5, 2.6, 1); b.barrel(-4.5, 0.6, 7.5, 0xe0533b);
    // The lava sea, with rolling waves.
    const lavaGeo = new THREE.PlaneGeometry(200, 200, 70, 70); lavaGeo.rotateX(-Math.PI / 2);
    const lava = new THREE.Mesh(lavaGeo, new THREE.MeshStandardMaterial({ color: 0xd8440e, emissive: 0xc02a00, emissiveIntensity: 0.55, roughness: 0.6 }));
    b.add(lava);
    const lavaPos = lavaGeo.attributes.position as THREE.BufferAttribute;
    const lavaBase = Float32Array.from(lavaPos.array as Float32Array);
    const crust = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x2a0a00, transparent: true, opacity: 0.35, depthWrite: false }));
    crust.rotation.x = -Math.PI / 2; b.add(crust);
    const glow = new THREE.PointLight(0xff6a2a, 8, 26, 1.6); glow.position.set(0, 1, 0); b.add(glow);
    // The volcano in the background, smoking and glowing.
    // A huge volcano looming behind, with glowing lava streams and smoke pouring out of the crater.
    // (Close enough to fill the background: the game camera looks down, so a far-away peak would be off the top of the screen.)
    const VX = 0, VZ = -38, VH = 34, VR = 23, VY = -8;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(7, VR, VH, 40, 1, true), toyMaterial(0x3a2a26, { clearcoat: 0 }));
    cone.position.set(VX, VY + VH / 2, VZ); b.add(cone);
    const craterY = VY + VH;
    const crater = new THREE.Mesh(new THREE.CircleGeometry(6.8, 32), new THREE.MeshBasicMaterial({ color: 0xff7a1a, fog: false }));
    crater.rotation.x = -Math.PI / 2; crater.position.set(VX, craterY - 0.5, VZ); b.add(crater);
    const slope = Math.atan2(VR - 7, VH);
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      const stream = new THREE.Mesh(new THREE.BoxGeometry(2.2, Math.hypot(VH, VR - 7) * 0.95, 0.6), new THREE.MeshBasicMaterial({ color: 0xff6a10, fog: false }));
      const rMid = (7 + VR) / 2 + 0.4;
      stream.position.set(VX + Math.sin(a) * rMid, VY + VH / 2, VZ + Math.cos(a) * rMid);
      stream.rotation.set(slope * Math.cos(a), 0, -slope * Math.sin(a)); b.add(stream);
    }
    const smokeMat = new THREE.MeshStandardMaterial({ color: 0x5a5250, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false });
    const smoke = Array.from({ length: 12 }, (_, i) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + Math.random() * 3, 12, 10), smokeMat);
      puff.userData.off = i / 12; b.add(puff); return puff;
    });
    // Lava waves: calm, then a rumble, then the lava surges up over the low ground. Every third wave is a big one.
    const CYCLE = 14;
    const lavaLevel = (t: number) => {
      const c = t % CYCLE, n = Math.floor(t / CYCLE);
      const peak = n % 3 === 2 ? 1.05 : 0.35; // big waves flood the first raised ring too
      const calm = -1.0;
      if (c < 9) return calm;
      if (c < 11) return calm + Math.sin((c - 9) * 6) * 0.06; // bubbling warning
      if (c < 11.6) return calm + (peak - calm) * ((c - 11) / 0.6);
      if (c < 13.2) return peak;
      return peak + (calm - peak) * ((c - 13.2) / 0.8);
    };
    const waveInfo = (t: number) => ({ c: t % CYCLE, big: Math.floor(t / CYCLE) % 3 === 2 });
    let level = -1, warned = -1, emberT = 0, lastT = 0;
    const edgeDist = (p: THREE.Vector3) => {
      const d = Math.hypot(p.x, p.z);
      // When a wave is on its way, the low ground counts as dangerous (bots head uphill).
      const { c, big } = waveInfo(lastT);
      if (c > 8.5 && c < 13.5) return (big ? RING2_R : RING1_R) - 0.4 - d;
      return R - d;
    };
    const spawns = [...ringSpawns(8, 9.3), ...ringSpawns(7, 6.5).map((p) => p.setY(0.8))].slice(0, 15);
    return {
      id: 'volcano', name: 'Lava Island', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns, edgeDist,
      outMsg: (v, by) => (by ? `${by} tossed ${v} into the lava!` : `${v} got toasted by lava!`),
      update(dt, t, fighters, fx) {
        lastT = t;
        level = lavaLevel(t);
        const { c, big } = waveInfo(t);
        const n = Math.floor(t / CYCLE);
        if (c > 9 && warned !== n) { warned = n; fx.announce(big ? '🌋 BIG lava wave incoming! Get to the top!' : '🌋 Lava wave incoming! Get off the low ground!'); fx.sound('horn'); }
        if (c > 9 && c < 11.6) fx.shake(0.05);
        // Rolling waves on the surface, bigger while it surges.
        const surge = c > 11 && c < 13.5 ? 0.25 : 0.1;
        for (let i = 0; i < lavaPos.count; i++) {
          const x = lavaBase[i * 3], z = lavaBase[i * 3 + 2];
          lavaPos.setY(i, Math.sin(x * 0.3 + t * 1.6) * surge + Math.cos(z * 0.35 + t * 1.2) * surge * 0.8);
        }
        lavaPos.needsUpdate = true;
        lavaGeo.computeVertexNormals();
        lava.position.y = level; crust.position.y = level + 0.02;
        (crust.material as THREE.MeshBasicMaterial).opacity = c < 9 ? 0.35 : 0.1;
        glow.position.y = level + 1.5; glow.intensity = 8 + (level + 1) * 8 + Math.sin(t * 5) * 1.5;
        // Embers.
        emberT -= dt;
        if (emberT <= 0) { emberT = 0.2; const a = Math.random() * Math.PI * 2, r = R + 1 + Math.random() * 6; fx.burst(new THREE.Vector3(Math.cos(a) * r, level + 0.2, Math.sin(a) * r), 0xffa040, 2); }
        smoke.forEach((pf) => {
          const k = (t * 0.04 + pf.userData.off) % 1;
          pf.position.set(VX + Math.sin(pf.userData.off * 20) * 4 + k * 12, craterY + 3 + k * 35, VZ + Math.cos(pf.userData.off * 13) * 3);
          pf.scale.setScalar(0.6 + k * 1.6);
        });
        // Feet in the lava = out.
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (p.y - 0.85 * f.s < level) {
            fx.burst(p.clone(), 0xff7a1a, 22);
            fx.eliminate(f, 'lava');
          }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < level) { pr.rb.setTranslation({ x: (Math.random() - 0.5) * 3, y: 3.5, z: (Math.random() - 0.5) * 3 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 12. The Big Ring (boxing: knocked out of the ring = 3 seconds to get back in) ----------------

const ring: ArenaDef = {
  id: 'ring', name: 'The Big Ring', hazard: 'Out of the ring? 3 seconds to get back in!',
  sky: [0x14121c, 0x2a2438, 0x1e1a28],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 26, D = 18, RS = 10, RH = 0.6; // room size, ring size, ring height
    const ringRect: Rect = { x: 0, z: 0, w: RS, d: RS };
    // Arena floor and room.
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0x2b2a33, { roughness: 0.9, clearcoat: 0 }), { square: true });
    room(b, W, D, toyMaterial(0x3a3448, { roughness: 0.9, clearcoat: 0 }), toyMaterial(0xd6372e));
    // The ring: a raised canvas with a logo, corner posts and ropes (the ropes are just for show).
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const g2 = canvas.getContext('2d')!;
    g2.fillStyle = '#cfc8b8'; g2.fillRect(0, 0, 256, 256);
    g2.fillStyle = '#d6372e'; g2.beginPath(); g2.arc(128, 128, 54, 0, Math.PI * 2); g2.fill();
    g2.fillStyle = '#ffd23f'; g2.font = 'bold 34px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('KO!', 128, 130);
    const canvasTex = new THREE.CanvasTexture(canvas); canvasTex.colorSpace = THREE.SRGBColorSpace;
    b.box(0, RH / 2, 0, RS, RH, RS, toyMaterial(0xffffff, { map: canvasTex, roughness: 0.8, clearcoat: 0 }), { square: true });
    const skirt = toyMaterial(0x1f3d7a, { roughness: 0.8, clearcoat: 0 });
    for (const [x, z, w, d] of [[0, RS / 2 + 0.02, RS, 0.04], [0, -RS / 2 - 0.02, RS, 0.04], [RS / 2 + 0.02, 0, 0.04, RS], [-RS / 2 - 0.02, 0, 0.04, RS]]) b.box(x, RH / 2, z, w, RH - 0.02, d, skirt, { collide: false, square: true });
    const postMat = [toyMaterial(0xd6372e), toyMaterial(0x3d8bff), toyMaterial(0xe9e4d8), toyMaterial(0xe9e4d8)];
    const corners = [[-1, -1], [1, 1], [1, -1], [-1, 1]];
    corners.forEach(([sx, sz], i) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 12), postMat[i]);
      post.position.set(sx * RS / 2, RH + 0.75, sz * RS / 2); post.castShadow = true; withOutline(post, 0.025); b.add(post);
      const pad = new THREE.Mesh(new RoundedBoxGeometry(0.4, 1.1, 0.4, 2, 0.08), postMat[i]);
      pad.position.set(sx * (RS / 2 - 0.15), RH + 0.75, sz * (RS / 2 - 0.15)); b.add(pad);
    });
    const ropeMat = toyMaterial(0xf2f2f2, { roughness: 0.5 });
    for (const h of [0.55, 0.95, 1.35]) {
      for (const [x, z, len, rotY] of [[0, RS / 2, RS, 0], [0, -RS / 2, RS, 0], [RS / 2, 0, RS, Math.PI / 2], [-RS / 2, 0, RS, Math.PI / 2]] as [number, number, number, number][]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 8), ropeMat);
        rope.rotation.z = Math.PI / 2; rope.rotation.y = rotY; rope.position.set(x, RH + h, z); b.add(rope);
      }
    }
    // Crowd stands all round (rows of little fans).
    const fanCols = [0xff5d73, 0x4dabf7, 0xffd23f, 0x7bd389, 0xc77dff, 0xff9f43, 0xf8f9fa];
    const fans: THREE.Mesh[] = [];
    for (let row = 0; row < 3; row++) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(W - 1, 0.6, 1), toyMaterial(0x4a4458));
      stand.position.set(0, 0.3 + row * 0.6, -D / 2 + 0.5 + row * 0.9 - 2.4 + 2.4); stand.position.z = -D / 2 + 0.6 + row * 0.95; stand.position.y = 0.3 + row * 0.6; b.add(stand);
      for (let i = 0; i < 22; i++) {
        const fan = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.25, 4, 8), toyMaterial(fanCols[(i * 3 + row) % fanCols.length]));
        fan.position.set(-W / 2 + 1.2 + i * ((W - 2.4) / 21), 0.95 + row * 0.6, stand.position.z); fan.userData.base = fan.position.y; b.add(fan); fans.push(fan);
      }
    }
    // Spotlights over the ring.
    for (const [x, z] of [[-3, -3], [3, 3], [3, -3], [-3, 3]]) { const l = new THREE.PointLight(0xfff2d8, 4, 14, 1.8); l.position.set(x, 5, z); b.add(l); }
    b.crate(-9, 0.5, 5); b.crate(9.5, 0.5, -1); b.barrel(-10, 0.6, -2, 0xd6372e); b.barrel(10, 0.6, 5.5, 0x3d8bff);
    const outT = new Map<number, number>();
    const inRing = (p: THREE.Vector3) => Math.abs(p.x) < RS / 2 && Math.abs(p.z) < RS / 2 && p.y > RH + 0.3;
    const spawns = ringSpawns(15, 3.2).map((p) => p.setY(RH + 0.1));
    let cheerT = 0;
    return {
      id: 'ring', name: 'The Big Ring', killY: -6, center: new THREE.Vector3(0, RH, 0), props: b.props, indoor: true, climbOut: true, floorY: RH,
      spawns,
      edgeDist: (p) => rectEdgeDist(p, [ringRect]),
      outMsg: (v, by) => (by ? `${by} knocked ${v} out of the ring!` : `${v} got counted out!`),
      update(dt, t, fighters, fx) {
        // The crowd bounces, more when someone's out of the ring.
        cheerT = Math.max(0, cheerT - dt);
        for (let i = 0; i < fans.length; i++) fans[i].position.y = fans[i].userData.base + Math.abs(Math.sin(t * (cheerT > 0 ? 10 : 3) + i)) * (cheerT > 0 ? 0.25 : 0.06);
        // Out of the ring: count 3, 2, 1, then you're out.
        for (const f of fighters) {
          if (!f.alive || f.removed) { f.setBadge(null); continue; }
          const p = f.pos();
          if (inRing(p)) {
            if (outT.has(f.id)) { outT.delete(f.id); f.setBadge(null); }
            continue;
          }
          const n = (outT.get(f.id) ?? 0) + dt;
          outT.set(f.id, n);
          cheerT = 1;
          const left = 3 - n;
          f.setBadge(left > 0 ? String(Math.ceil(left)) : null);
          if (left <= 0) { outT.delete(f.id); fx.burst(p.clone(), 0xffd23f, 14); fx.eliminate(f, 'ringout'); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 13. Moon Base (low gravity, meteor showers) ----------------

const moon: ArenaDef = {
  id: 'moon', name: 'Moon Base', hazard: 'Low gravity on a tiny round moon, and watch out for meteors!',
  sky: [0x02030a, 0x0a0c1c, 0x05060c],
  gravity: -5.5,
  build(physics, scene) {
    const b = new Builder(physics, scene);
    // A tiny round moon: a ball you fight on top of. The ground curves away and gets steeper toward the
    // sides, so anyone knocked too far out slides and tumbles off into space.
    const SR = 16;         // the moon's radius
    const EDGE = 10;       // past about here (38° slope) the ground is too steep to count as safe
    const surfY = (x: number, z: number) => Math.sqrt(Math.max(0, SR * SR - x * x - z * z)) - SR;
    const normalAt = (x: number, z: number) => new THREE.Vector3(x, surfY(x, z) + SR, z).normalize();
    const onSurface = (o: THREE.Object3D, x: number, z: number, lift = 0) => {
      const n = normalAt(x, z);
      o.position.set(x, surfY(x, z), z).addScaledVector(n, lift);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    };
    const dust = patternTexture('#a9abb2', '#9c9ea6', 10, 0.04, 'checker'); dust.repeat.set(10, 5);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(SR, 96, 64), toyMaterial(0xffffff, { map: dust, roughness: 1, clearcoat: 0 }));
    // (turned on its side so the texture's pinched pole isn't at the top, where everyone fights)
    ball.position.y = -SR; ball.rotation.z = Math.PI / 2; ball.castShadow = true; ball.receiveShadow = true; withOutline(ball, 0.06); b.add(ball);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.ball(SR).setTranslation(0, -SR, 0).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground));
    // Craters: darker dips with a ring of little bumps, lying on the curve.
    const rimMat = toyMaterial(0x8e9098, { roughness: 1, clearcoat: 0 });
    const dipMat = new THREE.MeshStandardMaterial({ color: 0x80828a, roughness: 1 });
    for (const [cx, cz, cr] of [[-6, -4, 2.2], [5.5, 5, 1.8], [7, -6, 1.4], [-4, 7, 1.5], [10, 3, 2], [-11, -2, 2.4], [2, 11, 1.8], [-3, -11, 2]] as [number, number, number][]) {
      const dip = new THREE.Mesh(new THREE.CircleGeometry(cr, 24), dipMat);
      const g = new THREE.Group(); onSurface(g, cx, cz, 0.02); dip.rotation.x = -Math.PI / 2; g.add(dip); b.add(g);
      const n = Math.round(cr * 7);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, bx = cx + Math.cos(a) * cr, bz = cz + Math.sin(a) * cr;
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), rimMat);
        onSurface(bump, bx, bz, 0.03); bump.scale.set(1, 0.55, 1); bump.receiveShadow = true; b.add(bump);
      }
    }
    // A lunar lander to climb on, and a flag (sitting on the curve).
    const gold = toyMaterial(0xffc93c, { metalness: 0.6, roughness: 0.3 });
    const silver = toyMaterial(0xd8dce4, { metalness: 0.6, roughness: 0.3 });
    const ly = surfY(1, -2.5);
    const lander = b.box(1, ly + 1.6, -2.5, 2.2, 1.2, 2.2, gold, { outline: true });
    lander.rotation.y = 0.4;
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.6, 1, 1.6, 3, 0.15), silver); cabin.position.set(1, ly + 2.7, -2.5); cabin.rotation.y = 0.4; cabin.castShadow = true; withOutline(cabin, 0.03); b.add(cabin);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.8, 0.5, 0.8).setTranslation(1, ly + 2.7, -2.5).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4)).setCollisionGroups(worldGroups()), physics.ground));
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), silver);
      const ox = 1 + lx * 1.25, oz = -2.5 + lz * 1.25;
      leg.position.set(ox, surfY(ox, oz) + 0.6, oz); leg.rotation.set(lz * 0.35, 0, -lx * 0.35); b.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.08, 12), silver); foot.position.set(ox + lx * 0.2, surfY(ox + lx * 0.2, oz + lz * 0.2) + 0.04, oz + lz * 0.2); b.add(foot);
    }
    const fy = surfY(-3, 2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), silver); pole.position.set(-3, fy + 1.3, 2); b.add(pole);
    const flagMat = toyMaterial(0xff5d73, { side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), flagMat); flag.position.set(-2.4, fy + 2.2, 2); b.add(flag);
    // Moon rocks and a crate (they fly a long way in low gravity, and roll off the curve).
    b.reskin(b.ball(4, surfY(4, -0.5) + 0.6, -0.5), PM.rock(0.42, 0x8a8c94, 4)); b.reskin(b.ball(-5.5, surfY(-5.5, 1) + 0.6, 1), PM.rock(0.42, 0x8a8c94, 5)); b.crate(-1, surfY(-1, 5) + 0.5, 5); b.crate(6, surfY(6, 1.5) + 0.5, 1.5, 0.6);
    const R = EDGE;
    // Space: stars and the Earth.
    const starGeo = new THREE.BufferGeometry();
    const pts = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize().multiplyScalar(250);
      pts.set([v.x, v.y, v.z], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    b.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false })));
    const earth = new THREE.Mesh(new THREE.SphereGeometry(18, 40, 24), new THREE.MeshStandardMaterial({ color: 0x2f7fe0, emissive: 0x0a2a60, roughness: 0.6, fog: false }));
    earth.position.set(60, 40, -160); b.add(earth);
    for (let i = 0; i < 6; i++) {
      const land = new THREE.Mesh(new THREE.SphereGeometry(18.2, 20, 12, i, 0.7, 0.6 + i * 0.25, 0.5), new THREE.MeshStandardMaterial({ color: 0x3fae5a, emissive: 0x0a3010, fog: false }));
      land.position.copy(earth.position); b.add(land);
    }
    // Meteors: a red target shows where one will land, then it crashes down.
    const meteors = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), toyMaterial(0x5a3a2a, { emissive: 0xff5010, emissiveIntensity: 0.6 }));
      m.position.set(0, -50, 0); b.add(m);
      const target = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 28), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0, depthWrite: false }));
      target.rotation.x = -Math.PI / 2; b.add(target);
      return { m, target, at: new THREE.Vector3(), t: -1 };
    });
    let nextShower = 8, warned = false;
    return {
      movers: meteors.map((x) => x.m),
      id: 'moon', name: 'Moon Base', killY: -10, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5.5).map((p) => p.setY(surfY(p.x, p.z) + 0.1)),
      edgeDist: (p) => EDGE - Math.hypot(p.x, p.z),
      outMsg: (v, by, how) => how === 'meteor' ? `${v} got flattened by a meteor!` : (by ? `${by} launched ${v} into space!` : `${v} floated off into space!`),
      update(dt, t, fighters, fx) {
        flag.rotation.y = Math.sin(t * 1.5) * 0.15;
        earth.rotation.y += dt * 0.02;
        // A meteor shower every ~12 s: three meteors, one after another.
        if (t > nextShower - 1.5 && !warned && fighters.length) { warned = true; fx.announce('☄️ Meteor shower!'); }
        if (t > nextShower) {
          nextShower = t + 12; warned = false;
          meteors.forEach((me, i) => {
            const alive = fighters.filter((f) => f.alive && !f.removed);
            const near = alive.length && Math.random() < 0.7 ? alive[Math.floor(Math.random() * alive.length)].pos() : null;
            const a = Math.random() * Math.PI * 2, r = Math.random() * (R - 2);
            me.at.set(near ? near.x + (Math.random() - 0.5) * 2 : Math.cos(a) * r, 0, near ? near.z + (Math.random() - 0.5) * 2 : Math.sin(a) * r);
            me.t = -i * 0.8; // stagger
          });
        }
        for (const me of meteors) {
          if (me.t > 1.6 || me.t === -1) continue;
          me.t += dt;
          const mat = me.target.material as THREE.MeshBasicMaterial;
          onSurface(me.target, me.at.x, me.at.z, 0.04); me.target.rotateX(-Math.PI / 2);
          if (me.t < 0) { mat.opacity = 0; continue; }
          mat.opacity = me.t < 1.2 ? 0.4 + 0.4 * Math.sin(me.t * 18) : 0;
          const k = Math.min(1, me.t / 1.2);
          me.m.position.set(me.at.x + (1 - k) * 12, 22 * (1 - k) + surfY(me.at.x, me.at.z) + 0.4, me.at.z - (1 - k) * 6);
          me.m.rotation.x += dt * 6;
          if (me.t >= 1.2 && me.t - dt < 1.2) {
            fx.shake(0.6); fx.sound('crush');
            const gy = surfY(me.at.x, me.at.z);
            fx.burst(me.at.clone().setY(gy + 0.4), 0xffa040, 18); fx.burst(me.at.clone().setY(gy + 0.3), 0xbfc2c8, 10);
            for (const f of fighters) {
              if (!f.alive || f.removed) continue;
              const p = f.pos();
              const d = Math.hypot(p.x - me.at.x, p.z - me.at.z);
              if (d < 1.4) { f.knockOut(3); f.applyImpulseAll(new THREE.Vector3(p.x - me.at.x, 2.5, p.z - me.at.z).normalize().multiplyScalar(5)); }
              else if (d < 3) f.applyImpulseAll(new THREE.Vector3(p.x - me.at.x, 1.2, p.z - me.at.z).normalize().multiplyScalar(2.5));
            }
          }
          if (me.t >= 1.6) { me.m.position.set(0, -50, 0); mat.opacity = 0; }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 14. Vine Swing (jungle: a platform hanging from a tree by vines that snap) ----------------

const jungle: ArenaDef = {
  id: 'jungle', name: 'Vine Swing', hazard: 'Vines snap (punch them!), the platform tilts, and if they all go it falls',
  sky: [0x3fa36a, 0xcff2c8, 0x9fd8a8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const S = 15, BRANCH_Y = 12; // a 15 × 15 m platform (made bigger at the user's request)
    // The platform: one kinematic body we tilt and drop as vines snap.
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
    rb.userData = { kind: 'world' } satisfies BodyTag;
    b.bodies.push(rb);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(S / 2, 0.25, S / 2).setTranslation(0, -0.25, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
    const plat = new THREE.Group(); b.add(plat);
    const planks = patternTexture('#a0703f', '#8e6234', 10, 0.03, 'planks'); planks.repeat.set(2.5, 2.5);
    const deck = new THREE.Mesh(new RoundedBoxGeometry(S, 0.5, S, 3, 0.1), toyMaterial(0xffffff, { map: planks, roughness: 0.85, clearcoat: 0 }));
    deck.position.y = -0.25; deck.castShadow = true; deck.receiveShadow = true; withOutline(deck, 0.04); plat.add(deck);
    for (const [x, z] of [[-S / 2, 0], [S / 2, 0], [0, -S / 2], [0, S / 2]]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, S, 12), toyMaterial(0x6b4a2a));
      log.rotation.set(x ? Math.PI / 2 : 0, 0, x ? 0 : Math.PI / 2); log.position.set(x, -0.05, z); plat.add(log);
    }
    // A big tree behind, with a branch overhead the vines hang from.
    const bark = toyMaterial(0x6b4a2a, { roughness: 0.95, clearcoat: 0 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.2, 64, 16), bark); trunk.position.set(0, -10, -16); b.add(trunk);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.3, 22, 12), bark); branch.rotation.x = Math.PI / 2 - 0.08; branch.position.set(0, BRANCH_Y + 0.7, -5); b.add(branch);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, S + 4, 12), bark); cross.rotation.z = Math.PI / 2; cross.position.set(0, BRANCH_Y + 0.4, 0); b.add(cross);
    const leafMat = toyMaterial(0x3c9a4e, { clearcoat: 0 });
    for (let i = 0; i < 20; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(3.5 + Math.random() * 2.5, 14, 10), leafMat);
      leaf.position.set((Math.random() - 0.5) * 32, BRANCH_Y + 3 + Math.random() * 3, -13 + (Math.random() - 0.5) * 12); b.add(leaf);
    }
    // Jungle far below.
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 50;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(3 + Math.random() * 4, 12, 8), toyMaterial(i % 2 ? 0x2f7d3e : 0x4aa356, { clearcoat: 0 }));
      bush.position.set(Math.cos(a) * r, -28 - Math.random() * 6, Math.sin(a) * r); b.add(bush);
    }
    // Eight vines from the platform up to the branch: the corners and the middle of each side.
    const anchors = [[-S / 2 + 0.4, -S / 2 + 0.4], [S / 2 - 0.4, -S / 2 + 0.4], [-S / 2 + 0.4, S / 2 - 0.4], [S / 2 - 0.4, S / 2 - 0.4], [-S / 2 + 0.4, 0], [S / 2 - 0.4, 0], [0, -S / 2 + 0.4], [0, S / 2 - 0.4]];
    const vineGeo = new THREE.CylinderGeometry(0.09, 0.11, 1, 8);
    const vines = anchors.map(([ax, az]) => {
      const mat = toyMaterial(0x3f8f3a, { roughness: 0.7 });
      const mesh = new THREE.Mesh(vineGeo, mat); mesh.castShadow = true; b.add(mesh);
      const leaves: THREE.Mesh[] = [];
      for (let k = 0; k < 4; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), leafMat); lf.scale.set(1, 0.4, 1.6); mesh.add(lf); leaves.push(lf); lf.position.set(0.1, -0.35 + k * 0.22, 0); }
      return { local: new THREE.Vector3(ax, 0.05, az), top: new THREE.Vector3(ax * 1.05, BRANCH_Y, az * 0.6), hp: 100, rate: 0.5 + Math.random() * 0.7, mesh, mat, snapped: false, hitCd: 0 };
    });
    b.crate(-3, 0.5, 3); b.crate(3.5, 0.5, -3, 0.7); b.crate(5, 0.5, 4); b.ball(0, 0.6, 4.5, 0xffd23f); b.barrel(-4.5, 0.6, -4.5, 0x7cb342); b.barrel(4.5, 0.6, -0.5, 0xd6372e);
    let fallV = 0, fallY = 0, drew = false, tiltX = 0, tiltZ = 0;
    const q = new THREE.Quaternion();
    const tmp = new THREE.Vector3();
    const pose = () => { plat.position.set(0, fallY, 0); plat.quaternion.copy(q); };
    return {
      state: { vines },
      movers: [plat, ...vines.map((v) => v.mesh)],
      id: 'jungle', name: 'Vine Swing', killY: -9, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: S, d: S }]),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the platform!` : `${v} fell into the jungle!`),
      update(dt, t, fighters, fx) {
        const host = fighters.length > 0; // online players just mirror the host (the movers carry the pose)
        if (host) {
          // Vines wear out on their own (faster as the round goes on) and break when hit.
          for (const v of vines) {
            if (v.snapped) continue;
            v.hitCd -= dt;
            v.hp -= v.rate * (1 + fx.roundTime() / 60) * dt;
            const top = v.top, bot = v.local.clone().applyQuaternion(q).add(plat.position);
            if (v.hitCd <= 0) {
              for (const f of fighters) for (const sp of f.strikePoints()) {
                // Distance from the strike to the vine (a line from the platform up to the branch).
                const ab = top.clone().sub(bot), k = THREE.MathUtils.clamp(sp.clone().sub(bot).dot(ab) / ab.lengthSq(), 0, 1);
                if (sp.distanceTo(bot.clone().addScaledVector(ab, k)) < 0.45) { v.hp -= 18; v.hitCd = 0.25; fx.burst(sp, 0x6abf4b, 5); fx.sound('whoosh'); }
              }
            }
            if (v.hp <= 0) {
              v.snapped = true;
              fx.burst(v.top.clone().lerp(bot, 0.5), 0x6abf4b, 16); fx.shake(0.4); fx.sound('crush');
              const left = vines.filter((x) => !x.snapped).length;
              fx.announce(left ? `🌿 A vine snapped! ${left} left` : '🌿 The last vine snapped!');
            }
          }
          // Tilt toward the side that lost its vines, and sag a bit with each snap.
          const broken = vines.filter((v) => v.snapped);
          const n = broken.length;
          let tx = 0, tz = 0;
          for (const v of broken) { tx += v.local.x; tz += v.local.z; }
          const want = Math.min(0.5, n * 0.07);
          const len = Math.hypot(tx, tz) || 1;
          const wantX = n < vines.length ? (tz / len) * want : tiltX, wantZ = n < vines.length ? (-tx / len) * want : tiltZ;
          tiltX += (wantX - tiltX) * Math.min(1, dt * 1.5);
          tiltZ += (wantZ - tiltZ) * Math.min(1, dt * 1.5);
          q.setFromEuler(new THREE.Euler(tiltX + Math.sin(t * 0.8) * 0.01, 0, tiltZ + Math.cos(t * 0.6) * 0.01));
          if (n === vines.length) {
            // Every vine is gone: the platform falls with everyone on it. Nobody wins.
            fallV += 14 * dt; fallY -= fallV * dt;
            if (fallY < -4 && !drew) { drew = true; fx.draw(); }
          } else fallY += (-n * 0.15 - fallY) * Math.min(1, dt * 2);
          rb.setNextKinematicTranslation({ x: 0, y: fallY, z: 0 });
          rb.setNextKinematicRotation(q);
          pose();
        }
        // Draw the vines between the platform and the branch (weak ones turn brown and red and shake).
        for (const v of vines) {
          const bot = v.local.clone().applyQuaternion(plat.quaternion).add(plat.position);
          if (v.snapped && host) { v.mesh.position.set(0, -100, 0); continue; }
          const shake = v.hp < 30 ? Math.sin(t * 30) * 0.04 : 0;
          tmp.copy(v.top).sub(bot);
          v.mesh.scale.set(1, tmp.length(), 1);
          v.mesh.position.copy(bot).addScaledVector(tmp, 0.5); v.mesh.position.x += shake;
          v.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp.normalize());
          if (host) v.mat.color.set(new THREE.Color(0x3f8f3a).lerp(new THREE.Color(0x8a5a2a), 1 - v.hp / 100).lerp(new THREE.Color(0xd6372e), Math.max(0, (30 - v.hp) / 30) * 0.6));
          v.mesh.children.forEach((lf) => (lf.scale.y = 0.4 / Math.max(0.5, v.mesh.scale.y)));
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 15. Rush Hour (on top of two trucks speeding down a highway) ----------------

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const highway: ArenaDef = {
  id: 'highway', name: 'Rush Hour', hazard: 'Two trucks speeding down the highway. Lie flat when a road sign comes, and don\'t fall onto the road!',
  sky: [0x3d8de0, 0xd8ecff, 0xc4def5],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const SPEED = 30;                  // how fast the road goes by (only for show: the trucks really stay put)
    const TOP = 3, CAB_TOP = 2;        // trailer roof height, cab roof height (low enough to hide under a sign)
    const TL = 13, TW = 3, TX = -1;    // trailer length, width, center (relative to the truck)
    const CL = 2.6, CW = 2.8, CX = 7.2; // cab
    const SIGN_BOTTOM = 4.1;           // anyone standing on a trailer gets hit; lying flat or standing on a cab is safe

    // ----- road and roadside -----
    const roadTex = canvasTex(512, 256, (g) => {
      g.fillStyle = '#4a4d55'; g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? '#43464e' : '#52555d'; g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); }
      g.fillStyle = '#f2f2f2';
      for (const y of [44, 212]) g.fillRect(0, y, 512, 6);           // solid edge lines
      g.fillStyle = '#ffd23f'; g.fillRect(0, 125, 512, 6);             // center line
      g.fillStyle = '#f2f2f2';
      for (const y of [84, 168]) for (let x = 0; x < 512; x += 128) g.fillRect(x, y, 64, 5); // lane dashes
    });
    roadTex.wrapS = THREE.RepeatWrapping;
    const ROAD_LEN = 400, TILE = 16;
    roadTex.repeat.set(ROAD_LEN / TILE, 1);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_LEN, 16), toyMaterial(0xffffff, { map: roadTex, roughness: 0.9, clearcoat: 0 }));
    road.rotation.x = -Math.PI / 2; road.receiveShadow = true; b.add(road);
    const grassTex = patternTexture('#7cc35b', '#72b852', 16, 0.04);
    grassTex.repeat.set(ROAD_LEN / 8, 8);
    for (const sz of [-1, 1]) {
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_LEN, 70), toyMaterial(0xffffff, { map: grassTex, roughness: 1, clearcoat: 0 }));
      grass.rotation.x = -Math.PI / 2; grass.position.set(0, -0.02, sz * 43); grass.receiveShadow = true; b.add(grass);
    }
    // The ground stops falling fighters (they get swept away down the road; see update).
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 80).setTranslation(0, -0.5, 0).setFriction(0.2).setCollisionGroups(worldGroups()), physics.ground));
    // Guard rails along both sides.
    const railMat = toyMaterial(0xc9ced8, { metalness: 0.7, roughness: 0.3 });
    for (const sz of [-1, 1]) b.box(0, 0.55, sz * 8.3, ROAD_LEN, 0.3, 0.12, railMat, { collide: false, square: true });
    // Far-away hills and a city skyline (they don't move, like scenery far away).
    const hillMat = toyMaterial(0x5aa34a, { roughness: 1, clearcoat: 0 });
    for (let i = 0; i < 9; i++) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(18 + (i % 3) * 6, 20, 12), hillMat);
      h.scale.y = 0.45; h.position.set(-110 + i * 28, -2, -70 - (i % 2) * 12); b.add(h);
    }
    const winTex = windowTexture('#6f86b5'); winTex.repeat.set(2, 3);
    for (let i = 0; i < 10; i++) {
      const hgt = 14 + ((i * 37) % 17);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(7, hgt, 7), toyMaterial(0xffffff, { map: winTex, roughness: 0.6 }));
      bl.position.set(-60 + i * 13, hgt / 2 - 1, -95); b.add(bl);
    }

    // Things that rush past (positions come from the clock, so online players see the same).
    type Passer = { o: THREE.Object3D; base: number; speed: number; span: number };
    const passers: Passer[] = [];
    const pass = (o: THREE.Object3D, base: number, speed = SPEED, span = 240) => { b.add(o); passers.push({ o, base, speed, span }); };
    const poleMat = toyMaterial(0x8a919e, { metalness: 0.6, roughness: 0.35 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 0.4 });
    for (let i = 0; i < 8; i++) {   // street lights on the far side
      const g = new THREE.Group(); g.position.set(0, 0, -9.3);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 7, 10), poleMat); pole.position.y = 3.5; pole.castShadow = true; g.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2), poleMat); arm.position.set(0, 6.95, 1); g.add(arm);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.3), lampMat); lamp.position.set(0, 6.85, 1.9); g.add(lamp);
      pass(g, i * 30);
    }
    const trunkMat = toyMaterial(0x8a5a3b), leafMats = [toyMaterial(0x3fa34d), toyMaterial(0x2f8f45), toyMaterial(0x5bbf5a)];
    for (let i = 0; i < 14; i++) {  // trees on both sides
      const g = new THREE.Group(); const far = i % 2 === 0;
      g.position.set(0, 0, far ? -13 - (i % 3) * 2.5 : 12 + (i % 3) * 2);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.2, 8), trunkMat); tr.position.y = 1.1; tr.castShadow = true; g.add(tr);
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 + (i % 4) * 0.3, 1), leafMats[i % 3]); top.position.y = 3.2; top.castShadow = true; g.add(top);
      if (!far) g.scale.setScalar(0.7);
      pass(g, i * 17 + (far ? 0 : 8));
    }
    const bushMat = toyMaterial(0x4caf50);
    for (let i = 0; i < 12; i++) {  // low bushes on the near side (nothing tall between the camera and the trucks)
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), bushMat); bush.scale.y = 0.6; bush.position.set(0, 0.3, 9.5 + (i % 2));
      pass(bush, i * 20 + 5);
    }
    const bbTex = canvasTex(512, 192, (g) => {
      g.fillStyle = '#ff5d73'; g.fillRect(0, 0, 512, 192);
      g.fillStyle = '#fff'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.fillText('HOT DOGS', 256, 90);
      g.font = 'bold 40px sans-serif'; g.fillText('NEXT EXIT ➜', 256, 150);
    });
    for (let i = 0; i < 2; i++) {   // billboards on the far side
      const g = new THREE.Group(); g.position.set(0, 0, -16);
      for (const px of [-2, 2]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 0.25), poleMat); leg.position.set(px, 3, 0); g.add(leg); }
      const board = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 0.2), [poleMat, poleMat, poleMat, poleMat, toyMaterial(0xffffff, { map: bbTex, roughness: 0.6 }), poleMat]);
      board.position.y = 6.5; board.castShadow = true; g.add(board);
      pass(g, i * 120 + 40);
    }
    // Cars going the other way on their own road beyond the far rail.
    const carCols = [0x3d8bff, 0xffd23f, 0x7c4dff, 0xffffff, 0x2ec4b6];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(); g.position.set(0, 0, -11.3 - (i % 2) * 2.2);
      const bodyM = toyMaterial(carCols[i], { metalness: 0.3, roughness: 0.3 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.8, 1.7, 3, 0.2), bodyM); body.position.y = 0.7; body.castShadow = true; g.add(body);
      const roof = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.6, 1.5, 3, 0.2), toyMaterial(0x9fd8ff, { metalness: 0.2, roughness: 0.1 })); roof.position.set(-0.2, 1.3, 0); g.add(roof);
      withOutline(body, 0.03);
      for (const wx of [-1.1, 1.1]) for (const wz of [-0.85, 0.85]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 14), toyMaterial(0x222222)); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.33, wz); g.add(w); }
      g.rotation.y = Math.PI;
      pass(g, i * 70, -2 * SPEED - 14 * (i % 3), 360);
    }
    const farRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_LEN, 6), toyMaterial(0x4a4d55, { roughness: 0.9, clearcoat: 0 }));
    farRoad.rotation.x = -Math.PI / 2; farRoad.position.set(0, 0.01, -12.4); farRoad.receiveShadow = true; b.add(farRoad);

    // ----- the trucks -----
    const wheelMat = toyMaterial(0x1f1f24, { roughness: 0.8, clearcoat: 0 }), hubMat = toyMaterial(0xd0d4dc, { metalness: 0.7, roughness: 0.3 });
    const chromeMat = toyMaterial(0xdfe3ea, { metalness: 0.9, roughness: 0.2 });
    const glassMat = toyMaterial(0x9fd8ff, { metalness: 0.2, roughness: 0.08, emissive: 0x1a3550, emissiveIntensity: 0.3 });
    const makeTruck = (color: number, cabColor: number, label: string, labelBg: string, z: number) => {
      const g = new THREE.Group(); g.position.set(0, 0, z); b.add(g);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, z));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      b.bodies.push(rb);
      const col = (hx: number, hy: number, hz: number, x: number, y: number, zz = 0) =>
        physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, zz).setFriction(1).setCollisionGroups(worldGroups()), rb);
      // Trailer: a big box with the company name on both sides.
      const sideTex = canvasTex(1024, 160, (c) => {
        c.fillStyle = labelBg; c.fillRect(0, 0, 1024, 160);
        c.fillStyle = '#ffffff'; c.fillRect(0, 128, 1024, 14);
        c.font = 'bold 92px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 512, 66);
      });
      const tMat = toyMaterial(color, { roughness: 0.45 });
      const sideMat = toyMaterial(0xffffff, { map: sideTex, roughness: 0.45 });
      const trailer = new THREE.Mesh(new THREE.BoxGeometry(TL, 2, TW), [tMat, tMat, tMat, tMat, sideMat, sideMat]);
      trailer.position.set(TX, TOP - 1, 0); trailer.castShadow = true; trailer.receiveShadow = true; withOutline(trailer, 0.04); g.add(trailer);
      const roofTex = patternTexture('#e8ebf0', '#d5d9e0', 13, 0.02, 'planks'); roofTex.repeat.set(1, 1);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(TL - 0.1, 0.06, TW - 0.1), toyMaterial(0xffffff, { map: roofTex, roughness: 0.7, clearcoat: 0.1 }));
      roof.position.set(TX, TOP + 0.03, 0); roof.receiveShadow = true; g.add(roof);
      col(TL / 2, 1, TW / 2, TX, TOP - 1);
      // A vent box on the roof (cover from a punch, not from a sign).
      const vent = new THREE.Mesh(new RoundedBoxGeometry(1, 0.45, 1, 2, 0.08), chromeMat); vent.position.set(TX - 3.5, TOP + 0.22, 0); vent.castShadow = true; g.add(vent);
      col(0.5, 0.22, 0.5, TX - 3.5, TOP + 0.22);
      // Chassis and wheels.
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(TL + CL + 0.4, 0.35, TW - 0.6), toyMaterial(0x2b2d33)); chassis.position.set(TX + CL / 2 + 0.2, 0.85, 0); g.add(chassis);
      const wheels: THREE.Mesh[] = [];
      for (const wx of [TX - TL / 2 + 1.2, TX - TL / 2 + 2.4, TX + TL / 2 - 1.5, CX + 0.4]) for (const wz of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 20), wheelMat); w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.5, wz * (TW / 2 - 0.25)); w.castShadow = true;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 6), hubMat); w.add(hub);
        g.add(w); wheels.push(w);
      }
      // Cab: roof at CAB_TOP, windshield, grille, lights, exhaust stacks.
      const cabMat = toyMaterial(cabColor, { metalness: 0.25, roughness: 0.3 });
      const cab = new THREE.Mesh(new RoundedBoxGeometry(CL, CAB_TOP - 0.6, CW, 3, 0.18), cabMat);
      cab.position.set(CX, (CAB_TOP + 0.6) / 2, 0); cab.castShadow = true; withOutline(cab, 0.04); g.add(cab);
      col(CL / 2, (CAB_TOP - 0.6) / 2, CW / 2, CX, (CAB_TOP + 0.6) / 2);
      const wind = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, CW - 0.4), glassMat); wind.position.set(CX + CL / 2 + 0.01, CAB_TOP - 0.45, 0); g.add(wind);
      for (const sz of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.05), glassMat); sw.position.set(CX + 0.5, CAB_TOP - 0.45, sz * (CW / 2 + 0.01)); g.add(sw); }
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, CW - 0.6), chromeMat); grille.position.set(CX + CL / 2 + 0.02, 0.95, 0); g.add(grille);
      for (const sz of [-1, 1]) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffdd })); hl.position.set(CX + CL / 2 + 0.03, 0.95, sz * (CW / 2 - 0.2)); g.add(hl);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 10), chromeMat); stack.position.set(CX - CL / 2 + 0.1, CAB_TOP + 0.4, sz * (CW / 2 - 0.05)); g.add(stack);
      }
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.25, CW + 0.1, 2, 0.06), chromeMat); bumper.position.set(CX + CL / 2 + 0.1, 0.55, 0); g.add(bumper);
      return { g, rb, z, wheels, x: 0, cz: z };
    };
    const trucks = [
      makeTruck(0xff6b6b, 0xd63a3a, 'SNACK EXPRESS', '#d63a3a', -2.3),
      makeTruck(0x5ac8fa, 0x2e86de, 'BOUNCY MOVERS', '#2e86de', 2.3),
    ];
    const truckAt = (i: number, t: number) => {
      const sway = 0.35 * Math.sin(t * 0.55);
      return { x: (i ? -1 : 1) * 1.1 * Math.sin(t * 0.21), z: (i ? 1 : -1) * (2.3 + sway), y: 0.025 * Math.sin(t * 9 + i * 2) };
    };

    // ----- the overhead sign (one gantry that comes by again and again) -----
    const gantry = new THREE.Group(); gantry.position.set(-300, 0, 0); b.add(gantry);
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 6, 12), poleMat); post.position.set(0, 3, sz * 8.6); post.castShadow = true; gantry.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 17.6), poleMat); beam.position.set(0, 5.9, 0); beam.castShadow = true; gantry.add(beam);
    const signTex = canvasTex(1024, 128, (c) => {
      c.fillStyle = '#1f7a3a'; c.fillRect(0, 0, 1024, 128);
      c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(10, 10, 1004, 108);
      c.fillStyle = '#fff'; c.font = 'bold 76px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('PARTY TOWN  ➜  EXIT 8', 512, 68);
    });
    const signFace = toyMaterial(0xffffff, { map: signTex, roughness: 0.5 }), signEdge = toyMaterial(0x1f7a3a);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.5, 12), [signFace, signFace, signEdge, signEdge, signEdge, signEdge]);
    panel.position.set(0, SIGN_BOTTOM + 0.75, 0); panel.castShadow = true; withOutline(panel, 0.04); gantry.add(panel);
    const sign = { state: 'wait' as 'wait' | 'warn' | 'run', timer: 6, x: -300, prevX: -300, passes: 0, id: 0, hit: new Set<number>() };
    const SIGN_SPEED = 34, SIGN_START = 70;

    // ----- loose props on the trailers -----
    b.crate(-4.5, TOP + 0.5, -2.3); b.crate(2.5, TOP + 0.5, 2.3); b.barrel(1.5, TOP + 0.6, -2.3, 0xe0533b); b.barrel(-3.5, TOP + 0.6, 2.3, 0xffd23f);
    const propHome = b.props.map((p) => { const t = p.rb.translation(); return { x: t.x, z: t.z > 0 ? 1 : 0 }; });

    const rects = () => trucks.flatMap((tk) => [
      { x: tk.x + TX, z: tk.cz, w: TL, d: TW },
      { x: tk.x + CX, z: tk.cz, w: CL, d: CW },
    ]);
    const edgeDist = (p: THREE.Vector3) => rectEdgeDist(p, rects());
    const spawns: THREE.Vector3[] = [];
    for (const [i, z] of [-2.3, 2.3].entries()) {
      for (const x of [-6, -3.2, -0.6, 2, 4.4]) spawns.push(new THREE.Vector3(x + TX + 1, TOP + 0.1, z + (i ? -0.4 : 0.4) * ((x * 7) % 2 > 1 ? 1 : -1)));
      spawns.push(new THREE.Vector3(CX, CAB_TOP + 0.1, z));
    }
    const onRoad = new Map<number, number>();
    const tmp = new THREE.Vector3();

    return {
      movers: [trucks[0].g, trucks[1].g, gantry],
      id: 'highway', name: 'Rush Hour', killY: -4, center: new THREE.Vector3(0, TOP, 0), props: b.props,
      cameraDir: new THREE.Vector3(-1, 0.45, 0).normalize(), // low, from behind the trucks: the road (and the signs) come at you (not lower: the sign gantry passes just under the camera)
      spawns, edgeDist,
      state: { trucks, sign },
      duckNow: (p) => sign.state === 'run' && p.y > TOP - 0.3 && sign.x - p.x > -0.4 && sign.x - p.x < SIGN_SPEED * 0.85 ? sign.id : 0,
      outMsg: (v, by, how) => how === 'sign' ? (by ? `${by} fed ${v} to a road sign!` : `${v} met a road sign!`)
        : (by ? `${by} threw ${v} onto the highway!` : `${v} fell onto the highway!`),
      update(dt, t, fighters, fx) {
        // Road and scenery rush by.
        roadTex.offset.x = (SPEED * t / TILE) % 1;
        grassTex.offset.x = (SPEED * t / 8) % 1;
        for (const ps of passers) {
          const span = ps.span;
          ps.o.position.x = ((((ps.base - ps.speed * t) % span) + span) % span) - span / 2;
        }
        // Trucks drift together and apart, and one creeps ahead of the other now and then.
        trucks.forEach((tk, i) => {
          const at = truckAt(i, t);
          tk.x = at.x; tk.cz = at.z;
          tk.rb.setNextKinematicTranslation({ x: at.x, y: at.y, z: at.z });
          tk.g.position.set(at.x, at.y, at.z);
          for (const w of tk.wheels) w.rotation.y = -(SPEED * t) / 0.5;
        });
        // The overhead sign.
        sign.timer -= dt;
        if (sign.state === 'wait' && sign.timer <= 0) {
          sign.state = 'warn'; sign.timer = 1.3;
          fx.announce('🪧 Low sign ahead: lie down!'); fx.sound('horn');
        } else if (sign.state === 'warn' && sign.timer <= 0) {
          sign.state = 'run'; sign.x = sign.prevX = SIGN_START; sign.id++; sign.hit.clear();
        }
        if (sign.state === 'run') {
          sign.prevX = sign.x;
          sign.x -= SIGN_SPEED * dt;
          const lo = sign.x - 0.4, hi = sign.prevX + 0.4;
          for (const f of fighters) {
            if (!f.alive || f.removed || sign.hit.has(f.id)) continue;
            const hp = f.headPos(), bp = f.pos();
            const tall = Math.max(hp.y + 0.2, bp.y + 0.25);
            const inX = (hp.x > lo && hp.x < hi) || (bp.x > lo && bp.x < hi);
            if (inX && tall > SIGN_BOTTOM && Math.abs(bp.z) < 6) {
              sign.hit.add(f.id);
              fx.burst(hp.clone(), 0xffffff, 14); fx.shake(0.5); fx.sound('crush');
              f.knockOut(2.5);
              f.applyImpulseAll(tmp.set(-11, 4, (Math.random() - 0.5) * 3));
              fx.feed(`🪧 ${f.name} got smacked by a sign!`);
            }
          }
          for (const pr of b.props) {
            const tp = pr.rb.translation();
            if (tp.x > lo && tp.x < hi && tp.y + 0.35 > SIGN_BOTTOM) pr.rb.applyImpulse({ x: -10 * pr.rb.mass(), y: 2 * pr.rb.mass(), z: 0 }, true);
          }
          if (sign.x < -60) { sign.state = 'wait'; sign.passes++; sign.timer = Math.max(4, 9 - sign.passes * 0.5); sign.x = -300; }
        }
        gantry.position.x = sign.x;
        // Fall onto the road and it sweeps you away.
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (p.y < 1.45 && Math.abs(p.z) < 40) {
            const tOn = (onRoad.get(f.id) ?? 0) + dt;
            onRoad.set(f.id, tOn);
            if (tOn < dt * 1.5) { fx.burst(p.clone(), 0x9a9aa0, 12); fx.shake(0.3); if (!f.isKO()) f.knockOut(2); }
            for (const part of f.parts) {
              const v = part.rb.linvel();
              part.rb.applyImpulse({ x: (-SPEED * 0.8 - v.x) * part.rb.mass() * 0.12, y: 0, z: 0 }, true);
            }
            if (tOn > 0.6) fx.eliminate(f, 'road');
          } else onRoad.delete(f.id);
        }
        // Props that fall off come back on top of a trailer.
        b.props.forEach((pr, i) => {
          const tp = pr.rb.translation();
          if (tp.y < 1.2 || Math.abs(tp.x) > 30) {
            const tk = trucks[propHome[i].z];
            pr.rb.setTranslation({ x: tk.x + TX + (Math.random() - 0.5) * 8, y: TOP + 2, z: tk.cz }, true);
            pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); pr.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
          }
        });
      },
      dispose: () => b.dispose(),
    };
  },
};


// ---------------- 16. Snow Spleef (break the floor under everyone else) ----------------

const spleef: ArenaDef = {
  id: 'spleef', name: 'Snow Spleef', hazard: 'Kick the snow blocks to break them: drop everyone through both floors!',
  sky: [0x7fb2e5, 0xe8f3ff, 0xd4e6f7],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const TILE = 1.5, TH = 0.5, GAPT = 0.04;
    const layers = [{ n: 9, y: 0 }, { n: 7, y: -5 }]; // top floor 13.5 m square, a smaller one 5 m below
    const snowTex = patternTexture('#f4f9ff', '#e6f0fb', 4, 0.05, 'checker');
    const snow = toyMaterial(0xffffff, { map: snowTex, roughness: 0.8, clearcoat: 0.15 });
    const crackTex = canvasTex(128, 128, (g) => {
      g.fillStyle = '#d9e8f7'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#7c98b8'; g.lineWidth = 4; g.lineCap = 'round';
      for (const [x0, y0] of [[64, 64], [60, 70]]) {
        for (let k = 0; k < 4; k++) {
          g.beginPath(); g.moveTo(x0, y0); let x = x0, y = y0; const a0 = k * 1.6 + 0.4;
          for (let s = 0; s < 4; s++) { x += Math.cos(a0 + (Math.random() - 0.5)) * 16; y += Math.sin(a0 + (Math.random() - 0.5)) * 16; g.lineTo(x, y); }
          g.stroke();
        }
      }
    });
    const cracked = toyMaterial(0xffffff, { map: crackTex, roughness: 0.85, clearcoat: 0.1 });
    // The top floor's blocks can turn see-through, so the camera shows the bottom floor once anyone is down there.
    const topSnow = snow.clone(), topCracked = cracked.clone();
    for (const m of [topSnow, topCracked]) m.transparent = true;
    let seeThrough = 0, bottomBusy = false;
    const geo = new RoundedBoxGeometry(TILE - GAPT, TH, TILE - GAPT, 3, 0.1);
    type Tile = { mesh: THREE.Mesh; col: RAPIER.Collider | null; x: number; y: number; z: number; layer: number; state: number; fallT: number; hitCd: number };
    const tiles: Tile[] = [];
    layers.forEach((L, li) => {
      for (let i = 0; i < L.n; i++) for (let j = 0; j < L.n; j++) {
        const x = (i - (L.n - 1) / 2) * TILE, z = (j - (L.n - 1) / 2) * TILE, y = L.y - TH / 2;
        const mesh = new THREE.Mesh(geo, li === 0 ? topSnow : snow); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; b.add(mesh);
        const col = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(TILE / 2, TH / 2, TILE / 2).setTranslation(x, y, z).setFriction(0.8).setCollisionGroups(worldGroups()), physics.ground);
        b.colliders.push(col);
        tiles.push({ mesh, col, x, y, z, layer: li, state: 0, fallT: 0, hitCd: 0 });
      }
    });
    // Frames round each floor (just for show) and icy pillars holding them up.
    const ice = toyMaterial(0x9fd3f5, { roughness: 0.25, metalness: 0.1, clearcoat: 0.8 });
    layers.forEach((L) => {
      const w = L.n * TILE;
      for (const s of [-1, 1]) {
        b.box(0, L.y - 0.35, s * (w / 2 + 0.2), w + 0.8, 0.3, 0.4, ice, { collide: false });
        b.box(s * (w / 2 + 0.2), L.y - 0.35, 0, 0.4, 0.3, w, ice, { collide: false });
      }
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 6, 12), ice); p.position.set(cx * (w / 2 + 0.2), L.y - 3.4, cz * (w / 2 + 0.2)); b.add(p);
      }
    });
    // Snowy peaks all around, far below and away.
    const rock = toyMaterial(0x8a96a8, { roughness: 1, clearcoat: 0 }), cap = toyMaterial(0xffffff, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2, r = 34 + (i % 3) * 8, h = 16 + (i % 4) * 6;
      const m = new THREE.Mesh(new THREE.ConeGeometry(9 + (i % 3) * 2, h, 7), rock); m.position.set(Math.cos(a) * r, -20 + h / 2, Math.sin(a) * r * 0.8 - 10); b.add(m);
      const c = new THREE.Mesh(new THREE.ConeGeometry((9 + (i % 3) * 2) * 0.38, h * 0.38, 7), cap); c.position.set(m.position.x, m.position.y + h * 0.31, m.position.z); b.add(c);
    }
    b.reskin(b.ball(-2, 0.6, 1.5), PM.rock(0.41, 0xf4f8ff, 6)); b.reskin(b.ball(3, 0.6, -2), PM.rock(0.41, 0xf4f8ff, 8)); // snowballs

    const setState = (t: Tile, s: number) => {
      if (t.state === s) return;
      t.state = s;
      if (s === 1) t.mesh.material = t.layer === 0 ? topCracked : cracked;
      if (s === 2) {
        t.fallT = 0.0001;
        if (t.col) { physics.world.removeCollider(t.col, true); t.col = null; }
      }
    };
    const hitTile = (t: Tile, fx: ArenaFx) => {
      if (t.state === 2 || t.hitCd > 0) return;
      t.hitCd = 0.25;
      fx.burst(new THREE.Vector3(t.x, t.y + TH / 2 + 0.1, t.z), 0xffffff, t.state === 0 ? 5 : 12);
      setState(t, t.state + 1);
      if (t.state === 2) fx.sound('crush');
    };
    const tileAt = (x: number, z: number, layer: number) => {
      const L = layers[layer], half = (L.n * TILE) / 2;
      if (Math.abs(x) >= half || Math.abs(z) >= half) return null;
      const i = Math.floor((x + half) / TILE), j = Math.floor((z + half) / TILE);
      return tiles[(layer ? layers[0].n * layers[0].n : 0) + i * L.n + j];
    };
    const layerOf = (y: number) => (y > -2.5 ? 0 : 1);
    // Danger distance: how far to the nearest hole (a broken block or the edge of the floor you're on).
    const edgeDist = (p: THREE.Vector3) => {
      const li = layerOf(p.y), L = layers[li];
      let d = -rectDist(p, { x: 0, z: 0, w: L.n * TILE, d: L.n * TILE });
      for (const t of tiles) if (t.layer === li && t.state === 2) d = Math.min(d, rectDist(p, { x: t.x, z: t.z, w: TILE, d: TILE }));
      return d;
    };
    let crumbleT = 0, crumbled = false, dissolveT = -1, dissolveTick = 0;
    const spawns = ringSpawns(15, 4.5, 0.1);
    return {
      id: 'spleef', name: 'Snow Spleef', killY: -12, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns, edgeDist, diggable: true, state: { tiles },
      outMsg: (v, by) => (by ? `${by} spleefed ${v}!` : `${v} fell through the floor!`),
      camMinY: -5,
      cameraDir: new THREE.Vector3(0, 0.62, 1).normalize(), // a bit lower than usual, to look across at the bottom floor
      netState: () => [...tiles.map((t) => t.state), bottomBusy ? 1 : 0],
      applyNetState: (a) => { a.forEach((s, i) => { const t = tiles[i]; if (t) setState(t, s); }); if (a.length > tiles.length) bottomBusy = a[tiles.length] === 1; },
      update(dt, t, fighters, fx) {
        // Someone on the bottom floor: fade the top floor so the camera can see them (online players get the flag).
        if (fighters.length) bottomBusy = fighters.some((f) => f.alive && !f.removed && f.pos().y < -2.5 && f.pos().y > -8);
        seeThrough += ((bottomBusy ? 1 : 0) - seeThrough) * Math.min(1, dt * 4);
        for (const m of [topSnow, topCracked]) { m.opacity = 1 - seeThrough * 0.65; m.depthWrite = seeThrough < 0.05; }
        // Kicks (and low punches / headbutts) break the block in front of you: one hit cracks it, the next breaks it.
        for (const f of fighters) for (const sp of f.strikePoints()) {
          const li = layerOf(sp.y), tile = tileAt(sp.x, sp.z, li);
          if (tile && tile.state < 2 && sp.y < tile.y + TH / 2 + 0.95) hitTile(tile, fx);
        }
        const rt = fx.roundTime();
        // Fewer than 2 fighters left on the top floor (everyone else has dropped through): it dissolves, so the
        // last ones up there come down and fight on the bottom floor (user request). Not in Horde (waves drop in on top).
        if (dissolveT < 0 && fighters.length && rt > 3 && !fx.horde()) {
          const alive = fighters.filter((f) => f.alive && !f.removed);
          const onTop = alive.filter((f) => f.pos().y > -2.5).length;
          if (alive.length >= 2 && onTop < 2 && alive.some((f) => f.pos().y <= -2.5 && f.pos().y > -7.5)) {
            dissolveT = 0;
            fx.announce('❄️ The top floor is dissolving!');
            for (const tl of tiles) if (tl.layer === 0 && tl.state === 0) setState(tl, 1); // everything cracks first
          }
        }
        if (dissolveT >= 0) {
          dissolveT += dt; dissolveTick -= dt;
          // After 1.5 s of cracking, blocks drop out a few at a time.
          if (dissolveT > 1.5 && dissolveTick <= 0) {
            dissolveTick = 0.08;
            const left = tiles.filter((x) => x.layer === 0 && x.state < 2);
            if (left.length) hitTile(left[Math.floor(Math.random() * left.length)], fx), hitTile(left[Math.floor(Math.random() * left.length)], fx);
          }
        }
        // Later in the round the floor starts crumbling by itself, faster and faster.
        if (rt > 45) {
          if (!crumbled) { crumbled = true; if (fighters.length) fx.announce('❄️ The snow is starting to crumble!'); }
          crumbleT -= dt;
          if (crumbleT <= 0) {
            crumbleT = Math.max(0.35, 1.6 - (rt - 45) / 30);
            const left = tiles.filter((x) => x.state < 2);
            if (left.length) hitTile(left[Math.floor(Math.random() * left.length)], fx);
          }
        } else crumbled = false;
        for (const tl of tiles) {
          tl.hitCd -= dt;
          if (tl.state === 1) tl.mesh.position.x = tl.x + Math.sin(t * 40 + tl.z) * 0.012; // cracked blocks shiver
          if (tl.fallT > 0) {
            tl.fallT += dt;
            tl.mesh.position.set(tl.x, tl.y - tl.fallT * tl.fallT * 9, tl.z);
            tl.mesh.rotation.set(tl.fallT * 1.5, 0, tl.fallT * 0.8);
            if (tl.fallT > 1.2) { tl.mesh.visible = false; tl.fallT = 0; }
          }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -11) { pr.rb.setTranslation({ x: 0, y: 3, z: 0 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};


const DONUT_R = 1.525, DONUT_T = 0.775; // Lost & Found donut: ring radius and tube radius (outer 2.3, hole 0.75)

// ---------------- 17. Lost & Found (random giant stuff popping up in the void) ----------------

const junk: ArenaDef = {
  id: 'junk', name: 'Lost & Found', hazard: 'Low gravity in the void: random giant stuff pops up and drifts away, so keep jumping to the next thing!',
  sky: [0x12082a, 0x3a1f6b, 0x241245],
  gravity: -5.5, // floaty, like the moon (user request): big jumps between the drifting stuff
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const wood = patternTexture('#c98a4b', '#8a5a2b', 4, 0.08, 'planks');
    // Every slot in the pool always holds the same kind of thing (so online players see the right shape).
    type Shape = { make: () => THREE.Object3D; col: () => RAPIER.ColliderDesc; cols?: () => RAPIER.ColliderDesc[]; top: number; box?: [number, number]; r?: number; hole?: number };
    const box = (w: number, h: number, d: number, mat: THREE.Material) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.15, h * 0.2)), mat); m.castShadow = true; m.receiveShadow = true; withOutline(m, 0.04); return m; };
    const cyl = (r: number, h: number, mat: THREE.Material, y = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; return m; };
    const shapes: Record<string, Shape> = {
      crate: { make: () => box(3, 3, 3, toyMaterial(0xffffff, { map: wood, roughness: 0.7 })), col: () => RAPIER.ColliderDesc.cuboid(1.5, 1.5, 1.5), top: 1.5, box: [1.5, 1.5] },
      die: { make: () => {
        const g = new THREE.Group(); g.add(box(2.6, 2.6, 2.6, toyMaterial(0xfafafa)));
        const pip = toyMaterial(0x222222);
        for (const [x, z] of [[-0.7, -0.7], [0.7, 0.7], [0, 0], [-0.7, 0.7], [0.7, -0.7]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), pip); p.position.set(x, 1.31, z); g.add(p); }
        return g;
      }, col: () => RAPIER.ColliderDesc.cuboid(1.3, 1.3, 1.3), top: 1.3, box: [1.3, 1.3] },
      plank: { make: () => box(7, 0.5, 1.8, toyMaterial(0xffffff, { map: wood, roughness: 0.8 })), col: () => RAPIER.ColliderDesc.cuboid(3.5, 0.25, 0.9), top: 0.25, box: [3.5, 0.9] },
      island: { make: () => {
        const g = new THREE.Group(); g.add(cyl(2.6, 0.6, toyMaterial(0x6abf4b, { clearcoat: 0 })));
        const rock = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.5, 9), toyMaterial(0x8a7a6a, { roughness: 1, clearcoat: 0 })); rock.rotation.x = Math.PI; rock.position.y = -2.05; g.add(rock);
        return g;
      }, col: () => RAPIER.ColliderDesc.cylinder(0.3, 2.6), top: 0.3, r: 2.6 },
      donut: { make: () => {
        // A real ring with a hole right through (outer radius 2.3, hole 0.75), pink icing on top.
        const g = new THREE.Group();
        const dough = new THREE.Mesh(new THREE.TorusGeometry(DONUT_R, DONUT_T, 24, 48), toyMaterial(0xe0a560));
        dough.rotation.x = Math.PI / 2; dough.scale.set(1, 1, 0.45 / DONUT_T); dough.castShadow = true; dough.receiveShadow = true; withOutline(dough, 0.04); g.add(dough);
        const icing = new THREE.Mesh(new THREE.TorusGeometry(DONUT_R, DONUT_T * 0.93, 20, 48), toyMaterial(0xff7ab8, { clearcoat: 0.8 }));
        icing.rotation.x = Math.PI / 2; icing.scale.set(1, 1, 0.2 / DONUT_T); icing.position.y = 0.3; g.add(icing);
        for (let i = 0; i < 18; i++) { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.16, 4, 6), toyMaterial([0xffd23f, 0x3d8bff, 0xffffff, 0x7bd389][i % 4])); const a = i * 2.4, r = 1.05 + (i % 3) * 0.35; s.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r); s.rotation.set(Math.PI / 2, 0, a); g.add(s); }
        return g;
      }, col: () => RAPIER.ColliderDesc.cylinder(0.45, 2.3),
      // The collider is a ring of 16 boxes, so you can fall through the hole.
      cols: () => Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return RAPIER.ColliderDesc.cuboid(DONUT_T, 0.45, 2.3 * Math.sin(Math.PI / 16) + 0.02).setTranslation(Math.cos(a) * DONUT_R, 0, Math.sin(a) * DONUT_R)
          .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a));
      }), top: 0.45, r: 2.3, hole: 0.75 },
      brick: { make: () => {
        const g = new THREE.Group(); const red = toyMaterial(0xe53935, { clearcoat: 0.8 }); g.add(box(4, 1.2, 2, red));
        for (let x = 0; x < 4; x++) for (let z = 0; z < 2; z++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.25, 16), red); s.position.set(-1.5 + x, 0.72, -0.5 + z); g.add(s); }
        return g;
      }, col: () => RAPIER.ColliderDesc.cuboid(2, 0.6, 1), top: 0.6, box: [2, 1] },
      burger: { make: () => {
        const g = new THREE.Group();
        g.add(cyl(2, 0.5, toyMaterial(0xd9963d), -0.55)); g.add(cyl(2.1, 0.35, toyMaterial(0x5a3a22), -0.15)); g.add(cyl(2.15, 0.1, toyMaterial(0x6abf4b), 0.06)); g.add(cyl(2.05, 0.12, toyMaterial(0xffd23f), 0.15));
        const bun = new THREE.Mesh(new THREE.SphereGeometry(2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), toyMaterial(0xe0a050)); bun.scale.y = 0.4; bun.position.y = 0.2; bun.castShadow = true; g.add(bun);
        return g;
      }, col: () => RAPIER.ColliderDesc.cylinder(0.5, 2).setTranslation(0, 0.25, 0), top: 1.0, r: 1.9 },
      book: { make: () => {
        const g = new THREE.Group(); g.add(box(4, 0.8, 3, toyMaterial(0x3d6fd9)));
        const pages = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.6, 2.7), toyMaterial(0xfdf6e3, { clearcoat: 0 })); pages.position.set(0.08, 0, 0); g.add(pages);
        return g;
      }, col: () => RAPIER.ColliderDesc.cuboid(2, 0.4, 1.5), top: 0.4, box: [2, 1.5] },
      coin: { make: () => { const g = new THREE.Group(); g.add(cyl(2.1, 0.4, toyMaterial(0xffc93c, { metalness: 0.8, roughness: 0.25 }))); g.add(cyl(1.6, 0.42, toyMaterial(0xf0b020, { metalness: 0.8, roughness: 0.3 }))); return g; },
        col: () => RAPIER.ColliderDesc.cylinder(0.2, 2.1), top: 0.2, r: 2.1 },
      cheese: { make: () => {
        const g = new THREE.Group(); g.add(box(3.2, 1.6, 2.4, toyMaterial(0xffd54f)));
        const holeMat = toyMaterial(0xe6b830);
        for (const [x, y] of [[-0.8, 0.2], [0.6, -0.3], [1.1, 0.4]]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.25, 16), holeMat); h.position.set(x, y, 1.21); g.add(h); }
        return g;
      }, col: () => RAPIER.ColliderDesc.cuboid(1.6, 0.8, 1.2), top: 0.8, box: [1.6, 1.2] },
    };
    const kinds = ['crate', 'plank', 'island', 'donut', 'brick', 'die', 'burger', 'book', 'coin', 'cheese', 'plank', 'island', 'crate', 'brick'];
    type Obj = { kind: string; sh: Shape; mesh: THREE.Group; inner: THREE.Object3D; rb: RAPIER.RigidBody; pos: THREE.Vector3; vel: THREE.Vector3; rot: number; spin: number; life: number; fallV: number; grow: number; active: boolean };
    const HIDE = -300;
    const pool: Obj[] = kinds.map((kind) => {
      const sh = shapes[kind];
      const mesh = new THREE.Group(); const inner = sh.make(); mesh.add(inner); mesh.position.y = HIDE; b.add(mesh);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, HIDE, 0));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      for (const cd of sh.cols?.() ?? [sh.col()]) physics.world.createCollider(cd.setFriction(1).setCollisionGroups(worldGroups()), rb);
      b.bodies.push(rb);
      return { kind, sh, mesh, inner, rb, pos: new THREE.Vector3(0, HIDE, 0), vel: new THREE.Vector3(), rot: 0, spin: 0, life: 0, fallV: 0, grow: 1, active: false };
    });
    // The starting rock in the middle: sinks away 40 s into a round and comes back each new round (or wave).
    const anchorG = new THREE.Group(); b.add(anchorG);
    anchorG.add(cyl(3.2, 0.7, toyMaterial(0x9b8cff, { clearcoat: 0.3 })));
    const aRock = new THREE.Mesh(new THREE.ConeGeometry(3, 4, 10), toyMaterial(0x6c5fb5, { roughness: 1, clearcoat: 0 })); aRock.rotation.x = Math.PI; aRock.position.y = -2.35; anchorG.add(aRock);
    const anchorRb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -0.35, 0));
    anchorRb.userData = { kind: 'world' } satisfies BodyTag;
    physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.35, 3.2).setFriction(1).setCollisionGroups(worldGroups()), anchorRb);
    b.bodies.push(anchorRb);
    let anchorY = -0.35, sinkWarned = false;
    // Stars and a few glowing far-off shapes.
    const starGeo = new THREE.BufferGeometry(); const pts = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(200); pts.set([v.x, v.y, v.z], i * 3); }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    b.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, fog: false })));
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + i, 0), new THREE.MeshStandardMaterial({ color: [0xff7ab8, 0x7bd3ff, 0xffd23f][i % 3], emissive: [0x5a1a3a, 0x1a3a5a, 0x5a4a10][i % 3], fog: false }));
      const a = i * 1.1; m.position.set(Math.cos(a) * 70, -20 + (i % 3) * 18, -60 + Math.sin(a) * 30); b.add(m);
    }
    b.ball(1.2, 0.8, 0.5, 0xff5d73); b.crate(-1.2, 0.6, -0.8, 0.7);

    const pickSize = (o: Obj) => o.sh.r ?? Math.hypot(...(o.sh.box ?? [1, 1]));
    // How far inside an object's top (positive) or outside it (negative) a point is.
    const inside = (o: Obj, p: THREE.Vector3) => {
      const dx = p.x - o.pos.x, dz = p.z - o.pos.z;
      if (o.sh.r) { const d = Math.hypot(dx, dz); return o.sh.hole ? Math.min(o.sh.r - d, d - o.sh.hole) : o.sh.r - d; }
      const c = Math.cos(-o.rot), s = Math.sin(-o.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const [hx, hz] = o.sh.box!;
      return Math.min(hx - Math.abs(lx), hz - Math.abs(lz));
    };
    const edgeDist = (p: THREE.Vector3) => {
      let best = -5;
      const onA = 3.2 - Math.hypot(p.x, p.z);
      if (p.y > anchorY - 0.2 && p.y < anchorY + 3.5) best = Math.max(best, onA);
      for (const o of pool) if (o.active && o.fallV === 0) {
        const top = o.pos.y + o.sh.top;
        if (p.y > top - 0.6 && p.y < top + 3) best = Math.max(best, inside(o, p));
      }
      return best;
    };
    let spawnT = 0;
    const tryActivate = (fighters: Fighter[], near = false) => {
      const free = pool.filter((o) => !o.active);
      if (!free.length) return;
      const o = free[Math.floor(Math.random() * free.length)];
      const size = pickSize(o);
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * Math.PI * 2, r = near ? 5 + Math.random() * 3 : 4 + Math.random() * 8;
        const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8, y = -1.5 + Math.random() * 3;
        const clash = Math.hypot(x, z) < 3.4 + size * 0.8 && y > anchorY - 3 && anchorY > -5
          || pool.some((q) => q.active && q !== o && Math.hypot(q.pos.x - x, q.pos.z - z) < (pickSize(q) + size) * 0.75 + 0.6)
          || fighters.some((f) => f.alive && Math.hypot(f.pos().x - x, f.pos().z - z) < size + 1.2);
        if (clash) continue;
        o.active = true; o.pos.set(x, y, z); o.rot = Math.random() * Math.PI; o.spin = (Math.random() - 0.5) * 0.25;
        o.vel.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(0.25 + Math.random() * 0.35);
        o.life = 14 + Math.random() * 10; o.fallV = 0; o.grow = 0;
        o.rb.setTranslation({ x, y, z }, true); // jump straight there (no sweeping up from below)
        return;
      }
    };
    const spawns = ringSpawns(15, 1.9, 0.1);
    let lastRt = 0, started = false;
    return {
      movers: [anchorG, ...pool.map((o) => o.mesh)],
      id: 'junk', name: 'Lost & Found', killY: -14, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns, edgeDist, state: { pool },
      escape: (p) => {
        // What are we standing on, and is it about to go (shaking, falling, or the middle rock about to sink)?
        let edge = 0, doomed = false, falling = false, cur: Obj | null = null;
        const onA = 3.2 - Math.hypot(p.x, p.z);
        if (onA > -0.3 && p.y > anchorY - 0.2 && p.y < anchorY + 3.5) { edge = onA; doomed = lastRt > 34; falling = lastRt > 40; }
        else {
          for (const o of pool) if (o.active) {
            const top = o.pos.y + o.sh.top;
            if (p.y > top - 0.6 && p.y < top + 3 && inside(o, p) > -0.3) { cur = o; break; }
          }
          if (!cur) return null; // in the air: nothing to do
          edge = inside(cur, p); falling = cur.fallV > 0; doomed = falling || cur.life < 4;
        }
        if (!doomed) return null;
        // The nearest thing that will stay up a while, not much higher than us.
        let best: THREE.Vector3 | null = null, bestD = 1e9;
        for (const o of pool) {
          if (!o.active || o === cur || o.fallV > 0 || o.life < 6 || o.grow < 1) continue;
          const top = o.pos.y + o.sh.top;
          if (top > p.y + 1.6) continue;
          const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z) - pickSize(o);
          if (d < bestD) {
            bestD = d; best = new THREE.Vector3(o.pos.x, top, o.pos.z);
            // A donut's middle is a hole: aim for the near side of the ring instead.
            if (o.sh.hole) { const toP = new THREE.Vector3(p.x - o.pos.x, 0, p.z - o.pos.z); if (toP.lengthSq() < 1e-4) toP.set(1, 0, 0); best.addScaledVector(toP.normalize(), (o.sh.r! + o.sh.hole) / 2); }
          }
        }
        if (!best) return null;
        // How far we still have to run toward it before our own ground ends (jump there).
        const dir = best.clone().sub(p).setY(0).normalize();
        const on = (q: THREE.Vector3) => (cur ? inside(cur, q) : 3.2 - Math.hypot(q.x, q.z));
        edge = 0;
        while (edge < 6 && on(p.clone().addScaledVector(dir, edge + 0.2)) > 0) edge += 0.2;
        return { to: best, edge, falling };
      },
      outMsg: (v, by) => (by ? `${by} sent ${v} into the void!` : `${v} fell into the void!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) { for (const o of pool) o.inner.scale.setScalar(1); return; } // online players just mirror the host
        const rt = fx.roundTime();
        // A new round (or wave): the middle rock comes back and a few things are already floating nearby.
        if (!started || rt < lastRt - 0.5) {
          started = true;
          anchorY = -0.35; sinkWarned = false;
          for (const o of pool) { o.active = false; o.pos.y = HIDE; }
          for (let i = 0; i < 6; i++) tryActivate([], true);
          for (const o of pool) o.grow = 1;
        }
        lastRt = rt;
        // The middle rock sinks away after 40 s.
        if (rt > 37 && !sinkWarned) { sinkWarned = true; fx.announce('🪨 The middle rock is sinking!'); }
        if (rt > 40) anchorY -= dt * Math.min(3, (rt - 40) * 0.5);
        const shakeA = rt > 37 && rt < 40 ? Math.sin(t * 40) * 0.05 : 0;
        anchorRb.setNextKinematicTranslation({ x: 0, y: anchorY, z: 0 });
        anchorG.position.set(shakeA, anchorY + 0.35, 0);
        // Keep enough stuff around: spawn faster when there's little to stand on.
        const active = pool.filter((o) => o.active && o.fallV === 0).length;
        spawnT -= dt;
        if (spawnT <= 0 && active < 11) { tryActivate(fighters); spawnT = active < 7 ? 0.8 : 2.6; }
        for (const o of pool) {
          if (!o.active) continue;
          o.life -= dt;
          if (o.life <= 0) {
            // Time's up: it drops away into the void.
            o.fallV += 9 * dt; o.pos.y -= o.fallV * dt;
            if (o.pos.y < -30) { o.active = false; o.pos.y = HIDE; }
          } else {
            // Drift slowly, gently pulled back if it wanders too far out.
            const d = Math.hypot(o.pos.x, o.pos.z);
            if (d > 12) { o.vel.x -= (o.pos.x / d) * 0.15 * dt; o.vel.z -= (o.pos.z / d) * 0.15 * dt; }
            o.pos.addScaledVector(o.vel, dt);
            o.pos.y += Math.sin(t * 0.9 + o.rot * 5) * 0.06 * dt;
            o.rot += o.spin * dt;
          }
          o.grow = Math.min(1, o.grow + dt * 2.5);
          o.inner.scale.setScalar(0.2 + 0.8 * (1 - (1 - o.grow) ** 3));
          const warn = o.life > 0 && o.life < 2 ? Math.sin(t * 45) * 0.06 : 0; // shakes before it drops
          if (o.grow < 1 && o.grow + dt * 2.5 >= 1) fx.burst(o.pos.clone(), 0xffffff, 10);
          o.rb.setNextKinematicTranslation({ x: o.pos.x + warn, y: o.pos.y, z: o.pos.z });
          o.rb.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.rot));
          o.mesh.position.set(o.pos.x + warn, o.pos.y, o.pos.z);
          o.mesh.rotation.set(0, o.rot, 0);
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -13) { pr.rb.setTranslation({ x: 0, y: anchorY + 2, z: 0 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 18. Big Cheese (a block of cheese a mouse keeps popping holes in; melted nacho cheese rains down) ----------------

const cheese: ArenaDef = {
  id: 'cheese', name: 'Big Cheese', hazard: 'A mouse pops holes in the cheese and bites anyone close, and melted nacho cheese rains down',
  sky: [0xf2a65a, 0xfff0d0, 0xf7d9a8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 26, D = 18, T = 4; // the block: its top is at y = 0
    // Where holes can pop (x, z, radius). They start plugged, so the cheese looks whole. The middle and the spawns stay solid.
    const SITES: [number, number, number][] = [
      [-9, -4.5, 1.3], [-3.2, -5, 1.1], [3.4, -4.6, 1.5], [9, -4.8, 1.2], [-6.2, 0.2, 1.4],
      [6.4, -0.2, 1.3], [-9, 4.8, 1.5], [-2.8, 4.9, 1.2], [3.2, 4.7, 1.4], [9.2, 4.4, 1.1],
    ];
    const top = toyMaterial(0xffd65c, { roughness: 0.55, clearcoat: 0.25 }), side = toyMaterial(0xf0b93a, { roughness: 0.7, clearcoat: 0.1 });

    // The block you see: one solid slab with round holes.
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, -D / 2); shape.lineTo(W / 2, -D / 2); shape.lineTo(W / 2, D / 2); shape.lineTo(-W / 2, D / 2); shape.closePath();
    for (const [x, z, r] of SITES) { const h = new THREE.Path(); h.absarc(x, z, r, 0, Math.PI * 2, true); shape.holes.push(h); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 32 });
    geo.rotateX(Math.PI / 2); // lay it flat: the shape's y becomes z, and it goes down from y = 0
    const block = b.add(new THREE.Mesh(geo, [top, side]));
    block.castShadow = true; block.receiveShadow = true;

    // The block you stand on: boxes around square gaps, with the gaps' corners filled in so each hole is eight-sided.
    const solid = (x: number, z: number, w: number, d: number, rotY = 0) => {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, T / 2, d / 2).setTranslation(x, -T / 2, z).setRotation(q).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground));
    };
    const cuts = (half: number, at: (s: [number, number, number]) => number) => [...new Set([-half, half, ...SITES.flatMap((s) => [at(s) - s[2], at(s) + s[2]])])].sort((a, c) => a - c);
    const xs = cuts(W / 2, (s) => s[0]), zs = cuts(D / 2, (s) => s[1]);
    for (let j = 0; j < zs.length - 1; j++) {
      const z0 = zs[j], z1 = zs[j + 1];
      let start: number | null = null;
      for (let i = 0; i < xs.length; i++) {
        const mx = (xs[i] + xs[i + 1]) / 2, mz = (z0 + z1) / 2;
        const full = i < xs.length - 1 && !SITES.some(([x, z, r]) => Math.abs(mx - x) < r && Math.abs(mz - z) < r);
        if (full && start === null) start = xs[i];
        if (!full && start !== null) { solid((start + xs[i]) / 2, (z0 + z1) / 2, xs[i] - start, z1 - z0); start = null; }
      }
    }
    for (const [x, z, r] of SITES) for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      solid(x + Math.cos(a) * (r + 0.4), z + Math.sin(a) * (r + 0.4), 0.8, r * 0.83, -a);
    }

    // The plugs filling the holes until a mouse pops them.
    type Site = { x: number; z: number; r: number; state: number; mesh: THREE.Mesh; col: RAPIER.Collider }; // state: 0 whole, 1 wobbling, 2 hole
    const sites: Site[] = SITES.map(([x, z, r]) => {
      const mesh = b.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, T, 40), [side, top, side]));
      mesh.position.set(x, -T / 2, z); mesh.receiveShadow = true;
      const col = physics.world.createCollider(RAPIER.ColliderDesc.cylinder(T / 2, r).setTranslation(x, -T / 2, z).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground);
      b.colliders.push(col);
      return { x, z, r, state: 0, mesh, col };
    });
    const setSite = (s: Site, state: number) => {
      if (s.state === state) return;
      s.state = state;
      s.mesh.visible = state < 2;
      s.col.setEnabled(state < 2);
    };

    // Dents on the sides, so it reads as cheese from the camera.
    const dent = toyMaterial(0xd99a24, { roughness: 0.8, clearcoat: 0 });
    for (const [x, y, r] of [[-10, -1.6, 0.7], [-6.5, -2.8, 0.5], [-3, -1.5, 0.9], [1, -2.7, 0.6], [4.5, -1.4, 0.7], [8, -2.4, 1], [11.2, -1.2, 0.5]]) {
      const c = b.add(new THREE.Mesh(new THREE.CircleGeometry(r, 28), dent)); c.position.set(x, y, D / 2 + 0.02);
    }

    // A plate of nachos on a table, far below.
    const table = b.add(new THREE.Mesh(new THREE.PlaneGeometry(400, 400), toyMaterial(0x9c6234, { roughness: 0.9, clearcoat: 0 })));
    table.rotation.x = -Math.PI / 2; table.position.y = -16;
    const plate = b.add(new THREE.Mesh(new THREE.CylinderGeometry(34, 28, 1.6, 64), toyMaterial(0xf4f1ea))); plate.position.y = -15;
    const chip = toyMaterial(0xe8a33d, { roughness: 0.85, clearcoat: 0 });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, r = 20 + (i % 3) * 3;
      const c = b.add(new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.5, 3), chip));
      c.position.set(Math.cos(a) * r, -12.5 + (i % 2), Math.sin(a) * r); c.rotation.set(0.5 + (i % 4) * 0.2, i * 1.3, 0.4);
    }
    const bowl = b.add(new THREE.Mesh(new THREE.CylinderGeometry(6, 4, 5, 32), toyMaterial(0x3d8bff))); bowl.position.set(-30, -12, -16);
    const salsa = b.add(new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.3, 32), toyMaterial(0xc62828))); salsa.position.set(-30, -9.5, -16);

    b.crate(-1.5, 0.6, -1.5, 0.8, 0xe0b070); b.crate(1.8, 0.6, 1.6, 0.6, 0xe0b070); // crackers
    b.reskin(b.ball(0, 0.7, 2.6), PM.tomato(0.4)); b.reskin(b.ball(0.4, 0.7, -2.8), PM.olive(0.4));                // a tomato and an olive

    // ---- the mice ----
    const makeMouse = () => {
      const g = new THREE.Group();
      const fur = toyMaterial(0x9a8f88, { roughness: 0.9, clearcoat: 0 }), pink = toyMaterial(0xf5a3b5), ink = toyMaterial(0x16121a), white = toyMaterial(0xffffff);
      const add = (geom: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, outline = 0) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.castShadow = true; if (outline) withOutline(o, outline); g.add(o); return o; };
      add(new THREE.CapsuleGeometry(0.62, 1.4, 8, 24), fur, 0, -0.6, 0, 0.03);
      add(new THREE.SphereGeometry(0.66, 32, 20), fur, 0, 0.75, 0.12, 0.03);
      const snout = add(new THREE.ConeGeometry(0.38, 0.75, 20), fur, 0, 0.62, 0.8); snout.rotation.x = Math.PI / 2;
      add(new THREE.SphereGeometry(0.13, 14, 10), pink, 0, 0.64, 1.2);
      for (const sx of [-1, 1]) {
        const ear = add(new THREE.SphereGeometry(0.42, 20, 14), fur, sx * 0.55, 1.3, -0.05, 0.025); ear.scale.z = 0.3;
        const inner = add(new THREE.SphereGeometry(0.29, 18, 12), pink, sx * 0.55, 1.3, 0.06); inner.scale.z = 0.3;
        add(new THREE.SphereGeometry(0.12, 14, 10), ink, sx * 0.28, 0.95, 0.66);
        add(new THREE.SphereGeometry(0.04, 8, 6), white, sx * 0.25, 1.0, 0.77);
        const brow = add(new THREE.BoxGeometry(0.28, 0.06, 0.06), ink, sx * 0.28, 1.12, 0.66); brow.rotation.z = sx * 0.45; // cross about visitors
        add(new THREE.BoxGeometry(0.1, 0.2, 0.05), white, sx * 0.06, 0.36, 0.95); // teeth
        for (const k of [-1, 0, 1]) { const wh = add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), ink, sx * 0.42, 0.58 + k * 0.08, 0.95); wh.rotation.z = Math.PI / 2 + sx * k * 0.2; }
        add(new THREE.SphereGeometry(0.2, 14, 10), pink, sx * 0.62, 0.08, 0.5); // paws on the rim
      }
      g.position.set(0, -30, 0);
      return b.add(g);
    };
    type Mouse = { g: THREE.Group; site: Site | null; phase: 'idle' | 'warn' | 'up' | 'down'; t: number; wait: number; biteCd: number; lunge: number; prey: Fighter | null };
    const mice: Mouse[] = [0, 1].map((i) => ({ g: makeMouse(), site: null, phase: 'idle', t: 0, wait: 6 + i * 4, biteCd: 0, lunge: -1, prey: null }));
    const goHome = (m: Mouse, wait: number) => { m.phase = 'idle'; m.t = 0; m.wait = wait; m.site = null; m.lunge = -1; m.prey = null; m.g.position.set(0, -30, 0); };

    // ---- the nacho cheese ----
    const FALL = 1.5, SPLAT = 4, RADIUS = 1.5; // seconds of warning, how long the puddle stays, how close gets you knocked out
    const goo = toyMaterial(0xff9a1f, { roughness: 0.2, clearcoat: 1, emissive: 0x7a3500, emissiveIntensity: 0.35 });
    const drops = [0, 1, 2].map(() => {
      const blob = b.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16), goo)); blob.castShadow = true; blob.visible = false;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2, 20), goo); tail.position.y = 1.2; blob.add(tail);
      const ring = b.add(new THREE.Mesh(new THREE.RingGeometry(RADIUS - 0.3, RADIUS, 36), new THREE.MeshBasicMaterial({ color: 0xff5a00, transparent: true, opacity: 0, depthWrite: false })));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
      const puddle = b.add(new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 28, 14), goo)); puddle.visible = false;
      return { blob, ring, puddle, x: 0, z: 0, t: -99 }; // t: < -10 not in use, < 0 waiting its turn, 0..FALL falling, then the puddle
    });
    let nextDrip = 9, lastRt = 0;

    const draw = (t: number) => {
      for (const s of sites) {
        const k = s.state === 1 ? 0.05 : 0;
        s.mesh.position.set(s.x + Math.sin(t * 45) * k, -T / 2 + Math.abs(Math.sin(t * 30)) * k * 2, s.z + Math.cos(t * 38) * k);
      }
      for (const d of drops) {
        const falling = d.t >= 0 && d.t < FALL, splat = d.t >= FALL && d.t < FALL + SPLAT;
        (d.ring.material as THREE.MeshBasicMaterial).opacity = falling ? 0.55 + 0.35 * Math.sin(t * 18) : 0;
        d.ring.position.set(d.x, 0.05, d.z);
        d.blob.visible = falling;
        d.blob.position.set(d.x, 0.6 + 24 * (1 - (Math.max(0, d.t) / FALL) ** 2), d.z);
        d.puddle.visible = splat;
        const left = Math.max(0.01, 1 - Math.max(0, d.t - FALL) / SPLAT);
        d.puddle.position.set(d.x, 0, d.z);
        d.puddle.scale.set(0.5 + left * 0.5, 0.08 * left, 0.5 + left * 0.5);
      }
    };

    return {
      id: 'cheese', name: 'Big Cheese', killY: -8, center: new THREE.Vector3(0, 0, 0), props: b.props,
      movers: mice.map((m) => m.g),
      state: { sites, mice, drops },
      spawns: [[-6, -4.6], [6.2, -4.6], [0.1, -3], [-3, 0], [3, 0], [-6, 4.8], [0.2, 4.9], [6.2, 4.5], [9.5, 0], [-9.5, 0.2], [0.1, -6.8], [0, 7.2], [-6, 7.2], [6, 7.2], [0, 1.5]].map(([x, z]) => new THREE.Vector3(x, 0.1, z)),
      // Bots keep away from the edge, holes, spots about to pop, and any mouse that's out.
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]);
        for (const s of sites) {
          if (!s.state) continue;
          const mouse = mice.some((m) => m.site === s && m.phase !== 'idle');
          d = Math.min(d, Math.hypot(p.x - s.x, p.z - s.z) - s.r - (mouse ? 0.8 : 0));
        }
        return d;
      },
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the cheese!` : `${v} fell off the cheese!`),
      netState: () => [...sites.map((s) => s.state), ...drops.flatMap((d) => [d.x, d.z, d.t])],
      applyNetState: (a) => {
        sites.forEach((s, i) => setSite(s, a[i] ?? 0));
        drops.forEach((d, i) => { const o = sites.length + i * 3; d.x = a[o] ?? 0; d.z = a[o + 1] ?? 0; d.t = a[o + 2] ?? -99; });
      },
      update(dt, t, fighters, fx) {
        draw(t);
        if (!fighters.length) return; // joined players: the host says what happens
        const alive = fighters.filter((f) => f.alive && !f.removed);
        const rt = fx.roundTime();
        // A new Horde wave: the cheese grows back (except where someone is in the hole).
        if (rt < lastRt - 1) {
          for (const s of sites) if (!alive.some((f) => { const p = f.pos(); return Math.hypot(p.x - s.x, p.z - s.z) < s.r + 0.5 && p.y < 0.6; })) setSite(s, 0);
          mice.forEach((m, i) => goHome(m, 6 + i * 4));
          for (const d of drops) d.t = -99;
          nextDrip = 9;
        }
        lastRt = rt;
        if (fx.calm()) for (const d of drops) d.t = -99; // between Horde waves: no cheese hanging in mid-air
        if (rt <= 3 || fx.calm()) return; // nothing during the countdown

        mice.forEach((m, i) => {
          m.t += dt; m.biteCd -= dt;
          if (m.phase === 'idle') {
            if (i === 1 && rt < 35) return; // the second mouse joins in later
            m.wait -= dt;
            if (m.wait > 0) return;
            // Mostly new holes; now and then (or when they're all popped) back out of an old one.
            const free = sites.filter((s) => !mice.some((o) => o.site === s));
            const whole = free.filter((s) => s.state === 0), holes = free.filter((s) => s.state === 2);
            const pool = whole.length && (!holes.length || Math.random() < 0.75) ? whole : holes;
            if (!pool.length) return;
            let site = pool[Math.floor(Math.random() * pool.length)];
            if (alive.length && Math.random() < 0.5) { // go where somebody is
              const p = alive[Math.floor(Math.random() * alive.length)].pos();
              site = [...pool].sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z))[0];
            }
            m.site = site; m.phase = 'warn'; m.t = 0;
            if (site.state === 0) setSite(site, 1);
            return;
          }
          const s = m.site!;
          if (m.phase === 'warn') {
            if (Math.random() < dt * 8) fx.burst(new THREE.Vector3(s.x, 0.1, s.z), 0xffd65c, 3); // crumbs
            if (m.t < 1.3) return;
            m.phase = 'up'; m.t = 0; m.biteCd = 0.5;
            if (s.state === 1) {
              setSite(s, 2);
              fx.burst(new THREE.Vector3(s.x, 0.4, s.z), 0xffd65c, 24); fx.sound('crush'); fx.shake(0.4);
              // Anyone standing on it gets popped into the air.
              for (const f of alive) {
                const p = f.pos(), dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
                if (d < s.r + 0.2 && p.y < 2) f.applyImpulseAll(new THREE.Vector3(d > 0.05 ? (dx / d) * 3.5 : 3.5, 6, d > 0.05 ? (dz / d) * 3.5 : 0));
              }
            }
          }
          if (m.phase === 'up') {
            const rise = Math.min(1, m.t / 0.25);
            let best: Fighter | null = null, bestD = Infinity;
            for (const f of alive) { const p = f.pos(), d = Math.hypot(p.x - s.x, p.z - s.z); if (p.y > -0.5 && p.y < 2.5 && d < bestD) { bestD = d; best = f; } }
            if (best && m.lunge < 0) { const p = best.pos(); m.g.rotation.y = Math.atan2(p.x - s.x, p.z - s.z); }
            // Somebody close: lunge out and bite.
            if (best && m.lunge < 0 && m.biteCd <= 0 && rise >= 1 && bestD < s.r + 1.8) { m.lunge = 0; m.prey = best; fx.sound('whoosh'); }
            let out = 0;
            if (m.lunge >= 0) {
              const before = m.lunge;
              m.lunge += dt;
              out = Math.sin(Math.min(1, m.lunge / 0.5) * Math.PI) * 1.3;
              if (before < 0.25 && m.lunge >= 0.25 && m.prey?.alive && !m.prey.removed) {
                // The mouse bites wherever it was looking: move out of the way in time and it misses.
                const f = m.prey, p = f.pos(), a = m.g.rotation.y;
                const nose = new THREE.Vector3(s.x + Math.sin(a) * 2.3, 0.8, s.z + Math.cos(a) * 2.3);
                const onWay = Math.hypot(p.x - s.x, p.z - s.z) < s.r + 2 && (p.x - s.x) * Math.sin(a) + (p.z - s.z) * Math.cos(a) > 0;
                if (onWay && Math.hypot(p.x - nose.x, p.z - nose.z) < 1.6 && p.y < 2.5) {
                  if (!f.isKO()) f.knockOut(2);
                  f.applyImpulseAll(new THREE.Vector3(Math.sin(a) * 5, 3, Math.cos(a) * 5));
                  fx.sound('chomp'); fx.burst(p, 0xffffff, 12); fx.shake(0.3);
                }
              }
              if (m.lunge >= 0.5) { m.lunge = -1; m.prey = null; m.biteCd = 1.2; }
            }
            m.g.position.set(s.x + Math.sin(m.g.rotation.y) * out, -2.6 + rise * 2.6 + Math.sin(t * 6) * 0.04, s.z + Math.cos(m.g.rotation.y) * out);
            if (m.t > 4 && m.lunge < 0) { m.phase = 'down'; m.t = 0; }
          } else if (m.phase === 'down') {
            m.g.position.set(s.x, -m.t * 7, s.z);
            if (m.t > 0.5) goHome(m, Math.max(2, 4.5 - rt / 40) + Math.random() * 1.5);
          }
        });

        // Melted nacho cheese: three dollops, one after another.
        if (rt > nextDrip) {
          nextDrip = rt + Math.max(7.5, 12 - rt / 20);
          fx.announce('🧀 Melted nacho cheese incoming!');
          drops.forEach((d, i) => {
            const p = alive.length && Math.random() < 0.7 ? alive[Math.floor(Math.random() * alive.length)].pos() : null;
            const clamp = (v: number, half: number) => Math.max(-half, Math.min(half, v));
            d.x = clamp(p ? p.x + (Math.random() - 0.5) * 2 : (Math.random() - 0.5) * W, W / 2 - 1);
            d.z = clamp(p ? p.z + (Math.random() - 0.5) * 2 : (Math.random() - 0.5) * D, D / 2 - 1);
            d.t = -i * 0.7;
          });
        }
        for (const d of drops) {
          if (d.t < -10 || d.t > FALL + SPLAT) continue;
          const before = d.t;
          d.t += dt;
          if (before >= FALL || d.t < FALL) continue;
          fx.sound('crush'); fx.shake(0.35);
          fx.burst(new THREE.Vector3(d.x, 0.4, d.z), 0xff9a1f, 22);
          for (const f of alive) {
            const p = f.pos();
            if (Math.hypot(p.x - d.x, p.z - d.z) > RADIUS || p.y > 3.5 || p.y < -1) continue;
            if (!f.isKO()) f.knockOut(3);
            fx.burst(p, 0xff9a1f, 8);
          }
        }
        for (const pr of b.props) {
          if (pr.rb.translation().y < -9) { pr.rb.setTranslation({ x: 0, y: 4, z: 0 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 19. Crow's Nest (don't break the eggs... or break them all) ----------------

const nest: ArenaDef = {
  id: 'nest', name: "Crow's Nest", hazard: 'Break an egg and the baby crow knocks you out. Break them ALL and Mama Crow comes for the worst egg breaker!',
  sky: [0x6fb7e8, 0xfff2d8, 0xdcebdc],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 9.5, MAX_EGGS = 6;
    const rnd = (a: number, c: number) => a + Math.random() * (c - a);

    // The nest: a round floor with a twig rim (and four gaps in it).
    const straw = toyMaterial(0xa9814f, { roughness: 1, clearcoat: 0 }), dark = toyMaterial(0x6b4a2c, { roughness: 1, clearcoat: 0 });
    b.cylinder(0, -0.5, 0, R, 1, straw, 48);
    const bowl = b.add(new THREE.Mesh(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), dark));
    bowl.scale.y = 0.42; bowl.position.y = -0.9; bowl.castShadow = true;
    const SEG = 28, inGap = (i: number) => i % 7 < 2;
    for (let i = 0; i < SEG; i++) {
      if (inGap(i)) continue;
      const a = ((i + 0.5) / SEG) * Math.PI * 2, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.35, 0.25, (Math.PI * R) / SEG).setTranslation(Math.cos(a) * (R - 0.3), 0.25, Math.sin(a) * (R - 0.3)).setRotation(q).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground));
    }
    // Lots of twigs (just for show): piled on the rim, and lying flat on the floor.
    const twigs = (n: number, mat: THREE.Material, place: (o: THREE.Object3D, i: number) => void) => {
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), mat, n), o = new THREE.Object3D();
      for (let i = 0; i < n; i++) { place(o, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
      b.add(im);
    };
    const rimTwig = (o: THREE.Object3D) => {
      const a = rnd(0, Math.PI * 2), gap = inGap(Math.floor((a / (Math.PI * 2)) * SEG));
      o.position.set(Math.cos(a) * (R - 0.3 + rnd(-0.25, 0.35)), gap ? rnd(-0.7, -0.15) : rnd(-0.6, 0.45), Math.sin(a) * (R - 0.3 + rnd(-0.25, 0.35)));
      o.rotation.set(Math.PI / 2, 0, 0); o.rotation.set(Math.PI / 2 + rnd(-0.25, 0.25), 0, a + rnd(-0.3, 0.3));
    };
    twigs(170, dark, rimTwig); twigs(170, toyMaterial(0x8a6238, { roughness: 1, clearcoat: 0 }), rimTwig);
    twigs(90, toyMaterial(0xc39a60, { roughness: 1, clearcoat: 0 }), (o) => {
      const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * (R - 1.6);
      o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.set(Math.PI / 2, 0, rnd(0, Math.PI));
    });

    // The tree: branches holding the nest, leaves around and below.
    const bark = toyMaterial(0x5c4330, { roughness: 1, clearcoat: 0 });
    const trunk = b.add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4, 50, 16), bark)); trunk.position.set(0, -29, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3, br = b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 15, 10), bark));
      br.position.set(Math.cos(a) * 6, -6.5, Math.sin(a) * 6); br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    }
    const perch = b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 18, 10), bark)); perch.rotation.z = Math.PI / 2 - 0.12; perch.position.set(7, 2, -14);
    const leaf = [toyMaterial(0x4c9a4a, { clearcoat: 0 }), toyMaterial(0x3b7f41, { clearcoat: 0 })];
    for (let i = 0; i < 34; i++) {
      const a = rnd(0, Math.PI * 2), r = rnd(13, 34), l = b.add(new THREE.Mesh(new THREE.SphereGeometry(rnd(2.5, 5), 12, 8), leaf[i % 2]));
      l.position.set(Math.cos(a) * r, rnd(-24, -11), Math.sin(a) * r);
    }
    // Shiny things crows collect.
    b.ball(-2.5, 0.7, 3, 0xffc93c); b.barrel(3, 0.7, -2.5, 0xb8c0cc); b.crate(-3.5, 0.6, -2, 0.6, 0xd65a8a);

    // ---- crows ----
    const black = toyMaterial(0x23222e, { roughness: 0.6 }), beakMat = toyMaterial(0xf0a020), white = toyMaterial(0xffffff), red = toyMaterial(0xd82020);
    const makeCrow = (mama: boolean) => {
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ol = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; if (ol) withOutline(o, ol); g.add(o); return o; };
      add(new THREE.SphereGeometry(0.5, 24, 16), black, 0, 0.5, 0, 0.025).scale.set(0.9, 0.9, mama ? 1.4 : 1);
      add(new THREE.SphereGeometry(0.34, 24, 16), black, 0, 1.05, 0.35, 0.02);
      const beak = add(new THREE.ConeGeometry(0.13, 0.5, 12), beakMat, 0, 1.0, 0.82); beak.rotation.x = Math.PI / 2;
      for (const sx of [-1, 1]) {
        add(new THREE.SphereGeometry(0.11, 14, 10), white, sx * 0.16, 1.16, 0.6);
        add(new THREE.SphereGeometry(0.055, 10, 8), mama ? red : black, sx * 0.17, 1.16, 0.69);
        const leg = add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), beakMat, sx * 0.18, 0, 0); leg.castShadow = false;
      }
      if (mama) { const tail = add(new THREE.ConeGeometry(0.35, 0.9, 4), black, 0, 0.5, -0.9); tail.rotation.x = -Math.PI / 2; tail.scale.z = 0.3; }
      else for (const k of [-1, 0, 1]) { const tuft = add(new THREE.ConeGeometry(0.04, 0.25, 6), black, k * 0.07, 1.45, 0.3); tuft.rotation.z = -k * 0.5; } // baby fluff
      const wings = [-1, 1].map((sx) => {
        const w = new THREE.Group(); w.position.set(sx * 0.4, 0.65, 0); g.add(w);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), black); f.scale.set(mama ? 1.7 : 0.6, 0.12, 0.7); f.position.x = sx * (mama ? 0.8 : 0.25); f.castShadow = true; w.add(f);
        return w;
      });
      return { g, wings };
    };
    const PERCH = new THREE.Vector3(7, 2.6, -14);
    const mama = makeCrow(true); mama.g.scale.setScalar(2.2); mama.g.position.copy(PERCH); b.add(mama.g);

    // ---- eggs ----
    const eggTex = canvasTex(128, 128, (g) => {
      g.fillStyle = '#a9dcd0'; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#6f8f7a' : '#7a6a4c'; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    });
    const shellMat = toyMaterial(0xffffff, { map: eggTex, roughness: 0.45, side: THREE.DoubleSide });
    const BABY = 1.6; // how long a hatched baby crow stays
    type Egg = { g: THREE.Group; egg: THREE.Mesh; shell: THREE.Mesh; baby: { g: THREE.Group; wings: THREE.Group[] }; col: RAPIER.Collider; state: number; x: number; z: number; t: number; yaw: number }; // state: 0 empty, 1 egg, 2 hatched
    const eggs: Egg[] = Array.from({ length: MAX_EGGS }, () => {
      const g = b.add(new THREE.Group());
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20), shellMat); egg.scale.set(1, 1.35, 1); egg.position.y = 0.65; egg.castShadow = true; withOutline(egg, 0.02); g.add(egg);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), shellMat); shell.position.y = 0.5; g.add(shell);
      const baby = makeCrow(false); g.add(baby.g);
      const col = physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.15, 0.48).setTranslation(0, -40, 0).setCollisionGroups(worldGroups()), physics.ground);
      col.setEnabled(false); b.colliders.push(col);
      g.visible = false;
      return { g, egg, shell, baby, col, state: 0, x: 0, z: 0, t: 0, yaw: 0 };
    });
    const broken = new Map<Fighter, number>(); // eggs each fighter has broken this round
    let eggT = 0, lastRt = 0, started = false;
    let hunt: { list: Fighter[]; t: number } | null = null; // Mama Crow is after these
    let goingHome = false;

    const layEgg = (alive: Fighter[]) => {
      const e = eggs.find((x) => x.state === 0);
      if (!e) return;
      // Somewhere clear of fighters and other eggs.
      for (let k = 0; k < 20; k++) {
        const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * (R - 2);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (eggs.some((o) => o.state && Math.hypot(o.x - x, o.z - z) < 2) || alive.some((f) => { const p = f.pos(); return Math.hypot(p.x - x, p.z - z) < 1.3; })) continue;
        e.state = 1; e.x = x; e.z = z; e.t = 0; e.yaw = rnd(0, 6);
        e.col.setTranslationWrtParent({ x, y: 0.63, z }); e.col.setEnabled(true);
        return;
      }
    };
    const clearEgg = (e: Egg) => { e.state = 0; e.col.setEnabled(false); };

    const draw = (t: number) => {
      for (const e of eggs) {
        e.g.visible = e.state > 0;
        if (!e.state) continue;
        e.g.position.set(e.x, 0, e.z);
        const grow = e.state === 1 ? Math.min(1, e.t / 0.4) : 1;
        e.g.scale.setScalar(Math.max(0.01, grow));
        e.egg.visible = e.state === 1;
        e.egg.rotation.z = Math.sin(t * 3 + e.x) * 0.05;
        e.shell.visible = e.baby.g.visible = e.state === 2;
        e.baby.g.rotation.set(Math.max(0, Math.sin(e.t * 16)) * 0.5, e.yaw, 0); // pecking
        e.baby.g.position.y = 0.2 + Math.abs(Math.sin(e.t * 9)) * 0.35;
        e.baby.g.scale.setScalar(Math.max(0.01, Math.min(1, e.t / 0.12, (BABY - e.t) / 0.3)));
        e.baby.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(t * 30) * 0.7; });
      }
      const flying = mama.g.position.distanceTo(PERCH) > 0.3;
      mama.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (flying ? Math.sin(t * 16) * 0.8 : -1.1); w.scale.x = flying ? 1 : 0.6; });
    };
    const flyTo = (to: THREE.Vector3, speed: number, dt: number) => {
      const d = to.clone().sub(mama.g.position), len = d.length();
      if (len > 0.01) {
        mama.g.position.addScaledVector(d, Math.min(1, (speed * dt) / len));
        if (Math.hypot(d.x, d.z) > 0.1) mama.g.rotation.y = Math.atan2(d.x, d.z);
      }
      return len;
    };

    return {
      id: 'nest', name: "Crow's Nest", killY: -9, center: new THREE.Vector3(0, 0, 0), props: b.props,
      movers: [mama.g],
      state: { eggs, broken },
      spawns: ringSpawns(15, 5.5),
      edgeDist: (p) => R - Math.hypot(p.x, p.z),
      outMsg: (v, by, how) => (how === 'crow' ? `🐦‍⬛ Mama Crow got ${v} for breaking the most eggs!` : by ? `${by} kicked ${v} out of the nest!` : `${v} fell out of the nest!`),
      netState: () => eggs.flatMap((e) => [e.state, e.x, e.z, e.t, e.yaw]),
      applyNetState: (a) => eggs.forEach((e, i) => { e.state = a[i * 5] ?? 0; e.x = a[i * 5 + 1] ?? 0; e.z = a[i * 5 + 2] ?? 0; e.t = a[i * 5 + 3] ?? 0; e.yaw = a[i * 5 + 4] ?? 0; }),
      update(dt, t, fighters, fx) {
        draw(t);
        if (!fighters.length) return; // joined players: the host says what happens
        const alive = fighters.filter((f) => f.alive && !f.removed), rt = fx.roundTime();
        if (rt < lastRt - 1) { for (const e of eggs) clearEgg(e); broken.clear(); hunt = null; goingHome = true; started = false; } // a new Horde wave
        lastRt = rt;
        for (const e of eggs) if (e.state) { e.t += dt; if (e.state === 2 && e.t > BABY) clearEgg(e); }
        for (const pr of b.props) if (pr.rb.translation().y < -10) { pr.rb.setTranslation({ x: 0, y: 4, z: 0 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        if (goingHome && !hunt && flyTo(PERCH, 14, dt) < 0.2) { goingHome = false; mama.g.rotation.y = -0.45; }
        if (rt <= 3 || fx.calm()) return; // nothing during the countdown

        // Mama Crow on the hunt: one victim after another.
        if (hunt) {
          hunt.t += dt;
          hunt.list = hunt.list.filter((f) => f.alive && !f.removed);
          const f = hunt.list[0];
          if (!f) { hunt = null; goingHome = true; started = false; eggT = 2; return; } // then new eggs, and everyone starts again at zero
          if (hunt.t < 1.2) { mama.g.position.y = PERCH.y + Math.abs(Math.sin(hunt.t * 12)) * 0.5; return; } // hopping mad
          const p = f.pos();
          if (flyTo(p.clone().setY(p.y + 0.3), 17, dt) < 1) {
            fx.burst(p, 0x23222e, 24);
            f.applyImpulseAll(new THREE.Vector3(rnd(-3, 3), 14, -4));
            fx.eliminate(f, 'crow');
          }
          return;
        }

        // Eggs keep appearing: three to start with, then one every few seconds.
        if (!started) {
          eggT -= dt;
          if (eggT > 0) return;
          started = true; broken.clear(); eggT = 5;
          for (let i = 0; i < 3; i++) layEgg(alive);
        }
        eggT -= dt;
        if (eggT <= 0) { eggT = 5; layEgg(alive); }

        // Punch, kick or headbutt an egg: it pops open and the baby crow knocks you out.
        let hit = false;
        for (const f of alive) {
          const e = f.strikePoints().map((sp) => eggs.find((x) => x.state === 1 && x.t > 0.4 && Math.hypot(sp.x - x.x, sp.z - x.z) < 0.8 && sp.y < 1.6)).find(Boolean);
          if (!e) continue;
          hit = true;
          const p = f.pos(), dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1;
          e.state = 2; e.t = 0; e.yaw = Math.atan2(dx, dz); e.col.setEnabled(false);
          broken.set(f, (broken.get(f) ?? 0) + 1);
          fx.burst(new THREE.Vector3(e.x, 0.8, e.z), 0xa9dcd0, 16); fx.sound('chomp');
          if (!f.isKO()) f.knockOut(2.5);
          f.applyImpulseAll(new THREE.Vector3((dx / d) * 3, 2.5, (dz / d) * 3));
        }
        // Every egg broken: Mama Crow goes after whoever still in has broken the most (everyone who's tied).
        if (hit && !eggs.some((e) => e.state === 1)) {
          const most = Math.max(0, ...alive.map((f) => broken.get(f) ?? 0));
          if (most > 0) {
            hunt = { list: alive.filter((f) => broken.get(f) === most), t: 0 };
            fx.announce('🐦‍⬛ All the eggs are broken! MAMA CROW IS ANGRY!'); fx.sound('horn'); fx.shake(0.5);
          }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 20. Record Scratch (a giant spinning record) ----------------

// Props that fall off a map with no floor come back on top (Record Scratch, Tipping Point).
function recycleProps(props: Prop[], belowY: number, at: () => THREE.Vector3) {
  for (const pr of props) {
    if (pr.broken || pr.rb.translation().y > belowY) continue; // broken props don't come back (user request)
    const p = at();
    pr.rb.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); pr.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}

const vinyl: ArenaDef = {
  id: 'vinyl', name: 'Record Scratch', hazard: 'A giant spinning record, and the needle arm sweeps across it: lie down or get scratched!',
  sky: [0x2a1550, 0xff7ac8, 0x5a2d7a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 10;                    // the record's radius
    const PIVOT = new THREE.Vector3(0, 0, -13), ARM_L = 26, ARM_BOTTOM = 1.1;
    // The record: one kinematic body turning round the middle (fighters on it are carried round, see fighter.ts).
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
    rb.userData = { kind: 'world' } satisfies BodyTag;
    b.bodies.push(rb);
    physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.2, R).setTranslation(0, -0.2, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
    const disc = new THREE.Group(); b.add(disc);
    const grooves = canvasTex(512, 512, (g) => {
      g.fillStyle = '#16121c'; g.fillRect(0, 0, 512, 512);
      for (let r = 250; r > 80; r -= 3) { g.strokeStyle = r % 9 ? '#231d2b' : '#2f2838'; g.lineWidth = 1.5; g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
      // The label: our own made-up record company, with a star so you can see it spin.
      g.fillStyle = '#ff5d73'; g.beginPath(); g.arc(256, 256, 78, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffd23f'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 18 : 42; g.lineTo(256 + Math.cos(a) * rr, 200 + Math.sin(a) * rr * 0.6 + 10); }
      g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('KO RECORDS', 256, 300);
      g.font = 'bold 16px sans-serif'; g.fillText('side B · 33⅓', 256, 322);
    });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.4, 96), [
      toyMaterial(0x16121c, { roughness: 0.3, clearcoat: 0.8 }), toyMaterial(0xffffff, { map: grooves, roughness: 0.35, clearcoat: 0.9 }), toyMaterial(0x16121c),
    ]);
    top.position.y = -0.2; top.castShadow = true; top.receiveShadow = true; withOutline(top, 0.05); disc.add(top);
    // The spindle in the middle (doesn't turn: something to hold on to).
    const spindle = b.cylinder(0, 0.45, 0, 0.3, 0.9, toyMaterial(0xd9dde3, { metalness: 0.7, roughness: 0.25 }), 20);
    withOutline(spindle, 0.03);
    // The turntable underneath and the table far below (nothing to land on: fall off and you're out).
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(30, 3, 26, 3, 0.4), toyMaterial(0x9b6b43, { map: patternTexture('#a8764b', '#93653f', 6, 0.04, 'planks'), roughness: 0.7, clearcoat: 0.2 }));
    plinth.position.set(0, -7.5, -1.5); plinth.receiveShadow = true; b.add(plinth);
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.6, 5.6, 64), toyMaterial(0xb8bec8, { metalness: 0.6, roughness: 0.3 }));
    platter.position.y = -3.2; b.add(platter);
    for (const [x, z, c] of [[11.5, 9, 0x4dabf7], [13, 9, 0x7cd67c], [14.5, 9, 0xffd23f]] as const) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 24), toyMaterial(c)); knob.position.set(x, -5.8, z); b.add(knob);
    }
    // Disco lights in the sky.
    const lights: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.8, 12, 8), new THREE.MeshBasicMaterial({ color: [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c, 0xc77dff][i % 5] }));
      const a = (i / 14) * Math.PI * 2;
      m.position.set(Math.cos(a) * 30, 6 + Math.random() * 10, Math.sin(a) * 22 - 14); b.add(m); lights.push(m);
    }
    // The needle arm: a long bar from a post behind the record that sweeps across it at chest height.
    const arm = new THREE.Group(); arm.position.copy(PIVOT); b.add(arm);
    const metal = toyMaterial(0xe3e6ea, { metalness: 0.75, roughness: 0.25 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 3, 24), toyMaterial(0x30343c, { metalness: 0.5 })); post.position.set(0, -0.4, 0); arm.add(post);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, ARM_L, 16), metal);
    bar.rotation.z = Math.PI / 2; bar.position.set(ARM_L / 2, ARM_BOTTOM + 0.16, 0); bar.castShadow = true; withOutline(bar, 0.03); arm.add(bar);
    const head = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.5, 0.9, 3, 0.1), toyMaterial(0x30343c)); head.position.set(ARM_L, ARM_BOTTOM + 0.1, 0); arm.add(head);
    const glow = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), glow); lamp.position.set(0, 1.4, 0); arm.add(lamp);
    // The arm points along local +x; angle 0 = resting to the right of the post, π = to the left. Sweeping goes past
    // π/2 (pointing at the camera, straight across the middle of the record).
    const sweep = { state: 'wait' as 'wait' | 'warn' | 'run', timer: 9, from: 0, to: Math.PI, ang: 0, prev: 0, t: 0, id: 0, passes: 0, hit: new Set<number>() };
    const setArm = (a: number) => { arm.rotation.y = -a; }; // rotation.y = -a turns +x toward +z as a grows
    setArm(0);
    // A few things to fight with.
    b.ball(-3, 0.6, 2, 0x4dabf7); b.ball(4, 0.6, -2, 0xffd23f); b.crate(2.5, 0.5, 4.5); b.crate(-5, 0.5, -3, 0.6);
    let spin = 0;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
    const armAngleOf = (p: THREE.Vector3) => Math.atan2(p.z - PIVOT.z, p.x - PIVOT.x); // 0 = right, π/2 = toward the camera
    return {
      state: { sweep },
      movers: [disc, arm],
      id: 'vinyl', name: 'Record Scratch', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 6),
      edgeDist: (p) => R - Math.hypot(p.x, p.z),
      outMsg: (v, by) => (by ? `${by} spun ${v} right off the record!` : `${v} flew off the record!`),
      duckNow: (p) => (sweep.state !== 'wait' && Math.hypot(p.x - PIVOT.x, p.z - PIVOT.z) < ARM_L + 1 ? 100 + sweep.id : 0),
      update(dt, t, fighters, fx) {
        for (const [i, m] of lights.entries()) m.position.y += Math.sin(t * 2 + i) * dt * 0.6;
        if (!fighters.length) return; // online players mirror the host (the movers carry the record and the arm)
        // The record turns, a little faster as the round goes on.
        const w = Math.min(0.75, 0.3 + fx.roundTime() * 0.004);
        spin += w * dt;
        q.setFromAxisAngle(up, spin);
        rb.setNextKinematicRotation(q);
        disc.quaternion.copy(q);
        // The needle arm: wait, warn (lamp flashes), then sweep across the record from one side to the other.
        sweep.timer -= dt;
        if (sweep.state === 'wait' && sweep.timer <= 0) {
          sweep.state = 'warn'; sweep.timer = 1.6;
          fx.announce('🎵 Needle coming: lie down!'); fx.sound('horn');
        } else if (sweep.state === 'warn') {
          glow.opacity = Math.sin(t * 20) > 0 ? 1 : 0.2;
          if (sweep.timer <= 0) { sweep.state = 'run'; sweep.t = 0; sweep.id++; sweep.hit.clear(); fx.sound('whoosh'); }
        }
        if (sweep.state === 'run') {
          sweep.t += dt / 1.7;
          const k = Math.min(1, sweep.t), e = k * k * (3 - 2 * k);
          sweep.prev = sweep.ang;
          sweep.ang = sweep.from + (sweep.to - sweep.from) * e;
          const lo = Math.min(sweep.prev, sweep.ang) - 0.03, hi = Math.max(sweep.prev, sweep.ang) + 0.03;
          const dir = Math.sign(sweep.to - sweep.from);
          for (const f of fighters) {
            if (!f.alive || f.removed || sweep.hit.has(f.id)) continue;
            const hp = f.headPos(), bp = f.pos();
            const tall = Math.max(hp.y + 0.2, bp.y + 0.25);
            const a = armAngleOf(bp), d = Math.hypot(bp.x - PIVOT.x, bp.z - PIVOT.z);
            if (a > lo && a < hi && d < ARM_L + 0.6 && tall > ARM_BOTTOM && bp.y < ARM_BOTTOM + 1.6) {
              sweep.hit.add(f.id);
              fx.burst(hp.clone(), 0xffffff, 14); fx.shake(0.45); fx.sound('crush');
              if (!f.isKO()) f.knockOut(2.5);
              // Shoved along the way the arm is going (sideways to it), and up.
              const ta = a + dir * Math.PI / 2;
              f.applyImpulseAll(tmp.set(Math.cos(ta) * 9, 4, Math.sin(ta) * 9));
              fx.feed(`🎵 ${f.name} got scratched by the needle!`); fx.achieve(f, 'scratched');
            }
          }
          for (const pr of b.props) {
            const tp = pr.rb.translation(), pp = new THREE.Vector3(tp.x, tp.y, tp.z), a = armAngleOf(pp);
            if (a > lo && a < hi && pp.distanceTo(PIVOT) < ARM_L && tp.y + 0.4 > ARM_BOTTOM) { const ta = a + dir * Math.PI / 2; pr.rb.applyImpulse({ x: Math.cos(ta) * 6 * pr.rb.mass(), y: 1.5 * pr.rb.mass(), z: Math.sin(ta) * 6 * pr.rb.mass() }, true); }
          }
          if (k >= 1) {
            sweep.state = 'wait'; sweep.passes++; glow.opacity = 0;
            sweep.timer = Math.max(6, 13 - sweep.passes * 0.8);
            [sweep.from, sweep.to] = [sweep.to, sweep.from]; // next time it sweeps back the other way
          }
        }
        setArm(sweep.ang);
        recycleProps(b.props, -8, () => new THREE.Vector3((Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 21. Tipping Point (a giant seesaw above the clouds) ----------------

const seesaw: ArenaDef = {
  id: 'seesaw', name: 'Tipping Point', hazard: 'A giant seesaw that tips toward wherever the weight is: crowd one end and down it goes!',
  sky: [0x5aa9ff, 0xfff1d6, 0xd6ecff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const L = 24, W = 7, MAX = 0.34; // plank length and width; steepest tilt (about 19°)
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
    rb.userData = { kind: 'world' } satisfies BodyTag;
    b.bodies.push(rb);
    const col = (hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(1).setCollisionGroups(worldGroups()), rb);
    col(L / 2, 0.3, W / 2, 0, -0.3, 0);       // the plank
    col(1.1, 0.2, W / 2, 0, 0.2, 0);          // a hump over the pivot in the middle
    col(0.15, 0.25, W / 2, L / 2 - 0.15, 0.25, 0); col(0.15, 0.25, W / 2, -L / 2 + 0.15, 0.25, 0); // low lips at both ends
    const plank = new THREE.Group(); b.add(plank);
    const wood = patternTexture('#e0a458', '#c98b43', 8, 0.04, 'planks'); wood.repeat.set(4, 1.2);
    const deck = new THREE.Mesh(new RoundedBoxGeometry(L, 0.6, W, 3, 0.12), toyMaterial(0xffffff, { map: wood, roughness: 0.75, clearcoat: 0.1 }));
    deck.position.y = -0.3; deck.castShadow = true; deck.receiveShadow = true; withOutline(deck, 0.04); plank.add(deck);
    const red = toyMaterial(0xff5d73), blue = toyMaterial(0x4dabf7), yellow = toyMaterial(0xffd23f);
    const hump = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.4, W, 3, 0.1), yellow); hump.position.y = 0.2; withOutline(hump, 0.03); plank.add(hump);
    for (const sx of [-1, 1]) {
      const lip = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.5, W, 3, 0.08), sx < 0 ? red : blue); lip.position.set(sx * (L / 2 - 0.15), 0.25, 0); withOutline(lip, 0.03); plank.add(lip);
      // Seesaw handles, like a playground one (only for looks: too high and thin to matter).
      const hand = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.09, 8, 20, Math.PI), sx < 0 ? red : blue); hand.position.set(sx * (L / 2 - 2.2), 0, 0); hand.rotation.y = Math.PI / 2; plank.add(hand);
    }
    // The pivot underneath (no collider) on a pillar of rock that goes down into the clouds.
    const tri = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.4, 3.2, 4), toyMaterial(0x7c5cff)); tri.position.y = -2.2; tri.rotation.y = Math.PI / 4; b.add(tri);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, W + 0.8, 16), toyMaterial(0xd9dde3, { metalness: 0.7, roughness: 0.3 })); axle.rotation.x = Math.PI / 2; axle.position.y = -0.65; b.add(axle);
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.5, 30, 10), toyMaterial(0x9a8f86, { roughness: 0.95, clearcoat: 0 })); rock.position.y = -18.8; b.add(rock);
    // Clouds below and around.
    const cloud = toyMaterial(0xffffff, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 40;
      const c = new THREE.Mesh(new THREE.SphereGeometry(2.5 + Math.random() * 3.5, 14, 10), cloud);
      c.scale.y = 0.55; c.position.set(Math.cos(a) * r, -14 - Math.random() * 4, Math.sin(a) * r * 0.8 - 4); b.add(c);
    }
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(3 + Math.random() * 2, 14, 10), cloud);
      c.scale.y = 0.5; c.position.set((Math.random() - 0.5) * 70, 4 + Math.random() * 8, -30 - Math.random() * 10); b.add(c);
    }
    // Loose stuff: barrels roll downhill, and a heavy bowling ball whose weight tips the seesaw too.
    b.barrel(-4, 0.7, -1.5); b.barrel(5, 0.7, 1.8, 0xd6372e); b.crate(-8, 0.5, 1.5); b.crate(8.5, 0.5, -1.8, 0.6);
    const bowl = b.reskin(b.ball(2, 0.7, 0), PM.bowlingBall(0.4, 0x2b2b3a)); bowl.rb.collider(0).setMass(6); bowl.rb.collider(0).setRestitution(0.1);
    let tilt = 0, wobble = 0, warned = false;
    const q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), local = new THREE.Vector3();
    // A point in the plank's own frame (x along it, y up from its top).
    const toLocal = (p: THREE.Vector3) => local.copy(p).applyAxisAngle(zAxis, -tilt);
    return {
      state: { get tilt() { return tilt; } },
      movers: [plank],
      id: 'seesaw', name: 'Tipping Point', killY: -9, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [-9, -6, -3, 3, 6, 9, -7.5, 7.5, -4.5, 4.5, -1.5, 1.5, -10.5, 10.5, 0].map((x, i) => new THREE.Vector3(x, 0.3, i % 2 ? 1.6 : -1.6)),
      edgeDist: (p) => { const l = toLocal(p); return Math.min(L / 2 - Math.abs(l.x), W / 2 - Math.abs(l.z)); },
      outMsg: (v, by) => (by ? `${by} tipped ${v} into the clouds!` : `${v} slid off the seesaw!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) { tilt = 2 * Math.atan2(plank.quaternion.z, plank.quaternion.w); return; } // online: the plank is a mover
        // Weight on each side: every fighter standing on the plank counts 1 times how far out they are, props by their mass.
        let torque = 0;
        const on = (p: THREE.Vector3) => { const l = toLocal(p); return Math.abs(l.x) < L / 2 && Math.abs(l.z) < W / 2 + 0.3 && l.y > -1 && l.y < 3.5 ? l.x : null; };
        for (const f of fighters) { if (!f.alive || f.removed) continue; const x = on(f.pos()); if (x !== null) torque += x * f.totalMass / 6; }
        for (const pr of b.props) { const tp = pr.rb.translation(), x = on(new THREE.Vector3(tp.x, tp.y, tp.z)); if (x !== null) torque += x * pr.rb.mass() / 4; }
        // More touchy as the round goes on, with a slow wobble of its own so it never sits quite still.
        const touch = 0.011 * (1 + fx.roundTime() / 60);
        wobble = Math.sin(t * 0.37) * 0.05 + Math.sin(t * 0.9) * 0.02;
        const want = THREE.MathUtils.clamp(-torque * touch + wobble, -MAX, MAX);
        const rate = 0.22; // radians a second it can turn
        tilt += THREE.MathUtils.clamp(want - tilt, -rate * dt, rate * dt);
        if (Math.abs(tilt) > MAX * 0.85 && !warned) { warned = true; fx.announce('⚖️ It\'s tipping right over!'); }
        if (Math.abs(tilt) < MAX * 0.4) warned = false;
        q.setFromAxisAngle(zAxis, tilt);
        rb.setNextKinematicRotation(q);
        plank.quaternion.copy(q);
        recycleProps(b.props, -12, () => new THREE.Vector3((Math.random() - 0.5) * 4, 4, (Math.random() - 0.5) * 3));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 22. Prize Grab (inside a giant claw machine) ----------------

const clawgame: ArenaDef = {
  id: 'claw', name: 'Prize Grab', hazard: 'You\'re the prizes! The claw picks someone (red ring): run! Grabbed? Down the prize chute. Miss? It takes a toy from the floor and leaves a hole',
  sky: [0xff9ad5, 0xfff0fa, 0xffc4e6],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 18, D = 13.5, TOP_Y = 8.5, CELL = 1.5, COLS = 12, ROWS = 9;
    const CHUTE: Rect = { x: W / 2 - CELL, z: -D / 2 + CELL, w: CELL * 2, d: CELL * 2 }; // the prize chute: a hole in the back right corner
    // The floor is a jumble of giant toys (user request): ABC blocks, building bricks with studs, plush cushions with
    // button eyes and ball-pit trays, in random sizes (1×1 up to 3×2 squares of 1.5 m) and heights, laid out at random
    // every round. Each toy is its own collider, so the claw can take one and leave a hole. Online players build the same
    // layout from the host's seed (sent first in netState).
    type Piece = { x: number; z: number; w: number; d: number; h: number; g: THREE.Group; col: RAPIER.Collider | null; gone: boolean };
    let pieces: Piece[] = [];
    let seed = 1 + Math.floor(Math.random() * 1e6);
    const LETTERS = ['A', 'B', 'C', 'K', 'O', '★'], blockCols = ['#ff5d73', '#4dabf7', '#7cd67c', '#ffd23f', '#c77dff', '#ff9f43'];
    const letterMats = LETTERS.map((L, k) => toyMaterial(0xffffff, { roughness: 0.5, map: canvasTex(128, 128, (g) => {
      g.fillStyle = blockCols[k]; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(8, 8, 112, 112);
      g.fillStyle = '#fff'; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L, 64, 70);
    }) }));
    const brickMats = [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c, 0xc77dff, 0xff9f43].map((col) => toyMaterial(col, { roughness: 0.3, clearcoat: 0.6 }));
    const plushMats = [0xffb3c7, 0xa3d8ff, 0xc7f2a4, 0xfff1a8, 0xd7b8ff].map((col) => toyMaterial(col, { roughness: 0.95, clearcoat: 0 }));
    const trayMats = [0x30a0c0, 0x2bb673, 0xe0567a].map((col) => toyMaterial(col, { roughness: 0.5 })), eyeMat = toyMaterial(0x1a1426);
    const ballMats = [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c].map((col) => toyMaterial(col, { roughness: 0.3 }));
    const studGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16), ballGeo = new THREE.SphereGeometry(0.2, 12, 8), eyeGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const floorRoot = new THREE.Group(); b.add(floorRoot);
    // A toy w × d squares, its top h above the floor line (its bottom 1 m below it).
    const makeToy = (w: number, d: number, h: number, rnd: () => number) => {
      const g = new THREE.Group();
      const sx = w * CELL, sz = d * CELL, H = 1 + h, cy = (h - 1) / 2;
      const type = Math.floor(rnd() * 4), pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
      const box = (mat: THREE.Material, r: number) => { const m = new THREE.Mesh(new RoundedBoxGeometry(sx - 0.04, H, sz - 0.04, 3, r), mat); m.position.y = cy; g.add(m); };
      if (type === 0) box(pick(letterMats), 0.08);
      else if (type === 1) {
        const mat = pick(brickMats); box(mat, 0.08);
        for (let i = 0; i < w * 2; i++) for (let k = 0; k < d * 2; k++) { const st = new THREE.Mesh(studGeo, mat); st.position.set(-sx / 2 + 0.375 + i * 0.75, h + 0.05, -sz / 2 + 0.375 + k * 0.75); g.add(st); }
      } else if (type === 2) {
        box(pick(plushMats), 0.3);
        for (const ex of [-0.2, 0.2]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(ex, h, 0.25); g.add(e); }
      } else {
        box(pick(trayMats), 0.08);
        for (let n = 0; n < w * d * 6; n++) { const bl = new THREE.Mesh(ballGeo, pick(ballMats)); bl.position.set((rnd() - 0.5) * (sx - 0.5), h - 0.08, (rnd() - 0.5) * (sz - 0.5)); g.add(bl); }
      }
      g.traverse((o) => { (o as THREE.Mesh).receiveShadow = true; });
      return g;
    };
    const clearFloor = () => {
      for (const pc of pieces) if (pc.col && physics.world.getCollider(pc.col.handle)) physics.world.removeCollider(pc.col, false);
      floorRoot.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry !== studGeo && m.geometry !== ballGeo && m.geometry !== eyeGeo) m.geometry.dispose(); });
      floorRoot.clear(); pieces = [];
    };
    const buildFloor = (sd: number) => {
      clearFloor(); seed = sd;
      let st = sd >>> 0;
      const rnd = () => { st = (st + 0x6d2b79f5) >>> 0; let x = Math.imul(st ^ (st >>> 15), 1 | st); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      const used: boolean[][] = Array.from({ length: COLS }, () => new Array(ROWS).fill(false));
      const chuteCell = (i: number, k: number) => { const x = -W / 2 + CELL / 2 + i * CELL, z = -D / 2 + CELL / 2 + k * CELL; return Math.abs(x - CHUTE.x) < CHUTE.w / 2 && Math.abs(z - CHUTE.z) < CHUTE.d / 2; };
      const SIZES: [number, number][] = [[1, 1], [1, 1], [1, 2], [2, 1], [2, 2], [2, 2], [3, 1], [1, 3], [2, 3], [3, 2]];
      const HEIGHTS = [0, 0, 0, 0.15, 0.3, 0.45];
      const order: [number, number][] = [];
      for (let i = 0; i < COLS; i++) for (let k = 0; k < ROWS; k++) order.push([i, k]);
      for (let n = order.length - 1; n > 0; n--) { const j = Math.floor(rnd() * (n + 1)); [order[n], order[j]] = [order[j], order[n]]; }
      for (const [i, k] of order) {
        if (used[i][k] || chuteCell(i, k)) continue;
        const sizes = [...SIZES].sort(() => rnd() - 0.5);
        let [w, d] = [1, 1];
        for (const [sw, sd2] of sizes) {
          let ok = i + sw <= COLS && k + sd2 <= ROWS;
          for (let a2 = 0; ok && a2 < sw; a2++) for (let c2 = 0; ok && c2 < sd2; c2++) if (used[i + a2][k + c2] || chuteCell(i + a2, k + c2)) ok = false;
          if (ok) { [w, d] = [sw, sd2]; break; }
        }
        for (let a2 = 0; a2 < w; a2++) for (let c2 = 0; c2 < d; c2++) used[i + a2][k + c2] = true;
        const h = HEIGHTS[Math.floor(rnd() * HEIGHTS.length)];
        const x = -W / 2 + (i + w / 2) * CELL, z = -D / 2 + (k + d / 2) * CELL;
        const g = makeToy(w, d, h, rnd); g.position.set(x, 0, z); floorRoot.add(g);
        const col = physics.world.createCollider(RAPIER.ColliderDesc.cuboid((w * CELL) / 2, (1 + h) / 2, (d * CELL) / 2).setTranslation(x, (h - 1) / 2, z).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground);
        pieces.push({ x, z, w: w * CELL, d: d * CELL, h, g, col, gone: false });
      }
    };
    buildFloor(seed);
    const removePiece = (pc: Piece) => {
      if (pc.col && physics.world.getCollider(pc.col.handle)) physics.world.removeCollider(pc.col, true);
      pc.col = null; pc.gone = true; pc.g.visible = false;
    };
    const pieceAt = (x: number, z: number) => pieces.find((pc) => !pc.gone && Math.abs(pc.x - x) < pc.w / 2 && Math.abs(pc.z - z) < pc.d / 2) ?? null;
    const topAt = (x: number, z: number) => pieceAt(x, z)?.h ?? 0;
    // The toy the claw is carrying (one look for all: a pink plush block), out of sight when it isn't carrying one.
    const carried = makeToy(1, 1, 0, Math.random); carried.position.set(0, -100, 0); b.add(carried);
    let toyFallV = 0;
    room(b, W, D, toyMaterial(0xc77dff, { roughness: 0.5 }), toyMaterial(0xffd23f));
    // Striped hazard lip round the two open sides of the chute, low enough to be thrown over.
    const stripe = canvasTex(128, 16, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#1a1426' : '#ffd23f'; g.fillRect(i * 16, 0, 16, 16); } });
    stripe.wrapS = THREE.RepeatWrapping; stripe.repeat.set(3, 1);
    const lipMat = toyMaterial(0xffffff, { map: stripe });
    b.box(CHUTE.x - CHUTE.w / 2 - 0.1, 0.15, CHUTE.z, 0.2, 0.3, CHUTE.d, lipMat);
    b.box(CHUTE.x, 0.15, CHUTE.z + CHUTE.d / 2 + 0.1, CHUTE.w + 0.4, 0.3, 0.2, lipMat);
    const chuteGlow = new THREE.Mesh(new THREE.PlaneGeometry(CHUTE.w, CHUTE.d), new THREE.MeshBasicMaterial({ color: 0x1a1426 }));
    chuteGlow.rotation.x = -Math.PI / 2; chuteGlow.position.set(CHUTE.x, -3, CHUTE.z); b.add(chuteGlow);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(256, 76, (g) => {
      g.fillStyle = '#ff5d73'; g.fillRect(0, 0, 256, 76); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('PRIZES ↓', 128, 54);
    }) }));
    sign.position.set(CHUTE.x, 3.6, -D / 2 + 0.02); b.add(sign);
    // The machine's glass front and roof frame (looks only: the room keeps you in).
    const frame = toyMaterial(0xff5d73);
    for (const x of [-W / 2 - 0.25, W / 2 + 0.25]) b.box(x, TOP_Y / 2 + 1, D / 2 + 0.25, 0.5, TOP_Y + 2, 0.5, frame, { collide: false });
    b.box(0, TOP_Y + 1.6, -D / 2 - 0.25, W + 1, 2.2, 0.5, frame, { collide: false });
    const rail = toyMaterial(0xd9dde3, { metalness: 0.7, roughness: 0.3 });
    b.box(0, TOP_Y + 0.6, -D / 2 + 0.4, W, 0.3, 0.3, rail, { collide: false });
    // Giant soft toys lying around: plush balls and boxes to throw.
    const pastel = [0xffb3c7, 0xa3d8ff, 0xc7f2a4, 0xfff1a8, 0xd7b8ff];
    [[-6, 3], [-3, -3.5], [2.5, 3.5], [5, -1], [-7.5, -2]].forEach(([x, z], i) => b.ball(x, 0.6, z, pastel[i]));
    b.crate(-1, 0.5, 4.5, 0.8, 0xffb3c7); b.crate(6.5, 0.5, 4, 0.7, 0xa3d8ff);
    // The claw: a hub, a cable up to the rail, and three prongs that open and close.
    const claw = new THREE.Group(); b.add(claw);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.7, 20), rail); withOutline(hub, 0.03); claw.add(hub);
    const prongs: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const pg = new THREE.Group(); pg.rotation.y = (i / 3) * Math.PI * 2; claw.add(pg);
      const hinge = new THREE.Group(); hinge.position.set(0.5, -0.25, 0); pg.add(hinge);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.22), rail); upper.position.set(0.25, -0.5, 0); upper.rotation.z = 0.45; hinge.add(upper);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.22), rail); tip.position.set(0.35, -1.25, 0); tip.rotation.z = -0.5; hinge.add(tip);
      prongs.push(hinge);
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), toyMaterial(0x30343c)); b.add(cable);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const marker = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 40), ringMat); marker.rotation.x = -Math.PI / 2; marker.position.set(0, -100, 0); b.add(marker);
    type ClawState = 'roam' | 'aim' | 'drop' | 'lift' | 'carry' | 'release' | 'home';
    const c = { toy: false, toyFalling: false, state: 'roam' as ClawState, timer: 7, pos: new THREE.Vector3(0, TOP_Y - 1, 0), goal: new THREE.Vector3(0, TOP_Y - 1, 0), victim: null as Fighter | null, target: null as Fighter | null, open: 1, slipAt: -1, drops: 0 };
    const chuteDrop = new Set<number>(); // fighters dropped over the chute: out when they fall in
    const MIN_X = -W / 2 + 1.5, MAX_X = W / 2 - 1.5, MIN_Z = -D / 2 + 1.5, MAX_Z = D / 2 - 1.5;
    const randomGoal = () => c.goal.set(MIN_X + Math.random() * (MAX_X - MIN_X), TOP_Y - 1, MIN_Z + Math.random() * (MAX_Z - MIN_Z));
    const moveToward = (to: THREE.Vector3, speed: number, dt: number) => {
      const d = to.clone().sub(c.pos), len = d.length();
      if (len < 1e-3) return true;
      c.pos.addScaledVector(d, Math.min(1, (speed * dt) / len));
      return len < speed * dt + 0.02;
    };
    const tmp = new THREE.Vector3();
    const inChute = (p: THREE.Vector3) => Math.abs(p.x - CHUTE.x) < CHUTE.w / 2 && Math.abs(p.z - CHUTE.z) < CHUTE.d / 2;
    return {
      state: { claw: c },
      movers: [claw, cable, marker, carried],
      id: 'claw', name: 'Prize Grab', killY: -6, center: new THREE.Vector3(-1, 0, 0.5), props: b.props, indoor: true,
      spawns: ringSpawns(15, 4.5, 0.1, -1.5, 0.8).map((p) => p.setY(topAt(p.x, p.z) + 0.1)),
      // Deadly: the chute, holes the claw left, and while the claw is aiming, the red ring (bots run from it).
      edgeDist: (p) => {
        let d = rectDist(p, CHUTE);
        for (const pc of pieces) if (pc.gone) d = Math.min(d, rectDist(p, { x: pc.x, z: pc.z, w: pc.w, d: pc.d }));
        if ((c.state === 'aim' || c.state === 'drop') && marker.position.y > -50) d = Math.min(d, Math.hypot(p.x - marker.position.x, p.z - marker.position.z) - 1.6);
        return d;
      },
      ignore: (f) => f === c.victim || chuteDrop.has(f.id), // the claw's catch: bots don't all chase it to the chute
      outMsg: (v, by, how) => (how === 'claw' ? `🧸 ${v} got won by the claw!` : by ? `${by} posted ${v} down the prize chute!` : `${v} fell down the prize chute!`),
      update(dt, t, fighters, fx) {
        const host = fighters.length > 0;
        if (host) {
          c.timer -= dt;
          const alive = fighters.filter((f) => f.alive && !f.removed);
          switch (c.state) {
            case 'roam': // wander about above everyone, then pick someone
              if (moveToward(c.goal, 3, dt)) randomGoal();
              if (c.timer <= 0) {
                const pool = alive.filter((f) => !f.isKO() && f.pos().y > -0.5 && f.pos().y < 2.5 && !inChute(f.pos()));
                if (pool.length) {
                  c.target = pool[Math.floor(Math.random() * pool.length)];
                  c.state = 'aim'; c.timer = 2.2;
                  fx.announce(`🕹️ The claw is after ${c.target.name}!`); fx.sound('beep');
                } else c.timer = 2;
              }
              break;
            case 'aim': { // the red ring follows its pick, then stops still for the last half second
              const tp = c.target && c.target.alive && !c.target.removed ? c.target.pos() : null;
              if (tp && c.timer > 0.5) marker.position.set(tp.x, 0.05, tp.z);
              moveToward(tmp.set(marker.position.x, TOP_Y - 1, marker.position.z), 7, dt);
              ringMat.opacity = Math.sin(t * 18) > 0 ? 0.95 : 0.45;
              if (c.timer <= 0) { c.state = 'drop'; fx.sound('whoosh'); }
              break;
            }
            case 'drop': { // down it comes, open
              c.open = Math.min(1, c.open + dt * 3);
              moveToward(tmp.set(marker.position.x, 1.9, marker.position.z), 7, dt);
              if (c.pos.y <= 1.95) {
                // Grab whoever's right under it (standing or knocked out).
                let best: Fighter | null = null, bd = 1.25;
                for (const f of alive) {
                  const p = f.pos(), d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
                  if (d < bd && p.y < 2.2) { bd = d; best = f; }
                }
                c.victim = best; c.state = 'lift'; c.drops++;
                marker.position.y = -100;
                if (best) {
                  best.knockOut(6);
                  fx.burst(best.headPos(), 0xff9ad5, 16); fx.shake(0.35); fx.sound('crush');
                  // Claw machines are famous for losing their grip: sometimes it drops you on the way.
                  c.slipAt = Math.random() < 0.3 ? 0.3 + Math.random() * 0.5 : -1;
                } else {
                  // Missed everyone: it grabs the toy under it instead, and that leaves a hole in the floor (user request).
                  const cl = pieceAt(c.pos.x, c.pos.z);
                  if (cl) { removePiece(cl); c.toy = true; c.slipAt = -1; fx.burst(new THREE.Vector3(cl.x, 0.2, cl.z), 0xff9ad5, 12); fx.sound('whoosh'); fx.feed('🕹️ The claw missed and took a toy: watch the hole!'); }
                  else fx.feed('🕹️ The claw missed!');
                }
              }
              break;
            }
            case 'lift': // up to the top, then over to the chute
              c.open = Math.max(0, c.open - dt * 4);
              if (moveToward(tmp.set(c.pos.x, TOP_Y - 1, c.pos.z), 4, dt)) c.state = c.victim || c.toy ? 'carry' : 'home';
              break;
            case 'carry': {
              const goal = tmp.set(CHUTE.x, TOP_Y - 1, CHUTE.z);
              const start = Math.hypot(marker.position.x - CHUTE.x, marker.position.z - CHUTE.z) || 1;
              const left = Math.hypot(c.pos.x - CHUTE.x, c.pos.z - CHUTE.z);
              if (c.slipAt > 0 && 1 - left / start > c.slipAt) { c.slipAt = -1; c.victim = null; c.state = 'home'; fx.announce('🕹️ The claw slipped!'); break; }
              if (moveToward(goal, 3.2, dt)) { c.state = 'release'; c.timer = 0.6; }
              break;
            }
            case 'release':
              c.open = Math.min(1, c.open + dt * 4);
              if (c.victim) { chuteDrop.add(c.victim.id); c.victim = null; fx.sound('whoosh'); }
              if (c.toy) { c.toy = false; c.toyFalling = true; toyFallV = 0; }
              if (c.timer <= 0) c.state = 'home';
              break;
            case 'home':
              c.open = Math.max(0.4, c.open - dt);
              c.victim = null; c.toy = false;
              randomGoal(); c.state = 'roam'; c.timer = Math.max(4, 9 - c.drops * 0.6);
              break;
          }
          // Hold the victim up under the claw (pull every part toward the prongs).
          if (c.victim && (!c.victim.alive || c.victim.removed)) c.victim = null;
          if (c.victim) {
            if (c.victim.koT < 1) c.victim.knockOut(2);
            const hold = tmp.set(c.pos.x, c.pos.y - 1.6, c.pos.z);
            for (const part of c.victim.parts) {
              const p = part.rb.translation();
              part.rb.setLinvel({ x: (hold.x - p.x) * 8, y: (hold.y - p.y) * 8, z: (hold.z - p.z) * 8 }, true);
            }
          }
          // Anyone dropped into the chute by the claw is out (counted as won by the claw).
          for (const f of alive) if (chuteDrop.has(f.id) && f.pos().y < -1.5) { chuteDrop.delete(f.id); fx.achieve(f, 'grandprize'); fx.eliminate(f, 'claw'); }
          if (c.state !== 'aim' && c.state !== 'drop') marker.position.y = -100;
          claw.position.copy(c.pos);
          // The toy it took hangs under the claw, then drops down the chute.
          if (c.toy) carried.position.set(c.pos.x, c.pos.y - 1.9, c.pos.z);
          else if (c.toyFalling) { toyFallV += 20 * dt; carried.position.y -= toyFallV * dt; if (carried.position.y < -8) { c.toyFalling = false; carried.position.set(0, -100, 0); } }
          for (const h of prongs) h.rotation.z = -0.15 + c.open * 0.55;
        }
        // The cable from the rail down to the claw (everyone draws it from where the claw is).
        const len = Math.max(0.1, TOP_Y + 0.6 - claw.position.y);
        cable.scale.set(1, len, 1);
        cable.position.set(claw.position.x, claw.position.y + len / 2, claw.position.z);
      },
      netState: () => [seed, ...pieces.map((pc) => (pc.gone ? 1 : 0))],
      applyNetState: (a) => {
        if (a[0] && a[0] !== seed) buildFloor(a[0]); // same layout as the host
        pieces.forEach((pc, i) => { if (a[i + 1] === 1 && !pc.gone) removePiece(pc); });
      },
      dispose: () => { clearFloor(); b.dispose(); },
    };
  },
};

// ---------------- 23. Flipper Frenzy (a giant pinball table) ----------------

const pinball: ArenaDef = {
  id: 'pinball', name: 'Flipper Frenzy', hazard: 'A giant pinball table: bumpers bounce you, flippers whack you, and the drain between them is the way out',
  sky: [0x1a1040, 0x6a3cff, 0x2a1860],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 14, D = 22;
    const DRAIN: Rect = { x: 0, z: D / 2 - 0.7, w: 3.4, d: 1.4 }; // the gap between the flippers, open to the front edge
    // The playfield: dark blue with stars, arrows and circles painted on (our own design).
    const field = canvasTex(512, 512, (g) => {
      g.fillStyle = '#1c2a6b'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 40; i++) { g.fillStyle = ['#ffd23f', '#ff5d73', '#4dabf7', '#ffffff'][i % 4]; g.globalAlpha = 0.5; g.beginPath(); g.arc((i * 97) % 512, (i * 211) % 512, 3 + (i % 4), 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 0.35; g.strokeStyle = '#ffd23f'; g.lineWidth = 10;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(80 + i * 110, 420); g.lineTo(110 + i * 110, 360); g.lineTo(140 + i * 110, 420); g.stroke(); }
      g.globalAlpha = 1;
    });
    field.wrapS = field.wrapT = THREE.RepeatWrapping;
    floorWithHoles(b, W, D, [DRAIN], field);
    // Rails all round, low enough to throw people over, and slanted guides down to the flippers.
    const rail = toyMaterial(0xd9dde3, { metalness: 0.7, roughness: 0.25 }), RH = 0.7;
    b.box(-W / 2 - 0.15, RH / 2, 0, 0.3, RH, D, rail, { outline: true });
    b.box(W / 2 + 0.15, RH / 2, 0, 0.3, RH, D, rail, { outline: true });
    b.box(0, RH / 2, -D / 2 - 0.15, W + 0.6, RH, 0.3, rail, { outline: true });
    for (const sx of [-1, 1]) {
      b.box(sx * (W / 2 + DRAIN.w / 2) / 2, RH / 2, D / 2 + 0.15, W / 2 - DRAIN.w / 2, RH, 0.3, rail, { outline: true });
      const len = Math.hypot(2.4, 1.8);
      b.box(sx * 5.8, RH / 2, 8.5, len, RH, 0.3, toyMaterial(0xff5d73), { rotY: sx * Math.atan2(1.8, 2.4), outline: true });
    }
    // The backbox behind the table, with its lights.
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, 7), new THREE.MeshBasicMaterial({ map: canvasTex(512, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ff5d73'); gr.addColorStop(1, '#6a3cff'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#ffd23f'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.fillText('FLIPPER', 256, 110); g.fillText('FRENZY', 256, 185);
    }) }));
    back.position.set(0, 4, -D / 2 - 0.6); b.add(back);
    const bulbs: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 12; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffd23f }); bulbs.push(m); const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m); s.position.set(-W / 2 + 0.6 + i * ((W - 1.2) / 11), 7.7, -D / 2 - 0.5); b.add(s); }
    // Bumpers: touch one and it throws you off it.
    const bumpers = [[-2.6, -3], [2.6, -3], [0, -6.5], [-4, -8.5], [4, -8.5]].map(([x, z], i) => {
      const capMat = new THREE.MeshBasicMaterial({ color: [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c, 0xc77dff][i] });
      const body = b.cylinder(x, 0.45, z, 0.9, 0.9, toyMaterial(0xffffff, { roughness: 0.3 }), 28); withOutline(body, 0.03);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 28), capMat); cap.position.set(x, 0.95, z); b.add(cap);
      return { x, z, capMat, base: capMat.color.getHex(), flash: 0, cd: new Map<number, number>() };
    });
    // Flippers: kinematic bars on pivots that flick up now and then (sooner when someone's on them).
    const flippers = [-1, 1].map((side) => {
      const pivot = new THREE.Vector3(side * 4.6, 0, 9.4);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pivot.x, 0, pivot.z));
      rb.userData = { kind: 'world' } satisfies BodyTag;
      b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.6, 0.35, 0.28).setTranslation(-side * 1.6, 0.35, 0).setFriction(0.6).setCollisionGroups(worldGroups()), rb);
      const g = new THREE.Group(); g.position.copy(pivot); b.add(g);
      const bar = new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.7, 0.56, 3, 0.25), toyMaterial(0xffffff, { roughness: 0.3 })); bar.position.set(-side * 1.6, 0.35, 0); bar.castShadow = true; withOutline(bar, 0.03); g.add(bar);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 20), toyMaterial(0xff5d73)); hub.position.y = 0.4; g.add(hub);
      // Angle 0 = flat; rest tilts the tip down toward the drain, up flicks it back up the table.
      return { side, pivot, rb, g, ang: -0.45, state: 'rest' as 'rest' | 'up' | 'hold' | 'down', t: 0, wait: 1 + Math.random() * 2, hit: new Set<number>() };
    });
    const REST = -0.45, UP = 0.5; // (as angles: rest points the tip toward the drain, up points it up the table)
    const flipQ = (f: (typeof flippers)[number]) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -f.side * f.ang);
    const tipOf = (f: (typeof flippers)[number]) => f.pivot.clone().add(new THREE.Vector3(-f.side * 3.2, 0, 0).applyQuaternion(flipQ(f)));
    // The steel pinball itself, heavy enough to bowl people over, plus a few other things.
    const steel = toyMaterial(0xe3e6ea, { metalness: 0.95, roughness: 0.12, clearcoat: 1 });
    // It starts off to one side (user report: dead center it sat on the middle line and needed a push to get going).
    const startX = () => (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2.5);
    const pin = b.sphere(startX(), 0.8, -9, 0.75, steel, 6, 0.5); pin.sturdy = true;
    pin.rb.setLinvel({ x: 0, y: 0, z: 2 }, true);
    const runOver = new Map<number, number>(); // fighter id -> time it can run them over again
    pin.rb.userData = { kind: 'prop', heavy: true } satisfies BodyTag; // too heavy to pick up (user request)
    b.crate(-4.5, 0.5, 2); b.crate(4.5, 0.5, 1, 0.6);
    const segDist = (p: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3) => {
      const ab = c.clone().sub(a).setY(0), ap = p.clone().sub(a).setY(0);
      const k = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
      return ap.sub(ab.multiplyScalar(k)).length();
    };
    const tmp = new THREE.Vector3();
    return {
      movers: flippers.map((f) => f.g),
      id: 'pinball', name: 'Flipper Frenzy', killY: -6, center: new THREE.Vector3(0, 0, -1), props: b.props,
      spawns: ringSpawns(15, 4.2, 0.1, 0, -1.5),
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), rectDist(p, DRAIN)),
      outMsg: (v, by) => (by ? `${by} sent ${v} down the drain!` : `${v} drained!`),
      update(dt, t, fighters, fx) {
        bulbs.forEach((m, i) => m.color.setHex((Math.floor(t * 4) + i) % 3 ? 0xffd23f : 0xff5d73));
        for (const bp of bumpers) { bp.flash = Math.max(0, bp.flash - dt * 3); bp.capMat.color.setHex(bp.flash > 0 ? 0xffffff : bp.base); }
        if (!fighters.length) return; // online players: the flippers are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Bumpers throw anyone (and anything) touching them back out.
        for (const bp of bumpers) {
          for (const f of alive) {
            const p = f.pos(), dx = p.x - bp.x, dz = p.z - bp.z, d = Math.hypot(dx, dz);
            if (d > 1.45 || p.y > 2 || (bp.cd.get(f.id) ?? 0) > t) continue;
            bp.cd.set(f.id, t + 0.5); bp.flash = 1;
            f.applyImpulseAll(tmp.set((dx / (d || 1)) * 10, 3.5, (dz / (d || 1)) * 10));
            f.takeHit(28, null); // bumpers hurt too (user request): about four in a row knock you out
            fx.sound('beep'); fx.burst(new THREE.Vector3(bp.x, 1, bp.z), 0xffd23f, 6);
          }
          for (const pr of b.props) {
            const tp = pr.rb.translation(), dx = tp.x - bp.x, dz = tp.z - bp.z, d = Math.hypot(dx, dz);
            if (d < 1.75 && tp.y < 2) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: (dx / (d || 1)) * 9 * m * dt * 8, y: 0, z: (dz / (d || 1)) * 9 * m * dt * 8 }, true); bp.flash = 1; }
          }
        }
        // The pinball runs over anyone it rolls into (user request): knocked out 2 s and bowled along its way.
        {
          const v = pin.rb.linvel(), sp = Math.hypot(v.x, v.z), c = pin.rb.translation();
          if (sp > 2.2) {
            for (const f of alive) {
              if ((runOver.get(f.id) ?? 0) > t) continue;
              const touch = f.parts.some((pt) => { const q = pt.rb.translation(); return Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) < 0.75 + pt.radius + 0.12; });
              if (!touch) continue;
              runOver.set(f.id, t + 1.5);
              const wasKO = f.isKO();
              if (!wasKO) f.knockOut(2); // (already out cold: it just bowls them along)
              f.applyImpulseAll(tmp.set((v.x / sp) * 6, 3, (v.z / sp) * 6));
              fx.sound('punch'); fx.burst(new THREE.Vector3(c.x, 1, c.z), 0xe3e6ea, 10);
              if (!wasKO) fx.feed(`${f.name} got run over by the pinball!`);
            }
          }
        }
        // Flippers: rest, flick up fast (whacking whoever's on them up the table), hold, drop back.
        for (const fl of flippers) {
          fl.t += dt;
          const tip = tipOf(fl);
          if (fl.state === 'rest') {
            const near = alive.some((f) => f.pos().distanceTo(tip) < 2.6) || b.props.some((pr) => { const tp = pr.rb.translation(); return Math.hypot(tp.x - tip.x, tp.z - tip.z) < 2.6; });
            fl.wait -= dt * (near ? 3 : 1);
            if (fl.wait <= 0) { fl.state = 'up'; fl.t = 0; fl.hit.clear(); fx.sound('whoosh'); }
          } else if (fl.state === 'up') {
            fl.ang = REST + (UP - REST) * Math.min(1, fl.t / 0.1);
            for (const f of alive) {
              const p = f.pos();
              if (fl.hit.has(f.id) || p.y > 2.2 || segDist(p, fl.pivot, tip) > 0.95) continue;
              fl.hit.add(f.id);
              if (!f.isKO()) f.knockOut(1.5);
              f.applyImpulseAll(tmp.set(fl.side * -2 + (Math.random() - 0.5) * 3, 7, -14));
              fx.shake(0.3); fx.sound('punch');
            }
            for (const pr of b.props) { const tp = pr.rb.translation(); if (segDist(new THREE.Vector3(tp.x, tp.y, tp.z), fl.pivot, tip) < 1.2) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: 0, y: 3 * m, z: -16 * m }, true); } }
            if (fl.t >= 0.1) { fl.state = 'hold'; fl.t = 0; }
          } else if (fl.state === 'hold') {
            if (fl.t >= 0.3) { fl.state = 'down'; fl.t = 0; }
          } else {
            fl.ang = UP + (REST - UP) * Math.min(1, fl.t / 0.25);
            if (fl.t >= 0.25) { fl.state = 'rest'; fl.wait = 1 + Math.random() * 2.5; }
          }
          const q = flipQ(fl);
          fl.rb.setNextKinematicRotation(q); fl.g.quaternion.copy(q);
        }
        // The table leans toward the drain like a real one: loose things slowly roll down to the flippers.
        for (const pr of b.props) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: 0, y: 0, z: 2.2 * m * dt }, true); }
        recycleProps(b.props, -7, () => new THREE.Vector3(startX(), 3, -9));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 24. Bounce House (an inflatable castle) ----------------

const bouncy: ArenaDef = {
  id: 'bouncy', name: 'Bounce House', hazard: 'An inflatable castle that wobbles under you, and a square that flashes is about to BOING whoever is on it sky high',
  sky: [0x5ab0ff, 0xe8fbff, 0xbfe6ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const S = 16, N = 4, T = S / N; // 4 × 4 squares, 4 m each
    const cols = [0xff5d73, 0xffd23f, 0x4dabf7, 0x7cd67c];
    const tiles = [] as { x: number; z: number; rb: RAPIER.RigidBody; mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; base: number; y: number; boing: number }[];
    for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
      const x = -S / 2 + T / 2 + i * T, z = -S / 2 + T / 2 + k * T;
      const mat = toyMaterial(cols[(i + k) % 4], { roughness: 0.35, clearcoat: 0.7 });
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(T - 0.05, 1, T - 0.05, 4, 0.35), mat);
      mesh.position.set(x, -0.5, z); mesh.castShadow = true; mesh.receiveShadow = true;
      const rb = b.kinematic(mesh, RAPIER.ColliderDesc.cuboid(T / 2, 0.5, T / 2));
      tiles.push({ x, z, rb, mesh, mat, base: cols[(i + k) % 4], y: 0, boing: 0 });
    }
    // Puffy walls on the back and sides (with gaps to throw people through) and towers at the corners.
    const puff = toyMaterial(0xff5d73, { roughness: 0.35, clearcoat: 0.7 }), puff2 = toyMaterial(0xffd23f, { roughness: 0.35, clearcoat: 0.7 });
    const wall = (x: number, z: number, len: number, along: 'x' | 'z') => {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, len - 0.9, 8, 16), puff);
      mesh.rotation.set(along === 'x' ? 0 : Math.PI / 2, 0, along === 'x' ? Math.PI / 2 : 0); mesh.position.set(x, 0.55, z); mesh.castShadow = true; b.add(mesh);
      const desc = RAPIER.ColliderDesc.cuboid(along === 'x' ? len / 2 : 0.45, 0.55, along === 'x' ? 0.45 : len / 2).setTranslation(x, 0.55, z).setRestitution(0.8).setCollisionGroups(worldGroups());
      b.colliders.push(physics.world.createCollider(desc, physics.ground));
    };
    wall(-4.5, -S / 2 - 0.2, 6, 'x'); wall(4.5, -S / 2 - 0.2, 6, 'x');
    for (const sx of [-1, 1]) { wall(sx * (S / 2 + 0.2), -4.5, 6, 'z'); wall(sx * (S / 2 + 0.2), 4.8, 5.4, 'z'); }
    for (const [x, z] of [[-S / 2, -S / 2], [S / 2, -S / 2]]) {
      const tw = b.cylinder(x, 1.5, z, 0.95, 3, puff2, 20); withOutline(tw, 0.03);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.6, 20), puff); cone.position.set(x, 3.8, z); b.add(cone);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ color: 0x4dabf7, side: THREE.DoubleSide })); flag.position.set(x + 0.4, 4.9, z); b.add(flag);
    }
    // The inflatable's sides below the floor, and the lawn a long way down (no landing: fall off and you're out).
    const skirt = new THREE.Mesh(new RoundedBoxGeometry(S, 3, S, 3, 0.5), toyMaterial(0x4dabf7, { roughness: 0.4 })); skirt.position.y = -2.6; b.add(skirt);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), toyMaterial(0x6cc04a, { roughness: 1, clearcoat: 0 })); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -4.2; b.add(lawn);
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 30;
      const tree = new THREE.Mesh(new THREE.SphereGeometry(2 + Math.random() * 1.5, 12, 8), toyMaterial(0x3c9a4e, { clearcoat: 0 })); tree.position.set(Math.cos(a) * r, -1.5, Math.sin(a) * r - 8); b.add(tree);
    }
    b.ball(-3, 0.8, 2, 0xff5d73); b.ball(3, 0.8, -2, 0x4dabf7); b.ball(0, 0.8, 4, 0xffd23f);
    const boing = { tile: -1, state: 'wait' as 'wait' | 'warn' | 'up', timer: 6, n: 0 };
    const tileAt = (p: THREE.Vector3) => tiles.findIndex((tl) => Math.abs(p.x - tl.x) < T / 2 && Math.abs(p.z - tl.z) < T / 2);
    return {
      state: { boing },
      movers: tiles.map((tl) => tl.mesh),
      id: 'bouncy', name: 'Bounce House', killY: -3, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: S, d: S }]);
        if (boing.state !== 'wait' && boing.tile >= 0) { const tl = tiles[boing.tile]; d = Math.min(d, rectDist(p, { x: tl.x, z: tl.z, w: T, d: T }) + 0.3); }
        return d;
      },
      outMsg: (v, by) => (by ? `${by} bounced ${v} out of the castle!` : `${v} bounced right out!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the squares are movers
        // Every square wobbles a little all the time, in a wave across the castle.
        boing.timer -= dt;
        if (boing.state === 'wait' && boing.timer <= 0) {
          boing.state = 'warn'; boing.timer = 1.3; boing.tile = Math.floor(Math.random() * tiles.length);
          fx.sound('beep');
        } else if (boing.state === 'warn' && boing.timer <= 0) {
          boing.state = 'up'; boing.timer = 0.6; boing.n++;
          const tl = tiles[boing.tile];
          tl.boing = 1;
          // BOING: everyone on that square goes flying.
          for (const f of fighters) {
            if (!f.alive || f.removed) continue;
            const p = f.pos();
            if (tileAt(p) !== boing.tile || p.y > 2.2) continue;
            f.applyImpulseAll(new THREE.Vector3((Math.random() - 0.5) * 9 + Math.sign(p.x - tl.x) * 2, 14, (Math.random() - 0.5) * 9 + Math.sign(p.z - tl.z) * 2));
            fx.achieve(f, 'skyhigh');
          }
          for (const pr of b.props) { const tp = pr.rb.translation(); if (tileAt(new THREE.Vector3(tp.x, tp.y, tp.z)) === boing.tile) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: 0, y: 12 * m, z: 0 }, true); } }
          fx.sound('whoosh'); fx.shake(0.25);
        } else if (boing.state === 'up' && boing.timer <= 0) {
          boing.state = 'wait'; boing.timer = Math.max(2.5, 6 - boing.n * 0.3);
        }
        tiles.forEach((tl, i) => {
          tl.boing = Math.max(0, tl.boing - dt * 2.2);
          const warn = boing.state === 'warn' && boing.tile === i;
          const wob = Math.sin(t * 2.6 - (tl.x + tl.z) * 0.25) * 0.12 + (warn ? Math.sin(t * 30) * 0.08 : 0);
          tl.y = wob + Math.sin(tl.boing * Math.PI) * 1.1;
          tl.rb.setNextKinematicTranslation({ x: tl.x, y: tl.y - 0.5, z: tl.z });
          tl.mesh.position.y = tl.y - 0.5;
          tl.mat.color.setHex(warn && Math.sin(t * 24) > 0 ? 0xffffff : tl.base);
        });
        recycleProps(b.props, -6, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 25. Kitchen Counter (fight among giant kitchen things) ----------------

const kitchen: ArenaDef = {
  id: 'kitchen', name: 'Kitchen Counter', hazard: 'Tiny fighters on a kitchen counter: the toaster is hot to touch, its toast pops you sky high, and the stove gets red hot',
  sky: [0xfff3e0, 0xffe0b8, 0xffe9cc],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 12;
    const marble = patternTexture('#f4f1ec', '#e6e1d9', 6, 0.05, 'tiles'); marble.repeat.set(4, 2);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: marble, roughness: 0.25, clearcoat: 0.8 }), { square: true });
    // Cupboards under the counter and the kitchen floor far below (no landing: off the counter is out).
    const wood = patternTexture('#b27a4b', '#9d6a40', 6, 0.04, 'planks'); wood.repeat.set(4, 2);
    b.box(0, -5, 0.3, W - 0.6, 8, D - 0.4, toyMaterial(0xffffff, { map: wood, roughness: 0.7, clearcoat: 0.1 }), { collide: false });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), toyMaterial(0xffffff, { map: (() => { const t = patternTexture('#e8e2d6', '#c9c0b0', 8, 0.02, 'checker'); t.repeat.set(20, 20); return t; })(), roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -9; b.add(floor);
    // The backsplash wall and cupboards above.
    const tiles = patternTexture('#bfe3f2', '#a9d6ea', 10, 0.02, 'tiles'); tiles.repeat.set(6, 2);
    b.box(0, 2.5, -D / 2 - 0.25, W + 2, 5, 0.5, toyMaterial(0xffffff, { map: tiles, roughness: 0.3 }));
    b.box(0, 7.5, -D / 2 + 0.6, W + 2, 4, 2.2, toyMaterial(0xffffff, { map: wood, roughness: 0.7 }), { collide: false });
    // The toaster: climb on top, but when the toast pops anyone up there goes flying.
    const chrome = toyMaterial(0xdfe3e8, { metalness: 0.85, roughness: 0.2, clearcoat: 1 });
    const TX = -5.5, TZ = -2.5, TH = 2.2;
    const body = b.box(TX, TH / 2, TZ, 4.2, TH, 2.8, chrome); withOutline(body, 0.03);
    const lever = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.8, 2, 0.08), toyMaterial(0x30343c)); lever.position.set(TX + 2.2, 1.5, TZ); b.add(lever);
    const slotMat = toyMaterial(0x1a1426);
    const toasts = [-0.9, 0.9].map((ox) => {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 2.2), slotMat); slot.position.set(TX + ox, TH + 0.01, TZ); b.add(slot);
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(0.35, 1.7, 2.0, 2, 0.12), toyMaterial(0xe3a857, { roughness: 0.9, clearcoat: 0 }));
      mesh.position.set(TX + ox, TH - 0.75, TZ);
      const rb = b.kinematic(mesh, RAPIER.ColliderDesc.cuboid(0.17, 0.85, 1.0));
      return { mesh, rb, ox };
    });
    // The stove burner: a coil that warms up, glows red hot, then cools down.
    const SX = 5.5, SZ = -2, SR = 1.7;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(SR + 0.3, SR + 0.3, 0.06, 40), toyMaterial(0x2b2b33, { roughness: 0.5 })); plate.position.set(SX, 0.03, SZ); b.add(plate);
    const coilMat = toyMaterial(0x3a3a44, { emissive: 0xff2200, emissiveIntensity: 0, roughness: 0.4 });
    for (const r of [0.5, 0.95, 1.4]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 8, 40), coilMat); ring.rotation.x = Math.PI / 2; ring.position.set(SX, 0.1, SZ); b.add(ring); }
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 20), toyMaterial(0xffffff)); knob.position.set(SX, 0.15, D / 2 - 0.6); b.add(knob);
    // Things to fight with: sugar cubes, soup cans, a meatball and a cherry tomato.
    b.crate(-1.5, 0.5, 3, 0.7, 0xffffff); b.crate(1.5, 0.5, 3.5, 0.6, 0xffffff); b.barrel(0, 0.6, -3.5, 0xd6372e); b.barrel(8.5, 0.6, 3, 0x4dabf7);
    b.reskin(b.ball(-8.5, 0.6, 3), PM.meatball(0.4)); b.reskin(b.ball(3, 0.6, 1), PM.tomato(0.4));
    const toast = { state: 'wait' as 'wait' | 'warn' | 'up' | 'down', timer: 8, h: 0, n: 0 };
    const stove = { phase: 0, burned: new Set<number>() };
    const hotCd = new Map<number, number>(); // when each fighter can be burned by the toaster again
    const STOVE_CYCLE = 12, WARM_AT = 6, HOT_AT = 8.5; // seconds into each cycle
    const onToaster = (p: THREE.Vector3) => Math.abs(p.x - TX) < 2.4 && Math.abs(p.z - TZ) < 1.7 && p.y > TH - 0.6;
    const spawns = ringSpawns(24, 5.2, 0.1, 0, 1).filter((p) => Math.hypot(p.x - TX, p.z - TZ) > 3 && Math.hypot(p.x - SX, p.z - SZ) > 2.8).slice(0, 15);
    return {
      state: { toast, stove },
      movers: toasts.map((tt) => tt.mesh),
      id: 'kitchen', name: 'Kitchen Counter', killY: -6, center: new THREE.Vector3(0, 0, 0.5), props: b.props, spawns,
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]);
        if (stove.phase >= WARM_AT - 1) d = Math.min(d, Math.hypot(p.x - SX, p.z - SZ) - SR - 0.4);
        d = Math.min(d, rectDist(p, { x: TX, z: TZ, w: 4.2, d: 2.8 }) - 0.4); // the hot toaster
        return d;
      },
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the counter!` : `${v} fell off the counter!`),
      netState: () => [stove.phase],
      applyNetState: (a) => { stove.phase = a[0] ?? 0; coilMat.emissiveIntensity = stove.phase >= HOT_AT ? 2.2 : stove.phase >= WARM_AT ? 0.7 : 0; },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: toast are movers, the stove's heat comes in netState
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Toast: tick, tick... POP.
        toast.timer -= dt;
        if (toast.state === 'wait' && toast.timer <= 0) { toast.state = 'warn'; toast.timer = 1.2; fx.announce('🍞 The toast is about to pop!'); fx.sound('beep'); }
        else if (toast.state === 'warn' && toast.timer <= 0) {
          toast.state = 'up'; toast.timer = 2;
          for (const f of alive) if (onToaster(f.pos())) {
            // Popped: knocked out and launched sky high (user request).
            if (!f.isKO()) f.knockOut(2.5);
            f.applyImpulseAll(new THREE.Vector3((Math.random() - 0.5) * 10, 15, (Math.random() - 0.5) * 8 + 2));
            fx.feed(`🍞 ${f.name} got popped by the toaster!`); fx.achieve(f, 'toasty');
          }
          for (const pr of b.props) { const tp = pr.rb.translation(); if (onToaster(new THREE.Vector3(tp.x, tp.y, tp.z))) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: 0, y: 14 * m, z: 0 }, true); } }
          fx.sound('whoosh'); fx.shake(0.3);
        } else if (toast.state === 'up' && toast.timer <= 0) { toast.state = 'down'; toast.timer = 1.5; }
        else if (toast.state === 'down' && toast.timer <= 0) { toast.state = 'wait'; toast.n++; toast.timer = Math.max(5, 9 - toast.n * 0.5); }
        // The toaster's metal is hot: touch it anywhere (sides or top) and you're knocked out (user request; no knockback).
        for (const f of alive) {
          if ((hotCd.get(f.id) ?? 0) > t) continue;
          const touching = f.parts.some((pt) => { const q = pt.rb.translation(); return Math.abs(q.x - TX) < 2.1 + 0.3 && Math.abs(q.z - TZ) < 1.4 + 0.3 && q.y < TH + 0.35 && q.y > -0.2; });
          if (!touching) continue;
          hotCd.set(f.id, t + 2.5);
          const p = f.pos();
          if (!f.isKO()) f.knockOut(2); // no knockback (user request): you just drop where you are
          // ...even if you ran or were thrown into it: stop dead instead of bouncing off.
          for (const pt of f.parts) { const v = pt.rb.linvel(); pt.rb.setLinvel({ x: 0, y: Math.min(0, v.y), z: 0 }, true); pt.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
          fx.burst(p.clone(), 0xff6a00, 10); fx.sound('crush');
          fx.feed(`🔥 ${f.name} touched the hot toaster!`);
        }
        const want = toast.state === 'up' ? 1.5 : toast.state === 'warn' ? Math.sin(t * 40) * 0.04 : 0;
        toast.h += (want - toast.h) * Math.min(1, dt * (toast.state === 'up' ? 25 : 4));
        for (const tt of toasts) { tt.mesh.position.y = TH - 0.75 + toast.h; tt.rb.setNextKinematicTranslation({ x: TX + tt.ox, y: tt.mesh.position.y, z: TZ }); }
        // The stove: off, warming (dull red), red hot (knocks you out and throws you off it), and round again.
        const before = stove.phase;
        stove.phase = (stove.phase + dt) % STOVE_CYCLE;
        if (before < WARM_AT && stove.phase >= WARM_AT) fx.announce('🔥 The stove is heating up!');
        if (stove.phase < before) stove.burned.clear();
        coilMat.emissiveIntensity = stove.phase >= HOT_AT ? 2.2 : stove.phase >= WARM_AT ? 0.7 * ((stove.phase - WARM_AT) / (HOT_AT - WARM_AT)) : 0;
        if (stove.phase >= HOT_AT) {
          for (const f of alive) {
            const p = f.pos(), d = Math.hypot(p.x - SX, p.z - SZ);
            if (d > SR + 0.2 || p.y > 1.4 || stove.burned.has(f.id)) continue;
            stove.burned.add(f.id);
            if (!f.isKO()) f.knockOut(2.5);
            f.applyImpulseAll(new THREE.Vector3(((p.x - SX) / (d || 1)) * 6, 7, ((p.z - SZ) / (d || 1)) * 6));
            fx.burst(p.clone(), 0xff6a00, 14); fx.sound('crush');
            fx.feed(`🔥 ${f.name} touched the hot stove!`);
          }
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() - 0.5) * 8, 3, 2));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 26. Ice Rink (a frozen lake) ----------------

const rink: ArenaDef = {
  id: 'rink', name: 'Ice Rink', hazard: 'Slippery ice on a frozen lake: holes crack open, the ice polisher plows through, and the water is freezing',
  sky: [0x8ec5ff, 0xf2f8ff, 0xdcecff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 12, TILE = 1.5;
    // The ice: tiles (so holes can open anywhere), each its own collider.
    const iceMat = toyMaterial(0xd8f0ff, { roughness: 0.08, clearcoat: 1, transmission: 0, metalness: 0.1 });
    const crackMat = toyMaterial(0xffffff, { roughness: 0.3, map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#d8f0ff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#5a8fb8'; g.lineWidth = 3;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(64, 64); let x = 64, y = 64; const a = (i / 6) * Math.PI * 2; for (let k = 0; k < 4; k++) { x += Math.cos(a + (k % 2 ? 0.4 : -0.3)) * 16; y += Math.sin(a + (k % 2 ? 0.4 : -0.3)) * 16; g.lineTo(x, y); } g.stroke(); }
    }) });
    const geo = new THREE.BoxGeometry(TILE - 0.02, 0.6, TILE - 0.02);
    type Tile = { x: number; z: number; mesh: THREE.Mesh; col: RAPIER.Collider | null; state: number; t: number };
    const tiles: Tile[] = [];
    const makeCol = (x: number, z: number) => {
      const c = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(TILE / 2, 0.3, TILE / 2).setTranslation(x, -0.3, z).setFriction(0.05).setCollisionGroups(worldGroups()), physics.ground);
      b.colliders.push(c); return c;
    };
    const N = Math.ceil(R / TILE);
    for (let i = -N; i < N; i++) for (let k = -N; k < N; k++) {
      const x = (i + 0.5) * TILE, z = (k + 0.5) * TILE;
      if (Math.hypot(x, z) > R) continue;
      const mesh = new THREE.Mesh(geo, iceMat); mesh.position.set(x, -0.3, z); mesh.receiveShadow = true; b.add(mesh);
      tiles.push({ x, z, mesh, col: makeCol(x, z), state: 0, t: 0 });
    }
    const broken = new Set<Tile>(); // cracked or open tiles (bots check only these)
    const setState = (tl: Tile, st: number) => {
      if (tl.state === st) return;
      tl.state = st;
      if (st) broken.add(tl); else broken.delete(tl);
      if (st === 2) { if (tl.col && physics.world.getCollider(tl.col.handle)) physics.world.removeCollider(tl.col, true); tl.col = null; tl.mesh.visible = false; }
      else { if (!tl.col) tl.col = makeCol(tl.x, tl.z); tl.mesh.visible = true; tl.mesh.material = st === 1 ? crackMat : iceMat; }
    };
    // Freezing water all round and under the ice, snowy banks far off, pine trees.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), toyMaterial(0x2c5d8a, { roughness: 0.15, clearcoat: 1 })); water.rotation.x = -Math.PI / 2; water.position.y = -0.7; b.add(water);
    const snow = toyMaterial(0xffffff, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.2, r = 22 + Math.random() * 8;
      const bank = new THREE.Mesh(new THREE.SphereGeometry(4 + Math.random() * 3, 14, 10), snow); bank.scale.y = 0.4; bank.position.set(Math.cos(a) * r, -0.5, Math.sin(a) * r - 6); b.add(bank);
      if (i % 2) { const tree = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5, 10), toyMaterial(0x2f6b45, { clearcoat: 0 })); tree.position.set(Math.cos(a) * (r + 2), 2, Math.sin(a) * (r + 2) - 6); b.add(tree); }
    }
    // The ice polisher: a little machine that drives laps and plows through anyone in its way.
    const machine = new THREE.Group(); b.add(machine);
    const body = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.3, 1.6, 3, 0.2), toyMaterial(0x4dabf7)); body.position.y = 0.85; body.castShadow = true; withOutline(body, 0.03); machine.add(body);
    const cab = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.9, 1.3, 3, 0.15), toyMaterial(0xffffff)); cab.position.set(-0.5, 1.9, 0); machine.add(cab);
    const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.7, 16), toyMaterial(0xffd23f)); brush.rotation.x = Math.PI / 2; brush.position.set(1.4, 0.35, 0); machine.add(brush);
    const mrb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    mrb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(mrb);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.3, 0.65, 0.8).setTranslation(0, 0.85, 0).setCollisionGroups(worldGroups()), mrb);
    const RX = 7.5, RZ = 5;
    let ang = 0;
    const hitCd = new Map<number, number>();
    // Driving over an open hole crashes it through the ice (user request): it tips and sinks, stays gone a while, then
    // comes back, with an announcement each time.
    const pol = { mode: 'drive' as 'drive' | 'sink' | 'gone', t: 0, y: 0, tilt: 0 };
    const holeAt = (x: number, z: number) => tiles.some((tl) => tl.state === 2 && Math.abs(tl.x - x) < TILE / 2 && Math.abs(tl.z - z) < TILE / 2);
    b.ball(-3, 0.6, 2, 0xff5d73); b.ball(3, 0.6, -2, 0x4dabf7); b.crate(0, 0.5, 3, 0.7, 0xffffff);
    const holes = { timer: 7, n: 0 };
    return {
      state: { tiles, holes },
      movers: [machine],
      slippery: 0.18,
      id: 'rink', name: 'Ice Rink', killY: -3, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => {
        let d = R - Math.hypot(p.x, p.z);
        for (const tl of broken) d = Math.min(d, rectDist(p, { x: tl.x, z: tl.z, w: TILE, d: TILE }) - (tl.state === 1 ? 0.3 : 0));
        return d;
      },
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the freezing lake!` : `${v} fell through the ice!`),
      netState: () => tiles.map((tl) => tl.state),
      applyNetState: (a) => tiles.forEach((tl, i) => setState(tl, a[i] ?? 0)),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the machine is a mover, the ice comes in netState
        // Holes: a 2 × 2 patch cracks (1.6 s), opens, and freezes over again 9 s later.
        holes.timer -= dt;
        if (holes.timer <= 0) {
          holes.n++; holes.timer = Math.max(3, 7 - holes.n * 0.3);
          const c = tiles[Math.floor(Math.random() * tiles.length)];
          for (const tl of tiles) if (tl.state === 0 && Math.abs(tl.x - c.x) < TILE * 1.1 && Math.abs(tl.z - c.z) < TILE * 1.1 && tl.x >= c.x && tl.z >= c.z) { setState(tl, 1); tl.t = 1.6; }
          fx.sound('crush');
        }
        for (const tl of tiles) {
          if (!tl.state) continue;
          tl.t -= dt;
          if (tl.t > 0) continue;
          if (tl.state === 1) { setState(tl, 2); tl.t = 9; fx.splash(new THREE.Vector3(tl.x, 0, tl.z), false); }
          else setState(tl, 0);
        }
        // The polisher drives round its oval, a bit faster as the round goes on.
        if (pol.mode === 'drive') ang += dt * Math.min(0.6, 0.3 + fx.roundTime() * 0.003);
        const x = Math.cos(ang) * RX, z = Math.sin(ang) * RZ;
        const vx = -Math.sin(ang) * RX, vz = Math.cos(ang) * RZ, yaw = Math.atan2(-vz, vx);
        const fwd = new THREE.Vector3(vx, 0, vz).normalize();
        pol.t -= dt;
        if (pol.mode === 'drive' && holeAt(x, z)) {
          pol.mode = 'sink'; pol.t = 1.6; pol.y = 0; pol.tilt = 0;
          fx.announce('🧊 The ice polisher crashed through the ice!'); fx.sound('crush'); fx.shake(0.4);
          fx.splash(new THREE.Vector3(x, 0, z), true);
        } else if (pol.mode === 'sink') {
          pol.y -= dt * 2.2; pol.tilt = Math.min(0.7, pol.tilt + dt * 0.8);
          if (pol.t <= 0) { pol.mode = 'gone'; pol.t = 12; pol.y = -30; }
        } else if (pol.mode === 'gone' && pol.t <= 0 && !holeAt(x, z)) {
          pol.mode = 'drive'; pol.y = 0; pol.tilt = 0;
          fx.announce('🧊 The ice polisher is back!'); fx.sound('horn');
          fx.burst(new THREE.Vector3(x, 1, z), 0xffffff, 16);
        }
        machine.position.set(x, pol.y, z); machine.rotation.set(0, yaw, 0); machine.rotateZ(-pol.tilt);
        mrb.setNextKinematicTranslation({ x, y: pol.y, z }); mrb.setNextKinematicRotation(machine.quaternion);
        if (pol.mode === 'drive') for (const f of fighters) {
          if (!f.alive || f.removed || (hitCd.get(f.id) ?? 0) > t) continue;
          const p = f.pos(), rel = p.clone().sub(machine.position);
          const along = rel.dot(fwd), side = rel.clone().sub(fwd.clone().multiplyScalar(along)).setY(0).length();
          if (along > 0.4 && along < 2.2 && side < 1.1 && p.y < 2) {
            hitCd.set(f.id, t + 1.2);
            if (!f.isKO()) f.knockOut(1.5);
            f.applyImpulseAll(fwd.clone().multiplyScalar(8).add(new THREE.Vector3(0, 3, 0)));
            fx.sound('punch'); fx.shake(0.2);
            fx.feed(`🧊 ${f.name} got plowed by the ice polisher!`);
          }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 27. Wrecking Crew (girders high over a city, and a wrecking ball) ----------------

const wrecking: ArenaDef = {
  id: 'wrecking', name: 'Wrecking Crew', hazard: 'Steel girders high above the city, and a giant wrecking ball swinging across: lie flat or get smashed off',
  sky: [0x4f8fe0, 0xffd9a8, 0xffcfa0],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const steel = toyMaterial(0xd6372e, { roughness: 0.5, metalness: 0.3 });
    const H = 0.5;
    // An H of girders: two long beams and a wide middle deck between them, plus a little platform up on a column.
    const parts: Rect[] = [{ x: -6, z: 0, w: 2.4, d: 17 }, { x: 6, z: 0, w: 2.4, d: 17 }, { x: 0, z: 0, w: 9.6, d: 5.5 }, { x: 0, z: -6.5, w: 3, d: 1.6 }];
    for (const r of parts) { const m = b.box(r.x, -H / 2, r.z, r.w, H, r.d, steel, { outline: true }); m.receiveShadow = true; }
    // Rivet lines and a few planks for looks.
    const plank = toyMaterial(0xb07a45, { roughness: 0.8, clearcoat: 0 });
    b.box(0, 0.03, 0, 8.6, 0.06, 4.6, plank, { collide: false });
    const col = b.box(0, -10, -6.5, 1, 20, 1, steel); col.receiveShadow = true;
    b.box(0, 1.2, 2.6, 0.25, 0.25, 0.25, steel, { collide: false });
    // The crane: a tower behind, an arm over the site, and the wrecking ball on its chain.
    const crane = toyMaterial(0xffc93c, { roughness: 0.5, metalness: 0.2 });
    b.box(-14, 4, -12, 1.4, 40, 1.4, crane, { collide: false });
    b.box(-4, 16.2, -6, 24, 0.9, 0.9, crane, { collide: false });
    const PIVOT = new THREE.Vector3(0, 15.9, 0), LEN = 13.6, BR = 1.3; // lowest point: ball 1 m off the deck (lying flat is safe)
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 8), toyMaterial(0x30343c, { metalness: 0.6 })); b.add(chain);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(BR, 28, 20), toyMaterial(0x2b2b33, { metalness: 0.6, roughness: 0.4 })); ball.castShadow = true; withOutline(ball, 0.04); b.add(ball);
    const brb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    brb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(brb);
    physics.world.createCollider(RAPIER.ColliderDesc.ball(BR).setCollisionGroups(worldGroups()), brb);
    // The city far below.
    const cityCols = ['#7d8fa8', '#a58f84', '#8aa39a', '#b0a08a', '#6f7f99'];
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 45;
      const w = 4 + Math.random() * 6, d = 4 + Math.random() * 6, top = -8 - Math.random() * 25;
      const tex = windowTexture(cityCols[i % cityCols.length]); tex.repeat.set(Math.round(w / 2), 4);
      b.box(Math.cos(a) * r, top - 20, Math.sin(a) * r - 6, w, 40, d, toyMaterial(0xffffff, { map: tex, emissive: 0x333333, emissiveMap: tex, emissiveIntensity: 0.7, clearcoat: 0 }), { collide: false });
    }
    b.crate(-6, 0.5, 5); b.crate(6, 0.5, -5, 0.6); b.barrel(2.5, 0.6, 1.5, 0xff9f43); b.barrel(-2.5, 0.6, -1.5, 0x4dabf7);
    // Swinging: a pendulum across the middle (along x), wider as the round goes on, resting now and then.
    const sw = { phase: 0, amp: 0, prevX: 0, id: 0, hitCd: new Map<number, number>() };
    const ballPos = new THREE.Vector3();
    const place = (a: number) => {
      ballPos.set(PIVOT.x + Math.sin(a) * LEN, PIVOT.y - Math.cos(a) * LEN, PIVOT.z);
      ball.position.copy(ballPos); brb.setNextKinematicTranslation(ballPos);
      const mid = PIVOT.clone().add(ballPos).multiplyScalar(0.5), dir = ballPos.clone().sub(PIVOT);
      chain.position.copy(mid); chain.scale.set(1, dir.length(), 1); chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    };
    place(0);
    return {
      state: { sw },
      movers: [ball, chain],
      id: 'wrecking', name: 'Wrecking Crew', killY: -8, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ringSpawns(8, 3.2), ...[-6, 6].flatMap((x) => [-6, -3, 3, 6].map((z) => new THREE.Vector3(x, 0.1, z)))].slice(0, 15),
      edgeDist: (p) => rectEdgeDist(p, parts),
      outMsg: (v, by, how) => (how === 'ball' ? `${v} got wrecked!` : by ? `${by} knocked ${v} off the girders!` : `${v} fell off the girders!`),
      // Lie flat when the ball's on its way and close (bots).
      duckNow: (p) => (sw.amp > 0.2 && Math.abs(p.z - PIVOT.z) < 2.8 && Math.abs(ballPos.x - p.x) < 5 && Math.sign(p.x - ballPos.x) === Math.sign(ballPos.x - sw.prevX) ? 50 + sw.id : 0),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the ball and chain are movers
        const rt = fx.roundTime();
        // Starts after 5 s, swings bigger over time (up to about 52°: across the whole deck).
        sw.amp += ((rt > 5 ? Math.min(0.9, 0.45 + rt * 0.006) : 0) - sw.amp) * Math.min(1, dt * 0.6);
        sw.phase += dt * Math.sqrt(20 / LEN);
        const a = Math.sin(sw.phase) * sw.amp;
        sw.prevX = ballPos.x;
        place(a);
        if (Math.sign(ballPos.x) !== Math.sign(sw.prevX)) sw.id++;
        const vx = (ballPos.x - sw.prevX) / Math.max(dt, 1e-3);
        if (Math.abs(vx) > 3 && Math.abs(ballPos.x) < 1 && Math.abs(ballPos.x - sw.prevX) > 0) fx.sound('whoosh');
        for (const f of fighters) {
          if (!f.alive || f.removed || (sw.hitCd.get(f.id) ?? 0) > t) continue;
          const hp = f.headPos(), bp = f.pos();
          if (Math.min(hp.distanceTo(ballPos), bp.distanceTo(ballPos)) > BR + 0.35) continue;
          sw.hitCd.set(f.id, t + 1);
          if (!f.isKO()) f.knockOut(2.5);
          f.applyImpulseAll(new THREE.Vector3(Math.sign(vx || 1) * Math.min(16, 4 + Math.abs(vx) * 0.9), 5, (bp.z - PIVOT.z) * 0.8));
          fx.burst(bp.clone(), 0xffffff, 14); fx.shake(0.5); fx.sound('crush');
          fx.feed(`🏗️ ${f.name} got hit by the wrecking ball!`);
        }
        for (const pr of b.props) { const tp = pr.rb.translation(); if (new THREE.Vector3(tp.x, tp.y, tp.z).distanceTo(ballPos) < BR + 0.5) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: Math.sign(vx || 1) * 8 * m, y: 3 * m, z: 0 }, true); } }
        recycleProps(b.props, -9, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 3));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 28. Balloon Ride (baskets of three hot-air balloons) ----------------

const balloons: ArenaDef = {
  id: 'balloons', name: 'Balloon Ride', hazard: 'Three hot-air balloon baskets drifting together and apart: jump between them, and get off one that starts losing air!',
  sky: [0x6fb7ff, 0xfff3dc, 0xe0f0ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const S = 4.4, WALL = 0.85; // basket size and wall height
    const cols = [0xff5d73, 0xffd23f, 0x4dabf7];
    const names = ['red', 'yellow', 'blue'];
    const wicker = patternTexture('#c08a4b', '#a8743c', 8, 0.05, 'planks'); wicker.repeat.set(2, 1);
    const wickMat = toyMaterial(0xffffff, { map: wicker, roughness: 0.85, clearcoat: 0 });
    const baskets = cols.map((col, i) => {
      const g = new THREE.Group(); b.add(g);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      const add = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => {
        physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(1).setCollisionGroups(worldGroups()), rb);
        const m = new THREE.Mesh(new RoundedBoxGeometry(hx * 2, hy * 2, hz * 2, 2, 0.06), wickMat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
      };
      add(S / 2, 0.25, S / 2, 0, -0.25, 0);
      // Low walls with a gap in each side's middle to get out (or be thrown out).
      for (const sx of [-1, 1]) {
        add(0.12, WALL / 2, S * 0.3 / 2, sx * (S / 2 - 0.12), WALL / 2, -S * 0.35); add(0.12, WALL / 2, S * 0.3 / 2, sx * (S / 2 - 0.12), WALL / 2, S * 0.35);
        add(S * 0.3 / 2, WALL / 2, 0.12, -S * 0.35, WALL / 2, sx * (S / 2 - 0.12)); add(S * 0.3 / 2, WALL / 2, 0.12, S * 0.35, WALL / 2, sx * (S / 2 - 0.12));
      }
      // The balloon itself, well above (looks only), and its ropes.
      const env = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 20), toyMaterial(col, { map: patternTexture('#ffffff', '#f0f0f0', 4, 0.01, 'checker'), roughness: 0.5 }));
      (env.material as THREE.MeshPhysicalMaterial).color.setHex(col); env.scale.y = 1.2; env.position.y = 8.2; g.add(env);
      const ropeMat = toyMaterial(0x6b4a2a);
      for (const [rx, rz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const top = new THREE.Vector3(rx * 1.3, 5.6, rz * 1.3), bot = new THREE.Vector3(rx * (S / 2 - 0.15), WALL, rz * (S / 2 - 0.15));
        const d = top.clone().sub(bot);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, d.length(), 6), ropeMat); rope.position.copy(bot.clone().add(top).multiplyScalar(0.5)); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(rope);
      }
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.5, 14), toyMaterial(0x30343c, { metalness: 0.6 })); burner.position.y = 5.4; g.add(burner);
      return { g, rb, env, i, base: (i / 3) * Math.PI * 2 - Math.PI / 2, y: 0, sink: 0, state: 'fly' as 'fly' | 'leak' | 'fall' | 'gone', timer: 0, pos: new THREE.Vector3() };
    });
    // Clouds below and around.
    const cloud = toyMaterial(0xffffff, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 40;
      const c = new THREE.Mesh(new THREE.SphereGeometry(2.5 + Math.random() * 3.5, 14, 10), cloud); c.scale.y = 0.5; c.position.set(Math.cos(a) * r, -12 - Math.random() * 5, Math.sin(a) * r * 0.8 - 4); b.add(c);
    }
    const posAt = (bk: (typeof baskets)[number], t: number) => {
      // Each basket circles slowly round the middle; how far out it is breathes in and out (gaps of ~1 to ~2.7 m: jumpable).
      const a = bk.base + Math.sin(t * 0.07) * 0.5;
      const r = 3.6 + Math.sin(t * 0.45 + bk.i * 2.1) * 0.5;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(t * 0.6 + bk.i) * 0.35 + bk.y, Math.sin(a) * r);
    };
    baskets.forEach((bk) => { bk.pos.copy(posAt(bk, 0)); bk.g.position.copy(bk.pos); bk.rb.setTranslation(bk.pos, true); });
    for (const bk of baskets) b.crate(bk.pos.x, bk.pos.y + 0.6, bk.pos.z, 0.6);
    const leak = { timer: 18, next: 0 };
    const spawns: THREE.Vector3[] = [];
    for (let k = 0; k < 5; k++) for (const bk of baskets) spawns.push(bk.pos.clone().add(new THREE.Vector3([-1, 1, -1, 1, 0][k] * 1.1, 0.1, [-1, -1, 1, 1, 0][k] * 1.1)));
    return {
      state: { baskets, leak },
      movers: baskets.map((bk) => bk.g),
      id: 'balloons', name: 'Balloon Ride', killY: -9, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: spawns.slice(0, 15),
      edgeDist: (p) => Math.max(...baskets.map((bk) => bk.state === 'gone' ? -99 : (bk.state === 'fly' ? 0 : -3) + Math.min(S / 2 - Math.abs(p.x - bk.g.position.x), S / 2 - Math.abs(p.z - bk.g.position.z)))),
      outMsg: (v, by) => (by ? `${by} threw ${v} out of the basket!` : `${v} fell out of the sky!`),
      // Which balloons have popped (online players hide them; the baskets themselves are movers).
      netState: () => baskets.map((bk) => (bk.state === 'fall' || bk.state === 'gone' ? 1 : 0)),
      applyNetState: (a) => baskets.forEach((bk, i) => { bk.env.visible = !a[i]; }),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the baskets are movers
        // Every 20 s one balloon starts losing air: it sinks slowly, then pops and its basket drops away, gone for good
        // (user request: it's destroyed, it doesn't come back). The last balloon never leaks.
        leak.timer -= dt;
        if (leak.timer <= 0) {
          const ok = baskets.filter((bk) => bk.state === 'fly');
          if (ok.length > 1) {
            const bk = ok[Math.floor(Math.random() * ok.length)];
            bk.state = 'leak'; bk.timer = 7;
            fx.announce(`🎈 The ${names[bk.i]} balloon is losing air!`); fx.sound('horn');
          }
          leak.timer = Math.max(12, 20 - fx.roundTime() * 0.05);
        }
        for (const bk of baskets) {
          bk.timer -= dt;
          if (bk.state === 'leak') { bk.y -= dt * 0.35; bk.env.scale.set(1 - (7 - bk.timer) * 0.04, 1.2 - (7 - bk.timer) * 0.06, 1 - (7 - bk.timer) * 0.04); }
          else if (bk.state === 'fall') { bk.sink += dt * 9; bk.y -= bk.sink * dt; if (bk.timer <= 0) { bk.state = 'gone'; bk.y = -200; bk.g.visible = false; } }
          if (bk.state === 'leak' && bk.timer <= 0) {
            // POP: the balloon bursts into scraps and the basket starts to drop.
            bk.state = 'fall'; bk.timer = 3; bk.env.visible = false;
            const at = bk.g.position.clone().add(new THREE.Vector3(0, 8.2, 0));
            fx.burst(at, cols[bk.i], 30); fx.burst(at, 0xffffff, 12); fx.sound('crush');
            fx.announce(`💥 The ${names[bk.i]} balloon popped!`);
          }
          const p = posAt(bk, t);
          bk.g.position.copy(p); bk.rb.setNextKinematicTranslation(p);
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 29. Lily Pond (lily pads that sink, and a big frog) ----------------

const pond: ArenaDef = {
  id: 'pond', name: 'Lily Pond', hazard: 'Lily pads on a murky pond: too many on one pad and it sinks, and the big frog flattens whoever it lands next to',
  sky: [0x7fc8a9, 0xf4ffe0, 0xcfeccf],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const WATER = -0.45;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), toyMaterial(0x3d6b4f, { roughness: 0.2, clearcoat: 1 })); water.rotation.x = -Math.PI / 2; water.position.y = WATER; b.add(water);
    const padMat = toyMaterial(0x5cbf4a, { roughness: 0.6, clearcoat: 0.3 }), rimMat = toyMaterial(0x3f9a35, { roughness: 0.6 });
    const layout: [number, number, number][] = [[0, 0, 3.2], [-5.6, -1.2, 2.4], [5.4, -1.6, 2.5], [-3.2, 4.4, 2.3], [3.6, 4.6, 2.4], [-2.4, -5.6, 2.2], [3, -5.8, 2.3], [-8.4, 3.6, 2.0], [8.6, 3.2, 2.1]];
    const pads = layout.map(([x, z, r], i) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); b.add(g);
      const notch = 0.5, start = (i * 1.3) % (Math.PI * 2);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.3, 40, 1, false, start + notch / 2, Math.PI * 2 - notch), padMat); top.position.y = -0.15; top.castShadow = true; top.receiveShadow = true; g.add(top);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.08, 8, 40, Math.PI * 2 - notch), rimMat); rim.rotation.x = Math.PI / 2; rim.rotation.z = -(start + notch / 2) - Math.PI / 2; rim.position.y = -0.02; g.add(rim);
      if (i % 3 === 0) { const flower = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), toyMaterial(0xffb3d9)); flower.scale.y = 0.6; flower.position.set(r * 0.5, 0.15, -r * 0.3); g.add(flower); }
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, z));
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.15, r).setTranslation(0, -0.15, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      return { x, z, r, g, rb, sink: 0, load: 0 };
    });
    // Reeds and cattails round the edge, and lily flowers floating about.
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, d = 14 + Math.random() * 10;
      const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.5 + Math.random() * 2, 6), toyMaterial(0x4f8a3c, { clearcoat: 0 })); reed.position.set(Math.cos(a) * d, WATER + 1.2, Math.sin(a) * d - 3); reed.rotation.z = (Math.random() - 0.5) * 0.3; b.add(reed);
      if (i % 2) { const tip = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.5, 4, 8), toyMaterial(0x6b4a2a)); tip.position.set(reed.position.x, WATER + 2.8, reed.position.z); b.add(tip); }
    }
    // The frog: sits on a pad, hops to another (a shadow ring marks where), and flattens anyone near where it lands.
    const frog = new THREE.Group(); b.add(frog);
    const green = toyMaterial(0x4caf50, { roughness: 0.5 }), belly = toyMaterial(0xd9f2b0);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), green); fb.scale.set(1.2, 0.8, 1); fb.position.y = 0.8; fb.castShadow = true; withOutline(fb, 0.04); frog.add(fb);
    const bel = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 12), belly); bel.scale.set(1, 0.7, 0.6); bel.position.set(0, 0.65, 0.55); frog.add(bel);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), toyMaterial(0xffffff)); eye.position.set(sx * 0.5, 1.55, 0.35); frog.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), toyMaterial(0x1a1426)); pupil.position.set(sx * 0.52, 1.58, 0.62); frog.add(pupil);
      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), green); leg.scale.set(0.7, 0.5, 1.3); leg.position.set(sx * 1.05, 0.35, -0.2); frog.add(leg);
    }
    const mark = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.6, 36), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2; mark.position.set(0, -100, 0); b.add(mark);
    const fr = { pad: 7, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, state: 'sit' as 'sit' | 'aim' | 'hop', timer: 6, n: 0, toPad: 0 };
    const padTop = (pd: (typeof pads)[number]) => -pd.sink;
    frog.position.set(pads[7].x, 0, pads[7].z);
    b.ball(-5.6, 0.6, -1.2, 0xffd23f); b.ball(5.4, 0.6, -1.6, 0xff5d73);
    const onPad = (p: THREE.Vector3, pd: (typeof pads)[number]) => Math.hypot(p.x - pd.x, p.z - pd.z) < pd.r && p.y > padTop(pd) - 0.5 && p.y < padTop(pd) + 2.2;
    const spawns: THREE.Vector3[] = [];
    pads.forEach((pd, i) => { if (i === 7) return; spawns.push(new THREE.Vector3(pd.x + pd.r * 0.4, 0.1, pd.z), new THREE.Vector3(pd.x - pd.r * 0.4, 0.1, pd.z)); });
    return {
      state: { pads, fr },
      movers: [...pads.map((pd) => pd.g), frog, mark],
      id: 'pond', name: 'Lily Pond', killY: -1.8, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: spawns.slice(0, 15),
      // Standing room on the best pad; a pad that's sinking counts as less, and so does the frog's landing spot.
      edgeDist: (p) => {
        let d = Math.max(...pads.map((pd) => pd.r - Math.hypot(p.x - pd.x, p.z - pd.z) - (pd.load >= 3 ? 1.5 : 0)));
        if (fr.state !== 'sit') d = Math.min(d, Math.hypot(p.x - fr.to.x, p.z - fr.to.z) - 2);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the pond!` : `${v} sank in the pond!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: pads, frog and ring are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Each pad sinks while three or more are on it (props count half), and floats back up when it's lighter.
        for (const pd of pads) {
          pd.load = alive.filter((f) => onPad(f.pos(), pd)).length + b.props.filter((pr) => { const q = pr.rb.translation(); return onPad(new THREE.Vector3(q.x, q.y, q.z), pd); }).length * 0.5;
          const want = pd.load >= 3 ? 3 : pd.load >= 2 ? 0.25 : 0;
          pd.sink += THREE.MathUtils.clamp(want - pd.sink, -0.5 * dt, (pd.load >= 3 ? 0.3 : 0.5) * dt);
          pd.g.position.y = -pd.sink; pd.rb.setNextKinematicTranslation({ x: pd.x, y: -pd.sink, z: pd.z });
        }
        // The frog.
        fr.timer -= dt;
        if (fr.state === 'sit') {
          frog.position.set(pads[fr.pad].x, padTop(pads[fr.pad]), pads[fr.pad].z);
          if (fr.timer <= 0) {
            // Hop toward whoever's around (a random pad that has someone on it, if any).
            const busy = pads.map((pd, i) => i).filter((i) => i !== fr.pad && alive.some((f) => onPad(f.pos(), pads[i])));
            const pool = busy.length ? busy : pads.map((_, i) => i).filter((i) => i !== fr.pad);
            fr.toPad = pool[Math.floor(Math.random() * pool.length)];
            const pd = pads[fr.toPad];
            const ang = Math.random() * Math.PI * 2, off = Math.random() * (pd.r - 1.2);
            fr.to.set(pd.x + Math.cos(ang) * off, 0, pd.z + Math.sin(ang) * off);
            fr.from.copy(frog.position);
            fr.state = 'aim'; fr.timer = 1.1; mark.position.set(fr.to.x, padTop(pd) + 0.05, fr.to.z); fx.sound('beep');
          }
        } else if (fr.state === 'aim') {
          frog.scale.y = 1 - Math.sin(t * 20) * 0.08;
          if (fr.timer <= 0) { fr.state = 'hop'; fr.t = 0; frog.scale.y = 1; fx.sound('whoosh'); }
        } else {
          fr.t += dt / 0.75;
          const k = Math.min(1, fr.t);
          frog.position.lerpVectors(fr.from, fr.to, k); frog.position.y += Math.sin(k * Math.PI) * 4;
          frog.rotation.y = Math.atan2(fr.to.x - fr.from.x, fr.to.z - fr.from.z);
          if (k >= 1) {
            // SPLAT: everyone close by is knocked out and thrown off it.
            for (const f of alive) {
              const p = f.pos(), d = Math.hypot(p.x - fr.to.x, p.z - fr.to.z);
              if (d > 1.9 || p.y > 2.5) continue;
              if (!f.isKO()) f.knockOut(2);
              f.applyImpulseAll(new THREE.Vector3(((p.x - fr.to.x) / (d || 1)) * 7, 4, ((p.z - fr.to.z) / (d || 1)) * 7));
              fx.feed(`🐸 ${f.name} got squashed by the frog!`);
            }
            fx.shake(0.35); fx.sound('crush'); fx.burst(fr.to.clone().setY(0.3), 0x7cd67c, 14);
            fr.pad = fr.toPad; fr.n++; fr.state = 'sit'; fr.timer = Math.max(2.5, 5 - fr.n * 0.2); mark.position.y = -100;
            const pd = pads[fr.pad]; fr.to.x = pd.x; fr.to.z = pd.z; // sit in the middle of its pad again
          }
        }
        recycleProps(b.props, -4, () => { const pd = pads[Math.floor(Math.random() * pads.length)]; return new THREE.Vector3(pd.x, 3, pd.z); });
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 30. Airlock (a space station room that opens to space) ----------------

const airlock: ArenaDef = {
  id: 'airlock', name: 'Airlock', hazard: 'A space station: when the airlock opens, everything gets sucked out into space. Grab a pole or a rail and hold on!',
  sky: [0x05030f, 0x1a1040, 0x0a0820],
  gravity: -14,
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 14, H = 5, DOOR = 4.4;
    const floorTex = patternTexture('#9aa3ad', '#8a939d', 8, 0.02, 'tiles'); floorTex.repeat.set(5, 3);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: floorTex, metalness: 0.5, roughness: 0.4 }), { square: true });
    const wall = toyMaterial(0xdfe5ec, { metalness: 0.3, roughness: 0.45 });
    b.box(0, H / 2, -D / 2 - 0.25, W + 1, H, 0.5, wall);
    b.box(-W / 2 - 0.25, H / 2, 0, 0.5, H, D + 1, wall);
    // The right wall has the airlock in the middle.
    const side = (D - DOOR) / 2;
    b.box(W / 2 + 0.25, H / 2, -(DOOR / 2 + side / 2), 0.5, H, side, wall);
    b.box(W / 2 + 0.25, H / 2, DOOR / 2 + side / 2, 0.5, H, side, wall);
    b.box(0, 0.45, D / 2 + 0.25, W + 1, 0.9, 0.5, toyMaterial(0x30343c), { outline: true });
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 + 0.5, 4, 0.25).setTranslation(0, 4, D / 2 + 0.25).setCollisionGroups(worldGroups()), physics.ground));
    // Windows with stars, a hazard-striped door frame and a flashing light.
    const stars = canvasTex(256, 128, (g) => { g.fillStyle = '#05030f'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 90; i++) { g.fillStyle = '#fff'; g.globalAlpha = Math.random(); g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2); } g.globalAlpha = 1; g.fillStyle = '#4dabf7'; g.beginPath(); g.arc(200, 90, 30, 0, Math.PI * 2); g.fill(); });
    for (const x of [-7, 0, 7]) { const win = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.2), new THREE.MeshBasicMaterial({ map: stars })); win.position.set(x, 2.8, -D / 2 + 0.01); b.add(win); }
    const stripe = canvasTex(128, 16, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#1a1426' : '#ffd23f'; g.fillRect(i * 16, 0, 16, 16); } });
    stripe.wrapS = THREE.RepeatWrapping; stripe.repeat.set(3, 1);
    b.box(W / 2 - 0.05, H - 0.2, 0, 0.2, 0.4, DOOR + 0.4, toyMaterial(0xffffff, { map: stripe }), { collide: false });
    b.box(W / 2 - 1.2, 0.02, 0, 2.2, 0.04, DOOR, toyMaterial(0xffffff, { map: stripe }), { collide: false });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x551111 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), lampMat); lamp.position.set(W / 2 - 0.3, H - 0.7, -DOOR / 2 - 0.6); b.add(lamp);
    // Poles to hold on to, and a rail along the back wall.
    const metal = toyMaterial(0xffd23f, { metalness: 0.6, roughness: 0.3 });
    for (const [x, z] of [[-7, -3], [-7, 3], [-1, 0], [4, -4], [4, 4], [8.5, 0]]) { const pole = b.cylinder(x, 1.6, z, 0.14, 3.2, metal, 14); withOutline(pole, 0.02); }
    b.box(0, 1.3, -D / 2 + 0.15, W - 2, 0.15, 0.15, metal);
    // The door: slides up into the ceiling when the airlock opens.
    const door = new THREE.Mesh(new RoundedBoxGeometry(0.4, H, DOOR, 2, 0.08), toyMaterial(0x8a939d, { metalness: 0.6, roughness: 0.35 }));
    door.position.set(W / 2 + 0.25, H / 2, 0);
    const drb = b.kinematic(door, RAPIER.ColliderDesc.cuboid(0.2, H / 2, DOOR / 2));
    // Space outside, past the door: stars and a planet.
    for (let i = 0; i < 200; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2; st.position.set(Math.cos(a) * Math.cos(e) * 70, Math.sin(e) * 70, Math.sin(a) * Math.cos(e) * 70); b.add(st); }
    const planet = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 24), toyMaterial(0x4dabf7, { roughness: 0.6 })); planet.position.set(50, -20, -40); b.add(planet);
    b.crate(-4, 0.5, 2); b.crate(2, 0.5, -3, 0.6); b.barrel(-9, 0.6, -4, 0xd6372e); b.ball(0, 0.6, 3, 0xffd23f);
    // Open 4 s (was 3; user request: longer, as long as grip lasts): full grip holds ~6.25 s, so grabbing on when the
    // 2 s warning starts still just lasts until it closes.
    const CYCLE = 19, WARN_AT = 12, OPEN_AT = 14, CLOSE_AT = 18;
    const lock = { phase: 0, warned: false, lift: 0 };
    const DOOR_POS = new THREE.Vector3(W / 2 + 0.5, 1, 0);
    const open = () => lock.phase >= OPEN_AT && lock.phase < CLOSE_AT;
    // A manual switch on the back wall (user request): punch, kick or headbutt the big red button and the airlock starts
    // opening right away (the usual 2 s warning first). It works whenever the airlock is shut and has been for 2 s.
    const SW = new THREE.Vector3(-3.5, 1.65, -D / 2 + 0.3); // about punch / headbutt height
    const panel = new THREE.Mesh(new RoundedBoxGeometry(1.3, 1.5, 0.2, 2, 0.06), toyMaterial(0xffffff, { map: stripe }));
    panel.position.set(SW.x, SW.y, -D / 2 + 0.1); withOutline(panel, 0.03); b.add(panel);
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.9, 1.05, 0.12, 2, 0.05), toyMaterial(0x30343c, { metalness: 0.5 })); plate.position.set(SW.x, SW.y, -D / 2 + 0.24); b.add(plate);
    const btnMat = toyMaterial(0xff2a2a, { roughness: 0.25, clearcoat: 1, emissive: 0x550000 });
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 24), btnMat); btn.rotation.x = Math.PI / 2; btn.position.set(SW.x, SW.y - 0.1, -D / 2 + 0.4); withOutline(btn, 0.02); b.add(btn);
    const readyMat = new THREE.MeshBasicMaterial({ color: 0x3dff6a });
    const ready = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), readyMat); ready.position.set(SW.x, SW.y + 0.38, -D / 2 + 0.32); b.add(ready);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, (g) => { g.fillStyle = '#1a1426'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ffd23f'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AIRLOCK', 128, 34); }) }));
    label.position.set(SW.x, SW.y + 0.95, -D / 2 + 0.22); b.add(label);
    const canPress = () => lock.phase >= 2 && lock.phase < WARN_AT;
    let pressT = 0;
    return {
      state: { lock },
      movers: [door],
      id: 'airlock', name: 'Airlock', killY: -6, center: new THREE.Vector3(-2, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(15, 4.5, 0.1, -3, 0),
      // While the airlock is about to open (or open), the door counts as a deadly edge, farther out the closer it is.
      edgeDist: (p) => {
        const d = Math.min(W / 2 - p.x + 0.2, 99);
        return lock.phase >= WARN_AT && lock.phase < CLOSE_AT ? Math.min(d, Math.hypot(p.x - DOOR_POS.x, p.z) - 9) : Math.max(1.5, d);
      },
      outMsg: (v, by) => (by ? `${by} sent ${v} out the airlock!` : `${v} got sucked out into space!`),
      netState: () => [lock.phase],
      applyNetState: (a) => { lock.phase = a[0] ?? 0; },
      update(dt, t, fighters, fx) {
        lampMat.color.setHex(lock.phase >= WARN_AT && lock.phase < CLOSE_AT && Math.sin(t * 14) > 0 ? 0xff2222 : 0x551111);
        readyMat.color.setHex(canPress() ? 0x3dff6a : 0x551111);
        pressT = Math.max(0, pressT - dt);
        btn.position.z = -D / 2 + 0.4 - (pressT > 0 ? 0.12 : 0);
        if (!fighters.length) return; // online players: the door is a mover, the phase comes in netState
        // Someone hit the switch: the airlock starts opening now.
        if (canPress()) {
          const who = fighters.find((f) => f.alive && !f.removed && f.strikePoints().some((sp) => sp.distanceTo(SW) < 0.9));
          if (who) {
            lock.phase = WARN_AT; pressT = 0.4;
            fx.announce(`🔴 ${who.name} hit the airlock switch! Hold on to something!`); fx.sound('horn'); fx.sound('beep');
          }
        }
        const before = lock.phase;
        lock.phase = (lock.phase + dt) % CYCLE;
        if (before < WARN_AT && lock.phase >= WARN_AT) { fx.announce('⚠️ Airlock opening! Hold on to something!'); fx.sound('horn'); }
        if (before < OPEN_AT && lock.phase >= OPEN_AT) { fx.sound('whoosh'); fx.shake(0.4); }
        // The door slides up while it's open.
        const want = open() ? H + 0.2 : 0;
        lock.lift += THREE.MathUtils.clamp(want - lock.lift, -dt * 6, dt * 10);
        door.position.y = H / 2 + lock.lift; drb.setNextKinematicTranslation({ x: door.position.x, y: door.position.y, z: 0 });
        if (open()) {
          // Suction toward the open door: strong near it, weaker across the room. Holding a pole or rail keeps you in.
          // Way stronger than it was (user request): 48 (was 26), and it reaches right across the room.
          pushZone(fighters, b.props, (p) => Math.max(0.35, 1 - Math.hypot(p.x - DOOR_POS.x, p.z) / 40), (p) => {
            const to = DOOR_POS.clone().sub(p); to.y = to.y * 0.3; return to.normalize().multiplyScalar(48);
          }, dt);
        }
        // Out past the door: gone into space.
        for (const f of fighters) if (f.alive && !f.removed && f.pos().x > W / 2 + 1.5) fx.eliminate(f, 'space');
        for (const pr of b.props) { const q = pr.rb.translation(); if (q.x > W / 2 + 6) { pr.rb.setTranslation({ x: -6 + Math.random() * 6, y: 2, z: (Math.random() - 0.5) * 6 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); } }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 31. Domino Table (giant dominoes toppling across a table) ----------------

const dominoes: ArenaDef = {
  id: 'dominoes', name: 'Domino Table', hazard: 'Giant dominoes snake across the table: a rolling marble starts the chain, and a falling domino flattens you',
  sky: [0xffe7c7, 0xfff8ee, 0xf6e3cc],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16;
    const wood = patternTexture('#8a5a34', '#7a4e2d', 6, 0.04, 'planks'); wood.repeat.set(4, 3);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: wood, roughness: 0.5, clearcoat: 0.5 }), { square: true });
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(W - 3, D - 3), toyMaterial(0x2f7d4f, { roughness: 0.95, clearcoat: 0 })); felt.rotation.x = -Math.PI / 2; felt.position.y = 0.01; b.add(felt);
    // The room far below and around (no landing: off the table is out).
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), toyMaterial(0x9b3b3b, { roughness: 1, clearcoat: 0 })); rug.rotation.x = -Math.PI / 2; rug.position.y = -12; b.add(rug);
    for (const [x, z] of [[-W / 2 + 1, -D / 2 + 1], [W / 2 - 1, -D / 2 + 1], [-W / 2 + 1, D / 2 - 1], [W / 2 - 1, D / 2 - 1]]) b.box(x, -6.5, z, 1.2, 11, 1.2, toyMaterial(0x6b4a2a), { collide: false });
    // The dominoes: white with black pips, standing in an S down the table.
    const dMat = toyMaterial(0xfafafa, { roughness: 0.3, clearcoat: 0.8 });
    const pipTex = canvasTex(64, 128, (g) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#1a1426'; g.fillRect(4, 62, 56, 4); for (const [x, y] of [[20, 20], [44, 44], [32, 32], [20, 84], [44, 108]]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); } });
    const faceMat = toyMaterial(0xffffff, { map: pipTex, roughness: 0.3, clearcoat: 0.8 });
    const DW = 1.5, DH = 2.6, DT = 0.45;
    const spots: { x: number; z: number; yaw: number }[] = [];
    const path = (u: number) => new THREE.Vector3(-9 + u * 18, 0, Math.sin(u * Math.PI * 2) * 4.2);
    const N = 17;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), p = path(u), q = path(Math.min(1, u + 0.01)).sub(path(Math.max(0, u - 0.01)));
      spots.push({ x: p.x, z: p.z, yaw: Math.atan2(-q.z, q.x) });
    }
    const pieces = spots.map((sp) => {
      const pr = b.block(sp.x, DH / 2, sp.z, DT, DH, DW, [faceMat, faceMat, dMat, dMat, dMat, dMat] as unknown as THREE.Material, 7); pr.sturdy = true; // pips on the two big faces (±x)
      return { pr, sp };
    });
    const marble = b.sphere(-11, 0.75, path(0).z, 0.7, toyMaterial(0x4dabf7, { roughness: 0.1, clearcoat: 1, transmission: 0 }), 10, 0.2); marble.sturdy = true;
    const reset = (all: boolean) => {
      for (const { pr, sp } of pieces) {
        // Don't drop a domino back on top of someone standing on its spot.
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw);
        pr.rb.setTranslation({ x: sp.x, y: DH / 2 + 0.02, z: sp.z }, true); pr.rb.setRotation(q, true);
        pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); pr.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      if (all) { marble.rb.setTranslation({ x: -11, y: 0.75, z: path(0).z }, true); marble.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    };
    reset(true);
    const run = { timer: 4, n: 0, rolled: false, hitCd: new Map<number, number>() };
    return {
      state: { run },
      id: 'dominoes', name: 'Domino Table', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(30, 6.2, 0.1).filter((p) => spots.every((sp) => Math.hypot(p.x - sp.x, p.z - sp.z) > 1.6)).slice(0, 15),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the table!` : `${v} fell off the table!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: dominoes and marble are props (sent every snapshot)
        // Roll the marble into the first domino, then stand them all up again every 22 s.
        run.timer -= dt;
        if (!run.rolled && run.timer <= 0) { run.rolled = true; marble.rb.setLinvel({ x: 9, y: 0, z: 0 }, true); fx.announce('🁢 Here comes the marble!'); fx.sound('whoosh'); }
        if (run.rolled && run.timer <= -18) {
          const blocked = fighters.some((f) => f.alive && !f.removed && spots.some((sp) => Math.hypot(f.pos().x - sp.x, f.pos().z - sp.z) < 1.4));
          if (!blocked || run.timer <= -24) { reset(true); run.rolled = false; run.n++; run.timer = 3; fx.feed('🁢 The dominoes are back up!'); }
        }
        // A domino falling over onto someone knocks them out.
        const alive = fighters.filter((f) => f.alive && !f.removed);
        for (const { pr } of pieces) {
          const w = pr.rb.angvel(), spin = Math.hypot(w.x, w.z);
          if (spin < 1.6) continue;
          const q = pr.rb.translation(), c = new THREE.Vector3(q.x, q.y, q.z);
          if (c.y > DH / 2 - 0.1) continue; // still mostly upright
          for (const f of alive) {
            if ((run.hitCd.get(f.id) ?? 0) > t) continue;
            const p = f.pos();
            if (Math.hypot(p.x - c.x, p.z - c.z) < 1.3 && p.y < c.y + 1.2) {
              run.hitCd.set(f.id, t + 2);
              if (!f.isKO()) f.knockOut(2);
              fx.sound('crush'); fx.shake(0.25);
              fx.feed(`🁢 ${f.name} got flattened by a domino!`);
            }
          }
        }
        // Dominoes or the marble off the table come back on it.
        recycleProps(b.props, -8, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 32. Sinking Sands (a desert plateau with quicksand) ----------------

const desert: ArenaDef = {
  id: 'desert', name: 'Sinking Sands', hazard: 'Quicksand pits open up and swallow you slowly (jump to struggle out!), sandstorms blow, and cacti prickle',
  sky: [0x5aa9e6, 0xffe0a8, 0xf6d49a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16, T = 2;
    const COLS = W / T, ROWS = D / T;
    const sandTex = patternTexture('#e8c27a', '#dcb46a', 6, 0.05, 'checker');
    const sandMat = toyMaterial(0xffffff, { map: sandTex, roughness: 0.95, clearcoat: 0 });
    const quickMat = toyMaterial(0xffffff, { roughness: 1, clearcoat: 0, map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#b58d4c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#8a6a36'; g.lineWidth = 5;
      for (let r = 10; r < 64; r += 12) { g.beginPath(); g.arc(64, 64, r, r * 0.1, Math.PI * 1.7 + r * 0.1); g.stroke(); }
    }) });
    const warnMat = toyMaterial(0xc99a52, { roughness: 1, clearcoat: 0 });
    const geo = new THREE.BoxGeometry(T, 1, T);
    type Cell = { x: number; z: number; mesh: THREE.Mesh; col: RAPIER.Collider | null; state: number; t: number };
    const cells: Cell[] = [];
    const makeCol = (x: number, z: number) => { const c = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(T / 2, 0.5, T / 2).setTranslation(x, -0.5, z).setCollisionGroups(worldGroups()), physics.ground); b.colliders.push(c); return c; };
    for (let i = 0; i < COLS; i++) for (let k = 0; k < ROWS; k++) {
      const x = -W / 2 + T / 2 + i * T, z = -D / 2 + T / 2 + k * T;
      const mesh = new THREE.Mesh(geo, sandMat); mesh.position.set(x, -0.5, z); mesh.receiveShadow = true; b.add(mesh);
      cells.push({ x, z, mesh, col: makeCol(x, z), state: 0, t: 0 });
    }
    const pits = new Set<Cell>(); // warning or quicksand
    const setState = (c: Cell, st: number) => {
      if (c.state === st) return;
      c.state = st;
      if (st) pits.add(c); else pits.delete(c);
      c.mesh.material = st === 2 ? quickMat : st === 1 ? warnMat : sandMat;
      c.mesh.position.y = st === 2 ? -0.62 : -0.5;
      if (st === 2) { if (c.col && physics.world.getCollider(c.col.handle)) physics.world.removeCollider(c.col, true); c.col = null; }
      else if (!c.col) c.col = makeCol(c.x, c.z);
    };
    const cellOf = (p: THREE.Vector3) => cells.find((c) => Math.abs(p.x - c.x) <= T / 2 && Math.abs(p.z - c.z) <= T / 2);
    // The cliff below the plateau, dunes, and a few cacti on it (they prickle).
    b.box(0, -8, 0, W - 0.2, 14, D - 0.2, toyMaterial(0xc9935a, { roughness: 1, clearcoat: 0 }), { collide: false });
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 25; const dune = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 6, 16, 10), sandMat); dune.scale.y = 0.35; dune.position.set(Math.cos(a) * r, -14, Math.sin(a) * r - 8); b.add(dune); }
    const cactusMat = toyMaterial(0x4f9a4a, { roughness: 0.7 });
    const cacti = [[-8, -4.5], [7.5, 4.5], [9, -5.5]].map(([x, z]) => {
      const c = b.cylinder(x, 1.3, z, 0.4, 2.6, cactusMat, 14); withOutline(c, 0.03);
      for (const sx of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 10), cactusMat); arm.position.set(x + sx * 0.55, 1.6 + sx * 0.2, z); b.add(arm); }
      return { x, z };
    });
    b.barrel(-3, 0.6, 3, 0x8a5a34); b.crate(4, 0.5, -2, 0.7, 0xd9b26a); b.ball(1, 0.6, 4, 0xff9f43);
    const sand = { timer: 5, n: 0, storm: 0, stormDir: 1, stormT: 14 };
    const prick = new Map<number, number>();
    return {
      state: { sand },
      id: 'desert', name: 'Sinking Sands', killY: -3, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]);
        for (const c of pits) d = Math.min(d, rectDist(p, { x: c.x, z: c.z, w: T, d: T }) - (c.state === 1 ? 0.2 : 0));
        return d;
      },
      outMsg: (v, by) => (by ? `${by} fed ${v} to the quicksand!` : `${v} sank in the quicksand!`),
      netState: () => cells.map((c) => c.state),
      applyNetState: (a) => cells.forEach((c, i) => setState(c, a[i] ?? 0)),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the pits come in netState
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // A new pit every 5 s (down to 2.5 s): it darkens for 1.5 s, then turns to quicksand for 12 s.
        sand.timer -= dt;
        if (sand.timer <= 0) {
          sand.n++; sand.timer = Math.max(2.5, 5 - sand.n * 0.2);
          const free = cells.filter((c) => c.state === 0 && Math.abs(c.x) < W / 2 - 1);
          const c = free[Math.floor(Math.random() * free.length)];
          if (c) { setState(c, 1); c.t = 1.5; }
        }
        for (const c of pits) {
          c.t -= dt;
          if (c.t > 0) continue;
          if (c.state === 1) { setState(c, 2); c.t = 12; fx.sound('whoosh'); }
          else if (!alive.some((f) => cellOf(f.pos()) === c)) setState(c, 0); // fills in once nobody's in it
        }
        // Quicksand: no standing up in it, you sink slowly and can barely move. Jumping (hopping) gets you out.
        for (const f of alive) {
          const c = cellOf(f.pos());
          if (!c || c.state !== 2 || f.pos().y > 0.9) continue;
          f.caughtT = 0.15;
          for (const pt of f.parts) { const v = pt.rb.linvel(); pt.rb.setLinvel({ x: v.x * 0.9, y: Math.max(v.y, -0.55), z: v.z * 0.9 }, true); }
        }
        // Sandstorms: every 14 s a gust blows across the plateau for 3 s.
        sand.stormT -= dt;
        if (sand.stormT <= 0 && sand.storm <= 0) { sand.storm = 3; sand.stormDir = Math.random() < 0.5 ? -1 : 1; sand.stormT = 14; fx.announce(`🌪️ Sandstorm from the ${sand.stormDir > 0 ? 'left' : 'right'}!`); }
        if (sand.storm > 0) {
          sand.storm -= dt;
          pushZone(fighters, b.props, () => 1, () => new THREE.Vector3(sand.stormDir * 9, 0, 0), dt);
          if (Math.random() < dt * 20) fx.burst(new THREE.Vector3(-sand.stormDir * W / 2, 0.5 + Math.random() * 2, (Math.random() - 0.5) * D), 0xe8c27a, 2);
        }
        // Cacti prickle anyone who touches them.
        for (const f of alive) {
          if ((prick.get(f.id) ?? 0) > t) continue;
          const p = f.pos();
          for (const cc of cacti) {
            const d = Math.hypot(p.x - cc.x, p.z - cc.z);
            if (d > 0.95) continue;
            prick.set(f.id, t + 1); f.takeHit(22, null);
            f.applyImpulseAll(new THREE.Vector3(((p.x - cc.x) / (d || 1)) * 4, 2, ((p.z - cc.z) / (d || 1)) * 4));
            fx.sound('punch');
          }
        }
        recycleProps(b.props, -4, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 33. Laser Grid (jump the low beams, duck the high ones) ----------------

const lasers: ArenaDef = {
  id: 'lasers', name: 'Laser Grid', hazard: 'Laser beams sweep across the deck: jump the low red ones, lie flat under the high blue ones',
  sky: [0x0a0820, 0x2a1060, 0x120a30],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 20, D = 14, LOW = 0.35, HIGH = 1.3;
    const grid = canvasTex(256, 256, (g) => { g.fillStyle = '#16123a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#5a3cff'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } });
    grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(5, 3.5);
    b.box(0, -0.4, 0, W, 0.8, D, toyMaterial(0xffffff, { map: grid, emissive: 0xffffff, emissiveMap: grid, emissiveIntensity: 0.35, roughness: 0.3 }), { square: true });
    const edge = new THREE.MeshBasicMaterial({ color: 0x40e0ff });
    for (const [x, z, w, d] of [[0, -D / 2, W, 0.12], [0, D / 2, W, 0.12], [-W / 2, 0, 0.12, D], [W / 2, 0, 0.12, D]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), edge); m.position.set(x, 0.02, z); b.add(m); }
    // Emitter posts on both sides that the beams run between.
    const postMat = toyMaterial(0x30343c, { metalness: 0.6 });
    for (const sx of [-1, 1]) for (const z of [-D / 2, D / 2]) { const p = b.cylinder(sx * (W / 2 + 0.4), 1, z, 0.3, 2, postMat, 12); withOutline(p, 0.02); }
    for (let i = 0; i < 120; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 30; st.position.set(Math.cos(a) * r, -10 + Math.random() * 40, Math.sin(a) * r - 10); b.add(st); }
    // The beam: one glowing bar across the deck, low (red) or high (blue).
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, W + 1, 10), beamMat); beam.rotation.z = Math.PI / 2; beam.position.set(0, -100, 0); b.add(beam);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, W + 1, 10), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.25, depthWrite: false })); beam.add(glow);
    b.crate(-4, 0.5, 2); b.crate(5, 0.5, -3, 0.6); b.ball(0, 0.6, -4, 0x40e0ff);
    const L = { state: 'wait' as 'wait' | 'warn' | 'run', timer: 4, low: true, z: 0, prevZ: 0, dir: 1, id: 0, n: 0, hit: new Set<number>() };
    const SPEED = 7;
    const approaching = (p: THREE.Vector3, ahead: number) => L.state === 'run' && (p.z - L.z) * L.dir > -0.2 && (p.z - L.z) * L.dir < ahead;
    return {
      state: { L },
      movers: [beam],
      id: 'lasers', name: 'Laser Grid', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 4.5),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the grid!` : `${v} fell off the grid!`),
      jumpNow: (p) => L.low && approaching(p, 1.1),
      duckNow: (p) => (!L.low && (L.state === 'warn' || approaching(p, 4)) ? 200 + L.id : 0),
      update(dt, t, fighters, fx) {
        // Low beams are red, high ones blue (online players go by the height of the beam they're sent).
        if (beam.position.y > -50) { beamMat.color.setHex(beam.position.y < 0.8 ? 0xff2a2a : 0x2a8cff); (glow.material as THREE.MeshBasicMaterial).color.copy(beamMat.color); }
        if (!fighters.length) return; // online players: the beam is a mover
        L.timer -= dt;
        if (L.state === 'wait' && L.timer <= 0) {
          L.state = 'warn'; L.timer = 1.2; L.low = Math.random() < 0.5; L.dir = Math.random() < 0.5 ? 1 : -1;
          fx.announce(L.low ? '🔴 Low laser: jump!' : '🔵 High laser: lie down!'); fx.sound('beep');
        } else if (L.state === 'warn' && L.timer <= 0) {
          L.state = 'run'; L.z = L.prevZ = -L.dir * (D / 2 + 0.5); L.id++; L.hit.clear(); fx.sound('whoosh');
        }
        if (L.state === 'run') {
          L.prevZ = L.z; L.z += L.dir * SPEED * (1 + Math.min(0.6, L.n * 0.05)) * dt;
          const lo = Math.min(L.prevZ, L.z) - 0.25, hi = Math.max(L.prevZ, L.z) + 0.25;
          for (const f of fighters) {
            if (!f.alive || f.removed || L.hit.has(f.id)) continue;
            // Low beam: hits your legs unless you're in the air. High beam: hits your head or body unless you're lying flat.
            const hitParts = f.parts.filter((pt) => { const q = pt.rb.translation(); return q.z > lo && q.z < hi && (L.low ? q.y < LOW + 0.2 && q.y > LOW - 0.35 : q.y > HIGH - 0.25 && q.y < HIGH + 0.6); });
            if (!hitParts.length) continue;
            L.hit.add(f.id);
            if (!f.isKO()) f.knockOut(2);
            f.applyImpulseAll(new THREE.Vector3(0, 3, L.dir * 6));
            fx.burst(f.pos(), L.low ? 0xff2a2a : 0x2a8cff, 12); fx.sound('crush');
            fx.feed(`${L.low ? '🔴' : '🔵'} ${f.name} got zapped by a laser!`);
          }
          beam.position.set(0, L.low ? LOW : HIGH, L.z);
          if (Math.abs(L.z) > D / 2 + 0.6) { L.state = 'wait'; L.n++; L.timer = Math.max(1.8, 4 - L.n * 0.12); beam.position.y = -100; }
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 34. Bowling Alley (you're the pins) ----------------

const bowling: ArenaDef = {
  id: 'bowling', name: 'Bowling Alley', hazard: 'You\'re the pins! A giant bowling ball rolls down one of three lanes (an arrow shows which): get out of the way, and stay out of the gutters',
  sky: [0x2a1a40, 0x6a3c8a, 0x3a2050],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const LW = 4.4, GAP = 1.1, N = 3, LEN = 18; // lane width, gutter width, lanes, deck length
    const W = N * LW + (N - 1) * GAP;
    const laneX = (i: number) => -W / 2 + LW / 2 + i * (LW + GAP);
    const maple = patternTexture('#e8c48a', '#d9b070', 10, 0.03, 'planks'); maple.repeat.set(1, 4);
    const laneMat = toyMaterial(0xffffff, { map: maple, roughness: 0.2, clearcoat: 1 });
    const lanes: Rect[] = [];
    for (let i = 0; i < N; i++) {
      const x = laneX(i); lanes.push({ x, z: 0, w: LW, d: LEN });
      b.box(x, -0.5, 0, LW, 1, LEN, laneMat, { square: true });
      for (let a = 0; a < 5; a++) { const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 3), toyMaterial(0x30343c)); arrow.rotation.x = -Math.PI / 2; arrow.position.set(x - 1.2 + a * 0.6, 0.02, 2 - Math.abs(a - 2) * 0.4); b.add(arrow); }
    }
    // Gutters between and beside the lanes (drop in and you're out), the pit at the back.
    const gutterMat = toyMaterial(0x30343c, { metalness: 0.5 });
    for (let i = 0; i <= N; i++) { const x = -W / 2 - GAP / 2 + i * (LW + GAP); const g = new THREE.Mesh(new THREE.BoxGeometry(GAP * 0.9, 0.2, LEN), gutterMat); g.position.set(x, -1.6, 0); b.add(g); }
    const pit = new THREE.Mesh(new THREE.BoxGeometry(W + 6, 0.2, 6), toyMaterial(0x1a1426)); pit.position.set(0, -4, -LEN / 2 - 3); b.add(pit);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W + 8, 8), new THREE.MeshBasicMaterial({ map: canvasTex(512, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#ff5d73'); gr.addColorStop(0.5, '#ffd23f'); gr.addColorStop(1, '#4dabf7'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#1a1426'; g.font = 'bold 90px sans-serif'; g.textAlign = 'center'; g.fillText('STRIKE!', 256, 160);
    }) })); back.position.set(0, 4, -LEN / 2 - 6); b.add(back);
    // A big pin or two to knock about (props).
    const pinMat = toyMaterial(0xffffff, { roughness: 0.2, clearcoat: 1 });
    for (const [x, z] of [[laneX(0), -5], [laneX(2), -4]]) b.reskin(b.block(x, 1.1, z, 0.7, 2.2, 0.7, pinMat, 3), PM.bowlingPin(2.2, 0.7));
    // The ball: rolls from the front of a lane to the back, knocking out everyone in its way.
    const R = 1.3;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), toyMaterial(0x7c2bd6, { roughness: 0.15, clearcoat: 1, metalness: 0.2 })); ball.castShadow = true; withOutline(ball, 0.04);
    for (const [a, e] of [[0.3, 0.4], [0.6, 0.3], [0.45, 0.65]]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), toyMaterial(0x1a1426)); h.position.set(Math.cos(a) * R * 0.98 * Math.cos(e), Math.sin(e) * R * 0.98, Math.sin(a) * R * 0.98 * Math.cos(e)); h.lookAt(h.position.clone().multiplyScalar(2)); ball.add(h); }
    ball.position.set(0, -100, 0); b.add(ball);
    const arrowMark = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2, 3), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.8 })); arrowMark.rotation.x = -Math.PI / 2; arrowMark.position.set(0, -100, 0); b.add(arrowMark);
    const B = { state: 'wait' as 'wait' | 'warn' | 'roll', timer: 5, lane: 0, z: 0, n: 0, hit: new Set<number>() };
    const inLane = (p: THREE.Vector3) => lanes.findIndex((r) => Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2);
    return {
      state: { B },
      movers: [ball, arrowMark],
      id: 'bowling', name: 'Bowling Alley', killY: -3, center: new THREE.Vector3(0, 0, -2), props: b.props,
      spawns: [0, 1, 2].flatMap((i) => [-6, -3, 0, 3, 6].map((z) => new THREE.Vector3(laneX(i) + (z % 2 ? 0.8 : -0.8), 0.1, z))),
      // (Bots don't dodge the ball: getting out of its lane means jumping a gutter, and they'd fall in.)
      edgeDist: (p) => rectEdgeDist(p, lanes),
      outMsg: (v, by, how) => (how === 'ball' ? `${v} got bowled over!` : by ? `${by} knocked ${v} into the gutter!` : `${v} rolled into the gutter!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: ball and arrow are movers
        B.timer -= dt;
        if (B.state === 'wait' && B.timer <= 0) {
          // Aim for the lane with the most people in it (or a random one).
          const counts = lanes.map((_, i) => fighters.filter((f) => f.alive && !f.removed && inLane(f.pos()) === i).length);
          const best = Math.max(...counts);
          const pick = counts.map((c, i) => i).filter((i) => counts[i] === best);
          B.lane = pick[Math.floor(Math.random() * pick.length)];
          B.state = 'warn'; B.timer = 1.6;
          arrowMark.position.set(lanes[B.lane].x, 0.6, LEN / 2 - 1.5);
          fx.announce('🎳 Bowling ball coming!'); fx.sound('horn');
        } else if (B.state === 'warn' && B.timer <= 0) {
          B.state = 'roll'; B.z = LEN / 2 + 3; B.hit.clear(); arrowMark.position.y = -100; fx.sound('whoosh');
        }
        if (B.state === 'roll') {
          const speed = 11 + Math.min(8, B.n * 0.6);
          B.z -= speed * dt;
          const x = lanes[B.lane].x;
          ball.position.set(x, R, B.z); ball.rotation.x -= (speed * dt) / R;
          for (const f of fighters) {
            if (!f.alive || f.removed || B.hit.has(f.id)) continue;
            const p = f.pos();
            if (Math.abs(p.x - x) < R + 0.35 && Math.abs(p.z - B.z) < R + 0.4 && p.y < 2.6) {
              B.hit.add(f.id);
              if (!f.isKO()) f.knockOut(2.5);
              // Sent flying back and off to the side, like a pin.
              f.applyImpulseAll(new THREE.Vector3(Math.sign(p.x - x || (Math.random() - 0.5)) * 7, 6, -9));
              fx.burst(p.clone(), 0xffffff, 14); fx.shake(0.45); fx.sound('crush');
              fx.feed(`🎳 ${f.name} got bowled over!`);
            }
          }
          for (const pr of b.props) { const q = pr.rb.translation(); if (Math.abs(q.x - x) < R + 0.5 && Math.abs(q.z - B.z) < R + 0.5) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: (Math.random() - 0.5) * 8 * m, y: 5 * m, z: -10 * m }, true); } }
          if (B.z < -LEN / 2 - 4) { B.state = 'wait'; B.n++; B.timer = Math.max(3, 6.5 - B.n * 0.25); ball.position.y = -100; if (B.n % 3 === 0) fx.feed('🎳 STRIKE!'); }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3(laneX(Math.floor(Math.random() * N)), 3, -2));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 35. Going Up (elevator cars in an open shaft) ----------------

const elevator: ArenaDef = {
  id: 'elevator', name: 'Going Up', hazard: 'Three elevator cars ride up and down: at the top the ceiling bonks anyone standing (lie flat!), and between them is a long drop',
  sky: [0x6a8fc4, 0xe8eef8, 0xbcc8dc],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const S = 5, GAP = 1.1, TOP = 5.2, CEIL = 1.25; // car size, gap between cars, top stop, ceiling above the top stop
    const xs = [-(S + GAP), 0, S + GAP];
    const carMat = toyMaterial(0xc9d2dc, { metalness: 0.5, roughness: 0.35 }), trim = toyMaterial(0xffd23f);
    const cars = xs.map((x, i) => {
      const g = new THREE.Group(); b.add(g);
      const floor = new THREE.Mesh(new RoundedBoxGeometry(S, 0.4, S, 2, 0.06), carMat); floor.position.y = -0.2; floor.castShadow = true; floor.receiveShadow = true; withOutline(floor, 0.03); g.add(floor);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(S, 0.06, 0.2), trim); edge.position.set(0, 0.02, S / 2 - 0.1); g.add(edge);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, 0));
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(S / 2, 0.2, S / 2).setTranslation(0, -0.2, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      // Each car goes up, waits, comes down, waits: on its own timing.
      return { x, g, rb, y: 0, vy: 0, phase: i * 1.2, period: 9 + i * 1.3, bonked: new Set<number>() }; // all start at the bottom
    });
    const heightAt = (c: (typeof cars)[number], t: number) => {
      const u = ((t + c.phase) % c.period) / c.period; // 0-0.3 bottom, 0.3-0.5 up, 0.5-0.75 top, 0.75-0.95 down
      const ease = (k: number) => k * k * (3 - 2 * k);
      return u < 0.3 ? 0 : u < 0.5 ? TOP * ease((u - 0.3) / 0.2) : u < 0.75 ? TOP : u < 0.95 ? TOP * (1 - ease((u - 0.75) / 0.2)) : 0;
    };
    // The building: back wall with floor numbers, a spiky ceiling over each shaft, cables, and a pit far below.
    const wall = toyMaterial(0x8a7a6a, { roughness: 0.8, clearcoat: 0 });
    b.box(0, 3, -S / 2 - 0.4, 3 * S + 4 * GAP, 14, 0.5, wall);
    for (const x of xs) {
      const ceil = new THREE.Mesh(new RoundedBoxGeometry(S, 0.5, S, 2, 0.06), toyMaterial(0x4a4f5a, { metalness: 0.4 })); ceil.position.set(x, TOP + CEIL + 0.25, 0); b.add(ceil);
      for (let k = 0; k < 9; k++) { const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 8), toyMaterial(0xff5d73)); spike.rotation.x = Math.PI; spike.position.set(x - 1.6 + (k % 3) * 1.6, TOP + CEIL - 0.15, -1.6 + Math.floor(k / 3) * 1.6); b.add(spike); }
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 30, 6), toyMaterial(0x30343c)); cable.position.set(x, TOP + 15, -S / 2 + 0.2); b.add(cable);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 32, (g) => { g.fillStyle = '#1a1426'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#ff9f43'; g.font = 'bold 24px monospace'; g.textAlign = 'center'; g.fillText('▲▼', 32, 24); }) }));
      sign.position.set(x, TOP + CEIL + 1, -S / 2 - 0.1); b.add(sign);
    }
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), toyMaterial(0x1a1426)); pit.rotation.x = -Math.PI / 2; pit.position.y = -10; b.add(pit);
    b.crate(-(S + GAP), 0.5, 1); b.crate(S + GAP, 0.5, -1, 0.6); b.ball(0, 0.6, 1.5, 0xff9f43);
    cars.forEach((c) => { c.y = heightAt(c, 0); c.g.position.set(c.x, c.y, 0); c.rb.setTranslation({ x: c.x, y: c.y, z: 0 }, true); });
    const onCar = (p: THREE.Vector3) => cars.find((c) => Math.abs(p.x - c.x) < S / 2 && Math.abs(p.z) < S / 2 && p.y > c.y - 0.5 && p.y < c.y + 2.5);
    return {
      movers: cars.map((c) => c.g),
      id: 'elevator', name: 'Going Up', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: cars.flatMap((c) => [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3], [0, 0]].map(([dx, dz]) => new THREE.Vector3(c.x + dx, c.y + 0.1, dz))),
      // Standing room on the car you're on (the gaps and the front are the edges).
      edgeDist: (p) => Math.max(...cars.map((c) => Math.min(S / 2 - Math.abs(p.x - c.x), S / 2 - Math.abs(p.z)) - (Math.abs(p.y - c.y) > 1.5 ? 3 : 0))),
      outMsg: (v, by) => (by ? `${by} dropped ${v} down the shaft!` : `${v} fell down the shaft!`),
      // Lie flat when your car is nearly at the top.
      duckNow: (p) => { const c = onCar(p); return c && c.y > TOP - 2 && c.vy >= 0 ? 300 + cars.indexOf(c) : 0; },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the cars are movers
        const rt = fx.roundTime();
        for (const c of cars) {
          const y = heightAt(c, rt);
          c.vy = (y - c.y) / Math.max(dt, 1e-3); c.y = y;
          c.g.position.y = y; c.rb.setNextKinematicTranslation({ x: c.x, y, z: 0 });
          if (y < TOP - 0.3) { c.bonked.clear(); continue; }
          // At the top: the spiky ceiling bonks anyone standing up (once per trip).
          for (const f of fighters) {
            if (!f.alive || f.removed || c.bonked.has(f.id)) continue;
            const hp = f.headPos();
            if (Math.abs(hp.x - c.x) < S / 2 && Math.abs(hp.z) < S / 2 && hp.y > TOP + CEIL - 0.45 && hp.y < TOP + CEIL + 0.5) {
              c.bonked.add(f.id);
              if (!f.isKO()) f.knockOut(2.5);
              f.applyImpulseAll(new THREE.Vector3((Math.random() - 0.5) * 3, -2, 3));
              fx.burst(hp.clone(), 0xffffff, 12); fx.sound('crush'); fx.shake(0.3);
              fx.feed(`🛗 ${f.name} got bonked by the ceiling!`);
            }
          }
        }
        recycleProps(b.props, -8, () => { const c = cars[Math.floor(Math.random() * 3)]; return new THREE.Vector3(c.x, c.y + 3, 0); });
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 36. Spooky Graveyard (open graves, grabbing hands, a ghost) ----------------

const graveyard: ArenaDef = {
  id: 'graveyard', name: 'Spooky Graveyard', hazard: 'Open graves (fall in and you\'re out), zombie hands grab from the ground, and a ghost spooks anyone it floats through',
  sky: [0x1a1030, 0x5a4a8a, 0x2a2048],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16;
    const graves: Rect[] = [{ x: -7, z: -3, w: 1.6, d: 2.8 }, { x: -2, z: 3.5, w: 1.6, d: 2.8 }, { x: 3, z: -3.5, w: 1.6, d: 2.8 }, { x: 7.5, z: 2.5, w: 1.6, d: 2.8 }, { x: -9.5, z: 4.5, w: 1.6, d: 2.8 }, { x: 9.5, z: -5, w: 1.6, d: 2.8 }];
    const grass = patternTexture('#3f5a3a', '#37503a', 8, 0.05, 'checker');
    floorWithHoles(b, W, D, graves, grass);
    // Dirt piles beside the graves, tombstones (solid: something to hide behind and climb), a fence at the back.
    const stone = toyMaterial(0x9a9aa8, { roughness: 0.8, clearcoat: 0 }), dirt = toyMaterial(0x5a3e2a, { roughness: 1, clearcoat: 0 });
    for (const g of graves) {
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), dirt); pile.scale.set(0.8, 0.35, 1.4); pile.position.set(g.x + 1.4, 0, g.z); b.add(pile);
      const ts = b.box(g.x, 0.75, g.z - g.d / 2 - 0.35, 1.3, 1.5, 0.3, stone, { outline: true }); ts.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 20, 1, false, 0, Math.PI), stone); cap.rotation.set(Math.PI / 2, 0, Math.PI / 2); cap.position.set(g.x, 1.5, g.z - g.d / 2 - 0.35); b.add(cap);
    }
    const iron = toyMaterial(0x22222a, { metalness: 0.5 });
    for (let x = -W / 2; x <= W / 2; x += 0.8) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), iron); bar.position.set(x, 0.8, -D / 2 + 0.1); b.add(bar); }
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6c8 })); moon.position.set(18, 22, -40); b.add(moon);
    for (let i = 0; i < 12; i++) { const tr = new THREE.Mesh(new THREE.ConeGeometry(0.4, 6 + Math.random() * 3, 5), toyMaterial(0x2a2030, { clearcoat: 0 })); tr.position.set(-25 + i * 4.5, 0, -16 - Math.random() * 6); tr.rotation.z = (Math.random() - 0.5) * 0.5; b.add(tr); }
    const pumpkin = toyMaterial(0xff8a1f, { roughness: 0.6 });
    b.reskin(b.sphere(-4, 0.7, 6, 0.55, pumpkin, 2.5), PM.pumpkin(0.55)); b.reskin(b.sphere(5, 0.7, 5.5, 0.5, pumpkin, 2.2), PM.pumpkin(0.5)); b.crate(0, 0.5, -6, 0.7, 0x6b4a2a);
    // Zombie hands: a mound shakes, then a hand bursts up and grabs whoever's on it.
    const handMat = toyMaterial(0x8fbf6a, { roughness: 0.7 });
    const hands = [0, 1, 2].map(() => {
      const g = new THREE.Group(); g.position.set(0, -100, 0); b.add(g);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), dirt); mound.scale.y = 0.3; g.add(mound);
      const arm = new THREE.Group(); g.add(arm);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.2, 10), handMat); fore.position.y = 0.6; arm.add(fore);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), handMat); palm.scale.set(1, 1.1, 0.6); palm.position.y = 1.3; arm.add(palm);
      for (let k = 0; k < 4; k++) { const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 6), handMat); fg.position.set(-0.18 + k * 0.12, 1.62, 0); arm.add(fg); }
      return { g, arm, state: 'idle' as 'idle' | 'warn' | 'up' | 'down', t: 0, pos: new THREE.Vector3(), held: new Map<number, number>() };
    });
    // The ghost: floats across the graveyard in a straight line now and then.
    const ghost = new THREE.Group(); ghost.position.set(0, -100, 0); b.add(ghost);
    const ghostMat = toyMaterial(0xf4f6ff, { transparent: true, opacity: 0.75, emissive: 0x8899ff, emissiveIntensity: 0.25 });
    const gb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), ghostMat); gb.position.y = 1.6; ghost.add(gb);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.4, 20, 1, true), ghostMat); skirt.position.y = 0.9; ghost.add(skirt);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), toyMaterial(0x1a1426)); e.position.set(sx * 0.35, 1.9, 0.95); ghost.add(e); }
    const gh = { state: 'wait' as 'wait' | 'float', timer: 12, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, hit: new Set<number>() };
    const hz = { timer: 4, n: 0 };
    const inGrave = (p: THREE.Vector3) => graves.some((g) => rectDist(p, g) < 0);
    return {
      state: { hands, gh },
      movers: [...hands.map((h) => h.g), ...hands.map((h) => h.arm), ghost],
      id: 'graveyard', name: 'Spooky Graveyard', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(30, 5.5).filter((p) => graves.every((g) => rectDist(p, g) > 1.2)).slice(0, 15),
      edgeDist: (p) => {
        let d = Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), ...graves.map((g) => rectDist(p, g)));
        for (const h of hands) if (h.state === 'warn' || h.state === 'up') d = Math.min(d, Math.hypot(p.x - h.pos.x, p.z - h.pos.z) - 1.4);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} buried ${v}!` : `${v} fell in an open grave!`),
      // Someone who goes out climbs back out of a grave as one of the Grave team (user request).
      riseSpot: () => { const g = graves[Math.floor(Math.random() * graves.length)]; return new THREE.Vector3(g.x + 1.4, 0.1, g.z + (Math.random() - 0.5) * 1.5); },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: hands and ghost are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // A hand comes up every 4 s (down to 2 s), right under somebody.
        hz.timer -= dt;
        if (hz.timer <= 0) {
          hz.n++; hz.timer = Math.max(2, 4 - hz.n * 0.12);
          const h = hands.find((x) => x.state === 'idle');
          const standing = alive.filter((f) => !f.grave && !inGrave(f.pos()) && f.pos().y > -0.3); // (never the Grave team: user request)
          if (h && standing.length) {
            const f = standing[Math.floor(Math.random() * standing.length)], p = f.pos();
            h.pos.set(p.x + (Math.random() - 0.5) * 1.2, 0, p.z + (Math.random() - 0.5) * 1.2);
            h.state = 'warn'; h.t = 1.3; h.g.position.copy(h.pos); h.arm.position.set(0, -1.8, 0); h.held.clear(); // (the arm is inside the mound's group)
          }
        }
        for (const h of hands) {
          if (h.state === 'idle') continue;
          h.t -= dt;
          if (h.state === 'warn') { h.g.position.x = h.pos.x + Math.sin(t * 40) * 0.05; if (h.t <= 0) { h.state = 'up'; h.t = 1.8; fx.sound('crush'); } }
          else if (h.state === 'up') {
            h.arm.position.y = Math.min(0, h.arm.position.y + dt * 12);
            // Grabs anyone standing right on it and holds them still, then flings them off.
            for (const f of alive) {
              if (f.grave) continue; // the hands leave the Grave team alone
              const p = f.pos();
              if (Math.hypot(p.x - h.pos.x, p.z - h.pos.z) > 1.1 || p.y > 2) continue;
              if (!h.held.has(f.id)) { h.held.set(f.id, 1); if (!f.isKO()) f.knockOut(2); fx.feed(`🧟 ${f.name} got grabbed by a zombie hand!`); }
              for (const pt of f.parts) { const v = pt.rb.linvel(); pt.rb.setLinvel({ x: v.x * 0.5, y: Math.min(v.y, 0), z: v.z * 0.5 }, true); }
            }
            if (h.t <= 0) {
              for (const f of alive) if (h.held.has(f.id)) { const p = f.pos(), d = Math.hypot(p.x - h.pos.x, p.z - h.pos.z) || 1; f.applyImpulseAll(new THREE.Vector3(((p.x - h.pos.x) / d) * 5 + (Math.random() - 0.5) * 3, 6, ((p.z - h.pos.z) / d) * 5)); }
              h.state = 'down'; h.t = 0.6;
            }
          } else if (h.state === 'down') {
            h.arm.position.y -= dt * 4;
            if (h.t <= 0) { h.state = 'idle'; h.g.position.set(0, -100, 0); h.arm.position.set(0, -1.8, 0); }
          }
        }
        // The ghost: every ~12 s it floats straight across; touching it knocks you out (no knockback, just a fright).
        gh.timer -= dt;
        if (gh.state === 'wait' && gh.timer <= 0) {
          const a = Math.random() * Math.PI * 2;
          gh.from.set(Math.cos(a) * 16, 0, Math.sin(a) * 11); gh.to.set(-gh.from.x, 0, -gh.from.z); gh.t = 0; gh.hit.clear(); gh.state = 'float';
          fx.announce('👻 A ghost is drifting through!'); fx.sound('whoosh');
        }
        if (gh.state === 'float') {
          gh.t += dt / 6;
          ghost.position.lerpVectors(gh.from, gh.to, gh.t); ghost.position.y = 0.3 + Math.sin(t * 3) * 0.2;
          ghost.rotation.y = Math.atan2(gh.to.x - gh.from.x, gh.to.z - gh.from.z);
          for (const f of alive) {
            if (gh.hit.has(f.id)) continue;
            const p = f.pos();
            if (Math.hypot(p.x - ghost.position.x, p.z - ghost.position.z) < 1.3 && p.y < 3) { gh.hit.add(f.id); fx.feed(`👻 ${f.name} got spooked into the Grave team!`); fx.sound('beep'); fx.toGrave(f); }
          }
          if (gh.t >= 1) { gh.state = 'wait'; gh.timer = 12; ghost.position.set(0, -100, 0); }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 8, 3, (Math.random() - 0.5) * 4 + 5));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 37. Twister Field (a tornado wanders a farm field) ----------------

const twister: ArenaDef = {
  id: 'twister', name: 'Twister Field', hazard: 'A tornado wanders the field: get too close and it lifts you up, spins you round and flings you away',
  sky: [0x5a6a7a, 0xc8c0a8, 0x9a9a8a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 13;
    const field = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 1, 3, 48), toyMaterial(0xffffff, { map: (() => { const t = patternTexture('#8fb84a', '#7fa83e', 10, 0.05, 'planks'); t.repeat.set(3, 3); return t; })(), roughness: 0.9, clearcoat: 0 }));
    field.position.y = -1.5; field.receiveShadow = true; b.add(field);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, R).setTranslation(0, -1.5, 0).setFriction(1).setCollisionGroups(worldGroups()), physics.ground));
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(R - 1, R - 4, 14, 40), toyMaterial(0x8a6a4a, { roughness: 1, clearcoat: 0 })); cliff.position.y = -10; b.add(cliff);
    // A barn (solid), a windmill and hay bales (they fly about in the wind too).
    const barnRed = toyMaterial(0xb83a2e, { roughness: 0.7 });
    b.box(-8.5, 1.4, -5.5, 3.6, 2.8, 3, barnRed, { outline: true });
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.2, 3), toyMaterial(0x5a3a2a)); roof.rotation.set(Math.PI / 2, 0, Math.PI / 2); roof.position.set(-8.5, 3.4, -5.5); b.add(roof);
    const mill = new THREE.Group(); mill.position.set(9, 0, -6); b.add(mill);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 5, 6), toyMaterial(0x9a9aa8, { metalness: 0.4 })); tower.position.y = 2.5; mill.add(tower);
    const blades = new THREE.Group(); blades.position.set(0, 5, 0.3); mill.add(blades);
    for (let i = 0; i < 6; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.6, 0.05), toyMaterial(0xe0e0e8)); bl.position.y = 0.8; const piv = new THREE.Group(); piv.rotation.z = (i / 6) * Math.PI * 2; piv.add(bl); blades.add(piv); }
    const hay = toyMaterial(0xe8c45a, { roughness: 1, clearcoat: 0 });
    for (const [x, z] of [[-3, 5], [4, 6], [6, -2], [-6, 1]]) b.reskin(b.block(x, 0.5, z, 1.4, 1, 0.9, hay, 2), PM.hayBale(1.4, 1, 0.9));
    // The tornado: stacked spinning rings of dust, thin at the bottom, wide at the top.
    const tw = new THREE.Group(); b.add(tw);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0x8a8070, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) { const r = 0.6 + i * 0.32; const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18 + i * 0.03, 6, 24), dustMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3 + i * 0.7; tw.add(ring); rings.push(ring); }
    const T = { pos: new THREE.Vector3(0, 0, -20), goal: new THREE.Vector3(), timer: 0, on: false, inside: new Map<number, number>() };
    const ZONE = 3.3;
    return {
      state: { T },
      movers: [tw],
      id: 'twister', name: 'Twister Field', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 6),
      edgeDist: (p) => Math.min(R - 0.6 - Math.hypot(p.x, p.z), T.on ? Math.hypot(p.x - T.pos.x, p.z - T.pos.z) - ZONE - 1.5 : 99),
      outMsg: (v, by) => (by ? `${by} fed ${v} to the twister!` : `${v} got blown away!`),
      update(dt, t, fighters, fx) {
        blades.rotation.z += dt * (T.on ? 8 : 2);
        rings.forEach((r, i) => { r.rotation.z += dt * (6 - i * 0.2); r.position.x = Math.sin(t * 3 + i * 0.6) * 0.15 * i; });
        if (!fighters.length) return; // online players: the tornado is a mover
        // It touches down 4 s in and wanders toward a new spot every few seconds, getting faster.
        if (!T.on && fx.roundTime() > 4) { T.on = true; T.pos.set(Math.random() < 0.5 ? -9 : 9, 0, (Math.random() - 0.5) * 6); fx.announce('🌪️ Tornado touching down!'); fx.sound('horn'); }
        if (!T.on) { tw.position.set(0, -100, 0); return; }
        T.timer -= dt;
        if (T.timer <= 0) {
          // Head for a random spot, often near somebody.
          const alive = fighters.filter((f) => f.alive && !f.removed);
          const pick = alive.length && Math.random() < 0.6 ? alive[Math.floor(Math.random() * alive.length)].pos() : new THREE.Vector3((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
          T.goal.set(pick.x, 0, pick.z); if (T.goal.length() > R - 3) T.goal.setLength(R - 3);
          T.timer = 3 + Math.random() * 2;
        }
        const speed = Math.min(4, 2 + fx.roundTime() * 0.02);
        const to = T.goal.clone().sub(T.pos); if (to.length() > 0.05) T.pos.addScaledVector(to.normalize(), Math.min(to.length(), speed * dt));
        tw.position.copy(T.pos);
        // Inside: lifted, spun round and pulled in; after 1.6 s in it, flung far out (and knocked out).
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos(), dx = p.x - T.pos.x, dz = p.z - T.pos.z, d = Math.hypot(dx, dz);
          if (d > ZONE || p.y > 9) { T.inside.delete(f.id); continue; }
          const tin = (T.inside.get(f.id) ?? 0) + dt; T.inside.set(f.id, tin);
          if (tin > 1.6) {
            T.inside.delete(f.id);
            if (!f.isKO()) f.knockOut(1.5);
            f.applyImpulseAll(new THREE.Vector3((dx / (d || 1)) * 14 - (dz / (d || 1)) * 6, 7, (dz / (d || 1)) * 14 + (dx / (d || 1)) * 6));
            fx.feed(`🌪️ ${f.name} got flung by the tornado!`); fx.sound('whoosh');
            continue;
          }
          for (const pt of f.parts) { const m = pt.rb.mass(); pt.rb.applyImpulse({ x: (-dz / (d || 1) * 22 - dx * 4) * m * dt, y: 26 * m * dt, z: (dx / (d || 1) * 22 - dz * 4) * m * dt }, true); }
        }
        for (const pr of b.props) {
          const q = pr.rb.translation(), dx = q.x - T.pos.x, dz = q.z - T.pos.z, d = Math.hypot(dx, dz);
          if (d < ZONE + 0.5 && q.y < 8) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: (-dz / (d || 1) * 18 - dx * 3) * m * dt, y: 24 * m * dt, z: (dx / (d || 1) * 18 - dz * 3) * m * dt }, true); }
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() - 0.5) * 10, 3, (Math.random() - 0.5) * 10));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 38. Carousel (a merry-go-round that keeps speeding up) ----------------

const carousel: ArenaDef = {
  id: 'carousel', name: 'Carousel', hazard: 'A merry-go-round that spins faster and faster and flings you outward: grab a pole and hold on',
  sky: [0x7a4ab8, 0xffd9f0, 0xe0b8e8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 10, POLE_R = 6.8, N = 8;
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
    physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.25, R).setTranslation(0, -0.25, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
    const spin = new THREE.Group(); b.add(spin);
    const deckTex = canvasTex(512, 512, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ff9ad5' : '#fff1a8'; g.beginPath(); g.moveTo(256, 256); g.arc(256, 256, 256, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2); g.fill(); } });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.5, 64), [toyMaterial(0xc77dff), toyMaterial(0xffffff, { map: deckTex, roughness: 0.5 }), toyMaterial(0xc77dff)]);
    deck.position.y = -0.25; deck.receiveShadow = true; withOutline(deck, 0.05); spin.add(deck);
    // Poles (part of the turning body, so you can grab them) with horses that bob up and down on them.
    const gold = toyMaterial(0xffc93c, { metalness: 0.7, roughness: 0.25 });
    const horses: THREE.Group[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, x = Math.cos(a) * POLE_R, z = Math.sin(a) * POLE_R;
      physics.world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.13).setTranslation(x, 2, z).setCollisionGroups(worldGroups()), rb);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 4, 12), gold); pole.position.set(x, 2, z); spin.add(pole);
      const horse = new THREE.Group(); horse.position.set(x, 1.4, z); horse.rotation.y = -a; spin.add(horse);
      const col = [0xffffff, 0xff9ad5, 0x9fd8ff, 0xfff1a8][i % 4];
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.1, 6, 12), toyMaterial(col)); body.rotation.z = Math.PI / 2; horse.add(body);
      const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 6, 10), toyMaterial(col)); head.position.set(0.7, 0.45, 0); head.rotation.z = -0.6; horse.add(head);
      horses.push(horse);
    }
    // The center column.
    const center = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 6, 24), toyMaterial(0xff5d73)); center.position.y = 3; spin.add(center);
    physics.world.createCollider(RAPIER.ColliderDesc.cylinder(3, 1.3).setTranslation(0, 3, 0).setCollisionGroups(worldGroups()), rb);
    // (No canopy on top: it was in the way of seeing the fight, user request.)
    b.ball(3, 0.6, 2, 0xff5d73); b.crate(-3, 0.5, -2, 0.6);
    let ang = 0, w = 0.25, stage = 0;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    return {
      movers: [spin],
      cameraDir: new THREE.Vector3(0, 0.45, 1).normalize(), // lower than usual (user request): about 24°
      id: 'carousel', name: 'Carousel', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 4.2),
      edgeDist: (p) => R - Math.hypot(p.x, p.z),
      outMsg: (v, by) => (by ? `${by} flung ${v} off the carousel!` : `${v} flew off the carousel!`),
      update(dt, t, fighters, fx) {
        horses.forEach((h, i) => (h.position.y = 1.4 + Math.sin(t * 2 + i) * 0.35));
        if (!fighters.length) return; // online players: it's a mover
        // Faster every 15 s, up to about one turn every 6 s.
        const want = Math.min(1.05, 0.25 + Math.floor(fx.roundTime() / 15) * 0.2);
        if (want > w + 0.01 && Math.floor(fx.roundTime() / 15) > stage) { stage = Math.floor(fx.roundTime() / 15); fx.announce('🎠 The carousel is speeding up!'); }
        w += (want - w) * Math.min(1, dt * 0.5);
        ang += w * dt;
        q.setFromAxisAngle(up, ang);
        rb.setNextKinematicRotation(q); spin.quaternion.copy(q);
        // Being flung outward: the faster and farther out, the stronger (hold a pole to stay on).
        pushZone(fighters, b.props, (p) => (Math.hypot(p.x, p.z) < R + 0.5 && p.y > -1 ? 1 : 0), (p) => new THREE.Vector3(p.x, 0, p.z).multiplyScalar(w * w * 0.9), dt);
        recycleProps(b.props, -7, () => new THREE.Vector3(3, 2, 0));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 39. Popcorn Panic (a giant hot pan where kernels pop) ----------------

const popcorn: ArenaDef = {
  id: 'popcorn', name: 'Popcorn Panic', hazard: 'A giant hot pan: kernels pop under your feet and bounce you about (a yellow spot shows where), so don\'t get popped over the rim',
  sky: [0xffe7b0, 0xfff8e0, 0xfff0c8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 10;
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 64), toyMaterial(0x3a3a44, { metalness: 0.6, roughness: 0.35 })); pan.position.y = -0.3; pan.receiveShadow = true; b.add(pan);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.3, R).setTranslation(0, -0.3, 0).setCollisionGroups(worldGroups()), physics.ground));
    // A low rim all round (thrown or popped over it: out), and the handle.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.25, 10, 64), toyMaterial(0x2b2b33, { metalness: 0.6 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.25; b.add(rim);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.25, 0.25, 1.4).setTranslation(Math.cos(a) * R, 0.25, Math.sin(a) * R).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a)).setCollisionGroups(worldGroups()), physics.ground)); }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 16), toyMaterial(0x6b4a2a)); handle.rotation.z = Math.PI / 2; handle.position.set(R + 4.5, 0, -1); b.add(handle);
    const flame = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.7, R * 0.5, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xff6a1f, transparent: true, opacity: 0.6 })); flame.position.y = -1.2; b.add(flame);
    // Popped popcorn lying about (looks), and a couple of big popped kernels to throw.
    const pop = toyMaterial(0xfff6dc, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * (R - 1); const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25 + Math.random() * 0.15, 0), pop); c.position.set(Math.cos(a) * r, 0.15, Math.sin(a) * r); b.add(c); }
    b.reskin(b.sphere(3, 0.7, 2, 0.6, pop, 1.2), PM.popcorn(0.6)); b.reskin(b.sphere(-4, 0.7, -2, 0.55, pop, 1), PM.popcorn(0.55)); b.reskin(b.sphere(1, 0.7, -5, 0.5, pop, 1), PM.popcorn(0.5));
    // Pops: a yellow spot shows for 0.6 s, then POP: everyone on it is launched up and sideways.
    const spotMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false });
    const spots = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), spotMat); m.rotation.x = -Math.PI / 2; m.position.set(0, -100, 0); b.add(m); return { m, t: 0, on: false }; });
    const heat = { timer: 3, n: 0 };
    return {
      movers: spots.map((s) => s.m),
      id: 'popcorn', name: 'Popcorn Panic', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => {
        let d = R - 0.4 - Math.hypot(p.x, p.z);
        for (const sp of spots) if (sp.on) d = Math.min(d, Math.hypot(p.x - sp.m.position.x, p.z - sp.m.position.z) - 1.5);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} popped ${v} out of the pan!` : `${v} popped right out of the pan!`),
      update(dt, t, fighters, fx) {
        flame.scale.set(1 + Math.sin(t * 9) * 0.04, 1, 1 + Math.cos(t * 7) * 0.04);
        if (!fighters.length) return; // online players: the spots are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Gets hotter: pops come faster and faster (from 3 s in).
        heat.timer -= dt;
        if (heat.timer <= 0) {
          heat.n++; heat.timer = Math.max(0.3, 1.1 - heat.n * 0.02);
          const sp = spots.find((x) => !x.on);
          if (sp) {
            const near = alive.length && Math.random() < 0.6 ? alive[Math.floor(Math.random() * alive.length)].pos() : null;
            const a = Math.random() * Math.PI * 2, r = Math.random() * (R - 1.5);
            sp.m.position.set(near ? near.x + (Math.random() - 0.5) * 1.5 : Math.cos(a) * r, 0.03, near ? near.z + (Math.random() - 0.5) * 1.5 : Math.sin(a) * r);
            sp.on = true; sp.t = 0.6;
          }
        }
        for (const sp of spots) {
          if (!sp.on) continue;
          sp.t -= dt;
          if (sp.t > 0) continue;
          const c = sp.m.position;
          for (const f of alive) {
            const p = f.pos(), d = Math.hypot(p.x - c.x, p.z - c.z);
            if (d > 1.3 || p.y > 1.8) continue;
            const a = Math.random() * Math.PI * 2;
            f.applyImpulseAll(new THREE.Vector3(Math.cos(a) * 4 + ((p.x - c.x) / (d || 1)) * 2, 10, Math.sin(a) * 4 + ((p.z - c.z) / (d || 1)) * 2));
          }
          for (const pr of b.props) { const q = pr.rb.translation(); if (Math.hypot(q.x - c.x, q.z - c.z) < 1.4) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: 0, y: 8 * m, z: 0 }, true); } }
          fx.burst(c.clone().setY(0.4), 0xfff6dc, 14); fx.sound('punch');
          sp.on = false; sp.m.position.y = -100;
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 40. Sprinkler Lawn (spinning water jets) ----------------

const sprinkler: ArenaDef = {
  id: 'sprinkler', name: 'Sprinkler Lawn', hazard: 'Three lawn sprinklers spin round, and their water jets blast you across the grass and off the edge',
  sky: [0x6fc3ff, 0xf2fff0, 0xcfeeff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 16, RANGE = 7.5;
    const lawn = patternTexture('#6cc04a', '#5fb43e', 8, 0.04, 'planks'); lawn.repeat.set(3, 2);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: lawn, roughness: 0.9, clearcoat: 0 }), { square: true });
    b.box(0, -4, 0, W - 0.2, 6, D - 0.2, toyMaterial(0x7a5a3a, { roughness: 1, clearcoat: 0 }), { collide: false });
    // A garden: flower beds and a gnome at the back (looks), a picket fence along the back.
    for (let x = -W / 2 + 0.5; x < W / 2; x += 0.9) { const pk = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1, 0.08), toyMaterial(0xffffff)); pk.position.set(x, 0.5, -D / 2 + 0.15); b.add(pk); }
    for (let i = 0; i < 20; i++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), toyMaterial([0xff5d73, 0xffd23f, 0xc77dff, 0xffffff][i % 4])); fl.position.set(-W / 2 + 1 + Math.random() * (W - 2), 0.2, -D / 2 + 0.6 + Math.random() * 0.6); b.add(fl); }
    const heads = [new THREE.Vector3(-6, 0, -3), new THREE.Vector3(6, 0, -3), new THREE.Vector3(0, 0, 4)];
    const jetMat = new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.55, depthWrite: false });
    const sprinklers = heads.map((h, i) => {
      const head = b.cylinder(h.x, 0.3, h.z, 0.35, 0.6, toyMaterial(0x4dabf7, { metalness: 0.3 }), 16); withOutline(head, 0.02);
      const jet = new THREE.Group(); jet.position.set(h.x, 0.65, h.z); b.add(jet);
      const stream = new THREE.Mesh(new THREE.ConeGeometry(0.9, RANGE, 14, 1, true), jetMat); stream.rotation.z = Math.PI / 2; stream.position.x = RANGE / 2; jet.add(stream);
      return { h, jet, ang: (i / 3) * Math.PI * 2, speed: (i % 2 ? -1 : 1) * (0.7 + i * 0.15) };
    });
    b.ball(-2, 0.6, 0, 0xff5d73); b.ball(2, 0.6, -1, 0xffd23f); b.crate(0, 0.5, -5, 0.6);
    const inJet = (p: THREE.Vector3, s: (typeof sprinklers)[number]) => {
      const dx = p.x - s.h.x, dz = p.z - s.h.z, d = Math.hypot(dx, dz);
      if (d < 0.6 || d > RANGE || p.y > 2.5) return 0;
      let da = Math.atan2(-dz, dx) - s.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      return Math.abs(da) < 0.16 + 0.5 / d ? 1 - d / (RANGE + 2) : 0;
    };
    return {
      movers: sprinklers.map((s) => s.jet),
      id: 'sprinkler', name: 'Sprinkler Lawn', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(30, 6).filter((p) => heads.every((h) => p.distanceTo(h) > 1.5)).slice(0, 15),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      outMsg: (v, by) => (by ? `${by} hosed ${v} off the lawn!` : `${v} got washed off the lawn!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the jets are movers
        const faster = 1 + Math.min(0.8, fx.roundTime() * 0.008);
        for (const s of sprinklers) {
          s.ang += s.speed * faster * dt;
          s.jet.rotation.y = s.ang;
          const dir = new THREE.Vector3(Math.cos(s.ang), 0, -Math.sin(s.ang));
          pushZone(fighters, b.props, (p) => inJet(p, s), () => dir.clone().multiplyScalar(30), dt);
          if (Math.random() < dt * 8) fx.burst(s.h.clone().addScaledVector(dir, 2 + Math.random() * 5).setY(1), 0x9fe0ff, 2);
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 41. Air Hockey (a slippery table, a giant puck and robot mallets) ----------------

const airhockey: ArenaDef = {
  id: 'airhockey', name: 'Air Hockey', hazard: 'A slippery air hockey table: robot mallets smash the giant puck (and you) about, and the goals at each end are the way out',
  sky: [0x1a1040, 0x3c6cff, 0x20184a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 12, GOAL = 4.4;
    const top = canvasTex(512, 280, (g) => {
      g.fillStyle = '#f4f8ff'; g.fillRect(0, 0, 512, 280);
      g.fillStyle = '#c8d4ea'; for (let x = 8; x < 512; x += 16) for (let y = 8; y < 280; y += 16) g.fillRect(x, y, 2, 2);
      g.strokeStyle = '#ff5d73'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 280); g.stroke();
      g.beginPath(); g.arc(256, 140, 50, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#4dabf7'; g.beginPath(); g.arc(0, 140, 70, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.arc(512, 140, 70, Math.PI / 2, Math.PI * 1.5); g.stroke();
    });
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: top, roughness: 0.15, clearcoat: 1 }), { square: true });
    b.box(0, -5, 0, W - 1, 8, D - 1, toyMaterial(0x1f3a93), { collide: false });
    // Rails: full along the long sides, broken by a goal at each end.
    const rail = toyMaterial(0xff5d73, { roughness: 0.4 });
    for (const z of [-D / 2 - 0.2, D / 2 + 0.2]) b.box(0, 0.3, z, W + 0.8, 0.6, 0.4, rail, { outline: true });
    for (const x of [-W / 2 - 0.2, W / 2 + 0.2]) for (const sz of [-1, 1]) b.box(x, 0.3, sz * (GOAL / 2 + (D - GOAL) / 4), 0.4, 0.6, (D - GOAL) / 2, rail, { outline: true });
    // The puck: big, heavy and nearly frictionless.
    const puck = b.disc(0, 0.3, 0, 1.2, 0.4, toyMaterial(0x1a1426, { roughness: 0.3 }), 14); puck.sturdy = true;
    puck.rb.collider(0).setFriction(0.02); puck.rb.setLinearDamping(0.05);
    // Two robot mallets, one per half: they chase the puck and smash it (and anyone in the way) toward the other goal.
    const mallets = [-1, 1].map((side) => {
      const g = new THREE.Group(); b.add(g);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.5, 28), toyMaterial(side < 0 ? 0x4dabf7 : 0xffd23f)); base.position.y = 0.25; withOutline(base, 0.03); g.add(base);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.9, 20), toyMaterial(side < 0 ? 0x2a7ad0 : 0xe0b020)); knob.position.y = 0.9; g.add(knob);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.6, 1.0).setTranslation(0, 0.6, 0).setCollisionGroups(worldGroups()), rb);
      const home = new THREE.Vector3(side * (W / 2 - 2), 0, 0);
      return { side, g, rb, pos: home.clone(), home, cd: 0, hit: new Map<number, number>() };
    });
    let goals = 0, stillT = 0;
    return {
      movers: mallets.map((m) => m.g),
      slippery: 0.3,
      id: 'airhockey', name: 'Air Hockey', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 4.5),
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]) + (Math.abs(p.z) < GOAL / 2 + 0.5 ? 0 : 1.5), ...mallets.map((m) => Math.hypot(p.x - m.pos.x, p.z - m.pos.z) - 1.8)),
      outMsg: (v, by) => (by ? `${by} scored with ${v}!` : `${v} slid into the goal!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: mallets are movers, the puck is a prop
        const pq = puck.rb.translation(), pp = new THREE.Vector3(pq.x, 0, pq.z);
        // The puck used to get stuck (user report): against a rail or in a corner where a mallet couldn't get behind it,
        // or between both mallets in the middle. Now a mallet lines up behind the puck (toward the other goal), smashes it
        // from a bit farther, the closer mallet takes it in the middle, and air jets nudge a puck that's sat still.
        const pv0 = puck.rb.linvel();
        stillT = Math.hypot(pv0.x, pv0.z) < 0.6 ? stillT + dt : 0;
        if (stillT > 2) {
          stillT = 0;
          const nudge = new THREE.Vector3(-pp.x, 0, -pp.z).normalize().multiplyScalar(5).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
          puck.rb.setLinvel({ x: nudge.x, y: 0, z: nudge.z }, true);
        }
        const closer = mallets.reduce((a, c) => (c.pos.distanceTo(pp) < a.pos.distanceTo(pp) ? c : a));
        for (const m of mallets) {
          m.cd -= dt;
          // Chase the puck when it's in our half (in the middle: whichever mallet is closer), else go home.
          const mine = Math.abs(pp.x) < 1.5 ? m === closer : Math.sign(pp.x) === m.side;
          const aimDir = new THREE.Vector3(-m.side * W / 2, 0, 0).sub(pp).normalize();
          const goal = mine ? pp.clone().addScaledVector(aimDir, -1.7) : m.home.clone();
          goal.x = THREE.MathUtils.clamp(goal.x, m.side < 0 ? -W / 2 + 1.1 : 0.5, m.side < 0 ? -0.5 : W / 2 - 1.1); goal.z = THREE.MathUtils.clamp(goal.z, -D / 2 + 1.1, D / 2 - 1.1);
          const to = goal.sub(m.pos); const speed = 6 + Math.min(4, fx.roundTime() * 0.04);
          if (to.length() > 0.02) m.pos.addScaledVector(to.normalize(), Math.min(to.length(), speed * dt));
          m.g.position.copy(m.pos); m.rb.setNextKinematicTranslation({ x: m.pos.x, y: 0, z: m.pos.z });
          // Smash the puck toward the other goal (away from the rail if it's pinned against one).
          if (m.cd <= 0 && pp.distanceTo(m.pos) < 2.8) {
            m.cd = 0.7;
            const aim = new THREE.Vector3(-m.side * W / 2, 0, (Math.random() - 0.5) * GOAL).sub(pp).normalize();
            if (Math.abs(pp.z) > D / 2 - 1.6) aim.z -= Math.sign(pp.z) * 0.6;
            if (Math.sign(aim.x) === m.side) aim.x = -m.side * 0.5; // never smash it back into our own end
            aim.normalize().multiplyScalar(16);
            puck.rb.setLinvel({ x: aim.x, y: 0, z: aim.z }, true); fx.sound('punch');
          }
          // Anyone it runs into gets whacked.
          for (const f of fighters) {
            if (!f.alive || f.removed || (m.hit.get(f.id) ?? 0) > t) continue;
            const p = f.pos(), d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z);
            if (d < 1.5 && p.y < 1.8) { m.hit.set(f.id, t + 1.2); if (!f.isKO()) f.knockOut(1.5); f.applyImpulseAll(new THREE.Vector3(((p.x - m.pos.x) / (d || 1)) * 9 - m.side * 3, 3, ((p.z - m.pos.z) / (d || 1)) * 9)); fx.sound('crush'); }
          }
        }
        // The puck knocks out anyone it slams into at speed.
        const pv = puck.rb.linvel(), ps = Math.hypot(pv.x, pv.z);
        if (ps > 7) for (const f of fighters) { if (!f.alive || f.removed || (mallets[0].hit.get(-f.id) ?? 0) > t) continue; const p = f.pos(); if (Math.hypot(p.x - pq.x, p.z - pq.z) < 1.6 && p.y < 1.5) { mallets[0].hit.set(-f.id, t + 1); if (!f.isKO()) f.knockOut(1.5); f.applyImpulseAll(new THREE.Vector3(pv.x * 0.6, 3, pv.z * 0.6)); } }
        // Goal! The puck comes back to the middle.
        if (pq.y < -2) { goals++; fx.feed(`🏒 GOAL! (${goals})`); fx.sound('win'); puck.rb.setTranslation({ x: 0, y: 1, z: 0 }, true); puck.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); puck.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 42. Bubble Bath (a soapy tub, and someone keeps pulling the plug) ----------------

const bathtub: ArenaDef = {
  id: 'bathtub', name: 'Bubble Bath', hazard: 'A slippery bubble bath: someone keeps pulling the plug, and the whirlpool drags everyone toward the drain',
  sky: [0xbfe6ff, 0xffffff, 0xdff2ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 20, D = 11, DR = 1.3; // tub inside, drain half-size
    const DRAIN: Rect = { x: 0, z: 0, w: DR * 2, d: DR * 2 };
    const enamel = toyMaterial(0xffffff, { roughness: 0.1, clearcoat: 1 });
    floorWithHoles(b, W, D, [DRAIN], (() => { const t = patternTexture('#f8fbff', '#eef4fb', 4, 0.01, 'checker'); return t; })());
    // The tub's sides (a rim you can be thrown over), and the bathroom floor far below.
    const RIM = 1.3;
    for (const z of [-D / 2 - 0.3, D / 2 + 0.3]) b.box(0, RIM / 2 - 0.2, z, W + 1.2, RIM, 0.6, enamel, { outline: true });
    for (const x of [-W / 2 - 0.3, W / 2 + 0.3]) b.box(x, RIM / 2 - 0.2, 0, 0.6, RIM, D, enamel, { outline: true });
    const tiles = patternTexture('#9fd8e8', '#8ccbe0', 10, 0.02, 'tiles'); tiles.repeat.set(10, 10);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), toyMaterial(0xffffff, { map: tiles })); floor.rotation.x = -Math.PI / 2; floor.position.y = -6; b.add(floor);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2, 14), toyMaterial(0xdfe3e8, { metalness: 0.9, roughness: 0.15 })); tap.rotation.z = Math.PI / 2; tap.position.set(-W / 2 + 0.6, 2, 0); b.add(tap);
    // Foam bubbles (looks) and rubber ducks (props).
    const foam = toyMaterial(0xffffff, { transparent: true, opacity: 0.7, roughness: 0.2, clearcoat: 1 });
    for (let i = 0; i < 40; i++) { const bub = new THREE.Mesh(new THREE.SphereGeometry(0.25 + Math.random() * 0.4, 10, 8), foam); const side = i % 4; bub.position.set(side < 2 ? (side ? 1 : -1) * (W / 2 - 0.4) : (Math.random() - 0.5) * W, 0.3, side >= 2 ? (side === 2 ? 1 : -1) * (D / 2 - 0.4) : (Math.random() - 0.5) * D); b.add(bub); }
    const duck = toyMaterial(0xffd23f, { roughness: 0.3, clearcoat: 0.8 });
    b.reskin(b.sphere(-5, 0.7, 2, 0.6, duck, 1.2), PM.rubberDuck(0.6)); b.reskin(b.sphere(5, 0.7, -2, 0.6, duck, 1.2), PM.rubberDuck(0.6)); b.reskin(b.sphere(3, 0.7, 3, 0.5, duck, 1), PM.rubberDuck(0.5));
    // The plug: sits in the drain; when it's pulled it drops away and the whirlpool starts.
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(DR, DR, 0.4, 24), toyMaterial(0x30343c, { roughness: 0.5 })); plug.position.set(0, -0.2, 0);
    const prb = b.kinematic(plug, RAPIER.ColliderDesc.cuboid(DR, 0.2, DR));
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.05, 6, 12), toyMaterial(0xdfe3e8, { metalness: 0.9 })); chain.position.set(0, 0.05, 0); plug.add(chain);
    const swirl = new THREE.Mesh(new THREE.RingGeometry(1.4, 6, 40, 1), new THREE.MeshBasicMaterial({ color: 0x6fb8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); swirl.rotation.x = -Math.PI / 2; swirl.position.y = 0.04; b.add(swirl);
    const CYCLE = 16, OPEN_AT = 10, CLOSE_AT = 15.5;
    const st = { phase: 0 };
    const open = () => st.phase >= OPEN_AT && st.phase < CLOSE_AT;
    return {
      movers: [plug],
      slippery: 0.4,
      id: 'bathtub', name: 'Bubble Bath', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(30, 5).filter((p) => Math.hypot(p.x, p.z) > 2.5 && Math.abs(p.z) < D / 2 - 0.8).slice(0, 15),
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]) + 1.5, open() || st.phase > OPEN_AT - 1.5 ? Math.hypot(p.x, p.z) - 4 : Math.hypot(p.x, p.z) + 1),
      outMsg: (v, by) => (by ? `${by} sent ${v} down the drain!` : `${v} went down the drain!`),
      netState: () => [st.phase],
      applyNetState: (a) => { st.phase = a[0] ?? 0; },
      update(dt, t, fighters, fx) {
        (swirl.material as THREE.MeshBasicMaterial).opacity = open() ? 0.35 : 0; swirl.rotation.z += dt * 4;
        if (!fighters.length) return; // online players: the plug is a mover, the cycle comes in netState
        const before = st.phase;
        st.phase = (st.phase + dt) % CYCLE;
        if (before < OPEN_AT && st.phase >= OPEN_AT) { fx.announce('🛁 Someone pulled the plug!'); fx.sound('whoosh'); }
        plug.position.y = open() ? -3 : -0.2; prb.setNextKinematicTranslation({ x: 0, y: plug.position.y, z: 0 });
        if (open()) {
          // The whirlpool: spun round and pulled in toward the drain, harder the closer you are.
          pushZone(fighters, b.props, (p) => Math.max(0, 1 - Math.hypot(p.x, p.z) / 10), (p) => {
            const d = Math.hypot(p.x, p.z) || 1;
            return new THREE.Vector3(-p.x / d * 9 - p.z / d * 6, 0, -p.z / d * 9 + p.x / d * 6);
          }, dt);
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 6, 2, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 43. Rickety Bridge (planks crack and fall under your weight) ----------------

const bridge: ArenaDef = {
  id: 'bridge', name: 'Rickety Bridge', hazard: 'A rope bridge over a canyon: planks crack and fall when someone stands on them too long, and come back a while later',
  sky: [0x7fb0e0, 0xffe6c0, 0xe8c8a0],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const PL = 1.0, N = 20, BW = 3.4, CLIFF = 5; // plank length (along x), planks, bridge width, cliff depth
    const L = N * PL;
    // The cliffs at each end.
    const rock = toyMaterial(0xa07a52, { roughness: 1, clearcoat: 0 }), grass = toyMaterial(0x6cb04a, { roughness: 0.9, clearcoat: 0 });
    const cliffs: Rect[] = [{ x: -L / 2 - CLIFF / 2, z: 0, w: CLIFF, d: 9 }, { x: L / 2 + CLIFF / 2, z: 0, w: CLIFF, d: 9 }];
    for (const c of cliffs) { b.box(c.x, -0.25, 0, c.w, 0.5, c.d, grass); b.box(c.x, -12, 0, c.w, 23, c.d, rock, { collide: false }); }
    const river = new THREE.Mesh(new THREE.PlaneGeometry(L, 60), toyMaterial(0x3f8fd0, { roughness: 0.2 })); river.rotation.x = -Math.PI / 2; river.position.y = -24; b.add(river);
    // Planks: each its own collider; they wear out under weight, shake, then drop.
    const wood = [toyMaterial(0xb07a45, { roughness: 0.8, clearcoat: 0 }), toyMaterial(0xa06a38, { roughness: 0.8, clearcoat: 0 })], cracked = toyMaterial(0x7a4a28, { roughness: 0.9, clearcoat: 0 });
    type Plank = { x: number; mesh: THREE.Mesh; col: RAPIER.Collider | null; wear: number; state: number; t: number; fallY: number };
    const makeCol = (x: number) => { const c = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(PL / 2 - 0.04, 0.12, BW / 2).setTranslation(x, -0.12, 0).setCollisionGroups(worldGroups()), physics.ground); b.colliders.push(c); return c; };
    const planks: Plank[] = [];
    for (let i = 0; i < N; i++) {
      const x = -L / 2 + PL / 2 + i * PL;
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(PL - 0.1, 0.24, BW, 2, 0.04), wood[i % 2]); mesh.position.set(x, -0.12, 0); mesh.castShadow = true; mesh.receiveShadow = true; b.add(mesh);
      planks.push({ x, mesh, col: makeCol(x), wear: 0, state: 0, t: 0, fallY: 0 });
    }
    const setState = (p: Plank, st: number) => {
      if (p.state === st) return;
      p.state = st;
      p.mesh.material = st === 0 ? wood[planks.indexOf(p) % 2] : cracked;
      if (st === 2) { if (p.col && physics.world.getCollider(p.col.handle)) physics.world.removeCollider(p.col, true); p.col = null; }
      if (st === 0) { if (!p.col) p.col = makeCol(p.x); p.mesh.position.set(p.x, -0.12, 0); p.wear = 0; }
    };
    // Rope handrails (looks only: thrown over them, you're out) and posts.
    const ropeMat = toyMaterial(0xc8a46a);
    for (const z of [-BW / 2, BW / 2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L + 2, 6), ropeMat); r.rotation.z = Math.PI / 2; r.position.set(0, 1.0, z); b.add(r); }
    for (const x of [-L / 2, L / 2]) for (const z of [-BW / 2, BW / 2]) { const post = b.cylinder(x, 0.6, z, 0.15, 1.6, toyMaterial(0x6b4a2a), 8); post.castShadow = true; }
    b.crate(-L / 2 - 2.5, 0.5, 2); b.crate(L / 2 + 2.5, 0.5, -2, 0.6); b.barrel(-L / 2 - 2, 0.6, -2.5);
    const onPlank = (q: { x: number; y: number; z: number }) => planks.find((p) => p.state < 2 && Math.abs(q.x - p.x) < PL / 2 && Math.abs(q.z) < BW / 2 && q.y > -0.5 && q.y < 2.2);
    const spawns: THREE.Vector3[] = [];
    for (const c of cliffs) for (const [dx, dz] of [[-1.2, -2.5], [1.2, -2.5], [-1.2, 0], [1.2, 0], [-1.2, 2.5], [1.2, 2.5]]) spawns.push(new THREE.Vector3(c.x + dx, 0.1, dz));
    spawns.push(new THREE.Vector3(-1.5, 0.1, 0), new THREE.Vector3(1.5, 0.1, 0), new THREE.Vector3(0, 0.1, 0));
    return {
      movers: planks.map((p) => p.mesh),
      id: 'bridge', name: 'Rickety Bridge', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns,
      edgeDist: (p) => rectEdgeDist(p, [...cliffs, ...planks.filter((pl) => pl.state === 0).map((pl) => ({ x: pl.x, z: 0, w: PL + 0.02, d: BW }))]),
      outMsg: (v, by) => (by ? `${by} dropped ${v} into the canyon!` : `${v} fell into the canyon!`),
      netState: () => planks.map((p) => p.state),
      applyNetState: (a) => planks.forEach((p, i) => setState(p, a[i] ?? 0)),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: planks are movers, their state comes in netState
        // Weight wears planks out (fighters a lot, props a little), and old planks wear out slowly by themselves later on.
        for (const f of fighters) if (f.alive && !f.removed) { const p = onPlank(f.pos()); if (p && p.state === 0) p.wear += dt; }
        for (const pr of b.props) { const p = onPlank(pr.rb.translation()); if (p && p.state === 0) p.wear += dt * 0.3; }
        const rt = fx.roundTime();
        for (const p of planks) {
          if (p.state === 0) { if (rt > 20) p.wear += dt * 0.03; if (p.wear > 2.2) { setState(p, 1); p.t = 0.9; fx.sound('crush'); } }
          else if (p.state === 1) { p.t -= dt; p.mesh.position.x = p.x + Math.sin(t * 50) * 0.04; if (p.t <= 0) { setState(p, 2); p.t = 12; p.fallY = 0; } }
          else { p.t -= dt; p.fallY += dt * 14; p.mesh.position.y = -0.12 - p.fallY * p.fallY * 0.1; if (p.t <= 0 && !fighters.some((f) => f.alive && Math.abs(f.pos().x - p.x) < PL && Math.abs(f.pos().z) < BW / 2 && f.pos().y < 1.5 && f.pos().y > -1)) setState(p, 0); }
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (L / 2 + 2.5), 2, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 44. Swing Ship (a swinging pirate-ship ride) ----------------

const swingship: ArenaDef = {
  id: 'swingship', name: 'Swing Ship', hazard: 'A swinging pirate-ship ride: it swings higher and higher, the deck tips steeper at each end, and over the side is a long drop',
  sky: [0x4f8fe0, 0xffe9c8, 0xffd9a8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const L = 14, BW = 5.2, PIV = new THREE.Vector3(0, 9, 0), ARM = 8.6;
    const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, PIV.y - ARM, 0));
    rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
    const col = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(1).setCollisionGroups(worldGroups()), rb);
    col(L / 2, 0.25, BW / 2, 0, -0.25, 0);
    col(0.3, 0.7, BW / 2, -L / 2 - 0.3, 0.45, 0); col(0.3, 0.7, BW / 2, L / 2 + 0.3, 0.45, 0); // bow and stern ends
    col(L / 2, 0.2, 0.12, 0, 0.2, -BW / 2); col(L / 2, 0.2, 0.12, 0, 0.2, BW / 2); // low side rails
    const ship = new THREE.Group(); b.add(ship);
    const planks = patternTexture('#a8743c', '#966534', 10, 0.03, 'planks'); planks.repeat.set(3, 1);
    const deck = new THREE.Mesh(new RoundedBoxGeometry(L, 0.5, BW, 2, 0.08), toyMaterial(0xffffff, { map: planks, roughness: 0.8, clearcoat: 0 })); deck.position.y = -0.25; deck.receiveShadow = true; deck.castShadow = true; ship.add(deck);
    // The hull: the bottom half of a cylinder lying along the ship.
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(BW * 0.5, BW * 0.5, L + 0.6, 24, 1, false, Math.PI, Math.PI), toyMaterial(0xb83a2e, { side: THREE.DoubleSide })); hull.rotation.z = Math.PI / 2; hull.position.y = -0.5; ship.add(hull);
    for (const sx of [-1, 1]) { const end = new THREE.Mesh(new RoundedBoxGeometry(0.6, 1.4, BW + 0.2, 2, 0.1), toyMaterial(0xffd23f)); end.position.set(sx * (L / 2 + 0.3), 0.45, 0); ship.add(end); }
    for (const z of [-BW / 2, BW / 2]) { const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.4, 0.24), toyMaterial(0x6b4a2a)); r.position.set(0, 0.2, z); ship.add(r); }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5, 10), toyMaterial(0x6b4a2a)); mast.position.set(0, 2.5, -BW / 2 + 0.3); ship.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshBasicMaterial({ color: 0xfff6e0, side: THREE.DoubleSide })); sail.position.set(0, 3.3, -BW / 2 + 0.3); ship.add(sail);
    // The arms up to the pivot, and the big A-frame stand (looks only).
    const arms = new THREE.Group(); arms.position.copy(PIV); b.add(arms);
    for (const z of [-BW / 2 - 0.4, BW / 2 + 0.4]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.3, ARM, 0.3), toyMaterial(0xdfe3e8, { metalness: 0.6 })); a.position.set(0, -ARM / 2, z); arms.add(a); }
    const frame = toyMaterial(0x4dabf7, { metalness: 0.4 });
    for (const z of [-BW / 2 - 1, BW / 2 + 1]) for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 13, 10), frame); leg.position.set(sx * 3.2, PIV.y - 6, z); leg.rotation.z = sx * 0.26; b.add(leg); }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), toyMaterial(0x7fb04a, { roughness: 1, clearcoat: 0 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -8; b.add(ground);
    b.barrel(-3, 0.7, 1.2, 0x8a5a34); b.crate(3, 0.5, -1); b.ball(0, 0.6, 1.5, 0xffd23f);
    let ang = 0, amp = 0.1;
    const q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), center = new THREE.Vector3(), tmp = new THREE.Vector3();
    const place = () => {
      center.set(PIV.x + Math.sin(ang) * ARM, PIV.y - Math.cos(ang) * ARM, 0);
      q.setFromAxisAngle(zAxis, ang);
      ship.position.copy(center); ship.quaternion.copy(q); arms.rotation.z = ang;
      rb.setNextKinematicTranslation(center); rb.setNextKinematicRotation(q);
    };
    place();
    return {
      movers: [ship, arms],
      id: 'swingship', name: 'Swing Ship', killY: -7, center: new THREE.Vector3(0, PIV.y - ARM, 0), props: b.props,
      spawns: ringSpawns(15, 3.6, PIV.y - ARM + 0.1).map((p) => p.setZ(THREE.MathUtils.clamp(p.z, -1.8, 1.8))),
      // Room left on the deck, worked out in the ship's own (tilted) frame.
      edgeDist: (p) => { tmp.copy(p).sub(center).applyAxisAngle(zAxis, -ang); return Math.min(L / 2 - Math.abs(tmp.x), BW / 2 - Math.abs(tmp.z)) + 0.3; },
      outMsg: (v, by) => (by ? `${by} threw ${v} overboard!` : `${v} fell overboard!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the ship is a mover
        // Swings higher as the round goes on (up to about 60° each way).
        const rt = fx.roundTime();
        amp += (Math.min(1.05, 0.2 + rt * 0.012) - amp) * Math.min(1, dt * 0.3);
        ang = Math.sin(rt * 0.95) * amp;
        place();
        recycleProps(b.props, -9, () => center.clone().add(new THREE.Vector3(0, 2, 0)));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 45. Trampoline Park (bounce everywhere, foam pits are out) ----------------

const trampoline: ArenaDef = {
  id: 'trampoline', name: 'Trampoline Park', hazard: 'Six trampolines bounce you about (land on one from high up and you go even higher), and the foam pits swallow you',
  sky: [0x4dabf7, 0xfff1fa, 0xd9ecff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16;
    const pits: Rect[] = [{ x: -W / 2 + 2, z: 0, w: 4, d: 5 }, { x: W / 2 - 2, z: 0, w: 4, d: 5 }];
    floorWithHoles(b, W, D, pits, patternTexture('#4a5aa8', '#41509a', 8, 0.02, 'tiles'));
    // Foam cubes in the pits (looks: you sink through them and you're out).
    const foamCols = [0xff5d73, 0xffd23f, 0x4dabf7, 0x7cd67c];
    for (const p of pits) for (let i = 0; i < 26; i++) { const c = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.7, 0.7, 2, 0.15), toyMaterial(foamCols[i % 4], { roughness: 0.9, clearcoat: 0 })); c.position.set(p.x + (Math.random() - 0.5) * (p.w - 0.6), -1.2 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * (p.d - 0.6)); c.rotation.set(Math.random(), Math.random(), 0); b.add(c); }
    // The trampolines: mats with padded edges set in the floor, 2 rows of 3.
    const mats: Rect[] = [];
    for (const x of [-5.4, 0, 5.4]) for (const z of [-3.6, 3.6]) {
      mats.push({ x, z, w: 4.4, d: 5 });
      const mat = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, 5), toyMaterial(0x1a1426, { roughness: 0.6 })); mat.position.set(x, 0.01, z); b.add(mat);
      const pad = toyMaterial(foamCols[(mats.length) % 4]);
      for (const [px, pz, w, d] of [[x, z - 2.6, 4.8, 0.25], [x, z + 2.6, 4.8, 0.25], [x - 2.3, z, 0.25, 5.2], [x + 2.3, z, 0.25, 5.2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), pad); m.position.set(px, 0.06, pz); b.add(m); }
    }
    b.ball(-2.5, 0.6, 0, 0xff5d73); b.ball(2.5, 0.6, 0, 0x4dabf7); b.ball(0, 0.6, -6.5, 0xffd23f);
    const onMat = (p: THREE.Vector3) => mats.some((m) => Math.abs(p.x - m.x) < m.w / 2 && Math.abs(p.z - m.z) < m.d / 2);
    const cd = new Map<number, number>();
    return {
      id: 'trampoline', name: 'Trampoline Park', killY: -3, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: false,
      spawns: [...mats.flatMap((m) => [new THREE.Vector3(m.x - 1, 0.1, m.z), new THREE.Vector3(m.x + 1, 0.1, m.z)]), new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(-2.7, 0.1, 0), new THREE.Vector3(2.7, 0.1, 0)],
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), ...pits.map((r) => rectDist(p, r))),
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the foam pit!` : `${v} got lost in the foam pit!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return;
        for (const f of fighters) {
          if (!f.alive || f.removed || (cd.get(f.id) ?? 0) > t) continue;
          const p = f.pos();
          if (!onMat(p) || p.y > 1.3) continue;
          const vy = f.vel().y;
          // Land on it and you bounce back up, higher the harder you came down; just standing on it, you hop.
          if (vy < -2.5) { cd.set(f.id, t + 0.35); f.applyImpulseAll(new THREE.Vector3(0, Math.min(13, -vy * 0.85 + 5) - vy, 0)); fx.sound('whoosh'); }
          else if (f.grounded) { cd.set(f.id, t + 0.9); f.applyImpulseAll(new THREE.Vector3(0, 6, 0)); }
        }
        for (const pr of b.props) { const q = pr.rb.translation(), v = pr.rb.linvel(); if (onMat(new THREE.Vector3(q.x, q.y, q.z)) && q.y < 0.9 && v.y < -1) pr.rb.setLinvel({ x: v.x, y: Math.min(12, -v.y * 0.9 + 3), z: v.z }, true); }
        recycleProps(b.props, -5, () => new THREE.Vector3(0, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 46. Melting Sundae (a giant scoop that keeps melting smaller) ----------------

const sundae: ArenaDef = {
  id: 'sundae', name: 'Melting Sundae', hazard: 'A giant scoop of ice cream that keeps melting smaller, and hot fudge drips down on marked spots',
  sky: [0xffc8e0, 0xfff8f0, 0xffe0ee],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R0 = 12, RMIN = 4.5;
    let R = R0, colR = R0;
    let col = physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.5, R0).setTranslation(0, -0.5, 0).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground);
    const scoop = new THREE.Group(); b.add(scoop);
    const cream = toyMaterial(0xffe9f2, { roughness: 0.55, clearcoat: 0.4 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64), cream); top.position.y = -0.5; top.receiveShadow = true; scoop.add(top);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), cream); dome.position.y = -1; dome.scale.y = 0.4; scoop.add(dome);
    // Drips round the edge (they follow the edge as it melts), sprinkles on top, a cherry, a wafer, and the cone far below.
    const drips: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) { const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1 + (i % 3) * 0.6, 6, 10), cream); drips.push(d); b.add(d); }
    const sprinkle = [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c, 0xc77dff];
    const sprinkles: THREE.Mesh[] = [];
    for (let i = 0; i < 80; i++) { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.2, 3, 6), toyMaterial(sprinkle[i % 5])); s.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI); s.userData.r = Math.sqrt(Math.random()); s.userData.a = Math.random() * Math.PI * 2; s.position.y = 0.04; sprinkles.push(s); b.add(s); }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 26, 32), toyMaterial(0xd9a25a, { map: patternTexture('#d9a25a', '#c28c48', 12, 0.03, 'checker') })); cone.rotation.x = Math.PI; cone.position.y = -15; b.add(cone);
    b.reskin(b.sphere(2, 0.9, -1, 0.8, toyMaterial(0xd61f2e, { roughness: 0.2, clearcoat: 1 }), 2), PM.cherry(0.8));
    b.reskin(b.block(-3, 0.3, 2, 2.4, 0.5, 1, toyMaterial(0xe8c07a, { roughness: 0.8 }), 1.5), PM.wafer(2.4, 0.5, 1));
    // Hot fudge: a brown ring shows where, then a blob drops and knocks out anyone under it.
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x5a2e14, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
    // Each drop: the warning ring, the blob of fudge falling from the sky (you couldn't see it before: user report),
    // and the puddle it leaves for a few seconds.
    const fudgeMat = toyMaterial(0x5a2e14, { roughness: 0.25, clearcoat: 1 });
    const marks = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.4, 32), ringMat); m.rotation.x = -Math.PI / 2; m.position.set(0, -100, 0); b.add(m);
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), fudgeMat); blob.scale.y = 1.4; blob.castShadow = true; withOutline(blob, 0.03); blob.position.set(0, -100, 0); b.add(blob);
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.08, 28), fudgeMat); puddle.position.set(0, -100, 0); b.add(puddle);
      return { m, blob, puddle, t: 0, on: false, puddleT: 0 };
    });
    const fudge = { timer: 6, n: 0 };
    const shape = () => {
      top.scale.set(R, 1, R); dome.scale.set(R, 0.4 * R / R0 * 3, R);
      drips.forEach((d, i) => { const a = (i / drips.length) * Math.PI * 2; d.position.set(Math.cos(a) * (R - 0.1), -1.2 - (i % 3) * 0.4, Math.sin(a) * (R - 0.1)); });
      for (const s of sprinkles) { const r = s.userData.r * (R - 0.6); s.position.set(Math.cos(s.userData.a) * r, 0.04, Math.sin(s.userData.a) * r); }
    };
    shape();
    return {
      movers: marks.flatMap((m) => [m.m, m.blob, m.puddle]),
      id: 'sundae', name: 'Melting Sundae', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5.5),
      edgeDist: (p) => {
        let d = R - Math.hypot(p.x, p.z);
        for (const mk of marks) if (mk.on) d = Math.min(d, Math.hypot(p.x - mk.m.position.x, p.z - mk.m.position.z) - 1.6);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the sundae!` : `${v} slid off the sundae!`),
      netState: () => [R],
      applyNetState: (a) => { if (a[0] && Math.abs(a[0] - R) > 0.01) { R = a[0]; shape(); } },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the size comes in netState, fudge marks are movers
        // Melts from 6 s in, down to 4.5 m across over about a minute and a half.
        const want = Math.max(RMIN, R0 - Math.max(0, fx.roundTime() - 6) * 0.085);
        if (want < R) { R = want; shape(); }
        if (colR - R > 0.15) {
          physics.world.removeCollider(col, true);
          col = physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.5, R).setTranslation(0, -0.5, 0).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground);
          colR = R;
        }
        fudge.timer -= dt;
        if (fudge.timer <= 0) {
          fudge.n++; fudge.timer = Math.max(2.5, 6 - fudge.n * 0.3);
          const alive = fighters.filter((f) => f.alive && !f.removed);
          const mk = marks.find((m) => !m.on);
          if (mk && alive.length) { const p = alive[Math.floor(Math.random() * alive.length)].pos(); mk.m.position.set(p.x, 0.05, p.z); mk.on = true; mk.t = 1.2; }
        }
        for (const mk of marks) {
          if (mk.puddleT > 0) { mk.puddleT -= dt; if (mk.puddleT <= 0) mk.puddle.position.y = -100; }
          if (!mk.on) continue;
          mk.t -= dt;
          // The blob falls (faster and faster) onto the ring.
          const fall = Math.max(0, mk.t / 1.2);
          mk.blob.position.set(mk.m.position.x, 0.9 + 14 * fall * fall, mk.m.position.z);
          if (mk.t > 0) continue;
          mk.blob.position.y = -100;
          mk.puddle.position.set(mk.m.position.x, 0.04, mk.m.position.z); mk.puddleT = 3;
          for (const f of fighters) {
            if (!f.alive || f.removed) continue;
            const p = f.pos();
            if (Math.hypot(p.x - mk.m.position.x, p.z - mk.m.position.z) < 1.4 && p.y < 2.5) { if (!f.isKO()) f.knockOut(2); fx.feed(`🍫 ${f.name} got fudged!`); }
          }
          fx.burst(mk.m.position.clone().setY(0.5), 0x5a2e14, 16); fx.sound('crush');
          mk.on = false; mk.m.position.y = -100;
        }
        recycleProps(b.props, -6, () => new THREE.Vector3((Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3));
      },
      dispose: () => { if (physics.world.getCollider(col.handle)) physics.world.removeCollider(col, false); b.dispose(); },
    };
  },
};

// ---------------- 47. Checkmate (a chessboard whose rows and columns drop away) ----------------

const chess: ArenaDef = {
  id: 'chess', name: 'Checkmate', hazard: 'A giant chessboard: a whole row or column glows red, then drops away for a few seconds',
  sky: [0x2a2a3a, 0x8a8aa8, 0x4a4a60],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const N = 8, S = 2, HALF = (N * S) / 2;
    const light = toyMaterial(0xf2e6d0, { roughness: 0.3, clearcoat: 0.8 }), dark = toyMaterial(0x4a3426, { roughness: 0.3, clearcoat: 0.8 }), warn = toyMaterial(0xff3b3b, { emissive: 0xff2222, emissiveIntensity: 0.5 });
    const geo = new RoundedBoxGeometry(S - 0.04, 0.6, S - 0.04, 2, 0.05);
    type Sq = { i: number; k: number; x: number; z: number; mesh: THREE.Mesh; base: THREE.Material; col: RAPIER.Collider | null; y: number };
    const sqs: Sq[] = [];
    const makeCol = (x: number, z: number) => { const c = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(S / 2, 0.3, S / 2).setTranslation(x, -0.3, z).setCollisionGroups(worldGroups()), physics.ground); b.colliders.push(c); return c; };
    for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
      const x = -HALF + S / 2 + i * S, z = -HALF + S / 2 + k * S, base = (i + k) % 2 ? dark : light;
      const mesh = new THREE.Mesh(geo, base); mesh.position.set(x, -0.3, z); mesh.receiveShadow = true; b.add(mesh);
      sqs.push({ i, k, x, z, mesh, base, col: makeCol(x, z), y: 0 });
    }
    const frame = new THREE.Mesh(new RoundedBoxGeometry(N * S + 1, 0.4, N * S + 1, 2, 0.1), toyMaterial(0x2a1a10)); frame.position.y = -0.85; b.add(frame);
    // Giant chess pieces to throw about.
    const white = toyMaterial(0xf8f4ec, { roughness: 0.25, clearcoat: 1 }), black = toyMaterial(0x1a1426, { roughness: 0.25, clearcoat: 1 });
    b.reskin(b.block(-5, 1.1, -5, 1, 2.2, 1, white, 3), PM.chessPiece('king', 2.2, true)); b.reskin(b.block(5, 1.1, 5, 1, 2.2, 1, black, 3), PM.chessPiece('rook', 2.2, false)); b.reskin(b.sphere(-5, 0.7, 5, 0.6, white, 1.5), PM.chessPiece('pawn', 1.2, true)); b.reskin(b.sphere(5, 0.7, -5, 0.6, black, 1.5), PM.chessPiece('pawn', 1.2, false));
    const L = { state: 'wait' as 'wait' | 'warn' | 'down', timer: 5, row: true, idx: 0, n: 0 };
    const inLine = (s: Sq) => (L.row ? s.k : s.i) === L.idx;
    const setDown = (down: boolean) => {
      for (const s of sqs) if (inLine(s)) {
        if (down) { if (s.col && physics.world.getCollider(s.col.handle)) physics.world.removeCollider(s.col, true); s.col = null; }
        else if (!s.col) s.col = makeCol(s.x, s.z);
      }
    };
    return {
      movers: sqs.map((s) => s.mesh),
      id: 'chess', name: 'Checkmate', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5),
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: N * S, d: N * S }]);
        if (L.state !== 'wait') { const c = -HALF + S / 2 + L.idx * S; d = Math.min(d, Math.abs((L.row ? p.z : p.x) - c) - S / 2 - (L.state === 'warn' ? 0.3 : 0)); }
        return d;
      },
      outMsg: (v, by) => (by ? `${by} checkmated ${v}!` : `${v} fell off the board!`),
      // Online players: which line is warned (the squares' drop comes with the movers).
      netState: () => [L.state === 'wait' ? 0 : L.state === 'warn' ? 1 : 2, L.row ? 1 : 0, L.idx],
      applyNetState: (a) => { L.row = a[1] === 1; L.idx = a[2] ?? 0; L.state = a[0] === 1 ? 'warn' : a[0] === 2 ? 'down' : 'wait'; for (const s of sqs) s.mesh.material = L.state === 'warn' && inLine(s) ? warn : s.base; },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the squares are movers (they drop and turn red there too)
        L.timer -= dt;
        if (L.state === 'wait' && L.timer <= 0) {
          // Pick a row or column, often one somebody's standing in.
          L.row = Math.random() < 0.5;
          const alive = fighters.filter((f) => f.alive && !f.removed);
          const who = alive.length && Math.random() < 0.7 ? alive[Math.floor(Math.random() * alive.length)].pos() : null;
          L.idx = who ? THREE.MathUtils.clamp(Math.floor(((L.row ? who.z : who.x) + HALF) / S), 0, N - 1) : Math.floor(Math.random() * N);
          L.state = 'warn'; L.timer = 1.5; fx.sound('beep');
          for (const s of sqs) if (inLine(s)) s.mesh.material = warn;
        } else if (L.state === 'warn' && L.timer <= 0) {
          L.state = 'down'; L.timer = 3.5; setDown(true); fx.sound('crush');
        } else if (L.state === 'down' && L.timer <= 0) {
          const blocked = fighters.some((f) => f.alive && !f.removed && f.pos().y < 0.5 && f.pos().y > -2 && sqs.some((s) => inLine(s) && Math.abs(f.pos().x - s.x) < S / 2 && Math.abs(f.pos().z - s.z) < S / 2));
          if (!blocked) { setDown(false); for (const s of sqs) if (inLine(s)) s.mesh.material = s.base; L.state = 'wait'; L.n++; L.timer = Math.max(2, 5 - L.n * 0.2); }
        }
        for (const s of sqs) {
          const want = L.state === 'down' && inLine(s) ? -8 : 0;
          s.y += (want - s.y) * Math.min(1, dt * (want < 0 ? 4 : 6));
          s.mesh.position.y = -0.3 + s.y;
        }
        recycleProps(b.props, -7, () => new THREE.Vector3((Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 48. Clockwork (jump the minute hand, duck the hour hand) ----------------

const clock: ArenaDef = {
  id: 'clock', name: 'Clockwork', hazard: 'A giant clock face: the low minute hand sweeps round fast (jump it), the high hour hand slowly (lie flat under it)',
  sky: [0x3a2a5a, 0xf0d8a8, 0x6a5a8a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const R = 11, MIN_H = 0.35, HOUR_H = 1.3;
    const face = canvasTex(512, 512, (g) => {
      g.fillStyle = '#fff8e8'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 10; g.beginPath(); g.arc(256, 256, 248, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#3a2a1a'; g.font = 'bold 44px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.fillText(String(i), 256 + Math.cos(a) * 205, 256 + Math.sin(a) * 205); }
      for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; g.fillRect(256 + Math.cos(a) * 235 - 2, 256 + Math.sin(a) * 235 - 2, 4, 4); }
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 72), [toyMaterial(0xc9a24a, { metalness: 0.6, roughness: 0.3 }), toyMaterial(0xffffff, { map: face, roughness: 0.4 }), toyMaterial(0xc9a24a)]);
    disc.position.y = -0.3; disc.receiveShadow = true; b.add(disc);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.3, R).setTranslation(0, -0.3, 0).setCollisionGroups(worldGroups()), physics.ground));
    const hub = b.cylinder(0, 1, 0, 0.7, 2, toyMaterial(0xc9a24a, { metalness: 0.7, roughness: 0.25 }), 24); withOutline(hub, 0.03);
    // Gears turning behind (looks).
    const gears: THREE.Mesh[] = [];
    for (const [x, y, r] of [[-9, 6, 3], [-3.5, 9, 2.2], [6, 8, 3.4], [11, 4, 2]] as const) { const gr = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.5, 16), toyMaterial(0xb08a3a, { metalness: 0.7, roughness: 0.3 })); gr.rotation.x = Math.PI / 2; gr.position.set(x, y, -14); b.add(gr); gears.push(gr); }
    const handMat = toyMaterial(0x1a1426, { metalness: 0.4, roughness: 0.3 });
    const makeHand = (len: number, h: number, thick: number) => { const g = new THREE.Group(); const bar = new THREE.Mesh(new RoundedBoxGeometry(len, thick, 0.4, 2, 0.08), handMat); bar.position.set(len / 2, h, 0); bar.castShadow = true; withOutline(bar, 0.03); g.add(bar); b.add(g); return g; };
    const minute = makeHand(R - 0.3, MIN_H, 0.3), hour = makeHand(R * 0.72, HOUR_H, 0.4);
    const hands = [
      { g: minute, len: R - 0.3, low: true, ang: 0, prev: 0, speed: 0.75, hit: new Map<number, number>() },
      { g: hour, len: R * 0.72, low: false, ang: Math.PI, prev: Math.PI, speed: 0.28, hit: new Map<number, number>() },
    ];
    b.crate(4, 0.5, 3, 0.6); b.ball(-4, 0.6, -3, 0xffd23f);
    const angOf = (p: THREE.Vector3) => Math.atan2(-p.z, p.x); // same way round as the hands turn (rotation.y)
    const ahead = (p: THREE.Vector3, h: (typeof hands)[number], within: number) => {
      // How far (in radians) the hand still has to turn to reach p (it turns clockwise seen from above: angle going down).
      let d = h.ang - angOf(p); d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return Math.hypot(p.x, p.z) < h.len + 0.5 && d * Math.max(1, Math.hypot(p.x, p.z)) < within;
    };
    return {
      movers: [minute, hour],
      id: 'clock', name: 'Clockwork', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5.5),
      edgeDist: (p) => R - 0.3 - Math.hypot(p.x, p.z),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the clock!` : `${v} fell off the clock!`),
      jumpNow: (p) => ahead(p, hands[0], 1.6),
      duckNow: (p) => (ahead(p, hands[1], 2.5) ? 400 : 0),
      update(dt, t, fighters, fx) {
        gears.forEach((g, i) => (g.rotation.y += dt * (i % 2 ? -0.6 : 0.5)));
        if (!fighters.length) return; // online players: the hands are movers
        const faster = 1 + Math.min(0.7, fx.roundTime() * 0.006);
        for (const h of hands) {
          h.prev = h.ang; h.ang -= h.speed * faster * dt;
          h.g.rotation.y = h.ang;
          for (const f of fighters) {
            if (!f.alive || f.removed || (h.hit.get(f.id) ?? 0) > t) continue;
            // Crossed by the hand this frame, at its height?
            const parts = f.parts.filter((pt) => {
              const q = pt.rb.translation(), p = new THREE.Vector3(q.x, q.y, q.z), r = Math.hypot(p.x, p.z);
              if (r > h.len + 0.2 || r < 0.6) return false;
              let a = angOf(p) - h.ang; a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              const swept = h.prev - h.ang + 0.15 / Math.max(1, r);
              return a < swept && (h.low ? p.y < MIN_H + 0.2 && p.y > MIN_H - 0.35 : p.y > HOUR_H - 0.25 && p.y < HOUR_H + 0.6);
            });
            if (!parts.length) continue;
            h.hit.set(f.id, t + 1.5);
            if (!f.isKO()) f.knockOut(2);
            const tang = new THREE.Vector3(Math.sin(h.ang), 0, Math.cos(h.ang)); // the way the hand is moving
            f.applyImpulseAll(tang.multiplyScalar(7).add(new THREE.Vector3(0, 3, 0)));
            fx.sound('crush'); fx.feed(`🕰️ ${f.name} got swept by the ${h.low ? 'minute' : 'hour'} hand!`);
          }
        }
        if (Math.floor(t) !== Math.floor(t - dt)) fx.sound('click');
        recycleProps(b.props, -7, () => new THREE.Vector3(3, 3, 3));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 49. Grand Piano (keys sink under you; the piano plays itself) ----------------

const piano: ArenaDef = {
  id: 'piano', name: 'Grand Piano', hazard: 'Fight on the keys of a grand piano: they dip as you step on them, and when the piano plays itself a key plunges down (it glows first)',
  sky: [0x2a1a3a, 0xd8b8e8, 0x4a3060],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const NW = 14, KW = 1.4, KL = 7, BKW = 0.8, BKL = 4.4;
    const W = NW * KW;
    const ivory = toyMaterial(0xfbf8f0, { roughness: 0.2, clearcoat: 1 }), ebony = toyMaterial(0x14101a, { roughness: 0.2, clearcoat: 1 }), glowMat = toyMaterial(0xffd23f, { emissive: 0xffaa00, emissiveIntensity: 0.6 });
    type Key = { x: number; z: number; w: number; l: number; top: number; black: boolean; g: THREE.Mesh; rb: RAPIER.RigidBody; dip: number; plunge: number; state: number; t: number; base: THREE.Material };
    const keys: Key[] = [];
    const addKey = (x: number, z: number, w: number, l: number, top: number, black: boolean) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w - 0.06, 0.6, l, 2, 0.06), black ? ebony : ivory); mesh.position.set(x, top - 0.3, z); mesh.castShadow = true; mesh.receiveShadow = true;
      const rb = b.kinematic(mesh, RAPIER.ColliderDesc.cuboid(w / 2 - 0.03, 0.3, l / 2));
      keys.push({ x, z, w, l, top, black, g: mesh, rb, dip: 0, plunge: 0, state: 0, t: 0, base: black ? ebony : ivory });
    };
    for (let i = 0; i < NW; i++) addKey(-W / 2 + KW / 2 + i * KW, 0, KW, KL, 0, false);
    // Black keys (higher, shorter, at the back) in the usual 2-and-3 pattern.
    for (let i = 0; i < NW - 1; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) addKey(-W / 2 + KW * (i + 1), -KL / 2 + BKL / 2, BKW, BKL, 0.55, true);
    // The piano's body behind the keys and its raised lid (looks), and a long drop in front.
    const body = new THREE.Mesh(new RoundedBoxGeometry(W + 2, 2, 10, 3, 0.3), ebony); body.position.set(0, -1.2, -KL / 2 - 5); b.add(body);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(W + 1.6, 0.2, 9.6, 2, 0.1), ebony); lid.position.set(0, 4.5, -KL / 2 - 6); lid.rotation.x = 0.7; b.add(lid);
    const cheek = toyMaterial(0x14101a);
    for (const sx of [-1, 1]) b.box(sx * (W / 2 + 0.5), 0.2, 0, 1, 1.6, KL, cheek, { outline: true });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), toyMaterial(0x6a3a2a, { roughness: 0.6 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -12; b.add(floor);
    b.ball(-3, 0.8, 1.5, 0xffd23f); b.crate(3, 0.6, 1.5, 0.6, 0x9a6a3a);
    const song = { timer: 4, n: 0 };
    const onKey = (p: THREE.Vector3) => keys.filter((k) => Math.abs(p.x - k.x) < k.w / 2 && Math.abs(p.z - k.z) < k.l / 2 && p.y > k.top - k.dip - k.plunge - 0.5 && p.y < k.top + 2.4).sort((a, c) => c.top - a.top)[0];
    return {
      movers: keys.map((k) => k.g),
      id: 'piano', name: 'Grand Piano', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: Array.from({ length: 15 }, (_, i) => new THREE.Vector3(-W / 2 + KW / 2 + (i % 14) * KW, 0.1, i < 14 ? (i % 2 ? 1.6 : 2.4) : 1)),
      edgeDist: (p) => Math.min(...[rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: KL }]), ...keys.filter((k) => k.state > 0).map((k) => rectDist(p, { x: k.x, z: k.z, w: k.w, d: k.l }) - (k.state === 1 ? 0.2 : 0))]),
      outMsg: (v, by) => (by ? `${by} played ${v} right off the piano!` : `${v} fell into the piano!`),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the keys are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Keys dip under anyone standing on them (with a note).
        const loaded = new Set<Key>();
        for (const f of alive) { const k = onKey(f.pos()); if (k) { if (!loaded.has(k) && k.dip < 0.05 && k.state === 0) fx.sound('beep'); loaded.add(k); } }
        // The piano plays itself: a key glows, then plunges deep for 1.6 s.
        song.timer -= dt;
        if (song.timer <= 0) {
          song.n++; song.timer = Math.max(1, 3 - song.n * 0.1);
          const busy = keys.filter((k) => k.state === 0 && alive.some((f) => onKey(f.pos()) === k));
          const pool = busy.length && Math.random() < 0.65 ? busy : keys.filter((k) => k.state === 0);
          const k = pool[Math.floor(Math.random() * pool.length)];
          if (k) { k.state = 1; k.t = 0.8; k.g.material = glowMat; }
        }
        for (const k of keys) {
          if (k.state === 1) { k.t -= dt; if (k.t <= 0) { k.state = 2; k.t = 1.6; fx.sound('horn'); } }
          else if (k.state === 2) { k.t -= dt; if (k.t <= 0) { k.state = 0; k.g.material = k.base; } }
          const wantDip = loaded.has(k) ? 0.3 : 0, wantPlunge = k.state === 2 ? 4 : 0;
          k.dip += (wantDip - k.dip) * Math.min(1, dt * 10);
          k.plunge += (wantPlunge - k.plunge) * Math.min(1, dt * (wantPlunge ? 9 : 3));
          k.g.position.y = k.top - 0.3 - k.dip - k.plunge;
          k.rb.setNextKinematicTranslation({ x: k.x, y: k.g.position.y, z: k.z });
        }
        recycleProps(b.props, -6, () => new THREE.Vector3((Math.random() - 0.5) * 8, 3, 1.5));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 50. Junkyard Magnet (a crane magnet drops people in the crusher) ----------------

const junkyard: ArenaDef = {
  id: 'junkyard', name: 'Junkyard Magnet', hazard: 'A crane magnet picks a spot (red ring), switches on, lifts up everything under it and drops it in the car crusher',
  sky: [0x8a8a7a, 0xe0d0b0, 0xb0a890],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 16;
    const PIT: Rect = { x: W / 2 - 2, z: 0, w: 4, d: 6 }; // the crusher at the right edge
    floorWithHoles(b, W, D, [PIT], patternTexture('#8a7a62', '#7a6c56', 6, 0.06, 'checker'));
    // The crusher's walls and press (looks), piles of junk around the edge, old cars and tires (props).
    const rust = toyMaterial(0x9a5a3a, { roughness: 0.8, metalness: 0.3 });
    for (const sz of [-1, 1]) b.box(PIT.x, 1, PIT.z + sz * (PIT.d / 2 + 0.25), PIT.w + 0.5, 2, 0.5, rust, { outline: true });
    const press = new THREE.Mesh(new RoundedBoxGeometry(PIT.w, 0.6, PIT.d, 2, 0.1), toyMaterial(0x30343c, { metalness: 0.6 })); press.position.set(PIT.x, 4, PIT.z); b.add(press);
    for (let i = 0; i < 14; i++) { const j = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 1.4, 0), toyMaterial([0x9a5a3a, 0x6a6a72, 0x4a6a8a, 0x8a3a2a][i % 4], { roughness: 0.8 })); j.position.set(-W / 2 - 2 + Math.random() * (W - 4), -0.6, -D / 2 - 2.5 - Math.random() * 3); b.add(j); }
    const carCols = [0xd6372e, 0x4dabf7, 0x7cd67c, 0xffd23f];
    [[-6, -3], [-3, 4], [3, -4], [6, 3.5]].forEach(([x, z], i) => b.reskin(b.block(x, 0.6, z, 2.4, 1.1, 1.3, toyMaterial(carCols[i], { roughness: 0.4, clearcoat: 0.6 }), 6), PM.junkCar(2.4, 1.1, 1.3, carCols[i])));
    b.barrel(-8, 0.6, 5, 0x1a1426); b.barrel(0, 0.6, -6, 0x1a1426);
    // The magnet on its cable.
    const mag = new THREE.Group(); b.add(mag);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.6, 28), toyMaterial(0x30343c, { metalness: 0.7, roughness: 0.3 })); withOutline(disc, 0.04); mag.add(disc);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0 });
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.1, 28), glowMat); glow.position.y = -0.32; mag.add(glow);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), toyMaterial(0x30343c)); b.add(cable);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(0, -100, 0); b.add(ring);
    const HY = 7;
    const M = { state: 'roam' as 'roam' | 'aim' | 'pull' | 'carry' | 'drop', timer: 6, pos: new THREE.Vector3(0, HY, 0), goal: new THREE.Vector3(0, HY, 0), n: 0 };
    const move = (to: THREE.Vector3, speed: number, dt: number) => { const d = to.clone().sub(M.pos); const l = d.length(); if (l > 0.01) M.pos.addScaledVector(d, Math.min(1, (speed * dt) / l)); return l < 0.1; };
    const magnetOn = () => M.state === 'pull' || M.state === 'carry';
    const pull = (fighters: Fighter[], dt: number) => pushZone(fighters, b.props, (p) => (Math.hypot(p.x - M.pos.x, p.z - M.pos.z) < 2.6 && p.y < M.pos.y - 0.5 ? 1 : 0), (p, v) => {
      const to = new THREE.Vector3(M.pos.x - p.x, M.pos.y - 0.9 - p.y, M.pos.z - p.z);
      return to.multiplyScalar(9).add(new THREE.Vector3(-v.x * 2, 20 - v.y * 2, -v.z * 2));
    }, dt);
    return {
      movers: [mag, cable, ring],
      id: 'junkyard', name: 'Junkyard Magnet', killY: -4, center: new THREE.Vector3(-1, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5, 0.1, -1.5, 0),
      edgeDist: (p) => {
        let d = Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), rectDist(p, PIT));
        if (M.state === 'aim' || magnetOn()) d = Math.min(d, Math.hypot(p.x - M.pos.x, p.z - M.pos.z) - 3.2);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} sent ${v} to the crusher!` : `${v} got crushed for scrap!`),
      update(dt, t, fighters, fx) {
        const len = Math.max(0.1, 16 - mag.position.y);
        cable.scale.set(1, len, 1); cable.position.set(mag.position.x, mag.position.y + len / 2, mag.position.z);
        glowMat.opacity = magnetOn() ? 0.5 + Math.sin(t * 20) * 0.3 : 0;
        if (!fighters.length) return; // online players: magnet, cable and ring are movers
        M.timer -= dt;
        if (M.state === 'roam') {
          if (move(M.goal, 3, dt)) M.goal.set((Math.random() - 0.5) * (W - 8), HY, (Math.random() - 0.5) * (D - 6));
          if (M.timer <= 0) {
            const alive = fighters.filter((f) => f.alive && !f.removed && rectDist(f.pos(), PIT) > 2);
            if (alive.length) { const p = alive[Math.floor(Math.random() * alive.length)].pos(); M.goal.set(p.x, HY, p.z); ring.position.set(p.x, 0.05, p.z); M.state = 'aim'; M.timer = 1.8; fx.announce('🧲 The magnet is coming!'); fx.sound('beep'); }
            else M.timer = 2;
          }
        } else if (M.state === 'aim') {
          move(M.goal, 7, dt);
          if (M.timer <= 0) { M.state = 'pull'; M.timer = 1.6; ring.position.y = -100; fx.sound('horn'); }
        } else if (M.state === 'pull') {
          pull(fighters, dt);
          if (M.timer <= 0) { M.state = 'carry'; M.goal.set(PIT.x, HY, PIT.z); }
        } else if (M.state === 'carry') {
          pull(fighters, dt);
          if (move(M.goal, 3.5, dt)) { M.state = 'drop'; M.timer = 1.2; fx.sound('crush'); }
        } else if (M.timer <= 0) { M.state = 'roam'; M.n++; M.timer = Math.max(4, 8 - M.n * 0.4); M.goal.set(0, HY, 0); }
        mag.position.copy(M.pos);
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 10, 3, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 51. Twin Forts (made for Capture the Flag) ----------------

const forts: ArenaDef = {
  id: 'forts', name: 'Twin Forts', ctfOnly: true, hazard: 'Capture the Flag: two forts across a moat with two bridges (fall in the moat and you\'re out)',
  sky: [0x5aa9ff, 0xfff0d6, 0xd6ecff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 16, MOAT = 3.2, BR = 3.6, BZ = 4.5; // field, moat width, bridge width (wide enough to fight on), bridge z
    const holes: Rect[] = [
      { x: 0, z: -(D / 2 + BZ + BR / 2) / 2, w: MOAT, d: D / 2 - BZ - BR / 2 },
      { x: 0, z: 0, w: MOAT, d: 2 * (BZ - BR / 2) },
      { x: 0, z: (D / 2 + BZ + BR / 2) / 2, w: MOAT, d: D / 2 - BZ - BR / 2 },
    ];
    const grass = patternTexture('#79b84a', '#6dab40', 8, 0.05, 'checker');
    floorWithHoles(b, W, D, holes, grass);
    b.box(0, -4, 0, W - 0.2, 6, D - 0.2, toyMaterial(0x8a6a4a, { roughness: 1, clearcoat: 0 }), { collide: false });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(MOAT, D), toyMaterial(0x3f8fd0, { roughness: 0.15, clearcoat: 1 })); water.rotation.x = -Math.PI / 2; water.position.y = -1.4; b.add(water);
    // Wooden planks and rails on the two bridges.
    const plank = toyMaterial(0xa8743c, { roughness: 0.8, clearcoat: 0 });
    for (const z of [-BZ, BZ]) {
      b.box(0, 0.02, z, MOAT + 0.4, 0.06, BR, plank, { collide: false });
      for (const sz of [-1, 1]) b.box(0, 0.45, z + sz * (BR / 2 - 0.08), MOAT + 0.4, 0.12, 0.12, toyMaterial(0x6b4a2a), { collide: false });
    }
    // The forts: a raised stone platform at each end with steps down the inside, battlements and corner towers.
    const stone = toyMaterial(0xb8b0a4, { roughness: 0.85, clearcoat: 0 });
    const FH = 1.2, FW = 6, FD = 9;
    const bases: THREE.Vector3[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * (W / 2 - FW / 2);
      b.box(cx, FH / 2, 0, FW, FH, FD, stone, { outline: true });
      // Steps (two 0.4 m steps) down the inside, the full width of the middle.
      for (let k = 0; k < 2; k++) b.box(cx - side * (FW / 2 + 0.25 + k * 0.5), FH * (2 - k) / 3 / 2, 0, 0.5, FH * (2 - k) / 3, 3.4, stone, { outline: true });
      // Battlements: the back wall and the sides, with gaps.
      const wallH = 0.9;
      for (const z of [-3.2, 0, 3.2]) b.box(side * (W / 2 - 0.2), FH + wallH / 2, z, 0.4, wallH, 1.8, stone, { outline: true });
      for (const sz of [-1, 1]) for (const x of [cx - 1.8, cx + 1.8]) b.box(x, FH + wallH / 2, sz * (FD / 2 - 0.2), 1.6, wallH, 0.4, stone, { outline: true });
      // Corner towers with roofs in the team color, and a big banner.
      for (const sz of [-1, 1]) {
        const tw = b.cylinder(side * (W / 2 - 0.6), FH + 1.5, sz * (FD / 2 - 0.6), 0.75, 3, stone, 16); withOutline(tw, 0.03);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 16), toyMaterial(col)); roof.position.set(side * (W / 2 - 0.6), FH + 3.7, sz * (FD / 2 - 0.6)); b.add(roof);
      }
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), toyMaterial(col, { side: THREE.DoubleSide })); banner.position.set(side * (W / 2 + 0.05), FH + 1.6, 0); banner.rotation.y = Math.PI / 2; b.add(banner);
      bases.push(new THREE.Vector3(side * (W / 2 - FW / 2 - 0.3), FH, 0));
    }
    // Cover in the field: low stone walls and crates.
    for (const sx of [-1, 1]) {
      // Low walls out along the sides (walls in the middle stood right in the way between the bridges and the forts'
      // steps, and bots carrying the flag got stuck against them).
      for (const sz of [-1, 1]) b.box(sx * 6.2, 0.45, sz * 7.1, 2.6, 0.9, 0.5, stone, { outline: true });
      b.crate(sx * 3.6, 0.5, 6.6); b.crate(sx * 3.6, 0.5, -6.6, 0.6); b.barrel(sx * 6, 0.6, 6.5, sx < 0 ? 0xd6372e : teamTint[1]);
    }
    for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, r = 26 + Math.random() * 20; const tree = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 10), toyMaterial(0x3f8a4a, { clearcoat: 0 })); tree.position.set(Math.cos(a) * r, -2, Math.sin(a) * r * 0.6 - 10); b.add(tree); }
    const spawns: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      spawns.push(new THREE.Vector3(side * (W / 2 - 1.6), FH + 0.1, -2.5), new THREE.Vector3(side * (W / 2 - 1.6), FH + 0.1, 2.5), new THREE.Vector3(side * (W / 2 - 4.2), FH + 0.1, -2.6), new THREE.Vector3(side * (W / 2 - 4.2), FH + 0.1, 2.6),
        new THREE.Vector3(side * (W / 2 - 7.8), 0.1, -5), new THREE.Vector3(side * (W / 2 - 7.8), 0.1, 5), new THREE.Vector3(side * (MOAT / 2 + 2.2), 0.1, 0));
    }
    spawns.push(new THREE.Vector3(0, 0.1, BZ));
    const onBridge = (p: THREE.Vector3) => Math.abs(Math.abs(p.z) - BZ) < BR / 2 - 0.2;
    return {
      bases,
      id: 'forts', name: 'Twin Forts', killY: -3, center: new THREE.Vector3(0, 0, 0), props: b.props, spawns,
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), ...holes.map((h) => rectDist(p, h))),
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the moat!` : `${v} fell in the moat!`),
      // Crossing the moat: go by the nearer bridge, and walk straight off the far end before heading anywhere else
      // (bots used to cut the corner halfway across and walk off the bridge into the moat).
      waypoint: (from, to) => {
        const half = MOAT / 2;
        const sideFrom = from.x < -half - 0.5 ? -1 : from.x > half + 0.5 ? 1 : 0; // 0 = on a bridge (or at the moat)
        const sideTo = to.x < 0 ? -1 : 1;
        if (sideFrom === sideTo) {
          // Same side: up onto a fort (where the flags are) by its steps, not into its side wall.
          const fortEdge = W / 2 - FW; // the fort's inside face
          const onFort = (p: THREE.Vector3) => Math.abs(p.x) > fortEdge - 0.2 && p.y > FH - 0.2;
          if (onFort(to) && !onFort(from) && Math.abs(from.x) < fortEdge + 0.5 && Math.abs(from.z) > 1.2) return new THREE.Vector3(sideTo * (fortEdge - 1.8), 0, 0);
          return null;
        }
        const nearest = Math.abs(from.z - BZ) < Math.abs(from.z + BZ) ? BZ : -BZ;
        if (sideFrom === 0) return new THREE.Vector3(sideTo * (half + 1.4), 0, nearest);
        const bz = Math.abs(from.z + to.z) < 0.5 ? nearest : Math.sign(from.z + to.z) * BZ;
        const lined = Math.abs(from.z - bz) < BR / 2 - 0.4 && Math.abs(from.x) < half + 1.6;
        return lined ? new THREE.Vector3(sideTo * (half + 1.4), 0, bz) : new THREE.Vector3(sideFrom * (half + 0.9), 0, bz);
      },
      update() {},
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- Ferris Wheel (an ocean map: a boardwalk, a turning wheel, the sea all round) ----------------

const ferris: ArenaDef = {
  id: 'ferris', name: 'Ferris Wheel', hazard: 'A boardwalk Ferris wheel over the sea: hop on a gondola and ride it up. Fall in the ocean and swim back fast before you drown or the sharks get you',
  sky: [0x5ab0ff, 0xffe8d0, 0xd6ecff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const waterY = -0.6;
    const WR = 6.6, HANG = 2.3, N = 8; // wheel radius, how far a gondola hangs below the rim, gondolas
    const HUB = new THREE.Vector3(0, WR + HANG + 0.25, 0); // the bottom gondola passes just above the boardwalk
    const GW = 3.0, GD = 2.4; // gondola size (x, z)
    // The boardwalk in front of the wheel, and a little landing stage either side of its foot.
    const plankTex = patternTexture('#c99a6a', '#b88a5c', 10, 0.02, 'planks');
    const rects = [{ x: 0, z: 4.6, w: 24, d: 4.6 }, { x: -9.5, z: 0.2, w: 5, d: 4.4 }, { x: 9.5, z: 0.2, w: 5, d: 4.4 }];
    // The dock is built in sections that slowly break off and fall into the sea over the round (user request).
    type Sec = Rect & { mesh: THREE.Mesh; col: RAPIER.Collider | null; state: number; t: number; vy: number };
    const secs: Sec[] = [];
    const plankMat = toyMaterial(0xffffff, { map: (() => { plankTex.repeat.set(0.6, 0.6); return plankTex; })(), roughness: 0.8, clearcoat: 0 }), crackMat = toyMaterial(0x8a5a34, { roughness: 0.9, clearcoat: 0 });
    const post = toyMaterial(0x6b4a30, { roughness: 0.9, clearcoat: 0 });
    for (const r of rects) {
      const nx = Math.round(r.w / 2), nz = r.d > 4.5 ? 2 : 1, sw = r.w / nx, sd = r.d / nz;
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const x = r.x - r.w / 2 + sw * (i + 0.5), z = r.z - r.d / 2 + sd * (k + 0.5);
        const mesh = new THREE.Mesh(new RoundedBoxGeometry(sw - 0.04, 0.5, sd - 0.04, 2, 0.04), plankMat); mesh.position.set(x, -0.25, z); mesh.receiveShadow = true; mesh.castShadow = true; b.add(mesh);
        const col = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(sw / 2, 0.25, sd / 2).setTranslation(x, -0.25, z).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground);
        b.colliders.push(col);
        secs.push({ x, z, w: sw, d: sd, mesh, col, state: 0, t: 0, vy: 0 });
      }
      for (let px = r.x - r.w / 2 + 0.4; px <= r.x + r.w / 2 - 0.3; px += 3) for (const pz of [r.z - r.d / 2 + 0.3, r.z + r.d / 2 - 0.3]) b.cylinder(px, -2.2, pz, 0.22, 3.6, post, 12, false);
    }
    const dockRects = () => secs.filter((sc) => sc.state < 2);
    // Railings along the back of the boardwalk (low: you can be thrown over them).
    b.box(0, 0.35, 6.75, 24, 0.7, 0.2, toyMaterial(0xffffff), { outline: true });
    // The wheel: a rim, spokes and a hub on two A-frame legs (looks), turning slowly.
    const wheel = new THREE.Group(); wheel.position.copy(HUB); b.add(wheel);
    const steel = toyMaterial(0xffffff, { metalness: 0.3, roughness: 0.4 }), red = toyMaterial(0xff5d73);
    for (const z of [-1.4, 1.4]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(WR, 0.12, 8, 64), red); rim.position.z = z; wheel.add(rim); }
    for (let i = 0; i < N * 2; i++) { const a = (i / (N * 2)) * Math.PI * 2; for (const z of [-1.4, 1.4]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, WR, 6), steel); sp.position.set(Math.cos(a) * WR / 2, Math.sin(a) * WR / 2, z); sp.rotation.z = a - Math.PI / 2; wheel.add(sp); } }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 3.2, 20), toyMaterial(0xffd23f)); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    const bulbs: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 24; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffd23f }); bulbs.push(m); const bl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), m); const a = (i / 24) * Math.PI * 2; bl.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 1.55); wheel.add(bl); }
    for (const z of [-2.2, 2.2]) for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 11, 10), steel); leg.position.set(sx * 2.6, HUB.y / 2 - 1.2, z * 0.9); leg.scale.y = (HUB.y + 2) / 11; leg.rotation.z = sx * 0.33; b.add(leg); }
    // The gondolas: kinematic platforms that hang level as the wheel turns (ride them up!), with a low back rail.
    const cols = [0xff5d73, 0x4dabf7, 0xffd23f, 0x7cd67c, 0xc77dff, 0xff9f43, 0x2ec4b6, 0xff7eb6];
    const gondolas = cols.map((col, i) => {
      const g = new THREE.Group(); b.add(g);
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(GW / 2, 0.15, GD / 2).setTranslation(0, -0.15, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(GW / 2, 0.3, 0.08).setTranslation(0, 0.3, -GD / 2 + 0.08).setCollisionGroups(worldGroups()), rb);
      // A flat roof you can climb onto (grab its edge) and fight on.
      physics.world.createCollider(RAPIER.ColliderDesc.cuboid(GW / 2 - 0.1, 0.08, GD / 2 - 0.1).setTranslation(0, 2.45, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      const floor = new THREE.Mesh(new RoundedBoxGeometry(GW, 0.3, GD, 2, 0.08), toyMaterial(col)); floor.position.y = -0.15; floor.castShadow = true; floor.receiveShadow = true; withOutline(floor, 0.03); g.add(floor);
      const back = new THREE.Mesh(new RoundedBoxGeometry(GW, 0.6, 0.16, 2, 0.05), toyMaterial(col)); back.position.set(0, 0.3, -GD / 2 + 0.08); g.add(back);
      const roof = new THREE.Mesh(new RoundedBoxGeometry(GW - 0.2, 0.16, GD - 0.2, 2, 0.05), toyMaterial(0xffffff)); roof.position.y = 2.45; roof.castShadow = true; withOutline(roof, 0.03); g.add(roof);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(GW - 0.18, 0.06, GD - 0.18), toyMaterial(col)); stripe.position.y = 2.36; g.add(stripe);
      for (const sx of [-1, 1]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), steel); rod.position.set(sx * (GW / 2 - 0.1), 1.15, -GD / 2 + 0.1); g.add(rod); }
      return { g, rb, base: (i / N) * Math.PI * 2, pos: new THREE.Vector3(), tilt: 0, tiltV: 0, state: 'on' as 'on' | 'falling' | 'gone', fallY: 0, fallV: 0 };
    });
    let ang = 0;
    const zAxis = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
    const place = () => gondolas.forEach((gd) => {
      const a = gd.base + ang;
      if (gd.state === 'gone') { gd.pos.set(0, -100, 0); gd.g.position.copy(gd.pos); gd.rb.setNextKinematicTranslation(gd.pos); return; }
      gd.pos.set(HUB.x + Math.cos(a) * WR, HUB.y + Math.sin(a) * WR - HANG, 0); // hangs below its spot on the rim
      if (gd.state === 'falling') gd.pos.y = gd.fallY;
      // It swings on its hanger (tilts about the axle direction).
      q.setFromAxisAngle(zAxis, gd.tilt);
      gd.g.position.copy(gd.pos); gd.g.quaternion.copy(q);
      gd.rb.setNextKinematicTranslation(gd.pos); gd.rb.setNextKinematicRotation(q);
    });
    place(); gondolas.forEach((gd) => gd.rb.setTranslation(gd.pos, true));
    b.crate(-6, 0.5, 4.5); b.barrel(6, 0.6, 5, 0xff5d73); b.ball(2, 0.6, 3.6, 0x4dabf7); b.crate(9.5, 0.5, 0.5, 0.6);
    const ocean = makeOcean(b, waterY);
    const allRects = () => [...rects, ...gondolas.map((gd) => ({ x: gd.pos.x, z: 0, w: GW, d: GD }))];
    const standEdge = (p: THREE.Vector3) => Math.max(rectEdgeDist(p, dockRects()) - 0.05, ...gondolas.map((gd) => (gd.state === 'on' && Math.abs(p.y - gd.pos.y - 1) < 1.4 ? rectEdgeDist(p, [{ x: gd.pos.x, z: 0, w: GW, d: GD }]) : -9)));
    const sharks = makeSharks(b, 2, waterY, new THREE.Vector3(0, 0, 2), 15, (p) => rectEdgeDist(p, dockRects()));
    const spin = { speed: 0.16, timer: 18, state: 'calm' as 'calm' | 'fast' | 'slow', t: 0, dropped: false };
    const dock = { timer: 15, n: 0 };
    void allRects;
    return {
      movers: [...sharks.meshes, wheel, ...gondolas.map((gd) => gd.g), ...secs.map((sc) => sc.mesh)],
      id: 'ferris', name: 'Ferris Wheel', killY: waterY - 3, center: new THREE.Vector3(0, 2, 2), props: b.props,
      spawns: [-10, -7, -4, -1, 2, 5, 8, 10.5].flatMap((x, i) => [new THREE.Vector3(x, 0.1, i % 2 ? 3.6 : 5.6)]).concat([new THREE.Vector3(-9.5, 0.1, -0.6), new THREE.Vector3(9.5, 0.1, -0.6), new THREE.Vector3(-3.5, 0.1, 3.4), new THREE.Vector3(3.5, 0.1, 5.8), new THREE.Vector3(0, 0.1, 4.6), new THREE.Vector3(-11, 0.1, 1.2), new THREE.Vector3(11, 0.1, 1.2)]),
      edgeDist: standEdge,
      outMsg: (v, by, how) => wetMsg(v, by, how),
      update(dt, t, fighters, fx) {
        bulbs.forEach((m, i) => m.color.setHex((Math.floor(t * 3) + i) % 3 ? 0xffd23f : 0xff5d73));
        ocean.update(dt, t, fighters, b.props, fx); sharks.update(dt, t, fighters, fx);
        if (!fighters.length) return; // online players: wheel and gondolas are movers
        // It always turns slowly; every so often it speeds up, and at full speed the gondola with the most people in it
        // breaks off and falls into the sea, for good (user request).
        spin.timer -= dt;
        if (spin.state === 'calm' && spin.timer <= 0) { spin.state = 'fast'; spin.t = 0; spin.dropped = false; fx.announce('🎡 The wheel is speeding up!'); fx.sound('horn'); }
        if (spin.state === 'fast') {
          spin.t += dt;
          spin.speed += (0.7 - spin.speed) * Math.min(1, dt * 1.5);
          if (!spin.dropped && spin.t > 2.6) {
            spin.dropped = true;
            const count = (gd: (typeof gondolas)[number]) => fighters.filter((f) => f.alive && !f.removed && Math.abs(f.pos().x - gd.pos.x) < GW / 2 + 0.3 && Math.abs(f.pos().z) < GD / 2 + 0.3 && f.pos().y > gd.pos.y - 0.5 && f.pos().y < gd.pos.y + 3.4).length;
            const on = gondolas.filter((gd) => gd.state === 'on').map((gd) => ({ gd, n: count(gd) })).sort((x, y) => y.n - x.n);
            if (on.length && on[0].n > 0) {
              const gd = on[0].gd; gd.state = 'falling'; gd.fallY = gd.pos.y; gd.fallV = 0;
              fx.announce('🎡 A gondola broke off!'); fx.sound('crush'); fx.shake(0.4);
            }
          }
          if (spin.t > 4) { spin.state = 'slow'; }
        } else if (spin.state === 'slow') {
          spin.speed += (0.16 - spin.speed) * Math.min(1, dt * 1.2);
          if (spin.speed < 0.18) { spin.speed = 0.16; spin.state = 'calm'; spin.timer = Math.max(10, 20 - fx.roundTime() * 0.05); }
        }
        ang -= dt * spin.speed;
        wheel.rotation.z = ang;
        for (const gd of gondolas) {
          // A gondola that broke off is gone for the rest of the round (user request).
          if (gd.state === 'falling') { gd.fallV += 20 * dt; gd.fallY -= gd.fallV * dt; gd.tilt += dt * 1.5; if (gd.fallY < waterY - 6) gd.state = 'gone'; }
        }
        // The dock breaks up: from 15 s in, a section cracks (shakes, darkens) and then drops into the sea, faster and faster.
        dock.timer -= dt;
        if (dock.timer <= 0) {
          dock.n++; dock.timer = Math.max(2.5, 7 - dock.n * 0.3);
          const ok = secs.filter((sc) => sc.state === 0);
          if (ok.length > 5) { const sc = ok[Math.floor(Math.random() * ok.length)]; sc.state = 1; sc.t = 1.6; sc.mesh.material = crackMat; fx.sound('crush'); }
        }
        for (const sc of secs) {
          if (sc.state === 1) { sc.t -= dt; sc.mesh.position.x = sc.x + Math.sin(t * 45) * 0.04; if (sc.t <= 0) { sc.state = 2; sc.vy = 0; if (sc.col && physics.world.getCollider(sc.col.handle)) physics.world.removeCollider(sc.col, true); sc.col = null; fx.splash(new THREE.Vector3(sc.x, waterY, sc.z), true); } }
          else if (sc.state === 2) { sc.vy += 14 * dt; sc.mesh.position.y -= sc.vy * dt; sc.mesh.position.x = sc.x; if (sc.mesh.position.y < waterY - 6) { sc.state = 3; sc.mesh.position.y = -100; } }
        }
        // Swinging gondolas: each tips toward the weight in it (fighters by how far off-middle they stand, props a
        // little), sways with the wheel, and springs back level when it's empty.
        for (const gd of gondolas) {
          if (gd.state !== 'on') continue;
          let torque = 0;
          const inside = (p: { x: number; y: number; z: number }) => Math.abs(p.x - gd.pos.x) < GW / 2 + 0.2 && Math.abs(p.z) < GD / 2 + 0.2 && p.y > gd.pos.y - 0.5 && p.y < gd.pos.y + 3.2;
          for (const f of fighters) if (f.alive && !f.removed) { const p = f.pos(); if (inside(p)) torque += (p.x - gd.pos.x) * f.totalMass * (p.y > gd.pos.y + 2.2 ? 1.6 : 1); }
          for (const pr of b.props) { const p = pr.rb.translation(); if (inside(p)) torque += (p.x - gd.pos.x) * pr.rb.mass(); }
          const sway = Math.sin(t * 1.3 + gd.base * 3) * 0.04;
          const want = THREE.MathUtils.clamp(-torque * 0.012, -0.42, 0.42) + sway;
          gd.tiltV += ((want - gd.tilt) * 6 - gd.tiltV * 2.2) * dt; // a damped spring: it swings past and settles
          gd.tilt = THREE.MathUtils.clamp(gd.tilt + gd.tiltV * dt, -0.5, 0.5);
        }
        place();
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- More Grave team maps (user request: "more grave maps like that") ----------------
// Like Spooky Graveyard: anyone who goes out climbs back out (of a coffin, a mound, a sarcophagus) as a gray Grave
// team bot (`riseSpot`), and each map has its own way to turn people on the spot (`fx.toGrave`).

// A floaty white spook (the mansion's bride): looks only, the arena moves it.
function makeSpook(b: Builder, veil: number) {
  const g = new THREE.Group(); g.position.set(0, -100, 0); b.add(g);
  const mat = toyMaterial(0xf4f6ff, { transparent: true, opacity: 0.72, emissive: 0x8899ff, emissiveIntensity: 0.25 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.4, 20, 1, true), mat); body.position.y = 1.2; body.rotation.x = Math.PI; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), mat); head.position.y = 2.6; g.add(head);
  const v = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 16, 1, true), toyMaterial(veil, { transparent: true, opacity: 0.5, side: THREE.DoubleSide })); v.position.set(0, 2.3, -0.1); g.add(v);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), toyMaterial(0x1a1426)); e.position.set(sx * 0.18, 2.65, 0.44); g.add(e); }
  return g;
}

// Haunted Mansion: a ballroom with coffins along the back wall and a trapdoor pit; the ghost bride drifts about.
const mansion: ArenaDef = {
  id: 'mansion', name: 'Haunted Mansion', hazard: 'A haunted ballroom: the ghost bride drifts about and anyone she touches joins the Grave team, and whoever goes out climbs back out of a coffin',
  sky: [0x1a1030, 0x4a3060, 0x24183a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 24, D = 14;
    const PIT: Rect = { x: 0, z: 1.2, w: 3.2, d: 3.2 };
    floorWithHoles(b, W, D, [PIT], patternTexture('#5a3a2a', '#4a2e22', 8, 0.04, 'planks'));
    room(b, W, D, toyMaterial(0x4a2a4a, { roughness: 0.7 }), toyMaterial(0xc9a24a, { metalness: 0.4 }));
    const pitGlow = new THREE.Mesh(new THREE.PlaneGeometry(PIT.w, PIT.d), new THREE.MeshBasicMaterial({ color: 0x3a1a5a })); pitGlow.rotation.x = -Math.PI / 2; pitGlow.position.set(PIT.x, -3, PIT.z); b.add(pitGlow);
    // Coffins along the back wall (where the Grave team climbs out), portraits, candelabras and a chandelier.
    const wood = toyMaterial(0x3a2418, { roughness: 0.6 });
    const coffins = [-8.5, -4.3, 4.3, 8.5].map((x) => { const c = b.box(x, 0.45, -D / 2 + 0.9, 1.2, 0.9, 2.2, wood, { outline: true }); c.rotation.y = 0; return new THREE.Vector3(x, 0.1, -D / 2 + 2.6); });
    for (const x of [-6.4, 0, 6.4]) { const fr = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.6), toyMaterial(0x6a4a7a, { emissive: 0x1a0a2a })); fr.position.set(x, 2.6, -D / 2 + 0.02); b.add(fr); const frame = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.08, 6, 4), toyMaterial(0xc9a24a, { metalness: 0.6 })); frame.rotation.z = Math.PI / 4; frame.position.copy(fr.position).setZ(fr.position.z + 0.03); b.add(frame); }
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc23a });
    const flames: THREE.Mesh[] = [];
    for (const [x, z] of [[-10.5, 3], [10.5, 3], [-10.5, -3], [10.5, -3]]) { const p = b.cylinder(x, 0.8, z, 0.12, 1.6, toyMaterial(0xc9a24a, { metalness: 0.6 }), 8); void p; for (const dx of [-0.25, 0, 0.25]) { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8), flameMat); fl.position.set(x + dx, 1.75, z); b.add(fl); flames.push(fl); } }
    const chand = new THREE.Group(); chand.position.set(0, 5.2, 0); b.add(chand);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.08, 8, 32), toyMaterial(0xc9a24a, { metalness: 0.6 })); ring.rotation.x = Math.PI / 2; chand.add(ring);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), flameMat); fl.position.set(Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6); chand.add(fl); }
    b.crate(-6, 0.5, 4, 0.7, 0x6a4a3a); b.barrel(6, 0.6, 4.5, 0x4a2a4a); b.reskin(b.ball(3, 0.6, -2), PM.glowBall(0.4, 0xc77dff));
    // The bride: drifts on a slow figure-eight round the room from 8 s in; her touch turns you.
    const bride = makeSpook(b, 0xffffff);
    const touched = new Map<number, number>();
    return {
      movers: [bride],
      id: 'mansion', name: 'Haunted Mansion', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(30, 5.5, 0.1, 0, 1).filter((p) => rectDist(p, PIT) > 1.2).slice(0, 15),
      edgeDist: (p) => Math.min(rectDist(p, PIT), bride.position.y > -50 ? Math.hypot(p.x - bride.position.x, p.z - bride.position.z) - 2.2 : 99),
      outMsg: (v, by) => (by ? `${by} dropped ${v} through the trapdoor!` : `${v} fell through the trapdoor!`),
      riseSpot: () => coffins[Math.floor(Math.random() * coffins.length)].clone(),
      update(dt, t, fighters, fx) {
        flames.forEach((fl, i) => (fl.scale.y = 1 + Math.sin(t * 13 + i) * 0.2));
        if (!fighters.length) return; // online players: the bride is a mover
        const rt = fx.roundTime();
        if (rt < 8) { bride.position.set(0, -100, 0); return; }
        const k = (rt - 8) * 0.22;
        bride.position.set(Math.sin(k) * 8, 0.2 + Math.sin(t * 2) * 0.15, Math.sin(k * 2) * 3.2 + 0.5);
        bride.rotation.y = Math.atan2(Math.cos(k) * 8, Math.cos(k * 2) * 6.4);
        for (const f of fighters) {
          if (!f.alive || f.removed || (touched.get(f.id) ?? 0) > t) continue;
          const p = f.pos();
          if (Math.hypot(p.x - bride.position.x, p.z - bride.position.z) < 1.2 && p.y < 3) { touched.set(f.id, t + 2); fx.feed(`👰 ${f.name} got caught by the ghost bride!`); fx.sound('beep'); fx.toGrave(f); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// Pumpkin Patch: a farm field at night; the headless horseman charges across, and the grave rises from the patch.
const pumpkins: ArenaDef = {
  id: 'pumpkins', name: 'Pumpkin Patch', hazard: 'A pumpkin patch at night: the headless horseman charges across (a red line shows where) and whoever he rides through joins the Grave team',
  sky: [0x1a1a3a, 0xc0603a, 0x3a2a3a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 26, D = 16;
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: (() => { const t = patternTexture('#5a4a2a', '#4a3e24', 8, 0.06, 'planks'); t.repeat.set(4, 3); return t; })(), roughness: 1, clearcoat: 0 }), { square: true });
    b.box(0, -5, 0, W - 0.2, 8, D - 0.2, toyMaterial(0x5a3a2a, { roughness: 1, clearcoat: 0 }), { collide: false });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe08a })); moon.position.set(-18, 20, -40); b.add(moon);
    // Rows of vines with pumpkins (looks), a few big jack-o'-lanterns (props), a scarecrow and a fence.
    const vine = toyMaterial(0x3f7a3a, { roughness: 0.9, clearcoat: 0 }), orange = toyMaterial(0xff8a1f, { roughness: 0.6 });
    const mounds: THREE.Vector3[] = [];
    for (const z of [-5.5, -2, 2, 5.5]) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(W - 4, 0.1, 0.5), vine); row.position.set(0, 0.05, z); b.add(row);
      for (let x = -W / 2 + 3; x < W / 2 - 2; x += 3.1) { const pk = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), orange); pk.scale.y = 0.75; pk.position.set(x + (z * 7) % 1.4, 0.25, z + 0.35); b.add(pk); mounds.push(new THREE.Vector3(x + 1.5, 0.1, z)); }
    }
    for (const [x, z] of [[-4, 0], [5, 0.2], [-9, -3.8], [9, 3.8]]) b.reskin(b.sphere(x, 0.7, z, 0.6, toyMaterial(0xff8a1f, { emissive: 0x7a2a00, emissiveIntensity: 0.5 }), 1.6, 0.2), PM.pumpkin(0.6, true));
    const scare = new THREE.Group(); scare.position.set(0, 0, -D / 2 + 1); b.add(scare);
    const poleV = b.cylinder(0, 1.4, -D / 2 + 1, 0.1, 2.8, toyMaterial(0x6b4a2a), 8); void poleV;
    const arms = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6), toyMaterial(0x6b4a2a)); arms.rotation.z = Math.PI / 2; arms.position.y = 2.1; scare.add(arms);
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.4), toyMaterial(0x4a6aaa)); shirt.position.y = 1.9; scare.add(shirt);
    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), toyMaterial(0xe8d8a0)); sHead.position.y = 2.65; scare.add(sHead);
    const sHat = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.5, 12), toyMaterial(0x3a2a1a)); sHat.position.y = 3.0; scare.add(sHat);
    for (let x = -W / 2; x <= W / 2; x += 1) { const pk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.08), toyMaterial(0x8a6a4a)); pk.position.set(x, 0.5, -D / 2 + 0.1); b.add(pk); }
    // The horseman: a dark horse and a headless rider carrying a glowing pumpkin.
    const rider = new THREE.Group(); rider.position.set(0, -100, 0); b.add(rider);
    const black = toyMaterial(0x14101a, { roughness: 0.5 });
    const horse = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.8, 6, 12), black); horse.rotation.z = Math.PI / 2; horse.position.y = 1.3; rider.add(horse);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 6, 10), black); neck.position.set(1.2, 1.9, 0); neck.rotation.z = -0.7; rider.add(neck);
    for (const [lx, lz] of [[-0.8, -0.3], [-0.8, 0.3], [0.8, -0.3], [0.8, 0.3]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), black); leg.position.set(lx, 0.5, lz); rider.add(leg); }
    const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.8, 6, 10), toyMaterial(0x2a1a3a)); coat.position.set(-0.1, 2.4, 0); rider.add(coat);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), toyMaterial(0xff8a1f, { emissive: 0xff5a00, emissiveIntensity: 0.9 })); lantern.position.set(0.5, 2.6, 0.45); rider.add(lantern);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.4), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.7, depthWrite: false })); lane.rotation.x = -Math.PI / 2; lane.position.set(0, -100, 0); b.add(lane);
    const H = { state: 'wait' as 'wait' | 'warn' | 'ride', timer: 8, z: 0, x: 0, dir: 1, hit: new Set<number>(), n: 0 };
    return {
      movers: [rider, lane],
      id: 'pumpkins', name: 'Pumpkin Patch', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 5.5),
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), H.state !== 'wait' ? Math.abs(p.z - H.z) - 1.8 + (H.state === 'warn' ? 0 : 0) : 99),
      outMsg: (v, by) => (by ? `${by} knocked ${v} out of the patch!` : `${v} fell out of the patch!`),
      riseSpot: () => mounds[Math.floor(Math.random() * mounds.length)].clone(),
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: rider and lane are movers
        H.timer -= dt;
        if (H.state === 'wait' && H.timer <= 0) {
          // Ride down a line through somebody (or anywhere).
          const alive = fighters.filter((f) => f.alive && !f.removed);
          H.z = THREE.MathUtils.clamp(alive.length ? alive[Math.floor(Math.random() * alive.length)].pos().z : (Math.random() - 0.5) * 10, -D / 2 + 1, D / 2 - 1);
          H.dir = Math.random() < 0.5 ? -1 : 1; H.state = 'warn'; H.timer = 1.6; lane.position.set(0, 0.03, H.z);
          fx.announce('🎃 The headless horseman rides!'); fx.sound('horn');
        } else if (H.state === 'warn' && H.timer <= 0) { H.state = 'ride'; H.x = -H.dir * (W / 2 + 4); H.hit.clear(); }
        if (H.state === 'ride') {
          H.x += H.dir * 14 * dt;
          rider.position.set(H.x, 0, H.z); rider.rotation.y = H.dir > 0 ? 0 : Math.PI;
          rider.position.y = Math.abs(Math.sin(t * 12)) * 0.15;
          for (const f of fighters) {
            if (!f.alive || f.removed || H.hit.has(f.id)) continue;
            const p = f.pos();
            if (Math.abs(p.z - H.z) < 1.3 && Math.abs(p.x - H.x) < 1.6 && p.y < 3) { H.hit.add(f.id); fx.feed(`🎃 The headless horseman rode through ${f.name}!`); fx.sound('crush'); fx.toGrave(f); }
          }
          for (const pr of b.props) { const q = pr.rb.translation(); if (Math.abs(q.z - H.z) < 1.3 && Math.abs(q.x - H.x) < 1.6) { const m = pr.rb.mass(); pr.rb.applyImpulse({ x: H.dir * 8 * m, y: 4 * m, z: 0 }, true); } }
          if (Math.abs(H.x) > W / 2 + 5) { H.state = 'wait'; H.n++; H.timer = Math.max(6, 12 - H.n * 0.5); rider.position.set(0, -100, 0); lane.position.y = -100; }
        }
        recycleProps(b.props, -6, () => new THREE.Vector3((Math.random() - 0.5) * 8, 2, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// The Crypt: an underground crypt with slime pools; the witch's cauldron boils over into a green mist that turns you.
const crypt: ArenaDef = {
  id: 'crypt', name: 'The Crypt', hazard: 'A crypt with pools of slime: the cauldron boils over into a green mist, and anyone who stays in it joins the Grave team',
  sky: [0x0a140a, 0x2a4a2a, 0x142014],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 14;
    const pools: Rect[] = [{ x: -6, z: 2.5, w: 3, d: 2.6 }, { x: 6, z: -2.5, w: 3, d: 2.6 }];
    floorWithHoles(b, W, D, pools, patternTexture('#5a5a52', '#4e4e48', 8, 0.05, 'tiles'));
    room(b, W, D, toyMaterial(0x4a4a44, { roughness: 0.9, clearcoat: 0 }), toyMaterial(0x6a6a5a));
    const slime = new THREE.MeshBasicMaterial({ color: 0x7cff4a });
    for (const p of pools) { const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), slime); m.rotation.x = -Math.PI / 2; m.position.set(p.x, -0.6, p.z); b.add(m); }
    // Sarcophagi round the walls (the Grave team climbs out of them), cobwebby pillars, the cauldron in the middle.
    const stone = toyMaterial(0x8a8a7a, { roughness: 0.9, clearcoat: 0 });
    const sarc = [[-9.6, -4.5], [-9.6, 4.5], [9.6, -4.5], [9.6, 4.5], [0, -5.6]].map(([x, z]) => { b.box(x, 0.5, z, x === 0 ? 2.4 : 1.2, 1, x === 0 ? 1.2 : 2.4, stone, { outline: true }); return new THREE.Vector3(x === 0 ? 0 : x - Math.sign(x) * 1.4, 0.1, x === 0 ? z + 1.4 : z); });
    for (const [x, z] of [[-3, -4], [3, 4], [-3, 4], [3, -4]]) { const pl = b.cylinder(x, 1.6, z, 0.4, 3.2, stone, 10); withOutline(pl, 0.02); }
    const caul = b.cylinder(0, 0.6, 0, 1.0, 1.2, toyMaterial(0x22222a, { metalness: 0.5 }), 20); withOutline(caul, 0.03);
    const brew = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), slime); brew.rotation.x = -Math.PI / 2; brew.position.set(0, 1.22, 0); b.add(brew);
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) { const bub = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), slime); bub.position.set((Math.random() - 0.5) * 1.2, 1.3, (Math.random() - 0.5) * 1.2); b.add(bub); bubbles.push(bub); }
    const mistMat = new THREE.MeshBasicMaterial({ color: 0x7cff4a, transparent: true, opacity: 0, depthWrite: false });
    const mist = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.8, 40, 1, true), mistMat); mist.position.set(0, 0.9, 0); b.add(mist);
    const mistTop = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mistMat); mistTop.rotation.x = -Math.PI / 2; mistTop.position.set(0, 1.8, 0); b.add(mistTop);
    b.crate(-7, 0.5, -3, 0.6, 0x6a5a4a); b.barrel(7, 0.6, 3, 0x3a5a3a); b.reskin(b.ball(2, 0.6, 2), PM.glowBall(0.4, 0x7cff4a, true));
    const M = { phase: 0, r: 0, inside: new Map<number, number>() };
    const CYCLE = 16, BOIL = 10, SPREAD = 12.5, FADE = 15;
    return {
      movers: [mist, mistTop],
      id: 'crypt', name: 'The Crypt', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(30, 5.2).filter((p) => pools.every((r) => rectDist(p, r) > 1.2) && p.length() > 2.2).slice(0, 15),
      edgeDist: (p) => Math.min(...pools.map((r) => rectDist(p, r)), M.phase > BOIL - 0.5 && M.phase < FADE ? Math.hypot(p.x, p.z) - Math.max(M.r, 3) - 1 : 99),
      outMsg: (v, by) => (by ? `${by} dunked ${v} in the slime!` : `${v} fell in the slime!`),
      riseSpot: () => sarc[Math.floor(Math.random() * sarc.length)].clone(),
      netState: () => [M.phase],
      applyNetState: (a) => { M.phase = a[0] ?? 0; },
      update(dt, t, fighters, fx) {
        bubbles.forEach((bub, i) => { bub.position.y = 1.25 + ((t * 0.6 + i * 0.17) % 1) * 0.5; });
        // The mist grows out of the cauldron, hangs about, then fades (everyone draws it from the phase).
        const before = M.phase;
        if (fighters.length) M.phase = (M.phase + dt) % CYCLE;
        M.r = M.phase < BOIL ? 0 : M.phase < SPREAD ? 6 * (M.phase - BOIL) / (SPREAD - BOIL) : M.phase < FADE ? 6 : 0;
        mistMat.opacity = M.phase < BOIL ? 0 : M.phase < FADE ? 0.32 : 0;
        mist.scale.set(Math.max(0.01, M.r), 1, Math.max(0.01, M.r)); mistTop.scale.set(Math.max(0.01, M.r), Math.max(0.01, M.r), 1);
        if (!fighters.length) return;
        if (before < BOIL - 1.5 && M.phase >= BOIL - 1.5) { fx.announce('🧪 The cauldron is boiling over!'); fx.sound('horn'); }
        // Stay in the mist for more than a second and you're one of the Grave team.
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (M.r > 0.5 && Math.hypot(p.x, p.z) < M.r && p.y < 2.2) {
            const tin = (M.inside.get(f.id) ?? 0) + dt; M.inside.set(f.id, tin);
            if (tin > 1.1) { M.inside.delete(f.id); fx.feed(`🧪 ${f.name} breathed in the cauldron's mist!`); fx.toGrave(f); }
          } else M.inside.delete(f.id);
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 8, 2, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- Capture the Flag maps (only used in Capture the Flag; user request) ----------------

// Spawn spots for one side of a CTF map: `pts` are [x, y, z] with x for the Red (left) side; Blue gets them mirrored.
function ctfSpawns(pts: [number, number, number][]) {
  const out: THREE.Vector3[] = [];
  for (const side of [-1, 1]) for (const [x, y, z] of pts) out.push(new THREE.Vector3(side * Math.abs(x), y, z));
  return out;
}
// A team-colored banner on a pole (looks), and a team-colored marker for a CTF map's base area.
function teamBanner(b: Builder, x: number, y: number, z: number, color: number) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), toyMaterial(0x6b4a2a)); pole.position.set(x, y + 1.6, z); b.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), toyMaterial(color, { side: THREE.DoubleSide })); cloth.position.set(x, y + 2.2, z + 0.02); b.add(cloth);
}

// Island Hop: two home islands in the sea, joined by stepping stones and a middle island.
const ctfIslands: ArenaDef = {
  id: 'ctf_islands', name: 'Island Hop', ctfOnly: true, hazard: 'Capture the Flag: two home islands joined by stepping stones over the sea (fall in and you\'re out)',
  sky: [0x4fb8ff, 0xf2fbff, 0xbfe8ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const sand = toyMaterial(0xf2d48a, { roughness: 0.95, clearcoat: 0 }), rock = toyMaterial(0x9a8f86, { roughness: 0.9, clearcoat: 0 }), grass = toyMaterial(0x6cc04a, { roughness: 0.9, clearcoat: 0 });
    const islands: { x: number; z: number; r: number }[] = [{ x: -12, z: 0, r: 5.5 }, { x: 12, z: 0, r: 5.5 }, { x: 0, z: 0, r: 3.3 }];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) islands.push({ x: sx * 5.2, z: sz * 3.9, r: 1.6 }); // stepping stones
    for (const sx of [-1, 1]) islands.push({ x: sx * 7.6, z: 0, r: 1.2 }); // a smaller middle stone each side
    islands.forEach((is, i) => {
      const big = is.r > 3;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(is.r, is.r * 1.15, 1.2, 36), big ? sand : rock); top.position.set(is.x, -0.6, is.z); top.receiveShadow = true; top.castShadow = true; b.add(top);
      if (big) { const g = new THREE.Mesh(new THREE.CylinderGeometry(is.r * 0.75, is.r * 0.75, 0.06, 32), grass); g.position.set(is.x, 0.02, is.z); b.add(g); }
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.6, is.r).setTranslation(is.x, -0.6, is.z).setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground));
      void i;
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), toyMaterial(0x2f8fd0, { roughness: 0.15, clearcoat: 1 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; b.add(sea);
    // Palm trees (solid trunks) on the home islands and the middle one, and a treasure chest.
    for (const [x, z] of [[-14, 3], [14, -3], [-13.5, -3.2], [13.5, 3.2], [0.8, 1.2]]) {
      const trunk = b.cylinder(x, 1.6, z, 0.22, 3.2, toyMaterial(0x9a6a3a), 10); trunk.rotation.z = 0.08;
      for (let k = 0; k < 5; k++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 6), toyMaterial(0x3f9a45)); leaf.scale.set(1.6, 0.25, 0.6); leaf.position.set(x + Math.cos(k * 1.26) * 0.9, 3.3, z + Math.sin(k * 1.26) * 0.9); leaf.rotation.y = -k * 1.26; b.add(leaf); }
    }
    b.crate(-0.8, 0.5, -1.2, 0.8, 0xa8743c); b.ball(1.5, 0.6, -1, 0xff5d73);
    teamBanner(b, -16.2, 0, 0, teamTint[0]); teamBanner(b, 16.2, 0, 0, teamTint[1]);
    return {
      bases: [new THREE.Vector3(-12.6, 0, 0), new THREE.Vector3(12.6, 0, 0)],
      id: 'ctf_islands', name: 'Island Hop', killY: -2.5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[13.5, 0.1, -2.5], [13.5, 0.1, 2.5], [11, 0.1, -3.5], [11, 0.1, 3.5], [10, 0.1, 0], [15, 0.1, 0], [12, 0.1, -1.5]]), new THREE.Vector3(0, 0.1, -1.5)],
      edgeDist: (p) => Math.max(...islands.map((is) => is.r - 0.2 - Math.hypot(p.x - is.x, p.z - is.z))),
      outMsg: (v, by) => (by ? `${by} knocked ${v} into the sea!` : `${v} fell in the sea!`),
      // Rock to rock (user report: bots wouldn't hop the stones, because the straight line to the flag crosses open
      // sea): find which islands are a jump apart, and head for the next one on the shortest hop route.
      waypoint: (from, to) => {
        const on = (p: THREE.Vector3) => { let best = -1, bd = -Infinity; islands.forEach((is, i) => { const d = is.r - Math.hypot(p.x - is.x, p.z - is.z); if (d > bd) { bd = d; best = i; } }); return best; };
        const a = on(from), z = on(to);
        if (a < 0 || z < 0 || a === z) return null;
        const prev = new Array(islands.length).fill(-1), seen = new Set([a]), queue = [a];
        while (queue.length) {
          const i = queue.shift()!;
          if (i === z) break;
          islands.forEach((is, j) => { if (!seen.has(j) && Math.hypot(is.x - islands[i].x, is.z - islands[i].z) - is.r - islands[i].r < 2.0) { seen.add(j); prev[j] = i; queue.push(j); } });
        }
        if (!seen.has(z)) return null;
        let step = z; while (prev[step] !== a && prev[step] >= 0) step = prev[step];
        // Aim a little past the near edge of the next rock, toward its middle.
        const nx = islands[step];
        return new THREE.Vector3(nx.x, 0, nx.z);
      },
      update() {},
      dispose: () => b.dispose(),
    };
  },
};

// High Towers: each flag on top of a tower, up a ramp; an open field in between.
const ctfTowers: ArenaDef = {
  id: 'ctf_towers', name: 'High Towers', ctfOnly: true, hazard: 'Capture the Flag: each flag sits on top of a tower; run up the ramp (or climb) to get it',
  sky: [0x6aa8e8, 0xfff0d8, 0xd8e8f8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 30, D = 16, TH = 2.4, TS = 5.4, RAMP = 4.8;
    const field = patternTexture('#8cc25a', '#80b850', 8, 0.05, 'checker'); field.repeat.set(4, 2);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: field, roughness: 0.9, clearcoat: 0 }), { square: true });
    b.box(0, -6, 0, W - 0.2, 10, D - 0.2, toyMaterial(0x8a6a4a, { roughness: 1, clearcoat: 0 }), { collide: false });
    const stone = toyMaterial(0xc8c0b4, { roughness: 0.85, clearcoat: 0 });
    const bases: THREE.Vector3[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * (W / 2 - TS / 2 - 0.6);
      const tw = b.box(cx, TH / 2, 0, TS, TH, TS, stone, { outline: true }); tw.castShadow = true;
      // Battlements round the top.
      for (const [dx, dz, w, d] of [[0, -TS / 2 + 0.15, TS, 0.3], [0, TS / 2 - 0.15, TS, 0.3], [side * (TS / 2 - 0.15), 0, 0.3, TS]] as const) b.box(cx + dx, TH + 0.35, dz, w, 0.7, d, stone, { outline: true });
      // The ramp up the inside (a tilted slab).
      const len = Math.hypot(RAMP, TH), ang = Math.atan2(TH, RAMP);
      const rx = cx - side * (TS / 2 + RAMP / 2);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(len, 0.3, 2.6), toyMaterial(0xa8743c, { roughness: 0.8, clearcoat: 0 }));
      ramp.position.set(rx, TH / 2 - 0.12, 0); ramp.rotation.z = side * ang; ramp.receiveShadow = true; withOutline(ramp, 0.02); b.add(ramp);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, 0.15, 1.3).setTranslation(rx, TH / 2 - 0.12, 0).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * ang)).setFriction(1).setCollisionGroups(worldGroups()), physics.ground));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.2, 12), toyMaterial(col)); roof.position.set(cx + side * 1.9, TH + 1.5, side * 1.9); b.add(roof);
      teamBanner(b, cx + side * 2.2, TH, -2.1, col);
      bases.push(new THREE.Vector3(cx + side * 0.4, TH, 0));
    }
    // Cover in the field: pillars and crates.
    for (const [x, z] of [[-4, -3], [4, 3], [-4, 3.5], [4, -3.5], [0, 0]]) { const p = b.cylinder(x, 0.9, z, 0.5, 1.8, stone, 14); withOutline(p, 0.02); }
    for (const sx of [-1, 1]) { b.crate(sx * 7, 0.5, 5.5); b.crate(sx * 7, 0.5, -5.5, 0.6); }
    const towerX = W / 2 - TS / 2 - 0.6;
    const onTower = (p: THREE.Vector3) => Math.abs(p.x) > towerX - TS / 2 - 0.2 && Math.abs(p.z) < TS / 2 + 0.2 && p.y > TH - 0.4;
    return {
      bases,
      id: 'ctf_towers', name: 'High Towers', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[towerX - 1, TH + 0.1, -1.5], [towerX - 1, TH + 0.1, 1.5], [towerX - TS / 2 - RAMP - 1.5, 0.1, -3], [towerX - TS / 2 - RAMP - 1.5, 0.1, 3], [towerX, 0.1, -5.5], [towerX, 0.1, 5.5], [6, 0.1, -3.4]]), new THREE.Vector3(0, 0.1, -5)],
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      outMsg: (v, by) => (by ? `${by} threw ${v} off the cliff!` : `${v} fell off the cliff!`),
      // Up a tower by its ramp, not into its wall.
      waypoint: (from, to) => {
        if (!onTower(to) || onTower(from)) return null;
        const side = to.x < 0 ? -1 : 1, foot = new THREE.Vector3(side * (towerX - TS / 2 - RAMP - 0.6), 0, 0);
        const onRamp = Math.abs(from.z) < 1.1 && side * from.x > side * foot.x - 0.5;
        return onRamp ? null : foot;
      },
      update() {},
      dispose: () => b.dispose(),
    };
  },
};

// Sky Bridges: two platforms in the sky joined by three bridges; gusts of wind sweep across.
const ctfSky: ArenaDef = {
  id: 'ctf_skybridge', name: 'Sky Bridges', ctfOnly: true, hazard: 'Capture the Flag: two sky platforms joined by three bridges, and gusts of wind try to blow you off',
  sky: [0x7fb0ff, 0xffffff, 0xd8e8ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const metal = toyMaterial(0xdfe5ec, { metalness: 0.4, roughness: 0.4 }), stripe = toyMaterial(0xffd23f);
    const parts: Rect[] = [
      { x: -12, z: 0, w: 7, d: 10 }, { x: 12, z: 0, w: 7, d: 10 }, // home platforms
      { x: 0, z: -4.2, w: 17.4, d: 2.4 }, { x: 0, z: 4.2, w: 17.4, d: 2.4 }, // the two long bridges
      { x: 0, z: 0, w: 5.2, d: 5.2 }, { x: -6, z: 0, w: 7, d: 1.8 }, { x: 6, z: 0, w: 7, d: 1.8 }, // the middle platform and its narrow walkways
    ];
    parts.forEach((r, i) => {
      const m = b.box(r.x, -0.3, r.z, r.w, 0.6, r.d, i < 2 || i === 4 ? metal : toyMaterial(0x9aa3ad, { metalness: 0.5, roughness: 0.35 }), { outline: true }); m.receiveShadow = true;
      if (i >= 2 && i !== 4) for (const sz of [-1, 1]) b.box(r.x, 0.02, r.z + sz * (r.d / 2 - 0.08), r.w, 0.04, 0.12, stripe, { collide: false });
    });
    // Clouds below.
    const cloud = toyMaterial(0xffffff, { roughness: 0.9, clearcoat: 0 });
    for (let i = 0; i < 30; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(2.5 + Math.random() * 3, 12, 8), cloud); c.scale.y = 0.5; c.position.set((Math.random() - 0.5) * 70, -12 - Math.random() * 5, (Math.random() - 0.5) * 40 - 6); b.add(c); }
    // Wind socks on the home platforms show which way the gust blows.
    const socks = [-1, 1].map((side) => { const g = new THREE.Group(); g.position.set(side * 14.6, 0, -4); b.add(g); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), toyMaterial(0x30343c)); pole.position.y = 1.5; g.add(pole); const sock = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.4, 10, 1, true), toyMaterial(0xff8a1f, { side: THREE.DoubleSide })); sock.rotation.z = Math.PI / 2; sock.position.set(0.7, 2.8, 0); g.add(sock); return g; });
    teamBanner(b, -15, 0, 3.5, teamTint[0]); teamBanner(b, 15, 0, 3.5, teamTint[1]);
    b.crate(-11, 0.5, -3.5); b.crate(11, 0.5, 3.5, 0.6); b.ball(0, 0.6, 1.5, 0x4dabf7);
    const wind = { timer: 10, t: 0, dir: 1 };
    return {
      bases: [new THREE.Vector3(-12.8, 0, 0), new THREE.Vector3(12.8, 0, 0)],
      movers: socks,
      id: 'ctf_skybridge', name: 'Sky Bridges', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[13.5, 0.1, -3], [13.5, 0.1, 3], [10.5, 0.1, -3.5], [10.5, 0.1, 3.5], [11, 0.1, 0], [14.5, 0.1, 0], [9.5, 0.1, -1.5]]), new THREE.Vector3(0, 0.1, 1.5)],
      edgeDist: (p) => rectEdgeDist(p, parts),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off into the sky!` : `${v} fell off into the sky!`),
      // Three routes across (user report: bots all took the middle one): each bot has its own lane (by its id), gets on
      // it at its own platform's edge, walks it to the far side, then heads where it's going.
      waypoint: (from, to, who) => {
        const sideFrom = from.x < -8.6 ? -1 : from.x > 8.6 ? 1 : 0, sideTo = to.x < 0 ? -1 : 1;
        if (sideFrom === sideTo) return null;
        const lanes = [-4.2, 0, 4.2];
        if (sideFrom === 0) {
          // Already out on a route: keep to whichever we're on, to the far end.
          const lz = lanes.reduce((a, c) => (Math.abs(from.z - c) < Math.abs(from.z - a) ? c : a));
          return Math.abs(from.x) > 2.4 || lz !== 0 ? new THREE.Vector3(sideTo * 9.4, 0, lz) : new THREE.Vector3(sideTo * 9.4, 0, 0);
        }
        const lz = lanes[((who ?? 0) % 3 + 3) % 3];
        return Math.abs(from.z - lz) > 0.5 ? new THREE.Vector3(sideFrom * 9.2, 0, lz) : new THREE.Vector3(sideTo * 9.4, 0, lz);
      },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: the socks are movers
        wind.timer -= dt;
        if (wind.timer <= 0 && wind.t <= 0) { wind.t = 2.5; wind.dir = Math.random() < 0.5 ? -1 : 1; wind.timer = 11; fx.announce(`💨 Wind gust from the ${wind.dir > 0 ? 'back' : 'front'}!`); }
        for (const s of socks) s.rotation.y = wind.t > 0 ? (wind.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.sin(t) * 0.3;
        if (wind.t > 0) {
          wind.t -= dt;
          pushZone(fighters, b.props, () => 1, () => new THREE.Vector3(0, 0, wind.dir * 7), dt);
        }
        recycleProps(b.props, -8, () => new THREE.Vector3(0, 2, 0));
      },
      dispose: () => b.dispose(),
    };
  },
};

// Factory Floor: an indoor factory; a conveyor down the middle carries anyone on it into a pit at the front.
const ctfFactory: ArenaDef = {
  id: 'ctf_factory', name: 'Factory Floor', ctfOnly: true, hazard: 'Capture the Flag indoors: a conveyor belt down the middle carries anyone on it into the pit at the front',
  sky: [0x3a3a48, 0x8a8a9a, 0x4a4a58],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 16, BELT = 3.4;
    const PIT: Rect = { x: 0, z: D / 2 - 1.4, w: BELT + 0.4, d: 2.8 };
    floorWithHoles(b, W, D, [PIT], patternTexture('#8a929c', '#7d858f', 8, 0.03, 'tiles'));
    room(b, W, D, toyMaterial(0x6a7280, { roughness: 0.6 }), toyMaterial(0xffd23f));
    // The belt (it looks like it's moving) with hazard stripes along its edges.
    const beltTex = patternTexture('#2b2b33', '#3a3a44', 10, 0.02, 'planks'); beltTex.repeat.set(1, 4);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(BELT, D - 2.8), toyMaterial(0xffffff, { map: beltTex, roughness: 0.6 })); belt.rotation.x = -Math.PI / 2; belt.position.set(0, 0.02, -1.4); b.add(belt);
    const stripes = canvasTex(128, 16, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#1a1426' : '#ffd23f'; g.fillRect(i * 16, 0, 16, 16); } });
    stripes.wrapS = THREE.RepeatWrapping; stripes.repeat.set(6, 1);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(D - 2.8, 0.25), toyMaterial(0xffffff, { map: stripes })); e.rotation.set(-Math.PI / 2, 0, Math.PI / 2); e.position.set(sx * (BELT / 2 + 0.12), 0.03, -1.4); b.add(e); }
    const pitGlow = new THREE.Mesh(new THREE.PlaneGeometry(PIT.w, PIT.d), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); pitGlow.rotation.x = -Math.PI / 2; pitGlow.position.set(PIT.x, -3, PIT.z); b.add(pitGlow);
    // Machines and stacks of boxes for cover, and loading docks (raised) where the flags are.
    const steel = toyMaterial(0x9aa3ad, { metalness: 0.5, roughness: 0.4 });
    for (const sx of [-1, 1]) {
      b.box(sx * 6.5, 0.8, -4.5, 2.2, 1.6, 1.6, steel, { outline: true });
      b.box(sx * 6.5, 0.8, 4.2, 1.6, 1.6, 2.2, steel, { outline: true });
      b.box(sx * (W / 2 - 2.5), 0.3, 0, 4, 0.6, 6, toyMaterial(sx < 0 ? 0xb83a3a : 0x3a5ab8, { roughness: 0.6 }), { outline: true });
      b.box(sx * (W / 2 - 5), 0.15, 0, 1, 0.3, 3, toyMaterial(0x6a7280), { outline: true }); // a step up onto the dock
      b.crate(sx * 3.5, 0.5, -6); b.crate(sx * 3.5, 0.5, 6, 0.7); b.barrel(sx * 9, 0.6, -6, 0xff9f43);
    }
    const BELT_SPEED = 2.6; // m/s: what you're really carried at (the pattern moves the same speed)
    // The belt is a real moving surface (a kinematic body with a speed, put back in place every step), like Rush Hour's
    // trucks: fighters standing on it ride along at its speed (walking adds to it), things on it are carried by friction.
    // (It used to push with a force, which fought the fighters' own braking and only carried them ~1 m/s.)
    const beltRb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased().setTranslation(0, 0, -1.4));
    beltRb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(beltRb);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(BELT / 2, 0.05, (D - 2.8) / 2).setTranslation(0, -0.03, 0).setFriction(1.2).setCollisionGroups(worldGroups()), beltRb);
    beltRb.setLinvel({ x: 0, y: 0, z: BELT_SPEED }, true);
    return {
      bases: [new THREE.Vector3(-(W / 2 - 2.5), 0.6, 0), new THREE.Vector3(W / 2 - 2.5, 0.6, 0)],
      id: 'ctf_factory', name: 'Factory Floor', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: [...ctfSpawns([[W / 2 - 2, 0.7, -2], [W / 2 - 2, 0.7, 2], [W / 2 - 3.6, 0.7, 0], [10, 0.1, -5.5], [10, 0.1, 5.5], [8.5, 0.1, 0], [5, 0.1, -2]]), new THREE.Vector3(0, 0.1, -6)],
      // The pit, and the belt itself counts a little (bots cross it quickly rather than stand on it).
      edgeDist: (p) => Math.min(rectDist(p, PIT), Math.abs(p.x) < BELT / 2 ? 1.2 + (PIT.z - PIT.d / 2 - p.z) * 0.15 : 99),
      outMsg: (v, by) => (by ? `${by} fed ${v} to the factory!` : `${v} rode the belt into the pit!`),
      update(dt, t, fighters) {
        // The pattern moves toward the pit at the belt's own speed (it used to run backwards: user report).
        beltTex.offset.y = ((t * BELT_SPEED) / ((D - 2.8) / 4)) % 1;
        if (!fighters.length) return;
        // The belt is moving ground: keep it in place (it has a speed, so it carries whatever's on it).
        beltRb.setTranslation({ x: 0, y: 0, z: -1.4 }, true); beltRb.setLinvel({ x: 0, y: 0, z: BELT_SPEED }, true);
        recycleProps(b.props, -4, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 6, 2, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// Temple Ruins: an old temple floor with holes into the abyss, pillars for cover, and raised altars for the flags.
const ctfTemple: ArenaDef = {
  id: 'ctf_temple', name: 'Temple Ruins', ctfOnly: true, hazard: 'Capture the Flag in an old temple: holes in the floor drop into the abyss, and the flags sit on raised altars',
  sky: [0xd89a5a, 0xffe8c0, 0xe8c090],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 16, AH = 0.9;
    const holes: Rect[] = [{ x: 0, z: -4.6, w: 2.6, d: 3 }, { x: 0, z: 4.6, w: 2.6, d: 3 }, { x: -5.6, z: 0, w: 2.2, d: 2.4 }, { x: 5.6, z: 0, w: 2.2, d: 2.4 }];
    floorWithHoles(b, W, D, holes, patternTexture('#c8b48a', '#b8a47a', 8, 0.06, 'tiles'));
    b.box(0, -8, 0, W - 0.2, 14, D - 0.2, toyMaterial(0x8a7454, { roughness: 1, clearcoat: 0 }), { collide: false });
    const stone = toyMaterial(0xd8c8a4, { roughness: 0.9, clearcoat: 0 }), moss = toyMaterial(0x6a8a4a, { roughness: 1, clearcoat: 0 });
    // Pillars (some broken short), fallen columns to hide behind.
    for (const [x, z, h] of [[-8.5, -5.5, 3.2], [-8.5, 5.5, 1.4], [8.5, -5.5, 1.2], [8.5, 5.5, 3.2], [-3, -6.5, 2.4], [3, 6.5, 2.4], [-2.6, 1.6, 1.0], [2.6, -1.6, 1.0]] as const) {
      const p = b.cylinder(x, h / 2, z, 0.55, h, stone, 14); withOutline(p, 0.02);
      if (h < 1.5) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.55, 0.12, 14), moss); cap.position.set(x, h + 0.05, z); b.add(cap); }
    }
    b.box(-3.2, 0.4, 0, 3, 0.8, 0.8, stone, { rotY: 0.4, outline: true }); b.box(3.2, 0.4, 0, 3, 0.8, 0.8, stone, { rotY: 0.4, outline: true });
    // The altars: a raised square with steps on the inner side, a statue behind each.
    const bases: THREE.Vector3[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * (W / 2 - 3);
      b.box(cx, AH / 2, 0, 4.4, AH, 5.4, stone, { outline: true });
      for (let k = 0; k < 2; k++) b.box(cx - side * (2.2 + 0.3 + k * 0.6), AH * (2 - k) / 3 / 2, 0, 0.6, AH * (2 - k) / 3, 3.2, stone, { outline: true });
      const statue = b.box(side * (W / 2 - 0.6), AH + 1.5, 0, 0.9, 3, 1.4, toyMaterial(col, { roughness: 0.6 }), { outline: true }); statue.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), toyMaterial(col)); head.position.set(side * (W / 2 - 0.6), AH + 3.4, 0); b.add(head);
      bases.push(new THREE.Vector3(cx + side * 0.3, AH, 0));
    }
    b.ball(0, 0.6, -1.8, 0xffd23f); b.crate(-10, 0.5, -6, 0.7, 0xa8743c); b.crate(10, 0.5, 6, 0.7, 0xa8743c);
    const altarX = W / 2 - 3;
    const onAltar = (p: THREE.Vector3) => Math.abs(p.x) > altarX - 2.4 && Math.abs(p.z) < 2.9 && p.y > AH - 0.3;
    return {
      bases,
      id: 'ctf_temple', name: 'Temple Ruins', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[altarX - 0.5, AH + 0.1, -1.6], [altarX - 0.5, AH + 0.1, 1.6], [9.5, 0.1, -3.5], [9.5, 0.1, 3.5], [10.5, 0.1, -6.5], [10.5, 0.1, 6.5], [7.5, 0.1, -2]]), new THREE.Vector3(0, 0.1, 1.8)],
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), ...holes.map((h) => rectDist(p, h))),
      outMsg: (v, by) => (by ? `${by} sent ${v} into the abyss!` : `${v} fell into the abyss!`),
      // Up onto an altar by its steps.
      waypoint: (from, to) => {
        if (!onAltar(to) || onAltar(from)) return null;
        const side = to.x < 0 ? -1 : 1;
        if (Math.abs(from.z) < 1.3 && side * from.x > altarX - 4.4) return null;
        return new THREE.Vector3(side * (altarX - 4.2), 0, 0);
      },
      update() {},
      dispose: () => b.dispose(),
    };
  },
};

// Snow Fort: two snow forts (walls with an entrance facing the middle); each fort's catapult lobs snowballs at
// anyone from the other team near its flag (user request: a snow fort map).
const ctfSnow: ArenaDef = {
  id: 'ctf_snow', name: 'Snow Fort', ctfOnly: true, hazard: 'Capture the Flag in the snow: two snow forts, and each fort\'s catapult lobs snowballs at raiders (a ring shows where)',
  sky: [0x9ec8f0, 0xf4f8ff, 0xe0ecf8],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 16, WALL_H = 1.0;
    const snowTex = patternTexture('#f6f9ff', '#e8eef8', 8, 0.05, 'checker'); snowTex.repeat.set(4, 2);
    const snowMat = toyMaterial(0xffffff, { map: snowTex, roughness: 0.95, clearcoat: 0 });
    b.box(0, -0.5, 0, W, 1, D, snowMat, { square: true });
    b.box(0, -6, 0, W - 0.2, 10, D - 0.2, toyMaterial(0xbfd0e0, { roughness: 1, clearcoat: 0 }), { collide: false });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3, 36), toyMaterial(0xbfe6ff, { roughness: 0.05, clearcoat: 1 })); pond.rotation.x = -Math.PI / 2; pond.position.y = 0.02; b.add(pond);
    // The forts: snow-block walls round three sides with a gap facing the middle.
    const wallMat = toyMaterial(0xf2f6ff, { roughness: 0.9, clearcoat: 0 });
    const FX = W / 2 - 3.2, FW = 5.2, FD = 7.2, GAP = 3.0; // fort center x, size, entrance width
    const bases: THREE.Vector3[] = [];
    const catapults: { side: number; pos: THREE.Vector3; arm: THREE.Group }[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * FX;
      b.box(cx + side * (FW / 2), WALL_H / 2, 0, 0.7, WALL_H, FD, wallMat, { outline: true }); // back wall
      for (const sz of [-1, 1]) {
        b.box(cx, WALL_H / 2, sz * (FD / 2), FW + 0.7, WALL_H, 0.7, wallMat, { outline: true }); // side walls
        const seg = (FD - GAP) / 2;
        b.box(cx - side * (FW / 2), WALL_H / 2, sz * (GAP / 2 + seg / 2), 0.7, WALL_H, seg, wallMat, { outline: true }); // front, with the gap
      }
      // Snow bricks on top of the walls (looks), a flag-colored ribbon, and a snowman guard.
      for (let i = 0; i < 6; i++) { const brick = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.3, 0.7, 2, 0.08), wallMat); brick.position.set(cx + side * (FW / 2), WALL_H + 0.15, -FD / 2 + 0.6 + i * ((FD - 1.2) / 5)); b.add(brick); }
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, FD), toyMaterial(col)); ribbon.position.set(cx + side * (FW / 2), WALL_H - 0.2, 0); b.add(ribbon);
      // The catapult at the back of the fort.
      const pos = new THREE.Vector3(cx + side * 1.4, 0, side * 2.2);
      const base = b.box(pos.x, 0.25, pos.z, 1.2, 0.5, 1.0, toyMaterial(0x8a5a34), { outline: true }); base.castShadow = true;
      const arm = new THREE.Group(); arm.position.set(pos.x, 0.6, pos.z); b.add(arm);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), toyMaterial(0x6b4a2a)); bar.position.y = 0.8; arm.add(bar);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), toyMaterial(0x6b4a2a, { side: THREE.DoubleSide })); cup.rotation.x = Math.PI; cup.position.y = 1.6; arm.add(cup);
      catapults.push({ side, pos, arm });
      bases.push(new THREE.Vector3(cx - side * 0.3, 0, 0));
    }
    // Snowmen around the field (solid: something to hide behind), and snowballs to throw.
    const coal = toyMaterial(0x1a1426), carrot = toyMaterial(0xff8a1f);
    for (const [x, z] of [[-5, -4.6], [5, 4.6], [-5, 4.8], [5, -4.8], [0, -6.2], [0, 6.2]]) {
      const lo = b.cylinder(x, 0.45, z, 0.55, 0.9, wallMat, 16);
      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), wallMat); mid.position.set(x, 1.15, z); b.add(mid);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), wallMat); head.position.set(x, 1.7, z); b.add(head);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 8), carrot); nose.rotation.x = Math.PI / 2; nose.position.set(x, 1.7, z + 0.38); b.add(nose);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), coal); e.position.set(x + sx * 0.1, 1.78, z + 0.27); b.add(e); }
      void lo;
    }
    for (const [x, z] of [[-2, 1.5], [2, -1.5], [-8, 6], [8, -6]]) b.reskin(b.sphere(x, 0.5, z, 0.42, wallMat, 0.8, 0.1), PM.rock(0.42, 0xf4f8ff, Math.round(x * 3 + z)));
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 20; const tree = new THREE.Mesh(new THREE.ConeGeometry(1.8, 5.5, 10), toyMaterial(0x2f6b45, { clearcoat: 0 })); tree.position.set(Math.cos(a) * r, -1, Math.sin(a) * r * 0.6 - 10); b.add(tree); const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.8, 10), wallMat); cap.position.set(tree.position.x, tree.position.y + 2.2, tree.position.z); b.add(cap); }
    // Flying snowballs: one per catapult, with a ring where it'll land.
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x4dabf7, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const shots = catapults.map((c) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), wallMat); ball.castShadow = true; ball.position.set(0, -100, 0); b.add(ball);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.6, 32), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(0, -100, 0); b.add(ring);
      return { c, ball, ring, t: -1, from: new THREE.Vector3(), to: new THREE.Vector3(), timer: 4 + c.side };
    });
    const inFort = (p: THREE.Vector3) => Math.abs(p.x) > FX - FW / 2 - 0.2 && Math.abs(p.z) < FD / 2;
    return {
      bases,
      movers: [...shots.flatMap((s) => [s.ball, s.ring]), ...catapults.map((c) => c.arm)],
      id: 'ctf_snow', name: 'Snow Fort', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[FX + 0.3, 0.1, -1.8], [FX + 0.3, 0.1, 1.8], [FX - 1.4, 0.1, -1.2], [FX - 1.4, 0.1, 1.2], [FX - 4, 0.1, -5.5], [FX - 4, 0.1, 5.5], [FX - 5.2, 0.1, 0]]), new THREE.Vector3(0, 0.1, -3.8)],
      edgeDist: (p) => {
        let d = rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]);
        for (const s of shots) if (s.t >= 0) d = Math.min(d, Math.hypot(p.x - s.to.x, p.z - s.to.z) - 2);
        return d;
      },
      outMsg: (v, by) => (by ? `${by} knocked ${v} off the snowy cliff!` : `${v} slid off the snowy cliff!`),
      // Into a fort through its entrance, not into its walls.
      waypoint: (from, to) => {
        if (!inFort(to) || inFort(from)) return null;
        const side = to.x < 0 ? -1 : 1, door = new THREE.Vector3(side * (FX - FW / 2 - 1.6), 0, 0);
        return Math.abs(from.z) < GAP / 2 - 0.4 && side * from.x > side * door.x - 0.3 ? null : door;
      },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return; // online players: snowballs, rings and catapult arms are movers
        for (const s of shots) {
          if (s.t < 0) {
            s.timer -= dt;
            s.c.arm.rotation.z = 0;
            if (s.timer > 0) continue;
            // Aim at someone from the other team near this fort's flag; else somewhere in the middle.
            const team = s.c.side < 0 ? 0 : 1, home = bases[team];
            const raiders = fighters.filter((f) => f.alive && !f.removed && f.team !== team && Math.hypot(f.pos().x - home.x, f.pos().z - home.z) < 10);
            const target = raiders.length ? raiders[Math.floor(Math.random() * raiders.length)].pos() : new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 10);
            s.from.copy(s.c.pos).setY(2.2); s.to.set(target.x, 0, target.z); s.t = 0; s.timer = raiders.length ? 3.2 : 6;
            s.ring.position.set(s.to.x, 0.04, s.to.z); fx.sound('whoosh');
          } else {
            s.t += dt / 1.5;
            s.c.arm.rotation.z = -s.c.side * Math.min(1, s.t * 4) * 1.2;
            const k = Math.min(1, s.t);
            s.ball.position.lerpVectors(s.from, s.to, k); s.ball.position.y = s.from.y * (1 - k) + 0.55 + Math.sin(k * Math.PI) * 6;
            if (k >= 1) {
              for (const f of fighters) {
                if (!f.alive || f.removed) continue;
                const p = f.pos(), d = Math.hypot(p.x - s.to.x, p.z - s.to.z);
                if (d < 1.7 && p.y < 2.5) { if (!f.isKO()) f.knockOut(1.5); f.applyImpulseAll(new THREE.Vector3(((p.x - s.to.x) / (d || 1)) * 4, 3, ((p.z - s.to.z) / (d || 1)) * 4)); fx.feed(`❄️ ${f.name} got hit by a giant snowball!`); }
              }
              fx.burst(s.to.clone().setY(0.5), 0xffffff, 20); fx.sound('crush');
              s.t = -1; s.ball.position.y = -100; s.ring.position.y = -100;
            }
          }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() - 0.5) * 6, 2, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// Pirate Cove: two docked pirate ships with gangplanks down to a sandbar; the tide floods the sandbar now and then.
const ctfPirates: ArenaDef = {
  id: 'ctf_pirates', name: 'Pirate Cove', ctfOnly: true, hazard: 'Capture the Flag between two pirate ships: when the tide comes in the sandbar sinks, so get up on a rock or a ship',
  sky: [0x4fb0f0, 0xfff4dc, 0xcfe8ff],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const DECK_Y = 1.0, SX = 11.5, SL = 8, SW = 4.8; // ship center x, deck length (x) and width
    const wood = toyMaterial(0xa8743c, { roughness: 0.8, clearcoat: 0 }), dark = toyMaterial(0x6b4a2a, { roughness: 0.8, clearcoat: 0 });
    // A real ocean you can swim in for a few seconds (user report: you died the moment you hit the water).
    const WATER_Y = -0.5, ocean = makeOcean(b, WATER_Y);
    const bases: THREE.Vector3[] = [];
    const decks: Rect[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * SX;
      b.box(cx, DECK_Y - 0.25, 0, SL, 0.5, SW, wood, { outline: true });
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(SW * 0.55, SW * 0.55, SL + 0.4, 20, 1, false, Math.PI, Math.PI), toyMaterial(0x7a3a24, { side: THREE.DoubleSide })); hull.rotation.z = Math.PI / 2; hull.position.set(cx, DECK_Y - 0.5, 0); b.add(hull);
      // Rails round the back and sides (a gap in the inner side for the gangplank).
      b.box(cx + side * (SL / 2 - 0.15), DECK_Y + 0.3, 0, 0.3, 0.6, SW, dark, { outline: true });
      for (const sz of [-1, 1]) {
        b.box(cx, DECK_Y + 0.3, sz * (SW / 2 - 0.15), SL, 0.6, 0.3, dark, { outline: true });
        b.box(cx - side * (SL / 2 - 0.15), DECK_Y + 0.3, sz * (SW / 2 - 0.45), 0.3, 0.6, 0.9, dark, { outline: true }); // (leaves a 3 m gap for the gangplank)
      }
      // Mast and a sail in the team color.
      const mast = b.cylinder(cx + side * 1.5, DECK_Y + 3, 0, 0.18, 6, dark, 10);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), toyMaterial(col, { side: THREE.DoubleSide })); sail.position.set(cx + side * 1.5, DECK_Y + 4, 0.2); sail.rotation.y = Math.PI / 2; b.add(sail);
      void mast;
      // The gangplank down to the sandbar.
      const x0 = cx - side * (SL / 2), x1 = side * 5, len = Math.hypot(x0 - x1, DECK_Y), ang = Math.atan2(DECK_Y, Math.abs(x0 - x1));
      const PW = 2.6; // gangplank width (2 m was so narrow that bots kept backing away from its edges: user report)
      const plank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, PW), wood); plank.position.set((x0 + x1) / 2, DECK_Y / 2 - 0.08, 0); plank.rotation.z = -side * ang; withOutline(plank, 0.02); b.add(plank);
      b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, 0.1, PW / 2).setTranslation((x0 + x1) / 2, DECK_Y / 2 - 0.08, 0).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * ang)).setFriction(1).setCollisionGroups(worldGroups()), physics.ground));
      decks.push({ x: cx, z: 0, w: SL, d: SW }, { x: (x0 + x1) / 2, z: 0, w: Math.abs(x0 - x1) + 0.4, d: PW });
      b.barrel(cx + side * 2.6, DECK_Y + 0.5, 1.2, 0x6b4a2a);
      bases.push(new THREE.Vector3(cx + side * 0.6, DECK_Y, 0));
    }
    // The sandbar in the middle (it sinks at high tide) and two rocks that stay dry.
    const BAR: Rect = { x: 0, z: 0, w: 10.4, d: 7 };
    const barMesh = new THREE.Mesh(new RoundedBoxGeometry(BAR.w, 1, BAR.d, 3, 0.3), toyMaterial(0xf2d48a, { roughness: 0.95, clearcoat: 0 })); barMesh.position.set(0, -0.5, 0); barMesh.receiveShadow = true;
    const barRb = b.kinematic(barMesh, RAPIER.ColliderDesc.cuboid(BAR.w / 2, 0.5, BAR.d / 2));
    const rocks = [{ x: 0, z: -5.2, r: 1.5 }, { x: 0, z: 5.2, r: 1.5 }];
    for (const r of rocks) { const m = b.cylinder(r.x, 0.2, r.z, r.r, 1.4, toyMaterial(0x8a8a92, { roughness: 0.9, clearcoat: 0 }), 12); withOutline(m, 0.03); }
    b.reskin(b.block(-1.5, 0.4, 1.5, 1.2, 0.8, 0.8, toyMaterial(0x9a6a3a), 3), PM.treasureChest(1.2, 0.8, 0.8));
    b.ball(1.5, 0.6, -1.5, 0xff5d73);
    teamBanner(b, -15.2, DECK_Y, -1.6, teamTint[0]); teamBanner(b, 15.2, DECK_Y, 1.6, teamTint[1]);
    const tide = { phase: 0, y: 0 };
    const CYCLE = 22, WARN = 14, FLOOD = 16.5, EBB = 21;
    const onDeck = (p: THREE.Vector3) => Math.abs(p.x) > SX - SL / 2 - 0.2 && Math.abs(p.z) < SW / 2 && p.y > DECK_Y - 0.3;
    return {
      bases,
      movers: [barMesh],
      id: 'ctf_pirates', name: 'Pirate Cove', killY: WATER_Y - 3, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[SX + 1, DECK_Y + 0.1, -1.4], [SX + 1, DECK_Y + 0.1, 1.4], [SX - 1.5, DECK_Y + 0.1, -1.4], [SX - 1.5, DECK_Y + 0.1, 1.4], [SX + 2.8, DECK_Y + 0.1, -0.6], [3.5, 0.1, -2.4], [3.5, 0.1, 2.4]]), new THREE.Vector3(0, 1.0, 5.2)],
      edgeDist: (p) => {
        const flooding = tide.phase > WARN && tide.phase < EBB - 0.5; // only once the warning's gone (bots used to stay off it far too long)
        return Math.max(rectEdgeDist(p, decks), flooding ? -9 : rectEdgeDist(p, [BAR]), ...rocks.map((r) => r.r - 0.2 - Math.hypot(p.x - r.x, p.z - r.z)));
      },
      outMsg: (v, by) => (by ? `${by} made ${v} walk the plank!` : `${v} got swept out to sea and drowned!`),
      // Up onto a ship by its gangplank.
      waypoint: (from, to) => {
        if (!onDeck(to) || onDeck(from)) return null;
        const side = to.x < 0 ? -1 : 1;
        if (Math.abs(from.z) < 1.0 && side * from.x > 3.8) return null;
        return new THREE.Vector3(side * 4.4, 0, 0);
      },
      netState: () => [tide.phase],
      applyNetState: (a) => { tide.phase = a[0] ?? 0; },
      update(dt, t, fighters, fx) {
        ocean.update(dt, t, fighters, b.props, fx);
        if (!fighters.length) return; // online players: the sandbar is a mover
        const before = tide.phase;
        tide.phase = (tide.phase + dt) % CYCLE;
        if (before < WARN && tide.phase >= WARN) { fx.announce('🌊 The tide is coming in: get off the sandbar!'); fx.sound('horn'); }
        const want = tide.phase >= FLOOD && tide.phase < EBB ? -4.2 : 0; // sinks below where drowning swimmers are counted out
        tide.y += THREE.MathUtils.clamp(want - tide.y, -dt * 2.2, dt * 2);
        barMesh.position.y = -0.5 + tide.y; barRb.setNextKinematicTranslation({ x: 0, y: barMesh.position.y, z: 0 });
        recycleProps(b.props, -4, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * SX, DECK_Y + 1.5, 0));
      },
      dispose: () => b.dispose(),
    };
  },
};

// Moon Crater: low gravity, a giant crater in the middle; jump pads launch you across it (or go round by the rims).
const ctfMoon: ArenaDef = {
  id: 'ctf_moon', name: 'Moon Crater', ctfOnly: true, gravity: -7, hazard: 'Capture the Flag on the moon: low gravity, a giant crater in the middle, and jump pads that launch you across it',
  sky: [0x05030f, 0x1a1a3a, 0x0a0a20],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    // Round all over (user request): a round slab of moon with a round crater through the middle; walk all the way
    // round the crater, or take a jump pad straight across.
    const R = 14.5, RC = 5.6, SEG = 48; // moon radius, crater radius, collider pieces
    const moonTex = patternTexture('#b8b8c0', '#a8a8b2', 10, 0.06, 'checker'); moonTex.repeat.set(3, 3);
    const top = new THREE.Mesh(new THREE.RingGeometry(RC, R, 96, 4), toyMaterial(0xffffff, { map: moonTex, roughness: 1, clearcoat: 0, side: THREE.DoubleSide }));
    top.rotation.x = -Math.PI / 2; top.receiveShadow = true; b.add(top);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 2.5, 6, 96, 1, true), toyMaterial(0x8a8a94, { roughness: 1, clearcoat: 0 })); outer.position.y = -3; b.add(outer);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RC, RC * 0.85, 7, 64, 1, true), toyMaterial(0x6a6a74, { roughness: 1, clearcoat: 0, side: THREE.BackSide })); wall.position.y = -3.5; b.add(wall);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(RC + 0.15, 0.25, 8, 64), toyMaterial(0x9a9aa4, { roughness: 1, clearcoat: 0 })); lip.rotation.x = Math.PI / 2; lip.position.y = 0.02; b.add(lip);
    const pit = new THREE.Mesh(new THREE.CircleGeometry(RC * 0.85, 48), new THREE.MeshBasicMaterial({ color: 0x14121e })); pit.rotation.x = -Math.PI / 2; pit.position.y = -7; b.add(pit);
    // The ground: a ring of wedge-shaped pieces (a round slab with a round hole).
    for (let i = 0; i < SEG; i++) {
      const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2, pts: number[] = [];
      for (const ang of [a0, a1]) for (const rr of [RC, R]) for (const y of [-1, 0]) pts.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (desc) b.colliders.push(physics.world.createCollider(desc.setFriction(0.9).setCollisionGroups(worldGroups()), physics.ground));
    }
    for (let i = 0; i < 160; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.5; st.position.set(Math.cos(a) * Math.cos(e) * 70, Math.sin(e) * 70 - 5, Math.sin(a) * Math.cos(e) * 70); b.add(st); }
    const earth = new THREE.Mesh(new THREE.SphereGeometry(6, 28, 20), toyMaterial(0x4dabf7, { roughness: 0.6 })); earth.position.set(-25, 18, -45); b.add(earth);
    // Little craters dotted about (looks).
    for (const [x, z, r] of [[-9, 7, 1.2], [8.5, -7.5, 1.0], [-11.5, -4, 0.8], [12, 3.5, 0.9]] as const) { const c = new THREE.Mesh(new THREE.RingGeometry(r * 0.6, r, 24), toyMaterial(0x8a8a94, { roughness: 1, clearcoat: 0, side: THREE.DoubleSide })); c.rotation.x = -Math.PI / 2; c.position.set(x, 0.015, z); b.add(c); }
    // Domes over each base (half spheres, looks only).
    const BX = 10.8;
    const bases: THREE.Vector3[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toyMaterial(col, { transparent: true, opacity: 0.18, roughness: 0.1, clearcoat: 1, depthWrite: false })); dome.position.set(side * BX, 0, 0); b.add(dome);
      teamBanner(b, side * (BX + 2.2), 0, -2.6, col);
      bases.push(new THREE.Vector3(side * BX, 0, 0));
    }
    // Jump pads at the crater's edge: they launch you across to the pad opposite.
    const padMat = new THREE.MeshBasicMaterial({ color: 0x40e0ff });
    const pads = [-1, 1].flatMap((side) => [-2.4, 2.4].map((z) => {
      const x = side * Math.sqrt((RC + 1.6) ** 2 - z * z);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.12, 24), padMat); m.position.set(x, 0.06, z); b.add(m);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 24), toyMaterial(0xffd23f, { emissive: 0xffaa00, emissiveIntensity: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.13, z); b.add(ring);
      return { side, pos: new THREE.Vector3(x, 0, z) };
    }));
    for (const [x, z] of [[-9.5, -6.5], [9.5, 6.5], [-7, 9.5], [7, -9.5]]) { const r = b.cylinder(x, 0.5, z, 0.9, 1, toyMaterial(0x9a9aa4, { roughness: 1, clearcoat: 0 }), 9); withOutline(r, 0.03); }
    b.crate(-10, 0.5, 3.2); b.crate(10, 0.5, -3.2, 0.6);
    const cd = new Map<number, number>();
    const FLIGHT = 2.0, G = 7; // a big, high arc (about 3.5 m up)
    // How close the straight line from a to c passes to the crater's middle.
    const lineGap = (a: THREE.Vector3, c: THREE.Vector3) => {
      const ab = new THREE.Vector2(c.x - a.x, c.z - a.z), ao = new THREE.Vector2(-a.x, -a.z);
      const k = THREE.MathUtils.clamp(ao.dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
      return Math.hypot(a.x + ab.x * k, a.z + ab.y * k);
    };
    return {
      bases,
      id: 'ctf_moon', name: 'Moon Crater', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[12, 0.1, -1.6], [12, 0.1, 1.6], [10, 0.1, -2.8], [10, 0.1, 2.8], [9, 0.1, -6.8], [9, 0.1, 6.8], [8.6, 0.1, 0]]), new THREE.Vector3(0, 0.1, 9.5)],
      edgeDist: (p) => { const r = Math.hypot(p.x, p.z); return Math.min(R - r, r - RC); },
      outMsg: (v, by) => (by ? `${by} knocked ${v} into the crater!` : `${v} fell into the crater!`),
      // Across the crater: walk onto one of our jump pads (it does the rest); if the way round is clear, just walk.
      waypoint: (from, to) => {
        if (lineGap(from, to) > RC + 0.8) return null;
        const sideFrom = from.x < 0 ? -1 : 1;
        if (Math.sign(to.x) === sideFrom) {
          // Same side but the crater's in the way: go round its edge.
          const a = Math.atan2(from.z, from.x) + (from.z >= 0 ? 0.6 : -0.6);
          return new THREE.Vector3(Math.cos(a) * (RC + 2.2), 0, Math.sin(a) * (RC + 2.2));
        }
        const pad = pads.filter((pd) => pd.side === sideFrom).sort((a, c) => a.pos.distanceTo(from) - c.pos.distanceTo(from))[0];
        return pad.pos.clone();
      },
      update(dt, t, fighters, fx) {
        if (!fighters.length) return;
        for (const pd of pads) {
          for (const f of fighters) {
            if (!f.alive || f.removed || (cd.get(f.id) ?? 0) > t) continue;
            const p = f.pos();
            if (Math.hypot(p.x - pd.pos.x, p.z - pd.pos.z) > 1.0 || p.y > 1.6) continue;
            // Launch toward the pad straight across, on a curve that lands a little past it (on the far side).
            const to = new THREE.Vector3(-pd.pos.x - pd.side * 3.6, 0, pd.pos.z), d = to.clone().sub(p); // well past the far pad
            const v = new THREE.Vector3(d.x / FLIGHT, (0.6 - p.y + 0.5 * G * FLIGHT * FLIGHT) / FLIGHT, d.z / FLIGHT);
            f.launch(v, FLIGHT); // nothing slows you down on the way (it used to fall short: user reports)
            cd.set(f.id, t + FLIGHT + 0.4);
            fx.sound('whoosh'); fx.burst(pd.pos.clone().setY(0.3), 0x40e0ff, 10);
          }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 10, 2, (Math.random() - 0.5) * 4));
      },
      dispose: () => b.dispose(),
    };
  },
};

// Candy Kingdom: a chocolate river that drags you toward a chocolate waterfall, bouncy gumdrops, and cake bases.
const ctfCandy: ArenaDef = {
  id: 'ctf_candy', name: 'Candy Kingdom', ctfOnly: true, hazard: 'Capture the Flag in candy land: the chocolate river drags you toward its waterfall (cross on the cookie bridge), and gumdrops bounce you',
  sky: [0xff9ad5, 0xfff0fa, 0xffd0ec],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 16, RIVER = 3.2, BRIDGE_Z = -3.2, CAKE_H = 0.7;
    const frost = patternTexture('#ffd6ec', '#ffc8e4', 8, 0.03, 'checker');
    floorWithHoles(b, W, D, [], frost);
    b.box(0, -6, 0, W - 0.2, 10, D - 0.2, toyMaterial(0xc98a5a, { roughness: 0.8, clearcoat: 0 }), { collide: false });
    // The chocolate river (shallow: you wade, slowly, and it carries you toward the waterfall at the front).
    const choco = new THREE.Mesh(new THREE.PlaneGeometry(RIVER, D), toyMaterial(0x5a2e14, { roughness: 0.25, clearcoat: 1 })); choco.rotation.x = -Math.PI / 2; choco.position.set(0, 0.03, 0); b.add(choco);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(RIVER, 8), toyMaterial(0x5a2e14, { roughness: 0.3, clearcoat: 1, side: THREE.DoubleSide })); fall.position.set(0, -4, D / 2 + 0.05); b.add(fall);
    // The cookie bridge across it.
    const cookie = new THREE.Mesh(new RoundedBoxGeometry(RIVER + 1.2, 0.3, 2.4, 2, 0.12), toyMaterial(0xd9a25a, { roughness: 0.8 })); cookie.position.set(0, 0.15, BRIDGE_Z); b.add(cookie);
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid((RIVER + 1.2) / 2, 0.15, 1.2).setTranslation(0, 0.15, BRIDGE_Z).setCollisionGroups(worldGroups()), physics.ground));
    // Cakes for the bases (raised, with a step), candy canes and lollipops for cover, gumdrops that bounce you.
    const bases: THREE.Vector3[] = [];
    for (const [side, col] of [[-1, teamTint[0]], [1, teamTint[1]]] as const) {
      const cx = side * (W / 2 - 3.2);
      const cake = b.cylinder(cx, CAKE_H / 2, 0, 2.8, CAKE_H, toyMaterial(0xfff4e8, { roughness: 0.6 }), 32); withOutline(cake, 0.03);
      const icing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.12, 8, 40), toyMaterial(col)); icing.rotation.x = Math.PI / 2; icing.position.set(cx, CAKE_H, 0); b.add(icing);
      b.box(cx - side * 3.1, CAKE_H / 4, 0, 0.7, CAKE_H / 2, 2.2, toyMaterial(0xffd6ec), { outline: true }); // a step up
      for (let i = 0; i < 6; i++) { const ch = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), toyMaterial(0xd61f2e, { clearcoat: 1 })); const a = (i / 6) * Math.PI * 2; ch.position.set(cx + Math.cos(a) * 2.3, CAKE_H + 0.18, Math.sin(a) * 2.3); b.add(ch); }
      teamBanner(b, cx + side * 2.0, CAKE_H, -1.6, col);
      bases.push(new THREE.Vector3(cx, CAKE_H, 0));
    }
    const caneTex = canvasTex(32, 128, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e8323c'; g.fillRect(0, i * 16, 32, 16); } });
    for (const [x, z] of [[-6.5, -5], [6.5, 5], [-6.5, 5.5], [6.5, -5.5]]) { const c = b.cylinder(x, 1.2, z, 0.25, 2.4, toyMaterial(0xffffff, { map: caneTex }), 12); c.rotation.y = 0.5; }
    for (const [x, z, c] of [[-4, 1.5, 0x7cd67c], [4, -1.5, 0xffd23f]] as const) { const stick = b.cylinder(x, 0.8, z, 0.08, 1.6, toyMaterial(0xffffff), 8); void stick; const pop = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.18, 24), toyMaterial(c, { clearcoat: 1 })); pop.rotation.x = Math.PI / 2; pop.position.set(x, 1.9, z); b.add(pop); }
    const gumCols = [0xff5d73, 0x7cd67c, 0x4dabf7, 0xffd23f];
    const gums = [[-8.5, 3.5], [8.5, -3.5], [-3.2, 5.8], [3.2, -5.8]].map(([x, z], i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toyMaterial(gumCols[i], { roughness: 0.3, clearcoat: 0.8, transparent: true, opacity: 0.9 })); m.scale.y = 0.7; m.position.set(x, 0, z); b.add(m);
      return { x, z };
    });
    b.reskin(b.sphere(-2, 0.6, -6, 0.5, toyMaterial(0xff9ad5), 1), PM.gumball(0.5, 0xff9ad5)); b.reskin(b.sphere(2, 0.6, 6, 0.5, toyMaterial(0x9fd8ff), 1), PM.gumball(0.5, 0x9fd8ff));
    const inRiver = (p: THREE.Vector3) => Math.abs(p.x) < RIVER / 2 && !(Math.abs(p.z - BRIDGE_Z) < 1.2 && p.y > 0.2);
    const onCake = (p: THREE.Vector3) => Math.abs(p.x) > W / 2 - 6 && Math.hypot(Math.abs(p.x) - (W / 2 - 3.2), p.z) < 2.8 && p.y > CAKE_H - 0.3;
    const bounceCd = new Map<number, number>();
    return {
      bases,
      id: 'ctf_candy', name: 'Candy Kingdom', killY: -4, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: [...ctfSpawns([[W / 2 - 3.2, CAKE_H + 0.1, -1.4], [W / 2 - 3.2, CAKE_H + 0.1, 1.4], [W / 2 - 2, CAKE_H + 0.1, 0], [9, 0.1, -3], [9, 0.1, 3], [8, 0.1, -6.5], [6, 0.1, 0]]), new THREE.Vector3(-3, 0.1, -1.5)],
      // The river counts as a soft edge (bots use the bridge), the waterfall end of it as a real one.
      edgeDist: (p) => Math.min(rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]), inRiver(p) ? 0.9 - Math.max(0, p.z - 4) * 0.4 : 99),
      outMsg: (v, by) => (by ? `${by} sent ${v} over the chocolate waterfall!` : `${v} went over the chocolate waterfall!`),
      waypoint: (from, to) => {
        // Over the river by the cookie bridge; up onto a cake by its step.
        const sideFrom = from.x < -RIVER / 2 - 0.4 ? -1 : from.x > RIVER / 2 + 0.4 ? 1 : 0, sideTo = to.x < 0 ? -1 : 1;
        if (sideFrom !== sideTo) {
          if (sideFrom === 0) return new THREE.Vector3(sideTo * (RIVER / 2 + 1.4), 0, BRIDGE_Z);
          return Math.abs(from.z - BRIDGE_Z) < 0.8 && Math.abs(from.x) < RIVER / 2 + 1.6 ? new THREE.Vector3(sideTo * (RIVER / 2 + 1.4), 0, BRIDGE_Z) : new THREE.Vector3(sideFrom * (RIVER / 2 + 1.0), 0, BRIDGE_Z);
        }
        if (onCake(to) && !onCake(from)) { const stepX = sideTo * (W / 2 - 3.2 - 3.6); return Math.abs(from.z) < 0.9 && sideTo * from.x > sideTo * stepX - 0.4 ? null : new THREE.Vector3(stepX, 0, 0); }
        return null;
      },
      update(dt, t, fighters, fx) {
        (choco.material as THREE.MeshPhysicalMaterial).color.setHSL(0.06, 0.6, 0.2 + Math.sin(t * 2) * 0.01);
        if (!fighters.length) return;
        // Wading: thick chocolate slows you and carries you toward the waterfall (and over it near the end).
        pushZone(fighters, b.props, (p) => (inRiver(p) && p.y < 1.4 && p.y > -1 ? 1 : 0), (p, v) => new THREE.Vector3(-v.x * 2.5, 0, 3.2 - v.z * 1.5), dt);
        for (const f of fighters) if (f.alive && !f.removed && inRiver(f.pos()) && f.pos().z > D / 2 - 0.3) f.applyImpulseAll(new THREE.Vector3(0, -2, 2));
        // Gumdrops bounce anyone who steps on them.
        for (const f of fighters) {
          if (!f.alive || f.removed || (bounceCd.get(f.id) ?? 0) > t) continue;
          const p = f.pos();
          if (gums.some((g) => Math.hypot(p.x - g.x, p.z - g.z) < 1.1) && p.y < 1.9) { bounceCd.set(f.id, t + 0.8); f.applyImpulseAll(new THREE.Vector3(0, 9 - f.vel().y, 0)); fx.sound('whoosh'); }
        }
        recycleProps(b.props, -5, () => new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 7, 2, (Math.random() - 0.5) * 6));
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- Hover Pads (our own floating-platform map, user request) ----------------

const hover: ArenaDef = {
  id: 'hover', name: 'Hover Pads', hazard: 'Thruster pads hovering high over a neon city: they tip toward the weight, and a pad that loses power drops out of the sky',
  sky: [0x1a1240, 0xff7ac8, 0x2a1a5a],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    // The city far below: towers with lit windows, and the street grid glowing at the bottom.
    const winTex = canvasTex(64, 128, (g) => {
      g.fillStyle = '#1b1830'; g.fillRect(0, 0, 64, 128);
      for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) { g.fillStyle = Math.random() < 0.45 ? ['#ffd96a', '#7ae8ff', '#ff8ad8'][(x + y) % 3] : '#2a2645'; g.fillRect(x, y, 6, 6); }
    });
    const towerMat = new THREE.MeshBasicMaterial({ map: winTex });
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 55, w = 3 + Math.random() * 5, h = 10 + Math.random() * 30;
      const tw = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat); tw.position.set(Math.cos(a) * d, -55 + h / 2, Math.sin(a) * d - 6); b.add(tw);
    }
    const street = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ color: 0x120c28 })); street.rotation.x = -Math.PI / 2; street.position.y = -55; b.add(street);
    // Blinking lights on a few rooftops.
    const blinks: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b })); m.position.set((Math.random() - 0.5) * 70, -30 + Math.random() * 10, (Math.random() - 0.5) * 60 - 8); b.add(m); blinks.push(m); }

    // The pads: a big one in the middle and four round it, gaps of about 0.7–1.5 m (jumpable) as they drift.
    const deckTex = canvasTex(256, 256, (g) => {
      g.fillStyle = '#4a5064'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#3a3f52'; g.lineWidth = 3;
      for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
      g.strokeStyle = '#ffd23f'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffd23f'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 128);
    });
    const layout: [number, number, number][] = [[0, 0, 3.6], ...[0, 1, 2, 3].map((k) => { const a = Math.PI / 4 + (k * Math.PI) / 2; return [Math.cos(a) * 7.6, Math.sin(a) * 7.6, 2.9] as [number, number, number]; })];
    const metal = toyMaterial(0x6a7088, { metalness: 0.5, roughness: 0.35 });
    const pads = layout.map(([x, z, r], i) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); b.add(g);
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.4, 48), [metal, toyMaterial(0xffffff, { map: deckTex, roughness: 0.5 }), metal]);
      deck.position.y = -0.2; deck.castShadow = true; deck.receiveShadow = true; withOutline(deck, 0.04); g.add(deck);
      const rimMat = new THREE.MeshBasicMaterial({ color: 0x3dff9a });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 48), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = -0.2; g.add(rim);
      // Thrusters underneath, with flickering glow.
      const flameMat = new THREE.MeshBasicMaterial({ color: 0x7ae8ff, transparent: true, opacity: 0.7, depthWrite: false });
      const flames: THREE.Mesh[] = [];
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2, px = Math.cos(a) * r * 0.55, pz = Math.sin(a) * r * 0.55;
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.7, 16), toyMaterial(0x30343c, { metalness: 0.6, roughness: 0.3 })); pod.position.set(px, -0.7, pz); g.add(pod);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 14, 1, true), flameMat); fl.rotation.x = Math.PI; fl.position.set(px, -1.85, pz); g.add(fl); flames.push(fl);
      }
      const rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, z));
      rb.userData = { kind: 'world' } satisfies BodyTag; b.bodies.push(rb);
      physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.2, r).setTranslation(0, -0.2, 0).setFriction(1).setCollisionGroups(worldGroups()), rb);
      return { i, x0: x, z0: z, r, g, rb, rimMat, flameMat, flames, pos: new THREE.Vector3(x, 0, z), ax: 0, az: 0, vax: 0, vaz: 0, y: 0, vy: 0,
        state: 'up' as 'up' | 'warn' | 'drop' | 'down' | 'rise', timer: 0 };
    });
    b.crate(-1.2, 0.5, 1, 0.6); b.ball(1.4, 0.6, -0.8, 0x7ae8ff); b.barrel(pads[2].x0, 0.6, pads[2].z0, 0xff5d73);
    const fail = { timer: 14 };
    const onPad = (p: THREE.Vector3, pd: (typeof pads)[number]) => Math.hypot(p.x - pd.pos.x, p.z - pd.pos.z) < pd.r + 0.1 && p.y > pd.pos.y - 0.6 && p.y < pd.pos.y + 2.2;
    const placeAt = (pd: (typeof pads)[number], t: number) => {
      // Outer pads drift in and out a little and bob; the middle one just bobs.
      const out = pd.i === 0 ? 0 : Math.sin(t * 0.5 + pd.i * 1.7) * 0.4, len = Math.hypot(pd.x0, pd.z0) || 1;
      pd.pos.set(pd.x0 + (pd.x0 / len) * out, pd.y + Math.sin(t * 1.1 + pd.i) * 0.12, pd.z0 + (pd.z0 / len) * out);
    };
    const stateNum = { up: 0, warn: 1, drop: 2, down: 2, rise: 3 } as const;
    const paint = (pd: (typeof pads)[number], s: number, t: number) => {
      const flick = s === 1 && Math.sin(t * 30) > 0;
      pd.rimMat.color.setHex(s === 0 ? 0x3dff9a : s === 1 ? (flick ? 0xff2a2a : 0x401010) : s === 3 ? 0xffd23f : 0x401010);
      pd.flameMat.opacity = s === 2 ? 0 : s === 1 ? (flick ? 0.8 : 0.1) : 0.55 + Math.sin(t * 40 + pd.i) * 0.15;
      for (const f of pd.flames) f.scale.y = s === 1 ? 0.5 + Math.random() * 0.6 : 0.9 + Math.sin(t * 25 + pd.i) * 0.1;
    };
    const spawns: THREE.Vector3[] = [];
    pads.forEach((pd) => { const n = pd.i === 0 ? 5 : 2; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + 0.4, d = pd.i === 0 && k === 4 ? 0 : pd.r * 0.5; spawns.push(new THREE.Vector3(pd.x0 + Math.cos(a) * d, 0.1, pd.z0 + Math.sin(a) * d)); } });
    let netStates = pads.map(() => 0);
    return {
      movers: pads.map((pd) => pd.g),
      id: 'hover', name: 'Hover Pads', killY: -10, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: spawns.slice(0, 15),
      edgeDist: (p) => Math.max(...pads.map((pd) => (pd.state === 'up' ? 0 : pd.state === 'rise' ? -1.5 : -99) + pd.r - Math.hypot(p.x - pd.pos.x, p.z - pd.pos.z))),
      outMsg: (v, by) => (by ? `${by} knocked ${v} off into the city!` : `${v} fell into the city!`),
      netState: () => pads.map((pd) => stateNum[pd.state]),
      applyNetState: (a) => { netStates = pads.map((_, i) => a[i] ?? 0); },
      update(dt, t, fighters, fx) {
        blinks.forEach((m, i) => { m.visible = Math.sin(t * 2 + i) > 0.3; });
        if (!fighters.length) { pads.forEach((pd) => paint(pd, netStates[pd.i], t)); return; } // online players: the pads are movers
        const alive = fighters.filter((f) => f.alive && !f.removed);
        // Every 14 s (down to 8 s) a pad loses power: it sputters and flashes red, then drops out of the sky and comes
        // back up a few seconds later. At least three pads always stay up.
        fail.timer -= dt;
        if (fail.timer <= 0) {
          const up = pads.filter((pd) => pd.state === 'up');
          if (up.length >= 4) {
            const busy = up.filter((pd) => alive.some((f) => onPad(f.pos(), pd)));
            const pool = busy.length && Math.random() < 0.75 ? busy : up;
            const pd = pool[Math.floor(Math.random() * pool.length)];
            pd.state = 'warn'; pd.timer = 2.2;
            fx.announce(`⚡ A hover pad is losing power!`); fx.sound('beep');
          }
          fail.timer = Math.max(8, 14 - fx.roundTime() * 0.05);
        }
        for (const pd of pads) {
          pd.timer -= dt;
          if (pd.state === 'warn' && pd.timer <= 0) { pd.state = 'drop'; pd.timer = 2.5; pd.vy = 0; fx.sound('whoosh'); }
          else if (pd.state === 'drop') { pd.vy -= 16 * dt; pd.y += pd.vy * dt; if (pd.timer <= 0) { pd.state = 'down'; pd.timer = 4; pd.y = -60; } }
          else if (pd.state === 'down' && pd.timer <= 0) { pd.state = 'rise'; pd.timer = 3.5; pd.y = -14; }
          else if (pd.state === 'rise') { pd.y += (0 - pd.y) * Math.min(1, dt * 1.6); if (pd.timer <= 0) { pd.state = 'up'; pd.y = 0; } }
          // Tip toward the weight on it (fighters by how far off-middle they stand), springing back level.
          let wx = 0, wz = 0;
          if (pd.state !== 'down') {
            for (const f of alive) { const p = f.pos(); if (onPad(p, pd)) { wx += (p.x - pd.pos.x) / pd.r; wz += (p.z - pd.pos.z) / pd.r; } }
            for (const pr of b.props) { const q = pr.rb.translation(), qp = new THREE.Vector3(q.x, q.y, q.z); if (onPad(qp, pd)) { wx += ((q.x - pd.pos.x) / pd.r) * 0.3; wz += ((q.z - pd.pos.z) / pd.r) * 0.3; } }
          }
          const MAX = 0.32, k = pd.i === 0 ? 0.11 : 0.15;
          const tz = THREE.MathUtils.clamp(-wx * k, -MAX, MAX), tx = THREE.MathUtils.clamp(wz * k, -MAX, MAX);
          const shake = pd.state === 'warn' ? 0.04 * Math.sin(t * 50) : 0;
          pd.vax += ((tx - pd.ax) * 6 - pd.vax * 3) * dt; pd.vaz += ((tz - pd.az) * 6 - pd.vaz * 3) * dt;
          pd.ax += pd.vax * dt; pd.az += pd.vaz * dt;
          placeAt(pd, t);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pd.ax + shake, 0, pd.az - shake));
          pd.g.position.copy(pd.pos); pd.g.quaternion.copy(q);
          pd.rb.setNextKinematicTranslation(pd.pos); pd.rb.setNextKinematicRotation(q);
          paint(pd, stateNum[pd.state], t);
        }
        // Props that fall come back down onto a pad that's up.
        recycleProps(b.props, -12, () => { const pd = pads.find((x) => x.state === 'up') ?? pads[0]; return new THREE.Vector3(pd.pos.x, 3, pd.pos.z); });
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- Wind Tunnel (user request: a room with a giant floor fan that makes you float, and small fans up
// top that suck you in; our own room and look) ----------------

const tunnel: ArenaDef = {
  id: 'tunnel', name: 'Wind Tunnel', hazard: 'Every now and then the giant floor fan turns on and everyone floats: hold on to something, because the vents in the ceiling suck you in',
  sky: [0x20242e, 0x4a5262, 0x2a303c],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 20, D = 14, H = 10, FAN_R = 5.5, VENT_Y = 7.6, VENT_R = 1.2;
    // Floor, tall walls (the front one low, with an invisible tall collider so the camera sees in) and an invisible lid.
    const floorTex = patternTexture('#5a6070', '#525868', 10, 0.02, 'tiles'); floorTex.repeat.set(2, 1.4);
    b.box(0, -0.25, 0, W, 0.5, D, toyMaterial(0xffffff, { map: floorTex, roughness: 0.6 }));
    const wallMat = toyMaterial(0x8a93a6, { roughness: 0.7 }), trim = toyMaterial(0xffc93c);
    b.box(0, H / 2, -D / 2 - 0.25, W + 1, H, 0.5, wallMat);
    b.box(-W / 2 - 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
    b.box(W / 2 + 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
    b.box(0, 0.45, D / 2 + 0.25, W + 1, 0.9, 0.5, trim, { outline: true });
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 + 0.5, H / 2, 0.25).setTranslation(0, H / 2, D / 2 + 0.25).setCollisionGroups(worldGroups()), physics.ground));
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 + 0.5, 0.25, D / 2 + 0.5).setTranslation(0, H + 0.25, 0).setCollisionGroups(worldGroups()), physics.ground));
    // Hazard stripes along the walls, and grab rails to hold on to (back and side walls, and four poles).
    const stripe = canvasTex(256, 32, (g) => { g.fillStyle = '#ffc93c'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#222'; for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); } });
    stripe.repeat.set(6, 1);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.5), new THREE.MeshBasicMaterial({ map: stripe })); st.position.set(0, 3.2, -D / 2 + 0.01); b.add(st);
    const railMat = toyMaterial(0xff8a1f, { metalness: 0.4, roughness: 0.3 });
    for (const y of [1.3, 3.8]) {
      b.box(0, y, -D / 2 + 0.25, W - 1, 0.14, 0.14, railMat, { outline: true });
      for (const sx of [-1, 1]) b.box(sx * (W / 2 - 0.25), y, 0, 0.14, 0.14, D - 1, railMat, { outline: true });
    }
    for (const [x, z] of [[-7.5, -4], [7.5, -4], [-7.5, 4], [7.5, 4]]) b.cylinder(x, 2, z, 0.14, 4, railMat, 12);
    // The giant fan, right out in the open in the floor (no grate: user request). Stopped, you can walk across it;
    // spinning, it's deadly.
    const pit = new THREE.Mesh(new THREE.CircleGeometry(FAN_R, 48), new THREE.MeshBasicMaterial({ color: 0x0c0e14 })); pit.rotation.x = -Math.PI / 2; pit.position.y = 0.01; b.add(pit);
    const blades = new THREE.Group(); blades.position.y = 0.025; b.add(blades);
    const bladeMat = toyMaterial(0xb8c0cc, { metalness: 0.7, roughness: 0.3 });
    for (let i = 0; i < 6; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(FAN_R * 0.9, 0.04, 1.2), bladeMat); withOutline(bl, 0.02); bl.position.x = FAN_R * 0.45; const arm = new THREE.Group(); arm.rotation.y = (i / 6) * Math.PI * 2; arm.add(bl); bl.rotation.x = 0.35; blades.add(arm); }
    const hubMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 24), toyMaterial(0x30343c)); hubMesh.position.y = 0.03; b.add(hubMesh);
    const fanRim = new THREE.Mesh(new THREE.TorusGeometry(FAN_R, 0.12, 8, 64), toyMaterial(0xffc93c)); fanRim.rotation.x = Math.PI / 2; fanRim.position.y = 0.05; b.add(fanRim);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x7ae8ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(FAN_R, FAN_R, H, 40, 1, true), glowMat); column.position.y = H / 2; b.add(column);
    // The killer vents, high up on the walls (user request: on the walls, not the ceiling): three on the back wall, one
    // on each side wall, each a housing with spinning blades facing into the room (n = which way it faces).
    const vents = ([[-6, -D / 2 + 0.3, 0, 1], [0, -D / 2 + 0.3, 0, 1], [6, -D / 2 + 0.3, 0, 1], [-W / 2 + 0.3, 0, 1, 0], [W / 2 - 0.3, 0, -1, 0]] as const).map(([x, z, nx, nz]) => {
      const n = new THREE.Vector3(nx, 0, nz);
      const g = new THREE.Group(); g.position.set(x, VENT_Y, z); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), n); b.add(g);
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(VENT_R + 0.25, VENT_R + 0.25, 0.6, 28, 1, true), toyMaterial(0x30343c, { side: THREE.DoubleSide, metalness: 0.5 })); g.add(housing);
      const back = new THREE.Mesh(new THREE.CircleGeometry(VENT_R + 0.25, 28), new THREE.MeshBasicMaterial({ color: 0x08090c })); back.rotation.x = Math.PI / 2; back.position.y = 0.3; g.add(back);
      const spin = new THREE.Group(); g.add(spin);
      for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(VENT_R * 0.95, 0.03, 0.35), toyMaterial(0xff3b3b, { metalness: 0.5 })); bl.position.x = VENT_R * 0.48; bl.rotation.x = 0.4; const arm = new THREE.Group(); arm.rotation.y = (i / 4) * Math.PI * 2; arm.add(bl); spin.add(arm); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(VENT_R + 0.25, 0.08, 8, 28), new THREE.MeshBasicMaterial({ color: 0x401010 })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.3; g.add(ring);
      return { x, z, n, c: new THREE.Vector3(x, VENT_Y, z), spin, ring };
    });
    // Is a point in a vent's mouth (within its radius, and right up against it)?
    const inVent = (q: { x: number; y: number; z: number }, v: (typeof vents)[number], extra: number) => {
      const d = new THREE.Vector3(q.x, q.y, q.z).sub(v.c), along = d.dot(v.n);
      return along < 0.9 && along > -0.6 && d.addScaledVector(v.n, -along).length() < VENT_R + extra;
    };
    // Ceiling girders (looks only).
    for (const z of [-3, 0, 3]) { const gd = new THREE.Mesh(new THREE.BoxGeometry(W, 0.35, 0.35), toyMaterial(0x4a5060)); gd.position.set(0, H - 0.1, z); b.add(gd); }
    const warnLamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0x401010 })); warnLamp.position.set(-3, 4.6, -D / 2 + 0.3); b.add(warnLamp);
    b.crate(-8.5, 0.5, 1, 0.6); b.crate(4, 0.5, -5.2); b.ball(8.5, 0.6, -1.5, 0x4dabf7); b.barrel(-4.5, 0.6, -5, 0xff8a1f); // off the fan
    // The cycle: 11 s off, 2.5 s spinning up (warning), 6 s on (everyone floats, the vents pull), then it winds down.
    const CYCLE = 20, WARN = 11, ON = 13.5, OFF = 19.5;
    let phase = 0;
    const isOn = () => phase >= ON && phase < OFF;
    let bladeSpin = 0, ventSpin = 0;
    const killed = new Set<number>();
    const looks = (t: number) => {
      const warn = phase >= WARN && phase < ON, on = isOn();
      const target = on ? 28 : warn ? 10 : 0; // stopped when it's off
      bladeSpin += (target - bladeSpin) * 0.05; blades.rotation.y += bladeSpin * 0.016;
      ventSpin += ((on ? 30 : warn ? 8 : 0) - ventSpin) * 0.05;
      for (const v of vents) { v.spin.rotation.y -= ventSpin * 0.016; (v.ring.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xff2a2a : warn && Math.sin(t * 20) > 0 ? 0xff2a2a : 0x401010); }
      glowMat.opacity = on ? 0.08 + Math.sin(t * 9) * 0.03 : warn ? 0.03 : 0;
      (warnLamp.material as THREE.MeshBasicMaterial).color.setHex(warn || on ? (Math.sin(t * 14) > 0 ? 0xff3b3b : 0x401010) : 0x401010);
    };
    return {
      id: 'tunnel', name: 'Wind Tunnel', killY: -5, center: new THREE.Vector3(0, 0, 0), props: b.props,
      spawns: ringSpawns(15, 6.3), // round the fan, not on it
      // Indoors: nowhere to fall. The danger is the vents while the fan's on, so bots keep out from under them.
      edgeDist: (p) => {
        if (phase < WARN || phase >= OFF) return 9;
        if (Math.hypot(p.x, p.z) < FAN_R + 1 && p.y < 1.5) return Math.hypot(p.x, p.z) - FAN_R - 1; // get off the fan
        return Math.min(9, ...vents.map((v) => Math.hypot(p.x - v.x, p.z - v.z) - 2.6));
      },
      outMsg: (v, by, how) => how === 'fan' ? (by ? `${by} threw ${v} into the big fan!` : `${v} got chopped up by the big fan!`) : by ? `${by} fed ${v} to the vent!` : `${v} got sucked into a vent!`,
      netState: () => [phase],
      applyNetState: (a) => { phase = a[0] ?? 0; },
      update(dt, t, fighters, fx) {
        looks(t);
        if (!fighters.length) return; // online players: the cycle comes from netState
        const before = phase;
        phase = (phase + dt) % CYCLE;
        if (before < WARN && phase >= WARN) { fx.announce('🌀 The big fan is spinning up: get off it and hold on to something!'); fx.sound('horn'); }
        // The floor fan kills anyone touching it while it spins (user request): from the warning until it stops.
        if (phase >= WARN && phase < OFF) {
          for (const f of fighters) {
            if (!f.alive || f.removed || killed.has(f.id)) continue;
            const touching = f.parts.some((pt) => { const q = pt.rb.translation(); return q.y < 0.7 && Math.hypot(q.x, q.z) < FAN_R - 0.15; });
            if (!touching) continue;
            killed.add(f.id);
            const q = f.pos();
            fx.burst(new THREE.Vector3(q.x, 0.3, q.z), 0xff3b3b, 18); fx.sound('crush');
            fx.eliminate(f, 'fan');
          }
          for (const pr of b.props) {
            const q = pr.rb.translation();
            if (q.y < 0.9 && Math.hypot(q.x, q.z) < FAN_R - 0.15) {
              fx.burst(new THREE.Vector3(q.x, 0.3, q.z), 0xc98a4b, 10);
              pr.rb.setTranslation({ x: (Math.random() < 0.5 ? -1 : 1) * 8, y: 1, z: (Math.random() - 0.5) * 8 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
            }
          }
        }
        if (!isOn()) { killed.clear(); return; }
        const ramp = Math.min(1, (phase - ON) / 0.8);
        // Everyone (and everything) floats up toward the ceiling: a bit more than gravity, rising gently.
        pushZone(fighters, b.props, (p) => (Math.abs(p.x) < W / 2 + 1 && Math.abs(p.z) < D / 2 + 1 ? ramp : 0),
          (p, v) => {
            const up = 20 + (2.6 - v.y) * 3;
            // Up high, the wall vents suck you toward the nearest one (harder the closer you are).
            const near = vents.reduce((a, c) => (p.distanceTo(c.c) < p.distanceTo(a.c) ? c : a));
            const to = near.c.clone().sub(p), d = to.length() || 1;
            const pull = p.y > 3.5 ? Math.min(1, (p.y - 3.5) / 3.5) * 11 / Math.max(1, d * 0.5) : 0;
            return to.multiplyScalar(pull / d).add(new THREE.Vector3(0, up, 0));
          }, dt);
        // Touch a spinning vent: out.
        for (const f of fighters) {
          if (!f.alive || f.removed || killed.has(f.id)) continue;
          const hitVent = vents.find((v) => f.parts.some((pt) => inVent(pt.rb.translation(), v, 0.2)));
          if (!hitVent) continue;
          killed.add(f.id);
          fx.burst(hitVent.c.clone().addScaledVector(hitVent.n, 0.5), 0xff3b3b, 18); fx.sound('crush');
          fx.eliminate(f, 'vent');
        }
        // Props that reach a vent get chewed up and drop back in from the side.
        for (const pr of b.props) {
          const q = pr.rb.translation();
          if (vents.some((v) => inVent(q, v, 0.3))) {
            fx.burst(new THREE.Vector3(q.x, q.y, q.z), 0xc98a4b, 10);
            pr.rb.setTranslation({ x: (Math.random() < 0.5 ? -1 : 1) * 8, y: 1, z: (Math.random() - 0.5) * 8 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

export const ARENAS: ArenaDef[] = [rooftop, conveyor, peak, volcano, moon, jungle, highway, spleef, cheese, nest, junk, pier, rafts, boat, recycler, furnace, hotdogs, subway, ring, vinyl, seesaw, clawgame, pinball, bouncy, kitchen, rink, wrecking, balloons, pond, airlock, dominoes, desert, lasers, bowling, elevator, graveyard, twister, carousel, popcorn, sprinkler, airhockey, bathtub, bridge, swingship, trampoline, sundae, chess, clock, piano, junkyard, ferris, mansion, pumpkins, crypt, hover, tunnel,
  // Capture the Flag maps (Capture the Flag only uses these; every other mode can play them too):
  forts, ctfIslands, ctfTowers, ctfSky, ctfFactory, ctfTemple, ctfSnow, ctfPirates, ctfMoon, ctfCandy];
