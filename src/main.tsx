import { keys, ShortcutGuide } from "./Shortcuts";
import { Keyboard } from "lucide-react";
import { readImage } from "./images";
import { paginate } from "./wrap";
import { placeImage } from "./ImageInsert";
import { bounds, drawTextFont, type Point } from "./pdf";
import { useLayoutEffect, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Undo2,
  Redo2,
  PanelLeft,
  Sun,
  Moon,
  FolderOpen,
  Download,
  RotateCw,
  RotateCcw,
  Trash2,
  Plus,
  Minus,
  MoveHorizontal,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Pencil,
  LoaderCircle,
} from "lucide-react";
import { read, download, type Tool, type Page, type Mark } from "./pdf";
import { Sheet } from "./Sheet";
import { Tools, SignaturePad, Properties } from "./Tools";
import { sample } from "./sample";
import "./style.css";
import "./studio.css";
let serial = 0;
const defaults = (tool: Tool): Mark => ({
  tool,
  id: 0,
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  size: tool === "Text" ? 26 : tool === "Highlight" ? 22 : 3,
  color:
    tool === "Highlight" ? "#ffdb00" : tool === "Text" ? "#151521" : "#315cff",
  alpha: tool === "Highlight" ? 0.35 : 1,
  angle: 0,
  fill: "",
  bold: false,
  italic: false,
});
function App() {
  const [pages, setPages] = useState<Page[]>([]),
    [past, back] = useState<Page[][]>([]),
    [future, forward] = useState<Page[][]>([]);
  const [name, rename] = useState("Forma Brand Guidelines.pdf"),
    [busy, wait] = useState("Opening document…"),
    [error, fail] = useState("");
  const [guide, setGuide] = useState(false),
    [dark, theme] = useState(true),
    [side, panel] = useState(innerWidth > 760),
    [zoom, scale] = useState(
      Math.min(1, (innerWidth - (innerWidth > 760 ? 216 : 0) - 54) / 800),
    ),
    [current, focus] = useState(0);
  const [style, configure] = useState(defaults("Select")),
    [id, select] = useState<number>(),
    [editing, edit] = useState<{
      mark: Mark;
      pageId: number;
      tap?: Point;
      dirty: boolean;
    }>(),
    [sign, pad] = useState(false),
    [drop, drag] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    picker = useRef<HTMLInputElement>(null),
    [anchor, locate] = useState<{
      pageId: number;
      point: Point;
      insertion?: Mark["insertion"];
    }>(),
    space = useRef<HTMLElement>(null),
    bytes = useRef(new Uint8Array()),
    generation = useRef(0);
  const pan = useRef<number[]>([]),
    tool = style.tool;
  const selected = pages.flatMap((p) => p.marks).find((m) => m.id === id);
  const pendingExport = useRef(false);
  useEffect(() => {
    if (!editing && !busy && pendingExport.current) {
      pendingExport.current = false;
      if (!error)
        document
          .querySelector<HTMLButtonElement>('button[title="Download PDF"]')
          ?.click();
    }
  }, [editing, busy, error, pages]);
  const revision = useRef(0);
  function commit(next: Page[]) {
    const token = ++revision.current;
    const layout = next.some(
      (p) =>
        p.flow ||
        p.generated ||
        p.marks.some(
          (m) =>
            m.asset ||
            (m.tool === "Text" &&
              (m.text?.includes("\n") ||
                m.y + m.size > p.h ||
                m.x + bounds(m).w > p.w)),
        ),
    );
    if (layout) {
      wait("Laying out pages...");
      paginate(next, () => -++serial)
        .then((result) => {
          if (token === revision.current) {
            setPages(result);
            wait("");
          }
        })
        .catch(() => {
          if (token === revision.current) {
            wait("");
            fail("Unable to lay out this PDF.");
            setPages(pages);
          }
        });
    }

    back([...past.slice(-69), pages]);
    forward([]);
    setPages(next);
  }
  function undo() {
    revision.current++;
    locate(undefined);
    if (past.length) {
      forward([pages, ...future]);
      setPages(past.at(-1)!);
      back(past.slice(0, -1));
      select(undefined);
    }
  }
  function redo() {
    revision.current++;
    locate(undefined);
    if (future.length) {
      back([...past, pages]);
      setPages(future[0]);
      forward(future.slice(1));
      select(undefined);
    }
  }
  function update(p: Page, v: Partial<Page>) {
    commit(pages.map((q) => (q === p ? { ...p, ...v } : q)));
  }
  function replace(m: Mark, remove = false) {
    const p = pages.find((p) => p.marks.some((a) => a.id === m.id))!;
    update(p, {
      marks: remove
        ? p.marks.filter((a) => a.id !== m.id)
        : p.marks.map((a) => (a.id === m.id ? m : a)),
    });
  }
  function removeMark(m: Mark) {
    const p = pages.find(
      (p) => p.id === editing?.pageId || p.marks.some((a) => a.id === m.id),
    );
    if (!p) return;
    const rest = p.marks.filter((a) => a.id !== m.id);
    if (m.source || rest.length !== p.marks.length)
      update(p, { marks: m.source ? [...rest, { ...m, text: "" }] : rest });
    edit(undefined);
    locate(undefined);
    reset();
  }
  function reset(i?: number) {
    configure(defaults("Select"));
    select(i);
  }
  async function open(f?: File) {
    locate(undefined);
    revision.current++;
    const token = ++generation.current;
    wait("Opening document…");
    fail("");
    try {
      const data = f ? new Uint8Array(await f.arrayBuffer()) : await sample();
      const next = await read(data);
      if (token !== generation.current) return;
      if (!next.length) throw Error();
      const old = pages[0]?.pdf;
      bytes.current = new Uint8Array(data);
      setPages(next);
      back([]);
      forward([]);
      reset();
      focus(0);
      if (f) {
        rename(f.name);
        scale(
          Math.min(
            1,
            (space.current!.clientWidth - 44) /
              Math.max(...next.map((p) => (p.r % 180 ? p.h : p.w))),
          ),
        );
      }
      space.current!.scrollTo(0, 0);
      old?.cleanup();
    } catch {
      fail("Could not open this PDF. Try an unencrypted PDF file.");
    } finally {
      if (token === generation.current) wait("");
    }
  }
  useEffect(() => {
    open();
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || busy || guide) return;
      const k = e.key.toLowerCase(),
        mod = e.ctrlKey || e.metaKey;
      const run = (action: () => void) => {
        e.preventDefault();
        if (
          !e.repeat ||
          [
            "=",
            "+",
            "-",
            "arrowup",
            "arrowdown",
            "arrowright",
            "arrowleft",
          ].includes(k)
        )
          action();
      };
      const click = (title: string) =>
        document
          .querySelector<HTMLButtonElement>('button[title="' + title + '"]')
          ?.click();
      if (error) {
        if (k === "escape") run(() => fail(""));
        return;
      }
      if (sign) {
        if (k === "escape") run(() => pad(false));
        if (mod && k === "enter") run(() => click("Use signature"));
        if (e.altKey && k === "c") run(() => click("Clear pad"));
        return;
      }
      const field = e.target as HTMLElement;
      const typing = field.matches(
        "input,textarea,select,[contenteditable=true]",
      );
      if (e.altKey && !mod) {
        const prop: Record<string, string> = {
          t: "select",
          k: "label:last-of-type input[type=color]",
          s: "input[type=number]",
          c: "input[type=color]",
          g: "input[type=checkbox]",
          a: "input[type=range]",
        };
        if (k === "i" && editing) run(() => click("Insert image here"));
        if (k === "delete" && editing) run(() => removeMark(editing.mark));
        if (prop[k]) {
          const el = document.querySelector<HTMLInputElement>(
            ".properties " + prop[k],
          );
          if (el)
            run(() => {
              el.focus();
              if (k === "c" || k === "g" || k === "k") el.click();
              else if (k === "s") el.select();
            });
        }
        return;
      }
      if (
        mod &&
        (k === "b" || k === "i") &&
        (editing?.mark ?? selected ?? style).tool === "Text"
      ) {
        run(() => click(k === "b" ? "Bold" : "Italic"));
        return;
      }
      if (mod && k === "s") {
        run(() => {
          if (editing) {
            pendingExport.current = true;
            finish(true);
          } else click("Download PDF");
        });
        return;
      }
      if (typing || editing) {
        if (k === "escape")
          run(() => {
            if (editing) finish(false);
            else field.blur();
          });
        if (k === "enter" && field.matches("input[type=number]"))
          run(() => {
            field.blur();
            document.querySelector<HTMLTextAreaElement>(".inlineText")?.focus();
          });
        return;
      }
      if (mod) {
        if (k === "o") run(() => file.current?.click());
        if (k === "z") run(e.shiftKey ? redo : undo);
        if (k === "y") run(redo);
        return;
      }
      if (e.altKey) return;
      if (k === "?") {
        run(() => setGuide(true));
        return;
      }
      const t = (Object.keys(keys) as Tool[]).find(
        (t) => keys[t].toLowerCase() === k,
      );
      if (t) {
        run(() => choose(t));
        return;
      }
      const page = pages[index];
      if (!page) return;
      const actions: Record<string, () => void> = {
        escape: () => {
          locate(undefined);
          reset();
        },
        f2: () =>
          document.querySelector<HTMLButtonElement>(".filename")?.click(),
        b: () => theme(!dark),
        p: () => panel(!side),
        n: addBlank,
        "[": () => update(page, { r: (page.r + 270) % 360 }),
        "]": () => update(page, { r: (page.r + 90) % 360 }),
        home: () => go(0),
        end: () => go(pages.length - 1),
        f: fit,
        "0": () => scale(1),
      };
      if (actions[k]) {
        run(actions[k]);
        return;
      }
      if (k === "pageup" || k === "pagedown") {
        const dest = index + (k === "pageup" ? -1 : 1);
        run(() => {
          if (!pages[dest]) return;
          if (!e.shiftKey) go(dest);
          else {
            const next = pages.slice();
            next.splice(dest, 0, ...next.splice(index, 1));
            changePages(next, dest);
          }
        });
        return;
      }
      if (["+", "=", "-", "_"].includes(k)) {
        const more = k === "+" || k === "=";
        run(() => {
          if (e.shiftKey && selected?.img) {
            const factor = more ? 1.1 : 1 / 1.1;
            const next = {
              ...selected,
              w: selected.w * factor,
              h: selected.h * factor,
            };
            const b = bounds(next),
              owner = pages.find((p) => p.marks.includes(selected))!;
            if (b.w <= owner.w && b.h <= owner.h && Math.max(b.w, b.h) > 5)
              replace({
                ...next,
                x: next.x + Math.max(-b.x, Math.min(0, owner.w - b.w - b.x)),
                y: next.y + Math.max(-b.y, Math.min(0, owner.h - b.h - b.y)),
              });
          } else click(more ? "Zoom in" : "Zoom out");
        });
        return;
      }
      if (k === "delete" && e.shiftKey) {
        run(() => deletePage(index));
        return;
      }
      if (!selected) return;
      const owner = pages.find((p) => p.marks.includes(selected))!;
      if (k === "delete" || k === "backspace") run(() => removeMark(selected));
      if (k === "enter" && selected.tool === "Text" && !field.matches("button"))
        run(() => edit({ mark: selected, pageId: owner.id, dirty: false }));
      if (k.startsWith("arrow") && !selected.source)
        run(() => {
          const step = e.shiftKey ? 10 : 1;
          const dx = k === "arrowleft" ? -step : k === "arrowright" ? step : 0,
            dy = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
          const rad = (owner.r * Math.PI) / 180,
            b = bounds(selected);
          const x = Math.round(dx * Math.cos(rad) + dy * Math.sin(rad)),
            y = Math.round(dy * Math.cos(rad) - dx * Math.sin(rad));
          replace({
            ...selected,
            insertion: undefined,
            x: selected.x + Math.max(-b.x, Math.min(x, owner.w - b.w - b.x)),
            y: selected.y + Math.max(-b.y, Math.min(y, owner.h - b.h - b.y)),
          });
        });
    }

    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function choose(t: Tool) {
    select(undefined);
    if (t !== "Image") locate(undefined);
    if (t === "Image") picker.current?.click();
    else if (t === "Signature") pad(true);
    else configure(defaults(t));
  }
  async function loadImage(input: File | string, t: Tool) {
    pad(false);
    const before = revision.current;
    wait("Loading image...");
    try {
      const { asset, img } =
        typeof input === "string"
          ? { asset: undefined, img: new Image() }
          : await readImage(input);
      if (typeof input === "string") {
        img.src = input;
        await img.decode();
      }
      const page = pages.find((p) => p.id === anchor?.pageId);
      if (t === "Image" && anchor && page) {
        const m = placeImage(page, anchor.point, img, {
          ...defaults(t),
          asset,
          insertion: anchor.insertion,
          id: ++serial,
        });
        update(page, { marks: [...page.marks, m] });
        reset(m.id);
        locate(undefined);
      } else configure({ ...defaults(t), img, asset });
    } catch {
      fail("Unable to load image.");
    } finally {
      if (before === revision.current) wait("");
    }
  }
  function blank(p: Page): Page {
    return {
      id: -++serial,
      w: p.r % 180 ? p.h : p.w,
      h: p.r % 180 ? p.w : p.h,
      r: 0,
      marks: [],
    };
  }
  function changePages(next: Page[], target: number) {
    locate(undefined);
    reset();
    commit(next);
    focus(target);
    requestAnimationFrame(() => go(target));
  }
  function addBlank() {
    const p = pages[index];
    if (!p) return;
    const next = pages.slice();
    next.splice(index + 1, 0, blank(p));
    changePages(next, index + 1);
  }
  function deletePage(i: number) {
    const next = pages.filter((_, j) => j !== i);
    if (!next.length) next.push(blank(pages[i]));
    changePages(next, Math.min(next.length - 1, i < index ? index - 1 : index));
  }
  function go(i: number) {
    locate(undefined);
    const el = space.current?.children[i] as HTMLElement;
    if (el) {
      space.current!.scrollTop = el.offsetTop - 30;
      focus(i);
    }
  }
  const index = Math.min(current, pages.length - 1);
  useEffect(() => {
    document.querySelector(".chosen")?.scrollIntoView({ block: "nearest" });
  }, [index, side]);
  function fit() {
    scale(
      (space.current!.clientWidth - 56) /
        Math.max(...pages.map((p) => (p.r % 180 ? p.h : p.w))),
    );
  }
  function finish(save: boolean) {
    if (!editing) return;
    const { mark: m, pageId, dirty } = editing;
    const p = pages.find((p) => p.id === pageId);
    if (save && dirty && p) {
      if (p.marks.some((a) => a.id === m.id)) replace(m, !m.source && !m.text);
      else if (m.source || m.text) update(p, { marks: [...p.marks, m] });
    }
    locate(undefined);
    edit(undefined);
  }
  function modify(v: Partial<Mark>) {
    if (editing)
      edit({ ...editing, dirty: true, mark: { ...editing.mark, ...v } });
  }
  const props = selected || style;
  const showSettings =
    !selected?.asset &&
    !editing &&
    (!!selected || !["Select", "Pan"].includes(tool));
  const previousSettings = useRef(false);
  useLayoutEffect(() => {
    const el = space.current!;
    if (showSettings !== previousSettings.current) {
      el.scrollTop += showSettings ? 54 : -54;
      previousSettings.current = showSettings;
    }
  }, [showSettings]);
  return (
    <div
      onPointerDownCapture={(e) => {
        if (
          editing &&
          !(e.target as HTMLElement).closest(".inlineText,.inlineBar")
        )
          finish(true);
      }}
      className={"app " + (dark ? "dark" : "")}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          drag(true);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag(false);
        if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
      }}
    >
      <input
        hidden
        type="file"
        accept=".pdf,application/pdf"
        ref={file}
        onChange={(e) => {
          if (e.target.files?.[0]) open(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={picker}
        type="file"
        accept="image/jpeg,image/png"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) loadImage(f, "Image");
        }}
      />
      <header>
        <div className="brand">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <g stroke="currentColor" strokeWidth="3.6">
              <rect
                x="4"
                y="4"
                width="24"
                height="24"
                rx="7"
                transform="rotate(19 16 16)"
              />
              <path d="M10 16h12" transform="rotate(-39 16 16)" />
            </g>
          </svg>
          FOLIO
        </div>
        <i />
        <button
          className="filename"
          title="Rename document"
          onClick={() => {
            const n = prompt("Document name", name)?.trim();
            if (n) rename(n);
          }}
        >
          <span className="truncate">{name}</span>
          <Pencil size={14} />
        </button>
        <div className="grow" />
        <button title="Undo" disabled={!past.length} onClick={undo}>
          <Undo2 />
        </button>
        <button title="Redo" disabled={!future.length} onClick={redo}>
          <Redo2 />
        </button>
        <i />
        <button
          title="Keyboard shortcuts"
          aria-keyshortcuts="?"
          onClick={() => setGuide(true)}
        >
          <Keyboard />
        </button>
        <button title="Toggle theme" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button
          className="outlineBtn"
          title="Open PDF"
          onClick={() => file.current?.click()}
        >
          <FolderOpen />
          <span>Open PDF</span>
        </button>
        <button
          className="primary"
          title="Download PDF"
          disabled={!pages.length}
          onClick={async () => {
            const suggested = name.replace(/\.pdf$/i, "") + "-edited.pdf";
            const filename = window.prompt("Save PDF as", suggested);
            if (filename === null) return;
            wait("Exporting PDF...");
            try {
              await download(bytes.current, pages, filename.trim() || suggested);
            } catch {
              fail("Export failed. Check that the PDF is unencrypted.");
            } finally {
              wait("");
            }
          }}
        >
          <Download />
          <span>Download PDF</span>
        </button>
      </header>
      {editing ? (
        <nav className="inlineBar">
          <Properties
            m={editing.mark}
            change={modify}
            remove={() => removeMark(editing.mark)}
          />
          <button
            title="Insert image here"
            onClick={() => {
              const m = editing.mark;
              const input =
                document.querySelector<HTMLTextAreaElement>(".inlineText");
              const target = anchor
                ? { ...anchor }
                : { pageId: editing.pageId, point: { x: m.x, y: m.y } };
              if (input && !m.angle && m.text) {
                const offset = input.selectionStart;
                const c = document.createElement("canvas").getContext("2d")!;
                drawTextFont(c, m);
                const prefix = m.text.slice(0, offset).split("\n");
                const x =
                  m.x + c.measureText(prefix.at(-1)!).width * (m.stretch ?? 1);
                target.point = {
                  x,
                  y: m.y + (prefix.length - 1) * m.size * 1.2,
                };
                target.insertion = { key: m.source?.key ?? -m.id, offset };
              }

              finish(true);
              locate(target);
              picker.current?.click();
            }}
          >
            Insert image
          </button>
          <button onClick={() => finish(false)}>Cancel</button>
          <button className="primary" onClick={() => finish(true)}>
            Done
          </button>
        </nav>
      ) : (
        <Tools tool={tool} choose={choose} />
      )}
      <div className="flex flex-1 min-h-0 relative">
        {side ? (
          <aside>
            <div className="sidehead">
              <span>Pages</span> <small>{pages.length}</small>
              <button
                title="Add blank page"
                aria-label="Add blank page"
                onClick={addBlank}
                disabled={!pages.length}
              >
                <Plus />
              </button>
              <button
                title="Hide pages"
                className="ml-auto"
                onClick={() => panel(false)}
              >
                <PanelLeft />
              </button>
            </div>
            <div className="thumbs">
              {pages.map((p, i) => (
                <div
                  key={p.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", String(i))
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const s = e.dataTransfer.getData("text/plain");
                    if (!s || !pages[+s]) return;
                    const next = pages.slice();
                    next.splice(i, 0, ...next.splice(+s, 1));
                    commit(next);
                  }}
                  className={"thumb " + (index === i ? "chosen" : "")}
                  onClick={() => go(i)}
                >
                  <GripVertical size={15} />
                  <Sheet
                    page={p}
                    zoom={Math.min(
                      140 / (p.r % 180 ? p.h : p.w),
                      185 / (p.r % 180 ? p.w : p.h),
                    )}
                  />
                  <b>{i + 1}</b>
                  <div className="actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      title="Rotate left"
                      onClick={() => update(p, { r: (p.r + 270) % 360 })}
                    >
                      <RotateCcw />
                    </button>
                    <button
                      title="Rotate right"
                      onClick={() => update(p, { r: (p.r + 90) % 360 })}
                    >
                      <RotateCw />
                    </button>
                    <button
                      title="Delete page"

                      onClick={() => deletePage(i)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button className="keyLink" onClick={() => setGuide(true)}>
              <Keyboard />
              Shortcuts<kbd>?</kbd>
            </button>
          </aside>
        ) : (
          <button
            title="Show pages"
            className="absolute z-10 left-2 top-2 float"
            onClick={() => panel(true)}
          >
            <PanelLeft />
          </button>
        )}
        <div className="flex-1 relative min-w-0">
          {showSettings && !editing && !selected?.asset && (
            <div className="pop float settings">
              {style.img ? (
                <>
                  Click a page to place{" "}
                  <button onClick={() => reset()}>Cancel</button>
                </>
              ) : (
                <Properties
                  m={props}
                  change={(v) =>
                    selected
                      ? replace({ ...selected, ...v })
                      : configure({ ...style, ...v })
                  }
                  remove={selected ? () => removeMark(selected) : undefined}
                />
              )}
            </div>
          )}
          <main
            ref={space}
            tabIndex={0}
            aria-label="PDF workspace"
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Array.from(el.children).findIndex((node) => {
                const n = node as HTMLElement;
                return (
                  n.offsetTop + n.offsetHeight >
                  el.scrollTop + el.clientHeight * 0.35
                );
              });
              if (i >= 0) focus(i);
            }}
            onPointerDown={(e) => {
              const background =
                e.target === e.currentTarget ||
                e.target instanceof HTMLCanvasElement;
              const freeDrag =
                tool === "Select" &&
                background &&
                !e.defaultPrevented &&
                !(e.target as HTMLElement).hasPointerCapture(e.pointerId);
              if (
                e.pointerType !== "touch" &&
                (tool === "Pan" || freeDrag || e.button === 1)
              ) {
                if (e.button === 1) e.preventDefault();
                if (e.target === e.currentTarget) select(undefined);
                const a = e.currentTarget;
                a.setPointerCapture(e.pointerId);
                pan.current = [
                  e.clientX + a.scrollLeft,
                  e.clientY + a.scrollTop,
                ];
              } else if (e.target === e.currentTarget) select(undefined);
            }}
            onPointerMove={(e) => {
              if (
                e.pointerType !== "touch" &&
                e.currentTarget.hasPointerCapture(e.pointerId)
              )
                e.currentTarget.scrollTo(
                  pan.current[0] - e.clientX,
                  pan.current[1] - e.clientY,
                );
            }}
          >
            {pages.map((p, pageIndex) => (
              <Sheet
                pageIndex={pageIndex}
                key={generation.current + "-" + p.id}
                page={p}
                zoom={zoom}
                editor={{
                  tool,
                  selected: id,
                  location:
                    !editing &&
                    !selected &&
                    tool === "Select" &&
                    anchor?.pageId === p.id
                      ? anchor.point
                      : undefined,
                  locate: (point) => locate({ point, pageId: p.id }),
                  select: reset,
                  make: (point) => ({
                    ...style,
                    ...point,
                    id: ++serial,
                    points: ["Draw", "Highlight"].includes(tool)
                      ? [{ x: 0, y: 0 }]
                      : undefined,
                  }),
                  commit: (marks) => update(p, { marks }),
                  session:
                    editing?.pageId === p.id
                      ? {
                          mark: editing.mark,
                          tap: editing.tap,
                          change: (text) => modify({ text }),
                          finish,
                        }
                      : undefined,
                  edit: (m, tap) => {
                    if (m.source && !m.stretch) {
                      const c = document
                        .createElement("canvas")
                        .getContext("2d")!;
                      drawTextFont(c, m);
                      const width = c.measureText(m.source.text).width;
                      if (width) m = { ...m, stretch: m.source.width / width };
                    }
                    edit({ mark: m, pageId: p.id, tap, dirty: false });
                  },
                }}
              />
            ))}
          </main>
          {pages.length > 0 && (
            <div className="dock float">
              <button
                title="Previous page"
                disabled={!index}
                onClick={() => go(index - 1)}
              >
                <ChevronUp />
              </button>
              <strong>{index + 1}</strong> / {pages.length}
              <button
                title="Next page"
                disabled={index >= pages.length - 1}
                onClick={() => go(index + 1)}
              >
                <ChevronDown />
              </button>
              <i />
              <button
                title="Zoom out"
                onClick={() => scale(Math.max(0.1, zoom - 0.1))}
              >
                <Minus />
              </button>
              <strong>{Math.round(zoom * 100)}%</strong>
              <button
                title="Zoom in"
                onClick={() => scale(Math.min(5, zoom + 0.1))}
              >
                <Plus />
              </button>
              <i />
              <button title="Fit width" onClick={fit}>
                <MoveHorizontal />
              </button>
            </div>
          )}
        </div>
      </div>
      {guide && <ShortcutGuide close={() => setGuide(false)} />}
      {sign && (
        <SignaturePad
          cancel={() => pad(false)}
          done={(s) => loadImage(s, "Signature")}
        />
      )}
      {busy && (
        <div className="veil">
          <div className="float flex gap-3">
            <LoaderCircle className="animate-spin" />
            {busy}
          </div>
        </div>
      )}
      {error && (
        <div className="veil">
          <section>
            {error}
            <button onClick={() => fail("")}>Close</button>
          </section>
        </div>
      )}
      {drop && (
        <div className="veil" onDragLeave={() => drag(false)}>
          <section className="pointer-events-none">Drop PDF to open</section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
