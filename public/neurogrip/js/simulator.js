// Real-time version of ml/simulator.py: same signal model, generated sample by sample.
import { FS } from "./dsp.js";

const PINK_POLES = [0.99765, 0.963, 0.57];
const PINK_GAINS = [0.099046, 0.2965164, 1.0526913];
const PINK_DIRECT = 0.1848;
const PINK_GAIN = 1 / 2.976;
const EMG_GAIN = 1 / 0.8144;
const EMG_A = (() => {
  const rc = 1 / (2 * Math.PI * 25);
  return rc / (rc + 1 / FS);
})();

const uni = (a, b) => a + Math.random() * (b - a);
let spare = null;
function gauss() {
  if (spare !== null) { const s = spare; spare = null; return s; }
  let u, v, s;
  do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
  const m = Math.sqrt((-2 * Math.log(s)) / s);
  spare = v * m;
  return u * m;
}
function raisedCos(k, n, ramp) {
  const r = Math.min(ramp, Math.floor(n / 2));
  if (k < r) return 0.5 - 0.5 * Math.cos((Math.PI * k) / r);
  if (k >= n - r) return 0.5 - 0.5 * Math.cos((Math.PI * (n - 1 - k + 1)) / r);
  return 1;
}

export function makeEvent(kind, start) {
  switch (kind) {
    case "blink": return { kind, start, dur: Math.floor(uni(0.2, 0.4) * FS), amp: uni(80, 250) };
    case "clench": return { kind, start, dur: Math.floor(uni(0.6, 1.3) * FS), amp: uni(20, 55) };
    case "relax": return { kind, start, dur: Math.floor(uni(3, 5) * FS), amp: uni(14, 28) };
    case "eyemove": return { kind, start, dur: Math.floor(uni(0.6, 1.2) * FS), amp: uni(20, 60) * (Math.random() < 0.5 ? -1 : 1) };
    default: throw new Error(kind);
  }
}

export class EEGSimulator {
  constructor() {
    this.newSession();
    this.i = 0;
    this.events = [];
    this.b = [0, 0, 0];
    this.emgX = 0; this.emgY = 0;
    this.phase = 0;
    this.auto = false;
    this.nextAuto = FS * 2;
  }

  newSession() {
    this.noise = uni(6, 12);
    this.alphaBase = uni(2, 6);
    this.alphaFreq = uni(9, 11.5);
    this.mains = uni(0, 3);
    this.wander = uni(5, 25);
    this.wf = [uni(0.1, 0.4), uni(0.1, 0.4)];
    this.wp = [uni(0, 6.283), uni(0, 6.283)];
    this.amPh = uni(0, 6.283);
  }

  /** Schedule an event; returns it so the UI can show the "ground truth". */
  trigger(kind, delay = 0) {
    const e = makeEvent(kind, this.i + Math.floor(delay * FS));
    this.events.push(e);
    return e;
  }

  /** Ground truth: what the simulated person is doing right now. */
  truth() {
    for (const e of this.events) {
      if (e.kind !== "eyemove" && this.i >= e.start && this.i < e.start + e.dur) return e.kind;
    }
    return "rest";
  }

  _autoSchedule() {
    if (!this.auto || this.i < this.nextAuto || this.events.some((e) => this.i < e.start + e.dur)) return;
    const r = Math.random();
    const kind = r < 0.15 ? "eyemove" : ["blink", "clench", "relax"][Math.floor(Math.random() * 3)];
    const e = this.trigger(kind);
    if (kind === "blink" && Math.random() < 0.3) this.trigger("blink", (e.dur / FS) + uni(0.15, 0.3));
    this.nextAuto = this.i + e.dur + Math.floor(uni(1.5, 3.5) * FS);
  }

  /** Generate the next n samples (microvolts). */
  next(n) {
    const out = new Float32Array(n);
    for (let s = 0; s < n; s++, this.i++) {
      this._autoSchedule();
      const t = this.i / FS;
      const w = gauss();
      let pink = PINK_DIRECT * w;
      for (let k = 0; k < 3; k++) { this.b[k] = PINK_POLES[k] * this.b[k] + PINK_GAINS[k] * w; pink += this.b[k]; }
      let x = this.noise * pink * PINK_GAIN;
      x += this.wander * 0.5 * (Math.sin(2 * Math.PI * this.wf[0] * t + this.wp[0]) + Math.sin(2 * Math.PI * this.wf[1] * t + this.wp[1]));
      x += this.mains * Math.sin(2 * Math.PI * 50 * t);

      const wn = gauss();
      this.emgY = EMG_A * (this.emgY + wn - this.emgX);
      this.emgX = wn;
      const emg = this.emgY * EMG_GAIN;

      let alphaAmp = this.alphaBase;
      for (const e of this.events) {
        const k = this.i - e.start;
        if (k < 0) continue;
        if (e.kind === "relax" && k < e.dur) alphaAmp += e.amp * raisedCos(k, e.dur, Math.floor(0.5 * FS));
        else if (e.kind === "clench" && k < e.dur) x += e.amp * raisedCos(k, e.dur, Math.floor(0.1 * FS)) * emg;
        else if (e.kind === "eyemove" && k < e.dur) x += e.amp * Math.sin((Math.PI * k) / e.dur);
        else if (e.kind === "blink") {
          const under = Math.floor(e.dur * 0.6);
          if (k < e.dur) x += e.amp * Math.sin((Math.PI * k) / e.dur) ** 1.5;
          else if (k < e.dur + under) x += e.amp * -0.15 * Math.sin((Math.PI * (k - e.dur)) / under);
        }
      }
      const freq = this.alphaFreq + 0.3 * Math.sin(2 * Math.PI * 0.1 * t);
      this.phase += (2 * Math.PI * freq) / FS;
      x += alphaAmp * (1 + 0.3 * Math.sin(2 * Math.PI * 0.3 * t + this.amPh)) * Math.sin(this.phase);
      out[s] = x;
    }
    this.events = this.events.filter((e) => this.i < e.start + e.dur * 1.7);
    return out;
  }
}
