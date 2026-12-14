// Proper looks for loose props (user request: "make the balls and squares on the maps what they're actually
// supposed to be"). Each model is centered on the prop's physics body and sized to fit its collider, which stays the
// simple ball or box underneath.
import * as THREE from 'three';
import { toyMaterial, withOutline } from './render';

function part(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, outline = 0.02) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (outline > 0) withOutline(m, outline);
  g.add(m);
  return m;
}
function lathe(pts: [number, number][], seg = 28) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
function tex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
// A bumpy, faceted lump (rocks, meatballs).
function lumpy(r: number, jitter: number, detail = 1, seed = 1) {
  const geo = new THREE.IcosahedronGeometry(r, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seen = new Map<string, number>();
  let s = seed * 9301;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let f = seen.get(k);
    if (f === undefined) { f = 1 + (rnd() - 0.5) * 2 * jitter; seen.set(k, f); }
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
  }
  geo.computeVertexNormals();
  return geo;
}

// A beach ball: colored panels between white ones.
export function beachBall(r: number, color: number) {
  const t = tex(256, 128, (c) => {
    const cols = [hex(color), '#ffffff', '#ffd23f', '#ffffff', hex(color), '#ffffff'];
    cols.forEach((col, i) => { c.fillStyle = col; c.fillRect((i * 256) / 6, 0, 256 / 6 + 1, 128); });
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 10); c.fillRect(0, 118, 256, 10);
  });
  const g = new THREE.Group();
  part(g, new THREE.SphereGeometry(r, 28, 18), toyMaterial(0xffffff, { map: t, clearcoat: 0.8 }), 0, 0, 0, 0.025);
  return g;
}

export function rock(r: number, color: number, seed = 1) {
  const g = new THREE.Group();
  const m = part(g, lumpy(r, 0.22, 1, seed), toyMaterial(color, { roughness: 0.95, clearcoat: 0, flatShading: true }), 0, 0, 0, 0.025);
  m.scale.y = 0.85;
  return g;
}

export function tomato(r: number) {
  const g = new THREE.Group();
  const body = part(g, new THREE.SphereGeometry(r, 28, 18), toyMaterial(0xd6372e, { roughness: 0.25, clearcoat: 1 }), 0, 0, 0, 0.025); body.scale.y = 0.85;
  const leaf = toyMaterial(0x3f8f2f, { roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const l = part(g, new THREE.SphereGeometry(r * 0.22, 10, 6), leaf, Math.cos(a) * r * 0.2, r * 0.83, Math.sin(a) * r * 0.2, 0);
    l.scale.set(1.4, 0.25, 0.5); l.rotation.y = -a;
  }
  part(g, new THREE.CylinderGeometry(r * 0.05, r * 0.06, r * 0.3, 8), leaf, 0, r * 0.95, 0, 0);
  return g;
}

export function olive(r: number) {
  const g = new THREE.Group();
  const body = part(g, new THREE.SphereGeometry(r, 24, 16), toyMaterial(0x6b8e23, { roughness: 0.3, clearcoat: 0.8 }), 0, 0, 0, 0.025); body.scale.set(1, 0.8, 0.8);
  const hole = part(g, new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.04, 16), toyMaterial(0xe0402a, { roughness: 0.5 }), r * 0.985, 0, 0, 0);
  hole.rotation.z = Math.PI / 2;
  return g;
}

export function meatball(r: number) {
  const g = new THREE.Group();
  part(g, lumpy(r, 0.1, 2, 7), toyMaterial(0x7a3e22, { roughness: 0.85, clearcoat: 0.1 }), 0, 0, 0, 0.025);
  const herb = toyMaterial(0x3f8f2f);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 9);
    const d = part(g, new THREE.SphereGeometry(r * 0.07, 6, 4), herb, Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r, 0);
    d.scale.y = 0.4;
  }
  return g;
}

export function bowlingBall(r: number, color: number) {
  const g = new THREE.Group();
  const marble = tex(256, 128, (c) => {
    c.fillStyle = hex(color); c.fillRect(0, 0, 256, 128);
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 3;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, i * 15); for (let x = 0; x <= 256; x += 16) c.lineTo(x, i * 15 + Math.sin(x * 0.05 + i) * 8); c.stroke(); }
  });
  part(g, new THREE.SphereGeometry(r, 32, 20), toyMaterial(0xffffff, { map: marble, roughness: 0.15, clearcoat: 1 }), 0, 0, 0, 0.025);
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
  for (const [a, b] of [[-0.22, 0.32], [0.22, 0.32], [0, -0.05]]) {
    const n = new THREE.Vector3(a, 0.75 + b * 0.3, 0.55 + b).normalize();
    const h = new THREE.Mesh(new THREE.CircleGeometry(r * (b < 0 ? 0.13 : 0.1), 16), holeMat);
    h.position.copy(n.clone().multiplyScalar(r * 1.003)); h.lookAt(n.clone().multiplyScalar(r * 2));
    g.add(h);
  }
  return g;
}

// A bowling pin, standing h tall (centered).
export function bowlingPin(h: number, wide: number) {
  const g = new THREE.Group();
  const k = h / 2.2, w = wide / 0.7;
  const prof: [number, number][] = [[0, -1.1], [0.2, -1.1], [0.3, -0.85], [0.35, -0.45], [0.3, -0.05], [0.16, 0.35], [0.13, 0.55], [0.18, 0.78], [0.19, 0.92], [0.12, 1.07], [0, 1.1]];
  const m = part(g, lathe(prof.map(([r, y]) => [r * w, y * k])), toyMaterial(0xfaf7f0, { roughness: 0.2, clearcoat: 1 }), 0, 0, 0, 0.025);
  void m;
  for (const y of [0.42, 0.5]) part(g, new THREE.CylinderGeometry(0.155 * w, 0.15 * w, 0.05 * k, 20), toyMaterial(0xd6372e, { clearcoat: 1 }), 0, y * k, 0, 0);
  return g;
}

// A pumpkin; a jack-o'-lantern if `lantern` (a glowing carved face).
export function pumpkin(r: number, lantern = false) {
  const g = new THREE.Group();
  const skin = lantern ? toyMaterial(0xff8a1f, { emissive: 0x7a2a00, emissiveIntensity: 0.45, roughness: 0.5 }) : toyMaterial(0xf08a24, { roughness: 0.55 });
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const lobe = part(g, new THREE.SphereGeometry(r * 0.55, 18, 14), skin, Math.cos(a) * r * 0.45, 0, Math.sin(a) * r * 0.45, 0.02);
    lobe.scale.set(0.8, 1.45, 0.8 * 1.25); lobe.rotation.y = -a;
  }
  part(g, new THREE.SphereGeometry(r * 0.7, 18, 14), skin, 0, 0, 0, 0).scale.y = 1.05;
  const stem = part(g, new THREE.CylinderGeometry(r * 0.07, r * 0.11, r * 0.4, 8), toyMaterial(0x5a7a2a, { roughness: 0.9 }), 0, r * 0.85, 0, 0.015);
  stem.rotation.z = 0.25;
  if (lantern) {
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd25a });
    const tri = (x: number, y: number, s: number, flip = false) => {
      const sh = new THREE.Shape(); const d = flip ? -1 : 1;
      sh.moveTo(-s, -s * 0.6 * d); sh.lineTo(s, -s * 0.6 * d); sh.lineTo(0, s * 0.7 * d); sh.closePath();
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), glow); m.position.set(x, y, r * 0.88); g.add(m);
    };
    tri(-r * 0.3, r * 0.2, r * 0.14); tri(r * 0.3, r * 0.2, r * 0.14); tri(0, -0.02 * r, r * 0.09);
    const mouth = new THREE.Shape(); const mw = r * 0.45;
    mouth.moveTo(-mw, -r * 0.18); mouth.lineTo(-mw * 0.6, -r * 0.32); mouth.lineTo(-mw * 0.3, -r * 0.24); mouth.lineTo(0, -r * 0.36); mouth.lineTo(mw * 0.3, -r * 0.24); mouth.lineTo(mw * 0.6, -r * 0.32); mouth.lineTo(mw, -r * 0.18);
    mouth.lineTo(mw * 0.5, -r * 0.27); mouth.lineTo(0, -r * 0.24); mouth.lineTo(-mw * 0.5, -r * 0.27); mouth.closePath();
    const mm = new THREE.Mesh(new THREE.ShapeGeometry(mouth), glow); mm.position.z = r * 0.9; g.add(mm);
  }
  return g;
}

export function hayBale(w: number, h: number, d: number) {
  const straw = tex(128, 128, (c) => {
    c.fillStyle = '#e8c45a'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) {
      c.strokeStyle = ['#d4a83a', '#f6dc84', '#c99a30'][i % 3]; c.lineWidth = 1 + (i % 2);
      const x = (i * 37) % 128, y = (i * 53) % 128, a = (i % 7) * 0.2 - 0.6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); c.stroke();
    }
  });
  const g = new THREE.Group();
  part(g, new THREE.BoxGeometry(w, h, d), toyMaterial(0xffffff, { map: straw, roughness: 1, clearcoat: 0 }), 0, 0, 0, 0.025);
  const twine = toyMaterial(0x8a5a2a, { roughness: 0.9, clearcoat: 0 });
  for (const x of [-w * 0.25, w * 0.25]) part(g, new THREE.BoxGeometry(0.05, h + 0.02, d + 0.02), twine, x, 0, 0, 0);
  return g;
}

export function popcorn(r: number) {
  const g = new THREE.Group();
  const puff = toyMaterial(0xfff6dc, { roughness: 0.85, clearcoat: 0 });
  part(g, new THREE.SphereGeometry(r * 0.35, 12, 8), toyMaterial(0xe0a030, { roughness: 0.6 }), 0, 0, 0, 0);
  const dirs = [[1, 0.2, 0], [-0.8, 0.4, 0.5], [0, 0.9, -0.3], [0.2, -0.7, 0.6], [-0.4, -0.3, -0.85], [0.6, 0.3, 0.8], [-0.7, 0.6, -0.4]];
  dirs.forEach(([x, y, z], i) => {
    const n = new THREE.Vector3(x, y, z).normalize(), s = r * (0.48 + (i % 3) * 0.06);
    part(g, lumpy(s, 0.12, 1, i + 3), puff, n.x * (r - s), n.y * (r - s), n.z * (r - s), 0.018);
  });
  return g;
}

export function rubberDuck(r: number) {
  const g = new THREE.Group();
  const yellow = toyMaterial(0xffd23f, { roughness: 0.2, clearcoat: 1 });
  const body = part(g, new THREE.SphereGeometry(r * 0.78, 24, 16), yellow, -r * 0.1, -r * 0.2, 0, 0.025); body.scale.set(1.25, 0.8, 1);
  const tail = part(g, new THREE.ConeGeometry(r * 0.22, r * 0.45, 12), yellow, -r * 0.95, 0.05 * r, 0, 0.02); tail.rotation.z = Math.PI / 2 + 0.6;
  part(g, new THREE.SphereGeometry(r * 0.45, 20, 14), yellow, r * 0.35, r * 0.48, 0, 0.025);
  const beak = part(g, new THREE.SphereGeometry(r * 0.2, 14, 10), toyMaterial(0xff8a1f, { roughness: 0.3, clearcoat: 0.8 }), r * 0.78, r * 0.4, 0, 0.015);
  beak.scale.set(1.3, 0.45, 1);
  const eye = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const z of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 10, 8), eye); e.position.set(r * 0.62, r * 0.6, z * r * 0.22); g.add(e); }
  return g;
}

export function cherry(r: number) {
  const g = new THREE.Group();
  part(g, new THREE.SphereGeometry(r, 28, 18), toyMaterial(0xd61f2e, { roughness: 0.15, clearcoat: 1 }), 0, 0, 0, 0.025);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, r * 0.9, 0), new THREE.Vector3(r * 0.1, r * 1.6, 0), new THREE.Vector3(r * 0.5, r * 2.0, 0));
  part(g, new THREE.TubeGeometry(curve, 12, r * 0.05, 6), toyMaterial(0x5a7a2a), 0, 0, 0, 0);
  return g;
}

export function wafer(w: number, h: number, d: number) {
  const t = tex(128, 128, (c) => {
    c.fillStyle = '#e8c07a'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#c89a52'; c.lineWidth = 5;
    for (let i = 0; i <= 128; i += 21) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); }
  });
  t.repeat.set(w / 0.6, d / 0.6);
  const g = new THREE.Group();
  part(g, new THREE.BoxGeometry(w, h, d), toyMaterial(0xffffff, { map: t, roughness: 0.8, clearcoat: 0 }), 0, 0, 0, 0.025);
  return g;
}

// Chess pieces, centered, h tall.
export function chessPiece(kind: 'king' | 'rook' | 'pawn', h: number, white: boolean) {
  const g = new THREE.Group();
  const mat = toyMaterial(white ? 0xf4efe4 : 0x2a2730, { roughness: 0.3, clearcoat: 1 });
  const k = h / 2.2, y0 = -h / 2;
  if (kind === 'pawn') {
    const q = h / 1.2;
    part(g, lathe([[0, 0], [0.5, 0], [0.5, 0.12], [0.36, 0.2], [0.22, 0.5], [0.18, 0.66], [0.3, 0.7], [0.18, 0.76]].map(([r, y]) => [r * q, y0 + y * q])), mat, 0, 0, 0, 0.025);
    part(g, new THREE.SphereGeometry(0.25 * q, 20, 14), mat, 0, y0 + 0.95 * q, 0, 0.025);
    return g;
  }
  if (kind === 'rook') {
    part(g, lathe([[0, 0], [0.5, 0], [0.5, 0.2], [0.38, 0.32], [0.32, 1.5], [0.44, 1.62], [0.44, 1.9], [0, 1.9]].map(([r, y]) => [r * k, y0 + y * k])), mat, 0, 0, 0, 0.025);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      part(g, new THREE.BoxGeometry(0.22 * k, 0.3 * k, 0.22 * k), mat, Math.cos(a) * 0.32 * k, y0 + 2.05 * k, Math.sin(a) * 0.32 * k, 0.02);
    }
    return g;
  }
  part(g, lathe([[0, 0], [0.5, 0], [0.5, 0.2], [0.36, 0.3], [0.24, 1.3], [0.38, 1.4], [0.24, 1.48], [0.36, 1.75], [0, 1.8]].map(([r, y]) => [r * k, y0 + y * k])), mat, 0, 0, 0, 0.025);
  const gold = toyMaterial(0xffc93c, { metalness: 0.6, roughness: 0.3 });
  part(g, new THREE.BoxGeometry(0.1 * k, 0.4 * k, 0.1 * k), gold, 0, y0 + 2.0 * k, 0, 0.015);
  part(g, new THREE.BoxGeometry(0.3 * k, 0.1 * k, 0.1 * k), gold, 0, y0 + 2.05 * k, 0, 0.015);
  return g;
}

// An old junkyard car, fitting a w (x) by h by d box.
export function junkCar(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  const paint = toyMaterial(color, { roughness: 0.45, clearcoat: 0.5 });
  const rust = toyMaterial(0x8a4a24, { roughness: 1, clearcoat: 0 });
  const wr = h * 0.27;
  part(g, new THREE.BoxGeometry(w, h * 0.42, d * 0.92), paint, 0, -h * 0.5 + wr + h * 0.12, 0, 0.025);
  part(g, new THREE.BoxGeometry(w * 0.52, h * 0.34, d * 0.84), paint, -w * 0.05, -h * 0.5 + wr + h * 0.5, 0, 0.025);
  const glass = toyMaterial(0x9fd8ff, { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.7 });
  for (const sz of [-1, 1]) part(g, new THREE.PlaneGeometry(w * 0.42, h * 0.22), glass, -w * 0.05, -h * 0.5 + wr + h * 0.52, sz * (d * 0.42 + 0.005), 0).rotation.y = sz < 0 ? Math.PI : 0;
  part(g, new THREE.PlaneGeometry(d * 0.7, h * 0.24), glass, w * 0.21 + 0.005, -h * 0.5 + wr + h * 0.52, 0, 0).rotation.y = Math.PI / 2;
  const tire = toyMaterial(0x1e1e24, { roughness: 0.9, clearcoat: 0 }), hub = toyMaterial(0xb8c0cc, { metalness: 0.6, roughness: 0.3 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = part(g, new THREE.CylinderGeometry(wr, wr, d * 0.16, 16), tire, sx * w * 0.32, -h * 0.5 + wr, sz * d * 0.42, 0.015); t.rotation.x = Math.PI / 2;
    const hb = part(g, new THREE.CylinderGeometry(wr * 0.45, wr * 0.45, d * 0.17, 12), hub, sx * w * 0.32, -h * 0.5 + wr, sz * d * 0.42, 0); hb.rotation.x = Math.PI / 2;
  }
  const lamp = toyMaterial(0xfff1a8, { emissive: 0x554400, emissiveIntensity: 0.4 });
  for (const sz of [-1, 1]) part(g, new THREE.SphereGeometry(h * 0.07, 10, 8), lamp, w / 2, -h * 0.5 + wr + h * 0.16, sz * d * 0.3, 0);
  // Rust patches.
  part(g, new THREE.BoxGeometry(w * 0.2, h * 0.15, 0.02), rust, -w * 0.3, -h * 0.5 + wr + h * 0.15, d * 0.46 + 0.01, 0);
  part(g, new THREE.BoxGeometry(w * 0.12, 0.02, d * 0.3), rust, w * 0.3, -h * 0.5 + wr + h * 0.33 + 0.01, 0, 0);
  return g;
}

// A pirate treasure chest, fitting a w by h by d box.
export function treasureChest(w: number, h: number, d: number) {
  const g = new THREE.Group();
  const wood = toyMaterial(0x8a5a2a, { roughness: 0.8, clearcoat: 0 }), gold = toyMaterial(0xffc93c, { metalness: 0.7, roughness: 0.25 });
  const base = h - d / 2;
  part(g, new THREE.BoxGeometry(w, base, d), wood, 0, -h / 2 + base / 2, 0, 0.025);
  const lid = part(g, new THREE.CylinderGeometry(d / 2, d / 2, w, 20, 1, false, 0, Math.PI), wood, 0, -h / 2 + base, 0, 0.025);
  lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2;
  for (const x of [-w * 0.35, w * 0.35]) {
    part(g, new THREE.BoxGeometry(0.08, base + 0.01, d + 0.02), gold, x, -h / 2 + base / 2, 0, 0);
    const band = part(g, new THREE.CylinderGeometry(d / 2 + 0.01, d / 2 + 0.01, 0.08, 20, 1, false, 0, Math.PI), gold, x, -h / 2 + base, 0, 0);
    band.rotation.z = Math.PI / 2; band.rotation.y = Math.PI / 2;
  }
  part(g, new THREE.BoxGeometry(0.16, 0.2, 0.06), gold, 0, -h / 2 + base, d / 2 + 0.02, 0);
  return g;
}

// A crystal ball (Haunted Mansion) or a ball of glowing slime (The Crypt).
export function glowBall(r: number, color: number, slime = false) {
  const g = new THREE.Group();
  if (slime) {
    part(g, lumpy(r, 0.08, 2, 5), toyMaterial(color, { emissive: color, emissiveIntensity: 0.35, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }), 0, 0, 0, 0.025);
  } else {
    part(g, new THREE.SphereGeometry(r, 32, 20), toyMaterial(color, { emissive: color, emissiveIntensity: 0.25, roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.6 }), 0, 0, 0, 0.025);
    part(g, new THREE.SphereGeometry(r * 0.45, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }), 0, 0, 0, 0);
  }
  return g;
}

// A gumball (Candy Kingdom): shiny with a white swirl.
export function gumball(r: number, color: number) {
  const t = tex(256, 128, (c) => {
    c.fillStyle = hex(color); c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#ffffff'; c.lineWidth = 10;
    for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(i * 48, 0); c.lineTo(i * 48 + 128, 128); c.stroke(); }
  });
  const g = new THREE.Group();
  part(g, new THREE.SphereGeometry(r, 28, 18), toyMaterial(0xffffff, { map: t, roughness: 0.1, clearcoat: 1 }), 0, 0, 0, 0.025);
  return g;
}
