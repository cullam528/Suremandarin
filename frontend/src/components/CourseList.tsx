import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BriefcaseBusiness,
  GraduationCap,
  Laptop,
  Plane,
  UserRound,
  UsersRound,
} from "lucide-react";
import { SectionHeading } from "./SectionHeading";
import type { CourseData } from "@/lib/strapi";
import type { Locale } from "@/lib/i18n";

const categoryPresentation = {
  private: { icon: UserRound, color: "text-brand-blue" },
  group: { icon: UsersRound, color: "text-brand-blue" },
  "learn-travel": { icon: Plane, color: "text-teal-700" },
  "ib-tutorial": { icon: GraduationCap, color: "text-teal-700" },
  online: { icon: Laptop, color: "text-amber-700" },
  exclusive: { icon: BriefcaseBusiness, color: "text-amber-700" },
};

export function CourseList({
  courses,
  title,
  locale = "en",
}: {
  courses: CourseData[];
  title: string;
  locale?: Locale;
}) {
  return (
    <section id="courses" className="sm-home-courses py-24">
      <div className="page-shell">
        <SectionHeading
          kicker=""
          title={title}
          text={
            locale === "zh"
              ? "想要针对性反馈，选一对一。想多练对话，选小组课。准备 IB 中文考试，可直接查看 IB 辅导。"
              : "Choose private lessons for individual feedback, a group for conversation practice or an IB tutorial for schoolwork."
          }
        />
        <div className="sm-home-course-grid grid gap-5 lg:grid-cols-2">
          {courses.map((course, index) => {
            const presentation =
              categoryPresentation[
                course.category as keyof typeof categoryPresentation
              ] ?? categoryPresentation.private;
            const Icon = presentation.icon;
            return (
              <article
                key={course.id}
                className="sm-home-course-card relative grid min-h-64 overflow-hidden rounded-2xl border border-brand-line bg-white sm:grid-cols-[1fr_1.05fr] hover:shadow-xl hover:shadow-blue-950/10"
              >
                <div className="p-7">
                  <div
                    className={`flex items-center gap-3 text-2xl font-extrabold ${presentation.color}`}
                  >
                    <Icon size={25} /> {String(index + 1).padStart(2, "0")}
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-brand-navy">
                    <Link prefetch={false} href={`/${locale}/courses/${course.slug}`}
                      className="after:absolute after:inset-0 after:z-10 hover:text-brand-blue">
                      {course.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {course.summary}
                  </p>
                  <span aria-hidden="true"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand-blue"
                  >
                    {locale === "zh" ? "了解详情" : "Learn more"}{" "}
                    <ArrowRight size={15} />
                  </span>
                </div>
                <div className="relative min-h-52">
                  <Image
                    src={course.image}
                    alt={course.imageAlt}
                    fill
                    sizes="(max-width: 767px) calc(100vw - 26px), (max-width: 1023px) 50vw, (min-width: 1352px) 330px, 25vw"
                    quality={65}
                    className="object-cover"
                  />
                </div>
              </article>
            );
          })}
        </div>
        <Link prefetch={false}
          href={`/${locale}/courses`}
          className="mx-auto mt-10 table rounded-lg border border-brand-blue px-6 py-3 text-sm font-bold text-brand-blue hover:bg-brand-blue hover:text-white"
        >
          {locale === "zh" ? "查看全部课程" : "View All Courses"}
        </Link>
      </div>
    </section>
  );
}
