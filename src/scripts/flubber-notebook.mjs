import { notebook } from "../lib/flubber-labs/notebook.mjs";
import { doFile } from "../lib/flubber-labs/stata.mjs";
const el = (id) => document.getElementById("js-" + id);

export function setupNotebook(current) {
  let worker,
    stateKey,
    source = "";
  const stop = () => {
    worker?.terminate();
    worker = null;
    el("run").disabled = false;
    el("stop").hidden = true;
  };
  const render = () => {
    const { room, values, seed, result } = current();
    if (!result) return;
    const key = [room.id, ...values, seed].join("/");
    if (key !== stateKey) {
      stop();
      stateKey = key;
      source = "";
      el("econometrics-kit-output").textContent = "";
    }
    if (el("math").open) {
      const note = notebook(room, values);
      el("derivation").textContent = note.explanation;
      el("substitution").textContent = note.expression
        ? note.label + " = " + note.expression
        : room.knobs.map((k, i) => k.label + " = " + values[i]).join(" · ");
      el("math-values").textContent = result.metrics
        .map(([label, value]) => label + " = " + value)
        .join(" · ");
    }
    if (el("econometrics-kit").open && !source) {
      source = doFile(room, values, seed, result);
      el("do-file").textContent = source;
    }
  };
  el("math").ontoggle = render;
  el("econometrics-kit").ontoggle = render;
  el("run").onclick = () => {
    render();
    stop();
    const output = el("econometrics-kit-output");
    output.textContent = "Starting the Econometrics Kit interpreter…";
    el("run").disabled = true;
    el("stop").hidden = false;
    const done = (msg) => {
      output.textContent = msg;
      stop();
    };
    try {
      const active = new Worker("/learn/econometrics-kit/assets/js/console-worker.js");
      worker = active;
      active.onerror = () => { if (worker === active) done("The interpreter could not load. Try again or save the do-file."); };
      active.onmessage = ({ data }) => {
        if (worker !== active) return;
        if (data.ready)
          worker.postMessage({
            id: 1,
            kind: "run",
            source,
            doFile: true,
            quiet: true,
          });
        if (data.id !== 1 || data.progress) return;
        if (!data.ok) return done(data.message || "The calculation stopped.");
        const lines = data.output.flatMap((block) => block.lines || []);
        done(lines.join("\n").trim() || "Calculation complete.");
      };
    } catch {
      done(
        "The interpreter could not start. Save the do-file to run it in statistical package.",
      );
    }
  };
  el("stop").onclick = () => {
    stop();
    el("econometrics-kit-output").textContent = "Run stopped.";
  };
  el("download").onclick = () => {
    render();
    const a = document.createElement("a"),
      url = URL.createObjectURL(new Blob([source], { type: "text/plain" }));
    a.href = url;
    a.download = "flubber-" + current().room.id + ".do";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  el("console").onclick = () => {
    render();
    const { room, values, seed } = current();
    const query = new URLSearchParams({
      lab: room.id,
      dials: values.join(","),
      seed: String(seed),
    });
    try {
      sessionStorage.setItem(
        "flubber.console.transfer",
        JSON.stringify({ query: query.toString(), source }),
      );
      location.assign("/learn/econometrics-kit/Console/?" + query);
    } catch {
      el("econometrics-kit-output").textContent =
        "This browser blocked the transfer. Save the do-file and open it in the Console.";
    }
  };
  window.addEventListener("pagehide", stop);
  return render;
}
