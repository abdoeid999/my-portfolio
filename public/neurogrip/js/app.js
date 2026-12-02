import { FS } from "./dsp.js";
import { IntentModel } from "./model.js";
import { EEGSimulator } from "./simulator.js";
import { IntentController } from "./controller.js";
import { Hand, OBJECTS, TARGET_FORCE } from "./hand.js";
import { ThinkGearParser, SerialSource } from "./thinkgear.js";

const $ = (id) => document.getElementById(id);
const COLORS = { rest: "#64748b", blink: "#38bdf8", clench: "#f97316", relax: "#a78bfa" };
const CLASS_IDX = { rest: 0, blink: 1, clench: 2, relax: 3 };
const CLASS_NAMES = ["rest", "blink", "clench", "relax"];
const LABEL = { rest: "Rest", blink: "Blink", clench: "Jaw clench", relax: "Relax" };
const BAND_LABEL = { delta: "Delta", theta: "Theta", alpha: "Alpha", beta: "Beta", emg: "EMG" };
const SHOW = 5 * FS;                        // samples on screen
const FORCE_HISTORY = 600;                  // frames (~10 s)

const state = {
  source: "sim",
  sim: new EEGSimulator(),
  serial: null,
  queue: [],
  carry: 0,
  eeg: new Float32Array(SHOW),
  truth: new Uint8Array(SHOW),
  pred: new Uint8Array(SHOW),
  predNow: 0,
  head: 0,
  hand: new Hand(),
  force: new Float32Array(FORCE_HISTORY),
  forceHead: 0,
  poor: 0,
  lastSample: 0,
};

/* ---------- canvases ---------- */
function setupCanvas(cv) {
  const dpr = window.devicePixelRatio || 1;
  const r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width * dpr);
  cv.height = Math.round(r.height * dpr);
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W: r.width, H: r.height };
}
let eegC, handC, forceC;
function resize() {
  eegC = setupCanvas($("eegCanvas"));
  handC = setupCanvas($("handCanvas"));
  forceC = setupCanvas($("forceCanvas"));
}
window.addEventListener("resize", resize);

/* ---------- UI builders ---------- */
function makeBars(el, keys, labels, colorFor) {
  el.innerHTML = keys.map((k) =>
    `<div class="bar" data-k="${k}"><span>${labels[k]}</span><div class="track"><div class="fill" style="background:${colorFor(k)}"></div></div><output>–</output></div>`).join("");
  return Object.fromEntries(keys.map((k) => {
    const row = el.querySelector(`[data-k="${k}"]`);
    return [k, { row, fill: row.querySelector(".fill"), out: row.querySelector("output") }];
  }));
}
const bandColors = { delta: "#38bdf8", theta: "#22d3ee", alpha: "#a78bfa", beta: "#34d399", emg: "#f97316" };
const bandBars = makeBars($("bandBars"), Object.keys(BAND_LABEL), BAND_LABEL, (k) => bandColors[k]);
const probBars = makeBars($("probBars"), CLASS_NAMES, LABEL, (k) => COLORS[k]);

function log(text, cls = "") {
  const li = document.createElement("li");
  const t = new Date().toLocaleTimeString([], { hour12: false });
  li.innerHTML = `<time>${t}</time><span class="${cls}">${text}</span>`;
  $("log").prepend(li);
  while ($("log").children.length > 60) $("log").lastChild.remove();
}

function renderModelCard(model) {
  const m = model.spec.metrics;
  $("modelAcc").textContent = `${(m.accuracy * 100).toFixed(1)}% test accuracy`;
  const cm = m.confusion_matrix;
  const cells = ['<div class="h">true ↓ / pred →</div>', ...CLASS_NAMES.map((c) => `<div class="h">${c}</div>`)];
  cm.forEach((row, i) => {
    const total = row.reduce((a, b) => a + b, 0);
    cells.push(`<div class="h">${CLASS_NAMES[i]}</div>`);
    row.forEach((v, j) => {
      const p = total ? v / total : 0;
      const col = i === j ? `rgba(56,189,248,${0.12 + p * 0.6})` : `rgba(239,68,68,${Math.min(0.6, p * 4)})`;
      cells.push(`<div style="background:${col}">${(p * 100).toFixed(1)}%</div>`);
    });
  });
  $("confusion").style.gridTemplateColumns = `1.4fr repeat(${CLASS_NAMES.length}, 1fr)`;
  $("confusion").innerHTML = cells.join("");
  $("modelNote").textContent =
    `MLP (10 → 32 → 16 → 4) trained in Python on ${m.train_windows.toLocaleString()} windows, ` +
    `tested on ${m.test_windows.toLocaleString()} windows from ${m.test_sessions} unseen simulated users. ` +
    `Real-sensor accuracy needs calibration on recorded data.`;
}

/* ---------- signal handling ---------- */
function pushSamples(samples, truthClass) {
  const decisions = controller.push(samples, FS);
  for (const d of decisions) onDecision(d);
  for (let i = 0; i < samples.length; i++) {
    state.eeg[state.head] = samples[i];
    state.truth[state.head] = truthClass;
    state.pred[state.head] = state.predNow;
    state.head = (state.head + 1) % SHOW;
  }
}

function onDecision(d) {
  state.predNow = d.conf >= controller.threshold ? CLASS_IDX[d.cls] : 0;
  const best = d.proba.indexOf(Math.max(...d.proba));
  CLASS_NAMES.forEach((c, i) => {
    const b = probBars[c];
    b.fill.style.width = `${(d.proba[i] * 100).toFixed(1)}%`;
    b.out.textContent = `${Math.round(d.proba[i] * 100)}%`;
    b.row.classList.toggle("top", i === best);
  });
  for (const k of Object.keys(BAND_LABEL)) {
    const v = d.bands[k];
    const pct = Math.max(0, Math.min(100, ((Math.log10(v + 1e-3) + 1) / 5) * 100));
    bandBars[k].fill.style.width = `${pct}%`;
    bandBars[k].out.textContent = v >= 100 ? v.toFixed(0) : v.toFixed(1);
  }
  $("intent").textContent = LABEL[d.cls];
  $("intent").style.color = COLORS[d.cls];
  $("conf").textContent = `${Math.round(d.conf * 100)}%`;
  $("latency").textContent = `inference ${d.ms.toFixed(2)} ms`;
  if (d.command) applyCommand(d.command, d.cls, d.conf);
}

function applyCommand(cmd, cls, conf) {
  state.hand.setCommand(cmd);
  const chip = $("command");
  chip.textContent = cmd;
  chip.className = `cmd ${cmd} flash`;
  setTimeout(() => chip.classList.remove("flash"), 300);
  const what = { OPEN: "open hand", GRIP: "gentle grip (2 N)", FIRM: "firm grip (7 N)" }[cmd];
  log(`<span class="cmdtxt">${LABEL[cls]}</span> detected (${Math.round(conf * 100)}%) → ${what}`);
  if (state.serial && $("servoChk").checked) state.serial.send({ OPEN: "O", GRIP: "G", FIRM: "F" }[cmd]);
}

/* ---------- drawing ---------- */
function drawEEG() {
  const { ctx, W, H } = eegC;
  ctx.clearRect(0, 0, W, H);
  const top = 14, bottom = H - 30, mid = (top + bottom) / 2, range = 220;
  const y = (v) => mid - (v / range) * ((bottom - top) / 2);
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.fillStyle = "#475569";
  ctx.font = "10px ui-monospace, monospace";
  for (const v of [-200, -100, 0, 100, 200]) {
    ctx.beginPath(); ctx.moveTo(34, y(v)); ctx.lineTo(W, y(v)); ctx.stroke();
    ctx.fillText(`${v}`, 0, y(v) + 3);
  }
  ctx.fillText("µV", 0, top - 2);
  const x0 = 36, w = W - x0;
  const strip = (arr, yy, label) => {
    ctx.fillStyle = "#475569"; ctx.fillText(label, 0, yy + 8);
    let runStart = 0, cur = arr[(state.head) % SHOW];
    for (let i = 1; i <= SHOW; i++) {
      const v = i < SHOW ? arr[(state.head + i) % SHOW] : -1;
      if (v !== cur) {
        ctx.fillStyle = COLORS[CLASS_NAMES[cur]];
        ctx.globalAlpha = cur === 0 ? 0.25 : 0.9;
        ctx.fillRect(x0 + (runStart / SHOW) * w, yy, ((i - runStart) / SHOW) * w + 0.5, 9);
        ctx.globalAlpha = 1;
        runStart = i; cur = v;
      }
    }
  };
  if (state.source === "sim") strip(state.truth, H - 26, "user");
  strip(state.pred, H - 13, "model");

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  const step = Math.max(1, Math.floor(SHOW / w / 1.5));
  for (let i = 0; i < SHOW; i += step) {
    const v = state.eeg[(state.head + i) % SHOW];
    const px = x0 + (i / SHOW) * w, py = Math.max(top, Math.min(bottom, y(v)));
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawForce() {
  const { ctx, W, H } = forceC;
  ctx.clearRect(0, 0, W, H);
  const y = (f) => H - 4 - (f / 15) * (H - 8);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath(); ctx.moveTo(0, y(0)); ctx.lineTo(W, y(0)); ctx.stroke();
  const h = state.hand;
  if (h.command !== "OPEN" && h.feedback && h.contact !== null) {
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath(); ctx.moveTo(0, y(TARGET_FORCE[h.command])); ctx.lineTo(W, y(TARGET_FORCE[h.command])); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i < FORCE_HISTORY; i++) {
    const f = state.force[(state.forceHead + i) % FORCE_HISTORY];
    const px = (i / (FORCE_HISTORY - 1)) * W;
    if (i === 0) ctx.moveTo(px, y(f)); else ctx.lineTo(px, y(f));
  }
  ctx.stroke();
}

function updateFeedbackPanel() {
  const h = state.hand;
  const f = h.sensor;
  $("forceVal").textContent = `${f.toFixed(1)} N`;
  $("forceBar").style.width = `${Math.min(100, (f / 15) * 100)}%`;
  const tgt = $("forceTarget");
  if (h.feedback && h.command !== "OPEN") {
    tgt.style.display = "block";
    tgt.style.left = `${(TARGET_FORCE[h.command] / 15) * 100}%`;
  } else tgt.style.display = "none";
  const lim = $("forceLimit");
  if (Number.isFinite(h.obj.breakAt) && !h.broken) {
    lim.style.display = "block";
    lim.style.left = `${Math.min(100, (h.obj.breakAt / 15) * 100)}%`;
  } else lim.style.display = "none";
  const level = Math.min(1, f / 8);
  $("hapticDot").style.background = level > 0 ? `rgba(56,189,248,${0.3 + level * 0.7})` : "#263238";
  $("hapticDot").style.boxShadow = level > 0 ? `0 0 ${6 + level * 18}px rgba(56,189,248,${level})` : "none";
  $("hapticVal").textContent = level > 0 ? `${Math.round(level * 100)}% intensity · ${f < 1 ? "light touch" : f < 4 ? "holding" : "strong squeeze"}` : "off";
  $("fbMode").textContent = h.feedback ? "closed loop · force-controlled" : "open loop · position only";
}

/* ---------- main loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.source === "sim") {
    state.carry += dt * FS;
    const n = Math.floor(state.carry);
    state.carry -= n;
    // feed in small blocks so the ground-truth strip lines up with the signal
    for (let done = 0; done < n; done += 32) {
      const k = Math.min(32, n - done);
      const truth = CLASS_IDX[state.sim.truth()];
      pushSamples(state.sim.next(k), truth);
    }
  } else if (state.queue.length) {
    const s = state.queue.splice(0, state.queue.length);
    pushSamples(Float32Array.from(s), 0);
  }
  const ev = state.hand.update(dt);
  if (ev) log(ev, "warn");
  state.force[state.forceHead] = state.hand.sensor;
  state.forceHead = (state.forceHead + 1) % FORCE_HISTORY;

  drawEEG();
  state.hand.draw(handC.ctx, handC.W, handC.H);
  drawForce();
  updateFeedbackPanel();
  if (state.source === "serial") updateSignalChip();
  requestAnimationFrame(frame);
}

/* ---------- controls ---------- */
function simEvent(kind) {
  if (state.source !== "sim") return;
  state.sim.trigger(kind);
  const btn = document.querySelector(`[data-ev="${kind}"]`);
  btn?.classList.add("pulse");
  setTimeout(() => btn?.classList.remove("pulse"), 400);
  log(`user: ${kind === "eyemove" ? "eye movement (should be ignored)" : LABEL[kind].toLowerCase()}`);
}
document.querySelectorAll("[data-ev]").forEach((b) => b.addEventListener("click", () => simEvent(b.dataset.ev)));
window.addEventListener("keydown", (e) => {
  if (e.target.closest("select, input:not([type=checkbox])") || e.metaKey || e.ctrlKey) return;
  const k = { b: "blink", c: "clench", r: "relax", e: "eyemove" }[e.key.toLowerCase()];
  if (k) simEvent(k);
});
$("autoChk").addEventListener("change", (e) => {
  state.sim.auto = e.target.checked;
  log(e.target.checked ? "auto demo on: the simulated user acts on their own" : "auto demo off");
});
$("objectSel").addEventListener("change", (e) => { state.hand.setObject(e.target.value); log(`object: ${OBJECTS[e.target.value].label}`); });
$("resetObj").addEventListener("click", () => { state.hand.setObject(state.hand.objectKey); state.hand.a = 0; state.hand.setCommand("OPEN"); $("command").textContent = "OPEN"; $("command").className = "cmd OPEN"; });
$("feedbackChk").addEventListener("change", (e) => {
  state.hand.feedback = e.target.checked;
  log(e.target.checked ? "force feedback ON: grip stops at target force" : "force feedback OFF: hand closes to a fixed position", e.target.checked ? "" : "warn");
});

function setSource(src) {
  state.source = src;
  $("srcSim").classList.toggle("active", src === "sim");
  $("srcSerial").classList.toggle("active", src === "serial");
  $("simButtons").classList.toggle("hidden", src !== "sim");
  $("serialPanel").classList.toggle("hidden", src !== "serial");
  $("ctrlHint").textContent = src === "sim" ? "Simulated user · press a key or button" : "Live sensor · blink, clench your jaw, or close your eyes and relax";
  $("signal").textContent = src === "sim" ? "Simulated signal" : state.serial ? "Connected" : "Not connected";
  $("signal").className = "chip";
  state.eeg.fill(0); state.truth.fill(0); state.pred.fill(0);
}
$("srcSim").addEventListener("click", () => setSource("sim"));
$("srcSerial").addEventListener("click", () => {
  setSource("serial");
  if (!SerialSource.supported()) {
    $("connectBtn").disabled = true;
    $("serialMsg").textContent = "Your browser can't open serial ports. Use Google Chrome or Microsoft Edge for the live NeuroSky sensor (Safari and Firefox don't support Web Serial).";
  } else {
    $("serialMsg").textContent = "Pair the MindWave over Bluetooth (or plug in the Arduino bridge), then click Connect and pick the port. Baud rate 57600.";
  }
});

function updateSignalChip() {
  const chip = $("signal");
  if (!state.serial) return;
  const stale = performance.now() - state.lastSample > 1500;
  if (stale) { chip.textContent = "No data"; chip.className = "chip bad"; }
  else if (state.poor >= 200) { chip.textContent = "Sensor not on forehead"; chip.className = "chip bad"; }
  else if (state.poor > 50) { chip.textContent = `Weak contact (${state.poor})`; chip.className = "chip bad"; }
  else { chip.textContent = "Good signal"; chip.className = "chip good"; }
}

$("connectBtn").addEventListener("click", async () => {
  if (state.serial) {
    await state.serial.disconnect();
    state.serial = null;
    $("connectBtn").textContent = "Connect NeuroSky / Arduino";
    log("sensor disconnected");
    setSource("serial");
    return;
  }
  const parser = new ThinkGearParser({
    onRaw: (uv) => { state.queue.push(uv); state.lastSample = performance.now(); },
    onPoorSignal: (v) => { state.poor = v; },
  });
  try {
    const src = new SerialSource(parser);
    await src.connect(57600);
    state.serial = src;
    $("connectBtn").textContent = "Disconnect";
    log("sensor connected: waiting for ThinkGear packets…");
  } catch (err) {
    log(`could not connect: ${err.message}`, "warn");
  }
});

/* ---------- start ---------- */
let controller;
(async () => {
  resize();
  try {
    const model = await IntentModel.load("model/model.json");
    controller = new IntentController(model);
    renderModelCard(model);
    log("model loaded · press B, C or R (or turn on Auto demo)");
    requestAnimationFrame(frame);
  } catch (err) {
    log(`Model failed to load: ${err.message}. Serve this folder over HTTP (see README).`, "warn");
  }
})();
