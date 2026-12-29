import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  openGraph: null,
  twitter: null,
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
