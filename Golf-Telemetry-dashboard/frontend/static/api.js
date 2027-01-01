// Server calls
async function fetchTelemetry(session, outliers) {
  const res = await fetch("/api/telemetry?session=" + encodeURIComponent(session) + "&filter_outliers=" + outliers);
  return res.json();
}

// Raw FlightScope exports have no date, so suggest the latest matching weekday
function guessSessionDate(filename) {
  const day = filename.match(/(sun|mon|tue|wed|thu|fri|sat)/i);
  const date = new Date();
  if (day) {
    const wanted = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(day[1].toLowerCase());
    date.setDate(date.getDate() - ((date.getDay() - wanted + 7) % 7));
  }
  const pad = n => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

async function fetchGoal(club, target) {
  const res = await fetch("/api/goal?club=" + encodeURIComponent(club) + "&target=" + target);
  return res.ok ? res.json() : null;
}

async function uploadCsv(file) {
  const form = new FormData();
  form.append("file", file);
  const header = (await file.slice(0, 2000).text()).split("\n")[0];
  if (header.includes("Ball (mph)")) {
    const date = window.prompt("FlightScope export: what date was this session? (YYYY-MM-DD)", guessSessionDate(file.name));
    if (date === null) return null;
    form.append("date", date.trim());
  }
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
