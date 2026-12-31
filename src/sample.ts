import { glassFrame } from "./glass";
import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
export async function sample() {
  const doc = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1200;
  const c = canvas.getContext("2d")!;
  c.scale(2, 2);
  const ink = "#111222",
    blue = "#6651be";
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const labels: ((p: PDFPage) => void)[] = [];
  function label(
    t: string,
    x: number,
    y: number,
    size: number,
    weight = 500,
    color = ink,
  ) {
    const hex = color === "white" ? "#ffffff" : color;
    const value = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
    labels.push((p) =>
      p.drawText(t, {
        x,
        y: 600 - y,
        size: size * 0.91,
        font: weight >= 600 ? bold : regular,
        color: rgb(value(1), value(3), value(5)),
      }),
    );
  }
  function logo(x: number, y: number, r: number, color = ink) {
    c.save();
    c.translate(x, y);
    c.fillStyle = color;
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.fillRect(-r * 0.13, -r, r * 0.26, r);
    }
    c.restore();
  }
  const frame = glassFrame();
  function ring(x: number, y: number, side: number, angle: number) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.transform(1, 0, 0.035, 0.935, 0, 0);
    c.drawImage(frame, -side / 2, -side / 2, side, side);
    c.restore();
  }
  for (let i = 0; i < 5; i++) {
    c.fillStyle = ["#020203", "#f5f4f2", "#080809", "#fff", "#e3dff1"][i];
    c.fillRect(0, 0, 800, 600);
    const color = i === 0 || i === 2 ? "white" : ink;
    logo(62, 57, 16, color);
    label("FORMA", 87, 65, 24, 700, color);
    if (!i) {
      ring(580, 243, 345, 0.35);
      const shade = c.createRadialGradient(467, 330, 0, 467, 330, 145);
      shade.addColorStop(0, "#020203a6");
      shade.addColorStop(1, "#02020300");
      c.fillStyle = shade;
      c.fillRect(310, 180, 315, 310);
      ring(717, 451, 76, -0.36);
      label("Visual Identity", 615, 61, 15, 500, color);
      label("2026", 717, 61, 15, 500, color);
      label("BRAND", 42, 262, 101, 500, color);
      label("GUIDELINES", 42, 351, 101, 500, color);
      label(
        "Design principles and visual standards",
        48,
        408,
        19,
        500,
        "#cac9ce",
      );
      c.strokeStyle = "#545457";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(48, 509);
      c.lineTo(752, 509);
      c.stroke();
      label("Version 1.0", 48, 552, 15, 500, color);
      label("Forma Studio", 360, 552, 15, 500, color);
      label("01   /   05", 695, 552, 15, 500, color);
    } else {
      label(
        ["", "Contents", "Our mark", "Color palette", "Typography"][i],
        45,
        178,
        62,
        600,
        color,
      );
      if (i === 1)
        ["Our mark", "Color palette", "Typography"].forEach((v, j) => {
          const y = 279 + j * 94;
          c.fillStyle = "#ddd";
          c.fillRect(48, y - 46, 704, 1);
          label(v, 48, y, 27);
          label("0" + (j + 3), 705, y, 24, 500, blue);
        });
      if (i === 2) {
        ring(615, 135, 147, -0.5);
        ring(135, 461, 84, 0.35);
        logo(290, 350, 73, "white");
        label("Forma", 390, 385, 103, 700, "white");
      }
      if (i === 3)
        ["#121214", "#e3dff1", "#978ed5", "#edbba3"].forEach((v, j) => {
          c.fillStyle = v;
          c.fillRect(48 + j * 178, 236, 170, 227);
          label(v, 48 + j * 178, 492, 18);
        });
      if (i === 4) {
        label("Aa Bb Cc", 44, 378, 140, 700, blue);
        label("Helvetica  /  Bold", 48, 470, 27);
      }
      label("Forma    /    Brand Guidelines", 48, 558, 15, 500, color);
      label("0" + (i + 1), 733, 558, 15, 500, color);
    }
    const img = await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.96));
    const page = doc.addPage([800, 600]);
    page.drawImage(img, { width: 800, height: 600 });
    labels.splice(0).forEach((f) => f(page));
  }
  return doc.save();
}
