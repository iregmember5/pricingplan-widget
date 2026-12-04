import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const compiled = await build({ entryPoints: [fileURLToPath(new URL('../src/formHubClient.ts', import.meta.url))], bundle: true, write: false, platform: 'node', format: 'esm' });
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const issue = api.normalizePublicForm({ success: true, data: {
  id: 'issue-widget', widget_type: 'FEEDBACK_REPORT', submission_mode: 'issue_report',
  widget_data: { hub_schema_version: 1, widget_fields: [{ id: 'title', type: 'short_text', label: 'Title' }, { id: 'Browser_Type', type: 'short_text', label: 'Browser' }, { id: 'images', type: 'file', label: 'Images' }] },
  capabilities: { manual_attachments: true, page_context: true, public_tracking: true },
} });

test('public config accepts raw and wrapped forms and preserves published field IDs', () => {
  assert.equal(issue.hub_schema_version, 1);
  assert.equal(issue.fields[1].id, 'Browser_Type');
  assert.equal(api.normalizePublicForm({ id: 'legacy', widget_fields: '[{"id":"Existing_Email","type":"email"}]' }).fields[0].id, 'Existing_Email');
  assert.throws(() => api.normalizePublicForm({ success: false, data: null }));
});

test('issue JSON includes only published answers and no visitor-supplied ownership', () => {
  const value = api.issuePayload(issue, { title: 'Hidden button', Browser_Type: 'Firefox', images: 'not a file', workspace: 'untrusted', tenant: 'untrusted' }, 'https://example.test/checkout');
  assert.equal(value.title, 'Hidden button');
  assert.deepEqual({ ...value.custom_answers }, { Browser_Type: 'Firefox' });
  assert.equal(value.page_url, 'https://example.test/checkout');
  assert.equal(Object.hasOwn(value, 'images'), false);
  assert.equal(Object.hasOwn(value, 'workspace'), false);
  assert.equal(Object.hasOwn(value, 'tenant'), false);
});

test('issue attachments are real multipart files and custom answers are JSON', () => {
  const file = new File([new Uint8Array([137, 80, 78, 71])], 'screen.png', { type: 'image/png' });
  const value = api.issuePayload({
    ...issue,
    fields: [...issue.fields, { id: 'category' }, { id: 'priority' }],
  }, { title: 'Hidden button', Browser_Type: 'Firefox', category: 'Bug', priority: ' High ', images: [file] }, 'https://example.test/checkout');
  assert.ok(value instanceof FormData);
  assert.equal(value.getAll('images').length, 1);
  assert.ok(value.get('images') instanceof File);
  assert.equal(value.get('images').name, 'screen.png');
  assert.equal(value.get('category'), 'bug');
  assert.equal(value.get('priority'), 'high');
  assert.deepEqual(JSON.parse(value.get('custom_answers')), { Browser_Type: 'Firefox' });
});

test('issue dropdowns keep display labels and use supported API values', () => {
  const fields = [
    { id: 'category', type: 'select', options: ['Bug', { value: 'FEATURE', label: 'Feature request' }, 'Bug', 'Unknown'] },
    { id: 'priority', type: 'select', options: [{ value: 'High', label: 'High' }, 'Medium', 'Low'] },
    { id: 'custom_category', type: 'select', options: ['Custom Value'] },
  ];
  const config = { id: 'test-form', fields };
  const result = api.normalizePublicForm({ ...config, submission_mode: 'issue_report' });
  assert.deepEqual(result.fields[0].options, [{ value: 'bug', label: 'Bug' }, { value: 'feature', label: 'Feature request' }]);
  assert.deepEqual(result.fields[1].options, [{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]);
  assert.deepEqual(result.fields[2].options, ['Custom Value']);
  assert.deepEqual(api.normalizePublicForm({ ...config, submission_mode: 'form_response' }).fields, fields);
});

test('issue JSON uses API values and leaves optional blank choices out', () => {
  const config = { ...issue, fields: [{ id: 'category' }, { id: 'priority' }] };
  const payload = api.issuePayload(config, { category: 'Bug', priority: ' ' }, 'https://example.test/');
  assert.equal(payload.category, 'bug');
  assert.equal(Object.hasOwn(payload, 'priority'), false);
  assert.throws(
    () => api.issuePayload(config, { category: 'Unknown' }, 'https://example.test/'),
    error => error.fields.category === 'Select a valid option.',
  );
});

test('submit URL remains on the canonical API and belongs to the published widget', () => {
  assert.equal(api.submissionUrl(issue), 'https://mypowerly.com/v1/api/widgets/form-widgets/issue-widget/submit/');
  assert.throws(() => api.submissionUrl({ ...issue, submit_url: 'https://unrelated.example/submit/' }));
  assert.throws(() => api.submissionUrl({ ...issue, submit_url: 'https://mypowerly.com/v1/api/widgets/form-widgets/other-widget/submit/' }));
});

test('tracking capabilities are carried in fragments and production links use HTTPS', () => {
  const url = new URL(api.trackingLink('private-tracking-token', 'https://widgets.example'));
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('issue_tracking'), 'private-tracking-token');
  assert.throws(() => api.trackingLink('private-tracking-token', 'http://widgets.example'));
  assert.ok(api.trackingLink('private-tracking-token', 'http://localhost:5174').startsWith('http://localhost:5174/'));
});

test('form submission keeps field IDs and excludes unrelated answers and staff credentials', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, ...options };
    return new Response(JSON.stringify({ success: true, data: {} }), { status: 201 });
  };
  await api.submitPublicForm({ ...issue, submission_mode: 'form_response' }, { title: 'Contact me', Browser_Type: 'Firefox', workspace: 'untrusted' }, 'https://example.test/');
  assert.deepEqual(JSON.parse(request.body), { title: 'Contact me', Browser_Type: 'Firefox' });
  assert.equal(request.credentials, 'omit');
  assert.equal(request.referrerPolicy, 'no-referrer');
  assert.equal(request.headers.Authorization, undefined);
});

test('public validation errors retain custom field IDs and neutral domain errors', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => new Response(JSON.stringify({ success: false, errors: { custom_answers: { Browser_Type: ['Choose a browser.'] } } }), { status: 400 });
  await assert.rejects(api.publicRequest('https://mypowerly.com/v1/api/test/'), error => error.fields.Browser_Type === 'Choose a browser.');
  globalThis.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Private workspace detail' }), { status: 403 });
  await assert.rejects(api.publicRequest('https://mypowerly.com/v1/api/test/'), error => !error.message.includes('Private workspace detail') && error.message.includes('unavailable'));
});
