// Booking board for /book: a reducer over the board model (board.mjs) and the DOM layer that
// draws it. One week at a time, one row per day, soft bands where the chosen meeting fits and a
// solid block that follows the pointer along a band. Without a valid, fresh version 2 feed nothing
// here runs and the page keeps its plain Motion links.

import {
  applyFilters, bandsByDay, dropTaken, establishedLength, isFreshFeed, isValidBoardFeed, localParts, nearestOpen, needsRefresh, openStarts,
  nearestStart, pointerTarget, slugOf, stepMsOf, visitorTimeZone, weekOf, weeklyTimes, weeksOf,
} from "./board.mjs";
import { bindClickEvents, formatDay, formatDayShort, formatTime, formatUpdated } from "./timetable.mjs";

const DAY_MS = 864e5;
const dayKeyOfNumber = (dayNumber) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
const addDays = (key, days) => dayKeyOfNumber(Date.parse(`${key}T00:00:00Z`) / DAY_MS + days);

/* Feed and state */

/**
 * A copy of the feed without starts at or before `now`: runs that ended are dropped and a run
 * that has begun starts at its first start on the feed's grid after `now`. The board and its suggestions read
 * only this copy, so nothing in the past can be offered.
 */
export function liveFeed(feed, now = new Date()) {
  const cutoff = now.getTime();
  const STEP_MS = stepMsOf(feed);
  return {
    ...feed,
    types: feed.types.map((type) => ({
      ...type,
      lengths: type.lengths.map((length) => ({
        ...length,
        ...(length.extraStarts && { extraStarts: length.extraStarts.filter(start => Date.parse(start) > cutoff) }),
        runs: length.runs.flatMap(([first, last]) => {
          if (Date.parse(last) <= cutoff) return [];
          if (Date.parse(first) > cutoff) return [[first, last]];
          const next = Math.floor(cutoff / STEP_MS) * STEP_MS + STEP_MS;
          return [[new Date(next).toISOString(), last]];
        }),
      })),
    })),
  };
}

const findType = (feed, typeId) => feed?.types?.find((type) => type.id === typeId);

/** Every open start for the state's type and length, after its filters, in the visitor's zone. */
export function visibleStarts(state) {
  return applyFilters(openStarts(state.feed, state.typeId, state.minutes), state.filters, state.timeZone);
}

/** Date filters for a preset, as YYYY-MM-DD keys in the visitor's zone. "all" sets none. */
export function presetRange(preset, now, timeZone) {
  const today = localParts(now, timeZone).key;
  const monday = weekOf(today);
  if (preset === "this-week") return { from: today, to: dayKeyOfNumber(monday + 6) };
  if (preset === "next-week") return { from: dayKeyOfNumber(monday + 7), to: dayKeyOfNumber(monday + 13) };
  if (preset === "two-weeks") return { from: today, to: dayKeyOfNumber(monday + 13) };
  return {};
}

const weekKeyOf = (date, timeZone) => dayKeyOfNumber(weekOf(localParts(date, timeZone).key));

// Brings week and selection back in line with what is visible. A selection that is no longer
// open is cleared; the week follows the selection, then stays inside the weeks that have starts.
function settle(state, { keepWeek = false } = {}) {
  const starts = visibleStarts(state);
  const selected = state.selected && starts.some((date) => date.toISOString() === state.selected) ? state.selected : null;
  const weeks = weeksOf(starts, state.timeZone);
  let week = state.week;
  if (weeks.length === 0) week = week ?? weekKeyOf(state.now, state.timeZone);
  else if (selected) week = weekKeyOf(new Date(selected), state.timeZone);
  else if (!week || week < weeks[0]) week = weeks[0];
  else if (week > weeks.at(-1)) week = weeks.at(-1);
  else if (!keepWeek && !weeks.includes(week)) week = weeks.find((key) => key > week) ?? weeks.at(-1);
  return { ...state, selected, week };
}

/** The board's first state: the feed's first type at its established length, no filters, no selection. */
export function initialBoardState({ feed, timeZone = visitorTimeZone(), now = new Date(), typeId, minutes } = {}) {
  const live = liveFeed(feed, now);
  const type = findType(live, typeId) ?? live.types[0];
  const length = type.lengths.find((entry) => entry.minutes === minutes) ?? establishedLength(type);
  return settle({
    feed: live, timeZone, now, typeId: type.id, minutes: length.minutes, filters: {}, week: null, selected: null, taken: [],
  });
}

/** Short names a link may use in ?for=, mapped to the feed's type ids. */
export const DEEP_LINK_TYPES = Object.freeze({
  tutoring: "tutoring-session", intro: "tutoring-intro", consulting: "consulting-intro", "job-market": "job-market", other: "meeting",
});

/**
 * The meeting a link asks for: ?for=tutoring|intro|consulting|job-market|other, with an optional
 * &minutes=. Returns {typeId, minutes}, each undefined when absent or unknown. A link Ian sends a
 * Wyzant student carries ?via=wyzant: the result then also has wyzant: true, and the meeting
 * defaults to a tutoring session.
 */
export function deepLink(search = "", hash = "") {
  let params;
  try {
    params = new URLSearchParams(search);
  } catch {
    return {};
  }
  // Older shared URLs used the fallback list's fragment IDs.
  const fragment = hash.replace(/^#/, "");
  const legacyName = Object.entries(DEEP_LINK_TYPES).find(([alias, id]) =>
    fragment === alias || fragment === id)?.[0];
  const name = (params.get("for") ?? legacyName ?? "").trim().toLowerCase();
  const typeId = Object.hasOwn(DEEP_LINK_TYPES, name) ? DEEP_LINK_TYPES[name] : undefined;
  // A length means nothing without a known meeting, so &minutes= is read only with a valid ?for=.
  const raw = typeId ? params.get("minutes") : null;
  const minutes = raw && /^\d{1,3}$/.test(raw.trim()) ? Number(raw.trim()) : undefined;
  if ((params.get("via") ?? "").trim().toLowerCase() === "wyzant") {
    return { typeId: typeId ?? DEEP_LINK_TYPES.tutoring, minutes, wyzant: true };
  }
  return { typeId, minutes };
}

/**
 * State is {typeId, minutes, filters, week, selected, taken} plus the feed, zone and clock it is
 * read against. Actions: type, length, filter, clearFilters, week, select, feed, jump (show one
 * suggested start: its length, without filters that hide it, chosen), and taken (Motion has just
 * refused {slug, start}: it leaves this feed and every later one).
 */
export function boardReducer(state, action) {
  switch (action?.type) {
    case "type": {
      const type = findType(state.feed, action.typeId);
      if (!type) return state;
      return settle({ ...state, typeId: type.id, minutes: establishedLength(type).minutes, selected: null });
    }
    case "length": {
      if (!findType(state.feed, state.typeId)?.lengths.some((length) => length.minutes === action.minutes)) return state;
      return settle({ ...state, minutes: action.minutes });
    }
    case "filter": {
      const filters = { ...state.filters, ...action.filters };
      for (const [key, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) delete filters[key];
      }
      return settle({ ...state, filters, week: null });
    }
    case "clearFilters":
      return settle({ ...state, filters: {} }, { keepWeek: true });
    case "week": {
      const weeks = weeksOf(visibleStarts(state), state.timeZone);
      if (weeks.length === 0 || !state.week) return state;
      let week = action.week ?? addDays(state.week, 7 * (Math.sign(action.delta) || 0));
      if (week < weeks[0]) week = weeks[0];
      if (week > weeks.at(-1)) week = weeks.at(-1);
      return week === state.week ? state : { ...state, week };
    }
    case "select": {
      if (action.start === null) return { ...state, selected: null };
      const iso = new Date(action.start).toISOString();
      if (!visibleStarts(state).some((date) => date.toISOString() === iso)) return state;
      return { ...state, selected: iso, week: weekKeyOf(new Date(iso), state.timeZone) };
    }
    case "feed": {
      if (!isValidBoardFeed(action.feed)) return state;
      const now = action.now ?? state.now;
      const feed = dropTaken(liveFeed(action.feed, now), state.taken ?? []);
      const type = findType(feed, state.typeId) ?? feed.types[0];
      const minutes = type.lengths.some((length) => length.minutes === state.minutes) ? state.minutes : establishedLength(type).minutes;
      return settle({ ...state, feed, now, typeId: type.id, minutes }, { keepWeek: true });
    }
    case "taken": {
      if (typeof action.slug !== "string" || !Number.isFinite(Date.parse(action.start))) return state;
      const entry = { slug: action.slug, start: new Date(action.start).toISOString() };
      const taken = [...(state.taken ?? []), entry];
      const cleared = state.selected === entry.start ? null : state.selected;
      return settle({ ...state, taken, feed: dropTaken(state.feed, [entry]), selected: cleared }, { keepWeek: true });
    }
    case "zone": {
      if (!isZone(action.timeZone) || action.timeZone === state.timeZone) return state;
      // A date preset names days in the visitor's zone, so it is worked out again for the new one.
      let filters = state.filters;
      if (["this-week", "next-week", "two-weeks"].includes(filters.preset)) {
        filters = { ...filters, ...presetRange(filters.preset, state.now, action.timeZone) };
      }
      return settle({ ...state, timeZone: action.timeZone, filters, week: null });
    }
    case "jump": {
      if (!findType(state.feed, state.typeId)?.lengths.some((length) => length.minutes === action.minutes)) return state;
      const iso = new Date(action.start).toISOString();
      let next = { ...state, minutes: action.minutes };
      if (!visibleStarts(next).some((date) => date.toISOString() === iso)) next = { ...next, filters: {} };
      return boardReducer(settle(next), { type: "select", start: iso });
    }
    default:
      return state;
  }
}

/* Labels */

const minutesOfDay = (date, timeZone) => {
  const { hour, minute } = localParts(date, timeZone);
  return hour * 60 + minute;
};

const dropPeriod = (text) => text.replace(/\s?[AP]M$/, "");

/** "Wednesday December 9, 5:30 PM, 60 minutes": the spoken name of one start. */
export function startLabel(date, minutes, timeZone) {
  const day = formatDay(localParts(date, timeZone).key).replace(",", "");
  return `${day}, ${formatTime(date, timeZone)}, ${minutes} minutes`;
}

/** "Wednesday, December 9, 5:30 to 6:30 PM". */
export function timeRange(date, minutes, timeZone) {
  const end = new Date(date.getTime() + minutes * 6e4);
  const from = formatTime(date, timeZone);
  const to = formatTime(end, timeZone);
  const samePeriod = from.slice(-2) === to.slice(-2) && localParts(date, timeZone).key === localParts(end, timeZone).key;
  return `${formatDay(localParts(date, timeZone).key)}, ${samePeriod ? dropPeriod(from) : from} to ${to}`;
}

const formatWeek = (monday) => {
  const sunday = addDays(monday, 6);
  const fmt = (key, options) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${key}T12:00:00Z`));
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return `${fmt(monday, { month: "long", day: "numeric" })} to ${sameMonth ? fmt(sunday, { day: "numeric" }) : fmt(sunday, { month: "long", day: "numeric" })}`;
};

const formatHour = (minutes) => {
  const hour = Math.floor(minutes / 60) % 24;
  if (hour === 0) return "Midnight";
  if (hour === 12) return "Noon";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
};

const SHORT_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * "Mon, Tue, Thu–Sun": the days of a week (offsets from Monday, 0 to 6) named in one quiet line.
 * Three or more days in a row become a range; two stay as a pair.
 */
export function foldDays(offsets) {
  const sorted = [...new Set(offsets)].filter((n) => n >= 0 && n <= 6).sort((a, b) => a - b);
  const runs = [];
  for (const offset of sorted) {
    const run = runs.at(-1);
    if (run && offset === run.at(-1) + 1) run.push(offset);
    else runs.push([offset]);
  }
  return runs.map((run) => (run.length >= 3
    ? `${SHORT_WEEKDAYS[run[0]]}–${SHORT_WEEKDAYS[run.at(-1)]}`
    : run.map((n) => SHORT_WEEKDAYS[n]).join(", "))).join(", ");
}

/** How many filters are on: a date range counts once, each time of day and weekday once. */
export function activeFilterCount(filters = {}) {
  const dates = filters.preset || filters.from || filters.to ? 1 : 0;
  return dates + (filters.parts?.length ?? 0) + (filters.weekdays?.length ?? 0);
}

/**
 * The first `count` visible starts across every week, at least 30 minutes apart: the soonest
 * openings. The spacing keeps a 15-minute feed from filling the row with one stretch.
 */
export function soonestStarts(state, count = 5) {
  const picked = [];
  for (const date of visibleStarts(state)) {
    if (picked.length === count) break;
    if (picked.length && date - picked.at(-1) < 30 * 6e4) continue;
    picked.push(date);
  }
  return picked;
}

/** Hour span for a week: whole hours covering every visible meeting, at least six hours wide. */
export function hourSpan(starts, minutes, timeZone) {
  if (starts.length === 0) return { from: 9 * 60, to: 17 * 60 };
  let from = Infinity;
  let to = -Infinity;
  for (const date of starts) {
    const at = minutesOfDay(date, timeZone);
    from = Math.min(from, at);
    to = Math.max(to, Math.min(24 * 60, at + minutes));
  }
  from = Math.floor(from / 60) * 60;
  to = Math.ceil(to / 60) * 60;
  while (to - from < 6 * 60) {
    if (from > 0) from -= 60;
    if (to - from < 6 * 60 && to < 24 * 60) to += 60;
  }
  return { from, to };
}

/** "1 hour", "2 hours", "45 minutes": a length as the confirm bar names it. */
export function lengthWords(minutes) {
  if (minutes === 60) return "1 hour";
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  return `${minutes} minutes`;
}

/** "45 min", "1 hour", "2 hours": a length on its button. */
export function lengthShort(minutes) {
  if (minutes === 60) return "1 hour";
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  return `${minutes} min`;
}

const HOUR_WORDS = ["", "one", "two", "three", "four"];
/** "one-hour", "two-hour", "45-minute": a length before a noun. */
export function lengthAdjective(minutes) {
  if (minutes % 60 === 0 && HOUR_WORDS[minutes / 60]) return `${HOUR_WORDS[minutes / 60]}-hour`;
  return `${minutes}-minute`;
}

/**
 * A visitor's zone in friendly words: {name: "Chicago time", abbreviation: "CST"}. Zones without a
 * city (UTC, Etc/...) fall back to their abbreviation or "your time zone"; never a raw IANA id.
 */
export function zoneName(timeZone, date = new Date()) {
  let abbreviation = "";
  try {
    abbreviation = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  } catch {
    abbreviation = "";
  }
  const parts = String(timeZone ?? "").split("/");
  const city = parts.length > 1 && parts[0] !== "Etc" ? parts.at(-1).replace(/_/g, " ") : "";
  if (city) return { name: `${city} time`, abbreviation };
  return { name: abbreviation || "your time zone", abbreviation: "" };
}

/** "Chicago (CST)", "Paris (CET)", "UTC": a zone as the zone chip and chooser name it. */
export function zoneShort(timeZone, date = new Date()) {
  const { name, abbreviation } = zoneName(timeZone, date);
  const city = name.replace(/ time$/, "");
  return abbreviation && abbreviation !== city ? `${city} (${abbreviation})` : city;
}

/** Ian's own zone (St. Louis keeps Central time). */
export const IAN_ZONE = "America/Chicago";
const ZONE_KEY = "book-zone";

/** Zones offered in the chooser, besides the device's own. */
export const COMMON_ZONES = Object.freeze([
  "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York",
  "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Europe/Athens", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore",
  "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland",
]);

/** True for an IANA zone this browser can format. */
export function isZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The zone the visitor chose earlier (localStorage), or null. Blocked storage reads as none. */
export function readZone(storage) {
  try {
    const value = storage?.getItem(ZONE_KEY);
    return isZone(value) ? value : null;
  } catch {
    return null;
  }
}

/** Remembers the visitor's zone. Storage that refuses is ignored. */
export function saveZone(storage, timeZone) {
  try {
    if (isZone(timeZone)) storage?.setItem(ZONE_KEY, timeZone);
  } catch {
    // The choice still holds for this page view.
  }
}

/**
 * "5:30 PM your time · 4:30 PM for Ian", or "" when the visitor's zone shows the same time as
 * Ian's. Weekdays are added when the two fall on different days.
 */
export function dualTime(date, timeZone) {
  const yours = formatTime(date, timeZone);
  const his = formatTime(date, IAN_ZONE);
  const yourDay = localParts(date, timeZone).key;
  const hisDay = localParts(date, IAN_ZONE).key;
  if (yours === his && yourDay === hisDay) return "";
  if (yourDay === hisDay) return `${yours} your time · ${his} for Ian`;
  const weekday = (key) => formatDayShort(key).split(",")[0];
  return `${weekday(yourDay)} ${yours} your time · ${weekday(hisDay)} ${his} for Ian`;
}

/* Motion handoff */

/** The only origin whose booking message the page believes. */
export const MOTION_ORIGIN = "https://app.usemotion.com";

/**
 * "12-09-2026": the day of a start as Motion's booking page reads its ?date parameter. The page
 * swaps the dashes for slashes and matches LL/dd/yyyy against days it formats in the browser's own
 * zone, so `timeZone` must be the device's zone, whatever zone the board shows.
 */
export function motionDate(date, timeZone) {
  const [year, month, day] = localParts(date, timeZone).key.split("-");
  return `${month}-${day}-${year}`;
}

/** A Motion link that opens on the day of `date` (in the device's `timeZone`). */
export function motionHref(href, date, timeZone) {
  const url = new URL(href);
  url.searchParams.set("date", motionDate(date, timeZone));
  return url.href;
}

/** True only for Motion's booking-created message sent from Motion's own origin. */
export function isBookingMessage(event) {
  return event?.origin === MOTION_ORIGIN && event?.data?.type === "MOTION_BOOKING_CREATED";
}

/** "Wed, Dec 9, 5:30 PM". */
export function shortWhen(date, timeZone) {
  return `${formatDayShort(localParts(date, timeZone).key)}, ${formatTime(date, timeZone)}`;
}

/* Wyzant requests and standing weekly times */

/** "12:40 to 1:40 PM": a meeting's clock times, without its day. */
export function clockRange(date, minutes, timeZone) {
  return timeRange(date, minutes, timeZone).slice(formatDay(localParts(date, timeZone).key).length + 2);
}

/** ["Wednesday", "December 9"]: the weekday and date of a start in the visitor's zone. */
const dayParts = (date, timeZone) => {
  const [weekday, ...rest] = formatDay(localParts(date, timeZone).key).split(", ");
  return [weekday, rest.join(", ")];
};

/**
 * The message a Wyzant student sends to ask for a time: "Could we meet Wednesday, December 9,
 * 12:40 to 1:40 PM Chicago time?", or for a standing time "Could we meet every Wednesday, 12:40 to
 * 1:40 PM Chicago time, starting December 9?".
 */
export function requestMessage(date, minutes, timeZone, { weekly = false } = {}) {
  const zone = zoneName(timeZone, date).name;
  if (!weekly) return `Could we meet ${timeRange(date, minutes, timeZone)} ${zone}?`;
  const [weekday, day] = dayParts(date, timeZone);
  return `Could we meet every ${weekday}, ${clockRange(date, minutes, timeZone)} ${zone}, starting ${day}?`;
}

/** A mailto link asking Ian to keep a weekly time, starting from the lesson at `date`; "" without an address. */
export function standingMailto(email, date, minutes, timeZone) {
  if (typeof email !== "string" || !/^[^\s@?&]+@[^\s@?&]+$/.test(email)) return "";
  const [weekday, day] = dayParts(date, timeZone);
  const zone = zoneName(timeZone, date).name;
  const body = [
    "Hi Dr. Helfrich,",
    "",
    `I'm booking a first lesson on ${weekday}, ${day} at ${formatTime(date, timeZone)}. Could we keep ${weekday}s, ${clockRange(date, minutes, timeZone)} ${zone}, as a standing weekly time?`,
    "",
    "Thank you,",
    "",
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent("A standing weekly time")}&body=${encodeURIComponent(body)}`;
}

const WYZANT_KEY = "book-wyzant";

/** Whether this visitor said earlier that they work with Ian through Wyzant; null when unknown. */
export function readWyzant(storage) {
  try {
    const value = storage?.getItem(WYZANT_KEY);
    return value === "1" ? true : value === "0" ? false : null;
  } catch {
    return null;
  }
}

/** Remembers the Wyzant choice. Storage that refuses is ignored. */
export function saveWyzant(storage, on) {
  try {
    storage?.setItem(WYZANT_KEY, on ? "1" : "0");
  } catch {
    // The choice still holds for this visit.
  }
}

/**
 * How many weeks in a row a standing time must be open. Tutoring-session links look six weeks
 * ahead (Motion's "2 months" range, shown for 42 days since December 4, 2026), so a first lesson
 * anywhere in the next three weeks can still show four weeks in a row.
 */
export const WEEKLY_WEEKS = 4;
const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six"];
const countWords = (count) => COUNT_WORDS[count] ?? String(count);

/* DOM layer */

const PARTS = [["morning", "Morning", "before noon"], ["afternoon", "Afternoon", "noon to 5 PM"], ["evening", "Evening", "after 5 PM"]];
const WEEKDAYS = [[1, "Mo", "Monday"], [2, "Tu", "Tuesday"], [3, "We", "Wednesday"], [4, "Th", "Thursday"], [5, "Fr", "Friday"], [6, "Sa", "Saturday"], [0, "Su", "Sunday"]];
const PRESETS = [["this-week", "This week"], ["next-week", "Next week"], ["two-weeks", "Next two weeks"], ["all", "All weeks"], ["custom", "Custom range"]];

let boardCount = 0;
const SVG_NS = "http://www.w3.org/2000/svg";

function element(doc, tag, attributes = {}, text) {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(name, value === true ? "" : String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

/** How long the first feed request may take. Apps Script often needs 2 to 4 seconds to wake. */
export const FEED_TIMEOUT_MS = 6000;
const FEED_CACHE_KEY = "book-feed-v2";

/** The last good feed kept in `storage` (sessionStorage), or null when missing, invalid or stale. */
export function readCachedFeed(storage, now = new Date()) {
  try {
    const raw = storage?.getItem(FEED_CACHE_KEY);
    if (!raw) return null;
    const feed = JSON.parse(raw);
    return isValidBoardFeed(feed) && isFreshFeed(feed, now) ? feed : null;
  } catch {
    return null;
  }
}

/** Keeps a good feed for the next page view in this tab. Storage that refuses is ignored. */
export function writeCachedFeed(storage, feed) {
  try {
    if (isValidBoardFeed(feed)) storage?.setItem(FEED_CACHE_KEY, JSON.stringify(feed));
  } catch {
    // Private windows and full storage only lose the head start.
  }
}

/**
 * Watches the plain links for real use: a click, or focus that arrives from the keyboard. A
 * pointer passing over them does not count, so a resting mouse cannot keep the board away.
 * Returns a function that reports whether the visitor has engaged.
 */
export function watchEngagement(fallback) {
  if (!fallback) return () => false;
  const doc = fallback.ownerDocument;
  let engaged = false;
  let keyboard = false;
  doc.addEventListener("keydown", () => { keyboard = true; }, true);
  doc.addEventListener("pointerdown", () => { keyboard = false; }, true);
  fallback.addEventListener("click", () => { engaged = true; }, true);
  fallback.addEventListener("focusin", () => { if (keyboard) engaged = true; });
  return () => engaged;
}

/** What a screen reader hears while the feed loads. The inline script in book.astro says the same. */
export const LOADING_TEXT = "Loading open times…";

/** Shows a quiet outline of the board in `root` while the feed loads, and hides the links. */
export function showSkeleton(root, fallback) {
  const doc = root.ownerDocument;
  if (!root.querySelector(".board-skeleton")) {
    const skeleton = element(doc, "div", { class: "board-skeleton", "aria-hidden": "true" });
    for (let row = 0; row < 6; row += 1) skeleton.append(element(doc, "span", { class: "board-skeleton-row" }));
    root.replaceChildren(skeleton);
  }
  if (!root.querySelector("[data-loading-text]")) root.append(element(doc, "p", { class: "sr-only", "data-loading-text": true }, LOADING_TEXT));
  root.setAttribute("aria-busy", "true");
  root.hidden = false;
  if (fallback) fallback.hidden = true;
}

function showLinks(root, fallback) {
  root.removeAttribute("aria-busy");
  root.hidden = true;
  if (fallback) fallback.hidden = false;
}

/**
 * Starts the board. A fresh feed cached earlier in this tab draws at once and is refreshed in the
 * background; otherwise a skeleton shows while the feed loads for up to `timeoutMs`. The plain
 * links return only when the feed fails, is invalid or stale, or the visitor has already used them.
 * Other options pass through to mountBoard. Resolves to the board controller, or null.
 */
export async function bootBoard({
  root, fallback, feedUrl, storage, fetchImpl, clock = () => new Date(), timeoutMs = FEED_TIMEOUT_MS, engaged = () => false, ...options
}) {
  if (!root) return null;
  root.removeAttribute("data-loading");
  const load = () => loadBoardFeed(feedUrl, { timeoutMs, ...(fetchImpl ? { fetchImpl } : {}) });
  const cached = readCachedFeed(storage, clock());
  if (cached && !engaged()) {
    const controller = mountBoard({ ...options, root, fallback, feed: cached, now: clock(), feedUrl, fetchImpl, clock });
    if (controller) {
      root.removeAttribute("aria-busy");
      const seq = controller.ticket();
      const fresh = await load();
      const at = clock();
      if (fresh && isFreshFeed(fresh, at)) {
        writeCachedFeed(storage, fresh);
        controller.dispatch({ type: "feed", feed: fresh, now: at, seq });
      }
      return controller;
    }
  }
  if (engaged()) {
    showLinks(root, fallback);
    return null;
  }
  showSkeleton(root, fallback);
  const feed = await load();
  const at = clock();
  if (!feed || !isFreshFeed(feed, at) || engaged()) {
    showLinks(root, fallback);
    return null;
  }
  writeCachedFeed(storage, feed);
  const controller = mountBoard({ ...options, root, fallback, feed, now: at, feedUrl, fetchImpl, clock });
  if (!controller) showLinks(root, fallback);
  else root.removeAttribute("aria-busy");
  return controller || null;
}

/** Fetches and validates the version 2 feed; resolves to null on any failure, including the timeout. */
export async function loadBoardFeed(url, { timeoutMs = FEED_TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}) {
  if (!url || typeof fetchImpl !== "function") return null;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller?.signal, cache: "no-store", credentials: "omit" });
    if (!response.ok) return null;
    const feed = await response.json();
    return isValidBoardFeed(feed) ? feed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks the feed's live check (?v=2&check=<slug>&start=<ISO>) whether Motion still offers a start.
 * Resolves true or false from a well-formed answer, and null on a failure, a timeout or anything
 * malformed, in which case the caller changes nothing.
 */
export async function checkStart(feedUrl, slug, start, { timeoutMs = 5000, fetchImpl = globalThis.fetch } = {}) {
  if (!feedUrl || typeof fetchImpl !== "function" || !/^[a-z0-9-]+$/.test(slug ?? "")) return null;
  let url;
  try {
    url = new URL(feedUrl);
  } catch {
    return null;
  }
  url.searchParams.set("v", "2");
  url.searchParams.set("check", slug);
  url.searchParams.set("start", start);
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => { controller?.abort(); resolve(null); }, timeoutMs); });
  const ask = (async () => {
    const response = await fetchImpl(url.href, { signal: controller?.signal, cache: "no-store", credentials: "omit" });
    if (!response.ok) return null;
    const body = await response.json();
    if (!body || body.version !== 2 || body.check !== true || body.ok !== true || typeof body.available !== "boolean") return null;
    return body.available;
  })().catch(() => null);
  try {
    return await Promise.race([ask, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Draws the board into `root` and hides `fallback`. `copy.intro` is an optional opening sentence;
 * `copy.types` maps a feed type id to
 * {label, noun (the proper name used in sentences, defaulting to label), detail, hint, events:
 * {minutes: event name}, wyzant: true where Wyzant students may ask for a time instead of booking,
 * weekly: true where a standing weekly time can be found}. `copy.wyzantHref` is Ian's Wyzant page
 * and `copy.email` his address. `wyzant` starts the Wyzant choice on (a ?via=wyzant link); without
 * it the visitor's remembered choice holds. With `openOnChoose`, choosing a single time opens
 * Motion's panel at once.
 * Returns a controller ({dispatch, state}) when drawn, or false when the feed is invalid or stale,
 * leaving the page untouched.
 */
export function mountBoard({
  root, fallback, feed, timeZone = visitorTimeZone(), now = new Date(), copy = {}, feedUrl, timeoutMs = FEED_TIMEOUT_MS, fetchImpl, clock = () => new Date(),
  checkTimeoutMs = 5000, checkDelayMs = 400, checksPerMinute = 3, deviceZone = visitorTimeZone(), loadFrame,
  zoneStorage, onZone, typeId, minutes, wyzant, openOnChoose = false,
}) {
  if (!root || !isValidBoardFeed(feed) || !isFreshFeed(feed, now)) return false;
  let controller;
  try {
    controller = renderBoard(root, initialBoardState({ feed, timeZone, now, typeId, minutes }), {
      copy, generated: new Date(feed.generated), days: feed.days, feedUrl, timeoutMs, checkTimeoutMs, fetchImpl, clock, checkDelayMs, checksPerMinute, deviceZone, loadFrame, zoneStorage, onZone,
      wyzant, openOnChoose,
    });
  } catch {
    root.replaceChildren();
    root.hidden = true;
    return false;
  }
  root.hidden = false;
  if (fallback) fallback.hidden = true;
  bindClickEvents(root.ownerDocument);
  if (feedUrl) watchFreshness({ root, fallback, controller, feedUrl, timeoutMs, fetchImpl, clock });
  return controller;
}

// When the tab becomes visible again, refetches the feed if the Chicago date has changed since
// the board was drawn or the feed is over 30 minutes old. A failed refresh keeps the board
// unless its feed has gone stale, in which case the plain links return.
function watchFreshness({ root, fallback, controller, feedUrl, timeoutMs, fetchImpl, clock }) {
  const doc = root.ownerDocument;
  let busy = false;
  doc.addEventListener("visibilitychange", async () => {
    if (doc.visibilityState !== "visible" || busy) return;
    const now = clock();
    if (!needsRefresh(controller.drawnAt, controller.generated, now)) return;
    busy = true;
    try {
      const seq = controller.ticket();
      const fresh = await loadBoardFeed(feedUrl, { timeoutMs, ...(fetchImpl ? { fetchImpl } : {}) });
      const at = clock();
      if (fresh && isFreshFeed(fresh, at)) {
        // A refetch started later may already have drawn a newer feed; this one then stands down.
        if (controller.dispatch({ type: "feed", feed: fresh, now: at, seq }) === false) return;
        root.hidden = false;
        if (fallback) fallback.hidden = true;
      } else if (!isFreshFeed({ generated: controller.generated }, at)) {
        root.hidden = true;
        if (fallback) fallback.hidden = false;
      }
    } finally {
      busy = false;
    }
  });
}


function renderBoard(root, initial, {
  copy, generated, days, feedUrl, timeoutMs = FEED_TIMEOUT_MS, checkTimeoutMs = 5000, fetchImpl, clock = () => new Date(), checkDelayMs = 400, checksPerMinute = 3,
  deviceZone = visitorTimeZone(), loadFrame = (frame, url) => { frame.src = url; }, zoneStorage, onZone,
  wyzant, openOnChoose = false,
}) {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const id = `board-${(boardCount += 1)}`;
  let state = initial;
  const typeCopy = (typeId) => {
    const fromFeed = findType(state.feed, typeId);
    const extra = copy.types?.[typeId] ?? {};
    const label = extra.label ?? fromFeed?.label ?? typeId;
    return {
      label, noun: extra.noun ?? label, detail: extra.detail ?? "", hint: extra.hint ?? "", events: extra.events ?? {},
      wyzant: extra.wyzant === true && typeof copy.wyzantHref === "string", weekly: extra.weekly === true,
    };
  };
  // Wyzant students ask for a time on Wyzant instead of booking here; the choice is remembered.
  let wyzantOn = typeof wyzant === "boolean" ? wyzant : readWyzant(zoneStorage) ?? false;
  if (wyzant === true) saveWyzant(zoneStorage, true);
  const wyzantActive = () => wyzantOn && typeCopy(state.typeId).wyzant;
  // "Same time every week" lists standing times in place of the week.
  let weeklyOn = false;
  const weeklyActive = () => weeklyOn && typeCopy(state.typeId).weekly;
  const lengthOf = () => findType(state.feed, state.typeId).lengths.find((length) => length.minutes === state.minutes);
  const feedDays = Number.isInteger(days) && days > 0 ? days : 28;

  const sectionLabel = (text, attributes = {}, tag = "p") => element(doc, tag, { class: "board-label", ...attributes }, text);
  const chevron = (path) => {
    const svg = doc.createElementNS(SVG_NS, "svg");
    for (const [name, value] of Object.entries({ viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", "stroke-width": "1.4", "aria-hidden": "true", focusable: "false" })) svg.setAttribute(name, value);
    const line = doc.createElementNS(SVG_NS, "path");
    line.setAttribute("d", path);
    svg.append(line);
    return svg;
  };

  root.replaceChildren();
  const board = element(doc, "div", { class: "board" });
  const spread = element(doc, "div", { class: "board-spread" });

  // The index of meeting types; the chosen entry unfolds its detail and lengths.
  const index = element(doc, "section", { class: "board-index", "aria-labelledby": `${id}-index` });
  index.append(sectionLabel("What we’ll talk about", { id: `${id}-index` }, "h2"));
  const types = element(doc, "fieldset", { class: "board-types" });
  types.append(element(doc, "legend", { class: "sr-only" }, "What would you like to meet about?"));
  const chips = element(doc, "ol", { class: "board-chips" });
  const entries = new Map();
  state.feed.types.forEach((type) => {
    const info = typeCopy(type.id);
    const entry = element(doc, "li", { class: "board-entry", "data-type": type.id });
    const chip = element(doc, "label", { class: "board-chip" });
    const mins = element(doc, "span", { class: "board-mins" });
    chip.append(
      element(doc, "input", { type: "radio", name: `${id}-type`, value: type.id }),
      element(doc, "span", { class: "board-entry-title" }, info.label),
      mins,
    );
    entry.append(chip);
    chips.append(entry);
    entries.set(type.id, { entry, mins });
  });
  types.append(chips);
  index.append(types);
  const more = element(doc, "div", { class: "board-entry-more" });
  const detail = element(doc, "p", { class: "board-detail" });
  const lengths = element(doc, "fieldset", { class: "board-lengths" });
  const entryHint = element(doc, "p", { class: "board-entry-hint" });
  const wyzantBox = element(doc, "div", { class: "board-wyzant" });
  const wyzantInput = element(doc, "input", { type: "checkbox", id: `${id}-wyzant`, "aria-describedby": `${id}-wyzant-note` });
  const wyzantLabel = element(doc, "label", { for: `${id}-wyzant` }, "We already work together on Wyzant");
  const wyzantNote = element(doc, "p", { class: "board-wyzant-note", id: `${id}-wyzant-note` });
  wyzantBox.append(wyzantInput, wyzantLabel, wyzantNote);
  more.append(detail, entryHint, wyzantBox, lengths);

  // The sheet: filters, week head, the week itself.
  const sheet = element(doc, "section", { class: "board-sheet", "aria-labelledby": `${id}-sheet` });
  sheet.append(sectionLabel("Choose a time", { id: `${id}-sheet` }));

  const filters = element(doc, "div", { class: "board-filters", id: `${id}-filters` });
  // On phones the filters fold behind one button that counts the active ones.
  const filterToggle = element(doc, "button", { type: "button", class: "board-filter-toggle", "aria-expanded": "false", "aria-controls": `${id}-filters` }, "Filters");
  const dates = element(doc, "fieldset", { class: "board-filter" });
  dates.append(element(doc, "legend", { class: "board-legend" }, "Dates"));
  const presets = element(doc, "div", { class: "board-toggles" });
  for (const [value, label] of PRESETS) {
    const option = element(doc, "label", { class: "board-toggle" });
    option.append(element(doc, "input", { type: "radio", name: `${id}-dates`, value }), element(doc, "span", {}, label));
    presets.append(option);
  }
  const custom = element(doc, "div", { class: "board-custom", hidden: true });
  const fromInput = element(doc, "input", { type: "date", "aria-label": "From" });
  const toInput = element(doc, "input", { type: "date", "aria-label": "To" });
  const fromLabel = element(doc, "label", {}, "From ");
  fromLabel.append(fromInput);
  const toLabel = element(doc, "label", {}, "To ");
  toLabel.append(toInput);
  custom.append(fromLabel, toLabel);
  dates.append(presets, custom);

  const toggleGroup = (legend, items, key) => {
    const group = element(doc, "fieldset", { class: "board-filter" });
    group.append(element(doc, "legend", { class: "board-legend" }, legend));
    const row = element(doc, "div", { class: "board-toggles" });
    for (const [value, label, spoken] of items) {
      const button = element(doc, "button", { type: "button", class: "board-toggle", "aria-pressed": "false", "data-key": key, "data-value": value, title: spoken }, label);
      if (spoken && spoken !== label) button.setAttribute("aria-label", key === "parts" ? `${label}, ${spoken}` : spoken);
      row.append(button);
    }
    group.append(row);
    return group;
  };
  const parts = toggleGroup("Time of day", PARTS, "parts");
  const weekdays = toggleGroup("Days", WEEKDAYS, "weekdays");
  const clear = element(doc, "button", { type: "button", class: "board-clear", hidden: true }, "Clear filters");
  filters.append(dates, parts, weekdays, clear);

  const head = element(doc, "div", { class: "board-head" });
  const prev = element(doc, "button", { type: "button", class: "board-page", "aria-label": "Previous week" });
  prev.append(chevron("M10 3 5 8l5 5"));
  const next = element(doc, "button", { type: "button", class: "board-page", "aria-label": "Next week" });
  next.append(chevron("m6 3 5 5-5 5"));
  const headTitle = element(doc, "div", { class: "board-head-title" });
  const weekTitle = element(doc, "h2", { class: "board-week-title", "aria-live": "polite" });
  const weekSub = element(doc, "p", { class: "board-week-sub" });
  // The zone chip: which zone the times are in, and a small chooser to change it.
  const zoneLine = element(doc, "p", { class: "board-zone" });
  const zoneText = element(doc, "span", { class: "board-zone-text" });
  const zoneChange = element(doc, "button", { type: "button", class: "board-zone-change", "aria-expanded": "false", "aria-controls": `${id}-zones` }, "Change");
  zoneLine.append(zoneText, " · ", zoneChange);
  const zoneChooser = element(doc, "div", { class: "board-zone-chooser", id: `${id}-zones`, hidden: true });
  const zoneSelect = element(doc, "select", { id: `${id}-zone-select` });
  const zoneLabel = element(doc, "label", { for: `${id}-zone-select` }, "Show times in");
  zoneChooser.append(zoneLabel, zoneSelect);
  const zoneOptions = [deviceZone, ...COMMON_ZONES.filter((zone) => zone !== deviceZone)].filter(isZone);
  if (!zoneOptions.includes(state.timeZone)) zoneOptions.splice(1, 0, state.timeZone);
  for (const zone of zoneOptions) {
    const label = zoneShort(zone, state.now);
    zoneSelect.append(element(doc, "option", { value: zone }, zone === deviceZone ? `${label}, this device` : label));
  }
  headTitle.append(weekTitle, weekSub, zoneLine, zoneChooser);
  head.append(prev, headTitle, next);
  const rule = element(doc, "div", { class: "board-rule", "aria-hidden": "true" });
  const meta = element(doc, "p", { class: "board-meta" });
  const countLine = element(doc, "span", { class: "board-count" });
  const metaZone = element(doc, "span", {});
  meta.append(metaZone, countLine);
  const hint = element(doc, "p", { class: "sr-only", id: `${id}-hint` }, "Left and right arrow keys move through the open start times. Enter chooses the time.");
  const week = element(doc, "div", { class: "board-week" });
  const list = element(doc, "ol", { class: "board-list" });
  const empty = element(doc, "div", { class: "board-empty", hidden: true });
  const live = element(doc, "p", { class: "sr-only", "aria-live": "polite" });
  const weekNote = element(doc, "p", { class: "board-week-note", hidden: true });
  // The soonest openings across every week, for the chosen meeting and length, after filters.
  const soonest = element(doc, "div", { class: "board-soonest", role: "group", "aria-labelledby": `${id}-soonest` });
  const soonestRow = element(doc, "div", { class: "board-soonest-row" });
  soonest.append(element(doc, "p", { class: "board-legend", id: `${id}-soonest` }, "Soonest openings"), soonestRow);
  // One lesson, or a standing time every week (tutoring sessions).
  const modes = element(doc, "fieldset", { class: "board-modes" });
  modes.append(element(doc, "legend", { class: "sr-only" }, "How often"));
  const modeRow = element(doc, "div", { class: "board-toggles" });
  for (const [value, label] of [["once", "One lesson"], ["weekly", "Same time every week"]]) {
    const option = element(doc, "label", { class: "board-toggle" });
    option.append(element(doc, "input", { type: "radio", name: `${id}-mode`, value }), element(doc, "span", {}, label));
    modeRow.append(option);
  }
  modes.append(modeRow);
  const weekly = element(doc, "div", { class: "board-weekly", hidden: true });
  sheet.append(modes, soonest, filterToggle, filters, head, weekNote, rule, hint, empty, week, weekly, list, meta);

  // Confirm bar.
  const confirm = element(doc, "div", { class: "board-confirm", hidden: true, role: "region", "aria-label": "Chosen time" });

  const intro = copy.intro ? element(doc, "p", { class: "board-intro" }, copy.intro) : null;
  if (intro) board.append(intro);
  // The headline: the next open time, which places the block when chosen.
  const nextOpen = element(doc, "button", { type: "button", class: "board-next", hidden: true });
  board.append(nextOpen);
  spread.append(index, sheet);
  // Announces the live check. It sits outside the confirm bar, which is rebuilt on every draw,
  // so screen readers keep one stable live region.
  const statusLive = element(doc, "p", { class: "sr-only", "aria-live": "polite", "data-check-status": true });
  board.append(spread, confirm, live, statusLive);
  root.append(board);

  /* Drawing */

  let drawnWeek = "";
  let drawnFeed = null;
  let shownSelection = null;
  // Live check of the chosen time with Motion: the "slug|start" last asked about, its state
  // ("checking", "free" or null when there is nothing to say), and the notice shown after Motion
  // has refused the chosen time.
  let checkKey = null;
  let checkState = null;
  let takenNotice = null;
  // True once Motion reports a booking made in the panel. The bar then thanks the visitor.
  let booked = null;
  const status = element(doc, "p", { class: "board-confirm-status", hidden: true });
  let checkTimer = null;
  const checkTimes = []; // clock times of checks sent, for the per-page limit
  // Feed refetches are numbered when they start; a response older than the last one drawn is dropped.
  let feedTicket = 0;
  let feedDrawn = 0;
  const ticket = () => (feedTicket += 1);
  // The feed now drawn: when it was generated and when it was drawn, for the freshness watch.
  let feedGenerated = generated instanceof Date ? generated.toISOString() : String(generated);
  let drawnAt = initial.now;
  let cursor = null; // ms of the start the keyboard block sits on
  let weekStarts = [];
  let spoken = (date) => startLabel(date, state.minutes, state.timeZone);
  const tracks = new Map(); // day key -> {track, ghost, chosen}

  const dispatch = (action) => {
    // Any step the visitor takes retires the "just taken" notice.
    if (action?.type !== "feed" && action?.type !== "taken") {
      takenNotice = null;
      booked = null;
    }
    if (action?.type === "feed" && action.seq !== undefined) {
      if (action.seq <= feedDrawn) return false;
      feedDrawn = action.seq;
    }
    const nextState = boardReducer(state, action);
    if (action?.type === "feed" && nextState !== state) {
      feedGenerated = action.feed.generated;
      drawnAt = nextState.now;
    }
    if (nextState === state) return true;
    state = nextState;
    draw();
    return true;
  };

  const drawControls = () => {
    const info = typeCopy(state.typeId);
    // Only the type radios: the length radios sit inside the chosen entry, under the same list.
    for (const input of chips.querySelectorAll(`input[name="${id}-type"]`)) input.checked = input.value === state.typeId;
    for (const [typeId, { entry, mins }] of entries) {
      entry.classList.toggle("is-on", typeId === state.typeId);
      const offered = (findType(state.feed, typeId)?.lengths ?? []).map((length) => length.minutes);
      mins.textContent = offered.length > 1 ? `${Math.min(...offered)}–${Math.max(...offered)} min` : offered.length ? `${offered[0]} min` : "";
    }
    const host = entries.get(state.typeId)?.entry;
    if (host && more.parentNode !== host) host.append(more);
    detail.textContent = info.detail;
    detail.hidden = !info.detail;
    entryHint.textContent = info.wyzant ? "" : info.hint;
    entryHint.hidden = info.wyzant || !info.hint;
    wyzantBox.hidden = !info.wyzant;
    wyzantInput.checked = wyzantOn;
    wyzantNote.textContent = wyzantOn
      ? "Choose a time and you’ll get a short message to send me on Wyzant. We book our lessons there."
      : "Tick this to choose an open time here and send it to me on Wyzant, where we book.";
    modes.hidden = !info.weekly;
    for (const input of modeRow.querySelectorAll("input")) input.checked = input.value === (weeklyActive() ? "weekly" : "once");

    const type = findType(state.feed, state.typeId);
    const signature = `${type.id}|${state.minutes}|${state.timeZone}|${state.now.getTime()}`;
    if (lengths.dataset.signature !== signature) {
      const hadFocus = lengths.contains(doc.activeElement);
      lengths.dataset.signature = signature;
      lengths.replaceChildren(element(doc, "legend", { class: "board-legend" }, "How long"));
      const row = element(doc, "div", { class: "board-segments" });
      for (const length of type.lengths) {
        const open = new Set(openStarts(state.feed, type.id, length.minutes).map((date) => localParts(date, state.timeZone).key)).size;
        const option = element(doc, "label", { class: "board-segment", "data-open": open ? undefined : "none" });
        const input = element(doc, "input", { type: "radio", name: `${id}-length`, value: String(length.minutes) });
        input.checked = length.minutes === state.minutes;
        const note = element(doc, "small", {});
        note.append(element(doc, "span", { class: "sr-only" }, ", "), open ? `${open} day${open === 1 ? "" : "s"} open` : "none open");
        option.append(input, element(doc, "b", {}, lengthShort(length.minutes)), note);
        row.append(option);
      }
      lengths.append(row);
      if (hadFocus) row.querySelector("input:checked")?.focus();
    }

    const today = localParts(state.now, state.timeZone).key;
    for (const input of [fromInput, toInput]) {
      input.min = today;
      input.max = addDays(today, feedDays);
    }
    const preset = state.filters.preset ?? (state.filters.from || state.filters.to ? "custom" : "all");
    for (const input of presets.querySelectorAll("input")) input.checked = input.value === preset;
    custom.hidden = preset !== "custom";
    fromInput.value = state.filters.from ?? "";
    toInput.value = state.filters.to ?? "";
    for (const button of filters.querySelectorAll("button[data-key]")) {
      const values = state.filters[button.dataset.key] ?? [];
      const value = button.dataset.key === "weekdays" ? Number(button.dataset.value) : button.dataset.value;
      button.setAttribute("aria-pressed", String(values.includes(value)));
    }
    clear.hidden = Object.keys(state.filters).length === 0;
    const active = activeFilterCount(state.filters);
    filterToggle.textContent = active ? `Filters · ${active}` : "Filters";
    filterToggle.setAttribute("aria-label", active ? `Filters, ${active} active` : "Filters");
    const zone = zoneName(state.timeZone, state.now);
    zoneText.textContent = `Times in your zone: ${zoneShort(state.timeZone, state.now)}`;
    zoneSelect.value = state.timeZone;
    metaZone.textContent = `Times in ${zone.name}${zone.abbreviation ? ` (${zone.abbreviation})` : ""} · Updated ${formatUpdated(new Date(feedGenerated), state.timeZone)}`;
  };

  const drawEmpty = (starts) => {
    empty.replaceChildren();
    const type = findType(state.feed, state.typeId);
    const info = typeCopy(state.typeId);
    const hasAny = openStarts(state.feed, state.typeId, state.minutes).length > 0;
    const message = hasAny
      ? "Nothing open matches these filters."
      : `There are no openings for a ${lengthAdjective(state.minutes)} ${info.noun.toLowerCase()} in the weeks ahead.`;
    empty.append(element(doc, "p", {}, message));
    const near = nearestOpen(state.feed, state.typeId, state.minutes, state.filters, state.timeZone);
    if (near && near.start.getTime() > state.now.getTime()) {
      const sameLength = near.minutes === state.minutes;
      const text = `The nearest ${sameLength ? "" : `${lengthAdjective(near.minutes)} `}opening is ${formatDay(localParts(near.start, state.timeZone).key)} at ${formatTime(near.start, state.timeZone)}.`;
      const button = element(doc, "button", { type: "button", class: "board-nearest" }, "Show that time");
      button.addEventListener("click", () => dispatch({ type: "jump", minutes: near.minutes, start: near.start.toISOString() }));
      const line = element(doc, "p", {}, `${text} `);
      line.append(button);
      empty.append(line);
    } else if (type.lengths.every((length) => openStarts(state.feed, state.typeId, length.minutes).length === 0)) {
      empty.append(element(doc, "p", {}, "Nothing is open for this kind of meeting right now."));
    }
    if (hasAny) {
      const reset = element(doc, "button", { type: "button", class: "board-clear" }, "Clear filters");
      reset.addEventListener("click", () => dispatch({ type: "clearFilters" }));
      empty.append(reset);
    }
    empty.hidden = starts.length > 0;
  };

  // A block too narrow for its time tag carries the tag beside it, on the left near the end of the day.
  const fitTag = (block) => {
    const left = parseFloat(block.style.left) || 0;
    const size = parseFloat(block.style.width) || 0;
    const trackWidth = block.parentElement?.getBoundingClientRect?.().width ?? 0;
    block.classList.toggle("is-narrow", trackWidth > 0 && (size / 100) * trackWidth < 76);
    block.classList.toggle("is-flip", left + size > 82);
  };

  const placeBlock = (block, date, span) => {
    const at = minutesOfDay(date, state.timeZone);
    const width = Math.min(state.minutes, 24 * 60 - at);
    block.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
    block.style.width = `${(width / (span.to - span.from)) * 100}%`;
    fitTag(block);
  };

  const drawWeek = (starts) => {
    const monday = state.week;
    const mondayNumber = weekOf(monday);
    weekStarts = starts.filter((date) => weekOf(localParts(date, state.timeZone).key) === mondayNumber);
    const bands = bandsByDay(weekStarts, state.minutes, state.timeZone, stepMsOf(state.feed) / 6e4);
    const span = hourSpan(weekStarts, state.minutes, state.timeZone);
    const hours = (span.to - span.from) / 60;
    const weeks = weeksOf(starts, state.timeZone);
    prev.disabled = weeks.length === 0 || monday <= weeks[0];
    next.disabled = weeks.length === 0 || monday >= weeks.at(-1);
    const [first, last] = formatWeek(monday).split(" to ");
    weekTitle.textContent = `${first} to ${last}`;
    const todayKey = localParts(state.now, state.timeZone).key;
    const firstWeek = weekOf(todayKey);
    const totalWeeks = (weekOf(addDays(todayKey, feedDays - 1)) - firstWeek) / 7 + 1;
    weekSub.textContent = `Week ${Math.max(1, (mondayNumber - firstWeek) / 7 + 1)} of ${totalWeeks} · ${addDays(monday, 6).slice(0, 4)}`;
    week.replaceChildren();
    list.replaceChildren();
    tracks.clear();
    week.style.setProperty("--hours", String(hours));
    week.dataset.span = `${span.from}-${span.to}`;

    const scale = element(doc, "div", { class: "board-scale", "aria-hidden": "true" });
    scale.append(element(doc, "span", { class: "board-day-label" }));
    const ticks = element(doc, "div", { class: "board-ticks" });
    const every = hours > 12 ? 3 : hours > 9 ? 2 : 1;
    for (let at = span.from; at <= span.to; at += 60 * every) {
      const edge = at === span.from ? "is-start" : at === span.to ? "is-end" : "";
      const tick = element(doc, "span", { class: `board-tick${edge ? ` ${edge}` : ""}` }, formatHour(at));
      tick.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
      ticks.append(tick);
    }
    scale.append(ticks);
    week.append(scale);

    // Spoken name of a start on the grid, with its place in its band: "…, 2 of 5 starts".
    const weekBands = [...bands.values()].flat();
    spoken = (date) => {
      const base = startLabel(date, state.minutes, state.timeZone);
      const band = weekBands.find((entry) => entry.starts.some((at) => at.getTime() === date.getTime()));
      if (!band) return base;
      const place = band.starts.findIndex((at) => at.getTime() === date.getTime()) + 1;
      return `${base}, ${place} of ${band.starts.length} start${band.starts.length === 1 ? "" : "s"}`;
    };
    // Days with nothing open fold into one quiet line after the open ones, which keep their order.
    const emptyOffsets = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const key = dayKeyOfNumber(mondayNumber + offset);
      const dayBands = bands.get(key) ?? [];
      if (!dayBands.length) {
        emptyOffsets.push(offset);
        continue;
      }
      const label = formatDay(key);
      const isToday = key === todayKey;
      const row = element(doc, "div", { class: "board-day", "data-day": key, "data-weekend": offset >= 5 ? "true" : undefined });
      const name = element(doc, "span", { class: "board-day-label" });
      const weekday = element(doc, "span", { class: "board-weekday" }, label.split(", ")[0].slice(0, 3));
      if (isToday) weekday.append(" ", element(doc, "span", { class: "board-today" }, "Today"));
      const count = dayBands.reduce((sum, band) => sum + band.starts.length, 0);
      const countWords = `${count} time${count === 1 ? "" : "s"}`;
      name.append(weekday, element(doc, "span", { class: "board-daynum" }, String(Number(key.slice(8)))), element(doc, "span", { class: "board-daycount" }, countWords));
      const track = element(doc, "div", { class: "board-track" });
      const ghost = element(doc, "div", { class: "board-block board-ghost", hidden: true, "aria-hidden": "true" });
      ghost.append(element(doc, "span", { class: "board-block-time" }));
      const chosen = element(doc, "div", { class: "board-block board-chosen", hidden: true, "aria-hidden": "true" });
      chosen.append(element(doc, "span", { class: "board-block-time" }));
      for (const [index, band] of dayBands.entries()) {
        const button = element(doc, "button", {
          type: "button", class: "board-band", "data-start": band.start.toISOString(), "data-last": band.starts.at(-1).toISOString(),
          "aria-pressed": "false", "aria-label": spoken(band.start), "aria-describedby": `${id}-hint`,
        });
        button.style.setProperty("--delay", `${Math.min(offset * 45 + index * 20, 320)}ms`);
        const at = minutesOfDay(band.start, state.timeZone);
        const end = Math.min(24 * 60, minutesOfDay(band.starts.at(-1), state.timeZone) + state.minutes);
        button.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
        button.style.width = `${((end - at) / (span.to - span.from)) * 100}%`;
        bindBand(button, band, { track, ghost, span, from: at, end });
        track.append(button);
      }
      track.append(ghost, chosen);
      row.append(name, track);
      week.append(row);
      tracks.set(key, { track, ghost, chosen, span });

      // Phone list: the same day as a list of time buttons.
      const item = element(doc, "li", { class: "board-list-day" });
      const heading = element(doc, "h3", { class: "board-list-date" }, label);
      if (isToday) heading.append(" ", element(doc, "span", { class: "board-today" }, "Today"));
      heading.append(" ", element(doc, "span", { class: "board-list-count" }, `· ${countWords}`));
      item.append(heading);
      const times = element(doc, "div", { class: "board-list-times" });
      for (const date of dayBands.flatMap((band) => band.starts)) {
        const button = element(doc, "button", {
          type: "button", class: "board-time", "data-start": date.toISOString(), "aria-pressed": "false",
          "aria-label": startLabel(date, state.minutes, state.timeZone),
        }, formatTime(date, state.timeZone));
        button.addEventListener("click", () => choose(date, button));
        times.append(button);
      }
      item.append(times);
      list.append(item);
    }
    if (emptyOffsets.length) {
      const folded = `${foldDays(emptyOffsets)}: nothing open`;
      week.append(element(doc, "p", { class: "board-fold" }, folded));
      list.append(element(doc, "li", { class: "board-list-fold" }, folded));
    }
    // When this week has nothing left, the board says so before showing the first week that does.
    const thisWeek = dayKeyOfNumber(firstWeek);
    const skipped = monday === weeks[0] && thisWeek < monday && !state.filters.from && !state.filters.to;
    const narrowed = (state.filters.parts?.length ?? 0) + (state.filters.weekdays?.length ?? 0) > 0;
    weekNote.textContent = !skipped ? ""
      : narrowed ? `Nothing this week (${formatWeek(thisWeek)}) matches your filters. This is the first week that does.`
        : `Nothing is open this week (${formatWeek(thisWeek)}). This is the first week with openings.`;
    weekNote.hidden = !skipped;
    week.append(element(doc, "p", { class: "board-hint" }, `Point at a shaded stretch to see where a ${lengthAdjective(state.minutes)} meeting would fit, then click to choose that time.`));
    if (weekStarts.length === 0) week.append(element(doc, "p", { class: "board-week-empty" }, "Nothing is open this week. Try the next one."));
    countLine.textContent = bands.size ? `${bands.size} day${bands.size === 1 ? "" : "s"} open this week` : "";
  };

  const showBlock = (block, date) => {
    const day = localParts(date, state.timeZone).key;
    const target = tracks.get(day);
    if (!target) return;
    placeBlock(block, date, target.span);
    block.querySelector(".board-block-time").textContent = formatTime(date, state.timeZone);
    block.hidden = false;
  };

  function bindBand(button, band, { track, ghost, span, from, end }) {
    // The pointer marks the middle of the meeting; the block snaps to the start nearest on the
    // track, which is drawn in clock minutes. In a fall-back hour the clock repeats, so two starts
    // share one place on the track and the pointer reaches the first; the keyboard and the phone
    // list still reach both.
    const lastAt = minutesOfDay(band.starts.at(-1), state.timeZone);
    const clock = (date) => minutesOfDay(date, state.timeZone);
    const startAt = (clientX) => {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return band.starts[0];
      const pointer = span.from + ((clientX - rect.left) / rect.width) * (span.to - span.from);
      return nearestStart(band, pointerTarget(pointer, { from, lastAt, end, minutes: state.minutes }), clock);
    };
    const hover = (date) => {
      for (const other of tracks.values()) other.ghost.hidden = true;
      if (date.toISOString() === state.selected) return;
      placeBlock(ghost, date, span);
      ghost.querySelector(".board-block-time").textContent = formatTime(date, state.timeZone);
      ghost.hidden = false;
    };
    button.addEventListener("pointermove", (event) => {
      const date = startAt(event.clientX);
      button.setAttribute("aria-label", spoken(date));
      hover(date);
    });
    button.addEventListener("pointerleave", () => { ghost.hidden = true; });
    button.addEventListener("focus", () => {
      const inBand = band.starts.some((date) => date.getTime() === cursor);
      if (!inBand) {
        const chosen = band.starts.find((date) => date.toISOString() === state.selected);
        cursor = (chosen ?? band.starts[0]).getTime();
      }
      const date = new Date(cursor);
      button.setAttribute("aria-label", spoken(date));
      hover(date);
    });
    button.addEventListener("blur", () => { ghost.hidden = true; });
    button.addEventListener("click", (event) => {
      const date = event.detail === 0 && cursor !== null && band.starts.some((d) => d.getTime() === cursor)
        ? new Date(cursor) : startAt(event.clientX);
      ghost.hidden = true;
      choose(date, button);
    });
    button.addEventListener("keydown", (event) => {
      const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
      if (!(event.key in moves)) return;
      event.preventDefault();
      const index = weekStarts.findIndex((date) => date.getTime() === cursor);
      const step = moves[event.key];
      const target = Number.isFinite(step) ? Math.min(weekStarts.length - 1, Math.max(0, index + step)) : step < 0 ? 0 : weekStarts.length - 1;
      const date = weekStarts[target];
      if (!date) return;
      cursor = date.getTime();
      const label = spoken(date);
      const key = localParts(date, state.timeZone).key;
      const holder = [...week.querySelectorAll(`.board-day[data-day="${key}"] .board-band`)]
        .filter((candidate) => Date.parse(candidate.dataset.start) <= cursor).at(-1);
      if (holder && holder !== doc.activeElement) holder.focus();
      else {
        button.setAttribute("aria-label", label);
        const day = tracks.get(key);
        if (day) {
          for (const other of tracks.values()) other.ghost.hidden = true;
          if (date.toISOString() !== state.selected) showBlock(day.ghost, date);
        }
      }
      live.textContent = label;
    });
  }

  // Keeps a newly chosen time clear of the confirm bar fixed at the bottom of the window.
  const reveal = () => {
    if (typeof view?.requestAnimationFrame !== "function") return;
    view.requestAnimationFrame(() => {
      try {
        if (confirm.hidden) return;
        const mark = [...week.querySelectorAll(".board-chosen:not([hidden])"), ...list.querySelectorAll('.board-time[aria-pressed="true"]')]
          .find((node) => node.getBoundingClientRect().height > 0);
        const cover = confirm.getBoundingClientRect().height;
        if (!mark || !cover || !view.innerHeight) return;
        const over = mark.getBoundingClientRect().bottom - (view.innerHeight - cover - 32);
        const still = view.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        if (over > 0) view.scrollBy({ top: over + 12, behavior: still ? "auto" : "smooth" });
      } catch {
        // Scrolling is a courtesy; the choice stands without it.
      }
    });
  };

  const paintStatus = () => {
    const words = checkState === "checking" ? "Checking that this time is still open…"
      : checkState === "free" ? "Still open" : "";
    status.textContent = words;
    status.hidden = !words;
    status.dataset.state = checkState ?? "";
    if (statusLive.textContent !== words) statusLive.textContent = words;
  };

  // After Motion refuses a time, the feed is fetched again so the rest of the week is current too.
  const refetch = async () => {
    const seq = ticket();
    const fresh = await loadBoardFeed(feedUrl, { timeoutMs, fetchImpl });
    const at = clock();
    if (fresh && isFreshFeed(fresh, at)) dispatch({ type: "feed", feed: fresh, now: at, seq });
  };

  // At most `checksPerMinute` checks leave this page in any minute; beyond that the bar just
  // shows the time, as it would if the check failed.
  const checkRoom = () => {
    const now = clock().getTime();
    while (checkTimes.length && now - checkTimes[0] >= 6e4) checkTimes.shift();
    return checkTimes.length < checksPerMinute;
  };

  // Waits `checkDelayMs` after a selection settles, so stepping through times sends one check.
  const scheduleCheck = (key, slug, start, minutes) => {
    clearTimeout(checkTimer);
    checkKey = key;
    checkState = checkRoom() ? "checking" : null;
    if (!checkState) return;
    checkTimer = setTimeout(() => {
      if (checkKey !== key) return;
      if (!checkRoom()) {
        checkState = null;
        paintStatus();
        return;
      }
      checkTimes.push(clock().getTime());
      runCheck(key, slug, start, minutes);
    }, checkDelayMs);
  };

  // Asks Motion whether the chosen start is still free. Only a clear "no" changes anything; a
  // failure or timeout leaves the bar as it is, and Motion stays the final word at booking.
  const runCheck = (key, slug, start, minutes) => {
    checkStart(feedUrl, slug, start, { timeoutMs: checkTimeoutMs, fetchImpl }).then((available) => {
      if (checkKey !== key) return;
      if (available === false) {
        if (panel) closePanel({ restoreFocus: false });
        checkState = null;
        takenNotice = { when: timeRange(new Date(start), minutes, state.timeZone), start };
        dispatch({ type: "taken", slug, start });
        live.textContent = "Someone just took that one. The week has been updated.";
        refetch().catch(() => {});
        return;
      }
      checkState = available === true ? "free" : null;
      paintStatus();
    });
  };

  /* The Motion panel: a modal dialog holding Motion's page for the chosen length and day. */

  let panel = null; // {shell, frame, opener, inerted, overflow, slug, start, minutes}

  const closePanel = ({ restoreFocus = true } = {}) => {
    if (!panel) return;
    const { shell, opener, inerted, overflow } = panel;
    panel = null;
    shell.remove();
    for (const node of inerted) node.removeAttribute("inert");
    doc.documentElement.style.overflow = overflow;
    doc.removeEventListener("keydown", onPanelKey, true);
    if (restoreFocus) (opener?.isConnected ? opener : confirm.querySelector(".board-confirm-button"))?.focus();
  };

  function onPanelKey(event) {
    if (!panel) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closePanel();
    }
  }

  const openPanel = ({ href, date, opener, ask = "" }) => {
    closePanel({ restoreFocus: false });
    const shell = element(doc, "div", { class: "board-dialog-shell" });
    const box = element(doc, "div", { class: "board-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": `${id}-dialog-title`, "aria-describedby": `${id}-dialog-time` });
    const first = element(doc, "span", { class: "board-dialog-guard", tabindex: "0" });
    const last = element(doc, "span", { class: "board-dialog-guard", tabindex: "0" });
    const top = element(doc, "div", { class: "board-dialog-top" });
    const title = element(doc, "h2", { class: "board-dialog-title", id: `${id}-dialog-title` }, "Confirm on my booking page");
    const close = element(doc, "button", { type: "button", class: "board-dialog-close", "aria-label": "Close" }, "×");
    top.append(title, close);
    const device = shortWhen(date, deviceZone);
    const sameZone = formatTime(date, deviceZone) === formatTime(date, state.timeZone) && localParts(date, deviceZone).key === localParts(date, state.timeZone).key;
    const shown = sameZone ? `Your time: ${device}.` : `Your time: ${device} (${zoneName(deviceZone, date).name}, as the booking page shows it).`;
    const time = element(doc, "p", { class: "board-dialog-time", id: `${id}-dialog-time` }, `${shown} Tap it below, then add your name and email.`);
    const frame = element(doc, "iframe", { class: "board-dialog-frame", title: "Ian Helfrich’s booking page on Motion", referrerpolicy: "strict-origin-when-cross-origin" });
    const bottom = element(doc, "p", { class: "board-dialog-bottom" });
    // No click event here: the Continue to confirm click that opened the panel was already counted.
    const tab = element(doc, "a", { class: "board-dialog-tab", href, target: "_blank", rel: "noopener" }, "Open in a new tab instead");
    tab.addEventListener("click", () => closePanel());
    bottom.append(tab);
    box.append(top, time, frame, bottom);
    shell.append(first, box, last);
    shell.addEventListener("click", (event) => { if (event.target === shell) closePanel(); });
    close.addEventListener("click", () => closePanel());
    // Focus that leaves either end of the dialog (including out of the frame) wraps to the other end.
    first.addEventListener("focus", () => tab.focus());
    last.addEventListener("focus", () => close.focus());
    const inerted = [...doc.body.children].filter((node) => node !== shell && !node.hasAttribute("inert"));
    for (const node of inerted) node.setAttribute("inert", "");
    const overflow = doc.documentElement.style.overflow;
    doc.documentElement.style.overflow = "hidden";
    doc.body.append(shell);
    panel = { shell, frame, opener, inerted, overflow, ask };
    doc.addEventListener("keydown", onPanelKey, true);
    loadFrame(frame, href);
    close.focus();
  };

  // Motion posts MOTION_BOOKING_CREATED to this page after a booking made in the panel. Only a
  // message from Motion's own origin, while the panel is open, is believed.
  view?.addEventListener?.("message", (event) => {
    if (!panel || !isBookingMessage(event)) return;
    // Only the panel's own frame may speak; a message from any other window is ignored.
    if ((event.source ?? null) !== (panel.frame.contentWindow ?? null)) return;
    const ask = panel.ask ?? "";
    closePanel({ restoreFocus: false });
    // Motion does not say which time was booked (the visitor may have tapped another), so the
    // card names none and the feed is fetched again to show what is still open.
    dispatch({ type: "select", start: null });
    booked = { ask };
    drawSelection();
    live.textContent = "You’re booked. The confirmation email has the time and the Zoom link.";
    confirm.querySelector(".board-booked-title")?.focus();
    if (feedUrl) refetch().catch(() => {});
  });

  const drawBooked = () => {
    const text = element(doc, "div", { class: "board-confirm-text" });
    text.append(
      element(doc, "p", { class: "board-confirm-kicker" }, "Booked"),
      element(doc, "p", { class: "board-confirm-when board-booked-title", tabindex: "-1" }, "You’re booked."),
      element(doc, "p", { class: "board-confirm-what" }, "The confirmation email has the time and the Zoom link."),
    );
    const done = element(doc, "button", { type: "button", class: "board-confirm-clear" }, "Done");
    done.addEventListener("click", () => {
      booked = null;
      drawSelection();
    });
    const actions = element(doc, "div", { class: "board-confirm-actions" });
    if (booked?.ask) {
      text.append(element(doc, "p", { class: "board-confirm-what" }, "To keep the same time every week, send me a quick email."));
      actions.append(element(doc, "a", { class: "board-confirm-button", href: booked.ask, "data-goatcounter-click": "booking-standing-time" }, "Ask to keep it weekly"));
    }
    actions.append(done);
    confirm.append(text, actions);
    confirm.dataset.state = "booked";
    confirm.hidden = false;
  };

  // The visible start closest in time to one that was just taken, earlier or later.
  const closestTo = (iso) => {
    const at = Date.parse(iso);
    let best = null;
    for (const date of visibleStarts(state)) {
      if (!best || Math.abs(date - at) < Math.abs(best - at)) best = date;
    }
    return best;
  };

  const drawTaken = () => {
    const text = element(doc, "div", { class: "board-confirm-text" });
    const what = element(doc, "p", { class: "board-confirm-what" }, "Someone just took that one.");
    text.append(
      element(doc, "p", { class: "board-confirm-kicker" }, "Just taken"),
      element(doc, "p", { class: "board-confirm-when" }, takenNotice.when),
      what,
    );
    const actions = element(doc, "div", { class: "board-confirm-actions" });
    const near = closestTo(takenNotice.start);
    if (near) {
      what.textContent = "Someone just took that one. Here’s the next closest:";
      const offer = element(doc, "button", { type: "button", class: "board-confirm-button board-confirm-offer" }, shortWhen(near, state.timeZone));
      offer.setAttribute("aria-label", `Choose ${startLabel(near, state.minutes, state.timeZone)}`);
      offer.addEventListener("click", () => pick(near, offer));
      actions.append(offer);
    }
    const close = element(doc, "button", { type: "button", class: "board-confirm-clear" }, "Close");
    close.addEventListener("click", () => {
      takenNotice = null;
      drawSelection();
    });
    actions.append(close);
    confirm.append(text, actions);
    confirm.dataset.state = "taken";
    confirm.hidden = false;
  };

  // A brief fade on a newly placed block, so the choice registers. Reduced motion turns it off in CSS.
  const stamp = () => {
    const marks = [...week.querySelectorAll(".board-chosen:not([hidden])"), ...list.querySelectorAll('.board-time[aria-pressed="true"]')];
    for (const node of marks) {
      node.classList.remove("is-stamped");
      void node.offsetWidth;
      node.classList.add("is-stamped");
    }
  };

  const drawSelection = () => {
    for (const { chosen } of tracks.values()) chosen.hidden = true;
    for (const button of list.querySelectorAll(".board-time")) button.setAttribute("aria-pressed", String(button.dataset.start === state.selected));
    for (const button of week.querySelectorAll(".board-band")) {
      const holds = state.selected !== null && state.selected >= button.dataset.start && state.selected <= button.dataset.last;
      button.setAttribute("aria-pressed", String(holds));
    }
    confirm.replaceChildren();
    delete confirm.dataset.state;
    if (!state.selected) {
      clearTimeout(checkTimer);
      checkKey = null;
      checkState = null;
      paintStatus();
      shownSelection = null;
      if (booked) drawBooked();
      else if (takenNotice) drawTaken();
      else confirm.hidden = true;
      return;
    }
    takenNotice = null;
    const date = new Date(state.selected);
    const key = localParts(date, state.timeZone).key;
    const target = tracks.get(key);
    if (target) showBlock(target.chosen, date);
    const info = typeCopy(state.typeId);
    const length = lengthOf();
    const checkFor = `${slugOf(length)}|${state.selected}`;
    if (feedUrl && checkFor !== checkKey) scheduleCheck(checkFor, slugOf(length), state.selected, state.minutes);
    paintStatus();
    const standing = weeklyActive();
    const asking = wyzantActive();
    const [weekday, day] = dayParts(date, state.timeZone);
    const when = element(doc, "p", { class: "board-confirm-when" },
      standing ? `${weekday}s, ${clockRange(date, state.minutes, state.timeZone)}` : timeRange(date, state.minutes, state.timeZone));
    const what = element(doc, "p", { class: "board-confirm-what" }, `${info.noun}, ${lengthWords(state.minutes)}, on Zoom`);
    const both = dualTime(date, state.timeZone);
    const zones = both ? element(doc, "p", { class: "board-confirm-zones" }, both) : null;
    const runWeeks = weeklyRuns.get(state.selected) ?? WEEKLY_WEEKS;
    const first = standing ? element(doc, "p", { class: "board-confirm-first" }, `Starting ${weekday}, ${day}. Open ${countWords(runWeeks)} weeks in a row so far.`) : null;
    const href = motionHref(length.href, date, deviceZone);
    const eventName = info.events[state.minutes];
    const ask = standing ? standingMailto(copy.email, date, state.minutes, state.timeZone) : "";
    const actions = element(doc, "div", { class: "board-confirm-actions" });
    let note;
    let message = null;
    if (asking) {
      // Wyzant students ask for the time in a Wyzant message; Ian books the lesson there.
      const words = requestMessage(date, state.minutes, state.timeZone, { weekly: standing });
      message = element(doc, "p", { class: "board-wyzant-message" }, words);
      const copyButton = element(doc, "button", { type: "button", class: "board-confirm-button", "data-goatcounter-click": "booking-wyzant-copy" }, "Copy message");
      copyButton.addEventListener("click", () => copyMessage(words, message, copyButton));
      const open = element(doc, "a", {
        class: "board-confirm-link", href: copy.wyzantHref, target: "_blank", rel: "noopener", "data-goatcounter-click": "booking-wyzant",
      }, "Open Wyzant");
      actions.append(copyButton, open);
      note = element(doc, "p", { class: "board-confirm-note" },
        `Paste it into a message to me on Wyzant, and I’ll set up the ${standing ? "lessons" : "lesson"} there. This page doesn’t book Wyzant lessons.`);
    } else {
      const action = element(doc, "a", {
        class: "board-confirm-button", href, target: "_blank", rel: "noopener", "aria-haspopup": "dialog",
        "data-goatcounter-click": eventName,
      }, standing ? "Book the first lesson " : "Continue to confirm ");
      const arrow = chevron("m6 3 5 5-5 5");
      arrow.setAttribute("stroke-width", "1.6");
      action.append(arrow);
      // A plain click opens Motion in the panel; a modified or middle click keeps the new tab.
      action.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openPanel({ href, date, opener: action, ask });
      });
      actions.append(action);
      if (ask) actions.append(element(doc, "a", { class: "board-confirm-link", href: ask, "data-goatcounter-click": "booking-standing-time" }, "Ask to keep it weekly"));
      note = element(doc, "p", { class: "board-confirm-note" }, standing
        ? "Book the first lesson on my booking page, then send the email so I hold this time each week."
        : "Next, pick the same time on my booking page and add your name and email. The confirmation email has the Zoom link.");
    }
    const change = element(doc, "button", { type: "button", class: "board-confirm-clear" }, "Choose another time");
    change.addEventListener("click", () => {
      const was = state.selected;
      dispatch({ type: "select", start: null });
      // Return focus to where the time was chosen: its band on the week, its button in the phone
      // list, or its standing time.
      const phone = view?.matchMedia?.("(max-width: 40rem)")?.matches;
      const back = standing ? weekly.querySelector(`.board-weekly-time[data-start="${was}"]`)
        : phone ? list.querySelector(`.board-time[data-start="${was}"]`)
          : [...week.querySelectorAll(".board-band")].find((band) => was >= band.dataset.start && was <= band.dataset.last);
      back?.focus();
    });
    const text = element(doc, "div", { class: "board-confirm-text" });
    // Phones show one short line in place of the long one and the meeting line.
    const short = element(doc, "p", { class: "board-confirm-short" },
      standing ? `${weekday}s, ${formatTime(date, state.timeZone)} · ${lengthShort(state.minutes)}` : `${shortWhen(date, state.timeZone)} · ${lengthShort(state.minutes)}`);
    text.append(element(doc, "p", { class: "board-confirm-kicker" }, standing ? "Every week" : "Your time"), when, short,
      ...(first ? [first] : []), ...(zones ? [zones] : []), what, ...(message ? [message] : []), status);
    actions.append(change);
    confirm.append(text, actions, note);
    confirm.hidden = false;
    live.textContent = `Chosen: ${when.textContent}, ${what.textContent}`;
    bindClickEvents(doc);
    if (state.selected !== shownSelection) {
      shownSelection = state.selected;
      stamp();
      reveal();
    }
  };

  // Choosing a single time. With openOnChoose, a plain choice goes straight to Motion's panel on
  // that day; Wyzant requests and standing times stay in the bar, where there is more to read.
  const choose = (date, opener) => {
    const iso = date.toISOString();
    dispatch({ type: "select", start: iso });
    if (!openOnChoose || wyzantActive() || weeklyActive() || state.selected !== iso) return;
    const eventName = typeCopy(state.typeId).events[state.minutes];
    try {
      if (eventName) view?.goatcounter?.count?.({ path: eventName, title: eventName, event: true });
    } catch {
      // Analytics never blocks booking.
    }
    openPanel({ href: motionHref(lengthOf().href, date, deviceZone), date, opener });
  };

  const pick = (date, opener) => choose(date, opener);

  // Copies the Wyzant message. Where the clipboard refuses, the message is selected for copying by hand.
  const copyMessage = async (words, node, button) => {
    let copied = false;
    try {
      await view?.navigator?.clipboard?.writeText(words);
      copied = Boolean(view?.navigator?.clipboard);
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const range = doc.createRange();
        range.selectNodeContents(node);
        const selection = view.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      } catch {
        // The message stays on screen to copy by hand.
      }
    }
    if (!button.isConnected) return;
    button.textContent = copied ? "Copied" : "Copy the selected text";
    live.textContent = copied ? "Message copied. Paste it into a message to me on Wyzant." : "The message is selected. Copy it, then paste it into a message to me on Wyzant.";
  };

  // Standing times: a weekday and time open in each of the next WEEKLY_WEEKS weeks, after the
  // time-of-day and weekday filters. Choosing one chooses its first lesson.
  const weeklyRuns = new Map(); // first lesson ISO -> weeks in a row open
  const drawWeekly = () => {
    weekly.replaceChildren();
    const { parts, weekdays } = state.filters;
    const pool = applyFilters(openStarts(state.feed, state.typeId, state.minutes), { parts, weekdays }, state.timeZone);
    const times = weeklyTimes(pool, state.timeZone, WEEKLY_WEEKS);
    weeklyRuns.clear();
    for (const slot of times) weeklyRuns.set(slot.first.toISOString(), slot.starts.length);
    const narrowed = (parts?.length ?? 0) + (weekdays?.length ?? 0) > 0;
    weekly.append(element(doc, "p", { class: "board-weekly-lead" }, times.length
      ? `Times open for a ${lengthAdjective(state.minutes)} session in at least ${countWords(WEEKLY_WEEKS)} weeks in a row, as far ahead as I can see. Choose one to see the first lesson.`
      : `No ${lengthAdjective(state.minutes)} time is open ${countWords(WEEKLY_WEEKS)} weeks in a row${narrowed ? " with these filters" : ""}. Try another length, or book single lessons.`));
    const days = element(doc, "ol", { class: "board-weekly-days" });
    const byDay = new Map();
    for (const slot of times) {
      if (!byDay.has(slot.weekday)) byDay.set(slot.weekday, []);
      byDay.get(slot.weekday).push(slot);
    }
    for (const slots of byDay.values()) {
      const [weekday] = dayParts(slots[0].first, state.timeZone);
      const item = element(doc, "li", { class: "board-weekly-day" });
      item.append(element(doc, "h3", { class: "board-list-date" }, `${weekday}s`));
      const row = element(doc, "div", { class: "board-list-times" });
      for (const slot of slots) {
        const iso = slot.first.toISOString();
        const [, firstDay] = dayParts(slot.first, state.timeZone);
        const button = element(doc, "button", {
          type: "button", class: "board-time board-weekly-time", "data-start": iso, "aria-pressed": String(iso === state.selected),
          "aria-label": `${weekday}s at ${formatTime(slot.first, state.timeZone)}, starting ${weekday}, ${firstDay}`,
        }, formatTime(slot.first, state.timeZone));
        button.append(element(doc, "small", {}, `from ${formatDayShort(localParts(slot.first, state.timeZone).key).split(", ").at(-1)}`));
        button.setAttribute("aria-label", `${button.getAttribute("aria-label")}, open ${slot.starts.length} weeks in a row`);
        button.addEventListener("click", () => dispatch({ type: "jump", minutes: state.minutes, start: iso }));
        row.append(button);
      }
      item.append(row);
      days.append(item);
    }
    if (times.length) weekly.append(days);
  };

  const drawLeads = (starts) => {
    const first = starts[0];
    nextOpen.hidden = !first;
    if (first) {
      const when = `${formatDayShort(localParts(first, state.timeZone).key)} at ${formatTime(first, state.timeZone)}`;
      nextOpen.replaceChildren(element(doc, "span", { class: "board-next-label" }, "Next open:"), ` ${when}`);
      nextOpen.dataset.start = first.toISOString();
      nextOpen.setAttribute("aria-label", `Next open: ${startLabel(first, state.minutes, state.timeZone)}. Choose it.`);
    }
    const soon = starts.slice(0, 5);
    soonest.hidden = soon.length === 0;
    soonestRow.replaceChildren(...soon.map((date) => {
      const button = element(doc, "button", {
        type: "button", class: "board-soon", "data-start": date.toISOString(), "aria-pressed": String(date.toISOString() === state.selected),
        "aria-label": startLabel(date, state.minutes, state.timeZone),
      });
      // Day and time as two pieces, so phones can stack them in a compact grid.
      const day = element(doc, "span", { class: "board-soon-day" }, formatDayShort(localParts(date, state.timeZone).key));
      day.append(element(doc, "span", { class: "board-soon-sep" }, ", "));
      button.append(day, element(doc, "span", { class: "board-soon-time" }, formatTime(date, state.timeZone)));
      button.addEventListener("click", () => pick(date, button));
      return button;
    }));
  };

  nextOpen.addEventListener("click", () => {
    if (nextOpen.dataset.start) pick(new Date(nextOpen.dataset.start), nextOpen);
  });

  function draw() {
    drawControls();
    const starts = visibleStarts(state);
    drawEmpty(starts);
    drawLeads(starts);
    const signature = JSON.stringify([state.typeId, state.minutes, state.timeZone, state.filters, state.week, state.now.getTime(), starts.length, starts[0]?.getTime()]);
    const showBoard = starts.length > 0;
    for (const node of [head, rule, meta, week, list]) node.hidden = !showBoard;
    if (!showBoard) weekNote.hidden = true;
    if (showBoard && (signature !== drawnWeek || state.feed !== drawnFeed)) {
      const focused = doc.activeElement?.closest?.(".board-band") ? cursor : null;
      drawWeek(starts);
      drawnWeek = signature;
      drawnFeed = state.feed;
      if (focused !== null) {
        const date = new Date(focused);
        const key = localParts(date, state.timeZone).key;
        const holder = [...week.querySelectorAll(`.board-day[data-day="${key}"] .board-band`)].filter((b) => Date.parse(b.dataset.start) <= focused).at(-1);
        holder?.focus();
      }
    }
    if (!showBoard) drawnWeek = "";
    const standing = weeklyActive();
    weekly.hidden = !standing;
    // Standing times look across every week, so the date filter steps aside.
    dates.hidden = standing;
    if (standing) {
      for (const node of [nextOpen, soonest, empty, head, weekNote, rule, meta, week, list]) node.hidden = true;
      drawWeekly();
    }
    drawSelection();
  }

  /* Control events */

  chips.addEventListener("change", (event) => {
    // Length radios sit inside the chosen entry, so their change events bubble through here too.
    if (event.target?.name !== `${id}-type`) return;
    dispatch({ type: "type", typeId: event.target.value });
  });
  lengths.addEventListener("change", (event) => dispatch({ type: "length", minutes: Number(event.target?.value) }));
  presets.addEventListener("change", (event) => {
    const preset = event.target?.value;
    if (preset === "custom") {
      custom.hidden = false;
      dispatch({ type: "filter", filters: { preset: "custom" } });
      return;
    }
    const range = presetRange(preset, state.now, state.timeZone);
    dispatch({ type: "filter", filters: { preset: preset === "all" ? undefined : preset, from: range.from, to: range.to } });
  });
  const onCustom = () => dispatch({ type: "filter", filters: { preset: "custom", from: fromInput.value || undefined, to: toInput.value || undefined } });
  fromInput.addEventListener("change", onCustom);
  toInput.addEventListener("change", onCustom);
  filters.addEventListener("click", (event) => {
    const button = event.target?.closest?.("button[data-key]");
    if (!button) return;
    const key = button.dataset.key;
    const value = key === "weekdays" ? Number(button.dataset.value) : button.dataset.value;
    const current = state.filters[key] ?? [];
    const nextValues = current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value];
    dispatch({ type: "filter", filters: { [key]: nextValues } });
  });
  clear.addEventListener("click", () => dispatch({ type: "clearFilters" }));
  wyzantInput.addEventListener("change", () => {
    wyzantOn = wyzantInput.checked;
    saveWyzant(zoneStorage, wyzantOn);
    live.textContent = wyzantOn ? "Times you choose will become a message to send on Wyzant." : "Times you choose will book here.";
    draw();
  });
  modes.addEventListener("change", (event) => {
    weeklyOn = event.target?.value === "weekly";
    // A time chosen in one view means something else in the other, so it is let go.
    if (state.selected) dispatch({ type: "select", start: null });
    else draw();
  });
  const showChooser = (open) => {
    zoneChooser.hidden = !open;
    zoneChange.setAttribute("aria-expanded", String(open));
  };
  zoneChange.addEventListener("click", () => {
    const open = zoneChooser.hidden;
    showChooser(open);
    if (open) zoneSelect.focus();
  });
  zoneSelect.addEventListener("change", () => {
    const timeZone = zoneSelect.value;
    if (!isZone(timeZone)) return;
    saveZone(zoneStorage, timeZone);
    dispatch({ type: "zone", timeZone });
    showChooser(false);
    zoneChange.focus();
    live.textContent = `Times now shown in ${zoneName(timeZone, state.now).name}.`;
    try {
      onZone?.(timeZone);
    } catch {
      // The page heading is a courtesy.
    }
  });
  zoneChooser.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    showChooser(false);
    zoneChange.focus();
  });
  filterToggle.addEventListener("click", () => {
    const open = filterToggle.getAttribute("aria-expanded") !== "true";
    filterToggle.setAttribute("aria-expanded", String(open));
    filters.classList.toggle("is-open", open);
  });
  prev.addEventListener("click", () => dispatch({ type: "week", delta: -1 }));
  next.addEventListener("click", () => dispatch({ type: "week", delta: 1 }));
  let resizeTimer;
  view?.addEventListener?.("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const { ghost, chosen } of tracks.values()) for (const block of [ghost, chosen]) if (!block.hidden) fitTag(block);
    }, 60);
  });

  draw();
  return {
    dispatch,
    ticket,
    get state() { return state; },
    get generated() { return feedGenerated; },
    get drawnAt() { return drawnAt; },
  };
}
