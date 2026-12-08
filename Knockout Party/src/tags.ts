// Tags the developer can give to people's accounts (see admin.ts for how they're proven).
// Order matters: the first one someone has decides their chat color.
export type TagId = 'moderator' | 'champion' | 'youtube' | 'vip' | 'tester' | 'completionist';
export const TAGS: Record<TagId, { label: string; icon: string; perm: string }> = {
  moderator: { label: 'Moderator', icon: '🔨', perm: 'Can kick and mute players in online lobbies' },
  champion: { label: 'Champion', icon: '🏆', perm: 'Gold explosion on every knockout they land' },
  youtube: { label: 'YouTube Creator', icon: '▶', perm: 'Red chat with a chime' },
  vip: { label: 'VIP', icon: '💎', perm: 'Sparkle trail when they run' },
  tester: { label: 'Tester', icon: '🧪', perm: 'Skip round button (pause menu) in games they host' },
  completionist: { label: 'Completionist', icon: '🌟', perm: 'Rainbow chat and a rainbow trail when they run' }, // earned: every achievement
};
export const TAG_IDS = Object.keys(TAGS) as TagId[];
// The ones the developer hands out (Completionist has to be earned).
export const GRANT_IDS = TAG_IDS.filter((t) => t !== 'completionist');
export const isTag = (s: unknown): s is TagId => TAG_IDS.includes(s as TagId);
// Keep only real tags from something another computer sent.
export const cleanTags = (a: unknown): TagId[] => (Array.isArray(a) ? TAG_IDS.filter((t) => a.includes(t)) : []);
export const badges = (tags: Iterable<TagId>) => { const s = new Set(tags); return TAG_IDS.filter((t) => s.has(t)).map((t) => `<span class="tag tag-${t}">${TAGS[t].icon} ${TAGS[t].label}</span>`).join(' '); };
