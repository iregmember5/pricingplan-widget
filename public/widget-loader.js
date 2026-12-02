(function () {
  'use strict';

  const script = document.currentScript || document.querySelector('script[src*="widget-loader"]');

  function resolveBaseUrl(scriptEl) {
    try {
      const url = new URL(scriptEl.src, window.location.href);
      return `${url.origin}/`;
    } catch (e) {
      return window.location.origin + '/';
    }
  }

  function mountForm(container, slug, baseUrl, initialConfig) {
    container.textContent = 'Loading form…';
    if (!window.__mypowerlyFormBundleReady) {
      window.__mypowerlyFormBundleReady = new Promise(function (resolve, reject) {
        if (window.MyPowerlyForms && window.MyPowerlyForms.mount) { resolve(); return; }
        const bundle = document.createElement('script');
        bundle.src = new URL('form-widget.js', baseUrl).href;
        bundle.onload = function () {
          if (window.MyPowerlyForms && window.MyPowerlyForms.mount) resolve();
          else reject(new Error('Form unavailable'));
        };
        bundle.onerror = function () { reject(new Error('Form unavailable')); };
        document.head.appendChild(bundle);
      });
    }
    window.__mypowerlyFormBundleReady.then(function () {
      container.textContent = '';
      window.MyPowerlyForms.mount(container, slug, { widgetHost: baseUrl, initialConfig: initialConfig });
    }).catch(function () {
      window.__mypowerlyFormBundleReady = null;
      container.textContent = 'This form could not be loaded. Please contact the website owner.';
    });
  }

  function loadWidget(slug, knownType, initialConfig) {
    if (!slug) return;

    const containerId = 'widget-' + slug;
    let container = document.getElementById(containerId) || document.getElementById(slug);

    if (!container) {
      container = document.createElement('div');
      container.id = containerId;
      document.body.appendChild(container);
    }

    container.innerHTML = '';
    container.style.cssText = 'width:100%; margin:0; padding:0; overflow:visible;';

    const baseUrl = resolveBaseUrl(script);
    const scriptUrl = new URL(script.src, window.location.href);
    const declaredType = container.getAttribute('data-type') || script.getAttribute('data-type') || scriptUrl.searchParams.get('type');
    const isAppointment = declaredType === 'appointment' || scriptUrl.searchParams.get('type') === 'appointment';
    const isForm = knownType === 'form' || knownType === 'hub-form' || ['form', 'issue', 'issue-reporting'].includes(declaredType) || /cont-app-/.test(container.className);
    if (knownType === 'hub-form') { mountForm(container, slug, baseUrl, initialConfig); return; }
    if (!knownType && !isAppointment && declaredType !== 'pricing') {
      // Detect new hub forms from the host page. Existing pricing and legacy
      // forms retain their iframe renderer, including when detection fails.
      container.textContent = 'Loading widget…';
      const controller = new AbortController();
      const timeout = window.setTimeout(function () { controller.abort(); }, 2500);
      const fallback = function () {
        if (['issue', 'issue-reporting'].includes(declaredType)) container.textContent = 'This widget is unavailable on this website. Please contact the website owner.';
        else loadWidget(slug, isForm ? 'form' : 'pricing');
      };
      fetch('https://mypowerly.com/v1/api/widgets/form-widgets/public/' + encodeURIComponent(slug) + '/', { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
        .then(function (response) {
          if (!response.ok) throw new Error('Widget unavailable');
          return response.json();
        }).then(function (body) {
          if (!body) return;
          const data = body.data || body;
          if (body.success === false) throw new Error('Widget unavailable');
          const settings = data.widget_data || data.widgetData || {};
          const type = data.widget_type || data.widgetType;
          const schema = data.hub_schema_version || data.hubSchemaVersion || settings.hub_schema_version || settings.hubSchemaVersion;
          if (schema === 1 || type === 'FEEDBACK_REPORT') loadWidget(slug, 'hub-form', body);
          else if (isForm || ['FORM', 'CONTACT_US', 'FEEDBACK'].includes(type) || data.widget_fields || data.widgetFields || data.fields || settings.widget_fields) loadWidget(slug, 'form');
          else loadWidget(slug, 'pricing');
        }).catch(fallback).finally(function () { window.clearTimeout(timeout); });
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.src = isAppointment
      ? baseUrl + 'appointments/' + encodeURIComponent(slug) + '/?embed=1'
      : baseUrl + '?slug=' + encodeURIComponent(slug) + '&embed=true' + (isForm ? '&type=form' : '');
    iframe.style.cssText = [
      'width: 100% !important',
      'min-height: 800px !important',
      'border: none !important',
      'display: block !important',
      'background: transparent !important',
      'overflow: hidden !important'
    ].join('; ');
    iframe.frameBorder = '0';
    iframe.scrolling = 'no';
    iframe.allowTransparency = true;

    container.appendChild(iframe);

    let lastSetHeight = 0;

    iframe.onload = function() {
      try {
        const height = iframe.contentWindow.document.documentElement.scrollHeight;
        iframe.style.height = height + 'px';
        lastSetHeight = height;
      } catch (e) {
        // Cross-origin: resize will come through postMessage.
      }
    };

    function onMessage(e) {
      if (e.source === iframe.contentWindow && e.origin === new URL(baseUrl).origin && e.data && e.data.type === 'resize' && Number.isFinite(e.data.height) && e.data.height > 0) {
        const newHeight = e.data.height;
        if (Math.abs(newHeight - lastSetHeight) > 10) {
          iframe.style.height = newHeight + 'px';
          lastSetHeight = newHeight;
        }
      }
    }

    window.addEventListener('message', onMessage);
  }

  if (script) {
    try {
      const url = new URL(script.src, window.location.href);
      const slug = url.searchParams.get('slug');
      if (slug) {
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => loadWidget(slug));
        } else {
          loadWidget(slug);
        }
      }
    } catch (e) {
      console.warn('Failed to load widget slug');
    }
  }
})();
