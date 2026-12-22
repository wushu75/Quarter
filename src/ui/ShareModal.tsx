import { useEffect, useMemo, useState } from 'react';
import { encodeGhost, ghostHash } from '../engine/ghost';
import type { Ghost } from '../engine/ghost';
import { exportClip } from '../engine/recorder';
import type { Clip } from '../engine/recorder';
import type { SessionResult } from '../engine/session';
import { SITE, runTitle, shareText } from '../engine/share';
import type { SkinId } from '../engine/skins';
import { GAMES } from '../games';
import { Coins, Modal, PixelText, Toggle } from './kit';
import { TagField } from './modals';

interface Props {
  ghost: Ghost;
  result: SessionResult;
  rival: Ghost | null;
  tryNumber: number | null;
  /** Quarters left today, or null in free play. */
  quartersLeft: number | null;
  best: number | null;
  creator: boolean;
  skin: SkinId;
  onTag: (tag: string) => void;
  onRetry: () => void;
  onClose: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and insecure origins. The field has to sit inside the open dialog to take focus.
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    (document.querySelector('dialog[open]') ?? document.body).append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

/** Resolves to true unless the share sheet failed for a reason other than being dismissed. */
async function nativeShare(data: ShareData): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch (err) {
    return err instanceof DOMException && err.name === 'AbortError';
  }
}

const onPhone = (): boolean => 'share' in navigator && matchMedia('(pointer: coarse)').matches;

function host(): string {
  // On the real site this is playquarter.com; previews keep links that work there.
  return ['localhost', '127.0.0.1'].includes(location.hostname) ? SITE : location.host;
}

export function ShareModal(props: Props) {
  const { ghost, result, rival, tryNumber, quartersLeft, best, creator, skin } = props;
  const def = GAMES[ghost.game];
  const [withGhost, setWithGhost] = useState(true);
  const [notice, setNotice] = useState('');
  const [clip, setClip] = useState<{ file: Clip; url: string } | null>(null);
  const [clipFailed, setClipFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  const hash = useMemo(() => ghostHash(ghost), [ghost]);
  const card = shareText({
    def, seed: ghost.seed, score: ghost.score, reason: ghost.reason, cleared: ghost.cleared, tryNumber,
    link: withGhost ? `${host()}/${hash}` : host(),
    withGhost,
  });
  const preview = withGhost ? card.replace(/(#g=.{6}).*$/s, '$1...') : card;

  // The clip is made straight away: phones only open the share sheet for a file that is already there.
  useEffect(() => {
    const cancel = new AbortController();
    let url = '';
    let shown = 0;
    exportClip(
      { buffer: result.clip, freeze: result.freeze, title: runTitle(ghost.seed), game: def.name, score: def.formatScore(result.score), creator, skin },
      cancel.signal,
      (p) => {
        const step = Math.floor(p * 20);
        if (step !== shown) {
          shown = step;
          setProgress(step * 5);
        }
      },
    ).then(
      (file) => {
        if (cancel.signal.aborted) return;
        url = URL.createObjectURL(file.blob);
        setClip({ file, url });
      },
      () => {
        if (!cancel.signal.aborted) setClipFailed(true);
      },
    );
    return () => {
      cancel.abort();
      if (url) URL.revokeObjectURL(url);
    };
    // Editing the tag must not restart the encoder, so only the run itself matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(id);
  }, [notice]);

  const copy = async (text: string, done: string): Promise<void> => {
    setNotice((await copyText(text)) ? done : 'Could not copy. Your browser blocked it.');
  };

  const challenge = async (): Promise<void> => {
    const url = `${location.origin}${location.pathname}#g=${encodeGhost(ghost)}`;
    if (onPhone() && (await nativeShare({ title: 'Quarter', text: `Beat my ghost: ${def.formatScore(ghost.score)} on ${def.name}`, url }))) return;
    await copy(url, 'Challenge link copied');
  };

  const shareCard = async (): Promise<void> => {
    if (onPhone() && (await nativeShare({ text: card }))) return;
    await copy(card, 'Score card copied');
  };

  const shareClip = async (): Promise<void> => {
    if (!clip) return;
    const files = [new File([clip.file.blob], clip.file.filename, { type: clip.file.blob.type })];
    if (!(await nativeShare({ files, text: `${runTitle(ghost.seed)} | ${def.name}` }))) setNotice('Sharing failed. Try Download instead.');
  };

  const canShareClip = (() => {
    if (!clip || !('canShare' in navigator)) return false;
    return navigator.canShare({ files: [new File([clip.file.blob], clip.file.filename, { type: clip.file.blob.type })] });
  })();

  const margin = rival ? ghost.score - rival.score : 0;
  const rivalName = rival?.tag || 'the ghost';

  return (
    <Modal title={runTitle(ghost.seed)} onClose={props.onClose}>
      <div className="sunken bg-led text-led-ink flex flex-col items-center gap-3 px-3 py-4">
        <PixelText text={def.headline(ghost.reason, ghost.cleared)} size={2} />
        <PixelText text={def.formatScore(ghost.score)} size={5} />
        {ghost.cleared && <PixelText text="* DAILY CLEAR *" size={1.5} className="text-accent" />}
      </div>
      {(rival || best !== null) && (
        <p className="text-center text-sm">
          {rival && (margin > 0 ? `You beat ${rivalName} by ${def.formatScore(margin)}. ` : margin < 0 ? `${rival.tag || 'The ghost'} won by ${def.formatScore(-margin)}. ` : `Dead heat with ${rivalName}. `)}
          {best !== null && `Best today: ${def.formatScore(best)}`}
        </p>
      )}

      {quartersLeft === null ? (
        <button type="button" autoFocus className="btn btn-coin min-h-14" onClick={props.onRetry}>
          <PixelText text="PLAY AGAIN" size={2} />
        </button>
      ) : quartersLeft > 0 ? (
        <button type="button" autoFocus className="btn btn-coin min-h-14" onClick={props.onRetry}>
          <PixelText text={`DROP QUARTER (${quartersLeft} LEFT)`} size={2} />
        </button>
      ) : (
        <div className="text-muted flex items-center justify-center gap-3 text-sm">
          <Coins left={0} /> That was your last Quarter today.
        </div>
      )}

      <button type="button" className="btn min-h-12" onClick={() => void challenge()}>
        <PixelText text="CHALLENGE A FRIEND" size={2} />
      </button>

      <div className="flex flex-col gap-2">
        <pre className="sunken bg-field overflow-hidden p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap" data-testid="card">
          {preview}
        </pre>
        <button type="button" className="btn" onClick={() => void shareCard()}>
          {onPhone() ? 'Share score card' : 'Copy score card'}
        </button>
        <Toggle label="Include my ghost link" on={withGhost} onChange={setWithGhost} />
        <TagField value={ghost.tag} onChange={props.onTag} />
      </div>

      <div className="flex gap-3">
        <div className="sunken bg-led text-led-ink grid aspect-[9/16] w-28 shrink-0 place-items-center overflow-hidden p-[2px]">
          {clip?.file.kind === 'video' ? (
            <video src={clip.url} className="h-full w-full" autoPlay loop muted playsInline />
          ) : clip ? (
            <img src={clip.url} alt="Replay of the end of your run" className="h-full w-full object-contain" />
          ) : (
            <PixelText text={clipFailed ? 'NO CLIP' : `${progress}%`} size={2} />
          )}
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2">
          <p className="text-sm">{clip ? 'Your last six seconds.' : clipFailed ? 'This browser could not make a clip.' : 'Developing your clip...'}</p>
          {canShareClip && (
            <button type="button" className="btn" onClick={() => void shareClip()}>
              Share clip
            </button>
          )}
          {clip && (
            <a className="btn" href={clip.url} download={clip.file.filename}>
              Download clip
            </a>
          )}
        </div>
      </div>

      <div aria-live="polite" className="sticky bottom-2 h-0">
        {notice && <p className="raised bg-title text-title-ink absolute inset-x-0 bottom-0 p-3 text-center text-sm">{notice}</p>}
      </div>
    </Modal>
  );
}
