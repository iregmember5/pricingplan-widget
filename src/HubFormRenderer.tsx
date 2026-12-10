import React, { useEffect, useRef, useState } from 'react';
import { SignaturePad } from './FormRenderer';
import { normalizeFieldType, submitPublicForm, trackingLink, type PublicFormConfig } from './formHubClient';

const supported = new Set(['short-text', 'long-text', 'number', 'select', 'password', 'checkbox', 'checkbox-group', 'radio', 'email', 'phone', 'date', 'time', 'datetime', 'datetime-local', 'timezone', 'star-scale', 'number-scale', 'thumb-scale', 'smiley-scale', 'signature', 'consent', 'image-choice', 'file']);
export function validatePublicAnswers(fields: any[], answers: Record<string, any>) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = answers[field.id];
    const type = normalizeFieldType(field.type);
    const empty = value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length) || (['consent', 'checkbox'].includes(type) && value !== true);
    if (empty) { if (field.required) errors[field.id] = `${field.label} is required.`; continue; }
    if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) errors[field.id] = 'Enter a valid email address.';
    if (type === 'number' && (!Number.isFinite(Number(value)) || (field.min != null && Number(value) < Number(field.min)) || (field.max != null && Number(value) > Number(field.max)))) errors[field.id] = 'Enter a number within the allowed range.';
  }
  return errors;
}

export default function HubFormRenderer({ config, widgetHost }: { config: PublicFormConfig; widgetHost: string }) {
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitHovered, setSubmitHovered] = useState(false);
  const sending = useRef(false);
  const [receipt, setReceipt] = useState<any>(null);
  const [page, setPage] = useState(0);
  const display = config.display_settings ?? config.displaySettings ?? {};
  const inline = !display.mode || String(display.mode).toLowerCase() === 'inline';
  const [open, setOpen] = useState(inline);
  const issue = config.submission_mode === 'issue_report';
  const fields = config.fields;
  const pages = config.layout?.type === 'multi-step' ? config.layout.pages ?? [] : [];
  const currentFields = pages.length ? fields.filter((field) => (pages[page]?.field_ids ?? pages[page]?.fieldIds ?? []).includes(field.id)) : fields;
  const invalidConfig = !fields.length || fields.some((field) => !supported.has(normalizeFieldType(field.type)) || (normalizeFieldType(field.type) === 'file' && !(issue && field.id === 'images' && config.capabilities.manual_attachments)));
  useEffect(() => {
    if (inline || display.trigger !== 'immediate') return;
    const timer = window.setTimeout(() => setOpen(true), Math.max(0, Number(display.delay) || 0) * 1000);
    return () => window.clearTimeout(timer);
  }, [inline, display.trigger, display.delay]);
  const update = (id: string, value: any) => { setAnswers((previous) => ({ ...previous, [id]: value })); setErrors((previous) => { const next = { ...previous }; delete next[id]; return next; }); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current || receipt) return;
    const validation = validatePublicAnswers(pages.length && page < pages.length - 1 ? currentFields : fields, config.capabilities.page_context ? { ...answers, page_url: window.location.origin + window.location.pathname } : answers);
    if (Object.keys(validation).length) {
      setErrors(validation);
      if (pages.length) { const index = pages.findIndex((item: any) => (item.field_ids ?? item.fieldIds ?? []).some((id: string) => validation[id])); if (index >= 0) setPage(index); }
      return;
    }
    if (pages.length && page < pages.length - 1) { setPage(page + 1); return; }
    sending.current = true; setBusy(true); setError('');
    try {
      const result = await submitPublicForm(config, answers, window.location.origin + window.location.pathname);
      let link: string | null = null;
      if (issue && config.capabilities.public_tracking && result.data?.tracking_token) link = trackingLink(result.data.tracking_token, widgetHost);
      setReceipt({ reference: result.data?.reference, link, message: result.message || config.success_message });
      if (!issue) setAnswers({});
    } catch (err: any) { setErrors(err.fields ?? {}); setError(err.message || 'Your report could not be sent. Please try again.'); }
    finally { sending.current = false; setBusy(false); }
  };
  const primary = config.theme?.primary_color || '#2948cc';
  const inputStyle: React.CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 8, padding: '10px 12px', font: 'inherit', color: '#0f172a', background: '#fff', marginTop: 6 };
  const buttonStyle: React.CSSProperties = { border: 0, borderRadius: 9, padding: '12px 20px', background: primary, color: '#fff', font: 'inherit', cursor: 'pointer' };
  const submitButton = (issue ? config.submitButton : undefined) ?? {};
  const colors = submitButton.colors ?? {};
  const variantBackground: Record<string, string> = { outline: 'transparent', ghost: 'transparent', destructive: '#f87171', secondary: '#e5e7eb' };
  const background = variantBackground[submitButton.variant] ?? colors.background ?? primary;
  const text = colors.text ?? (['outline', 'ghost'].includes(submitButton.variant) ? primary : '#fff');
  const border = submitHovered ? colors.hover?.border ?? colors.border : colors.border;
  const submitStyle: React.CSSProperties = {
    ...buttonStyle,
    background: submitHovered ? colors.hover?.background ?? background : background,
    color: submitHovered ? colors.hover?.text ?? text : text,
    border: colors.border || colors.hover?.border || submitButton.variant === 'outline' ? '1px solid ' + (border ?? primary) : 0,
    height: submitButton.size ? ({ sm: 36, default: 40, lg: 44 } as Record<string, number>)[submitButton.size] : undefined,
    padding: submitButton.spacing ? String(submitButton.spacing.vertical ?? 12) + (submitButton.spacing.unit || 'px') + ' ' + String(submitButton.spacing.horizontal ?? 20) + (submitButton.spacing.unit || 'px') : buttonStyle.padding,
    width: submitButton.full_width ? '100%' : undefined,
  };
  const optionParts = (option: any) => ({ value: typeof option === 'object' ? option.value : option, label: typeof option === 'object' ? option.label : String(option) });
  const renderField = (field: any) => {
    const type = normalizeFieldType(field.type), value = answers[field.id];
    const inputProps = { id: `field-${config.id}-${field.id}`, 'aria-invalid': Boolean(errors[field.id]), 'aria-describedby': errors[field.id] ? `error-${config.id}-${field.id}` : undefined };
    let control: React.ReactNode;
    if (type === 'file') control = <><label htmlFor={inputProps.id} className="mp-attach-button">+ Attach images<input {...inputProps} type="file" accept="image/*" multiple onChange={(event) => update(field.id, Array.from(event.target.files ?? []))} className="mp-file-input" /></label><p style={{ fontSize: 12, color: '#506581', marginTop: 8 }}>Optional. Add images to help explain the problem.</p>{Array.isArray(value) && value.map((file: File) => <p key={file.name + file.size} style={{ fontSize: 12, overflowWrap: 'anywhere', marginTop: 6 }}>{file.name}</p>)}</>;
    else if (type === 'long-text') control = <textarea {...inputProps} value={value ?? ''} onChange={(event) => update(field.id, event.target.value)} placeholder={field.placeholder} rows={4} style={inputStyle} />;
    else if (type === 'select' || type === 'timezone') control = <select {...inputProps} value={value ?? ''} onChange={(event) => update(field.id, event.target.value)} style={inputStyle}><option value="">{field.placeholder || 'Select an option'}</option>{(field.options ?? (type === 'timezone' ? ['UTC', Intl.DateTimeFormat().resolvedOptions().timeZone] : [])).map((option: any, index: number) => { const item = optionParts(option); return <option key={index} value={item.value}>{item.label}</option>; })}</select>;
    else if (type === 'checkbox' || type === 'consent') control = <label style={{ display: 'flex', gap: 8, marginTop: 8 }}><input {...inputProps} type="checkbox" checked={value === true} onChange={(event) => update(field.id, event.target.checked)} />{field.consent_text ?? field.consentText ?? field.help_text ?? 'I agree'}</label>;
    else if (type === 'radio' || type === 'checkbox-group' || type === 'image-choice') control = <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>{(field.options ?? field.image_options ?? []).map((option: any, index: number) => {
      const item = optionParts(option), multiple = type === 'checkbox-group' || field.multiple === true;
      const checked = multiple ? (value ?? []).includes(item.value) : value === item.value;
      return <label key={index} style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}><input type={multiple ? 'checkbox' : 'radio'} name={inputProps.id} checked={checked} onChange={() => update(field.id, multiple ? checked ? value.filter((entry: any) => entry !== item.value) : [...(value ?? []), item.value] : item.value)} />{type === 'image-choice' && option.image_url && <img src={option.image_url} alt="" style={{ width: 56, height: 44, objectFit: 'cover' }} />}{item.label}</label>;
    })}</div>;
    else if (type.endsWith('-scale')) {
      const min = Number(field.min ?? field.scale_config?.min ?? field.scaleConfig?.min ?? 1), max = Number(field.max ?? field.scale_config?.max ?? field.scaleConfig?.max ?? 5);
      const choices = field.options?.length ? field.options : type === 'thumb-scale' ? [{ value: 1, label: '👍' }, { value: 0, label: '👎' }] : Array.from({ length: Math.min(20, Math.max(1, max - min + 1)) }, (_, index) => min + index);
      control = <div role="group" aria-label={field.label} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{choices.map((option: any, index: number) => { const item = optionParts(option); return <button key={index} type="button" aria-pressed={value === item.value} onClick={() => update(field.id, item.value)} style={{ border: `1px solid ${value === item.value ? primary : '#cbd5e1'}`, background: value === item.value ? '#f0fdfa' : '#fff', padding: 10, borderRadius: 8, color: '#17324d', cursor: 'pointer' }}>{type === 'star-scale' ? `${item.label} ★` : item.label}</button>; })}</div>;
    } else if (type === 'signature') control = <SignaturePad fieldId={field.id} value={value ?? ''} onChange={(value) => update(field.id, value)} error={errors[field.id]} />;
    else control = <input {...inputProps} type={type === 'phone' ? 'tel' : ['datetime', 'datetime-local'].includes(type) ? 'datetime-local' : ['email', 'number', 'password', 'date', 'time'].includes(type) ? type : 'text'} value={value ?? ''} placeholder={field.placeholder} min={field.min} max={field.max} onChange={(event) => update(field.id, type === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value)} style={inputStyle} />;
    return <div key={field.id} style={{ marginBottom: 20 }}><label htmlFor={inputProps.id} style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{field.label}{field.required ? ' *' : ''}</label>{control}{field.help_text && type !== 'consent' && <p style={{ fontSize: 12, color: '#64748b' }}>{field.help_text}</p>}{errors[field.id] && <p id={`error-${config.id}-${field.id}`} role="alert" style={{ fontSize: 13, color: '#b91c1c', marginTop: 6 }}>{errors[field.id]}</p>}</div>;
  };
  if (invalidConfig) return <p role="alert" style={{ padding: 20, fontFamily: 'system-ui, sans-serif' }}>This form is unavailable. Please contact the website owner.</p>;
  const startAnotherReport = () => { setReceipt(null); setAnswers({}); setErrors({}); setError(''); setPage(0); };
  const confirmation = receipt && <aside className="mp-report-receipt" role="status"><h2 style={{ fontSize: 24, margin: '0 0 14px', color: '#24460f' }}>{issue ? 'Report received' : 'Thank you'}</h2><p>{receipt.message}</p>{receipt.reference && <p style={{ marginTop: 18 }}>Reference: <strong>{receipt.reference}</strong></p>}{receipt.link && <a href={receipt.link} target="_blank" rel="noreferrer" style={{ ...buttonStyle, display: 'inline-block', textDecoration: 'none', marginTop: 24 }}>Track this report</a>}</aside>;
  const form = <div className="mp-hub" style={{ fontFamily: 'Inter, system-ui, sans-serif', color: '#19283d' }}><style>{`
    .mp-hub{width:100%;max-width:640px;margin:0 auto;box-sizing:border-box}.mp-hub *{box-sizing:border-box}.mp-hub p{line-height:1.6}.mp-hub button:focus-visible,.mp-hub a:focus-visible,.mp-hub input:focus-visible,.mp-hub select:focus-visible,.mp-hub textarea:focus-visible{outline:3px solid #91acff;outline-offset:3px}.mp-hub fieldset:disabled{opacity:.7}.mp-hub .mp-form-card{width:100%;min-width:0;border:1px solid #d7e2ef;border-radius:16px;padding:28px;background:white}.mp-hub-with-receipt{max-width:1040px;display:grid;grid-template-columns:minmax(0,1.45fr) minmax(260px,1fr);align-items:start;gap:24px}.mp-hub .mp-report-receipt{padding:28px;border:1px solid #d8e8c5;border-radius:16px;background:#edf7e2}.mp-hub .mp-attach-button{position:relative;display:inline-flex;align-items:center;min-height:42px;padding:10px 16px;margin-top:8px;border:1px solid #d7e2ef;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer;background:white;color:#19283d}.mp-hub .mp-attach-button:focus-within{outline:3px solid #91acff;outline-offset:3px}.mp-hub .mp-file-input{position:absolute;width:1px;height:1px;overflow:hidden;opacity:0}.mp-hub fieldset:disabled .mp-attach-button{cursor:default}.mp-hub button:disabled{cursor:default}
    @media(max-width:720px){.mp-hub-with-receipt{grid-template-columns:1fr}.mp-hub .mp-form-card,.mp-hub .mp-report-receipt{padding:22px 18px}.mp-hub h2{font-size:23px!important}}
  `}</style>{!(issue && receipt) && <section className="mp-form-card" style={{ background: config.theme?.background_color || '#fff', color: config.theme?.text_color || '#19283d' }}>
    {!inline && <button type="button" aria-label="Close form" onClick={() => setOpen(false)} style={{ float: 'right', border: 0, background: 'transparent', fontSize: 22, cursor: 'pointer' }}>×</button>}
    <h2 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 8px' }}>{config.title || config.name}</h2><p style={{ fontSize: 14, color: '#64748b', marginBottom: 24 }}>{config.description}</p>
    {receipt && !issue ? confirmation : <form onSubmit={submit} noValidate>
      {pages.length > 0 && <><p style={{ fontSize: 12, color: '#64748b' }}>Step {page + 1} of {pages.length}</p><h3>{pages[page]?.title}</h3></>}
      <fieldset disabled={busy || Boolean(receipt)} style={{ border: 0, padding: 0, margin: 0 }}>{currentFields.filter((field) => !(field.id === 'page_url' && config.capabilities.page_context)).map(renderField)}
      {issue && config.capabilities.manual_attachments && !fields.some((field) => field.id === 'images') && renderField({ id: 'images', type: 'file', label: 'Images' })}
      </fieldset>
      {error && <p role="alert" style={{ fontSize: 14, color: '#b91c1c' }}>{error}</p>}
      <div style={{ display: 'flex', justifyContent: submitButton.alignment === 'left' ? 'flex-start' : submitButton.alignment === 'middle' ? 'center' : 'flex-end', flexDirection: submitButton.full_width ? 'column' : undefined, gap: 12 }}>{pages.length > 0 && page > 0 && !receipt && <button type="button" disabled={busy} onClick={() => setPage(page - 1)} style={{ ...buttonStyle, background: '#e2e8f0', color: '#17324d' }}>Back</button>}<button type="submit" disabled={busy || Boolean(receipt)} onMouseEnter={() => setSubmitHovered(true)} onMouseLeave={() => setSubmitHovered(false)} style={{ ...submitStyle, opacity: busy || receipt ? .6 : 1 }}>{receipt ? 'Report sent' : busy ? 'Submitting…' : pages.length && page < pages.length - 1 ? 'Continue' : config.submitButton?.text || (issue ? 'Send report' : 'Submit')}</button></div>
    </form>}
  </section>}{issue && confirmation && <div style={{ display: 'grid', justifyItems: 'start', gap: 16 }}>{confirmation}<button type="button" onClick={startAnotherReport} style={buttonStyle}>Send another report</button></div>}</div>;
  if (inline) return form;
  return <><button onClick={() => setOpen(true)} style={{ ...buttonStyle, position: 'fixed', right: 24, bottom: 24, zIndex: 2147483000 }}>{display.button_text ?? display.buttonText ?? 'Report an issue'}</button>{open && <div role="dialog" aria-modal="true" aria-label={config.title || config.name} style={{ position: 'fixed', inset: 0, zIndex: 2147483001, background: '#0f172a66', padding: '30px 16px', overflowY: 'auto' }}>{form}</div>}</>;
}
