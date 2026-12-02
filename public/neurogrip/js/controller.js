// The controller: EEG samples -> features -> neural network -> stable hand commands.
import { WIN, HOP, extract } from "./dsp.js";

// What each detected intent does to the hand.
export const INTENT_TO_COMMAND = {
  blink: "GRIP",      // eye blink       -> close hand, gentle grip
  clench: "FIRM",     // jaw clench      -> firm (power) grip
  relax: "OPEN",      // relax / alpha   -> open hand, release
  rest: null,         // nothing         -> hold current state
};

export class IntentController {
  constructor(model, { threshold = 0.7, confirmWindows = 2, refractory = 0.8 } = {}) {
    this.model = model;
    this.buf = new Float32Array(WIN);
    this.filled = 0;
    this.sinceHop = 0;
    this.threshold = threshold;           // minimum probability to act
    this.confirmWindows = confirmWindows; // consecutive agreeing windows needed
    this.refractory = refractory;         // seconds to ignore after a command
    this.streak = { cls: null, n: 0 };
    this.lastCommandAt = -Infinity;
    this.t = 0;
    this.last = null;
  }

  /** Feed new samples; returns a list of decisions made (one per 125 ms hop). */
  push(samples, fs) {
    const decisions = [];
    for (const s of samples) {
      this.buf.copyWithin(0, 1);
      this.buf[WIN - 1] = s;
      this.filled = Math.min(WIN, this.filled + 1);
      this.t += 1 / fs;
      if (++this.sinceHop >= HOP && this.filled === WIN) {
        this.sinceHop = 0;
        decisions.push(this._decide());
      }
    }
    return decisions;
  }

  _decide() {
    const t0 = performance.now();
    const { features, bands } = extract(this.buf);
    const proba = this.model.predict(features);
    const ms = performance.now() - t0;
    const best = proba.indexOf(Math.max(...proba));
    const cls = this.model.classes[best];
    const conf = proba[best];

    if (conf >= this.threshold && cls === this.streak.cls) this.streak.n++;
    else this.streak = { cls: conf >= this.threshold ? cls : null, n: conf >= this.threshold ? 1 : 0 };

    let command = null;
    const ready = this.t - this.lastCommandAt >= this.refractory;
    if (this.streak.n === this.confirmWindows && INTENT_TO_COMMAND[cls] && ready) {
      command = INTENT_TO_COMMAND[cls];
      this.lastCommandAt = this.t;
    }
    this.last = { t: this.t, proba, cls, conf, features, bands, command, ms };
    return this.last;
  }
}
