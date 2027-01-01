function renderStage() {
  const shots = getVisibleShots();
  if (!shots.length) return;
  const maxCarry = Math.max(250, Math.ceil((Math.max(...shots.map(s => s.carry_yds)) + 30) / 50) * 50);
  const minCarry = Math.max(0, Math.floor((Math.min(...shots.map(s => s.carry_yds)) - 25) / 25) * 25);
  if (state.viewMode === "3D") render3D(shots, maxCarry);
  else render2D(minCarry, maxCarry);
}

function render3D(shots, maxCarry) {
  const traces = [];
  const curX = parseFloat(document.getElementById("camHinge")?.value || "0");

  const turfY = [], turfZ = [], turfC = [];
  for (let y = 0; y <= maxCarry; y += 25) {
    turfY.push(y);
    turfZ.push([0, 0]);
    turfC.push([(y / 25) % 2, (y / 25) % 2]);
  }
  traces.push({ type: "surface", x: [-75, 75], y: turfY, z: turfZ, surfacecolor: turfC, showscale: false, colorscale: [[0, "#0f2e19"], [1, "#184627"]], opacity: 0.98, hoverinfo: "skip" });

  if (state.corridorWidth > 0) {
    [-state.corridorWidth, state.corridorWidth].forEach(xEdge => {
      traces.push({ type: "scatter3d", mode: "lines", x: [xEdge, xEdge], y: [2, maxCarry], z: [0.14, 0.14], line: { color: "rgba(34, 197, 94, 0.55)", width: 2.5, dash: "dash" }, showlegend: false, hoverinfo: "skip" });
    });
  }

  traces.push({ type: "mesh3d", x: [-4, 4, 4, -4], y: [-1, -1, 6, 6], z: [0.06, 0.06, 0.06, 0.06], i: [0, 0], j: [1, 2], k: [2, 3], color: "#226b36", opacity: 1, hoverinfo: "skip" });
  traces.push({ type: "scatter3d", mode: "markers", x: [0], y: [2], z: [0.35], marker: { color: "#fff", size: 6 }, showlegend: false, hoverinfo: "skip" });
  traces.push({ type: "scatter3d", mode: "lines", x: [0, 0], y: [2, maxCarry], z: [0.1, 0.1], line: { color: "rgba(255,255,255,0.4)", width: 2 }, showlegend: false, hoverinfo: "skip" });

  // Yard markers: a faint line across the fairway, with the number off to the side, clear of the shots
  const widest = Math.max(state.corridorWidth, ...shots.map(s => Math.abs(s.offline_yds)));
  const edge = Math.min(62, widest + 9);
  const narrow = window.innerWidth <= 680;
  const labelX = [], labelY = [], labelZ = [], labelTxt = [];
  // Far markers bunch together in perspective, so only every 50 yards past 150
  (narrow ? [50, 100, 150, 200, 300] : [50, 75, 100, 125, 150, 200, 250, 300]).filter(d => d <= maxCarry).forEach(dist => {
    traces.push({ type: "scatter3d", mode: "lines", x: [-edge + 4, edge - 4], y: [dist, dist], z: [0.12, 0.12], line: { color: "rgba(255,255,255,0.22)", width: 1.5 }, showlegend: false, hoverinfo: "skip" });
    [-edge, edge].forEach(x => { labelX.push(x); labelY.push(dist); labelZ.push(0.9); labelTxt.push("<b>" + dist + "</b>"); });
  });
  traces.push({ type: "scatter3d", mode: "text", textposition: "middle center", x: labelX, y: labelY, z: labelZ, text: labelTxt, textfont: { family: "Teko, sans-serif", size: narrow ? 16 : 20, color: "#fff" }, showlegend: false, hoverinfo: "skip" });

  shots.forEach((s, idx) => {
    const isSel = state.activeShotIndex === idx;
    const isDim = state.activeShotIndex >= 0 && !isSel;
    const rad = (Math.max(5, Math.min(45, s.launch_deg || 15)) * Math.PI) / 180;
    const apex = Math.max(8, Math.min(48, (s.carry_yds * Math.tan(rad)) / 4));
    const xs = [], ys = [], zs = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      xs.push(s.offline_yds * t);
      ys.push(2 + (s.carry_yds - 2) * t);
      zs.push(0.2 + 4 * apex * t * (1 - t));
    }
    traces.push({
      type: "scatter3d", mode: "lines", x: xs, y: ys, z: zs,
      line: { color: isSel ? "#e879f9" : s.color, width: isSel ? 7 : 2.6 },
      opacity: isDim ? 0.12 : (isSel ? 1 : 0.8), showlegend: false,
      hovertemplate: "<b>" + esc(s.club) + "</b><br>Carry: " + s.carry_yds + " yds<br>Offline: " + s.offline_yds + " yds<br>Spin: " + s.spin_rpm + " rpm<extra></extra>"
    });
    traces.push({ type: "scatter3d", mode: "markers", x: [s.offline_yds], y: [s.carry_yds], z: [0.35], marker: { color: isSel ? "#fff" : s.color, size: isSel ? 6.5 : 3.5, opacity: isDim ? 0.15 : 1 }, showlegend: false, hoverinfo: "skip" });
  });

  Plotly.newPlot("rangeChart", traces, {
    paper_bgcolor: "#000", font: { color: "#d0dfd4" }, margin: { t: 0, r: 0, b: 0, l: 0 },
    scene: {
      dragmode: false, bgcolor: "#000", aspectmode: "manual", aspectratio: { x: 1.5, y: 2.2, z: 0.65 },
      xaxis: { title: "", range: [-75, 75], showgrid: false, zeroline: false, showticklabels: false, showbackground: false },
      yaxis: { title: "", range: [-4, maxCarry], showgrid: false, zeroline: false, showticklabels: false, showbackground: false },
      zaxis: { title: "", range: [0, 55], showgrid: false, zeroline: false, showticklabels: false, showbackground: false },
      camera: { eye: { x: curX, y: -2.0, z: 0.04 }, center: { x: 0.0, y: 0.25, z: 0.03 } }
    }
  }, { responsive: true, scrollZoom: false, displayModeBar: false });
}

function render2D(minCarry, maxCarry) {
  const traces = [];
  getVisibleClubs().forEach((c, idx) => {
    const isCompare = state.compareClub !== "NONE" && c.club === state.compareClub && state.activeClub !== "ALL";
    const color = isCompare ? "#38bdf8" : CLUB_COLORS[idx % CLUB_COLORS.length];
    traces.push({
      x: c.points.map(p => p.offline_yds), y: c.points.map(p => p.carry_yds),
      mode: "markers", type: "scatter", name: c.club,
      marker: { color: color, size: 9, opacity: 0.92, line: { color: "#000", width: 1 } },
      hovertemplate: "<b>" + esc(c.club) + "</b><br>Carry: %{y} yds<br>Offline: %{x} yds<extra></extra>"
    });
    if (c.ellipse_x.length) {
      traces.push({ x: c.ellipse_x, y: c.ellipse_y, mode: "lines", type: "scatter", line: { color: color, width: 2.2 }, fill: "toself", fillcolor: color + "22", showlegend: false, hoverinfo: "skip" });
    }
  });

  const shapes = [], annotations = [];
  for (let y = minCarry; y < maxCarry; y += 25) {
    shapes.push({ type: "rect", xref: "paper", x0: 0, x1: 1, yref: "y", y0: y, y1: y + 25, fillcolor: (y / 25) % 2 === 0 ? "#133a20" : "#1a4c2b", line: { width: 0 }, layer: "below" });
    shapes.push({ type: "line", xref: "paper", x0: 0, x1: 1, yref: "y", y0: y, y1: y, line: { color: "rgba(255,255,255,0.22)", width: 1, dash: "dot" }, layer: "below" });
    annotations.push({ xref: "paper", x: 0.985, yref: "y", y: y, text: "<b>" + y + "y</b>", showarrow: false, font: { family: "Barlow Condensed, sans-serif", size: 13, color: "#fff" }, bgcolor: "rgba(0,0,0,0.45)", borderpad: 2, xanchor: "right", yanchor: "middle" });
  }
  if (state.corridorWidth > 0) {
    [-state.corridorWidth, state.corridorWidth].forEach(xEdge => {
      shapes.push({ type: "line", xref: "x", x0: xEdge, x1: xEdge, yref: "paper", y0: 0, y1: 1, line: { color: "rgba(34, 197, 94, 0.7)", width: 2, dash: "dash" }, layer: "below" });
    });
  }
  shapes.push({ type: "line", xref: "x", x0: 0, x1: 0, yref: "paper", y0: 0, y1: 1, line: { color: "rgba(255,255,255,0.5)", width: 1.5, dash: "dash" }, layer: "below" });

  Plotly.newPlot("rangeChart", traces, {
    paper_bgcolor: "#000", plot_bgcolor: "#133a20", font: { color: "#d0dfd4" },
    margin: { t: 24, r: 24, b: 48, l: 190 }, shapes: shapes, annotations: annotations,
    xaxis: { title: "Offline Dispersion (yds) — Left (−) / Right (+)", gridcolor: "rgba(255,255,255,0.06)", zeroline: false },
    yaxis: { title: "Carry Distance (yds)", range: [minCarry, maxCarry], dtick: 25, gridcolor: "rgba(255,255,255,0.08)" },
    legend: { orientation: "h", y: 1.06 }
  }, { responsive: true });
}
