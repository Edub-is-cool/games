import { KIND_STATS } from './fighter';
// Online: what a joined player sees. The host runs the real match; this draws the same arena
// and fighters from the host's snapshots (smoothed), plus the host's effects, sounds and HUD.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Physics } from './physics';
import { ARENAS, ArenaInstance, setTeamTint } from './arenas';
import { Renderer, Particles } from './render';
import { buildVisual, setWear, Visual } from './cosmetics';
import type { FighterSpec } from './fighter';
import type { Match } from './game';
import { showBanner, feedLog, showAlert, TEAM_COLORS } from './game';
import { makeFlag, waveFlag, pulseBase, disposeFlag, FlagMesh } from './ctf';
import { namesHeld } from './input';
import { sfx } from './sfx';
import type { Msg } from './net';

// ---------- snapshot format (host → players), Float32Array ----------
// [simT, fighterCount, (id, flags, 6 parts × (x y z qx qy qz qw))..., propCount, (x y z qx qy qz qw)...]
// flags: 1 = in the round, 2 = knocked out, 4 = grip running low

export function buildSnapshot(m: Match): ArrayBuffer {
  const fighters = m.fighters.filter((f) => !f.removed);
  const props = m.arena.props;
  const movers = m.arena.movers ?? [];
  const extra = m.arena.netState?.() ?? [];
  const out = new Float32Array(5 + fighters.length * 44 + props.length * 7 + movers.length * 7 + extra.length);
  let o = 0;
  out[o++] = m.simT;
  out[o++] = fighters.length;
  for (const f of fighters) {
    out[o++] = f.id;
    // flags: 1 in the round, 2 knocked out, 4 grip low; bits 3-5 knockouts this round (max 7); bits 6-9 daze (0-15).
    out[o++] = (f.alive ? 1 : 0) | (f.isKO() ? 2 : 0) | (f.grip < 35 && f.holdingAnything() ? 4 : 0) | (Math.min(7, f.koCount) << 3) | (Math.round(Math.min(100, f.daze) / 100 * 15) << 6);
    for (const p of f.parts) {
      const t = p.rb.translation(), q = p.rb.rotation();
      out[o++] = t.x; out[o++] = t.y; out[o++] = t.z;
      out[o++] = q.x; out[o++] = q.y; out[o++] = q.z; out[o++] = q.w;
    }
  }
  out[o++] = props.length;
  for (const p of props) {
    const t = p.rb.translation(), q = p.rb.rotation();
    out[o++] = t.x; out[o++] = t.y; out[o++] = t.z;
    out[o++] = q.x; out[o++] = q.y; out[o++] = q.z; out[o++] = q.w;
  }
  out[o++] = movers.length;
  for (const mv of movers) {
    out[o++] = mv.position.x; out[o++] = mv.position.y; out[o++] = mv.position.z;
    out[o++] = mv.quaternion.x; out[o++] = mv.quaternion.y; out[o++] = mv.quaternion.z; out[o++] = mv.quaternion.w;
  }
  out[o++] = extra.length; // extra arena state (e.g. which spleef blocks are broken)
  for (const v of extra) out[o++] = v;
  return out.buffer;
}

interface Snap { at: number; simT: number; fighters: Map<number, { flags: number; parts: Float32Array }>; props: Float32Array[]; movers: Float32Array[]; extra: number[]; }

function parse(buf: ArrayBuffer): Snap {
  const d = new Float32Array(buf);
  let o = 0;
  const simT = d[o++];
  const n = d[o++];
  const fighters = new Map<number, { flags: number; parts: Float32Array }>();
  for (let i = 0; i < n; i++) {
    const id = d[o++], flags = d[o++];
    fighters.set(id, { flags, parts: d.slice(o, o + 42) });
    o += 42;
  }
  const np = d[o++];
  const props: Float32Array[] = [];
  for (let i = 0; i < np; i++) { props.push(d.slice(o, o + 7)); o += 7; }
  const nm = o < d.length ? d[o++] : 0;
  const movers: Float32Array[] = [];
  for (let i = 0; i < nm; i++) { movers.push(d.slice(o, o + 7)); o += 7; }
  const ne = o < d.length ? d[o++] : 0;
  const extra = Array.from(d.slice(o, o + ne));
  return { at: performance.now(), simT, fighters, props, movers, extra };
}

class FighterView {
  parts: THREE.Group[];
  visual: Visual;
  label: CSS2DObject;
  alive = true;
  ko = false;
  lowGrip = false;
  pos = new THREE.Vector3();
  dazeBar: HTMLElement;
  constructor(public id: number, public spec: FighterSpec, scene: THREE.Scene) {
    const s = KIND_STATS[spec.kind ?? 'normal'].s;
    this.visual = buildVisual({ color: spec.color, hat: spec.hat ?? 'none', face: spec.face ?? 'happy', outfit: spec.outfit ?? 'none', bottom: spec.bottom, gloves: spec.gloves, suit: spec.suit, facial: spec.facial, kind: spec.kind }, s);
    const v = this.visual;
    this.parts = [v.body, v.head, v.arms[0], v.arms[1], v.legs[0], v.legs[1]];
    for (const p of this.parts) { p.visible = false; scene.add(p); }
    const el = document.createElement('div');
    el.className = 'nametag';
    el.innerHTML = `<span class="nt-name"></span><div class="nt-daze"><i></i></div>`;
    el.querySelector('.nt-name')!.textContent = spec.name;
    this.dazeBar = el.querySelector('.nt-daze i') as HTMLElement;
    el.style.setProperty('--c', '#' + spec.color.toString(16).padStart(6, '0'));
    this.label = new CSS2DObject(el);
    this.label.position.set(0, 0.62 * s, 0);
    this.label.visible = false;
    v.head.add(this.label);
  }
  dispose(scene: THREE.Scene) {
    this.visual.head.remove(this.label);
    this.label.element.remove();
    for (const p of this.parts) {
      scene.remove(p);
      p.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    }
  }
}

const DELAY = 90; // ms: draw slightly in the past so there are always two snapshots to blend between

export class NetView {
  physics: Physics | null = null;
  arena: ArenaInstance | null = null;
  views = new Map<number, FighterView>();
  particles: Particles;
  snaps: Snap[] = [];
  simT = 0;
  private qa = new THREE.Quaternion();
  private qb = new THREE.Quaternion();
  private noFx = { shake() {}, hazardHit() {}, announce() {}, feed() {}, achieve() {}, toGrave() {}, splash() {}, burst() {}, eliminate() {}, roundTime: () => 0, sound() {}, draw() {}, horde: () => false, calm: () => false };

  constructor(public r: Renderer) {
    this.particles = new Particles(r.scene);
    document.getElementById('hud')!.classList.remove('hidden');
  }

  onMessage(m: Msg) {
    switch (m.t) {
      case 'round': setTeamTint(m.c); this.buildArena(m.arena); break;
      case 'spawn': {
        this.views.get(m.id)?.dispose(this.r.scene);
        this.views.set(m.id, new FighterView(m.id, m.spec, this.r.scene));
        break;
      }
      case 'grave': { // someone joined the Grave team (Spooky Graveyard): gray now
        const v = this.views.get(m.id); if (v) { v.visual.main.color.setHex(m.color); v.visual.light.color.setHex(0xb8bcc4); }
        break;
      }
      case 'rename': { // someone took over a bot: its name tag shows their name and color now
        const el = this.views.get(m.id)?.label.element;
        if (el) { el.querySelector('.nt-name')!.textContent = m.name; el.style.setProperty('--c', '#' + Number(m.color).toString(16).padStart(6, '0')); }
        break;
      }
      case 'fx': { const a = m.a; this.particles.burst(new THREE.Vector3(a[0], a[1], a[2]), a[3], a[4], a[5], a[6]); break; }
      case 'snd': (sfx as any)[m.name]?.(...(m.args ?? [])); break;
      case 'shake': this.r.addShake(m.n); break;
      case 'banner': showBanner(m.text, m.cls); break;
      case 'feed': feedLog(m.text, !!m.minor); break;
      case 'alert': showAlert(m.text, !!m.snd); break;
      case 'hud': document.getElementById('hud')!.innerHTML = m.html; break;
      case 'zone': this.showZone(m); break;
      case 'flags': this.showFlags(m); break;
    }
  }

  onSnapshot(buf: ArrayBuffer) {
    this.snaps.push(parse(buf));
    if (this.snaps.length > 12) this.snaps.shift();
  }

  // King of the Hill: draw the hill where the host says, in its current color (k: 0 empty, 1 contested, 2 held).
  private zone: THREE.Group | null = null;
  private zoneMats: THREE.MeshBasicMaterial[] = [];
  private zoneK = 0;
  private showZone(m: Msg) {
    if (!this.zone) {
      const g = new THREE.Group();
      const ring = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      const col = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
      const rm = new THREE.Mesh(new THREE.RingGeometry(m.r - 0.18, m.r, 48), ring); rm.rotation.x = -Math.PI / 2; rm.position.y = 0.06; g.add(rm);
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(m.r, m.r, 3, 48, 1, true), col); cm.position.y = 1.5; g.add(cm);
      this.r.scene.add(g); this.zone = g; this.zoneMats = [ring, col];
    }
    this.zone.position.set(m.x, m.y, m.z);
    for (const mt of this.zoneMats) mt.color.setHex(m.c);
    this.zoneK = m.k;
    this.zoneMats[1].opacity = m.k ? 0.2 : 0.1;
  }
  // Capture the Flag: the two flags and bases where the host says (state 0 home, 1 carried, 2 dropped).
  private flagMeshes: FlagMesh[] = [];
  private flagStates = [0, 0];
  private showFlags(m: Msg) {
    if (!this.flagMeshes.length) this.flagMeshes = [0, 1].map((t) => makeFlag(m.c?.[t] ?? TEAM_COLORS[t], this.r.scene));
    this.flagMeshes.forEach((fm, t) => {
      fm.base.position.set(m.b[t * 3], m.b[t * 3 + 1], m.b[t * 3 + 2]);
      const o = t * 5;
      fm.group.position.set(m.f[o], m.f[o + 1], m.f[o + 2]);
      this.flagStates[t] = m.f[o + 3];
      fm.group.rotation.z = m.f[o + 3] === 1 ? 0.35 : 0;
      if (m.f[o + 3] === 1) fm.group.rotation.y = m.f[o + 4];
    });
  }
  private clearFlags() { for (const fm of this.flagMeshes) disposeFlag(fm, this.r.scene); this.flagMeshes = []; }

  private clearZone() {
    if (!this.zone) return;
    this.r.scene.remove(this.zone);
    this.zone.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) mm.geometry.dispose(); });
    for (const mt of this.zoneMats) mt.dispose();
    this.zone = null; this.zoneMats = [];
  }

  private buildArena(id: string) {
    this.clearWorld();
    const def = ARENAS.find((a) => a.id === id) ?? ARENAS[0];
    this.physics = new Physics();
    this.arena = def.build(this.physics, this.r.scene);
    this.r.setSky(...def.sky);
    this.r.camDir.copy(this.arena.cameraDir ?? Renderer.DEFAULT_CAM);
    this.r.camMinY = this.arena.camMinY ?? -2;
    this.snaps = [];
  }

  private clearWorld() {
    this.clearZone();
    this.clearFlags();
    for (const v of this.views.values()) v.dispose(this.r.scene);
    this.views.clear();
    this.arena?.dispose();
    this.physics?.free();
    this.arena = null; this.physics = null;
    this.particles.clear();
  }

  update(dt: number) {
    if (!this.arena || !this.physics) { this.r.render(); return; }
    const ft = performance.now() / 1000;
    this.flagMeshes.forEach((fm, t) => { waveFlag(fm, ft, this.flagStates[t] === 1); pulseBase(fm, ft, this.flagStates[t] === 0); });
    const renderAt = performance.now() - DELAY;
    // Find the two snapshots around renderAt.
    let a = this.snaps[0], b = this.snaps[0];
    for (let i = 0; i < this.snaps.length - 1; i++) {
      if (this.snaps[i].at <= renderAt && this.snaps[i + 1].at >= renderAt) { a = this.snaps[i]; b = this.snaps[i + 1]; break; }
      if (this.snaps[i + 1].at < renderAt) { a = b = this.snaps[i + 1]; }
    }
    if (a && b) {
      const k = b.at > a.at ? THREE.MathUtils.clamp((renderAt - a.at) / (b.at - a.at), 0, 1) : 1;
      this.simT = a.simT + (b.simT - a.simT) * k;
      for (const [id, v] of this.views) {
        const fa = a.fighters.get(id), fb = b.fighters.get(id) ?? fa;
        if (!fa || !fb) { for (const p of v.parts) p.visible = false; continue; }
        v.alive = !!(fb.flags & 1); v.ko = !!(fb.flags & 2); v.lowGrip = !!(fb.flags & 4);
        setWear(v.visual, (fb.flags >> 3) & 7); // knockout damage marks
        if (v.label.visible) { v.dazeBar.style.width = `${v.ko ? 100 : Math.round(((fb.flags >> 6) & 15) / 15 * 100)}%`; v.dazeBar.classList.toggle('ko', v.ko); }
        v.parts.forEach((p, i) => {
          const o = i * 7, A = fa.parts, B = fb.parts;
          p.visible = true;
          p.position.set(A[o] + (B[o] - A[o]) * k, A[o + 1] + (B[o + 1] - A[o + 1]) * k, A[o + 2] + (B[o + 2] - A[o + 2]) * k);
          this.qa.set(A[o + 3], A[o + 4], A[o + 5], A[o + 6]);
          this.qb.set(B[o + 3], B[o + 4], B[o + 5], B[o + 6]);
          p.quaternion.slerpQuaternions(this.qa, this.qb, k);
        });
        v.pos.copy(v.parts[0].position);
        v.visual.hand.emissive.setHex(0xff2020);
        v.visual.hand.emissiveIntensity = v.lowGrip ? 0.5 + 0.5 * Math.sin(performance.now() / 70) : 0;
        if (v.visual.spin) v.visual.spin.rotation.y += dt * 8;
      }
      const props = this.arena.props;
      props.forEach((pr, i) => {
        const A = a.props[i], B = b.props[i] ?? A;
        if (!A) return;
        pr.mesh.visible = A[1] < 400; // a broken prop is parked far above by the host
        pr.mesh.position.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
        this.qa.set(A[3], A[4], A[5], A[6]); this.qb.set(B[3], B[4], B[5], B[6]);
        pr.mesh.quaternion.slerpQuaternions(this.qa, this.qb, k);
      });
    }
    // Moving parts of the arena (press, hatch, rafts, fans, water) follow the host's clock.
    this.arena.update(dt, this.simT, [], this.noFx);
    const latest = this.snaps[this.snaps.length - 1];
    if (latest?.extra.length) this.arena.applyNetState?.(latest.extra);
    // Sharks go where the host says (after the arena's own update so ours aren't overwritten).
    const mv = this.arena.movers ?? [];
    if (a && b) {
      const k = b.at > a.at ? THREE.MathUtils.clamp((renderAt - a.at) / (b.at - a.at), 0, 1) : 1;
      mv.forEach((m, i) => {
        const A = a.movers[i], B = b.movers[i] ?? A;
        if (!A) return;
        m.position.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
        this.qa.set(A[3], A[4], A[5], A[6]); this.qb.set(B[3], B[4], B[5], B[6]);
        m.quaternion.slerpQuaternions(this.qa, this.qb, k);
      });
    }
    this.physics.step();
    this.particles.update(dt);
    if (this.zone) { this.zone.rotation.y += dt * 0.5; this.zoneMats[0].opacity = this.zoneK === 1 ? 0.55 + 0.45 * Math.sin(performance.now() / 70) : this.zoneK ? 0.95 : 0.75; }
    const show = namesHeld();
    let focus: THREE.Vector3[] = [];
    for (const v of this.views.values()) {
      v.label.visible = show && v.alive;
      if (v.alive && v.pos.y > this.arena.killY + 2) focus.push(v.pos);
    }
    if (!focus.length) focus = [this.arena.center.clone()];
    this.r.updateCamera(focus, dt);
    this.r.render();
  }

  dispose() {
    this.clearWorld();
    showBanner('');
    document.getElementById('hud')!.innerHTML = '';
    document.getElementById('feed')!.innerHTML = '';
    document.getElementById('alerts')!.innerHTML = '';
  }
}
