// Pure calculations: no DOM access, so they can be tested with `node --test`.

// Smash factor targets. Driver to PW: TrackMan PGA Tour averages.
// Wedges past PW have no published figure here, so those three are estimates.
const SMASH_TARGETS = {
  "QI4D": 1.49, "Rogue ST DR": 1.49, "Stealth 2 3W": 1.47, "Qi35 5 Wood": 1.47,
  "Paradym 4H": 1.47, "P790 4 Iron": 1.44, "P790 5i": 1.41, "P790 6i": 1.39,
  "P790 7i": 1.34, "P790 8i": 1.33, "P790 9i": 1.29, "P790 PW": 1.24,
  "MG5 48": 1.21, "MG5 52": 1.17, "Vokey 52": 1.17, "MG5 58": 1.12
};
const ESTIMATED_TARGETS = ["MG5 48", "MG5 52", "Vokey 52", "MG5 58"];

// Compare a smash factor with the club's target; null when either is unknown
function smashGap(club, smash) {
  const target = SMASH_TARGETS[club];
  if (!target || smash == null) return null;
  return { target, diff: +(smash - target).toFixed(2), estimated: ESTIMATED_TARGETS.includes(club) };
}

function smashGapText(club, smash) {
  const g = smashGap(club, smash);
  if (!g) return "No target";
  return g.target.toFixed(2) + (g.estimated ? " est." : "") + " (" + (g.diff > 0 ? "+" : "") + g.diff.toFixed(2) + ")";
}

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

// Highest smash relative to that club's average, among shots within 5% of carry of the target line.
// Falls back to the straightest shot. Clubs under minSample are skipped when possible.
function purestStrike(clubs, minSample) {
  const eligible = clubs.filter(c => c.shots >= minSample);
  const shots = [];
  (eligible.length ? eligible : clubs).forEach(c => c.points.forEach(p => {
    if (p.smash && c.avg_smash && p.carry_yds > 0) {
      shots.push(Object.assign({}, p, {
        club: c.club,
        relSmash: p.smash / c.avg_smash,
        offPct: (Math.abs(p.offline_yds) / p.carry_yds) * 100
      }));
    }
  }));
  if (!shots.length) return null;
  const straight = shots.filter(s => s.offPct <= 5);
  return straight.length
    ? straight.reduce((a, b) => (b.relSmash > a.relSmash ? b : a))
    : shots.reduce((a, b) => (b.offPct < a.offPct ? b : a));
}

// A number is only offered once there are enough solid shots behind it
function playText(y, minSample) {
  const missing = minSample - y.solid_shots;
  return missing > 0 ? "needs " + missing + " more shot" + (missing > 1 ? "s" : "") : String(y.number);
}

// Club numbers as CSV. Text that a spreadsheet would run as a formula is quoted out.
function numbersCsv(yardages, minSample) {
  const cell = value => {
    const text = String(value).replace(/^[=+\-@]/, "'$&");
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const rows = yardages.map(y => {
    const ready = y.solid_shots >= minSample;
    return [y.club, playText(y, minSample), y.measure, ready ? y.safe_carry : "", y.low, y.high, y.solid_shots];
  });
  return [["Club", "Play", "Measure", "To clear (carry)", "Lowest", "Farthest", "Solid shots"], ...rows]
    .map(row => row.map(cell).join(",")).join("\n") + "\n";
}

if (typeof module !== "undefined") {
  module.exports = { offlinePct, carryGaps, missStats, countInside, rankClubs, purestStrike, smashGap, smashGapText, numbersCsv, playText };
}
