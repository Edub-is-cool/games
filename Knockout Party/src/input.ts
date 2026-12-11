// Input: turns gamepads (USB or Bluetooth, through the Gamepad API) and two keyboard
// layouts into one FighterInput per device. Controls follow the Gang Beasts layout
// (Xbox names; Switch/PlayStation buttons in the same spot do the same thing):
//   left stick  move
//   A (tap)     jump          A (hold)  pull yourself up onto whatever you're holding (climb)
//   A (hold)    sprint while moving / pull yourself up while holding on      Y (hold)  lift
//   B (hold)    lie down
//   LB / RB     left / right arm: tap = punch, hold = grab   (Switch L / R)
//   X           headbutt      RT        kick         left-stick click  duck
//   D-pad down  body slam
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
  slam: boolean; // body slam (D-pad down)
  throw: boolean; // throw what you're holding (D-pad up; user request)
}

export interface MenuInput {
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; back: boolean; start: boolean;
  x: boolean; y: boolean; // X / Y buttons (lobby: change face / outfit)
}

export function emptyInput(): FighterInput {
  return { moveX: 0, moveY: 0, jump: false, sprint: false, lift: false, armL: false, armR: false, headbutt: false, kick: false, duck: false, slam: false, throw: false };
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
// B jump, A lie down, Y headbutt, X lift. Menus on Switch: A = OK, B = back, by the letters on the pad (user request).
export type PadLayout = 'xbox' | 'playstation' | 'switch';
export const PAD_LAYOUTS: PadLayout[] = ['xbox', 'playstation', 'switch'];
export const LAYOUT_NAMES: Record<PadLayout, string> = { xbox: 'Xbox', playstation: 'PlayStation', switch: 'Switch' };
export const BUTTON_NAMES: Record<PadLayout, Record<string, string>> = {
  xbox: { jump: 'A', lie: 'B', headbutt: 'X', lift: 'Y', armL: 'LB', armR: 'RB', kick: 'RT', names: 'LT', duck: 'L-stick click', pause: 'Start', select: 'View', confirm: 'A', back: 'B' },
  playstation: { jump: '✕', lie: '○', headbutt: '□', lift: '△', armL: 'L1', armR: 'R1', kick: 'R2', names: 'L2', duck: 'L3', pause: 'Options', select: 'Create', confirm: '✕', back: '○' },
  switch: { jump: 'B', lie: 'A', headbutt: 'Y', lift: 'X', armL: 'L', armR: 'R', kick: 'ZR', names: 'ZL', duck: 'L-stick click', pause: '+', select: '−', confirm: 'A', back: 'B' },
};

// Which button number does what. Most controllers use the browser's "standard" numbering (by position:
// 0 bottom, 1 right, 2 left, 3 top). Some (8BitDo in D-input / Mac mode, and other non-standard pads) number
// their buttons differently, so they get their own map; players can also set every button by hand
// (Settings → Controllers → Set buttons, saved per controller name in localStorage `kp-pad-maps`).
export type PadAction = 'jump' | 'lie' | 'headbutt' | 'lift' | 'armL' | 'armR' | 'kick' | 'names' | 'duck' | 'slam' | 'select' | 'pause';
export type PadMap = Record<PadAction, number>; // a button number; slam -1 = D-pad down
export const PAD_ACTIONS: [PadAction, string][] = [['jump', 'Jump / climb / sprint'], ['lie', 'Lie down'], ['headbutt', 'Headbutt'], ['lift', 'Lift'],
  ['armL', 'Left arm'], ['armR', 'Right arm'], ['kick', 'Kick'], ['names', 'Show names'], ['duck', 'Lie down (stick click)'], ['slam', 'Body slam'], ['select', 'Select / change controller type'], ['pause', 'Pause']];
const STANDARD_MAP: PadMap = { jump: 0, lie: 1, headbutt: 2, lift: 3, armL: 4, armR: 5, names: 6, kick: 7, select: 8, pause: 9, duck: 10, slam: -1 };
// 8BitDo controllers in D-input mode (and many generic pads the browser can't map): B1 bottom, B0 right, B4 left, B3 top,
// L/R on 6/7, ZL/ZR on 8/9, select/start on 10/11, stick click on 13, D-pad on a hat axis.
const RAW_8BITDO_MAP: PadMap = { jump: 1, lie: 0, headbutt: 4, lift: 3, armL: 6, armR: 7, names: 8, kick: 9, select: 10, pause: 11, duck: 13, slam: -1 };
const savedMaps: Record<string, PadMap> = (() => { try { return JSON.parse(localStorage.getItem('kp-pad-maps') || '{}'); } catch { return {}; } })();
const is8BitDo = (n: string) => /8bitdo|2dc8/i.test(n);
// Controllers with a D-pad instead of a left stick (the first 8BitDo Lite, Zero, SNES-style pads): the D-pad moves you.
const stickless = (n: string) => /8bitdo (lite|zero)(?! ?(2|se))|snes|n30|sn30(?! ?pro)/i.test(n);
// Safari (iPad, iPhone, Mac) reads controllers through Apple's game controller support, which numbers Nintendo-style
// pads by the letter on the button (A = 0, B = 1) instead of by position.
const appleLetters = /Apple/.test(navigator.vendor); // Safari, and every browser on iPad/iPhone (they all use Safari's engine)
function padMapFor(p: Gamepad): PadMap {
  const saved = savedMaps[p.id];
  if (saved) return { ...STANDARD_MAP, ...saved };
  return p.mapping !== 'standard' && is8BitDo(p.id) ? RAW_8BITDO_MAP : STANDARD_MAP;
}
export function padMapOf(devId: string): PadMap {
  const p = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find((g) => g && 'pad:' + g.index === devId);
  return p ? { ...padMapFor(p) } : { ...STANDARD_MAP };
}
export function hasCustomMap(name: string) { return !!savedMaps[name]; }
export function setPadMap(name: string, map: PadMap | null) {
  if (map) savedMaps[name] = map; else delete savedMaps[name];
  localStorage.setItem('kp-pad-maps', JSON.stringify(savedMaps));
}
// Settings asks for "the next button pressed on this controller" while setting buttons.
let padCapture: { id: string; cb: (button: number) => void } | null = null;
export function capturePadButton(devId: string | null, cb?: (button: number) => void) { padCapture = devId && cb ? { id: devId, cb } : null; }
export const padCapturing = () => !!padCapture;

// D-pad as booleans: standard pads use buttons 12-15; others usually report a hat switch on an axis
// (-1 up, going clockwise in steps of 2/7; above 1 = not pressed).
function readDpad(p: Gamepad) {
  const b = (n: number) => !!p.buttons[n]?.pressed;
  const d = { up: false, down: false, left: false, right: false };
  if (p.mapping === 'standard') { d.up = b(12); d.down = b(13); d.left = b(14); d.right = b(15); return d; }
  const v = p.axes[9]; // Chrome puts the hat switch on axis 9
  if (v !== undefined && Math.abs(v) <= 1.05) {
    const step = Math.round((v + 1) / (2 / 7));
    if (step >= 0 && step <= 7) {
      d.up = step === 0 || step === 1 || step === 7; d.right = step >= 1 && step <= 3; d.down = step >= 3 && step <= 5; d.left = step >= 5 && step <= 7;
      return d;
    }
  }
  if (p.buttons.length > 15 && is8BitDo(p.id) === false) { d.up = b(12); d.down = b(13); d.left = b(14); d.right = b(15); }
  return d;
}

const savedLayouts: Record<string, PadLayout> = JSON.parse(localStorage.getItem('kp-pad-layouts') || '{}');

export function setLayout(dev: Device, layout: PadLayout) {
  dev.layout = layout;
  if (dev.padName) { savedLayouts[dev.padName] = layout; localStorage.setItem('kp-pad-layouts', JSON.stringify(savedLayouts)); }
}

// Switch controllers: Nintendo's own (vendor 057e) report "Pro Controller" / "Joy-Con"; other names cover more of them.
const isSwitchName = (n: string) => ['pro controller', 'switch', 'joy-con', 'joycon', 'joy con', 'nintendo', '057e'].some((k) => n.includes(k));

function detectLayout(name: string): PadLayout {
  const n = name.toLowerCase();
  if (isSwitchName(n) || /8bitdo (lite|zero|sn30|n30)/.test(n)) return 'switch'; // Nintendo-style labels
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
  // In a match no key should reach the browser (on iPad a controller can send keys that jump to the address bar).
  if (document.body.classList.contains('in-game') && !e.metaKey && !e.ctrlKey) e.preventDefault();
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
const prevPad = new Map<string, { up: boolean; down: boolean; left: boolean; right: boolean }>();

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
export type KeyAction = 'up' | 'down' | 'left' | 'right' | 'jump' | 'sprint' | 'lift' | 'armL' | 'armR' | 'headbutt' | 'kick' | 'slam' | 'throw' | 'duck' | 'names' | 'pause';
export const KEY_ACTIONS: [KeyAction, string][] = [['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'], ['jump', 'Jump / climb'], ['sprint', 'Sprint'],
  ['armL', 'Left arm'], ['armR', 'Right arm'], ['lift', 'Lift'], ['headbutt', 'Headbutt'], ['kick', 'Kick'], ['slam', 'Body slam'], ['throw', 'Throw'], ['duck', 'Lie down'], ['names', 'Show names'], ['pause', 'Pause']];
const KB: Record<KbId, Record<KeyAction, string>> = {
  kb1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', lift: 'KeyR',
    armL: 'KeyQ', armR: 'KeyE', headbutt: 'KeyF', kick: 'KeyC', slam: 'KeyV', throw: 'KeyG', duck: 'ControlLeft', names: 'Tab', pause: 'Escape' },
  kb2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', jump: 'Slash', sprint: 'ShiftRight', lift: 'KeyP',
    armL: 'Comma', armR: 'Period', headbutt: 'KeyL', kick: 'KeyK', slam: 'Semicolon', throw: 'BracketRight', duck: 'ControlRight', names: 'Quote', pause: 'Backspace' },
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
  i.headbutt = k(m.headbutt); i.kick = k(m.kick); i.duck = k(m.duck); i.slam = k(m.slam); i.throw = k(m.throw);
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
    const M = padMapFor(p);
    const b = (n: number) => n >= 0 && !!p.buttons[n]?.pressed;
    const bv = (n: number) => (n >= 0 ? p.buttons[n]?.value ?? 0 : 0);
    const pad = readDpad(p);
    const now = p.buttons.map((x) => x.pressed);
    // First time we see this controller: don't treat buttons it's already holding as new presses.
    if (!prevButtons.has(id)) prevButtons.set(id, now);
    const prev = prevButtons.get(id)!;
    const edge = (n: number) => n >= 0 && !!now[n] && !prev[n];
    // Setting buttons in Settings: the next new press is the answer, and nothing else happens.
    if (padCapture && padCapture.id === id) {
      const hit = now.findIndex((x, n) => x && !prev[n]);
      prevButtons.set(id, now);
      d.input = emptyInput(); d.menu = { up: false, down: false, left: false, right: false, confirm: false, back: false, start: false, x: false, y: false };
      d.pause = d.select = d.anyPressed = false; d.dpad = { up: false, down: false, left: false, right: false };
      if (hit >= 0) { const cb = padCapture.cb; padCapture = null; cb(hit); }
      continue;
    }
    let ax = dz(p.axes[0] ?? 0), ay = dz(p.axes[1] ?? 0);
    const noStick = stickless(p.id);
    if (noStick && !ax && !ay) { ax = (pad.right ? 1 : 0) - (pad.left ? 1 : 0); ay = (pad.down ? 1 : 0) - (pad.up ? 1 : 0); } // D-pad moves
    const len = Math.hypot(ax, ay);
    const i = d.input;
    i.moveX = len > 1 ? ax / len : ax;
    i.moveY = len > 1 ? -ay / len : -ay;
    // Bottom button: tap = jump, hold while moving = sprint, hold while holding on = climb. Right button: hold = lie down.
    i.jump = b(M.jump); i.sprint = b(M.jump); i.headbutt = b(M.headbutt); i.lift = b(M.lift);
    i.armL = b(M.armL); i.armR = b(M.armR); i.kick = b(M.kick) || bv(M.kick) > 0.4; i.duck = b(M.lie) || b(M.duck);
    // Body slam: D-pad down, unless it's set to a button (or the D-pad moves you: then it's the select button).
    i.slam = M.slam >= 0 ? b(M.slam) : noStick ? b(M.select) : pad.down;
    i.throw = !noStick && pad.up; // D-pad up: throw what you're holding (user request)
    d.names = b(M.names) || bv(M.names) > 0.4;
    const pp = prevPad.get(id) ?? { up: false, down: false, left: false, right: false };
    const pe = { up: pad.up && !pp.up, down: pad.down && !pp.down, left: pad.left && !pp.left, right: pad.right && !pp.right };
    prevPad.set(id, pad);
    const latch = stickLatch.get(id) || { x: 0, y: 0 };
    const sx = Math.abs(ax) > 0.6 ? Math.sign(ax) : 0;
    const sy = Math.abs(ay) > 0.6 ? Math.sign(ay) : 0;
    d.menu.up = pe.up || (sy === -1 && latch.y !== -1);
    d.menu.down = pe.down || (sy === 1 && latch.y !== 1);
    d.menu.left = pe.left || (sx === -1 && latch.x !== -1);
    d.menu.right = pe.right || (sx === 1 && latch.x !== 1);
    stickLatch.set(id, { x: sx, y: sy });
    // Menus: bottom = OK, right = back; on Switch the letters count: A = OK, B = back (user request). Chrome numbers a
    // Switch pad's buttons by position (A is the right button, 1), but Safari on iPad/Mac numbers them by letter (A is 0),
    // so on Apple's Safari the Switch A is the first button.
    const swA = d.layout === 'switch' ? (appleLetters ? 0 : M.lie) : M.jump;
    const swB = d.layout === 'switch' ? (appleLetters ? 1 : M.jump) : M.lie;
    d.menu.confirm = edge(swA); d.menu.back = edge(swB); d.menu.start = edge(M.pause);
    d.menu.x = edge(M.headbutt); d.menu.y = edge(M.lift);
    d.pause = edge(M.pause);
    d.select = edge(M.select);
    d.dpad = noStick ? { up: false, down: false, left: false, right: false } : pe; // stickless: the D-pad is for moving, not quick chat
    d.anyPressed = [M.jump, M.lie, M.headbutt, M.lift, M.armL, M.armR, M.kick, M.pause].some(edge);
    prevButtons.set(id, now);
  }
  for (const id of [...devices.keys()]) {
    if (id.startsWith('pad:') && !seen.has(id)) devices.delete(id);
  }
}

// Keep the keyboard focus on the game itself (not on nothing, a button or the browser's address bar), so a controller
// press on iPad doesn't wander off to the search bar. Text boxes being typed in keep their focus.
let lastFocusFix = 0;
function keepFocus() {
  const now = performance.now();
  if (now - lastFocusFix < 250) return;
  lastFocusFix = now;
  const a = document.activeElement as HTMLElement | null;
  if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName)) return;
  const app = document.getElementById('app');
  if (app && a !== app) app.focus({ preventScroll: true });
}

export function pollInput() {
  pollKeyboard('kb1');
  pollKeyboard('kb2');
  tapped.clear();
  mouse.tapL = mouse.tapR = false;
  pollPads();
  if ([...devices.values()].some((d) => d.layout && (d.anyPressed || d.pause || d.select || d.input.moveX || d.input.moveY))) keepFocus();
  tabHeld = [...devices.values()].some((d) => d.names);
}

export function allDevices(): Device[] { return [...devices.values()]; }
export function device(id: string): Device | undefined { return devices.get(id); }
// Names over heads: while the names button is held, or all the time (a setting).
let namesAlways = localStorage.getItem('kp-names') === 'always';
export function namesOn() { return namesAlways; }
export function toggleNames() { namesAlways = !namesAlways; localStorage.setItem('kp-names', namesAlways ? 'always' : 'hold'); }
export function namesHeld() { return tabHeld || namesAlways; }
