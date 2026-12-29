import { duration } from '../lib/format';
import { useWeek, weekday } from '../lib/useWeek';

export function WeekBars({ compact = false }: { compact?: boolean }) {
  const { week, error } = useWeek();
  if (!week) return <p className="quiet">{error?.message}</p>;
  return (
    <div className="days" data-compact={compact}>
      {week.days.map((d) => (
        <div key={d.day} className="day" title={`${weekday(d.day, 'long')}: ${duration(d.total)}`}>
          {!compact && <span className="day-total">{d.total > 0 ? duration(d.total) : ''}</span>}
          <div className="day-stack" role="img" aria-label={`${weekday(d.day, 'long')}: ${duration(d.total)}`}>
            {d.entries.map((e) => (
              <i
                key={e.noteId}
                className={week.colorOf(e.noteId)}
                style={{ height: `${(e.seconds / week.peak) * 100}%` }}
                title={`${e.title || 'Untitled'}: ${duration(e.seconds)}`}
              />
            ))}
          </div>
          <span>{weekday(d.day, 'short')}</span>
        </div>
      ))}
    </div>
  );
}
