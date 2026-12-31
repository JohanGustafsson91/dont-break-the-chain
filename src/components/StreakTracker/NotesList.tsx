import "./NotesList.css";
import { useState } from "react";
import type { StreakDay } from "../../domain/Habit";
import { HABIT_STATUS } from "../../shared/constants";
import { formatDay, getToday } from "../../utils/date";
import { useMessages } from "../../i18n/i18n";
import { notesListMessages } from "./messages";

const INITIAL_COUNT = 5;

const ICONS = { GOOD: "✓", BAD: "✗", REST: "–", NOT_SPECIFIED: "" };

const formatNoteDay = (date: Date) =>
  formatDay(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
    // Only when it isn't obvious.
    ...(date.getUTCFullYear() !== getToday().getUTCFullYear() && { year: "numeric" }),
  });

/** Every note on the habit's days, newest first. Tapping one opens that day. */
export const NotesList = ({ streak, onSelectDate }: Props) => {
  const m = useMessages(notesListMessages);
  const [onlyMissed, setOnlyMissed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const notes = streak
    .filter((day) => day.notes?.trim())
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  if (notes.length === 0) return null;

  const missed = notes.filter((day) => day.status === HABIT_STATUS.BAD);
  const canFilter = missed.length > 0 && missed.length < notes.length;
  const matching = canFilter && onlyMissed ? missed : notes;
  const visible = showAll ? matching : matching.slice(0, INITIAL_COUNT);

  return (
    <section className="NotesList" aria-labelledby="notes-title">
      <div className="NotesList-header">
        <h3 id="notes-title">{m.title}</h3>
        {canFilter ? (
          <button
            type="button"
            className="outline NotesList-filter"
            aria-pressed={onlyMissed}
            onClick={() => setOnlyMissed((prev) => !prev)}
          >
            {m.onlyMissed}
          </button>
        ) : null}
      </div>

      <ul>
        {visible.map((day) => (
          <li key={day.date.getTime()}>
            <button type="button" className="NotesList-item" onClick={() => onSelectDate(day.date)}>
              <span className="NotesList-status" data-status={day.status} role="img" aria-label={m.status[day.status]}>
                {ICONS[day.status]}
              </span>
              <span className="NotesList-text">
                <span className="NotesList-date">{formatNoteDay(day.date)}</span>
                <span className="NotesList-note">{day.notes}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {matching.length > INITIAL_COUNT ? (
        <button type="button" className="ghost" onClick={() => setShowAll((prev) => !prev)}>
          {showAll ? m.showFewer : m.showAll(matching.length)}
        </button>
      ) : null}
    </section>
  );
};

interface Props {
  streak: StreakDay[];
  onSelectDate: (date: Date) => void;
}
