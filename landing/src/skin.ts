import { createContext, useContext } from 'react';
import type { SkinId } from '../../src/engine/skins';

export interface Look {
  skin: SkinId;
  setSkin(skin: SkinId): void;
  scanlines: boolean;
  setScanlines(on: boolean): void;
  /** Whether the canvas demos move. */
  playing: boolean;
  setPlaying(on: boolean): void;
}

export const LookContext = createContext<Look | null>(null);

export function useLook(): Look {
  const look = useContext(LookContext);
  if (!look) throw new Error('useLook needs a LookContext provider');
  return look;
}
