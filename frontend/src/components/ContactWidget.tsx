"use client";
import Image from "next/image";
import { useState } from "react";
import { MessageCircle, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";

const contactAssetVersion = "20260811";

export function ContactWidget({ locale }: { locale: Locale }) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const imageSizing =
    "h-[min(72vh,560px)] w-auto max-w-[calc(100vw-2rem)] object-contain object-right";
  const title = locale === "zh" ? "联系我们" : "Contact us";

  if (dismissed) return null;

  return (
    <aside
      className="sm-contact-widget fixed bottom-6 right-4 z-40"
      aria-label={title}
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
    >
      {!open ? (
        <div className="relative">
          <button
            onClick={() => setOpen(true)}
            aria-expanded="false"
            aria-label={title}
            className="brand-gradient grid size-14 place-items-center rounded-full text-white shadow-lg shadow-blue-950/20 transition hover:-translate-y-1"
          >
            <MessageCircle size={25} />
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="隐藏悬浮联系方式 / Hide contact widget"
            title="隐藏悬浮联系方式 / Hide contact widget"
            className="absolute -top-6 -right-2 grid size-7 place-items-center rounded-full border border-brand-line bg-white text-slate-600 hover:text-brand-blue"
          >
            <X aria-hidden="true" size={18} strokeWidth={2.25} />
          </button>
        </div>
      ) : (
        <section className="relative leading-none drop-shadow-2xl">
          <button
            onClick={() => setOpen(false)}
            aria-label={locale === "zh" ? "关闭联系面板" : "Close contact panel"}
            aria-expanded="true"
            className="block cursor-pointer"
          >
            <Image
              src={`/images/cebian2.webp?v=${contactAssetVersion}`}
              alt={title}
              width={685}
              height={924}
              className={`sm-contact-expanded ${imageSizing}`}
            />
          </button>
          <a
            href="mailto:qingniaobird@163.com"
            aria-label="Send an email to SureMandarin"
            title="Send an email"
            className="absolute left-[44%] top-[31%] z-10 h-[10%] w-[55%] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          />
          <a
            href="https://xhslink.cn/m/5k2RxYiaMts"
            target="_blank"
            rel="noreferrer"
            aria-label="Visit SureMandarin on Xiaohongshu"
            title="Xiaohongshu"
            className="absolute left-[44%] top-[51%] z-10 h-[9%] w-[55%] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          />
          <a
            href="https://linkedin.com/in/jessica-li-889b483b"
            target="_blank"
            rel="noreferrer"
            aria-label="Visit Jessica Li on LinkedIn"
            title="LinkedIn"
            className="absolute left-[44%] top-[60%] z-10 h-[9%] w-[55%] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          />
          <a
            href="https://www.youtube.com/@Suremandarin"
            target="_blank"
            rel="noreferrer"
            aria-label="Visit SureMandarin on YouTube"
            title="YouTube"
            className="absolute left-[44%] top-[69%] z-10 h-[9%] w-[55%] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          />
          <a
            href="https://x.com/JessSuremanda"
            target="_blank"
            rel="noreferrer"
            aria-label="Visit JessSuremanda on X"
            title="X"
            className="absolute left-[44%] top-[78%] z-10 h-[9%] w-[55%] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          />
        </section>
      )}
    </aside>
  );
}
