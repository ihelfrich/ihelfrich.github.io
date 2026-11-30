import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import {
  buildTimetable, formatUpdated, groupSlotsByDay, isFreshFeed, isValidFeed, loadFeed, localParts, mountTimetable,
  preferHalfHours, slotLabel, weekOf,
} from "../../src/scripts/booking/timetable.mjs";

const fixture = JSON.parse(readFileSync(new URL("../../src/data/booking-fixture.json", import.meta.url), "utf8"));
const P = "https://app.usemotion.com/meet/ianhelfrich/";
const feedWith = (slots, extra = {}) => ({
  version: 1, generated: "2026-12-08T18:00:00Z", ok: true, tz: "America/Chicago", days: 14,
  types: [{ id: "tutoring-session", label: "Tutoring session", minutes: 60, href: `${P}tutoring-session`, slots }],
  ...extra,
});

test("the fixture satisfies the version 1 contract", () => {
  assert.equal(isValidFeed(fixture), true);
  for (const type of fixture.types) {
    for (const slot of type.slots) assert.equal(new Date(slot).getUTCMinutes() % 15, 0, slot);
  }
});

test("feed validation rejects failures, other versions and foreign links", () => {
  assert.equal(isValidFeed(feedWith([])), true);
  assert.equal(isValidFeed({ version: 1, ok: false, generated: "2026-12-08T18:00:00Z", types: [] }), false);
  assert.equal(isValidFeed(feedWith([], { version: 2 })), false);
  assert.equal(isValidFeed(null), false);
  const foreign = feedWith([]);
  foreign.types[0].href = "https://example.com/meet/ianhelfrich/tutoring-session";
  assert.equal(isValidFeed(foreign), false);
  const sneaky = feedWith([]);
  sneaky.types[0].href = `${P}tutoring-session" onclick="x`;
  assert.equal(isValidFeed(sneaky), false);
  assert.equal(isValidFeed(feedWith(["2026-12-09 23:15"])), false);
});

test("slots group by the visitor's calendar day, in order, dropping past times", () => {
  const slots = ["2026-12-10T02:00:00Z", "2026-12-09T23:30:00Z", "2026-12-09T15:00:00Z", "2026-12-08T15:00:00Z"];
  const now = new Date("2026-12-08T18:00:00Z");
  const chicago = groupSlotsByDay(slots, "America/Chicago", now);
  // 02:00Z on Dec 10 is 8:00 PM on Dec 9 in Chicago.
  assert.deepEqual(chicago.map(({ key, times }) => [key, times.map(({ hour, minute }) => `${hour}:${minute}`)]), [
    ["2026-12-09", ["9:0", "17:30", "20:0"]],
  ]);
  const london = groupSlotsByDay(slots, "Europe/London", now);
  assert.deepEqual(london.map(({ key }) => key), ["2026-12-09", "2026-12-10"]);
});

test("a visitor in Asia/Kolkata sees Chicago starts eleven and a half hours later, some on the next date", () => {
  // 9:00 AM and 9:15 AM Chicago on Tuesday, December 8 are 8:30 PM and 8:45 PM in Kolkata;
  // 5:30 PM Chicago is 5:00 AM Wednesday in Kolkata.
  const slots = ["2026-12-08T15:00:00Z", "2026-12-08T15:15:00Z", "2026-12-08T23:30:00Z"];
  const days = groupSlotsByDay(slots, "Asia/Kolkata", new Date("2026-12-01T00:00:00Z"));
  assert.deepEqual(days.map(({ key }) => key), ["2026-12-08", "2026-12-09"]);
  assert.deepEqual(days[0].times.map(({ hour, minute }) => [hour, minute]), [[20, 30], [20, 45]]);
  assert.deepEqual(preferHalfHours(days[0].times).map(({ minute }) => minute), [30]);
  assert.equal(slotLabel(new Date(slots[2]), "Asia/Kolkata", "Tutoring session"), "Wednesday, December 9, 5:00 AM, Tutoring session");
});

test("an off-half start stays when it is the only opening in its stretch of the day", () => {
  // 9:00, 9:15 and 3:15 PM Chicago on Thursday, December 10; busy time at 4:00 PM leaves 3:15 alone.
  const feed = feedWith(["2026-12-10T15:00:00Z", "2026-12-10T15:15:00Z", "2026-12-10T21:15:00Z"]);
  const now = new Date("2026-12-08T18:00:00Z");
  const chicago = buildTimetable(feed, { timeZone: "America/Chicago", now });
  assert.deepEqual(chicago.types[0].days.map(({ key, times }) => [key, times.map(({ text }) => text)]), [
    ["2026-12-10", ["9:00 AM", "3:15 PM"]],
  ]);
  const la = buildTimetable(feed, { timeZone: "America/Los_Angeles", now });
  assert.deepEqual(la.types[0].days[0].times.map(({ text }) => text), ["7:00 AM", "1:15 PM"]);
});

test("only :00 and :30 starts are kept unless a day has none", () => {
  const times = [{ minute: 15 }, { minute: 30 }, { minute: 45 }, { minute: 0 }];
  assert.deepEqual(preferHalfHours(times).map(({ minute }) => minute), [30, 0]);
  const offHalf = [{ minute: 15 }, { minute: 45 }];
  assert.deepEqual(preferHalfHours(offHalf), offHalf);
  assert.deepEqual(preferHalfHours([]), []);
});

test("accessible labels name the full date, time and meeting type", () => {
  const label = slotLabel(new Date("2026-12-09T23:30:00Z"), "America/Chicago", "Tutoring session");
  assert.equal(label, "Wednesday, December 9, 5:30 PM, Tutoring session");
  const ny = slotLabel(new Date("2026-12-09T23:30:00Z"), "America/New_York", "Tutoring session");
  assert.equal(ny, "Wednesday, December 9, 6:30 PM, Tutoring session");
});

test("local days stay correct across the March 2027 daylight-saving change", () => {
  // Chicago springs forward at 2:00 AM on Sunday, March 14, 2027 (UTC-6 to UTC-5).
  const before = new Date("2027-03-13T15:00:00Z"); // 9:00 AM CST Saturday
  const after = new Date("2027-03-15T14:00:00Z"); // 9:00 AM CDT Monday
  assert.deepEqual(localParts(before, "America/Chicago"), { key: "2027-03-13", hour: 9, minute: 0 });
  assert.deepEqual(localParts(after, "America/Chicago"), { key: "2027-03-15", hour: 9, minute: 0 });
  // A late-evening slot on the change date lands on the right day for a Chicago visitor.
  assert.deepEqual(localParts(new Date("2027-03-15T04:30:00Z"), "America/Chicago"), { key: "2027-03-14", hour: 23, minute: 30 });
  // Kolkata has no DST, so the offset to Chicago narrows from 11:30 to 10:30 hours.
  assert.deepEqual(localParts(before, "Asia/Kolkata"), { key: "2027-03-13", hour: 20, minute: 30 });
  assert.deepEqual(localParts(after, "Asia/Kolkata"), { key: "2027-03-15", hour: 19, minute: 30 });
  const days = groupSlotsByDay([before.toISOString(), after.toISOString()], "America/Chicago", new Date("2027-03-01T00:00:00Z"));
  assert.deepEqual(days.map(({ key }) => key), ["2027-03-13", "2027-03-15"]);
});

test("week breaks fall on Mondays", () => {
  assert.equal(weekOf("2026-12-07"), weekOf("2026-12-13"));
  assert.notEqual(weekOf("2026-12-13"), weekOf("2026-12-14"));
  const model = buildTimetable(fixture, { timeZone: "America/Chicago", now: new Date(fixture.generated) });
  const session = model.types.find(({ id }) => id === "tutoring-session");
  const breaks = session.days.filter(({ newWeek }) => newWeek).map(({ key }) => key);
  assert.deepEqual(breaks, ["2026-12-07", "2026-12-14"]);
});

test("the model omits empty days and keeps types with no times", () => {
  const model = buildTimetable(fixture, { timeZone: "America/Chicago", now: new Date(fixture.generated) });
  assert.equal(model.timeZone, "America/Chicago");
  assert.equal(model.updated, formatUpdated(new Date(fixture.generated), "America/Chicago"));
  assert.match(model.updated, /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M$/);
  assert.equal(formatUpdated(new Date("2026-12-08T22:00:00Z"), "America/Los_Angeles"), "Tue, Dec 8, 2:00 PM");
  const session = model.types.find(({ id }) => id === "tutoring-session");
  assert.ok(session.days.length > 0 && session.days.length <= 15);
  for (const day of session.days) {
    assert.ok(day.times.length > 0);
    assert.ok(day.times.some(({ text }) => /:(00|30) /.test(text)), day.key);
  }
  assert.ok(!session.days.some(({ key }) => key === "2026-12-03"), "a fully booked day is omitted");
  assert.deepEqual(model.types.find(({ id }) => id === "meeting").days, []);
});

test("stale feeds are refused", () => {
  const feed = feedWith(["2026-12-10T15:00:00Z"]);
  assert.equal(isFreshFeed(feed, new Date("2026-12-08T20:00:00Z")), true);
  assert.equal(isFreshFeed(feed, new Date("2026-12-09T18:00:00Z")), false);
  assert.equal(isFreshFeed(feed, new Date("2026-12-08T12:00:00Z")), false);
  const window = new Window({ url: "https://ihelfrich.github.io/book/" });
  window.document.body.innerHTML = '<div id="links"></div><div id="tt" hidden></div>';
  const root = window.document.getElementById("tt");
  const fallback = window.document.getElementById("links");
  assert.equal(mountTimetable({ root, fallback, feed, now: new Date("2026-12-09T18:00:00Z") }), false);
  assert.equal(fallback.hidden, false);
  window.close();
});

test("the empty-state sentence reads the feed's horizon", () => {
  const window = new Window({ url: "https://ihelfrich.github.io/book/" });
  window.document.body.innerHTML = '<div id="tt" hidden></div>';
  const root = window.document.getElementById("tt");
  assert.equal(mountTimetable({ root, feed: feedWith([], { days: 21 }), now: new Date("2026-12-08T18:30:00Z") }), true);
  assert.match(root.querySelector(".timetable-empty").textContent, /next 21 days/);
  window.close();
});

test("the DOM layer draws links and leaves the fallback alone when the feed is invalid", () => {
  const window = new Window({ url: "https://ihelfrich.github.io/book/" });
  const { document } = window;
  let binds = 0;
  window.goatcounter = { bind_events: () => { binds += 1; } };
  document.body.innerHTML = '<div id="links">five links</div><div id="tt" hidden></div>';
  const root = document.getElementById("tt");
  const fallback = document.getElementById("links");

  assert.equal(mountTimetable({ root, fallback, feed: { version: 1, ok: false, types: [] } }), false);
  assert.equal(fallback.hidden, false);
  assert.equal(root.hidden, true);

  const details = { [`${P}tutoring-session`]: { detail: "One hour.", event: "booking-tutoring-session" } };
  assert.equal(mountTimetable({ root, fallback, feed: fixture, timeZone: "Asia/Kolkata", now: new Date(fixture.generated), details }), true);
  assert.equal(fallback.hidden, true);
  assert.equal(root.hidden, false);
  assert.match(root.textContent, /Times in Asia\/Kolkata/);
  assert.equal(root.querySelectorAll('input[type="radio"]').length, fixture.types.length);
  const links = [...root.querySelectorAll(".timetable-times a")];
  assert.ok(links.length > 0);
  for (const link of links) {
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("rel"), "noopener");
    assert.ok(link.getAttribute("href").startsWith(P));
    assert.match(link.getAttribute("aria-label"), /^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{1,2}:\d{2} [AP]M, Tutoring intro call, opens Motion in a new tab$/);
  }
  assert.equal(binds, 1, "click events are bound once the timetable is in the page");
  assert.match(root.querySelector("h2").textContent, /start times$/);
  assert.match(root.querySelector(".timetable-note").textContent, /new tab/);

  const meeting = root.querySelector('input[value="meeting"]');
  meeting.checked = true;
  meeting.dispatchEvent(new window.Event("change", { bubbles: true }));
  const empty = root.querySelector(".timetable-empty");
  assert.ok(empty, "a type with no times shows one sentence");
  assert.equal(empty.querySelector("a").getAttribute("href"), `${P}meeting`);
  assert.equal(binds, 2, "links drawn after a type change are bound too");
  window.close();
});

test("loadFeed returns null on timeout, HTTP errors and failed reads", async () => {
  const hang = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
  assert.equal(await loadFeed("https://feed.test/a.json", { timeoutMs: 20, fetchImpl: hang }), null);
  assert.equal(await loadFeed("https://feed.test/a.json", { fetchImpl: async () => ({ ok: false }) }), null);
  const failed = { version: 1, ok: false, generated: "2026-12-08T18:00:00Z", types: [] };
  assert.equal(await loadFeed("https://feed.test/a.json", { fetchImpl: async () => ({ ok: true, json: async () => failed }) }), null);
  assert.equal(await loadFeed("", { fetchImpl: async () => { throw new Error("should not fetch"); } }), null);
  const good = await loadFeed("https://feed.test/a.json", { fetchImpl: async () => ({ ok: true, json: async () => fixture }) });
  assert.equal(good, fixture);
});
