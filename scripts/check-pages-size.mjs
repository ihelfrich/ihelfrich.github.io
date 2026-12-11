import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve("dist");
const limitBytes = 1_000_000_000;

async function bytesIn(directory) {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) total += await bytesIn(path);
    else if (entry.isFile()) total += (await stat(path)).size;
  }
  return total;
}

const bytes = await bytesIn(root);
console.log(`GitHub Pages site tree: ${(bytes / 1_000_000).toFixed(1)} MB / 1,000 MB.`);
if (bytes >= limitBytes) throw new Error("Built site reaches GitHub Pages' 1 GB published-site limit.");
