// Neural network inference (multi-layer perceptron exported from scikit-learn).

export class IntentModel {
  constructor(spec) {
    this.spec = spec;
    this.classes = spec.classes;
    this.mean = spec.scaler.mean;
    this.scale = spec.scaler.scale;
    this.layers = spec.layers;
  }

  static async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load model (${res.status})`);
    return new IntentModel(await res.json());
  }

  /** Returns class probabilities for one feature vector. */
  predict(features) {
    let h = features.map((v, i) => (v - this.mean[i]) / this.scale[i]);
    this.layers.forEach((layer, li) => {
      const { W, b } = layer;
      const out = b.slice();
      for (let i = 0; i < h.length; i++) {
        const hi = h[i];
        const row = W[i];
        for (let j = 0; j < out.length; j++) out[j] += hi * row[j];
      }
      const last = li === this.layers.length - 1;
      h = last ? out : out.map((v) => (v > 0 ? v : 0)); // ReLU on hidden layers
    });
    const m = Math.max(...h);
    const e = h.map((v) => Math.exp(v - m));
    const s = e.reduce((a, c) => a + c, 0);
    return e.map((v) => v / s); // softmax
  }
}
