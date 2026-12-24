import { SiteShell } from "@/components/site/SiteShell";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseList } from "@/components/CourseList";
import { HeroSection } from "@/components/HeroSection";
import { KnowledgeCenter } from "@/components/KnowledgeCenter";
import { Newsletter } from "@/components/Newsletter";
import { Testimonials } from "@/components/Testimonials";
import { isLocale } from "@/lib/i18n";
import { languagePaths } from "@/lib/content-seo";
import { absoluteUrl, pageMetadata, seoCopy } from "@/lib/seo";
import { StructuredData } from "@/components/seo/StructuredData";
import { getHomepageData, getHomepageSettings, getHomepageLanguagePaths } from "@/lib/strapi";
export { staticLocales as generateStaticParams } from "@/lib/i18n";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const [d, translations] = await Promise.all([getHomepageSettings(lang), getHomepageLanguagePaths(lang)]);
  return pageMetadata({
    locale: lang,
    title: ["SureMandarin Chinese Learning", "SureMandarin 中文学习"].includes(d.pageTitle) ? seoCopy[lang].title : d.pageTitle,
    description: ["Personalized Chinese learning for students worldwide.", "面向全球学习者的个性化中文课程。"].includes(d.pageDescription) ? seoCopy[lang].description : d.pageDescription,
    path: "",
    image: d.slides[0]?.image,
    seo: d.seo,
    languageAlternates: languagePaths(translations),
  });
}
export default async function LocalizedHome({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const d = await getHomepageData(lang);
  return (
    <SiteShell locale={lang}>
      <StructuredData data={{
        "@context": "https://schema.org",
        "@type": "WebPage",
        "@id": absoluteUrl(`/${lang}#page`),
        url: absoluteUrl(`/${lang}`),
        name: d.slides[0].title.replace(/\s+/g, " "),
        description: d.slides[0].description,
        inLanguage: lang === "zh" ? "zh-CN" : "en",
        isPartOf: { "@id": absoluteUrl("/#website") },
        mainEntity: { "@id": absoluteUrl("/#organization") },
        hasPart: d.courses.filter((course) => course.slug && !course.seo?.noIndex).map((course) => ({
          "@type": "Course",
          "@id": absoluteUrl(`/${lang}/courses/${course.slug}#course`),
          name: course.title,
          description: course.summary,
          url: absoluteUrl(`/${lang}/courses/${course.slug}`),
          provider: { "@id": absoluteUrl("/#organization") },
        })),
      }} />
      <HeroSection slides={d.slides} locale={lang} />
      <CourseList
        courses={d.courses}
        title={d.courseSectionTitle}
        locale={lang}
      />
      <KnowledgeCenter
        articles={d.articles}
        title={d.knowledgeSectionTitle}
        locale={lang}
      />
      <Testimonials
        testimonials={d.testimonials}
        title={d.testimonialSectionTitle}
        locale={lang}
      />
      <Newsletter
        title={d.newsletterTitle}
        description={d.newsletterDescription}
        locale={lang}
      />
    </SiteShell>
  );
}
