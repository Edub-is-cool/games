// Achievements and the costume pieces they unlock. Earned ones are saved with the account
// (or in this browser if there's no account yet).
import type { Account } from './account';

export type AchievementId = 'mommysboy' | 'heavyweight' | 'winner' | 'untouchable' | 'survivor' | 'hilltop' | 'flyer' | 'fishfood' | 'bigcheese' | 'friendly' | 'tourist'
  | 'pinwizard' | 'toasty' | 'grandprize' | 'scratched' | 'skyhigh' | 'hordehero' | 'marathon' | 'unstoppable' | 'comeback' | 'flagbearer';
interface Achievement {
  name: string; icon: string; how: string; reward: string;
  // Ones that count something from the account: [how many so far, how many it takes].
  progress?: (a: Account, maps: number) => [number, number];
}
export const ACHIEVEMENTS: Record<AchievementId, Achievement> = {
  heavyweight: { name: 'Heavyweight', icon: '🥊', how: 'Land 50 knockouts', reward: 'Golden gloves', progress: (a) => [a.stats.kos, 50] },
  winner: { name: 'Winner Winner', icon: '🏅', how: 'Win 10 matches', reward: 'Laurel wreath', progress: (a) => [a.stats.wins, 10] },
  untouchable: { name: 'Untouchable', icon: '✨', how: 'Win a Brawl or Crews match to 3 or more without going out once (in a game on this computer)', reward: 'Star eyes' },
  survivor: { name: 'Goon Squasher', icon: '🧟', how: 'Survive 10 waves in one Horde game', reward: 'Knight armor', progress: (a) => [a.stats.horde.bestWave, 10] },
  hilltop: { name: 'Top of the World', icon: '⛰️', how: 'Win 3 King of the Hill matches', reward: 'Royal cape', progress: (a) => [a.stats.hill.wins, 3] },
  flyer: { name: 'Frequent Flyer', icon: '✈️', how: 'Get knocked out of the round 50 times', reward: 'Aviator cap', progress: (a) => [a.stats.outs, 50] },
  fishfood: { name: 'Fish Food', icon: '🦈', how: 'Get eaten by a shark', reward: 'Shark fin hat' },
  bigcheese: { name: 'The Big Cheese', icon: '🧀', how: 'Win a Brawl or Crews round on Big Cheese', reward: 'Cheese hat' },
  mommysboy: { name: "Mommy's Boy", icon: '🍼', how: "In Crow's Nest, win a round because Mama Crow took everyone else out", reward: 'Pacifier face' },
  friendly: { name: 'Party Animal', icon: '🪩', how: 'Have 3 friends', reward: 'Disco pants', progress: (a) => [a.friends.length, 3] },
  tourist: { name: 'World Tour', icon: '🗺️', how: 'Play on every map', reward: 'Explorer hat', progress: (a, maps) => [a.maps?.length ?? 0, maps] },
  // More achievements (user request: there weren't enough).
  pinwizard: { name: 'Pinball Wizard', icon: '🎱', how: 'Win a Brawl or Crews round on Flipper Frenzy', reward: 'Pinball hat' },
  toasty: { name: 'Toasty!', icon: '🍞', how: 'Get popped by the toaster on Kitchen Counter', reward: 'Toast hat' },
  grandprize: { name: 'Grand Prize', icon: '🧸', how: 'Get won by the claw on Prize Grab', reward: 'Teddy bear hat' },
  scratched: { name: 'Broken Record', icon: '🎵', how: 'Get scratched by the needle on Record Scratch', reward: 'Record beret' },
  skyhigh: { name: 'Sky High', icon: '🎈', how: 'Get BOINGed in the Bounce House', reward: 'Balloon hat' },
  hordehero: { name: 'Horde Hero', icon: '🏆', how: 'Survive 20 waves in one Horde game', reward: 'Trophy hat', progress: (a) => [a.stats.horde.bestWave, 20] },
  marathon: { name: 'Marathon', icon: '🏃', how: 'Play 100 matches', reward: 'Sweatband', progress: (a) => [a.stats.matches, 100] },
  unstoppable: { name: 'Unstoppable', icon: '🔥', how: 'Land 250 knockouts', reward: 'Flame hat', progress: (a) => [a.stats.kos, 250] },
  flagbearer: { name: 'Flag Bearer', icon: '🚩', how: 'Capture 5 flags in Capture the Flag', reward: 'Pennant hat', progress: (a) => [a.stats.caps ?? 0, 5] },
  comeback: { name: 'Comeback Kid', icon: '🍀', how: 'Win a Brawl or Crews round after being knocked out 3 times in it', reward: 'Lucky clover' },
};
export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS) as AchievementId[];
export const isAchievement = (s: unknown): s is AchievementId => ACHIEVEMENT_IDS.includes(s as AchievementId);
export const cleanAchievements = (a: unknown): AchievementId[] => (Array.isArray(a) ? a.filter(isAchievement) : []);
export const hasAll = (have: AchievementId[]) => ACHIEVEMENT_IDS.every((id) => have.includes(id)); // → the Completionist tag
// Earned achievements whose requirement you still meet now. When we make one harder (new maps for World Tour) or add a
// new achievement, the Completionist tag goes away until you've done the new part too (user request); the achievement
// itself and its costume piece stay. Party Animal isn't rechecked (losing a friend shouldn't take it).
export function stillMet(have: AchievementId[], a: Account | null | undefined, maps: number): AchievementId[] {
  return have.filter((id) => { const p = a && id !== 'friendly' ? ACHIEVEMENTS[id].progress?.(a, maps) : undefined; return !p || p[0] >= p[1]; });
}
export const isComplete = (have: AchievementId[], a: Account | null | undefined, maps: number) => hasAll(stillMet(have, a, maps));
// Costume pieces you have to earn ("slot:item").
export const LOCKED: Record<string, AchievementId> = {
  'face:pacifier': 'mommysboy', 'face:starry': 'untouchable', 'gloves:golden': 'heavyweight', 'hat:laurel': 'winner', 'hat:pilot': 'flyer', 'hat:sharkfin': 'fishfood',
  'hat:cheese': 'bigcheese', 'hat:safari': 'tourist', 'suit:knight': 'survivor', 'outfit:royalcape': 'hilltop', 'bottom:disco': 'friendly',
  'hat:pinball': 'pinwizard', 'hat:toast': 'toasty', 'hat:teddy': 'grandprize', 'hat:vinyl': 'scratched', 'hat:balloon': 'skyhigh', 'hat:trophy': 'hordehero', 'hat:sweatband': 'marathon', 'hat:flame': 'unstoppable', 'hat:clover': 'comeback', 'hat:pennant': 'flagbearer',
};
