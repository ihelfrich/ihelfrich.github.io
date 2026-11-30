import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyFilters, bandsByDay, expandRuns, isValidBoardFeed, nearestOpen, openStarts, snapStart, weeksOf,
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
