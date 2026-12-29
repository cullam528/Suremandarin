import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TheySayContent } from "@/components/TheySayContent";
import { SiteShell } from "@/components/site/SiteShell";
import { isLocale } from "@/lib/i18n";
import { getHomepageSettings, getTestimonialsData } from "@/lib/strapi";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return pageMetadata({
    locale: lang,
    path: "/theysay",
    title: lang === "zh" ? "中文课程学员评价 | SureMandarin" : "Mandarin Course Reviews & Student Stories | SureMandarin",
    description:
      lang === "zh"
        ? "了解全球学习者在 SureMandarin 的真实学习体验。"
        : "Hear real learning stories from the SureMandarin community.",
  });
}

export default async function TheySayPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [settings, testimonials] = await Promise.all([getHomepageSettings(lang), getTestimonialsData(lang)]);

  return (
    <SiteShell locale={lang}>
      <TheySayContent
        testimonials={testimonials}
        title={settings.testimonialSectionTitle}
        locale={lang}
        showSubmission
      />
    </SiteShell>
  );
}

export { staticLocales as generateStaticParams } from "@/lib/i18n";
