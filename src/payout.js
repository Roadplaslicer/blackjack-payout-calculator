(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BJPayout = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** "3:2" -> {num: 3, den: 2}. Also accepts "3-2", "3/2", "3 to 2" and plain numbers (1.5). */
  function parseRatio(input) {
    if (typeof input === "number") {
      if (!(input > 0)) throw new RangeError("ratio must be positive");
      return { num: Math.round(input * 1000), den: 1000, value: input };
    }
    const m = String(input).trim().match(/^(\d+(?:\.\d+)?)\s*(?::|-|\/|to)\s*(\d+(?:\.\d+)?)$/i);
    if (!m) throw new SyntaxError("cannot read ratio: " + input);
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (!(num > 0) || !(den > 0)) throw new RangeError("ratio parts must be positive");
    return { num, den, value: num / den };
  }

  function toCents(x) {
    return Math.round(x * 100);
  }

  /**
   * Winnings (not counting the returned stake) in cents for a bet in cents.
   * rounding: "exact" keeps fractions of a cent, "down" / "nearest" / "up" round to whole dollars
   * for tables that cannot pay in smaller chips. Odd bets are where the rounding matters.
   */
  function winnings(betCents, ratio, rounding) {
    const r = parseRatio(ratio);
    const raw = (betCents * r.num) / r.den;
    switch (rounding || "exact") {
      case "exact": return raw;
      case "down": return Math.floor(raw / 100) * 100;
      case "up": return Math.ceil(raw / 100) * 100;
      case "nearest": return Math.round(raw / 100) * 100;
      default: throw new RangeError("unknown rounding: " + rounding);
    }
  }

  /**
   * Net result in cents of one hand.
   * hand: { bet, outcome, doubled, fromSplit }
   * outcome: "win" | "lose" | "push" | "blackjack" | "surrender"
   * A blackjack on a split hand is only 21, so it pays 1:1.
   * Surrender gives back half the bet (late surrender, before the player acts).
   */
  function settleHand(hand, opts) {
    const o = Object.assign({ blackjack: "3:2", rounding: "exact" }, opts);
    const bet = hand.bet;
    const stake = hand.doubled ? bet * 2 : bet;
    switch (hand.outcome) {
      case "win": return stake;
      case "lose": return -stake;
      case "push": return 0;
      case "surrender": return -bet / 2;
      case "blackjack":
        if (hand.doubled) throw new Error("a natural cannot be doubled");
        if (hand.fromSplit) return bet;
        return winnings(bet, o.blackjack, o.rounding);
      default: throw new Error("unknown outcome: " + hand.outcome);
    }
  }

  /**
   * One round. round = { hands: [...], insurance: bet in cents or 0, dealerBlackjack: bool }
   * Returns total net in cents and the net of each hand and of the insurance side bet.
   * Insurance is capped at half the first hand's bet and pays 2:1.
   */
  function settleRound(round, opts) {
    const hands = round.hands.map(function (h) { return settleHand(h, opts); });
    let ins = 0;
    if (round.insurance) {
      const cap = round.hands[0].bet / 2;
      if (round.insurance > cap) throw new RangeError("insurance is limited to half the bet");
      ins = round.dealerBlackjack ? round.insurance * 2 : -round.insurance;
    }
    return { hands: hands, insurance: ins, total: hands.reduce(function (a, b) { return a + b; }, 0) + ins };
  }

  // ---- probabilities, exact for an n-deck shoe, no cards removed besides the ones named ----

  /** P(player's first two cards are a natural) in a shoe of n decks. */
  function pPlayerNatural(decks) {
    const n = decks, N = 52 * n;
    return (2 * (4 * n) * (16 * n)) / (N * (N - 1));
  }

  /** P(dealer natural | player has a natural): the player's A and ten are already out of the shoe. */
  function pDealerNaturalGivenPlayer(decks) {
    const n = decks, a = 4 * n - 1, t = 16 * n - 1, N = 52 * n - 2;
    return (2 * a * t) / (N * (N - 1));
  }

  /** P(a natural that the dealer does not match), the hands where the blackjack bonus is actually paid. */
  function pPaidNatural(decks) {
    return pPlayerNatural(decks) * (1 - pDealerNaturalGivenPlayer(decks));
  }

  /** P(hole card is a ten | dealer shows an ace and you hold a natural). */
  function pTenUnderAce(decks) {
    const n = decks;
    return (16 * n - 1) / (52 * n - 3);
  }

  /** P(hole card is a ten | dealer shows an ace, your own cards unknown to the maths). */
  function pTenUnderAceBlind(decks) {
    const n = decks;
    return (16 * n) / (52 * n - 1);
  }

  /**
   * How many percentage points of house edge a blackjack payout adds relative to a baseline payout.
   * Paying less than the baseline gives a positive number.
   */
  function edgeCost(decks, ratio, baseline) {
    const diff = parseRatio(baseline || "3:2").value - parseRatio(ratio).value;
    return diff * pPaidNatural(decks) * 100;
  }

  /** Average money lost per hour for a flat bet: edge in percent, bet in currency units. */
  function hourlyLoss(edgePercent, bet, handsPerHour) {
    return (edgePercent / 100) * bet * handsPerHour;
  }

  /**
   * Expected value, in units of the original bet, of the three choices when you hold a natural
   * and the dealer shows an ace.
   */
  function evNaturalVsAce(decks, ratio) {
    const q = pTenUnderAce(decks);
    const bonus = parseRatio(ratio).value;
    return {
      dealerBlackjack: q,
      decline: (1 - q) * bonus,
      evenMoney: 1,
      insurance: q * 1 + (1 - q) * (bonus - 0.5)
    };
  }

  /** Expected value per unit of an insurance side bet, from the player's point of view (no knowledge of own cards). */
  function evInsuranceBet(decks) {
    const q = pTenUnderAceBlind(decks);
    return q * 2 - (1 - q);
  }

  return {
    parseRatio: parseRatio, toCents: toCents, winnings: winnings, settleHand: settleHand, settleRound: settleRound,
    pPlayerNatural: pPlayerNatural, pDealerNaturalGivenPlayer: pDealerNaturalGivenPlayer, pPaidNatural: pPaidNatural,
    pTenUnderAce: pTenUnderAce, pTenUnderAceBlind: pTenUnderAceBlind, edgeCost: edgeCost, hourlyLoss: hourlyLoss,
    evNaturalVsAce: evNaturalVsAce, evInsuranceBet: evInsuranceBet
  };
});
