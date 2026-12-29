import { absoluteUrl, indexingAllowed, siteName } from "@/lib/seo";
import { locales, type Locale } from "@/lib/i18n";
import { getLearningFaqs } from "@/lib/learning-guide";
import { publicPages } from "@/lib/site-pages";
import { contentText } from "@/lib/content-seo";
import {
  getCourseCatalogData, getHomepageSettings, getKnowledgeArticles,
  isIndexableArticle, knowledgeCategories, type KnowledgeCategorySlug,
} from "@/lib/strapi";

export const revalidate = 3600;

function entry(path: string, name: string, description?: string) {
  const label = contentText(name).replace(/[\[\]]/g, "");
  const summary = contentText(description);
  return `- [${label}](${absoluteUrl(path)})${summary ? " — " + summary : ""}`;
}

async function directory(locale: Locale) {
  const zh = locale === "zh";
  const categories = Object.keys(knowledgeCategories) as KnowledgeCategorySlug[];
  const [home, courses, ...articles] = await Promise.all([
    getHomepageSettings(locale),
    getCourseCatalogData(locale),
    ...categories.map((category) => getKnowledgeArticles(category, locale)),
  ]);
  const pages = publicPages.filter(({ path }) => path || !home.seo?.noIndex);
  return [
    zh ? "## 中文网站" : "## Official pages in English",
    pages.map((page) => entry(`/${locale}${page.path}`, page[locale])).join("\n"),
    zh ? "### 中文课程" : "### Mandarin courses",
    courses.filter((course) => course.slug && !course.seo?.noIndex)
      .map((course) => entry(`/${locale}/courses/${course.slug}`, course.title, course.summary)).join("\n"),
    zh ? "### 常见问题与解答" : "### Questions about learning Mandarin",
    getLearningFaqs(locale).map(({ id, question, answer }) => entry(`/${locale}/faq#${id}`, question, answer)).join("\n"),
    ...categories.flatMap((category, index) => {
      const items = articles[index].filter(isIndexableArticle);
      const copy = knowledgeCategories[category][locale];
      return [
        "### " + copy.title,
        entry(`/${locale}/knowledge/${category}`, copy.title, copy.description),
        items.map((article) => entry(`/${locale}/knowledge/${category}/${article.slug}`, article.title, article.excerpt)).join("\n"),
      ];
    }),
  ].filter(Boolean).join("\n\n");
}

export async function GET() {
  if (!indexingAllowed) return new Response(null, { status: 404 });
  const body = [
    "# " + siteName,
    "> SureMandarin offers teacher-led Mandarin courses, a free self-assessment and Chinese learning guides in English and Chinese.",
    entry("/sitemap.xml", "XML sitemap"),
    ...await Promise.all(locales.map(directory)),
  ].join("\n\n");
  return new Response(body + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=3600" },
  });
}
