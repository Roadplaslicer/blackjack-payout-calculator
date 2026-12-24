# Blackjack payout calculator

A blackjack payout calculator turns the ratio printed on the table into money. A natural pays 3:2 or 6:5, a win after a double or split pays 1:1 on the money out, insurance pays 2:1, and the 6:5 table costs about 1.36 percentage points of extra house edge in a six-deck game. This repository is a small JavaScript library, a command line tool and a one-file widget that work all of it out, with tests.

![Blackjack payout calculator: 3:2 vs 6:5 per hour](assets/banner.webp)

```bash
git clone https://github.com/Roadplaslicer/blackjack-payout-calculator
cd blackjack-payout-calculator
npm test
node bin/bjpay.js --bet 25 --hands 60 --decks 6 --edge 0.4
```

No dependencies, Node 18 or newer. For the longer walkthrough with a live calculator, see the [blackjack payout calculator page](https://roadplaslicer.github.io/slot-rtp-data/blackjack-payout-calculator/?utm_source=github&utm_medium=readme&utm_campaign=Roadplaslicer).

## 3:2 vs 6:5 blackjack payout math

Winnings on a natural are the bet times the ratio. The stake comes back on top.

| Bet | 3:2 wins | 6:5 wins |
|---|---|---|
| $5 | $7.50 | $6.00 |
| $10 | $15.00 | $12.00 |
| $15 | $22.50 | $18.00 |
| $25 | $37.50 | $30.00 |

Every other winning hand pays 1:1. A doubled hand risks two bets and wins or loses two. Each half of a split is its own bet. An ace and a ten on a split hand counts as 21, not as a natural, so it pays 1:1. Nevada's [rules of play for a live blackjack game](https://www.gaming.nv.gov/siteassets/content/divisions/enforcement/rules-of-play/All_Bets_Blackjack_Live_Rules_of_Play.pdf) and the [Washington State Gambling Commission's blackjack description](https://wsgc.wa.gov/sites/default/files/2024-03/Blackjack%20Game%20and%20Special%20bets%20-%20Description_WA-specific_v1.0.1.pdf) both say so. Both also list insurance at 2:1. Tables differ, so the library takes the natural's ratio as an option and does not guess.

Amounts are in cents so nothing drifts. A $15 bet at 3:2 wins 2250 cents. Tables that pay in whole dollars round, and the rounding changes the answer:

```js
const B = require("./src/payout.js");
B.winnings(1500, "3:2");          // 2250
B.winnings(1500, "3:2", "down");  // 2200
```

### A whole round: split, double, insurance

```js
B.settleRound({
  hands: [
    { bet: 1000, outcome: "win", doubled: true, fromSplit: true },
    { bet: 1000, outcome: "lose", fromSplit: true }
  ],
  insurance: 500,
  dealerBlackjack: false
});
// { hands: [ 2000, -1000 ], insurance: -500, total: 500 }
```

The doubled half wins $20, the other half loses $10, and the $5 insurance bet is lost because the dealer had no natural, so the round nets $5. Outcomes are `win`, `lose`, `push`, `blackjack` and `surrender`. Surrender hands back half the bet. Insurance is capped at half the first bet.

## What 6:5 costs per hand and per hour

On every natural the dealer doesn't match, 6:5 pays 1.2 bets instead of 1.5, a loss of 0.3 of a bet. The extra house edge is 0.3 times how often that happens. The odds come straight from counting cards in an n-deck shoe:

- You are dealt an ace and a ten-value card: 2 × (4n) × (16n) / (52n × (52n − 1)).
- The dealer is dealt one too, from the shoe without your two cards: 2 × (4n − 1) × (16n − 1) / ((52n − 2) × (52n − 3)). That hand is a push and pays no bonus.

| Decks | Natural for you | Natural the dealer doesn't match | Extra edge at 6:5 |
|---|---|---|---|
| 1 | 4.83% | 4.65% | 1.395 points |
| 2 | 4.78% | 4.58% | 1.373 points |
| 4 | 4.76% | 4.54% | 1.363 points |
| 6 | 4.75% | 4.53% | 1.360 points |
| 8 | 4.75% | 4.53% | 1.358 points |

A natural comes up about once in 21 hands. The single-deck figure of 1.395 rounds to the 1.39 that the [Wizard of Odds rule table](https://wizardofodds.com/games/blackjack/) lists for 6:5.

The hourly cost is edge × bet × hands per hour. `node bin/bjpay.js --bet 10 --hands 60 --decks 6` with a base edge of 0.40% prints:

```
ratio  natural wins  extra edge  total edge  extra per hour  total per hour
3:2           15.00       0.00%       0.40%            0.00            2.40
7:5           14.00       0.45%       0.85%            2.72            5.12
6:5           12.00       1.36%       1.76%            8.16           10.56
1:1           10.00       2.27%       2.67%           13.60           16.00
```

These are averages over many hands. In one evening the swings are much bigger than the difference between the rows.

## Even money and insurance

When you hold a natural and the dealer shows an ace, the chance the hole card is a ten is (16n − 1) / (52n − 3), because your own ace and ten are out. For six decks that is 30.74%. In units of your bet:

| Choice | 3:2 table | 6:5 table |
|---|---|---|
| Even money (paid 1:1 now) | 1.000 | 1.000 |
| Insurance bet | 1.000 | 0.792 |
| Decline both | 1.039 | 0.831 |

At 3:2 even money and insurance are the same thing, and declining is slightly better. At 6:5 declining is worth less than the flat even-money payment, so the usual advice to skip even money does not hold there. `evNaturalVsAce(decks, ratio)` returns these numbers. A plain insurance bet, with no knowledge of your own cards, loses 7.4% of the stake in six decks and 5.9% with one deck (`evInsuranceBet`).

## Inputs

| Function | What it takes | Returns |
|---|---|---|
| `parseRatio("6:5")` | `3:2`, `3-2`, `3/2`, `3 to 2` or a number | `{num, den, value}` |
| `winnings(bet, ratio, rounding)` | cents; `exact`, `down`, `up`, `nearest` | winnings in cents |
| `settleHand(hand, {blackjack, rounding})` | one hand | net in cents |
| `settleRound(round, opts)` | hands, insurance, `dealerBlackjack` | per hand, insurance, total |
| `pPlayerNatural(decks)`, `pPaidNatural(decks)` | decks | probability |
| `edgeCost(decks, ratio, baseline)` | baseline defaults to 3:2 | percentage points |
| `hourlyLoss(edge%, bet, hands)` | | currency per hour |

The command line takes `--bet`, `--hands`, `--decks` and `--edge`. The base edge is the house edge of your table at 3:2, with its own rules (decks, soft 17, doubling, surrender). The default of 0.40 is a typical six-deck game where the dealer stands on soft 17. Replace it with your table's figure.

## Web widget

Open `widget/index.html` in a browser. It uses the same `src/payout.js`, with no build step, and shows the table above plus a bar chart of the loss per hour for 3:2, 7:5, 6:5 and 1:1.

## Where the probabilities come from

Everything in the probability section is counting, not simulation. `npm test` also deals 400,000 hands from a shuffled six-deck shoe with a fixed seed and checks that the share of naturals lands within 0.2 points of the closed form. The shoe is assumed to be fresh with no cards removed before the deal. Mid-shoe, the numbers change with what has been played, which is the whole idea of counting.

`npm test` prints 14 passing tests.

## FAQ

### How do you calculate a 3:2 blackjack payout?

Multiply the bet by 1.5 for the winnings, then the stake comes back. A $20 bet wins $30 and you collect $50.

### How much does 6:5 blackjack cost per hour?

Add the extra edge to your table's edge and multiply by bet and hands. In six decks it is 0.0136 × bet × hands, so $10 a hand at 60 hands an hour is about $8.16 an hour on top of what 3:2 would cost.

### Does a 21 after a split pay 3:2?

No. An ace and a ten on a split hand is a plain 21 and pays 1:1 under the rules linked above.

### Should you take even money at a 6:5 table?

The sums say yes. Declining is worth 0.831 of a bet against 1.000 for even money. At 3:2 declining is worth 1.039, so skipping is better.

### Does the payout change how often you win?

No. It changes what a natural pays, not the number of hands you win.

---

18+. Blackjack has a house edge at every table, and no payout or betting system changes that. Set a budget before you play and stop when it is gone.

Updated 24 December 2026. Code is MIT licensed, see [LICENSE](LICENSE).
