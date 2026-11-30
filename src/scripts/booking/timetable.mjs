// Timetable for /book: open start times from the availability feed (version 1), drawn in the
// visitor's own time zone. Pure functions first; the DOM layer at the bottom only renders their
// output. Without a valid feed nothing here runs and the page keeps its five Motion links.

export const FEED_VERSION = 1;
export const MOTION_PREFIX = "https://app.usemotion.com/meet/ianhelfrich/";
const SLOT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;
const LOCALE = "en-US";

const formatterCache = new Map();
function formatter(timeZone, options) {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let value = formatterCache.get(key);
  if (!value) {
    value = new Intl.DateTimeFormat(LOCALE, { timeZone, ...options });
    formatterCache.set(key, value);
  }
  return value;
}

/** True when the feed matches contract version 1 and reports a successful calendar read. */
export function isValidFeed(feed) {
  if (!feed || typeof feed !== "object") return false;
  if (feed.version !== FEED_VERSION || feed.ok !== true) return false;
  if (typeof feed.generated !== "string" || Number.isNaN(Date.parse(feed.generated))) return false;
  if (!Array.isArray(feed.types) || feed.types.length === 0) return false;
  return feed.types.every((type) =>
    type && typeof type === "object"
    && typeof type.id === "string" && /^[a-z0-9-]+$/.test(type.id)
    && typeof type.label === "string" && type.label.trim() !== ""
    && Number.isFinite(type.minutes) && type.minutes > 0
    && typeof type.href === "string" && type.href.startsWith(MOTION_PREFIX)
    && /^[a-z0-9-]+$/.test(type.href.slice(MOTION_PREFIX.length))
    && Array.isArray(type.slots)
    && type.slots.every((slot) => typeof slot === "string" && SLOT_PATTERN.test(slot) && !Number.isNaN(Date.parse(slot))));
}

/** Calendar date and wall-clock time of an instant in a zone. */
export function localParts(date, timeZone) {
  const parts = Object.fromEntries(formatter(timeZone, {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return {
    key: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
  };
}

const keyToUTCNoon = (key) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
};

/** Day number of the Monday that starts the week containing a YYYY-MM-DD key. */
export function weekOf(key) {
  const noon = keyToUTCNoon(key);
  const dayNumber = Math.floor(noon.getTime() / 864e5);
  return dayNumber - ((noon.getUTCDay() + 6) % 7);
}

/**
 * Groups UTC slot strings by the visitor's calendar day. Slots at or before `now` are dropped,
 * days with no slots are omitted, and times within a day are ascending.
 */
export function groupSlotsByDay(slots, timeZone, now = new Date()) {
  const cutoff = now.getTime();
  const days = new Map();
  const instants = [...new Set(slots)].map((slot) => new Date(slot)).filter((date) => date.getTime() > cutoff);
  instants.sort((a, b) => a - b);
  for (const date of instants) {
    const parts = localParts(date, timeZone);
    if (!days.has(parts.key)) days.set(parts.key, []);
    days.get(parts.key).push({ date, hour: parts.hour, minute: parts.minute });
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, times]) => ({ key, times }));
}

const isRound = ({ minute }) => minute === 0 || minute === 30;
const minuteOf = ({ date, hour = 0, minute }) => (date ? date.getTime() / 6e4 : hour * 60 + minute);

/**
 * Keeps starts on the local hour and half hour. A :15 or :45 start stays when no :00 or :30
 * start lies within 30 minutes of it, so an opening reachable only off the half hour still shows.
 */
export function preferHalfHours(times) {
  const round = times.filter(isRound).map(minuteOf);
  return times.filter((time) => isRound(time) || !round.some((at) => Math.abs(at - minuteOf(time)) < 30));
}

export const formatDay = (key) => formatter("UTC", { weekday: "long", month: "long", day: "numeric" }).format(keyToUTCNoon(key));
export const formatDayShort = (key) => formatter("UTC", { weekday: "short", month: "short", day: "numeric" }).format(keyToUTCNoon(key));
export const formatTime = (date, timeZone) => formatter(timeZone, { hour: "numeric", minute: "2-digit" }).format(date);
/** Date and 12-hour time of the feed's generation, e.g. "Tue, Dec 8, 2:05 PM". */
export const formatUpdated = (date, timeZone) => `${formatDayShort(localParts(date, timeZone).key)}, ${formatTime(date, timeZone)}`;

/** A feed older than this is treated as unavailable; times booked since then would still look open. */
export const MAX_FEED_AGE_MS = 6 * 36e5;

/** True when the feed was generated no more than MAX_FEED_AGE_MS before `now` (and not far in its future). */
export function isFreshFeed(feed, now = new Date(), maxAgeMs = MAX_FEED_AGE_MS) {
  const age = now.getTime() - Date.parse(feed?.generated);
  return Number.isFinite(age) && age <= maxAgeMs && age >= -15 * 6e4;
}

/** Accessible name for one start time, e.g. "Tuesday, December 9, 5:30 PM, Tutoring session". */
export const slotLabel = (date, timeZone, typeLabel) => {
  const { key } = localParts(date, timeZone);
  return `${formatDay(key)}, ${formatTime(date, timeZone)}, ${typeLabel}`;
};

/** Everything the DOM layer draws, computed from a valid feed. */
export function buildTimetable(feed, { timeZone, now = new Date() } = {}) {
  return {
    timeZone,
    updated: formatUpdated(new Date(feed.generated), timeZone),
    horizonDays: Number.isInteger(feed.days) && feed.days > 0 ? feed.days : null,
    types: feed.types.map((type) => {
      let previousWeek = null;
      const days = groupSlotsByDay(type.slots, timeZone, now).map(({ key, times }) => {
        const week = weekOf(key);
        const newWeek = previousWeek !== null && week !== previousWeek;
        previousWeek = week;
        return {
          key,
          label: formatDayShort(key),
          newWeek,
          times: preferHalfHours(times).map(({ date }) => ({
            iso: date.toISOString(),
            text: formatTime(date, timeZone),
            label: slotLabel(date, timeZone, type.label),
          })),
        };
      });
      return { id: type.id, label: type.label, minutes: type.minutes, href: type.href, days };
    }),
  };
}

export function visitorTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Fetches and validates the feed; resolves to null on any failure, including the timeout. */
export async function loadFeed(url, { timeoutMs = 2500, fetchImpl = globalThis.fetch } = {}) {
  if (!url || typeof fetchImpl !== "function") return null;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller?.signal, cache: "no-store", credentials: "omit" });
    if (!response.ok) return null;
    const feed = await response.json();
    return isValidFeed(feed) ? feed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* DOM layer */

function element(doc, tag, attributes = {}, text) {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(name, value === true ? "" : String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Draws the timetable into `root`. `details` maps a Motion href to { detail, event } from the
 * page's booking links, so descriptions and click-event names stay in one place.
 */
export function renderTimetable(root, model, { details = {}, selected } = {}) {
  const doc = root.ownerDocument;
  const types = model.types;
  let current = types.find(({ id }) => id === selected) ?? types[0];

  root.replaceChildren();
  const note = element(doc, "p", { class: "timetable-note" },
    "Each time opens my Motion booking page in a new tab ↗. Choose the same time there to book it.");
  const heading = element(doc, "h2", { class: "sr-only" });
  const meta = element(doc, "p", { class: "timetable-meta" });
  meta.append(element(doc, "span", {}, `Times in ${model.timeZone}`), element(doc, "span", {}, `Updated ${model.updated}`));

  const fieldset = element(doc, "fieldset", { class: "timetable-types" });
  fieldset.append(element(doc, "legend", { class: "sr-only" }, "Meeting type"));
  const segments = element(doc, "div", { class: "timetable-segments" });
  for (const type of types) {
    const label = element(doc, "label", { class: "timetable-segment" });
    const input = element(doc, "input", { type: "radio", name: "timetable-type", value: type.id });
    input.checked = type === current;
    const name = element(doc, "span", { class: "timetable-segment-name" }, type.label);
    const minutes = element(doc, "span", { class: "timetable-segment-minutes" }, `${type.minutes} min`);
    label.append(input, name, minutes);
    segments.append(label);
  }
  fieldset.append(segments);

  const detail = element(doc, "p", { class: "timetable-detail" });
  const grid = element(doc, "div", { class: "timetable-grid" });

  const draw = () => {
    const info = details[current.href] ?? {};
    detail.textContent = info.detail ?? "";
    detail.hidden = !info.detail;
    heading.textContent = `${current.label} start times`;
    grid.replaceChildren();
    if (current.days.length === 0) {
      const span = model.horizonDays ? `in the next ${model.horizonDays} days` : "right now";
      const empty = element(doc, "p", { class: "timetable-empty" }, `No open times ${span}; later dates are on the `);
      const link = element(doc, "a", { href: current.href, target: "_blank", rel: "noopener", "data-goatcounter-click": info.event }, "Motion booking page");
      empty.append(link, ".");
      grid.append(empty);
      return;
    }
    const list = element(doc, "ol", { class: "timetable-days", "aria-label": `${current.label} start times` });
    for (const day of current.days) {
      const row = element(doc, "li", { class: "timetable-day", "data-new-week": day.newWeek ? "true" : undefined });
      row.append(element(doc, "h3", { class: "timetable-date" }, day.label));
      const times = element(doc, "ul", { class: "timetable-times" });
      for (const time of day.times) {
        const item = element(doc, "li");
        const link = element(doc, "a", {
          href: current.href, target: "_blank", rel: "noopener", "aria-label": `${time.label}, opens Motion in a new tab`,
          "data-goatcounter-click": info.event,
        });
        link.append(element(doc, "time", { datetime: time.iso }, time.text));
        item.append(link);
        times.append(item);
      }
      row.append(times);
      list.append(row);
    }
    grid.append(list);
  };

  fieldset.addEventListener("change", (event) => {
    const next = types.find(({ id }) => id === event.target?.value);
    if (!next || next === current) return;
    current = next;
    draw();
    bindClickEvents(doc);
  });

  draw();
  root.append(fieldset, detail, heading, note, meta, grid);
  return {
    select(id) {
      const next = types.find((type) => type.id === id);
      if (next) { current = next; draw(); bindClickEvents(doc); }
    },
  };
}

/**
 * GoatCounter binds [data-goatcounter-click] listeners only when bind_events runs, so links drawn
 * later need another call. count.js skips elements it has already bound, so repeats are safe.
 */
export function bindClickEvents(doc) {
  try {
    doc.defaultView?.goatcounter?.bind_events?.();
  } catch {
    // Analytics never blocks booking.
  }
}

/**
 * Replaces the link list with the timetable when `feed` is valid. Returns true when drawn;
 * otherwise leaves the page untouched.
 */
export function mountTimetable({ root, fallback, feed, timeZone = visitorTimeZone(), now = new Date(), details = {} }) {
  if (!root || !isValidFeed(feed) || !isFreshFeed(feed, now)) return false;
  try {
    const model = buildTimetable(feed, { timeZone, now });
    renderTimetable(root, model, { details });
  } catch {
    root.replaceChildren();
    root.hidden = true;
    return false;
  }
  root.hidden = false;
  if (fallback) fallback.hidden = true;
  bindClickEvents(root.ownerDocument);
  return true;
}
