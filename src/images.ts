import { degrees, type PDFDocument, type PDFPage } from "pdf-lib";
import type { Mark, Page, Point } from "./pdf";

export type ImageFile = {
  bytes: ArrayBuffer;
  mimeType: "image/png" | "image/jpeg";
};
export type ImageState = ImageFile &
  Point & {
    id: number;
    pageIndex: number;
    width: number;
    height: number;
    angle: number;
  };

// Page membership and mark geometry are the source of truth. Resolve the
// current index on demand so reordering never leaves stale page references.
export function imageState(m: Mark, pageIndex: number): ImageState {
  if (!m.asset) throw Error("Missing image bytes");
  return {
    ...m.asset,
    id: m.id,
    pageIndex,
    x: m.x,
    y: m.y,
    width: m.w,
    height: m.h,
    angle: m.angle,
  };
}
export async function readImage(file: File) {
  const bytes = await file.arrayBuffer();
  const magic = new Uint8Array(bytes, 0, Math.min(8, bytes.byteLength));
  const mimeType =
    magic[0] === 255 && magic[1] === 216
      ? "image/jpeg"
      : magic.join(",") === "137,80,78,71,13,10,26,10"
        ? "image/png"
        : null;
  if (!mimeType) throw Error("Expected PNG or JPG");
  const asset: ImageFile = { mimeType, bytes };
  const img = new Image();
  // A data URL lives exactly as long as this document's state/undo history.
  img.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: mimeType }));
  });
  await img.decode();
  return { asset, img };
}
// HTML images honor JPEG orientation automatically. PDF viewers typically
// decode the raw JPEG sample order, so apply its EXIF transform explicitly.
function orientation(bytes: ArrayBuffer) {
  const v = new DataView(bytes);
  for (let pos = 2; pos + 4 <= v.byteLength && v.getUint8(pos) === 255;) {
    const marker = v.getUint8(pos + 1);
    if (marker === 218 || marker === 217) break;
    const end = pos + 2 + v.getUint16(pos + 2);
    if (end > v.byteLength || end <= pos + 3) break;
    if (
      marker === 225 &&
      end - pos >= 18 &&
      v.getUint32(pos + 4) === 0x45786966
    ) {
      const base = pos + 10,
        little = v.getUint16(base) === 0x4949;
      const dir = base + v.getUint32(base + 4, little);
      if (dir + 2 > end) return 1;
      const count = v.getUint16(dir, little);
      for (let i = 0; i < count; i++) {
        const entry = dir + 2 + i * 12;
        if (entry + 12 > end) break;
        if (v.getUint16(entry, little) === 274)
          return v.getUint16(entry + 8, little);
      }
    }
    pos = end;
  }
  return 1;
}
export async function embedImage(
  doc: PDFDocument,
  p: PDFPage,
  page: Page,
  image: ImageState,
) {
  const { bytes, mimeType, x, y, width, height, angle } = image;
  const resource =
    mimeType === "image/png"
      ? await doc.embedPng(bytes)
      : await doc.embedJpg(bytes);
  // UI coordinates were divided by zoom during pointer handling, so x, y,
  // width and height are already unscaled PDF units. With no rotation:
  // pdfY = pageHeight - (uiY * scaleFactor) - pdfHeight, scaleFactor = 1/zoom.
  // For a rotated image, project its local height onto both page axes to
  // find its lower-left corner. Add the visible crop box origin last.
  const radians = (angle * Math.PI) / 180;
  const [cropX, cropY] = page.pdf?.view ?? [0, 0];
  const x0 = cropX + x + Math.sin(radians) * height;
  const y0 = cropY + page.h - y - Math.cos(radians) * height;
  const code = mimeType === "image/jpeg" ? orientation(bytes) : 1;
  // Local offsets from the displayed lower left, signed dimensions, rotation.
  const transforms: Record<number, number[]> = {
    2: [width, 0, -width, height, 0],
    3: [width, height, width, height, 180],
    4: [0, height, width, -height, 0],
    5: [width, height, height, -width, -90],
    6: [0, height, height, width, -90],
    7: [0, 0, height, -width, 90],
    8: [width, 0, height, width, 90],
  };
  const [dx, dy, w, h, turn] = transforms[code] ?? [0, 0, width, height, 0];
  p.drawImage(resource, {
    x: x0 + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: y0 + dx * Math.sin(radians) + dy * Math.cos(radians),
    width: w,
    height: h,
    rotate: degrees(angle + turn),
  });
}
