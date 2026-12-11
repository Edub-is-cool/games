// Tags the developer can give to people's accounts (see admin.ts for how they're proven).
// Order matters: the first one someone has decides their chat color.
export type TagId = 'moderator' | 'champion' | 'youtube' | 'vip' | 'tester' | 'completionist';
export const TAGS: Record<TagId, { label: string; icon: string; perm: string }> = {
  completionist: { label: 'Completionist', icon: '🌟', perm: 'Rainbow chat, a rainbow trail when they run, and 8 extra fighter colors' }, // earned: every achievement (first: it wins the chat color unless they pick another)
  moderator: { label: 'Moderator', icon: '🔨', perm: 'Can kick and mute players in online lobbies' },
  champion: { label: 'Champion', icon: '🏆', perm: 'Gold explosion on every knockout they land' },
  youtube: { label: 'YouTube Creator', icon: '▶', perm: 'Red chat with a chime' },
  vip: { label: 'VIP', icon: '💎', perm: 'Sparkle trail when they run' },
  tester: { label: 'Tester', icon: '🧪', perm: 'Skip round button (pause menu) in games they host' },
};
export const TAG_IDS = Object.keys(TAGS) as TagId[];
// Players with more than one tag can pick which one colors their chat and which trail they run with
// (saved in this browser, localStorage `kp-tag-style`). 'auto' = the first in TAG_IDS order.
export type TrailTag = 'vip' | 'completionist';
export interface TagStyle { chat: TagId | 'auto'; trail: TrailTag | 'auto' | 'none'; }
export function loadTagStyle(): TagStyle {
  try { const s = JSON.parse(localStorage.getItem('kp-tag-style') || '{}'); return cleanStyle(s); } catch { return { chat: 'auto', trail: 'auto' }; }
}
export function saveTagStyle(s: TagStyle) { localStorage.setItem('kp-tag-style', JSON.stringify(s)); }
export function cleanStyle(s: any): TagStyle {
  return { chat: isTag(s?.chat) ? s.chat : 'auto', trail: s?.trail === 'vip' || s?.trail === 'completionist' || s?.trail === 'none' ? s.trail : 'auto' };
}
// The tag that colors someone's chat: their pick if they have it, else their top tag.
export const chatTagOf = (tags: TagId[], s: TagStyle): TagId | undefined => (s.chat !== 'auto' && tags.includes(s.chat) ? s.chat : TAG_IDS.find((t) => tags.includes(t)));
// The trail they run with: their pick if they have it, else rainbow over sparkles.
export function trailOf(tags: TagId[], s: TagStyle): TrailTag | null {
  if (s.trail === 'none') return null;
  if (s.trail !== 'auto' && tags.includes(s.trail)) return s.trail;
  return tags.includes('completionist') ? 'completionist' : tags.includes('vip') ? 'vip' : null;
}
// The ones the developer hands out (Completionist has to be earned).
export const GRANT_IDS = TAG_IDS.filter((t) => t !== 'completionist');
export const isTag = (s: unknown): s is TagId => TAG_IDS.includes(s as TagId);
// Keep only real tags from something another computer sent.
export const cleanTags = (a: unknown): TagId[] => (Array.isArray(a) ? TAG_IDS.filter((t) => a.includes(t)) : []);
export const badges = (tags: Iterable<TagId>) => { const s = new Set(tags); return TAG_IDS.filter((t) => s.has(t)).map((t) => `<span class="tag tag-${t}">${TAGS[t].icon} ${TAGS[t].label}</span>`).join(' '); };
