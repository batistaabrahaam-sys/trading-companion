// Renders the app icons from scripts/logo.png (1024 px, white background) using the preinstalled Playwright Chromium.
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const src = `data:image/png;base64,${fs.readFileSync(new URL("./logo.png", import.meta.url)).toString("base64")}`;
const browser = await chromium.launch();
// zoom: how much of the white margin is cut off; the maskable one keeps the head inside the safe circle
for (const [name, size, zoom] of [["icon-192.png", 192, 1.16], ["icon-512.png", 512, 1.16], ["maskable-512.png", 512, 0.8], ["apple-touch-icon.png", 180, 1.08]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:#fff;overflow:hidden"><img src="${src}" style="position:absolute;width:${size * zoom}px;left:${(size * (1 - zoom)) / 2}px;top:${(size * (1 - zoom)) / 2}px">`);
  await page.locator("img").evaluate((i) => i.decode());
  await page.screenshot({ path: `public/icons/${name}` });
  await page.close();
}
await browser.close();
console.log("icons ok");
