// Precomputed lighting for a curved cross-section. Each column of the atlas corresponds
// to a different surface tilt. The spring mesh chooses its lighting at render time.
function glassAtlas(inside, rim) {
  const canvas = document.createElement("canvas");
  const size = 144;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"),
    pixels = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size,
      theta = v * Math.PI * 0.96;
    for (let x = 0; x < size; x++) {
      const tilt = (2 * x) / (size - 1) - 1;
      const nx = tilt * Math.cos(theta),
        ny = Math.sqrt(1 - tilt * tilt) * Math.cos(theta),
        nz = Math.sin(theta);
      const diffuse = Math.max(0, -0.66 * nx + 0.5 * ny + 0.56 * nz);
      const rimLight = (1 - nz) ** 2;
      const highlight = Math.max(0, -0.44 * nx + 0.63 * ny + 0.64 * nz) ** 17;
      const strip =
        Math.exp(-((ny - 0.76 + 0.19 * nx) ** 2) / 0.003) *
        Math.max(0, 0.3 - 0.8 * nx);
      const caustic = Math.exp(-((v - 0.91 + 0.025 * tilt) ** 2) / 0.0019);
      for (let c = 0; c < 3; c++) {
        const body = inside[c] * (0.32 + 0.8 * diffuse);
        pixels.data[(y * size + x) * 4 + c] = Math.min(
          255,
          body +
            (rim[c] - body) * (0.44 * rimLight + 0.34 * caustic) +
            185 * highlight +
            210 * strip,
        );
      }
      pixels.data[(y * size + x) * 4 + 3] = 255;
    }
  }
  return { size, colors: new Uint32Array(pixels.data.buffer) };
}

export function createGlass() {
  const green = glassAtlas([142, 228, 55], [210, 255, 147]);
  const violet = glassAtlas([151, 86, 228], [237, 201, 255]);
  const field = document.createElement("canvas"),
    ctx2 = field.getContext("2d");
  let image, packed;
  return function coat(ctx, profile, height, base, selected) {
    const left = profile[0].px,
      span = profile.at(-1).px - left;
    const width = Math.max(2, Math.min(800, Math.ceil(span))),
      heightPx = Math.max(2, Math.ceil((base * width) / span));
    if (!image || width !== field.width || heightPx !== field.height) {
      field.width = width;
      field.height = heightPx;
      image = ctx2.createImageData(width, heightPx);
      packed = new Uint32Array(image.data.buffer);
    }
    packed.fill(0);
    const depth = profile.map(height),
      step = span / (profile.length - 1);
    const slopes = depth.map(
      (_, i) =>
        (depth[Math.min(i + 1, depth.length - 1)] - depth[Math.max(0, i - 1)]) /
        (i === 0 || i === depth.length - 1 ? step : 2 * step),
    );
    for (let x = 0; x < width; x++) {
      const position = ((x + 0.5) / width) * (profile.length - 1),
        index = Math.min(profile.length - 2, Math.floor(position)),
        f = position - index;
      const h =
        ((depth[index] * (1 - f) + depth[index + 1] * f) * heightPx) / base;
      if (h < 0.3) continue;
      const slope = slopes[index] * (1 - f) + slopes[index + 1] * f,
        tilt = -slope / Math.hypot(1, slope);
      const atlas = selected(
        profile[index].x * (1 - f) + profile[index + 1].x * f,
      )
        ? violet
        : green;
      const top = heightPx - h,
        sx = Math.round((tilt + 1) * 0.5 * (atlas.size - 1));
      let v = Math.max(
        0,
        ((Math.max(0, Math.ceil(top)) + 0.5 - top) / h) * (atlas.size - 1),
      );
      for (
        let y = Math.max(0, Math.ceil(top));
        y < heightPx;
        y++, v += (atlas.size - 1) / h
      ) {
        packed[y * width + x] =
          atlas.colors[
            Math.min(atlas.size - 1, Math.floor(v)) * atlas.size + sx
          ];
      }
    }
    ctx2.putImageData(image, 0, 0);
    ctx.drawImage(field, left, 0, span, base);
  };
}
