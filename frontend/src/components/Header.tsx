"use client";

import { LogOut, Menu, UserCircle, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { ui } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export function Header({
  locale = "en",
  languageUrls,
}: {
  locale?: Locale;
  languageUrls?: Partial<Record<Locale, string>>;
}) {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<{
    fullName?: string;
    username?: string;
  } | null>(null);
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const trigger = useRef<HTMLButtonElement>(null);
  const zh = locale === "zh";
  const labels = ui[locale];
  const localizedNavigation = [
    [labels.home, `/${locale}`],
    [labels.courses, `/${locale}/courses`],
    [labels.daily, `/${locale}/daily`],
    [labels.levelTest, `/${locale}/level-test`],
    [labels.knowledge, `/${locale}/knowledge`],
    [labels.say, `/${locale}/theysay`],
    [labels.about, `/${locale}/about`],
  ];
  const currentPath = pathname.replace(/\/$/, "") || "/";
  const isActive = (href: string) => {
    const targetPath = href.split("#")[0].replace(/\/$/, "") || "/";
    if (targetPath === `/${locale}`) {
      return currentPath === targetPath || (locale === "en" && currentPath === "/");
    }
    return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
  };
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", {
      signal: controller.signal,
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => r.json())
      .then((data) => setUser(data.user))
      .catch(() => { if (!controller.signal.aborted) setUser(null); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!open) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    setUser(null);
    router.push(`/${locale}`);
    router.refresh();
  }
  return (
    <header className="sm-site-header sticky top-0 z-50 bg-white/95 backdrop-blur">
      <div className="sm-site-header-inner page-shell flex h-20 items-center gap-5">
        <Link prefetch={false}
          href={`/${locale}`}
          className="flex shrink-0 items-center gap-3"
          aria-label={zh ? "SureMandarin 首页" : "SureMandarin home"}
        >
          <Image
            src="/images/suremandarin-logo.webp?v=20260811"
            alt="SureMandarin logo"
            width={325}
            height={70}
            sizes="(max-width: 362px) 58vw, (max-width: 767px) 210px, 230px"
            priority
            className="sm-site-logo h-auto w-[230px] object-contain"
          />
        </Link>
        <nav
          className="ml-auto hidden items-center gap-5 xl:flex"
          aria-label={zh ? "主导航" : "Primary navigation"}
        >
          {localizedNavigation.map(([label, href]) => {
            const active = isActive(href);
            return (
              <Link prefetch={false}
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`py-7 text-sm font-semibold hover:text-brand-blue ${active ? "border-b-2 border-brand-blue text-brand-blue" : "text-brand-navy"}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden items-center gap-4 xl:flex">
          {user ? (
            <>
              <Link prefetch={false}
                href={`/${locale}/account`}
                className="flex items-center gap-2 text-sm font-semibold text-brand-navy"
              >
                <UserCircle size={18} />
                <span className="max-w-24 truncate">{user.fullName || user.username || labels.account}</span>
              </Link>
              <button
                onClick={logout}
                type="button"
                aria-label={labels.logout}
                className="text-slate-500"
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <Link prefetch={false}
                href={`/${locale}/login`}
                className="text-sm font-semibold text-brand-navy"
              >
                {labels.login}
              </Link>
              <Link prefetch={false}
                href={`/${locale}/register`}
                className="brand-gradient rounded-lg px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-200"
              >
                {labels.signup}
              </Link>
            </>
          )}
          <LanguageSwitcher locale={locale} languageUrls={languageUrls} />
        </div>
        <button
          type="button"
          className="sm-menu-trigger ml-auto rounded-xl p-2 text-brand-navy xl:hidden"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={zh ? "切换菜单" : "Toggle menu"}
          ref={trigger}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav
          className="sm-mobile-menu absolute inset-x-0 max-h-[calc(100dvh-5rem)] overflow-auto border-t border-brand-line bg-white px-6 py-4 xl:hidden"
          aria-label={zh ? "移动导航" : "Mobile navigation"}
        >
          {localizedNavigation.map(([label, href]) => {
            const active = isActive(href);
            return (
              <Link prefetch={false}
                key={label}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`block border-b py-3 font-semibold ${active ? "border-brand-blue text-brand-blue" : "border-brand-line text-brand-navy"}`}
              >
                {label}
              </Link>
            );
          })}
          <div className="flex items-center justify-between gap-4 py-3 font-bold text-brand-blue">
            {user ? <>
              <Link href={`/${locale}/account`}>{labels.account}</Link>
              <button type="button" onClick={logout}>{labels.logout}</button>
            </> : <>
              <Link href={`/${locale}/login`}>{labels.login}</Link>
              <Link href={`/${locale}/register`}>{labels.signup}</Link>
            </>}
            <LanguageSwitcher locale={locale} languageUrls={languageUrls} />
          </div>
        </nav>
      )}
    </header>
  );
}
