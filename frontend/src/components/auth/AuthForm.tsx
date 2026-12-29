"use client";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  Gift,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { sendAuthRequest } from "@/lib/auth-request";
import { PuzzleCaptcha, type CaptchaProof } from "./PuzzleCaptcha";

export function AuthForm({
  mode,
  locale = "en",
}: {
  mode: "login" | "register";
  locale?: Locale;
}) {
  const register = mode === "register";
  const zh = locale === "zh";
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [inviterName, setInviterName] = useState("");
  const [sourceChannel, setSourceChannel] = useState("website");
  const [returnToDaily, setReturnToDaily] = useState(false);
  const [captchaProof, setCaptchaProof] = useState<CaptchaProof | null>(null);
  const [captchaVersion, setCaptchaVersion] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("oauth");
    const referralCodeFromUrl = register ? params.get("ref")?.trim() ?? "" : "";
    const inviterNameFromUrl = register ? params.get("refName")?.trim() ?? "" : "";
    const sourceChannelFromUrl = register ? params.get("source")?.trim() || "website" : "website";
    const timer = window.setTimeout(() => {
      setReturnToDaily(params.get("redirect") === `/${locale}/daily`);
      if (register) {
        setReferralCode(referralCodeFromUrl);
        setInviterName(inviterNameFromUrl);
        setSourceChannel(sourceChannelFromUrl);
      }
      if (reason) {
        setError(
          reason === "cancelled"
            ? zh
              ? "第三方登录已取消。"
              : "Social sign-in was cancelled."
            : reason === "missing_email"
              ? zh
                ? "该平台没有提供电子邮箱，请先在平台账户中公开或验证邮箱后重试。"
                : "The provider did not share an email address. Verify or allow email access and try again."
              : reason === "account_exists"
                ? zh
                  ? "该邮箱已注册，请先用原有方式登录。为保护账户安全，暂不自动合并账号。"
                  : "This email is already registered. Please use your original sign-in method; accounts are not merged automatically for security."
                : zh
                  ? "第三方登录未能完成，请稍后重试。"
                  : "Social sign-in could not be completed. Please try again.",
        );
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [register, zh, locale]);

  function socialHref(provider: "google" | "linkedin" | "twitter") {
    const query = new URLSearchParams({ locale, mode });
    if (returnToDaily) query.set("daily", "1");
    if (register && referralCode) query.set("ref", referralCode);
    if (register && inviterName) query.set("refName", inviterName);
    if (register) query.set("source", sourceChannel);
    return `/api/auth/oauth/${provider}?${query.toString()}`;
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || !captchaProof) return;
    setLoading(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    const referralCode = register
      ? new URLSearchParams(window.location.search).get("ref")
      : null;
    const sourceChannel = register
      ? new URLSearchParams(window.location.search).get("source") || "website"
      : null;
    const payload = register
      ? {
          locale,
          fullName: fd.get("fullName"),
          email: fd.get("email"),
          password: fd.get("password"),
          privacyConsent: fd.get("privacyConsent") === "on",
          marketingConsent: fd.get("marketingConsent") === "on",
          referredByCode: referralCode,
          sourceChannel,
          captcha: { ...captchaProof, trap: fd.get("company") },
        }
      : {
          identifier: String(fd.get("email") ?? "").trim(),
          password: fd.get("password"),
          captcha: { ...captchaProof, trap: fd.get("company") },
        };
    try {
      const response = await sendAuthRequest(`/api/auth/${mode}`, payload, locale);
      if (register && response.confirmationRequired) {
        setConfirmationRequired(true);
        return;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : (zh ? "请稍后重试。" : "Please try again."));
      setCaptchaProof(null);
      setCaptchaVersion((value) => value + 1);
      return;
    } finally {
      setLoading(false);
    }
    router.replace(returnToDaily ? `/${locale}/daily` : `/${locale}/account/profile`);
    router.refresh();
  }
  const displayInviter = inviterName || (zh ? "SureMandarin 学员" : "a SureMandarin learner");
  const illustration = getImageProps({
    src: "/images/auth-jiangnan.webp", alt: "", fill: true,
    sizes: "(min-width: 1440px) 594px, 45vw", loading: "eager", className: "object-cover object-[50%_35%]",
  }).props;
  return (
    <main className="sm-auth-page soft-gradient grid min-h-dvh items-center py-6">
      <div className="sm-auth-card page-shell grid max-w-[1090px] overflow-hidden rounded-[2rem] border border-blue-100 bg-white shadow-xl shadow-blue-950/10 lg:grid-cols-[.9fr_1.1fr]">
        <section className="relative hidden min-h-[680px] overflow-hidden bg-brand-navy lg:block">
          <picture>
            <source media="(min-width: 1024px)" srcSet={illustration.srcSet ?? illustration.src} sizes={illustration.sizes} />
            {/* Mobile hides this decorative panel, so do not download its photo. */}
            <img {...illustration} srcSet={undefined} sizes={undefined} src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="" />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-brand-navy via-brand-navy/20 to-transparent" />
          <div className="absolute bottom-0 p-12 text-white">
            <p className="text-sm font-extrabold uppercase tracking-widest text-brand-cyan">
              {zh ? "开启学习之旅" : "Start your journey"}
            </p>
            <p className="mt-4 text-4xl font-extrabold leading-tight">
              {zh
                ? "自信开口，在连接中学会中文。"
                : "Learn Chinese with confidence and connection."}
            </p>
            <p className="mt-5 leading-7 text-blue-100">
              {zh
                ? "保存学习进度，管理课程预约，继续每天的中文练习。"
                : "Save your progress, manage lesson bookings and keep your daily Chinese practice going."}
            </p>
          </div>
        </section>
        <section className="sm-auth-form-panel mx-auto w-full max-w-[590px] px-6 py-8 sm:px-12">
          <Link
            href={`/${locale}`}
            aria-label="SureMandarin home"
            className="flex justify-center"
          >
            <Image
              src="/images/suremandarin-logo.webp?v=20260811"
              alt="SureMandarin logo"
              sizes="210px"
              loading="eager"
              width={264}
              height={56}
              className="h-auto w-[min(210px,100%)] object-contain"
            />
          </Link>
          <p className="section-kicker mt-6">
            {register
              ? zh
                ? "创建账户"
                : "Create your account"
              : zh
                ? "欢迎回来"
                : "Welcome back"}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-brand-navy">
            {register
              ? zh
                ? "开始在 SureMandarin 学习"
                : "Start learning with SureMandarin"
              : zh
                ? "登录并继续学习"
                : "Sign in to continue learning"}
          </h1>
          {register && referralCode && (
            <div className="mt-6 rounded-2xl border border-brand-blue/20 bg-blue-50/80 p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-blue shadow-sm">
                  <Gift size={19} />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-brand-navy">
                    {zh ? `你受 ${displayInviter} 邀请` : `You were invited by ${displayInviter}`}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {zh
                      ? "完成注册即可获得免费中文水平测试和个性化学习计划。"
                      : "Complete your registration to receive a free Chinese level assessment and personal learning plan."}
                  </p>
                </div>
              </div>
            </div>
          )}
          {confirmationRequired ? (
            <p role="status" className="mt-5 rounded-xl bg-teal-50 p-4 text-teal-900">
              {zh ? "请查收确认邮件，完成邮箱验证后再登录。" : "Check your email to confirm your registration before signing in."}
            </p>
          ) : (
          <form onSubmit={submit} className="mt-5 grid gap-3" method="post">
            {register && (
              <label className="auth-field">
                <UserRound />
                <input
                  required
                  aria-label={zh ? "姓名" : "Full name"}
                  name="fullName"
                  autoComplete="name"
                  placeholder={zh ? "姓名" : "Full name"}
                />
              </label>
            )}
            <label className="auth-field">
              <Mail />
              <input
                required
                aria-label={zh ? "电子邮箱" : "Email address"}
                name="email"
                type="email"
                autoComplete="email"
                placeholder={zh ? "电子邮箱" : "Email address"}
              />
            </label>
            <label className="auth-field relative">
              <LockKeyhole />
              <input
                required
                aria-label={zh ? "密码" : "Password"}
                name="password"
                className="pr-10"
                type={show ? "text" : "password"}
                minLength={register ? 8 : undefined}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={register ? (zh ? "密码（至少 8 位）" : "Password (8+ characters)") : (zh ? "密码" : "Password")}
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 grid min-h-11 min-w-11 -translate-y-1/2 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-brand-blue"
                onClick={() => setShow(!show)}
                aria-label={
                  show
                    ? zh
                      ? "隐藏密码"
                      : "Hide password"
                    : zh
                      ? "显示密码"
                      : "Show password"
                }
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </label>
            <input
              name="company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="pointer-events-none absolute h-px w-px opacity-0"
            />
            <PuzzleCaptcha
              key={`${mode}-${captchaVersion}`}
              locale={locale}
              onChange={setCaptchaProof}
            />
            {register && (
              <>
                <label className="flex gap-3 text-xs leading-5 text-slate-600">
                  <input
                    required
                    name="privacyConsent"
                    type="checkbox"
                    className="mt-1"
                  />
                  <span>{zh ? "我同意" : "I agree to the "}
                    <Link href={`/${locale}/privacy`} className="font-semibold text-brand-blue underline underline-offset-2">{zh ? "隐私政策" : "Privacy Policy"}</Link>
                    {zh ? "和" : " and "}
                    <Link href={`/${locale}/terms`} className="font-semibold text-brand-blue underline underline-offset-2">{zh ? "使用条款" : "Terms of Use"}</Link>.
                  </span>
                </label>
                <label className="flex gap-3 text-xs leading-5 text-slate-600">
                  <input
                    name="marketingConsent"
                    type="checkbox"
                    className="mt-1"
                  />
                  {zh
                    ? "向我发送实用的学习技巧和 SureMandarin 最新消息。"
                    : "Send me useful learning tips and SureMandarin updates."}
                </label>
              </>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-600"
              >
                {error}
              </p>
            )}
            <button
              disabled={loading || !captchaProof}
              className="brand-gradient mt-2 rounded-xl py-3.5 font-extrabold text-white shadow-lg shadow-blue-200 disabled:opacity-60"
            >
              {loading
                ? zh
                  ? "请稍候…"
                  : "Please wait..."
                : register
                  ? zh
                    ? "创建账户"
                    : "Create my account"
                  : zh
                    ? "登录"
                    : "Sign in"}
            </button>
          </form>
          )}
          <div className="my-5 flex items-center gap-3 text-xs text-slate-600">
            <span className="h-px flex-1 bg-brand-line" />
            {zh ? "或使用以下账号继续" : "OR CONTINUE WITH"}
            <span className="h-px flex-1 bg-brand-line" />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {(["google", "linkedin", "twitter"] as const).map((provider) => (
              <a key={provider} href={socialHref(provider)}
                className="rounded-xl border border-brand-line px-1 py-3 text-center text-sm font-bold text-brand-navy hover:border-brand-blue hover:bg-blue-50">
                {provider === "google" ? "Google" : provider === "linkedin" ? "LinkedIn" : "X"}
              </a>
            ))}
          </div>
          <p className="mt-4 text-center text-xs leading-5 text-slate-500">
            {zh ? "继续即表示您同意" : "By continuing, you agree to our"}{" "}
            <Link className="font-bold text-brand-blue hover:underline" href={`/${locale}/terms`}>
              {zh ? "使用条款" : "Terms of Use"}
            </Link>{" "}
            {zh ? "和" : "and"}{" "}
            <Link className="font-bold text-brand-blue hover:underline" href={`/${locale}/privacy`}>
              {zh ? "隐私政策" : "Privacy Policy"}
            </Link>
            {zh ? "。" : "."}
          </p>
          <p className="mt-4 text-center text-sm leading-6 text-slate-600">
            {!register && (
              <>
                <Link className="font-extrabold text-brand-blue" href={`/${locale}/forgot-password`}>
                  {zh ? "忘记密码？" : "Forgot password?"}
                </Link>
                <span className="mx-2 text-slate-300">·</span>
              </>
            )}
            {register
              ? zh
                ? "已经有账户？"
                : "Already have an account?"
              : zh
                ? "还没有 SureMandarin 账户？"
                : "New to SureMandarin?"}{" "}
            <Link
              className="font-extrabold text-brand-blue"
              href={`/${locale}/${register ? "login" : "register"}${returnToDaily ? "?redirect=/" + locale + "/daily" : ""}`}
            >
              {register
                ? zh
                  ? "登录"
                  : "Sign in"
                : zh
                  ? "创建账户"
                  : "Create an account"}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
