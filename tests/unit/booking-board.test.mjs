import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyFilters, bandsByDay, expandRuns, isValidBoardFeed, nearestOpen, needsRefresh, nearestStart, openStarts, pointerTarget, snapStart, weeksOf,
} from "../../src/scripts/booking/board.mjs";
import { localParts } from "../../src/scripts/booking/timetable.mjs";

const fixture = JSON.parse(readFileSync(new URL("../../src/data/booking-fixture-v2.json", import.meta.url), "utf8"));
const CHI = "America/Chicago";
const TOKYO = "Asia/Tokyo";
const iso = (dates) => dates.map((d) => d.toISOString());
const clone = () => structuredClone(fixture);

test("the fixture is a valid version 2 feed with all five types", () => {
  assert.equal(isValidBoardFeed(fixture), true);
  assert.deepEqual(fixture.types.map((t) => t.id),
    ["tutoring-session", "tutoring-intro", "consulting-intro", "job-market", "meeting"]);
});

test("rejects version 1 and malformed runs", () => {
  assert.equal(isValidBoardFeed({ ...fixture, version: 1 }), false);
  assert.equal(isValidBoardFeed({ ...fixture, ok: false }), false);
  assert.equal(isValidBoardFeed(null), false);
  const backwards = clone();
  backwards.types[0].lengths[0].runs = [["2026-12-09T15:00:00Z", "2026-12-09T14:00:00Z"]];
  assert.equal(isValidBoardFeed(backwards), false);
  const offGrid = clone();
  offGrid.types[0].lengths[0].runs = [["2026-12-09T14:15:00Z", "2026-12-09T16:00:00Z"]];
  assert.equal(isValidBoardFeed(offGrid), false);
  const foreign = clone();
  foreign.types[0].lengths[0].href = "https://example.com/meet/ianhelfrich/tutoring-session";
  assert.equal(isValidBoardFeed(foreign), false);
  const junk = clone();
  junk.types[0].lengths[0].runs = [["not a date", "2026-12-09T16:00:00Z"]];
  assert.equal(isValidBoardFeed(junk), false);
});

test("rejects a feed whose step is not 15 or 30 and runs longer than its days", () => {
  assert.equal(isValidBoardFeed({ ...fixture, step: 15 }), true, "30-minute runs also lie on the 15-minute grid");
  assert.equal(isValidBoardFeed({ ...fixture, step: 20 }), false);
  assert.equal(isValidBoardFeed({ ...fixture, step: undefined }), false);
  assert.equal(isValidBoardFeed({ ...fixture, days: undefined }), false);
  const long = clone();
  long.types[0].lengths[0].runs = [["2026-12-08T14:00:00Z", "2027-01-05T14:30:00Z"]]; // 28 days and 30 minutes
  assert.equal(isValidBoardFeed(long), false);
  long.types[0].lengths[0].runs = [["2026-12-08T14:00:00Z", "2027-01-05T14:00:00Z"]]; // exactly 28 days
  assert.equal(isValidBoardFeed(long), true);
});

test("needsRefresh when the Chicago date changed or the feed is over 30 minutes old", () => {
  const mounted = new Date("2026-12-08T20:00:00Z");
  const generated = "2026-12-08T19:55:00Z";
  assert.equal(needsRefresh(mounted, generated, new Date("2026-12-08T20:20:00Z")), false);
  assert.equal(needsRefresh(mounted, generated, new Date("2026-12-08T20:26:00Z")), true, "feed older than 30 minutes");
  const lateGenerated = "2026-12-09T05:50:00Z"; // 11:50 PM Chicago on the 8th
  assert.equal(needsRefresh(new Date("2026-12-09T05:55:00Z"), lateGenerated, new Date("2026-12-09T06:05:00Z")), true, "midnight in Chicago passed");
  assert.equal(needsRefresh(mounted, generated, new Date("2026-12-08T20:00:00Z"), "Asia/Tokyo"), false);
  assert.equal(needsRefresh(mounted, "garbage", mounted), true);
});

test("expands runs across the March 14 2027 DST change into 30-minute steps", () => {
  const starts = expandRuns([["2027-03-14T07:00:00Z", "2027-03-14T09:00:00Z"]]);
  assert.equal(starts.length, 5);
  for (let i = 1; i < starts.length; i += 1) assert.equal(starts[i] - starts[i - 1], 30 * 6e4);
  assert.deepEqual(starts.map((d) => { const p = localParts(d, CHI); return `${p.hour}:${String(p.minute).padStart(2, "0")}`; }),
    ["1:00", "1:30", "3:00", "3:30", "4:00"]);
  assert.deepEqual(iso(expandRuns([["2026-12-08T14:00:00Z", "2026-12-08T14:00:00Z"]])), ["2026-12-08T14:00:00.000Z"]);
});

test("openStarts reads one length, and returns nothing for a length without runs", () => {
  const starts = openStarts(fixture, "tutoring-session", 60);
  assert.equal(starts[0].toISOString(), "2026-12-08T15:00:00.000Z");
  assert.ok(starts.every((d, i) => i === 0 || d > starts[i - 1]));
  assert.deepEqual(openStarts(fixture, "tutoring-session", 120), []);
  assert.deepEqual(openStarts(fixture, "tutoring-session", 75), []);
  assert.deepEqual(openStarts(fixture, "nope", 60), []);
});

test("Tokyo visitor sees a run split across two local days", () => {
  const starts = openStarts(fixture, "tutoring-session", 45).slice(0, 24);
  const days = bandsByDay(starts, 45, TOKYO);
  const keys = [...days.keys()];
  assert.deepEqual(keys.slice(0, 2), ["2026-12-08", "2026-12-09"]);
  const first = days.get("2026-12-08").at(-1);
  const second = days.get("2026-12-09")[0];
  assert.equal(first.starts.at(-1).toISOString(), "2026-12-08T14:30:00.000Z");
  assert.equal(second.start.toISOString(), "2026-12-08T15:00:00.000Z");
  assert.equal(localParts(second.start, TOKYO).hour, 0);
});

test("evening filter uses the visitor's hour, not Chicago's", () => {
  const starts = expandRuns([["2026-12-08T10:00:00Z", "2026-12-08T22:00:00Z"]]);
  const tokyo = applyFilters(starts, { parts: ["evening"] }, TOKYO);
  assert.ok(tokyo.length > 0);
  assert.ok(tokyo.every((d) => localParts(d, TOKYO).hour >= 17));
  const chicago = applyFilters(starts, { parts: ["evening"] }, CHI);
  assert.ok(chicago.every((d) => localParts(d, CHI).hour >= 17));
  assert.notDeepEqual(iso(tokyo), iso(chicago));
  const morning = applyFilters(starts, { parts: ["morning", "afternoon"] }, CHI);
  assert.ok(morning.every((d) => localParts(d, CHI).hour < 17));
  assert.equal(applyFilters(starts, {}, CHI).length, starts.length);
  assert.equal(applyFilters(starts, { parts: [], weekdays: [] }, CHI).length, starts.length);
});

test("weekday filter counts Sunday as 0 in the visitor's zone", () => {
  const starts = expandRuns([["2026-12-06T18:00:00Z", "2026-12-07T18:00:00Z"]]);
  const sunday = applyFilters(starts, { weekdays: [0] }, CHI);
  assert.ok(sunday.length > 0 && sunday.every((d) => localParts(d, CHI).key === "2026-12-06"));
  const tokyoMonday = applyFilters(starts, { weekdays: [1] }, TOKYO);
  assert.ok(tokyoMonday.every((d) => localParts(d, TOKYO).key === "2026-12-07"));
});

test("reversed custom range is swapped", () => {
  const starts = expandRuns([["2026-12-08T15:00:00Z", "2026-12-12T15:00:00Z"]]);
  const forward = applyFilters(starts, { from: "2026-12-09", to: "2026-12-10" }, CHI);
  const reversed = applyFilters(starts, { from: "2026-12-10", to: "2026-12-09" }, CHI);
  assert.deepEqual(iso(reversed), iso(forward));
  assert.ok(forward.length > 0);
  assert.ok(forward.every((d) => ["2026-12-09", "2026-12-10"].includes(localParts(d, CHI).key)));
  assert.equal(applyFilters(starts, { from: "2026-12-11" }, CHI).every((d) => localParts(d, CHI).key >= "2026-12-11"), true);
});

test("bands merge consecutive starts and end at last start plus length", () => {
  const starts = [
    ...expandRuns([["2026-12-08T15:00:00Z", "2026-12-08T16:30:00Z"]]),
    ...expandRuns([["2026-12-08T18:00:00Z", "2026-12-08T18:30:00Z"]]),
  ];
  const bands = bandsByDay(starts, 45, CHI).get("2026-12-08");
  assert.equal(bands.length, 2);
  assert.equal(bands[0].starts.length, 4);
  assert.equal(bands[0].start.toISOString(), "2026-12-08T15:00:00.000Z");
  assert.equal(bands[0].end.toISOString(), "2026-12-08T17:15:00.000Z");
  assert.equal(bands[1].end.toISOString(), "2026-12-08T19:15:00.000Z");
  assert.equal(bandsByDay([], 45, CHI).size, 0);
});

test("snapStart returns the first start at 0 and the last at 1", () => {
  const [band] = bandsByDay(expandRuns([["2026-12-08T15:00:00Z", "2026-12-08T17:00:00Z"]]), 60, CHI).get("2026-12-08");
  assert.equal(snapStart(band, 0).toISOString(), "2026-12-08T15:00:00.000Z");
  assert.equal(snapStart(band, 1).toISOString(), "2026-12-08T17:00:00.000Z");
  assert.equal(snapStart(band, 0.5).toISOString(), "2026-12-08T16:00:00.000Z");
  assert.equal(snapStart(band, 0.26).toISOString(), "2026-12-08T15:30:00.000Z");
  assert.equal(snapStart(band, -3).toISOString(), "2026-12-08T15:00:00.000Z");
  assert.equal(snapStart(band, 9).toISOString(), "2026-12-08T17:00:00.000Z");
});

test("weeksOf lists the Monday of each week that has starts", () => {
  const starts = expandRuns([["2026-12-08T15:00:00Z", "2026-12-08T15:30:00Z"], ["2026-12-13T15:00:00Z", "2026-12-14T16:00:00Z"]]);
  assert.deepEqual(weeksOf(starts, CHI), ["2026-12-07", "2026-12-14"]);
  assert.deepEqual(weeksOf([], CHI), []);
});

test("nearestOpen offers a time when filters exclude everything", () => {
  const filters = { from: "2027-01-01", to: "2027-01-02" };
  assert.equal(applyFilters(openStarts(fixture, "tutoring-session", 60), filters, CHI).length, 0);
  const found = nearestOpen(fixture, "tutoring-session", 60, filters, CHI);
  assert.equal(found.minutes, 60);
  assert.equal(found.start.toISOString(), "2026-12-08T15:00:00.000Z");
});

test("nearestOpen falls back to another length when the chosen one has no runs", () => {
  const found = nearestOpen(fixture, "tutoring-session", 120, {}, CHI);
  assert.equal(found.minutes, 90);
  assert.equal(found.start.toISOString(), "2026-12-08T16:00:00.000Z");
  assert.equal(nearestOpen(fixture, "nope", 60, {}, CHI), null);
  const empty = clone();
  for (const length of empty.types[0].lengths) length.runs = [];
  assert.equal(nearestOpen(empty, "tutoring-session", 60, {}, CHI), null);
});

/* Task 5: reducer and view */

import { Window } from "happy-dom";
import {
  boardReducer, initialBoardState, lengthAdjective, lengthShort, lengthWords, liveFeed, mountBoard, presetRange, visibleStarts, zoneName,
} from "../../src/scripts/booking/board-view.mjs";

const NOW = new Date(fixture.generated);
const start = (overrides = {}) => ({ ...initialBoardState({ feed: fixture, timeZone: CHI, now: NOW }), ...overrides });
const visibleIso = (state) => iso(visibleStarts(state));

test("opening state is the established length; changing type picks that type's established length", () => {
  let state = start();
  assert.equal(state.typeId, "tutoring-session");
  assert.equal(state.minutes, 60, "Tutoring session opens at 60, not its first length of 45");
  for (const [typeId, minutes] of [["tutoring-intro", 20], ["consulting-intro", 30], ["job-market", 30], ["meeting", 30], ["tutoring-session", 60]]) {
    assert.equal(boardReducer(state, { type: "type", typeId }).minutes, minutes, typeId);
  }
  const noSlug = clone();
  for (const length of noSlug.types[0].lengths) length.href = length.href.replace(/tutoring-session$/, "tutoring-session-60");
  assert.equal(initialBoardState({ feed: noSlug, timeZone: CHI, now: NOW }).minutes, 45, "falls back to the first length");
  state = boardReducer(state, { type: "select", start: "2026-12-08T15:00:00.000Z" });
  assert.equal(state.selected, "2026-12-08T15:00:00.000Z");
  state = boardReducer(state, { type: "type", typeId: "consulting-intro" });
  assert.equal(state.typeId, "consulting-intro");
  assert.equal(state.minutes, 30);
  assert.equal(state.selected, null);
  assert.equal(boardReducer(state, { type: "type", typeId: "nope" }), state, "an unknown type is ignored");
});

test("changing length clears a selection that no longer fits", () => {
  let state = boardReducer(start(), { type: "select", start: "2026-12-08T16:00:00.000Z" });
  state = boardReducer(state, { type: "length", minutes: 90 });
  assert.equal(state.minutes, 90);
  assert.equal(state.selected, "2026-12-08T16:00:00.000Z", "a start open at both lengths stays chosen");
  state = boardReducer(state, { type: "select", start: "2026-12-08T22:00:00.000Z" });
  state = boardReducer(state, { type: "length", minutes: 60 });
  assert.equal(state.selected, "2026-12-08T22:00:00.000Z");
  state = boardReducer(state, { type: "select", start: "2026-12-09T00:30:00.000Z" });
  state = boardReducer(state, { type: "length", minutes: 90 });
  assert.equal(state.selected, null, "a start not open at 90 minutes is cleared");
  assert.equal(boardReducer(state, { type: "length", minutes: 75 }), state, "an unknown length is ignored");
});

test("a refreshed feed without the selected start clears it", () => {
  let state = boardReducer(start(), { type: "select", start: "2026-12-10T20:00:00.000Z" });
  const refreshed = clone();
  refreshed.types[0].lengths[0].runs = [["2026-12-08T14:00:00Z", "2026-12-09T01:00:00Z"]];
  state = boardReducer(state, { type: "feed", feed: refreshed, now: NOW });
  assert.equal(state.selected, null);
  const kept = boardReducer(boardReducer(start(), { type: "select", start: "2026-12-08T15:00:00.000Z" }), { type: "feed", feed: refreshed, now: NOW });
  assert.equal(kept.selected, "2026-12-08T15:00:00.000Z");
  const later = boardReducer(kept, { type: "feed", feed: refreshed, now: new Date("2026-12-08T15:00:00Z") });
  assert.equal(later.selected, null, "a start that is no longer in the future is cleared");
  assert.ok(visibleStarts(later).every((d) => d > new Date("2026-12-08T15:00:00Z")));
});

test("clearFilters restores the full week", () => {
  const full = visibleIso(start());
  let state = boardReducer(start(), { type: "filter", filters: { parts: ["evening"], weekdays: [2] } });
  assert.ok(visibleIso(state).length > 0 && visibleIso(state).length < full.length);
  state = boardReducer(state, { type: "select", start: visibleIso(state)[0] });
  state = boardReducer(state, { type: "clearFilters" });
  assert.deepEqual(state.filters, {});
  assert.deepEqual(visibleIso(state), full);
  assert.notEqual(state.selected, null, "a chosen time survives clearing filters");
});

test("week paging stops at the first and last week with starts", () => {
  let state = boardReducer(start(), { type: "length", minutes: 60 });
  assert.equal(state.week, "2026-12-07");
  state = boardReducer(state, { type: "week", delta: -1 });
  assert.equal(state.week, "2026-12-07");
  state = boardReducer(state, { type: "week", delta: 1 });
  assert.equal(state.week, "2026-12-14");
  state = boardReducer(state, { type: "week", delta: 1 });
  assert.equal(state.week, "2026-12-14");
  state = boardReducer(state, { type: "length", minutes: 90 });
  assert.equal(state.week, "2026-12-07", "a length with no starts in the shown week moves to one that has them");
});

test("filters judge the visitor's zone and presets cover this and next week", () => {
  assert.deepEqual(presetRange("this-week", NOW, CHI), { from: "2026-12-07", to: "2026-12-13" });
  assert.deepEqual(presetRange("next-week", NOW, CHI), { from: "2026-12-14", to: "2026-12-20" });
  assert.deepEqual(presetRange("two-weeks", NOW, CHI), { from: "2026-12-07", to: "2026-12-20" });
  assert.deepEqual(presetRange("all", NOW, CHI), {});
  const state = boardReducer(start({ minutes: 60 }), { type: "filter", filters: { preset: "next-week", ...presetRange("next-week", NOW, CHI) } });
  assert.equal(state.week, "2026-12-14", "a date filter moves the board to the week it shows");
});

test("liveFeed drops starts at or before now", () => {
  const trimmed = liveFeed(fixture, new Date("2026-12-08T15:10:00Z"));
  assert.deepEqual(trimmed.types[0].lengths[1].runs[0], ["2026-12-08T15:30:00.000Z", "2026-12-09T00:30:00Z"]);
  assert.equal(liveFeed(fixture, new Date("2026-12-09T01:00:00Z")).types[0].lengths[0].runs.length, 2);
  assert.equal(fixture.types[0].lengths[1].runs[0][0], "2026-12-08T15:00:00Z", "the input feed is not changed");
});

const COPY = {
  types: {
    "tutoring-session": { label: "Tutoring session", noun: "Tutoring session", detail: "Tutoring.", events: { 45: "booking-tutoring-session-45", 60: "booking-tutoring-session", 90: "booking-tutoring-session-90", 120: "booking-tutoring-session-120" } },
    meeting: { label: "Anything else", noun: "Meeting", detail: "Anything.", events: { 15: "booking-meeting-15", 30: "booking-meeting", 60: "booking-meeting-60" } },
  },
};

function page() {
  // No test loads a Motion page: frames, scripts and stylesheets are never fetched.
  const window = new Window({ url: "https://ihelfrich.github.io/book/", settings: { disableIframePageLoading: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true } });
  window.document.body.innerHTML = '<div id="links">five links</div><div id="board" hidden></div>';
  return { window, root: window.document.getElementById("board"), fallback: window.document.getElementById("links") };
}
const change = (window, input) => { input.checked = true; input.dispatchEvent(new window.Event("change", { bubbles: true })); };

test("a stale, invalid or version 1 feed leaves the plain links", () => {
  const { window, root, fallback } = page();
  assert.equal(mountBoard({ root, fallback, feed: fixture, now: new Date("2026-12-08T12:00:00Z") }), false);
  assert.equal(mountBoard({ root, fallback, feed: { ...fixture, version: 1 }, now: NOW }), false);
  assert.equal(mountBoard({ root, fallback, feed: { version: 2, ok: false, types: [] }, now: NOW }), false);
  assert.equal(fallback.hidden, false);
  assert.equal(root.hidden, true);
  window.close();
});

test("the board draws bands with spoken labels and the confirm bar opens the matching Motion link", () => {
  const { window, root, fallback } = page();
  let binds = 0;
  window.goatcounter = { bind_events: () => { binds += 1; } };
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  assert.ok(board);
  assert.equal(fallback.hidden, true);
  assert.equal(root.hidden, false);
  assert.ok(binds >= 1);
  assert.equal(root.querySelectorAll(".board-chip input").length, 5);
  assert.equal(root.querySelector(".board-detail").textContent, "Tutoring.");
  assert.ok(root.querySelector('.board-entry.is-on[data-type="tutoring-session"] .board-detail'), "the chosen entry unfolds its detail");
  assert.ok(root.querySelector('.board-entry.is-on[data-type="tutoring-session"] .board-lengths'), "and its lengths");
  assert.equal(root.querySelector('.board-entry[data-type="tutoring-session"] .board-mins').textContent, "45–120 min");
  assert.equal(root.querySelector('.board-entry[data-type="tutoring-intro"] .board-mins').textContent, "20 min");
  assert.deepEqual([...root.querySelectorAll(".board-segment b")].map((n) => n.textContent), ["45 min", "1 hour", "90 min", "2 hours"]);
  assert.match(root.querySelector('.board-segment input[value="120"]').parentElement.textContent, /none open/);
  assert.deepEqual([...root.querySelectorAll(".board-label")].map((n) => n.textContent), ["What we’ll talk about", "Choose a time"], "plain section labels, no numerals");
  assert.equal(root.querySelector(".board-ribbon, .board-roman, .board-leader, .board-no"), null, "no decorative marks");
  assert.equal(root.querySelector('.board-day[data-day="2026-12-07"]'), null, "today has nothing open, so it folds away");
  assert.equal(root.querySelector(".board-fold").textContent, "Mon, Thu–Sun: nothing open");
  assert.match(root.querySelector(".board-list-day .board-list-date").textContent, /^Tuesday, December 8/);
  assert.ok([...root.querySelectorAll('input[name$="-dates"]')].some((input) => input.parentElement.textContent === "All weeks"));
  assert.match(root.querySelector(".board-meta").textContent, /^Times in Chicago time \(CST\)/);
  assert.equal(root.querySelector(".board-segment input:checked").value, "60", "the board opens on the established 60 minutes");
  change(window, root.querySelector('.board-segment input[value="45"]'));
  assert.deepEqual([...root.querySelectorAll(".board-day")].map((row) => row.dataset.day), ["2026-12-08", "2026-12-09", "2026-12-10"], "the open days keep their order");
  assert.equal(root.querySelector(".board-fold").textContent, "Mon, Fri–Sun: nothing open", "the empty days fold into one quiet line");
  assert.equal(root.querySelector(".board-list-fold").textContent, "Mon, Fri–Sun: nothing open", "on the phone list too");
  const band = root.querySelector('.board-day[data-day="2026-12-08"] .board-band');
  assert.equal(band.getAttribute("aria-label"), "Tuesday December 8, 8:00 AM, 45 minutes, 1 of 23 starts", "the band says where in it the block sits");
  assert.equal(root.querySelector('.board-day[data-day="2026-12-08"] .board-daycount').textContent, "23 times", "each day label counts its open times");
  assert.match(root.querySelector(".board-list-day .board-list-date").textContent, /^Tuesday, December 8 · 23 times$/);
  assert.equal(root.querySelector(".board-confirm").hidden, true);

  band.dispatchEvent(new window.FocusEvent("focus"));
  band.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  band.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  band.dispatchEvent(new window.MouseEvent("click", { detail: 0, bubbles: true }));
  assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z", "arrow keys step the block through open half hours");
  const confirm = root.querySelector(".board-confirm");
  assert.equal(confirm.hidden, false);
  assert.equal(confirm.querySelector(".board-confirm-when").textContent, "Tuesday, December 8, 9:00 to 9:45 AM");
  assert.equal(confirm.querySelector(".board-confirm-what").textContent, "Tutoring session, 45 minutes, on Zoom");
  const link = confirm.querySelector("a");
  assert.equal(link.getAttribute("href"), `${fixture.types[0].lengths[0].href}?date=12-08-2026`, "Motion opens on the chosen day");
  assert.equal(link.getAttribute("target"), "_blank");
  assert.equal(link.getAttribute("rel"), "noopener");
  assert.equal(link.getAttribute("data-goatcounter-click"), "booking-tutoring-session-45");
  assert.equal(root.querySelector('.board-time[data-start="2026-12-08T15:00:00.000Z"]').getAttribute("aria-pressed"), "true");
  assert.equal(band.getAttribute("aria-pressed"), "true", "the band holding the chosen start is pressed");
  assert.equal(root.querySelector('.board-day[data-day="2026-12-09"] .board-band').getAttribute("aria-pressed"), "false");

  change(window, root.querySelector('.board-segment input[value="60"]'));
  assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z");
  assert.equal(confirm.querySelector("a").getAttribute("href"), "https://app.usemotion.com/meet/ianhelfrich/tutoring-session?date=12-08-2026");
  assert.match(confirm.querySelector(".board-confirm-when").textContent, /9:00 to 10:00 AM$/);
  assert.equal(confirm.querySelector(".board-confirm-what").textContent, "Tutoring session, 1 hour, on Zoom");
  assert.equal(confirm.querySelector(".board-confirm-kicker").textContent, "Your time");

  change(window, root.querySelector('.board-chip input[value="meeting"]'));
  assert.equal(board.state.selected, null, "a new type clears the chosen time");
  assert.equal(confirm.hidden, true, "and hides the confirm bar");
  assert.ok(root.querySelector('.board-entry.is-on[data-type="meeting"]'), "the newly chosen entry is marked");
  assert.equal(root.querySelector(".board").style.getPropertyValue("--type-color"), "", "meeting types carry no color of their own");
  assert.ok(root.querySelector('.board-entry.is-on[data-type="meeting"] .board-lengths'), "the lengths move to the newly chosen entry");
  assert.equal(root.querySelector('.board-entry[data-type="tutoring-session"] .board-lengths'), null);
  root.querySelector('.board-time[data-start="2026-12-09T16:00:00.000Z"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(confirm.querySelector(".board-confirm-what").textContent, "Meeting, 30 minutes, on Zoom", "the confirm bar uses the type's proper name");
  window.close();
});

test("a length with no open time shows a message and the nearest time at another length", () => {
  const { window, root, fallback } = page();
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  change(window, root.querySelector('.board-segment input[value="120"]'));
  const empty = root.querySelector(".board-empty");
  assert.equal(empty.hidden, false);
  assert.match(empty.textContent, /There are no openings for a two-hour tutoring session in the weeks ahead/);
  assert.match(empty.textContent, /The nearest 90-minute opening is Tuesday, December 8 at 10:00 AM/);
  assert.equal(root.querySelector(".board-week").hidden, true);
  empty.querySelector(".board-nearest").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(board.state.minutes, 90);
  assert.equal(board.state.selected, "2026-12-08T16:00:00.000Z");
  assert.equal(root.querySelector(".board-confirm").hidden, false);
  window.close();
});

test("filters that hide everything offer the nearest time and a clear button", () => {
  const { window, root, fallback } = page();
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  const sunday = root.querySelector('button[data-key="weekdays"][data-value="0"]');
  sunday.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.deepEqual(board.state.filters, { weekdays: [0] });
  assert.equal(sunday.getAttribute("aria-pressed"), "true");
  const empty = root.querySelector(".board-empty");
  assert.equal(empty.hidden, false);
  assert.match(empty.textContent, /Nothing open matches these filters/);
  assert.equal(root.querySelector(".board-filters .board-clear").hidden, false);
  empty.querySelector(".board-clear").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.deepEqual(board.state.filters, {});
  assert.equal(empty.hidden, true);
  window.close();
});

test("week arrows page through the weeks with starts and stop at the ends", () => {
  const { window, root, fallback } = page();
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  change(window, root.querySelector('.board-segment input[value="60"]'));
  const [prev, next] = root.querySelectorAll(".board-page");
  assert.equal(prev.disabled, true);
  assert.equal(root.querySelector(".board-week-title").textContent, "December 7 to 13");
  assert.equal(root.querySelector(".board-week-sub").textContent, "Week 1 of 4 · 2026");
  next.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(board.state.week, "2026-12-14");
  assert.equal(next.disabled, true);
  assert.equal(root.querySelectorAll(".board-list-day").length, 1, "the phone list shows the same week");
  assert.equal(root.querySelector(".board-list-fold").textContent, "Tue–Sun: nothing open");
  window.close();
});

test("a refreshed feed that drops the chosen time hides the confirm bar", () => {
  const { window, root, fallback } = page();
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  change(window, root.querySelector('.board-segment input[value="45"]'));
  root.querySelector('.board-time[data-start="2026-12-10T20:00:00.000Z"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(root.querySelector(".board-confirm").hidden, false);
  const refreshed = clone();
  refreshed.types[0].lengths[0].runs = [["2026-12-08T14:00:00Z", "2026-12-09T01:00:00Z"]];
  board.dispatch({ type: "feed", feed: refreshed, now: NOW });
  assert.equal(board.state.selected, null);
  assert.equal(root.querySelector(".board-confirm").hidden, true);
  assert.equal(root.querySelector('.board-time[data-start="2026-12-10T20:00:00.000Z"]'), null);
  window.close();
});

test("returning to the tab refetches an old feed, redraws, and falls back to plain links when it cannot", async () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  let visible = "visible";
  Object.defineProperty(doc, "visibilityState", { get: () => visible, configurable: true });
  let clock = NOW.getTime();
  try {
    let reply = null;
    let calls = 0;
    const fetchImpl = async () => { calls += 1; return reply ? { ok: true, json: async () => reply } : { ok: false }; };
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: "https://example.test/feed?v=2", fetchImpl, clock: () => new Date(clock) });
    const fire = async () => { doc.dispatchEvent(new window.Event("visibilitychange")); await new Promise((r) => setTimeout(r, 10)); };
    clock += 10 * 6e4;
    await fire();
    assert.equal(calls, 0, "a feed ten minutes old is left alone");
    clock += 25 * 6e4; // 35 minutes after generation
    await fire();
    assert.equal(calls, 1);
    assert.equal(root.hidden, false, "a failed refetch keeps a still-fresh board");
    reply = { ...clone(), generated: new Date(clock).toISOString() };
    await fire();
    assert.equal(calls, 2);
    assert.equal(board.state.now.getTime(), clock, "the reducer received the new now");
    clock += 31 * 6e4;
    reply = null;
    await fire();
    assert.equal(calls, 3);
    clock += 6 * 36e5;
    await fire();
    assert.equal(root.hidden, true, "a failed refetch with a stale feed shows the plain links");
    assert.equal(fallback.hidden, false);
  } finally {
    window.close();
  }
});

test("lengths and zones are named in friendly words", () => {
  assert.deepEqual([15, 45, 60, 90, 120].map(lengthWords), ["15 minutes", "45 minutes", "1 hour", "90 minutes", "2 hours"]);
  assert.deepEqual([20, 60, 90, 120].map(lengthShort), ["20 min", "1 hour", "90 min", "2 hours"]);
  assert.deepEqual([30, 60, 120].map(lengthAdjective), ["30-minute", "one-hour", "two-hour"]);
  assert.deepEqual(zoneName(CHI, NOW), { name: "Chicago time", abbreviation: "CST" });
  assert.equal(zoneName("America/Argentina/Buenos_Aires", NOW).name, "Buenos Aires time");
  assert.equal(zoneName("UTC", NOW).name, "UTC");
  assert.equal(zoneName("Etc/GMT+5", NOW).name, "GMT-5");
});

test("a length change never dispatches a type action", () => {
  const { window, root, fallback } = page();
  const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
  change(window, root.querySelector('.board-chip input[value="meeting"]'));
  change(window, root.querySelector('.board-segment input[value="60"]'));
  assert.equal(board.state.typeId, "meeting");
  assert.equal(board.state.minutes, 60);
  window.close();
});

test("the band reveal leaves no clip-path behind, so the focus ring shows", () => {
  const source = readFileSync(new URL("../../src/pages/book.astro", import.meta.url), "utf8");
  const band = source.match(/:global\(\.board-band\) \{([^}]*)\}/)[1];
  const animation = band.match(/animation:\s*([^;]+);/)[1];
  assert.match(animation, /\bboard-ink\b/);
  assert.doesNotMatch(animation, /\b(both|forwards)\b/, "a kept end state would leave clip-path on the band");
  assert.match(source, /@keyframes board-ink \{[^}]*clip-path/);
  assert.doesNotMatch(source.match(/\.book-page \{([^}]*)\}/)[1], /clip-path/, "no clip-path on an ancestor of the fixed confirm bar");
});

/* Live check with Motion at the moment of choosing */

import { dropTaken } from "../../src/scripts/booking/board.mjs";
import { checkStart } from "../../src/scripts/booking/board-view.mjs";

const FEED_URL = "https://example.test/feed?v=2";
const settleTicks = () => new Promise((r) => setTimeout(r, 15));

// A fetch stand-in: check requests get `check(url)`, feed requests get `feed()`.
function fakeFetch({ check, feed = () => null } = {}) {
  const calls = { check: [], feed: 0 };
  const fetchImpl = (href, { signal } = {}) => {
    const url = new URL(href);
    if (url.searchParams.has("check")) {
      calls.check.push(url);
      return check(url, signal);
    }
    calls.feed += 1;
    const body = feed();
    return Promise.resolve(body ? { ok: true, json: async () => body } : { ok: false });
  };
  return { fetchImpl, calls };
}
const answer = (body) => Promise.resolve({ ok: true, json: async () => body });

function chooseOn(window, root, startIso) {
  root.querySelector(`.board-time[data-start="${startIso}"]`).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

test("dropTaken removes one start from one link and splits its run", () => {
  const slug = "tutoring-session";
  const before = openStarts(fixture, slug, 60);
  const target = before[2].toISOString();
  const after = dropTaken(fixture, [{ slug, start: target }]);
  assert.equal(isValidBoardFeed(after), true);
  assert.deepEqual(iso(openStarts(after, slug, 60)), iso(before).filter((s) => s !== target));
  assert.deepEqual(iso(openStarts(after, slug, 45)), iso(openStarts(fixture, slug, 45)), "other lengths keep the start");
  assert.equal(dropTaken(fixture, []), fixture);
  const state = boardReducer(boardReducer(start(), { type: "select", start: target }), { type: "taken", slug, start: target });
  assert.equal(state.selected, null);
  assert.ok(!visibleIso(state).includes(target));
  const refreshed = boardReducer(state, { type: "feed", feed: clone(), now: NOW });
  assert.ok(!visibleIso(refreshed).includes(target), "a later feed that still lists the time does not bring it back");
  assert.equal(boardReducer(state, { type: "taken", slug, start: "nonsense" }), state);
});

test("checkStart reads only a well-formed answer", async () => {
  const ok = (body) => async () => ({ ok: true, json: async () => body });
  assert.equal(await checkStart(FEED_URL, "meeting", "2026-12-09T16:00:00.000Z", { fetchImpl: ok({ version: 2, check: true, ok: true, available: true }) }), true);
  assert.equal(await checkStart(FEED_URL, "meeting", "2026-12-09T16:00:00.000Z", { fetchImpl: ok({ version: 2, check: true, ok: true, available: false }) }), false);
  for (const body of [{ version: 2, check: true, ok: false, available: null }, { version: 2, check: true, ok: true, available: "yes" }, { version: 2, ok: true, types: [] }, null]) {
    assert.equal(await checkStart(FEED_URL, "meeting", "2026-12-09T16:00:00.000Z", { fetchImpl: ok(body) }), null, JSON.stringify(body));
  }
  assert.equal(await checkStart(FEED_URL, "meeting", "x", { fetchImpl: async () => ({ ok: false }) }), null);
  assert.equal(await checkStart(FEED_URL, "meeting", "x", { fetchImpl: async () => { throw new Error("offline"); } }), null);
  assert.equal(await checkStart(FEED_URL, "Bad Slug", "x", { fetchImpl: ok({}) }), null);
  let asked;
  await checkStart(FEED_URL, "meeting-60", "2026-12-09T16:00:00.000Z", { fetchImpl: async (href) => { asked = new URL(href); return { ok: false }; } });
  assert.deepEqual([asked.searchParams.get("v"), asked.searchParams.get("check"), asked.searchParams.get("start")], ["2", "meeting-60", "2026-12-09T16:00:00.000Z"]);
});

test("placing a block checks it with Motion and says so once it is confirmed free", async () => {
  const { window, root, fallback } = page();
  let release;
  const { fetchImpl, calls } = fakeFetch({ check: () => new Promise((resolve) => { release = () => resolve({ ok: true, json: async () => ({ version: 2, check: true, ok: true, available: true, checkedAt: "x" }) }); }) });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, checkDelayMs: 0 });
    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    const confirm = root.querySelector(".board-confirm");
    await settleTicks();
    assert.equal(calls.check.length, 1);
    assert.deepEqual([calls.check[0].searchParams.get("check"), calls.check[0].searchParams.get("start")], ["tutoring-session", "2026-12-08T15:00:00.000Z"]);
    const status = confirm.querySelector(".board-confirm-status");
    assert.equal(status.textContent, "Checking that this time is still open…");
    assert.equal(status.hidden, false);
    const announcer = root.querySelector("[data-check-status]");
    assert.equal(announcer.getAttribute("aria-live"), "polite");
    assert.equal(announcer.closest(".board-confirm"), null, "the live region sits outside the rebuilt bar");
    assert.equal(announcer.textContent, "Checking that this time is still open…");
    assert.equal(status.getAttribute("aria-live"), null);
    const link = confirm.querySelector("a.board-confirm-button");
    assert.equal(link.getAttribute("href"), "https://app.usemotion.com/meet/ianhelfrich/tutoring-session?date=12-08-2026", "the Book button stays usable while checking");
    assert.equal(link.getAttribute("data-goatcounter-click"), "booking-tutoring-session");
    release();
    await settleTicks();
    assert.equal(confirm.querySelector(".board-confirm-status").textContent, "Still open");
    assert.equal(root.querySelector("[data-check-status]"), announcer, "the same node announces the result");
    assert.equal(announcer.textContent, "Still open");
    assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z");
    // Another length is another Motion link, so it is checked again.
    change(window, root.querySelector('.board-segment input[value="45"]'));
    await settleTicks();
    assert.equal(calls.check.length, 2);
    assert.equal(calls.check[1].searchParams.get("check"), "tutoring-session-45");
  } finally {
    window.close();
  }
});

test("a time Motion has just taken clears the choice, says so, refetches the feed and redraws", async () => {
  const { window, root, fallback } = page();
  const chosen = "2026-12-10T20:00:00.000Z";
  const { fetchImpl, calls } = fakeFetch({
    check: () => answer({ version: 2, check: true, ok: true, available: false, checkedAt: "x" }),
    feed: () => ({ ...clone(), generated: NOW.toISOString() }),
  });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, checkDelayMs: 0 });
    change(window, root.querySelector('.board-segment input[value="45"]'));
    chooseOn(window, root, chosen);
    await settleTicks();
    assert.equal(board.state.selected, null, "the selection clears");
    assert.equal(calls.feed, 1, "a fresh feed is fetched");
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.hidden, false);
    assert.equal(confirm.dataset.state, "taken");
    assert.match(confirm.querySelector(".board-confirm-what").textContent, /^Someone just took that one\. Here’s the next closest:$/);
    assert.match(confirm.querySelector(".board-confirm-when").textContent, /^Thursday, December 10, 2:00 to 2:45 PM$/);
    assert.equal(confirm.querySelector("a"), null, "no Book button for a taken time");
    assert.equal(root.querySelector(`.board-time[data-start="${chosen}"]`), null, "the redrawn board no longer offers it");
    assert.ok(root.querySelector('.board-time[data-start="2026-12-10T19:30:00.000Z"]'), "its neighbors remain");
    assert.match(root.querySelector('.board > p[aria-live="polite"]').textContent, /Someone just took that one/);
    // The nearest start is offered as a button; choosing it replaces the notice with the normal bar.
    const offer = confirm.querySelector(".board-confirm-offer");
    assert.equal(offer.textContent, "Thu, Dec 10, 1:30 PM");
    offer.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(board.state.selected, "2026-12-10T19:30:00.000Z");
    assert.equal(confirm.dataset.state, undefined);
    assert.ok(confirm.querySelector("a.board-confirm-button"));
  } finally {
    window.close();
  }
});

test("a check that times out leaves the bar as it was", async () => {
  const { window, root, fallback } = page();
  let aborted = false;
  const { fetchImpl } = fakeFetch({ check: (url, signal) => new Promise(() => { signal?.addEventListener("abort", () => { aborted = true; }); }) });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, timeoutMs: 20, checkTimeoutMs: 20, checkDelayMs: 0 });
    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(aborted, true);
    const confirm = root.querySelector(".board-confirm");
    assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z");
    assert.equal(confirm.hidden, false);
    assert.ok(confirm.querySelector("a.board-confirm-button"));
    assert.equal(confirm.querySelector(".board-confirm-status").hidden, true, "no claim either way");
  } finally {
    window.close();
  }
});

test("a malformed check answer leaves the bar as it was and fetches nothing else", async () => {
  const { window, root, fallback } = page();
  const { fetchImpl, calls } = fakeFetch({ check: () => answer({ version: 2, ok: true, available: "taken" }) });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, checkDelayMs: 0 });
    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    await settleTicks();
    assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z");
    assert.equal(calls.feed, 0);
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.dataset.state, undefined);
    assert.equal(confirm.querySelector(".board-confirm-status").hidden, true);
    assert.ok(confirm.querySelector("a.board-confirm-button"));
  } finally {
    window.close();
  }
});

test("stepping through times sends one check after the selection settles", async () => {
  const { window, root, fallback } = page();
  const { fetchImpl, calls } = fakeFetch({ check: () => answer({ version: 2, check: true, ok: true, available: true }) });
  try {
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, checkDelayMs: 40 });
    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    chooseOn(window, root, "2026-12-08T15:30:00.000Z");
    chooseOn(window, root, "2026-12-08T16:00:00.000Z");
    assert.equal(root.querySelector(".board-confirm-status").textContent, "Checking that this time is still open…");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls.check.length, 0, "nothing is sent while the visitor is still moving");
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(calls.check.length, 1);
    assert.equal(calls.check[0].searchParams.get("start"), "2026-12-08T16:00:00.000Z");
  } finally {
    window.close();
  }
});

test("a page sends at most three checks a minute and skips the rest quietly", async () => {
  const { window, root, fallback } = page();
  let clock = NOW.getTime();
  const { fetchImpl, calls } = fakeFetch({ check: () => answer({ version: 2, check: true, ok: true, available: true }) });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => new Date(clock), checkDelayMs: 0 });
    for (const start of ["2026-12-08T15:00:00.000Z", "2026-12-08T15:30:00.000Z", "2026-12-08T16:00:00.000Z", "2026-12-08T16:30:00.000Z"]) {
      chooseOn(window, root, start);
      await settleTicks();
    }
    assert.equal(calls.check.length, 3);
    assert.equal(board.state.selected, "2026-12-08T16:30:00.000Z");
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.querySelector(".board-confirm-status").hidden, true, "a skipped check makes no claim");
    assert.ok(confirm.querySelector("a.board-confirm-button"));
    clock += 61e3;
    chooseOn(window, root, "2026-12-08T17:00:00.000Z");
    await settleTicks();
    assert.equal(calls.check.length, 4, "a minute later checks resume");
  } finally {
    window.close();
  }
});

test("an older feed refetch never overwrites a newer one", async () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  Object.defineProperty(doc, "visibilityState", { get: () => "visible", configurable: true });
  const later = new Date(NOW.getTime() + 35 * 6e4);
  // The first feed request (after "taken") is slow and carries no 45-minute runs; the second
  // (on returning to the tab) is fast and carries the fixture's runs.
  const older = clone();
  older.types[0].lengths[0].runs = [];
  let feedCalls = 0;
  const fetchImpl = (href) => {
    const url = new URL(href);
    if (url.searchParams.has("check")) return answer({ version: 2, check: true, ok: true, available: false });
    feedCalls += 1;
    const body = feedCalls === 1 ? { ...older, generated: NOW.toISOString() } : { ...clone(), generated: later.toISOString() };
    const delay = feedCalls === 1 ? 80 : 0;
    return new Promise((resolve) => setTimeout(() => resolve({ ok: true, json: async () => body }), delay));
  };
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => later, checkDelayMs: 0 });
    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    await settleTicks(); // the check says taken and the slow refetch starts
    doc.dispatchEvent(new window.Event("visibilitychange")); // the fast refetch starts and lands
    await settleTicks();
    assert.equal(feedCalls, 2);
    const newer = board.state.feed;
    assert.ok(openStarts(newer, "tutoring-session", 45).length > 0);
    await new Promise((r) => setTimeout(r, 120)); // the slow, older response arrives
    assert.equal(board.state.feed, newer, "the older response is dropped");
    assert.ok(openStarts(board.state.feed, "tutoring-session", 45).length > 0);
  } finally {
    window.close();
  }
});

/* How long stays put */

test("placing a block keeps the How long choice checked", () => {
  const { window, root, fallback } = page();
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
    const checked = () => [...root.querySelectorAll(".board-segment input")].map((input) => (input.checked ? "1" : "0")).join("");
    assert.equal(checked(), "0100");
    root.querySelector('.board-day[data-day="2026-12-08"] .board-band').dispatchEvent(new window.MouseEvent("click", { detail: 1, bubbles: true }));
    assert.ok(board.state.selected, "the band click placed a block");
    assert.equal(checked(), "0100", "the length radios survive the redraw");
    change(window, root.querySelector('.board-segment input[value="90"]'));
    root.querySelector('.board-day[data-day="2026-12-08"] .board-band').dispatchEvent(new window.MouseEvent("click", { detail: 1, bubbles: true }));
    assert.equal(checked(), "0010");
  } finally {
    window.close();
  }
});

/* The board wins the race */

import { bootBoard, FEED_TIMEOUT_MS, loadBoardFeed, readCachedFeed, showSkeleton, watchEngagement, writeCachedFeed } from "../../src/scripts/booking/board-view.mjs";

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}
const feedReply = (body, delay = 0) => () => new Promise((resolve) => setTimeout(() => resolve(body ? { ok: true, json: async () => body } : { ok: false }), delay));

test("only a click or keyboard focus on the plain links counts as using them", () => {
  const { window, fallback } = page();
  try {
    const link = window.document.createElement("a");
    link.href = "https://app.usemotion.com/meet/ianhelfrich/meeting";
    fallback.append(link);
    const engaged = watchEngagement(fallback);
    link.dispatchEvent(new window.PointerEvent("pointerover", { bubbles: true }));
    link.dispatchEvent(new window.PointerEvent("pointermove", { bubbles: true }));
    assert.equal(engaged(), false, "hover is not engagement");
    window.document.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true }));
    link.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }));
    assert.equal(engaged(), false, "focus from a pointer press alone is not engagement");
    window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    link.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }));
    assert.equal(engaged(), true, "keyboard focus is");
    const other = page();
    const clicked = watchEngagement(other.fallback);
    other.fallback.dispatchEvent(new other.window.MouseEvent("click", { bubbles: true }));
    assert.equal(clicked(), true, "a click is");
    other.window.close();
  } finally {
    window.close();
  }
});

test("the feed may take six seconds, and a slower one gives up", async () => {
  assert.equal(FEED_TIMEOUT_MS, 6000);
  let aborted = false;
  const slow = (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); }));
  assert.equal(await loadBoardFeed(FEED_URL, { timeoutMs: 20, fetchImpl: slow }), null);
  assert.equal(aborted, true);
});

test("a skeleton shows while the feed loads, then the board replaces it and the feed is cached", async () => {
  const { window, root, fallback } = page();
  const storage = memoryStorage();
  try {
    const booting = bootBoard({ root, fallback, feedUrl: FEED_URL, storage, fetchImpl: feedReply({ ...clone() }, 30), clock: () => NOW, timeZone: CHI, deviceZone: CHI, copy: COPY });
    assert.ok(root.querySelector(".board-skeleton"), "the outline shows at once");
    assert.equal(root.hidden, false);
    assert.equal(fallback.hidden, true, "the links stay out of the way while loading");
    assert.equal(root.getAttribute("aria-busy"), "true");
    const board = await booting;
    assert.ok(board);
    assert.equal(root.querySelector(".board-skeleton"), null);
    assert.ok(root.querySelector(".board-band"));
    assert.equal(root.hasAttribute("aria-busy"), false);
    assert.ok(readCachedFeed(storage, NOW), "the good feed is kept for this tab");
  } finally {
    window.close();
  }
});

test("the plain links return only on an error, an invalid or stale feed, or after the visitor used them", async () => {
  for (const [name, fetchImpl] of [
    ["error", feedReply(null)],
    ["invalid", feedReply({ ...clone(), version: 1 })],
    ["stale", feedReply({ ...clone(), generated: "2026-12-06T00:00:00Z" })],
    ["thrown", () => Promise.reject(new Error("offline"))],
  ]) {
    const { window, root, fallback } = page();
    const board = await bootBoard({ root, fallback, feedUrl: FEED_URL, storage: memoryStorage(), fetchImpl, clock: () => NOW, timeZone: CHI, deviceZone: CHI, copy: COPY });
    assert.equal(board, null, name);
    assert.equal(fallback.hidden, false, name);
    assert.equal(root.hidden, true, name);
    window.close();
  }
  const { window, root, fallback } = page();
  const board = await bootBoard({ root, fallback, feedUrl: FEED_URL, storage: memoryStorage(), fetchImpl: feedReply(clone()), clock: () => NOW, timeZone: CHI, deviceZone: CHI, copy: COPY, engaged: () => true });
  assert.equal(board, null, "a visitor already using the links keeps them");
  assert.equal(fallback.hidden, false);
  window.close();
});

test("a cached fresh feed draws at once and is refreshed in the background", async () => {
  const { window, root, fallback } = page();
  const storage = memoryStorage();
  writeCachedFeed(storage, clone());
  const later = new Date(NOW.getTime() + 5 * 6e4);
  let release;
  const fetchImpl = () => new Promise((resolve) => { release = () => resolve({ ok: true, json: async () => ({ ...clone(), generated: later.toISOString() }) }); });
  try {
    const booting = bootBoard({ root, fallback, feedUrl: FEED_URL, storage, fetchImpl, clock: () => later, timeZone: CHI, deviceZone: CHI, copy: COPY });
    assert.ok(root.querySelector(".board-band"), "the cached feed is drawn before the network answers");
    assert.equal(fallback.hidden, true);
    release();
    const board = await booting;
    assert.equal(board.generated, later.toISOString(), "the refreshed feed replaced it");
    assert.match(root.querySelector(".board-meta").textContent, /Updated Mon, Dec 7, 10:05 AM/, "the meta line shows the refreshed feed's time");
    assert.equal(JSON.parse(storage.getItem("book-feed-v2")).generated, later.toISOString());
  } finally {
    window.close();
  }
  const stale = memoryStorage();
  writeCachedFeed(stale, clone());
  assert.equal(readCachedFeed(stale, new Date(NOW.getTime() + 7 * 36e5)), null, "a stale cached feed is ignored");
  assert.equal(readCachedFeed({ getItem: () => { throw new Error("blocked"); } }, NOW), null, "blocked storage is ignored");
  assert.equal(readCachedFeed(memoryStorage({ "book-feed-v2": "{not json" }), NOW), null);
});

/* Motion in a panel, opened on the chosen day */

import { isBookingMessage, MOTION_ORIGIN, motionDate, motionHref } from "../../src/scripts/booking/board-view.mjs";

test("Motion's ?date is MM-DD-YYYY in the device's zone", () => {
  const evening = new Date("2026-12-09T23:30:00Z"); // 5:30 PM Wednesday in Chicago, Thursday morning in Tokyo
  assert.equal(motionDate(evening, CHI), "12-09-2026");
  assert.equal(motionDate(evening, TOKYO), "12-10-2026");
  assert.equal(motionDate(new Date("2027-01-05T15:00:00Z"), CHI), "01-05-2027");
  assert.equal(motionHref("https://app.usemotion.com/meet/ianhelfrich/meeting", evening, CHI), "https://app.usemotion.com/meet/ianhelfrich/meeting?date=12-09-2026");
});

test("only Motion's own origin can report a booking", () => {
  const data = { type: "MOTION_BOOKING_CREATED", data: { bookingId: "x" } };
  assert.equal(MOTION_ORIGIN, "https://app.usemotion.com");
  assert.equal(isBookingMessage({ origin: "https://app.usemotion.com", data }), true);
  for (const origin of ["https://evil.example", "http://app.usemotion.com", "https://app.usemotion.com.evil.example", "null", undefined]) {
    assert.equal(isBookingMessage({ origin, data }), false, String(origin));
  }
  assert.equal(isBookingMessage({ origin: "https://app.usemotion.com", data: { type: "SOMETHING_ELSE" } }), false);
  assert.equal(isBookingMessage({ origin: "https://app.usemotion.com", data: "MOTION_BOOKING_CREATED" }), false);
});

test("Continue to confirm opens Motion in an accessible panel on the chosen day, and a booking there thanks the visitor", () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  const frames = [];
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, loadFrame: (frame, url) => frames.push(url) });
    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    const button = root.querySelector(".board-confirm-button");
    assert.equal(button.textContent.trim(), "Continue to confirm");
    assert.equal(button.getAttribute("aria-haspopup"), "dialog");
    const modified = new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    button.dispatchEvent(modified);
    assert.equal(doc.querySelector('[role="dialog"]'), null, "a modified click keeps the plain new tab");
    assert.equal(modified.defaultPrevented, false);

    const click = new window.MouseEvent("click", { bubbles: true, cancelable: true });
    button.dispatchEvent(click);
    assert.equal(click.defaultPrevented, true);
    const dialog = doc.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog.getAttribute("aria-modal"), "true");
    assert.equal(doc.getElementById(dialog.getAttribute("aria-labelledby")).textContent, "Confirm on my booking page");
    assert.deepEqual(frames, ["https://app.usemotion.com/meet/ianhelfrich/tutoring-session?date=12-09-2026"], "the frame opens the chosen length on the chosen day");
    assert.equal(dialog.querySelector("iframe").getAttribute("src"), null, "tests never load Motion");
    assert.equal(dialog.querySelector(".board-dialog-time").textContent, "Your time: Wed, Dec 9, 9:00 AM. Tap it below, then add your name and email.");
    const tab = dialog.querySelector(".board-dialog-tab");
    assert.equal(tab.textContent, "Open in a new tab instead");
    assert.equal(tab.getAttribute("href"), frames[0]);
    assert.equal(tab.getAttribute("target"), "_blank");
    assert.equal(tab.getAttribute("data-goatcounter-click"), null, "the opening click was already counted, so the fallback link does not count again");
    assert.equal(button.getAttribute("data-goatcounter-click"), "booking-tutoring-session");
    assert.ok(root.hasAttribute("inert") || root.closest("[inert]"), "the page behind is inert");
    assert.equal(doc.activeElement, dialog.querySelector(".board-dialog-close"), "focus moves into the dialog");
    const guards = doc.querySelectorAll(".board-dialog-guard");
    guards[1].dispatchEvent(new window.FocusEvent("focus"));
    assert.equal(doc.activeElement, dialog.querySelector(".board-dialog-close"), "tabbing past the end wraps to the start");
    guards[0].dispatchEvent(new window.FocusEvent("focus"));
    assert.equal(doc.activeElement, tab, "and before the start wraps to the end");

    doc.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    assert.equal(doc.querySelector('[role="dialog"]'), null, "Escape closes it");
    assert.equal(doc.activeElement, root.querySelector(".board-confirm-button"), "focus returns to the button");
    assert.equal(doc.querySelector("[inert]"), null);

    root.querySelector(".board-confirm-button").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    doc.querySelector(".board-dialog-close").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(doc.querySelector('[role="dialog"]'), null, "the close button closes it");

    root.querySelector(".board-confirm-button").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    const data = { type: "MOTION_BOOKING_CREATED", data: { bookingId: "bk_1" } };
    window.dispatchEvent(new window.MessageEvent("message", { origin: "https://evil.example", data }));
    assert.ok(doc.querySelector('[role="dialog"]'), "a message from another origin is ignored");
    window.dispatchEvent(new window.MessageEvent("message", { origin: MOTION_ORIGIN, data }));
    assert.equal(doc.querySelector('[role="dialog"]'), null, "Motion's message closes the panel");
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.dataset.state, "booked");
    assert.equal(confirm.querySelector(".board-booked-title").textContent, "You’re booked.");
    assert.equal(confirm.querySelector(".board-confirm-what").textContent, "The confirmation email has the time and the Zoom link.");
    assert.doesNotMatch(confirm.textContent, /\d{1,2}:\d{2}|AM|PM|December|Dec\b|Wednesday/, "Motion does not say which time was booked, so the card names none");
    assert.equal(confirm.querySelector(".board-confirm-button"), null, "the confirm bar gives way to the thanks");
    assert.equal(board.state.selected, null);
  } finally {
    window.close();
  }
});

/* Lead with what's open */

import { foldDays } from "../../src/scripts/booking/board-view.mjs";

test("empty days fold into one line, with ranges for three or more in a row", () => {
  assert.equal(foldDays([0, 1, 3, 4, 5, 6]), "Mon, Tue, Thu–Sun");
  assert.equal(foldDays([0, 4, 5, 6]), "Mon, Fri–Sun");
  assert.equal(foldDays([2]), "Wed");
  assert.equal(foldDays([5, 6]), "Sat, Sun");
  assert.equal(foldDays([0, 1, 2, 3, 4, 5, 6]), "Mon–Sun");
  assert.equal(foldDays([]), "");
});

test("the board leads with the next open time and the soonest openings, which place the block", () => {
  const { window, root, fallback } = page();
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
    const nextOpen = root.querySelector(".board-next");
    assert.equal(nextOpen.hidden, false);
    assert.equal(nextOpen.textContent, "Next open: Tue, Dec 8 at 9:00 AM");
    assert.equal(nextOpen.closest(".board-spread"), null, "it sits at the top of the board, above the index and sheet");
    const soon = [...root.querySelectorAll(".board-soonest .board-soon")];
    assert.deepEqual(soon.map((b) => b.textContent), ["Tue, Dec 8, 9:00 AM", "Tue, Dec 8, 9:30 AM", "Tue, Dec 8, 10:00 AM", "Tue, Dec 8, 10:30 AM", "Tue, Dec 8, 11:00 AM"]);
    nextOpen.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z");
    assert.equal(root.querySelector(".board-confirm").hidden, false);
    soon[2].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(board.state.selected, "2026-12-08T16:00:00.000Z");
    assert.equal(root.querySelector('.board-soon[data-start="2026-12-08T16:00:00.000Z"]').getAttribute("aria-pressed"), "true");

    // Filters apply: only afternoons from Wednesday on.
    board.dispatch({ type: "filter", filters: { parts: ["afternoon"], weekdays: [3, 4, 5] } });
    assert.equal(root.querySelector(".board-next").textContent, "Next open: Wed, Dec 9 at 12:00 PM");
    assert.ok([...root.querySelectorAll(".board-soon")].length <= 5);
    for (const button of root.querySelectorAll(".board-soon")) {
      const at = new Date(button.dataset.start);
      assert.ok(localParts(at, CHI).hour >= 12 && localParts(at, CHI).hour < 17, button.textContent);
    }
    // A length with nothing open hides both.
    board.dispatch({ type: "clearFilters" });
    change(window, root.querySelector('.board-segment input[value="120"]'));
    assert.equal(root.querySelector(".board-next").hidden, true);
    assert.equal(root.querySelector(".board-soonest").hidden, true);
  } finally {
    window.close();
  }
});

test("when this week has nothing left, the board says so plainly", () => {
  const { window, root, fallback } = page();
  const early = new Date("2026-12-01T16:00:00Z"); // a Tuesday; the fixture's first openings are the next week
  try {
    const board = mountBoard({ root, fallback, feed: { ...clone(), generated: early.toISOString() }, timeZone: CHI, deviceZone: CHI, now: early, copy: COPY });
    assert.equal(board.state.week, "2026-12-07");
    const note = root.querySelector(".board-week-note");
    assert.equal(note.hidden, false);
    assert.equal(note.textContent, "Nothing is open this week (November 30 to December 6). This is the first week with openings.");
    board.dispatch({ type: "week", delta: 1 });
    assert.equal(root.querySelector(".board-week-note").hidden, true, "only on the first week shown");
  } finally {
    window.close();
  }
  const other = page();
  try {
    mountBoard({ root: other.root, fallback: other.fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
    assert.equal(other.root.querySelector(".board-week-note").hidden, true, "silent when this week has openings");
  } finally {
    other.window.close();
  }
});

test("on phones the filters fold behind one button that counts the active ones", () => {
  const { window, root, fallback } = page();
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
    const toggle = root.querySelector(".board-filter-toggle");
    assert.equal(toggle.textContent, "Filters");
    assert.equal(toggle.getAttribute("aria-controls"), root.querySelector(".board-filters").id);
    board.dispatch({ type: "filter", filters: { parts: ["evening"], weekdays: [2, 3], preset: "next-week", ...presetRange("next-week", NOW, CHI) } });
    assert.equal(toggle.textContent, "Filters · 4");
    assert.equal(toggle.getAttribute("aria-label"), "Filters, 4 active");
    toggle.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.ok(root.querySelector(".board-filters").classList.contains("is-open"));
  } finally {
    window.close();
  }
});

/* Time zones */

import { dualTime, readZone, saveZone, zoneShort } from "../../src/scripts/booking/board-view.mjs";

test("the confirm bar names Ian's time only when the visitor's zone shows another", () => {
  const evening = new Date("2026-12-09T23:30:00Z");
  assert.equal(dualTime(evening, CHI), "");
  assert.equal(dualTime(evening, "Etc/GMT+6"), "", "a zone that shows the same time adds nothing");
  assert.equal(dualTime(evening, "America/New_York"), "6:30 PM your time · 5:30 PM for Ian");
  assert.equal(dualTime(evening, TOKYO), "Thu 8:30 AM your time · Wed 5:30 PM for Ian");
  assert.equal(zoneShort(CHI, NOW), "Chicago (CST)");
  assert.equal(zoneShort("Europe/Paris", NOW), "Paris (GMT+1)");
  assert.equal(zoneShort("UTC", NOW), "UTC");
});

test("the zone chip changes the zone, remembers it, and the confirm bar shows both times", () => {
  const { window, root, fallback } = page();
  const storage = memoryStorage();
  const told = [];
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, zoneStorage: storage, onZone: (zone) => told.push(zone) });
    const chip = root.querySelector(".board-zone");
    assert.equal(chip.textContent, "Times in your zone: Chicago (CST) · Change");
    const changeButton = chip.querySelector("button");
    const chooser = root.querySelector(".board-zone-chooser");
    assert.equal(chooser.hidden, true);
    changeButton.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(chooser.hidden, false);
    assert.equal(changeButton.getAttribute("aria-expanded"), "true");
    const options = [...chooser.querySelectorAll("option")];
    assert.equal(options[0].value, CHI);
    assert.equal(options[0].textContent, "Chicago (CST), this device");
    assert.ok(options.some((o) => o.value === TOKYO));
    assert.equal(new Set(options.map((o) => o.value)).size, options.length, "no zone twice");

    chooseOn(window, root, "2026-12-08T15:00:00.000Z");
    assert.equal(root.querySelector(".board-confirm-zones"), null, "a Chicago visitor sees one time");
    const select = chooser.querySelector("select");
    select.value = TOKYO;
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(board.state.timeZone, TOKYO);
    assert.equal(storage.getItem("book-zone"), TOKYO, "the choice is remembered");
    assert.deepEqual(told, [TOKYO]);
    assert.equal(chooser.hidden, true);
    assert.equal(root.querySelector(".board-zone-text").textContent, "Times in your zone: Tokyo (GMT+9)");
    assert.equal(board.state.selected, "2026-12-08T15:00:00.000Z", "the chosen moment stays chosen");
    assert.equal(root.querySelector(".board-confirm-when").textContent, "Wednesday, December 9, 12:00 to 1:00 AM");
    assert.equal(root.querySelector(".board-confirm-zones").textContent, "Wed 12:00 AM your time · Tue 9:00 AM for Ian");
    assert.ok(root.querySelector('.board-day[data-day="2026-12-09"]'), "the week is redrawn on Tokyo days");
    assert.match(root.querySelector(".board-meta").textContent, /^Times in Tokyo time/);
  } finally {
    window.close();
  }
  assert.equal(readZone(memoryStorage({ "book-zone": "Asia/Tokyo" })), "Asia/Tokyo");
  assert.equal(readZone(memoryStorage({ "book-zone": "Mars/Olympus" })), null, "an unknown zone is ignored");
  assert.equal(readZone({ getItem: () => { throw new Error("blocked"); } }), null);
  assert.doesNotThrow(() => saveZone({ setItem: () => { throw new Error("full"); } }, TOKYO));
});

/* Grid readability */

test("no label on the booking page is smaller than 0.75rem, and empty days are not faded with opacity", () => {
  const source = readFileSync(new URL("../../src/pages/book.astro", import.meta.url), "utf8");
  const styles = source.slice(source.indexOf("<style>"));
  const sizes = [
    ...[...styles.matchAll(/(?<![-\w])font:\s*[^;]*?(\d*\.?\d+)rem/g)].map((m) => Number(m[1])),
    ...[...styles.matchAll(/font-size:\s*(\d*\.?\d+)rem/g)].map((m) => Number(m[1])),
  ];
  assert.ok(sizes.length > 20);
  assert.deepEqual(sizes.filter((size) => size < 0.75), []);
  assert.doesNotMatch(styles, /data-empty[^{]*\{[^}]*opacity/);
});

test("arrow keys announce each start with its place in the band", () => {
  const { window, root, fallback } = page();
  try {
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY });
    const band = root.querySelector('.board-day[data-day="2026-12-08"] .board-band');
    band.dispatchEvent(new window.FocusEvent("focus"));
    band.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(band.getAttribute("aria-label"), "Tuesday December 8, 9:30 AM, 60 minutes, 2 of 20 starts");
    assert.equal(root.querySelector('.board > p[aria-live="polite"]').textContent, "Tuesday December 8, 9:30 AM, 60 minutes, 2 of 20 starts");
  } finally {
    window.close();
  }
});

/* Warmth */

test("the tutoring entries carry the Wyzant hint, and a placed block gets a stamp", () => {
  const { window, root, fallback } = page();
  try {
    const copy = { types: { ...COPY.types, "tutoring-session": { ...COPY.types["tutoring-session"], hint: "Already working together through Wyzant? Please keep booking our lessons there." } } };
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy });
    const hint = root.querySelector('.board-entry.is-on[data-type="tutoring-session"] .board-entry-hint');
    assert.equal(hint.hidden, false);
    assert.equal(hint.textContent, "Already working together through Wyzant? Please keep booking our lessons there.");
    change(window, root.querySelector('.board-chip input[value="meeting"]'));
    assert.equal(root.querySelector(".board-entry-hint").hidden, true, "other meetings carry no hint");
    chooseOn(window, root, "2026-12-09T16:00:00.000Z");
    assert.ok(root.querySelector('.board-time[aria-pressed="true"]').classList.contains("is-stamped"));
    const source = readFileSync(new URL("../../src/pages/book.astro", import.meta.url), "utf8");
    assert.match(source, /@keyframes board-stamp/);
    assert.match(source, /prefers-reduced-motion: reduce\)[^@]*\.booking-board :global\(\*\)[^}]*animation: none/, "reduced motion turns it off");
  } finally {
    window.close();
  }
});

/* Deep links */

import { deepLink } from "../../src/scripts/booking/board-view.mjs";

test("?for= and &minutes= preselect the meeting and its length", () => {
  assert.deepEqual(deepLink("?for=tutoring"), { typeId: "tutoring-session", minutes: undefined });
  assert.deepEqual(deepLink("?for=intro"), { typeId: "tutoring-intro", minutes: undefined });
  assert.deepEqual(deepLink("?for=consulting&minutes=60"), { typeId: "consulting-intro", minutes: 60 });
  assert.deepEqual(deepLink("?for=job-market"), { typeId: "job-market", minutes: undefined });
  assert.equal(deepLink("", "#consulting").typeId, "consulting-intro");
  assert.equal(deepLink("", "#job-market").typeId, "job-market");
  assert.equal(deepLink("", "#tutoring-intro").typeId, "tutoring-intro");
  assert.equal(deepLink("?for=consulting", "#tutoring-intro").typeId, "consulting-intro");
  assert.deepEqual(deepLink("?for=Other"), { typeId: "meeting", minutes: undefined });
  assert.deepEqual(deepLink("?for=nonsense&minutes=abc"), { typeId: undefined, minutes: undefined });
  assert.deepEqual(deepLink(""), { typeId: undefined, minutes: undefined });

  const { window, root, fallback } = page();
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, ...deepLink("?for=job-market&minutes=60") });
    assert.equal(board.state.typeId, "job-market");
    assert.equal(board.state.minutes, 60);
    assert.equal(root.querySelector(".board-chip input:checked").value, "job-market");
    assert.equal(root.querySelector(".board-segment input:checked").value, "60");
    const fallbackLength = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, ...deepLink("?for=consulting&minutes=45") });
    assert.equal(fallbackLength.state.typeId, "consulting-intro");
    assert.equal(fallbackLength.state.minutes, 30, "a length the meeting does not offer falls back to its usual one");
    const plain = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, ...deepLink("?for=nonsense") });
    assert.equal(plain.state.typeId, "tutoring-session");
  } finally {
    window.close();
  }
});

/* Review fixes */

test("a booking in the panel refetches the feed, in ticket order", async () => {
  const { window, root, fallback } = page();
  const later = new Date(NOW.getTime() + 2 * 6e4);
  const { fetchImpl, calls } = fakeFetch({ check: () => answer({ version: 2, check: true, ok: true, available: true }), feed: () => ({ ...clone(), generated: later.toISOString() }) });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, feedUrl: FEED_URL, fetchImpl, clock: () => later, checkDelayMs: 0, loadFrame: () => {} });
    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    await settleTicks();
    root.querySelector(".board-confirm-button").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    window.dispatchEvent(new window.MessageEvent("message", { origin: MOTION_ORIGIN, data: { type: "MOTION_BOOKING_CREATED", data: {} } }));
    assert.equal(root.querySelector(".board-confirm").dataset.state, "booked");
    await settleTicks();
    assert.equal(calls.feed, 1, "the feed is fetched again");
    assert.equal(board.generated, later.toISOString(), "and drawn");
    assert.equal(root.querySelector(".board-confirm").dataset.state, "booked", "the thanks survives the redraw");
    assert.ok(root.querySelector('.board-time[data-start="2026-12-09T15:00:00.000Z"]'), "no time is assumed taken; the feed decides");
  } finally {
    window.close();
  }
});

test("only the panel's own frame, while open, can report a booking", () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  try {
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, loadFrame: () => {} });
    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    const button = root.querySelector(".board-confirm-button");
    button.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    const data = { type: "MOTION_BOOKING_CREATED", data: {} };
    const frameWindow = doc.querySelector(".board-dialog-frame").contentWindow ?? null;
    const stranger = new Window();
    window.dispatchEvent(new window.MessageEvent("message", { origin: MOTION_ORIGIN, data, source: stranger }));
    assert.ok(doc.querySelector('[role="dialog"]'), "a message from another window is ignored");
    assert.notEqual(root.querySelector(".board-confirm").dataset.state, "booked");
    stranger.close();
    doc.querySelector(".board-dialog-close").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    window.dispatchEvent(new window.MessageEvent("message", { origin: MOTION_ORIGIN, data, source: frameWindow }));
    assert.notEqual(root.querySelector(".board-confirm").dataset.state, "booked", "a message after the panel closed is ignored");
    assert.ok(root.querySelector(".board-confirm-button"));
  } finally {
    window.close();
  }
});

test("the new-tab link closes the panel and returns focus to the confirm button", () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  try {
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, loadFrame: () => {} });
    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    root.querySelector(".board-confirm-button").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    const tab = doc.querySelector(".board-dialog-tab");
    tab.addEventListener("click", (event) => event.preventDefault()); // keep happy-dom from opening a tab
    tab.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    assert.equal(doc.querySelector('[role="dialog"]'), null);
    assert.equal(doc.activeElement, root.querySelector(".board-confirm-button"));
  } finally {
    window.close();
  }
});

test("the ?date day follows Chicago midnight and the March 2027 clock change", () => {
  assert.equal(motionDate(new Date("2026-12-08T05:59:00Z"), CHI), "12-07-2026", "11:59 PM CST is still the 7th");
  assert.equal(motionDate(new Date("2026-12-08T06:00:00Z"), CHI), "12-08-2026", "midnight CST is the 8th");
  assert.equal(motionDate(new Date("2027-03-14T05:59:00Z"), CHI), "03-13-2027");
  assert.equal(motionDate(new Date("2027-03-14T06:00:00Z"), CHI), "03-14-2027", "midnight CST on the day the clocks change");
  assert.equal(motionDate(new Date("2027-03-15T04:59:00Z"), CHI), "03-14-2027", "11:59 PM CDT is still the 14th");
  assert.equal(motionDate(new Date("2027-03-15T05:00:00Z"), CHI), "03-15-2027", "after the change, midnight is 05:00Z");
});

test("?for= ignores inherited names, and &minutes= needs a valid ?for=", () => {
  for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.deepEqual(deepLink(`?for=${name}&minutes=60`), { typeId: undefined, minutes: undefined }, name);
  }
  assert.deepEqual(deepLink("?minutes=60"), { typeId: undefined, minutes: undefined });
});

test("with time-of-day or weekday filters, the empty-week note names the filters", () => {
  const { window, root, fallback } = page();
  const early = new Date("2026-12-01T16:00:00Z");
  try {
    const board = mountBoard({ root, fallback, feed: { ...clone(), generated: early.toISOString() }, timeZone: CHI, deviceZone: CHI, now: early, copy: COPY });
    board.dispatch({ type: "filter", filters: { parts: ["morning"] } });
    assert.equal(root.querySelector(".board-week-note").textContent, "Nothing this week (November 30 to December 6) matches your filters. This is the first week that does.");
  } finally {
    window.close();
  }
});

test("a zone change works the date preset out again in the new zone", () => {
  // 20:00Z on Sunday Dec 13 is still Sunday in Chicago but already Monday Dec 14 in Tokyo.
  const sunday = new Date("2026-12-13T20:00:00Z");
  let state = initialBoardState({ feed: { ...clone(), generated: sunday.toISOString() }, timeZone: CHI, now: sunday });
  state = boardReducer(state, { type: "filter", filters: { preset: "this-week", ...presetRange("this-week", sunday, CHI) } });
  assert.deepEqual([state.filters.from, state.filters.to], ["2026-12-13", "2026-12-13"]);
  state = boardReducer(state, { type: "zone", timeZone: TOKYO });
  assert.deepEqual([state.filters.from, state.filters.to], ["2026-12-14", "2026-12-20"]);
  assert.equal(state.filters.preset, "this-week");
});

test("the inline skeleton script in book.astro gives screen readers the loading text", () => {
  const source = readFileSync(new URL("../../src/pages/book.astro", import.meta.url), "utf8");
  const script = source.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];
  // Runs the page's own inline script (our source, no network) in a window that evaluates scripts.
  const window = new Window({ url: "https://ihelfrich.github.io/book/", settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true, disableJavaScriptFileLoading: true, disableIframePageLoading: true } });
  try {
    const doc = window.document;
    doc.body.innerHTML = '<div data-booking-links>links</div><div data-booking-board data-feed-url="https://example.test/feed" hidden></div>';
    const tag = doc.createElement("script");
    tag.textContent = script;
    doc.body.append(tag);
    const board = doc.querySelector("[data-booking-board]");
    assert.equal(board.hidden, false, "the script ran");
    assert.ok(board.querySelector(".board-skeleton"));
    assert.equal(board.querySelector("[data-loading-text]")?.textContent, "Loading open times…");
    assert.equal(board.getAttribute("aria-busy"), "true");
    assert.equal(doc.querySelector("[data-booking-links]").hidden, true);
    // bootBoard keeps that one line, and adds it when the skeleton came without it.
    const bare = doc.createElement("div");
    doc.body.append(bare);
    bare.append(Object.assign(doc.createElement("div"), { className: "board-skeleton" }));
    showSkeleton(bare, null);
    assert.equal(bare.querySelectorAll("[data-loading-text]").length, 1);
    showSkeleton(board, null);
    assert.equal(board.querySelectorAll("[data-loading-text]").length, 1);
  } finally {
    window.close();
  }
});

test("a 15-minute feed keeps quarter-hour starts that a 30-minute feed rejects", () => {
  const quarter = clone();
  quarter.step = 15;
  quarter.types[0].lengths[0].runs = [["2026-12-09T14:15:00Z", "2026-12-09T16:00:00Z"]];
  assert.equal(isValidBoardFeed(quarter), true);
  quarter.step = 30;
  assert.equal(isValidBoardFeed(quarter), false);
  quarter.step = 15;
  quarter.types[0].lengths[0].runs = [["2026-12-09T14:10:00Z", "2026-12-09T16:00:00Z"]];
  assert.equal(isValidBoardFeed(quarter), false, "a :10 start is off every grid");
});

test("Tue Dec 15: a 15-minute feed shows the whole free stretch Motion offers, 1:15 to 2:45 PM Eastern", () => {
  // Motion offered 60-minute starts at 12:15, 12:30 and 12:45 PM Central; the next commitment is 2 PM
  // Central with a 15-minute buffer. A 30-minute feed shows only 12:30, so the band read 1:30-2:30 ET.
  const feed = clone();
  const length = feed.types[0].lengths.find((entry) => entry.minutes === 60);
  feed.step = 15;
  length.runs = [["2026-12-15T18:15:00Z", "2026-12-15T18:45:00Z"]];
  const starts = openStarts(feed, "tutoring-session", 60);
  assert.deepEqual(iso(starts), ["2026-12-15T18:15:00.000Z", "2026-12-15T18:30:00.000Z", "2026-12-15T18:45:00.000Z"]);
  const [band] = bandsByDay(starts, 60, "America/New_York", 15).get("2026-12-15");
  assert.equal(band.start.toISOString(), "2026-12-15T18:15:00.000Z");
  assert.equal(band.end.toISOString(), "2026-12-15T19:45:00.000Z");
  assert.equal(band.starts.length, 3);
  // Starts whose meetings overlap share one stretch whatever the feed's step.
  assert.equal(bandsByDay(starts, 60, "America/New_York", 30).get("2026-12-15").length, 1);
});

test("Fri Dec 11: half-hour starts in a 15-minute feed draw one stretch, not a stack of overlapping boxes", () => {
  // Motion offered 60-minute starts at 8:00, 8:30, ... 10:30 and 10:45 AM Central, then 6:30 and 7 PM.
  // Bands that joined only starts exactly 15 minutes apart drew nine overlapping boxes.
  const starts = [
    ...expandRuns([["2026-12-11T14:00:00Z", "2026-12-11T16:30:00Z"]], 30),
    new Date("2026-12-11T16:45:00Z"),
    ...expandRuns([["2026-12-12T00:30:00Z", "2026-12-12T01:00:00Z"]], 30),
  ];
  const bands = bandsByDay(starts, 60, CHI, 15).get("2026-12-11");
  assert.equal(bands.length, 2);
  assert.equal(bands[0].start.toISOString(), "2026-12-11T14:00:00.000Z");
  assert.equal(bands[0].end.toISOString(), "2026-12-11T17:45:00.000Z");
  assert.equal(bands[0].starts.length, 7);
  assert.equal(bands[1].starts.length, 2);
  for (const day of bandsByDay(starts, 60, CHI, 15).values()) {
    for (let i = 1; i < day.length; i += 1) assert.ok(day[i].start >= day[i - 1].end, "bands on one day never overlap");
  }
});

test("bands keep a real gap: starts further apart than the meeting stay separate", () => {
  const starts = [new Date("2026-12-08T15:00:00Z"), new Date("2026-12-08T15:30:00Z")];
  assert.equal(bandsByDay(starts, 15, CHI, 15).get("2026-12-08").length, 2);
  assert.equal(bandsByDay(starts, 30, CHI, 15).get("2026-12-08").length, 1);
});

test("nearestStart snaps to the start closest in time, even when a band's starts are unevenly spaced", () => {
  const [band] = bandsByDay([
    new Date("2026-12-11T14:00:00Z"), new Date("2026-12-11T14:30:00Z"), new Date("2026-12-11T16:30:00Z"), new Date("2026-12-11T16:45:00Z"),
  ], 120, CHI, 15).get("2026-12-11");
  assert.equal(band.starts.length, 4);
  const at = (text) => nearestStart(band, Date.parse(text)).toISOString();
  assert.equal(at("2026-12-11T13:00:00Z"), "2026-12-11T14:00:00.000Z");
  assert.equal(at("2026-12-11T14:20:00Z"), "2026-12-11T14:30:00.000Z");
  assert.equal(at("2026-12-11T15:20:00Z"), "2026-12-11T14:30:00.000Z");
  assert.equal(at("2026-12-11T16:00:00Z"), "2026-12-11T16:30:00.000Z");
  assert.equal(at("2026-12-11T16:40:00Z"), "2026-12-11T16:45:00.000Z");
  assert.equal(at("2026-12-11T23:00:00Z"), "2026-12-11T16:45:00.000Z");
  assert.equal(nearestStart(band, NaN).toISOString(), "2026-12-11T14:00:00.000Z");
});

test("nearestStart measures by a key when given one, so a fall-back hour snaps by clock position", () => {
  // Berlin, Oct 25 2026: clocks fall back at 01:00 UTC. Five 30-minute starts cover two hours but
  // only one hour of clock time; the track is drawn in clock minutes, so snapping must be too.
  const BERLIN = "Europe/Berlin";
  const starts = ["00:00", "00:30", "01:00", "01:30", "02:00"].map((t) => new Date(`2026-10-25T${t}:00Z`));
  const [band] = bandsByDay(starts, 30, BERLIN, 15).get("2026-10-25");
  const clock = (date) => localParts(date, BERLIN).hour * 60 + localParts(date, BERLIN).minute;
  assert.deepEqual(starts.map(clock), [120, 150, 120, 150, 180]);
  assert.equal(nearestStart(band, 180, clock).toISOString(), "2026-10-25T02:00:00.000Z");
});

test("pointerTarget centers the meeting on the pointer, and eases only when midnight cuts the band short", () => {
  // An uncut band: from 8:00 (480) with the last start at 10:00 (600), 60 minutes, ends 11:00 (660).
  assert.equal(pointerTarget(540, { from: 480, lastAt: 600, end: 660, minutes: 60 }), 510);
  assert.equal(pointerTarget(480, { from: 480, lastAt: 600, end: 660, minutes: 60 }), 480);
  // A band cut at midnight: starts 22:30 to 23:45 for 60 minutes. The far right edge reaches 23:45.
  const cut = { from: 1350, lastAt: 1425, end: 1440, minutes: 60 };
  assert.equal(pointerTarget(1440, cut), 1425);
  assert.equal(pointerTarget(1350, cut), 1350);
  assert.ok(pointerTarget(1430, cut) > 1410);
  // A single start that midnight cuts still answers with that start.
  assert.equal(pointerTarget(1430, { from: 1425, lastAt: 1425, end: 1440, minutes: 60 }), 1425);
});

import { soonestStarts } from "../../src/scripts/booking/board-view.mjs";

test("soonest openings sit at least 30 minutes apart, so a 15-minute feed does not fill the row with one stretch", () => {
  const quarter = clone();
  quarter.step = 15;
  const length = quarter.types[0].lengths.find((entry) => entry.minutes === 60);
  length.runs = [["2026-12-08T15:00:00Z", "2026-12-08T16:00:00Z"], ["2026-12-09T15:15:00Z", "2026-12-09T15:15:00Z"]];
  const state = { ...initialBoardState({ feed: quarter, timeZone: CHI, now: NOW }), minutes: 60 };
  assert.deepEqual(iso(soonestStarts(state)), [
    "2026-12-08T15:00:00.000Z", "2026-12-08T15:30:00.000Z", "2026-12-08T16:00:00.000Z", "2026-12-09T15:15:00.000Z",
  ]);
  assert.equal(soonestStarts(start()).length, 5, "a 30-minute feed is unchanged");
});

test("exact intro starts merge with runs and expire or disappear individually", () => {
  const feed = clone();
  feed.step = 15;
  const length = feed.types.find(type => type.id === "tutoring-intro").lengths[0];
  length.runs = [["2026-12-09T16:00:00Z", "2026-12-09T16:00:00Z"]];
  length.extraStarts = ["2026-12-09T16:20:00Z", "2026-12-09T16:40:00Z"];
  const starts = model => openStarts(model, "tutoring-intro", 20).map(start => start.getUTCMinutes());
  assert.ok(isValidBoardFeed(feed));
  assert.deepEqual(starts(feed), [0, 20, 40]);
  assert.deepEqual(starts(liveFeed(feed, new Date(length.extraStarts[0]))), [40]);
  assert.deepEqual(starts(dropTaken(feed, [{ slug: "tutoring-intro", start: length.extraStarts[1] }])), [0, 20]);
  length.extraStarts = ["2026-12-09T16:20:30Z"];
  assert.equal(isValidBoardFeed(feed), false);
});

import { bookingLinks, bookingTypes } from "../../src/data/public-record.mjs";

test("the plain links reach every length the board offers, so a failed feed never hides a length", () => {
  const offered = fixture.types.flatMap((type) => type.lengths.map((length) => `${type.id}:${length.minutes}:${length.href}`)).sort();
  const listed = bookingTypes.flatMap((type) => type.lengths.map((length) => `${type.id}:${length.minutes}:${length.href}`)).sort();
  assert.deepEqual(listed, offered);
  for (const type of bookingTypes) {
    assert.ok(bookingLinks.some((link) => link.id === type.link && type.lengths.some((length) => length.href === link.href)), type.id);
    for (const length of type.lengths) assert.ok(type.events[length.minutes], `${type.id} ${length.minutes} has a click event`);
  }
});

/* Standing weekly times, Wyzant requests, and choosing straight into Motion */

import { weeklyTimes } from "../../src/scripts/booking/board.mjs";
import { clockRange, readWyzant, requestMessage, saveWyzant, standingMailto } from "../../src/scripts/booking/board-view.mjs";

// Wednesdays 9:00 to 11:00 AM Chicago for four weeks running, plus a Monday that never repeats.
const weeklyFeed = () => {
  const feed = clone();
  feed.types[0].lengths[1].runs = ["09", "16", "23", "30"].map((day) => [`2026-12-${day}T15:00:00Z`, `2026-12-${day}T16:00:00Z`]);
  feed.types[0].lengths[1].runs.push(["2026-12-14T15:00:00Z", "2026-12-14T16:00:00Z"]);
  return feed;
};

test("weeklyTimes keeps a weekday and time open three or more weeks in a row, judged in the visitor's zone", () => {
  const starts = openStarts(weeklyFeed(), "tutoring-session", 60);
  const times = weeklyTimes(starts, CHI);
  assert.deepEqual(times.map((slot) => [slot.weekday, slot.hour, slot.minute]), [[3, 9, 0], [3, 9, 30], [3, 10, 0]]);
  assert.equal(times[0].first.toISOString(), "2026-12-09T15:00:00.000Z");
  assert.deepEqual(iso(times[0].starts), ["2026-12-09T15:00:00.000Z", "2026-12-16T15:00:00.000Z", "2026-12-23T15:00:00.000Z", "2026-12-30T15:00:00.000Z"]);
  assert.equal(weeklyTimes(starts, CHI, 5).length, 0, "five weeks are not open");
  assert.equal(weeklyTimes(starts.filter((date) => !date.toISOString().startsWith("2026-12-30")), CHI)[0].starts.length, 3, "three weeks are enough");
  const gap = starts.filter((date) => !date.toISOString().startsWith("2026-12-23"));
  assert.equal(weeklyTimes(gap, CHI).length, 0, "a missing week breaks the run");
  // In Tokyo the same starts fall on Thursday at midnight and later.
  assert.deepEqual(weeklyTimes(starts, TOKYO).map((slot) => [slot.weekday, slot.hour]), [[4, 0], [4, 0], [4, 1]]);
});

test("weeklyTimes starts from the earliest run of four, orders Monday first and survives a clock change", () => {
  const at = (text) => new Date(text);
  const starts = [
    at("2026-12-07T23:00:00Z"), at("2026-12-14T23:00:00Z"), at("2026-12-21T23:00:00Z"), at("2026-12-28T23:00:00Z"), // Mondays 5 PM
    at("2026-12-06T15:00:00Z"), at("2026-12-13T15:00:00Z"), at("2026-12-20T15:00:00Z"), at("2026-12-27T15:00:00Z"), at("2027-01-03T15:00:00Z"), // Sundays 9 AM
  ];
  const times = weeklyTimes(starts, CHI);
  assert.deepEqual(times.map((slot) => slot.weekday), [1, 0], "Monday before Sunday");
  assert.equal(times[1].first.toISOString(), "2026-12-06T15:00:00.000Z", "the earliest run");
  assert.equal(times[1].starts.length, 5, "followed for as long as it lasts");
  // March 14, 2027 moves Chicago to daylight time: 9 AM local is 15:00Z before and 14:00Z after.
  const spring = [at("2027-03-03T15:00:00Z"), at("2027-03-10T15:00:00Z"), at("2027-03-17T14:00:00Z"), at("2027-03-24T14:00:00Z")];
  assert.deepEqual(weeklyTimes(spring, CHI).map((slot) => [slot.weekday, slot.hour]), [[3, 9]], "the same clock time across the change");
});

test("Wyzant messages and the standing-time email name the time in the visitor's zone", () => {
  const date = new Date("2026-12-09T18:40:00Z");
  assert.equal(clockRange(date, 60, CHI), "12:40 to 1:40 PM");
  assert.equal(requestMessage(date, 60, CHI), "Could we meet Wednesday, December 9, 12:40 to 1:40 PM Chicago time?");
  assert.equal(requestMessage(date, 90, CHI, { weekly: true }), "Could we meet every Wednesday, 12:40 to 2:10 PM Chicago time, starting December 9?");
  assert.equal(requestMessage(new Date("2026-12-09T16:30:00Z"), 60, CHI), "Could we meet Wednesday, December 9, 10:30 to 11:30 AM Chicago time?");
  const mail = standingMailto("ian@example.com", date, 60, CHI);
  assert.match(mail, /^mailto:ian@example\.com\?subject=A%20standing%20weekly%20time&body=/);
  const body = decodeURIComponent(mail.split("body=")[1]);
  assert.match(body, /first lesson on Wednesday, December 9 at 12:40 PM\. Could we keep Wednesdays, 12:40 to 1:40 PM Chicago time, as a standing weekly time\?/);
  assert.equal(standingMailto("", date, 60, CHI), "");
  assert.equal(standingMailto("not an address?cc=x@y", date, 60, CHI), "", "only a plain address");
});

test("?via=wyzant marks a Wyzant link and defaults to a tutoring session", () => {
  assert.deepEqual(deepLink("?via=wyzant"), { typeId: "tutoring-session", minutes: undefined, wyzant: true });
  assert.deepEqual(deepLink("?for=tutoring&minutes=90&via=Wyzant"), { typeId: "tutoring-session", minutes: 90, wyzant: true });
  assert.deepEqual(deepLink("?for=intro&via=wyzant"), { typeId: "tutoring-intro", minutes: undefined, wyzant: true });
  assert.deepEqual(deepLink("?via=other"), { typeId: undefined, minutes: undefined });
});

test("the Wyzant choice is remembered, and storage that refuses is harmless", () => {
  const storage = new Map();
  const store = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  assert.equal(readWyzant(store), null);
  saveWyzant(store, true);
  assert.equal(readWyzant(store), true);
  saveWyzant(store, false);
  assert.equal(readWyzant(store), false);
  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(readWyzant(broken), null);
  saveWyzant(broken, true);
});

const WYZANT_COPY = {
  wyzantHref: "https://www.wyzant.com/Tutors/GA/Smyrna/10212943/",
  email: "ian@example.com",
  types: {
    ...COPY.types,
    "tutoring-session": { ...COPY.types["tutoring-session"], wyzant: true, weekly: true },
  },
};

test("a Wyzant student gets a message to copy and a link to Wyzant in place of Motion", async () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  const storage = new Map();
  const zoneStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const copied = [];
  Object.defineProperty(window.navigator, "clipboard", { value: { writeText: async (text) => { copied.push(text); } }, configurable: true });
  const frames = [];
  try {
    mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: WYZANT_COPY, zoneStorage, openOnChoose: true, loadFrame: (frame, url) => frames.push(url) });
    const box = root.querySelector(".board-wyzant");
    assert.equal(box.hidden, false, "tutoring sessions offer the Wyzant switch");
    assert.equal(box.querySelector("label").textContent, "We already work together on Wyzant");
    assert.equal(root.querySelector(".board-entry-hint").hidden, true, "the switch replaces the plain hint");
    const input = box.querySelector("input");
    input.checked = true;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(storage.get("book-wyzant"), "1", "the choice is remembered");

    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    assert.equal(doc.querySelector('[role="dialog"]'), null, "a Wyzant request never opens Motion");
    assert.deepEqual(frames, []);
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.querySelector(".board-wyzant-message").textContent, "Could we meet Wednesday, December 9, 9:00 to 10:00 AM Chicago time?");
    assert.equal(confirm.querySelector('a[href*="usemotion"]'), null, "no Motion link in the bar");
    const open = confirm.querySelector(".board-confirm-link");
    assert.equal(open.textContent, "Open Wyzant");
    assert.equal(open.getAttribute("href"), WYZANT_COPY.wyzantHref);
    assert.equal(open.getAttribute("target"), "_blank");
    assert.match(confirm.querySelector(".board-confirm-note").textContent, /message to me on Wyzant/);
    const button = confirm.querySelector(".board-confirm-button");
    assert.equal(button.textContent, "Copy message");
    button.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(copied, ["Could we meet Wednesday, December 9, 9:00 to 10:00 AM Chicago time?"]);
    assert.equal(button.textContent, "Copied");

    change(window, root.querySelector('.board-chip input[value="meeting"]'));
    assert.equal(root.querySelector(".board-wyzant").hidden, true, "other meetings have no Wyzant switch");
  } finally {
    window.close();
  }
});

test("a ?via=wyzant link starts the switch on; otherwise the remembered choice holds", () => {
  for (const [options, stored, expected] of [[{ wyzant: true }, null, true], [{}, "1", true], [{}, null, false]]) {
    const { window, root, fallback } = page();
    const storage = new Map(stored ? [["book-wyzant", stored]] : []);
    const zoneStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
    try {
      mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: WYZANT_COPY, zoneStorage, ...options });
      assert.equal(root.querySelector(".board-wyzant input").checked, expected);
    } finally {
      window.close();
    }
  }
});

test("Same time every week lists standing times; choosing one shows the first lesson and the email to keep it", () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  const frames = [];
  try {
    const board = mountBoard({ root, fallback, feed: weeklyFeed(), timeZone: CHI, deviceZone: CHI, now: NOW, copy: WYZANT_COPY, openOnChoose: true, loadFrame: (frame, url) => frames.push(url) });
    const modes = root.querySelector(".board-modes");
    assert.equal(modes.hidden, false);
    assert.equal(root.querySelector(".board-weekly").hidden, true, "single lessons first");
    change(window, modes.querySelector('input[value="weekly"]'));
    const weekly = root.querySelector(".board-weekly");
    assert.equal(weekly.hidden, false);
    assert.equal(root.querySelector(".board-week").hidden, true, "the week gives way to the standing times");
    assert.equal(root.querySelector(".board-soonest").hidden, true);
    assert.deepEqual([...weekly.querySelectorAll(".board-weekly-day h3")].map((node) => node.textContent), ["Wednesdays"], "the Monday never repeats");
    const times = [...weekly.querySelectorAll(".board-weekly-time")];
    assert.deepEqual(times.map((node) => node.firstChild.textContent), ["9:00 AM", "9:30 AM", "10:00 AM"]);
    assert.equal(times[0].getAttribute("aria-label"), "Wednesdays at 9:00 AM, starting Wednesday, December 9, open 4 weeks in a row");

    times[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    assert.equal(board.state.selected, "2026-12-09T15:00:00.000Z", "the first lesson is chosen");
    assert.equal(doc.querySelector('[role="dialog"]'), null, "a standing time stays in the bar");
    const confirm = root.querySelector(".board-confirm");
    assert.equal(confirm.querySelector(".board-confirm-kicker").textContent, "Every week");
    assert.equal(confirm.querySelector(".board-confirm-when").textContent, "Wednesdays, 9:00 to 10:00 AM");
    assert.equal(confirm.querySelector(".board-confirm-first").textContent, "Starting Wednesday, December 9. Open four weeks in a row so far.");
    const book = confirm.querySelector(".board-confirm-button");
    assert.equal(book.textContent.trim(), "Book the first lesson");
    const ask = confirm.querySelector(".board-confirm-link");
    assert.equal(ask.textContent, "Ask to keep it weekly");
    assert.match(ask.getAttribute("href"), /^mailto:ian@example\.com\?/);

    book.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    assert.deepEqual(frames, ["https://app.usemotion.com/meet/ianhelfrich/tutoring-session?date=12-09-2026"]);
    const dialog = doc.querySelector('[role="dialog"]');
    window.dispatchEvent(new window.MessageEvent("message", { origin: MOTION_ORIGIN, data: { type: "MOTION_BOOKING_CREATED" }, source: dialog.querySelector("iframe").contentWindow }));
    assert.equal(confirm.dataset.state, "booked");
    assert.equal(confirm.querySelector('a[href^="mailto:"]').textContent, "Ask to keep it weekly", "the thanks keeps the weekly ask");

    change(window, modes.querySelector('input[value="once"]'));
    assert.equal(root.querySelector(".board-weekly").hidden, true);
    assert.equal(root.querySelector(".board-week").hidden, false);
  } finally {
    window.close();
  }
});

test("with openOnChoose a single time goes straight to Motion, and a time Motion has taken closes the panel", async () => {
  const { window, root, fallback } = page();
  const doc = window.document;
  const frames = [];
  const { fetchImpl } = fakeFetch({
    check: () => answer({ version: 2, check: true, ok: true, available: false, checkedAt: "x" }),
    feed: () => ({ ...clone(), generated: NOW.toISOString() }),
  });
  try {
    const board = mountBoard({ root, fallback, feed: fixture, timeZone: CHI, deviceZone: CHI, now: NOW, copy: COPY, openOnChoose: true, feedUrl: FEED_URL, fetchImpl, clock: () => NOW, checkDelayMs: 0, loadFrame: (frame, url) => frames.push(url) });
    chooseOn(window, root, "2026-12-09T15:00:00.000Z");
    assert.deepEqual(frames, ["https://app.usemotion.com/meet/ianhelfrich/tutoring-session?date=12-09-2026"], "one click opens Motion on that day");
    assert.ok(doc.querySelector('[role="dialog"]'));
    assert.equal(doc.querySelector(".board-dialog-time").textContent, "Your time: Wed, Dec 9, 9:00 AM. Tap it below, then add your name and email.");
    assert.equal(root.querySelector(".board-confirm-button").textContent.trim(), "Continue to confirm", "the bar is still there underneath");
    await settleTicks();
    assert.equal(doc.querySelector('[role="dialog"]'), null, "Motion says the time is gone, so the panel closes");
    assert.equal(root.querySelector(".board-confirm").dataset.state, "taken");
    assert.equal(board.state.selected, null);
  } finally {
    window.close();
  }
});
