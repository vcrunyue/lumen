import "./globals.css";
import { Cormorant_Garamond, Noto_Serif_SC, Inter } from "next/font/google";
const display = Cormorant_Garamond({
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--display",
  adjustFontFallback: false,
});
const serif = Noto_Serif_SC({
  weight: ["400", "600"],
  preload: false,
  variable: "--serif",
  adjustFontFallback: false,
});
const sans = Inter({
  subsets: ["latin"],
  variable: "--sans",
  adjustFontFallback: false,
});
export const metadata = { title: "Lumen · 私人写真馆" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={[display.variable, serif.variable, sans.variable].join(" ")}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.classList.toggle('dark',localStorage.theme?localStorage.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)}catch{}",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
