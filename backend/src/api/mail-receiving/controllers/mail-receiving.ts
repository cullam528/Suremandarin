import { Resend } from 'resend';
import { forwardReceivedEmail, receivingConfig } from '../services/receiving';

export default {
  async receive(ctx: any) {
    ctx.set('Cache-Control', 'no-store');
    const config = receivingConfig(process.env);
    if (!config) {
      ctx.status = 503;
      ctx.body = { error: 'Receiving forwarding is not configured.' };
      return;
    }

    const raw = ctx.request.rawBody ?? ctx.request.body?.[Symbol.for('unparsedBody')];
    if (!(typeof raw === 'string' || Buffer.isBuffer(raw))) {
      ctx.status = 400;
      ctx.body = { error: 'Raw signed payload required.' };
      return;
    }

    const client = new Resend(config.apiKey);
    let event;
    try {
      event = client.webhooks.verify({
        payload: Buffer.isBuffer(raw) ? raw.toString('utf8') : raw,
        headers: {
          id: ctx.get('svix-id'),
          timestamp: ctx.get('svix-timestamp'),
          signature: ctx.get('svix-signature'),
        },
        webhookSecret: config.secret,
      });
    } catch {
      ctx.status = 401;
      ctx.body = { error: 'Invalid webhook signature.' };
      return;
    }

    try {
      ctx.body = await forwardReceivedEmail(event, { client, config, strapi });
    } catch {
      // Never expose email contents, recipient addresses, or provider credentials.
      strapi.log.warn('[receiving] Forwarding incomplete; inspect Webhook logs and Resend deliveries.');
      ctx.status = 503;
      ctx.body = { error: 'Forwarding incomplete. Retry required.' };
    }
  },
};
