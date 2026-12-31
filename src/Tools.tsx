import { keys } from "./Shortcuts";
import { fontStack } from "./pdf";
import { useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  Hand,
  Type,
  Pencil,
  Highlighter,
  Shapes,
  ChevronDown,
  ImagePlus,
  Signature,
  Square,
  Circle,
  Minus,
  Bold,
  Italic,
  Trash2,
} from "lucide-react";
import type { Tool, Mark } from "./pdf";
export const icons = {
  Select: MousePointer2,
  Pan: Hand,
  Text: Type,
  Draw: Pencil,
  Highlight: Highlighter,
  Rectangle: Square,
  Circle,
  Line: Minus,
  Image: ImagePlus,
  Signature,
};
export function Tools({
  tool,
  choose,
}: {
  tool: Tool;
  choose: (t: Tool) => void;
}) {
  const [open, toggle] = useState(false);
  useEffect(() => {
    if (!open) return;
    function close(e: Event) {
      if (
        e instanceof KeyboardEvent ||
        !(e.target as HTMLElement).closest("nav")
      )
        toggle(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <nav>
      <div className="flex mx-auto w-max gap-1 items-center">
        {(
          [
            "Select",
            "Pan",
            "Text",
            "Draw",
            "Highlight",
            "Rectangle",
            "Image",
            "Signature",
          ] as Tool[]
        ).map((t) => {
          const shape = t === "Rectangle",
            Icon = shape ? Shapes : icons[t];
          return (
            <button
              key={t}
              className={
                "tool " +
                (t === tool || (shape && ["Circle", "Line"].includes(tool))
                  ? "active"
                  : "")
              }
              onClick={() => {
                toggle(shape && !open);
                if (!shape) choose(t);
              }}
              title={t}
              aria-keyshortcuts={keys[t]}
            >
              <Icon />
              {shape ? "Shapes" : t === "Image" ? "Insert image" : t}
              {shape ? <ChevronDown size={14} /> : <kbd>{keys[t]}</kbd>}
            </button>
          );
        })}
      </div>
      {open && (
        <div className="pop flex">
          {(["Rectangle", "Circle", "Line"] as Tool[]).map((t) => {
            const I = icons[t];
            return (
              <button
                key={t}
                onClick={() => {
                  choose(t);
                  toggle(false);
                }}
              >
                <I />
                {t}
                <kbd>{keys[t]}</kbd>
              </button>
            );
          })}
        </div>
      )}
    </nav>
  );
}
export function Properties({
  m,
  change,
  remove,
}: {
  m: Mark;
  change: (v: Partial<Mark>) => void;
  remove?: () => void;
}) {
  return (
    <div className="properties flex items-center justify-center gap-3 flex-wrap">
      {!m.img && (
        <>
          {m.tool === "Text" && (
            <select
              aria-label="Font family"
              value={m.font ?? (m.source ? "" : "Arial")}
              style={{ fontFamily: fontStack(m.font ?? "Arial") }}
              onChange={(e) => {
                const font = e.target.value;
                change({
                  font: font || undefined,
                  stretch: font ? 1 : undefined,
                });
                document
                  .querySelector<HTMLTextAreaElement>(".inlineText")
                  ?.focus({ preventScroll: true });
              }}
            >
              {m.source && <option value="">PDF default</option>}
              {[
                "Times New Roman",
                "Arial",
                "Calibri",
                "Cambria",
                "Georgia",
                "Verdana",
                "Tahoma",
                "Trebuchet MS",
                "Courier New",
              ].map((f) => (
                <option key={f} value={f} style={{ fontFamily: fontStack(f) }}>
                  {f}
                </option>
              ))}
            </select>
          )}
          <label>
            Color{" "}
            <input
              type="color"
              value={m.color}
              onChange={(e) => change({ color: e.target.value })}
            />
          </label>
          <label>
            Size{" "}
            <input
              type="number"
              min={1}
              max={300}
              value={m.size}
              onChange={(e) =>
                change({ size: Math.max(1, Math.min(300, +e.target.value)) })
              }
            />
          </label>
          {m.tool === "Text" ? (
            <>
              <button
                title="Bold"
                className={m.bold ? "active" : ""}
                onClick={() => change({ bold: !m.bold })}
              >
                <Bold />
              </button>
              <button
                title="Italic"
                className={m.italic ? "active" : ""}
                onClick={() => change({ italic: !m.italic })}
              >
                <Italic />
              </button>
            </>
          ) : (
            <label>
              Opacity{" "}
              <input
                type="range"
                min=".05"
                max="1"
                step=".05"
                value={m.alpha}
                onChange={(e) => change({ alpha: +e.target.value })}
              />
              {Math.round(m.alpha * 100)}%
            </label>
          )}
          {["Rectangle", "Circle"].includes(m.tool) && (
            <label>
              <input
                type="checkbox"
                checked={!!m.fill}
                onChange={() => change({ fill: m.fill ? "" : "#abbaff" })}
              />{" "}
              Fill{" "}
              <input
                type="color"
                value={m.fill || "#ffffff"}
                onChange={(e) => change({ fill: e.target.value })}
              />
            </label>
          )}
        </>
      )}
      {remove && (
        <button title="Delete element" onClick={remove}>
          <Trash2 />
        </button>
      )}
    </div>
  );
}
export function SignaturePad({
  done,
  cancel,
}: {
  done: (s: string) => void;
  cancel: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  return (
    <div className="veil">
      <section>
        <h2>Draw your signature</h2>
        <canvas
          width="900"
          height="360"
          className="w-full bg-white border rounded-lg touch-none"
          ref={ref}
          onPointerDown={(e) => {
            const c = e.currentTarget;
            c.setPointerCapture(e.pointerId);
            const ctx = c.getContext("2d")!;
            ctx.lineWidth = 5;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(
              (e.nativeEvent.offsetX * 900) / c.clientWidth,
              (e.nativeEvent.offsetY * 360) / c.clientHeight,
            );
          }}
          onPointerMove={(e) => {
            const c = e.currentTarget;
            if (!c.hasPointerCapture(e.pointerId)) return;
            const ctx = c.getContext("2d")!;
            ctx.lineTo(
              (e.nativeEvent.offsetX * 900) / c.clientWidth,
              (e.nativeEvent.offsetY * 360) / c.clientHeight,
            );
            ctx.stroke();
          }}
        />
        <footer>
          <button
            title="Clear pad"
            onClick={() =>
              ref.current!.getContext("2d")!.clearRect(0, 0, 900, 360)
            }
          >
            Clear
          </button>
          <button onClick={cancel}>Cancel</button>
          <button
            className="primary"
            title="Use signature"
            onClick={() => done(ref.current!.toDataURL())}
          >
            Use signature
          </button>
        </footer>
      </section>
    </div>
  );
}
