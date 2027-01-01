let targetAdj = 0;

function renderTargetCaddy() {
  const input = document.getElementById("targetYardsInput");
  const out = document.getElementById("targetResult");
  if (!input || !out) return;

  const raw = parseFloat(input.value) || 0;
  const eff = Math.max(0, Math.round(raw + targetAdj));
  const pool = (state.yardages || []).filter(y => y.solid_shots >= MIN_SAMPLE);
  if (!pool.length) {
    out.innerHTML = "<div class='m-card'><div class='m-sub'>Need banked club numbers to recommend a club.</div></div>";
    return;
  }

  const ranked = pool
    .map(y => ({ y, diff: Math.abs((y.play || y.avg_carry || 0) - eff) }))
    .sort((a, b) => a.diff - b.diff);
  const best = ranked[0].y;
  const alt = ranked[1] ? ranked[1].y : null;

  out.innerHTML =
    "<div class='m-card' style='border-color:rgba(34,197,94,0.45);'>"
    + "<div class='m-label'>Play " + eff + " yds</div>"
    + "<div class='num-val' style='margin:6px 0 2px;'>" + esc(best.club) + "</div>"
    + "<div class='m-sub'>Stock " + (best.play || best.avg_carry) + " yds " + (best.measure || "carry") + " &bull; Safe carry: <b>" + (best.low || "-") + " yds</b></div>"
    + "</div>"
    + (alt
      ? "<div class='m-card' style='margin-top:10px;'><div class='m-label'>Alternative</div>"
        + "<div style='font-size:18px; font-weight:700; margin-top:4px;'>" + esc(alt.club) + "</div>"
        + "<div class='m-sub'>" + (alt.play || alt.avg_carry) + " yds " + (alt.measure || "carry") + " &bull; Safe carry: " + (alt.low || "-") + " yds</div></div>"
      : "");
}

document.getElementById("targetYardsInput")?.addEventListener("input", renderTargetCaddy);
document.querySelectorAll(".target-chips [data-adj]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".target-chips .pill").forEach(b => b.classList.remove("active-pill"));
    btn.classList.add("active-pill");
    targetAdj = parseInt(btn.dataset.adj, 10) || 0;
    renderTargetCaddy();
  });
});
