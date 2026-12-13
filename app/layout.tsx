import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/components/Wallet";
import { SiteHeader } from "@/components/SiteHeader";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://ambertick.vercel.app"),
  title: "Ambertick: 15-minute Solana signals that know when to skip",
  description:
    "Ambertick reads 15-minute Solana candles from CoinGecko, prices every swap on Jupiter, and only signals a buy when the move beats the cost. Non-custodial: you sign every trade.",
  openGraph: {
    title: "Ambertick",
    description: "15-minute Solana signals that know when to skip.",
    images: ["/og.png"],
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d1524" },
    { media: "(prefers-color-scheme: light)", color: "#edf1f6" },
  ],
};

const themeBoot = `try{var t=localStorage.getItem('ambertick-theme');if(!t){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}`;

const translateBoot = `window.googleTranslateElementInit=function(){new google.translate.TranslateElement({pageLanguage:'en',autoDisplay:false},'google_translate_element')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${bricolage.variable} ${manrope.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <a href="#main" className="sr-only">
          Skip to content
        </a>
        <WalletProvider>
          <SiteHeader />
          <main id="main">{children}</main>
        </WalletProvider>
        <div id="google_translate_element" hidden />
        <Script id="gt-init" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: translateBoot }} />
        <Script src="https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit" strategy="lazyOnload" />
      </body>
    </html>
  );
}
