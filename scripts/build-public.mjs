import { cp, mkdir, rm, stat } from "node:fs/promises";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = fileURLToPath(new URL("../app/", import.meta.url));
const target = fileURLToPath(new URL("../dist/public/", import.meta.url));
const excludedPrefix = "assets/open-data";

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, {
  recursive: true,
  filter(path) {
    const pathFromApp = relative(source, path).replaceAll("\\", "/");
    return pathFromApp !== excludedPrefix && !pathFromApp.startsWith(`${excludedPrefix}/`);
  }
});

try {
  await stat(`${target}/${excludedPrefix}`);
  throw new Error("Public build unexpectedly contains local open-data assets.");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

console.log(`Public build ready: ${relative(root, target)}`);
