const test = require("node:test");
const assert = require("node:assert");
const { carryGaps, missStats, countInside, rankClubs } = require("../frontend/static/stats.js");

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
