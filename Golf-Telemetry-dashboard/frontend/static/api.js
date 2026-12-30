// Server calls
async function fetchTelemetry(session, outliers) {
  const res = await fetch("/api/telemetry?session=" + encodeURIComponent(session) + "&filter_outliers=" + outliers);
  return res.json();
}

async function uploadCsv(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: form });
  return { ok: res.ok, body: await res.json() };
}

// Grab session dates + per-club trend using the current IQR filter setting
async function fetchSessionMeta() {
  const outliers = document.getElementById("outlierToggle").checked;
  const allData = await fetchTelemetry("ALL", outliers);
  state.sessions = allData.sessions || [];
  state.demoMode = !!allData.demo_mode;
  const trend = [];
  const history = {};

  for (const sid of state.sessions) {
    const sData = await fetchTelemetry(sid, outliers);
    let dateLabel = "";
    let sumPct = 0;
    let count = 0;

    sData.clubs.forEach(function (c) {
      c.points.forEach(function (p) {
        if (!dateLabel && p.date) dateLabel = p.date;
        if (p.carry_yds > 0) {
          sumPct += (Math.abs(p.offline_yds) / p.carry_yds) * 100;
          count++;
        }
      });
      if (c.shots >= 2 && c.avg_carry > 0) {
        if (!history[c.club]) history[c.club] = [];
        history[c.club].push({
          date: dateLabel || sid,
          std_offline: c.std_offline,
          offline_pct: +((c.std_offline / c.avg_carry) * 100).toFixed(1),
          avg_carry: c.avg_carry,
          shots: c.shots
        });
      }
    });

    trend.push({ date: dateLabel || sid, avgPct: count ? +(sumPct / count).toFixed(1) : 0 });
  }

  state.sessionTrend = trend;
  state.clubProgress = history;
}
