import { cookies } from "next/headers";

export const AUTH_COOKIE = "suremandarin_session";
const configuredStrapiUrl = process.env.NEXT_PUBLIC_STRAPI_URL ?? process.env.STRAPI_URL;
export const STRAPI_URL = (
  configuredStrapiUrl && !/localhost|127\.0\.0\.1/i.test(configuredStrapiUrl)
    ? configuredStrapiUrl
    : "https://api.suremandarin.com"
).replace(/\/$/, "");

export async function setAuthCookie(jwt: string) {
  if (typeof jwt !== "string" || !jwt.trim()) throw new Error("Missing login session");
  const store = await cookies();
  store.set(AUTH_COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearAuthCookie() {
  const store = await cookies();
  store.delete(AUTH_COOKIE);
}
export async function getAuthToken() {
  return (await cookies()).get(AUTH_COOKIE)?.value;
}

export async function getCurrentUser() {
  const token = await getAuthToken();
  if (!token) return null;
  const response = await fetch(`${STRAPI_URL}/api/users/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Member service unavailable");
  const user = await response.json();
  if (!user?.id) throw new Error("Invalid member response");
  return user;
}
