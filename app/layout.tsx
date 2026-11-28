import type { Metadata } from "next";
import { Barlow, Barlow_Condensed, Martian_Mono, Mukta } from "next/font/google";
import "./globals.css";
import { TopRail } from "@/components/shell/TopRail";
import { StoreSync } from "@/components/shell/StoreSync";
import { CommandPalette } from "@/components/shell/CommandPalette";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const martian = Martian_Mono({
  variable: "--font-martian",
  subsets: ["latin"],
});

const mukta = Mukta({
  variable: "--font-mukta",
  subsets: ["devanagari", "latin"],
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  title: "Karkhana AI",
  description:
    "An agentic operating layer for India's MSME factories: machine health, evidence-based diagnosis, costed repair decisions and factory growth planning.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${barlowCondensed.variable} ${martian.variable} ${mukta.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <StoreSync />
        <TopRail />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <CommandPalette />
      </body>
    </html>
  );
}
