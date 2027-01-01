import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    viewport: { width: 1360, height: 900 },
    hasTouch: true,
    deviceScaleFactor: 0.75,
  });
  p.on("dialog", dialog => dialog.accept("Renamed report"));
  p.setDefaultTimeout(6000);
  p.on("pageerror", console.error);
  await p.route("http://localhost:4173/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      path: "dist" + (path === "/" ? "/index.html" : path),
    });
  });
  await p.goto("http://localhost:4173");
  await p.waitForSelector("main .sheet");
  await p.waitForTimeout(650);
  await p.screenshot({ path: "preview.png" });
  const click = (t) => p.getByTitle(t, { exact: true }).click();
  await p.mouse.move(650, 410);
  await p.mouse.wheel(0, 450);
  await p.waitForFunction(() => document.querySelector("main").scrollTop > 300);
  await p.keyboard.press("Home");
  await p.mouse.move(720, 600);
  await p.mouse.down();
  await p.mouse.move(720, 420, { steps: 8 });
  await p.mouse.up();
  await p.waitForFunction(() => document.querySelector("main").scrollTop > 100);
  await p.keyboard.press("Home");
  await p.keyboard.press("b");
  await p.waitForTimeout(250);
  await p.screenshot({ path: "light-preview.png" });
  await p.keyboard.press("b");
  await p.keyboard.press("Shift+?");
  const guide = p.getByRole("dialog", { name: "Keyboard shortcuts" });
  await guide.waitFor();
  await p.waitForTimeout(250);
  await p.screenshot({ path: "shortcuts-preview.png" });
  await guide.locator("input").fill("rotate");
  assert.equal(await guide.locator("article div").count(), 2);
  await p.keyboard.press("Escape");
  await guide.waitFor({ state: "hidden" });
  await p.keyboard.press("p");
  assert.equal(await p.locator("aside").count(), 0);
  await p.keyboard.press("p");
  for (const [key, tool] of Object.entries({
    d: "Draw",
    m: "Highlight",
    h: "Pan",
    l: "Rectangle",
    c: "Rectangle",
    r: "Rectangle",
  })) {
    await p.keyboard.press(key);
    assert.equal(await p.locator("nav .active").getAttribute("title"), tool);
  }
  await p.keyboard.press("s");
  await p.getByTitle("Use signature").waitFor();
  await p.keyboard.press("Escape");
  await p.keyboard.press("t");
  await p.locator('button.active[title="Text"]').waitFor();
  await p.keyboard.press("v");
  await p.keyboard.press("n");
  assert.equal(await p.locator(".thumb").count(), 6);
  await p.keyboard.press("Control+z");
  assert.equal(await p.locator(".thumb").count(), 5);
  await p.keyboard.press("Home");
  await click("Text");
  await p.mouse.click(585, 480);
  await p.keyboard.type("test");
  await p.keyboard.press("Control+b");
  assert.equal(await p.locator("button.active[title=Bold]").count(), 1);
  await p.keyboard.press("Control+b");
  await p.fill("textarea", "Hello");
  await p.keyboard.press("Enter");
  await click("Draw");
  await p.mouse.move(540, 450);
  await p.mouse.down();
  await p.mouse.move(740, 520, { steps: 12 });
  await p.mouse.up();
  await click("Undo");
  await click("Redo");
  await p.locator(".thumb").first().hover();
  await p.getByTitle("Rotate right").first().click();
  const event = p.waitForEvent("download");
  await p.keyboard.press("Control+s");
  assert.equal((await event).suggestedFilename(), "Renamed report.pdf");
  const path = await (await event).path();
  const buffer = await readFile(path);
  const doc = await PDFDocument.load(buffer);
  assert.equal(doc.getPageCount(), 5);
  assert.equal(doc.getPage(0).getRotation().angle, 90);
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "edited.pdf", mimeType: "application/pdf", buffer });
  await p.getByText("edited.pdf", { exact: true }).waitFor();
  const thumbs = p.locator(".thumb");
  await thumbs.nth(1).dragTo(thumbs.nth(2));
  assert.equal(
    await p.locator("main .sheet").nth(1).getAttribute("data-page"),
    "2",
  );
  await thumbs.nth(0).hover();
  await p.getByTitle("Delete page").first().click();
  assert.equal(await thumbs.count(), 4);
  const fixture = await PDFDocument.create();
  fixture
    .addPage([600, 600])
    .drawText("Original sentence", { x: 60, y: 450, size: 24 });
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "touch.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await fixture.save()),
    });
  await p.getByText("touch.pdf", { exact: true }).waitFor();
  const canvas = p.locator('main canvas[data-runs="1"]');
  const tap = async (value) => {
    await canvas.tap({ position: { x: 100, y: 140 } });
    await p.locator("main .sheet textarea:focus").waitFor();
    assert.equal(await p.locator(".veil").count(), 0);
    const caret = await p
      .locator("textarea")
      .evaluate((el) => el.selectionStart);
    assert.ok(
      value ? caret > 0 && caret < 8 : caret === 0,
      "caret at tap: " + caret,
    );
    assert.equal(await p.inputValue("textarea"), value);
  };
  await tap("Original sentence");
  await click("Delete element");
  await tap("");
  await p.keyboard.press("Escape");
  await click("Undo");
  await tap("Original sentence");
  await p.keyboard.type("X");
  assert.match(await p.inputValue("textarea"), /^Ori.*X.*sentence$/);
  await p.getByLabel("Font family").selectOption("Times New Roman");
  assert.match(
    await p.locator("textarea").evaluate((el) => el.style.fontFamily),
    /Times New Roman/,
  );
  await p.fill("textarea", "Edited sentence");
  await p.keyboard.press("Enter");
  await tap("Edited sentence");
  await p.getByText("Cancel", { exact: true }).click();
  await click("Undo");
  await tap("Original sentence");
  await p.getByText("Cancel", { exact: true }).click();
  await click("Redo");
  await canvas.tap({ position: { x: 120, y: 240 } });
  await p.locator(".insertPoint").waitFor();
  const chooser = p.waitForEvent("filechooser");
  await click("Image");
  assert.equal(await p.locator('[role="dialog"]').count(), 0);
  const bluePng = Buffer.from(
    await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 300;
      c.height = 200;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "blue";
      ctx.fillRect(0, 0, 300, 200);
      return c.toDataURL().split(",")[1];
    }),
    "base64",
  );
  await (
    await chooser
  ).setFiles({ name: "blue.png", mimeType: "image/png", buffer: bluePng });
  await p.getByTitle("Delete image").waitFor();
  await p.keyboard.press("Delete");
  await p.getByTitle("Delete image").waitFor({ state: "hidden" });
  await click("Undo");
  const saved = p.waitForEvent("download");
  await click("Download PDF");
  const edited = await PDFDocument.load(
    await readFile(await (await saved).path()),
  );
  assert.equal(edited.getPageCount(), 1);
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "with-image.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await edited.save()),
    });
  await p.getByText("with-image.pdf", { exact: true }).waitFor();
  await p.waitForFunction(
    () => {
      const canvas = document.querySelector("main canvas");
      if (!canvas?.width) return false;
      const scale = canvas.width / 600;
      const pixels = canvas
        .getContext("2d")
        .getImageData(120 * scale, 240 * scale, 180 * scale, 119 * scale).data;
      return pixels.some((v, i) => i % 4 === 0 && pixels[i + 2] - v > 100);
    },
    undefined,
    { timeout: 6000 },
  );
  await click("Add blank page");
  await p.locator("main .sheet").nth(1).waitFor();
  assert.equal(await thumbs.count(), 2);
  const blank = p.locator("main .sheet").nth(1);
  await click("Text");
  await blank
    .locator("canvas")
    .last()
    .tap({ position: { x: 80, y: 120 } });
  await p.fill("textarea", "Blank page edit");
  await p.keyboard.press("Enter");
  const two = p.waitForEvent("download");
  await click("Download PDF");
  const combined = await PDFDocument.load(
    await readFile(await (await two).path()),
  );
  assert.equal(combined.getPageCount(), 2);
  assert.equal(combined.getPage(1).getWidth(), 600);
  await p.getByTitle("Delete page").nth(1).click();
  assert.equal(await thumbs.count(), 1);
  await click("Delete page");
  await p.locator('main canvas[data-runs="0"]').waitFor();
  await click("Undo");
  await p.locator('main canvas[data-runs="1"]').waitFor();
  await click("Undo");
  assert.equal(await thumbs.count(), 2);
  const sample = await PDFDocument.create();
  const sheet = sample.addPage([600, 600]);
  const sentences = [
    "A bright morning brought the whole team together for a walk",
    "along the river, where we could see the old bridge and the hills",
    "in the distance. We stopped at a cafe and studied the map before",
    "continuing our journey through the woods. The winding path",
    "led past a series of small gardens and a busy market square.",
    "Everyone agreed to return another day.",
  ];
  sentences.forEach((text, i) =>
    sheet.drawText(text, { x: 35, y: 510 - i * 23, size: 17 }),
  );
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "paragraph.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await sample.save()),
    });
  await p.getByText("paragraph.pdf", { exact: true }).waitFor();
  const layer = p.locator('main canvas[data-runs="6"]');
  await layer.tap({ position: { x: 205, y: 84 } });
  await p.locator("textarea").evaluate((el) => el.setSelectionRange(17, 17));
  const choose = p.waitForEvent("filechooser");
  await click("Insert image here");
  await (await choose).setFiles("preview.png");
  await p.waitForFunction(
    () =>
      Number(
        document.querySelector("main canvas[data-runs]")?.dataset.wrapped,
      ) > 5,
  );
  await p.keyboard.press("Escape");
  await p
    .locator("main .sheet")
    .first()
    .screenshot({ path: "wrap-preview.png" });
  const row = await layer.evaluate((c) => {
    const s = c.width / 600;

    const black = (x, y, w, h) => {
      const data = c
        .getContext("2d")
        .getImageData(x * s, y * s, w * s, h * s).data;
      return data.some((v, i) => i % 4 === 0 && v < 80 && data[i + 3] > 120);
    };
    return [
      black(35, 83, 105, 85),
      black(35, 175, 110, 24),
      black(379, 175, 196, 24),
    ];
  });
  assert.deepEqual(row, [false, true, true]);
  const rect = await layer.boundingBox();
  await p.mouse.move(rect.x + 240, rect.y + 93);
  await p.mouse.down();
  await p.mouse.move(rect.x + 240, rect.y + 345, { steps: 8 });
  await p.mouse.up();
  await p.waitForFunction(
    () =>
      document.querySelector("main canvas[data-runs]")?.dataset.wrapped === "0",
  );
  await click("Undo");
  await p.waitForFunction(
    () =>
      Number(
        document.querySelector("main canvas[data-runs]")?.dataset.wrapped,
      ) > 5,
  );
  await p.locator("main .imageOverlay").tap();
  await click("Delete image");
  await p.waitForFunction(
    () =>
      document.querySelector("main canvas[data-runs]")?.dataset.wrapped === "0",
  );
  await click("Undo");
  const exported = p.waitForEvent("download");
  await click("Download PDF");
  const output = await readFile(await (await exported).path());
  await p.locator("input[type=file]").first().setInputFiles({
    name: "wrapped.pdf",
    mimeType: "application/pdf",
    buffer: output,
  });
  await p.getByText("wrapped.pdf", { exact: true }).waitFor();
  await layer.waitFor();
  await p.waitForFunction(
    () => {
      const c = document.querySelector("main canvas");
      if (!c?.width) return false;
      const s = c.width / 600;
      return c
        .getContext("2d")
        .getImageData(35 * s, 220 * s, 480 * s, 55 * s)
        .data.some((v, i) => i % 4 === 0 && v < 110);
    },
    undefined,
    { timeout: 5000 },
  );
  const exportRow = await p
    .locator("main canvas")
    .first()
    .evaluate((c) => {
      const s = c.width / 600;
      function ink(x, y, w, h) {
        const data = c
          .getContext("2d")
          .getImageData(x * s, y * s, w * s, h * s).data;
        return data.some((v, i) => i % 4 === 0 && v < 80);
      }
      return [
        ink(35, 83, 105, 85),
        ink(35, 175, 110, 24),
        ink(379, 175, 196, 24),
      ];
    });
  assert.deepEqual(exportRow, row);
  // JPEG on a rotated, cropped page. Resize at 120% and compare the
  // HTML overlay with the red pixel bounds in the reopened PDF.
  const cropDoc = await PDFDocument.create();
  cropDoc.addPage([640, 520]).setCropBox(30, 35, 560, 420);
  const upload = async (name, buffer) => {
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles({ name, mimeType: "application/pdf", buffer });
    await p.getByText(name, { exact: true }).waitFor();
  };
  await upload("crop.pdf", Buffer.from(await cropDoc.save()));
  await click("Rotate right");
  await click("Zoom in");
  await click("Zoom in");
  const jpeg = Buffer.from(
    await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 80;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(0, 0, 160, 80);
      return c.toDataURL("image/jpeg").split(",")[1];
    }),
    "base64",
  );
  const selectFile = p.waitForEvent("filechooser");
  await click("Image");
  await (
    await selectFile
  ).setFiles({ name: "red.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await p
    .getByText("Click a page to place", { exact: false })
    .first()
    .waitFor();
  await p
    .locator("main .sheet canvas")
    .last()
    .tap({ position: { x: 108, y: 164 } });
  const overlay = p.locator("main .imageOverlay");
  await overlay.waitFor();
  assert.equal(await overlay.locator(".resizeCorner").count(), 4);
  const handle = await overlay.locator("[data-corner=se]").boundingBox();
  await p.mouse.move(handle.x + 6, handle.y + 6);
  await p.mouse.down();
  await p.mouse.move(handle.x + 54, handle.y + 30, { steps: 4 });
  await p.mouse.up();
  const box = await overlay.boundingBox(),
    surface = await p.locator("main .sheet").boundingBox();
  assert.ok(box.width > 190 && Math.abs(box.width / box.height - 2) < 0.01);
  const expected = [
    box.x - surface.x,
    box.y - surface.y,
    box.width,
    box.height,
  ].map((v) => v / 1.2);
  const jpgResult = p.waitForEvent("download");
  await click("Download PDF");
  const jpgBytes = await readFile(await (await jpgResult).path());
  assert.ok(jpgBytes.includes(jpeg), "original JPEG stream embedded");
  await upload("jpg-result.pdf", jpgBytes);
  await p.waitForFunction(
    () => {
      const c = document.querySelector("main canvas");
      return (
        c.width &&
        c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height)
          .data.some((v, i) => i % 4 === 0 && v > 220 && c.width > 0)
      );
    },
    undefined,
    { timeout: 4000 },
  );
  await p.locator("main .sheet span").first().waitFor({ state: "hidden" });
  const actual = await p
    .locator("main canvas")
    .first()
    .evaluate((c) => {
      const { width: w, height: h } = c,
        d = c.getContext("2d").getImageData(0, 0, w, h).data;
      let x = w,
        y = h,
        X = 0,
        Y = 0;
      for (let k = 0; k < d.length; k += 4)
        if (d[k] > 200 && d[k + 1] < 60) {
          const a = (k / 4) % w,
            b = Math.floor(k / 4 / w);
          x = Math.min(x, a);
          y = Math.min(y, b);
          X = Math.max(X, a);
          Y = Math.max(Y, b);
        }
      return [
        ((h - Y - 1) * 420) / h,
        (x * 560) / w,
        ((Y - y + 1) * 420) / h,
        ((X - x + 1) * 560) / w,
      ];
    });
  actual.forEach((v, i) =>
    assert.ok(
      Math.abs(v - expected[i]) < 1.5,
      JSON.stringify({ actual, expected }),
    ),
  );
  // EXIF 6 rotates a landscape JPEG clockwise for portrait display.
  const exif = Buffer.from(
    "ffe1002245786966000049492a0008000000010012010300010000000600000000000000",
    "hex",
  );
  const photo = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
  await upload("photo-base.pdf", Buffer.from(await cropDoc.save()));
  await p
    .locator("main .sheet canvas")
    .last()
    .tap({ position: { x: 50, y: 55 } });
  const photoChooser = p.waitForEvent("filechooser");
  await click("Image");
  await (
    await photoChooser
  ).setFiles({ name: "phone.jpg", mimeType: "image/jpeg", buffer: photo });
  await overlay.waitFor();
  const portrait = await overlay.boundingBox();
  assert.ok(Math.abs(portrait.height / portrait.width - 2) < 0.01);
  const photoResult = p.waitForEvent("download");
  await click("Download PDF");
  await upload(
    "photo-check.pdf",
    await readFile(await (await photoResult).path()),
  );
  await p.waitForFunction(
    () => {
      const c = document.querySelector("main canvas");
      if (!c?.width) return false;
      const ctx = c.getContext("2d"),
        s = c.width / 560;
      const red = (x, y) => {
        const [r, g] = ctx.getImageData(x * s, y * s, 1, 1).data;
        return r > 220 && g < 60;
      };
      return red(55, 60) && red(205, 380) && !red(230, 100);
    },
    undefined,
    { timeout: 5000 },
  );
  for (const existing of [false, true]) {
    const dense = await PDFDocument.create();
    const front = dense.addPage([400, 320]);
    for (let i = 0; i < 14; i++)
      front.drawText(
        "Section " + (i + 1) + " contains text that stays at 16pt",
        { x: 24, y: 285 - 20 * i, size: 16 },
      );
    if (existing)
      dense
        .addPage([400, 320])
        .drawText("Original second page", { x: 24, y: 285, size: 16 });
    await upload(
      existing ? "two-pages.pdf" : "one-page.pdf",
      Buffer.from(await dense.save()),
    );
    const first = p.locator('main canvas[data-runs="14"]');
    await first.tap({ position: { x: 90, y: 49 } });
    const chosen = p.waitForEvent("filechooser");
    await click("Insert image here");
    await (await chosen).setFiles("preview.png");
    await p.waitForFunction(
      () =>
        document.querySelectorAll("main .sheet").length === 2 &&
        Number(
          document.querySelectorAll("main canvas[data-runs]")[1].dataset
            .wrapped,
        ) > 0,
    );
    const continued = p.locator("main canvas[data-runs]").nth(1);
    const fontHeight = await continued.evaluate((c) => {
      const s = c.width / 400,
        ctx = c.getContext("2d");
      const data = ctx.getImageData(0, 0, c.width, Math.ceil(52 * s)).data;
      const rows = [];
      for (let y = 0; y < Math.floor(s * 52); y++) {
        let ink = false;
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          if (data[i] < 80 && data[i + 3] > 80) {
            ink = true;
            break;
          }
        }
        if (ink) rows.push(y);
        else if (rows.length) break;
      }
      return rows.length / s;
    });
    assert.ok(fontHeight >= 10, "continued text height " + fontHeight);
    const savedFlow = p.waitForEvent("download");
    await click("Download PDF");
    const outDoc = await PDFDocument.load(
      await readFile(await (await savedFlow).path()),
    );
    assert.equal(outDoc.getPageCount(), 2);
    assert.ok(outDoc.getPage(1).node.Contents());
    await click("Undo");
    assert.equal(await thumbs.count(), existing ? 2 : 1);
    if (existing) {
      await upload("pagination.pdf", Buffer.from(await outDoc.save()));
      await p.waitForFunction(
        () =>
          document.querySelectorAll("main .sheet").length === 2 &&
          !document.querySelector("main .sheet span"),
      );
      const box = await p.locator("main .sheet").first().boundingBox();
      await p.screenshot({
        path: "pagination-preview.png",
        clip: { x: box.x, y: box.y, width: 400, height: 668 },
      });
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p.waitForSelector("main .sheet");
  await p.waitForTimeout(700);
  await p.screenshot({ path: "mobile-preview.png" });
  assert.ok(
    await p.locator("nav").evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  // A swipe that starts on PDF text should scroll instead of editing it.
  const session = await p.context().newCDPSession(p);
  const mobileSheet = await p.locator("main .sheet").first().boundingBox();
  const x = mobileSheet.x + mobileSheet.width * 0.2,
    y = mobileSheet.y + mobileSheet.height * 0.54;
  const touch = (type, dy) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y: y - dy }],
    });
  await touch("touchStart", 0);
  for (let d = 10; d <= 130; d += 10) await touch("touchMove", d);
  await touch("touchEnd", 130);
  await p.waitForFunction(() => document.querySelector("main").scrollTop > 70);
  assert.equal(await p.locator("textarea").count(), 0);
  console.log("Passed");
} finally {
  await browser.close();
}
