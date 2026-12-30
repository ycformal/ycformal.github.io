"use strict";

const byId = id => document.getElementById(id);
const stages = [...document.querySelectorAll(".rounds button")];
const time = frame => (frame * 1001 / 30000).toFixed(2) + " s";
let iteration = 4;
let selected = 8;

function showFrame(index) {
  selected = index;
  byId("overlay").src = "assets/maps/" + String(iteration * 16 + index).padStart(2, "0") + ".webp";
  byId("play-here").title = "Play video from " + time(rounds[iteration].frames[index]);
  byId("play-here").setAttribute("aria-label", byId("play-here").title);
  const { frames, scores } = rounds[iteration];
  const display = (id, pos) => {
    const frame = frames[pos];
    const img = byId(id);
    img.src = "assets/frames/" + frame + ".jpg";
    img.nextElementSibling.textContent = time(frame);
    if (id === "center") {
      img.alt = "NeXT-QA dog video at " + time(frame) + ", saliency " + scores[pos].toFixed(3);
    }
  };
  display("center", index);
  display("left", index === 0 ? 1 : Math.max(0, index - 8));
  display("right", index === 15 ? 14 : Math.min(15, index + 3));
  points.forEach((point, i) => point.setAttribute("aria-pressed", String(i === index)));
}

const points = rounds[0].frames.map((_, i) => {
  const point = document.createElement("button");
  point.type = "button";
  point.className = "point";
  point.addEventListener("click", () => showFrame(i));
  point.addEventListener("keydown", event => {
    if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    const next = (i + (event.key === "ArrowRight" ? 1 : 15)) % 16;
    points[next].focus();
    showFrame(next);
  });
  byId("points").append(point);
  return point;
});

function showRound(round) {
  const target = rounds[iteration].frames[selected];
  iteration = round;
  const { frames, scores, kl } = rounds[round];
  let nearest = 0;
  const coords = frames.map((frame, i) => {
    if (Math.abs(frame - target) < Math.abs(frames[nearest] - target)) nearest = i;
    const x = 500 * frame / 1347;
    const y = 72 - 60 * scores[i];
    points[i].style.left = x / 5 + "%";
    points[i].style.top = y / 78 * 100 + "%";
    points[i].title = time(frame) + " · Saliency " + scores[i].toFixed(3);
    points[i].setAttribute("aria-label", points[i].title);
    return x.toFixed(2) + " " + y.toFixed(2);
  });
  const line = "M" + coords.join(" L");
  byId("curve").setAttribute("d", line);
  byId("fill").setAttribute("d", line + " L500 72 L0 72 Z");
  byId("kl").textContent = "KL " + kl.toFixed(4);
  stages.forEach((button, i) => button.setAttribute("aria-pressed", String(round === i)));
  showFrame(nearest);
}

stages.forEach((button, i) => button.addEventListener("click", () => showRound(i)));
showRound(iteration);

const table = byId("scores");
function drawBars() {
  const rows = [...table.rows];
  const charts = [];
  for (let i = 1; i <= 5; i++) {
    const subtitle = i === 5 && byId("subtitles").checked ? 1 : 0;
    const values = rows.slice(-2).map(row => Number(row.cells[i].textContent.split("/")[subtitle]));
    const bar = document.createElement("div");
    bar.className = "bar";
    const name = document.createElement("strong");
    name.textContent = rows[0].cells[i].textContent;
    const stack = document.createElement("div");
    for (const [j, value] of values.entries()) {
      const row = document.createElement("div");
      row.className = "bar-row";
      row.style.setProperty("--w", value + "%");
      row.textContent = value.toFixed(1);
      row.setAttribute("aria-label", (j ? "QSTAR " : "InternVL3-78B ") + value + "%");
      stack.append(row);
    }
    const delta = document.createElement("b");
    delta.textContent = "+" + (values[1] - values[0]).toFixed(1);
    bar.append(name, stack, delta);
    charts.push(bar);
  }
  byId("bars").replaceChildren(...charts);
}
byId("subtitles").addEventListener("change", drawBars);
drawBars();

const wipe = byId("wipe");
function setWipe() {
  byId("exposure").style.setProperty("--split",wipe.value+"%");
  wipe.setAttribute("aria-valuetext",wipe.value + "% raw frame, " + (100-wipe.value) + "% heatmap");
}
wipe.addEventListener("input",setWipe);
setWipe();
