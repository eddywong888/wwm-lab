import './MarginMarks.css';
import Mark from './Mark';

interface MarginMarksProps {
  total: number;
  current: number;
  /** true = right, false = wrong, null = not marked (unanswered or a self-check). */
  results: (boolean | null)[];
  label: string;
}

/** The run of marks down a page's margin: one box per question. */
export default function MarginMarks({ total, current, results, label }: MarginMarksProps) {
  return (
    <div className="margin-marks" role="progressbar" aria-label={label} aria-valuenow={current + 1} aria-valuemin={1} aria-valuemax={total}>
      {Array.from({ length: total }, (_, index) => {
        const result = results[index];
        return (
          <span key={index} className={`margin-marks__box ${index === current ? 'margin-marks__box--current' : ''}`}>
            {result === true && <Mark kind="tick" />}
            {result === false && <Mark kind="cross" />}
          </span>
        );
      })}
    </div>
  );
}
