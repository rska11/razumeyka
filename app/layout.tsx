import type { Metadata } from "next";
import "./globals.css";
import "./mentalnaya-arifmetika/mental.css";
import { Providers } from "./providers";
import { CookieConsent } from "@/components/CookieConsent.jsx";
import { YandexMetrika } from "@/components/analytics/YandexMetrika.jsx";

export const metadata: Metadata = {
  metadataBase: new URL("https://znayton.ru"),
  title: {
    default: "Знайтон — онлайн-платформа для развития детей от 3 лет",
    template: "%s — Знайтон",
  },
  description:
    "Онлайн-платформа для развития детей от 3 лет. Правополушарное рисование, ментальная арифметика и подготовка к школе. Первые уроки бесплатно.",
  keywords: [
    "онлайн школа для детей",
    "онлайн-платформа для детей",
    "развивающая платформа для детей",
    "ментальная арифметика онлайн",
    "подготовка к школе онлайн",
    "развитие детей от 3 лет",
    "правополушарное рисование",
    "Знайтон",
  ],
  applicationName: "Знайтон",
  verification: {
    yandex: "971c0aad8fe0761f",
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "Знайтон",
    url: "https://znayton.ru",
    title: "Знайтон — онлайн-платформа для развития детей от 3 лет",
    description:
      "Правополушарное рисование, ментальная арифметика и подготовка к школе онлайн. Самостоятельные уроки-игры, первые уроки бесплатно.",
    images: [{ url: "/images/og.png", width: 1200, height: 630, alt: "Знайтон — онлайн-платформа для развития детей от 3 лет" }],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        <Providers>{children}</Providers>
        <CookieConsent />
        {process.env.NODE_ENV === "production" && <YandexMetrika />}
      </body>
    </html>
  );
}
