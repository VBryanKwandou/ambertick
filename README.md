# Ambertick paper run state

This branch holds one file, `paper-run.json`, written by the scheduled workflow `.github/workflows/paper.yml` on `main`.
Each commit is one round: the bot read the closed 15-minute candle for ten Solana tokens, filled paper trades at live prices
adjusted by the Jupiter-quoted cost, and sealed each decision on Solana devnet. The dashboard page `/app/paper` reads this file.
