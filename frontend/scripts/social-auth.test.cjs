/* eslint-disable @typescript-eslint/no-require-imports -- Isolated OAuth tests with synthetic credentials and no network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { NextResponse } = require('next/server');

function load(relativePath, imports, globals = {}) {
  const filename = path.join(__dirname, '../src', relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, URL, URLSearchParams, Buffer,
    process: { env: { NODE_ENV: 'production' } },
    require(name) {
      if (Object.hasOwn(imports, name)) return imports[name];
      if (name === '@/lib/oauth-context') return load('lib/oauth-context.ts', {});
      if (name === 'node:crypto') return require('node:crypto');
      if (name === 'next/headers') return { cookies: async () => ({ getAll: () => [], get: () => undefined }) };
      throw new Error(`Unexpected dependency: ${name}`);
    },
    ...globals,
  }, { filename });
  return exports;
}

const origin = 'https://website.example.test';
const backend = 'https://cms.example.test';
const params = (provider) => ({ params: Promise.resolve({ provider }) });
const context = { locale: 'zh', mode: 'register', ref: 'TEST123', refName: 'Test Inviter', source: 'website' };
const attempt = 'a'.repeat(48);
const contextCookie = `suremandarin_oauth_${attempt}`;

for (const provider of ['google', 'linkedin', 'twitter']) {
  test(`${provider} starts OAuth at the backend and retains bilingual registration context`, async () => {
    const { GET } = load('app/api/auth/oauth/[provider]/route.ts', {
      'next/server': { NextResponse }, '@/lib/auth': { STRAPI_URL: backend },
    });
    const response = await GET(new Request(`${origin}/api/auth/oauth/${provider}?${new URLSearchParams(context)}`), params(provider));
    const redirect = new URL(response.headers.get('location'));
    assert.equal(redirect.origin + redirect.pathname, `${backend}/api/connect/${provider}`);
    const callback = new URL(redirect.searchParams.get('callback'));
    assert.equal(callback.origin + callback.pathname, `${origin}/api/auth/oauth/callback/${provider}`);
    assert.match(callback.searchParams.get('oauthAttempt'), /^[a-f0-9]{48}$/);
    const cookie = response.cookies.get(`suremandarin_oauth_${callback.searchParams.get('oauthAttempt')}`);
    const decoded = JSON.parse(Buffer.from(cookie.value, 'base64url').toString());
    assert.deepEqual(decoded, { ...context, provider, expiresAt: decoded.expiresAt });
    assert.ok(decoded.expiresAt > Date.now());
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.secure, true);
    assert.equal(cookie.sameSite, 'lax');
  });
}

test('retired Facebook and unsupported providers cannot start website OAuth', async () => {
  const { GET } = load('app/api/auth/oauth/[provider]/route.ts', {
    'next/server': { NextResponse }, '@/lib/auth': { STRAPI_URL: backend },
  });
  for (const provider of ['facebook', 'apple', 'unknown']) {
    const response = await GET(new Request(`${origin}/api/auth/oauth/${provider}`), params(provider));
    assert.equal(response.status, 404);
    assert.equal(response.cookies.get(contextCookie), undefined);
  }
});

function callbackHarness({ provider = 'linkedin', savedContext = context, result = { jwt: 'synthetic-session' }, ok = true, failure, invalidJson = false } = {}) {
  const sessions = [], requests = [], deleted = [];
  const { GET } = load('app/api/auth/oauth/callback/[provider]/route.ts', {
    'next/server': { NextResponse },
    'next/headers': { cookies: async () => ({
      get: () => ({ value: Buffer.from(JSON.stringify({ provider, expiresAt: Date.now() + 600_000, ...savedContext })).toString('base64url') }),
      delete: (name) => deleted.push(name),
    }) },
    '@/lib/auth': { STRAPI_URL: backend, setAuthCookie: async (token) => sessions.push(token) },
  }, {
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (failure) throw new Error('Synthetic connection failure');
      return { ok, json: async () => { if (invalidJson) throw new SyntaxError('Synthetic invalid JSON'); return result; } };
    },
  });
  return { GET, sessions, requests, deleted };
}

for (const provider of ['google', 'linkedin', 'twitter']) {
  test(`${provider} completes its callback through Strapi and keeps the requested language`, async () => {
    const harness = callbackHarness({ provider });
    const response = await harness.GET(new Request(`${origin}/api/auth/oauth/callback/${provider}?oauthAttempt=${attempt}&access_token=synthetic-access`), params(provider));
    const upstream = new URL(harness.requests[0].url);
    assert.equal(upstream.origin + upstream.pathname, `${backend}/api/auth/${provider}/callback`);
    assert.equal(upstream.searchParams.get('access_token'), 'synthetic-access');
    assert.equal(upstream.searchParams.get('referredByCode'), context.ref);
    assert.equal(upstream.searchParams.get('mode'), 'register');
    assert.equal(harness.requests[0].options.cache, 'no-store');
    assert.deepEqual(harness.sessions, ['synthetic-session']);
    assert.deepEqual(harness.deleted, [contextCookie]);
    assert.equal(response.headers.get('location'), `${origin}/zh/account/profile`);
  });
}

for (const [name, options, query, reason, requestCount] of [
  ['cancelled authorization', {}, 'error=access_denied', 'cancelled', 0],
  ['missing email', { ok: false, result: { error: { message: 'LinkedIn did not return an email address.' } } }, '', 'missing_email', 1],
  ['existing account', { ok: false, result: { error: { message: 'Email is already taken.' } } }, '', 'account_exists', 1],
  ['invalid upstream JSON', { invalidJson: true }, '', 'failed', 1],
  ['missing session', { result: {} }, '', 'failed', 1],
  ['network failure', { failure: true }, '', 'failed', 1],
]) {
  test(`LinkedIn ${name} returns safely to registration without creating a session`, async () => {
    const harness = callbackHarness(options);
    const response = await harness.GET(new Request(`${origin}/api/auth/oauth/callback/linkedin?oauthAttempt=${attempt}&${query}`), params('linkedin'));
    const location = new URL(response.headers.get('location'));
    assert.equal(location.pathname, '/zh/register');
    assert.equal(location.searchParams.get('oauth'), reason);
    assert.equal(location.searchParams.get('ref'), context.ref);
    assert.equal(location.searchParams.get('refName'), context.refName);
    assert.deepEqual(harness.sessions, []);
    assert.equal(harness.requests.length, requestCount);
  });
}

test('retired Facebook callbacks cannot create a website session', async () => {
  const harness = callbackHarness();
  const response = await harness.GET(new Request(`${origin}/api/auth/oauth/callback/facebook?oauthAttempt=${attempt}&access_token=synthetic-access`), params('facebook'));
  assert.equal(new URL(response.headers.get('location')).searchParams.get('oauth'), 'unsupported');
  assert.equal(harness.requests.length, 0);
  assert.equal(harness.sessions.length, 0);
});

for (const locale of ['en', 'zh']) for (const mode of ['login', 'register']) {
  test(`${locale} ${mode} renders Google, LinkedIn and X (not Facebook)`, () => {
    const { AuthForm } = load('components/auth/AuthForm.tsx', {
      'react': React,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'next/image': require('next/image'),
      'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) },
      'next/navigation': { useRouter: () => ({}) },
      'lucide-react': require('lucide-react'),
      '@/lib/auth-request': {},
      './PuzzleCaptcha': { PuzzleCaptcha: () => null },
    });
    const html = renderToStaticMarkup(React.createElement(AuthForm, { locale, mode }));
    for (const provider of ['google', 'linkedin', 'twitter']) {
      assert.ok(html.includes(`/api/auth/oauth/${provider}?locale=${locale}&amp;mode=${mode}`));
    }
    assert.match(html, />LinkedIn<\/a>/);
    assert.doesNotMatch(html, /facebook/i);
  });
}

test('daily challenge sign-in returns only to a local daily page, including after cancellation', async () => {
  const { GET } = load('app/api/auth/oauth/[provider]/route.ts', {
    'next/server': { NextResponse }, '@/lib/auth': { STRAPI_URL: backend },
  });
  const start = await GET(new Request(origin + '/api/auth/oauth/google?locale=zh&daily=1'), params('google'));
  const url = new URL(start.headers.get('location')).searchParams.get('callback');
  const cookie = start.cookies.get('suremandarin_oauth_' + new URL(url).searchParams.get('oauthAttempt'));
  const savedContext = JSON.parse(Buffer.from(cookie.value, 'base64url').toString());
  const harness = callbackHarness({ savedContext });
  const success = await harness.GET(new Request(url + '&access_token=test'), params('google'));
  assert.equal(success.headers.get('location'), origin + '/zh/daily');
  const retry = await harness.GET(new Request(url + '&error=access_denied'), params('google'));
  assert.equal(new URL(retry.headers.get('location')).searchParams.get('redirect'), '/zh/daily');
  const bad = callbackHarness({ savedContext: { ...savedContext, daily: 'https://example.org' } });
  const fallback = await bad.GET(new Request(url + '&access_token=test'), params('google'));
  assert.equal(fallback.headers.get('location'), origin + '/zh/account/profile');
});
