"use client";

import { getImageProps } from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";
import { useState } from "react";
import type { HeroSlideData } from "@/lib/strapi";
import type { Locale } from "@/lib/i18n";

export function HeroSection({ slides, locale = "en" }: { slides: HeroSlideData[]; locale?: Locale }) {
  const [active, setActive] = useState(0);
  const zh = locale === "zh";
  const index = active % slides.length;
  const slide = slides[index];
  const { props } = getImageProps({
    src: slide.image, alt: slide.imageAlt, fill: true, loading: "eager",
    fetchPriority: index === 0 ? "high" : "auto",
    sizes: "(min-width: 1352px) 668px, 50vw", className: "object-cover object-right",
  });
  return (
    <section id="home" className="sm-home-hero soft-gradient">
      <div className="page-shell grid items-center gap-8 py-10 md:grid-cols-2 md:py-16 lg:gap-14 lg:py-20">
        <div className="min-w-0">
          <div aria-live="polite" aria-atomic="true">
            <p className="section-kicker flex items-center gap-3">
              <span className="h-0.5 w-8 bg-brand-blue" />{slide.eyebrow}
            </p>
            <h1 className="mt-5 whitespace-pre-line text-[clamp(2.35rem,4.35vw,4rem)] font-extrabold leading-[1.09] tracking-[-.05em] text-balance text-brand-navy">
              {slide.title}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-600 lg:text-lg lg:leading-8">{slide.description}</p>
          </div>
          <div id="signup" className="mt-8 flex flex-wrap items-center gap-3 text-sm font-bold">
            <Link href={`/${locale}/contact#consultation`} className="brand-gradient inline-flex min-h-12 items-center gap-3 rounded-xl px-5 text-white shadow-lg shadow-blue-900/15">
              {zh ? "预约免费学习咨询" : "Book a free consultation"} <ArrowRight size={17} />
            </Link>
            <Link href={`/${locale}/level-test`} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-blue-200 bg-white px-5 text-brand-navy hover:border-brand-blue">
              <ClipboardCheck size={18} className="text-brand-blue" />{zh ? "免费水平测试" : "Free level test"}
            </Link>
          </div>
          <Link href={`/${locale}/courses#course-guide`} className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand-blue hover:underline">
            {zh ? "对比中文课程，找到适合你的学习方式" : "Compare Mandarin courses"} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="relative hidden aspect-[6/5] overflow-hidden rounded-[2rem] bg-blue-100 shadow-xl shadow-blue-950/10 md:block">
          <picture>
            <source media="(min-width: 768px)" srcSet={props.srcSet ?? props.src} sizes={props.sizes} />
            <img {...props} sizes={undefined} srcSet={undefined} src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt={slide.imageAlt} />
          </picture>
          {slides.length > 1 && (
            <div className="absolute right-5 bottom-5 flex items-center gap-1 rounded-full bg-brand-navy/85 p-1 text-white backdrop-blur">
              <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-white/15" aria-label={zh ? "上一张" : "Previous slide"} onClick={() => setActive((index + slides.length - 1) % slides.length)}><ChevronLeft size={20} /></button>
              <span className="text-sm font-semibold tabular-nums">{index + 1} / {slides.length}</span>
              <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-white/15" aria-label={zh ? "下一张" : "Next slide"} onClick={() => setActive((index + 1) % slides.length)}><ChevronRight size={20} /></button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
