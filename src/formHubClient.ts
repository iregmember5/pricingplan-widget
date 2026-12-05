import { API_BASE_URL } from './apiConfig';

export interface PublicFormConfig {
  id: string;
  name: string;
  widget_type: string;
  submission_mode: string;
  hub_schema_version?: number;
  fields: any[];
  capabilities: Record<string, boolean>;
  submit_url?: string;
  [key: string]: any;
}
export class PublicFormError extends Error {
  fields: Record<string, string>;
  constructor(message: string, fields: Record<string, string> = {}) { super(message); this.fields = fields; }
}
const issueChoices = new Map<string, ReadonlySet<string>>([
  ['category', new Set(['bug', 'feature', 'question', 'performance', 'security', 'other'])],
  ['priority', new Set(['low', 'medium', 'high'])],
]);

function normalizeIssueChoice(value: unknown, allowed: ReadonlySet<string>): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  return allowed.has(normalized) ? normalized : undefined;
}

function normalizeIssueChoiceField(field: any) {
  const allowed = issueChoices.get(field?.id);
  if (!allowed && normalizeFieldType(field?.type || '') !== 'select') return field;
  const configured = parsed(field.options, []);
  const options = new Map<string, { value: string; label: string }>();
  for (const option of Array.isArray(configured) ? configured : []) {
    const label = (typeof option === 'string' ? option : option?.label ?? option?.value)?.toString().trim();
    const rawValue = typeof option === 'object' && option?.value != null ? option.value : label;
    const value = allowed ? normalizeIssueChoice(rawValue, allowed) : rawValue;
    if (label && (typeof value === 'string' || typeof value === 'number') && value !== '' && !options.has(String(value))) {
      options.set(String(value), { value: String(value), label });
    }
  }
  if (allowed && !options.size) {
    return { ...field, options: Array.from(allowed, value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) };
  }
  return { ...field, options: [...options.values()] };
}

export function unwrapPublic(body: any) {
  if (body?.success === false || body?.status === 'error') throw new PublicFormError('We could not complete your request. Please try again.');
  return body?.data ?? body;
}
function parsed(value: any, fallback: any) {
  if (typeof value !== 'string') return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}
export function normalizePublicForm(body: any): PublicFormConfig {
  const raw = unwrapPublic(body);
  const settings = parsed(raw.widget_data ?? raw.widgetData, {});
  const config = { ...settings, ...raw };
  const rawFields = parsed(config.widget_fields ?? config.widgetFields ?? config.fields, []);
  const fields = Array.isArray(rawFields) ? rawFields : [];
  const submissionMode = config.submission_mode ?? config.submissionMode ?? '';
  const savedFields = parsed(settings.widget_fields ?? settings.widgetFields ?? settings.fields, []);
  const savedFieldsById = new Map<string, any>((Array.isArray(savedFields) ? savedFields : []).map(field => [field.id, field]));
  const issueFields = submissionMode === 'issue_report' ? fields.map(field => {
    const options = field.options ?? savedFieldsById.get(field.id)?.options;
    return normalizeIssueChoiceField(options == null ? field : { ...field, options });
  }) : fields;
  return {
    ...config, id: String(config.id), name: config.name || '',
    widget_type: config.widget_type ?? config.widgetType ?? 'FORM',
    submission_mode: submissionMode,
    hub_schema_version: config.hub_schema_version ?? config.hubSchemaVersion,
    fields: issueFields,
    capabilities: config.capabilities ?? {},
    submit_url: config.submit_url ?? config.submitUrl,
    success_message: config.success_msg ?? config.success_message ?? 'Thank you for your submission.',
    submitButton: parsed(config.submit_button ?? config.submitButton, {}),
    layout: parsed(config.layout, { type: 'vertical' }), theme: parsed(config.theme, {}),
  };
}
export const normalizeFieldType = (type: string) => ({ text: 'short-text', short_text: 'short-text', textarea: 'long-text', long_text: 'long-text', rating: 'star-scale', images: 'file' } as Record<string, string>)[type] || type.replace(/_/g, '-');
const canonicalIssueFields = new Set(['title', 'description', 'email', 'category', 'priority', 'page_url']);
export function issuePayload(config: PublicFormConfig, answers: Record<string, any>, pageUrl: string) {
  const data: Record<string, any> = Object.create(null);
  const custom_answers: Record<string, any> = Object.create(null);
  let images: File[] = config.capabilities.manual_attachments && Array.isArray(answers.images) ? answers.images : [];
  for (const field of config.fields) {
    const value = answers[field.id];
    if (field.id === 'images' && config.capabilities.manual_attachments) { images = Array.isArray(value) ? value : []; continue; }
    if (value === undefined) continue;
    const allowed = issueChoices.get(field.id);
    if (allowed) {
      if (value == null || (typeof value === 'string' && !value.trim())) continue;
      const normalized = normalizeIssueChoice(value, allowed);
      if (!normalized) {
        throw new PublicFormError('Please check your answers and try again.', { [field.id]: 'Select a valid option.' });
      }
      data[field.id] = normalized;
    } else if (canonicalIssueFields.has(field.id)) data[field.id] = value;
    else custom_answers[field.id] = value;
  }
  if (config.capabilities.page_context) data.page_url = pageUrl;
  if (Object.keys(custom_answers).length) data.custom_answers = custom_answers;
  if (!images.length) return data;
  const multipart = new FormData();
  for (const [key, value] of Object.entries(data)) multipart.append(key, key === 'custom_answers' ? JSON.stringify(value) : String(value));
  for (const image of images) multipart.append('images', image);
  return multipart;
}
export function safeApiUrl(path: string): string {
  const base = new URL(API_BASE_URL.replace(/\/$/, '') + '/');
  let candidate: URL;
  if (path.startsWith('/api/')) candidate = new URL(base.pathname.replace(/\/api\/$/, '') + path, base.origin);
  else candidate = new URL(path, base);
  if (candidate.origin !== base.origin || !candidate.pathname.startsWith(base.pathname)) throw new PublicFormError('This form is unavailable. Please contact the website owner.');
  return candidate.href;
}
export function submissionUrl(config: PublicFormConfig): string {
  const url = safeApiUrl(config.submit_url || `widgets/form-widgets/${encodeURIComponent(config.id)}/submit/`);
  const expected = `/widgets/form-widgets/${encodeURIComponent(config.id)}/submit/`;
  if (!new URL(url).pathname.endsWith(expected)) throw new PublicFormError('This form is unavailable. Please contact the website owner.');
  return url;
}
export async function publicRequest(url: string, options: RequestInit = {}) {
  let response: Response;
  try { response = await fetch(url, { ...options, credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch { throw new PublicFormError('This form could not connect. Please try again or contact the website owner.'); }
  let body: any;
  try { body = await response.json(); } catch { throw new PublicFormError('We could not complete your request. Please try again.'); }
  if (!response.ok || body?.success === false || body?.status === 'error') {
    const fields: Record<string, string> = {};
    if (response.status === 400 || response.status === 422) {
      const errors = body.errors ?? body.data?.errors ?? {};
      for (const [key, value] of Object.entries(errors)) {
        if (key === 'custom_answers' && value && typeof value === 'object' && !Array.isArray(value)) {
          for (const [id, message] of Object.entries(value)) fields[id] = Array.isArray(message) ? message.join(' ') : String(message);
        } else if (typeof value === 'string' || Array.isArray(value)) fields[key] = Array.isArray(value) ? value.join(' ') : value;
      }
    }
    throw new PublicFormError(response.status === 429 ? 'Too many requests. Please wait a moment before trying again.' : [403, 404, 410].includes(response.status) ? 'This form is unavailable on this website. Please contact the website owner.' : 'We could not complete your request. Please check your answers and try again.', fields);
  }
  return { body, data: unwrapPublic(body), message: body?.message };
}
export async function submitPublicForm(config: PublicFormConfig, answers: Record<string, any>, pageUrl: string) {
  const data = config.submission_mode === 'issue_report' ? issuePayload(config, answers, pageUrl) : Object.fromEntries(config.fields.filter((field) => Object.prototype.hasOwnProperty.call(answers, field.id)).map((field) => [field.id, answers[field.id]]));
  return publicRequest(submissionUrl(config), { method: 'POST', body: data instanceof FormData ? data : JSON.stringify(data), headers: data instanceof FormData ? undefined : { 'Content-Type': 'application/json' } });
}
export function trackingLink(token: string, widgetHost: string): string {
  const url = new URL('/', widgetHost);
  if (url.protocol !== 'https:' && !(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.protocol === 'http:')) throw new PublicFormError('The tracking link is unavailable.');
  url.hash = new URLSearchParams({ issue_tracking: token }).toString();
  return url.href;
}
export function trackingEndpoint(token: string, comments = false) {
  return safeApiUrl(`feedback-reports/track/${encodeURIComponent(token)}/${comments ? 'comments/' : ''}`);
}
