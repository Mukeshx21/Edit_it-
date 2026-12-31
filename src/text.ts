import type { PDFPageProxy } from "pdfjs-dist";
import type { Point, Mark } from "./pdf";

export type Run = Point & {
  key: number;
  width: number;
  size: number;
  angle: number;
  text: string;
  family: string;
  bold: boolean;
  italic: boolean;
};
export async function extract(pdf: PDFPageProxy) {
  const { items, styles } = await pdf.getTextContent();
  const runs: Run[] = [];
  items.forEach((item, key) => {
    if (!("str" in item) || !item.str.trim() || !item.width) return;
    const [a, b, c, d, x, y] = item.transform;
    const size = Math.hypot(c, d);
    if (!size) return;
    const angle = (Math.round((Math.atan2(b, a) * 180) / Math.PI) + 360) % 360;
    const family = styles[item.fontName]?.fontFamily || "sans-serif";
    const font = pdf.commonObjs.has(item.fontName)
      ? pdf.commonObjs.get(item.fontName)
      : null;
    runs.push({
      key,
      text: item.str,
      x: x - pdf.view[0],
      y: pdf.view[3] - y,
      width: item.width,
      size,
      angle,
      family,
      bold: !!font?.bold,
      italic: !!font?.italic,
    });
  });
  return runs;
}
function local(run: Run, p: Point) {
  const t = (run.angle * Math.PI) / 180,
    dx = p.x - run.x,
    dy = p.y - run.y;
  return {
    x: dx * Math.cos(t) - dy * Math.sin(t),
    y: dx * Math.sin(t) + dy * Math.cos(t),
  };
}
export function findRun(runs: Run[], p: Point) {
  return runs.find((run) => {
    const { x, y } = local(run, p);
    return (
      x >= -1 &&
      x <= run.width + 1 &&
      y >= -0.8 * run.size &&
      y <= 0.22 * run.size
    );
  });
}
export function replacement(
  run: Run,
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  seed: Mark,
): Mark {
  const t = (run.angle * Math.PI) / 180,
    s = Math.sin(t),
    c = Math.cos(t);
  const ctx = canvas.getContext("2d")!;
  // Sample the dominant paper color and the most contrasting ink inside the run.
  const colors = new Map<string, number>();
  const area = Math.min(
    canvas.width * canvas.height,
    Math.ceil(((run.width + run.size) * canvas.width) / w) *
      Math.ceil((run.size * canvas.height) / h),
  );
  const stride = area > 2000000 ? 2 : 1;
  const sample = (u: number, v: number) => {
    const x = Math.floor(((run.x + c * u + s * v) * canvas.width) / w);
    const y = Math.floor(((run.y - s * u + c * v) * canvas.height) / h);
    if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) return;
    const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
    const hex =
      "#" + (0x1000000 + r * 65536 + g * 256 + b).toString(16).slice(1);
    colors.set(hex, (colors.get(hex) || 0) + 1);
  };
  for (let i = 0; i < 42; i += stride)
    for (let j = 0; j < 12; j++)
      sample((run.width * (i + 0.5)) / 42, (j / 12 - 0.79) * run.size);
  const sorted = [...colors.keys()].sort(
    (a, b) => colors.get(b)! - colors.get(a)!,
  );
  const paper = sorted[0] || "#ffffff";
  const distance = (a: string) =>
    [1, 3, 5].reduce(
      (n, i) =>
        n +
        (parseInt(a.slice(i, i + 2), 16) -
          parseInt(paper.slice(i, i + 2), 16)) **
          2,
      0,
    );
  const ink = sorted.sort((a, b) => distance(b) - distance(a))[0];
  const offset = 0.8 * run.size;
  return {
    ...seed,
    tool: "Text",
    text: run.text,
    size: Math.round(run.size * 100) / 100,
    angle: run.angle,
    x: run.x - s * offset,
    y: run.y - c * offset,
    bold: run.bold,
    italic: run.italic,
    color: ink && distance(ink) > 1200 ? ink : "#151521",
    source: { ...run, paper },
  };
}
