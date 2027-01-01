import { useRef, type PointerEvent } from "react";
import { Trash2 } from "lucide-react";
import { bounds, type Page, type Mark, type Point } from "./pdf";
import { imageState } from "./images";

type Props = {
  page: Page;
  pageIndex: number;
  mark: Mark;
  zoom: number;
  selected: boolean;
  enabled: boolean;
  select: () => void;
  remove: () => void;
  preview: (m?: Mark) => void;
  save: (m: Mark) => void;
};
const corners = ["nw", "ne", "se", "sw"] as const;
type Corner = (typeof corners)[number];
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
function rotate(x: number, y: number, angle: number): Point {
  const t = (angle * Math.PI) / 180;
  return {
    x: x * Math.round(Math.cos(t)) - y * Math.round(Math.sin(t)),
    y: x * Math.round(Math.sin(t)) + y * Math.round(Math.cos(t)),
  };
}
export function ImageOverlay({
  mark,
  page,
  pageIndex,
  zoom,
  selected,
  enabled,
  select,
  remove,
  preview,
  save,
}: Props) {
  const drag = useRef<{
    x: number;
    y: number;
    start: Mark;
    corner?: Corner;
    next?: Mark;
  } | null>(null);
  const image = imageState(mark, pageIndex);
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!enabled || e.button !== 0) return;
    e.stopPropagation();
    if (e.pointerType === "touch" && !selected) return;
    e.preventDefault();
    const corner = (e.target as HTMLElement).dataset.corner as
      Corner | undefined;
    drag.current = { x: e.clientX, y: e.clientY, start: mark, corner };
    e.currentTarget.setPointerCapture(e.pointerId);
    select();
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    // CSS pixels -> PDF units. Undo the viewer rotation, not devicePixelRatio:
    // only the backing canvas resolution depends on the screen density.
    const d = rotate(
      (e.clientX - g.x) / zoom,
      (e.clientY - g.y) / zoom,
      -page.r,
    );
    const m = g.start,
      b = bounds(m);
    if (!g.corner) {
      g.next = {
        ...m,
        insertion: undefined,
        x: m.x + clamp(d.x, -b.x, page.w - b.x - b.w),
        y: m.y + clamp(d.y, -b.y, page.h - b.y - b.h),
      };
    } else {
      // Anchor the opposite corner and project the pointer onto the original
      // diagonal. One scalar changes both dimensions, preserving the aspect ratio.
      const a = g.corner.includes("w") ? m.w : 0,
        v = g.corner.includes("n") ? m.h : 0;
      const fixed = rotate(a, v, -m.angle);
      const delta = rotate(m.w - 2 * a, m.h - 2 * v, -m.angle);
      const fx = m.x + fixed.x,
        fy = m.y + fixed.y;
      const limit = Math.min(
        (delta.x > 0 ? page.w - fx : -fx) / delta.x,
        (delta.y > 0 ? page.h - fy : -fy) / delta.y,
      );
      const k = clamp(
        1 + (d.x * delta.x + d.y * delta.y) / (m.w * m.w + m.h * m.h),
        Math.min(1, 16 / zoom / Math.max(m.w, m.h)),
        limit,
      );
      g.next = {
        ...m,
        x: fx - fixed.x * k,
        y: fy - fixed.y * k,
        w: m.w * k,
        h: m.h * k,
      };
    }
    preview(g.next);
  }
  function end(cancel = false) {
    const next = drag.current?.next;
    drag.current = null;
    preview(undefined);
    if (!cancel && next) save(next);
  }
  return (
    <div
      className="imageOverlay absolute origin-top-left select-none touch-none"
      data-page-index={image.pageIndex}
      data-image-id={image.id}
      style={{
        left: image.x * zoom,
        top: image.y * zoom,
        width: image.width * zoom,
        height: image.height * zoom,
        transform: "rotate(" + -image.angle + "deg)",
        pointerEvents: enabled ? "auto" : "none",
        touchAction: selected ? "none" : "auto",
        outline: selected ? "2px solid #315ff5" : undefined,
      }}
      onClick={() => {
        if (enabled && !selected) select();
      }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={() => end()}
      onPointerCancel={() => end(true)}
      onLostPointerCapture={() => {
        if (drag.current) end(true);
      }}
    >
      <img
        draggable={false}
        src={mark.img!.src}
        alt="Inserted image"
        className="block w-full h-full pointer-events-none"
      />
      {selected && (
        <>
          {corners.map((corner, i) => (
            <span
              key={corner}
              data-corner={corner}
              className="resizeCorner"
              style={{
                left: corner.includes("w") ? 0 : "100%",
                top: corner.includes("n") ? 0 : "100%",
                cursor:
                  (i + Math.abs(page.r - image.angle) / 90) % 2
                    ? "nesw-resize"
                    : "nwse-resize",
              }}
            />
          ))}
          <button
            className="imageDelete"
            title="Delete image"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              remove();
            }}
          >
            <Trash2 />
          </button>
        </>
      )}
    </div>
  );
}
