import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type PuzzleProof = {
  token?: unknown;
  position?: unknown;
  elapsedMs?: unknown;
  moves?: unknown;
  trap?: unknown;
};

type ChallengePayload = {
  nonce: string;
  target: number;
  issuedAt: number;
  expiresAt: number;
};

const challengeTtlMs = 5 * 60 * 1000;
const minimumElapsedMs = 650;

function isChallengePayload(value: unknown): value is ChallengePayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payload = value as Partial<ChallengePayload>;
  return typeof payload.nonce === "string"
    && /^[A-Za-z0-9_-]{22}$/.test(payload.nonce)
    && typeof payload.target === "number"
    && Number.isInteger(payload.target)
    && payload.target >= 0
    && payload.target <= 100
    && typeof payload.issuedAt === "number"
    && Number.isSafeInteger(payload.issuedAt)
    && payload.issuedAt >= 0
    && typeof payload.expiresAt === "number"
    && Number.isSafeInteger(payload.expiresAt)
    && payload.expiresAt > payload.issuedAt
    && payload.expiresAt - payload.issuedAt <= challengeTtlMs;
}

type RateEntry = { count: number; resetAt: number };
type SecurityState = {
  consumed: Map<string, number>;
  rates: Map<string, RateEntry>;
};

const globalSecurity = globalThis as typeof globalThis & {
  __sureMandarinSecurity?: SecurityState;
  __sureMandarinPreviewKey?: Buffer;
};

const state = globalSecurity.__sureMandarinSecurity ?? {
  consumed: new Map<string, number>(),
  rates: new Map<string, RateEntry>(),
};
globalSecurity.__sureMandarinSecurity = state;

const challengeImages = [
  "/images/captcha/jiangnan-v3.webp",
  "/images/captcha/great-wall-v3.webp",
];

// A single-process preview can use an ephemeral key. Replicas need a shared
// CAPTCHA_SECRET; never ship a reusable signing key or reuse a JWT credential.
const signingKey = process.env.CAPTCHA_SECRET?.trim() ||
  (globalSecurity.__sureMandarinPreviewKey ??= randomBytes(32));

function sign(payload: string) {
  return createHmac("sha256", signingKey).update(payload).digest("base64url");
}

function cleanSecurityState(now = Date.now()) {
  for (const [key, expiresAt] of state.consumed) {
    if (expiresAt <= now) state.consumed.delete(key);
  }
  for (const [key, entry] of state.rates) {
    if (entry.resetAt <= now) state.rates.delete(key);
  }
}

export function createPuzzleChallenge(previousImage?: string | null) {
  const now = Date.now();
  cleanSecurityState(now);
  const images = challengeImages.filter((image) => image !== previousImage);
  const payload: ChallengePayload = {
    nonce: randomBytes(16).toString("base64url"),
    target: 24 + Math.floor(Math.random() * 63),
    issuedAt: now,
    expiresAt: now + challengeTtlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return {
    token: `${encoded}.${sign(encoded)}`,
    target: payload.target,
    image: images[Math.floor(Math.random() * images.length)] ?? challengeImages[0],
    expiresIn: challengeTtlMs / 1000,
  };
}

export function verifyPuzzleProof(input: PuzzleProof | null | undefined) {
  const now = Date.now();
  cleanSecurityState(now);
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  if (input.trap != null && (typeof input.trap !== "string" || input.trap.trim())) return false;
  const token = input.token;
  if (typeof token !== "string" || token.length > 1024) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, signature] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return false;
  // Accept only the canonical encoding produced by createPuzzleChallenge.
  if (Buffer.from(encoded, "base64url").toString("base64url") !== encoded) return false;
  const expected = sign(encoded);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) return false;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (
    !isChallengePayload(payload) ||
    payload.expiresAt <= now ||
    now - payload.issuedAt < minimumElapsedMs ||
    state.consumed.has(signature)
  ) return false;

  const { position, elapsedMs, moves } = input;
  const valid =
    typeof position === "number" &&
    Number.isFinite(position) &&
    position >= 0 &&
    position <= 100 &&
    Math.abs(position - payload.target) <= 4 &&
    typeof elapsedMs === "number" &&
    Number.isFinite(elapsedMs) &&
    elapsedMs >= minimumElapsedMs &&
    elapsedMs <= challengeTtlMs &&
    elapsedMs <= now - payload.issuedAt &&
    typeof moves === "number" &&
    Number.isSafeInteger(moves) &&
    moves >= 3;
  if (valid) state.consumed.set(signature, payload.expiresAt);
  return valid;
}

function requestIdentity(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

export function allowRequest(
  request: Request,
  bucket: string,
  limit: number,
  windowMs: number,
) {
  const now = Date.now();
  cleanSecurityState(now);
  const key = `${bucket}:${requestIdentity(request)}`;
  const current = state.rates.get(key);
  if (!current || current.resetAt <= now) {
    state.rates.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}
