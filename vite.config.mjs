import tailwind from "@tailwindcss/vite";
import { cpSync } from "node:fs";
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  cpSync("node_modules/pdfjs-dist/" + dir, "public/pdfjs/" + dir, {
    recursive: true,
  });
}
export default { plugins: [tailwind()] };
