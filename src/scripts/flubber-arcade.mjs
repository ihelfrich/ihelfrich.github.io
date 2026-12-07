import { makeModel, packState, setupLinkState } from "../lib/flubber.mjs";
import {
  rounds,
  roundState,
  evaluateRound,
  binMasses,
} from "../lib/flubber-play.mjs";

export function createArcade(el, api) {
  let index = -1,
    saved = null,
    targetBins = null,
    solved = false,
    checked = false,
    score = 0,
    finished = false;
  function focusPlot() {
    el("arcade").scrollIntoView({ block: "start", behavior: "instant" });
  }
  function beginRound() {
    const round = rounds[index];
    checked = solved = false;
    el("arcade").hidden = false;
    el("round-count").textContent =
      "Round " + (index + 1) + " / " + rounds.length;
    el("round-title").textContent = round.name;
    el("round-prompt").textContent = round.prompt;
    el("advance").textContent = "Skip round";
    el("retry").hidden = true;
    el("fire").hidden = false;
    el("fire").textContent =
      round.kind === "mold" ? "Check the fit" : "Release 100 drops";
    el("round-result").textContent = "";
    api.load(roundState(round));
    if (round.kind === "mold") {
      const target = makeModel(roundState(round, true));
      targetBins = binMasses(target);
      api.target(target);
    } else {
      api.target(null);
    }
    api.refresh();
  }
  function leave(restore = true) {
    if (index < 0 && !finished) return;
    index = -1;
    finished = false;
    api.target(null);
    el("arcade").hidden = true;
    el("play").textContent = "▶ Play the shape arcade";
    if (restore && saved) api.load(saved);
    saved = null;
  }
  function start() {
    if (index >= 0) {
      focusPlot();
      return;
    }
    if (!finished)
      saved = setupLinkState(structuredClone(packState(api.state())));
    finished = false;
    score = 0;
    index = 0;
    el("play").textContent = "Continue round";
    beginRound();
    focusPlot();
  }
  function lockControls() {
    if (index < 0) return false;
    return rounds[index].kind === "gate";
  }
  function mask() {
    return index >= 0 && rounds[index].kind === "gate" && !checked;
  }
  function changed() {
    if (index < 0 || !checked || solved) return;
    checked = false;
    el("round-result").textContent = "";
    el("retry").hidden = true;
    el("fire").hidden = false;
  }
  el("fire").onclick = () => {
    if (index < 0 || solved) return;
    const round = rounds[index],
      answer = evaluateRound(round, api.state(), targetBins);
    checked = true;
    solved = answer.won;
    if (solved) score++;
    let text;
    if (round.kind === "mold") {
      text =
        (100 * answer.match).toFixed(1) +
        "% overlap across the probability bins. ";
      text += solved
        ? round.explain
        : "Aim for 96.5%. Compare the height, width and position of each peak.";
      api.jiggle();
    } else {
      const hits = api.rain();
      text =
        "The model puts " +
        (100 * answer.prob).toFixed(2) +
        "% in violet. This batch caught " +
        hits +
        " of 100. ";
      text += solved
        ? round.explain
        : answer.error > 0
          ? "Too much model probability got through. Move the gate farther into the tail."
          : "Too little got through. Move the gate closer to the center.";
    }
    el("round-result").textContent = text;
    el("fire").hidden = true;
    el("retry").hidden = solved;
    el("advance").textContent =
      index === rounds.length - 1 ? "Finish arcade" : "Next round";
    api.refresh();
  };
  el("retry").onclick = () => {
    checked = false;
    el("retry").hidden = true;
    el("fire").hidden = false;
    el("round-result").textContent = "";
    api.clearDraws();
    api.refresh();
  };
  el("advance").onclick = () => {
    if (finished) {
      start();
      return;
    }
    index++;
    if (index < rounds.length) {
      beginRound();
      return;
    }
    index = -1;
    finished = true;
    api.target(null);
    api.refresh();
    el("round-title").textContent = "Arcade complete";
    el("round-count").textContent = score + " / " + rounds.length + " solved";
    el("round-prompt").textContent =
      "Your free-play shape is saved. Return to it or play the five rounds again.";
    el("round-result").textContent = "";
    el("advance").textContent = "Play again";
    el("retry").hidden = el("fire").hidden = true;
    el("play").textContent = "▶ Play again";
  };
  el("exit").onclick = () => leave();
  el("play").onclick = start;
  return {
    start,
    leave,
    mask,
    lockControls,
    changed,
    get active() {
      return index >= 0 || finished;
    },
  };
}
