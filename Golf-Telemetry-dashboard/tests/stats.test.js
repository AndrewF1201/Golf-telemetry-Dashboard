const test = require("node:test");
const assert = require("node:assert");
const { carryGaps, missStats, countInside, rankClubs, purestStrike, smashGapText, numbersCsv, playText } = require("../frontend/static/stats.js");

test("gaps follow the row order shown in the table", () => {
  assert.deepStrictEqual(carryGaps([{ avg_carry: 130.2 }, { avg_carry: 99.4 }, { avg_carry: 95.8 }]), [30.8, 3.6, null]);
});

test("miss split ignores shots within 2 yards of centre", () => {
  const stats = missStats([-10, -1, 1, 30].map(offline_yds => ({ offline_yds })));
  assert.deepStrictEqual([stats.leftPct, stats.rightPct, stats.missDir], [25, 25, "Right"]);
});

test("corridor count includes the edge", () => {
  assert.strictEqual(countInside([{ offline_yds: -20 }, { offline_yds: 21 }], 20), 1);
});

test("clubs are ranked relative to carry, ignoring small samples", () => {
  const clubs = [
    { club: "driver", shots: 20, avg_carry: 200, std_offline: 16 },
    { club: "wedge", shots: 20, avg_carry: 100, std_offline: 10 },
    { club: "rare", shots: 2, avg_carry: 150, std_offline: 1 }
  ];
  const { tightest, widest } = rankClubs(clubs, 8);
  assert.deepStrictEqual([tightest.club, widest.club], ["driver", "wedge"]);
});

test("purest strike needs to be near the target line", () => {
  const points = [
    { smash: 1.4, carry_yds: 150, offline_yds: 40 },
    { smash: 1.3, carry_yds: 150, offline_yds: 2 }
  ];
  assert.strictEqual(purestStrike([{ club: "7i", shots: 10, avg_smash: 1.3, points }], 8).smash, 1.3);
});

test("smash is compared with the club's own target", () => {
  assert.strictEqual(smashGapText("P790 9i", 1.10), "1.29 (-0.19)");
  assert.strictEqual(smashGapText("MG5 48", 0.93), "1.21 est. (-0.28)");
});

test("exported numbers can't run as spreadsheet formulas", () => {
  const csv = numbersCsv([{ club: "=SUM(A1)", number: 150, low: 144, high: 156, safe_carry: 147, measure: "carry", solid_shots: 9 }], 8);
  assert.strictEqual(csv.split("\n")[1], '"\'=SUM(A1)","150","carry","147","144","156","9"');
});

test("no number to play until there are enough solid shots", () => {
  assert.strictEqual(playText({ number: 180, solid_shots: 5 }, 8), "needs 3 more shots");
  assert.strictEqual(playText({ number: 132, solid_shots: 19 }, 8), "132");
});
