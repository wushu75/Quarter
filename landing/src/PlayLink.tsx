import { APP_URL } from './config';
import { PixelText } from './pixels';

/** The primary call to action. */
export function PlayLink() {
  return (
    <a href={APP_URL} className="btn btn-coin min-h-14 px-4 sm:px-6">
      <PixelText text="DROP QUARTER — PLAY FREE →" className="justify-center [--px:1.5px] min-[420px]:[--px:2px]" />
    </a>
  );
}
