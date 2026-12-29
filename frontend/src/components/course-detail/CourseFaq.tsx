import { ChevronDown } from "lucide-react";

export function CourseFaq({ items }: { items: Array<[string, string]> }) {
  return (
    <div className="mt-10 grid items-start gap-3 md:grid-cols-2">
      {items.map(([question, answer], index) => (
        <details key={question} open={index === 0} className="group rounded-2xl bg-white shadow-sm">
          <summary className="flex list-none items-center justify-between gap-5 p-5 font-extrabold text-brand-navy">
            {question}
            <ChevronDown aria-hidden className="shrink-0 transition group-open:rotate-180" />
          </summary>
          <p className="px-5 pb-5 text-sm leading-7 text-slate-600">{answer}</p>
        </details>
      ))}
    </div>
  );
}
