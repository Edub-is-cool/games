// Arenas: each builds its static level, loose props and hazards. All original designs.
import * as THREE from 'three';
import { RAPIER, Physics, worldGroups, BodyTag } from './physics';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { patternTexture, toyMaterial, withOutline } from './render';
import type { Fighter } from './fighter';

export interface Prop { rb: RAPIER.RigidBody; mesh: THREE.Object3D; }

export interface ArenaInstance {
  id: string;
  name: string;
  spawns: THREE.Vector3[];
  killY: number;
  center: THREE.Vector3;
  props: Prop[];
  edgeDist(p: THREE.Vector3): number;     // distance to the nearest deadly spot (edge, water, pit, fire); < 0 means in it
  outMsg?(victim: string, by: string | null, how?: string): string; // kill-feed text for this arena
  indoor?: boolean;
  update(dt: number, t: number, fighters: Fighter[], fx: ArenaFx): void;
  dispose(): void;
}

export interface ArenaFx {
  shake(n: number): void;
  hazardHit(f: Fighter, at: THREE.Vector3): void;
  announce(text: string): void;
  splash(at: THREE.Vector3, big: boolean): void;
  burst(at: THREE.Vector3, color: number, n: number): void;
  eliminate(f: Fighter, how: string): void;
}

export interface ArenaDef {
  id: string;
  name: string;
  hazard: string;
  sky: [number, number, number]; // top, bottom, fog
  build(physics: Physics, scene: THREE.Scene): ArenaInstance;
}

// ---------------- helpers ----------------

class Builder {
  objects: THREE.Object3D[] = [];
  bodies: RAPIER.RigidBody[] = [];
  colliders: RAPIER.Collider[] = [];
  props: Prop[] = [];
  constructor(public physics: Physics, public scene: THREE.Scene) {}

  add<T extends THREE.Object3D>(o: T): T { this.scene.add(o); this.objects.push(o); return o; }

  // A static box: collider on the world body plus a mesh.
  box(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, opts: { rotY?: number; outline?: boolean; collide?: boolean; friction?: number } = {}) {
    // Rounded edges everywhere for a clean, toy-like look (skip the giant backdrop blocks).
    const big = Math.max(w, h, d) > 30;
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
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 16), toyMaterial(color));
    mesh.castShadow = true;
    withOutline(mesh, 0.025);
    return this.prop(mesh, RAPIER.ColliderDesc.ball(0.4).setMass(1.2).setRestitution(0.6), x, y, z);
  }

  private prop(mesh: THREE.Object3D, desc: RAPIER.ColliderDesc, x: number, y: number, z: number) {
    const rb = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.1).setAngularDamping(0.3));
    rb.userData = { kind: 'prop' } satisfies BodyTag;
    this.physics.world.createCollider(desc.setFriction(0.7).setCollisionGroups(worldGroups()), rb);
    this.add(mesh);
    const p = { rb, mesh };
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
  id: 'conveyor', name: 'Conveyor Works', hazard: 'Conveyor belts and a crushing press',
  sky: [0x2c3e66, 0xff9e6b, 0xe89a78],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 28, D = 18;
    const floorTex = patternTexture('#7f8997', '#77818f', 16, 0.015, 'checker');
    floorTex.repeat.set(3, 2);
    const steel = toyMaterial(0xffffff, { map: floorTex, metalness: 0.35, roughness: 0.55, clearcoat: 0.1 });
    // Two side decks with a belt between them; belts run toward the open +x edge.
    b.box(0, -0.5, -5.5, W, 1, 7, steel);
    b.box(0, -0.5, 5.5, W, 1, 7, steel);
    const beltTex = patternTexture('#2a2d33', '#3a3e46', 10, 0.05, 'planks');
    beltTex.repeat.set(9, 1);
    const belt = b.box(0, -0.45, 0, W, 0.9, 4, toyMaterial(0xffffff, { map: beltTex, roughness: 0.9, clearcoat: 0 }), { friction: 1.2 });
    // Hazard stripes along the belt.
    const stripeTex = patternTexture('#ffcc00', '#222222', 16, 0.02, 'checker'); stripeTex.repeat.set(12, 0.25);
    const stripe = toyMaterial(0xffffff, { map: stripeTex });
    b.box(0, 0.02, -2.05, W, 0.06, 0.12, stripe, { collide: false });
    b.box(0, 0.02, 2.05, W, 0.06, 0.12, stripe, { collide: false });
    // Machinery to climb on.
    const mach = toyMaterial(0xf2a541, { metalness: 0.2 });
    b.box(-9, 0.7, -6.5, 2, 1.4, 1.4, mach, { outline: true });
    b.box(-3, 0.45, 7, 1.4, 0.9, 1.4, toyMaterial(0x58b368), { outline: true });
    b.box(-12.5, 1.2, 6, 1.2, 2.4, 2.6, toyMaterial(0x5c7cfa), { outline: true });
    b.box(6, 0.7, -6.8, 1.6, 1.4, 1.6, toyMaterial(0x58b368), { outline: true });
    // The press: a heavy block that slams down on the belt.
    const pressX = 4;
    const frame = toyMaterial(0x4b4f58, { metalness: 0.5, roughness: 0.4 });
    b.box(pressX, 2.6, -2.3, 0.4, 5.2, 0.4, frame, { outline: true });
    b.box(pressX, 5.3, -0.6, 0.6, 0.4, 3.8, frame, { outline: true, collide: false });
    const headMesh = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1, 3.6, 3, 0.15), toyMaterial(0xd64545, { metalness: 0.3 }));
    headMesh.castShadow = true; withOutline(headMesh, 0.04);
    headMesh.position.set(pressX, 4.4, 0);
    const press = b.kinematic(headMesh, RAPIER.ColliderDesc.cuboid(1.1, 0.5, 1.8));
    const warn = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.6), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0, depthWrite: false }));
    warn.rotation.x = -Math.PI / 2; warn.position.set(pressX, 0.04, 0); b.add(warn);
    // Props.
    b.crate(-6, 0.5, -5); b.crate(9, 0.5, 6.5); b.crate(1, 0.5, 5); b.barrel(-4, 0.6, 0, 0xe0533b); b.barrel(0, 0.6, -6.5);
    // Factory backdrop.
    const wall = toyMaterial(0x6b5a55, { roughness: 0.9, clearcoat: 0 });
    b.box(0, 2, -12, 56, 14, 1, wall, { collide: false });
    for (let i = -3; i <= 3; i++) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 12, 16), toyMaterial(0x8c7b75));
      stack.position.set(i * 8, 6, -14); b.add(stack);
    }
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x1b1d22 }));
    pit.rotation.x = -Math.PI / 2; pit.position.y = -30; b.add(pit);
    let pressY = 4.4;
    return {
      id: 'conveyor', name: 'Conveyor Works', killY: -7, center: new THREE.Vector3(-1, 0, 0), props: b.props,
      spawns: ringSpawns(15, 6.5, 0.1, -2),
      edgeDist: (p) => rectEdgeDist(p, [{ x: 0, z: 0, w: W, d: D }]),
      update(dt, t, fighters, fx) {
        beltTex.offset.x -= dt * 0.5;
        (belt.material as THREE.MeshPhysicalMaterial).needsUpdate = false;
        // Belt: drag anything resting on it toward +x.
        pushZone(fighters, b.props, (p) => (Math.abs(p.z) < 2 && p.y < 1.4 && p.y > -0.5 ? 1 : 0),
          (_p, v) => new THREE.Vector3((2.4 - v.x) * 6, 0, 0), dt);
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
    const pine = toyMaterial(0x2f7d4a, { clearcoat: 0 });
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 30;
      const tree = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 8), pine);
      tree.position.set(Math.cos(a) * r, -16 - Math.random() * 6, Math.sin(a) * r); b.add(tree);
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
            () => new THREE.Vector3(14, 0.5, 0), dt);
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- shared: ocean water you can drown in ----------------

const SWIM_TIME = 4.5; // seconds you can swim before you tire and sink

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
        f.waterT += dt;
        // Swim for a few seconds, then tire out and sink. Knocked out = can't swim.
        const tired = f.isKO() ? 1 : THREE.MathUtils.clamp((f.waterT - SWIM_TIME) / 1.2, 0, 1);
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

function wetMsg(victim: string, by: string | null) {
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
  id: 'pier', name: 'Pier Pressure', hazard: 'Fall in the ocean: swim back fast or you drown',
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
    return {
      id: 'pier', name: 'Pier Pressure', killY: waterY - 3, center: new THREE.Vector3(1, 0, 0), props: b.props,
      spawns: [[-12, 1], [-8, 1.5], [-4, -1], [0, 1], [3, -1.5], [7, 0], [9, 4], [9, -4], [11, 1.5], [-6, 6], [-2, 1.8], [5, 1.5], [-10, -1.8], [10, -2], [8, 2]].map(([x, z]) => new THREE.Vector3(x, 0.1, z)),
      edgeDist: (p) => rectEdgeDist(p, rects),
      outMsg: (v, by) => wetMsg(v, by),
      update(dt, t, fighters, fx) { ocean.update(dt, t, fighters, b.props, fx); },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 5. Raft Rumble (ocean) ----------------

const rafts: ArenaDef = {
  id: 'rafts', name: 'Raft Rumble', hazard: 'Bobbing rafts over deep water',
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
    const spawns: THREE.Vector3[] = [];
    list.forEach((r, i) => { const n = i === 0 ? 5 : 2; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + i; spawns.push(new THREE.Vector3(r.x + Math.cos(a) * r.r * 0.5, 0.4, r.z + Math.sin(a) * r.r * 0.5)); } });
    return {
      id: 'rafts', name: 'Raft Rumble', killY: waterY - 3, center: new THREE.Vector3(0, 0, 0), props: b.props, spawns,
      edgeDist: (p) => Math.max(...list.map((r) => r.r - Math.hypot(p.x - r.x, p.z - r.z))),
      outMsg: (v, by) => wetMsg(v, by),
      update(dt, t, fighters, fx) {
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

const recycler: ArenaDef = {
  id: 'recycler', name: 'The Recycler', hazard: 'A grinder pit in the middle of the floor',
  sky: [0x2b2f3a, 0x4a5060, 0x3a3f4c],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 15;
    const pit = { x: 0, z: 0, w: 4.4, d: 2.6 };
    const floorTex = patternTexture('#8a9099', '#80868f', 14, 0.015, 'tiles'); floorTex.repeat.set(3, 2);
    const floor = toyMaterial(0xffffff, { map: floorTex, roughness: 0.75, clearcoat: 0.05 });
    // Floor in four pieces around the hole.
    b.box(0, -0.5, (-D / 2 + (pit.z - pit.d / 2)) / 2, W, 1, (pit.z - pit.d / 2) + D / 2, floor);
    b.box(0, -0.5, (D / 2 + (pit.z + pit.d / 2)) / 2, W, 1, D / 2 - (pit.z + pit.d / 2), floor);
    b.box((-W / 2 + (pit.x - pit.w / 2)) / 2, -0.5, 0, (pit.x - pit.w / 2) + W / 2, 1, pit.d, floor);
    b.box((W / 2 + (pit.x + pit.w / 2)) / 2, -0.5, 0, W / 2 - (pit.x + pit.w / 2), 1, pit.d, floor);
    room(b, W, D, toyMaterial(0x6c7a89, { roughness: 0.85, clearcoat: 0 }), toyMaterial(0xf2a541));
    // Hazard stripes around the pit, and the pit walls.
    const stripeTex = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); stripeTex.repeat.set(4, 0.3);
    const stripe = toyMaterial(0xffffff, { map: stripeTex });
    b.box(0, 0.02, -pit.d / 2 - 0.15, pit.w + 0.6, 0.05, 0.3, stripe, { collide: false });
    b.box(0, 0.02, pit.d / 2 + 0.15, pit.w + 0.6, 0.05, 0.3, stripe, { collide: false });
    b.box(-pit.w / 2 - 0.15, 0.02, 0, 0.3, 0.05, pit.d, stripe, { collide: false });
    b.box(pit.w / 2 + 0.15, 0.02, 0, 0.3, 0.05, pit.d, stripe, { collide: false });
    const dark = toyMaterial(0x2a2d33, { clearcoat: 0 });
    b.box(0, -2, -pit.d / 2 - 0.1, pit.w, 3, 0.2, dark, { collide: false });
    b.box(0, -2, pit.d / 2 + 0.1, pit.w, 3, 0.2, dark, { collide: false });
    // Two spiked rollers spinning toward each other.
    const rollers: THREE.Group[] = [];
    for (const sz of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(0, -1.0, sz * 0.62);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, pit.w - 0.2, 24), toyMaterial(0x9aa3ad, { metalness: 0.7, roughness: 0.3 }));
      drum.rotation.z = Math.PI / 2; g.add(drum);
      for (let i = 0; i < 40; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), toyMaterial(0xd0d4da, { metalness: 0.8, roughness: 0.25 }));
        const a = (i % 8) / 8 * Math.PI * 2, x = -pit.w / 2 + 0.4 + Math.floor(i / 8) * ((pit.w - 0.8) / 4);
        spike.position.set(x, Math.cos(a) * 0.62, Math.sin(a) * 0.62); spike.rotation.x = a; g.add(spike);
      }
      b.add(g); rollers.push(g);
    }
    // Shelves, bins and a conveyor-free mezzanine block to climb on.
    const shelf = toyMaterial(0x3d7bd9);
    b.box(-8.5, 1, -6, 3, 2, 1.2, shelf, { outline: true });
    b.box(8.5, 0.6, -6, 2.4, 1.2, 1.4, toyMaterial(0x58b368), { outline: true });
    b.box(-9.2, 0.45, 4.5, 1.6, 0.9, 1.6, toyMaterial(0xe0533b), { outline: true });
    b.box(7, 1.3, 5.6, 4, 0.3, 2.2, toyMaterial(0x8d6e63), { outline: true });
    for (const x of [5.3, 8.7]) b.box(x, 0.6, 5.6, 0.25, 1.2, 0.25, toyMaterial(0x5a4038));
    b.crate(-4, 0.5, -4); b.crate(4.5, 0.5, -3.5); b.crate(-5, 0.5, 4.5, 0.8); b.barrel(3, 0.6, 4, 0x3a7bd5); b.barrel(-2.5, 0.6, 5);
    const lamp = new THREE.PointLight(0xffe2b0, 30, 18, 1.6); lamp.position.set(0, 3.8, 0); b.add(lamp);
    const glow = new THREE.PointLight(0xff3b2f, 0, 6, 2); glow.position.set(0, -0.3, 0); b.add(glow);
    const inPit = new Map<number, number>();
    return {
      id: 'recycler', name: 'The Recycler', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(15, 6.5),
      // Distance to the pit (positive outside it).
      edgeDist: (p) => {
        const dx = Math.abs(p.x - pit.x) - pit.w / 2, dz = Math.abs(p.z - pit.z) - pit.d / 2;
        return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
      },
      outMsg: (v, by) => (by ? `${by} fed ${v} to the grinder!` : `${v} fell in the grinder!`),
      update(dt, t, fighters, fx) {
        rollers[0].rotation.x += dt * 6; rollers[1].rotation.x -= dt * 6;
        let busy = false;
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          const inside = Math.abs(p.x - pit.x) < pit.w / 2 && Math.abs(p.z - pit.z) < pit.d / 2 && p.y < 0.2;
          if (inside) {
            busy = true;
            const n = (inPit.get(f.id) ?? 0) + dt;
            inPit.set(f.id, n);
            // Pull down between the rollers and grind.
            for (const part of f.parts) part.rb.applyImpulse({ x: 0, y: -part.mass * 25 * dt, z: (pit.z - part.rb.translation().z) * part.mass * 10 * dt }, true);
            if (Math.random() < 0.5) fx.burst(new THREE.Vector3(p.x, 0.1, p.z), Math.random() < 0.5 ? 0xffffff : f.color, 1);
            if (n > 0.35) { fx.burst(new THREE.Vector3(p.x, 0.3, p.z), f.color, 20); fx.eliminate(f, 'grind'); inPit.delete(f.id); }
          } else inPit.delete(f.id);
        }
        glow.intensity = busy ? 25 : 0;
        // Props that fall in get spat back out.
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.y < -1) { pr.rb.setTranslation({ x: tp.x > 0 ? 5 : -5, y: 3, z: 3 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

// ---------------- 7. Furnace Room (indoor, incinerator) ----------------

const furnace: ArenaDef = {
  id: 'furnace', name: 'Furnace Room', hazard: 'An incinerator whose hatch opens and closes',
  sky: [0x2a1e1a, 0x4a2c22, 0x3a2620],
  build(physics, scene) {
    const b = new Builder(physics, scene);
    const W = 22, D = 15;
    const floorTex = patternTexture('#7a6b62', '#6f6058', 12, 0.015, 'tiles'); floorTex.repeat.set(3, 2);
    b.box(0, -0.5, 0, W, 1, D, toyMaterial(0xffffff, { map: floorTex, roughness: 0.8, clearcoat: 0 }));
    const brick = patternTexture('#9a4a3a', '#7f3a2e', 12, 0.02, 'tiles'); brick.repeat.set(4, 1);
    const wallMat = toyMaterial(0xffffff, { map: brick, roughness: 0.9, clearcoat: 0 });
    const trim = toyMaterial(0x4b4f58, { metalness: 0.5 });
    // Room, but the back wall has the incinerator mouth in the middle.
    const H = 4.5, mouthW = 3.2, mouthH = 2.4;
    b.box(-W / 4 - mouthW / 4, H / 2, -D / 2 - 0.25, W / 2 - mouthW / 2 + 0.5, H, 0.5, wallMat);
    b.box(W / 4 + mouthW / 4, H / 2, -D / 2 - 0.25, W / 2 - mouthW / 2 + 0.5, H, 0.5, wallMat);
    b.box(0, mouthH + (H - mouthH) / 2, -D / 2 - 0.25, mouthW, H - mouthH, 0.5, wallMat);
    b.box(-W / 2 - 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
    b.box(W / 2 + 0.25, H / 2, 0, 0.5, H, D + 1, wallMat);
    b.box(0, 0.45, D / 2 + 0.25, W + 1, 0.9, 0.5, trim, { outline: true });
    b.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 + 0.5, 4, 0.25).setTranslation(0, 4, D / 2 + 0.25).setCollisionGroups(worldGroups()), physics.ground));
    // The furnace box behind the mouth.
    const furnaceMat = toyMaterial(0x3a3d44, { metalness: 0.6, roughness: 0.35 });
    b.box(0, H / 2, -D / 2 - 2.6, mouthW + 2, H, 0.4, furnaceMat, { collide: false });
    b.box(0, -0.5, -D / 2 - 1.4, mouthW, 1, 2.4, toyMaterial(0x1a1a1a), { collide: false });
    const flames = flameMesh(); flames.position.set(0, 0, -D / 2 - 1.5); b.add(flames);
    const fireLight = new THREE.PointLight(0xff6a1a, 40, 14, 1.5); fireLight.position.set(0, 1.2, -D / 2 + 0.5); b.add(fireLight);
    // Hazard frame around the mouth.
    const stripeTex = patternTexture('#ffcc00', '#222222', 12, 0.01, 'checker'); stripeTex.repeat.set(3, 0.3);
    b.box(0, mouthH + 0.15, -D / 2 + 0.02, mouthW + 0.4, 0.3, 0.1, toyMaterial(0xffffff, { map: stripeTex }), { collide: false });
    // The hatch: slides up to open, down to close.
    const hatchMesh = new THREE.Mesh(new RoundedBoxGeometry(mouthW, mouthH, 0.3, 3, 0.08), toyMaterial(0x8a929c, { metalness: 0.7, roughness: 0.3 }));
    hatchMesh.castShadow = true; withOutline(hatchMesh, 0.03);
    hatchMesh.position.set(0, mouthH / 2, -D / 2 - 0.1);
    const hatch = b.kinematic(hatchMesh, RAPIER.ColliderDesc.cuboid(mouthW / 2, mouthH / 2, 0.15));
    // Pipes, boilers and coal carts to climb on.
    const pipe = toyMaterial(0xc0753a, { metalness: 0.6, roughness: 0.35 });
    for (const x of [-8, -5.5, 5.5, 8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, H, 14), pipe); p.position.set(x, H / 2, -D / 2 + 0.1); b.add(p); }
    b.cylinder(-8.5, 1.1, 4.5, 1.1, 2.2, toyMaterial(0x6b7480, { metalness: 0.5 }), 24);
    b.box(8.5, 0.5, 4, 2.2, 1, 1.4, toyMaterial(0x4a4a4a), { outline: true });
    b.box(-3, 0.45, 5.6, 1.4, 0.9, 1.4, toyMaterial(0x58b368), { outline: true });
    b.crate(4, 0.5, -3); b.crate(-4.5, 0.5, -3.5); b.crate(2, 0.5, 4, 0.8); b.barrel(6, 0.6, 1, 0x3a7bd5); b.barrel(-6, 0.6, 0.5, 0xe0533b);
    const mouthZ = -D / 2;
    let open = 0;
    let state = '';
    return {
      id: 'furnace', name: 'Furnace Room', killY: -6, center: new THREE.Vector3(0, 0, 0), props: b.props, indoor: true,
      spawns: ringSpawns(15, 6.5, 0.1, 1),
      edgeDist: (p) => Math.hypot(p.x, (p.z - mouthZ) * 1.2) - 1.2,
      outMsg: (v, by) => (by ? `${by} threw ${v} in the incinerator!` : `${v} wandered into the incinerator!`),
      update(dt, t, fighters, fx) {
        // Cycle: closed 4 s, open 6 s.
        const c = t % 10;
        const want = c > 4 ? 1 : 0;
        const next = want ? 'open' : 'closed';
        if (next !== state) { state = next; if (next === 'open') fx.announce('🔥 The incinerator is open!'); }
        open += (want - open) * Math.min(1, dt * 3);
        hatch.setNextKinematicTranslation({ x: 0, y: mouthH / 2 + open * (mouthH + 0.1), z: mouthZ - 0.1 });
        hatchMesh.position.y = hatch.translation().y;
        fireLight.intensity = 25 + open * 30 + Math.sin(t * 17) * 6;
        flames.children.forEach((f, i) => { f.scale.y = 0.8 + 0.35 * Math.sin(t * 9 + i * 1.7); });
        for (const f of fighters) {
          if (!f.alive || f.removed) continue;
          const p = f.pos();
          if (p.z < mouthZ - 0.35 && Math.abs(p.x) < mouthW / 2 + 0.2) {
            fx.burst(new THREE.Vector3(p.x, 1, mouthZ), 0xff8a00, 20);
            fx.eliminate(f, 'burn');
          }
        }
        for (const pr of b.props) {
          const tp = pr.rb.translation();
          if (tp.z < mouthZ - 0.4) { fx.burst(new THREE.Vector3(tp.x, 1, mouthZ), 0xff8a00, 8); pr.rb.setTranslation({ x: tp.x, y: 4, z: 2 }, true); pr.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
        }
      },
      dispose: () => b.dispose(),
    };
  },
};

export const ARENAS: ArenaDef[] = [rooftop, conveyor, peak, pier, rafts, recycler, furnace];
