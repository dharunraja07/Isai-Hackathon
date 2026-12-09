const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STYLE = `
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f1ea;margin:0;
min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;color:#2b2118}
.card{background:#fff;max-width:440px;width:100%;border-radius:14px;padding:28px;box-shadow:0 6px 24px rgba(60,40,20,.12)}
h1{font-size:20px;margin:0 0 6px}p{margin:6px 0 16px;color:#5b4b3c;font-size:14px;line-height:1.5}
label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}
input[type=email],input[type=password],input[type=text]{width:100%;padding:10px 12px;border:1px solid #cdbfae;border-radius:8px;font-size:15px}
button{width:100%;margin-top:18px;padding:11px;border:0;border-radius:8px;background:#9a4f1c;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
button.secondary{background:#fff;color:#9a4f1c;border:1px solid #9a4f1c;margin-top:10px}
.err{background:#fdecea;color:#8a1f17;padding:10px 12px;border-radius:8px;font-size:14px;margin-bottom:8px}
.ok{background:#e8f5e9;color:#1b5e20;padding:10px 12px;border-radius:8px;font-size:14px}
pre{background:#f6f1ea;padding:10px;border-radius:8px;overflow:auto;font-size:12px;max-height:240px}
.small{font-size:12px;color:#7a6a5a;margin-top:14px}`;

export function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><div class="card">${body}</div></body></html>`;
}

export function loginPage({ action, hidden, clientName, error, heading, blurb, submitLabel }) {
  const hiddenInputs = Object.entries(hidden || {})
    .map(([k, v]) => `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(v)}">`)
    .join('');
  return page(
    'ArtisanERP sign in',
    `<h1>${escapeHtml(heading || 'Sign in to ArtisanERP')}</h1>
<p>${escapeHtml(blurb || `${clientName || 'An AI assistant'} is asking to access ArtisanERP on your behalf. You will have exactly the access your ArtisanERP role allows.`)}</p>
${error ? `<div class="err">${escapeHtml(error)}</div>` : ''}
<form method="post" action="${escapeHtml(action)}" autocomplete="on">${hiddenInputs}
<label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="username">
<label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password">
<button type="submit">${escapeHtml(submitLabel || 'Sign in & authorize')}</button></form>
<p class="small">Use your normal ArtisanERP credentials. Your password is checked by the ArtisanERP backend and is never given to the AI assistant.</p>`
  );
}

export function errorPage(message) {
  return page('Authorization error', `<h1>Authorization error</h1><div class="err">${escapeHtml(message)}</div><p class="small">You can close this window and try again from your AI client.</p>`);
}

export function approvalPage({ action, ticket, summary, preview, status, approverName, role }) {
  const actionable = status === 'pending';
  return page(
    'Approve ArtisanERP action',
    `<h1>Review requested change</h1>
<p>Signed in as <strong>${escapeHtml(approverName)}</strong> (${escapeHtml(role)}).</p>
<p><strong>${escapeHtml(summary)}</strong></p>
<pre>${escapeHtml(JSON.stringify(preview, null, 2))}</pre>
<p class="small">Status: ${escapeHtml(status)}. Approving lets the AI assistant execute this single action once. Nothing changes until it does.</p>
${
  actionable
    ? `<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="ticket" value="${escapeHtml(ticket)}">
<button type="submit" name="decision" value="approve">Approve</button>
<button type="submit" name="decision" value="reject" class="secondary">Reject</button></form>`
    : '<div class="err">This action can no longer be approved.</div>'
}`
  );
}

export function messagePage(title, message, ok = true) {
  return page(title, `<h1>${escapeHtml(title)}</h1><div class="${ok ? 'ok' : 'err'}">${escapeHtml(message)}</div>`);
}
