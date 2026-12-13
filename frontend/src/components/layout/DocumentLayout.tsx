/* eslint-disable @next/next/no-head-element -- Shared App Router root document; the native IE detector must execute before hydration. */
import { Plus_Jakarta_Sans } from "next/font/google";
import type { Locale } from "@/lib/i18n";
import "@/app/globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

// This detector is intentionally a native ES5 script. IE cannot execute the
// modern Next.js runtime that normally schedules next/script components.
const legacyInternetExplorerDetector = `(function () {
  var userAgent = window.navigator.userAgent || "";
  var isInternetExplorer = userAgent.indexOf("MSIE ") > -1 || userAgent.indexOf("Trident/") > -1;
  if (!isInternetExplorer) return;

  document.documentElement.className += " legacy-ie";
  function showNotice() {
    var notice = document.createElement("aside");
    notice.id = "legacy-browser-warning";
    notice.innerHTML = '<section class="legacy-browser-card"><img src="/icon.png" alt="SureMandarin" width="88" height="88"><h2 id="legacy-browser-title">请升级浏览器 / Please update your browser</h2><p>请使用 Edge、Chrome、Safari 或 Firefox 访问本站。</p><p>Open this site in Edge, Chrome, Safari or Firefox.</p><nav><a href="https://www.microsoft.com/edge/download">Microsoft Edge</a><a href="https://www.google.com/chrome/">Google Chrome</a></nav></section>';
    document.body.appendChild(notice);
  }
  if (document.body) showNotice();
  else document.addEventListener("DOMContentLoaded", showNotice);
})();`;

// Root layouts pass route params here; request headers/cookies are deliberately
// not read, so public localized pages can keep their existing SSG/ISR behavior.
export default function DocumentLayout({ children, locale }: Readonly<{
  children: React.ReactNode;
  locale: Locale;
}>) {
  return (
    <html lang={locale === "zh" ? "zh-CN" : "en"} suppressHydrationWarning>
      <head>
        <script
          id="legacy-ie-detection"
          dangerouslySetInnerHTML={{ __html: legacyInternetExplorerDetector }}
        />
      </head>
      <body className={`${jakarta.variable} font-sans antialiased`}>
        {children}
      </body>
    </html>
  );
}
