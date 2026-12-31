import type { Page, Point, Mark } from "./pdf";

// The click specifies the upper-left corner in the rotated viewer.
export function placeImage(
  page: Page,
  point: Point,
  img: HTMLImageElement,
  seed: Mark,
): Mark {
  const { w, h, r } = page;
  const ratio = img.naturalHeight / img.naturalWidth;
  const width = Math.min((r % 180 ? h : w) * 0.3, (r % 180 ? w : h) / ratio);
  const height = width * ratio;
  const { x, y } = point;
  const [left, top] =
    r === 90
      ? [Math.min(x, w - height), Math.max(y, width)]
      : r === 180
        ? [Math.max(x, width), Math.max(y, height)]
        : r === 270
          ? [Math.max(x, height), Math.min(y, h - width)]
          : [Math.min(x, w - width), Math.min(y, h - height)];
  return { ...seed, img, x: left, y: top, w: width, h: height, angle: r };
}
