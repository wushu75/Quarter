import { useEffect, useMemo, useRef, useState } from 'react';
import { ghostHash } from '../engine/ghost';
import type { Ghost } from '../engine/ghost';
import { isTouchDevice } from '../engine/input';
import { count, countLinkShared } from '../engine/metrics';
import { exportClip } from '../engine/recorder';
import type { Clip } from '../engine/recorder';
import type { SessionResult } from '../engine/session';
import { SITE, linkOrigin, runTitle, shareText } from '../engine/share';
import type { SkinId } from '../engine/skins';
import { GAMES } from '../games';
import { GhostHelp } from './HowItWorks';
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

async function nativeShare(data: ShareData): Promise<'shared' | 'dismissed' | 'failed'> {
  try {
    await navigator.share(data);
    return 'shared';
  } catch (err) {
    return err instanceof DOMException && err.name === 'AbortError' ? 'dismissed' : 'failed';
  }
}

const onPhone = (): boolean => 'share' in navigator && isTouchDevice();

export function ShareModal(props: Props) {
  const { ghost, result, rival, tryNumber, quartersLeft, best, creator, skin } = props;
  const def = GAMES[ghost.game];
  const [withGhost, setWithGhost] = useState(true);
  const [notice, setNotice] = useState('');
  const [clip, setClip] = useState<{ file: Clip; url: string } | null>(null);
  const [clipFailed, setClipFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const replayRef = useRef<HTMLDivElement>(null);
  const phone = onPhone();

  const hash = useMemo(() => ghostHash(ghost), [ghost]);
  const card = shareText({
    def, seed: ghost.seed, score: ghost.score, reason: ghost.reason, cleared: ghost.cleared, tryNumber,
    link: withGhost ? `${SITE}/${hash}` : SITE,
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
      (canvas) => {
        canvas.className = 'block h-full w-full';
        replayRef.current?.replaceChildren(canvas);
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

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(id);
  }, [copied]);

  const challenge = async (): Promise<void> => {
    const url = `${linkOrigin(location, import.meta.env.DEV)}/${hash}`;
    count(phone ? 'race_tap' : 'copy_tap');
    if (phone) {
      const outcome = await nativeShare({ title: 'Quarter', text: `Race my ghost! ${def.formatScore(ghost.score)} on ${def.name}`, url });
      if (outcome === 'shared') countLinkShared(hash);
      if (outcome !== 'failed') return;
    }
    if (await copyText(url)) {
      countLinkShared(hash);
      setCopied(true);
    } else setNotice('Could not copy. Your browser blocked it.');
  };

  const shareCard = async (): Promise<void> => {
    count('card_tap');
    if (phone) {
      const outcome = await nativeShare({ text: card });
      if (outcome === 'shared' && withGhost) countLinkShared(hash);
      if (outcome !== 'failed') return;
    }
    const copiedCard = await copyText(card);
    if (copiedCard && withGhost) countLinkShared(hash);
    setNotice(copiedCard ? 'Score card copied' : 'Could not copy. Your browser blocked it.');
  };

  const shareClip = async (): Promise<void> => {
    if (!clip) return;
    const files = [new File([clip.file.blob], clip.file.filename, { type: clip.file.blob.type })];
    if ((await nativeShare({ files, text: `${runTitle(ghost.seed)} | ${def.name}` })) === 'failed') setNotice('Sharing failed. Try Download instead.');
  };

  const canShareClip = (() => {
    if (!clip || !('canShare' in navigator)) return false;
    return navigator.canShare({ files: [new File([clip.file.blob], clip.file.filename, { type: clip.file.blob.type })] });
  })();

  const margin = rival ? ghost.score - rival.score : 0;
  // Later tries race the player's own best run, which App tags YOU.
  const ownGhost = rival?.tag === 'YOU';
  const rivalName = ownGhost ? 'your earlier run' : rival?.tag || 'the ghost';

  // A run that scored nothing is no challenge, so trying again leads instead.
  const canChallenge = ghost.score > 0;
  const retry = quartersLeft === null ? 'PLAY AGAIN' : `DROP QUARTER (${quartersLeft} LEFT)`;

  return (
    <Modal title={runTitle(ghost.seed)} onClose={props.onClose}>
      <div tabIndex={-1} data-first-focus className="sunken bg-led text-led-ink flex flex-col items-center gap-3 px-3 py-4 outline-none">
        <PixelText text={def.headline(ghost.reason, ghost.cleared)} size={2} />
        <PixelText text={def.formatScore(ghost.score)} size={5} />
        {ghost.cleared && <PixelText text="* DAILY CLEAR *" size={1.5} className="text-accent" />}
      </div>
      {(rival || best !== null) && (
        <p className="text-center text-sm text-balance">
          {rival && (margin > 0 ? `You beat ${rivalName} by ${def.formatScore(margin)}. ` : margin < 0 ? `${ownGhost ? 'Your earlier run' : rival.tag || 'The ghost'} won by ${def.formatScore(-margin)}. ` : `Dead heat with ${rivalName}. `)}
          {best !== null && `Best today: ${def.formatScore(best)}`}
        </p>
      )}
      {quartersLeft !== null && (
        <p className="flex items-center justify-center gap-3 text-sm" data-testid="tries">
          <Coins left={quartersLeft} />
          {quartersLeft === 0 ? 'No tries left today' : quartersLeft === 1 ? '1 try left today' : `${quartersLeft} tries left today`}
        </p>
      )}

      {canChallenge && (
        <button type="button" className="btn btn-coin min-h-22 flex-col !gap-2" onClick={() => void challenge()}>
          <PixelText text={copied ? 'LINK COPIED!' : phone ? 'RACE MY GHOST' : 'COPY CHALLENGE LINK'} size={phone || copied ? 3 : 2.5} />
          <span className="text-sm">{copied ? 'Paste it to a friend' : phone ? 'Send a friend this run to beat' : 'A friend races your ghost on this board'}</span>
        </button>
      )}

      {quartersLeft !== 0 && (
        <button type="button" className={`btn min-h-12 ${canChallenge ? '' : 'btn-coin'}`} onClick={props.onRetry}>
          <PixelText text={retry} size={2} />
        </button>
      )}

      <div className="flex gap-3">
        <div className="sunken bg-led text-led-ink relative grid aspect-[9/16] w-24 shrink-0 place-items-center overflow-hidden p-[2px]">
          {clip?.file.kind === 'video' ? (
            <video src={clip.url} className="h-full w-full" autoPlay loop muted playsInline />
          ) : clip ? (
            <img src={clip.url} alt="Replay of the end of your run" className="h-full w-full object-contain" />
          ) : (
            <>
              <PixelText text={clipFailed ? 'NO CLIP' : `${progress}%`} size={2} />
              <div ref={replayRef} className="absolute inset-[2px]" hidden={clipFailed} />
            </>
          )}
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2">
          {clipFailed ? <p className="text-sm">This browser could not make a clip.</p> : <PixelText text="LAST 6 SECONDS" size={1.5} />}
          {!clip && !clipFailed && (
            <button type="button" className="btn" disabled>
              Making clip {progress}%
            </button>
          )}
          {canShareClip && (
            <button type="button" className="btn" onClick={() => void shareClip()}>
              Share clip
            </button>
          )}
          {clip && (
            <a className="btn" href={clip.url} download={clip.file.filename}>
              Save clip
            </a>
          )}
        </div>
      </div>

      <GhostHelp />

      <button type="button" className="btn" onClick={() => void shareCard()}>
        {phone ? 'Share score card' : 'Copy score card'}
      </button>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm underline">Edit score card and arcade tag</summary>
        <div className="flex flex-col gap-2">
          <pre className="sunken bg-field overflow-hidden p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap" data-testid="card">
            {preview}
          </pre>
          <Toggle label="Include my ghost link" on={withGhost} onChange={setWithGhost} />
          <TagField value={ghost.tag} onChange={props.onTag} />
        </div>
      </details>

      <div aria-live="polite" className="sticky bottom-2 h-0">
        {notice && <p className="raised bg-title text-title-ink absolute inset-x-0 bottom-0 p-3 text-center text-sm">{notice}</p>}
      </div>
    </Modal>
  );
}
