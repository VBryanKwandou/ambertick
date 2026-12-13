import type { Metadata } from "next";
import { Sidebar } from "@/components/dash/Sidebar";
import { BotRunner } from "@/components/BotRunner";

export const metadata: Metadata = {
  title: "Dashboard | Ambertick",
  description: "Run non-custodial 15-minute bots on Solana tokens: signals, backtests, paper trading, Jupiter swaps and devnet receipts.",
};

export default function DashLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dash">
      <Sidebar />
      <div className="dash-main">{children}</div>
      <BotRunner />
    </div>
  );
}
