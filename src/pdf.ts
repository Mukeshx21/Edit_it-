import { embedImage, imageState, type ImageFile } from "./images";
import { paint } from "./wrap";
import { PDFDocument, degrees } from "pdf-lib";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFPageProxy,
} from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = worker;
export type Tool =
  | "Select"
  | "Pan"
  | "Text"
  | "Draw"
  | "Highlight"
  | "Rectangle"
  | "Circle"
  | "Line"
  | "Image"
  | "Signature";
export type Point = { x: number; y: number };
export type Mark = Point & {
  id: number;
  tool: Tool;
  w: number;
  h: number;
  color: string;
  size: number;
  alpha: number;
  fill: string;
  bold: boolean;
  italic: boolean;
  text?: string;
  stretch?: number;
  font?: string;
  fraction?: number;
  insertion?: { key: number; offset: number };
  source?: import("./text").Run & { paper: string };
  img?: HTMLImageElement;
  asset?: ImageFile;
  points?: Point[];
  angle: number;
};
export type Page = {
  pdf?: PDFPageProxy;
  flow?: import("./wrap").Layout;
  generated?: boolean;
  id: number;
  w: number;
  h: number;
  r: number;
  marks: Mark[];
};
export async function read(bytes: Uint8Array) {
  const doc = await getDocument({
    data: bytes.slice(),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  }).promise;
  const pages: Page[] = [];
  for (let id = 0; id < doc.numPages; id++) {
    const pdf = await doc.getPage(id + 1);
    const [x, y, X, Y] = pdf.view;
    pages.push({ pdf, id, w: X - x, h: Y - y, r: pdf.rotate, marks: [] });
  }
  return pages;
}
export function draw(c: CanvasRenderingContext2D, m: Mark) {
  c.save();
  if (m.source) {
    const a = m.source;
    c.save();
    c.translate(a.x, a.y);
    c.rotate((-a.angle * Math.PI) / 180);
    c.fillStyle = a.paper;
    c.fillRect(-0.6, -0.81 * a.size, a.width + 1.2, 1.06 * a.size);
    c.restore();
  }
  c.translate(m.x, m.y);
  c.rotate((-m.angle * Math.PI) / 180);
  c.strokeStyle = c.fillStyle = m.color;
  c.lineWidth = m.size;
  c.globalAlpha = m.alpha;
  c.lineJoin = c.lineCap = "round";
  const { w, h, points } = m;
  if (m.img) c.drawImage(m.img, 0, 0, w, h);
  else if (m.tool === "Text") {
    drawTextFont(c, m);
    c.scale(m.stretch ?? 1, 1);
    c.textBaseline = m.source ? "alphabetic" : "top";
    m.text
      ?.split("\n")
      .forEach((s, i) =>
        c.fillText(s, 0, i * m.size * 1.2 + (m.source?.size ?? 0) * 0.8),
      );
  } else {
    c.beginPath();
    if (points) {
      c.moveTo(0, 0);
      points.forEach(({ x, y }, i) => {
        const next = points[i + 1];
        if (next) c.quadraticCurveTo(x, y, (next.x + x) / 2, (next.y + y) / 2);
        else c.lineTo(x, y);
      });
    } else if (m.tool === "Line") {
      c.moveTo(0, 0);
      c.lineTo(w, h);
    } else {
      if (m.tool === "Rectangle") c.rect(0, 0, w, h);
      else c.ellipse(w / 2, h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, 7);
      if (m.fill) {
        c.fillStyle = m.fill;
        c.fill();
      }
    }
    c.stroke();
  }
  c.restore();
}
export function bounds(m: Mark) {
  let { x, y, w, h } = m;
  if (m.points) {
    const xs = m.points.map((p) => p.x),
      ys = m.points.map((p) => p.y);
    const a = Math.min(...xs),
      b = Math.min(...ys);
    x += a;
    y += b;
    w = Math.max(...xs) - a;
    h = Math.max(...ys) - b;
  }
  if (m.tool === "Text") {
    const c = document.createElement("canvas").getContext("2d")!;
    drawTextFont(c, m);
    const lines = (m.text || " ").split("\n");
    w =
      (m.stretch ?? 1) *
      Math.max(10, ...lines.map((l) => c.measureText(l).width));
    h = lines.length * m.size * 1.2;
  }
  if (m.angle % 180) [w, h] = [h, w];
  if ([180, 270].includes(m.angle)) w = -w;
  if ([90, 180].includes(m.angle)) h = -h;
  return {
    x: Math.min(x, x + w),
    y: Math.min(y, y + h),
    w: Math.abs(w),
    h: Math.abs(h),
  };
}
export function fontStack(name: string) {
  const fallback = ["Times New Roman", "Georgia", "Cambria"].includes(name)
    ? "serif"
    : name === "Courier New"
      ? "monospace"
      : "sans-serif";
  return '"' + name + '", ' + fallback;
}
export function drawTextFont(c: CanvasRenderingContext2D, m: Mark) {
  c.font =
    (m.bold ? "bold " : "") +
    (m.italic ? "italic " : "") +
    m.size +
    "px " +
    (m.font ? fontStack(m.font) : m.source?.family || "Arial");
}
export async function download(bytes: Uint8Array, pages: Page[], name: string) {
  const doc = await PDFDocument.load(bytes);
  const original = doc.getPages();
  for (let i = original.length - 1; i >= 0; i--) doc.removePage(i);
  for (const [pageIndex, page] of pages.entries()) {
    const { pdf, id, r, marks, w, h } = page;
    const p = pdf ? doc.addPage(original[id]) : doc.addPage([w, h]);
    p.setRotation(degrees(r));
    if (!marks.length && !page.flow) continue;
    if (marks.some((m) => !m.asset) || page.flow) {
      const canvas = document.createElement("canvas"),
        s = Math.min(3, 6000 / Math.max(w, h));
      canvas.width = Math.ceil(w * s);
      canvas.height = Math.ceil(h * s);
      const c = canvas.getContext("2d")!;
      c.scale(canvas.width / w, canvas.height / h);
      paint(c, page, marks);
      const png = await doc.embedPng(canvas.toDataURL());
      p.drawImage(png, {
        x: pdf?.view[0] ?? 0,
        y: pdf?.view[1] ?? 0,
        width: w,
        height: h,
      });
    }
    for (const m of marks)
      if (m.asset) await embedImage(doc, p, page, imageState(m, pageIndex));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
  );
  a.download = name.replace(/\.pdf$/i, "") + "-edited.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
