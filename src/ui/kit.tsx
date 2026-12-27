import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { GLYPH_H, GLYPH_W, glyphRuns } from '../engine/font';

/** The game's bitmap font as an inline SVG, tinted with the current text colour. */
export function PixelText({ text, size = 2, className = '' }: { text: string; size?: number; className?: string }) {
  const path = useMemo(() => glyphRuns(text).map(([x, y, h]) => `M${x} ${y}h1v${h}h-1z`).join(''), [text]);
  const w = Math.max(1, text.length * GLYPH_W - 1);
  return (
    <svg
      role="img"
      aria-label={text}
      className={`max-w-full shrink-0 ${className}`}
      width={w * size}
      height={GLYPH_H * size}
      viewBox={`0 0 ${w} ${GLYPH_H}`}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

export function Panel({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  return (
    <section className="raised bg-face text-ink p-[3px]">
      <header className="bg-title text-title-ink flex min-h-8 items-center justify-between gap-2 pl-2">
        <h2 className="min-w-0 py-1">
          <PixelText text={title} size={1.5} />
        </h2>
        {onClose && (
          <button type="button" className="btn m-[2px] !min-h-7 w-9 !px-0" aria-label="Close" onClick={onClose}>
            <PixelText text="X" size={1.5} />
          </button>
        )}
      </header>
      {children}
    </section>
  );
}

/** A native dialog, which brings focus trapping and Escape for free. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Otherwise the Close button takes focus, and a player still pressing Space shuts the dialog.
    dialog?.querySelector<HTMLElement>('[data-first-focus]')?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="m-auto max-h-[94dvh] w-[min(26rem,96vw)] overflow-y-auto overscroll-contain bg-transparent p-0"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <Panel title={title} onClose={onClose}>
        <div className="flex flex-col gap-3 p-3">{children}</div>
      </Panel>
    </dialog>
  );
}

export function ClubBadge() {
  return <span className="border-current border px-1 py-px text-[10px] leading-none whitespace-nowrap">CLUB PREVIEW</span>;
}

/** Marks a cleared day. Gold, so it cannot be mistaken for a day that was only played. */
export function ClearBadge() {
  return (
    <span className="bg-accent text-accent-ink border-edge inline-flex items-center gap-1 border px-1 py-0.5">
      <svg aria-hidden width="9" height="9" viewBox="0 0 9 9" shapeRendering="crispEdges" fill="currentColor">
        <path d="M4 0h1v2h1v1h3v1H8v1H7v1h1v3H7V8H6V7H3v1H2v1H1V6h1V5H1V4H0V3h3V2h1z" />
      </svg>
      <PixelText text="CLEAR" size={1} />
    </span>
  );
}

export function Toggle({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="peer sr-only" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="sunken bg-field text-ink grid size-6 shrink-0 place-items-center peer-focus-visible:outline-1">
        {on && <PixelText text="X" size={1.5} />}
      </span>
      <span>
        {label}
        {note && <span className="text-muted block text-xs">{note}</span>}
      </span>
    </label>
  );
}

/** One Quarter. Spent coins leave an empty slot. */
export function Coin({ spent, size = 22 }: { spent: boolean; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 11 11" shapeRendering="crispEdges">
      {spent ? (
        <path d="M3 0h5v1H3zM1 1h2v1H1zM8 1h2v1H8zM0 3h1v5H0zM10 3h1v5h-1zM1 2h1v1H1zM9 2h1v1H9zM1 8h1v1H1zM9 8h1v1H9zM1 9h2v1H1zM8 9h2v1H8zM3 10h5v1H3z" fill="currentColor" opacity="0.45" />
      ) : (
        <>
          <path d="M3 0h5v1h2v2h1v5h-1v2H8v1H3v-1H1V8H0V3h1V1h2z" fill="var(--edge)" />
          <path d="M3 1h5v1h1v1h1v5H9v1H8v1H3V9H2V8H1V3h1V2h1z" fill="var(--accent)" />
          <path d="M3 1h4v1H3zM2 2h1v1H2zM1 3h1v4H1z" fill="var(--hi)" />
          <path d="M4 3h3v1H4zM3 4h1v3H3zM7 4h1v3H7zM4 7h3v1H4zM6 6h1v1H6zM8 8h1v1H8z" fill="var(--edge)" />
        </>
      )}
    </svg>
  );
}

export function Coins({ left, size }: { left: number; size?: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`${left} of 3 Quarters left`}>
      {[0, 1, 2].map((i) => (
        <Coin key={i} spent={i >= left} size={size} />
      ))}
    </span>
  );
}
