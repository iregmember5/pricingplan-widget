import { appointmentRoute } from "./appointments/routing";

const appointment = appointmentRoute(window.location.pathname, window.location.search);

if (window.location.pathname.replace(/\/$/, '') === '/payment-status') {
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const statusToken = fragment.get('widget_status');
  let scrubbed = false;
  try {
    window.history.replaceState(null, '', window.location.pathname);
    scrubbed = true;
  } catch { /* Never load or exchange a token if it cannot be scrubbed. */ }
  if (scrubbed) {
    void import('./WidgetPaymentStatusPage').then(({ mountPaymentStatus }) => {
      mountPaymentStatus(statusToken?.startsWith('ws_') ? statusToken : null);
    });
  } else {
    document.body.textContent = 'This private status link could not be opened. Contact the merchant for help.';
  }
} else if (appointment) {
  let token = '';
  let scrubbed = true;
  if (appointment.management) {
    token = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
    try { window.history.replaceState(null, '', window.location.pathname); }
    catch { scrubbed = false; }
  }
  if (scrubbed) {
    void import('./appointments/mount').then(({ mountAppointment }) => {
      mountAppointment(appointment.widgetId, token, appointment.management);
    });
  } else {
    document.body.textContent = 'This private appointment link could not be opened. Contact the business for help.';
  }
} else {
  const fragment = window.location.hash.slice(1);
  let issueTrackingToken = new URLSearchParams(fragment).get('issue_tracking');
  if (!issueTrackingToken && fragment === 'issue_tracking_view') {
    try { issueTrackingToken = sessionStorage.getItem('mypowerly.issueTracking'); }
    catch { /* The original tracking link still works without browser storage. */ }
  }
  if (issueTrackingToken) {
    let scrubbed = false;
    try {
      window.history.replaceState(null, '', window.location.pathname + '#issue_tracking_view');
      scrubbed = true;
    } catch { /* Do not load the view while the private token remains in the URL. */ }
    if (scrubbed) {
      try { sessionStorage.setItem('mypowerly.issueTracking', issueTrackingToken); }
      catch { /* Refresh requires the original link when storage is unavailable. */ }
      const token = issueTrackingToken;
      void import('./IssueTracking').then(({ mountIssueTracking }) => mountIssueTracking(token));
    } else {
      document.body.textContent = 'This private report link could not be opened. Contact the website owner for help.';
    }
  } else {
    void import('./main');
  }
}
