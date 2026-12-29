import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { AccountSection } from "@/components/site/AccountSection";
import { SiteShell } from "@/components/site/SiteShell";
import { getCurrentUser } from "@/lib/auth";
import { getAccountOverview } from "@/lib/account-data";
import { isLocale } from "@/lib/i18n";
const sections = [
  "profile",
  "subscriptions",
  "orders",
  "progress",
  "my-courses",
  "referrals",
] as const;
export async function generateStaticParams() {
  return ["en", "zh"].flatMap((lang) =>
    sections.map((section) => ({ lang, section })),
  );
}
export default async function AccountSectionRoute({
  params,
}: {
  params: Promise<{ lang: string; section: string }>;
}) {
  const { lang, section } = await params;
  if (
    !isLocale(lang) ||
    !sections.includes(section as (typeof sections)[number])
  )
    notFound();
  const [user, overview] = await Promise.all([
    getCurrentUser().catch(() => undefined),
    getAccountOverview().catch(() => null),
  ]);
  if (user === null) redirect(`/${lang}/login`);
  if (!user || !overview) {
    const zh = lang === "zh";
    return (
      <SiteShell locale={lang}>
        <section className="page-shell py-24 text-center">
          <h1 className="section-title">{zh ? "暂时无法获取账户资料" : "Account details are temporarily unavailable"}</h1>
          <p className="mt-4">{zh ? "请稍后刷新页面，或返回首页。" : "Refresh in a moment, or return to the homepage."}</p>
          <Link className="mt-5 inline-block text-brand-blue underline" href={`/${lang}`}>{zh ? "返回首页" : "Return home"}</Link>
        </section>
      </SiteShell>
    );
  }
  return (
    <SiteShell locale={lang}>
      <AccountSection
        locale={lang}
        section={section as (typeof sections)[number]}
        user={user}
        overview={overview}
      />
    </SiteShell>
  );
}
