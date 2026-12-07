import { clamp } from "../lib/flubber.mjs";
import { seesaw } from "../lib/flubber-play.mjs";

export function createSeesaw(el) {
  const board = el("board"),
    ctx = board.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let wild = 0,
    velocity = 0,
    fulcrum = 0,
    tilt = 0,
    angular = 0,
    frame = 0,
    lastTime = 0,
    held = null;
  function show() {
    const m = seesaw(wild),
      f = (v) => v.toFixed(2).replace(/^-0\.00$/, "0.00");
    el("wild").value = wild;
    el("wild-value").textContent = f(wild);
    el("balance-readout").textContent =
      "Mean " +
      f(m.mean) +
      "   ·   Median " +
      f(m.median) +
      "   ·   SD " +
      f(m.sd);
    el("balance-note").textContent =
      "Moving one of eight equal beads by 1 shifts their mean by ⅛. Skewness " +
      f(m.skew) +
      " and kurtosis " +
      f(m.kurt) +
      " use the eight beads as the whole distribution.";
  }
  function draw() {
    const w = board.clientWidth,
      h = board.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, 2);
    if (
      board.width !== Math.round(w * dpr) ||
      board.height !== Math.round(h * dpr)
    ) {
      board.width = Math.round(w * dpr);
      board.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const m = seesaw(wild),
      pad = 26,
      x = (v) => pad + ((v + 8) / 16) * (w - pad * 2),
      base = h * 0.55;
    const pivot = x(fulcrum),
      y = (v) => base + Math.tan(tilt) * (x(v) - pivot);
    ctx.lineWidth = 1;
    ctx.font = "11px ui-monospace, monospace";
    ctx.textAlign = "center";
    for (let v = -8; v <= 8; v += 2) {
      ctx.fillStyle = "rgba(214,208,234,.1)";
      ctx.fillRect(x(v), 20, 1, h - 53);
      ctx.fillStyle = "#d4cce6";
      ctx.fillText(v, x(v), h - 15);
    }
    ctx.beginPath();
    ctx.moveTo(pivot, base + 4);
    ctx.lineTo(pivot - 14, base + 26);
    ctx.lineTo(pivot + 14, base + 26);
    ctx.closePath();
    ctx.fillStyle = "#acf177";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x(-8), y(-8));
    ctx.lineTo(x(8), y(8));
    ctx.strokeStyle = "#c8c6ec";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.stroke();
    const bead = (v, r, shade, yoff = 0) => {
      const px = x(v),
        py = y(v) - r - 3 - yoff;
      const g = ctx.createRadialGradient(
        px - r * 0.32,
        py - r * 0.49,
        r * 0.08,
        px,
        py,
        r * 1.08,
      );
      g.addColorStop(0, "#fffadc");
      g.addColorStop(0.28, shade ? "#d2adff" : "#dcff99");
      g.addColorStop(0.76, shade ? "#9661d2" : "#9bc62d");
      g.addColorStop(1, shade ? "#553274" : "#465a24");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const beadR = clamp(((w - 52) / 16) * 0.22, 3.8, 9);
    m.fixed.forEach((v) => bead(v, beadR, false));
    bead(
      wild,
      beadR * 1.3,
      true,
      Math.max(
        0,
        1 - Math.min(...m.fixed.map((v) => Math.abs(v - wild))) / 0.65,
      ) *
        beadR *
        1.8,
    );
    const mx = x(m.median),
      my = y(m.median) + 13;
    ctx.fillStyle = "#ffc875";
    ctx.beginPath();
    ctx.moveTo(mx, my - 5);
    ctx.lineTo(mx + 5, my);
    ctx.lineTo(mx, my + 5);
    ctx.lineTo(mx - 5, my);
    ctx.closePath();
    ctx.fill();
  }
  function animate(t) {
    frame = 0;
    const dt = clamp((t - lastTime) / 16.67, 0.05, 2);
    lastTime = t;
    if (!held && Math.abs(velocity) > 0.006) {
      wild += velocity * dt;
      if (Math.abs(wild) >= 8) {
        wild = clamp(wild, -8, 8);
        velocity *= -0.53;
      }
      velocity *= 0.972 ** dt;
      show();
    } else velocity = 0;
    const mean = wild / 8;
    if (reduce.matches) {
      fulcrum = mean;
      tilt = angular = 0;
    } else {
      angular += ((mean - fulcrum) * 0.055 - tilt * 0.18 - angular * 0.2) * dt;
      tilt = clamp(tilt + angular * dt, -0.12, 0.12);
      fulcrum += (mean - fulcrum) * (1 - 0.87 ** dt);
    }
    draw();
    if (
      Math.abs(velocity) +
        Math.abs(mean - fulcrum) +
        Math.abs(tilt) +
        Math.abs(angular) >
      0.001
    )
      frame = requestAnimationFrame(animate);
  }
  function wake() {
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }
  function set(x) {
    wild = clamp(x, -8, 8);
    velocity = 0;
    show();
    wake();
  }
  const at = (e) =>
    clamp(
      -8 +
        (16 * (e.clientX - board.getBoundingClientRect().left - 26)) /
          (board.clientWidth - 52),
      -8,
      8,
    );
  board.onpointerdown = (e) => {
    if (held || !e.isPrimary) return;
    board.setPointerCapture(e.pointerId);
    held = { id: e.pointerId, time: e.timeStamp, speed: 0 };
    set(at(e));
  };
  board.onpointermove = (e) => {
    if (held?.id !== e.pointerId) return;
    const v = at(e);
    held.speed = clamp(
      ((v - wild) * 16.67) / Math.max(8, e.timeStamp - held.time),
      -1.2,
      1.2,
    );
    held.time = e.timeStamp;
    set(v);
  };
  function end(e) {
    if (held?.id !== e.pointerId) return;
    velocity =
      !reduce.matches && e.type === "pointerup" && e.timeStamp - held.time < 120
        ? held.speed
        : 0;
    held = null;
    wake();
  }
  board.onpointerup = board.onpointercancel = board.onlostpointercapture = end;
  el("wild").oninput = (e) => set(Number(e.target.value));
  el("center").onclick = () => set(0);
  el("launch").onclick = () => {
    set(reduce.matches ? 8 : 0);
    if (!reduce.matches) velocity = 1.12;
  };
  new ResizeObserver(draw).observe(board);
  show();
  return {
    draw,
    stop() {
      cancelAnimationFrame(frame);
      frame = velocity = angular = tilt = 0;
      fulcrum = wild / 8;
      held = null;
    },
  };
}
