import React, { useCallback, useEffect, useState } from 'react';
import { publicRequest, trackingEndpoint } from './formHubClient';
import { createRoot } from 'react-dom/client';

export default function IssueTracking({ token }: { token: string }) {
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try { const result = await publicRequest(trackingEndpoint(token), { signal }); if (!signal?.aborted) setReport(result.data); }
    catch (err: any) { if (!signal?.aborted) setError(err.message || 'We could not load this issue. Please try again.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [token]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true); setError('');
    try { await publicRequest(trackingEndpoint(token, true), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: body.trim() }) }); setBody(''); await load(); }
    catch (err: any) { setError(err.message || 'Your reply could not be sent. Please try again.'); }
    finally { setSending(false); }
  };
  // Deliberately render only public fields. Internal notes/custom answers are
  // never rendered, even if a server response accidentally includes them.
  const comments = (report?.comments ?? []).filter((comment: any) => !comment.is_internal && !comment.internal && comment.visibility !== 'internal');
  const status = report?.status_display ?? report?.status?.replace(/_/g, ' ').replace(/^./, (letter: string) => letter.toUpperCase()) ?? 'Received';
  return <main className="mp-tracking">
    <style>{`.mp-tracking{max-width:1000px;margin:0 auto;padding:30px 24px 60px;font-family:Inter,system-ui,sans-serif;color:#19283d;box-sizing:border-box;background:white;min-height:100vh}.mp-tracking *{box-sizing:border-box}.mp-tracking p{line-height:1.65}.mp-tracking .mp-tracking-nav{display:flex;align-items:center;gap:18px;padding:10px 0 26px;margin-bottom:28px;border-bottom:1px solid #d7e2ef;font-size:14px;color:#506581}.mp-tracking-nav strong{font-size:20px;color:#19283d}.mp-tracking .mp-tracking-card{padding:34px;border:1px solid #d7e2ef;border-radius:16px}.mp-tracking h1{font-size:27px;line-height:1.35;margin:14px 0 18px}.mp-tracking h2{font-size:17px;margin:0 0 12px}.mp-tracking .mp-tracking-badge{display:inline-flex;padding:8px 14px;background:#edf3ff;color:#2948cc;font-size:13px;font-weight:650;border-radius:9px}.mp-tracking .mp-tracking-badge[data-complete=true]{background:#edf7e2;color:#355e17}.mp-tracking .mp-tracking-section{margin-top:28px}.mp-tracking .mp-public-reply{padding:20px;background:#edf3ff;border-radius:12px;margin-top:14px}.mp-tracking .mp-tracking-button{min-height:42px;border:1px solid #d7e2ef;border-radius:9px;background:white;color:#19283d;font:inherit;font-size:14px;font-weight:600;padding:10px 18px;cursor:pointer}.mp-tracking .mp-tracking-primary{background:#2948cc;border-color:#2948cc;color:white}.mp-tracking button:disabled{opacity:.5;cursor:default}.mp-tracking button:focus-visible,.mp-tracking textarea:focus-visible{outline:3px solid #91acff;outline-offset:3px}@media(max-width:600px){.mp-tracking{padding:20px 14px 40px}.mp-tracking .mp-tracking-card{padding:22px 18px}.mp-tracking h1{font-size:24px}}`}</style>
    <nav className="mp-tracking-nav" aria-label="Report tracking"><strong>MyPowerly</strong><span>/</span><span>Report tracking</span></nav>
    {error && <p role="alert" style={{ padding: 16, background: '#fff1f2', color: '#9f1239', borderRadius: 12 }}>{error}</p>}
    {loading && <p role="status">Loading updates…</p>}
    {report && <section className="mp-tracking-card"><p style={{ color: '#506581', margin: 0 }}>Reference: <strong>{report.reference}</strong></p><h1>{report.title}</h1><span className="mp-tracking-badge" data-complete={['resolved', 'closed'].includes(report.status)}>{status}</span><p style={{ whiteSpace: 'pre-wrap', fontSize: 14, marginTop: 22 }}>{report.description}</p>{report.resolution_summary && <section className="mp-tracking-section"><h2>Resolution</h2><p style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{report.resolution_summary}</p></section>}
      <section className="mp-tracking-section" aria-label="Public conversation">{comments.map((comment: any, index: number) => <article key={comment.id ?? index} className="mp-public-reply"><p style={{ fontSize: 13, fontWeight: 650, color: '#2948cc', margin: '0 0 8px' }}>Public reply{comment.author_name || comment.author_display ? ` · ${comment.author_name ?? comment.author_display}` : ''}{comment.created_at ? ` · ${new Date(comment.created_at).toLocaleString()}` : ''}</p><p style={{ whiteSpace: 'pre-wrap', fontSize: 14, margin: 0 }}>{comment.body}</p></article>)}</section>
      <form onSubmit={submit} className="mp-tracking-section"><label htmlFor="visitor-reply" style={{ display: 'block', fontSize: 16, fontWeight: 650 }}>Add a public reply</label><textarea id="visitor-reply" required disabled={sending} value={body} onChange={(event) => setBody(event.target.value)} rows={4} style={{ display: 'block', width: '100%', boxSizing: 'border-box', border: '1px solid #d7e2ef', borderRadius: 10, padding: 12, marginTop: 12, font: 'inherit', fontSize: 14, color: '#19283d', background: 'white' }} /><button className="mp-tracking-button mp-tracking-primary" disabled={sending || !body.trim()} style={{ marginTop: 14 }}>{sending ? 'Sending…' : 'Post reply'}</button></form>
    </section>}
    <button className="mp-tracking-button" disabled={loading || sending} onClick={() => void load()} style={{ marginTop: 20 }}>Refresh updates</button>
  </main>;
}

export function mountIssueTracking(token: string) {
  const container = document.createElement('div');
  document.body.replaceChildren(container);
  createRoot(container).render(<IssueTracking token={token} />);
}
