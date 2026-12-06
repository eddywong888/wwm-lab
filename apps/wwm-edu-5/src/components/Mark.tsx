interface MarkProps {
  kind: 'tick' | 'cross' | 'empty';
  /** Draw the stroke as if the teacher's pen is making it now. */
  draw?: boolean;
  label?: string;
  className?: string;
}

/** A teacher's red-ink mark. Tick and cross differ by shape, not colour. */
export default function Mark({ kind, draw = false, label, className = '' }: MarkProps) {
  return (
    <svg
      className={`mark mark--${kind} ${draw ? 'mark--draw' : ''} ${className}`}
      viewBox="0 0 24 24"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {kind === 'cross'
        ? <><path d="M6 5.5 18 18.5" /><path d="M18.5 5.5 5.5 18.5" /></>
        : <path d="M4 13.5 9.5 19.5 20.5 4.5" />}
    </svg>
  );
}

/** Zero to three ticks for a topic: one for 50%, two for 70%, three for 90%. */
export function TickRow({ count, label }: { count: number; label: string }) {
  return (
    <span className="tick-row" role="img" aria-label={label}>
      {[0, 1, 2].map((item) => <Mark key={item} kind={item < count ? 'tick' : 'empty'} />)}
    </span>
  );
}
