import { CalendarDays, CalendarCheck, Clock3, Globe2 } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppointmentError,
  book,
  errorText,
  getAvailability,
  getPublicWidget,
  RecordData,
  Slot,
} from "./api";
import {
  BookingSummary,
  buttonClass,
  inputClass,
  SlotPicker,
  slotLabel,
} from "./BookingUI";
import { designColor, publicDesign } from "./design";

export default function PublicAppointmentPage({
  widgetId,
}: {
  widgetId: string;
}) {
  const [widget, setWidget] = useState<RecordData | null>(null);
  const [service, setService] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [step, setStep] = useState(0);
  const [zone, setZone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  );
  const [details, setDetails] = useState({
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    notes: "",
  });
  const [error, setError] = useState("");
  const [fields, setFields] = useState<RecordData>({});
  const [booking, setBooking] = useState<RecordData | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const lastAvailability = useRef<RecordData | null>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const submitting = useRef(false);
  const design = publicDesign(widget?.design, widget?.accent_color);
  const steps = ["Service", "Date", "Time", "Details"];
  useEffect(() => {
    let active = true;
    setWidget(null);
    setError("");
    setBooking(null);
    setStep(0);
    attempt.current = null;
    getPublicWidget(widgetId)
      .then((data) => {
        if (active) {
          setWidget(data);
          setService(data.services?.[0]?.id || "");
        }
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      });
    return () => {
      active = false;
    };
  }, [widgetId]);
  const load = useCallback(
    (params: RecordData, signal: AbortSignal) => {
      lastAvailability.current = { ...params, service };
      return getAvailability(widgetId, lastAvailability.current, signal);
    },
    [widgetId, service]
  );
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!slot || submitting.current) return;
    if (design.requirePhone && !details.customer_phone.trim()) {
      setFields({ customer_phone: "Enter a phone number." });
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    setFields({});
    const { customer_phone, notes, ...contact } = details;
    const payload = {
      service, starts_at: slot.starts_at, ...contact,
      ...(customer_phone.trim() ? { customer_phone: customer_phone.trim() } : {}),
      ...(design.allowNotes && notes.trim() ? { notes } : {}),
    };
    const fingerprint = JSON.stringify(payload);
    if (attempt.current?.fingerprint !== fingerprint)
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    try {
      const result = await book(widgetId, {
        ...payload,
        idempotency_key: attempt.current.key,
      });
      setBooking(result);
      setVersion((n) => n + 1);
      attempt.current = null;
      if (lastAvailability.current)
        void getAvailability(widgetId, lastAvailability.current).catch(
          () => {}
        );
    } catch (err) {
      setError(err instanceof AppointmentError && err.status === 400 ? "Check the highlighted booking details." : errorText(err));
      if (err instanceof AppointmentError) {
        if (err.status === 400)
          setFields(err.body?.errors || err.body?.data || err.body || {});
        if (err.status === 409) {
          setError(`${err.message} Your contact details have been kept.`);
          setSlot(null);
          setStep(2);
          setVersion((n) => n + 1);
          attempt.current = null;
        }
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const embedded = ["1", "true"].includes(
    new URLSearchParams(window.location.search).get("embed") || ""
  );
  return (
    <main className={`ap-public ${embedded ? "ap-embedded" : ""}`}
      data-layout={design.versioned ? design.layout : undefined}
      data-mode={design.versioned && design.dark ? "dark" : undefined}
      data-animation={design.animation || undefined}
      style={design.versioned ? design.style : undefined}>
      {!widget &&
        (error ? (
          <p role="alert" className="ap-alert">
            {error}
          </p>
        ) : (
          <p role="status">Loading appointment widget…</p>
        ))}
      {widget && (
        <div className="ap-booking-frame">
          <aside className="ap-booking-info">
            <span
              className="ap-brand-mark"
              style={{
                backgroundColor: /^#[0-9a-f]{3,8}$/i.test(
                  widget.accent_color || ""
                )
                  ? widget.accent_color
                  : undefined,
              }}
            >
              {typeof design.business.logo === "string" && design.business.logo ? design.business.logo : <CalendarDays size={23} />}
            </span>
            <h1>{widget.name}</h1>
            {typeof design.business.name === "string" && design.business.name !== widget.name && <p className="ap-business-name">{design.business.name}</p>}
            {(design.business.tagline || widget.description) && <p>{design.business.tagline || widget.description}</p>}
            {design.business.contact.map(([key, value]) => value ? <p key={key}>{value}</p> : null)}
            <ul className="ap-booking-meta">
              <li>
                <Globe2 size={17} /> <span>Schedule timezone · {widget.timezone}</span>
              </li>
              {(widget.services || [])
                .filter((item: RecordData) => item.id === service)
                .map((item: RecordData) => (
                  <li key={item.id}>
                    <Clock3 size={17} />{" "}
                    <span>{design.showDuration ? `${item.duration_minutes} min · ` : ""}{item.name}</span>
                  </li>
                ))}
              {slot && (
                <li>
                  <CalendarCheck size={17} />{" "}
                  <span>{slotLabel(slot.starts_at, zone)}</span>
                </li>
              )}
            </ul>
          </aside>
          <div className="ap-booking-main">
            {error && (
              <p role="alert" className="ap-alert">
                {error}
              </p>
            )}
            {booking ? (
              <>
                {design.confirmationMessage && <p role="status" className="ap-confirmation-message">{design.confirmationMessage}</p>}
                <BookingSummary booking={booking} />
                <button
                  className={`${buttonClass} my-4`}
                  onClick={() => {
                    setBooking(null);
                    setSlot(null);
                    setStep(0);
                    setDetails({
                      customer_name: "",
                      customer_email: "",
                      customer_phone: "",
                      notes: "",
                    });
                  }}
                >
                  Book another appointment
                </button>
              </>
            ) : (
              <>
                {!service && (
                  <p className="ap-alert" role="status">
                    No services are currently available.
                  </p>
                )}
                {design.versioned ? (
                  <>
                    <nav className="ap-flow-nav" aria-label="Booking steps">
                      {steps.map((label, index) => (
                        <button key={label} type="button" aria-current={step === index ? "step" : undefined}
                          disabled={busy || (index > 0 && !service) || (index === 3 && !slot)}
                          onClick={() => { if (step !== index) setStep(index); }}>
                          <span>Step {index + 1}</span>{label}
                        </button>
                      ))}
                    </nav>
                    <section className="ap-service-step" hidden={step !== 0}>
                      <h2>{design.steps.service.title}</h2>
                      {design.steps.service.description && <p>{design.steps.service.description}</p>}
                      <div className="ap-service-cards">
                        {(design.showServiceSelector ? widget.services ?? [] : (widget.services ?? []).filter((item: RecordData) => item.id === service)).map((item: RecordData) => {
                          const presentation = design.serviceStyles[item.id];
                          return (
                            <button key={item.id} type="button" disabled={busy}
                              aria-pressed={item.id === service}
                              onClick={() => { setService(item.id); setSlot(null); setStep(1); }}>
                              {typeof presentation?.emoji === "string" && <span className="ap-service-icon" aria-hidden="true" style={{ color: designColor(presentation.color) }}>{presentation.emoji}</span>}
                              <strong>{item.name}</strong>
                              {presentation?.popular === true && <span className="ap-service-badge">Popular</span>}
                              {item.description && <small>{item.description}</small>}
                              {design.showDuration && <small>{item.duration_minutes} min</small>}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </>
                ) : (
                  <label className="ap-service-picker">
                    <span>Service</span>
                    <select className={inputClass} value={service} disabled={busy || !service}
                      onChange={(event) => { setService(event.target.value); setSlot(null); }}>
                      {widget.services?.map((item: RecordData) => (
                        <option key={item.id} value={item.id}>{item.name} — {item.duration_minutes} minutes</option>
                      ))}
                    </select>
                  </label>
                )}
                {service && (
                  <SlotPicker
                    load={load}
                    value={slot}
                    onSelect={(selected) => {
                      setSlot(selected);
                      if (selected && design.versioned) setStep(3);
                    }}
                    screen={design.versioned ? (step === 1 ? "date" : step === 2 ? "time" : "hidden") : undefined}
                    dateIntro={design.steps.date}
                    timeIntro={design.steps.time}
                    onContinue={() => setStep(2)}
                    zone={zone}
                    onZone={(value) => {
                      setSlot(null);
                      setZone(value);
                    }}
                    version={version}
                  />
                )}
                <form onSubmit={submit} className="ap-contact" hidden={design.versioned && step !== 3}>
                  <h2>{design.versioned ? design.steps.details.title : "Your details"}</h2>
                  {design.versioned && design.steps.details.description && <p>{design.steps.details.description}</p>}
                  <fieldset disabled={busy} className="ap-contact-fields">
                    {(
                      [
                        "customer_name",
                        "customer_email",
                        "customer_phone",
                        "notes",
                      ] as const
                    ).filter(key => key !== "notes" || design.allowNotes).map((key) => (
                      <label className="block" key={key}>
                        {
                          {
                            customer_name: "Name",
                            customer_email: "Email",
                            customer_phone: design.requirePhone ? "Phone" : "Phone (optional)",
                            notes: design.requireNotes ? "Notes" : "Notes (optional)",
                          }[key]
                        }
                        <input
                          className={inputClass}
                          type={
                            key === "customer_email"
                              ? "email"
                              : key === "customer_phone"
                              ? "tel"
                              : "text"
                          }
                          required={
                            key === "customer_name" || key === "customer_email" ||
                            (key === "customer_phone" && design.requirePhone) || (key === "notes" && design.requireNotes)
                          }
                          name={key}
                          value={details[key]}
                          onChange={(e) =>
                            setDetails((current) => ({
                              ...current,
                              [key]: e.target.value,
                            }))
                          }
                          aria-invalid={Boolean(fields[key])}
                          aria-describedby={fields[key] ? `appointment-error-${key}` : undefined}
                        />
                        {fields[key] && (
                          <span id={`appointment-error-${key}`} role="alert" className="text-red-700">
                            {String(fields[key])}
                          </span>
                        )}
                      </label>
                    ))}
                    <button
                      className={`${buttonClass} ap-submit`}
                      disabled={!slot || !service || busy}
                    >
                      {busy ? "Confirming…" : design.buttonText}
                    </button>
                  </fieldset>
                </form>
              </>
            )}
            <details className="ap-booking-help">
              <summary>Booking help</summary>
              <p>
                If you receive the same confirmation twice with the same booking
                reference, it’s one appointment. Use your booking link to check
                the current details.
              </p>
            </details>
          </div>
        </div>
      )}
    </main>
  );
}
