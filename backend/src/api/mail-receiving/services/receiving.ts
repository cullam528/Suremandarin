import { createHash } from 'node:crypto';
import type { Attachment, Resend } from 'resend';

const LOG_UID = 'api::webhook-event.webhook-event';
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

function mailbox(value: unknown): string {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return '';
  const address = (value.match(/<([^<>]+)>\s*$/)?.[1] ?? value).trim().toLowerCase();
  return EMAIL.test(address) ? address : '';
}

function credential(value: string | undefined): string {
  return (value ?? '').trim().replace(/^['"]|['"]$/g, '').replace(/^Bearer\s+/i, '').trim();
}

export function receivingConfig(env: NodeJS.ProcessEnv) {
  if (env.RESEND_RECEIVING_FORWARD_ENABLED !== 'true') return null;
  const apiKey = credential(env.RESEND_RECEIVING_API_KEY || env.RESEND_API_KEY || env.SMTP_PASSWORD);
  const secret = credential(env.RESEND_RECEIVING_WEBHOOK_SECRET);
  const to = mailbox(env.RESEND_RECEIVING_FORWARD_TO || 'qingniaobird@163.com');
  const from = env.RESEND_RECEIVING_FORWARD_FROM || env.EMAIL_FROM || 'SureMandarin <hello@suremandarin.com>';
  const fromAddress = mailbox(from);
  const domains = (env.RESEND_RECEIVING_DOMAINS || 'suremandarin.com')
    .split(',').map((domain) => domain.trim().toLowerCase()).filter(Boolean);
  // Refuse a destination on an inbound domain, which would create a mail loop.
  if (!apiKey || !secret || !to || !fromAddress || !domains.length
    || domains.includes(to.split('@')[1])) return null;
  return { apiKey, secret, to, from, fromAddress, domains };
}

type Config = NonNullable<ReturnType<typeof receivingConfig>>;
type Dependencies = { client: Resend; config: Config; strapi: any };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]!));
}

async function prepareForward(client: Resend, emailId: string, config: Config) {
  const { data: email, error } = await client.emails.receiving.get(emailId, { html_format: 'cid' });
  if (error || !email || email.id !== emailId) throw new Error('Unable to retrieve received email');
  const header = Object.entries(email.headers ?? {}).find(([key]) => key.toLowerCase() === 'x-suremandarin-forwarded');
  if (header || mailbox(email.from) === config.fromAddress) return null;

  // Download only provider-issued attachment URLs, never URLs in the email body.
  // The conservative bound leaves room for base64 overhead and MIME headers.
  const attachments: Attachment[] = [];
  let totalBytes = 0;
  for (const attachment of email.attachments ?? []) {
    if (attachment.size < 0 || totalBytes + attachment.size > 25 * 1024 * 1024) {
      throw new Error('Attachments exceed safe forwarding size');
    }
    const result = await client.emails.receiving.attachments.get({ emailId, id: attachment.id });
    if (result.error || !result.data) throw new Error('Attachment unavailable');
    const url = new URL(result.data.download_url);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid download URL');
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: 'error' });
    if (!response.ok || !response.body) throw new Error('Attachment download failed');
    const chunks: Uint8Array[] = [];
    const reader = response.body.getReader();
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        totalBytes += part.value.byteLength;
        if (totalBytes > 25 * 1024 * 1024) throw new Error('Attachment download too large');
        chunks.push(part.value);
      }
    } finally {
      await reader.cancel();
    }
    attachments.push({
      filename: attachment.filename || 'attachment',
      content: Buffer.concat(chunks).toString('base64'),
      contentType: attachment.content_type,
      ...(attachment.content_id ? { contentId: attachment.content_id.replace(/^<|>$/g, '') } : {}),
    });
  }

  const replyTo = (email.reply_to ?? []).map(mailbox).filter(Boolean);
  if (!replyTo.length && mailbox(email.from)) replyTo.push(mailbox(email.from));
  const details = `SureMandarin 收件转发 / Incoming email\nFrom: ${email.from}\nTo: ${email.to.join(', ')}\nSubject: ${email.subject || '(no subject)'}`;
  return {
    from: config.from,
    to: config.to,
    subject: `Fwd: ${(email.subject || '(no subject)').replace(/[\r\n]/g, ' ')}`,
    ...(replyTo.length ? { replyTo } : {}),
    text: `${details}\n\n${email.text || '(HTML email — view the HTML version.)'}`,
    ...(email.html ? { html: `<pre>${escapeHtml(details)}</pre><hr>${email.html}` } : {}),
    ...(attachments.length ? { attachments } : {}),
    headers: { 'X-SureMandarin-Forwarded': emailId, 'Auto-Submitted': 'auto-generated' },
  };
}

export async function forwardReceivedEmail(event: any, { client, config, strapi }: Dependencies) {
  // No BCC, no outgoing copies, no delivery/open/bounce-triggered forwarding.
  if (event?.type !== 'email.received') return { ignored: true };
  const emailId = event.data?.email_id;
  if (typeof emailId !== 'string' || !UUID.test(emailId)) throw new Error('Invalid inbound ID');
  const recipients = Array.isArray(event.data?.to) ? event.data.to : [];
  if (!recipients.some((address: unknown) => config.domains.includes(mailbox(address).split('@')[1]))) {
    return { ignored: true };
  }

  const sender = mailbox(event.data?.from);
  // Protect against a personal inbox redirecting a forwarded message back to us.
  if (sender === config.fromAddress) return { ignored: true };

  const externalEventId = `resend:received:${emailId}`;
  const repository = strapi.db.query(LOG_UID);
  let record = await repository.findOne({ where: { externalEventId } });
  if (!record) {
    try {
      record = await repository.create({ data: {
        provider: 'resend', externalEventId, eventType: 'email.received',
        receivedAt: new Date().toISOString(), signatureValid: true,
        processed: false, processingAttempts: 0,
        // Persist routing on first delivery so retries cannot change recipients.
        payload: { emailId, to: config.to, from: config.from },
      } });
    } catch (error) {
      // A concurrent delivery may have created the unique log entry first.
      record = await repository.findOne({ where: { externalEventId } });
      if (!record) throw error;
    }
  }
  if (record.processed) return { received: true, duplicate: true };

  // Resend deduplicates sends for 24h. After that, require manual review instead
  // of risking another delivery after a crash between sending and saving success.
  if (record.processingAttempts > 0 && Date.now() - Date.parse(record.receivedAt) > 23 * 60 * 60 * 1000) {
    await repository.update({ where: { id: record.id }, data: {
      errorMessage: 'Manual review required: delivery uncertain beyond idempotency window.',
    } });
    throw new Error('Manual review required');
  }

  const routing = record.payload;
  if (!routing || !mailbox(routing.to) || !mailbox(routing.from)) throw new Error('Invalid saved routing');
  await repository.update({ where: { id: record.id }, data: {
    processingAttempts: (record.processingAttempts || 0) + 1,
    errorMessage: null,
  } });
  const idempotencyKey = `receiving-${createHash('sha256').update(emailId).digest('hex')}`;
  try {
    const message = await prepareForward(client, emailId, { ...config, ...routing });
    if (!message) {
      await repository.update({ where: { id: record.id }, data: {
        processed: true, payload: { ...routing, skipped: 'forward-loop' },
      } });
      return { received: true, ignored: true };
    }
    const { data, error } = await client.emails.send(message, { idempotencyKey });
    if (error || !data?.id) throw new Error('Provider did not confirm forwarding');
    await repository.update({ where: { id: record.id }, data: {
      processed: true, errorMessage: null,
      payload: { ...routing, forwardedEmailId: data.id },
    } });
    return { received: true };
  } catch (error) {
    await repository.update({ where: { id: record.id }, data: {
      errorMessage: 'Forwarding incomplete. Check Resend delivery and API permissions; retry with the same event.',
    } });
    throw error;
  }
}
