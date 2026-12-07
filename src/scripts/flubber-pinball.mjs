import { pegPath } from "../lib/flubber-labs/galton.mjs";
import { makeRng } from "../lib/flubber-labs/core.mjs";

// Every collision uses one Bernoulli choice. The arc between pegs is visual, and
// cannot change the pocket chosen by the path. Fractions include landed beads only.
export function createPinball(canvas, out, pocket, pocketStats) {
  const ctx = canvas.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let board,
    rng,
    pending = [],
    counts = [],
    landed = 0,
    launched = 0,
    raf = 0,
    visible = false,
    w = 0,
    h = 0,
    elapsed = 0,
    last = null;
  let selected = 0,
    lastPath = null,
    pocketGeometry = null;
  const palette = ["#c6ff88", "#ffc386", "#c9b1ff", "#86e7ee"];
  function readout() {
    if (!board) return;
    const observed = landed
      ? " · observed " + ((100 * counts[selected]) / landed).toFixed(1) + "%"
      : "";
    pocketStats.textContent =
      "Model " +
      (100 * board.mass[selected]).toFixed(1) +
      "%" +
      observed +
      " · " +
      counts[selected] +
      " caught";
    out.textContent =
      landed +
      " landed · " +
      (launched - landed) +
      " in flight" +
      (landed
        ? " · mean pocket " +
          (counts.reduce((s, n, i) => s + n * i, 0) / landed).toFixed(2)
        : "");
  }
  function deposit(ball) {
    lastPath = ball.path;
    counts[ball.path.at(-1)]++;
    landed++;
  }
  function settle() {
    for (const ball of pending) deposit(ball);
    pending = [];
    readout();
  }
  function reset(config, seed) {
    const oldRows = board?.rows;
    board = config;
    if (oldRows !== board.rows || !pocket.options.length) {
      selected = Math.round(board.rows * board.p);
      pocket.replaceChildren(
        ...Array.from(
          { length: board.rows + 1 },
          (_, k) => new Option(String(k), String(k)),
        ),
      );
      pocket.value = String(selected);
    }
    lastPath = null;
    pending = [];
    elapsed = 0;
    last = null;
    landed = launched = 0;
    counts = Array(board.rows + 1).fill(0);
    rng = makeRng(seed);
    readout();
    wake();
  }
  function launch(n = 1) {
    if (!board) return;
    for (let j = 0; j < n; j++) {
      const path = pegPath(board.rows, board.p, rng),
        num = launched++;
      const ball = {
        path,
        start: elapsed + (j % 12) * 0.055,
        ink: palette[num % 4],
        lane: (rng.next() - 0.5) * 0.15,
      };
      if (reduce.matches || pending.length >= 180) deposit(ball);
      else pending.push(ball);
    }
    if (!visible) settle();
    readout();
    wake();
  }
  function draw() {
    if (!board || w < 40) return;
    const n = board.rows,
      dx = Math.min((w - 42) / (n + 1), 60),
      dy = Math.min((h * 0.65 - 17) / n, 27),
      top = 20,
      base = top + (n + 0.6) * dy;
    const pos = (row, k) => [w / 2 + (k - row / 2) * dx, top + dy * row];
    pocketGeometry = { base, dx, n };
    const bg = ctx.createRadialGradient(
      w / 2,
      top + dy * n * 0.45,
      0,
      w / 2,
      top + dy * n * 0.45,
      Math.max(w * 0.55, h),
    );
    bg.addColorStop(0, "#204552");
    bg.addColorStop(0.54, "#152c43");
    bg.addColorStop(1, "#0c192c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const bead = (x, y, r, ink, stretch = 1) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(x, y, r * stretch, r / stretch, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#ffffffc0";
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.32, r * 0.23, 0, 2 * Math.PI);
      ctx.fill();
    };
    ctx.font = "600 12px system-ui";
    ctx.textAlign = "left";
    ctx.fillStyle = "#b8d7db";
    ctx.fillText("← " + Math.round(100 * (1 - board.p)) + "% left", 12, 19);
    ctx.textAlign = "right";
    ctx.fillText(Math.round(100 * board.p) + "% right →", w - 12, 19);
    for (let r = 0; r < n; r++)
      for (let k = 0; k <= r; k++) {
        const [x, y] = pos(r, k);
        for (const dk of [0, 1]) {
          const [nx, ny] = pos(r + 1, k + dk);
          ctx.strokeStyle =
            "rgba(154,205,190," +
            (0.04 + 0.13 * (dk ? board.p : 1 - board.p)) +
            ")";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
    if (lastPath) {
      ctx.beginPath();
      for (let i = 0; i < lastPath.length; i++) {
        const [x, y] = pos(i, lastPath[i]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = "#ffd18395";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let r = 0; r < n; r++)
      for (let k = 0; k <= r; k++) {
        const [x, y] = pos(r, k);
        bead(x, y, Math.max(2.3, Math.min(4, dx * 0.09)), "#789aaf");
      }
    const plotH = h - base - 31,
      scale = Math.max(
        0.05,
        ...board.mass,
        ...counts.map((c) => (landed ? c / landed : 0)),
      );
    ctx.font = "10px system-ui";
    ctx.textAlign = "center";
    for (let k = 0; k <= n; k++) {
      const [x] = pos(n, k),
        width = dx * 0.85,
        bottom = h - 23,
        mh = (plotH * board.mass[k]) / scale,
        oh = landed ? (plotH * counts[k]) / landed / scale : 0;
      if (k === selected) {
        ctx.fillStyle = "#d8f9ff15";
        ctx.fillRect(x - dx * 0.47, base, dx * 0.94, h - base - 1);
      }
      const g = ctx.createLinearGradient(
        0,
        bottom - Math.max(mh, 0.01),
        0,
        bottom,
      );
      g.addColorStop(0, "#a9ed91");
      g.addColorStop(1, "#227657");
      ctx.fillStyle = g;
      if (mh > 0) {
        ctx.beginPath();
        ctx.roundRect(
          x - width / 2,
          bottom - mh,
          width,
          mh,
          Math.min(mh / 2, width * 0.18),
        );
        ctx.fill();
      }
      ctx.fillStyle = "#ffc375";
      ctx.fillRect(x - width * 0.14, bottom - oh, width * 0.28, oh);
      ctx.fillStyle = "#c2dae6";
      ctx.fillText(String(k), x, h - 8);
      ctx.strokeStyle = "#7b94a54d";
      ctx.beginPath();
      ctx.moveTo(x - dx * 0.5, base);
      ctx.lineTo(x - dx * 0.5, bottom);
      ctx.stroke();
    }
    for (const ball of pending) {
      const time = (elapsed - ball.start) / 0.175;
      if (time < 0) continue;
      const row = Math.min(n - 1, Math.floor(time)),
        f = Math.min(1, time - row);
      const [ax, ay] = pos(row, ball.path[row]),
        [bx, by] = pos(row + 1, ball.path[row + 1]);
      const x = ax + (bx - ax) * f + ball.lane * dx,
        y = ay + (by - ay) * f * f - 3 * Math.sin(Math.PI * f);
      ctx.strokeStyle = ball.ink + "72";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(ax + ball.lane * dx, ay);
      ctx.lineTo(x, y);
      ctx.stroke();
      bead(
        x,
        y,
        Math.min(6, dx * 0.2),
        ball.ink,
        1 + 0.13 * Math.cos(f * 2 * Math.PI),
      );
    }
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (last !== null) elapsed += Math.min(0.05, (now - last) / 1000);
    last = now;
    const len = pending.length;
    pending = pending.filter((ball) => {
      if (elapsed - ball.start < board.rows * 0.175) return true;
      deposit(ball);
      return false;
    });
    if (len !== pending.length) readout();
    draw();
    if (pending.length) wake();
    else last = null;
  }
  function wake() {
    if (board && visible && !raf && !document.hidden)
      raf = requestAnimationFrame(frame);
  }
  new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const d = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    wake();
  }).observe(canvas);
  new IntersectionObserver((es) => {
    visible = es[0].isIntersecting;
    last = null;
    if (visible) wake();
    else if (board) settle();
  }).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    last = null;
    wake();
  });
  reduce.addEventListener("change", () => {
    if (reduce.matches) settle();
    wake();
  });
  pocket.onchange = () => {
    selected = Number(pocket.value);
    readout();
    wake();
  };
  canvas.addEventListener("click", (event) => {
    const box = canvas.getBoundingClientRect(),
      g = pocketGeometry;
    if (g && event.clientY - box.top >= g.base) {
      const k = Math.round((event.clientX - box.left - w / 2) / g.dx + g.n / 2);
      if (k >= 0 && k <= g.n) {
        selected = k;
        pocket.value = String(k);
        readout();
        wake();
      }
    } else launch();
  });
  return {
    reset,
    launch,
    clear() {
      if (board) reset(board, Math.floor(rng.next() * 4294967296));
    },
    visible: () => visible,
  };
}
