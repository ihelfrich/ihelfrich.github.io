// A damped spring chain gives neighbouring pieces of the surface a shared ripple.
// The reference contour and samples are always calculated from the statistical model.
import { clamp, experiments, moments } from "../lib/flubber.mjs";

import { createGlass } from "./flubber-material.mjs";

export function createScene(canvas, gestures) {
  const ctx = canvas.getContext("2d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const coat = createGlass();
  const N = 185;
  const materials = {
    jelly: [0.38, 0.052, 0.075],
    taffy: [0.18, 0.034, 0.17],
    spring: [0.55, 0.071, 0.048],
  };
  let material = materials.jelly,
    pluck = false,
    tether = null,
    target = null,
    targetProfile = [],
    showTarget = false;
  let cursor = null,
    blind = false,
    gateOnly = false,
    eyes = true;
  let tankVisible = true;
  new IntersectionObserver((entries) => {
    tankVisible = entries[0].isIntersecting;
  }).observe(canvas);
  const splash = [];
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
  const rangeY = () => h * 0.82;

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
    const targetHeights = target ? xs.map((x) => target.height(x, step)) : [];
    const peak = Math.max(
      state.family === "normal" ? 0.48 : 0,
      ...ys,
      ...pinHeights,
      ...targetHeights,
    );
    scale = rangeY() / peak;
    targetProfile = targetHeights.map((y, i) => ({
      x: screen(xs[i]),
      y: floor() - y * scale,
    }));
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
    coat(ctx, profile, heights, floor(), model.contains);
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
    if (eyes) {
      const peak = profile.reduce((a, b) => (a.y > b.y ? a : b));
      const anchor =
        state.family === "mix"
          ? screen(state.blobs[state.selected].mu)
          : peak.px;
      const cx = clamp(anchor, left + 18, w - right - 18),
        body = surfaceAt(value(cx));
      const r = Math.min(7.5, body * 0.1, width() * 0.014);
      if (r > 2.7) {
        const cy = floor() - body * 0.58,
          look = cursor ?? { x: screen(state.cut), y: cy };
        const dx = clamp((look.x - cx) / 60, -1, 1),
          dy = clamp((look.y - cy) / 60, -1, 1);
        const squish =
          1 -
          clamp(Math.abs(velocity[clamp(peak.i, 0, N - 1)]) * 0.045, 0, 0.58);
        for (const dir of [-1, 1]) {
          const ex = cx + dir * r * 1.23;
          ctx.fillStyle = "rgba(30,41,25,.27)";
          ctx.beginPath();
          ctx.ellipse(
            ex + 0.6,
            cy + 1.6,
            r,
            r * 1.25 * squish,
            0,
            0,
            2 * Math.PI,
          );
          ctx.fill();
          ctx.fillStyle = "#fbffdd";
          ctx.beginPath();
          ctx.ellipse(ex, cy, r, r * 1.22 * squish, 0, 0, 2 * Math.PI);
          ctx.fill();
          ctx.fillStyle = "#253228";
          ctx.beginPath();
          ctx.ellipse(
            ex + dx * r * 0.32,
            cy + dy * r * 0.35,
            r * 0.56,
            r * 0.7 * squish,
            0,
            0,
            2 * Math.PI,
          );
          ctx.fill();
          ctx.fillStyle = "#f6ffe8";
          ctx.beginPath();
          ctx.arc(
            ex + dx * r * 0.32 - r * 0.18,
            cy + dy * r * 0.35 - r * 0.28,
            r * 0.16,
            0,
            2 * Math.PI,
          );
          ctx.fill();
        }
      }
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
    if (showTarget && targetProfile.length) {
      ctx.beginPath();
      targetProfile.forEach((p, i) => {
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.setLineDash([10, 5]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#ffcb78";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const s of splash) {
      ctx.globalAlpha = Math.max(0, s.life / 22);
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r, s.r * 1.4, 0.25, 0, 2 * Math.PI);
      ctx.fillStyle = s.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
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
    const glow = ctx.createLinearGradient(0, base, 0, base + 8);
    glow.addColorStop(0, "rgba(166,220,144,.24)");
    glow.addColorStop(1, "rgba(166,220,144,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(left, base, width(), 8);
    line(left, base, w - right, base, "#b3a9c6");
    const gates = ["interval", "both"].includes(state.side)
      ? [model.low, model.high]
      : [state.cut];
    for (const g of new Set(gates)) {
      const x = screen(g);
      if (x < left - 0.5 || x > w - right + 0.5) continue;
      line(x, 10, x, base + 6, "#ceafff");
      ctx.beginPath();
      ctx.arc(x, base, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#d7bdff";
      ctx.fill();
      ctx.fillStyle = "#33204f";
      ctx.fillRect(x - 2.6, base - 0.8, 5.2, 1.6);
    }
    if (cursor && !blind) {
      const px = clamp(cursor.x, left, w - right),
        x = value(px);
      const label =
        (model.discrete ? "Support " : "x ") +
        x.toFixed(model.discrete ? 1 : 2) +
        (model.discrete ? "%" : "") +
        "   ·   " +
        (100 * model.cdf(x)).toFixed(1) +
        "% at or below";
      ctx.font = "11px ui-monospace, monospace";
      const bw = ctx.measureText(label).width + 18;
      const bx = clamp(px - bw / 2, left, w - right - bw),
        by = 22;
      ctx.fillStyle = "rgba(19,22,39,.94)";
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 23, 8);
      ctx.fill();
      ctx.fillStyle = "#f0eafa";
      ctx.textAlign = "left";
      ctx.fillText(label, bx + 9, by + 15);
      line(px, by + 25, px, base, "rgba(232,236,255,.38)");
    }
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(2, Math.max(0.15, (now - last) / 16.67));
    last = now;
    let moving = false;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < N; i++) {
        if (tether && !motion.matches) {
          const dist = (i - tether.index) / 8;
          velocity[i] +=
            0.15 *
            (tether.pull - displacement[i]) *
            Math.exp(-dist * dist) *
            dt *
            0.5;
        }
        const d = displacement[i],
          lap = (displacement[i - 1] ?? d) + (displacement[i + 1] ?? d) - 2 * d;
        velocity[i] +=
          (material[0] * lap - material[1] * d - material[2] * velocity[i]) *
          dt *
          0.5;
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
        if (splash.length < 65) {
          const x = screen(b.x),
            y = base - surfaceAt(b.x),
            color = model.contains(b.x) ? "#dcc7ff" : "#dcff99";
          for (const sign of [-1, 1])
            splash.push({
              x,
              y,
              vx: sign * (1 + Math.random()),
              vy: -1.8 - Math.random() * 1.5,
              r: 1.6,
              life: 22,
              color,
            });
        }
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
    for (let i = splash.length - 1; i >= 0; i--) {
      const p = splash[i];
      p.life -= dt;
      if (p.life <= 0) {
        splash.splice(i, 1);
        continue;
      }
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.vy += 0.19 * dt;
    }
    draw();
    if (moving || beads.length || splash.length) wake();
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
    splash.length = 0;
    bins = [];
    wake();
  }
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (pluck && e.isPrimary) {
      const p = pos(e);
      tether = {
        id: e.pointerId,
        index: clamp(((p.x - left) / width()) * (N - 1), 0, N - 1),
        start: p.y,
        pull: 15,
      };
      canvas.setPointerCapture(e.pointerId);
      ripple(p.x, 5);
      wake();
      return;
    }
    if (
      !gateOnly &&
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
    const gates = ["interval", "both"].includes(state.side)
      ? [model.low, model.high]
      : [state.cut];
    const gate =
      gateOnly ||
      gates.some((g) => Math.abs(screen(g) - p.x) < 13) ||
      p.y >= floor() - 1;
    if (!gate && state.family === "mix") gestures.pick(value(p.x));
    const params =
      state.family === "mix" ? state.blobs[state.selected] : state.params;
    drag = {
      ...p,
      prevY: p.y,
      cut: gate,
      upper:
        state.side === "interval" &&
        Math.abs(p.x - screen(model.high)) < Math.abs(p.x - screen(model.low)),
      params: { ...params },
      id: e.pointerId,
    };
    canvas.setPointerCapture(e.pointerId);
    if (gate) gestures.cut(value(p.x), drag.upper);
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
    if (tether?.id === e.pointerId) {
      const p = pos(e);
      tether.pull = clamp(tether.start - p.y, -60, 85);
      tether.index = clamp(((p.x - left) / width()) * (N - 1), 0, N - 1);
      wake();
      return;
    }
    if (!drag && !pinch && e.pointerType === "mouse") {
      cursor = pos(e);
      wake();
    }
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
    if (drag.cut) gestures.cut(value(p.x), drag.upper);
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
  canvas.addEventListener("pointerleave", () => {
    cursor = null;
    wake();
  });
  function finishGesture(e) {
    if (tether?.id === e.pointerId) {
      tether = null;
      wake();
    }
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
    eyes(on) {
      eyes = on;
      wake();
    },
    blind(value, gate) {
      blind = value;
      gateOnly = gate;
    },
    material(name) {
      material = materials[name] ?? materials.jelly;
      this.jiggle();
    },
    pluck(active) {
      pluck = active;
      tether = null;
      cursor = null;
      wake();
    },
    target(m) {
      target = m;
      showTarget = Boolean(m);
      profilePoints();
      wake();
    },
    pin(m) {
      pinModel = m;
      profilePoints();
      wake();
    },
    dance(strength, beat) {
      if (!tankVisible || !profile.length || motion.matches) return;
      const peak = profile.reduce((a, b) => (a.y > b.y ? a : b));
      // Bounce on the downbeat and alternately stretch the left and right shoulders.
      const offset = Math.min(width() * 0.075, 48);
      const side = beat % 2 ? -1 : 1;
      ripple(peak.px + side * offset, strength);
      ripple(peak.px - side * offset, -0.52 * strength);
      if (beat % 4 === 0) ripple(peak.px, 0.6 * strength);
    },
    jiggle(strength = 13) {
      if (!profile.length) return;
      const peak = profile.reduce((a, b) => (a.y > b.y ? a : b));
      ripple(peak.px, strength);
    },
  };
}
