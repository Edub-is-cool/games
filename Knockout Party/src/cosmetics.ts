// How a fighter looks: body shape, faces, hats, outfits and shoes. Used both in the
// match (attached to the physics parts) and for the 3D previews in the lobby.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toyMaterial, withOutline } from './render';

// Body plan (meters, feet at y = 0). The physics uses the same numbers.
export const P = {
  body: { r: 0.3, half: 0.15, y: 0.97, mass: 4 },
  head: { r: 0.26, y: 1.62, mass: 1, neckBody: 0.42, neckHead: -0.23 },
  arm: { r: 0.085, half: 0.17, mass: 0.45, sx: 0.36, sy: 0.18, top: 0.255 },
  leg: { r: 0.11, half: 0.13, mass: 0.7, hx: 0.14, hy: -0.42, top: 0.24 },
};

export type Hat = 'none' | 'party' | 'cap' | 'beanie' | 'bow' | 'tophat' | 'cowboy' | 'headphones' | 'viking' | 'chef' | 'flower' | 'propeller' | 'crown' | 'brow' | 'hardhat' | 'wizard' | 'pirate' | 'helmet' | 'bunny' | 'halo' | 'bucket' | 'laurel' | 'pilot' | 'sharkfin' | 'cheese' | 'safari' | 'robodome' | 'flytrap' | 'mystery' | 'plunger' | 'mushroom' | 'cactus' | 'owl' | 'dragon' | 'knighthelm' | 'pinball' | 'toast' | 'teddy' | 'vinyl' | 'balloon' | 'trophy' | 'sweatband' | 'flame' | 'clover' | 'pennant'
  | 'santa' | 'beret' | 'antennae' | 'jester' | 'unicorn' | 'gradcap' | 'tiara';
export type Face = 'happy' | 'grin' | 'cool' | 'angry' | 'sleepy' | 'surprised' | 'pacifier' | 'starry' | 'goon' | 'goonlash' | 'wink' | 'tongue' | 'monocle' | 'hearts' | 'nerd';
// "Outfit" is the top (upper body) slot.
export type Outfit = 'none' | 'tshirt' | 'hoodie' | 'jersey' | 'tank' | 'sweater' | 'hawaiian' | 'vest' | 'apron' | 'labcoat' | 'tux' | 'raincoat' | 'overalls' | 'stripes' | 'bowtie' | 'cape' | 'scarf' | 'belt' | 'safety' | 'armor' | 'royalcape' | 'leather' | 'argyle' | 'poncho' | 'barrel' | 'necktie';
export type Bottom = 'none' | 'jeans' | 'shorts' | 'sweats' | 'cargo' | 'trunks' | 'skirt' | 'tutu' | 'plaid' | 'disco' | 'pajamas' | 'camo' | 'rainbow' | 'bermuda';
export type Gloves = 'none' | 'boxing' | 'mittens' | 'rubber' | 'cartoon' | 'driving' | 'oven' | 'garden' | 'golden' | 'spiky' | 'fluffy' | 'foam';
// Full-body animal onesies: they cover the top, bottom and hat slots (your face peeks out of the hood).
export type Suit = 'none' | 'bear' | 'shark' | 'chicken' | 'frog' | 'cat' | 'dino' | 'penguin' | 'bunny' | 'lion' | 'robot' | 'builder' | 'knight' | 'panda' | 'fox' | 'unicornsuit' | Robe;
// Hooded robes, one per color.
export type Robe = 'robe_red' | 'robe_orange' | 'robe_yellow' | 'robe_green' | 'robe_teal' | 'robe_blue' | 'robe_purple' | 'robe_pink' | 'robe_black' | 'robe_white';
export type Facial = 'none' | 'mustache' | 'handlebar' | 'beard' | 'goatee' | 'sideburns' | 'walrus' | 'pointy';
export type Kind = 'normal' | 'goon' | 'boss' | 'baby' | 'bigman';

export const HATS: Hat[] = ['party', 'cap', 'beanie', 'bow', 'tophat', 'cowboy', 'headphones', 'viking', 'chef', 'flower', 'propeller', 'hardhat', 'wizard', 'pirate', 'helmet', 'bunny', 'halo', 'bucket', 'crown', 'laurel', 'pilot', 'sharkfin', 'cheese', 'safari', 'robodome', 'flytrap', 'mystery', 'plunger', 'mushroom', 'cactus', 'owl', 'dragon', 'pinball', 'toast', 'teddy', 'vinyl', 'balloon', 'trophy', 'sweatband', 'flame', 'clover', 'pennant', 'santa', 'beret', 'antennae', 'jester', 'unicorn', 'gradcap', 'tiara', 'none'];
export const FACES: Face[] = ['happy', 'grin', 'cool', 'angry', 'sleepy', 'surprised', 'pacifier', 'starry', 'wink', 'tongue', 'monocle', 'hearts', 'nerd'];
export const OUTFITS: Outfit[] = ['none', 'tshirt', 'hoodie', 'jersey', 'tank', 'sweater', 'hawaiian', 'vest', 'apron', 'labcoat', 'tux', 'raincoat', 'overalls', 'stripes', 'bowtie', 'cape', 'scarf', 'belt', 'safety', 'royalcape', 'leather', 'argyle', 'poncho', 'barrel', 'necktie'];
export const BOTTOMS: Bottom[] = ['none', 'jeans', 'shorts', 'sweats', 'cargo', 'trunks', 'skirt', 'tutu', 'plaid', 'disco', 'pajamas', 'camo', 'rainbow', 'bermuda'];
export const GLOVES: Gloves[] = ['none', 'boxing', 'mittens', 'rubber', 'cartoon', 'driving', 'oven', 'garden', 'golden', 'spiky', 'fluffy', 'foam'];
export const SUITS: Suit[] = ['none', 'bear', 'shark', 'chicken', 'frog', 'cat', 'dino', 'penguin', 'bunny', 'lion', 'robot', 'builder', 'knight', 'panda', 'fox', 'unicornsuit', 'robe_red', 'robe_orange', 'robe_yellow', 'robe_green', 'robe_teal', 'robe_blue', 'robe_purple', 'robe_pink', 'robe_black', 'robe_white'];
export const FACIALS: Facial[] = ['none', 'mustache', 'handlebar', 'beard', 'goatee', 'sideburns', 'walrus', 'pointy'];
export const HAT_NAMES: Record<Hat, string> = { none: 'No hat', party: 'Party hat', cap: 'Cap', beanie: 'Beanie', bow: 'Bow', tophat: 'Top hat', cowboy: 'Cowboy hat', headphones: 'Headphones', viking: 'Viking helmet', chef: 'Chef hat', flower: 'Flower', propeller: 'Propeller cap', crown: 'Crown', brow: 'Brow', hardhat: 'Hard hat', wizard: 'Wizard hat', pirate: 'Pirate hat', helmet: 'Bike helmet', bunny: 'Bunny ears', halo: 'Halo', bucket: 'Bucket hat', laurel: 'Laurel wreath', pilot: 'Aviator cap', sharkfin: 'Shark fin hat', cheese: 'Cheese hat', safari: 'Explorer hat', robodome: 'Copper robot hat', flytrap: 'Flytrap hat', mystery: 'Mystery box hat', plunger: 'Plunger hat', mushroom: 'Glow mushroom hat', cactus: 'Cactus hat', owl: 'Night owl hat', dragon: 'Baby dragon hat', knighthelm: 'Knight helmet', pinball: 'Pinball hat', toast: 'Toast hat', teddy: 'Teddy bear hat', vinyl: 'Record beret', balloon: 'Balloon hat', trophy: 'Trophy hat', sweatband: 'Sweatband', flame: 'Flame hat', clover: 'Lucky clover', pennant: 'Pennant hat', santa: 'Holiday hat', beret: 'Beret', antennae: 'Alien antennae', jester: 'Jester hat', unicorn: 'Unicorn horn', gradcap: 'Graduation cap', tiara: 'Tiara' };
export const FACE_NAMES: Record<Face, string> = { goonlash: 'Goon (lashes)', happy: 'Happy', grin: 'Big grin', cool: 'Shades', angry: 'Angry', sleepy: 'Sleepy', surprised: 'Surprised', pacifier: 'Pacifier', starry: 'Star eyes', goon: 'Goon', wink: 'Wink', tongue: 'Silly tongue', monocle: 'Monocle', hearts: 'Heart eyes', nerd: 'Big glasses' };
export const OUTFIT_NAMES: Record<Outfit, string> = { none: 'No top', tshirt: 'T-shirt', hoodie: 'Hoodie', jersey: 'Jersey', tank: 'Tank top', sweater: 'Sweater', hawaiian: 'Hawaiian shirt', vest: 'Puffer vest', apron: 'Apron', labcoat: 'Lab coat', tux: 'Tuxedo', raincoat: 'Raincoat', overalls: 'Overalls', stripes: 'Striped shirt', bowtie: 'Bow tie', cape: 'Cape', scarf: 'Scarf', belt: 'Belt', safety: 'Safety vest', armor: 'Knight armor', royalcape: 'Royal cape', leather: 'Leather jacket', argyle: 'Argyle vest', poncho: 'Poncho', barrel: 'Barrel', necktie: 'Necktie' };
export const BOTTOM_NAMES: Record<Bottom, string> = { none: 'No bottoms', jeans: 'Jeans', shorts: 'Shorts', sweats: 'Sweatpants', cargo: 'Cargo pants', trunks: 'Swim trunks', skirt: 'Skirt', tutu: 'Tutu', plaid: 'Plaid shorts', disco: 'Disco pants', pajamas: 'Pajama pants', camo: 'Camo pants', rainbow: 'Rainbow leggings', bermuda: 'Flower shorts' };
export const GLOVE_NAMES: Record<Gloves, string> = { none: 'Bare hands', boxing: 'Boxing gloves', mittens: 'Mittens', rubber: 'Rubber gloves', cartoon: 'White gloves', driving: 'Leather gloves', oven: 'Oven mitts', garden: 'Gardening gloves', golden: 'Golden gloves', spiky: 'Spiky gloves', fluffy: 'Fluffy gloves', foam: 'Foam fingers' };
export const SUIT_NAMES: Record<Suit, string> = { none: 'No suit', bear: 'Bear suit', shark: 'Shark suit', chicken: 'Chicken suit', frog: 'Frog suit', cat: 'Cat suit', dino: 'Dino suit', penguin: 'Penguin suit', bunny: 'Bunny suit', lion: 'Lion suit', robot: 'Robot suit', builder: 'Construction worker', knight: 'Knight armor', panda: 'Panda suit', fox: 'Fox suit', unicornsuit: 'Unicorn suit', robe_red: 'Robe (red)', robe_orange: 'Robe (orange)', robe_yellow: 'Robe (yellow)', robe_green: 'Robe (green)', robe_teal: 'Robe (teal)', robe_blue: 'Robe (blue)', robe_purple: 'Robe (purple)', robe_pink: 'Robe (pink)', robe_black: 'Robe (black)', robe_white: 'Robe (white)' };
export const FACIAL_NAMES: Record<Facial, string> = { none: 'Clean shaven', mustache: 'Mustache', handlebar: 'Handlebar mustache', beard: 'Beard', goatee: 'Goatee', sideburns: 'Sideburns', walrus: 'Walrus mustache', pointy: 'Pointy beard' };

// Each slot's items in alphabetical order by name ("none" stays first, so it's easy to get back to nothing).
function alphabetical<T extends string>(list: T[], names: Record<T, string>) {
  list.sort((x, y) => (x === 'none' ? -1 : y === 'none' ? 1 : names[x].localeCompare(names[y])));
}
alphabetical(HATS, HAT_NAMES); alphabetical(FACES, FACE_NAMES); alphabetical(FACIALS, FACIAL_NAMES); alphabetical(OUTFITS, OUTFIT_NAMES);
alphabetical(BOTTOMS, BOTTOM_NAMES); alphabetical(GLOVES, GLOVE_NAMES); alphabetical(SUITS, SUIT_NAMES);

// The costume slots, in the order the lobby shows them.
export type SlotKey = 'hat' | 'face' | 'facial' | 'outfit' | 'bottom' | 'gloves' | 'suit';
export const SLOTS: { key: SlotKey; label: string; icon: string; items: readonly string[]; names: Record<string, string> }[] = [
  { key: 'hat', label: 'Head', icon: '🎩', items: HATS, names: HAT_NAMES },
  { key: 'face', label: 'Face', icon: '🙂', items: FACES, names: FACE_NAMES },
  { key: 'facial', label: 'Facial hair', icon: '🧔', items: FACIALS, names: FACIAL_NAMES },
  { key: 'outfit', label: 'Top', icon: '👕', items: OUTFITS, names: OUTFIT_NAMES },
  { key: 'bottom', label: 'Bottom', icon: '👖', items: BOTTOMS, names: BOTTOM_NAMES },
  { key: 'gloves', label: 'Gloves', icon: '🧤', items: GLOVES, names: GLOVE_NAMES },
  { key: 'suit', label: 'Suit', icon: '🐻', items: SUITS, names: SUIT_NAMES },
];

export interface Look { color: number; hat: Hat; face: Face; outfit: Outfit; bottom?: Bottom; gloves?: Gloves; suit?: Suit; facial?: Facial; kind?: Kind; }

export interface Visual {
  body: THREE.Group; head: THREE.Group;
  arms: [THREE.Group, THREE.Group]; legs: [THREE.Group, THREE.Group];
  main: THREE.MeshPhysicalMaterial; light: THREE.MeshPhysicalMaterial; hand: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshPhysicalMaterial; // the head (in a suit the face is its own color; otherwise the same as main)
  spin?: THREE.Object3D; // propeller
  wear?: THREE.Object3D[]; // knockout damage marks currently shown (see setWear)
  wearLevel?: number;
  scale?: number;
}

const INK = 0x1a1426;

function canvasTexLocal(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function lighten(c: number, t: number) { return new THREE.Color(c).lerp(new THREE.Color(0xffffff), t); }
function darken(c: number, t: number) { return new THREE.Color(c).lerp(new THREE.Color(0x000000), t); }

// Clay: matte with a soft, low highlight, and a sculpted surface (little dents and smudges, like
// fingerprints in modeling clay) from a shared bump texture. Metal, glass and shiny bits pass their own options.
let clayBump: THREE.CanvasTexture | null = null;
function clayTexture() {
  if (clayBump) return clayBump;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
  // Soft dents and bumps.
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = 4 + Math.random() * 16, v = Math.random() < 0.5 ? 60 : 200;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v},${v},${v},0.8)`); grad.addColorStop(1, 'rgba(128,128,128,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Faint thumbprint ridges here and there.
  g.lineWidth = 1.2;
  for (let p = 0; p < 6; p++) {
    const cx = Math.random() * N, cy = Math.random() * N, rot = Math.random() * Math.PI;
    for (let k = 3; k < 22; k += 3) {
      g.strokeStyle = `rgba(${k % 2 ? 180 : 80},${k % 2 ? 180 : 80},${k % 2 ? 180 : 80},0.5)`;
      g.beginPath(); g.ellipse(cx, cy, k * 1.3, k, rot, 0, Math.PI * 1.6); g.stroke();
    }
  }
  clayBump = new THREE.CanvasTexture(cv);
  clayBump.wrapS = clayBump.wrapT = THREE.RepeatWrapping;
  clayBump.repeat.set(2, 2);
  return clayBump;
}
// Fighter colors that are metal (Completionist's gold and silver): the color id stays the same (saved looks keep
// working); the material is shiny metal.
const METAL_COLORS: Record<number, { color: number; belly: number; opts: Partial<THREE.MeshPhysicalMaterialParameters> }> = {
  0xd4a017: { color: 0xffc23a, belly: 0xffe08a, opts: { metalness: 0.95, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0, envMapIntensity: 2.8 } },
  0xb06a32: { color: 0xd08a4e, belly: 0xf0b888, opts: { metalness: 0.95, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0, envMapIntensity: 2.8 } }, // bronze (user request)
  0xb8c0cc: { color: 0xe6ebf2, belly: 0xf6f8fb, opts: { metalness: 0.95, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0, envMapIntensity: 2.8 } },
};

function softMat(color: number | THREE.Color, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  const shiny = opts.metalness !== undefined || (opts.clearcoat ?? 0) >= 0.8 || opts.emissive !== undefined;
  return toyMaterial(color, shiny
    ? { roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, ...opts }
    : { roughness: 0.82, clearcoat: 0, specularIntensity: 0.35, sheen: 0.25, sheenRoughness: 0.9, sheenColor: new THREE.Color(0xfff4e8), bumpMap: clayTexture(), bumpScale: 3.5, ...opts });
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

type AnimalSuit = Exclude<Suit, 'none' | 'builder' | 'knight'>;
const isRobe = (x: string | null): x is Robe => !!x?.startsWith('robe_');
// Animal suit colors: the suit, its belly / inner color, and a detail color. Robes: the cloth, its trim, and the shoes.
const SUIT_DEF: Record<AnimalSuit, { main: number; belly: number; detail: number }> = {
  bear: { main: 0x8d5a3b, belly: 0xd9b08c, detail: 0x5a3a26 },
  shark: { main: 0x6b8cae, belly: 0xf2f4f7, detail: 0x3f5a78 },
  chicken: { main: 0xfafafa, belly: 0xffe9b0, detail: 0xe53935 },
  frog: { main: 0x5cbf4a, belly: 0xd6f0a8, detail: 0x2f7d2a },
  cat: { main: 0xf2994a, belly: 0xfff1e0, detail: 0xb85f1c },
  dino: { main: 0x3fae5a, belly: 0xe8f0a0, detail: 0xffb703 },
  penguin: { main: 0x22252e, belly: 0xf5f6f8, detail: 0xff9f1c },
  bunny: { main: 0xf4f0f6, belly: 0xffd6e5, detail: 0xff8fb3 },
  lion: { main: 0xe0a440, belly: 0xf6dca0, detail: 0x9c5a1e },
  robot: { main: 0xb8c0cc, belly: 0x7bd3ff, detail: 0x5b6472 },
  panda: { main: 0xf6f6f2, belly: 0xffffff, detail: 0x1d1b26 },
  fox: { main: 0xe8742a, belly: 0xfff4e8, detail: 0x2b2b33 },
  unicornsuit: { main: 0xfaf4ff, belly: 0xffd6ec, detail: 0xc77dff },
  robe_red: { main: 0xc62f35, belly: 0xffc93c, detail: 0x5a2a1a },
  robe_orange: { main: 0xf0802a, belly: 0xfff1d6, detail: 0x5a3a26 },
  robe_yellow: { main: 0xf7c92e, belly: 0xffffff, detail: 0x7a4a2a },
  robe_green: { main: 0x2f8f4a, belly: 0xffd86b, detail: 0x4a3020 },
  robe_teal: { main: 0x1fa59a, belly: 0xfff1d6, detail: 0x4a3020 },
  robe_blue: { main: 0x2f62d0, belly: 0xdfe6f2, detail: 0x3a2a22 },
  robe_purple: { main: 0x7b3fc4, belly: 0xffc93c, detail: 0x3a2038 },
  robe_pink: { main: 0xf57ab5, belly: 0xffffff, detail: 0x9c4a70 },
  robe_black: { main: 0x24222c, belly: 0xc62f35, detail: 0x15131a },
  robe_white: { main: 0xf4f1ea, belly: 0xe0b040, detail: 0x9c7a4a },
};

export function buildVisual(look: Look, s = 1): Visual {
  const kind = look.kind ?? 'normal';
  // The construction worker is a ready-made set of clothes (plus a tool belt and work boots), not a onesie.
  const builder = kind === 'normal' && look.suit === 'builder';
  if (builder) look = { ...look, hat: 'hardhat', outfit: 'safety', bottom: 'jeans', gloves: look.gloves && look.gloves !== 'none' ? look.gloves : 'driving' };
  // Knight armor is a full suit too: helmet, breastplate, steel arms and legs, gauntlets and boots.
  const knight = kind === 'normal' && look.suit === 'knight';
  if (knight) look = { ...look, hat: 'knighthelm', outfit: 'armor', bottom: 'none', gloves: 'none' };
  const suit = kind === 'normal' && look.suit && look.suit !== 'none' && look.suit !== 'builder' && look.suit !== 'knight' ? look.suit : null;
  const sd = suit ? SUIT_DEF[suit] : null;
  // In a suit, the body, arms and legs are the suit; your head (face) stays your own color.
  // Completionist's gold and silver fighter colors are real metal, not flat yellow and gray clay (user report).
  const metal = (c: number) => METAL_COLORS[c];
  const skin = (c: number) => (metal(c) ? toyMaterial(metal(c)!.color, metal(c)!.opts) : softMat(c));
  const main = suit === 'robot' ? softMat(sd!.main, { metalness: 0.75, roughness: 0.3, sheen: 0 }) : sd ? softMat(sd.main, isRobe(suit) ? { side: THREE.DoubleSide } : {}) : skin(look.color);
  const light = sd ? softMat(sd.belly) : metal(look.color) ? toyMaterial(metal(look.color)!.belly, metal(look.color)!.opts) : softMat(lighten(look.color, 0.4));
  const headMat = sd ? skin(look.color) : main;
  if (sd) { look = { ...look, outfit: 'none', bottom: 'none', hat: 'none' }; }
  const OL = 0.022 * s;
  const steel = knight ? softMat(0xb8c0cc, { metalness: 0.8, roughness: 0.3, sheen: 0 }) : null;
  const limb = steel ?? main; // arms and legs
  const v: Visual = {
    body: new THREE.Group(), head: new THREE.Group(),
    arms: [new THREE.Group(), new THREE.Group()], legs: [new THREE.Group(), new THREE.Group()],
    main, light, hand: isRobe(suit) ? softMat(lighten(look.color, 0.4)) : light.clone(), // robes leave your own hands showing
    skin: headMat as THREE.MeshPhysicalMaterial, scale: s,
  };
  const bodyH = (P.body.half + P.body.r) * s; // half height of the bean
  const br = P.body.r * s;

  // ---- body ----
  v.body.add(mesh(beanGeometry(br, bodyH), main, OL));
  // Light belly patch. Shirts and overalls cover it, so it's tucked away under those.
  const covers = ['stripes', 'overalls', 'tshirt', 'hoodie', 'jersey', 'tank', 'sweater', 'hawaiian', 'vest', 'apron', 'labcoat', 'tux', 'raincoat', 'safety', 'armor'];
  if (!covers.includes(look.outfit) && !isRobe(suit)) {
    const belly = mesh(new THREE.SphereGeometry(br * 0.72, 32, 20), light, 0, false);
    belly.scale.set(0.9, 1.15, 0.32);
    belly.position.set(0, -0.06 * s, br * 0.78);
    v.body.add(belly);
  }
  addOutfit(v, look.outfit, look.color, s, bodyH, br);

  // ---- head ----
  const hr = P.head.r * s;
  v.head.add(mesh(new THREE.SphereGeometry(hr, 40, 28), headMat, OL));
  addFace(v.head, kind === 'normal' ? look.face : look.face === 'goonlash' || look.face === 'pacifier' ? look.face : 'goon', hr, s, look.color);
  if ((kind === 'normal' || kind === 'bigman') && look.facial && look.facial !== 'none') addFacial(v.head, look.facial, hr, s);
  addHat(v, kind === 'boss' ? 'crown' : kind === 'normal' ? look.hat : look.hat === 'bow' ? 'bow' : kind === 'baby' ? 'none' : 'brow', hr, s, look.color);
  if (suit && sd) addSuit(v, suit, sd, s, hr, bodyH, br);
  if (builder) addToolBelt(v, s, bodyH, br);

  // ---- arms: tapered, with sleeves from the top, and hands (bare or gloved) ----
  const top = look.outfit;
  const sleeve = SLEEVES[top];
  v.arms.forEach((g, i) => buildArm(g, i ? 1 : -1, s, limb, sleeve ? sleeveMat(top, look.color, s) : null, sleeve, look.gloves ?? 'none', v, OL));
  if (knight) {
    // Steel gauntlets, and gold-trimmed shoulder plates.
    v.hand.color.setHex(0x9aa3b0); v.hand.metalness = 0.8; v.hand.roughness = 0.3;
    const gold = softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 });
    v.arms.forEach((g) => {
      const top = P.arm.top * s;
      const plate = mesh(new THREE.SphereGeometry(0.125 * s, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel!, OL * 0.9);
      plate.position.y = top - 0.02 * s; g.add(plate);
      const trim = mesh(new THREE.TorusGeometry(0.122 * s, 0.014 * s, 8, 24), gold); trim.rotation.x = Math.PI / 2; trim.position.y = top - 0.02 * s; g.add(trim);
      const elbow = mesh(new THREE.TorusGeometry(0.082 * s, 0.016 * s, 8, 20), gold); elbow.rotation.x = Math.PI / 2; elbow.position.y = 0; g.add(elbow);
    });
  }

  // ---- legs with sneakers ----
  const shoe = sd ? softMat(suit === 'chicken' || suit === 'penguin' ? 0xffb703 : isRobe(suit) ? sd.detail : sd.main) : steel ?? softMat(builder ? 0xb5793a : 0xffffff, { sheen: 0 });
  const sole = softMat(sd ? sd.detail : builder || knight ? 0x2b2420 : darken(look.color, 0.55), { sheen: 0 });
  addBottom(v, look.bottom ?? 'none', s, bodyH, br);
  if (top === 'overalls') addBottom(v, 'overalls-legs', s, bodyH, br);
  v.legs.forEach((g) => {
    g.add(mesh(new THREE.CapsuleGeometry(P.leg.r * s, P.leg.half * 2 * s, 8, 16), limb, OL * 0.9));
    if (knight) { const knee = mesh(new THREE.SphereGeometry(P.leg.r * 1.15 * s, 16, 10), softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 }), OL * 0.6); knee.scale.set(1, 0.7, 0.6); knee.position.set(0, 0, P.leg.r * 0.55 * s); g.add(knee); }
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
  const ink = new THREE.MeshStandardMaterial({ color: face === 'goon' || face === 'goonlash' ? 0xd01818 : 0x14101c, roughness: 0.15 });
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
    case 'pacifier': {
      // Earned with the Mommy's Boy achievement: big baby eyes and a pacifier.
      eye(-1, 1.15, 1.25); eye(1, 1.15, 1.25); blush();
      const { pos, dir } = onHead(r, 0, -0.36, 0.012 * s);
      const g = new THREE.Group(); faceOut(g, pos, dir); head.add(g);
      const blue = softMat(0x5ec8f2), yellow = softMat(0xffd23f);
      const guard = mesh(new THREE.SphereGeometry(0.085 * s, 24, 14), blue, 0.008 * s); guard.scale.set(1.25, 0.85, 0.28); g.add(guard);
      const knob = mesh(new THREE.SphereGeometry(0.035 * s, 16, 10), yellow); knob.position.z = 0.03 * s; g.add(knob);
      const ring = mesh(new THREE.TorusGeometry(0.045 * s, 0.012 * s, 8, 24), yellow, 0.005 * s); ring.position.set(0, -0.035 * s, 0.06 * s); ring.rotation.x = -0.35; g.add(ring);
    } break;
    case 'starry': {
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, d = (i % 2 ? 0.038 : 0.085) * s; if (i) star.lineTo(Math.cos(a) * d, Math.sin(a) * d); else star.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
      const geo = new THREE.ExtrudeGeometry(star, { depth: 0.02 * s, bevelEnabled: false });
      for (const sx of [-1, 1]) { const { pos, dir } = onHead(r, sx * 0.36, 0.14, 0.004 * s); const st = mesh(geo, softMat(0xffd23f, { emissive: 0x7a5200, emissiveIntensity: 0.5 }), 0.008 * s); faceOut(st, pos, dir); head.add(st); }
      mouthArc(0.11, true); blush();
    } break;
    case 'goon': eye(-1); eye(1); mouthArc(0.05, false, true); break;
    case 'wink': {
      eye(-1); mouthArc(0.07, false); blush();
      const { pos, dir } = onHead(r, 0.36, 0.1, -0.004 * s);
      const shut = new THREE.Mesh(new THREE.TorusGeometry(0.05 * s, 0.013 * s, 8, 16, Math.PI), dark); faceOut(shut, pos, dir); head.add(shut);
    } break;
    case 'tongue': {
      eye(-1, 1, 0.8); eye(1, 1, 0.8); mouthArc(0.08, false);
      const { pos, dir } = onHead(r, 0.05, -0.42, 0.012 * s);
      const tg = mesh(new THREE.CapsuleGeometry(0.035 * s, 0.05 * s, 6, 10), softMat(0xff6f8a, { clearcoat: 0.6 })); faceOut(tg, pos, dir); tg.rotateX(-1.1); tg.position.addScaledVector(dir, 0.01 * s); head.add(tg);
    } break;
    case 'monocle': {
      eye(-1); eye(1); mouthArc(0.045, false); brows(-0.15);
      const { pos, dir } = onHead(r, 0.36, 0.12, 0.012 * s);
      const rim = mesh(new THREE.TorusGeometry(0.075 * s, 0.01 * s, 8, 24), softMat(0xffc93c, { metalness: 0.8, roughness: 0.25, sheen: 0 })); faceOut(rim, pos, dir); head.add(rim);
      const chain = mesh(new THREE.TorusGeometry(0.12 * s, 0.004 * s, 4, 20, Math.PI * 0.8), softMat(0xffc93c, { metalness: 0.8, roughness: 0.25, sheen: 0 })); faceOut(chain, pos, dir); chain.rotateZ(Math.PI * 1.1); chain.position.addScaledVector(new THREE.Vector3(0, -1, 0), 0.08 * s); head.add(chain);
    } break;
    case 'hearts': {
      const heart = new THREE.Shape();
      heart.moveTo(0, -0.07); heart.bezierCurveTo(0.09, -0.01, 0.06, 0.07, 0, 0.03); heart.bezierCurveTo(-0.06, 0.07, -0.09, -0.01, 0, -0.07);
      const geo = new THREE.ExtrudeGeometry(heart, { depth: 0.02, bevelEnabled: false }); geo.scale(s * 1.1, s * 1.1, s);
      for (const sx of [-1, 1]) { const { pos, dir } = onHead(r, sx * 0.36, 0.13, 0.004 * s); const h = mesh(geo, softMat(0xff3b6b, { emissive: 0x7a0020, emissiveIntensity: 0.4 }), 0.006 * s); faceOut(h, pos, dir); head.add(h); }
      mouthArc(0.1, true); blush();
    } break;
    case 'nerd': {
      eye(-1, 1.1, 0.9); eye(1, 1.1, 0.9); mouthArc(0.06, true);
      const frame = softMat(0x2b2b33, { roughness: 0.3, sheen: 0 });
      for (const sx of [-1, 1]) { const { pos, dir } = onHead(r, sx * 0.36, 0.12, 0.012 * s); const rim = mesh(new THREE.TorusGeometry(0.085 * s, 0.016 * s, 8, 4), frame); faceOut(rim, pos, dir); rim.rotateZ(Math.PI / 4); head.add(rim); }
      const { pos, dir } = onHead(r, 0, 0.13, 0.014 * s);
      const bridge = mesh(new THREE.BoxGeometry(0.09 * s, 0.018 * s, 0.018 * s), frame); faceOut(bridge, pos, dir); head.add(bridge);
    } break;
    case 'goonlash': {
      // Horde goon girls: the same scowl, with giant over-the-top eyelashes (longest on the outside) and red lips.
      eye(-1); eye(1);
      const lashMat = new THREE.MeshStandardMaterial({ color: 0x0c0810, roughness: 0.4 });
      for (const sx of [-1, 1]) {
        const { pos, dir } = onHead(r, sx * 0.36, 0.12, -0.012 * s);
        const g = new THREE.Group(); faceOut(g, pos, dir); head.add(g);
        for (let k = 0; k < 6; k++) {
          const a = (-0.95 + (k / 5) * 1.9) * sx;            // around the top of the eye, from inner to outer corner
          const len = (0.09 + (k / 5) * 0.09) * s;            // longer toward the outside
          const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.007 * s, len, 3, 6), lashMat);
          const out = new THREE.Vector3(Math.sin(a), Math.cos(a), 0.35).normalize();
          lash.position.set(Math.sin(a) * 0.066 * s, Math.cos(a) * 0.06 * s, 0.02 * s).addScaledVector(out, len / 2);
          lash.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
          g.add(lash);
          const curl = new THREE.Mesh(new THREE.SphereGeometry(0.011 * s, 8, 6), lashMat); // a little curl at the tip
          curl.position.copy(lash.position).addScaledVector(out, len / 2 + 0.006 * s); g.add(curl);
        }
      }
      const { pos, dir } = onHead(r, 0, -0.36, 0.002 * s);
      const lips = mesh(new THREE.SphereGeometry(0.05 * s, 16, 10), softMat(0xd6204a, { clearcoat: 0.8 }), 0.006 * s);
      lips.scale.set(1.3, 0.55, 0.45); faceOut(lips, pos, dir); head.add(lips);
    } break;
  }
}

// Facial hair: sits on the lower half of the face, under the eyes.
function addFacial(head: THREE.Group, facial: Facial, r: number, s: number) {
  const hair = softMat(0x4a2c1a, { roughness: 0.8, sheen: 0.5 });
  const ol = 0.012 * s;
  const at = (yaw: number, pitch: number, out = 0) => onHead(r, yaw, pitch, out);
  const put = (o: THREE.Object3D, yaw: number, pitch: number, out = 0) => { const { pos, dir } = at(yaw, pitch, out); faceOut(o, pos, dir); head.add(o); return o; };
  const stache = (curl: boolean) => {
    for (const sx of [-1, 1]) {
      const m = mesh(new THREE.CapsuleGeometry(0.025 * s, 0.07 * s, 6, 10), hair, ol);
      put(m, sx * 0.12, -0.2, 0.01 * s); m.rotateZ(sx * (Math.PI / 2 - 0.35));
      if (curl) { const c = mesh(new THREE.TorusGeometry(0.025 * s, 0.012 * s, 6, 12, Math.PI * 1.3), hair); c.position.set(sx * 0.055 * s, 0.01 * s, 0); c.rotation.z = sx > 0 ? -0.4 : Math.PI + 0.4; m.add(c); }
    }
  };
  switch (facial) {
    case 'mustache': stache(false); break;
    case 'handlebar': stache(true); break;
    case 'beard': {
      // A shell over the chin and jaw, opening at the mouth.
      const beard = mesh(new THREE.SphereGeometry(r * 1.035, 32, 16, Math.PI / 2 - 1.2, 2.4, Math.PI * 0.6, Math.PI * 0.32), hair, ol);
      head.add(beard); stache(false); break;
    }
    case 'goatee': { const g = mesh(new THREE.SphereGeometry(0.05 * s, 14, 10), hair, ol); put(g, 0, -0.62, 0.005 * s); g.scale.set(0.9, 1.3, 0.5); stache(false); break; }
    case 'sideburns': for (const sx of [-1, 1]) { const sb = mesh(new RoundedBoxGeometry(0.05 * s, 0.13 * s, 0.03 * s, 2, 0.015 * s), hair, ol); put(sb, sx * 1.05, -0.05, 0.005 * s); } break;
    case 'walrus': {
      // A big bushy mustache that droops down past the mouth.
      for (const sx of [-1, 1]) { const m = mesh(new THREE.CapsuleGeometry(0.04 * s, 0.1 * s, 6, 10), hair, ol); put(m, sx * 0.14, -0.28, 0.012 * s); m.rotateZ(sx * 0.35); }
      break;
    }
    case 'pointy': {
      // A thin mustache and a long pointy beard.
      stache(false);
      const pt = mesh(new THREE.ConeGeometry(0.05 * s, 0.22 * s, 12), hair, ol); put(pt, 0, -0.72, 0.01 * s); pt.rotateX(Math.PI * 0.55);
      break;
    }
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
    case 'robodome': {
      // A copper pressure-cooker robot: rivets, one big square eye and a wind-up key.
      const copper = softMat(0xc9743a, { metalness: 0.75, roughness: 0.3, sheen: 0 }), brass = softMat(0xe0b050, { metalness: 0.7, roughness: 0.3, sheen: 0 });
      add(mesh(new THREE.SphereGeometry(r * 1.07, 32, 16, 0, Math.PI * 2, 0, RIM), copper, ol));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rv = mesh(new THREE.SphereGeometry(0.018 * s, 8, 6), brass); rv.position.set(Math.cos(a) * rimR * 1.08, rimY + 0.03 * s, Math.sin(a) * rimR * 1.08); add(rv); }
      const { pos, dir } = onHead(r * 1.07, 0, 0.85, 0.01 * s);
      const eye = mesh(new RoundedBoxGeometry(0.11 * s, 0.08 * s, 0.03 * s, 2, 0.015 * s), softMat(0x7cff9e, { emissive: 0x2fbf5a, emissiveIntensity: 0.8 }), ol * 0.6); faceOut(eye, pos, dir); add(eye);
      const stem = mesh(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.1 * s, 8), brass); stem.position.y = top + 0.06 * s; add(stem);
      for (const sx of [-1, 1]) { const key = mesh(new THREE.TorusGeometry(0.04 * s, 0.015 * s, 8, 16), brass); key.position.set(sx * 0.045 * s, top + 0.13 * s, 0); add(key); }
      break;
    }
    case 'flytrap': {
      // A real-life flytrap: two green lobes with eyelash spikes, pink inside, growing from a clay pot.
      const pot = mesh(new THREE.CylinderGeometry(0.12 * s, 0.09 * s, 0.12 * s, 24), softMat(0xb5653a), ol); pot.position.y = top + 0.04 * s; add(pot);
      const stem = mesh(new THREE.CylinderGeometry(0.018 * s, 0.022 * s, 0.12 * s, 8), softMat(0x5c9a3a)); stem.position.y = top + 0.15 * s; add(stem);
      for (const sx of [-1, 1]) {
        const lobe = new THREE.Group(); lobe.position.y = top + 0.2 * s; lobe.rotation.z = -sx * 0.5; add(lobe);
        const out = mesh(new THREE.SphereGeometry(0.1 * s, 20, 14), softMat(0x7cbf4a), ol); out.scale.set(0.25, 1, 1); out.position.set(sx * 0.02 * s, 0.09 * s, 0); lobe.add(out);
        const inn = mesh(new THREE.SphereGeometry(0.085 * s, 20, 14), softMat(0xe0708a)); inn.scale.set(0.2, 1, 1); inn.position.set(-sx * 0.003 * s, 0.09 * s, 0); lobe.add(inn);
        for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, sp = mesh(new THREE.ConeGeometry(0.008 * s, 0.06 * s, 6), softMat(0x9fd66a)); sp.position.set(0, 0.09 * s + Math.cos(a) * 0.12 * s, Math.sin(a) * 0.12 * s); sp.rotation.x = a; lobe.add(sp); }
      }
      break;
    }
    case 'mystery': {
      // A wrapped present with a lid popping open and a pair of eyes peeking out.
      const box = mesh(new RoundedBoxGeometry(0.26 * s, 0.2 * s, 0.26 * s, 3, 0.02 * s), softMat(0x6a3fd0), ol); box.position.y = top + 0.08 * s; add(box);
      const rib = softMat(0x3fe0c0);
      for (const [w, d] of [[0.05, 0.27], [0.27, 0.05]]) { const b = mesh(new THREE.BoxGeometry(w * s, 0.205 * s, d * s), rib); b.position.y = top + 0.08 * s; add(b); }
      const dark = mesh(new THREE.BoxGeometry(0.22 * s, 0.05 * s, 0.22 * s), softMat(0x120a20)); dark.position.y = top + 0.2 * s; add(dark);
      for (const sx of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.022 * s, 12, 8), softMat(0xfff27a, { emissive: 0xbfa020, emissiveIntensity: 0.8 })); e.position.set(sx * 0.05 * s, top + 0.2 * s, 0.11 * s); add(e); }
      const lid = mesh(new RoundedBoxGeometry(0.29 * s, 0.05 * s, 0.29 * s, 3, 0.015 * s), softMat(0x7d55e0), ol); lid.position.set(0, top + 0.26 * s, -0.02 * s); lid.rotation.x = -0.25; add(lid);
      break;
    }
    case 'plunger': {
      const cup = mesh(new THREE.SphereGeometry(0.17 * s, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), softMat(0xc0453a), ol); cup.position.y = top - 0.06 * s; add(cup);
      const stick = mesh(new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.36 * s, 12), softMat(0xd9a566), ol * 0.7); stick.position.set(0.02 * s, top + 0.26 * s, 0); stick.rotation.z = -0.12; add(stick);
      break;
    }
    case 'mushroom': {
      // A tall, pointy forest mushroom that glows blue, with drips round the edge.
      const blue = softMat(0x3a6fd8, { emissive: 0x123a90, emissiveIntensity: 0.6 }), glow = softMat(0x9ff0ff, { emissive: 0x50c8e8, emissiveIntensity: 0.9 });
      const cone = mesh(new THREE.ConeGeometry(0.28 * s, 0.34 * s, 32), blue, ol); cone.position.y = rimY + 0.2 * s; add(cone);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, d = mesh(new THREE.SphereGeometry(0.026 * s, 10, 8), glow); d.scale.y = 1.5; d.position.set(Math.cos(a) * 0.265 * s, rimY + 0.02 * s, Math.sin(a) * 0.265 * s); add(d); }
      const tip = mesh(new THREE.SphereGeometry(0.035 * s, 12, 8), glow); tip.position.y = rimY + 0.38 * s; add(tip);
      break;
    }
    case 'cactus': {
      const green = softMat(0x4f9a58), spike = softMat(0xfff3c4);
      const trunk = mesh(new THREE.CapsuleGeometry(0.085 * s, 0.2 * s, 8, 18), green, ol); trunk.position.y = top + 0.14 * s; add(trunk);
      for (const sx of [-1, 1]) {
        const arm = mesh(new THREE.CapsuleGeometry(0.035 * s, 0.07 * s, 6, 12), green, ol * 0.8); arm.position.set(sx * 0.13 * s, top + (sx > 0 ? 0.2 : 0.15) * s, 0); add(arm);
        const elbow = mesh(new THREE.CapsuleGeometry(0.032 * s, 0.06 * s, 6, 12), green); elbow.rotation.z = Math.PI / 2; elbow.position.set(sx * 0.1 * s, top + (sx > 0 ? 0.16 : 0.11) * s, 0); add(elbow);
      }
      for (let i = 0; i < 14; i++) { const a = i * 2.4, sp = mesh(new THREE.SphereGeometry(0.01 * s, 6, 5), spike); sp.position.set(Math.cos(a) * 0.088 * s, top + (0.05 + (i / 14) * 0.2) * s, Math.sin(a) * 0.088 * s); add(sp); }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, pt = mesh(new THREE.SphereGeometry(0.03 * s, 10, 8), softMat(0xff7ab8)); pt.position.set(Math.cos(a) * 0.04 * s, top + 0.34 * s, Math.sin(a) * 0.04 * s); add(pt); }
      break;
    }
    case 'owl': {
      // A sleepy purple night owl sitting on your head, with a moon on its belly.
      const fur = softMat(0x5a4a8a), pale = softMat(0xd8c8f0);
      const o = new THREE.Group(); o.position.y = top + 0.11 * s; add(o);
      const bd = mesh(new THREE.SphereGeometry(0.14 * s, 24, 16), fur, ol); bd.scale.y = 1.1; o.add(bd);
      for (const sx of [-1, 1]) {
        const disc = mesh(new THREE.SphereGeometry(0.055 * s, 16, 10), pale); disc.scale.z = 0.4; disc.position.set(sx * 0.052 * s, 0.05 * s, 0.11 * s); o.add(disc);
        const lid = mesh(new THREE.TorusGeometry(0.026 * s, 0.007 * s, 6, 14, Math.PI), softMat(0x1d1630)); lid.rotation.z = Math.PI; lid.position.set(sx * 0.052 * s, 0.055 * s, 0.135 * s); o.add(lid);
        const tuft = mesh(new THREE.ConeGeometry(0.035 * s, 0.1 * s, 8), fur, ol * 0.7); tuft.position.set(sx * 0.09 * s, 0.15 * s, 0); tuft.rotation.z = -sx * 0.5; o.add(tuft);
        const wing = mesh(new THREE.SphereGeometry(0.08 * s, 14, 10), softMat(0x43366e), ol * 0.7); wing.scale.set(0.35, 1.2, 0.8); wing.position.set(sx * 0.135 * s, -0.02 * s, 0); o.add(wing);
      }
      const beak = mesh(new THREE.ConeGeometry(0.018 * s, 0.045 * s, 8), softMat(0xe8a33d)); beak.rotation.x = Math.PI * 0.85; beak.position.set(0, 0.02 * s, 0.14 * s); o.add(beak);
      const moon = mesh(new THREE.TorusGeometry(0.03 * s, 0.012 * s, 8, 18, Math.PI * 1.2), softMat(0xfff0a8)); moon.position.set(0, -0.05 * s, 0.135 * s); moon.rotation.z = Math.PI * 0.9; o.add(moon);
      break;
    }
    case 'dragon': {
      // A baby dragon hatching out of a striped egg.
      const shell = mesh(new THREE.SphereGeometry(0.15 * s, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), softMat(0xffffff, { map: stripeTexture('#ffe9c9', '#f0a080', 6), side: THREE.DoubleSide }), ol); shell.position.y = top + 0.1 * s; add(shell);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, z = mesh(new THREE.ConeGeometry(0.04 * s, 0.06 * s, 3), softMat(0xffe9c9)); z.position.set(Math.cos(a) * 0.142 * s, top + 0.12 * s, Math.sin(a) * 0.142 * s); add(z); }
      const teal = softMat(0x2aa89a), horn = softMat(0xfff0c8);
      const hd = mesh(new THREE.SphereGeometry(0.1 * s, 20, 14), teal, ol); hd.position.y = top + 0.2 * s; add(hd);
      const sn = mesh(new THREE.SphereGeometry(0.06 * s, 16, 12), softMat(0x8fe0d0)); sn.scale.set(1.1, 0.75, 1); sn.position.set(0, top + 0.17 * s, 0.08 * s); add(sn);
      for (const sx of [-1, 1]) {
        const e = mesh(new THREE.SphereGeometry(0.02 * s, 12, 8), softMat(0x14101c, { clearcoat: 1 })); e.position.set(sx * 0.05 * s, top + 0.23 * s, 0.085 * s); add(e);
        const h2 = mesh(new THREE.ConeGeometry(0.02 * s, 0.08 * s, 8), horn); h2.position.set(sx * 0.05 * s, top + 0.31 * s, -0.02 * s); h2.rotation.z = -sx * 0.3; add(h2);
        const w = mesh(new THREE.ConeGeometry(0.06 * s, 0.14 * s, 3), softMat(0xf0a040), ol * 0.6); w.scale.z = 0.25; w.position.set(sx * 0.16 * s, top + 0.2 * s, -0.04 * s); w.rotation.z = -sx * 0.9; add(w);
      }
      break;
    }
    // ---- hats earned with achievements ----
    case 'laurel': {
      const gold = softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 });
      for (let i = 0; i < 18; i++) {
        const a = -Math.PI / 2 + ((i + 0.5) / 18) * Math.PI * 2; // a ring of leaves
        const leaf = mesh(new THREE.SphereGeometry(0.05 * s, 12, 8), gold, 0.006 * s);
        leaf.scale.set(0.45, 1.2, 0.3); leaf.position.set(Math.cos(a) * rimR * 1.04, rimY + 0.04 * s + (i % 2) * 0.02 * s, Math.sin(a) * rimR * 1.04);
        leaf.rotation.set(0, -a + Math.PI / 2, (i % 2 ? 1 : -1) * 0.6); add(leaf);
      }
      break;
    }
    case 'pilot': {
      const brown = softMat(0x7a4a24), glass = softMat(0x9fe0ff, { metalness: 0.3, roughness: 0.1 });
      add(mesh(new THREE.SphereGeometry(r * 1.05, 32, 16, 0, Math.PI * 2, 0, RIM), brown, ol));
      for (const sx of [-1, 1]) {
        const flap = mesh(new THREE.SphereGeometry(0.1 * s, 16, 12), brown, ol); flap.scale.set(0.35, 1.3, 0.9); flap.position.set(sx * r * 1.0, -0.02 * s, 0); add(flap);
        const { pos, dir } = onHead(r * 1.05, sx * 0.34, 0.72, 0.02 * s);
        const rim = mesh(new THREE.TorusGeometry(0.065 * s, 0.018 * s, 10, 24), softMat(0xb8862e, { metalness: 0.6, roughness: 0.3 })); faceOut(rim, pos, dir); add(rim);
        const lens = mesh(new THREE.CircleGeometry(0.062 * s, 24), glass); faceOut(lens, pos, dir); add(lens);
      }
      break;
    }
    case 'sharkfin': {
      const gray = softMat(0x6b8cae);
      add(mesh(new THREE.SphereGeometry(r * 1.05, 32, 16, 0, Math.PI * 2, 0, RIM), gray, ol));
      const fin = mesh(new THREE.ConeGeometry(0.16 * s, 0.34 * s, 20), gray, ol); fin.scale.x = 0.3; fin.position.set(0, top + 0.13 * s, -0.03 * s); fin.rotation.x = -0.35; add(fin);
      break;
    }
    case 'cheese': {
      const wedge = mesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.17 * s, 3), softMat(0xffd65c), ol); wedge.position.y = top + 0.06 * s; add(wedge);
      for (const [a, y, d] of [[0, 0.03, 0.035], [0.35, -0.03, 0.025], [2.1, 0.02, 0.035], [4.2, -0.01, 0.04], [4.6, 0.04, 0.022]]) {
        // Little holes on the three flat sides (each side faces 60° away from a corner).
        const side = Math.round(a / (Math.PI * 2 / 3)) * (Math.PI * 2 / 3) + Math.PI / 3, off = a % 1;
        const hole = mesh(new THREE.SphereGeometry(d * s, 12, 8), softMat(0xd99a24)); hole.scale.z = 0.35;
        hole.position.set(Math.sin(side) * 0.12 * s + Math.cos(side) * off * 0.08 * s, y * s, Math.cos(side) * 0.12 * s - Math.sin(side) * off * 0.08 * s); hole.rotation.y = side; wedge.add(hole);
      }
      break;
    }
    case 'safari': {
      const tan = softMat(0xc9a66b);
      add(mesh(new THREE.SphereGeometry(r * 1.06, 32, 16, 0, Math.PI * 2, 0, RIM), tan, ol));
      const brim = mesh(new THREE.CylinderGeometry(rimR * 1.55, rimR * 1.65, 0.025 * s, 36), tan, ol); brim.position.y = rimY + 0.02 * s; add(brim);
      const band = mesh(new THREE.TorusGeometry(rimR * 1.07, 0.025 * s, 8, 36), softMat(0x5a3418)); band.rotation.x = Math.PI / 2; band.position.y = rimY + 0.055 * s; add(band);
      break;
    }
    case 'santa': {
      // A floppy red holiday hat with white trim and a pom-pom.
      const red = softMat(0xd62828), white = softMat(0xffffff, { roughness: 0.95 });
      const cone = mesh(new THREE.ConeGeometry(rimR * 1.0, 0.38 * s, 24, 1, true), red, ol); cone.position.set(0, rimY + 0.17 * s, 0); cone.rotation.z = -0.35; add(cone);
      const trim = mesh(new THREE.TorusGeometry(rimR * 1.02, 0.045 * s, 10, 32), white); trim.rotation.x = Math.PI / 2; trim.position.y = rimY; add(trim);
      const pom = mesh(new THREE.SphereGeometry(0.06 * s, 12, 10), white, ol * 0.6); pom.position.set(0.14 * s, rimY + 0.33 * s, 0); add(pom);
      break;
    }
    case 'beret': {
      const b = mesh(new THREE.SphereGeometry(r * 1.0, 28, 12, 0, Math.PI * 2, 0, Math.PI / 3), softMat(0x1d1b26), ol); b.scale.set(1.15, 0.6, 1.15); b.position.set(0.03 * s, top * 0.55, -0.01 * s); b.rotation.z = -0.25; add(b);
      const stem = mesh(new THREE.CylinderGeometry(0.01 * s, 0.01 * s, 0.04 * s, 6), softMat(0x1d1b26)); stem.position.set(0.02 * s, top + 0.03 * s, 0); add(stem);
      break;
    }
    case 'antennae': {
      // A headband with two bobbly alien antennae.
      const band = mesh(new THREE.TorusGeometry(rimR * 1.02, 0.02 * s, 8, 32, Math.PI), softMat(0x7cd67c)); band.position.y = rimY; band.rotation.y = Math.PI / 2; band.rotation.z = Math.PI / 2; add(band);
      for (const sx of [-1, 1]) {
        const stalk = mesh(new THREE.CylinderGeometry(0.008 * s, 0.01 * s, 0.22 * s, 6), softMat(0x7cd67c)); stalk.position.set(sx * 0.08 * s, top + 0.09 * s, 0); stalk.rotation.z = -sx * 0.35; add(stalk);
        const ball = mesh(new THREE.SphereGeometry(0.035 * s, 12, 8), softMat(0xb6ff3b, { emissive: 0x3a7a10, emissiveIntensity: 0.6 }), ol * 0.5); ball.position.set(sx * 0.12 * s, top + 0.2 * s, 0); add(ball);
      }
      break;
    }
    case 'jester': {
      // Two floppy points (one each color) with bells.
      const a = softMat(0x7c3aed), c = softMat(0xffd23f), bell = softMat(0xffc93c, { metalness: 0.7, roughness: 0.3, sheen: 0 });
      add(mesh(new THREE.SphereGeometry(r * 1.05, 32, 16, 0, Math.PI * 2, 0, RIM), a, ol));
      for (const sx of [-1, 1]) {
        const pt = mesh(new THREE.ConeGeometry(0.08 * s, 0.32 * s, 16), sx < 0 ? a : c, ol); pt.position.set(sx * 0.16 * s, top + 0.08 * s, 0); pt.rotation.z = -sx * 1.1; add(pt);
        const bb = mesh(new THREE.SphereGeometry(0.03 * s, 10, 8), bell); bb.position.set(sx * 0.3 * s, top + 0.0 * s, 0); add(bb);
      }
      break;
    }
    case 'unicorn': {
      // A spiral golden horn on a band, with a little pink bow.
      const horn = mesh(new THREE.ConeGeometry(0.05 * s, 0.3 * s, 16), softMat(0xffe08a, { metalness: 0.4, roughness: 0.3, sheen: 0 }), ol); horn.position.set(0, top + 0.1 * s, 0.06 * s); horn.rotation.x = 0.35; add(horn);
      for (let i = 0; i < 4; i++) { const ring = mesh(new THREE.TorusGeometry(0.045 * s - i * 0.009 * s, 0.006 * s, 6, 16), softMat(0xffc0e0)); ring.position.set(0, top + (0.0 + i * 0.06) * s, 0.06 * s + i * 0.02 * s); ring.rotation.x = Math.PI / 2 + 0.35; add(ring); }
      break;
    }
    case 'gradcap': {
      const black = softMat(0x1d1b26);
      add(mesh(new THREE.SphereGeometry(r * 1.05, 32, 16, 0, Math.PI * 2, 0, RIM * 0.8), black, ol));
      const board = mesh(new THREE.BoxGeometry(0.42 * s, 0.025 * s, 0.42 * s), black, ol); board.position.y = top + 0.03 * s; board.rotation.y = Math.PI / 4; add(board);
      const tassel = mesh(new THREE.CylinderGeometry(0.008 * s, 0.015 * s, 0.14 * s, 6), softMat(0xffd23f)); tassel.position.set(0.15 * s, top - 0.04 * s, 0.05 * s); add(tassel);
      break;
    }
    case 'tiara': {
      const gold = softMat(0xffc93c, { metalness: 0.8, roughness: 0.25, sheen: 0 });
      const band = mesh(new THREE.TorusGeometry(rimR * 1.0, 0.015 * s, 8, 32, Math.PI), gold); band.position.y = rimY + 0.04 * s; band.rotation.x = -Math.PI / 2 + 0.25; add(band);
      for (let i = 0; i < 5; i++) { const a = Math.PI * (0.15 + i * 0.175); const sp = mesh(new THREE.ConeGeometry(0.02 * s, (i === 2 ? 0.1 : 0.06) * s, 6), gold); sp.position.set(Math.cos(a) * rimR, rimY + 0.06 * s, Math.sin(a) * rimR * 0.9); add(sp); }
      const gem = mesh(new THREE.OctahedronGeometry(0.025 * s), softMat(0xff5dc8, { metalness: 0.3, roughness: 0.1, clearcoat: 1, sheen: 0 })); gem.position.set(0, rimY + 0.07 * s, rimR * 0.95); add(gem);
      break;
    }
    case 'pinball': {
      // A shiny steel pinball balanced on your head (Pinball Wizard).
      const ball = mesh(new THREE.SphereGeometry(0.13 * s, 28, 18), softMat(0xe3e6ea, { metalness: 0.95, roughness: 0.12, clearcoat: 1, sheen: 0 }), ol); ball.position.y = top + 0.1 * s; add(ball);
      break;
    }
    case 'toast': {
      // A slice of toast standing on your head, with a pat of butter (Toasty!).
      const crust = mesh(new RoundedBoxGeometry(0.3 * s, 0.3 * s, 0.06 * s, 3, 0.03 * s), softMat(0x9a5a24), ol); crust.position.y = top + 0.14 * s; crust.rotation.z = 0.12; add(crust);
      const inside = mesh(new RoundedBoxGeometry(0.25 * s, 0.24 * s, 0.065 * s, 3, 0.03 * s), softMat(0xe8b66a)); inside.position.y = -0.01 * s; crust.add(inside);
      const butter = mesh(new RoundedBoxGeometry(0.08 * s, 0.06 * s, 0.03 * s, 2, 0.01 * s), softMat(0xfff09a)); butter.position.set(0.02 * s, 0, 0.04 * s); crust.add(butter);
      break;
    }
    case 'teddy': {
      // A little teddy bear head sitting on top (Grand Prize).
      const fur = softMat(0xa0703f), pale = softMat(0xe8c9a0), dark = softMat(0x1a1426, { clearcoat: 1 });
      const hd = mesh(new THREE.SphereGeometry(0.12 * s, 22, 16), fur, ol); hd.position.y = top + 0.1 * s; add(hd);
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.SphereGeometry(0.045 * s, 14, 10), fur, ol * 0.7); ear.position.set(sx * 0.09 * s, 0.09 * s, -0.01 * s); hd.add(ear);
        const e = mesh(new THREE.SphereGeometry(0.017 * s, 10, 8), dark); e.position.set(sx * 0.045 * s, 0.03 * s, 0.105 * s); hd.add(e);
      }
      const snout = mesh(new THREE.SphereGeometry(0.05 * s, 14, 10), pale); snout.scale.z = 0.7; snout.position.set(0, -0.02 * s, 0.1 * s); hd.add(snout);
      const nose = mesh(new THREE.SphereGeometry(0.018 * s, 10, 8), dark); nose.position.set(0, 0, 0.135 * s); hd.add(nose);
      break;
    }
    case 'vinyl': {
      // A record worn like a beret, label on top (Broken Record).
      const disc = mesh(new THREE.CylinderGeometry(0.2 * s, 0.2 * s, 0.015 * s, 40), softMat(0x16121c, { roughness: 0.3, clearcoat: 0.9 }), ol); disc.position.set(0.02 * s, top + 0.01 * s, -0.01 * s); disc.rotation.z = -0.25; add(disc);
      const label = mesh(new THREE.CylinderGeometry(0.07 * s, 0.07 * s, 0.018 * s, 28), softMat(0xff5d73)); disc.add(label);
      const hole = mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.02 * s, 10), softMat(0xffd23f)); disc.add(hole);
      break;
    }
    case 'balloon': {
      // A red balloon on a string tied to your head (Sky High).
      const string = mesh(new THREE.CylinderGeometry(0.004 * s, 0.004 * s, 0.28 * s, 6), softMat(0xffffff)); string.position.y = top + 0.14 * s; add(string);
      const bal = mesh(new THREE.SphereGeometry(0.12 * s, 24, 16), softMat(0xff3b4f, { clearcoat: 1, roughness: 0.2, sheen: 0 }), ol); bal.scale.y = 1.2; bal.position.y = top + 0.42 * s; add(bal);
      const knot = mesh(new THREE.ConeGeometry(0.02 * s, 0.03 * s, 8), softMat(0xff3b4f)); knot.position.y = top + 0.285 * s; add(knot);
      break;
    }
    case 'trophy': {
      // A gold trophy cup with handles (Horde Hero).
      const gold = softMat(0xffc93c, { metalness: 0.75, roughness: 0.25, sheen: 0 });
      const cup = mesh(new THREE.CylinderGeometry(0.11 * s, 0.06 * s, 0.14 * s, 28), gold, ol); cup.position.y = top + 0.2 * s; add(cup);
      const stem = mesh(new THREE.CylinderGeometry(0.02 * s, 0.025 * s, 0.07 * s, 12), gold); stem.position.y = top + 0.1 * s; add(stem);
      const base = mesh(new THREE.CylinderGeometry(0.07 * s, 0.08 * s, 0.035 * s, 24), softMat(0x3a2a20), ol); base.position.y = top + 0.05 * s; add(base);
      for (const sx of [-1, 1]) { const hdl = mesh(new THREE.TorusGeometry(0.04 * s, 0.012 * s, 8, 16, Math.PI), gold); hdl.position.set(sx * 0.11 * s, top + 0.21 * s, 0); hdl.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2; add(hdl); }
      break;
    }
    case 'sweatband': {
      // A striped sweatband round the forehead (Marathon).
      const band = mesh(new THREE.TorusGeometry(rimR * 1.04, 0.035 * s, 10, 40), softMat(0xffffff, { map: stripeTexture('#ff5d73', '#ffffff', 8) }), ol);
      band.rotation.x = Math.PI / 2; band.position.y = rimY - 0.01 * s; add(band);
      break;
    }
    case 'flame': {
      // Your head is on fire (in a good way): glowing flames (Unstoppable).
      for (const [rr, hh, col, y] of [[0.13, 0.3, 0xff5a1f, 0.12], [0.09, 0.24, 0xffa62b, 0.1], [0.05, 0.16, 0xfff08a, 0.08]] as const) {
        const fl = mesh(new THREE.ConeGeometry(rr * s, hh * s, 18), softMat(col, { emissive: col, emissiveIntensity: 0.9, sheen: 0 })); fl.position.y = top + y * s; add(fl);
      }
      break;
    }
    case 'pennant': {
      // A little team pennant on a pole stuck in a cap (Flag Bearer).
      const cap = mesh(new THREE.SphereGeometry(r * 1.05, 32, 16, 0, Math.PI * 2, 0, RIM), softMat(0xffffff), ol); add(cap);
      const pole = mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.4 * s, 8), softMat(0xd9dde3, { metalness: 0.6, roughness: 0.3, sheen: 0 })); pole.position.set(0.04 * s, top + 0.2 * s, -0.02 * s); add(pole);
      const flag = mesh(new THREE.ConeGeometry(0.08 * s, 0.22 * s, 3), softMat(0xff4d4d), ol * 0.6); flag.rotation.z = -Math.PI / 2; flag.scale.z = 0.2; flag.position.set(0.04 * s + 0.11 * s, top + 0.33 * s, -0.02 * s); add(flag);
      const knob = mesh(new THREE.SphereGeometry(0.025 * s, 10, 8), softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 })); knob.position.set(0.04 * s, top + 0.41 * s, -0.02 * s); add(knob);
      break;
    }
    case 'clover': {
      // A big four-leaf clover sprig (Comeback Kid).
      const green = softMat(0x3fae4a);
      const stem = mesh(new THREE.CylinderGeometry(0.008 * s, 0.01 * s, 0.14 * s, 8), softMat(0x2f8a3a)); stem.position.y = top + 0.06 * s; add(stem);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leaf = mesh(new THREE.SphereGeometry(0.06 * s, 14, 10), green, ol * 0.6); leaf.scale.set(1, 0.25, 0.8);
        leaf.position.set(Math.cos(a) * 0.055 * s, top + 0.14 * s, Math.sin(a) * 0.055 * s); leaf.rotation.y = -a; add(leaf);
      }
      break;
    }
    case 'knighthelm': {
      // Open-faced steel helmet with a nose guard, cheek plates and a red plume (part of the knight armor suit).
      const st = softMat(0xb8c0cc, { metalness: 0.8, roughness: 0.3, sheen: 0, side: THREE.DoubleSide });
      add(mesh(new THREE.SphereGeometry(r * 1.08, 32, 16, 0, Math.PI * 2, 0, RIM), st, ol));
      const band = mesh(new THREE.TorusGeometry(rimR * 1.08, 0.022 * s, 8, 36), softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 })); band.rotation.x = Math.PI / 2; band.position.y = rimY * 1.04; add(band);
      // Sides and back come down past the ears; the front stays open so the face shows.
      add(mesh(new THREE.SphereGeometry(r * 1.08, 32, 12, Math.PI * 0.72, Math.PI * 1.56, RIM, 0.85), st, ol));
      const nose = mesh(new RoundedBoxGeometry(0.035 * s, 0.16 * s, 0.03 * s, 2, 0.01 * s), st, ol); nose.position.set(0, rimY - 0.04 * s, r * 1.04); add(nose);
      const plume = mesh(new THREE.SphereGeometry(0.1 * s, 16, 12), softMat(0xd62828), ol); plume.scale.set(0.45, 1.1, 1.6); plume.position.set(0, top + 0.08 * s, -0.04 * s); add(plume);
      break;
    }
    case 'hardhat': {
      const y = softMat(0xffc93c, { clearcoat: 0.8 });
      add(mesh(new THREE.SphereGeometry(r * 1.07, 32, 16, 0, Math.PI * 2, 0, RIM * 0.95), y, ol));
      const brim = mesh(new THREE.CylinderGeometry(rimR * 1.25, rimR * 1.25, 0.02 * s, 32), y, ol);
      brim.position.y = rimY + 0.02 * s; add(brim);
      const ridge = mesh(new RoundedBoxGeometry(0.05 * s, 0.05 * s, r * 1.6, 2, 0.02 * s), y);
      ridge.position.y = r * 1.02; add(ridge);
      break;
    }
    case 'wizard': {
      const blue = softMat(0x3a2f8f, { sheen: 0.8 });
      const brim = mesh(new THREE.CylinderGeometry(0.25 * s, 0.25 * s, 0.02 * s, 40), blue, ol);
      brim.position.y = top - 0.02 * s; add(brim);
      const cone = mesh(new THREE.ConeGeometry(0.16 * s, 0.42 * s, 32), blue, ol);
      cone.position.set(0.02 * s, top + 0.2 * s, 0); cone.rotation.z = -0.15; add(cone);
      for (const [x, y, z] of [[0.06, 0.12, 0.1], [-0.05, 0.22, 0.07], [0.02, 0.32, 0.05]]) {
        const star = mesh(new THREE.OctahedronGeometry(0.025 * s), softMat(0xffd23f, { emissive: 0x554400 }));
        star.position.set(x * s, top + y * s, z * s); add(star);
      }
      break;
    }
    case 'pirate': {
      const black = softMat(0x1d1b26);
      const g = new THREE.Group(); g.position.y = top - 0.02 * s; add(g);
      const crown = mesh(new THREE.SphereGeometry(r * 1.02, 32, 16, 0, Math.PI * 2, 0, RIM), black, ol); crown.position.y = -top + 0.02 * s; g.add(crown);
      const brim = mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 0.14 * s, 3, 1, false), black, ol); brim.scale.set(1, 1, 0.38); brim.rotation.y = Math.PI / 6; brim.position.y = 0.05 * s; g.add(brim);
      const skull = mesh(new THREE.SphereGeometry(0.035 * s, 12, 10), softMat(0xffffff)); skull.position.set(0, 0.07 * s, 0.13 * s); skull.scale.z = 0.4; g.add(skull);
      break;
    }
    case 'helmet': {
      const blue = softMat(0x2e86de, { clearcoat: 1, roughness: 0.25 });
      add(mesh(new THREE.SphereGeometry(r * 1.1, 32, 16, 0, Math.PI * 2, 0, RIM * 1.05), blue, ol));
      for (const z of [-0.08, 0, 0.08]) { const vent = mesh(new RoundedBoxGeometry(0.035 * s, 0.03 * s, 0.16 * s, 2, 0.012 * s), softMat(0x1d1b26)); vent.position.set(z * s * 1.4, r * 1.08, 0); add(vent); }
      const visor = mesh(new THREE.CylinderGeometry(0.15 * s, 0.15 * s, 0.015 * s, 24, 1, false, -Math.PI / 2, Math.PI), blue); visor.position.set(0, rimY + 0.03 * s, rimR * 0.6); visor.rotation.x = -0.25; add(visor);
      break;
    }
    case 'bunny': {
      const band = mesh(new THREE.TorusGeometry(r * 1.04, 0.018 * s, 8, 30, Math.PI), softMat(0xff8fb3)); add(band);
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.CapsuleGeometry(0.045 * s, 0.22 * s, 6, 12), softMat(0xffffff), ol); ear.position.set(sx * 0.09 * s, top + 0.15 * s, 0); ear.rotation.z = -sx * 0.18; ear.scale.z = 0.5; add(ear);
        const inner = mesh(new THREE.CapsuleGeometry(0.025 * s, 0.17 * s, 6, 10), softMat(0xffb3cf)); inner.position.z = 0.02 * s; ear.add(inner);
      }
      break;
    }
    case 'halo': {
      const halo = mesh(new THREE.TorusGeometry(0.16 * s, 0.022 * s, 10, 36), softMat(0xffe27a, { emissive: 0xffc93c, emissiveIntensity: 0.8 }));
      halo.rotation.x = Math.PI / 2; halo.position.y = top + 0.13 * s; add(halo);
      break;
    }
    case 'bucket': {
      const canvas = softMat(0xc9b38a);
      const crown = mesh(new THREE.CylinderGeometry(0.17 * s, rimR * 1.05, 0.15 * s, 32), canvas, ol); crown.position.y = top - 0.02 * s; add(crown);
      const pts: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(rimR * 1.05 + t * 0.1 * s, -t * 0.06 * s)); }
      const brim = mesh(new THREE.LatheGeometry(pts, 36), new THREE.MeshPhysicalMaterial({ color: 0xc9b38a, roughness: 0.8, side: THREE.DoubleSide }), ol); brim.position.y = top - 0.09 * s; add(brim);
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

// ---------- tops: sleeves and colors ----------

const TOP_COLOR = { tshirt: 0x2ec4b6, hoodie: 0x6c5ce7, tank: 0xffd23f };
// Which tops have sleeves: short (upper arm) or long (to the wrist, with a cuff).
const SLEEVES: Partial<Record<Outfit, 'short' | 'long'>> = { leather: 'long', argyle: undefined, tshirt: 'short', jersey: 'short', stripes: 'short', hawaiian: 'short', hoodie: 'long', sweater: 'long', labcoat: 'long', tux: 'long', raincoat: 'long' };
function sleeveMat(top: Outfit, color: number, s: number) {
  switch (top) {
    case 'tshirt': return softMat(TOP_COLOR.tshirt);
    case 'hoodie': return softMat(TOP_COLOR.hoodie);
    case 'jersey': return softMat(0xe53935);
    case 'sweater': return softMat(0x2f8f5b);
    case 'hawaiian': return softMat(0xffffff, { map: hawaiianTexture() });
    case 'labcoat': return softMat(0xf7f7f2);
    case 'tux': return softMat(0x1d1b26, { sheen: 0.8 });
    case 'raincoat': return softMat(0xffcc1a, { clearcoat: 0.9, roughness: 0.25 });
    case 'leather': return softMat(0x1d1b26, { roughness: 0.35, clearcoat: 0.6, sheen: 0 });
    case 'stripes': { const t = stripeTexture('#ffffff', '#' + darken(color, 0.45).getHexString(), 6); return softMat(0xffffff, { map: t }); }
    default: return softMat(0xffffff);
  }
}
function hawaiianTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ff7a3d'; g.fillRect(0, 0, 128, 128);
  const flower = (x: number, y: number, c: string) => { g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = '#2f8f5b'; for (const [x, y] of [[30, 40], [90, 20], [70, 100], [110, 80]]) { g.beginPath(); g.ellipse(x, y, 14, 5, 0.6, 0, Math.PI * 2); g.fill(); }
  for (const [x, y, c] of [[20, 20, '#ffffff'], [64, 60, '#ff4f8b'], [100, 40, '#ffffff'], [30, 100, '#ff4f8b'], [110, 110, '#ffffff']] as [number, number, string][]) flower(x, y, c);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}
function jerseyTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#e53935'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 98, 256, 10);
  g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [64, 192]) g.fillText('7', x, 56); // the number on the front and on the back
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- arms ----------
// A tapered arm (wide at the shoulder), an optional sleeve, and a hand: a mitten-shaped palm with a thumb,
// or a glove. The hand uses v.hand so it still flashes red when grip runs low.
function buildArm(g: THREE.Group, side: number, s: number, skin: THREE.Material, sleeve: THREE.Material | null, kind: 'short' | 'long' | undefined, gloves: Gloves, v: Visual, OL: number) {
  const top = P.arm.top * s, len = top * 2 - 0.06 * s;
  const arm = mesh(new THREE.CylinderGeometry(0.088 * s, 0.066 * s, len, 18), skin, OL * 0.9);
  arm.position.y = top - len / 2; g.add(arm);
  const shoulder = mesh(new THREE.SphereGeometry(0.088 * s, 18, 12), skin, OL * 0.9);
  shoulder.position.y = top - 0.005 * s; g.add(shoulder);
  if (sleeve && kind) {
    const sl = kind === 'short' ? len * 0.48 : len * 0.95;
    const sm = mesh(new THREE.CylinderGeometry(0.102 * s, kind === 'short' ? 0.094 * s : 0.08 * s, sl, 18), sleeve, OL * 0.9);
    sm.position.y = top - sl / 2; g.add(sm);
    const cap = mesh(new THREE.SphereGeometry(0.103 * s, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), sleeve);
    cap.position.y = top - 0.005 * s; g.add(cap);
    if (kind === 'long') { const cuff = mesh(new THREE.TorusGeometry(0.078 * s, 0.018 * s, 8, 20), sleeve); cuff.rotation.x = Math.PI / 2; cuff.position.y = top - sl; g.add(cuff); }
  }
  // The hand.
  const gloveColor: Record<Gloves, number> = { none: 0, boxing: 0xd62828, mittens: 0xffffff, rubber: 0xffd23f, cartoon: 0xffffff, driving: 0x7a4a2a, oven: 0xffffff, garden: 0x6abf4b, golden: 0xffc93c, spiky: 0x1d1b26, fluffy: 0xff9ad5, foam: 0xffd23f };
  if (gloves !== 'none') {
    v.hand.color.setHex(gloveColor[gloves]);
    if (gloves === 'golden') {
    // Real shiny gold (user report: they didn't look golden): like the gold fighter color, no clay texture.
    v.hand.color.setHex(0xffc23a); v.hand.metalness = 0.95; v.hand.roughness = 0.2; v.hand.clearcoat = 0.8; v.hand.clearcoatRoughness = 0.15;
    v.hand.sheen = 0; v.hand.bumpMap = null; v.hand.envMapIntensity = 2.8; v.hand.needsUpdate = true;
  }
    if (gloves === 'mittens') v.hand.map = stripeTexture('#e53935', '#ffffff', 6);
    if (gloves === 'oven') v.hand.map = stripeTexture('#e53935', '#ffffff', 8, true);
  }
  const hy = -top;
  const big = gloves === 'boxing' || gloves === 'oven' || gloves === 'golden' || gloves === 'fluffy' || gloves === 'foam';
  const palm = mesh(new THREE.SphereGeometry((big ? 0.135 : 0.095) * s, 24, 16), v.hand, OL * 0.9);
  palm.scale.set(1, big ? 1.1 : 1.12, big ? 1 : 0.8); palm.position.y = hy; g.add(palm);
  const thumb = mesh(new THREE.CapsuleGeometry((big ? 0.045 : 0.033) * s, 0.05 * s, 6, 10), v.hand, OL * 0.8);
  thumb.position.set(-side * (big ? 0.1 : 0.075) * s, hy + 0.015 * s, 0.03 * s); thumb.rotation.set(0.4, 0, -side * 0.7); g.add(thumb);
  // Spiky gloves: studs all over; fluffy ones: a fluffy fur ball; foam fingers: a giant pointing finger.
  if (gloves === 'spiky') for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const st = mesh(new THREE.ConeGeometry(0.022 * s, 0.06 * s, 6), softMat(0xd9dde3, { metalness: 0.8, roughness: 0.25, sheen: 0 })); st.position.set(Math.cos(a) * 0.09 * s, hy + 0.02 * s, Math.sin(a) * 0.07 * s); st.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(st); }
  if (gloves === 'fluffy') for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const puff = mesh(new THREE.SphereGeometry(0.06 * s, 10, 8), v.hand); puff.position.set(Math.cos(a) * 0.1 * s, hy + Math.sin(i * 1.7) * 0.05 * s, Math.sin(a) * 0.09 * s); g.add(puff); }
  if (gloves === 'foam') { const fing = mesh(new THREE.CapsuleGeometry(0.05 * s, 0.22 * s, 6, 10), v.hand, OL * 0.8); fing.position.set(0, hy - 0.2 * s, 0.02 * s); g.add(fing); }
  // Cuffs for gloves.
  const cuffs: Partial<Record<Gloves, [number, number, number]>> = { oven: [0xe53935, 0.095, 0.08], garden: [0x3f8f3a, 0.08, 0.07], boxing: [0xffffff, 0.1, 0.07], golden: [0x8a1c1c, 0.1, 0.07], rubber: [0xffd23f, 0.084, 0.13], cartoon: [0xffffff, 0.08, 0.04], mittens: [0xffffff, 0.08, 0.05], driving: [0x5a3418, 0.072, 0.03], spiky: [0x2b2b33, 0.08, 0.06], fluffy: [0xffd6ec, 0.1, 0.06], foam: [0x3d8bff, 0.1, 0.08] };
  const c = cuffs[gloves];
  if (c) {
    const cuff = mesh(new THREE.CylinderGeometry(c[1] * s, c[1] * s, c[2] * s, 18), softMat(c[0]), OL * 0.8);
    cuff.position.y = hy + (big ? 0.15 : 0.1) * s; g.add(cuff);
    if (gloves === 'cartoon') { const roll = mesh(new THREE.TorusGeometry(0.082 * s, 0.02 * s, 8, 20), softMat(0xffffff)); roll.rotation.x = Math.PI / 2; roll.position.y = hy + 0.12 * s; g.add(roll); }
  }
}

// ---------- bottoms (pants on the lower body and legs) ----------
function addBottom(v: Visual, bottom: Bottom | 'overalls-legs', s: number, bodyH: number, br: number) {
  if (bottom === 'none') return;
  const ol = 0.018 * s;
  const color: Record<string, THREE.Material> = {
    jeans: softMat(0x3b6fb6, { sheen: 0.6 }), 'overalls-legs': softMat(0x3b6fb6, { sheen: 0.6 }), shorts: softMat(0xc9a66b),
    sweats: softMat(0x8a8f99), skirt: softMat(0xff7ab8, { side: THREE.DoubleSide }), plaid: softMat(0xffffff, { map: plaidTexture() }),
    cargo: softMat(0x6b7a3a), disco: softMat(0xd66bff, { metalness: 0.85, roughness: 0.2, sheen: 0 }), trunks: softMat(0xffffff, { map: stripeTexture('#2ec4b6', '#ffffff', 6, true) }), tutu: softMat(0xff9ecf, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    pajamas: softMat(0xffffff, { map: canvasTexLocal(64, 64, (g) => { g.fillStyle = '#9fc8ff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffffff'; for (const [x, y] of [[12, 12], [44, 20], [24, 44], [54, 52]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, d = i % 2 ? 3 : 7; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.fill(); } }) }),
    camo: softMat(0xffffff, { map: canvasTexLocal(64, 64, (g) => { g.fillStyle = '#6b7a3a'; g.fillRect(0, 0, 64, 64); const cols = ['#4a5a2a', '#8a8a5a', '#3a3020']; for (let i = 0; i < 14; i++) { g.fillStyle = cols[i % 3]; g.beginPath(); g.ellipse((i * 37) % 64, (i * 23) % 64, 8 + (i % 3) * 3, 5 + (i % 2) * 3, i, 0, Math.PI * 2); g.fill(); } }) }),
    rainbow: softMat(0xffffff, { map: canvasTexLocal(16, 96, (g) => { ['#ff5d73', '#ff9f43', '#ffd23f', '#7cd67c', '#4dabf7', '#c77dff'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 16, 16, 16); }); }) }),
    bermuda: softMat(0xffffff, { map: hawaiianTexture() }),
  };
  const mat = color[bottom];
  if (bottom === 'tutu') {
    // Layers of frills sticking out round the waist.
    for (let i = 0; i < 3; i++) {
      const fr = mesh(new THREE.CylinderGeometry(br * (1.0 - i * 0.04), br * (1.75 - i * 0.12), 0.07 * s, 28, 1, true), mat, i === 0 ? ol : 0);
      fr.position.y = -bodyH * (0.42 + i * 0.07); v.body.add(fr);
    }
    return;
  }
  if (bottom === 'skirt') {
    const sk = mesh(new THREE.CylinderGeometry(br * 0.98, br * 1.38, 0.3 * s, 32, 1, true), mat, ol);
    sk.position.y = -bodyH * 0.62; v.body.add(sk);
    return;
  }
  // Seat of the pants on the body (overalls already have it), then the legs.
  if (bottom !== 'overalls-legs') v.body.add(mesh(beanGeometry(br, bodyH, -1, -0.38, 1.035), mat, ol));
  const full = bottom === 'jeans' || bottom === 'sweats' || bottom === 'cargo' || bottom === 'disco' || bottom === 'overalls-legs' || bottom === 'pajamas' || bottom === 'camo' || bottom === 'rainbow';
  v.legs.forEach((g) => {
    const h = (full ? 0.36 : 0.19) * s;
    const leg = mesh(new THREE.CylinderGeometry(0.135 * s, full ? 0.122 * s : 0.13 * s, h, 18), mat, ol);
    leg.position.y = P.leg.top * s - h / 2 + 0.02 * s; g.add(leg);
    if (bottom === 'sweats') { const cuff = mesh(new THREE.TorusGeometry(0.118 * s, 0.022 * s, 8, 20), softMat(0x5f646e)); cuff.rotation.x = Math.PI / 2; cuff.position.y = P.leg.top * s - h + 0.02 * s; g.add(cuff); }
    if (bottom === 'cargo') { for (const sx of [-1, 1]) { const pk = mesh(new RoundedBoxGeometry(0.03 * s, 0.1 * s, 0.09 * s, 2, 0.01 * s), softMat(0x55622e)); pk.position.set(sx * 0.135 * s, P.leg.top * s - h * 0.5, 0); g.add(pk); } }
    if (bottom === 'jeans') { const fold = mesh(new THREE.TorusGeometry(0.124 * s, 0.018 * s, 8, 20), softMat(0x5a8bd0)); fold.rotation.x = Math.PI / 2; fold.position.y = P.leg.top * s - h + 0.02 * s; g.add(fold); }
  });
}
function plaidTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#c62828'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(20,20,40,0.55)'; for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 6, 64); g.fillRect(0, i, 64, 6); }
  g.fillStyle = 'rgba(255,210,63,0.6)'; for (let i = 8; i < 64; i += 16) { g.fillRect(i, 0, 2, 64); g.fillRect(0, i, 64, 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}

// ---------- animal suits ----------
// A hood over the back of the head (the face stays open), plus each animal's ears, fins, comb or eyes, and a tail.
// Turn a fighter Grave-team gray all over: face, body or suit, belly and hands (a suit used to stay half colored:
// user report, Biscuit's shark suit went gray while his face stayed plum).
export function graveTint(v: Visual, color: number) {
  for (const m of [v.main, v.skin]) { m.color.setHex(color); m.metalness = 0; m.emissive?.setHex(0); }
  v.light.color.setHex(0xb8bcc4); v.light.metalness = 0;
  v.hand.color.setHex(0xb8bcc4); v.hand.metalness = 0;
}

// A long hooded robe: a skirt down to the ankles with a trimmed front and hem, a little cape over the
// shoulders with a clasp, a rope belt and wide sleeves.
function addRobe(v: Visual, cloth: THREE.Material, trim: THREE.Material, s: number, bodyH: number, br: number) {
  const ol = 0.018 * s, b = v.body;
  const topY = -0.1 * s, len = 0.62 * s, r0 = br * 1.03, r1 = br * 1.5;
  const skirt = mesh(new THREE.CylinderGeometry(r0, r1, len, 36, 1, true), cloth, ol); skirt.position.y = topY - len / 2; b.add(skirt);
  const ring = (r: number, thick: number, y: number, mat: THREE.Material) => { const t = mesh(new THREE.TorusGeometry(r, thick, 8, 36), mat); t.rotation.x = Math.PI / 2; t.position.y = y; b.add(t); return t; };
  ring(r1, 0.02 * s, topY - len, trim);
  const front = mesh(new THREE.BoxGeometry(0.07 * s, Math.hypot(len, r1 - r0), 0.02 * s), trim);
  front.position.set(0, topY - len / 2, (r0 + r1) / 2 + 0.004 * s); front.rotation.x = -Math.atan2(r1 - r0, len); b.add(front);
  // Rope belt with two hanging ends.
  const rope = softMat(0xd9b877);
  ring(br * 1.05, 0.024 * s, topY, rope);
  for (const [x, l] of [[0.07, 0.2], [0.11, 0.15]]) {
    const end = mesh(new THREE.CapsuleGeometry(0.015 * s, l * s, 4, 8), rope); end.position.set(x * s, topY - (l / 2 + 0.02) * s, br * 1.16); end.rotation.x = -0.24; b.add(end);
  }
  // Shoulder cape and clasp.
  const cape = mesh(new THREE.CylinderGeometry(br * 0.6, br * 1.16, bodyH * 0.5, 32, 1, true), cloth, ol); cape.position.y = bodyH * 0.6; b.add(cape);
  ring(br * 1.16, 0.014 * s, bodyH * 0.35, trim);
  const clasp = mesh(new THREE.SphereGeometry(0.035 * s, 14, 10), trim); clasp.scale.z = 0.5; clasp.position.set(0, bodyH * 0.62, br * 0.9); b.add(clasp);
  // Wide sleeves.
  for (const g of v.arms) {
    const sl = mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 0.24 * s, 20, 1, true), cloth, ol * 0.8); sl.position.y = -0.05 * s; g.add(sl);
    const cuff = mesh(new THREE.TorusGeometry(0.14 * s, 0.013 * s, 8, 24), trim); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.17 * s; g.add(cuff);
  }
}

function addSuit(v: Visual, suit: AnimalSuit, sd: { main: number; belly: number; detail: number }, s: number, r: number, bodyH: number, br: number) {
  const ol = 0.018 * s;
  // The same material as the body, so a Grave team member's hood goes gray with the rest.
  const mat = suit === 'robot' ? softMat(sd.main) : v.main, det = softMat(sd.detail), belly = softMat(sd.belly);
  const h = v.head, b = v.body;
  // Hood: a shell around the head with an opening at the front for the face.
  const hood = mesh(new THREE.SphereGeometry(r * 1.1, 40, 24, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.78), mat, ol);
  h.add(hood);
  const rim = mesh(new THREE.TorusGeometry(r * 0.86, 0.035 * s, 10, 32), belly);
  rim.position.z = r * 0.62; rim.scale.y = 1.1; h.add(rim);
  const at = (yaw: number, pitch: number, out = 0) => onHead(r * 1.1, yaw, pitch, out);
  const put = (o: THREE.Object3D, yaw: number, pitch: number, out = 0) => { const { pos, dir } = at(yaw, pitch, out); faceOut(o, pos, dir); h.add(o); return o; };
  const tail = (o: THREE.Object3D) => { o.position.set(0, -bodyH * 0.55, -br * 0.95); b.add(o); return o; };
  if (isRobe(suit)) { addRobe(v, mat, v.light, s, bodyH, br); return; }
  switch (suit) {
    case 'panda': {
      // Black ears and arms, black patches round the eyes.
      const blk = softMat(sd.detail);
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.SphereGeometry(0.085 * s, 16, 12), blk, ol); put(ear, sx * 0.75, 0.85); ear.scale.set(1, 1, 0.55);
        const { pos, dir } = onHead(r, sx * 0.36, 0.1, -0.01 * s); const patch = mesh(new THREE.SphereGeometry(0.09 * s, 16, 10), blk); patch.scale.set(0.9, 1.15, 0.3); faceOut(patch, pos, dir); h.add(patch);
      }
      tail(mesh(new THREE.SphereGeometry(0.07 * s, 14, 10), mat, ol));
      break;
    }
    case 'fox': {
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.1 * s, 0.24 * s, 4), mat, ol);
        const { pos, dir } = at(sx * 0.6, 0.9, 0.03 * s); ear.position.copy(pos); ear.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ear.rotateY(Math.PI / 4); h.add(ear);
        const tip = mesh(new THREE.ConeGeometry(0.045 * s, 0.09 * s, 4), det); tip.position.y = 0.09 * s; ear.add(tip);
      }
      // A big bushy tail with a white tip.
      const t = tail(mesh(new THREE.CapsuleGeometry(0.09 * s, 0.25 * s, 6, 12), mat, ol)); t.rotation.x = -0.9;
      const tt = mesh(new THREE.SphereGeometry(0.09 * s, 12, 10), belly); tt.position.y = 0.2 * s; t.add(tt);
      break;
    }
    case 'unicornsuit': {
      const horn = mesh(new THREE.ConeGeometry(0.05 * s, 0.28 * s, 16), softMat(0xffe08a, { metalness: 0.4, roughness: 0.3, sheen: 0 }), ol); put(horn, 0, 0.6, 0.06 * s); horn.rotateX(Math.PI / 2 * 0.0);
      // A rainbow mane down the back of the hood.
      const mane = [0xff5d73, 0xff9f43, 0xffd23f, 0x7cd67c, 0x4dabf7, 0xc77dff];
      mane.forEach((c, i) => { const tuft = mesh(new THREE.SphereGeometry(0.06 * s, 10, 8), softMat(c)); tuft.position.set(0, r * 1.05 - i * 0.07 * s, -r * 0.6 - i * 0.03 * s); h.add(tuft); });
      for (const sx of [-1, 1]) { const ear = mesh(new THREE.ConeGeometry(0.06 * s, 0.14 * s, 6), mat, ol); put(ear, sx * 0.6, 0.85); }
      const t = tail(new THREE.Group()); mane.forEach((c, i) => { const f = mesh(new THREE.CapsuleGeometry(0.035 * s, 0.18 * s, 4, 8), softMat(c)); f.rotation.set(-0.8, 0, (i - 2.5) * 0.2); f.position.y = -0.04 * s; t.add(f); });
      break;
    }
    case 'bear': {
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.SphereGeometry(0.085 * s, 16, 12), mat, ol); put(ear, sx * 0.75, 0.85); ear.scale.set(1, 1, 0.55);
        const inner = mesh(new THREE.SphereGeometry(0.05 * s, 12, 10), belly); inner.position.z = 0.03 * s; inner.scale.z = 0.4; ear.add(inner);
      }
      tail(mesh(new THREE.SphereGeometry(0.07 * s, 14, 10), mat, ol));
      break;
    }
    case 'cat': {
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.1 * s, 0.2 * s, 4), mat, ol);
        const { pos, dir } = at(sx * 0.62, 0.9, 0.03 * s); ear.position.copy(pos); ear.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ear.rotateY(Math.PI / 4); h.add(ear);
      }
      const t = tail(mesh(new THREE.TorusGeometry(0.16 * s, 0.035 * s, 8, 20, Math.PI * 1.1), mat, ol)); t.rotation.set(0, Math.PI / 2, -0.4);
      break;
    }
    case 'shark': {
      const fin = mesh(new THREE.ConeGeometry(0.13 * s, 0.3 * s, 3), mat, ol); fin.scale.z = 0.35; fin.position.set(0, r * 1.22, -0.03 * s); fin.rotation.x = -0.25; h.add(fin);
      // Teeth all round the face opening.
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const tooth = mesh(new THREE.ConeGeometry(0.026 * s, 0.07 * s, 4), softMat(0xffffff));
        tooth.position.set(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.88, r * 0.74); tooth.rotation.z = a + Math.PI / 2; h.add(tooth);
      }
      const t = tail(mesh(new THREE.ConeGeometry(0.1 * s, 0.25 * s, 3), mat, ol)); t.rotation.x = -Math.PI / 2 - 0.3; t.scale.x = 0.4;
      break;
    }
    case 'chicken': {
      for (let i = 0; i < 3; i++) { const c = mesh(new THREE.SphereGeometry(0.05 * s, 12, 10), det, ol); put(c, 0, 1.05 - i * 0.25, -0.01 * s); }
      const beak = mesh(new THREE.ConeGeometry(0.06 * s, 0.14 * s, 12), softMat(0xffb703), ol); beak.position.set(0, r * 0.78, r * 0.86); beak.rotation.x = Math.PI / 2 + 0.25; h.add(beak);
      const t = tail(new THREE.Group());
      for (const a of [-0.4, 0, 0.4]) { const f = mesh(new THREE.SphereGeometry(0.07 * s, 12, 10), mat, ol); f.scale.set(0.5, 1.2, 0.5); f.position.set(Math.sin(a) * 0.06 * s, 0.05 * s, -0.03 * s); f.rotation.z = a; t.add(f); }
      break;
    }
    case 'frog': {
      for (const sx of [-1, 1]) {
        const eye = mesh(new THREE.SphereGeometry(0.085 * s, 18, 12), mat, ol); put(eye, sx * 0.42, 0.95);
        const white = mesh(new THREE.SphereGeometry(0.06 * s, 14, 10), softMat(0xffffff)); white.position.z = 0.05 * s; eye.add(white);
        const pupil = mesh(new THREE.SphereGeometry(0.03 * s, 10, 8), softMat(0x14101c)); pupil.position.z = 0.1 * s; eye.add(pupil);
      }
      break;
    }
    case 'penguin': {
      const beak = mesh(new THREE.ConeGeometry(0.05 * s, 0.11 * s, 12), det, ol); beak.position.set(0, r * 0.78, r * 0.86); beak.rotation.x = Math.PI / 2 + 0.25; h.add(beak);
      // White chest over the whole front, and stubby tail feathers.
      const chest = mesh(beanGeometry(br * 0.86, bodyH * 0.95, -0.9, 0.85, 1), belly); chest.position.z = br * 0.18; b.add(chest);
      const t = tail(mesh(new THREE.ConeGeometry(0.07 * s, 0.14 * s, 3), mat, ol)); t.rotation.x = -Math.PI / 2 - 0.6;
      break;
    }
    case 'bunny': {
      for (const sx of [-1, 1]) {
        const ear = mesh(new THREE.CapsuleGeometry(0.055 * s, 0.26 * s, 6, 12), mat, ol);
        const { pos, dir } = at(sx * 0.35, 1.1, 0.12 * s); ear.position.copy(pos); ear.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ear.scale.z = 0.5; h.add(ear);
        const inner = mesh(new THREE.CapsuleGeometry(0.03 * s, 0.2 * s, 6, 10), softMat(sd.detail)); inner.position.z = 0.025 * s; ear.add(inner);
      }
      tail(mesh(new THREE.SphereGeometry(0.08 * s, 14, 10), softMat(0xffffff), ol));
      break;
    }
    case 'lion': {
      // A big mane all round the face opening, little ears, and a tufted tail.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const tuft = mesh(new THREE.SphereGeometry(0.075 * s, 12, 10), det, ol);
        tuft.position.set(Math.cos(a) * r * 1.0, Math.sin(a) * r * 1.05, r * 0.5); tuft.scale.set(1, 1, 0.7); h.add(tuft);
      }
      for (const sx of [-1, 1]) { const ear = mesh(new THREE.SphereGeometry(0.06 * s, 12, 10), mat, ol); put(ear, sx * 0.55, 1.05); ear.scale.z = 0.5; }
      const t = tail(new THREE.Group());
      const rope = mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.3 * s, 8), mat); rope.rotation.x = -1.1; rope.position.set(0, 0.05 * s, -0.12 * s); t.add(rope);
      const tuftEnd = mesh(new THREE.SphereGeometry(0.05 * s, 12, 10), det, ol); tuftEnd.position.set(0, 0.17 * s, -0.25 * s); t.add(tuftEnd);
      break;
    }
    case 'robot': {
      // Antenna with a glowing tip, bolts by the ears, and a chest panel with lights.
      const ant = mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.16 * s, 8), det); ant.position.y = r * 1.18; h.add(ant);
      const tip = mesh(new THREE.SphereGeometry(0.035 * s, 12, 10), softMat(0xff4d4d, { emissive: 0xff2020, emissiveIntensity: 1 })); tip.position.y = r * 1.28; h.add(tip);
      for (const sx of [-1, 1]) { const bolt = mesh(new THREE.CylinderGeometry(0.045 * s, 0.045 * s, 0.06 * s, 12), det, ol); bolt.rotation.z = Math.PI / 2; bolt.position.x = sx * r * 1.1; h.add(bolt); }
      const panel = mesh(new RoundedBoxGeometry(0.22 * s, 0.16 * s, 0.03 * s, 2, 0.02 * s), det, ol); panel.position.set(0, 0.04 * s, br * 1.0); b.add(panel);
      [0x7bd3ff, 0x7bd389, 0xffd23f].forEach((c, i) => { const l = mesh(new THREE.SphereGeometry(0.02 * s, 10, 8), softMat(c, { emissive: c, emissiveIntensity: 0.9 })); l.position.set((i - 1) * 0.06 * s, 0.04 * s, br * 1.02); b.add(l); });
      break;
    }
    case 'dino': {
      // Spikes down the hood and back, and a long tail.
      for (const [yaw, pitch] of [[0, 1.05], [0, 1.4], [Math.PI, 1.3], [Math.PI, 0.95], [Math.PI, 0.6]]) { const sp = mesh(new THREE.ConeGeometry(0.055 * s, 0.13 * s, 4), det, ol); put(sp, yaw, pitch); sp.rotateX(Math.PI / 2); }
      for (let i = 0; i < 4; i++) { const sp = mesh(new THREE.ConeGeometry(0.05 * s, 0.11 * s, 4), det, ol); sp.position.set(0, bodyH * (0.6 - i * 0.35), -br * 1.02); sp.rotation.x = -Math.PI / 2 - 0.2; b.add(sp); }
      const t = tail(mesh(new THREE.ConeGeometry(0.11 * s, 0.4 * s, 12), mat, ol)); t.rotation.x = -Math.PI / 2 - 0.5; t.position.y -= 0.05 * s;
      break;
    }
  }
}

function addOutfit(v: Visual, outfit: Outfit, color: number, s: number, bodyH: number, br: number) {
  const b = v.body;
  const ol = 0.018 * s;
  const shirt = (from: number, to: number, mat: THREE.Material, grow = 1.03) => { const m = mesh(beanGeometry(br, bodyH, from, to, grow), mat, ol); b.add(m); return m; };
  switch (outfit) {
    case 'tshirt': shirt(-0.35, 0.72, softMat(TOP_COLOR.tshirt)); break;
    case 'tank': {
      shirt(-0.35, 0.55, softMat(TOP_COLOR.tank));
      break;
    }
    case 'jersey': shirt(-0.4, 0.74, softMat(0xffffff, { map: jerseyTexture() })); break;
    case 'sweater': {
      shirt(-0.45, 0.78, softMat(0xffffff, { map: stripeTexture('#2f8f5b', '#38a86b', 14) }), 1.04);
      const collar = mesh(new THREE.TorusGeometry(br * 0.72, 0.04 * s, 10, 32), softMat(0x26754a), ol);
      collar.rotation.x = Math.PI / 2; collar.position.y = bodyH * 0.76; b.add(collar);
      break;
    }
    case 'hawaiian': {
      shirt(-0.38, 0.74, softMat(0xffffff, { map: hawaiianTexture() }));
      for (const sx of [-1, 1]) { const col = mesh(new THREE.ConeGeometry(0.07 * s, 0.12 * s, 3), softMat(0xff7a3d), ol); col.position.set(sx * 0.07 * s, bodyH * 0.74, br * 0.62); col.rotation.set(-1.2, 0, sx * 0.6); b.add(col); }
      break;
    }
    case 'vest': {
      const red = softMat(0xd62828, { sheen: 0.7 });
      shirt(-0.4, 0.74, red, 1.07);
      for (let i = 0; i < 4; i++) { const y = -0.3 + i * 0.3; const ring = mesh(new THREE.TorusGeometry(br * 1.07 * Math.sqrt(1 - y * y) * (1 - 0.07 * y), 0.025 * s, 8, 36), softMat(0xb71c1c)); ring.rotation.x = Math.PI / 2; ring.position.y = y * bodyH; b.add(ring); }
      const zip = mesh(new THREE.BoxGeometry(0.015 * s, bodyH * 1.1, 0.02 * s), softMat(0xdddddd, { metalness: 0.6 })); zip.position.set(0, 0.02 * s, br * 1.06); b.add(zip);
      break;
    }
    case 'apron': {
      const white = softMat(0xfafafa);
      const panel = mesh(new RoundedBoxGeometry(0.34 * s, bodyH * 1.45, 0.03 * s, 3, 0.02 * s), white, ol);
      panel.position.set(0, -bodyH * 0.12, br * 1.0); panel.rotation.x = 0.06; b.add(panel);
      const strap = mesh(new THREE.TorusGeometry(br * 0.75, 0.015 * s, 6, 30, Math.PI), white); strap.position.set(0, bodyH * 0.72, 0.02 * s); strap.rotation.x = -0.4; b.add(strap);
      const tie = mesh(new THREE.TorusGeometry(br * 1.03, 0.015 * s, 6, 36), white); tie.rotation.x = Math.PI / 2; tie.position.y = -0.04 * s; b.add(tie);
      const pocket = mesh(new RoundedBoxGeometry(0.16 * s, 0.08 * s, 0.02 * s, 2, 0.01 * s), softMat(0xe6e6e6)); pocket.position.set(0, -0.14 * s, br * 1.03); b.add(pocket);
      break;
    }
    case 'labcoat': {
      shirt(-0.98, 0.8, softMat(0xf7f7f2), 1.06);
      for (const sx of [-1, 1]) { const lapel = mesh(new THREE.BoxGeometry(0.06 * s, 0.2 * s, 0.02 * s), softMat(0xe8e8e0)); lapel.position.set(sx * 0.07 * s, bodyH * 0.5, br * 0.98); lapel.rotation.set(-0.3, 0, sx * 0.35); b.add(lapel); }
      const pocket = mesh(new RoundedBoxGeometry(0.09 * s, 0.07 * s, 0.02 * s, 2, 0.01 * s), softMat(0xe8e8e0)); pocket.position.set(-0.12 * s, 0.08 * s, br * 1.0); b.add(pocket);
      const pen = mesh(new THREE.CylinderGeometry(0.008 * s, 0.008 * s, 0.07 * s, 6), softMat(0x3d6fd9)); pen.position.set(-0.1 * s, 0.12 * s, br * 1.02); b.add(pen);
      break;
    }
    case 'leather': {
      const blk = softMat(0x1d1b26, { roughness: 0.35, clearcoat: 0.6, sheen: 0 });
      shirt(-0.45, 0.78, blk, 1.05);
      const zip = mesh(new THREE.BoxGeometry(0.014 * s, bodyH * 1.05, 0.02 * s), softMat(0xd9dde3, { metalness: 0.8, roughness: 0.25, sheen: 0 })); zip.position.set(0.03 * s, 0.02 * s, br * 1.05); zip.rotation.z = 0.05; b.add(zip);
      for (const sx of [-1, 1]) { const lapel = mesh(new THREE.ConeGeometry(0.07 * s, 0.16 * s, 3), blk, ol); lapel.position.set(sx * 0.08 * s, bodyH * 0.62, br * 0.85); lapel.rotation.set(-1.0, 0, sx * 0.5); lapel.scale.z = 0.3; b.add(lapel); }
      break;
    }
    case 'argyle': {
      const t = canvasTexLocal(64, 64, (g) => { g.fillStyle = '#c9a66b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#7a3a24'; g.beginPath(); g.moveTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.lineTo(0, 32); g.fill(); g.strokeStyle = '#fff4d8'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); });
      t.repeat.set(4, 2);
      shirt(-0.35, 0.6, softMat(0xffffff, { map: t }), 1.04);
      break;
    }
    case 'poncho': {
      const pon = mesh(new THREE.CylinderGeometry(br * 0.55, br * 1.55, bodyH * 1.25, 28, 1, true), softMat(0xffffff, { map: stripeTexture('#e8742a', '#ffd23f', 7), side: THREE.DoubleSide }), ol);
      pon.position.y = bodyH * 0.22; b.add(pon);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const tas = mesh(new THREE.CylinderGeometry(0.008 * s, 0.008 * s, 0.07 * s, 4), softMat(0xd62828)); tas.position.set(Math.cos(a) * br * 1.55, bodyH * 0.22 - bodyH * 0.66, Math.sin(a) * br * 1.55); b.add(tas); }
      break;
    }
    case 'barrel': {
      // Wearing a barrel (held up with suspenders): a classic.
      const wood = softMat(0xa8743c, { roughness: 0.8 });
      const bar = mesh(new THREE.CylinderGeometry(br * 1.22, br * 1.15, bodyH * 1.35, 24, 1, true), softMat(0xa8743c, { roughness: 0.8, side: THREE.DoubleSide }), ol); bar.position.y = -bodyH * 0.1; b.add(bar);
      for (const y of [0.4, -0.6]) { const band = mesh(new THREE.TorusGeometry(br * 1.23, 0.02 * s, 6, 28), softMat(0x30343c, { metalness: 0.5 })); band.rotation.x = Math.PI / 2; band.position.y = y * bodyH; b.add(band); }
      for (const sx of [-1, 1]) { const strap = mesh(new THREE.BoxGeometry(0.03 * s, bodyH * 0.7, 0.02 * s), softMat(0xd62828)); strap.position.set(sx * 0.1 * s, bodyH * 0.62, br * 0.75); strap.rotation.x = -0.45; b.add(strap); }
      void wood;
      break;
    }
    case 'necktie': {
      const tie = softMat(0x3d6fd9, { map: stripeTexture('#3d6fd9', '#ffd23f', 6) });
      const knot = mesh(new THREE.SphereGeometry(0.035 * s, 10, 8), tie); knot.scale.set(1, 0.8, 0.5); knot.position.set(0, bodyH * 0.72, br * 0.72); b.add(knot);
      const blade = mesh(new THREE.ConeGeometry(0.055 * s, 0.4 * s, 4), tie, ol * 0.6); blade.rotation.x = Math.PI; blade.scale.z = 0.25; blade.position.set(0, bodyH * 0.38, br * 0.98); blade.rotation.y = Math.PI / 4; b.add(blade);
      break;
    }
    case 'tux': {
      shirt(-0.62, 0.78, softMat(0x1d1b26, { sheen: 0.8 }), 1.045);
      const front = mesh(new THREE.ConeGeometry(0.11 * s, bodyH * 0.9, 3), softMat(0xffffff)); front.position.set(0, bodyH * 0.3, br * 0.98); front.rotation.set(Math.PI, 0, 0); front.scale.z = 0.25; b.add(front);
      const bt = new THREE.Group(); bt.position.set(0, bodyH * 0.7, br * 0.66); bt.rotation.x = -0.5; b.add(bt);
      for (const sx of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(0.04 * s, 0.08 * s, 3), softMat(0x111111)); w.rotation.z = sx * Math.PI / 2; w.position.x = sx * 0.04 * s; bt.add(w); }
      break;
    }
    case 'raincoat': {
      const yel = softMat(0xffcc1a, { clearcoat: 0.9, roughness: 0.25 });
      shirt(-0.95, 0.8, yel, 1.065);
      const hood = mesh(new THREE.TorusGeometry(br * 0.62, 0.085 * s, 12, 28, Math.PI * 1.3), yel, ol);
      hood.rotation.set(Math.PI / 2, 0, Math.PI * 0.35 + Math.PI); hood.position.set(0, bodyH * 0.8, -0.04 * s); b.add(hood);
      for (let i = 0; i < 3; i++) { const btn = mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.01 * s, 10), softMat(0x2b2230)); btn.rotation.x = Math.PI / 2; btn.position.set(0, bodyH * (0.45 - i * 0.4), br * 1.07); b.add(btn); }
      break;
    }
    case 'hoodie': {
      const purple = softMat(TOP_COLOR.hoodie);
      shirt(-0.5, 0.8, purple, 1.045);
      // The hood, bunched up at the back of the neck, a front pocket and drawstrings.
      const hood = mesh(new THREE.TorusGeometry(br * 0.62, 0.09 * s, 12, 28, Math.PI * 1.3), purple, ol);
      hood.rotation.set(Math.PI / 2, 0, Math.PI * 0.35 + Math.PI); hood.position.set(0, bodyH * 0.8, -0.04 * s); b.add(hood);
      const pocket = mesh(new RoundedBoxGeometry(0.26 * s, 0.1 * s, 0.04 * s, 3, 0.02 * s), softMat(darken(TOP_COLOR.hoodie, 0.15)), ol);
      pocket.position.set(0, -0.12 * s, br * 0.98); b.add(pocket);
      for (const sx of [-1, 1]) {
        const str = mesh(new THREE.CylinderGeometry(0.008 * s, 0.008 * s, 0.14 * s, 6), softMat(0xffffff));
        str.position.set(sx * 0.05 * s, bodyH * 0.55, br * 0.92); str.rotation.x = -0.25; b.add(str);
      }
      break;
    }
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
    case 'armor': {
      const steel = softMat(0xb8c0cc, { metalness: 0.8, roughness: 0.3, sheen: 0 }), gold = softMat(0xffc93c, { metalness: 0.7, roughness: 0.25, sheen: 0 });
      shirt(-0.45, 0.78, steel, 1.06);
      b.add(mesh(beanGeometry(br, bodyH, -0.5, -0.4, 1.09), gold, ol)); b.add(mesh(beanGeometry(br, bodyH, 0.66, 0.74, 1.1), gold, ol));
      const crest = mesh(new RoundedBoxGeometry(0.14 * s, 0.17 * s, 0.03 * s, 2, 0.02 * s), softMat(0xd62828), ol); crest.position.set(0, 0.06 * s, br * 1.04); b.add(crest);
      for (const [w, h2] of [[0.035, 0.13], [0.1, 0.035]]) { const bar = mesh(new THREE.BoxGeometry(w * s, h2 * s, 0.02 * s), gold); bar.position.set(0, 0.06 * s, br * 1.04 + 0.012 * s); b.add(bar); }
      break;
    }
    case 'royalcape': {
      const cape = mesh(new THREE.CylinderGeometry(br * 1.08, br * 1.65, bodyH * 1.75, 24, 1, true, Math.PI * 0.55, Math.PI * 0.9), softMat(0x6a1fb0, { side: THREE.DoubleSide }), ol);
      cape.position.set(0, -bodyH * 0.12, -0.02 * s); b.add(cape);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, fur = mesh(new THREE.SphereGeometry(0.065 * s, 12, 8), softMat(0xffffff)); fur.position.set(Math.sin(a) * br * 0.86, bodyH * 0.72, Math.cos(a) * br * 0.86); b.add(fur); }
      const gem = mesh(new THREE.SphereGeometry(0.045 * s, 14, 10), softMat(0xe03a5a, { clearcoat: 1 }), 0.008 * s); gem.position.set(0, bodyH * 0.68, br * 1.02); b.add(gem);
      break;
    }
    case 'safety': shirt(-0.4, 0.76, softMat(0xffffff, { map: safetyTexture() }), 1.06); break;
    case 'none': break;
  }
}

// Orange safety vest with yellow and silver reflective bands: two round the middle, and one over each shoulder.
function safetyTexture() {
  const W = 512, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ff6a13'; g.fillRect(0, 0, W, H);
  const band = (x: number, y: number, w: number, h: number) => {
    const p = 9;
    g.fillStyle = '#e4ff3a'; g.fillRect(x, y, w, h);
    g.fillStyle = '#e9edf2'; if (w > h) g.fillRect(x, y + p, w, h - p * 2); else g.fillRect(x + p, y, w - p * 2, h);
  };
  // The texture wraps round from the front (both ends) to the back (the middle).
  for (const x of [46, W - 46, W / 2 - 46, W / 2 + 46]) band(x - 15, 0, 30, 130);
  band(0, 118, W, 36); band(0, 192, W, 36);
  g.fillStyle = '#3a3f4a'; g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H); // zip down the front
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Leather belt with a buckle, two pouches (pencil, screwdriver) and a hammer on the hip.
function addToolBelt(v: Visual, s: number, bodyH: number, br: number) {
  const ol = 0.014 * s, y = -bodyH * 0.4;
  const leather = softMat(0x7a4a24), dark = softMat(0x5a3418), steel = softMat(0xb8c0cc, { metalness: 0.75, roughness: 0.3, sheen: 0 });
  v.body.add(mesh(beanGeometry(br, bodyH, -0.48, -0.32, 1.1), leather, ol));
  const at = (yaw: number) => { const g = new THREE.Group(); g.position.set(Math.sin(yaw) * br * 1.06, y, Math.cos(yaw) * br * 1.06); g.rotation.y = yaw; v.body.add(g); return g; };
  const part = (g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, py: number, z: number) => { const o = mesh(geo, m, ol); o.position.set(x * s, py * s, z * s); g.add(o); return o; };
  part(at(0), new RoundedBoxGeometry(0.09 * s, 0.07 * s, 0.03 * s, 2, 0.01 * s), softMat(0xffc93c, { metalness: 0.7, roughness: 0.25 }), 0, 0, 0);
  for (const side of [-1, 1]) {
    const g = at(side * 0.75);
    part(g, new RoundedBoxGeometry(0.12 * s, 0.12 * s, 0.06 * s, 2, 0.02 * s), leather, 0, -0.06, 0.01);
    part(g, new RoundedBoxGeometry(0.13 * s, 0.035 * s, 0.07 * s, 2, 0.012 * s), dark, 0, -0.01, 0.01);
    const tool = side < 0 ? softMat(0xffd23f) : softMat(0xe53935);
    part(g, new THREE.CylinderGeometry(0.014 * s, 0.014 * s, 0.1 * s, 10), tool, side * 0.03, 0.05, 0.01);
  }
  const ham = at(1.75);
  part(ham, new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.22 * s, 10), softMat(0xc9965a), 0, -0.07, 0.02);
  part(ham, new RoundedBoxGeometry(0.13 * s, 0.05 * s, 0.05 * s, 2, 0.012 * s), steel, 0, 0.05, 0.02);
}

// ---------- knockout damage: the clay gets beaten up a bit more with every knockout this round ----------
// 1 dent in the head, 2 a bandage, 3 a black eye, 4 an arm bandage, 5 a bruise on the body, 6+ a crack.
export function setWear(v: Visual, level: number) {
  level = Math.min(6, Math.max(0, level));
  if (v.wearLevel === level) return;
  for (const o of v.wear ?? []) { o.parent?.remove(o); o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
  v.wear = []; v.wearLevel = level;
  const s = v.scale ?? 1, r = P.head.r * s, br = P.body.r * s;
  const add = (parent: THREE.Object3D, o: THREE.Object3D) => { parent.add(o); v.wear!.push(o); return o; };
  const onHeadAt = (o: THREE.Object3D, yaw: number, pitch: number, out = 0) => { const { pos, dir } = onHead(r, yaw, pitch, out); faceOut(o, pos, dir); return add(v.head, o); };
  const bandageMat = () => new THREE.MeshStandardMaterial({ color: 0xf2dcc0, roughness: 0.9 });
  if (level >= 1) { // a squashed dent: a darker, flattened patch
    const dent = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 16, 10), new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: 0.22, roughness: 1, depthWrite: false }));
    dent.scale.set(1.3, 1, 0.25); onHeadAt(dent, 1.15, 0.55, -0.004 * s);
  }
  if (level >= 2) { // a criss-cross bandage on the head
    const g = new THREE.Group();
    for (const a of [0.7, -0.7]) { const strip = new THREE.Mesh(new RoundedBoxGeometry(0.16 * s, 0.045 * s, 0.015 * s, 2, 0.007 * s), bandageMat()); strip.rotation.z = a; g.add(strip); }
    onHeadAt(g, -0.75, 0.6, 0.004 * s);
  }
  if (level >= 3) { // a black eye
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075 * s, 0.022 * s, 8, 24), new THREE.MeshStandardMaterial({ color: 0x4a2a5a, transparent: true, opacity: 0.75, roughness: 1 }));
    onHeadAt(ring, -0.36, 0.12, -0.008 * s);
  }
  if (level >= 4) { // a bandage wrapped round one arm
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * s, 0.092 * s, 0.09 * s, 16), bandageMat());
    wrap.position.y = 0.02 * s; add(v.arms[1], wrap);
  }
  if (level >= 5) { // a bruise on the belly
    const bruise = new THREE.Mesh(new THREE.CircleGeometry(0.07 * s, 20), new THREE.MeshStandardMaterial({ color: 0x5a2a6a, transparent: true, opacity: 0.45, roughness: 1, depthWrite: false }));
    bruise.position.set(0.12 * s, 0.05 * s, br * 1.03); bruise.rotation.y = 0.35; add(v.body, bruise);
  }
  if (level >= 6) { // a crack across the top of the head
    const crack = new THREE.Group();
    let x = 0, y = 0;
    for (let i = 0; i < 4; i++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, 0.008 * s, 0.006 * s), new THREE.MeshBasicMaterial({ color: 0x1a1426 })); const a = (i % 2 ? -0.6 : 0.5); seg.position.set(x, y, 0); seg.rotation.z = a; crack.add(seg); x += Math.cos(a) * 0.045 * s; y += Math.sin(a) * 0.045 * s; }
    onHeadAt(crack, 0.25, 0.95, 0.002 * s);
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
    // Reflections, so metal (golden gloves, gold and silver fighters) looks like metal in the lobby pictures too.
    previewScene.environment = new THREE.PMREMGenerator(previewRenderer).fromScene(new RoomEnvironment(), 0.04).texture;
    previewScene.environmentIntensity = 0.35;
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
