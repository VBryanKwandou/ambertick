"use client";
import { useRouter } from "next/navigation";
import { BotForm } from "@/components/dash/BotForm";

export default function NewBot() {
  const router = useRouter();
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">New bot</h1>
          <p>Pick a token and a strategy. The preview reruns the strategy on about a month of real 15-minute candles each time you change a setting.</p>
        </div>
      </div>
      <BotForm onSaved={(id) => router.push(`/app/bots/${id}`)} />
    </>
  );
}
