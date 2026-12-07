export const inks = ["#acfa91", "#ffc375", "#b9a1ff", "#7294ab", "#69e4e4"];
const bodies = ["#298b66", "#b86b38", "#7959ad", "#425b76", "#248a90"];
const cssFont = "system-ui, sans-serif";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function axisNumber(n) {
  if (Math.abs(n) < 1e-9) return "0";
  if (Math.abs(n) >= 1000) return (n / 1000).toFixed(1) + "k";
  return Number(n.toFixed(2)).toString();
}
function ticks(lo, hi, target) {
  const rough = (hi - lo) / target,
    mag = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((v) => v >= rough / mag) ?? 10) * mag;
  return Array.from(
    {
      length:
        Math.floor((hi + step * 1e-7) / step) -
        Math.ceil((lo - step * 1e-7) / step) +
        1,
    },
    (_, i) => (Math.ceil((lo - step * 1e-7) / step) + i) * step,
  );
}
export function createLabCanvas(canvas) {
  const ctx = canvas.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let model,
    width = 0,
    height = 0,
    view = false,
    frame = 0,
    disp = 0,
    last = 0,
    center = 0.5,
    hover = null;
  const offsets = new Float64Array(64),
    speeds = new Float64Array(64);
  let grip = null,
    damping = 9,
    tension = 260;
  function rest() {
    offsets.fill(0);
    speeds.fill(0);
    disp = 0;
    grip = null;
  }
  function rect() {
    const box = { l: 48, r: width - 17, t: 35, b: height - 44 };
    if (model?.equalAspect) {
      const plotWidth =
        ((box.b - box.t) * (model.x[1] - model.x[0])) /
        (model.y[1] - model.y[0]);
      const margin = Math.max(0, (box.r - box.l - plotWidth) / 2);
      box.l += margin;
      box.r -= margin;
    }
    return box;
  }
  function kick(amount = 1, cx = 0.5) {
    if (!view || reduce.matches) return;
    center = clamp(cx, 0, 1);
    for (let i = 0; i < speeds.length; i++) {
      const distance = (i / (speeds.length - 1) - center) / 0.14;
      speeds[i] = clamp(
        speeds[i] + amount * 110 * Math.exp(-distance * distance),
        -300,
        300,
      );
    }
    wake();
  }
  function draw() {
    if (!model || width < 90 || height < 80) return;
    const { l, r, t, b } = rect(),
      w = r - l,
      h = b - t,
      [xmin, xmax] = model.x,
      [ymin, ymax] = model.y;
    const X = (x) => l + (w * (x - xmin)) / (xmax - xmin),
      Y = (y) => b - (h * (y - ymin)) / (ymax - ymin);
    const screenWave = (x) => {
      const at = clamp(x, 0, 1) * (offsets.length - 1),
        i = Math.floor(at),
        j = Math.min(i + 1, offsets.length - 1);
      return offsets[i] + (offsets[j] - offsets[i]) * (at - i);
    };
    const wave = (x) => screenWave((x - xmin) / (xmax - xmin));
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#10283b");
    bg.addColorStop(0.55, "#14233b");
    bg.addColorStop(1, "#162039");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.font = "10px " + cssFont;
    ctx.lineWidth = 1;
    const stroke = (x1, y1, x2, y2, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    for (const x of model.categories
      ? Object.keys(model.categories).map(Number)
      : ticks(xmin, xmax, width < 470 ? 4 : 8)) {
      const px = X(x);
      stroke(px, t, px, b, "#7897ab25");
      ctx.fillStyle = "#b9cbd9";
      ctx.textAlign = "center";
      ctx.fillText(model.categories?.[x] ?? axisNumber(x), px, b + 15);
    }
    for (const y of ticks(ymin, ymax, 4)) {
      const py = Y(y);
      stroke(l, py, r, py, "#7897ab36");
      ctx.fillStyle = "#b9cbd9";
      ctx.textAlign = "right";
      ctx.fillText(axisNumber(y), l - 7, py + 3);
    }
    ctx.textAlign = "left";
    ctx.font = "550 11px " + cssFont;
    ctx.fillStyle = "#d7e5eb";
    ctx.fillText(model.yLabel, l, 15);
    ctx.textAlign = "center";
    ctx.fillText(model.xLabel, (l + r) / 2, height - 6);
    ctx.save();
    ctx.beginPath();
    ctx.rect(l - 1, t - 1, w + 2, h + 2);
    ctx.clip();
    for (const s of model.series) {
      const data = s.points;
      if (!data.length) continue;
      const edge = inks[s.color],
        body = bodies[s.color];
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.7;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const glaze = ctx.createLinearGradient(0, t, 0, b);
      glaze.addColorStop(0, edge + "de");
      glaze.addColorStop(0.55, body + "e8");
      glaze.addColorStop(1, body + "76");
      const trace = (pts, yfun) => {
        pts.forEach(([x, y], i) =>
          i ? ctx.lineTo(X(x), yfun(x, y)) : ctx.moveTo(X(x), yfun(x, y)),
        );
      };
      if (s.type === "gel" || s.type === "line") {
        const fy = (x, y) =>
          Y(y) +
          (s.type === "gel"
            ? wave(x) * Math.min(1, Math.abs(Y(y) - b) / 25)
            : 0);
        ctx.beginPath();
        trace(data, fy);
        if (s.type === "gel") {
          ctx.lineTo(X(data.at(-1)[0]), Y(Math.max(ymin, 0)));
          ctx.lineTo(X(data[0][0]), Y(Math.max(ymin, 0)));
          ctx.closePath();
          ctx.fillStyle = glaze;
          ctx.fill();
          ctx.beginPath();
          trace(data, fy);
        }
        ctx.stroke();
        if (s.type === "line" && Math.abs(disp) > 0.4 && data.length > 2) {
          // A translucent bead squashes against the exact curve without moving its coordinates.
          const at = data[Math.round(center * (data.length - 1))],
            radius = 3 + Math.min(4, Math.abs(disp) * 0.4);
          ctx.fillStyle = edge + "bc";
          ctx.beginPath();
          ctx.ellipse(
            X(at[0]),
            Y(at[1]),
            radius * 1.15,
            radius * 0.85,
            0,
            0,
            2 * Math.PI,
          );
          ctx.fill();
        }
        if (s.type === "gel" && Math.abs(disp) > 0.8) {
          ctx.strokeStyle = "#ffffff6a";
          ctx.lineWidth = 0.8;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          trace(data, (_, v) => Y(v));
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else if (s.type === "band") {
        ctx.beginPath();
        data.forEach(([x, , v], i) =>
          i ? ctx.lineTo(X(x), Y(v)) : ctx.moveTo(X(x), Y(v)),
        );
        for (let i = data.length - 1; i >= 0; i--)
          ctx.lineTo(X(data[i][0]), Y(data[i][1]));
        ctx.closePath();
        ctx.fillStyle = edge + "55";
        ctx.fill();
        ctx.stroke();
      } else if (s.type === "tiles") {
        for (const [x0, y0, x1, y1] of data) {
          const sw = X(x1) - X(x0),
            sh = Y(y0) - Y(y1);
          if (sw <= 0 || sh <= 0) continue;
          ctx.fillStyle = s.color === 3 ? "#33475d" : glaze;
          ctx.fillRect(X(x0), Y(y1), sw, sh);
          ctx.strokeStyle = edge;
          ctx.lineWidth = 0.85;
          ctx.strokeRect(X(x0), Y(y1), sw, sh);
          ctx.save();
          ctx.beginPath();
          ctx.rect(X(x0), Y(y1), sw, sh);
          ctx.clip();
          ctx.fillStyle = edge + "5a";
          for (let x = X(x0) + 7; x < X(x1); x += 17)
            for (let y = Y(y1) + 7; y < Y(y0); y += 15) {
              ctx.beginPath();
              ctx.ellipse(
                x,
                y + screenWave((x - l) / w) * 0.4,
                2.3,
                2,
                0,
                0,
                2 * Math.PI,
              );
              ctx.fill();
            }
          ctx.restore();
        }
      } else if (s.type === "bars") {
        const bw = Math.max(1, (s.width * w) / (xmax - xmin));
        for (const [x, y] of data) {
          const base = Y(0),
            ph = base - Y(y);
          if (ph <= 0) continue;
          const bend =
              Math.min(4, ph * 0.2) + wave(x) * Math.min(1, ph / 30) * 0.45,
            px = X(x),
            py = Y(y);
          ctx.fillStyle = glaze;
          ctx.beginPath();
          ctx.moveTo(px - bw * 0.48, base);
          ctx.lineTo(px - bw * 0.48, py + 2);
          ctx.quadraticCurveTo(px, py - bend, px + bw * 0.48, py + 2);
          ctx.lineTo(px + bw * 0.48, base);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = edge + "c8";
          ctx.lineWidth = 0.8;
          ctx.stroke();
          if (bw > 8)
            stroke(px - bw * 0.25, py + 3, px - bw * 0.06, py + 2, edge);
        }
      } else if (s.type === "segments") {
        for (const [x0, y0, x1, y1] of data) {
          const mx = (X(x0) + X(x1)) / 2,
            my = (Y(y0) + Y(y1)) / 2;
          ctx.strokeStyle = edge;
          ctx.lineWidth = data.length > 35 ? 1.2 : 2.3;
          ctx.beginPath();
          ctx.moveTo(X(x0), Y(y0));
          ctx.quadraticCurveTo(mx, my + wave((x0 + x1) / 2), X(x1), Y(y1));
          ctx.stroke();
          for (const [x, y] of [
            [x0, y0],
            [x1, y1],
          ]) {
            ctx.beginPath();
            ctx.fillStyle = edge;
            ctx.arc(X(x), Y(y), data.length > 35 ? 1.3 : 2.2, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
      } else if (s.type === "dots") {
        const radius =
          data.length > 160
            ? 3.4
            : data.length > 65
              ? 4.2
              : data.length > 10
                ? 5
                : 7;
        for (const [x, y] of data) {
          const px = X(x),
            py = Y(y),
            factor = clamp(1 + wave(x) * 0.024, 0.72, 1.35);
          ctx.fillStyle = body;
          ctx.beginPath();
          ctx.ellipse(
            px,
            py,
            radius * factor,
            radius / factor,
            0,
            0,
            2 * Math.PI,
          );
          ctx.fill();
          ctx.strokeStyle = edge;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#f0fff1bd";
          ctx.beginPath();
          ctx.arc(
            px - radius * 0.3,
            py - radius * 0.32,
            Math.max(0.8, radius * 0.23),
            0,
            2 * Math.PI,
          );
          ctx.fill();
        }
      }
    }
    ctx.restore();
    const marks = [...(model.markers || [])].sort((a, b) => a.x - b.x);
    let lastLabel = -Infinity,
      lane = 0;
    for (const m of marks) {
      const px = X(m.x);
      if (px < l || px > r) continue;
      ctx.setLineDash([3, 4]);
      stroke(px, t + 3, px, b, inks[m.color] + "b5");
      ctx.setLineDash([]);
      ctx.font = "600 10px " + cssFont;
      const tw = ctx.measureText(m.label).width + 10,
        cx = clamp(px, l + tw / 2, r - tw / 2);
      lane = cx - tw / 2 < lastLabel + 2 ? 1 - lane : 0;
      lastLabel = cx + tw / 2;
      const yy = t + 2 + lane * 16;
      ctx.fillStyle = "#122336";
      ctx.fillRect(cx - tw / 2, yy, tw, 14);
      ctx.fillStyle = inks[m.color];
      ctx.textAlign = "center";
      ctx.fillText(m.label, cx, yy + 10);
    }
    if (hover && hover.x >= l && hover.x <= r && hover.y >= t && hover.y <= b) {
      const vx = xmin + ((hover.x - l) * (xmax - xmin)) / w,
        vy = ymax - ((hover.y - t) * (ymax - ymin)) / h;
      const label = "(" + axisNumber(vx) + ", " + axisNumber(vy) + ")";
      ctx.font = "11px " + cssFont;
      const tw = ctx.measureText(label).width + 14,
        cx = clamp(hover.x + 12, l, r - tw),
        cy = clamp(hover.y - 27, t, b - 20);
      ctx.fillStyle = "#071322ed";
      ctx.fillRect(cx, cy, tw, 20);
      ctx.fillStyle = "#e0f4ef";
      ctx.textAlign = "left";
      ctx.fillText(label, cx + 7, cy + 14);
    }
  }
  function animate(now) {
    frame = 0;
    if (!view) return;
    const dt = Math.min(0.035, (now - last) / 1000 || 0.016);
    last = now;
    let moving = false;
    if (reduce.matches) rest();
    else {
      for (let step = 0; step < 2; step++) {
        for (let i = 0; i < offsets.length; i++) {
          const x = offsets[i],
            lap = (offsets[i - 1] ?? x) + (offsets[i + 1] ?? x) - 2 * x;
          const pull = grip
            ? 330 *
              (grip.y - x) *
              Math.exp(-(((i / (offsets.length - 1) - grip.x) / 0.085) ** 2))
            : 0;
          speeds[i] +=
            ((tension * lap - 125 * x - damping * speeds[i] + pull) * dt) / 2;
        }
        for (let i = 0; i < offsets.length; i++)
          offsets[i] = clamp(offsets[i] + (speeds[i] * dt) / 2, -48, 48);
      }
      disp = Math.max(...offsets.map(Math.abs));
      moving = disp + Math.max(...speeds.map(Math.abs)) > 0.16;
    }
    draw();
    if (moving || grip) wake();
  }
  function wake() {
    if (view && !frame) frame = requestAnimationFrame(animate);
  }
  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wake();
  };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((es) => {
    view = es[0].isIntersecting;
    if (view) {
      last = performance.now();
      wake();
    } else {
      rest();
    }
  }).observe(canvas);
  reduce.addEventListener("change", () => {
    rest();
    wake();
  });
  return {
    grip(x, y) {
      if (reduce.matches) return;
      grip = x === null ? null : { x: clamp(x, 0, 1), y: clamp(y, -60, 60) };
      wake();
    },
    material(name) {
      [damping, tension] =
        name === "taffy" ? [17, 150] : name === "spring" ? [5, 430] : [9, 260];
    },
    coordinates(px, py) {
      const { l, r, t, b } = rect();
      return [
        model.x[0] + ((px - l) * (model.x[1] - model.x[0])) / (r - l),
        model.y[1] - ((py - t) * (model.y[1] - model.y[0])) / (b - t),
      ];
    },
    update(data) {
      model = data;
      canvas.setAttribute(
        "aria-label",
        (data.yLabel ? data.yLabel + " by " : "") +
          data.xLabel +
          ". Use the sliders below to change this experiment.",
      );
      wake();
    },
    kick,
    hover(x, y) {
      hover = x === null ? null : { x, y };
      wake();
    },
  };
}
