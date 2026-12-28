import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { synth } from '../audio/synth';
import { decodeGhost, encodeGhost, ghostFromHash } from '../engine/ghost';
import type { Ghost, RunSeed } from '../engine/ghost';
import { isTouchDevice } from '../engine/input';
import { count, countLinkOpen, countVisit } from '../engine/metrics';
import { dateFromDayIndex, formatPuzzleNumber, msUntilNextUtcDay, puzzleNumber, utcDateString } from '../engine/prng';
import { dailyGame, dateSeed, seedString } from '../engine/schedule';
import type { SessionResult } from '../engine/session';
import { worthSharing } from '../engine/share';
import { shellColors } from '../engine/skins';
import { isNewcomer, liveStreak, loadSave, markBriefSeen, needsBrief, quartersLeft, recordRun, showsHowItWorks, spendQuarter, writeSave } from '../engine/storage';
import type { SaveData, Settings } from '../engine/storage';
import type { GameId } from '../engine/types';
import { GAMES } from '../games';
import { Attract } from './Attract';
import { GoalCard } from './Brief';
import { GameScreen } from './GameScreen';
import { HowItWorks } from './HowItWorks';
import { ShareModal } from './ShareModal';
import { Coins, Panel, PixelText } from './kit';
import { ArchiveModal, PracticeModal, SettingsModal, StatsModal } from './modals';

interface Run {
  id: number;
  game: GameId;
  seed: RunSeed;
  ghost: Ghost | null;
  /** Opens with the first-time card. */
  brief: boolean;
  /** Set when the run spent a Quarter. */
  daily: { date: string; tryNumber: number } | null;
}

interface Finished {
  run: Run;
  ghost: Ghost;
  result: SessionResult;
}

type ModalName = 'settings' | 'practice' | 'archive' | 'stats';

const sameSeed = (a: RunSeed, b: RunSeed): boolean => a.kind === b.kind && a.n === b.n;

/** Today's UTC date, refreshed when the day rolls over. */
function useToday(): string {
  const [today, setToday] = useState(utcDateString);
  useEffect(() => {
    const check = (): void => setToday(utcDateString());
    const id = setInterval(check, 5000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

function Countdown() {
  const [ms, setMs] = useState(msUntilNextUtcDay);
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilNextUtcDay()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor(ms / 1000);
  const two = (n: number): string => String(n).padStart(2, '0');
  return <PixelText text={`${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`} size={3} />;
}

function describeSeed(ghost: Ghost): string {
  return ghost.seed.kind === 'date' ? `Quarter #${formatPuzzleNumber(puzzleNumber(dateFromDayIndex(ghost.seed.n)))}` : 'a practice layout';
}

export function App() {
  const today = useToday();
  const [save, setSave] = useState<SaveData>(loadSave);
  const [run, setRun] = useState<Run | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [modal, setModal] = useState<ModalName | null>(null);
  const [challenge, setChallenge] = useState<Ghost | null>(() => ghostFromHash(location.hash));
  const [badLink, setBadLink] = useState(() => location.hash.startsWith('#g=') && !ghostFromHash(location.hash));
  /** A challenge link was opened while a run was on screen. */
  const [linkWaiting, setLinkWaiting] = useState(false);
  const finishedRef = useRef<Finished | null>(null);
  const { settings } = save;

  /** Always starts from what is on disk, so a second open tab cannot grant extra Quarters. */
  const update = useCallback((change: (save: SaveData) => SaveData | null): SaveData | null => {
    const next = change(loadSave());
    if (next) {
      writeSave(next);
      setSave(next);
    }
    return next;
  }, []);

  const changeSettings = (patch: Partial<Settings>): void => {
    update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  };

  useEffect(() => {
    const colors = shellColors(settings.skin);
    for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--${name}`, value);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.desk);
  }, [settings.skin]);

  useEffect(() => synth.setMuted(settings.muted), [settings.muted]);

  useEffect(() => {
    finishedRef.current = finished;
  }, [finished]);

  useEffect(() => {
    // Pasting a link into a tab that already has the game open changes the hash without a page load.
    const onHash = (): void => {
      const isLink = location.hash.startsWith('#g=');
      const ghost = ghostFromHash(location.hash);
      setChallenge(ghost);
      setBadLink(isLink && !ghost);
      setLinkWaiting(isLink);
      if (!isLink) return;
      // The challenge card is on the home screen, so clear away any sheet that covers it.
      finishedRef.current?.result.clip.release();
      setFinished(null);
      setModal(null);
      window.scrollTo(0, 0);
    };
    const onStorage = (): void => setSave(loadSave());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Again when the UTC day rolls over, for a tab that stays open.
  useEffect(() => countVisit(), [today]);

  useEffect(() => {
    if (challenge) countLinkOpen(location.hash);
  }, [challenge]);

  const game = dailyGame(today);
  const left = quartersLeft(save, today);
  const challengeIsToday = challenge !== null && challenge.game === game && sameSeed(challenge.seed, dateSeed(today));

  const start = (next: Omit<Run, 'id' | 'brief'>): void => {
    synth.unlock();
    // Resuming audio is asynchronous on the first tap, so give it a moment.
    setTimeout(() => synth.play('coin'), 60);
    finished?.result.clip.release();
    setFinished(null);
    setModal(null);
    setLinkWaiting(false);
    const kind = next.daily ? 'quarter' : 'free_run';
    if (next.ghost && next.ghost === challenge) count(kind, 'ghost_race');
    else count(kind);
    setRun({ ...next, id: Date.now(), brief: needsBrief(loadSave(), next.game) });
  };

  const playDaily = (): void => {
    const date = utcDateString();
    const dailyId = dailyGame(date);
    const spent = update((s) => spendQuarter(s, date, dailyId));
    if (!spent) {
      setSave(loadSave());
      return;
    }
    let ghost = challenge && challenge.game === dailyId && sameSeed(challenge.seed, dateSeed(date)) ? challenge : null;
    if (!ghost && spent.bestGhost?.date === date) {
      const own = decodeGhost(spent.bestGhost.code);
      ghost = own && { ...own, tag: 'YOU' };
    }
    start({ game: dailyId, seed: dateSeed(date), ghost, daily: { date, tryNumber: spent.days[date]?.quartersUsed ?? 1 } });
  };

  const playFree = (freeGame: GameId, seed: RunSeed, ghost: Ghost | null): void => {
    start({ game: freeGame, seed, ghost, daily: null });
  };

  const practise = (id: GameId): void => {
    playFree(id, { kind: 'practice', n: Math.floor(Math.random() * 1_000_000) }, null);
  };

  const onEnd = useCallback(
    (result: SessionResult): void => {
      if (!run) return;
      if (result.reason !== 'quit') count('run_done');
      if (!worthSharing({ daily: run.daily !== null, score: result.score, reason: result.reason })) {
        result.clip.release();
        setRun(null);
        return;
      }
      const ghost: Ghost = {
        game: run.game, seed: run.seed, tag: settings.tag, score: result.score, reason: result.reason,
        cleared: result.cleared, endTick: result.endTick, frames: result.frames,
      };
      if (run.daily) {
        const { date } = run.daily;
        update((s) => recordRun(s, { date, game: run.game, score: result.score, reason: result.reason, cleared: result.cleared, ghostCode: encodeGhost(ghost) }));
      }
      setRun(null);
      setFinished({ run, ghost, result });
    },
    [run, settings.tag, update],
  );

  const onBriefSeen = useCallback((): void => {
    if (run) update((s) => markBriefSeen(s, run.game));
  }, [run, update]);

  const goal = useMemo(() => GAMES[game].brief(GAMES[game].create(seedString(dateSeed(today), game))), [game, today]);
  const finishedGhost = useMemo(() => (finished ? { ...finished.ghost, tag: settings.tag } : null), [finished, settings.tag]);

  if (run) {
    return (
      <GameScreen
        key={run.id}
        def={GAMES[run.game]}
        seed={run.seed}
        ghost={run.ghost}
        skin={settings.skin}
        scanlines={settings.scanlines}
        creator={settings.creator}
        quickQuit={run.daily === null}
        tryNumber={run.daily?.tryNumber ?? null}
        brief={run.brief}
        linkWaiting={linkWaiting}
        onBriefSeen={onBriefSeen}
        onEnd={onEnd}
      />
    );
  }

  const def = GAMES[game];
  const record = save.days[today];
  const streak = liveStreak(save, today);
  const touch = isTouchDevice();
  const newcomer = isNewcomer(save);

  const dropChallenge = (): void => {
    history.replaceState(null, '', location.pathname + location.search);
    setChallenge(null);
    setBadLink(false);
  };

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:justify-center">
      <header className="raised bg-face flex items-center gap-2 p-1 pl-3">
        <h1 className="flex-1">
          <PixelText text="QUARTER" size={2} />
        </h1>
        <Coins left={left} />
        <button
          type="button"
          className="btn w-11 !px-0"
          aria-label={settings.muted ? 'Turn sound on' : 'Mute sound'}
          aria-pressed={settings.muted}
          onClick={() => {
            synth.unlock();
            changeSettings({ muted: !settings.muted });
          }}
        >
          <svg aria-hidden width="22" height="22" viewBox="0 0 11 11" shapeRendering="crispEdges" fill="currentColor">
            <path d="M0 4h2v3H0zM2 3h1v5H2zM3 2h1v7H3zM4 1h1v9H4z" />
            {settings.muted ? <path d="M6 3h1v1H6zM7 4h1v1H7zM8 5h1v1H8zM9 6h1v1H9zM10 7h1v1h-1zM10 3h1v1h-1zM9 4h1v1H9zM7 6h1v1H7zM6 7h1v1H6z" /> : <path d="M6 4h1v3H6zM8 2h1v2H8zM9 4h1v3H9zM8 7h1v2H8z" />}
          </svg>
        </button>
        <button type="button" className="btn w-11 !px-0" aria-label="Settings" onClick={() => setModal('settings')}>
          <svg aria-hidden width="22" height="22" viewBox="0 0 11 11" shapeRendering="crispEdges" fill="currentColor">
            <path d="M0 2h6v1H0zM8 2h3v1H8zM6 1h2v3H6zM0 5h2v1H0zM4 5h7v1H4zM2 4h2v3H2zM0 8h5v1H0zM7 8h4v1H7zM5 7h2v3H5z" />
          </svg>
        </button>
      </header>

      {(challenge || badLink) && (
        <Panel title={badLink ? 'BROKEN LINK' : 'CHALLENGER!'} onClose={dropChallenge}>
          <div className="flex flex-col gap-2 p-3 text-sm">
            {challenge ? (
              <p>
                <strong>{challenge.tag || 'A friend'}</strong> scored <strong>{GAMES[challenge.game].formatScore(challenge.score)}</strong> on{' '}
                {GAMES[challenge.game].name}, {describeSeed(challenge)}.{' '}
                {challengeIsToday && left > 0 ? 'Drop a Quarter to race their ghost.' : 'Race their ghost for free.'} Their run plays alongside yours.
              </p>
            ) : (
              <p>That challenge link is incomplete. Ask your friend to send it again.</p>
            )}
            {challenge && !(challengeIsToday && left > 0) && (
              <button type="button" className="btn btn-coin min-h-12" onClick={() => playFree(challenge.game, challenge.seed, challenge)}>
                <PixelText text="RACE THE GHOST" size={2} />
              </button>
            )}
          </div>
        </Panel>
      )}

      <Panel title={`#${formatPuzzleNumber(puzzleNumber(today))} ${def.name}`}>
        <div className="flex flex-col gap-3 p-2">
          <div className={`sunken relative aspect-[4/3] ${challenge || badLink ? 'max-h-[20dvh]' : 'max-h-[42dvh]'} w-full overflow-hidden p-[2px] ${settings.scanlines ? 'scanlines' : ''}`}>
            <Attract def={def} skin={settings.skin} active={!finished && !modal} />
            {newcomer ? (
              <span className="absolute inset-x-[2px] bottom-[2px] flex justify-center bg-black py-2 text-[#ffd83d]">
                <PixelText text="DEMO - DROP A QUARTER TO PLAY" size={1.5} className="blink" />
              </span>
            ) : (
              <span className="absolute top-2 left-2 bg-black px-2 py-1.5 text-white">
                <PixelText text="DEMO" size={1.5} />
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <div>
              <PixelText text={def.name} size={4} />
              {!newcomer && <p className="mt-2 text-sm leading-snug">{goal.join(' ')}.</p>}
            </div>
            {newcomer && <GoalCard def={def} goal={goal} />}
            {record && record.runs.length > 0 && (
              <p className="sunken bg-field flex items-baseline gap-3 px-3 py-1.5 text-sm whitespace-nowrap" data-testid="today">
                <span className="text-muted text-xs">Today</span>
                <span className="flex-1">{def.formatScore(record.best)}</span>
                {record.cleared && <strong className="text-good text-xs">CLEARED</strong>}
              </p>
            )}
          </div>
          {left > 0 ? (
            <button type="button" className="btn btn-coin min-h-16" onClick={playDaily}>
              <PixelText text={`DROP QUARTER (${left} LEFT)`} size={2.5} />
            </button>
          ) : (
            <div className="sunken bg-led text-led-ink flex min-h-16 items-center justify-center gap-4 p-2">
              <PixelText text="NEXT GAME" size={1.5} />
              <Countdown />
            </div>
          )}
          {!newcomer && <p className="text-muted text-center text-xs">{touch ? def.touchHint : def.keyHint}</p>}
        </div>
      </Panel>

      <nav className="raised bg-face flex px-1">
        <button type="button" className="btn btn-flat flex-1" onClick={() => setModal('practice')}>
          Practice
        </button>
        {settings.clubPreview && (
          <button type="button" className="btn btn-flat flex-1" onClick={() => setModal('archive')}>
            Archive
          </button>
        )}
        <button type="button" className="btn btn-flat flex-1" onClick={() => setModal('stats')}>
          {streak > 0 ? `Streak ${streak}` : 'Record'}
        </button>
      </nav>

      <p className="text-center text-xs">
        <button type="button" className="bg-face text-ink min-h-8 cursor-pointer px-2 underline" onClick={() => setModal('settings')}>
          Plays are counted anonymously. Change
        </button>
      </p>

      {showsHowItWorks(save) && <HowItWorks onDismiss={() => update((s) => ({ ...s, seen: { ...s.seen, howItWorks: true } }))} />}

      {modal === 'settings' && <SettingsModal settings={settings} onChange={changeSettings} onClose={() => setModal(null)} />}
      {modal === 'stats' && <StatsModal save={save} today={today} onClose={() => setModal(null)} />}
      {modal === 'practice' && <PracticeModal onPlay={practise} onClose={() => setModal(null)} />}
      {modal === 'archive' && (
        <ArchiveModal today={today} onPlay={(date, id) => playFree(id, dateSeed(date), null)} onClose={() => setModal(null)} />
      )}
      {finished && finishedGhost && (
        <ShareModal
          ghost={finishedGhost}
          result={finished.result}
          rival={finished.run.ghost}
          tryNumber={finished.run.daily?.tryNumber ?? null}
          quartersLeft={finished.run.daily ? quartersLeft(save, today) : null}
          best={finished.run.daily ? (save.days[finished.run.daily.date]?.best ?? null) : null}
          creator={settings.creator}
          skin={settings.skin}
          onTag={(tag) => changeSettings({ tag })}
          onRetry={() => (finished.run.daily ? playDaily() : playFree(finished.run.game, finished.run.seed, finished.run.ghost))}
          onClose={() => {
            finished.result.clip.release();
            setFinished(null);
          }}
        />
      )}
    </div>
  );
}
