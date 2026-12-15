import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Unbounded } from "next/font/google";
import "@/styles/globals.css";

// Inter and Mono aren't used on mobile. Let CSS request them on desktop.
const inter = Inter({
  subsets: ["cyrillic"],
  variable: "--font-inter",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
});

const unbounded = Unbounded({
  subsets: ["cyrillic"],
  variable: "--font-unbounded",
  display: "swap",
  adjustFontFallback: false,
  // Let the mobile LCP poster start first. CSS requests Unbounded for
  // the heading and swaps it in without blocking the first paint.
  preload: false,
});

// Моно-метки v10 (номера секций, факты, цены-«от»): JetBrains Mono, один вес.
const jetbrains = JetBrains_Mono({
  subsets: ["cyrillic"],
  weight: ["500"],
  variable: "--font-jetbrains",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Detailing Place — Премиальный детейлинг в Казани",
  description:
    "Антигравийная плёнка, полировка, керамика, тонировка, шумоизоляция, Bi-LED линзы. Премиальный автодетейлинг в Казани.",
  openGraph: {
    title: "Detailing Place — Премиальный детейлинг в Казани",
    description:
      "Антигравийная плёнка, полировка, керамика, тонировка, шумоизоляция, Bi-LED линзы. Премиальный автодетейлинг в Казани.",
    url: "https://dpkzn.ru",
    siteName: "Detailing Place",
    locale: "ru_RU",
    type: "website",
  },
  alternates: {
    canonical: "https://dpkzn.ru",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  metadataBase: new URL("https://dpkzn.ru"),
  verification: {
    yandex: "533c7acbe681d96d",
    google: "1UZieVrHK58CGZYBo9dl9Y4-kNQtH64Pvy77VS_MKw4",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${inter.variable} ${unbounded.variable} ${jetbrains.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
