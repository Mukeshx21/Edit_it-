import { useLayoutEffect, useRef } from "react";
import { drawTextFont, type Mark, type Point } from "./pdf";

export type Session = {
  mark: Mark;
  tap?: Point;
  change: (text: string) => void;
  finish: (save: boolean) => void;
};

export function InlineText({
  session,
  zoom,
}: {
  session: Session;
  zoom: number;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const { mark: m, tap } = session;
  const c = document.createElement("canvas").getContext("2d")!;
  drawTextFont(c, m);
  const lines = (m.text ?? "").split("\n");
  const width = Math.max(
    24,
    ...lines.map((line) => c.measureText(line).width + 5),
  );
  const lineHeight = m.size * 1.2;
  const offset = m.source
    ? m.source.size * 0.8 - m.size * 0.94
    : -m.size * 0.13;
  const stretch = m.stretch ?? 1;
  useLayoutEffect(() => {
    const el = input.current!;
    el.focus({ preventScroll: true });
    if (!tap) return;
    const angle = (m.angle * Math.PI) / 180;
    const dx = tap.x - m.x,
      dy = tap.y - m.y;
    const x = (dx * Math.cos(angle) - dy * Math.sin(angle)) / stretch;
    const y = dx * Math.sin(angle) + dy * Math.cos(angle) - offset;
    const row = Math.max(
      0,
      Math.min(lines.length - 1, Math.floor(y / lineHeight)),
    );
    const line = lines[row];
    let pos = lines.slice(0, row).reduce((n, s) => n + s.length + 1, 0);
    let prefix = "",
      last = 0;
    for (const char of line) {
      prefix += char;
      const end = c.measureText(prefix).width;
      if (x < (last + end) / 2) break;
      pos += char.length;
      last = end;
    }
    el.setSelectionRange(pos, pos);
  }, [m.id]);
  return (
    <textarea
      ref={input}
      className="inlineText"
      aria-label="Edit text on page"
      wrap="off"
      spellCheck={false}
      value={m.text ?? ""}
      onChange={(e) => session.change(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          session.finish(e.key === "Enter");
        }
      }}
      style={{
        left: m.x * zoom,
        top: m.y * zoom,
        transformOrigin: "0 0",
        transform:
          "rotate(" +
          -m.angle +
          "deg) scale(" +
          zoom * stretch +
          "," +
          zoom +
          ") translateY(" +
          offset +
          "px)",
        width,
        height: lineHeight * lines.length + 2,
        font: c.font,
        lineHeight: lineHeight + "px",
        caretColor: m.color,
      }}
    />
  );
}
