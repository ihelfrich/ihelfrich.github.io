// Runs on the mounted Console. The native file importer owns its editor and tabs.
const query = new URLSearchParams(location.search);
const lab = query.get("lab");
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
