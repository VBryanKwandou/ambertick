import type { Metadata } from "next";
import { Deck } from "./Deck";

export const metadata: Metadata = {
  title: "Ambertick: pitch deck",
  description: "Why most 15-minute Solana signals lose to the swap cost, and how Ambertick checks the cost first.",
};

export default function DeckPage() {
  return <Deck />;
}
