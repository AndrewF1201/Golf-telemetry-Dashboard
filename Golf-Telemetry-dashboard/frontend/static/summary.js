function chevronSvg() {
  return "<svg class=\"prac-chevron\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 9l6 6 6-6\"/></svg>";
}

function accordionCard(opts) {
  const openAttr = opts.open ? " open" : "";
  const toneClass = opts.tone ? " " + opts.tone : "";
  return "<details class=\"prac-accordion" + toneClass + "\"" + openAttr + ">"
    + "<summary>"
      + "<span class=\"prac-summary-left\">"
        + "<span class=\"prac-badge\">" + esc(opts.badge) + "</span>"
        + "<span>" + esc(opts.title) + "</span>"
      + "</span>"
      + chevronSvg()
    + "</summary>"
    + "<div class=\"prac-body\">" + opts.body + "</div>"
    + "</details>";
}

function renderSummary() {
  const el = document.getElementById("summaryContent");
  if (!el) return;

  const totalShots = state.clubs.reduce((sum, c) => sum + c.shots, 0);
  if (!totalShots) {
    el.innerHTML = accordionCard({
      badge: "Practice",
      title: "No shots in this session yet",
      tone: "gold",
      open: true,
      body: "<p style='margin:0; color:var(--muted);'>Upload a FlightScope CSV or switch sessions to generate your practice plan.</p>"
    });
    return;
  }

  const corridor = state.corridorWidth || 20;
  const reliable = state.clubs.filter(c => c.shots >= MIN_SAMPLE);
  const inCorridor = state.clubs.reduce((sum, c) => sum + c.points.filter(p => Math.abs(p.offline_yds) <= corridor).length, 0);
  const fairwayPct = totalShots > 0 ? Math.round((inCorridor / totalShots) * 100) : 0;

  const leftShots = state.clubs.reduce((sum, c) => sum + c.points.filter(p => p.offline_yds < -2).length, 0);
  const rightShots = state.clubs.reduce((sum, c) => sum + c.points.filter(p => p.offline_yds > 2).length, 0);
  const leftPct = totalShots > 0 ? Math.round((leftShots / totalShots) * 100) : 0;
  const rightPct = totalShots > 0 ? Math.round((rightShots / totalShots) * 100) : 0;

  const widest = reliable.length
    ? reliable.slice().sort((a, b) => (b.std_offline / Math.max(1, b.avg_carry)) - (a.std_offline / Math.max(1, a.avg_carry)))[0]
    : null;
  const tightest = reliable.length
    ? reliable.slice().sort((a, b) => (a.std_offline / Math.max(1, a.avg_carry)) - (b.std_offline / Math.max(1, b.avg_carry)))[0]
    : null;

  const changedYardages = (state.yardages || []).filter(y => y.change && Math.abs(y.change.to - y.change.from) >= 0.5);
  const thisWeekHtml = changedYardages.length
    ? "<ul style='margin:0; padding-left:18px;'>" + changedYardages.slice(0, 4).map(y => {
      const diff = +(y.change.to - y.change.from).toFixed(1);
      return "<li><b>" + esc(y.club) + "</b>: " + (diff >= 0 ? "up " : "down ") + Math.abs(diff) + " yds to " + y.number + "</li>";
    }).join("") + "</ul>"
    : "<p style='margin:0; color:var(--muted);'>Banked yardages are holding steady across this selection.</p>";

  const nextTimeHtml = "<ul style='margin:0; padding-left:18px;'>"
    + "<li>Miss split is <b>" + leftPct + "% L / " + rightPct + "% R</b>.</li>"
    + (widest ? "<li>Widest spread: <b>" + esc(widest.club) + "</b> (&plusmn;" + widest.std_offline + "y).</li>" : "")
    + (tightest ? "<li>Tightest anchor: <b>" + esc(tightest.club) + "</b> (&plusmn;" + tightest.std_offline + "y).</li>" : "")
    + "</ul>";

  const statsHtml = "<div style='display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px;'>"
    + "<div><div style='font-size:12px; color:var(--muted);'>Session</div><div style='font-size:22px; font-weight:700;'>" + esc(sessionDisplayLabel()) + "</div></div>"
    + "<div><div style='font-size:12px; color:var(--muted);'>Fairway Hit (&plusmn;" + corridor + "y)</div><div style='font-size:22px; font-weight:700; color:var(--blue-light);'>" + fairwayPct + "%</div></div>"
    + "<div><div style='font-size:12px; color:var(--muted);'>Miss Split</div><div style='font-size:22px; font-weight:700;'>" + leftPct + "% / " + rightPct + "%</div></div>"
    + "</div>";

  const rowsHtml = state.clubs.map(c => {
    const pct = c.avg_carry > 0 ? offlinePct(c).toFixed(1) + "%" : "—";
    return "<tr class='club-link' tabindex='0' data-club='" + esc(c.club) + "'>"
      + "<td><b>" + esc(c.club) + "</b></td>"
      + "<td>" + c.shots + "</td>"
      + "<td>" + c.avg_carry + " yds</td>"
      + "<td>&plusmn;" + c.std_offline + " yds (" + pct + ")</td>"
      + "</tr>";
  }).join("");

  const breakdownHtml = "<table><thead><tr><th>Club</th><th>Shots</th><th>Carry</th><th>Dispersion</th></tr></thead><tbody>" + rowsHtml + "</tbody></table>";

  el.innerHTML =
    accordionCard({ badge: "This Week", title: "Club updates & changes", tone: "", open: true, body: thisWeekHtml })
    + accordionCard({ badge: "Next Session", title: "What to work on next time", tone: "gold", open: false, body: nextTimeHtml })
    + accordionCard({ badge: "Stats", title: "Session snapshot & fairway %", tone: "blue", open: false, body: statsHtml })
    + accordionCard({ badge: "Breakdown", title: "Club-by-club dispersion table", tone: "white", open: false, body: breakdownHtml });
}
