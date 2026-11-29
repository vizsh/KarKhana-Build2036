import type { Metadata } from "next";
import { Barlow_Condensed, Geist, Geist_Mono, Mukta } from "next/font/google";
import "./globals.css";
import { TopRail } from "@/components/shell/TopRail";
import { StoreSync } from "@/components/shell/StoreSync";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { AgentFeed } from "@/components/shell/AgentFeed";
import { Autopilot } from "@/components/demo/Autopilot";
import { DemoBar, SessionBoot } from "@/components/shell/RoleGate";
import { AskPanel } from "@/components/assistant/AskPanel";
import { Copilot } from "@/components/assistant/Copilot";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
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
      className={`${geist.variable} ${barlowCondensed.variable} ${geistMono.variable} ${mukta.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <StoreSync />
        <TopRail />
        <DemoBar />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <CommandPalette />
        <AgentFeed />
        <Autopilot />
        <SessionBoot />
        <AskPanel />
        <Copilot />
      </body>
    </html>
  );
}
