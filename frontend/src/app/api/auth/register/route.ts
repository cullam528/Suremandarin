import { NextResponse } from "next/server";
import { setAuthCookie, STRAPI_URL } from "@/lib/auth";
import { allowRequest, verifyPuzzleProof } from "@/lib/puzzle-captcha";

export async function POST(request: Request) {
  try {
    if (!allowRequest(request, "register", 6, 15 * 60_000)) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 },
      );
    }
    const { locale, fullName, email, password, marketingConsent, privacyConsent, sourceChannel, referredByCode, referralCode, captcha } =
      await request.json();
    if (!verifyPuzzleProof(captcha)) {
      return NextResponse.json(
        { error: "Please complete the security verification.", code: "CAPTCHA_INVALID" },
        { status: 400 },
      );
    }
    if (!fullName || !email || !password || privacyConsent !== true)
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 },
      );
    if (String(password).length < 8)
      return NextResponse.json(
        { error: "Password must contain at least 8 characters." },
        { status: 400 },
      );
    const allowedSources = new Set(["website", "whatsapp", "facebook", "email", "miniprogram", "ios", "android", "other"]);
    const registrationSource = allowedSources.has(String(sourceChannel))
      ? String(sourceChannel)
      : "website";
    // Accept the former website field for clients open during deployment. Only
    // the canonical registration field may reach Strapi; referralCode is owned
    // by Strapi and identifies the new member's own future invitations.
    const invitation = referredByCode ?? referralCode;
    const invitationCode = typeof invitation === "string" ? invitation.trim() : "";
    const response = await fetch(`${STRAPI_URL}/api/auth/local/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        username: String(email).trim().toLowerCase(),
        email: String(email).trim().toLowerCase(),
        password,
        fullName: String(fullName).trim(),
        displayName: String(fullName).trim(),
        registrationSource,
        registrationPlatform: "web",
        preferredLanguage: locale === "zh" ? "zh-CN" : "en",
        marketingConsent: Boolean(marketingConsent),
        privacyPolicyVersion: "2026-08",
        privacyConsentAt: new Date().toISOString(),
        ...(invitationCode && invitationCode.length <= 80 ? { referredByCode: invitationCode } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(40_000),
    });
    const result = await response.json();
    if (!response.ok)
      return NextResponse.json(
        { error: result?.error?.message ?? "Registration was not completed." },
        { status: response.status },
      );
    if (!result?.jwt && result?.user?.id) {
      return NextResponse.json({ confirmationRequired: true }, { status: 202 });
    }
    if (!result?.jwt) return NextResponse.json({ error: "Registration was not completed." }, { status: 502 });
    await setAuthCookie(result.jwt);
    return NextResponse.json({ user: result.user });
  } catch {
    return NextResponse.json(
      { error: "Unable to register. Please try again." },
      { status: 500 },
    );
  }
}
