// Distance goals (saved in this browser) and the Finish Session popup
const GOALS_KEY = "distanceGoals";

function loadGoals() {
  try { return JSON.parse(localStorage.getItem(GOALS_KEY)) || {}; } catch (e) { return {}; }
}

function saveGoals(goals) {
  try { localStorage.setItem(GOALS_KEY, JSON.stringify(goals)); } catch (e) { /* storage blocked */ }
  state.goals = goals;
}

function goalsHTML() {
  const options = state.yardages.map(y => "<option value='" + esc(y.club) + "'>" + esc(y.club) + " (now " + y.number + " " + y.measure + ")</option>").join("");
  return "<div class='m-card' style='margin-bottom:14px;'><div class='m-label'>Distance Goals</div>"
    + "<div style='display:flex; gap:8px; flex-wrap:wrap; margin:8px 0;'>"
    + "<select class='pill' id='goalClub' aria-label='Club'>" + options + "</select>"
    + "<input class='pill' id='goalYards' type='number' min='20' max='400' placeholder='Target yds' aria-label='Target distance in yards' style='width:120px;' />"
    + "<button class='pill' data-goal-add>Set Goal</button></div><div id='goalList'></div></div>";
}

async function renderGoals() {
  const list = document.getElementById("goalList");
  if (!list) return;
  const entries = Object.entries(state.goals);
  const results = await Promise.all(entries.map(([club, target]) => fetchGoal(club, target)));
  list.innerHTML = results.map((r, i) => {
    const club = entries[i][0];
    const remove = "<button class='pill' data-goal-remove='" + esc(club) + "'>Remove</button>";
    if (!r) return "<div class='m-sub'>" + esc(club) + ": no shots to analyse. " + remove + "</div>";
    return "<div style='border-top:1px solid rgba(255,255,255,0.08); padding:8px 0; font-size:14px; color:#e6efe8;'>"
      + "<div style='display:flex; justify-content:space-between; align-items:center; gap:10px;'><span><b>" + esc(r.club) + "</b>: "
      + r.current + " &rarr; " + r.target + " yds " + r.measure + (r.gap > 0 ? " (" + r.gap + " to go)" : " &#10003; reached") + "</span>" + remove + "</div>"
      + "<ul style='margin:6px 0 0; padding-left:18px; line-height:1.5;'>" + r.tips.map(t => "<li>" + esc(t) + "</li>").join("") + "</ul></div>";
  }).join("") || "<div class='m-sub'>No goals yet.</div>";
}

function handleGoalClick(e) {
  if (e.target.closest("[data-goal-add]")) {
    const club = document.getElementById("goalClub").value;
    const target = Number(document.getElementById("goalYards").value);
    if (!club || target < 20 || target > 400) return;
    saveGoals(Object.assign({}, state.goals, { [club]: target }));
    renderGoals();
  }
  const remove = e.target.closest("[data-goal-remove]");
  if (remove) {
    const goals = Object.assign({}, state.goals);
    delete goals[remove.dataset.goalRemove];
    saveGoals(goals);
    renderGoals();
  }
}

function finishSession() {
  if (!state.yardages.length) return;
  document.getElementById("finishBody").innerHTML = state.yardages.map(y => {
    const name = "<td>" + esc(y.club) + "</td>";
    if (y.solid_shots < MIN_SAMPLE) return "<tr class='waiting'>" + name + "<td colspan='3'>" + playText(y, MIN_SAMPLE) + "</td></tr>";
    return "<tr>" + name + "<td><b>" + y.number + "</b> <small>" + y.measure + "</small></td><td>" + y.safe_carry
      + "</td><td class='nowrap'>" + y.low + "\u2013" + y.high + "</td></tr>";
  }).join("");
  const button = document.querySelector("#finishDialog .dialog-actions button");
  button.textContent = "Copy";
  const dialog = document.getElementById("finishDialog");
  dialog.showModal();
  dialog.scrollTop = 0; // focusing the first button would otherwise scroll past the title
}

function downloadNumbers() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([numbersCsv(state.yardages, MIN_SAMPLE)], { type: "text/csv" }));
  link.download = "club_numbers.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function copyNumbers(button) {
  const text = state.yardages.map(y => y.solid_shots < MIN_SAMPLE
    ? y.club + ": " + playText(y, MIN_SAMPLE)
    : y.club + ": play " + y.number + " yds " + y.measure + " (range " + y.low + " - " + y.high + ", safe carry " + y.safe_carry + ")").join("\n");
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch (e) {
    button.textContent = "Copy blocked";
  }
}
