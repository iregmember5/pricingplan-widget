import { CalendarCheck, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import React, { useEffect, useId, useState } from "react";
import { Availability, errorText, RecordData, Slot } from "./api";

const addDays = (value: string, days: number) => {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
};

function dateInMonth(month: string, day: number, offset = 0) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1 + offset, day, 12);
}

function BookingCalendar({
  month, today, selectedDate, dates, onMonth, onDate, onJump,
}: {
  month: string;
  today: string;
  selectedDate: string;
  dates: Availability["dates"];
  onMonth: (month: string) => void;
  onDate: (date: string) => void;
  onJump: (date: string) => void;
}) {
  const [jumpOpen, setJumpOpen] = useState(false);
  const jumpId = useId();
  const first = dateInMonth(month, 1);
  const days = dateInMonth(month, 0, 1).getDate();
  const available = new Set(dates.filter(day => day.slots.some(slot => slot.status === "available")).map(day => day.date));
  const weekdays = Array.from({ length: 7 }, (_, day) => new Date(2024, 8, day + 1, 12).toLocaleDateString(undefined, { weekday: "short" }));

  return (
    <div className="ap-date-calendar">
      <div className="ap-calendar-header">
        <strong aria-live="polite">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong>
        <div className="ap-week-nav" aria-label="Browse months">
          <button type="button" aria-label="Previous month" disabled={month <= today.slice(0, 7)}
            onClick={() => onMonth(localDate(dateInMonth(month, 1, -1)).slice(0, 7))}><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Jump to a date" title="Jump to a date" aria-expanded={jumpOpen}
            aria-controls={jumpId} onClick={() => setJumpOpen(open => !open)}><CalendarDays size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Next month"
            onClick={() => onMonth(localDate(dateInMonth(month, 1, 1)).slice(0, 7))}><ChevronRight size={18} /></button>
        </div>
      </div>
      {jumpOpen && (
        <form className="ap-date-jump" id={jumpId} onSubmit={event => {
          event.preventDefault();
          const date = new FormData(event.currentTarget).get("date");
          if (typeof date !== "string" || !date || date < today) return;
          setJumpOpen(false);
          onJump(date);
        }}>
          <label>
            <span>Choose a date</span>
            <input className={inputClass} type="date" name="date" min={today} required autoFocus
              defaultValue={selectedDate || (month === today.slice(0, 7) ? today : month + "-01")} />
          </label>
          <button type="submit" className={buttonClass}>View times</button>
        </form>
      )}
      <div className="ap-calendar-grid">
        {weekdays.map((label, index) => <span className="ap-calendar-weekday" key={index}>{label}</span>)}
        {Array.from({ length: first.getDay() }, (_, index) => <span key={"blank-" + index} aria-hidden="true" />)}
        {Array.from({ length: days }, (_, index) => {
          const date = dateInMonth(month, index + 1);
          const key = localDate(date);
          return (
            <button type="button" key={key} data-date={key} disabled={key < today || !available.has(key)}
              aria-pressed={key === selectedDate}
              aria-label={date.toLocaleDateString(undefined, { dateStyle: "full" })}
              onClick={() => onDate(key)}>{index + 1}</button>
          );
        })}
      </div>
    </div>
  );
}

export const timeZoneOptions = (() => {
  try {
    const supportedValuesOf = (Intl as typeof Intl & { supportedValuesOf?: (key: "timeZone") => string[] }).supportedValuesOf;
    return ["UTC", ...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, ...(supportedValuesOf?.("timeZone") ?? ["Asia/Karachi", "Asia/Dubai", "Europe/London", "America/New_York", "America/Los_Angeles"])])];
  } catch {
    return ["UTC", Intl.DateTimeFormat().resolvedOptions().timeZone, "Asia/Karachi", "Asia/Dubai", "Europe/London", "America/New_York", "America/Los_Angeles"];
  }
})();
export const timeZoneLabel = (timeZone: string) => {
  const labels: Record<string, string> = {
    "Asia/Karachi": "Pakistan (Karachi)",
    "Asia/Dubai": "UAE (Dubai)",
    "America/New_York": "USA - Eastern (New York)",
    "America/Chicago": "USA - Central (Chicago)",
    "America/Denver": "USA - Mountain (Denver)",
    "America/Los_Angeles": "USA - Pacific (Los Angeles)",
  };
  return labels[timeZone] || timeZone.replace(/_/g, " ").replace("/", " / ");
};
export const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white p-2 text-gray-900";
export const buttonClass =
  "rounded-lg bg-cyan-700 px-4 py-2 text-white disabled:opacity-50";
export function localDate(date = new Date(), timeZone?: string) {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
      const part = (type: "year" | "month" | "day") => parts.find(value => value.type === type)?.value || "";
      return `${part("year")}-${part("month")}-${part("day")}`;
    } catch { /* Fall back to local date while the picker reports an invalid timezone. */ }
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}
export function rangeEnd(start: string) {
  const date = new Date(`${start}T12:00:00`);
  date.setDate(date.getDate() + 6);
  return localDate(date);
}
export function slotLabel(value: string, zone: string) {
  return new Date(value).toLocaleString(undefined, {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function downloadCalendar(text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/calendar;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "appointment.ics";
  link.click();
  URL.revokeObjectURL(url);
}
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="ap-notice my-3 rounded-lg bg-cyan-50 p-3 text-gray-900">
      {children}
    </p>
  );
}
export function SlotPicker({
  load,
  value,
  onSelect,
  zone,
  onZone,
  version = 0,
  showReasons = false,
  screen,
  dateIntro,
  timeIntro,
  onContinue,
  onChooseDate,
}: {
  load: (params: RecordData, signal: AbortSignal) => Promise<Availability>;
  value: Slot | null;
  onSelect: (slot: Slot | null) => void;
  zone: string;
  onZone: (zone: string) => void;
  version?: number;
  showReasons?: boolean;
  screen?: "date" | "time" | "hidden";
  dateIntro?: { title: string; description: string };
  timeIntro?: { title: string; description: string };
  onContinue?: () => void;
  onChooseDate?: () => void;
}) {
  const calendarMode = screen !== undefined;
  const today = localDate(new Date(), zone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(rangeEnd(today));
  const [result, setResult] = useState<Availability | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const rangeStart = calendarMode ? (month === today.slice(0, 7) ? today : month + "-01") : start;
  const rangeFinish = calendarMode ? localDate(dateInMonth(month, 0, 1)) : end;
  useEffect(() => {
    const currentDate = localDate(new Date(), zone);
    setMonth(currentDate.slice(0, 7));
    setSelectedDate("");
    setStart(currentDate);
    setEnd(rangeEnd(currentDate));
  }, [zone]);
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setLoading(false);
    setError("");
    onSelect(null);
    const days = (Date.parse(rangeFinish) - Date.parse(rangeStart)) / 86400000;
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: zone });
    } catch {
      setError("Enter a valid timezone, such as America/New_York.");
      return;
    }
    if (!rangeStart || !rangeFinish || days < 0 || days > 30) {
      setError("Choose a range of 1–31 dates.");
      return;
    }
    setLoading(true);
    load(
      { start_date: rangeStart, end_date: rangeFinish, display_timezone: zone },
      controller.signal
    )
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load, rangeStart, rangeFinish, zone, version, retry]);
  const displayZone = result?.display_timezone || zone;
  const dates = result?.dates ?? [];
  const firstAvailableDate = calendarMode ? dates.find(day => day.slots.some(slot => slot.status === "available"))?.date : undefined;
  const displayedDate = selectedDate || firstAvailableDate;
  const visibleDates = calendarMode ? dates.filter(day => day.date === displayedDate) : result?.dates;
  const chooseDate = (date: string) => {
    if (date !== displayedDate) onSelect(null);
    setSelectedDate(date);
    onContinue?.();
  };
  const moveWeek = (days: number) => {
    const target = addDays(start, days);
    const next = target < localDate() ? localDate() : target;
    setStart(next);
    setEnd(rangeEnd(next));
  };
  return (
    <section
      aria-label="Appointment availability"
      className="ap-availability space-y-3"
      hidden={screen === "hidden"}
    >
      <div className="ap-availability-head">
        <h2>{screen === "date" ? dateIntro?.title : screen === "time" ? timeIntro?.title : "Choose a time"}</h2>
        <div className="ap-week-nav" aria-label="Browse weeks" hidden={calendarMode}>
          <button
            type="button"
            aria-label="Previous week"
            disabled={!start || start <= localDate()}
            onClick={() => moveWeek(-7)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="Next week"
            disabled={!start}
            onClick={() => moveWeek(7)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      {screen === "date" && dateIntro?.description && <p>{dateIntro.description}</p>}
      {screen === "time" && timeIntro?.description && <p>{timeIntro.description}</p>}
      {screen === "date" && (
        <BookingCalendar month={month} today={today} selectedDate={displayedDate || ""}
          dates={loading || error ? [] : result?.dates ?? []}
          onMonth={next => {
            onSelect(null);
            setSelectedDate("");
            setResult(null);
            setMonth(next);
          }}
          onJump={date => {
            const targetMonth = date.slice(0, 7);
            if (targetMonth !== month) {
              setResult(null);
              setMonth(targetMonth);
            }
            chooseDate(date);
          }}
          onDate={chooseDate} />
      )}
      <div className="grid gap-3 sm:grid-cols-2" hidden={calendarMode}>
        <label>
          From
          <input
            aria-label="From date"
            type="date"
            className={inputClass}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Through
          <input
            aria-label="Through date"
            type="date"
            className={inputClass}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      <label className="ap-display-timezone" hidden={screen === "hidden"}>
        Display timezone
        <select aria-label="Display timezone" className={inputClass} value={zone} onChange={(event) => onZone(event.target.value)}>{timeZoneOptions.map(timeZone => <option key={timeZone} value={timeZone}>{timeZone} - {timeZoneLabel(timeZone)}</option>)}</select>
        <small>Times and dates are shown in this timezone. Working hours follow the workspace schedule.</small>
      </label>
      <p className="ap-slot-zone text-sm text-gray-600">Times shown in {displayZone}.</p>
      {screen === "date" && result && !result.dates.some(day => day.slots.some(slot => slot.status === "available")) && (
        <Notice>No available dates this month. Try another month.</Notice>
      )}
      {screen === "time" && result && (
        <button className="ap-change-date" type="button" onClick={onChooseDate}>Change date</button>
      )}
      {loading && <Notice>Loading availability…</Notice>}
      {error && (
        <>
          <p role="alert">{error}</p>
          <button
            type="button"
            className={buttonClass}
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry availability
          </button>
        </>
      )}
      {screen !== "date" && result && visibleDates &&
        !visibleDates.some((day) =>
          day.slots.some((slot) => slot.status === "available")
        ) && (
          <Notice>{calendarMode ? "No available times. Choose another date." : "No available times in this range. Try other dates."}</Notice>
        )}
      {screen !== "date" && visibleDates?.map((day) => (
        <div key={day.date} className="ap-slot-group">
          <h3>
            {new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </h3>
          <div className={calendarMode ? "ap-day-times" : "flex flex-wrap gap-2 py-2"}>
            {day.slots.map((slot) => (
              <button
                type="button"
                key={slot.starts_at}
                disabled={slot.status !== "available"}
                aria-pressed={value?.starts_at === slot.starts_at}
                className="ap-time-slot"
                onClick={() => onSelect(slot)}
              >
                {new Date(slot.starts_at).toLocaleTimeString(undefined, {
                  timeZone: displayZone,
                  hour: "numeric",
                  minute: "2-digit",
                })}
                {slot.status !== "available" && ` — ${slot.status}`}
                {showReasons && slot.reason && ` (${slot.reason})`}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
export function BookingSummary({ booking, zone = booking.timezone || "UTC" }: { booking: RecordData; zone?: string }) {
  return (
    <section className="ap-booking-summary space-y-3">
      <CalendarCheck size={24} aria-hidden="true" />
      <h2 className="text-xl font-bold">
        Appointment {booking.status || "confirmed"}
      </h2>
      <p>Reference: {booking.id}</p>
      <p>{booking.service_name || booking.service?.name}</p>
      {booking.starts_at && (
        <p>
          {slotLabel(booking.starts_at, zone)} (
          {zone})
        </p>
      )}
      {booking.ends_at && (
        <p>Ends: {slotLabel(booking.ends_at, zone)}</p>
      )}
      {booking.location && <p>Location: {booking.location}</p>}
      {booking.change_cutoff_at && (
        <p>
          Customer changes allowed until{" "}
          {slotLabel(booking.change_cutoff_at, zone)}.
        </p>
      )}
      {booking.manage_url && (
        <a
          className="block text-cyan-700 underline"
          href={booking.manage_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Manage your booking
        </a>
      )}
      {booking.calendar_ics && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => downloadCalendar(booking.calendar_ics)}
        >
          Download calendar file
        </button>
      )}
      {booking.status === "confirmed" && booking.manage_url && (
        <p className="text-sm">Your confirmation email includes the same private link. It may take a few minutes to arrive.</p>
      )}
    </section>
  );
}
