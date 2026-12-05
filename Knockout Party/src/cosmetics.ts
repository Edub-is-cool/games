// How a fighter looks: body shape, faces, hats, outfits and shoes. Used both in the
// match (attached to the physics parts) and for the 3D previews in the lobby.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toyMaterial, withOutline } from './render';

// Body plan (meters, feet at y = 0). The physics uses the same numbers.
export const P = {
  body: { r: 0.3, half: 0.15, y: 0.97, mass: 4 },
  head: { r: 0.26, y: 1.62, mass: 1, neckBody: 0.42, neckHead: -0.23 },
  arm: { r: 0.085, half: 0.17, mass: 0.45, sx: 0.36, sy: 0.18, top: 0.255 },
  leg: { r: 0.11, half: 0.13, mass: 0.7, hx: 0.14, hy: -0.42, top: 0.24 },
};

export type Hat = 'none' | 'party' | 'cap' | 'beanie' | 'bow' | 'tophat' | 'cowboy' | 'headphones' | 'viking' | 'chef' | 'flower' | 'propeller' | 'crown' | 'brow';
export type Face = 'happy' | 'grin' | 'cool' | 'angry' | 'sleepy' | 'surprised' | 'goon';
export type Outfit = 'none' | 'overalls' | 'stripes' | 'bowtie' | 'cape' | 'scarf' | 'belt';
export type Kind = 'normal' | 'goon' | 'boss';

export const HATS: Hat[] = ['party', 'cap', 'beanie', 'bow', 'tophat', 'cowboy', 'headphones', 'viking', 'chef', 'flower', 'propeller', 'crown', 'none'];
export const FACES: Face[] = ['happy', 'grin', 'cool', 'angry', 'sleepy', 'surprised'];
export const OUTFITS: Outfit[] = ['none', 'overalls', 'stripes', 'bowtie', 'cape', 'scarf', 'belt'];
export const HAT_NAMES: Record<Hat, string> = { none: 'No hat', party: 'Party hat', cap: 'Cap', beanie: 'Beanie', bow: 'Bow', tophat: 'Top hat', cowboy: 'Cowboy hat', headphones: 'Headphones', viking: 'Viking helmet', chef: 'Chef hat', flower: 'Flower', propeller: 'Propeller cap', crown: 'Crown', brow: 'Brow' };
export const FACE_NAMES: Record<Face, string> = { happy: 'Happy', grin: 'Big grin', cool: 'Shades', angry: 'Angry', sleepy: 'Sleepy', surprised: 'Surprised', goon: 'Goon' };
export const OUTFIT_NAMES: Record<Outfit, string> = { none: 'No outfit', overalls: 'Overalls', stripes: 'Striped shirt', bowtie: 'Bow tie', cape: 'Cape', scarf: 'Scarf', belt: 'Belt' };

export interface Look { color: number; hat: Hat; face: Face; outfit: Outfit; kind?: Kind; }

export interface Visual {
  body: THREE.Group; head: THREE.Group;
  arms: [THREE.Group, THREE.Group]; legs: [THREE.Group, THREE.Group];
  main: THREE.MeshPhysicalMaterial; light: THREE.MeshPhysicalMaterial; hand: THREE.MeshPhysicalMaterial;
  spin?: THREE.Object3D; // propeller
}

const INK = 0x1a1426;

function lighten(c: number, t: number) { return new THREE.Color(c).lerp(new THREE.Color(0xffffff), t); }
function darken(c: number, t: number) { return new THREE.Color(c).lerp(new THREE.Color(0x000000), t); }

function softMat(color: number | THREE.Color, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  return toyMaterial(color, { roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff), ...opts });
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, outline = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  if (outline) withOutline(m, outline);
  return m;
}

// Egg-shaped bean body, a touch wider at the bottom.
function beanGeometry(r: number, h: number, yFrom = -1, yTo = 1, grow = 1) {
  const pts: THREE.Vector2[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = yFrom + (yTo - yFrom) * (i / n);
    const x = r * grow * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.07 * t);
    pts.push(new THREE.Vector2(Math.max(x, 0.0001), t * h));
  }
  return new THREE.LatheGeometry(pts, 40);
}

function stripeTexture(a: string, b: string, n = 8, vertical = false) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = a; g.fillRect(0, 0, 128, 128);
  g.fillStyle = b;
  const w = 128 / n;
  for (let i = 0; i < n; i += 2) vertical ? g.fillRect(i * w, 0, w, 128) : g.fillRect(0, i * w, 128, w);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Place something on the head's surface, facing outward. yaw/pitch in radians.
function onHead(r: number, yaw: number, pitch: number, out = 0) {
  const d = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  return { pos: d.clone().multiplyScalar(r + out), dir: d };
}

function faceOut(o: THREE.Object3D, pos: THREE.Vector3, dir: THREE.Vector3) {
  o.position.copy(pos);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
}

export function buildVisual(look: Look, s = 1): Visual {
  const kind = look.kind ?? 'normal';
  const main = softMat(look.color);
  const light = softMat(lighten(look.color, 0.4));
  const OL = 0.022 * s;
  const v: Visual = {
    body: new THREE.Group(), head: new THREE.Group(),
    arms: [new THREE.Group(), new THREE.Group()], legs: [new THREE.Group(), new THREE.Group()],
    main, light, hand: light.clone(),
  };
  const bodyH = (P.body.half + P.body.r) * s; // half height of the bean
  const br = P.body.r * s;

  // ---- body ----
  v.body.add(mesh(beanGeometry(br, bodyH), main, OL));
  // Light belly patch. Shirts and overalls cover it, so it's tucked away under those.
  if (look.outfit !== 'stripes' && look.outfit !== 'overalls') {
    const belly = mesh(new THREE.SphereGeometry(br * 0.72, 32, 20), light, 0, false);
    belly.scale.set(0.9, 1.15, 0.32);
    belly.position.set(0, -0.06 * s, br * 0.78);
    v.body.add(belly);
  }
  addOutfit(v, look.outfit, look.color, s, bodyH, br);

  // ---- head ----
  const hr = P.head.r * s;
  v.head.add(mesh(new THREE.SphereGeometry(hr, 40, 28), main, OL));
  addFace(v.head, kind === 'normal' ? look.face : 'goon', hr, s, look.color);
  addHat(v, kind === 'boss' ? 'crown' : kind === 'goon' ? 'brow' : look.hat, hr, s, look.color);

  // ---- arms with mitten hands ----
  v.arms.forEach((g) => {
    g.add(mesh(new THREE.CapsuleGeometry(P.arm.r * s, P.arm.half * 2 * s, 8, 16), main, OL * 0.9));
    const hand = mesh(new THREE.SphereGeometry(0.105 * s, 24, 16), v.hand, OL * 0.9);
    hand.scale.set(1, 1.05, 0.85);
    hand.position.y = -P.arm.top * s;
    g.add(hand);
  });

  // ---- legs with sneakers ----
  const shoe = softMat(0xffffff, { sheen: 0 });
  const sole = softMat(darken(look.color, 0.55), { sheen: 0 });
  v.legs.forEach((g) => {
    g.add(mesh(new THREE.CapsuleGeometry(P.leg.r * s, P.leg.half * 2 * s, 8, 16), main, OL * 0.9));
    const foot = mesh(new THREE.SphereGeometry(0.13 * s, 24, 14), shoe, OL * 0.8);
    foot.scale.set(1, 0.62, 1.45);
    foot.position.set(0, -P.leg.top * s + 0.03 * s, 0.05 * s);
    g.add(foot);
    const so = mesh(new RoundedBoxGeometry(0.24 * s, 0.04 * s, 0.36 * s, 3, 0.02 * s), sole, 0);
    so.position.set(0, -P.leg.top * s - 0.03 * s, 0.05 * s);
    g.add(so);
  });
  return v;
}

function addFace(head: THREE.Group, face: Face, r: number, s: number, color: number) {
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const ink = new THREE.MeshStandardMaterial({ color: face === 'goon' ? 0xd01818 : 0x14101c, roughness: 0.15 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x3a1020 });
  const eye = (sx: number, size = 1, pupil = 1, lid = 0) => {
    const { pos, dir } = onHead(r, sx * 0.36, 0.12, -0.012 * s);
    const g = new THREE.Group();
    faceOut(g, pos, dir);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s * size, 24, 16), white);
    w.scale.z = 0.55;
    g.add(w);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.037 * s * pupil * size, 16, 12), ink);
    p.position.z = 0.03 * s * size; p.scale.z = 0.6;
    g.add(p);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011 * s * size, 8, 6), white);
    glint.position.set(0.014 * s, 0.016 * s, 0.05 * s * size);
    g.add(glint);
    if (lid) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.074 * s * size, 24, 12, 0, Math.PI * 2, 0, Math.PI * lid), softMat(color));
      l.scale.z = 0.62; l.rotation.x = -0.3;
      g.add(l);
    }
    head.add(g);
  };
  const mouthArc = (width: number, open: boolean, frown = false) => {
    const { pos, dir } = onHead(r, 0, open ? -0.3 : -0.38, -0.006 * s);
    const g = new THREE.Group(); faceOut(g, pos, dir);
    if (open) {
      // A "D" turned on its side: flat top, round bottom = a big open smile.
      const w = width * s;
      g.add(new THREE.Mesh(new THREE.CircleGeometry(w, 32, Math.PI, Math.PI), dark));
      const teeth = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, w * 0.28), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      teeth.position.set(0, -w * 0.14, 0.001 * s);
      g.add(teeth);
      const tongue = new THREE.Mesh(new THREE.CircleGeometry(w * 0.45, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6f8a }));
      tongue.position.set(0, -w * 0.88, 0.001 * s);
      g.add(tongue);
      g.position.addScaledVector(dir, 0.008 * s);
    } else {
      const m = new THREE.Mesh(new THREE.TorusGeometry(width * s, 0.012 * s, 8, 20, Math.PI), dark);
      m.rotation.z = frown ? 0 : Math.PI;
      if (frown) m.position.y = -0.03 * s;
      g.add(m);
    }
    head.add(g);
  };
  const blush = () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff7a9a, transparent: true, opacity: 0.45, depthWrite: false });
    for (const sx of [-1, 1]) {
      const { pos, dir } = onHead(r, sx * 0.62, -0.18, -0.004 * s);
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.04 * s, 20), mat);
      faceOut(b, pos, dir); b.scale.y = 0.6;
      head.add(b);
    }
  };
  const brows = (angle: number) => {
    for (const sx of [-1, 1]) {
      const { pos, dir } = onHead(r, sx * 0.36, 0.42, 0.004 * s);
      const b = new THREE.Mesh(new RoundedBoxGeometry(0.12 * s, 0.028 * s, 0.03 * s, 2, 0.012 * s), ink);
      faceOut(b, pos, dir); b.rotateZ(sx * angle);
      head.add(b);
    }
  };
  switch (face) {
    case 'happy': eye(-1); eye(1); mouthArc(0.06, false); blush(); break;
    case 'grin': eye(-1); eye(1); mouthArc(0.11, true); blush(); break;
    case 'angry': eye(-1); eye(1); brows(0.45); mouthArc(0.05, false, true); break;
    case 'sleepy': eye(-1, 1, 1, 0.5); eye(1, 1, 1, 0.5); mouthArc(0.035, false); blush(); break;
    case 'surprised': eye(-1, 1.2, 0.6); eye(1, 1.2, 0.6); {
      const { pos, dir } = onHead(r, 0, -0.4, -0.004 * s);
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.035 * s, 0.014 * s, 8, 20), dark); faceOut(o, pos, dir); head.add(o);
    } break;
    case 'cool': {
      const glass = new THREE.MeshPhysicalMaterial({ color: 0x111122, roughness: 0.05, metalness: 0.3, clearcoat: 1 });
      for (const sx of [-1, 1]) {
        const { pos, dir } = onHead(r, sx * 0.36, 0.12, 0.006 * s);
        const lens = new THREE.Mesh(new RoundedBoxGeometry(0.15 * s, 0.09 * s, 0.03 * s, 3, 0.03 * s), glass);
        faceOut(lens, pos, dir); head.add(lens);
      }
      const { pos, dir } = onHead(r, 0, 0.15, 0.008 * s);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.015 * s, 0.015 * s), glass);
      faceOut(bridge, pos, dir); head.add(bridge);
      mouthArc(0.045, false);
    } break;
    case 'goon': eye(-1); eye(1); mouthArc(0.05, false, true); break;
  }
}

function addHat(v: Visual, hat: Hat, r: number, s: number, color: number) {
  const h = v.head;
  const top = r;
  // Domed hats stop at RIM (radians down from the top of the head), well above the eyes.
  const RIM = 1.08;
  const rimY = r * Math.cos(RIM), rimR = r * Math.sin(RIM);
  const add = (o: THREE.Object3D) => { h.add(o); return o; };
  const ol = 0.018 * s;
  switch (hat) {
    case 'party': {
      const tex = stripeTexture('#ffd23f', '#ff5d73', 6, true);
      const c = mesh(new THREE.ConeGeometry(0.14 * s, 0.36 * s, 32, 1, true), softMat(0xffffff, { map: tex, side: THREE.DoubleSide }), ol);
      c.position.set(0.03 * s, top + 0.13 * s, 0); c.rotation.z = -0.18; add(c);
      const pom = mesh(new THREE.SphereGeometry(0.05 * s, 16, 12), softMat(0xffffff), ol);
      pom.position.y = 0.19 * s; c.add(pom);
      break;
    }
    case 'cap': {
      const capC = 0x2d3a6b;
      add(mesh(new THREE.SphereGeometry(r * 1.03, 32, 16, 0, Math.PI * 2, 0, RIM), softMat(capC), ol));
      const brim = mesh(new THREE.CylinderGeometry(0.16 * s, 0.16 * s, 0.022 * s, 32, 1, false, -Math.PI / 2, Math.PI), softMat(capC), ol);
      brim.position.set(0, rimY + 0.01 * s, rimR * 0.55); brim.scale.z = 1.25; brim.rotation.x = -0.15; add(brim);
      const btn = mesh(new THREE.SphereGeometry(0.025 * s, 10, 8), softMat(0xffffff));
      btn.position.y = r * 1.03; add(btn);
      break;
    }
    case 'beanie': {
      const knit = softMat(0xffffff, { map: stripeTexture('#e8453c', '#f06a5f', 16, true) });
      const b = mesh(new THREE.SphereGeometry(r * 1.07, 32, 16, 0, Math.PI * 2, 0, RIM), knit, ol);
      b.position.y = 0.02 * s; add(b);
      const cuff = mesh(new THREE.TorusGeometry(rimR * 1.04, 0.035 * s, 12, 40), softMat(0xd6372e), ol);
      cuff.rotation.x = Math.PI / 2; cuff.position.y = rimY + 0.03 * s; add(cuff);
      const pom = mesh(new THREE.SphereGeometry(0.065 * s, 16, 12), softMat(0xffffff), ol);
      pom.position.y = top + 0.09 * s; add(pom);
      break;
    }
    case 'bow': {
      const m = softMat(0xff4f8b);
      const g = new THREE.Group(); g.position.set(0.1 * s, top - 0.02 * s, 0.02 * s); g.rotation.z = -0.4; add(g);
      for (const sx of [-1, 1]) {
        const loop = mesh(new THREE.SphereGeometry(0.075 * s, 20, 12), m, ol);
        loop.scale.set(1.2, 0.8, 0.5); loop.position.x = sx * 0.075 * s; g.add(loop);
      }
      g.add(mesh(new THREE.SphereGeometry(0.035 * s, 12, 10), m, ol));
      break;
    }
    case 'tophat': {
      const black = softMat(0x1d1b26, { sheen: 0.8 });
      const brim = mesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.025 * s, 40), black, ol);
      brim.position.y = top - 0.02 * s; add(brim);
      const crown = mesh(new THREE.CylinderGeometry(0.15 * s, 0.155 * s, 0.3 * s, 40), black, ol);
      crown.position.y = top + 0.13 * s; add(crown);
      const band = mesh(new THREE.CylinderGeometry(0.158 * s, 0.158 * s, 0.05 * s, 40), softMat(0xd6372e));
      band.position.y = top + 0.02 * s; add(band);
      break;
    }
    case 'cowboy': {
      const leather = softMat(0x9a6233);
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.14 * s + t * 0.17 * s, Math.pow(t, 2) * 0.06 * s)); }
      const brim = mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshPhysicalMaterial({ color: 0x9a6233, roughness: 0.6, side: THREE.DoubleSide }), ol);
      brim.position.y = top - 0.04 * s; brim.scale.z = 0.85; add(brim);
      const crown = mesh(new THREE.CylinderGeometry(0.12 * s, 0.15 * s, 0.2 * s, 32), leather, ol);
      crown.position.y = top + 0.06 * s; crown.scale.z = 0.85; add(crown);
      const band = mesh(new THREE.CylinderGeometry(0.152 * s, 0.152 * s, 0.035 * s, 32), softMat(0x3a2414));
      band.position.y = top - 0.01 * s; band.scale.z = 0.85; add(band);
      break;
    }
    case 'headphones': {
      const m = softMat(0x2d2d3a);
      // A torus arc from ear to ear over the top of the head.
      add(mesh(new THREE.TorusGeometry(r * 1.06, 0.025 * s, 10, 40, Math.PI), m, ol));
      for (const sx of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.085 * s, 0.085 * s, 0.07 * s, 24), softMat(0xff5d73), ol);
        cup.rotation.z = Math.PI / 2; cup.position.set(sx * r * 1.02, 0, 0); add(cup);
      }
      break;
    }
    case 'viking': {
      const metal = softMat(0xb8bcc8, { metalness: 0.6, roughness: 0.3, sheen: 0 });
      add(mesh(new THREE.SphereGeometry(r * 1.06, 32, 16, 0, Math.PI * 2, 0, RIM), metal, ol));
      const rim = mesh(new THREE.TorusGeometry(rimR * 1.06, 0.025 * s, 10, 40), softMat(0xc79a3c, { metalness: 0.5 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = rimY; add(rim);
      for (const sx of [-1, 1]) {
        const horn = mesh(new THREE.ConeGeometry(0.05 * s, 0.22 * s, 16), softMat(0xf3ead2), ol);
        horn.position.set(sx * r * 0.95, rimY + 0.1 * s, 0); horn.rotation.z = -sx * 0.9; add(horn);
      }
      break;
    }
    case 'chef': {
      const w = softMat(0xffffff);
      const band = mesh(new THREE.CylinderGeometry(rimR * 1.02, rimR * 1.02, 0.12 * s, 32), w, ol);
      band.position.y = rimY + 0.06 * s; add(band);
      for (const [x, z] of [[0, 0], [0.08, 0.05], [-0.08, 0.05], [0.07, -0.07], [-0.07, -0.07]]) {
        const puff = mesh(new THREE.SphereGeometry(0.11 * s, 20, 14), w, ol);
        puff.position.set(x * s, top + 0.11 * s, z * s); add(puff);
      }
      break;
    }
    case 'flower': {
      const g = new THREE.Group(); g.position.set(0.12 * s, top - 0.03 * s, 0.06 * s); g.rotation.z = -0.5; add(g);
      for (let i = 0; i < 6; i++) {
        const petal = mesh(new THREE.SphereGeometry(0.045 * s, 12, 10), softMat(0xffffff), ol);
        const a = (i / 6) * Math.PI * 2;
        petal.position.set(Math.cos(a) * 0.05 * s, 0.02 * s, Math.sin(a) * 0.05 * s); petal.scale.y = 0.4; g.add(petal);
      }
      const mid = mesh(new THREE.SphereGeometry(0.035 * s, 12, 10), softMat(0xffc933), ol);
      mid.position.y = 0.03 * s; g.add(mid);
      break;
    }
    case 'propeller': {
      const tex = stripeTexture('#ff5d73', '#4dabf7', 4, true);
      add(mesh(new THREE.SphereGeometry(r * 1.03, 32, 16, 0, Math.PI * 2, 0, RIM), softMat(0xffffff, { map: tex }), ol));
      const stem = mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.07 * s, 8), softMat(0x333333));
      stem.position.y = top + 0.03 * s; add(stem);
      const rotor = new THREE.Group(); rotor.position.y = top + 0.07 * s; add(rotor);
      for (const c of [0xffd23f, 0x37d67a]) {
        const blade = mesh(new RoundedBoxGeometry(0.3 * s, 0.012 * s, 0.05 * s, 2, 0.006 * s), softMat(c), 0.01 * s);
        blade.rotation.y = c === 0xffd23f ? 0 : Math.PI / 2; rotor.add(blade);
      }
      v.spin = rotor;
      break;
    }
    case 'crown': {
      const gold = softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 });
      const ring = mesh(new THREE.CylinderGeometry(0.15 * s, 0.14 * s, 0.09 * s, 40, 1, true), gold, ol);
      ring.position.y = top + 0.0 * s; add(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = mesh(new THREE.ConeGeometry(0.035 * s, 0.09 * s, 12), gold, ol);
        spike.position.set(Math.cos(a) * 0.145 * s, top + 0.08 * s, Math.sin(a) * 0.145 * s); add(spike);
        const gem = mesh(new THREE.SphereGeometry(0.018 * s, 10, 8), softMat(0xe03a5a, { clearcoat: 1 }));
        gem.position.set(Math.cos(a) * 0.15 * s, top, Math.sin(a) * 0.15 * s); add(gem);
      }
      break;
    }
    case 'brow': {
      const b = mesh(new RoundedBoxGeometry(0.32 * s, 0.06 * s, 0.1 * s, 2, 0.025 * s), softMat(0x2a2a2a), ol);
      b.position.set(0, 0.13 * s, r * 0.8); b.rotation.x = 0.25; add(b);
      break;
    }
    case 'none': break;
  }
}

function addOutfit(v: Visual, outfit: Outfit, color: number, s: number, bodyH: number, br: number) {
  const b = v.body;
  const ol = 0.018 * s;
  switch (outfit) {
    case 'overalls': {
      const denim = softMat(0x3b6fb6, { sheen: 0.6 });
      const pants = mesh(beanGeometry(br, bodyH, -1, -0.05, 1.03), denim, ol);
      b.add(pants);
      const bib = mesh(new RoundedBoxGeometry(0.26 * s, 0.22 * s, 0.05 * s, 3, 0.02 * s), denim, ol);
      bib.position.set(0, 0.02 * s, br * 0.95); bib.rotation.x = -0.15; b.add(bib);
      for (const sx of [-1, 1]) {
        const strap = mesh(new THREE.TorusGeometry(br * 1.02, 0.018 * s, 6, 30, Math.PI * 0.75), denim);
        strap.rotation.set(0, Math.PI / 2, 0); strap.position.x = sx * 0.1 * s; strap.rotateZ(Math.PI * 0.1); b.add(strap);
        const btn = mesh(new THREE.SphereGeometry(0.022 * s, 10, 8), softMat(0xffc93c, { metalness: 0.6 }));
        btn.position.set(sx * 0.09 * s, 0.11 * s, br * 1.0); b.add(btn);
      }
      break;
    }
    case 'stripes': {
      const tex = stripeTexture('#ffffff', '#' + darken(color, 0.45).getHexString(), 10);
      tex.repeat.set(1, 1.5);
      const shirt = mesh(beanGeometry(br, bodyH, -0.35, 0.72, 1.025), softMat(0xffffff, { map: tex }), ol);
      b.add(shirt);
      break;
    }
    case 'bowtie': {
      const m = softMat(0xd6372e);
      const g = new THREE.Group(); g.position.set(0, bodyH * 0.72, br * 0.62); g.rotation.x = -0.5; b.add(g);
      for (const sx of [-1, 1]) {
        const wing = mesh(new THREE.ConeGeometry(0.05 * s, 0.1 * s, 3), m, ol);
        wing.rotation.z = sx * Math.PI / 2; wing.position.x = sx * 0.05 * s; g.add(wing);
      }
      g.add(mesh(new THREE.SphereGeometry(0.025 * s, 10, 8), m, ol));
      break;
    }
    case 'cape': {
      const geo = new THREE.CylinderGeometry(br * 1.05, br * 1.5, bodyH * 1.6, 24, 1, true, Math.PI * 0.6, Math.PI * 0.8);
      const cape = mesh(geo, softMat(0xd6372e, { side: THREE.DoubleSide }), ol);
      cape.position.set(0, -bodyH * 0.1, -0.02 * s);
      b.add(cape);
      const clasp = mesh(new THREE.TorusGeometry(br * 0.9, 0.02 * s, 8, 30), softMat(0xffc93c, { metalness: 0.6 }));
      clasp.rotation.x = Math.PI / 2; clasp.position.y = bodyH * 0.72; b.add(clasp);
      break;
    }
    case 'scarf': {
      const tex = stripeTexture('#37d67a', '#ffffff', 8, true);
      const m = softMat(0xffffff, { map: tex });
      const ring = mesh(new THREE.TorusGeometry(br * 0.82, 0.055 * s, 14, 36), m, ol);
      ring.rotation.x = Math.PI / 2; ring.position.y = bodyH * 0.78; b.add(ring);
      const tail = mesh(new RoundedBoxGeometry(0.09 * s, 0.3 * s, 0.04 * s, 3, 0.02 * s), m, ol);
      tail.position.set(0.12 * s, bodyH * 0.45, br * 0.9); tail.rotation.set(-0.3, 0, 0.15); b.add(tail);
      break;
    }
    case 'belt': {
      const belt = mesh(new THREE.TorusGeometry(br * 1.005, 0.035 * s, 10, 40), softMat(0x2b2230), ol);
      belt.rotation.x = Math.PI / 2; belt.position.y = -0.12 * s; belt.scale.set(1, 1, 1.6); b.add(belt);
      const buckle = mesh(new RoundedBoxGeometry(0.1 * s, 0.08 * s, 0.03 * s, 2, 0.01 * s), softMat(0xffc93c, { metalness: 0.7, roughness: 0.25 }), ol);
      buckle.position.set(0, -0.12 * s, br * 1.02); b.add(buckle);
      break;
    }
    case 'none': break;
  }
}

// ---------- lobby previews: render a fighter in a standing pose to an image ----------

let previewRenderer: THREE.WebGLRenderer | null = null;
let previewScene: THREE.Scene;
let previewCam: THREE.PerspectiveCamera;
const previewCache = new Map<string, string>();

export function previewImage(look: Look): string {
  const key = JSON.stringify(look);
  const hit = previewCache.get(key);
  if (hit) return hit;
  if (!previewRenderer) {
    previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    previewRenderer.setPixelRatio(2);
    previewRenderer.setSize(120, 150);
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    previewScene = new THREE.Scene();
    previewScene.add(new THREE.HemisphereLight(0xffffff, 0x8877aa, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); previewScene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 1.2); rim.position.set(-3, 2, -2); previewScene.add(rim);
    previewCam = new THREE.PerspectiveCamera(30, 120 / 150, 0.1, 20);
    previewCam.position.set(0.95, 1.5, 4.1);
    previewCam.lookAt(0, 1.08, 0);
  }
  const v = buildVisual(look, 1);
  const root = new THREE.Group();
  v.body.position.set(0, P.body.y, 0);
  v.head.position.set(0, P.head.y, 0);
  v.arms.forEach((a, i) => { const sx = i ? 1 : -1; a.position.set(sx * (P.arm.sx + 0.07), P.body.y + P.arm.sy - P.arm.top + 0.02, 0); a.rotation.z = sx * 0.28; });
  v.legs.forEach((l, i) => { const sx = i ? 1 : -1; l.position.set(sx * P.leg.hx, P.body.y + P.leg.hy - P.leg.top, 0); });
  root.add(v.body, v.head, ...v.arms, ...v.legs);
  root.rotation.y = 0.35;
  previewScene.add(root);
  previewRenderer.render(previewScene, previewCam);
  const url = previewRenderer.domElement.toDataURL();
  previewScene.remove(root);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); }
  });
  previewCache.set(key, url);
  return url;
}

export { INK };
