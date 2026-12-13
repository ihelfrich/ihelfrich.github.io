// Runs on the mounted Console. The native file importer owns its editor and tabs.
const query = new URLSearchParams(location.search);
const lab = query.get("lab");
const practice = query.get("practice");
if (practice && /^[a-z0-9-]{1,50}$/.test(practice)) {
  let transfer;
  try {
    transfer = JSON.parse(sessionStorage.getItem("causal-practice.console.transfer"));
  } catch {}
  if (
    transfer?.id === practice &&
    typeof transfer.csvName === "string" &&
    typeof transfer.csv === "string" &&
    typeof transfer.doName === "string" &&
    typeof transfer.doFile === "string"
  ) {
    const nav = document.querySelector(".sv-site-nav");
    const back = document.createElement("a");
    back.href = "/econometrics/practice/" + encodeURIComponent(practice) + "/";
    if (typeof transfer.returnPath === "string" && transfer.returnPath.length < 300) {
      try {
        const target = new URL(transfer.returnPath, location.origin);
        if (target.origin === location.origin && target.pathname === back.pathname)
          back.href = target.pathname + target.search + target.hash;
      } catch {
        // Keep the known practice route when a saved return path is invalid.
      }
    }
    back.textContent = "Return to this practice set";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Load exercise data and do-file";
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Loading exercise data…";
      const status = document.querySelector("#console-status");
      const sendFile = file => {
        const files = new DataTransfer();
        files.items.add(file);
        const input = document.querySelector("#console-file");
        input.files = files.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const waitForStatus = async predicate => {
        for (let attempt = 0; attempt < 400; attempt++) {
          if (predicate(status?.textContent || "")) return true;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        return false;
      };
      const ready = await waitForStatus(text => text.trim() && !text.includes("Loading the interpreter"));
      if (!ready) {
        button.textContent = "Console is still starting; try again";
        button.disabled = false;
        return;
      }
      sendFile(new File([transfer.csv], transfer.csvName, { type: "text/csv" }));
      const loaded = await waitForStatus(text =>
        text.includes(`Ready. Your file is here from this browser: ${transfer.csvName}.`) ||
        text.includes(`${transfer.csvName} is in memory now;`)
      );
      if (!loaded) {
        button.textContent = "Data did not load; use Data to add the CSV";
        button.disabled = false;
        return;
      }
      button.textContent = "Opening do-file…";
      sendFile(new File([transfer.doFile], transfer.doName, { type: "text/plain" }));
      const opened = await waitForStatus(text => text.includes(`Opened ${transfer.doName} in the do-file editor.`));
      button.textContent = opened ? "Exercise files sent to Console" : "Do-file did not open; download it below";
      button.disabled = !opened;
      if (opened) sessionStorage.removeItem("causal-practice.console.transfer");
    });
    const bar = document.createElement("nav");
    bar.setAttribute("aria-label", "Causal practice exercise");
    bar.className = "sv-transfer";
    bar.append(button, back);
    nav?.after(bar);
  }
}
if (lab && /^[a-z0-9-]{1,50}$/.test(lab)) {
  const params = new URLSearchParams({
    lab,
    dials: query.get("dials") || "",
    seed: query.get("seed") || "",
  });
  const nav = document.querySelector(".sv-site-nav");
  const back = document.createElement("a");
  back.href = "/teaching/flubber/?" + params + "#fl-studio";
  back.textContent = "Return to this Flubber experiment";
  const bar = document.createElement("nav");
  bar.setAttribute("aria-label", "Flubber experiment");
  bar.className = "sv-transfer";
  bar.append(back);
  nav.after(bar);
  let transfer;
  try {
    transfer = JSON.parse(sessionStorage.getItem("flubber.console.transfer"));
  } catch {}
  if (
    transfer?.query === params.toString() &&
    typeof transfer.source === "string"
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Import Flubber do-file";
    button.addEventListener("click", () => {
      const files = new DataTransfer();
      files.items.add(
        new File([transfer.source], "flubber-" + lab + ".do", {
          type: "text/plain",
        }),
      );
      document.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: files,
          bubbles: true,
          cancelable: true,
        }),
      );
      button.disabled = true;
      button.textContent = "Do-file sent to editor";
    });
    back.before(button);
  }
}
