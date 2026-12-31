import { bounds, draw, drawTextFont, type Mark, type Page } from "./pdf";
import { extract, type Run } from "./text";
import type { PDFPageProxy } from "pdfjs-dist";

type Snapshot = {
  canvas: HTMLCanvasElement;
  scale: number;
  x: number;
  y: number;
  width: number;
  text: string;
};
type Line = Run & {
  snapshot?: Snapshot;
  paper: string;
  color: string;
  mark?: Mark;
  owner?: number;
};
type Fragment = {
  line: Line;
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
};
type Row = { lines: Line[]; top: number; bottom: number; gap: number };
export type Layout = { hidden: Line[]; fragments: Fragment[] };
const cache = new WeakMap<PDFPageProxy, Promise<Line[]>>();
// Read the unmodified page once. The same colors and text metrics are used
// at all zoom levels, including thumbnails and the downloaded document.
export function readLines(pdf: PDFPageProxy) {
  const saved = cache.get(pdf);
  if (saved) return saved;
  const task = inspect(pdf);
  cache.set(pdf, task);
  return task;
}
async function inspect(pdf: PDFPageProxy) {
  const viewport = pdf.getViewport({ scale: 1 / pdf.userUnit, rotation: 0 });
  const scale = Math.min(2, 2400 / Math.max(viewport.width, viewport.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width * scale);
  canvas.height = Math.ceil(viewport.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  await pdf.render({
    canvas,
    viewport: pdf.getViewport({ scale: scale / pdf.userUnit, rotation: 0 }),
  }).promise;
  const runs = await extract(pdf);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return runs
    .filter((a) => a.angle === 0)
    .map((a) => {
      const colors = new Map<number, number>();
      for (let j = 0; j < 12; j++)
        for (let i = 0; i < 42; i++) {
          const x = Math.floor((a.x + (a.width * (i + 0.5)) / 42) * scale),
            y = Math.floor((a.y + a.size * (j / 12 - 0.77)) * scale);
          const k = (y * canvas.width + x) * 4;
          if (k < 0 || k >= pixels.length) continue;
          const v = pixels[k] * 65536 + pixels[k + 1] * 256 + pixels[k + 2];
          colors.set(v, (colors.get(v) ?? 0) + 1);
        }
      const values = [...colors.keys()].sort(
        (a, b) => colors.get(b)! - colors.get(a)!,
      );
      const paper = values[0] ?? 0xffffff;
      const contrast = (v: number) =>
        [0, 8, 16].reduce(
          (n, i) => n + (((v >> i) & 255) - ((paper >> i) & 255)) ** 2,
          0,
        );
      const ink = values.sort((a, b) => contrast(b) - contrast(a))[0] ?? 0;
      const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
      return {
        ...a,
        snapshot: {
          canvas,
          scale,
          x: a.x,
          y: a.y,
          width: a.width,
          text: a.text,
        },
        paper: hex(paper),
        color: hex(contrast(ink) > 900 ? ink : 0),
      };
    });
}
function font(c: CanvasRenderingContext2D, l: Line, size: number) {
  if (l.mark) drawTextFont(c, { ...l.mark, size });
  else
    c.font =
      (l.bold ? "bold " : "") +
      (l.italic ? "italic " : "") +
      size +
      "px " +
      l.family;
}

// Keep runs on the same baseline together (bullets, labels, dates and values).
function rowsOf(page: Page, source: Line[]) {
  const lines: Line[] = source.map((l) => {
    const mark = page.marks.find((m) => m.source?.key === l.key);
    return {
      ...l,
      owner: page.id,
      ...(mark
        ? { mark, text: mark.text ?? "", size: mark.size, color: mark.color }
        : {}),
    };
  });
  for (const m of page.marks)
    if (m.tool === "Text" && !m.angle && !m.source && m.text) {
      lines.push({
        owner: page.id,
        key: -m.id,
        x: m.x,
        y: m.y + 0.8 * m.size,
        width: bounds(m).w,
        size: m.size,
        text: m.text,
        angle: 0,
        bold: m.bold,
        italic: m.italic,
        family: "Arial",
        paper: "",
        color: m.color,
        mark: m,
      });
    }
  const rows: Row[] = [];
  for (const l of lines.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = rows.at(-1);
    const top = l.y - 0.81 * l.size,
      bottom = l.y + 0.25 * l.size;
    if (last && Math.abs(last.lines[0].y - l.y) < 0.32 * l.size) {
      last.lines.push(l);
      last.top = Math.min(last.top, top);
      last.bottom = Math.max(last.bottom, bottom);
    } else rows.push({ lines: [l], top, bottom, gap: 0 });
  }
  rows.forEach((r, i) => {
    r.lines.sort((a, b) => a.x - b.x);
    r.gap = i ? Math.max(0, r.top - rows[i - 1].bottom) : 0;
  });
  return rows;
}
function pieces(
  c: CanvasRenderingContext2D,
  line: Line,
  text: string,
  maxWidth: number,
) {
  font(c, line, line.size);
  const parts: string[] = [];
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    if (c.measureText(word).width <= maxWidth) {
      parts.push(word);
      continue;
    }
    let chunk = "";
    for (const ch of word) {
      if (chunk && c.measureText(chunk + ch).width > maxWidth) {
        parts.push(chunk);
        chunk = "";
      }
      chunk += ch;
    }
    if (chunk) parts.push(chunk);
  }
  return parts;
}
// Return physical lines at the original point size. Never use canvas
// fillText's maxWidth argument: browsers can compress glyphs to fit it.
function compose(
  c: CanvasRenderingContext2D,
  row: Row,
  page: Page,
  top: number,
  images: Mark[],
) {
  const left = Math.max(
    0,
    Math.min(...row.lines.map((l) => l.x), page.w * 0.45),
  );
  const right = page.w - Math.min(24, left);
  const size = Math.max(...row.lines.map((l) => l.size));
  let baseline = top + size * 0.81;
  // Preserve untouched runs as a whole, including the PDF's exact glyph
  // spacing, bullet symbols and aligned dates on the same line.
  if (
    !images.length &&
    row.lines.every((l) => !l.mark && l.x + l.width <= page.w)
  ) {
    return [
      row.lines.map((line) => ({
        line,
        x: line.x,
        y: top + line.y - row.top,
        text: line.text,
        width: line.width,
        size: line.size,
      })),
    ];
  }
  const output: Fragment[][] = [[]];
  let x = left;
  function newline() {
    baseline += size * 1.24;
    x = left;
    output.push([]);
  }
  function write(line: Line, text: string) {
    font(c, line, line.size);
    const width = c.measureText(text).width;
    output.at(-1)!.push({ line, text, x, y: baseline, width, size: line.size });
    x += width + c.measureText(" ").width;
  }
  function words(l: Line, text: string) {
    const split = text.split("\n");
    split.forEach((part, n) => {
      if (n) newline();
      for (const word of pieces(c, l, part, right - left)) {
        if (x > left && x + c.measureText(word).width > right) newline();
        write(l, word);
      }
    });
  }
  const obstacles = images.map((m) => ({
    ...bounds(m),
    insertion: m.insertion,
  }));
  const encountered = new Set<number>();
  for (const l of row.lines) {
    if (l.x < right) x = Math.max(x, l.x);
    const box =
      obstacles.find((b) => b.insertion?.key === l.key) ||
      obstacles.find((b) => b.x < x + l.width && b.x + b.w > x);
    if (box && !encountered.has(box.x)) {
      encountered.add(box.x);
      const original = box.insertion?.key === l.key;
      let offset = original ? box.insertion!.offset : 0;
      font(c, l, l.size);
      if (!original) {
        for (const match of l.text.matchAll(/\S+/g)) {
          const end = match.index! + match[0].length;
          if (x + c.measureText(l.text.slice(0, end)).width > box.x - 3) break;
          offset = end;
        }
      }
      const prefix = l.text.slice(0, offset).trimEnd();
      if (prefix && x + c.measureText(prefix).width <= box.x + 0.5)
        write(l, prefix);
      else if (prefix) offset = 0;
      x = Math.max(x, box.x + box.w + 6);
      words(l, l.text.slice(offset));
    } else if (
      !l.text.includes("\n") &&
      x + c.measureText(l.text).width <= page.w &&
      !images.length
    ) {
      write(l, l.text);
    } else words(l, l.text);
  }
  return output.filter((a) => a.length);
}
function splitRows(rows: Fragment[][]) {
  return rows.map((fragments, i) => {
    const lines = fragments.map((f) => ({
      ...f.line,
      x: f.x,
      y: f.y,
      width: f.width,
      text: f.text,
    }));
    const size = Math.max(...fragments.map((f) => f.size));
    return {
      lines,
      top: fragments[0].y - 0.81 * size,
      bottom: fragments[0].y + 0.25 * size,
      gap: i ? 0.18 * size : 0,
    };
  });
}
function touches(m: Mark, row: Row, top: number) {
  const b = bounds(m);
  if (
    row.lines.some(
      (l) =>
        l.owner !== undefined &&
        m.insertion?.key === l.key &&
        Math.abs(l.y - b.y) < l.size * 1.2,
    )
  )
    return true;
  return (
    b.y < top + row.bottom - row.top &&
    b.y + b.h > top &&
    row.lines.some((l) => l.x < b.x + b.w && l.x + l.width > b.x)
  );
}

// Layout is derived from the original text on each commit. Moving or deleting
// an image can therefore pull text back without duplicating continuation rows.
export async function paginate(input: Page[], newId: () => number) {
  const spare = input.filter((p) => p.generated && !p.marks.length);
  const pages = input
    .filter((p) => !p.generated || p.marks.length)
    .map((p) => ({ ...p, flow: undefined as Layout | undefined }));
  const c = document.createElement("canvas").getContext("2d")!;
  let carry: Row[] = [];
  for (let i = 0; i < pages.length || carry.length; i++) {
    if (i === pages.length) {
      const prev = pages[i - 1];
      pages.push({
        id: spare.shift()?.id ?? newId(),
        w: prev.w,
        h: prev.h,
        r: prev.r,
        generated: true,
        marks: [],
        flow: undefined,
      });
    }
    const page = pages[i];
    const images = page.marks.filter((m) => m.asset);
    if (
      !carry.length &&
      !images.length &&
      !page.marks.some((m) => m.tool === "Text")
    )
      continue;
    const source = page.pdf ? await readLines(page.pdf) : [];
    const own = rowsOf(page, source);
    const incoming = carry;
    carry = [];
    const plan: Layout = { hidden: [], fragments: [] };
    const margin = Math.min(24, page.h * 0.045);
    let bottom = margin;
    let shifted = incoming.length > 0;
    let first = true;
    const used = new Set<Mark>();
    for (const row of [...incoming, ...own]) {
      const local = row.lines[0].owner === page.id;
      let top = local ? row.top : bottom + (first ? 0 : row.gap);
      if (shifted && local)
        top = Math.max(top, bottom + Math.min(20, row.gap || 2));
      const obstacles = images.filter(
        (m) => !used.has(m) && touches(m, row, top),
      );
      const extra = row.lines.some(
        (l) =>
          l.mark &&
          (l.text.includes("\n") ||
            l.x + bounds(l.mark).w > page.w ||
            row.bottom > page.h),
      );
      if (!shifted && !obstacles.length && !extra) {
        bottom = row.bottom;
        continue;
      }
      shifted = true;
      if (local) plan.hidden.push(...row.lines);
      for (const m of obstacles) {
        used.add(m);
        const b = bounds(m);
        top = Math.max(top, b.y + b.h - 0.81 * row.lines[0].size);
      }
      const visual = compose(c, row, page, top, obstacles);
      for (const [n, fragments] of visual.entries()) {
        const size = Math.max(...fragments.map((f) => f.size));
        const end = fragments[0].y + 0.25 * size;
        if (
          carry.length ||
          (end > page.h - margin &&
            !(first && !local && size * 1.1 >= page.h - 2 * margin))
        ) {
          const rest = splitRows(visual.slice(n));
          if (rest.length) rest[0].gap = n ? size * 0.18 : row.gap;
          carry.push(...rest);
          break;
        }
        plan.fragments.push(...fragments);
        bottom = end;
        first = false;
      }
    }
    if (plan.hidden.length || plan.fragments.length) page.flow = plan;
  }
  return pages.length ? pages : input;
}
export function paint(c: CanvasRenderingContext2D, page: Page, marks: Mark[]) {
  const plan = page.flow;
  c.save();
  const moved = new Set<number>();
  for (const l of plan?.hidden ?? []) {
    if (l.mark) moved.add(l.mark.id);
    if (l.paper) {
      c.fillStyle = l.paper;
      c.fillRect(l.x - 0.65, l.y - 0.81 * l.size, l.width + 1.3, l.size * 1.06);
    }
  }
  c.textBaseline = "alphabetic";
  for (const f of plan?.fragments ?? []) {
    const shot = f.line.snapshot;
    if (
      shot &&
      !f.line.mark &&
      shot.text === f.text &&
      shot.width === f.width
    ) {
      const { canvas, scale, x, y, width } = shot;
      const top = 0.81 * f.size,
        height = 1.06 * f.size;
      c.drawImage(
        canvas,
        (x - 0.5) * scale,
        (y - top) * scale,
        (width + 1) * scale,
        height * scale,
        f.x - 0.5,
        f.y - top,
        width + 1,
        height,
      );
      continue;
    }
    font(c, f.line, f.size);
    c.fillStyle = f.line.color;
    c.fillText(f.text, f.x, f.y);
  }
  c.restore();
  marks.forEach((m) => {
    if (!m.asset && !moved.has(m.id)) draw(c, m);
  });
  return plan?.fragments ?? [];
}
