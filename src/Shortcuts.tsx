import { useEffect, useRef, useState } from "react";
import { Search, X, Keyboard } from "lucide-react";
import type { Tool } from "./pdf";

export const keys: Record<Tool, string> = {
  Select: "V",
  Pan: "H",
  Text: "T",
  Draw: "D",
  Highlight: "M",
  Rectangle: "R",
  Circle: "C",
  Line: "L",
  Image: "I",
  Signature: "S",
};
const groups: Record<string, string[][]> = {
  Document: [
    ["Open PDF", "Ctrl O"],
    ["Download PDF", "Ctrl S"],
    ["Rename document", "F2"],
    ["Undo", "Ctrl Z"],
    ["Redo", "Ctrl Shift Z"],
    ["Toggle theme", "B"],
    ["Keyboard shortcuts", "?"],
  ],
  Tools: Object.entries(keys).map(([name, key]) => [
    name === "Image" ? "Insert image" : name,
    key,
  ]),
  Pages: [
    ["Toggle pages", "P"],
    ["Add blank page", "N"],
    ["Delete page", "Shift Delete"],
    ["Rotate left", "["],
    ["Rotate right", "]"],
    ["Move page earlier", "Shift PageUp"],
    ["Move page later", "Shift PageDown"],
    ["Previous page", "PageUp"],
    ["Next page", "PageDown"],
    ["First page", "Home"],
    ["Last page", "End"],
  ],
  View: [
    ["Zoom in", "+"],
    ["Zoom out", "−"],
    ["Fit width", "F"],
    ["Actual size", "0"],
  ],
  Selection: [
    ["Move selection", "Arrows"],
    ["Move ten units", "Shift Arrows"],
    ["Resize image", "Shift + / −"],
    ["Edit selected text", "Enter"],
    ["Delete element", "Delete"],
    ["Cancel or deselect", "Esc"],
  ],
  Formatting: [
    ["Bold", "Ctrl B"],
    ["Italic", "Ctrl I"],
    ["Font family", "Alt T"],
    ["Text or brush size", "Alt S"],
    ["Ink color", "Alt C"],
    ["Shape fill", "Alt G"],
    ["Fill color", "Alt K"],
    ["Opacity", "Alt A"],
    ["Insert at caret", "Alt I"],
    ["Save text", "Enter"],
    ["New line", "Shift Enter"],
    ["Delete text block", "Alt Delete"],
  ],
  Signature: [
    ["Clear pad", "Alt C"],
    ["Use signature", "Ctrl Enter"],
    ["Cancel signature", "Esc"],
  ],
};
export function ShortcutGuide({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, search] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector("input")?.focus();
  }, []);
  const results = Object.entries(groups)
    .map(([name, items]) => ({
      name,
      items: items.filter((v) =>
        (name + " " + v.join(" "))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((g) => g.items.length);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <dialog
      className="shortcuts"
      ref={ref}
      aria-label="Keyboard shortcuts"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="flex items-center gap-3">
          <Keyboard />
          <h2>Keyboard shortcuts</h2>
          <button title="Close shortcuts" className="ml-auto" onClick={close}>
            <X />
          </button>
        </div>
        <label className="keySearch">
          <Search size={17} />
          <input
            autoFocus
            type="text"
            placeholder="Search actions or keys"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="keyScroll">
          <div className="keyList">
            {results.map((g) => (
              <article key={g.name}>
                <h3>{g.name}</h3>
                {g.items.map(([action, key]) => (
                  <div key={action}>
                    {action}
                    <span>
                      {key.split(" ").map((k, i) => (
                        <kbd key={i}>{mac && k === "Ctrl" ? "⌘" : k}</kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </article>
            ))}
            {!results.length && <p>No matching shortcuts.</p>}
          </div>
        </div>
      </div>
    </dialog>
  );
}
