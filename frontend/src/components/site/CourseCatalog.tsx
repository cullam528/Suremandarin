import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import type { CourseData } from "@/lib/strapi";
import type { Locale } from "@/lib/i18n";
import { CourseConsultation } from "@/components/site/CourseConsultation";
import { getCourseComparisons } from "@/lib/learning-guide";
import { LearningGuide } from "@/components/seo/LearningGuide";

export function CourseCatalog({
  courses,
  locale,
}: {
  courses: CourseData[];
  locale: Locale;
}) {
  const zh = locale === "zh";
  const comparisons = new Map(getCourseComparisons(locale).map((item) => [item.slug, item]));
  const canCompare = courses.some((course) => comparisons.has(course.slug));
  return (
    <section className="sm-course-catalog soft-gradient py-16 sm:py-24">
      <div className="page-shell">
        <div className="max-w-3xl">
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-brand-navy sm:text-6xl">
            {zh ? "找到适合你的中文课程" : "Find your way to confident Chinese"}
          </h1>
          <p className="mt-5 text-base leading-8 text-slate-600">
            {zh
              ? "从一对一私教到游学、IB 和企业定制课程，按照你的目标、时间和学习方式选择。"
              : "From private coaching to travel, IB and bespoke programs, choose a course around your goals, schedule and learning style."}
          </p>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-line bg-white p-4 text-sm font-bold text-brand-navy">
          <Link href={canCompare ? "#course-guide" : "#consultation"} className="inline-flex items-center gap-2 text-brand-blue hover:underline">
            <ListChecks size={18} />
            {canCompare ? (zh ? "按学习目标对比课程" : "Compare courses by learning goal") : (zh ? "预约咨询" : "Book a consultation")}
          </Link>
          <span className="ml-auto text-xs text-slate-400">
            {courses.length} {zh ? "个课程" : "courses"}
          </span>
        </div>
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <article
              key={course.id}
              className="group relative overflow-hidden rounded-3xl border border-brand-line bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="relative h-56 overflow-hidden">
                  <Image
                    src={course.image}
                    alt={course.imageAlt}
                    fill
                    sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, (min-width: 1352px) 424px, 33vw"
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
              <div className="p-7">
                <h2 className="text-xl font-extrabold text-brand-navy">
                  <Link prefetch={false} className="after:absolute after:inset-0" href={`/${locale}/courses/${course.slug}`}>
                    {course.title}
                  </Link>
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-500">
                  {course.summary}
                </p>
                {comparisons.has(course.slug) && (
                  <p className="mt-4 border-t border-brand-line pt-4 text-sm leading-6 text-slate-600">
                    <strong className="text-brand-navy">{zh ? "适合人群" : "Best for"}</strong>{" "}
                    {comparisons.get(course.slug)?.audience}
                  </p>
                )}
                <span className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-brand-blue">
                  {zh ? "查看课程详情" : "View course details"}
                  <ArrowRight size={16} />
                </span>
              </div>
            </article>
          ))}
        </div>
        <LearningGuide courses={courses} locale={locale} />
        <CourseConsultation courses={courses} locale={locale} />
      </div>
    </section>
  );
}
