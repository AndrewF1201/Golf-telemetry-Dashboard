const MIN_SAMPLE = 8; // Clubs under 8 shots get greyed out so small samples don't skew averages

const CLUB_COLORS = ["#e879f9", "#4ade80", "#facc15", "#ffffff", "#fb923c", "#a3e635"];

const CLUB_LOFT_ORDER = {
  "QI4D": 1, "Rogue ST DR": 2, "Stealth 2 3W": 3, "Qi35 5 Wood": 4,
  "Paradym 4H": 5, "P790 4 Iron": 6, "P790 5i": 7, "P790 6i": 8,
  "P790 7i": 9, "P790 8i": 10, "P790 9i": 11, "P790 PW": 12,
  "MG5 48": 13, "Vokey 52": 14, "MG5 52": 14, "MG5 58": 15
};

const CLUB_IMAGES = {
  "QI4D": "/images/qi4d.jpg",
  "Stealth 2 3W": "/images/Stealth%202%203%20wood.jpeg",
  "Qi35 5 Wood": "/images/qi35%205%20wood.jpeg",
  "Paradym 4H": "/images/4%20hybrid%20callway.jpeg",
  "P790 4 Iron": "/images/P%20790%20.jpeg",
  "P790 5i": "/images/P%20790%20.jpeg",
  "P790 6i": "/images/P%20790%20.jpeg",
  "P790 8i": "/images/P%20790%20.jpeg",
  "P790 9i": "/images/P%20790%20.jpeg",
  "P790 PW": "/images/P%20790%20.jpeg",
  "MG5 48": "/images/mg5%2048.jpeg",
  "Vokey 52": "/images/Vokey%2052%20.jpeg"
};

// Single source of truth for both button labels and Target math
const ADJUST = {
  wind: { none: 0, into: 5, strong: 10, down: -5 },
  lie:  { fairway: 0, rough: 5 },
  pin:  { front: 5, middle: 0, back: -5 }
};

const state = {
  clubs: [],
  sessions: [],
  sessionTrend: [],
  clubProgress: {},
  activeClub: "QI4D",
  compareClub: "NONE",
  activeSession: "",
  activeTab: "numbers",
  viewMode: "3D",
  activeShotIndex: -1,
  corridorWidth: 20,
  yardages: [],
  showIncomplete: false,
  goals: loadGoals(),
  spotlight: "worst",
  lastOutliers: null,
  demoMode: false,
  replayTimer: null
};

let targetWind = "none";
let targetLie = "fairway";
let targetPin = "middle";

function fmtSigned(n) {
  if (n > 0) return "+" + n;
  if (n < 0) return "\u2212" + Math.abs(n);
  return "0";
}

function syncAdjustLabels() {
  document.querySelectorAll("[data-adj-label]").forEach(el => {
    const [group, key] = el.dataset.adjLabel.split(".");
    if (ADJUST[group] && key in ADJUST[group]) {
      el.textContent = ADJUST[group][key] ? fmtSigned(ADJUST[group][key]) : "";
    }
  });
}

// Escape CSV text before dropping it into innerHTML
function esc(val) {
  return String(val == null ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sortClubsByLoft(clubs) {
  return clubs.slice().sort(function (a, b) {
    const orderA = CLUB_LOFT_ORDER[a.club] || 99;
    const orderB = CLUB_LOFT_ORDER[b.club] || 99;
    return orderA !== orderB ? orderA - orderB : a.club.localeCompare(b.club);
  });
}

function setTab(tab) {
  state.activeTab = tab;
  document.getElementById("tabNumbers")?.classList.toggle("active", tab === "numbers");
  document.getElementById("tabShots")?.classList.toggle("active", tab === "shots");
  document.getElementById("tabPractice")?.classList.toggle("active", tab === "practice");
  document.getElementById("tabTarget")?.classList.toggle("active", tab === "target");

  document.getElementById("viewNumbers")?.classList.toggle("active", tab === "numbers");
  document.getElementById("viewShots")?.classList.toggle("active", tab === "shots");
  document.getElementById("viewPractice")?.classList.toggle("active", tab === "practice");
  document.getElementById("viewTarget")?.classList.toggle("active", tab === "target");

  if (tab === "numbers") renderNumbers();
  if (tab === "shots") {
    document.getElementById("tableDrawer")?.classList.remove("open");
    document.getElementById("btnTable")?.classList.remove("active-pill");
    setTimeout(() => renderStage(), 0);
  }
  if (tab === "practice") renderSummary();
  if (tab === "target") renderTargetCaddy();
}

function sessionDisplayLabel() {
  return {
    ALL: "All sessions",
    LAST3: "Last 3 sessions",
    LAST30D: "Last 30 days"
  }[state.activeSession] || state.activeSession || "All sessions";
}

function renderNumbers() {
  const grid = document.getElementById("numbersGrid");
  const meta = document.getElementById("numbersMetaText");
  if (!grid) return;

  const totalSolid = state.yardages.reduce((sum, y) => sum + (y.solid_shots || 0), 0);
  const readyCount = state.yardages.filter(y => y.solid_shots >= MIN_SAMPLE).length;
  const hiddenCount = state.yardages.length - readyCount;

  if (meta) {
    meta.textContent = "Showing: " + sessionDisplayLabel() + " \u2022 " + totalSolid + " solid shots"
      + (!state.showIncomplete && hiddenCount > 0 ? " (" + hiddenCount + " incomplete hidden)" : "");
  }

  const visible = state.showIncomplete
    ? state.yardages
    : state.yardages.filter(y => y.solid_shots >= MIN_SAMPLE);

  if (!visible.length) {
    grid.innerHTML = "<p style='color:var(--muted);'>No clubs have " + MIN_SAMPLE
      + "+ solid shots in this selection yet. Toggle <b>Show incomplete</b> to view them.</p>";
    return;
  }

  const woods = visible.filter(y => y.measure === "total");
  const irons = visible.filter(y => y.measure !== "total");

  const cardHTML = y => {
    const ready = y.solid_shots >= MIN_SAMPLE;
    const missing = MIN_SAMPLE - y.solid_shots;
    const sub = ready ? ("safe carry " + y.safe_carry) : (missing + " more shot" + (missing === 1 ? "" : "s"));

    let changePill = "";
    if (ready && y.change) {
      const diff = +(y.change.to - y.change.from).toFixed(1);
      const cls = diff < 0 ? "num-pill down" : "num-pill";
      changePill = "<span class='" + cls + "'>" + (diff >= 0 ? "up " : "down ") + Math.abs(diff) + " this week</span>";
    }

    return "<button class='num-card" + (ready ? "" : " low") + "' data-open-club='" + esc(y.club) + "'>"
      + "<div class='num-head'><span class='num-club'>" + esc(y.club) + "</span>" + changePill + "</div>"
      + "<span class='num-val'>" + (ready ? y.number : "—") + "</span>"
      + "<span class='num-sub'>" + esc(sub) + "</span>"
      + "</button>";
  };

  let html = "";
  if (woods.length) {
    html += "<h3 class='numbers-group-title'>Woods and hybrid &middot; total yards</h3>"
      + "<div class='numbers-cards'>" + woods.map(cardHTML).join("") + "</div>";
  }
  if (irons.length) {
    html += "<h3 class='numbers-group-title'>Irons and wedges &middot; carry yards</h3>"
      + "<div class='numbers-cards'>" + irons.map(cardHTML).join("") + "</div>";
  }
  grid.innerHTML = html;
}

// The sum behind the number, in one row. The last cell is the answer.
function equationHTML(cells) {
  return "<div class='tc-eq' style='grid-template-columns:repeat(" + cells.length + ", minmax(0, 1fr))'>"
    + cells.map(([value, label]) => "<div><b>" + value + "</b><span>" + label + "</span></div>").join("")
    + "</div>";
}

// Where the pin, the target and each club's number sit next to each other
function distanceLineHTML(pin, pinName, target, best, alt) {
  const values = [pin, target, best.number].concat(alt ? [alt.number] : []);
  const low = Math.min(...values), high = Math.max(...values);
  const span = Math.max(high - low, 12);
  const at = v => 50 + ((v - (low + high) / 2) / span) * 44; // stays between 28% and 72%

  const label = (cls, value, text, side) =>
    "<span class='tc-line-label " + cls + " " + side + "' style='left:" + at(value) + "%'>" + esc(text) + "</span>";
  // Two labels on the same row lean away from each other so they never collide
  const pair = (cls, a, aText, b, bText) => {
    if (a === b) return label(cls, a, aText + " \u00b7 " + bText, "mid");
    return label(cls, a, aText, a < b ? "before" : "after") + label(cls, b, bText, a < b ? "after" : "before");
  };
  const clubText = c => c.club + " \u00b7 " + c.number;
  const dot = (cls, value) => "<i class='" + cls + "' style='left:" + at(value) + "%'></i>";

  const summary = pinName + " " + pin + ", target " + target + ", " + best.club + " " + best.number
    + (alt ? ", " + alt.club + " " + alt.number : "");
  return "<div class='tc-line' role='img' aria-label='" + esc(summary) + "'>"
    + "<div class='tc-line-track'></div>"
    + pair("top", pin, pinName === "Pin" ? "Pin" : pinName + " " + pin, target, "Target " + target)
    + dot("tc-mark-pin", pin) + dot("tc-mark-target", target)
    + (alt ? dot("tc-mark-alt", alt.number) : "") + dot("tc-mark-best", best.number)
    + (alt ? pair("bottom", best.number, clubText(best), alt.number, clubText(alt)) : label("bottom", best.number, clubText(best), "mid"))
    + "</div>";
}

// Distance says which club; this says where to start it
function sideHTML(y) {
  if (!y || y.miss === undefined) return "";
  if (!y.miss) return "<div class='tc-side'>No regular left or right miss. Start it at the pin.</div>";
  const other = y.miss.side === "right" ? "left" : "right";
  return "<div class='tc-side miss'>Usually finishes " + y.miss.yards + " yds " + y.miss.side
    + ". <b>Start it " + y.miss.yards + " yds " + other + ".</b></div>";
}

function renderTargetCaddy() {
  const input = document.getElementById("targetYardsInput");
  const out = document.getElementById("targetResult");
  if (!input || !out) return;

  const rangefinder = Math.max(0, Math.round(parseFloat(input.value) || 0));
  const windLieAdj = ADJUST.wind[targetWind] + ADJUST.lie[targetLie];
  const playsLike = Math.max(0, rangefinder + windLieAdj);
  const pinAdj = ADJUST.pin[targetPin];
  const aim = Math.max(0, playsLike + pinAdj);

  // Hide +5 / -5 on Pin buttons inside 80 yds (they only change shot type there)
  document.querySelectorAll(".pin-adj-num").forEach(el => {
    el.style.display = playsLike <= 80 ? "none" : "inline";
  });

  const pool = (state.yardages || []).filter(y => y.solid_shots >= MIN_SAMPLE);

  // Zone 1: Short Game / Feel Zone (<= 45 yds)
  if (playsLike <= 45) {
    out.innerHTML =
      "<div class='tc-hit-label'>Inside 45 yds</div>"
      + "<div class='tc-club'>Play by feel</div>"
      + "<div class='tc-desc'>Chip, pitch, or flop based on lie and green room</div>";
    return;
  }

  if (!pool.length) {
    out.innerHTML = "<div class='tc-desc'>Need banked club numbers (" + MIN_SAMPLE + "+ solid shots) to recommend a club.</div>";
    return;
  }

  const getNum = y => Number(y.number ?? y.play ?? y.avg_carry ?? 0);

  // Zone 2: Partial-Wedge / Pitch Zone (46–80 yds)
  if (playsLike <= 80) {
    const w58 = pool.find(y => /58/.test(y.club)) || { club: "MG5 58" };
    const w52 = pool.find(y => /52/.test(y.club)) || { club: "Vokey 52" };

    const rec = targetPin === "back"
      ? { club: w52.club, desc: "Smooth half swing, releases safely to back", altLabel: "Higher option", alt: w58.club + ", full swing" }
      : targetPin === "front"
        ? { club: w58.club, desc: "High shot, stops quickly at front", altLabel: "Easier option", alt: w52.club + ", half swing" }
        : { club: w58.club, desc: "High shot, stops quickly", altLabel: "Easier option", alt: w52.club + ", half swing" };

    out.innerHTML =
      "<div class='tc-hit-label'>Hit</div>"
      + "<div class='tc-club'>" + esc(rec.club) + "</div>"
      + "<div class='tc-desc'>" + esc(rec.desc) + "</div>"
      + (targetPin === "back" ? "" : sideHTML(pool.find(y => y.club === rec.club)))
      + equationHTML([[rangefinder, "Pin"], [fmtSigned(windLieAdj), "Wind, lie"], [playsLike, "Plays like"]])
      + "<div class='tc-alt-row'><span class='tc-alt-label'>" + esc(rec.altLabel) + "</span><span class='tc-alt-club'>" + esc(rec.alt) + "</span></div>";
    return;
  }

  // Zone 3: Full-Swing Zone (> 80 yds)
  const ranked = pool
    .map(y => ({ y, diff: Math.abs(getNum(y) - aim) }))
    .sort((a, b) => a.diff - b.diff);

  const best = ranked[0].y;
  const alt = ranked[1] ? ranked[1].y : null;
  const pinLabel = targetPin === "front" ? "Front pin" : targetPin === "back" ? "Back pin" : "Middle pin";
  // Club numbers are compared with how far the shot plays, so that is where the pin goes on the line
  const pinName = windLieAdj ? "Plays" : "Pin";
  const onLine = c => c && { club: c.club, number: getNum(c) };

  out.innerHTML =
    "<div class='tc-hit-label'>Hit</div>"
    + "<div class='tc-club'>" + esc(best.club) + "</div>"
    + "<div class='tc-number'>Your number: " + getNum(best) + " yds " + esc(best.measure || "carry") + "</div>"
    + sideHTML(best)
    + distanceLineHTML(playsLike, pinName, aim, onLine(best), onLine(alt))
    + equationHTML([[rangefinder, "Pin"], [fmtSigned(windLieAdj), "Wind, lie"], [fmtSigned(pinAdj), pinLabel], [aim, "Target"]]);
}

function stepTargetYards(delta) {
  const input = document.getElementById("targetYardsInput");
  if (!input) return;
  const next = Math.max(5, Math.min(350, (parseInt(input.value, 10) || 0) + delta));
  input.value = next;
  renderTargetCaddy();
}

function getVisibleClubs() {
  if (state.activeClub === "ALL") return state.clubs;
  const primary = state.clubs.filter(c => c.club === state.activeClub);
  if (state.compareClub !== "NONE" && state.compareClub !== state.activeClub) {
    return primary.concat(state.clubs.filter(c => c.club === state.compareClub));
  }
  return primary;
}

function getVisibleShots() {
  const list = [];
  getVisibleClubs().forEach(function (c, idx) {
    const isCompare = state.compareClub !== "NONE" && c.club === state.compareClub && state.activeClub !== "ALL";
    const color = isCompare ? "#38bdf8" : CLUB_COLORS[idx % CLUB_COLORS.length];
    c.points.forEach(function (p) {
      list.push(Object.assign({}, p, {
        club: c.club,
        color: color,
        avg_carry: c.avg_carry,
        std_offline: c.std_offline
      }));
    });
  });
  return list;
}

function setViewMode(mode) {
  state.viewMode = mode;
  document.getElementById("btn3D")?.classList.toggle("active-pill", mode === "3D");
  document.getElementById("btn2D")?.classList.toggle("active-pill", mode === "2D");
  document.getElementById("tableDrawer")?.classList.remove("open");
  document.getElementById("btnTable")?.classList.remove("active-pill");
  const hinge = document.getElementById("hingeBar");
  if (hinge) hinge.style.display = mode === "3D" ? "flex" : "none";
  if (state.activeTab !== "shots") setTab("shots");
  else renderStage();
}

function toggleDrawer() {
  if (state.activeTab !== "shots") setTab("shots");
  const open = document.getElementById("tableDrawer")?.classList.toggle("open");
  document.getElementById("btnTable")?.classList.toggle("active-pill", open);
}

function toggleSummary() {
  setTab(state.activeTab === "practice" ? "shots" : "practice");
}

function showAllShots() {
  stopReplay();
  state.activeShotIndex = -1;
  updateCards();
  renderStage();
}

function stepShot(delta) {
  const shots = getVisibleShots();
  if (!shots.length) return;
  if (state.activeShotIndex === -1) {
    state.activeShotIndex = delta > 0 ? 0 : shots.length - 1;
  } else {
    state.activeShotIndex = (state.activeShotIndex + delta + shots.length) % shots.length;
  }
  updateCards();
  renderStage();
}

function stopReplay() {
  if (state.replayTimer) {
    clearInterval(state.replayTimer);
    state.replayTimer = null;
    document.getElementById("btnPlay")?.classList.remove("active");
    const pt = document.getElementById("playTitle");
    if (pt) pt.textContent = "Replay";
  }
}

function toggleReplay() {
  if (state.replayTimer) return stopReplay();
  if (!getVisibleShots().length) return;
  document.getElementById("btnPlay")?.classList.add("active");
  const pt = document.getElementById("playTitle");
  if (pt) pt.textContent = "Pause";
  stepShot(1);
  state.replayTimer = setInterval(() => stepShot(1), 1400);
}

function hingeCamera(val) {
  Plotly.relayout("rangeChart", {
    "scene.camera.eye": { x: parseFloat(val), y: -2.0, z: 0.04 },
    "scene.camera.center": { x: 0.0, y: 0.25, z: 0.03 }
  });
}

function resetHinge() {
  const h = document.getElementById("camHinge");
  if (h) h.value = 0;
  hingeCamera(0);
}

function jumpToShot(club, carry, offline) {
  state.activeClub = club;
  const sel = document.getElementById("clubSelect");
  if (sel) sel.value = club;
  updateClubImg();
  const idx = getVisibleShots().findIndex(s => s.carry_yds === carry && s.offline_yds === offline);
  state.activeShotIndex = idx >= 0 ? idx : 0;
  setViewMode("3D");
  updateCards();
}

async function loadData(isInitial) {
  stopReplay();
  const outlierEl = document.getElementById("outlierToggle");
  const outliers = outlierEl ? outlierEl.checked : true;

  if (isInitial || state.lastOutliers !== outliers) {
    state.lastOutliers = outliers;
    await fetchSessionMeta();
    if (isInitial) {
      state.activeSession = "ALL";
    }
  }

  const uploadWrap = document.getElementById("uploadWrap");
  if (uploadWrap) uploadWrap.style.display = state.demoMode ? "none" : "inline-flex";

  const sel = document.getElementById("sessionSelect");
  const sessionVal = isInitial ? state.activeSession : ((sel && sel.value) || "ALL");
  state.activeSession = sessionVal;

  const data = await fetchTelemetry(sessionVal, outliers);
  state.clubs = sortClubsByLoft(data.clubs);
  state.yardages = sortClubsByLoft(data.yardages);
  state.activeShotIndex = -1;
  const totalLabel = document.getElementById("shotTotalLabel");
  if (totalLabel) totalLabel.textContent = data.total_shots + " Shots";

  if (sel) {
    sel.innerHTML = "<option value=\"ALL\">All sessions</option>"
      + "<option value=\"LAST3\">Last 3 sessions</option><option value=\"LAST30D\">Last 30 days</option>"
      + state.sessions.map(s => "<option value=\"" + esc(s) + "\">" + esc(s) + "</option>").join("");
    sel.value = sessionVal;
  }

  const clubSel = document.getElementById("clubSelect");
  if (clubSel) {
    const curC = state.activeClub;
    clubSel.innerHTML = "<option value=\"ALL\">All Clubs</option>"
      + state.clubs.map(c => "<option value=\"" + esc(c.club) + "\">" + esc(c.club) + "</option>").join("");
    clubSel.value = state.clubs.some(c => c.club === curC) ? curC : (state.clubs.length ? state.clubs[0].club : "ALL");
    state.activeClub = clubSel.value;
  }

  const cmpSel = document.getElementById("compareSelect");
  if (cmpSel) {
    const curCmp = state.compareClub;
    cmpSel.innerHTML = "<option value=\"NONE\">vs. None</option>"
      + state.clubs.map(c => "<option value=\"" + esc(c.club) + "\">vs. " + esc(c.club) + "</option>").join("");
    cmpSel.value = state.clubs.some(c => c.club === curCmp) ? curCmp : "NONE";
    state.compareClub = cmpSel.value;
  }

  updateClubImg();
  updateCards();
  renderTable();
  renderNumbers();
  if (state.activeTab === "practice") renderSummary();
  if (state.activeTab === "shots") renderStage();
  if (state.activeTab === "target") renderTargetCaddy();
}

function updateClubImg() {
  const img = document.getElementById("clubImg");
  if (!img) return;
  const src = CLUB_IMAGES[state.activeClub];
  img.style.display = src ? "block" : "none";
  if (src) img.src = src;
}

function showStrike(club, smash, apex, descent, apexEst, descentEst) {
  const ms = document.getElementById("mSmashSub");
  const msm = document.getElementById("mSmash");
  const ma = document.getElementById("mApex");
  const mas = document.getElementById("mApexSub");
  if (ms) ms.textContent = "Tour: " + smashGapText(club, smash);
  if (msm) msm.textContent = smash == null ? "—" : smash.toFixed(2);
  if (ma) ma.textContent = Math.round(apex) + (apexEst ? " est." : "");
  if (mas) mas.textContent = "Descent: " + descent + "\u00b0" + (descentEst ? " est." : "");
}

async function openClubMap(club) {
  if (!state.clubs.some(c => c.club === club)) {
    const sel = document.getElementById("sessionSelect");
    if (sel) sel.value = "ALL";
    await loadData(false);
  }
  state.activeClub = club;
  state.activeShotIndex = -1;
  const clubSel = document.getElementById("clubSelect");
  if (clubSel) clubSel.value = club;
  updateClubImg();
  updateCards();
  renderTable();
  setViewMode("2D");
}

function updateCards() {
  const shots = getVisibleShots();
  if (!shots.length) return;
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  if (state.activeShotIndex >= 0 && shots[state.activeShotIndex]) {
    const s = shots[state.activeShotIndex];
    const dir = s.offline_yds < 0 ? "L" : (s.offline_yds > 0 ? "R" : "CTR");
    setText("mCarry", s.carry_yds);
    setText("mCarrySub", s.club + " \u2022 Avg " + s.avg_carry);
    setText("mSpin", s.spin_rpm);
    setText("mSpinSub", "Launch: " + s.launch_deg + "\u00b0");
    setText("mTotal", s.total_yds);
    setText("mTotalSub", "Offline: " + Math.abs(s.offline_yds).toFixed(1) + "y " + dir);
    setText("mRoll", (s.total_yds - s.carry_yds).toFixed(1));
    setText("mRollSub", "Shot #" + (state.activeShotIndex + 1));
    setText("mBall", s.ball_speed_mph);
    setText("mBallSub", "Club: " + s.club_speed_mph + " mph");
    setText("shotIdxLabel", state.activeShotIndex + 1);
    setText("shotCountLabel", "of " + shots.length);
    showStrike(s.club, s.smash, s.apex_ft, s.descent_deg, s.apex_ft_est, s.descent_deg_est);
  } else {
    const c = state.activeClub === "ALL" ? state.clubs[0] : state.clubs.find(x => x.club === state.activeClub);
    if (!c) return;
    showStrike(c.club, c.avg_smash, c.avg_apex, c.avg_descent, c.apex_estimated, c.descent_estimated);
    setText("mCarry", c.avg_carry);
    setText("mCarrySub", c.club + " avg");
    setText("mSpin", c.avg_spin);
    setText("mSpinSub", "Launch: " + c.avg_launch + "\u00b0");
    setText("mTotal", c.avg_total);
    setText("mTotalSub", "Offline \u03c3: \u00b1" + c.std_offline + "y");
    setText("mRoll", (c.avg_total - c.avg_carry).toFixed(1));
    setText("mRollSub", c.shots + " shots avg");
    setText("mBall", c.avg_ball_speed);
    setText("mBallSub", "Club: " + c.avg_club_speed + " mph");
    setText("shotIdxLabel", "ALL");
    setText("shotCountLabel", "of " + shots.length);
  }
}

function renderTable() {
  const body = document.getElementById("gappingBody");
  if (!body) return;
  const gaps = carryGaps(state.clubs);
  body.innerHTML = state.clubs.map((c, idx) => {
    const gap = gaps[idx] !== null ? gaps[idx].toFixed(1) + " yds" : "—";
    const lowSample = c.shots < MIN_SAMPLE;
    const pct = c.avg_carry > 0 ? offlinePct(c).toFixed(1) + "%" : "—";
    const cls = (state.activeClub === c.club ? "active-row " : "") + (lowSample ? "low-sample" : "");

    return "<tr class=\"" + cls.trim() + "\">"
      + "<td><b>" + esc(c.club) + "</b>" + (lowSample ? " <small style='color:var(--muted);'>(&lt;" + MIN_SAMPLE + " shots)</small>" : "") + "</td>"
      + "<td>" + c.shots + "</td>"
      + "<td>" + c.avg_carry + " yds</td>"
      + "<td>" + gap + "</td>"
      + "<td>&plusmn;" + c.std_carry + " yds</td>"
      + "<td>&plusmn;" + c.std_offline + " yds (" + pct + ")</td>"
      + "<td>" + c.avg_ball_speed + " mph</td>"
      + "<td>" + c.avg_club_speed + " mph</td>"
      + "<td>" + c.avg_spin + " rpm</td>"
      + "<td>" + (c.avg_smash == null ? "—" : c.avg_smash.toFixed(2)) + "</td>"
      + "<td>" + smashGapText(c.club, c.avg_smash) + "</td>"
      + "<td>" + Math.round(c.avg_apex) + " ft" + (c.apex_estimated ? " est." : "") + "</td>"
      + "<td>" + c.avg_descent + "&deg;" + (c.descent_estimated ? " est." : "") + "</td>"
      + "</tr>";
  }).join("");
}

document.getElementById("showIncompleteToggle")?.addEventListener("change", e => {
  state.showIncomplete = e.target.checked;
  renderNumbers();
});

document.getElementById("numbersGrid")?.addEventListener("click", e => {
  const card = e.target.closest("[data-open-club]");
  if (card) openClubMap(card.dataset.openClub);
});

document.getElementById("summaryContent")?.addEventListener("click", e => {
  const toggle = e.target.closest("[data-spotlight]");
  if (toggle) {
    state.spotlight = toggle.dataset.spotlight;
    return renderSummary();
  }
  handleGoalClick(e);
  const row = e.target.closest("[data-club]");
  if (row) openClubMap(row.dataset.club);
});

document.getElementById("summaryContent")?.addEventListener("keydown", e => {
  const row = e.target.closest("[data-club]");
  if (row && e.key === "Enter") openClubMap(row.dataset.club);
});

document.getElementById("sessionSelect")?.addEventListener("change", () => loadData(false));
document.getElementById("outlierToggle")?.addEventListener("change", () => loadData(false));

document.getElementById("corridorSelect")?.addEventListener("change", e => {
  state.corridorWidth = parseInt(e.target.value, 10) || 0;
  if (state.activeTab === "shots") renderStage();
  if (state.activeTab === "practice") renderSummary();
});

document.getElementById("clubSelect")?.addEventListener("change", e => {
  state.activeClub = e.target.value;
  state.activeShotIndex = -1;
  updateClubImg(); updateCards(); renderTable();
  if (state.activeTab === "shots") renderStage();
});

document.getElementById("compareSelect")?.addEventListener("change", e => {
  state.compareClub = e.target.value;
  state.activeShotIndex = -1;
  updateCards();
  if (state.activeTab === "shots") renderStage();
});

document.getElementById("targetMinusBtn")?.addEventListener("click", () => stepTargetYards(-1));
document.getElementById("targetPlusBtn")?.addEventListener("click", () => stepTargetYards(1));
document.getElementById("targetYardsInput")?.addEventListener("input", renderTargetCaddy);

document.querySelectorAll(".wind-chips [data-wind]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".wind-chips .tc-opt").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    targetWind = btn.dataset.wind;
    renderTargetCaddy();
  });
});

document.querySelectorAll(".lie-chips [data-lie]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".lie-chips .tc-opt").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    targetLie = btn.dataset.lie;
    renderTargetCaddy();
  });
});

document.querySelectorAll(".pin-chips [data-pin]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".pin-chips .tc-opt").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    targetPin = btn.dataset.pin;
    renderTargetCaddy();
  });
});

document.getElementById("csvUpload")?.addEventListener("change", async e => {
  if (!e.target.files.length) return;
  const result = await uploadCsv(e.target.files[0]);
  e.target.value = "";
  if (!result) return;
  const { ok, body } = result;
  if (ok) {
    alert("Added " + body.added + " new shots (skipped " + body.skipped_duplicates + " duplicates).");
    loadData(true);
  } else {
    alert(body.error || "Upload failed");
  }
});

document.addEventListener("keydown", e => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || document.querySelector("dialog[open]")) return;
  if (e.key === "ArrowRight") stepShot(1);
  else if (e.key === "ArrowLeft") stepShot(-1);
  else if (e.key === " ") { e.preventDefault(); showAllShots(); }
  else if (e.key.toLowerCase() === "s") setTab("practice");
  else if (e.key.toLowerCase() === "t") toggleDrawer();
  else if (e.key.toLowerCase() === "p") toggleReplay();
});

syncAdjustLabels();
loadData(true);
