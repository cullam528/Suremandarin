/* eslint-disable @typescript-eslint/no-require-imports -- Isolated server route with synthetic cookies. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(file, dependencies, fetch) {
  const source = readFileSync(path.join(__dirname, "../src", file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("exports", "require", "fetch", outputText)(exports, (id) => dependencies[id], fetch);
  return exports;
}

for (const [name, token, status, expected] of [
  ["anonymous browser", false, null, 200],
  ["active member", true, 200, 200],
  ["expired session", true, 401, 200],
  ["CMS outage", true, 502, 503],
  ["timeout", true, null, 503],
]) {
  test("read-only session: " + name, async () => {
    let calls = 0, deletions = 0;
    const auth = load("lib/auth.ts", {
      "next/headers": { cookies: async () => ({
        get: () => token ? { value: "synthetic" } : undefined,
        delete: () => { deletions++; },
      }) },
    }, async (_, options) => {
      calls++;
      assert.equal(options.cache, "no-store");
      if (!status) throw new Error("offline");
      return Response.json({ id: 1 }, { status });
    });
    const { GET } = load("app/api/auth/session/route.ts", {
      "@/lib/auth": auth, "next/server": { NextResponse: Response },
    });
    const result = await GET();
    assert.equal(result.status, expected);
    assert.equal(calls, Number(token));
    assert.equal(deletions, 0);
    assert.match(result.headers.get("cache-control"), /no-store/);
    const body = await result.json();
    if (expected === 503) assert.ok(body.error && !("user" in body));
    else assert.deepEqual(body.user, status === 200 ? { id: 1 } : null);
  });
}
