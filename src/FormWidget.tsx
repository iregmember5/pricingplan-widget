import React, { useEffect, useState } from 'react';
import FormRenderer from './FormRenderer';
import { API_BASE_URL } from './apiConfig';
import HubFormRenderer from './HubFormRenderer';
import { normalizePublicForm, publicRequest, type PublicFormConfig } from './formHubClient';

interface FormWidgetProps {
  widgetId: string;
  widgetHost?: string;
  initialConfig?: any;
}

// Map API response (snake_case) to FormRenderer expected shape
function parseJsonValue(value: any, fallback: any) {
  if (typeof value !== 'string') return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}

function normalizeConfig(data: any) {
  return {
    id: data.id,
    name: data.name,
    title: data.title,
    description: data.description,
    success_message: data.success_msg || data.success_message || 'Thank you for your submission!',
    fields: parseJsonValue(data.widget_fields || data.fields, []),
    layout: parseJsonValue(data.layout, { type: 'vertical' }),
    theme: parseJsonValue(data.theme, {}),
    submitButton: parseJsonValue(data.submit_button || data.submitButton, {}),
    displaySettings: parseJsonValue(data.display_settings || data.displaySettings, {}),
    header: parseJsonValue(data.header, undefined),
    footer: parseJsonValue(data.footer, undefined),
    fontFamily: data.font_family || data.fontFamily || 'system-ui, sans-serif',
    titleSize: data.title_size || data.titleSize || '24px',
    textSize: data.text_size || data.textSize || '16px',
    post_submit_action: data.post_submit_action,
    redirect_url: data.redirect_url,
  };
}

const API_BASE_URLS = [API_BASE_URL];

const FormWidget: React.FC<FormWidgetProps> = ({ widgetId, widgetHost = window.location.origin, initialConfig }) => {
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(null); setConfig(null);
    const tryFetch = async () => {
      try {
        const data = initialConfig ?? (await publicRequest(`${API_BASE_URL}/widgets/form-widgets/public/${encodeURIComponent(widgetId)}/`, { signal: controller.signal })).body;
        if (!controller.signal.aborted) setConfig(normalizePublicForm(data));
      } catch (err: any) { if (!controller.signal.aborted) setError(err.message || 'This form could not be loaded. Please contact the website owner.'); }
    };
    tryFetch().finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [widgetId, initialConfig]);

  if (loading) return (
    <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{
        display: 'inline-block', width: '40px', height: '40px',
        border: '4px solid #f3f4f6', borderTopColor: '#3b82f6',
        borderRadius: '50%', animation: 'spin 1s linear infinite'
      }} />
      <p style={{ marginTop: '16px', color: '#6b7280' }}>Loading form...</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (error) return (
    <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚠️</div>
      <h3 style={{ color: '#dc2626', marginBottom: '8px' }}>Failed to Load Form</h3>
      <p style={{ color: '#6b7280' }}>{error}</p>
    </div>
  );

  if (!config) return null;

  if (config.hub_schema_version === 1 || config.widget_type === 'FEEDBACK_REPORT') {
    // An iframe's Origin is the renderer host. Do not claim that parent-site
    // validation is solved by a caller-supplied hostname or query parameter.
    if (window.parent !== window) return <p role="alert" style={{ padding: 20, fontFamily: 'system-ui, sans-serif' }}>This form is unavailable here. Please contact the website owner.</p>;
    return <HubFormRenderer config={config as PublicFormConfig} widgetHost={widgetHost} />;
  }

  return <FormRenderer config={normalizeConfig(config)} />;
};

export default FormWidget;
