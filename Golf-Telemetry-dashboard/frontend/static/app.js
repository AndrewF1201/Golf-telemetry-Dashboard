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
  document.getElementById("tabNumbers").classList.toggle("active", tab === "numbers");
  document.getElementById("tabShots").classList.toggle("active", tab === "shots");
  document.getElementById("tabPractice").classList.toggle("active", tab === "practice");

  document.getElementById("viewNumbers").classList.toggle("active", tab === "numbers");
  document.getElementById("viewShots").classList.toggle("active", tab === "shots");
  document.getElementById("viewPractice").classList.toggle("active", tab === "practice");

  if (tab === "numbers") renderNumbers();
  if (tab === "shots") {
    document.getElementById("tableDrawer").classList.remove("open");
    document.getElementById("btnTable").classList.remove("active-pill");
    // Wait one tick so Plotly measures the newly visible container at full width
    setTimeout(() => renderStage(), 0);
  }
  if (tab === "practice") renderSummary();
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
  document.getElementById("btn3D").classList.toggle("active-pill", mode === "3D");
  document.getElementById("btn2D").classList.toggle("active-pill", mode === "2D");
  document.getElementById("tableDrawer").classList.remove("open");
  document.getElementById("btnTable").classList.remove("active-pill");
  document.getElementById("hingeBar").style.display = mode === "3D" ? "flex" : "none";
  if (state.activeTab !== "shots") setTab("shots");
  else renderStage();
}

function toggleDrawer() {
  if (state.activeTab !== "shots") setTab("shots");
  const open = document.getElementById("tableDrawer").classList.toggle("open");
  document.getElementById("btnTable").classList.toggle("active-pill", open);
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
    document.getElementById("btnPlay").classList.remove("active");
    document.getElementById("playTitle").textContent = "Replay";
  }
}

function toggleReplay() {
  if (state.replayTimer) return stopReplay();
  if (!getVisibleShots().length) return;
  document.getElementById("btnPlay").classList.add("active");
  document.getElementById("playTitle").textContent = "Pause";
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
  document.getElementById("camHinge").value = 0;
  hingeCamera(0);
}

function jumpToShot(club, carry, offline) {
  state.activeClub = club;
  document.getElementById("clubSelect").value = club;
  updateClubImg();
  const idx = getVisibleShots().findIndex(s => s.carry_yds === carry && s.offline_yds === offline);
  state.activeShotIndex = idx >= 0 ? idx : 0;
  setViewMode("3D");
  updateCards();
}

function updateYardRec() {
  const target = parseFloat(document.getElementById("targetYardInput").value);
  const out = document.getElementById("yardRecText");
  // Only recommend clubs with enough shots to trust the average
  const reliable = state.clubs.filter(c => c.shots >= MIN_SAMPLE);
  if (!target || !reliable.length) {
    out.textContent = "yd";
    return;
  }
  const best = reliable.reduce((a, b) => Math.abs(b.avg_carry - target) < Math.abs(a.avg_carry - target) ? b : a);
  out.textContent = best.club + " (" + best.avg_carry + "y)";
}

async function loadData(isInitial) {
  stopReplay();
  const outliers = document.getElementById("outlierToggle").checked;

  if (isInitial || state.lastOutliers !== outliers) {
    state.lastOutliers = outliers;
    await fetchSessionMeta();
    if (isInitial) {
      state.activeSession = "ALL";
    }
  }

  document.getElementById("uploadWrap").style.display = state.demoMode ? "none" : "inline-flex";

  const sel = document.getElementById("sessionSelect");
  const sessionVal = isInitial ? state.activeSession : (sel.value || "ALL");
  state.activeSession = sessionVal;

  const data = await fetchTelemetry(sessionVal, outliers);
  state.clubs = sortClubsByLoft(data.clubs);
  state.yardages = sortClubsByLoft(data.yardages);
  state.activeShotIndex = -1;
  document.getElementById("shotTotalLabel").textContent = data.total_shots + " Shots";

  sel.innerHTML = "<option value=\"ALL\">All sessions</option>"
    + "<option value=\"LAST3\">Last 3 sessions</option><option value=\"LAST30D\">Last 30 days</option>"
    + state.sessions.map(s => "<option value=\"" + esc(s) + "\">" + esc(s) + "</option>").join("");
  sel.value = sessionVal;

  const clubSel = document.getElementById("clubSelect");
  const curC = state.activeClub;
  clubSel.innerHTML = "<option value=\"ALL\">All Clubs</option>"
    + state.clubs.map(c => "<option value=\"" + esc(c.club) + "\">" + esc(c.club) + "</option>").join("");
  clubSel.value = state.clubs.some(c => c.club === curC) ? curC : (state.clubs.length ? state.clubs[0].club : "ALL");
  state.activeClub = clubSel.value;

  const cmpSel = document.getElementById("compareSelect");
  const curCmp = state.compareClub;
  cmpSel.innerHTML = "<option value=\"NONE\">vs. None</option>"
    + state.clubs.map(c => "<option value=\"" + esc(c.club) + "\">vs. " + esc(c.club) + "</option>").join("");
  cmpSel.value = state.clubs.some(c => c.club === curCmp) ? curCmp : "NONE";
  state.compareClub = cmpSel.value;

  updateClubImg();
  updateCards();
  updateYardRec();
  renderTable();
  renderNumbers();
  if (state.activeTab === "practice") renderSummary();
  if (state.activeTab === "shots") renderStage();
}

function updateClubImg() {
  const img = document.getElementById("clubImg");
  const src = CLUB_IMAGES[state.activeClub];
  img.style.display = src ? "block" : "none";
  if (src) img.src = src;
}

function showStrike(club, smash, apex, descent, apexEst, descentEst) {
  document.getElementById("mSmashSub").textContent = "Tour: " + smashGapText(club, smash);
  document.getElementById("mSmash").textContent = smash == null ? "—" : smash.toFixed(2);
  document.getElementById("mApex").textContent = Math.round(apex) + (apexEst ? " est." : "");
  document.getElementById("mApexSub").textContent = "Descent: " + descent + "\u00b0" + (descentEst ? " est." : "");
}

// Jump from a My numbers card or progress row straight to that club's 2D dispersion map
async function openClubMap(club) {
  if (!state.clubs.some(c => c.club === club)) {
    document.getElementById("sessionSelect").value = "ALL";
    await loadData(false);
  }
  state.activeClub = club;
  state.activeShotIndex = -1;
  document.getElementById("clubSelect").value = club;
  updateClubImg();
  updateCards();
  renderTable();
  setViewMode("2D");
}

function updateCards() {
  const shots = getVisibleShots();
  if (!shots.length) return;

  if (state.activeShotIndex >= 0 && shots[state.activeShotIndex]) {
    const s = shots[state.activeShotIndex];
    const dir = s.offline_yds < 0 ? "L" : (s.offline_yds > 0 ? "R" : "CTR");
    document.getElementById("mCarry").textContent = s.carry_yds;
    document.getElementById("mCarrySub").textContent = s.club + " \u2022 Avg " + s.avg_carry;
    document.getElementById("mSpin").textContent = s.spin_rpm;
    document.getElementById("mSpinSub").textContent = "Launch: " + s.launch_deg + "\u00b0";
    document.getElementById("mTotal").textContent = s.total_yds;
    document.getElementById("mTotalSub").textContent = "Offline: " + Math.abs(s.offline_yds).toFixed(1) + "y " + dir;
    document.getElementById("mRoll").textContent = (s.total_yds - s.carry_yds).toFixed(1);
    document.getElementById("mRollSub").textContent = "Shot #" + (state.activeShotIndex + 1);
    document.getElementById("mBall").textContent = s.ball_speed_mph;
    document.getElementById("mBallSub").textContent = "Club: " + s.club_speed_mph + " mph";
    document.getElementById("shotIdxLabel").textContent = state.activeShotIndex + 1;
    document.getElementById("shotCountLabel").textContent = "of " + shots.length;
    showStrike(s.club, s.smash, s.apex_ft, s.descent_deg, s.apex_ft_est, s.descent_deg_est);
  } else {
    const c = state.activeClub === "ALL" ? state.clubs[0] : state.clubs.find(x => x.club === state.activeClub);
    if (!c) return;
    showStrike(c.club, c.avg_smash, c.avg_apex, c.avg_descent, c.apex_estimated, c.descent_estimated);
    document.getElementById("mCarry").textContent = c.avg_carry;
    document.getElementById("mCarrySub").textContent = c.club + " avg";
    document.getElementById("mSpin").textContent = c.avg_spin;
    document.getElementById("mSpinSub").textContent = "Launch: " + c.avg_launch + "\u00b0";
    document.getElementById("mTotal").textContent = c.avg_total;
    document.getElementById("mTotalSub").textContent = "Offline \u03c3: \u00b1" + c.std_offline + "y";
    document.getElementById("mRoll").textContent = (c.avg_total - c.avg_carry).toFixed(1);
    document.getElementById("mRollSub").textContent = c.shots + " shots avg";
    document.getElementById("mBall").textContent = c.avg_ball_speed;
    document.getElementById("mBallSub").textContent = "Club: " + c.avg_club_speed + " mph";
    document.getElementById("shotIdxLabel").textContent = "ALL";
    document.getElementById("shotCountLabel").textContent = "of " + shots.length;
  }
}

function renderTable() {
  const gaps = carryGaps(state.clubs);
  document.getElementById("gappingBody").innerHTML = state.clubs.map((c, idx) => {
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

document.getElementById("showIncompleteToggle").addEventListener("change", e => {
  state.showIncomplete = e.target.checked;
  renderNumbers();
});

document.getElementById("numbersGrid").addEventListener("click", e => {
  const card = e.target.closest("[data-open-club]");
  if (card) openClubMap(card.dataset.openClub);
});

document.getElementById("summaryContent").addEventListener("click", e => {
  const toggle = e.target.closest("[data-spotlight]");
  if (toggle) {
    state.spotlight = toggle.dataset.spotlight;
    return renderSummary();
  }
  handleGoalClick(e);
  const row = e.target.closest("[data-club]");
  if (row) openClubMap(row.dataset.club);
});

document.getElementById("summaryContent").addEventListener("keydown", e => {
  const row = e.target.closest("[data-club]");
  if (row && e.key === "Enter") openClubMap(row.dataset.club);
});

document.getElementById("sessionSelect").addEventListener("change", () => loadData(false));
document.getElementById("outlierToggle").addEventListener("change", () => loadData(false));

document.getElementById("corridorSelect").addEventListener("change", e => {
  state.corridorWidth = parseInt(e.target.value, 10) || 0;
  if (state.activeTab === "shots") renderStage();
  if (state.activeTab === "practice") renderSummary();
});

document.getElementById("clubSelect").addEventListener("change", e => {
  state.activeClub = e.target.value;
  state.activeShotIndex = -1;
  updateClubImg(); updateCards(); renderTable();
  if (state.activeTab === "shots") renderStage();
});

document.getElementById("compareSelect").addEventListener("change", e => {
  state.compareClub = e.target.value;
  state.activeShotIndex = -1;
  updateCards();
  if (state.activeTab === "shots") renderStage();
});

document.getElementById("csvUpload").addEventListener("change", async e => {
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

loadData(true);
