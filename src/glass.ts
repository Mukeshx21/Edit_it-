// A rounded optical-glass frame, shaded from its signed distance to the rim.
// Generate once and reuse at different sizes in the starter PDF.
export function glassFrame() {
  const c = document.createElement("canvas"),
    n = (c.width = c.height = 900);
  const ctx = c.getContext("2d")!,
    pixels = ctx.createImageData(n, n);
  const gauss = (x: number) => Math.exp(-x * x);
  const stops = [
    0.02, 0.11, 0.16, 0.24, 0.28, 0.32, 0.44, 0.54, 0.58, 0.68, 0.73, 0.8, 0.88,
    0.91, 0.95, 0.99,
  ];
  const colors = [
    [81, 85, 139],
    [255, 222, 201],
    [140, 97, 162],
    [88, 90, 135],
    [214, 178, 209],
    [63, 66, 90],
    [42, 40, 57],
    [161, 166, 213],
    [233, 205, 210],
    [122, 112, 151],
    [255, 226, 183],
    [156, 115, 165],
    [83, 92, 140],
    [198, 220, 255],
    [99, 75, 135],
    [85, 62, 94],
  ];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i - 450) / 425,
        y = (j - 450) / 425;
      const u = Math.abs(x) - 0.53,
        v = Math.abs(y) - 0.53;
      const d =
        Math.hypot(Math.max(0, u), Math.max(0, v)) +
        Math.min(0, Math.max(u, v)) -
        0.245;
      const t = (d + 0.223) / 0.446;
      if (t < 0 || t > 1) continue;
      const a = (Math.atan2(y, x) / Math.PI + 1) * 0.5;
      const theta = a * 2 * Math.PI;
      const bend =
        0.04 * Math.sin(theta * 4 + 0.4) + 0.04 * Math.cos(theta * 3);
      const q = (a + 0.06 * Math.sin(t * 3 + theta * 2) + 1) % 1;
      let k = 0;
      while (k < stops.length - 2 && q > stops[k + 1]) k++;
      const mix = Math.max(
        0,
        Math.min(1, (q - stops[k]) / (stops[k + 1] - stops[k])),
      );
      const b = t + bend;
      const light =
        0.16 +
        0.28 * gauss((b - 0.45) / 0.29) +
        0.36 * gauss((b - 0.83) / 0.09) +
        0.35 * gauss((b - 0.1) / 0.07) +
        0.42 * gauss((b - 0.7) / 0.03);
      const flare =
        gauss((q - 0.108) / 0.028) +
        gauss((q - 0.724) / 0.04) +
        gauss((q - 0.91) / 0.03) +
        gauss((q - 0.55) / 0.023);
      const rim =
        180 * gauss((t - 0.985) / 0.012) +
        67 * gauss((t - 0.026) / 0.023) +
        54 * gauss((t - 0.956) / 0.017) +
        38 * gauss((b - 0.15) / 0.015);
      const gloss =
        flare *
          (155 * gauss((b - 0.77) / 0.15) + 86 * gauss((b - 0.23) / 0.11)) +
        36 * gauss((b - 0.86) / 0.042);
      const grain = 3 * Math.sin(i * 132.54 + j * 752.12);
      for (let h = 0; h < 3; h++) {
        const tint = colors[k][h] * (1 - mix) + colors[k + 1][h] * mix;
        pixels.data[(j * n + i) * 4 + h] =
          9 +
          grain +
          tint * light +
          gloss +
          rim * (0.42 + 0.58 * Math.abs(Math.sin(theta * 3.2)));
      }
      pixels.data[(j * n + i) * 4 + 3] =
        255 * Math.min(1, t * 175, (1 - t) * 175);
    }
  ctx.putImageData(pixels, 0, 0);
  return c;
}
