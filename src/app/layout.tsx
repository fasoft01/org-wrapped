import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono, Sofia_Sans_Condensed } from "next/font/google";
import "./globals.css";

const sofia = Sofia_Sans_Condensed({ variable: "--font-sofia", subsets: ["latin"], weight: ["700", "900"] });
const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: "Org Wrapped", template: "%s · Org Wrapped" },
  description: "Your team's year in code, wrapped. Self-hosted GitHub stats and year-in-review stories for your organization.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f2ea" },
    { media: "(prefers-color-scheme: dark)", color: "#121110" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${sofia.variable} ${instrument.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
