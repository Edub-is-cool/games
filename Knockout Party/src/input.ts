// Input: turns gamepads (USB or Bluetooth, through the Gamepad API) and two keyboard
// layouts into one FighterInput per device. Controls follow the Gang Beasts layout
// (Xbox names; Switch/PlayStation buttons in the same spot do the same thing):
//   left stick  move
//   A (tap)     jump          A (hold)  pull yourself up onto whatever you're holding (climb)
//   A (hold)    sprint while moving / pull yourself up while holding on      Y (hold)  lift
//   B (hold)    lie down
//   LB / RB     left / right arm: tap = punch, hold = grab   (Switch L / R)
//   X           headbutt      RT        kick         left-stick click  duck
//   LT (hold)   show names over heads (Switch ZL)
//   Start       pause menu (Switch +)

export interface FighterInput {
  moveX: number; // -1..1, right is +
  moveY: number; // -1..1, up on the stick (away from the camera) is +
  jump: boolean;
  sprint: boolean;
  lift: boolean;
  armL: boolean;
  armR: boolean;
  headbutt: boolean;
  kick: boolean;
  duck: boolean;
}

export interface MenuInput {
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; back: boolean; start: boolean;
  x: boolean; y: boolean; // X / Y buttons (lobby: change face / outfit)
}

export function emptyInput(): FighterInput {
  return { moveX: 0, moveY: 0, jump: false, sprint: false, lift: false, armL: false, armR: false, headbutt: false, kick: false, duck: false };
}

export interface Device {
  id: string;          // 'pad:0', 'kb1', 'kb2'
  label: string;       // shown in the lobby
  input: FighterInput; // held state this frame
  menu: MenuInput;     // edges (pressed this frame)
  names: boolean;      // holding the show-names button
  pause: boolean;      // pause pressed this frame
  anyPressed: boolean; // any button pressed this frame (for joining / struggling)
  layout?: PadLayout;  // controllers only: which button labels to use
  padName?: string;    // the browser's name for the controller (layout choice is saved per name)
  select: boolean;     // View / Create / Switch − pressed this frame (lobby: change controller type)
  dpad: { up: boolean; down: boolean; left: boolean; right: boolean }; // D-pad presses only (online: quick chat)
}

// Controller layouts. Gameplay goes by button POSITION on every controller, like Gang Beasts:
// bottom = jump/climb/sprint, right = lie down, left = headbutt, top = lift. On a Switch controller that's
// B jump, A lie down, Y headbutt, X lift. Menus on Switch use Nintendo's A = OK, B = back.
export type PadLayout = 'xbox' | 'playstation' | 'switch';
export const PAD_LAYOUTS: PadLayout[] = ['xbox', 'playstation', 'switch'];
export const LAYOUT_NAMES: Record<PadLayout, string> = { xbox: 'Xbox', playstation: 'PlayStation', switch: 'Switch' };
// Standard Gamepad API button numbers: 0 bottom, 1 right, 2 left, 3 top.
const FACE: Record<PadLayout, { jump: number; lie: number; headbutt: number; lift: number }> = {
  xbox: { jump: 0, lie: 1, headbutt: 2, lift: 3 },
  playstation: { jump: 0, lie: 1, headbutt: 2, lift: 3 },
  switch: { jump: 0, lie: 1, headbutt: 2, lift: 3 }, // Switch: B jumps/sprints, A lies down, Y headbutts, X lifts
};
export const BUTTON_NAMES: Record<PadLayout, Record<string, string>> = {
  xbox: { jump: 'A', lie: 'B', headbutt: 'X', lift: 'Y', armL: 'LB', armR: 'RB', kick: 'RT', names: 'LT', duck: 'L-stick click', pause: 'Start', select: 'View', confirm: 'A', back: 'B' },
  playstation: { jump: '✕', lie: '○', headbutt: '□', lift: '△', armL: 'L1', armR: 'R1', kick: 'R2', names: 'L2', duck: 'L3', pause: 'Options', select: 'Create', confirm: '✕', back: '○' },
  switch: { jump: 'B', lie: 'A', headbutt: 'Y', lift: 'X', armL: 'L', armR: 'R', kick: 'ZR', names: 'ZL', duck: 'L-stick click', pause: '+', select: '−', confirm: 'A', back: 'B' },
};

const savedLayouts: Record<string, PadLayout> = JSON.parse(localStorage.getItem('kp-pad-layouts') || '{}');

export function setLayout(dev: Device, layout: PadLayout) {
  dev.layout = layout;
  if (dev.padName) { savedLayouts[dev.padName] = layout; localStorage.setItem('kp-pad-layouts', JSON.stringify(savedLayouts)); }
}

// Switch controllers: Nintendo's own (vendor 057e) report "Pro Controller" / "Joy-Con"; other names cover more of them.
const isSwitchName = (n: string) => ['pro controller', 'switch', 'joy-con', 'joycon', 'joy con', 'nintendo', '057e'].some((k) => n.includes(k));

function detectLayout(name: string): PadLayout {
  const n = name.toLowerCase();
  if (isSwitchName(n)) return 'switch';
  if (n.includes('dualsense') || n.includes('dualshock') || n.includes('playstation') || n.includes('054c')) return 'playstation';
  return 'xbox';
}

const keys = new Set<string>();
const tapped = new Set<string>(); // pressed since the last poll, so taps shorter than a frame still count
const mouse = { left: false, right: false, tapL: false, tapR: false };
let tabHeld = false;

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return; // typing in a box isn't game input
  if (capture) {
    // Settings is waiting for a new key.
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && e.code && !e.code.startsWith('Meta')) { const cb = capture; capture = null; cb(e.code); }
    return;
  }
  keys.add(e.code);
  tapped.add(e.code);
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || (bound(e.code) && e.code !== 'Enter' && !e.metaKey)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); });
window.addEventListener('blur', () => { keys.clear(); mouse.left = mouse.right = false; });
window.addEventListener('mousedown', (e) => {
  if ((e.target as HTMLElement)?.closest('.ui-clickable')) return;
  if (e.button === 0) mouse.left = mouse.tapL = true;
  if (e.button === 2) mouse.right = mouse.tapR = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.left = false;
  if (e.button === 2) mouse.right = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

const devices = new Map<string, Device>();
const prevButtons = new Map<string, boolean[]>();

function makeDevice(id: string, label: string): Device {
  return {
    id, label, input: emptyInput(),
    menu: { up: false, down: false, left: false, right: false, confirm: false, back: false, start: false, x: false, y: false },
    names: false, pause: false, anyPressed: false, select: false, dpad: { up: false, down: false, left: false, right: false },
  };
}

function getDevice(id: string, label: string): Device {
  let d = devices.get(id);
  if (!d) { d = makeDevice(id, label); devices.set(id, d); }
  d.label = label;
  return d;
}

const DEAD = 0.22;
function dz(v: number) { return Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD); }

function padLabel(name: string) {
  const n = name.toLowerCase();
  if (n.includes('xbox') || n.includes('xinput') || n.includes('045e')) return 'Xbox controller';
  if (n.includes('dualsense') || n.includes('dualshock') || n.includes('playstation') || n.includes('054c')) return 'PlayStation controller';
  if (isSwitchName(n)) return 'Switch controller';
  return 'Controller';
}

// Keyboard layouts. kb1 = WASD side (mouse buttons also work as arms), kb2 = arrows side.
// These are the defaults; players can change them in Settings (saved in localStorage `kp-keys`).
export type KbId = 'kb1' | 'kb2';
export type KeyAction = 'up' | 'down' | 'left' | 'right' | 'jump' | 'sprint' | 'lift' | 'armL' | 'armR' | 'headbutt' | 'kick' | 'duck' | 'names' | 'pause';
export const KEY_ACTIONS: [KeyAction, string][] = [['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'], ['jump', 'Jump / climb'], ['sprint', 'Sprint'],
  ['armL', 'Left arm'], ['armR', 'Right arm'], ['lift', 'Lift'], ['headbutt', 'Headbutt'], ['kick', 'Kick'], ['duck', 'Lie down'], ['names', 'Show names'], ['pause', 'Pause']];
const KB: Record<KbId, Record<KeyAction, string>> = {
  kb1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', lift: 'KeyR',
    armL: 'KeyQ', armR: 'KeyE', headbutt: 'KeyF', kick: 'KeyC', duck: 'ControlLeft', names: 'Tab', pause: 'Escape' },
  kb2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', jump: 'Slash', sprint: 'ShiftRight', lift: 'KeyP',
    armL: 'Comma', armR: 'Period', headbutt: 'KeyL', kick: 'KeyK', duck: 'ControlRight', names: 'Quote', pause: 'Backspace' },
};
// Menus always use the default keys, so changing your keys can never lock you out of them.
const MENU_KB = {
  kb1: { confirm: ['Space', 'Enter'], back: ['Escape'] },
  kb2: { confirm: ['Slash'], back: ['Backspace'] },
};
const binds: Record<KbId, Record<KeyAction, string>> = { kb1: { ...KB.kb1 }, kb2: { ...KB.kb2 } };
try {
  const saved = JSON.parse(localStorage.getItem('kp-keys') || '{}');
  for (const id of ['kb1', 'kb2'] as KbId[]) for (const [a] of KEY_ACTIONS) if (typeof saved?.[id]?.[a] === 'string') binds[id][a] = saved[id][a];
} catch { /* keep the defaults */ }
const bound = (code: string) => (['kb1', 'kb2'] as KbId[]).some((id) => Object.values(binds[id]).includes(code));

export const keyOf = (id: KbId, a: KeyAction) => keyName(binds[id][a]);
// Put `code` on an action. If another action (on either keyboard side) had that key, the two swap keys.
export function bindKey(id: KbId, action: KeyAction, code: string) {
  const old = binds[id][action];
  for (const k of ['kb1', 'kb2'] as KbId[]) for (const [a] of KEY_ACTIONS) if (binds[k][a] === code) binds[k][a] = old;
  binds[id][action] = code;
  localStorage.setItem('kp-keys', JSON.stringify(binds));
}
export function resetKeys() {
  for (const id of ['kb1', 'kb2'] as KbId[]) binds[id] = { ...KB[id] };
  localStorage.removeItem('kp-keys');
}
// Call back with the next key pressed (instead of it counting as game input).
let capture: ((code: string) => void) | null = null;
export function captureKey(cb: ((code: string) => void) | null) { capture = cb; }

const KEY_NAMES: Record<string, string> = { Space: 'Space', Slash: '/', Comma: ',', Period: '.', Quote: "'", Semicolon: ';', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Escape: 'Esc', CapsLock: 'Caps Lock' };
export function keyName(code: string) { return KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); }

const prevKbState = new Map<string, Record<string, boolean>>();

function pollKeyboard(id: KbId) {
  const m = binds[id], def = KB[id];
  const d = getDevice(id, id === 'kb1' ? 'Keyboard (WASD)' : 'Keyboard (arrows)');
  const k = (c: string) => keys.has(c) || tapped.has(c);
  const x = (k(m.right) ? 1 : 0) - (k(m.left) ? 1 : 0);
  const y = (k(m.up) ? 1 : 0) - (k(m.down) ? 1 : 0);
  const len = Math.hypot(x, y) || 1;
  const i = d.input;
  i.moveX = x / len; i.moveY = y / len;
  i.jump = k(m.jump); i.sprint = k(m.sprint) || k(m.jump); i.lift = k(m.lift); // hold jump to sprint too
  i.armL = k(m.armL) || (id === 'kb1' && (mouse.left || mouse.tapL));
  i.armR = k(m.armR) || (id === 'kb1' && (mouse.right || mouse.tapR));
  i.headbutt = k(m.headbutt); i.kick = k(m.kick); i.duck = k(m.duck);
  d.names = k(m.names);
  const now: Record<string, boolean> = {
    up: k(def.up), down: k(def.down), left: k(def.left), right: k(def.right),
    confirm: MENU_KB[id].confirm.some(k), back: MENU_KB[id].back.some(k), pause: k(m.pause), x: k(def.headbutt), y: k(def.lift),
    any: i.jump || i.armL || i.armR || i.headbutt || i.kick || i.lift || i.sprint,
  };
  const prev = prevKbState.get(id) || {};
  const edge = (n: string) => now[n] && !prev[n];
  d.menu.up = edge('up'); d.menu.down = edge('down'); d.menu.left = edge('left'); d.menu.right = edge('right');
  d.menu.confirm = edge('confirm'); d.menu.back = edge('back'); d.menu.start = false;
  d.menu.x = edge('x'); d.menu.y = edge('y');
  d.pause = edge('pause');
  d.anyPressed = edge('any') || d.menu.confirm;
  prevKbState.set(id, now);
}

// Stick-as-dpad repeat for menus.
const stickLatch = new Map<string, { x: number; y: number }>();

function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const seen = new Set<string>();
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const id = 'pad:' + p.index;
    seen.add(id);
    const d = getDevice(id, padLabel(p.id));
    if (d.padName !== p.id || !d.layout) { d.padName = p.id; d.layout = savedLayouts[p.id] ?? detectLayout(p.id); }
    d.label = LAYOUT_NAMES[d.layout] + ' controller';
    const F = FACE[d.layout];
    const b = (n: number) => !!p.buttons[n]?.pressed;
    const bv = (n: number) => p.buttons[n]?.value ?? 0;
    const ax = dz(p.axes[0] ?? 0), ay = dz(p.axes[1] ?? 0);
    const len = Math.hypot(ax, ay);
    const i = d.input;
    i.moveX = len > 1 ? ax / len : ax;
    i.moveY = len > 1 ? -ay / len : -ay;
    // Bottom button: tap = jump, hold while moving = sprint, hold while holding on = climb. Right button: hold = lie down.
    i.jump = b(F.jump); i.sprint = b(F.jump); i.headbutt = b(F.headbutt); i.lift = b(F.lift);
    i.armL = b(4); i.armR = b(5); i.kick = b(7) || bv(7) > 0.4; i.duck = b(F.lie) || b(10);
    d.names = b(6) || bv(6) > 0.4;
    const now = p.buttons.map((x) => x.pressed);
    // First time we see this controller: don't treat buttons it's already holding as new presses.
    if (!prevButtons.has(id)) prevButtons.set(id, now);
    const prev = prevButtons.get(id)!;
    const edge = (n: number) => !!now[n] && !prev[n];
    const latch = stickLatch.get(id) || { x: 0, y: 0 };
    const sx = Math.abs(ax) > 0.6 ? Math.sign(ax) : 0;
    const sy = Math.abs(ay) > 0.6 ? Math.sign(ay) : 0;
    d.menu.up = edge(12) || (sy === -1 && latch.y !== -1);
    d.menu.down = edge(13) || (sy === 1 && latch.y !== 1);
    d.menu.left = edge(14) || (sx === -1 && latch.x !== -1);
    d.menu.right = edge(15) || (sx === 1 && latch.x !== 1);
    stickLatch.set(id, { x: sx, y: sy });
    const sw = d.layout === 'switch';
    d.menu.confirm = edge(sw ? 1 : 0); d.menu.back = edge(sw ? 0 : 1); d.menu.start = edge(9);
    d.menu.x = edge(F.headbutt); d.menu.y = edge(F.lift);
    d.pause = edge(9);
    d.select = edge(8);
    d.dpad = { up: edge(12), down: edge(13), left: edge(14), right: edge(15) };
    d.anyPressed = [0, 1, 2, 3, 4, 5, 7, 9].some(edge);
    prevButtons.set(id, now);
  }
  for (const id of [...devices.keys()]) {
    if (id.startsWith('pad:') && !seen.has(id)) devices.delete(id);
  }
}

export function pollInput() {
  pollKeyboard('kb1');
  pollKeyboard('kb2');
  tapped.clear();
  mouse.tapL = mouse.tapR = false;
  pollPads();
  tabHeld = [...devices.values()].some((d) => d.names);
}

export function allDevices(): Device[] { return [...devices.values()]; }
export function device(id: string): Device | undefined { return devices.get(id); }
// Names over heads: while the names button is held, or all the time (a setting).
let namesAlways = localStorage.getItem('kp-names') === 'always';
export function namesOn() { return namesAlways; }
export function toggleNames() { namesAlways = !namesAlways; localStorage.setItem('kp-names', namesAlways ? 'always' : 'hold'); }
export function namesHeld() { return tabHeld || namesAlways; }
