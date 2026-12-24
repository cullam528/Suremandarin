/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS Node test harness for isolated TypeScript modules. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

// Run the actual CMS loaders and authored content with an isolated fetch stub.
// No Next server, network access, CMS credentials or database writes are used.
const libDirectory = path.join(__dirname, '../src/lib');
const compiled = new Map();
function source(name) {
  if (!compiled.has(name)) {
    compiled.set(name, ts.transpileModule(fs.readFileSync(path.join(libDirectory, `${name}.ts`), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText);
  }
  return compiled.get(name);
}

function loader({ courses = {}, articles = {}, homes = {}, globals = {}, testimonials = {}, failPath, failLocale, overrideStatus = 200, guardedArticleApi = false } = {}) {
  const modules = new Map();
  const requests = [];
  const requestCaches = [];
  const snapshots = new Map();
  const controls = { failPath, failLocale, overrideStatus };
  const cache = (fn) => {
    const results = new Map();
    requestCaches.push(results);
    return (...args) => {
      const key = JSON.stringify(args);
      if (!results.has(key)) results.set(key, fn(...args));
      return results.get(key);
    };
  };
  // A deterministic snapshot adapter tests the loaders' cache boundaries.
  // Real Next cache semantics are covered separately in public-cache-runtime.
  const unstable_cache = (fn, parts, options) => {
    assert.equal(options.revalidate, 60);
    assert(parts.includes('https://cms.example.test'));
    return async (...args) => {
      const key = JSON.stringify([parts, args]);
      const entry = snapshots.get(key);
      if (entry && !entry.stale) return entry.value;
      try {
        const value = JSON.parse(JSON.stringify(await fn(...args)));
        snapshots.set(key, { value, stale: false });
        return value;
      } catch (error) {
        if (entry) return entry.value;
        throw error;
      }
    };
  };
  const fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://cms.example.test');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.Authorization, undefined);
    requests.push(url);
    const locale = url.searchParams.get('locale') || 'en';
    if (url.pathname === controls.failPath && (!controls.failLocale || controls.failLocale === locale)) throw new Error('Simulated CMS outage');
    let data;
    let meta;
    if (url.pathname === '/api/courses' || url.pathname === '/api/articles') {
      assert.equal(url.searchParams.get('status'), 'published');
      const collection = url.pathname === '/api/courses' ? courses : articles;
      const records = (collection[locale] || []).filter((record) => record.publishedAt !== null
        && (url.pathname !== '/api/articles' || !guardedArticleApi || (record.enabled !== false && (record.accessLevel == null || record.accessLevel === 'public'))));
      const pageSize = Number(url.searchParams.get('pagination[pageSize]') || 100);
      const page = Number(url.searchParams.get('pagination[page]') || 1);
      data = records.slice((page - 1) * pageSize, page * pageSize);
      meta = { pagination: { page, pageSize, pageCount: Math.ceil(records.length / pageSize), total: records.length } };
    } else if (url.pathname === '/api/articles/builtin-overrides') {
      if (controls.overrideStatus !== 200) return { ok: false, status: controls.overrideStatus, json: async () => ({ error: 'Unavailable endpoint' }) };
      const known = new Set(Object.keys(load('editorial-guides').editorialGuides));
      data = [...new Set((articles[locale] || []).filter((record) => known.has(record.slug)).map((record) => record.slug))];
    } else if (url.pathname === '/api/home-page') data = homes[locale] || null;
    else if (url.pathname === '/api/global-setting') data = globals[locale] || null;
    else if (url.pathname === '/api/testimonials') data = testimonials[locale] || [];
    else throw new Error(`Unexpected request: ${url.pathname}`);
    return { ok: true, status: 200, json: async () => ({ data, meta }) };
  };
  function load(name) {
    if (modules.has(name)) return modules.get(name);
    const loadedModule = { exports: {} };
    modules.set(name, loadedModule.exports);
    const sandbox = {
      exports: loadedModule.exports, fetch, AbortSignal, URL,
      process: { env: { STRAPI_URL: 'https://cms.example.test' } },
      console: { error() {}, warn() {}, log() {} },
      require(request) {
        if (request === 'react') return { cache };
        if (request === 'next/cache') return { unstable_cache };
        if (request === 'server-only') return {};
        assert(request.startsWith('@/lib/'), `Unexpected module: ${request}`);
        return load(request.slice('@/lib/'.length));
      },
    };
    vm.runInNewContext(source(name), sandbox, { filename: `${name}.ts` });
    return loadedModule.exports;
  }
  return {
    api: load('strapi'), helpers: load('content-seo'), courseCopy: load('course-content'), requests, controls,
    nextRender({ stale = true } = {}) {
      requestCaches.forEach((results) => results.clear());
      if (stale) snapshots.forEach((entry) => { entry.stale = true; });
    },
  };
}

function course(slug, overrides = {}) {
  return {
    documentId: `course-${slug}`, title: `Course ${slug}`, slug,
    summary: `Teacher-led learning for ${slug}.`, category: 'private', enabled: true,
    publishedAt: '2026-08-01T00:00:00.000Z', ...overrides,
  };
}

function article(slug, overrides = {}) {
  return {
    documentId: `article-${slug}`, title: `Learning guide ${slug}`, slug,
    body: 'A useful Mandarin speaking exercise with practical examples. '.repeat(5),
    category: { slug: 'study-tips', name: 'Study Tips' },
    enabled: true, accessLevel: 'public', publishedAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

test('course-only catalog stays independent of article outages and reuses cached records', async () => {
  const { api, requests } = loader({ courses: { en: [course('private-course')] }, failPath: '/api/articles' });
  const first = await api.getCourseCatalogData('en');
  const second = await api.getCourseCatalogData('en');
  assert.equal(first, second);
  assert.equal(first[0].slug, 'private-course');
  assert.deepEqual(requests.map((url) => url.pathname), ['/api/courses']);
});

test('course detail reads course/global/testimonial data without pulling home or article content', async () => {
  const { api, requests } = loader({ courses: { en: [course('private-course')] }, failPath: '/api/articles' });
  const detail = await api.getCourseDetailData('private-course', 'en');
  assert.equal(detail.course.slug, 'private-course');
  assert.deepEqual(requests.map((url) => url.pathname).sort(), ['/api/courses', '/api/global-setting', '/api/testimonials']);
});

test('home SEO/settings reads only the home endpoint; contact-style course/global reads stay isolated', async () => {
  const settingsFixture = loader({ homes: { en: { pageTitle: 'Editor title' } }, failPath: '/api/articles' });
  assert.equal((await settingsFixture.api.getHomepageSettings('en')).pageTitle, 'Editor title');
  assert.deepEqual(settingsFixture.requests.map((url) => url.pathname), ['/api/home-page']);
  const contactFixture = loader({ failPath: '/api/articles' });
  await Promise.all([contactFixture.api.getCourseCatalogData('en'), contactFixture.api.getGlobalData('en')]);
  assert.deepEqual(contactFixture.requests.map((url) => url.pathname).sort(), ['/api/courses', '/api/global-setting']);
});

test('homepage requests only four category-cover fields instead of the paginated article bodies', async () => {
  const { api, requests } = loader();
  const data = await api.getHomepageData('en');
  assert.equal(data.articles.length, 4);
  const articleRequests = requests.filter((url) => url.pathname === '/api/articles');
  assert.equal(articleRequests.length, 1);
  const params = articleRequests[0].searchParams;
  assert.equal(params.get('pagination[pageSize]'), '4');
  assert.equal(params.get('fields[0]'), 'slug');
  assert.equal(params.get('fields[1]'), 'imageAlt');
  assert.equal(params.get('populate[cover]'), 'true');
  assert.equal(params.has('populate[category]'), false);
  assert.equal(params.has('populate[seo][populate]'), false);
  assert.equal([...params.keys()].filter((key) => key.startsWith('filters[slug][$in]')).length, 4);
});

test('testimonial-only reads do not fabricate reviews or default an unknown verification to true', async () => {
  const empty = loader({ failPath: '/api/articles' });
  assert.equal((await empty.api.getTestimonialsData('en')).length, 0);
  assert.deepEqual(empty.requests.map((url) => url.pathname), ['/api/testimonials']);
  const populated = loader({ testimonials: { en: [{ documentId: 'student-review', studentName: 'Real Student', quote: 'My experience.', rating: 4 }] } });
  const result = await populated.api.getTestimonialsData('en');
  assert.equal(result[0].name, 'Real Student');
  assert.equal(result[0].verified, false);
});

test('empty or entirely disabled catalogs do not resurrect six default courses', async () => {
  for (const courses of [{}, { en: [course('private-course', { enabled: false })], zh: [] }]) {
    const { api } = loader({ courses });
    for (const locale of ['en', 'zh']) {
      assert.equal((await api.getHomepageData(locale)).courses.length, 0);
      assert.equal(await api.getCourseDetailData('private-course', locale), null);
    }
  }
});

test('a published enabled English course activates only its authored Chinese version and matching detail', async () => {
  const english = course('private-course', { seo: { metaTitle: 'English-only SEO title', noIndex: true } });
  const { api } = loader({ courses: { en: [english], zh: [] } });
  const chinese = (await api.getHomepageData('zh')).courses;
  assert.equal(chinese.length, 1);
  assert.equal(chinese[0].slug, 'private-course');
  assert.equal(chinese[0].id, english.documentId);
  assert.match(chinese[0].title, /一对一/);
  assert.match(chinese[0].summary, /[\u3400-\u9fff]/);
  assert.equal(chinese[0].seo.noIndex, true);
  assert.equal(chinese[0].seo.metaTitle, undefined);
  const detail = await api.getCourseDetailData('private-course', 'zh');
  assert.equal(detail.course.title, chinese[0].title);
  assert.equal(detail.course.summary, chinese[0].summary);
  const draft = loader({ courses: { en: [course('private-course', { publishedAt: null })] } });
  assert.equal((await draft.api.getHomepageData('zh')).courses.length, 0);
});

test('an explicitly disabled Chinese course suppresses the authored translation fallback', async () => {
  const { api } = loader({ courses: {
    en: [course('private-course')],
    zh: [course('private-course', { enabled: false, title: '已关闭的中文课程' })],
  } });
  assert.equal((await api.getHomepageData('en')).courses.length, 1);
  assert.equal((await api.getHomepageData('zh')).courses.length, 0);
  assert.equal(await api.getCourseDetailData('private-course', 'zh'), null);
});

test('course seven stays in the catalog and never inherits course one SEO; missing slugs return null', async () => {
  const records = Array.from({ length: 7 }, (_, index) => course(`custom-course-${index + 1}`));
  records[0].seo = { metaTitle: 'First course SEO', noIndex: true };
  const { api } = loader({ courses: { en: records } });
  assert.equal((await api.getHomepageData('en')).courses.length, 7);
  const detail = await api.getCourseDetailData('custom-course-7', 'en');
  assert.equal(detail.course.id, records[6].documentId);
  assert.equal(detail.course.title, records[6].title);
  assert.equal(detail.course.summary, records[6].summary);
  assert.equal(detail.course.seo, undefined);
  assert.equal(await api.getCourseDetailData('does-not-exist', 'en'), null);
  assert.equal((await api.getHomepageData('zh')).courses.length, 0);
});

test('public article readers exclude VIP, registered, disabled and wrong-category records', async () => {
  const { api } = loader({ articles: { en: [
    article('open-post'), article('vip-post', { accessLevel: 'vip' }),
    article('member-post', { accessLevel: 'registered' }), article('disabled-post', { enabled: false }),
    article('study-tips', { category: { slug: 'chinese-culture', name: 'Chinese Culture' } }),
  ] } });
  assert(await api.getKnowledgeArticle('open-post', 'study-tips', 'en'));
  for (const slug of ['vip-post', 'member-post', 'disabled-post', 'study-tips']) {
    assert.equal(await api.getKnowledgeArticle(slug, 'study-tips', 'en'), null);
  }
  assert(await api.getKnowledgeArticle('study-tips', 'chinese-culture', 'en'));
});

test('article pagination retrieves more than 100 records without the former 12-entry cap', async () => {
  const records = Array.from({ length: 105 }, (_, index) => article(`page-test-${index + 1}`));
  const { api, requests } = loader({ articles: { en: records } });
  const results = await api.getKnowledgeArticles('study-tips', 'en');
  assert.equal(results.filter((item) => item.slug.startsWith('page-test-')).length, 105);
  assert.equal((await api.getKnowledgeArticle('page-test-105', 'study-tips', 'en')).id, records[104].documentId);
  const pages = requests.filter((url) => url.pathname === '/api/articles').map((url) => Number(url.searchParams.get('pagination[page]')));
  assert.deepEqual(pages, [1, 2]);
});

test('CMS SEO title, description, image and noIndex map to home, course and article data', async () => {
  const seo = { metaTitle: '  Editor title  ', metaDescription: '  Editor description  ', noIndex: true, shareImage: { url: 'https://assets.example.test/social.webp' } };
  const { api } = loader({
    homes: { en: { pageTitle: 'Homepage', seo } },
    courses: { en: [course('private-course', { seo })] },
    articles: { en: [article('edited-post', { seo })] },
  });
  const home = await api.getHomepageData('en');
  const detail = await api.getCourseDetailData('private-course', 'en');
  const post = await api.getKnowledgeArticle('edited-post', 'study-tips', 'en');
  for (const value of [home.seo, detail.course.seo, post.seo]) {
    assert.equal(value.metaTitle, 'Editor title');
    assert.equal(value.metaDescription, 'Editor description');
    assert.equal(value.shareImage, 'https://assets.example.test/social.webp');
    assert.equal(value.noIndex, true);
  }
  assert.equal(api.isIndexableArticle(post), false);
});

test('translated article URLs match document ID even when slugs differ', async () => {
  const { api } = loader({ articles: {
    en: [article('english-tone-guide', { documentId: 'translated-document' })],
    zh: [article('zhongwen-shengdiao', { documentId: 'translated-document', title: '声调练习' })],
  } });
  const english = await api.getKnowledgeArticle('english-tone-guide', 'study-tips', 'en');
  const paths = await api.getArticleLanguagePaths(english, 'study-tips', 'en');
  assert.equal(paths.length, 2);
  assert.equal(paths.find((item) => item.locale === 'zh').path, '/zh/knowledge/study-tips/zhongwen-shengdiao');
  const chinese = await api.getKnowledgeArticle('zhongwen-shengdiao', 'study-tips', 'zh');
  const reverse = await api.getArticleLanguagePaths(chinese, 'study-tips', 'zh');
  assert.equal(reverse.find((item) => item.locale === 'en').path, '/en/knowledge/study-tips/english-tone-guide');
});

test('curated code-managed guides retain authored content without fabricated publication dates', async () => {
  const { api } = loader();
  for (const locale of ['en', 'zh']) {
    const guides = (await Promise.all(Object.keys(api.knowledgeCategories).map((category) => api.getKnowledgeArticles(category, locale)))).flat();
    const indexable = guides.filter(api.isIndexableArticle);
    assert.equal(indexable.length, 8);
    for (const guide of indexable) {
      assert.equal(guide.publishDate, '');
      assert.equal(guide.updatedAt, undefined);
      assert.match(guide.body, /\n## /);
    }
    assert(guides.filter((guide) => guide.isSample).every((guide) => guide.seo.noIndex === true));
  }
});

test('legacy samples are available on demand, not in public lists or indexing feeds', async () => {
  const { api } = loader();
  for (const locale of ['zh', 'en']) {
    const slug = 'five-minute-vocabulary-review';
    const list = await api.getKnowledgeArticles('study-tips', locale);
    assert(!list.some((item) => item.slug === slug));
    const sample = await api.getKnowledgeArticle(slug, 'study-tips', locale);
    assert(sample.isSample && sample.body && sample.seo.noIndex);
    assert.equal(api.isIndexableArticle(sample), false);
  }
});

test('generated excerpts do not repeat the opening of the body in search snippets', () => {
  const { helpers } = loader();
  for (const opening of ['跟老师练声调', 'Practice Mandarin']) {
    const body = opening + ' 你好。';
    assert.equal(helpers.searchDescription(opening, body), body);
    assert.equal(helpers.searchDescription(opening), opening);
  }
});

test('untemplated courses do not inherit the private lesson template', () => {
  const { courseCopy } = loader();
  for (const locale of ['en', 'zh']) {
    assert.equal(courseCopy.getLocalizedCoursePageContent('new-mandarin-course', locale), null);
    assert(courseCopy.getLocalizedCoursePageContent('private-course', locale).title);
  }
});

test('core CMS transport failures reject, while category cover outages do not break the home', async () => {
  const { api } = loader({ failPath: '/api/articles' });
  await assert.rejects(() => api.getKnowledgeArticles('study-tips', 'en'), /Simulated CMS outage/);
  assert.equal((await api.getHomepageData('en')).articles.length, 4);
  const core = loader({ failPath: '/api/courses' });
  await assert.rejects(() => core.api.getHomepageData('en'), /Simulated CMS outage/);
});

test('global settings and testimonials cannot break a published course or homepage on first read', async () => {
  for (const failPath of ['/api/global-setting', '/api/testimonials']) {
    const { api } = loader({ courses: { en: [course('private-course')] }, failPath });
    const home = await api.getHomepageData('en');
    const detail = await api.getCourseDetailData('private-course', 'en');
    assert.equal(home.courses.length, 1);
    assert.equal(detail.course.slug, 'private-course');
    if (failPath === '/api/testimonials') assert.equal(detail.testimonials.length, 0);
  }
});

test('a successfully cached home and course survive subsequent CMS transport failures', async () => {
  const fixture = loader({ homes: { en: { pageTitle: 'Real editor title', seo: { noIndex: true } } }, courses: { en: [course('private-course')] } });
  await fixture.api.getHomepageData('en');
  for (const failPath of ['/api/home-page', '/api/courses', '/api/global-setting']) {
    fixture.controls.failPath = failPath;
    fixture.nextRender();
    const home = await fixture.api.getHomepageData('en');
    assert.equal(home.pageTitle, 'Real editor title');
    assert.equal(home.seo.noIndex, true);
    assert.equal(home.courses.length, 1);
  }
});

test('successfully withdrawn courses replace old snapshots and stay withdrawn during a later outage', async () => {
  const courses = { en: [course('private-course')] };
  const fixture = loader({ courses });
  assert.equal((await fixture.api.getCourseCatalogData('en')).length, 1);
  courses.en[0].enabled = false;
  fixture.nextRender();
  assert.equal((await fixture.api.getCourseCatalogData('en')).length, 0);
  fixture.controls.failPath = '/api/courses';
  fixture.nextRender();
  assert.equal((await fixture.api.getCourseCatalogData('en')).length, 0);
  assert.equal(await fixture.api.getCourseDetailData('private-course', 'en'), null);
});

test('article data and ownership refresh atomically; confirmed withdrawals never revive code guides', async () => {
  const articles = { en: [article('how-to-practise-tones', { title: 'Real CMS guide' })] };
  const fixture = loader({ articles, guardedArticleApi: true });
  assert.equal((await fixture.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en')).title, 'Real CMS guide');
  articles.en[0].enabled = false;
  fixture.controls.overrideStatus = 503;
  fixture.nextRender();
  // A half-successful refresh must retain the entire last public snapshot,
  // rather than mixing an empty live catalog with missing ownership markers.
  assert.equal((await fixture.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en')).title, 'Real CMS guide');
  fixture.controls.overrideStatus = 200;
  fixture.nextRender();
  assert.equal(await fixture.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), null);
  fixture.controls.failPath = '/api/articles';
  fixture.nextRender();
  assert.equal(await fixture.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), null);
});

test('another locale failing cannot break current article, course or home metadata links', async () => {
  const articleFixture = loader({ articles: { en: [article('real-post')] }, failPath: '/api/articles', failLocale: 'zh' });
  const post = await articleFixture.api.getKnowledgeArticle('real-post', 'study-tips', 'en');
  assert.equal((await articleFixture.api.getArticleLanguagePaths(post, 'study-tips', 'en')).length, 1);
  const courseFixture = loader({ courses: { en: [course('private-course')] }, failPath: '/api/courses', failLocale: 'zh' });
  assert.equal((await courseFixture.api.getCourseLanguagePaths('course-private-course', 'private-course', 'en')).length, 1);
  const homeFixture = loader({ failPath: '/api/home-page', failLocale: 'zh' });
  assert.equal((await homeFixture.api.getHomepageLanguagePaths('en')).length, 1);
});

test('a withdrawn curated CMS guide cannot resurrect through code fallback when the public API hides it', async () => {
  for (const overrides of [{ enabled: false }, { accessLevel: 'vip' }, { publishedAt: null }]) {
    const { api, requests } = loader({
      guardedArticleApi: true,
      articles: { en: [article('how-to-practise-tones', overrides)] },
    });
    assert.equal(await api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), null);
    assert(!(await api.getKnowledgeArticles('study-tips', 'en')).some((item) => item.slug === 'how-to-practise-tones'));
    assert(requests.some((url) => url.pathname === '/api/articles/builtin-overrides'));
  }
});

test('builtin CMS ownership is locale-specific and published CMS content continues to win', async () => {
  const { api } = loader({ guardedArticleApi: true, articles: {
    en: [article('how-to-practise-tones', { title: 'Updated by the editor', body: 'CMS lesson text with a corrected tone exercise.' })],
    zh: [article('how-to-practise-tones', { enabled: false })],
  } });
  const english = await api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en');
  assert.equal(english.title, 'Updated by the editor');
  assert.equal(english.body, 'CMS lesson text with a corrected tone exercise.');
  assert.equal(await api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'zh'), null);
  const chineseOnly = loader({ guardedArticleApi: true, articles: { zh: [article('how-to-practise-tones', { publishedAt: null })] } });
  assert(chineseOnly.api.isIndexableArticle(await chineseOnly.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en')));
});

test('missing or failed ownership endpoints fail closed rather than recreate withdrawn guides', async () => {
  for (const overrideStatus of [404, 503]) {
    const outage = loader({ overrideStatus });
    await assert.rejects(() => outage.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), /Strapi request failed/);
  }
  const cached = loader({ articles: { en: [article('how-to-practise-tones', { enabled: false })] }, guardedArticleApi: true });
  assert.equal(await cached.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), null);
  cached.controls.overrideStatus = 404;
  cached.nextRender();
  assert.equal(await cached.api.getKnowledgeArticle('how-to-practise-tones', 'study-tips', 'en'), null);
});

test('published course lookup and metadata include records beyond the first 100', async () => {
  const records = Array.from({ length: 103 }, (_, index) => course('course-' + index));
  const { api, requests } = loader({ courses: { en: records } });
  assert.equal((await api.getCourseCatalogData('en')).length, 103);
  assert.equal((await api.getCourseDetailData('course-102', 'en')).course.slug, 'course-102');
  assert.deepEqual(requests.filter((url) => url.pathname === '/api/courses').map((url) => url.searchParams.get('pagination[page]')), ['1', '2']);
});
