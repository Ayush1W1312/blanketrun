'use strict';
/**
 * Transactional email through SendGrid's v3 API (plain fetch, no SDK).
 * Never throws: returns what really happened so callers can show it honestly.
 *   { status: 'SENT', to }                 accepted by SendGrid (202)
 *   { status: 'NOT_CONFIGURED' }           no SENDGRID_API_KEY / EMAIL_FROM
 *   { status: 'FAILED', to, error }        SendGrid refused it or the network failed
 * Outside production, EMAIL_TEST_RECIPIENT (if set) receives every email instead of the
 * real recipient, because seed accounts use fake addresses.
 */
const env = require('../../config/env');

const ENDPOINT = 'https://api.sendgrid.com/v3/mail/send';
const TIMEOUT_MS = 15000;

function recipient(to) {
  if (env.NODE_ENV !== 'production' && env.EMAIL_TEST_RECIPIENT) return env.EMAIL_TEST_RECIPIENT;
  return to;
}

/**
 * attachments: [{ filename, type, content: Buffer, contentId? }]. With contentId the
 * file is inline and the HTML can show it with <img src="cid:...">.
 */
async function sendEmail({ to, subject, html, text, attachments = [] }) {
  if (!env.SENDGRID_API_KEY || !env.EMAIL_FROM) return { status: 'NOT_CONFIGURED' };
  const target = recipient(to);
  if (!target) return { status: 'FAILED', error: 'No recipient email address' };
  const body = {
    personalizations: [{ to: [{ email: target }] }],
    from: { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME },
    reply_to: { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME },
    subject,
    content: [
      { type: 'text/plain', value: text },
      { type: 'text/html', value: html },
    ],
    ...(attachments.length
      ? {
          attachments: attachments.map((a) => ({
            filename: a.filename,
            type: a.type,
            content: a.content.toString('base64'),
            disposition: a.contentId ? 'inline' : 'attachment',
            ...(a.contentId ? { content_id: a.contentId } : {}),
          })),
        }
      : {}),
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (res.status === 202 || res.ok) return { status: 'SENT', to: target };
    let detail = '';
    try {
      const j = await res.json();
      detail = (j.errors || []).map((e) => e.message).filter(Boolean).join('; ');
    } catch {
      /* body was not JSON */
    }
    return { status: 'FAILED', to: target, error: `SendGrid ${res.status}${detail ? `: ${detail}` : ''}`.slice(0, 300) };
  } catch (err) {
    return { status: 'FAILED', to: target, error: err.name === 'AbortError' ? 'SendGrid did not answer in time' : `Could not reach SendGrid: ${err.message}`.slice(0, 300) };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { sendEmail };
