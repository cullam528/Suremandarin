import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Locale } from "@/lib/i18n";

export function Newsletter({ title, description, locale }: { title: string; description: string; locale: Locale }) {
  const zh = locale === "zh";
  return (
    <section className="sm-newsletter page-shell footer-gradient flex flex-col gap-6 rounded-t-2xl px-8 py-8 text-white md:flex-row md:items-center md:justify-between md:px-16">
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-6">{description}</p>
        <p className="mt-1 text-sm">{zh ? "注册时可勾选接收学习邮件。" : "Opt in to learning emails when you register."}</p>
        <Link className="mt-2 inline-block text-sm underline underline-offset-4" href={`/${locale}/about`}>
          {zh ? "了解 SureMandarin 和我们的教学方式" : "About SureMandarin and our teaching approach"}
        </Link>
      </div>
      <Link href={`/${locale}/register`} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-xl bg-white px-6 text-sm font-bold text-brand-navy">
        {zh ? "前往注册" : "Create an account"} <ArrowRight size={16} />
      </Link>
    </section>
  );
}
