import { SOURCES } from '../src/engine/counts';
import type { Source } from '../src/engine/counts';
import { total } from './tally';
import type { Day } from './tally';

export const RANGES = [7, 30, 90] as const;

const whole = (n: number): string => Math.round(n).toLocaleString('en-GB');
const percent = (v: number | null): string => (v === null ? '–' : `${Math.round(v * 100)}%`);
const decimal = (v: number | null): string => (v === null ? '–' : v.toFixed(2));
const shortDate = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const SOURCE_NAMES: Record<Source, string> = {
  challenge: 'Challenge link',
  producthunt: 'Product Hunt',
  about: 'about.quarterrun.com',
  other: 'Other sites',
  direct: 'Direct or unknown',
};

const tile = (label: string, value: string, note: string): string => `<div class="tile"><dt>${label}</dt><dd>${value}</dd><p>${note}</p></div>`;

/** Rounds up to 4, 8, 10, 20, 40, 80, 100 and so on, so that halves are whole numbers. */
function niceMax(value: number): number {
  let step = 1;
  while (true) {
    for (const m of [4, 8, 10]) if (value <= m * step) return m * step;
    step *= 10;
    if (value <= 2 * step) return 2 * step;
  }
}

function chart(days: Day[]): string {
  const max = niceMax(Math.max(...days.map((d) => d.active)));
  const every = Math.ceil(days.length / 7);
  const columns = days.map((d, i) => {
    const bar = (kind: string, n: number): string => (n > 0 ? `<i class="${kind}" style="flex-grow:${n}"></i>` : '');
    const side = i < days.length / 2 ? 'left' : 'right';
    const label = (days.length - 1 - i) % every === 0 ? `<span class="tick">${shortDate(d.day)}</span>` : '';
    return `<li tabindex="0"><div class="stack" style="height:${(d.active / max) * 100}%">${bar('new', d.fresh)}${bar('back', d.returning)}</div>${label}<span class="tip ${side}"><b>${shortDate(d.day)}</b><br>${whole(d.active)} players<br>${whole(d.fresh)} new<br>${whole(d.returning)} returning</span></li>`;
  });
  return `<div class="plot"><span class="grid" style="bottom:100%">${whole(max)}</span><span class="grid" style="bottom:50%">${whole(max / 2)}</span><ol class="columns">${columns.join('')}</ol></div>`;
}

function table(head: string[], rows: (string | number)[][]): string {
  const cells = (r: (string | number)[]): string => r.map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<td>${typeof c === 'number' ? whole(c) : c}</td>`)).join('');
  return `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r)}</tr>`).join('')}</tbody></table></div>`;
}

const STYLE = `
:root{color-scheme:light dark;--page:#f9f9f9;--card:#fff;--ink:#191919;--soft:#666;--line:#e7e7e7;--base:#c2c2c2;--new:#257de0;--back:#f47230}
@media(prefers-color-scheme:dark){:root{--page:#0b0b0b;--card:#191919;--ink:#efefef;--soft:#9c9c9c;--line:#303030;--base:#474747;--new:#338ced;--back:#e76624}}
*{box-sizing:border-box;margin:0}
body{background:var(--page);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px 16px 48px}
main{max-width:960px;margin:auto;display:grid;gap:16px}main>*{min-width:0}
header{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:baseline;justify-content:space-between}
h1{font-size:22px}h2{font-size:16px}a{color:inherit}
nav{display:flex;gap:16px}nav a[aria-current]{font-weight:700;text-decoration:none}
section{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:16px;display:grid;gap:12px}section>*{min-width:0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}
.tile dt,.tile p,.note{color:var(--soft);font-size:13px}.tile dd{font-size:28px;font-weight:600;line-height:1.3}
.key{display:flex;gap:16px;font-size:13px;color:var(--soft)}.key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
i.new{background:var(--new)}i.back{background:var(--back)}
.plot{position:relative;height:200px;margin:16px 0 28px 44px}
.grid{position:absolute;left:0;right:0;border-top:1px solid var(--line);height:0}
.grid,.tick{font-size:12px;color:var(--soft);font-variant-numeric:tabular-nums}
.grid{text-indent:-44px;line-height:0;white-space:nowrap}
.columns{position:absolute;inset:0;display:flex;list-style:none;padding:0;border-bottom:1px solid var(--base)}
.columns li{position:relative;flex:1;min-width:0;display:flex;align-items:flex-end;justify-content:center;outline-offset:-1px}
.columns li:hover,.columns li:focus-visible{background:var(--line)}
.stack{width:calc(100% - 2px);max-width:24px;display:flex;flex-direction:column-reverse;gap:2px}
.stack i{flex:1 1 0;min-height:1px}.stack i:last-child{border-radius:4px 4px 0 0}
.tick{position:absolute;top:calc(100% + 6px);white-space:nowrap}
.tip{display:none;position:absolute;bottom:40%;z-index:1;background:var(--card);border:1px solid var(--base);border-radius:6px;padding:8px 10px;font-size:13px;white-space:nowrap;pointer-events:none}
.tip.left{left:100%}.tip.right{right:100%}li:hover>.tip,li:focus-visible>.tip{display:block}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}
th,td{padding:6px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--line)}th:first-child{text-align:left}thead th{color:var(--soft);font-weight:500}tbody th{font-weight:400}
`;

/** The private dashboard: plain HTML with no scripts. */
export function metricsPage(days: Day[], range: number): string {
  const t = total(days);
  const today = days.at(-1);
  const c = t.counts;
  const nav = RANGES.map((r) => `<a href="/metrics?days=${r}"${r === range ? ' aria-current="page"' : ''}>${r} days</a>`).join('');
  const sources = SOURCES.filter((s) => t.newFrom[s] > 0).sort((a, b) => t.newFrom[b] - t.newFrom[a]);
  const recent = [...days].reverse();
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quarter metrics</title><style>${STYLE}</style></head>
<body><main>
<header><h1>Quarter metrics</h1><nav>${nav}<a href="/metrics.csv">Download CSV</a></nav></header>
<section><h2>Players</h2><dl class="tiles">
${tile('Active today', whole(today?.active ?? 0), `${whole(today?.fresh ?? 0)} new so far`)}
${tile('Average a day', whole(t.averageActive), `last ${range} days`)}
${tile('New players', whole(t.fresh), `last ${range} days`)}
${tile('Day-1 retention', percent(t.day1), 'back the next day')}
${tile('Day-7 retention', percent(t.day7), 'back exactly 7 days later')}
</dl></section>
<section><h2>Daily active players</h2><div class="key"><span><i class="new"></i>New</span><span><i class="back"></i>Returning</span></div>${chart(days)}</section>
<section><h2>Sharing</h2><dl class="tiles">
${tile('Links shared', whole(c.link_shared), `by ${whole(c.sharer)} sharers`)}
${tile('Links per sharer', decimal(t.linksPerSharer), 'on a day they share')}
${tile('Links opened', whole(c.link_open), `${decimal(t.opensPerLink)} opens per link`)}
${tile('New from links', whole(t.newFrom.challenge), `${percent(t.fresh ? t.newFrom.challenge / t.fresh : null)} of new players`)}
${tile('Invite factor', decimal(t.inviteFactor), 'new players per sharer')}
</dl><p class="note">A sharer is counted once for each day they share. Button taps: RACE MY GHOST ${whole(c.race_tap)}, COPY CHALLENGE LINK ${whole(c.copy_tap)}, score card ${whole(c.card_tap)}.</p></section>
<section><h2>Runs</h2><dl class="tiles">
${tile('Runs played', whole(c.quarter + c.free_run), `${whole(c.run_done)} finished`)}
${tile('DROP QUARTER', whole(c.quarter), 'daily runs started')}
${tile('Free runs', whole(c.free_run), 'practice, archive, ghosts')}
${tile('Ghost races', whole(c.ghost_race), "against a friend's run")}
</dl></section>
<section><h2>Where new players came from</h2>${sources.length ? table(['Source', 'New players', 'Share'], sources.map((s) => [SOURCE_NAMES[s], t.newFrom[s], percent(t.newFrom[s] / t.fresh)])) : '<p class="note">No new players yet.</p>'}</section>
<section><h2>Day by day</h2>${table(
    ['Date (UTC)', 'Active', 'New', 'Returning', 'Day 1', 'Day 7', 'Quarters', 'Free runs', 'Shared', 'Opened', 'New from links'],
    recent.map((d) => [shortDate(d.day), d.active, d.fresh, d.returning, percent(d.day1), percent(d.day7), d.counts.quarter, d.counts.free_run, d.counts.link_shared, d.counts.link_open, d.newFrom.challenge]),
  )}</section>
<p class="note">Days are UTC, like the game. A player is one browser: someone who uses two devices counts twice, and clearing site data makes them new again. Nothing is stored about anyone, only these totals.</p>
</main></body></html>`;
}
