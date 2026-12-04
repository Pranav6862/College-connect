import { readFile, writeFile, readdir } from "node:fs/promises";
import { chromium } from "playwright";
const icon = await readFile("mobile/assets/icon.svg", "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  async function png(svg, size, path) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>*{margin:0}svg{width:100vw;height:100vh;display:block}</style>${svg}`,
    );
    await page.screenshot({ path, omitBackground: true });
  }
  for (const [density, size, foreground] of [
    ["mdpi", 48, 108],
    ["hdpi", 72, 162],
    ["xhdpi", 96, 216],
    ["xxhdpi", 144, 324],
    ["xxxhdpi", 192, 432],
  ]) {
    for (const file of ["ic_launcher.png", "ic_launcher_round.png"])
      await png(
        icon,
        size,
        `android/app/src/main/res/mipmap-${density}/${file}`,
      );
    const transparent = icon
      .replace('<rect width="100" height="100" fill="#193e30"/>', "")
      .replace("<g fill=", '<g transform="translate(18 18) scale(.64)" fill=');
    await png(
      transparent,
      foreground,
      `android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`,
    );
  }
  await png(
    icon,
    1024,
    "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
  );
  const splash = icon
    .replace('fill="#193e30"', 'fill="#f5f7ef"')
    .replace('stroke="#edf4df"', 'stroke="#276549"')
    .replace("<g fill=", '<g transform="translate(35 35) scale(.3)" fill=');
  await writeFile("mobile/assets/splash.svg", splash);
  for (const file of [
    "splash-2732x2732.png",
    "splash-2732x2732-1.png",
    "splash-2732x2732-2.png",
  ])
    await png(
      splash,
      2732,
      `ios/App/App/Assets.xcassets/Splash.imageset/${file}`,
    );
  const resource = "android/app/src/main/res";
  for (const file of await readdir(resource, { recursive: true })) {
    if (!file.endsWith("/splash.png")) continue;
    const path = resource + "/" + file;
    const original = await readFile(path);
    const width = original.readUInt32BE(16),
      height = original.readUInt32BE(20);
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<style>*{margin:0}body{background:#f5f7ef}svg{display:block;width:100vw;height:100vh}</style>${splash}`,
    );
    await page.screenshot({ path });
  }
} finally {
  await browser.close();
}
console.log(
  "Generated College Connect icons and iOS launch artwork; visual device verification still required.",
);
