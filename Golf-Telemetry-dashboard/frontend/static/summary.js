// Small inline SVG sparkline: red if carry dropped >5y or σ spiked >=5y
function miniChartSVG(entries) {
  const vals = entries.map(e => e.std_offline);
  const maxV = Math.max(...vals) || 1;
  const minV = Math.min(...vals);
  const w = 180, h = 42;
  const pts = entries.map((e, i) => {
    const x = (i / Math.max(1, entries.length - 1)) * (w - 28) + 14;
    const y = h - 15 - ((e.std_offline - minV) / Math.max(0.5, maxV - minV)) * (h - 24);
    const prev = i > 0 ? entries[i - 1] : null;
    const sigmaDiff = prev ? e.std_offline - prev.std_offline : 0;
    const carryLoss = (prev && prev.avg_carry != null && e.avg_carry != null)
      ? prev.avg_carry - e.avg_carry
      : 0;
    const isRed = carryLoss > 5 || sigmaDiff >= 5;
    const isWarn = !isRed && (carryLoss > 2 || sigmaDiff > 0);
    const color = isRed ? "#ef4444" : (isWarn ? "#fb923c" : "#4ade80");
    return { x: x.toFixed(1), y: y.toFixed(1), v: e.std_offline, d: e.date, color };
  });

  const segments = pts.slice(1).map((p, i) => {
    const prev = pts[i];
    return "<line x1='" + prev.x + "' y1='" + prev.y + "' x2='" + p.x + "' y2='" + p.y + "' stroke='" + p.color + "' stroke-width='2' />";
  }).join("");

  const dots = pts.map(p =>
    "<circle cx='" + p.x + "' cy='" + p.y + "' r='3' fill='" + p.color + "'><title>" + esc(p.d) + ": ±" + p.v + "y</title></circle>"
    + "<text x='" + p.x + "' y='" + (h - 2) + "' fill='#9aa89e' font-size='8' text-anchor='middle'>" + p.v + "y</text>"
  ).join("");

  return "<svg width='" + w + "' height='" + h + "' style='display:block; margin-top:4px;'>" + segments + dots + "</svg>";
}

function renderClubProgressHTML() {
  const legend = "<div style='font-size:11px; color:var(--muted); margin:4px 0 10px;'>&sigma; = offline standard deviation &bull; <span style='color:#ef4444;'>Red</span> = &gt;5y carry loss or big &sigma; spike</div>";
  const history = state.clubProgress || {};
  const clubs = Object.keys(history).filter(name => history[name].length >= 2);
  if (!clubs.length) return legend + "<div class='m-sub' style='margin-top:6px;'>Hit the same club in 2+ sessions to see per-club trends.</div>";
  clubs.sort((a, b) => (CLUB_LOFT_ORDER[a] || 99) - (CLUB_LOFT_ORDER[b] || 99));

  return legend + clubs.map(name => {
    const entries = history[name];
    const first = entries[0], last = entries[entries.length - 1];
    const delta = +(last.std_offline - first.std_offline).toFixed(1);
    const carryLoss = (first.avg_carry != null && last.avg_carry != null) ? +(first.avg_carry - last.avg_carry).toFixed(1) : 0;
    const isRed = carryLoss > 5 || delta >= 5;
    const color = isRed ? "#ef4444" : (delta < 0 ? "#4ade80" : (delta > 0 ? "#fb923c" : "#9aa89e"));
    return "<div class='club-link' data-club='" + esc(name) + "' tabindex='0' title='Open 2D dispersion map' style='display:flex; justify-content:space-between; align-items:center; gap:12px; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08); font-size:13px;'>"
      + "<div><b>" + esc(name) + "</b> <span style='color:var(--muted); font-size:11px;'>(" + esc(first.date) + " &rarr; " + esc(last.date) + ")</span>"
      + miniChartSVG(entries) + "</div>"
      + "<div style='text-align:right; white-space:nowrap;'>"
      + "<span style='color:" + color + "; font-weight:700;'>" + (delta === 0 ? "Even" : ("&sigma; " + (delta < 0 ? "down " : "up ") + Math.abs(delta) + " yds")) + "</span>"
      + "<div style='color:var(--muted); font-size:11px;'>&plusmn;" + last.std_offline + "y (" + last.offline_pct + "% of carry)</div>"
      + "</div></div>";
  }).join("");
}

function renderTrendSVG() {
  if (state.sessionTrend.length < 2) return "";
  const vals = state.sessionTrend.map(t => t.avgPct);
  const maxV = Math.max(...vals) || 1, minV = Math.min(...vals);
  const w = 320, h = 58;
  const pts = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * (w - 20) + 10;
    const y = h - 10 - ((v - minV) / Math.max(0.5, maxV - minV)) * (h - 20);
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
  return "<svg width='" + w + "' height='" + h + "' style='display:block; margin-top:6px;'><polyline fill='none' stroke='#22c55e' stroke-width='2.5' points='" + pts + "' /></svg>";
}

function yardageHTML() {
  const changes = state.yardages.filter(y => y.change);
  const advice = changes.map(y => {
    const c = y.change;
    const up = c.to > c.from;
    return "<li style='margin-bottom:6px;'>Change your club number for <b>" + esc(y.club) + "</b> to <b>" + c.to + " yds " + y.measure + "</b> this week. It has gone <b>"
      + (up ? "up " : "down ") + Math.abs(c.to - c.from) + " yds</b> from " + c.from + " (" + c.shots + " solid shots on " + esc(c.date) + ").</li>";
  }).join("");
  const numbers = state.yardages.map(y => "<div style='padding:6px 10px; border:1px solid rgba(255,255,255,0.1); border-radius:10px;"
    + (y.solid_shots < MIN_SAMPLE ? " opacity:0.5;" : "") + "'>" + esc(y.club) + " <b>" + playText(y, MIN_SAMPLE) + "</b>" + (y.solid_shots < MIN_SAMPLE ? "" : " " + y.measure + " (" + y.low + " - " + y.high + ")") + "</div>").join("");

  return "<div class='m-card' style='margin-bottom:14px;'><div class='m-label'>Your Club Numbers (yds)</div>"
    + (advice ? "<ul style='margin:8px 0; padding-left:18px; font-size:14px; color:#e6efe8;'>" + advice + "</ul>"
      : "<p style='margin:8px 0; font-size:14px; color:#e6efe8;'>No number changes this week.</p>")
    + "<div style='display:flex; flex-wrap:wrap; gap:8px; font-size:13px; color:#e6efe8;'>" + numbers + "</div>"
    + "<div class='m-sub' style='margin-top:8px;'>All sessions, mishits removed. Faded clubs need " + MIN_SAMPLE + " solid shots before they get a number.</div></div>";
}

function spotlightHTML(biggestMiss, missDir) {
  const best = state.spotlight === "best" ? purestStrike(state.clubs, MIN_SAMPLE) : null;
  const shot = best || biggestMiss;
  const side = best ? (shot.offline_yds < 0 ? "left" : "right") : missDir.toLowerCase();
  const safeClub = String(shot.club).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const button = (key, label) => "<button class='pill' data-spotlight='" + key + "'"
    + (state.spotlight === key ? " style='border-color:var(--accent); background:rgba(34,197,94,0.16);'" : "") + ">" + label + "</button>";

  return "<div class='m-card' style='margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:14px;'>"
    + "<div><div class='m-label'>" + (best ? "Purest Strike" : "Biggest Miss Breakdown") + "</div>"
    + "<p style='margin:6px 0 0; font-size:14px; color:#e6efe8;'>" + (best ? "Purest strike: " : "Largest miss: ")
    + "<b>" + esc(shot.club) + "</b> finishing <b>" + Math.abs(shot.offline_yds).toFixed(1) + " yds " + side + "</b> ("
    + shot.carry_yds + "y carry, " + shot.launch_deg + "&deg; launch, " + shot.spin_rpm + " rpm"
    + (shot.smash ? ", " + shot.smash.toFixed(2) + " smash" : "") + ").</p></div>"
    + "<div style='display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;'>"
    + button("worst", "Worst Miss") + button("best", "Purest Strike")
    + "<button class='pill' onclick=\"jumpToShot('" + esc(safeClub) + "', " + shot.carry_yds + ", " + shot.offline_yds + ")\">Jump to Shot in 3D</button>"
    + "</div></div>";
}

function renderSummary() {
  const container = document.getElementById("summaryContent");
  const allShots = [];
  state.clubs.forEach(c => c.points.forEach(p => allShots.push(Object.assign({}, p, { club: c.club }))));
  if (!allShots.length) { container.innerHTML = "<p style='color:var(--muted);'>No shots loaded.</p>"; return; }

  const { biggestMiss, missDir, leftPct, rightPct } = missStats(allShots);

  const cw = state.corridorWidth;
  let hitCard = "<div class='m-val' style='font-size:20px;'>Off</div><div class='m-sub'>Set Fairway Size to score</div>";
  if (cw > 0) {
    const hits = countInside(allShots, cw);
    hitCard = "<div class='m-val'>" + Math.round((hits / allShots.length) * 100) + "%</div><div class='m-sub'>" + hits + "/" + allShots.length + " inside &plusmn;" + cw + "y</div>";
  }

  const { tightest, widest } = rankClubs(state.clubs, MIN_SAMPLE);

  const tips = [];
  const history = state.clubProgress || {};
  Object.keys(history).forEach(name => {
    const e = history[name];
    if (e.length >= 2) {
      const prev = e[e.length - 2], last = e[e.length - 1];
      if (prev.avg_carry != null && last.avg_carry != null && (prev.avg_carry - last.avg_carry) > 5) {
        const drop = (prev.avg_carry - last.avg_carry).toFixed(1);
        tips.push("<span style='color:#ef4444; font-weight:700;'>Red Flag &mdash; " + esc(name) + ":</span> lost <b>" + drop + " yds</b>. Check strike/smash factor on 10 slow-to-full swings.");
      }
    }
  });
  if (Math.abs(leftPct - rightPct) >= 18) {
    tips.push("Your dominant miss is <b>" + (leftPct > rightPct ? "LEFT" : "RIGHT") + " (" + Math.max(leftPct, rightPct) + "% of shots)</b>. Put an alignment stick on your start line and hit 15 smooth 75% swings.");
  } else {
    tips.push("Misses are balanced (<b>" + leftPct + "% L / " + rightPct + "% R</b>). Focus on tightening total dispersion instead of chasing a one-way miss.");
  }
  if (widest) {
    tips.push("<b>" + esc(widest.club) + "</b> had the widest spread (<b>" + offlinePct(widest).toFixed(1) + "% of carry</b>, &plusmn;" + widest.std_offline + "y). Run a 9-shot dispersion ladder next session.");
  }
  if (tightest) {
    tips.push("<b>Confidence anchor:</b> <b>" + esc(tightest.club) + "</b> was your tightest club at <b>" + offlinePct(tightest).toFixed(1) + "% of carry</b> (&plusmn;" + tightest.std_offline + "y).");
  }

  const sid = { ALL: "All Sessions", LAST3: "Last 3 Sessions", LAST30D: "Last 30 Days" }[state.activeSession] || state.activeSession;
  container.innerHTML =
    "<h3 class='section-kicker'>Session Summary</h3>"
    + "<div style='display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:12px; margin-bottom:14px;'>"
    + "<div class='m-card'><div class='m-label'>Session</div><div class='m-val' style='font-size:20px;'>" + esc(sid) + "</div><div class='m-sub'>" + allShots.length + " shots &bull; FlightScope Mevo+</div></div>"
    + "<div class='m-card'><div class='m-label'>Fairway Hit %</div>" + hitCard + "</div>"
    + "<div class='m-card'><div class='m-label'>Miss Split</div><div class='m-val'>" + leftPct + "% / " + rightPct + "%</div><div class='m-sub'>Left vs. Right (&gt;2y off)</div></div>"
    + "<div class='m-card'><div class='m-label'>Biggest Miss</div><div class='m-val'>" + Math.abs(biggestMiss.offline_yds).toFixed(1) + "y " + missDir[0] + "</div><div class='m-sub'>" + esc(biggestMiss.club) + " (" + biggestMiss.carry_yds + "y)</div></div>"
    + "</div>"
    + yardageHTML()
    + spotlightHTML(biggestMiss, missDir)
    + "<div class='m-card' style='margin-top:12px;'><div class='m-label'>Progress Per Club Over Time</div>" + renderClubProgressHTML() + "</div>"
    + "<h3 class='section-kicker' style='margin-top:24px;'>Practice Plan</h3>"
    + "<div style='display:grid; grid-template-columns:1.4fr 1fr; gap:12px;'>"
    + "<div class='m-card'><div class='m-label'>What to Work On Next Time</div><ul style='margin:8px 0 0; padding-left:18px; line-height:1.6; font-size:14px; color:#e6efe8;'>" + tips.map(t => "<li style='margin-bottom:6px;'>" + t + "</li>").join("") + "</ul></div>"
    + "<div class='m-card'><div class='m-label'>Avg Offline % of Carry</div><div class='m-sub'>Lower is tighter &bull; Across " + state.sessionTrend.length + " sessions</div>" + renderTrendSVG() + "</div>"
    + "</div>"
    + goalsHTML();
  renderGoals();
}
