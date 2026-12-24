import { Star } from "lucide-react";
import type { Locale } from "@/lib/i18n";

export function ReviewStars({ rating, locale }: { rating: number; locale: Locale }) {
  const value = Number.isFinite(rating) ? Math.min(5, Math.max(0, Math.round(rating))) : 0;
  if (!value) return null;
  return (
    <div role="img" className="flex gap-1 text-amber-600"
      aria-label={locale === "zh" ? `${value} 星（满分 5 星）` : `${value} out of 5 stars`}>
      {Array.from({ length: value }, (_, i) => (
        <Star key={i} aria-hidden="true" size={16} fill="currentColor" />
      ))}
    </div>
  );
}
