import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BookOpenText,
  Landmark,
  Lightbulb,
  Newspaper,
} from "lucide-react";
import { SectionHeading } from "./SectionHeading";
import type { ArticleData } from "@/lib/strapi";
import type { Locale } from "@/lib/i18n";

const icons = [Lightbulb, Landmark, BookOpenText, Newspaper];
export function KnowledgeCenter({
  articles,
  title,
  locale = "en",
}: {
  articles: ArticleData[];
  title: string;
  locale?: Locale;
}) {
  return (
    <section id="knowledge" className="sm-home-knowledge bg-slate-50 py-24">
      <div className="page-shell">
        <SectionHeading
          kicker=""
          title={title}
          text={
            locale === "zh"
              ? "实用学习方法、文化见解与最新资讯。"
              : "Practical tips, cultural insights, and the latest updates."
          }
        />
        <div className="sm-home-knowledge-grid grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {articles.map((article, index) => {
            const Icon = icons[index % icons.length];
            return (
              <article
                key={article.id}
                className="sm-home-knowledge-card relative overflow-hidden rounded-2xl border border-brand-line bg-white"
              >
                <div className="relative h-48">
                  <Image
                    src={article.image}
                    alt={article.imageAlt}
                    fill
                    sizes="(max-width: 767px) calc(100vw - 26px), (max-width: 1023px) 50vw, (min-width: 1352px) 330px, 25vw"
                    quality={65}
                    className="object-cover"
                  />
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-3">
                    <Icon
                      aria-hidden="true"
                      className="shrink-0 text-brand-blue"
                      size={22}
                    />
                    <h3 className="font-bold leading-tight text-brand-navy">
                      {article.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {article.excerpt}
                  </p>
                  <Link prefetch={false}
                    aria-label={`${locale === "zh" ? "浏览专题" : "Explore topic"}: ${article.title}`}
                    href={`/${locale}/knowledge/${article.slug}`}
                    className="after:absolute after:inset-0 after:z-10 mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand-blue"
                  >
                    {locale === "zh" ? "浏览专题" : "Explore topic"}{" "}
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        <nav aria-label={locale === "zh" ? "自主学习" : "Self-study resources"} className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-4 text-sm font-bold text-brand-blue">
          <Link href={`/${locale}/knowledge`} className="hover:underline">
            {locale === "zh" ? "浏览全部中文学习指南" : "Browse all Chinese learning guides"}
          </Link>
          <Link href={`/${locale}/daily`} className="hover:underline">
            {locale === "zh" ? "试试七天中文口语挑战" : "Try the seven-day Mandarin speaking challenge"}
          </Link>
        </nav>
      </div>
    </section>
  );
}
