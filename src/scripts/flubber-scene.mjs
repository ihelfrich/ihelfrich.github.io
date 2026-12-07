// A damped spring chain gives neighbouring pieces of the surface a shared ripple.
// The reference contour and samples are always calculated from the statistical model.
import { clamp, experiments, moments } from "../lib/flubber.mjs";

export function createScene(canvas, gestures) {
  const ctx = canvas.getContext("2d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const N = 185;
  const displacement = new Float64Array(N),
    velocity = new Float64Array(N);
  let pourTimer = null,
    pinch = null,
    activeFamily = null;
  const fingers = new Map();
  let volumeScale = 1;
  const bubbles = Array.from({ length: 75 }, (_, i) => ({
    anchor: (i * 0.618034 + 0.07) % 1,
    depth: (i * 0.41421 + 0.13) % 1,
    dx: 0,
    drift: 0,
    radius: 1.3 + ((i * 1.79) % 4.8),
  }));
  let state,
    model,
    modelMoments,
    pinModel = null,
    pinProfile = [],
    scale = 1,
    profile = [],
    beads = [],
    bins = [],
    drag = null,
    w = 0,
    h = 0,
    raf = 0,
    last = 0;
  const left = 30,
    right = 17,
    floor = () => h - 32,
    width = () => w - left - right;
  const domain = () => experiments[state.family].domain;
  function screen(x) {
    const [a, b] = domain();
    return left + ((x - a) / (b - a)) * width();
  }
  function value(px) {
    const [a, b] = domain();
    return a + ((px - left) / width()) * (b - a);
  }
  const rangeY = () => h * 0.77;

  function profilePoints() {
    if (!state || !w) return;
    const [a, b] = domain(),
      dx = (b - a) / (N - 1);
    const step = model.discrete ? 100 / state.params.n : dx;
    const xs = model.discrete
      ? Array.from(
          { length: state.params.n + 1 },
          (_, i) => (100 * i) / state.params.n,
        ).filter((x) => x >= a - step / 2 && x <= b + step / 2)
      : Array.from({ length: N }, (_, i) => a + i * dx);
    const ys = xs.map((x) => model.height(x, step));
    // Preserve a common density scale across changes to the normal mean and spread.
    let pinXs = xs;
    if (pinModel?.discrete) {
      const n = pinModel.n;
      pinXs = Array.from({ length: n + 1 }, (_, i) => (100 * i) / n).filter(
        (x) => x >= a && x <= b,
      );
    }
    const pinHeights = pinModel
      ? pinXs.map((x) => pinModel.height(x, step))
      : [];
    const peak = Math.max(
      state.family === "normal" ? 0.66 : 0,
      ...ys,
      ...pinHeights,
    );
    scale = rangeY() / peak;
    pinProfile = pinHeights.map((y, i) => ({
      x: screen(pinXs[i]),
      y: floor() - y * scale,
    }));
    profile = xs.map((x, i) => ({
      x,
      px: screen(x),
      y: (ys[i] / peak) * rangeY(),
      i: Math.round(((x - a) / (b - a)) * (N - 1)),
    }));
  }
  function update(next, nextModel, reshape) {
    state = next;
    model = nextModel;
    if (reshape) {
      const prior = profile;
      modelMoments = moments(state);
      profilePoints();
      if (
        next.family === activeFamily &&
        prior.length === N &&
        profile.length === N &&
        !motion.matches
      ) {
        // Carry the surface forward when the mathematical equilibrium moves beneath it.
        for (let i = 0; i < N; i++)
          displacement[i] = clamp(
            displacement[i] + prior[i].y - profile[i].y,
            -65,
            65,
          );
      } else {
        displacement.fill(0);
        velocity.fill(0);
      }
      activeFamily = next.family;
    }
    wake();
  }
  function ripple(px, force) {
    if (motion.matches) return;
    const k = ((px - left) / width()) * (N - 1);
    for (let i = 0; i < N; i++)
      velocity[i] += force * Math.exp(-(((i - k) / 10) ** 2));
    wake();
  }
  function rawHeight(point) {
    return Math.max(
      0,
      point.y +
        displacement[clamp(point.i, 0, N - 1)] * Math.min(1, point.y / 22),
    );
  }
  function heights(point) {
    return volumeScale * rawHeight(point);
  }
  function conserveArea() {
    // Preserve the visible model area as the spring chain stretches and recoils.
    let rest = 0,
      actual = 0;
    for (let i = 0; i < profile.length; i++) {
      const edge = i === 0 || i === profile.length - 1 ? 0.5 : 1;
      rest += edge * profile[i].y;
      actual += edge * rawHeight(profile[i]);
    }
    volumeScale = actual > 0 ? rest / actual : 1;
  }
  function outline(points, close = false) {
    ctx.beginPath();
    if (!points.length) return;
    ctx.moveTo(points[0].px, floor() - heights(points[0]));
    for (const p of points) ctx.lineTo(p.px, floor() - heights(p));
    if (close) {
      ctx.lineTo(points.at(-1).px, floor());
      ctx.lineTo(points[0].px, floor());
      ctx.closePath();
    }
  }
  function liquid() {
    const paint = ctx.createLinearGradient(0, floor() - rangeY(), 0, floor());
    for (const [t, c] of [
      [0, "#f3ffb8"],
      [0.25, "#c8ff4a"],
      [0.66, "#85ce24"],
      [0.9, "#7ebc23"],
      [1, "#d2ff53"],
    ])
      paint.addColorStop(t, c);
    const dye = ctx.createLinearGradient(0, floor() - rangeY(), 0, floor());
    dye.addColorStop(0, "#e3ccff");
    dye.addColorStop(0.68, "#9970ff");
    dye.addColorStop(1, "#c6a3ff");
    if (model.discrete) {
      const cell =
        (width() * 100) / state.params.n / (domain()[1] - domain()[0]);
      for (const p of profile) {
        ctx.fillStyle = model.contains(p.x) ? dye : paint;
        ctx.fillRect(
          p.px - cell * 0.43,
          floor() - heights(p),
          cell * 0.86,
          heights(p),
        );
      }
      return;
    }
    ctx.save();
    outline(profile, true);
    ctx.clip();
    ctx.fillStyle = paint;
    ctx.fillRect(left, 0, width(), floor());
    ctx.fillStyle = dye;
    if (state.side !== "right")
      ctx.fillRect(left, 0, screen(model.low) - left, floor());
    if (state.side !== "left")
      ctx.fillRect(screen(model.high), 0, w - screen(model.high), floor());
    // A broad softbox and a dark lower rim give the material depth across both dyes.
    const light = ctx.createRadialGradient(
      w * 0.42,
      floor() - 0.42 * rangeY(),
      0,
      w * 0.42,
      floor() - 0.42 * rangeY(),
      w * 0.31,
    );
    light.addColorStop(0, "rgba(255,255,212,.32)");
    light.addColorStop(0.58, "rgba(231,251,120,.04)");
    light.addColorStop(1, "rgba(17,44,32,.18)");
    ctx.fillStyle = light;
    ctx.fillRect(left, 0, width(), floor());
    // Small trapped bubbles and curved reflections give the gel a translucent surface.
    for (const bubble of bubbles) {
      const px = left + width() * bubble.anchor + bubble.dx;
      const depth = surfaceAt(value(px));
      if (depth < 9) continue;
      const py = floor() - (0.07 + 0.86 * bubble.depth) * depth;
      const r = Math.min(bubble.radius, depth * 0.05);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,235,.27)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px - r * 0.22, py - r * 0.34, r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,245,.65)";
      ctx.fill();
    }
    for (const [fraction, alpha, thickness] of [
      [0.92, 0.28, 3],
      [0.79, 0.12, 2],
      [0.12, 0.15, 4],
    ]) {
      ctx.beginPath();
      profile.forEach((p, i) => {
        const y =
          floor() - heights(p) * (fraction + 0.018 * Math.sin(i * 0.065));
        if (i) ctx.lineTo(p.px, y);
        else ctx.moveTo(p.px, y);
      });
      ctx.strokeStyle = "rgba(255,255,240," + alpha + ")";
      ctx.lineWidth = thickness;
      ctx.stroke();
    }
    // Reflections follow the stretched surface normal and fade toward the glass edge.
    for (const [start, end] of [
      [0.3, 0.49],
      [0.52, 0.565],
    ]) {
      const gloss = ctx.createLinearGradient(
        left + start * width(),
        0,
        left + end * width(),
        0,
      );
      gloss.addColorStop(0, "rgba(255,255,252,0)");
      gloss.addColorStop(0.5, "rgba(255,255,245,.82)");
      gloss.addColorStop(1, "rgba(255,255,252,0)");
      ctx.beginPath();
      let begun = false;
      for (const p of profile) {
        const f = (p.px - left) / width();
        if (f < start || f > end) continue;
        const y = floor() - heights(p) * 0.945;
        if (!begun) {
          ctx.moveTo(p.px, y);
          begun = true;
        } else ctx.lineTo(p.px, y);
      }
      ctx.strokeStyle = gloss;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.lineCap = "butt";
    }
    ctx.restore();
    outline(profile);
    ctx.strokeStyle = "rgba(235,255,221,.8)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  function line(x1, y1, x2, y2, color) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  function draw() {
    if (!w || !profile.length) return;
    ctx.clearRect(0, 0, w, h);
    conserveArea();
    const base = floor();
    ctx.font = "11px ui-monospace, monospace";
    ctx.textAlign = "center";
    for (const tick of experiments[state.family].ticks) {
      const x = screen(tick);
      line(x, 10, x, base, "rgba(195,191,225,.13)");
      ctx.fillStyle = "#c5bfd1";
      ctx.fillText(tick + (model.discrete ? "%" : ""), x, base + 21);
    }
    for (let y = base - 47; y > 22; y -= 47)
      line(left, y, w - right, y, "rgba(195,191,225,.09)");
    ctx.fillStyle = "#beb7cf";
    ctx.font = "10px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      model.discrete ? "Probability per outcome" : "Probability density",
      left + 3,
      12,
    );
    ctx.textAlign = "right";
    for (const fraction of [0.33, 0.66]) {
      const py = base - rangeY() * fraction;
      ctx.fillText(((rangeY() * fraction) / scale).toFixed(2), left - 3, py);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, width(), base + 1);
    ctx.clip();
    liquid();
    ctx.beginPath();
    profile.forEach((p, i) => {
      if (i) ctx.lineTo(p.px, base - p.y);
      else ctx.moveTo(p.px, base - p.y);
    });
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = "#f3f0ff";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    const max = Math.max(1, ...bins);
    for (let i = 0; i < bins.length; i++) {
      const height = (bins[i] / max) * Math.min(36, max * 2);
      ctx.fillStyle = "rgba(255,255,255,.56)";
      ctx.fillRect(
        left + (i * width()) / bins.length,
        base - height,
        width() / bins.length - 0.8,
        height,
      );
    }
    for (const bead of beads) {
      ctx.fillStyle = model.contains(bead.x) ? "#dabaff" : "#e8ff8d";
      ctx.beginPath();
      ctx.arc(screen(bead.x), bead.y, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pinProfile.length) {
      ctx.beginPath();
      pinProfile.forEach((p, i) => {
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.strokeStyle = "#ffbb69";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (state.family === "mix")
      state.blobs.forEach((blob, i) => {
        const x = screen(blob.mu),
          y = base - surfaceAt(blob.mu);
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, 2 * Math.PI);
        ctx.fillStyle = i === state.selected ? "#fff7de" : "#21182c";
        ctx.fill();
        ctx.strokeStyle = i === state.selected ? "#21182c" : "#fff7de";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    if (
      Number.isFinite(modelMoments.sd) &&
      Number.isFinite(modelMoments.mean)
    ) {
      const { mean, sd } = modelMoments,
        y = base - 9;
      const a = screen(mean - sd),
        b = screen(mean + sd),
        m = screen(mean);
      line(a, y, b, y, "#252132");
      line(a, y - 3, a, y + 3, "#252132");
      line(b, y - 3, b, y + 3, "#252132");
      ctx.fillStyle = "#252132";
      ctx.beginPath();
      ctx.arc(m, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
    line(left, base, w - right, base, "#b3a9c6");
    const gates = state.side === "both" ? [model.low, model.high] : [state.cut];
    for (const g of new Set(gates)) {
      const x = screen(g);
      if (x < left - 0.5 || x > w - right + 0.5) continue;
      line(x, 10, x, base + 6, "#ceafff");
      ctx.beginPath();
      ctx.arc(x, base, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#d7bdff";
      ctx.fill();
    }
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(2, Math.max(0.15, (now - last) / 16.67));
    last = now;
    let moving = false;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < N; i++) {
        const d = displacement[i],
          lap = (displacement[i - 1] ?? d) + (displacement[i + 1] ?? d) - 2 * d;
        velocity[i] +=
          (0.32 * lap - 0.047 * d - 0.082 * velocity[i]) * dt * 0.5;
      }
      for (let i = 0; i < N; i++) {
        displacement[i] = clamp(
          displacement[i] + velocity[i] * dt * 0.5,
          -75,
          75,
        );
        if (Math.abs(displacement[i]) + Math.abs(velocity[i]) > 0.08)
          moving = true;
      }
    }
    for (const bubble of bubbles) {
      const i = clamp(Math.round(bubble.anchor * (N - 1)), 1, N - 2);
      const slope = displacement[i - 1] - displacement[i + 1];
      bubble.drift +=
        (0.032 * slope * (1 - bubble.depth) -
          0.023 * bubble.dx -
          0.12 * bubble.drift) *
        dt;
      bubble.dx = clamp(bubble.dx + bubble.drift * dt, -20, 20);
      if (Math.abs(bubble.drift) + Math.abs(bubble.dx) > 0.1) moving = true;
    }
    const base = floor();
    beads = beads.filter((b) => {
      b.v += 0.35 * dt;
      b.y += b.v * dt;
      if (!b.hit && b.y >= base - surfaceAt(b.x)) {
        b.hit = true;
        ripple(screen(b.x), -1.5);
      }
      if (b.y >= base && b.bounced) return false;
      if (b.y >= base) {
        b.y = base;
        b.v = -b.v * 0.27;
        b.bounced = true;
      }
      return true;
    });
    draw();
    if (moving || beads.length) wake();
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function surfaceAt(x) {
    const [a, b] = domain();
    const p =
      profile[
        clamp(
          Math.round(((x - a) / (b - a)) * (profile.length - 1)),
          0,
          profile.length - 1,
        )
      ];
    return p ? heights(p) : 0;
  }
  function addSamples(values, histogram) {
    bins = histogram;
    if (!motion.matches)
      for (const x of values)
        if (x >= domain()[0] && x <= domain()[1])
          beads.push({
            x,
            y: -5 - Math.random() * 35,
            v: 0,
            hit: false,
            bounced: false,
          });
    if (beads.length > 300) beads = beads.slice(-300);
    wake();
  }
  function clear() {
    beads = [];
    bins = [];
    wake();
  }
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (
      e.pointerType === "touch" &&
      (state.family === "mix" || state.family === "normal")
    ) {
      fingers.set(e.pointerId, pos(e));
      canvas.setPointerCapture(e.pointerId);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        pinch = {
          distance: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)),
          sigma: (state.family === "mix"
            ? state.blobs[state.selected]
            : state.params
          ).sigma,
        };
        drag = null;
        return;
      }
    }
    if (drag || !e.isPrimary) return;
    const p = pos(e);
    const gates = state.side === "both" ? [model.low, model.high] : [state.cut];
    const gate =
      gates.some((g) => Math.abs(screen(g) - p.x) < 13) || p.y >= floor() - 1;
    if (!gate && state.family === "mix") gestures.pick(value(p.x));
    const params =
      state.family === "mix" ? state.blobs[state.selected] : state.params;
    drag = {
      ...p,
      prevY: p.y,
      cut: gate,
      params: { ...params },
      id: e.pointerId,
    };
    canvas.setPointerCapture(e.pointerId);
    if (gate) gestures.cut(value(p.x));
    else if (state.family === "paint") {
      drag.brushX = p.x;
      gestures.paint(value(p.x));
      ripple(p.x, 4);
      pourTimer = setInterval(() => {
        if (drag) {
          gestures.paint(value(drag.brushX));
          ripple(drag.brushX, 2);
        }
      }, 70);
    } else ripple(p.x, -5);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, pos(e));
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      gestures.stretch(
        (pinch.sigma * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance,
      );
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const p = pos(e);
    if (drag.cut) gestures.cut(value(p.x));
    else if (state.family === "paint") {
      const from = value(drag.brushX),
        to = value(p.x);
      if (Math.abs(to - from) > 0.1) {
        gestures.sweep(from, to);
        drag.brushX = p.x;
        ripple(p.x, 2);
      }
    } else {
      gestures.shape(
        (p.x - drag.x) / width(),
        (drag.y - p.y) / rangeY(),
        drag.params,
      );
      ripple(p.x, clamp(drag.prevY - p.y, -15, 15) * 0.55);
    }
    drag.prevY = p.y;
  });
  function finishGesture(e) {
    fingers.delete(e.pointerId);
    pinch = null;
    clearInterval(pourTimer);
    drag = null;
  }
  canvas.addEventListener("pointerup", finishGesture);
  canvas.addEventListener("pointercancel", finishGesture);
  canvas.addEventListener("lostpointercapture", finishGesture);
  new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    profilePoints();
    draw();
  }).observe(canvas);
  return {
    update,
    addSamples,
    clear,
    pin(m) {
      pinModel = m;
      profilePoints();
      wake();
    },
    jiggle() {
      if (!profile.length) return;
      const peak = profile.reduce((a, b) => (a.y > b.y ? a : b));
      ripple(peak.px, 13);
    },
  };
}
