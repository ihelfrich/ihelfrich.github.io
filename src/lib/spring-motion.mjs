// Unit mass; acceleration is F cos(ωt) − bv − kx.
export const dt = 0.005;
export const duration = 12;
export const presets = [
  { b: 2, k: 5, x0: 0, v0: 1, F: 0, w: 2 },
  { b: 0, k: 4, x0: 1, v0: 0, F: 0, w: 2 },
  { b: 4, k: 4, x0: 1, v0: 0, F: 0, w: 2 },
  { b: 0, k: 4, x0: 0, v0: 0, F: 1, w: 3 },
  { b: 0, k: 4, x0: 0, v0: 0, F: 1, w: 2 },
];
export function simulate({ b, k, x0, v0, F, w }) {
  const acceleration = (t, x, v) => F * Math.cos(w * t) - b * v - k * x;
  let x = x0,
    v = v0;
  const samples = [],
    turns = [];
  for (let i = 0; i <= duration / dt; i++) {
    const t = i * dt;
    samples.push({ t, x, v, energy: (v * v + k * x * x) / 2 });
    if (i === duration / dt) break;
    const half = dt / 2;
    const a1 = acceleration(t, x, v);
    const v2 = v + half * a1,
      a2 = acceleration(t + half, x + half * v, v2);
    const v3 = v + half * a2,
      a3 = acceleration(t + half, x + half * v2, v3);
    const v4 = v + dt * a3,
      a4 = acceleration(t + dt, x + dt * v3, v4);
    const nextV = v + (dt * (a1 + 2 * a2 + 2 * a3 + a4)) / 6;
    if ((v > 0 && nextV <= 0) || (v < 0 && nextV >= 0))
      turns.push(t + (dt * v) / (v - nextV));
    x += (dt * (v + 2 * v2 + 2 * v3 + v4)) / 6;
    v = nextV;
  }
  return { samples, turns };
}
