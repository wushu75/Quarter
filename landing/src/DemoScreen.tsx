import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { GameId } from '../../src/engine/types';
import type { DemoPlayer, Goal } from './demo';
import { useLook } from './skin';

interface Props {
  game: GameId;
  /** Which practice layout to open with, so that two screens on the page differ. */
  round?: number;
  label: string;
  className?: string;
  score?: RefObject<HTMLCanvasElement | null>;
  time?: RefObject<HTMLCanvasElement | null>;
  bar?: RefObject<HTMLElement | null>;
  /** Must be stable between renders: a new function restarts the demo. */
  onGoal?: (goal: Goal) => void;
}

/** A canvas that loads the game code once it is nearly in view, and only runs while it is. */
export function DemoScreen({ game, round = 0, label, className = '', score, time, bar, onGoal }: Props) {
  const { skin, playing } = useLook();
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ player: DemoPlayer | null; visible: boolean; skin: typeof skin; playing: boolean }>({ player: null, visible: false, skin, playing });

  useEffect(() => {
    const s = state.current;
    s.skin = skin;
    s.playing = playing;
    s.player?.update(skin, playing && s.visible);
  }, [skin, playing]);

  useEffect(() => {
    const screen = canvas.current;
    const s = state.current;
    if (!screen) return;
    let loading = false;
    let gone = false;
    const load = async (): Promise<void> => {
      loading = true;
      try {
        const { DemoPlayer: Player } = await import('./demo');
        if (gone) return;
        s.player = new Player({ screen, score: score?.current, time: time?.current, bar: bar?.current, onGoal }, game, round);
        s.player.update(s.skin, s.playing && s.visible);
      } catch {
        // Offline or blocked: the page reads fine without its demos. Try again next time it scrolls in.
        loading = false;
      }
    };
    const watch = new IntersectionObserver(
      (entries) => {
        s.visible = entries.at(-1)?.isIntersecting ?? false;
        if (s.player) s.player.update(s.skin, s.playing && s.visible);
        else if (s.visible && !loading) void load();
      },
      { rootMargin: '80px' },
    );
    watch.observe(screen);
    return () => {
      gone = true;
      watch.disconnect();
      s.player?.destroy();
      s.player = null;
    };
  }, [game, round, score, time, bar, onGoal]);

  return <canvas ref={canvas} width={480} height={640} role="img" aria-label={label} className={`pixelated bg-led block w-full object-cover ${className}`} />;
}
