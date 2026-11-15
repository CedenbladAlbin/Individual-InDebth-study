import { env } from '$env/dynamic/private';

/**
 * Send an e-mail through Resend (https://resend.com) when RESEND_API_KEY and MAIL_FROM are set.
 * Without them (local development) the message is printed to the server log instead.
 * Swap the fetch below for another provider's REST API if you pick a different one.
 * @param {{ to: string, subject: string, text: string, html?: string }} msg
 * @returns {Promise<boolean>} whether the mail was handed to a provider
 */
export async function sendMail({ to, subject, text, html }) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    console.info(`[mail] (not sent — RESEND_API_KEY / MAIL_FROM not set)\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return false;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html })
  });
  if (!res.ok) {
    console.error('[mail] send failed', res.status, await res.text().catch(() => ''));
    return false;
  }
  return true;
}
