import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { labs } from "../../src/lib/flubber-labs/index.mjs";
import { doFile } from "../../src/lib/flubber-labs/stata.mjs";
import { makeRng } from "../../src/lib/flubber-labs/core.mjs";

test("the packaged Econometrics Kit worker executes each room at default and extreme settings", async () => {
  const worker = readFileSync(
    "public/learn/econometrics-kit/assets/js/console-worker.js",
    "utf8",
  );
  let finish;
  const self = {
    postMessage(message) {
      if (message.id) finish(message);
    },
  };
  vm.runInNewContext(worker, {
    self,
    TextEncoder,
    TextDecoder,
    structuredClone,
    Blob,
    crypto,
    console,
  });
  const errors = [];
  for (const lab of labs)
    for (const setting of ["start", "min", "max"]) {
      const v = lab.knobs.map((k) => k[setting]),
        result = lab.run(v, makeRng(41709));
      const source = doFile(lab, v, 41709, result);
      assert.doesNotMatch(
        source
          .split("\n")
          .filter((line) => !line.startsWith("*"))
          .join("\n"),
        /undefined|\bNaN\b/,
      );
      const reply = await new Promise((resolve) => {
        finish = resolve;
        self.onmessage({
          data: { id: 1, kind: "run", source, quiet: true, doFile: true },
        });
      });
      const lines =
        reply.output?.flatMap((block) => block.lines).join("\n") ?? "";
      if (!reply.ok || reply.rc !== 0 || !lines.trim())
        errors.push([
          lab.id,
          setting,
          reply.rc,
          lines.slice(-150),
          reply.message,
        ]);
      if (lab.stata && reply.rc === 0) {
        const value = Number(lines.split("=").at(-1));
        if (
          Math.abs(value - Number(result.metrics[0][1])) > 0.00051 ||
          !Number.isFinite(value)
        )
          errors.push([lab.id, setting, value, result.metrics[0]]);
      }
    }
  assert.deepEqual(errors, []);
});
