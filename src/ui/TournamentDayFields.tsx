import type { CopyBundle } from '../i18n.ts';

interface TournamentDayValues {
  date: string;
  startTime: string;
  endTime: string;
}

interface TournamentDayFieldsProps extends TournamentDayValues {
  copy: CopyBundle;
  extraDay?: { number: number; label: string };
  onChange: (change: Partial<TournamentDayValues>) => void;
}

export function TournamentDayFields({ copy, date, startTime, endTime, extraDay, onChange }: TournamentDayFieldsProps) {
  const ariaLabel = (label: string) => (extraDay ? extraDay.label + ' · ' + label : label);

  return (
    <div className="pp-datetime" data-setup-datetime={extraDay ? undefined : '1'}>
      <div className="pp-datetime-date">
        <div className="pp-label">{copy.dateCalendar}</div>
        <input
          className="pp-input"
          type="date"
          value={date}
          data-multiday-date={extraDay?.number}
          aria-label={ariaLabel(copy.dateCalendar)}
          onChange={(event) => onChange({ date: event.target.value })}
        />
      </div>
      <div>
        <div className="pp-label">{copy.startTime}</div>
        <input
          className="pp-input"
          type="time"
          value={startTime}
          data-multiday-start={extraDay?.number}
          aria-label={ariaLabel(copy.startTime)}
          onChange={(event) => onChange({ startTime: event.target.value })}
        />
      </div>
      <div>
        <div className="pp-label">{copy.endTimeOptional}</div>
        <input
          className="pp-input"
          type="time"
          value={endTime}
          data-multiday-end={extraDay?.number}
          aria-label={ariaLabel(copy.endTimeOptional)}
          onChange={(event) => onChange({ endTime: event.target.value })}
        />
      </div>
    </div>
  );
}
