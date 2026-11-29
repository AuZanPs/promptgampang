/** Sends through Resend. Without a key (local dev) the message goes to the console. */
export async function sendEmail(
  env: Env,
  msg: { to: string; subject: string; text: string; html: string },
) {
  if (!env.RESEND_API_KEY) {
    console.log(`[email] to=${msg.to} subject=${msg.subject}\n${msg.text}`)
    return
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, ...msg }),
  })
  if (!res.ok) throw new Error(`Resend failed: ${res.status}`)
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        ch
      ] ?? ch,
  )

export function signInEmail(url: string) {
  const safe = escapeHtml(url)
  return {
    subject: 'Your promptGampang sign-in link',
    text: `Sign in to promptGampang (link valid for 10 minutes):\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#f6f5f2;padding:32px">
<table role="presentation" style="max-width:480px;margin:auto;background:#fff;border-radius:16px;padding:32px">
<tr><td>
<p style="font-size:20px;font-weight:700;margin:0 0 12px">promptGampang</p>
<p style="font-size:15px;line-height:1.5;color:#333;margin:0 0 24px">Tap the button to sign in. The link works for 10 minutes.</p>
<a href="${safe}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">Sign in</a>
<p style="font-size:13px;color:#777;margin:24px 0 0">If you didn't ask for this, you can ignore this email.</p>
</td></tr></table></body></html>`,
  }
}
