// Pure calculations: no DOM access, so they can be tested with `node --test`.

function offlinePct(club) {
  return (club.std_offline / club.avg_carry) * 100;
}

// Carry gap from each row to the row below it, in the order given
function carryGaps(clubs) {
  return clubs.map((c, i) => (clubs[i + 1] ? +(c.avg_carry - clubs[i + 1].avg_carry).toFixed(1) : null));
}

function missStats(shots) {
  const biggestMiss = shots.reduce((w, s) => (Math.abs(s.offline_yds) > Math.abs(w.offline_yds) ? s : w), shots[0]);
  const missDir = biggestMiss.offline_yds < 0 ? "Left" : (biggestMiss.offline_yds > 0 ? "Right" : "Center");
  const share = test => Math.round((shots.filter(test).length / shots.length) * 100);
  return {
    biggestMiss,
    missDir,
    leftPct: share(s => s.offline_yds < -2),
    rightPct: share(s => s.offline_yds > 2)
  };
}

function countInside(shots, corridor) {
  return shots.filter(s => Math.abs(s.offline_yds) <= corridor).length;
}

// Tightest and widest clubs by offline % of carry, skipping tiny samples when possible
function rankClubs(clubs, minSample) {
  const eligible = clubs.filter(c => c.shots >= minSample && c.avg_carry > 0);
  const pool = eligible.length ? eligible : clubs.filter(c => c.shots >= 2 && c.avg_carry > 0);
  if (!pool.length) return { tightest: null, widest: null };
  return {
    tightest: pool.reduce((a, b) => (offlinePct(a) < offlinePct(b) ? a : b)),
    widest: pool.reduce((a, b) => (offlinePct(a) > offlinePct(b) ? a : b))
  };
}

if (typeof module !== "undefined") {
  module.exports = { offlinePct, carryGaps, missStats, countInside, rankClubs };
}
