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
