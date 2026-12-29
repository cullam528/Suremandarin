import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site/SiteShell";
import { CourseDetail } from "@/components/course-detail/CourseDetail";
import { isLocale, locales, type Locale } from "@/lib/i18n";
import { absoluteUrl, breadcrumbStructuredData, pageMetadata } from "@/lib/seo";
import { getCourseDetailData, getCourseCatalogData, getCourseLanguagePaths } from "@/lib/strapi";
import { languagePaths } from "@/lib/content-seo";
import { StructuredData } from "@/components/seo/StructuredData";
import { getCourseComparisons } from "@/lib/learning-guide";

export async function generateStaticParams() {
  const groups = await Promise.all(locales.map(async (lang) =>
    (await getCourseCatalogData(lang)).filter((course) => course.slug).map(({ slug }) => ({ lang, slug })),
  ));
  return groups.flat();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  // Metadata needs the published course, not testimonials or shell settings.
  const course = (await getCourseCatalogData(lang)).find((item) => item.slug === slug);
  if (!course) notFound();
  return pageMetadata({
        locale: lang,
        title: lang === "en" && !/chinese|mandarin/i.test(course.title)
          ? `${course.title} for Mandarin Learners | SureMandarin`
          : lang === "zh" && !/中文|汉语/.test(course.title)
            ? `${course.title}｜中文培训 | SureMandarin` : `${course.title} | SureMandarin`,
        description: course.summary,
        path: `/courses/${slug}`,
        image: course.image,
        imageAlt: course.imageAlt,
        seo: course.seo,
        languageAlternates: languagePaths(await getCourseLanguagePaths(course.id, slug, lang)),
      });
}
export default async function LocalizedCourse({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const d = await getCourseDetailData(slug, lang);
  if (!d) notFound();
  const translations = await getCourseLanguagePaths(d.course.id, slug, lang);
  const languageUrls: Record<Locale, string> = {
    en: "/en/courses",
    zh: "/zh/courses",
    ...Object.fromEntries(translations.map((item) => [item.locale, item.path])),
  };
  const courseUrl = absoluteUrl(`/${lang}/courses/${slug}`);
  const comparison = getCourseComparisons(lang).find((item) => item.slug === slug);
  return (
    <SiteShell locale={lang} languageUrls={languageUrls}>
      <StructuredData
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Course",
            "@id": `${courseUrl}#course`,
            name: d.course.title,
            description: d.course.summary,
            url: courseUrl,
            image: absoluteUrl(d.course.image),
            isPartOf: { "@id": absoluteUrl("/#website") },
            mainEntityOfPage: courseUrl,
            inLanguage: lang === "zh" ? "zh-CN" : "en",
            provider: {
              "@type": "EducationalOrganization",
              "@id": absoluteUrl("/#organization"),
              name: "SureMandarin",
              url: absoluteUrl("/"),
            },
            teaches: comparison?.focus,
            audience: comparison ? { "@type": "EducationalAudience", audienceType: comparison.audience } : undefined,
          },
          breadcrumbStructuredData([
            { name: lang === "zh" ? "首页" : "Home", path: `/${lang}` },
            { name: lang === "zh" ? "课程" : "Courses", path: `/${lang}/courses` },
            { name: d.course.title, path: `/${lang}/courses/${slug}` },
          ]),
        ]}
      />
      <CourseDetail data={d} locale={lang} />
    </SiteShell>
  );
}
