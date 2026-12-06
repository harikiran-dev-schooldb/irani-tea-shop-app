import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// Next.js already installs sharp as its image-processing dependency.
const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("next/package.json"));
const sharp = nextRequire("sharp");
const dir = fileURLToPath(new URL("../public/icons/", import.meta.url));
const source = join(dir, "irani-premium.webp");
const sizeList = [192, 512, 180, 32];
for (const size of sizeList) {
  const target = join(dir, `irani-premium-${size}.png`);
  await sharp(source).resize(size, size, { kernel: "lanczos3" }).png().toFile(target);
}
for (const size of sizeList) {
  const name = `irani-premium-${size}.png`;
  const { width, height, format } = await sharp(join(dir,name)).metadata();
  if (width !== size || height !== size || format !== "png") throw new Error("Invalid PWA icon: "+name);
}
console.log("Premium Irani Tea PWA icons generated and validated.");
