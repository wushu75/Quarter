import { Panel } from './kit';

const FACTS = [
  ['Same board for everyone.', 'A new one lands at midnight UTC.'],
  ['3 tries a day.', 'Your best one counts.'],
  ['Ghost links.', 'Send one and a friend races your run. No account needed.'],
] as const;

/** Sits under the cabinet after the first run, and never comes back once dismissed. */
export function HowItWorks({ onDismiss }: { onDismiss: () => void }) {
  return (
    <Panel title="HOW IT WORKS" onClose={onDismiss}>
      <ul className="flex flex-col gap-1.5 p-3 text-sm">
        {FACTS.map(([fact, detail]) => (
          <li key={fact}>
            <strong>{fact}</strong> {detail}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const GHOST_FACTS = [
  ['It is a run you race.', 'With no one to race, there is no ghost in your run or its replay.'],
  ['Race a friend.', 'Open their challenge link and follow the CHALLENGER! card.'],
  ['Race yourself.', 'On daily tries 2 and 3, the ghost tagged YOU is your best run so far today, unless you are racing a friend.'],
  ['Sent a score card?', 'If the link will not tap, your friend pastes just the quarterrun.com part into their browser.'],
] as const;

/** On the results sheet, where players look for a ghost in the replay of a solo run. */
export function GhostHelp() {
  return (
    <details data-testid="ghost-help">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm underline">Where is the ghost?</summary>
      <ul className="sunken bg-field flex flex-col gap-1.5 p-3 text-sm">
        {GHOST_FACTS.map(([fact, detail]) => (
          <li key={fact}>
            <strong>{fact}</strong> {detail}
          </li>
        ))}
      </ul>
    </details>
  );
}
