import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const gzipAsync = promisify(gzip);

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...await walk(path));
    else if (entry.isFile()) paths.push(path);
  }
  return paths;
}

function rewriteReferences(value, filePath, compressedFiles, root) {
  let changed = false;
  const rewrite = (candidate) => {
    if (typeof candidate !== "string" || !candidate.endsWith(".json")) return candidate;
    let localPath;
    if (candidate.startsWith("/st-louis/")) {
      localPath = candidate.slice("/st-louis/".length).split("/").join(sep);
    } else if (!/^[a-z][a-z\d+.-]*:/i.test(candidate) && !candidate.startsWith("/")) {
      localPath = resolve(dirname(filePath), candidate);
      localPath = relative(root, localPath);
    } else {
      return candidate;
    }
    const normalized = localPath.split(sep).join("/");
    if (!compressedFiles.has(normalized)) return candidate;
    changed = true;
    return `${candidate}.gz`;
  };
  const visit = (item) => {
    if (typeof item === "string") return rewrite(item);
    if (Array.isArray(item)) return item.map(visit);
    if (item && typeof item === "object") {
      for (const key of Object.keys(item)) item[key] = visit(item[key]);
    }
    return item;
  };
  return { value: visit(value), changed };
}

/**
 * Store St. Louis JSON map tiles as gzip files in the built site. The checked-in
 * source files remain ordinary JSON, and their manifest byte counts and hashes
 * continue to describe the decoded source payloads.
 */
export async function compressCityTiles({ distRoot = resolve("dist/st-louis") } = {}) {
  const root = resolve(distRoot);
  const allFiles = await walk(root);
  const tileFiles = allFiles.filter((path) => path.endsWith(".json") && relative(root, path).split(sep).includes("tiles"));
  const compressed = new Set(tileFiles.map((path) => relative(root, path).split(sep).join("/")));
  let sourceBytes = 0;
  let storedBytes = 0;

  for (const path of tileFiles) {
    const source = await readFile(path);
    const target = `${path}.gz`;
    const encoded = await gzipAsync(source, { level: 6, mtime: 0 });
    await writeFile(target, encoded);
    await unlink(path);
    sourceBytes += source.byteLength;
    storedBytes += encoded.byteLength;
  }

  let rewrittenManifests = 0;
  for (const path of allFiles) {
    if (!path.endsWith(".json") || compressed.has(relative(root, path).split(sep).join("/"))) continue;
    const source = await readFile(path, "utf8");
    let data;
    try { data = JSON.parse(source); } catch { continue; }
    const result = rewriteReferences(data, path, compressed, root);
    if (!result.changed) continue;
    await writeFile(path, `${JSON.stringify(result.value)}\n`);
    rewrittenManifests++;
  }

  const summary = { tiles: tileFiles.length, sourceBytes, storedBytes, savedBytes: sourceBytes - storedBytes, rewrittenManifests };
  process.stdout.write(`Compressed St. Louis map tiles: ${JSON.stringify(summary)}\n`);
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await compressCityTiles();
}
