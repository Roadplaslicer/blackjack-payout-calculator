#!/usr/bin/env node
"use strict";
const B = require("../src/payout.js");

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : def;
}

const bet = Number(arg("bet", 25));
const hands = Number(arg("hands", 60));
const edge = Number(arg("edge", 0.4));
const decks = Number(arg("decks", 6));
const ratios = ["3:2", "7:5", "6:5", "1:1"];

console.log("Bet " + bet + ", " + hands + " hands an hour, " + decks + " decks, base edge " + edge + "% at 3:2\n");
console.log("ratio  natural wins  extra edge  total edge  extra per hour  total per hour");
for (const r of ratios) {
  const win = bet * B.parseRatio(r).value;
  const extra = B.edgeCost(decks, r);
  const total = edge + extra;
  console.log(
    r.padEnd(6) + " " + win.toFixed(2).padStart(12) + "  " + (extra.toFixed(2) + "%").padStart(10) + "  " +
    (total.toFixed(2) + "%").padStart(10) + "  " + B.hourlyLoss(extra, bet, hands).toFixed(2).padStart(14) + "  " +
    B.hourlyLoss(total, bet, hands).toFixed(2).padStart(14)
  );
}
