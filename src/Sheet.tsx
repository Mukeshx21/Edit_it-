import { ImageOverlay } from "./ImageOverlay";
import { paint } from "./wrap";
import { InlineText, type Session } from "./InlineText";
import { extract, findRun, replacement, type Run } from "./text";
import { useState, useEffect, useRef, type PointerEvent } from "react";
import { bounds, type Mark, type Page, type Point, type Tool } from "./pdf";
export type Editor = {
  tool: Tool;
  selected?: number;
  location?: Point;
  locate: (point: Point) => void;
  make: (p: Point) => Mark;
  select: (id?: number) => void;
  commit: (marks: Mark[]) => void;
  session?: Session;
  edit: (m: Mark, tap?: Point) => void;
};
export function Sheet({
  page,
  pageIndex = 0,
  zoom,
  editor,
}: {
  page: Page;
  pageIndex?: number;
  zoom: number;
  editor?: Editor;
}) {
  const { w, h, r, pdf, marks } = page;
  const base = useRef<HTMLCanvasElement>(null),
    layer = useRef<HTMLCanvasElement>(null);
  const [visible, show] = useState(false),
    [status, set] = useState(""),
    [draft, preview] = useState<Mark>();
  const gesture = useRef<{ start: Point; m: Mark; mode: string } | undefined>(
    undefined,
  );
  const W = (r % 180 ? h : w) * zoom,
    H = (r % 180 ? w : h) * zoom;
  const scale = Math.min(
    zoom * Math.max(devicePixelRatio, 1.5),
    5000 / Math.max(w, h),
  );
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => show(entry.isIntersecting),
      { rootMargin: "450px" },
    );
    observer.observe(base.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = base.current!;
    if (!visible || !pdf) {
      canvas.width = 0;
      return;
    }
    set("Rendering…");
    let active = true;
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const viewport = pdf.getViewport({
      rotation: 0,
      scale: scale / pdf.userUnit,
    });
    const task = pdf.render({ canvas, viewport });
    task.promise.then(
      () => active && set(""),
      () => active && set("Render failed"),
    );
    return () => {
      active = false;
      task.cancel();
    };
  }, [visible, pdf, scale]);
  const [runs, setRuns] = useState<Run[]>([]);
  const active = visible && !!editor;
  useEffect(() => {
    if (!active || !pdf) return;
    let live = true;
    extract(pdf)
      .then((value) => {
        if (live) setRuns(value);
      })
      .catch(() => {
        if (live) setRuns([]);
      });
    return () => {
      live = false;
    };
  }, [pdf, active]);
  const flow = useRef<ReturnType<typeof paint>>([]);
  const inline = editor?.session?.mark;
  const current = inline
    ? undefined
    : marks.find((m) => m.id === editor?.selected);
  useEffect(() => {
    const canvas = layer.current!;
    if (!visible) {
      canvas.width = 0;
      return;
    }
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const c = canvas.getContext("2d")!;
    c.scale(canvas.width / w, canvas.height / h);
    const previewMarks = marks.filter(
      (m) => m.id !== draft?.id && m.id !== inline?.id,
    );
    if (inline) previewMarks.push(inline);
    if (draft) previewMarks.push(draft);
    flow.current = paint(c, page, previewMarks);
    canvas.dataset.wrapped = String(flow.current.length);
    const selected = draft || current;
    if (selected && !selected.asset && editor?.tool === "Select") {
      const b = bounds(selected);
      c.strokeStyle = c.fillStyle = "#3264ff";
      c.lineWidth = 1.5 / zoom;
      c.strokeRect(b.x, b.y, b.w, b.h);
      if (selected.img)
        c.fillRect(
          b.x + b.w - 5 / zoom,
          b.y + b.h - 5 / zoom,
          10 / zoom,
          10 / zoom,
        );
    }
  }, [
    page.flow,
    inline,
    visible,
    marks,
    draft,
    current,
    scale,
    zoom,
    editor?.tool,
  ]);
  function point(e: PointerEvent) {
    const rect = layer.current!.getBoundingClientRect();
    const a = (e.clientX - rect.left) / zoom,
      b = (e.clientY - rect.top) / zoom;
    return r === 90
      ? { x: b, y: h - a }
      : r === 180
        ? { x: w - a, y: h - b }
        : r === 270
          ? { x: w - b, y: a }
          : { x: a, y: b };
  }
  // Wait for pointerup before editing. Native scrolling cancels pending taps.
  const tap = useRef<{ id: number; x: number; y: number } | null>(null);
  const scrollable =
    !editor ||
    ["Select", "Pan", "Text", "Image", "Signature"].includes(editor.tool);
  function finishGesture() {
    if (
      draft &&
      gesture.current &&
      editor &&
      draft !== marks.find((m) => m.id === draft.id)
    ) {
      editor.commit(
        marks.some((m) => m.id === draft.id)
          ? marks.map((m) => (m.id === draft.id ? draft : m))
          : [...marks, draft],
      );
    }
    gesture.current = undefined;
    preview(undefined);
  }
  function start(e: PointerEvent) {
    if (!editor || editor.tool === "Pan" || e.button !== 0) return;
    if (
      e.pointerType === "touch" &&
      scrollable &&
      e.type === "pointerdown" &&
      e.currentTarget === layer.current
    ) {
      // Suppress the compatibility mouse click that would blur a newly focused editor.
      // Browser panning remains enabled by touch-action.
      e.preventDefault();
      tap.current = e.isPrimary
        ? { id: e.pointerId, x: e.clientX, y: e.clientY }
        : null;
      return;
    }
    const p = point(e);
    if (editor.tool === "Select" || editor.tool === "Text") editor.locate(p);
    if (editor.tool === "Select" || editor.tool === "Text") {
      const word = flow.current.find(
        (f) =>
          p.x >= f.x &&
          p.x <= f.x + f.width &&
          p.y >= f.y - 0.82 * f.size &&
          p.y <= f.y + 0.2 * f.size,
      );
      const run =
        word?.line ||
        findRun(
          runs.filter((l) => !page.flow?.hidden.some((h) => h.key === l.key)),
          p,
        );
      const edited = marks
        .slice()
        .reverse()
        .find((m) => m.source && m.source.key === run?.key);
      const under = marks
        .slice()
        .reverse()
        .find((m) => {
          const b = bounds(m);
          return (
            p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
          );
        });
      if (word && word.line.owner !== page.id && !under?.img) return;
      if (word?.line.mark && !under?.img) {
        e.preventDefault();
        editor.edit(word.line.mark, p);
        return;
      }
      if (under?.source || (under?.tool === "Text" && editor.tool === "Text")) {
        e.preventDefault();
        editor.edit(under, p);
        return;
      }
      if (run && !under && base.current) {
        e.preventDefault();
        editor.edit(
          edited || replacement(run, base.current, w, h, editor.make(p)),
          p,
        );
        return;
      }
    }
    let m = editor.make(p),
      mode = "create";
    if (editor.tool === "Select") {
      const hit = [...marks].reverse().find((item) => {
        const b = bounds(item),
          d = 8 / zoom;
        if (item.asset) return false;
        return (
          p.x >= b.x - d &&
          p.x <= b.x + b.w + d &&
          p.y >= b.y - d &&
          p.y <= b.y + b.h + d
        );
      });
      editor.select(hit?.id);
      if (!hit || e.type === "pointerup") return;
      m = hit;
      const b = bounds(m);
      mode =
        m.img && Math.hypot(p.x - b.x - b.w, p.y - b.y - b.h) < 14 / zoom
          ? "resize"
          : "move";
    } else if (m.tool === "Text") {
      e.preventDefault();
      editor.edit({ ...m, angle: r }, p);
      return;
    } else if (m.img) {
      const W = r % 180 ? h : w,
        H = r % 180 ? w : h;
      const ratio = m.img.height / m.img.width;
      const width = Math.min(
        m.fraction ? W * m.fraction : Math.min(190, W * 0.4),
        H / ratio,
      );
      const height = width * ratio;
      const [x, y] =
        r === 90
          ? [Math.min(m.x, w - height), Math.max(m.y, width)]
          : r === 180
            ? [Math.max(m.x, width), Math.max(m.y, height)]
            : r === 270
              ? [Math.max(m.x, height), Math.min(m.y, h - width)]
              : [Math.min(m.x, w - width), Math.min(m.y, h - height)];
      editor.commit([...marks, { ...m, x, y, angle: r, w: width, h: height }]);
      editor.select(m.id);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { m, start: p, mode };
    preview(m);
  }
  function move(e: PointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const { m, mode, start } = g,
      p = point(e),
      x = p.x - start.x,
      y = p.y - start.y;
    if (mode === "move")
      preview({ ...m, insertion: undefined, x: m.x + x, y: m.y + y });
    else if (mode === "resize") {
      const b = bounds(m),
        k = Math.max(0.05, 1 + (x * b.w + y * b.h) / (b.w * b.w + b.h * b.h));
      preview({
        ...m,
        x: b.x + (m.x - b.x) * k,
        y: b.y + (m.y - b.y) * k,
        w: m.w * k,
        h: m.h * k,
      });
    } else if (m.points) {
      g.m = { ...m, points: [...m.points, { x, y }] };
      preview(g.m);
    } else preview({ ...m, w: x, h: y });
  }
  return (
    <div
      className="sheet"
      data-page={editor ? page.id : undefined}
      style={{
        width: W,
        height: H,
        cursor:
          editor?.tool === "Select"
            ? "default"
            : editor?.tool === "Pan"
              ? "grab"
              : "crosshair",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: w * zoom,
          height: h * zoom,
          left: "50%",
          top: "50%",
          transform: "translate(-50%,-50%) rotate(" + r + "deg)",
        }}
      >
        <canvas ref={base} />
        <canvas
          ref={layer}
          data-runs={runs.length}
          style={{ touchAction: scrollable ? "auto" : "none" }}
          onPointerDown={start}
          onPointerMove={(e) => {
            if (
              tap.current &&
              Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) >
                8
            )
              tap.current = null;
            if (
              editor &&
              !gesture.current &&
              ["Text", "Select"].includes(editor.tool)
            )
              e.currentTarget.style.cursor = findRun(runs, point(e))
                ? "text"
                : "";
            move(e);
          }}
          onPointerCancel={() => {
            tap.current = null;
            gesture.current = undefined;
            preview(undefined);
          }}
          onPointerUp={(e) => {
            const pending = tap.current;
            tap.current = null;
            if (pending?.id === e.pointerId) {
              start(e);
              return;
            }
            finishGesture();
          }}
          onDoubleClick={() => {
            if (current?.tool === "Text") editor?.edit(current);
          }}
        />
        {visible &&
          marks
            .filter((m) => m.asset)
            .map((m) => (
              <ImageOverlay
                key={m.id}
                page={page}
                pageIndex={pageIndex}
                zoom={zoom}
                mark={draft?.id === m.id ? draft : m}
                enabled={editor?.tool === "Select"}
                selected={editor?.selected === m.id}
                select={() => editor?.select(m.id)}
                preview={preview}
                save={(next) =>
                  editor?.commit(
                    marks.map((a) => (a.id === next.id ? next : a)),
                  )
                }
                remove={() => {
                  editor?.commit(marks.filter((a) => a.id !== m.id));
                  editor?.select();
                }}
              />
            ))}
        {current &&
          !current.asset &&
          !current.source &&
          editor?.tool === "Select" && (
            <div
              className="absolute touch-none cursor-move"
              style={{
                left: bounds(current).x * zoom,
                top: bounds(current).y * zoom,
                width: bounds(current).w * zoom,
                height: bounds(current).h * zoom,
              }}
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={finishGesture}
              onPointerCancel={() => {
                gesture.current = undefined;
                preview(undefined);
              }}
              onDoubleClick={() => {
                if (current.tool === "Text") editor.edit(current);
              }}
            />
          )}
        {editor?.location && (
          <span
            className="insertPoint"
            aria-label="Image insertion point"
            style={{
              left: editor.location.x * zoom,
              top: editor.location.y * zoom,
            }}
          />
        )}
        {editor?.session && (
          <InlineText
            key={editor.session.mark.id}
            session={editor.session}
            zoom={zoom}
          />
        )}
      </div>
      {status && editor && (
        <span className="absolute inset-0 grid place-items-center pointer-events-none text-gray-500">
          {status}
        </span>
      )}
    </div>
  );
}
