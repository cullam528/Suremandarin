const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const ts = require('typescript');
const { Resend } = require('resend');
// pnpm keeps Strapi's Koa dependencies under @strapi/core rather than hoisting.
let koaRequire = require;
try { require.resolve('koa'); require.resolve('koa-body'); } catch {
  const strapiRequire = createRequire(require.resolve('@strapi/strapi'));
  koaRequire = createRequire(strapiRequire.resolve('@strapi/core'));
}
const Koa = koaRequire('koa');
const { koaBody } = koaRequire('koa-body');

const root = path.resolve(__dirname, '..');
const emailId = 'c21cf9d9-aa13-4210-9d35-c7574daf20e3';
const secret = `whsec_${Buffer.from('synthetic-webhook-key-only-for-tests').toString('base64')}`;
const env = {
  RESEND_RECEIVING_FORWARD_ENABLED: 'true', RESEND_API_KEY: 're_synthetic',
  RESEND_RECEIVING_WEBHOOK_SECRET: secret,
};
const received = (changes = {}) => ({
  type: 'email.received', data: { email_id: emailId, from: 'Learner <student@example.org>', to: ['jessica.li@suremandarin.com'] }, ...changes,
});
const clone = (value) => JSON.parse(JSON.stringify(value));

function harness(options = {}) {
  const records = [], sends = [], gets = [], warnings = [];
  const repository = {
    async findOne({ where }) { return records.find((record) => record.externalEventId === where.externalEventId); },
    async create({ data }) {
      if (records.some((record) => record.externalEventId === data.externalEventId)) throw new Error('unique');
      const record = { id: records.length + 1, ...clone(data) }; records.push(record); return clone(record);
    },
    async update({ where, data }) {
      if (options.failSuccessSave && data.processed) { options.failSuccessSave = false; throw new Error('database unavailable'); }
      const record = records.find((item) => item.id === where.id); Object.assign(record, clone(data)); return clone(record);
    },
  };
  const strapi = { db: { query(uid) { assert.equal(uid, 'api::webhook-event.webhook-event'); return repository; } }, log: { warn(message) { warnings.push(message); } } };
  const email = {
    id: emailId, from: 'Learner <student@example.org>', to: ['jessica.li@suremandarin.com'], subject: 'Chinese lesson',
    reply_to: null, text: 'I want to learn Chinese.', html: '<p>I want to learn Chinese.</p>', attachments: [], headers: {}, ...options.email,
  };
  const client = {
    webhooks: new Resend('re_synthetic').webhooks,
    emails: {
      receiving: {
        async get(id, config) { gets.push({ id, config }); return options.getError ? { error: { message: 'private data' } } : { data: email }; },
        attachments: { async get({ id }) { return options.attachmentError ? { error: {} } : { data: { download_url: `https://storage.example.test/${id}` } }; } },
      },
      async send(message, request) {
        sends.push({ message: clone(message), request });
        return options.sendError ? { error: { name: 'rate_limit_exceeded', message: 'private data' } } : { data: { id: 'forwarded-id' } };
      },
    },
  };
  const cache = new Map();
  function load(file) {
    file = path.resolve(root, file);
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText, {
      module, exports: module.exports, Buffer, URL, Date, AbortSignal, strapi, process: { env: options.env ?? env },
      fetch: options.fetch ?? (async () => new Response('attachment bytes')),
      require(id) {
        if (id === 'node:crypto') return crypto;
        if (id === 'resend') return { Resend: class { constructor() { return client; } } };
        if (id.startsWith('.')) return load(path.resolve(path.dirname(file), `${id}.ts`));
        throw new Error(`Unexpected module ${id}`);
      },
    }, { filename: file });
    cache.set(file, module.exports); return module.exports;
  }
  const service = load('src/api/mail-receiving/services/receiving.ts');
  return {
    options, client, records, sends, gets, warnings, email, service,
    controller: load('src/api/mail-receiving/controllers/mail-receiving.ts').default,
    forward: (event = received()) => service.forwardReceivedEmail(event, { client, config: service.receivingConfig(env), strapi }),
  };
}

test('disabled, missing secret and inbound-domain destinations fail closed', () => {
  const { service } = harness();
  for (const changes of [
    { RESEND_RECEIVING_FORWARD_ENABLED: 'false' }, { RESEND_RECEIVING_WEBHOOK_SECRET: '' },
    { RESEND_API_KEY: '' }, { RESEND_RECEIVING_FORWARD_TO: 'loop@suremandarin.com' },
    { RESEND_RECEIVING_FORWARD_TO: 'first@163.com,second@gmail.com' },
    { RESEND_RECEIVING_FORWARD_FROM: 'invalid\r\nBcc: attacker@example.org' },
  ]) assert.equal(service.receivingConfig({ ...env, ...changes }), null);
  assert.equal(service.receivingConfig(env).to, 'qingniaobird@163.com');
});

test('only email.received is processed; outgoing events never create copies', async () => {
  const h = harness();
  for (const type of ['email.sent', 'email.delivered', 'email.opened', 'email.bounced', 'email.failed']) {
    assert.equal((await h.forward(received({ type }))).ignored, true);
  }
  assert.equal(h.records.length, 0); assert.equal(h.sends.length, 0); assert.equal(h.gets.length, 0);
});

test('only the configured receiving domain is forwarded and IDs are validated', async () => {
  const h = harness();
  assert.equal((await h.forward(received({ data: { email_id: emailId, to: ['person@other.example'] } }))).ignored, true);
  await assert.rejects(h.forward(received({ data: { email_id: '../../emails' } })));
  assert.equal(h.sends.length, 0);
});

test('incoming text/html retains sender, original recipients and Reply-To without CC/BCC', async () => {
  const h = harness(); await h.forward();
  const { message, request } = h.sends[0];
  assert.equal(message.to, 'qingniaobird@163.com');
  assert.equal(message.from, 'SureMandarin <hello@suremandarin.com>');
  assert.deepEqual(message.replyTo, ['student@example.org']);
  assert.match(message.text, /student@example.org/); assert.match(message.html, /I want to learn Chinese/);
  assert.equal(message.cc, undefined); assert.equal(message.bcc, undefined);
  assert.equal(message.headers['X-SureMandarin-Forwarded'], emailId);
  assert.match(request.idempotencyKey, /^receiving-[a-f0-9]{64}$/);
  assert.equal(h.records[0].processed, true);
  assert.ok(!JSON.stringify(h.records).includes('I want to learn Chinese'));
});

test('explicit Reply-To is preserved and injected metadata is HTML escaped', async () => {
  const h = harness({ email: { reply_to: ['reply@example.org'], from: '<script>alert(1)</script>', subject: 'Question\r\nBcc: bad' } });
  await h.forward(); const message = h.sends[0].message;
  assert.deepEqual(message.replyTo, ['reply@example.org']);
  assert.match(message.html, /&lt;script&gt;/); assert.doesNotMatch(message.subject, /[\r\n]/);
});

test('attachments and inline-image IDs survive forwarding', async () => {
  const h = harness({ email: { attachments: [{ id: 'a', filename: 'lesson.png', size: 16, content_type: 'image/png', content_id: '<lesson>' }] } });
  await h.forward(); const attachment = h.sends[0].message.attachments[0];
  assert.equal(attachment.contentId, 'lesson'); assert.equal(attachment.filename, 'lesson.png');
  assert.equal(Buffer.from(attachment.content, 'base64').toString(), 'attachment bytes');
  assert.equal(h.gets[0].config.html_format, 'cid');
});

test('attachment failure or oversize does not silently forward an incomplete message', async () => {
  for (const options of [
    { attachmentError: true }, { fetch: async () => new Response('failure', { status: 500 }) },
    { email: { attachments: [{ id: 'a', size: 30 * 1024 * 1024 }] } },
  ]) {
    const h = harness({ email: { attachments: [{ id: 'a', size: 1 }] }, ...options });
    await assert.rejects(h.forward()); assert.equal(h.sends.length, 0); assert.equal(h.records[0].processed, false);
  }
});

test('provider errors are retriable, do not claim success and reuse a stable idempotency key', async () => {
  const h = harness({ sendError: true }); await assert.rejects(h.forward());
  assert.equal(h.records[0].processed, false); assert.doesNotMatch(h.records[0].errorMessage, /private data/);
  h.options.sendError = false; await h.forward();
  assert.equal(h.sends[0].request.idempotencyKey, h.sends[1].request.idempotencyKey);
  assert.equal(h.records[0].processed, true);
});

test('a replay after success does not read or send again, even after a day', async () => {
  const h = harness(); await h.forward(); h.records[0].receivedAt = '2020-01-01T00:00:00Z';
  assert.equal((await h.forward()).duplicate, true); assert.equal(h.sends.length, 1); assert.equal(h.gets.length, 1);
});

test('concurrent events share one persistent row and one provider deduplication key', async () => {
  const h = harness(); await Promise.all([h.forward(), h.forward()]);
  assert.equal(h.records.length, 1); assert.equal(new Set(h.sends.map((send) => send.request.idempotencyKey)).size, 1);
});

test('ambiguous delivery outside provider deduplication window needs manual review', async () => {
  const h = harness({ failSuccessSave: true }); await assert.rejects(h.forward());
  h.records[0].receivedAt = '2020-01-01T00:00:00Z';
  await assert.rejects(h.forward(), /Manual review/); assert.equal(h.sends.length, 1);
});

test('forwarded messages cannot loop back through receiving', async () => {
  const h = harness({ email: { headers: { 'X-SureMandarin-Forwarded': 'previous' } } });
  assert.equal((await h.forward()).ignored, true); assert.equal(h.sends.length, 0);
  const own = harness();
  assert.equal((await own.forward(received({ data: { ...received().data, from: 'hello@suremandarin.com' } }))).ignored, true);
  assert.equal(own.sends.length, 0);
});

function signed(payload, timestamp = Math.floor(Date.now() / 1000)) {
  const id = 'msg_synthetic';
  const signature = crypto.createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
    .update(`${id}.${timestamp}.${payload}`).digest('base64');
  return { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': String(timestamp), 'svix-signature': `v1,${signature}` };
}

test('real HTTP body parsing + real SDK signature verification reject forged/stale payloads', async (t) => {
  const h = harness(), app = new Koa(); app.use(koaBody({ includeUnparsed: true }));
  app.use((ctx) => h.controller.receive(ctx));
  const server = app.listen(0, '127.0.0.1'); t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`, body = JSON.stringify(received(), null, 2);
  const forged = await fetch(url, { method: 'POST', headers: signed(body), body: body.replace('student', 'attacker') });
  assert.equal(forged.status, 401); assert.equal(h.sends.length, 0);
  const stale = await fetch(url, { method: 'POST', headers: signed(body, 1), body }); assert.equal(stale.status, 401);
  const valid = await fetch(url, { method: 'POST', headers: signed(body), body });
  assert.equal(valid.status, 200); assert.equal(valid.headers.get('cache-control'), 'no-store');
  assert.equal(h.sends.length, 1);
});

test('missing raw bytes fails closed; disabled endpoint does not acknowledge delivery', async () => {
  const ctx = () => ({ set() {}, get() { return ''; }, request: { body: received() } });
  const a = ctx(); await harness().controller.receive(a); assert.equal(a.status, 400);
  const b = ctx(); await harness({ env: {} }).controller.receive(b); assert.equal(b.status, 503);
});

test('raw body retention and public signed route are configured in real source', () => {
  assert.match(fs.readFileSync(path.join(root, 'config/middlewares.ts'), 'utf8'), /includeUnparsed: true/);
  const route = fs.readFileSync(path.join(root, 'src/api/mail-receiving/routes/mail-receiving.ts'), 'utf8');
  assert.match(route, /resend-receiving/); assert.match(route, /auth: false/);
});
