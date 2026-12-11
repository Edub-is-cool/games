import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Quality = 'low' | 'medium' | 'high';

export class Renderer {
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight; // soft light from the camera's side so faces in shadow stay readable
  private shadowHalf = 22;
  hemi: THREE.HemisphereLight;
  composer!: EffectComposer;
  ao?: GTAOPass;
  bloom?: UnrealBloomPass;
  quality: Quality;
  sky: THREE.Mesh;
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camDist = 16;
  static DEFAULT_CAM = new THREE.Vector3(0, 0.78, 1).normalize();
  camMinY = -2; // the camera won't follow the action lower than this (an arena can change it)
  camDir = Renderer.DEFAULT_CAM.clone(); // which way the camera looks from (an arena can change it)
  private shake = 0;

  constructor(container: HTMLElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    container.appendChild(this.labels.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    this.camera.position.set(0, 12, 16);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b5a48, 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    this.sun.position.set(12, 22, 9);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera;
    sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 80;
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(0xe6eeff, 0.4);
    this.scene.add(this.fill, this.fill.target);

    this.sky = makeSky();
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(0xbfe3ff, 60, 190);

    this.applyQuality(quality);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setSky(top: number, bottom: number, fog: number) {
    const m = this.sky.material as THREE.ShaderMaterial;
    m.uniforms.top.value.set(top);
    m.uniforms.bottom.value.set(bottom);
    (this.scene.fog as THREE.Fog).color.set(fog);
  }

  applyQuality(q: Quality) {
    this.quality = q;
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1);
    this.renderer.setPixelRatio(dpr);
    const size = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    (this.sun.shadow as any).map = null;
    // Soft-edged shadows on medium and high.
    this.renderer.shadowMap.type = q === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.sun.shadow.radius = q === 'high' ? 3 : 2;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = undefined; this.bloom = undefined;
    if (q === 'high') {
      this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
      this.ao.updateGtaoMaterial({ radius: 0.5, distanceFallOff: 1, thickness: 1, scale: 1 });
      this.ao.blendIntensity = 0.8;
      this.composer.addPass(this.ao);
    }
    if (q !== 'low') {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.45, 1.5);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    if (q !== 'low') this.composer.addPass(new ShaderPass(GRADE)); // a little extra color and a soft vignette
    if (q !== 'low') this.composer.addPass(new SMAAPass());
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.labels.setSize(w, h);
  }

  addShake(amount: number) { this.shake = Math.min(1.2, this.shake + amount); }

  // Frame every point in `focus`, zooming out as they spread apart.
  updateCamera(focus: THREE.Vector3[], dt: number, minDist = 9, snap = false) {
    const c = new THREE.Vector3();
    if (focus.length) {
      for (const p of focus) c.add(p);
      c.divideScalar(focus.length);
    }
    // Spread across the screen (side to side) and in depth (toward / away from the camera, counted extra).
    const fwd = new THREE.Vector3(this.camDir.x, 0, this.camDir.z).normalize(), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let spread = 0;
    for (const p of focus) { const d = p.clone().sub(c); spread = Math.max(spread, Math.hypot(d.dot(side), d.dot(fwd) * 1.4)); }
    const dist = THREE.MathUtils.clamp(minDist + spread * 1.2, minDist, 30);
    const k = snap ? 1 : 1 - Math.exp(-dt * 2.2);
    c.y = Math.max(c.y, this.camMinY);
    this.camTarget.lerp(c, k);
    this.camDist += (dist - this.camDist) * k;
    const dir = this.camDir;
    this.camera.position.copy(this.camTarget).addScaledVector(dir, this.camDist);
    if (this.shake > 0) {
      const s = this.shake * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.shake = Math.max(0, this.shake - dt * 3);
    }
    this.camera.lookAt(this.camTarget.x, this.camTarget.y + 0.8, this.camTarget.z);
    // Keep the sun's shadow box around the action, and only as big as needed (tighter = sharper shadows).
    this.sun.position.set(this.camTarget.x + 12, this.camTarget.y + 22, this.camTarget.z + 9);
    this.sun.target.position.copy(this.camTarget);
    const half = THREE.MathUtils.clamp(this.camDist * 1.15, 10, 26);
    if (Math.abs(half - this.shadowHalf) > 0.5) {
      this.shadowHalf = half;
      const sc = this.sun.shadow.camera;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix();
    }
    // Fill light comes from behind the camera.
    this.fill.position.copy(this.camera.position).add(new THREE.Vector3(0, 4, 0));
    this.fill.target.position.copy(this.camTarget);
  }

  render() {
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render();
    this.labels.render(this.scene, this.camera);
  }
}

function makeSky() {
  const geo = new THREE.SphereGeometry(300, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(0x4f9cff) }, bottom: { value: new THREE.Color(0xd8f0ff) } },
    vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vPos;
      void main(){ float h = clamp(vPos.y*1.6+0.55,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.7)),1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

// ---------- shared helpers for building good-looking meshes ----------

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1426, side: THREE.BackSide });

// Adds an "inverted hull" outline to a mesh: a slightly larger back-face copy in dark ink.
export function withOutline(mesh: THREE.Mesh, thickness = 0.035): THREE.Mesh {
  const geo = mesh.geometry.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) + nrm.getX(i) * thickness, pos.getY(i) + nrm.getY(i) * thickness, pos.getZ(i) + nrm.getZ(i) * thickness);
  }
  const o = new THREE.Mesh(geo, outlineMat);
  o.castShadow = false;
  mesh.add(o);
  return mesh;
}

export function toyMaterial(color: number | THREE.Color, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.35, ...opts });
}

// A soft checker/noise canvas texture so big surfaces aren't flat.
export function patternTexture(a: string, b: string, cells = 8, noise = 0.06, style: 'checker' | 'planks' | 'tiles' = 'checker') {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d')!;
  g.fillStyle = a; g.fillRect(0, 0, s, s);
  const c = s / cells;
  g.fillStyle = b;
  if (style === 'checker') {
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) if ((x + y) % 2) g.fillRect(x * c, y * c, c, c);
  } else if (style === 'planks') {
    for (let y = 0; y < cells; y++) {
      g.fillStyle = y % 2 ? b : a; g.fillRect(0, y * c, s, c);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y * c, s, 2);
      const off = (y * 97) % s; g.fillRect(off, y * c, 2, c);
    }
  } else {
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
      g.fillStyle = (x * 7 + y * 3) % 5 === 0 ? b : a; g.fillRect(x * c + 1, y * c + 1, c - 2, c - 2);
    }
  }
  const img = g.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * noise;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------- particles: hit stars, dust puffs, splashes ----------

interface Particle { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; max: number; spin: number; grav: number; grow: number; }

export class Particles {
  private list: Particle[] = [];
  private starGeo = new THREE.OctahedronGeometry(0.11, 0);
  private puffGeo = new THREE.SphereGeometry(0.16, 10, 8);
  constructor(private scene: THREE.Scene) {}

  burst(pos: THREE.Vector3, color: number, count = 10, speed = 4, kind: 'star' | 'puff' = 'star') {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
      const mesh = new THREE.Mesh(kind === 'star' ? this.starGeo : this.puffGeo, mat);
      mesh.position.copy(pos);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      const max = kind === 'star' ? 0.45 + Math.random() * 0.3 : 0.6 + Math.random() * 0.4;
      this.list.push({ mesh, vel: v, life: max, max, spin: (Math.random() - 0.5) * 20, grav: kind === 'star' ? 9 : -0.5, grow: kind === 'star' ? 0 : 1.6 });
      this.scene.add(mesh);
    }
  }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.list.splice(i, 1);
        continue;
      }
      p.vel.y -= p.grav * dt;
      p.vel.multiplyScalar(1 - dt * 1.5);
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.y += p.spin * dt;
      const t = p.life / p.max;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, t * 2);
      p.mesh.scale.setScalar(p.grow ? 1 + (1 - t) * p.grow : t * 0.7 + 0.3);
    }
  }

  clear() {
    for (const p of this.list) { this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose(); }
    this.list = [];
  }
}

// Color grade (after tone mapping): a touch more saturation and contrast, and a soft vignette.
const GRADE = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: 1.1 }, contrast: { value: 1.05 }, vignette: { value: 0.22 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float vignette; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      vec3 col = mix(vec3(l), c.rgb, saturation);
      col = (col - 0.5) * contrast + 0.5;
      vec2 d = vUv - 0.5;
      col *= 1.0 - vignette * smoothstep(0.35, 0.85, length(d * vec2(1.25, 1.0)));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};
