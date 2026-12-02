// Prosthetic hand: kinematics, grip physics with force feedback, and drawing.

// Geometry in logical units (canvas is 600 x 420 logical px).
const FINGER = { base: [262, 152], len: [62, 44, 34], flex: [1.5, 1.6, 1.2], start: -0.6, dir: 1, w: 22 };
const THUMB = { base: [252, 248], len: [50, 38], flex: [1.3, 1.1], start: 0.7, dir: -1, w: 24 };
const OBJ_CENTER = [340, 210];

export const OBJECTS = {
  none: { label: "No object" },
  ball: { label: "Foam ball", r: 42, k: 25, breakAt: Infinity, color: "#f97316" },
  egg: { label: "Egg (fragile)", r: 36, k: 120, breakAt: 3, color: "#f5ead6" },
  can: { label: "Soda can", r: 40, k: 60, breakAt: 12, color: "#94a3b8" },
};
export const TARGET_FORCE = { GRIP: 2.0, FIRM: 7.0 };   // newtons
const OPEN_LOOP_APERTURE = { GRIP: 0.75, FIRM: 1.0 };   // position-only control (no feedback)
const STALL_FORCE = 15;                                  // motor limit (N)
const VMAX = 1.6;                                        // aperture units per second

export function chain(spec, a) {
  const pts = [spec.base];
  let th = spec.start, [x, y] = spec.base;
  spec.len.forEach((L, i) => {
    th += spec.dir * spec.flex[i] * a;
    x += L * Math.cos(th);
    y += L * Math.sin(th);
    pts.push([x, y]);
  });
  return pts;
}

function segDist(p, a, b) {
  const [px, py] = p, [ax, ay] = a, [bx, by] = b;
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Smallest aperture at which this digit touches a round object of radius r. */
export function contactAperture(spec, r) {
  for (let a = 0; a <= 1.0001; a += 0.002) {
    const pts = chain(spec, a);
    for (let i = 0; i < pts.length - 1; i++) {
      if (segDist(OBJ_CENTER, pts[i], pts[i + 1]) <= r + spec.w / 2) return a;
    }
  }
  return null;
}

export class Hand {
  constructor() {
    this.a = 0;              // aperture: 0 = fully open, 1 = fully closed
    this.command = "OPEN";
    this.feedback = true;
    this.force = 0;          // measured grip force (N)
    this.sensor = 0;         // noisy force-sensor reading
    this.setObject("ball");
  }

  setObject(key) {
    this.objectKey = key;
    this.obj = OBJECTS[key];
    this.broken = false;
    if (this.obj.r) {
      this.cFinger = contactAperture(FINGER, this.obj.r);
      this.cThumb = contactAperture(THUMB, this.obj.r);
      this.contact = Math.max(this.cFinger, this.cThumb);
    } else {
      this.contact = this.cFinger = this.cThumb = null;
    }
  }

  setCommand(cmd) { this.command = cmd; }

  /** Advance physics by dt seconds. Returns an event string if something notable happened. */
  update(dt) {
    let event = null;
    const hasObj = this.contact !== null && !this.broken;
    const maxA = hasObj ? Math.min(1, this.contact + STALL_FORCE / this.obj.k) : 1;
    let da = 0;
    if (this.command === "OPEN") {
      da = -VMAX;
    } else if (this.command === "GRIP" || this.command === "FIRM") {
      if (this.feedback && hasObj && this.a >= this.contact) {
        // closed-loop force control: squeeze until the force sensor reads the target
        const err = TARGET_FORCE[this.command] - this.sensor;
        da = Math.max(-VMAX, Math.min(VMAX, 0.15 * err));
      } else if (this.feedback) {
        da = VMAX;                                   // approach until contact
        if (!hasObj && this.a >= OPEN_LOOP_APERTURE.FIRM) da = 0;
      } else {
        const target = OPEN_LOOP_APERTURE[this.command]; // open loop: go to a fixed position
        da = Math.sign(target - this.a) * Math.min(VMAX, Math.abs(target - this.a) / dt);
      }
    }
    this.a = Math.max(0, Math.min(maxA, this.a + da * dt));
    this.force = hasObj ? Math.max(0, (this.a - this.contact) * this.obj.k) : 0;
    this.sensor = Math.max(0, this.force + (this.force > 0 ? (Math.random() - 0.5) * 0.08 : 0));
    if (hasObj && this.force > this.obj.breakAt) {
      this.broken = true;
      this.force = this.sensor = 0;
      event = `${this.obj.label.replace(" (fragile)", "")} crushed at ${this.obj.breakAt} N limit!`;
    }
    return event;
  }

  draw(ctx, W, H, accent = "#38BDF8") {
    // Fit the area the hand and objects actually occupy (logical units) to the canvas.
    const BOX = { x: 10, y: 55, w: 410, h: 275 };
    const s = Math.min(W / BOX.w, H / BOX.h) * 0.94;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate((W - BOX.w * s) / 2 - BOX.x * s, (H - BOX.h * s) / 2 - BOX.y * s);
    ctx.scale(s, s);

    // object
    const o = this.obj;
    if (o.r) {
      const [cx, cy] = OBJ_CENTER;
      const squash = this.broken ? 0 : Math.min(0.18, this.force * (this.objectKey === "egg" ? 0.004 : 0.012));
      ctx.save();
      ctx.translate(cx, cy);
      if (this.objectKey === "egg") {
        if (this.broken) drawBrokenEgg(ctx, o.r);
        else {
          ctx.fillStyle = shade(ctx, o.color, o.r);
          ctx.beginPath(); ctx.ellipse(0, 0, o.r * 0.82, o.r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else if (this.objectKey === "can") {
        const crushed = this.broken ? 0.55 : 1 - squash;
        const w = o.r * 1.5 * crushed, h = o.r * 2.1;
        const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
        g.addColorStop(0, "#64748b"); g.addColorStop(0.35, "#e2e8f0"); g.addColorStop(1, "#475569");
        ctx.fillStyle = g;
        roundRect(ctx, -w / 2, -h / 2, w, h, 10); ctx.fill();
        ctx.fillStyle = "#dc2626"; ctx.fillRect(-w / 2, -h * 0.15, w, h * 0.3);
        ctx.fillStyle = "#fff"; ctx.font = "bold 13px system-ui"; ctx.textAlign = "center";
        ctx.fillText(this.broken ? "crushed" : "SODA", 0, 5);
      } else {
        ctx.scale(1 + squash * 0.6, 1 - squash);
        ctx.fillStyle = shade(ctx, o.color, o.r);
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // forearm socket
    const arm = ctx.createLinearGradient(0, 150, 0, 260);
    arm.addColorStop(0, "#334155"); arm.addColorStop(1, "#1e293b");
    ctx.fillStyle = arm;
    roundRect(ctx, 20, 160, 150, 90, 26); ctx.fill();
    ctx.fillStyle = accent; ctx.globalAlpha = 0.85;
    roundRect(ctx, 40, 198, 100, 6, 3); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#94a3b8"; ctx.font = "600 11px system-ui"; ctx.textAlign = "left";
    ctx.fillText("EEG CONTROLLED", 44, 226);

    // palm
    const palm = ctx.createLinearGradient(150, 140, 270, 260);
    palm.addColorStop(0, "#64748b"); palm.addColorStop(1, "#334155");
    ctx.fillStyle = palm;
    roundRect(ctx, 150, 136, 122, 128, 28); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 2; ctx.stroke();

    // digits (stop visually where each one touches the object)
    const hasObj = this.contact !== null && !this.broken;
    const aF = hasObj ? Math.min(this.a, this.cFinger) : this.a;
    const aT = hasObj ? Math.min(this.a, this.cThumb) : this.a;
    drawDigit(ctx, { ...FINGER, base: [FINGER.base[0] - 6, FINGER.base[1] + 14] }, aF * 0.96, "#3b4a5e", accent, false);
    drawDigit(ctx, FINGER, aF, "#7c8ca3", accent, this.force > 0);
    drawDigit(ctx, THUMB, aT, "#7c8ca3", accent, this.force > 0);
    ctx.restore();
  }
}

function drawDigit(ctx, spec, a, color, accent, touching) {
  const pts = chain(spec, a);
  ctx.lineCap = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.strokeStyle = color;
    ctx.lineWidth = spec.w - i * 2;
    ctx.beginPath(); ctx.moveTo(...pts[i]); ctx.lineTo(...pts[i + 1]); ctx.stroke();
  }
  pts.slice(0, -1).forEach((p, i) => {
    ctx.fillStyle = "#1e293b";
    ctx.beginPath(); ctx.arc(p[0], p[1], (spec.w - i * 2) * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(p[0], p[1], 2.5, 0, Math.PI * 2); ctx.fill();
  });
  const tip = pts[pts.length - 1];
  ctx.fillStyle = touching ? accent : "#475569";
  ctx.shadowColor = accent; ctx.shadowBlur = touching ? 14 : 0;
  ctx.beginPath(); ctx.arc(tip[0], tip[1], 5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

function drawBrokenEgg(ctx, r) {
  ctx.fillStyle = "#facc15";
  ctx.beginPath(); ctx.ellipse(0, r * 0.75, r * 1.3, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff7ed";
  ctx.beginPath(); ctx.ellipse(0, r * 0.75, r * 0.5, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f5ead6";
  [[-30, 0.45], [26, 0.5], [-8, 0.58]].forEach(([x, k]) => {
    ctx.beginPath(); ctx.moveTo(x - 12, r * k); ctx.lineTo(x, r * k - 18); ctx.lineTo(x + 12, r * k); ctx.closePath(); ctx.fill();
  });
}

function shade(ctx, color, r) {
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, color); g.addColorStop(1, "#1e293b");
  return g;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
