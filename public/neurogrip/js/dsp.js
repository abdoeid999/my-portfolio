// Signal processing for one 1-second EEG window.
// Mirrors ml/features.py exactly (verified by tests/test_parity.mjs).

export const FS = 512;
export const WIN = 512;
export const HOP = 64;
export const BANDS = {
  delta: [1, 4],
  theta: [4, 8],
  alpha: [8, 13],
  beta: [13, 30],
  emg: [30, 100],
};
const EPS = 1e-6;

const HANN = new Float64Array(WIN);
let HANN_SQ = 0;
for (let i = 0; i < WIN; i++) {
  HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN);
  HANN_SQ += HANN[i] * HANN[i];
}

// In-place iterative radix-2 FFT (n must be a power of two).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

function centered(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m += x[i];
  m /= x.length;
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] - m;
  return y;
}

/** Power per band (uV^2) from a Hann-windowed periodogram. Also returns the spectrum. */
export function bandPowers(xRaw) {
  const x = centered(xRaw);
  const re = new Float64Array(WIN), im = new Float64Array(WIN);
  for (let i = 0; i < WIN; i++) re[i] = x[i] * HANN[i];
  fft(re, im);
  const nBins = WIN / 2 + 1;
  const spec = new Float64Array(nBins);
  const norm = FS * HANN_SQ;
  for (let k = 0; k < nBins; k++) spec[k] = (re[k] * re[k] + im[k] * im[k]) / norm;
  const out = {};
  for (const [name, [lo, hi]] of Object.entries(BANDS)) {
    let s = 0;
    for (let k = 0; k < nBins; k++) {
      const f = (k * FS) / WIN;
      if (f >= lo && f < hi && !(f >= 48 && f < 52)) s += spec[k];
    }
    out[name] = s;
  }
  return { bands: out, spectrum: spec };
}

/** Feature vector, same order as model.features. */
export function extract(xRaw) {
  const x = centered(xRaw);
  const n = x.length;
  let mn = Infinity, mx = -Infinity, ll = 0, ms = 0, v = 0, m3 = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] < mn) mn = x[i];
    if (x[i] > mx) mx = x[i];
    v += x[i] * x[i];
    m3 += x[i] * x[i] * x[i];
    if (i > 0) {
      const d = Math.abs(x[i] - x[i - 1]);
      ll += d;
      if (d > ms) ms = d;
    }
  }
  const sd = Math.sqrt(v / n) + EPS;
  const { bands } = bandPowers(x);
  const total = bands.delta + bands.theta + bands.alpha + bands.beta;
  return {
    features: [
      Math.log(mx - mn + 1),
      Math.log(ll / (n - 1) + EPS),
      Math.log(ms + EPS),
      m3 / n / sd ** 3,
      Math.log(bands.delta + EPS),
      Math.log(bands.theta + EPS),
      Math.log(bands.alpha + EPS),
      Math.log(bands.beta + EPS),
      Math.log(bands.emg + EPS),
      bands.alpha / (total + EPS),
    ],
    bands,
  };
}
