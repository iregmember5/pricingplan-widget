import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import FormWidget from './FormWidget';

const roots = new WeakMap<HTMLElement, Root>();
export function mount(container: HTMLElement, slug: string, options: { widgetHost: string; initialConfig?: any }) {
  if (!container || !slug) return;
  roots.get(container)?.unmount();
  // Shadow DOM isolates the form's styling while all requests still originate
  // from the customer page. No iframe or parent-origin override is involved.
  const shadow = container.shadowRoot ?? container.attachShadow({ mode: 'open' });
  shadow.replaceChildren();
  const style = document.createElement('style');
  style.textContent = ':host{display:block;isolation:isolate;color:#17324d}*{box-sizing:border-box}button,input,select,textarea{font-family:system-ui,sans-serif}button:disabled{cursor:wait;opacity:.6}a{color:#0f766e}';
  const target = document.createElement('div');
  shadow.append(style, target);
  const root = createRoot(target);
  roots.set(container, root);
  root.render(<FormWidget widgetId={slug} widgetHost={options.widgetHost} initialConfig={options.initialConfig} />);
}
export function unmount(container: HTMLElement) { roots.get(container)?.unmount(); roots.delete(container); }
