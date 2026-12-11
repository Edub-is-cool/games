// Capture the Flag: the flag and base meshes, shared by the match (host) and online players' screens (NetView).
import * as THREE from 'three';
import { toyMaterial, withOutline } from './render';

export interface FlagMesh { group: THREE.Group; cloth: THREE.Mesh; base: THREE.Group; baseMat: THREE.MeshBasicMaterial; glowMat: THREE.MeshBasicMaterial; }

// A team flag (a pole with a waving cloth in the team color) and its base pad (a glowing ring on the ground).
export function makeFlag(color: number, scene: THREE.Scene): FlagMesh {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 10), toyMaterial(0xf2f2f2, { metalness: 0.5, roughness: 0.3 }));
  pole.position.y = 1.15; pole.castShadow = true; withOutline(pole, 0.015); group.add(pole);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), toyMaterial(0xffc93c, { metalness: 0.8, roughness: 0.2 }));
  tip.position.y = 2.35; group.add(tip);
  const geo = new THREE.PlaneGeometry(1.15, 0.72, 10, 4); geo.translate(0.6, 0, 0);
  const cloth = new THREE.Mesh(geo, toyMaterial(color, { side: THREE.DoubleSide, roughness: 0.6, clearcoat: 0 }));
  cloth.position.y = 1.9; cloth.castShadow = true; group.add(cloth);
  // A little star on the cloth so it reads as a flag from far away.
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.14, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  star.position.set(0.55, 0, 0.01); cloth.add(star);
  (cloth.geometry as THREE.BufferGeometry).userData.rest = (cloth.geometry.attributes.position.array as Float32Array).slice();
  scene.add(group);

  const base = new THREE.Group();
  const baseMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40), baseMat); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; base.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.0, 48), glowMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; base.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 4, 40, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 2; base.add(beam);
  scene.add(base);
  return { group, cloth, base, baseMat, glowMat };
}

// Flutter the cloth (a wave running out along it). `carried`: it streams out more.
export function waveFlag(fm: FlagMesh, t: number, carried: boolean) {
  const pos = fm.cloth.geometry.attributes.position as THREE.BufferAttribute;
  const rest = (fm.cloth.geometry as THREE.BufferGeometry).userData.rest as Float32Array;
  const amp = carried ? 0.14 : 0.08;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3];
    pos.setZ(i, Math.sin(x * 5 - t * (carried ? 11 : 6)) * amp * x);
  }
  pos.needsUpdate = true;
}

// The base pad pulses while its flag is away from home.
export function pulseBase(fm: FlagMesh, t: number, home: boolean) {
  fm.glowMat.opacity = home ? 0.9 : 0.35 + 0.35 * (Math.sin(t * 8) > 0 ? 1 : 0);
  fm.baseMat.opacity = home ? 0.35 : 0.15;
}

export function disposeFlag(fm: FlagMesh, scene: THREE.Scene) {
  for (const o of [fm.group, fm.base]) {
    scene.remove(o);
    o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
