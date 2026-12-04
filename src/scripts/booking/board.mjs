// Board model for /book: pure functions over the version 2 availability feed. A feed lists, per
// meeting type and length, runs of open start times; everything here turns runs into starts,
// filters them by the visitor's own local days and hours, and groups them into bands. No DOM.

import { MOTION_PREFIX, isFreshFeed, localParts, visitorTimeZone, weekOf } from "./timetable.mjs";

export { isFreshFeed, localParts, visitorTimeZone, weekOf };

export const BOARD_FEED_VERSION = 2;
// Motion offers starts every 15 minutes. Feeds built before December 2, 2026 list only :00 and :30
// starts (step 30); both are accepted, and every grid calculation follows the feed's own step.
export const FEED_STEPS = [15, 30];
export const STEP_MINUTES = 15;
const DEFAULT_STEP = 30;
/** The spacing between a feed's starts, in milliseconds. */
export const stepMsOf = (feed) => (FEED_STEPS.includes(feed?.step) ? feed.step : DEFAULT_STEP) * 6e4;
const RUN_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 864e5;
const REFRESH_AFTER_MS = 30 * 6e4;

const parseStart = (value) => (typeof value === "string" && RUN_PATTERN.test(value) ? Date.parse(value) : NaN);
const onGrid = (ms, stepMs) => Number.isFinite(ms) && ms % stepMs === 0;
const dayKeyOfNumber = (dayNumber) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
const weekdayOfKey = (key) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
};

/** True for a successful version 2 feed with well-formed lengths and runs on its own 15- or 30-minute UTC grid. */
export function isValidBoardFeed(feed) {
  if (!feed || typeof feed !== "object") return false;
  if (feed.version !== BOARD_FEED_VERSION || feed.ok !== true) return false;
  if (!FEED_STEPS.includes(feed.step)) return false;
  const stepMs = feed.step * 6e4;
  if (!Number.isFinite(feed.days) || feed.days <= 0) return false;
  if (typeof feed.generated !== "string" || Number.isNaN(Date.parse(feed.generated))) return false;
  if (!Array.isArray(feed.types) || feed.types.length === 0) return false;
  return feed.types.every((type) =>
    type && typeof type === "object"
    && typeof type.id === "string" && /^[a-z0-9-]+$/.test(type.id)
    && typeof type.label === "string" && type.label.trim() !== ""
    && Array.isArray(type.lengths) && type.lengths.length > 0
    && type.lengths.every((length) =>
      length && typeof length === "object"
      && Number.isFinite(length.minutes) && length.minutes > 0
      && typeof length.href === "string" && length.href.startsWith(MOTION_PREFIX)
      && /^[a-z0-9-]+$/.test(length.href.slice(MOTION_PREFIX.length))
      && (length.extraStarts === undefined || (Array.isArray(length.extraStarts)
        && length.extraStarts.every((value) => onGrid(parseStart(value), 60000))))
      && Array.isArray(length.runs)
      && length.runs.every((run) => {
        if (!Array.isArray(run) || run.length !== 2) return false;
        const [first, last] = run.map(parseStart);
        return onGrid(first, stepMs) && onGrid(last, stepMs) && last >= first && last - first <= feed.days * DAY_MS;
      })));
}

/** The length a type is known by: the one whose link slug is the type id itself, else its first. */
export function establishedLength(type) {
  return type.lengths.find((length) => slugOf(length) === type.id) ?? type.lengths[0];
}

/**
 * Whether a board drawn at `mountedAt` from a feed generated at `generated` should be refetched at
 * `now`: the Chicago date has changed since mounting, or the feed is over 30 minutes old.
 */
export function needsRefresh(mountedAt, generated, now, timeZone = "America/Chicago") {
  const age = now.getTime() - Date.parse(generated);
  if (!Number.isFinite(age) || age > REFRESH_AFTER_MS) return true;
  return localParts(now, timeZone).key !== localParts(mountedAt, timeZone).key;
}

/** The Motion link slug of a length ("tutoring-session-90"). */
export const slugOf = (length) => length.href.slice(MOTION_PREFIX.length);

/**
 * A copy of the feed without the given starts. `taken` lists {slug, start}; each start is removed
 * from the length with that slug only, splitting its run around it.
 */
export function dropTaken(feed, taken = []) {
  if (!taken.length) return feed;
  const STEP_MS = stepMsOf(feed);
  return {
    ...feed,
    types: feed.types.map((type) => ({
      ...type,
      lengths: type.lengths.map((length) => {
        const gone = new Set(taken.filter((entry) => entry.slug === slugOf(length)).map((entry) => Date.parse(entry.start)));
        if (!gone.size) return length;
        const runs = length.runs.flatMap(([first, last]) => {
          const from = Date.parse(first);
          const to = Date.parse(last);
          const pieces = [];
          let open = null;
          for (let at = from; at <= to; at += STEP_MS) {
            if (gone.has(at)) {
              if (open !== null) pieces.push([open, at - STEP_MS]);
              open = null;
            } else if (open === null) open = at;
          }
          if (open !== null) pieces.push([open, to]);
          if (pieces.length === 1 && pieces[0][0] === from && pieces[0][1] === to) return [[first, last]];
          return pieces.map(([a, b]) => [new Date(a).toISOString(), new Date(b).toISOString()]);
        });
        const result = { ...length, runs };
        if (length.extraStarts) result.extraStarts = length.extraStarts.filter(start => !gone.has(Date.parse(start)));
        return result;
      }),
    })),
  };
}

/** Every start from first through last, `stepMinutes` apart, as ascending unique Dates. */
export function expandRuns(runs, stepMinutes = DEFAULT_STEP) {
  const step = stepMinutes * 6e4;
  const seen = new Set();
  for (const [first, last] of runs ?? []) {
    const from = Date.parse(first);
    const to = Date.parse(last);
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    for (let at = from; at <= to; at += step) seen.add(at);
  }
  return [...seen].sort((a, b) => a - b).map((ms) => new Date(ms));
}

const findLength = (feed, typeId, minutes) =>
  feed?.types?.find((type) => type.id === typeId)?.lengths?.find((length) => length.minutes === minutes);

/** Open starts for one meeting type and length; empty when the length is unknown or has no runs. */
export function openStarts(feed, typeId, minutes) {
  const length = findLength(feed, typeId, minutes);
  if (!length) return [];
  const singles = (length.extraStarts ?? []).map(start => [start, start]);
  return expandRuns([...length.runs, ...singles], stepMsOf(feed) / 6e4);
}

const partOfHour = (hour) => (hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");

/**
 * Keeps starts matching every given filter, judged in the visitor's zone. A missing or empty key
 * means no restriction. `from` and `to` are YYYY-MM-DD keys and are swapped when reversed;
 * weekdays use getDay numbering (0 = Sunday).
 */
export function applyFilters(starts, { from, to, parts, weekdays } = {}, timeZone) {
  let low = DAY_KEY.test(from ?? "") ? from : null;
  let high = DAY_KEY.test(to ?? "") ? to : null;
  if (low && high && low > high) [low, high] = [high, low];
  const partSet = Array.isArray(parts) && parts.length ? new Set(parts) : null;
  const daySet = Array.isArray(weekdays) && weekdays.length ? new Set(weekdays) : null;
  return starts.filter((date) => {
    const { key, hour } = localParts(date, timeZone);
    if (low && key < low) return false;
    if (high && key > high) return false;
    if (partSet && !partSet.has(partOfHour(hour))) return false;
    if (daySet && !daySet.has(weekdayOfKey(key))) return false;
    return true;
  });
}

/**
 * Groups starts by the visitor's local day, then merges into one band every start whose meeting
 * would touch or overlap the band so far: starts no further apart than the meeting's length (and
 * never less than the feed's step). Motion offers quarter-hour starts beside busy blocks and
 * half-hour starts across open mornings, so spacing within a band can vary; bands on one day never
 * overlap. A band ends when the meeting from its last start ends.
 */
export function bandsByDay(starts, minutes, timeZone, stepMinutes = DEFAULT_STEP) {
  const JOIN_MS = Math.max(stepMinutes, minutes) * 6e4;
  const days = new Map();
  for (const date of [...starts].sort((a, b) => a - b)) {
    const { key } = localParts(date, timeZone);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(date);
  }
  const result = new Map();
  for (const [key, list] of [...days.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const bands = [];
    for (const date of list) {
      const band = bands.at(-1);
      if (band && date - band.starts.at(-1) <= JOIN_MS) band.starts.push(date);
      else bands.push({ starts: [date] });
    }
    result.set(key, bands.map(({ starts: run }) => ({
      start: run[0], end: new Date(run.at(-1).getTime() + minutes * 6e4), starts: run,
    })));
  }
  return result;
}

/**
 * The start in a band closest to `target`, measured by `key` (by default the instant in ms; the
 * board passes clock minutes, the scale its track is drawn in). The first start when `target` is not
 * a number.
 */
export function nearestStart(band, target, key = (date) => date.getTime()) {
  if (!Number.isFinite(target)) return band.starts[0];
  let best = band.starts[0];
  for (const date of band.starts) if (Math.abs(key(date) - target) < Math.abs(key(best) - target)) best = date;
  return best;
}

/**
 * The clock minute of the start a pointer at clock minute `pointer` asks for, on a band drawn from
 * `from` to `end` whose last start is `lastAt`. The pointer marks the middle of the meeting. When
 * midnight cuts the last meeting short (`end - lastAt < minutes`), the mapping eases so the far
 * edge still reaches the last start. The answer lies between `from` and `lastAt`.
 */
export function pointerTarget(pointer, { from, lastAt, end, minutes }) {
  if (!(lastAt > from)) return from;
  const low = from + minutes / 2;
  const high = end - Math.min(minutes, end - lastAt) / 2;
  const target = high > low ? from + ((pointer - low) / (high - low)) * (lastAt - from)
    : from + ((pointer - from) / Math.max(1, end - from)) * (lastAt - from);
  return Math.min(lastAt, Math.max(from, target));
}

/** The start in a band nearest to `fraction` (0 to 1) of the way along its list of starts. */
export function snapStart(band, fraction) {
  const last = band.starts.length - 1;
  const position = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  return band.starts[Math.round(position * last)];
}

/** The Monday (YYYY-MM-DD) of each week that has a start, ascending. */
export function weeksOf(starts, timeZone) {
  const weeks = new Set(starts.map((date) => weekOf(localParts(date, timeZone).key)));
  return [...weeks].sort((a, b) => a - b).map(dayKeyOfNumber);
}

/**
 * Standing weekly times: a local weekday and clock time (in the visitor's zone) open in at least
 * `weeks` weeks in a row. Each is {weekday (0 = Sunday), hour, minute, first, starts}, where
 * `starts` is the earliest such run, followed for as many weeks as it lasts. Ordered Monday first,
 * then by time.
 */
export function weeklyTimes(starts, timeZone, weeks = 3) {
  const slots = new Map();
  for (const date of [...starts].sort((a, b) => a - b)) {
    const { key, hour, minute } = localParts(date, timeZone);
    const slot = `${weekdayOfKey(key)}|${hour}|${minute}`;
    if (!slots.has(slot)) slots.set(slot, new Map());
    // In a fall-back hour one clock time can repeat on a day; the first start keeps it.
    if (!slots.get(slot).has(key)) slots.get(slot).set(key, date);
  }
  const result = [];
  for (const [slot, days] of slots) {
    const [weekday, hour, minute] = slot.split("|").map(Number);
    for (const key of days.keys()) {
      const first = Date.parse(`${key}T00:00:00Z`) / DAY_MS;
      const run = Array.from({ length: weeks }, (_, week) => days.get(dayKeyOfNumber(first + 7 * week)));
      if (run.every(Boolean)) {
        while (days.has(dayKeyOfNumber(first + 7 * run.length))) run.push(days.get(dayKeyOfNumber(first + 7 * run.length)));
        result.push({ weekday, hour, minute, first: run[0], starts: run });
        break;
      }
    }
  }
  const order = (weekday) => (weekday + 6) % 7;
  return result.sort((a, b) => order(a.weekday) - order(b.weekday) || a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
}

/**
 * Earliest open time to suggest when the view is empty. Tries the chosen length first, then the
 * type's other lengths nearest in duration. Within a length it prefers a start the filters hide,
 * so the suggestion shows what the filters are excluding; otherwise the earliest start.
 */
export function nearestOpen(feed, typeId, minutes, filters, timeZone) {
  const type = feed?.types?.find((entry) => entry.id === typeId);
  if (!type) return null;
  const others = type.lengths.map((length) => length.minutes).filter((value) => value !== minutes)
    .sort((a, b) => Math.abs(a - minutes) - Math.abs(b - minutes) || a - b);
  for (const length of [minutes, ...others]) {
    const pool = openStarts(feed, typeId, length);
    if (pool.length === 0) continue;
    const shown = new Set(applyFilters(pool, filters, timeZone).map((date) => date.getTime()));
    const start = pool.find((date) => !shown.has(date.getTime())) ?? pool[0];
    return { start, minutes: length };
  }
  return null;
}
