import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KnowledgeOverview } from "@/components/knowledge/KnowledgeOverview";
import { SiteShell } from "@/components/site/SiteShell";
import { AppShowcase } from "@/components/site/AppShowcase";
import { isLocale } from "@/lib/i18n";
import { StructuredData } from "@/components/seo/StructuredData";
import {
  getGlobalData,
  getKnowledgeArticles,
  isIndexableArticle,
  knowledgeCategories,
  type KnowledgeCategorySlug,
} from "@/lib/strapi";
import { absoluteUrl, breadcrumbStructuredData, pageMetadata } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata({
    locale: lang,
    title: lang === "zh" ? "中文学习知识中心 | SureMandarin" : "Chinese Learning Knowledge Center | SureMandarin",
    description: lang === "zh" ? "阅读中文学习方法、学习技巧、中国文化和中文教育新闻，获得可执行的学习建议。" : "Read practical Chinese learning strategies, study tips, Chinese culture, and education insights from SureMandarin.",
    path: "/knowledge",
  }) : {};
}
export default async function KnowledgeIndex({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [global, ...articleGroups] = await Promise.all([
    getGlobalData(lang),
    ...Object.keys(knowledgeCategories).map((category) =>
      getKnowledgeArticles(category as KnowledgeCategorySlug, lang),
    ),
  ]);
  const reviewGuide = articleGroups.flat().find((item) =>
    item.slug === "a-simple-spaced-repetition-plan" && item.categorySlug === "learning-strategies" && isIndexableArticle(item),
  );
  const zh = lang === "zh";
  return (
    <SiteShell locale={lang}>
      <StructuredData
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "@id": `${absoluteUrl(`/${lang}/knowledge`)}#collection`,
            name:
              lang === "zh"
                ? "SureMandarin 中文学习知识中心"
                : "SureMandarin Chinese Learning Knowledge Center",
            url: absoluteUrl(`/${lang}/knowledge`),
            inLanguage: lang === "zh" ? "zh-CN" : "en",
            hasPart: Object.keys(knowledgeCategories).map((category) => ({
              "@type": "CollectionPage",
              name: knowledgeCategories[category as KnowledgeCategorySlug][lang]
                .title,
              url: absoluteUrl(`/${lang}/knowledge/${category}`),
            })),
          },
          breadcrumbStructuredData([
            { name: lang === "zh" ? "首页" : "Home", path: `/${lang}` },
            {
              name: lang === "zh" ? "知识中心" : "Knowledge Center",
              path: `/${lang}/knowledge`,
            },
          ]),
        ]}
      />
      <KnowledgeOverview
        sections={Object.keys(knowledgeCategories).map((category, index) => ({
          category: category as KnowledgeCategorySlug,
          articles: articleGroups[index].filter((article) => !article.isSample),
        }))}
        title={
          lang === "zh"
            ? "中文学习知识中心"
            : "Your Chinese learning knowledge center"
        }
        locale={lang}
      />
      <section className="page-shell py-12">
        <h2 className="text-2xl font-extrabold text-brand-navy">{zh ? "今天学的一句话，明天还能说出来吗？" : "Can you recall today’s phrase tomorrow?"}</h2>
        <p className="mt-4 max-w-3xl leading-7 text-slate-600">
          {zh ? "试着问朋友明天有没有空。先自己说一遍，再对照“你明天有空吗？”明天换个时间再问一次，比如“你今天下午有空吗？”" : <>Ask a friend if they are free tomorrow. Say it aloud before checking the Chinese, <span lang="zh-CN">你明天有空吗？</span> (Nǐ míngtiān yǒu kòng ma?). Tomorrow, change the time and ask about this afternoon.</>}
        </p>
        <div className="mt-5 flex flex-wrap gap-6 text-sm font-bold text-brand-blue">
          {reviewGuide && <Link href={`/${lang}/knowledge/learning-strategies/${reviewGuide.slug}`}>{reviewGuide.title}</Link>}
          <Link href={`/${lang}/knowledge/chinese-culture`}>{zh ? "了解中文称谓与交往习惯" : "Explore Chinese names and customs"}</Link>
          <Link href={`/${lang}/daily`}>{zh ? "开始今天的口语练习" : "Practise a new phrase today"}</Link>
        </div>
      </section>
      <AppShowcase locale={lang} settings={global} headingLevel={2} />
    </SiteShell>
  );
}

export { staticLocales as generateStaticParams } from "@/lib/i18n";
