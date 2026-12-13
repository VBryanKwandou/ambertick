import { Board } from "@/components/Board";

export default function SignalsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Live signals</h1>
          <p>Every token on 15-minute candles from CoinGecko, priced against a live Jupiter quote. Paper-trade by hand or sign a real swap.</p>
        </div>
      </div>
      <Board embedded />
    </>
  );
}
