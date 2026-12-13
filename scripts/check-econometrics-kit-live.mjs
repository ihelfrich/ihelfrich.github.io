// Check the public destination after Pages deploys. A matching release JSON
// alone is insufficient: Pages can briefly serve empty 200 responses for
// directory routes and assets while its edge caches settle.
//
//   node scripts/check-econometrics-kit-live.mjs [--tries 40] [--wait 30] [--stable 3] [--observe 300]
import fs from "node:fs/promises";
import { expectedKitRelease, verifyKitSite } from "./lib/econometrics-kit-live-check.mjs";

const argument = (name, fallback) => {
  const at = process.argv.indexOf(name);
  const value = at < 0 ? fallback : Number(process.argv[at + 1]);
  if (!Number.isInteger(value) || value < 0)
    throw new Error(`${name} must be a nonnegative integer`);
  return value;
};

try {
  const pin = JSON.parse(
    await fs.readFile(new URL("../config/econometrics-kit.json", import.meta.url)),
  );
  const tries = argument("--tries", 40);
  const wait = argument("--wait", 30);
  const stable = argument("--stable", 3);
  const observe = argument("--observe", 300);
  if (!tries || !stable || stable > tries)
    throw new Error("--tries and --stable must be positive, with stable no greater than tries");
  if ((tries - 1) * wait < observe)
    throw new Error("The retry window must cover the observation period.");
  const expected = await expectedKitRelease(pin);
  await verifyKitSite({
    pin,
    expected,
    tries,
    wait,
    stable,
    minimumObservationMs: observe * 1000,
    report: (message) => console.log(message),
  });
  console.log("The live site serves the pinned Econometrics Kit pages and assets.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
