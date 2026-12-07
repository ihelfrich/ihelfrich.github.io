// Low-frequency attacks in this recording line up at 0.08 + 0.60k seconds.
// The final two seconds are silent. Read the media clock so buffering and loops keep phase.
// Four-bit bass envelope per beat, measured over a 200 ms window at 145 Hz low-pass.
// The quiet opening still moves, while bass-heavy passages strike the spring harder.
const bassEnvelope =
  "2112274282642219fc98fcaafbaafc97fa88fc9afb89bb96fb87fc99fb88fb87fb87fc99fb99cc97a547665476476739fb98fcaafbaafc97fb88fc9afc89bb96fb98fc89fa99fa82fb86fb88fa77ab85";
export function followRecording(el, bounce) {
  const audio = el("track");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    previous = -1,
    mode = "song",
    period = 0.6,
    origin = 0.08,
    lastTap = null;
  const taps = [];
  function renderControls() {
    // Both optional samplers use the bounce clock. Their controls should show
    // whether that clock is available when motion has been turned off.
    for (const input of [
      el("beat-sample"),
      document.getElementById("js-beat-drop"),
    ]) {
      input.disabled = reduce.matches || mode === "off";
      input.parentElement.title = reduce.matches
        ? "Reduced motion is on."
        : mode === "off"
          ? "Choose Follow song to resume beat sampling."
          : "";
    }
    el("beat-tap").disabled = reduce.matches;
    el("beat-rate").textContent = reduce.matches
      ? "Reduced motion is on."
      : mode === "off"
        ? "Bounce off"
        : mode === "tap"
          ? taps.length
            ? Math.round(60 / period) + " BPM · tapped"
            : "Tap again to set the tempo."
          : "Following the song · 100 BPM";
    el("beat-auto").hidden = mode === "song" || reduce.matches;
    el("beat-stop").hidden = mode === "off" || reduce.matches;
  }
  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = -1;
  }
  function tick() {
    frame = 0;
    if (audio.paused || document.hidden || reduce.matches || mode === "off")
      return;
    const time = audio.currentTime;
    const beat = Math.floor((time - origin) / period);
    if (
      beat !== previous &&
      beat >= 0 &&
      time - (origin + beat * period) < 0.12 &&
      time < 96.05
    ) {
      const meter = beat % 4 === 0 ? 1.25 : beat % 2 ? 0.78 : 1;
      const accent =
        mode === "song"
          ? meter * (0.6 + Number.parseInt(bassEnvelope[beat], 16) / 17)
          : meter;
      bounce(13 * accent, beat);
      document.dispatchEvent(
        new CustomEvent("flubber-beat", { detail: { beat, accent, time } }),
      );
    }
    previous = beat;
    frame = requestAnimationFrame(tick);
  }
  function restart() {
    stopFrame();
    renderControls();
    tick();
  }
  function automatic() {
    mode = "song";
    period = 0.6;
    origin = 0.08;
    lastTap = null;
    taps.length = 0;
    restart();
  }
  audio.addEventListener("playing", restart);
  for (const name of ["waiting", "pause", "seeking", "ended"])
    audio.addEventListener(name, stopFrame);
  audio.addEventListener("seeked", restart);
  document.addEventListener("visibilitychange", restart);
  reduce.addEventListener("change", restart);
  document.addEventListener("flubber-music-off", automatic);
  el("beat-tap").onclick = () => {
    if (audio.paused || reduce.matches) return;
    const now = audio.currentTime;
    const delta = lastTap === null ? 0 : now - lastTap;
    if (delta < 0.26 || delta > 1.45) taps.length = 0;
    else {
      taps.push(delta);
      if (taps.length > 5) taps.shift();
    }
    mode = "tap";
    origin = now;
    lastTap = now;
    if (taps.length)
      period = [...taps].sort((a, b) => a - b)[Math.floor(taps.length / 2)];
    restart();
  };
  el("beat-stop").onclick = () => {
    mode = "off";
    restart();
  };
  el("beat-auto").onclick = automatic;
  renderControls();
}
