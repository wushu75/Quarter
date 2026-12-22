import type { ReactNode } from 'react';

/**
 * A 9:16 stage for vertical video. The top quarter is left completely blank for
 * a face-cam; the 3:4 game fills the rest exactly.
 */
export function CreatorFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full place-items-center bg-black">
      <div className="flex aspect-[9/16] flex-col" style={{ width: 'min(100vw, calc(100dvh * 9 / 16))' }}>
        <div className="min-h-0 flex-1 bg-black" aria-hidden data-testid="facecam" />
        <div className="relative aspect-[3/4] w-full shrink-0">{children}</div>
      </div>
    </div>
  );
}
