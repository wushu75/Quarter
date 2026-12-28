import { useState } from 'react';
import { cleanTag } from '../engine/ghost';
import { addDays, dayIndex, formatPuzzleNumber, isValidDateString, puzzleNumber } from '../engine/prng';
import { dailyGame } from '../engine/schedule';
import { SITE } from '../engine/share';
import { SKINS, shellColors } from '../engine/skins';
import { liveStreak } from '../engine/storage';
import type { SaveData, Settings } from '../engine/storage';
import { GAME_IDS } from '../engine/types';
import type { GameId } from '../engine/types';
import { GAMES } from '../games';
import { ClearBadge, ClubBadge, Modal, PixelText, Toggle } from './kit';

export function TagField({ value, onChange }: { value: string; onChange: (tag: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>
        Arcade tag<span className="text-muted block text-xs">Shown on your ghost. Optional.</span>
      </span>
      <input
        className="sunken bg-field text-ink h-11 w-24 px-3 text-center text-lg tracking-[0.3em] uppercase"
        value={value}
        maxLength={3}
        placeholder="ACE"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => onChange(cleanTag(e.target.value))}
      />
    </label>
  );
}

export function SettingsModal({ settings, onChange, onClose }: { settings: Settings; onChange: (patch: Partial<Settings>) => void; onClose: () => void }) {
  return (
    <Modal title="SETTINGS" onClose={onClose}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm">Look</legend>
        {SKINS.map((skin) => {
          const c = shellColors(skin.id);
          return (
            <button
              key={skin.id}
              type="button"
              className="btn justify-start"
              aria-pressed={settings.skin === skin.id}
              onClick={() => onChange({ skin: skin.id })}
            >
              <span aria-hidden className="border-edge flex border">
                {[c.desk, c.face, c.accent].map((color, i) => (
                  <span key={i} className="block h-5 w-3" style={{ background: color }} />
                ))}
              </span>
              <span className="flex-1 text-left">{skin.name}</span>
              {skin.club && <ClubBadge />}
            </button>
          );
        })}
      </fieldset>
      <Toggle label="CRT scanlines" on={settings.scanlines} onChange={(scanlines) => onChange({ scanlines })} />
      <Toggle
        label="Creator Mode"
        note="9:16 frame with a blank face-cam band on top"
        on={settings.creator}
        onChange={(creator) => onChange({ creator })}
      />
      <Toggle
        label="Quarter Club Preview"
        note="Opens the archive: any date, any game"
        on={settings.clubPreview}
        onChange={(clubPreview) => onChange({ clubPreview })}
      />
      <Toggle
        label="Anonymous play counts"
        note="Adds one to daily totals of visits, runs and shares. This browser keeps the date of its first visit and sends only how many days ago that was. No cookies, no ID. Untick to stop."
        on={settings.counts}
        onChange={(counts) => onChange({ counts })}
      />
      <TagField value={settings.tag} onChange={(tag) => onChange({ tag })} />
      <p className="text-center text-xs">
        <a className="inline-flex min-h-11 items-center underline" href={`mailto:hello@${SITE}`}>
          Feedback / Contact
        </a>
      </p>
    </Modal>
  );
}

export function PracticeModal({ onPlay, onClose }: { onPlay: (game: GameId) => void; onClose: () => void }) {
  return (
    <Modal title="PRACTICE" onClose={onClose}>
      <p className="text-sm">Free play on a random layout. No Quarters spent.</p>
      {GAME_IDS.map((id) => (
        <button key={id} type="button" className="btn min-h-14 justify-between" onClick={() => onPlay(id)}>
          <PixelText text={GAMES[id].name} size={2} />
          <span className="text-muted text-xs">{GAMES[id].goal}</span>
        </button>
      ))}
    </Modal>
  );
}

export function ArchiveModal({ today, onPlay, onClose }: { today: string; onPlay: (date: string, game: GameId) => void; onClose: () => void }) {
  const [date, setDate] = useState(today);
  const [picked, setPicked] = useState<GameId | null>(null);
  const valid = isValidDateString(date) && dayIndex(date) >= 0;
  const official = valid ? dailyGame(date) : 'downhill';
  const game = picked ?? official;
  const move = (days: number): void => {
    if (valid) setDate(addDays(date, days));
  };
  return (
    <Modal title="ARCHIVE" onClose={onClose}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>{valid ? `Quarter #${formatPuzzleNumber(puzzleNumber(date))}` : 'Pick a date'}</span>
        <ClubBadge />
      </div>
      <div className="flex gap-1">
        <button type="button" className="btn" aria-label="Previous day" onClick={() => move(-1)}>
          <PixelText text="<" />
        </button>
        <input
          type="date"
          aria-label="Puzzle date (UTC)"
          className="sunken bg-field text-ink h-11 min-w-0 flex-1 px-3 text-base"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button type="button" className="btn" aria-label="Next day" onClick={() => move(1)}>
          <PixelText text=">" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {GAME_IDS.map((id) => (
          <button key={id} type="button" className="btn flex-col !gap-0 !px-1" aria-pressed={game === id} onClick={() => setPicked(id)}>
            <span>{GAMES[id].name}</span>
            {valid && id === official && <span className="text-[10px]">official</span>}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-coin min-h-14" disabled={!valid} onClick={() => onPlay(date, game)}>
        <PixelText text="PLAY" size={3} />
      </button>
      <p className="text-muted text-xs">Archive runs are free and never count towards your streak.</p>
    </Modal>
  );
}

export function StatsModal({ save, today, onClose }: { save: SaveData; today: string; onClose: () => void }) {
  const dates = Object.keys(save.days).sort().reverse();
  const cleared = dates.filter((d) => save.days[d]?.cleared).length;
  const tiles = [
    ['Played', dates.length],
    ['Cleared', cleared],
    ['Daily streak', liveStreak(save, today)],
    ['Best streak', save.streak.max],
  ] as const;
  return (
    <Modal title="YOUR RECORD" onClose={onClose}>
      <dl className="grid grid-cols-2 gap-1 text-center min-[430px]:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="sunken bg-field flex flex-col-reverse items-center gap-1 p-2">
            <dt className="text-[10px]">{label}</dt>
            <dd>
              <PixelText text={String(value)} size={3} />
            </dd>
          </div>
        ))}
      </dl>
      {dates.length === 0 ? (
        <p className="text-sm">Nothing yet. Your daily scores will be listed here.</p>
      ) : (
        <ol className="sunken bg-field max-h-64 overflow-y-auto p-2 text-xs">
          {dates.slice(0, 60).map((date) => {
            const day = save.days[date];
            if (!day) return null;
            return (
              <li key={date} className="flex items-center justify-between gap-2 py-1">
                <span>#{formatPuzzleNumber(puzzleNumber(date))}</span>
                <span className="flex-1">{GAMES[day.game].name}</span>
                <span>{day.runs.length ? GAMES[day.game].formatScore(day.best) : 'No score'}</span>
                <span className="flex w-14 justify-end">{day.cleared ? <ClearBadge /> : <span className="text-muted">Played</span>}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
