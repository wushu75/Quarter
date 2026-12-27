import type { GameId } from '../../src/engine/types';

/**
 * The goal card a new player sees on the start screen and on their first run of each game.
 * tests/share.test.ts checks the wording against the game's own.
 */
interface Brief {
  goal: readonly [string, string];
  touch: string;
  keys: string;
}

export const GAME_COPY: Record<GameId, { name: string; title: string; days: string; spirit: string; body: string; alt: string; brief: Brief }> = {
  downhill: {
    name: 'DOWNHILL',
    title: 'Downhill',
    days: 'Mon • Thu • Sun',
    spirit: '1991 SkiFree spirit.',
    body: 'Carve past pine trees until the pixel Yeti chases you at 1,500m. Pass 2,000m to clear.',
    alt: 'Demo of Downhill: a pixel skier weaves between pine trees with the Yeti close behind',
    brief: {
      goal: ['Reach 2,000m', 'before the Yeti catches you'],
      touch: 'Drag or hold a side to steer',
      keys: 'Arrow keys or A / D to steer',
    },
  },
  slice: {
    name: 'SLICE',
    title: 'Slice',
    days: 'Tue • Sat',
    spirit: '1992 JezzBall spirit.',
    body: 'Shoot divider walls to trap bouncing orbs and claim 75% of the grid. Harder 5-orb board every Saturday.',
    alt: 'Demo of Slice: walls grow across a tiled board to box in bouncing red and white orbs',
    brief: {
      goal: ['Claim 75%', 'of the board by trapping the orbs'],
      touch: 'Tap to build a wall. Big button turns it',
      keys: 'Click to build a wall. Space or right-click turns it',
    },
  },
  bumper: {
    name: 'BUMPER',
    title: 'Bumper',
    days: 'Wed • Fri',
    spirit: '1995 Space Cadet Pinball spirit.',
    body: '90-second neon pinball sprint with combo lanes and a daily target score.',
    alt: 'Demo of Bumper: a silver ball bounces around a neon pinball table',
    brief: {
      // The game prints the day's score here, which changes with every board.
      goal: ['Beat the target', 'in 90 seconds'],
      touch: 'Hold to launch. Tap left or right to flip',
      keys: 'Hold Space to launch. Arrow keys or Z / M to flip',
    },
  },
};

export const HOW: readonly { icon: 'coins' | 'globe' | 'ghost' | 'clip'; title: string; body: string }[] = [
  { icon: 'coins', title: 'Three Quarters a Day', body: 'Three tries per UTC day make every 90-second run tense and replayable. Your goal, progress, and tries stay on screen as you play.' },
  { icon: 'globe', title: 'Same Seed Worldwide', body: 'Everyone gets the exact same obstacles, orbs, and bumpers at midnight UTC.' },
  { icon: 'ghost', title: 'Client-Side Ghost Links', body: 'The big button after every scoring run sends a #g= link, so friends race your live translucent ghost—no accounts needed.' },
  { icon: 'clip', title: '6-Second Wipeout Clips', body: 'Your last 6 seconds replay as soon as a run ends, ready for group chats and TikTok. Built-in 9:16 Creator Mode for filming.' },
];

export const FAQ: readonly { q: string; a: string }[] = [
  { q: 'Is Quarter really free?', a: 'Yes. Every daily board is 100% free with zero mid-run ads and no signup wall.' },
  { q: 'Does it work on iPhone and Android?', a: 'Built mobile-first for Safari and Chrome. Add quarterrun.com to your Home Screen for full-screen arcade play.' },
  { q: 'When does the new game drop?', a: 'Every day at midnight UTC, rotating across Downhill, Slice, and Bumper.' },
  { q: 'What is Quarter Club?', a: 'An optional upcoming supporter pass for the full historical archive, extra retro skins, and unlimited practice.' },
];

/**
 * The sample score card: a cleared Downhill run on 24 December 2026, ended by the Yeti.
 * tests/share.test.ts checks it against the game's own formatter and schedule.
 */
export const SHARE_CARD = `QUARTER #002 | Downhill
2,140m 🌲🌲🌲🌲🌲🏅👹 (Try 2/3)
Beat my ghost: quarterrun.com/#g=VYoBSA...`;
