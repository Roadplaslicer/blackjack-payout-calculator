"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../src/payout.js");

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + " vs " + b);

test("ratio parsing", () => {
  assert.equal(B.parseRatio("3:2").value, 1.5);
  assert.equal(B.parseRatio("6-5").value, 1.2);
  assert.equal(B.parseRatio("3 to 2").value, 1.5);
  assert.equal(B.parseRatio(1.2).value, 1.2);
  assert.throws(() => B.parseRatio("abc"));
  assert.throws(() => B.parseRatio("0:2"));
});

test("natural pays 3:2 and 6:5 on a $20 bet", () => {
  assert.equal(B.settleHand({ bet: 2000, outcome: "blackjack" }), 3000);
  assert.equal(B.settleHand({ bet: 2000, outcome: "blackjack" }, { blackjack: "6:5" }), 2400);
});

test("odd bets: $15 at 3:2 and $10 at 6:5", () => {
  assert.equal(B.winnings(1500, "3:2"), 2250);
  assert.equal(B.winnings(1500, "3:2", "down"), 2200);
  assert.equal(B.winnings(1500, "3:2", "up"), 2300);
  assert.equal(B.winnings(500, "6:5"), 600);
  assert.equal(B.winnings(1000, "6:5"), 1200);
});

test("double, split and surrender", () => {
  assert.equal(B.settleHand({ bet: 1000, outcome: "win", doubled: true }), 2000);
  assert.equal(B.settleHand({ bet: 1000, outcome: "lose", doubled: true }), -2000);
  assert.equal(B.settleHand({ bet: 1000, outcome: "surrender" }), -500);
  assert.equal(B.settleHand({ bet: 1000, outcome: "blackjack", fromSplit: true }), 1000);
  assert.throws(() => B.settleHand({ bet: 1000, outcome: "blackjack", doubled: true }));
});

test("round with a split, a double on one half, and insurance", () => {
  const r = B.settleRound({
    hands: [
      { bet: 1000, outcome: "win", doubled: true, fromSplit: true },
      { bet: 1000, outcome: "lose", fromSplit: true }
    ],
    insurance: 500,
    dealerBlackjack: false
  });
  assert.deepEqual(r, { hands: [2000, -1000], insurance: -500, total: 500 });
});

test("insurance pays 2:1 and offsets a lost natural-less hand", () => {
  const r = B.settleRound({ hands: [{ bet: 1000, outcome: "lose" }], insurance: 500, dealerBlackjack: true });
  assert.equal(r.total, 0);
  assert.throws(() => B.settleRound({ hands: [{ bet: 1000, outcome: "lose" }], insurance: 600, dealerBlackjack: true }));
});

test("even money equals insurance at 3:2", () => {
  const ev = B.evNaturalVsAce(6, "3:2");
  close(ev.insurance, ev.evenMoney);
  assert.ok(ev.decline > 1.03 && ev.decline < 1.04);
});

test("at 6:5 declining is worse than even money", () => {
  const ev = B.evNaturalVsAce(6, "6:5");
  assert.ok(ev.decline < ev.evenMoney);
  assert.equal(ev.decline.toFixed(3), "0.831");
  assert.equal(ev.insurance.toFixed(3), "0.792");
});

test("natural probability in six decks is 4608 / 97032", () => {
  close(B.pPlayerNatural(6), 4608 / 97032);
  assert.equal((B.pPlayerNatural(6) * 100).toFixed(3), "4.749");
  assert.equal((B.pPaidNatural(6) * 100).toFixed(3), "4.532");
});

test("one deck: 128/2652 natural", () => {
  close(B.pPlayerNatural(1), 128 / 2652);
});

test("6:5 edge cost matches the published 1.39 for one deck and 1.36 for six", () => {
  assert.equal(B.edgeCost(1, "6:5").toFixed(2), "1.39");
  assert.equal(B.edgeCost(6, "6:5").toFixed(2), "1.36");
  assert.equal(B.edgeCost(6, "7:5").toFixed(2), "0.45");
  assert.equal(B.edgeCost(6, "1:1").toFixed(2), "2.27");
  assert.equal(B.edgeCost(6, "3:2"), 0);
});

test("hourly loss", () => {
  assert.equal(B.hourlyLoss(1.76, 25, 60).toFixed(2), "26.40");
});

test("insurance bet loses about 7.4% in six decks, 5.9% in one", () => {
  assert.equal((-B.evInsuranceBet(6) * 100).toFixed(1), "7.4");
  assert.equal((-B.evInsuranceBet(1) * 100).toFixed(1), "5.9");
});

test("a seeded shuffle agrees with the closed form (six decks, 400k deals)", () => {
  let s = 12345;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const decks = 6, N = 52 * decks;
  const shoe = [];
  for (let i = 0; i < N; i++) shoe.push((i % 13) === 0 ? 11 : Math.min(10, (i % 13) + 1));
  let naturals = 0, paid = 0;
  const deals = 400000;
  for (let d = 0; d < deals; d++) {
    for (let k = 0; k < 4; k++) { const j = k + Math.floor(rnd() * (N - k)); [shoe[k], shoe[j]] = [shoe[j], shoe[k]]; }
    const nat = (a, b) => a + b === 21;
    if (nat(shoe[0], shoe[2])) { naturals++; if (!nat(shoe[1], shoe[3])) paid++; }
  }
  assert.ok(Math.abs(naturals / deals - B.pPlayerNatural(6)) < 0.002);
  assert.ok(Math.abs(paid / deals - B.pPaidNatural(6)) < 0.002);
});
