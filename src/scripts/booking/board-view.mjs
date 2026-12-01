// Booking board for /book: a reducer over the board model (board.mjs) and the DOM layer that
// draws it. One week at a time, one row per day, soft bands where the chosen meeting fits and a
// solid block that follows the pointer along a band. Without a valid, fresh version 2 feed nothing
// here runs and the page keeps its plain Motion links.

import {
  applyFilters, bandsByDay, establishedLength, isFreshFeed, isValidBoardFeed, localParts, nearestOpen, needsRefresh, openStarts,
  snapStart, STEP_MINUTES, visitorTimeZone, weekOf, weeksOf,
} from "./board.mjs";
import { bindClickEvents, formatDay, formatTime, formatUpdated } from "./timetable.mjs";

const STEP_MS = STEP_MINUTES * 6e4;
const DAY_MS = 864e5;
const dayKeyOfNumber = (dayNumber) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
const addDays = (key, days) => dayKeyOfNumber(Date.parse(`${key}T00:00:00Z`) / DAY_MS + days);

/* Feed and state */

/**
 * A copy of the feed without starts at or before `now`: runs that ended are dropped and a run
 * that has begun starts at its first half hour after `now`. The board and its suggestions read
 * only this copy, so nothing in the past can be offered.
 */
export function liveFeed(feed, now = new Date()) {
  const cutoff = now.getTime();
  return {
    ...feed,
    types: feed.types.map((type) => ({
      ...type,
      lengths: type.lengths.map((length) => ({
        ...length,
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
export function initialBoardState({ feed, timeZone = visitorTimeZone(), now = new Date(), typeId } = {}) {
  const live = liveFeed(feed, now);
  const type = findType(live, typeId) ?? live.types[0];
  return settle({
    feed: live, timeZone, now, typeId: type.id, minutes: establishedLength(type).minutes, filters: {}, week: null, selected: null,
  });
}

/**
 * State is {typeId, minutes, filters, week, selected} plus the feed, zone and clock it is read
 * against. Actions: type, length, filter, clearFilters, week, select, feed, and jump (show one
 * suggested start: its length, without filters that hide it, chosen).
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
      const feed = liveFeed(action.feed, now);
      const type = findType(feed, state.typeId) ?? feed.types[0];
      const minutes = type.lengths.some((length) => length.minutes === state.minutes) ? state.minutes : establishedLength(type).minutes;
      return settle({ ...state, feed, now, typeId: type.id, minutes }, { keepWeek: true });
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
  if (hour === 0) return "12 AM";
  if (hour === 12) return "Noon";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
};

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

/* DOM layer */

const PARTS = [["morning", "Morning", "before noon"], ["afternoon", "Afternoon", "noon to 5 PM"], ["evening", "Evening", "after 5 PM"]];
const WEEKDAYS = [[1, "Mon", "Monday"], [2, "Tue", "Tuesday"], [3, "Wed", "Wednesday"], [4, "Thu", "Thursday"], [5, "Fri", "Friday"], [6, "Sat", "Saturday"], [0, "Sun", "Sunday"]];
const PRESETS = [["this-week", "This week"], ["next-week", "Next week"], ["two-weeks", "Next two weeks"], ["all", "All four weeks"], ["custom", "Custom"]];

let boardCount = 0;

function element(doc, tag, attributes = {}, text) {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(name, value === true ? "" : String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Fetches and validates the version 2 feed; resolves to null on any failure, including the timeout. */
export async function loadBoardFeed(url, { timeoutMs = 2500, fetchImpl = globalThis.fetch } = {}) {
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
 * Draws the board into `root` and hides `fallback`. `copy.intro` is an optional opening sentence;
 * `copy.types` maps a feed type id to
 * {label, detail, color (a token name such as "--p-blue-vivid"), events: {minutes: event name}}.
 * Returns a controller ({dispatch, state}) when drawn, or false when the feed is invalid or stale,
 * leaving the page untouched.
 */
export function mountBoard({
  root, fallback, feed, timeZone = visitorTimeZone(), now = new Date(), copy = {}, feedUrl, timeoutMs = 2500, fetchImpl, clock = () => new Date(),
}) {
  if (!root || !isValidBoardFeed(feed) || !isFreshFeed(feed, now)) return false;
  let controller;
  try {
    controller = renderBoard(root, initialBoardState({ feed, timeZone, now }), { copy, generated: new Date(feed.generated), days: feed.days });
  } catch {
    root.replaceChildren();
    root.hidden = true;
    return false;
  }
  root.hidden = false;
  if (fallback) fallback.hidden = true;
  bindClickEvents(root.ownerDocument);
  if (feedUrl) watchFreshness({ root, fallback, controller, feedUrl, timeoutMs, fetchImpl, clock, mountedAt: now, generated: feed.generated });
  return controller;
}

// When the tab becomes visible again, refetches the feed if the Chicago date has changed since
// the board was drawn or the feed is over 30 minutes old. A failed refresh keeps the board
// unless its feed has gone stale, in which case the plain links return.
function watchFreshness({ root, fallback, controller, feedUrl, timeoutMs, fetchImpl, clock, mountedAt, generated }) {
  const doc = root.ownerDocument;
  let busy = false;
  doc.addEventListener("visibilitychange", async () => {
    if (doc.visibilityState !== "visible" || busy) return;
    const now = clock();
    if (!needsRefresh(mountedAt, generated, now)) return;
    busy = true;
    try {
      const fresh = await loadBoardFeed(feedUrl, { timeoutMs, ...(fetchImpl ? { fetchImpl } : {}) });
      const at = clock();
      if (fresh && isFreshFeed(fresh, at)) {
        controller.dispatch({ type: "feed", feed: fresh, now: at });
        mountedAt = at;
        generated = fresh.generated;
        root.hidden = false;
        if (fallback) fallback.hidden = true;
      } else if (!isFreshFeed({ generated }, at)) {
        root.hidden = true;
        if (fallback) fallback.hidden = false;
      }
    } finally {
      busy = false;
    }
  });
}

function renderBoard(root, initial, { copy, generated, days }) {
  const doc = root.ownerDocument;
  const id = `board-${(boardCount += 1)}`;
  let state = initial;
  const typeCopy = (typeId) => {
    const fromFeed = findType(state.feed, typeId);
    const extra = copy.types?.[typeId] ?? {};
    return { label: extra.label ?? fromFeed?.label ?? typeId, detail: extra.detail ?? "", color: extra.color, events: extra.events ?? {} };
  };
  const lengthOf = () => findType(state.feed, state.typeId).lengths.find((length) => length.minutes === state.minutes);

  root.replaceChildren();
  const board = element(doc, "div", { class: "board" });

  // Meeting type chips.
  const types = element(doc, "fieldset", { class: "board-types" });
  types.append(element(doc, "legend", { class: "board-legend" }, "What would you like to meet about?"));
  const chips = element(doc, "div", { class: "board-chips" });
  for (const type of state.feed.types) {
    const info = typeCopy(type.id);
    const chip = element(doc, "label", { class: "board-chip", style: info.color ? `--chip-color: var(${info.color})` : undefined });
    const input = element(doc, "input", { type: "radio", name: `${id}-type`, value: type.id });
    chip.append(input, element(doc, "span", { class: "board-swatch", "aria-hidden": "true" }), element(doc, "span", {}, info.label));
    chips.append(chip);
  }
  types.append(chips);
  const detail = element(doc, "p", { class: "board-detail" });

  // Length.
  const lengths = element(doc, "fieldset", { class: "board-lengths" });

  // Filters.
  const filters = element(doc, "div", { class: "board-filters" });
  const dates = element(doc, "fieldset", { class: "board-filter" });
  dates.append(element(doc, "legend", { class: "board-legend" }, "Dates"));
  const presets = element(doc, "div", { class: "board-toggles" });
  for (const [value, label] of PRESETS) {
    const option = element(doc, "label", { class: "board-toggle" });
    option.append(element(doc, "input", { type: "radio", name: `${id}-dates`, value }), element(doc, "span", {}, label));
    presets.append(option);
  }
  const custom = element(doc, "div", { class: "board-custom", hidden: true });
  const today = localParts(state.now, state.timeZone).key;
  const lastDay = addDays(today, Number.isInteger(days) && days > 0 ? days : 28);
  const fromInput = element(doc, "input", { type: "date", min: today, max: lastDay, "aria-label": "From" });
  const toInput = element(doc, "input", { type: "date", min: today, max: lastDay, "aria-label": "To" });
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

  // Week head, board, phone list, empty message.
  const head = element(doc, "div", { class: "board-head" });
  const prev = element(doc, "button", { type: "button", class: "board-page", "aria-label": "Previous week" }, "‹");
  const next = element(doc, "button", { type: "button", class: "board-page", "aria-label": "Next week" }, "›");
  const weekTitle = element(doc, "h2", { class: "board-week-title", "aria-live": "polite" });
  head.append(prev, weekTitle, next);
  const meta = element(doc, "p", { class: "board-meta" });
  meta.append(element(doc, "span", {}, `Times in ${state.timeZone}`), element(doc, "span", {}, `Updated ${formatUpdated(generated, state.timeZone)}`));
  const hint = element(doc, "p", { class: "sr-only", id: `${id}-hint` }, "Left and right arrow keys move through the open half hours. Enter chooses the time.");
  const week = element(doc, "div", { class: "board-week" });
  const list = element(doc, "ol", { class: "board-list" });
  const empty = element(doc, "div", { class: "board-empty", hidden: true });
  const live = element(doc, "p", { class: "sr-only", "aria-live": "polite" });

  // Confirm bar.
  const confirm = element(doc, "div", { class: "board-confirm", hidden: true, role: "region", "aria-label": "Chosen time" });

  const intro = copy.intro ? element(doc, "p", { class: "board-intro" }, copy.intro) : null;
  if (intro) board.append(intro);
  board.append(types, detail, lengths, filters, head, meta, hint, week, list, empty, confirm, live);
  root.append(board);

  /* Drawing */

  let drawnWeek = "";
  let drawnFeed = null;
  let cursor = null; // ms of the start the keyboard block sits on
  let weekStarts = [];
  const tracks = new Map(); // day key -> {track, ghost, chosen}

  const dispatch = (action) => {
    const nextState = boardReducer(state, action);
    if (nextState === state) return;
    state = nextState;
    draw();
  };

  const drawControls = () => {
    const info = typeCopy(state.typeId);
    board.style.setProperty("--type-color", info.color ? `var(${info.color})` : "var(--accent)");
    for (const input of chips.querySelectorAll("input")) input.checked = input.value === state.typeId;
    detail.textContent = info.detail;
    detail.hidden = !info.detail;

    const type = findType(state.feed, state.typeId);
    const signature = `${type.id}|${state.minutes}`;
    if (lengths.dataset.signature !== signature) {
      lengths.dataset.signature = signature;
      lengths.replaceChildren(element(doc, "legend", { class: "board-legend" }, "How long?"));
      const row = element(doc, "div", { class: "board-segments" });
      for (const length of type.lengths) {
        const option = element(doc, "label", { class: "board-segment" });
        const input = element(doc, "input", { type: "radio", name: `${id}-length`, value: String(length.minutes) });
        input.checked = length.minutes === state.minutes;
        option.append(input, element(doc, "span", {}, `${length.minutes} min`));
        row.append(option);
      }
      lengths.append(row);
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
  };

  const drawEmpty = (starts) => {
    empty.replaceChildren();
    const type = findType(state.feed, state.typeId);
    const info = typeCopy(state.typeId);
    const hasAny = openStarts(state.feed, state.typeId, state.minutes).length > 0;
    const message = hasAny
      ? "No open times match these filters."
      : `No ${state.minutes}-minute ${info.label.toLowerCase()} is open in the next four weeks.`;
    empty.append(element(doc, "p", {}, message));
    const near = nearestOpen(state.feed, state.typeId, state.minutes, state.filters, state.timeZone);
    if (near && near.start.getTime() > state.now.getTime()) {
      const sameLength = near.minutes === state.minutes;
      const text = `${sameLength ? "The nearest open time" : `The nearest open time at ${near.minutes} minutes`} is ${formatDay(localParts(near.start, state.timeZone).key)}, ${formatTime(near.start, state.timeZone)}.`;
      const button = element(doc, "button", { type: "button", class: "board-nearest" }, "Show it");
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

  const placeBlock = (block, date, span) => {
    const at = minutesOfDay(date, state.timeZone);
    const width = Math.min(state.minutes, 24 * 60 - at);
    block.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
    block.style.width = `${(width / (span.to - span.from)) * 100}%`;
  };

  const drawWeek = (starts) => {
    const monday = state.week;
    const mondayNumber = weekOf(monday);
    weekStarts = starts.filter((date) => weekOf(localParts(date, state.timeZone).key) === mondayNumber);
    const bands = bandsByDay(weekStarts, state.minutes, state.timeZone);
    const span = hourSpan(weekStarts, state.minutes, state.timeZone);
    const hours = (span.to - span.from) / 60;
    const weeks = weeksOf(starts, state.timeZone);
    prev.disabled = weeks.length === 0 || monday <= weeks[0];
    next.disabled = weeks.length === 0 || monday >= weeks.at(-1);
    weekTitle.textContent = `Week of ${formatWeek(monday)}`;
    week.replaceChildren();
    list.replaceChildren();
    tracks.clear();
    week.style.setProperty("--hours", String(hours));
    week.dataset.span = `${span.from}-${span.to}`;

    const scale = element(doc, "div", { class: "board-scale", "aria-hidden": "true" });
    scale.append(element(doc, "span", { class: "board-day-label" }));
    const ticks = element(doc, "div", { class: "board-ticks" });
    const every = hours > 10 ? 2 : 1;
    for (let at = span.from; at < span.to; at += 60 * every) {
      const tick = element(doc, "span", { class: "board-tick" }, formatHour(at));
      tick.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
      ticks.append(tick);
    }
    scale.append(ticks);
    week.append(scale);

    for (let offset = 0; offset < 7; offset += 1) {
      const key = dayKeyOfNumber(mondayNumber + offset);
      const dayBands = bands.get(key) ?? [];
      const label = formatDay(key);
      const row = element(doc, "div", { class: "board-day", "data-day": key, "data-empty": dayBands.length ? undefined : "true" });
      const name = element(doc, "span", { class: "board-day-label" });
      const [weekday, date] = label.split(", ");
      name.append(element(doc, "span", { class: "board-weekday" }, weekday.slice(0, 3)), element(doc, "span", {}, ` ${date}`));
      const track = element(doc, "div", { class: "board-track" });
      const ghost = element(doc, "div", { class: "board-block board-ghost", hidden: true, "aria-hidden": "true" });
      ghost.append(element(doc, "span", { class: "board-block-time" }));
      const chosen = element(doc, "div", { class: "board-block board-chosen", hidden: true, "aria-hidden": "true" });
      chosen.append(element(doc, "span", { class: "board-block-time" }));
      for (const [index, band] of dayBands.entries()) {
        const button = element(doc, "button", {
          type: "button", class: "board-band", "data-start": band.start.toISOString(), "data-last": band.starts.at(-1).toISOString(),
          "aria-pressed": "false", "aria-label": startLabel(band.start, state.minutes, state.timeZone), "aria-describedby": `${id}-hint`,
        });
        button.style.setProperty("--delay", `${Math.min(offset * 30 + index * 20, 240)}ms`);
        const at = minutesOfDay(band.start, state.timeZone);
        const end = Math.min(24 * 60, minutesOfDay(band.starts.at(-1), state.timeZone) + state.minutes);
        button.style.left = `${((at - span.from) / (span.to - span.from)) * 100}%`;
        button.style.width = `${((end - at) / (span.to - span.from)) * 100}%`;
        bindBand(button, band, { track, ghost, span, from: at, end });
        track.append(button);
      }
      track.append(ghost, chosen);
      if (!dayBands.length) track.append(element(doc, "span", { class: "board-none" }, "Nothing open"));
      row.append(name, track);
      week.append(row);
      tracks.set(key, { track, ghost, chosen, span });

      // Phone list: the same day as a list of time buttons.
      const item = element(doc, "li", { class: "board-list-day", "data-empty": dayBands.length ? undefined : "true" });
      item.append(element(doc, "h3", { class: "board-list-date" }, label));
      if (dayBands.length) {
        const times = element(doc, "div", { class: "board-list-times" });
        for (const date of dayBands.flatMap((band) => band.starts)) {
          const button = element(doc, "button", {
            type: "button", class: "board-time", "data-start": date.toISOString(), "aria-pressed": "false",
            "aria-label": startLabel(date, state.minutes, state.timeZone),
          }, formatTime(date, state.timeZone));
          button.addEventListener("click", () => dispatch({ type: "select", start: date.toISOString() }));
          times.append(button);
        }
        item.append(times);
      } else {
        item.append(element(doc, "p", { class: "board-none" }, "Nothing open"));
      }
      list.append(item);
    }
    if (weekStarts.length === 0) week.append(element(doc, "p", { class: "board-week-empty" }, "Nothing is open this week. Try the next one."));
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
    const lastAt = minutesOfDay(band.starts.at(-1), state.timeZone);
    const startAt = (clientX) => {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return band.starts[0];
      const pointer = span.from + ((clientX - rect.left) / rect.width) * (span.to - span.from);
      const fraction = lastAt === from ? 0 : (pointer - state.minutes / 2 - from) / (lastAt - from);
      return snapStart(band, fraction) ?? band.starts[0];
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
      button.setAttribute("aria-label", startLabel(date, state.minutes, state.timeZone));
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
      button.setAttribute("aria-label", startLabel(date, state.minutes, state.timeZone));
      hover(date);
    });
    button.addEventListener("blur", () => { ghost.hidden = true; });
    button.addEventListener("click", (event) => {
      const date = event.detail === 0 && cursor !== null && band.starts.some((d) => d.getTime() === cursor)
        ? new Date(cursor) : startAt(event.clientX);
      ghost.hidden = true;
      dispatch({ type: "select", start: date.toISOString() });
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
      const label = startLabel(date, state.minutes, state.timeZone);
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

  const drawSelection = () => {
    for (const { chosen } of tracks.values()) chosen.hidden = true;
    for (const button of list.querySelectorAll(".board-time")) button.setAttribute("aria-pressed", String(button.dataset.start === state.selected));
    for (const button of week.querySelectorAll(".board-band")) {
      const holds = state.selected !== null && state.selected >= button.dataset.start && state.selected <= button.dataset.last;
      button.setAttribute("aria-pressed", String(holds));
    }
    confirm.replaceChildren();
    if (!state.selected) {
      confirm.hidden = true;
      return;
    }
    const date = new Date(state.selected);
    const target = tracks.get(localParts(date, state.timeZone).key);
    if (target) showBlock(target.chosen, date);
    const info = typeCopy(state.typeId);
    const length = lengthOf();
    const summary = element(doc, "p", { class: "board-confirm-summary" },
      `${timeRange(date, state.minutes, state.timeZone)}, ${info.label}, ${state.minutes} minutes, on Zoom`);
    const action = element(doc, "a", {
      class: "board-confirm-button", href: length.href, target: "_blank", rel: "noopener",
      "data-goatcounter-click": info.events[state.minutes],
    }, "Book this time ");
    action.append(element(doc, "span", { "aria-hidden": "true" }, "↗"));
    action.setAttribute("aria-label", `Book this time on Motion, opens in a new tab`);
    const note = element(doc, "p", { class: "board-confirm-note" }, `Motion opens in a new tab. Pick ${formatTime(date, state.timeZone)} on ${formatDay(localParts(date, state.timeZone).key)} there to finish booking.`);
    const change = element(doc, "button", { type: "button", class: "board-confirm-clear" }, "Clear");
    change.addEventListener("click", () => dispatch({ type: "select", start: null }));
    const text = element(doc, "div", { class: "board-confirm-text" });
    text.append(summary, note);
    const actions = element(doc, "div", { class: "board-confirm-actions" });
    actions.append(action, change);
    confirm.append(text, actions);
    confirm.hidden = false;
    live.textContent = `Chosen: ${summary.textContent}`;
    bindClickEvents(doc);
  };

  function draw() {
    drawControls();
    const starts = visibleStarts(state);
    drawEmpty(starts);
    const signature = JSON.stringify([state.typeId, state.minutes, state.filters, state.week, state.now.getTime(), starts.length, starts[0]?.getTime()]);
    const showBoard = starts.length > 0;
    for (const node of [head, meta, week, list]) node.hidden = !showBoard;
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
    drawSelection();
  }

  /* Control events */

  chips.addEventListener("change", (event) => dispatch({ type: "type", typeId: event.target?.value }));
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
  prev.addEventListener("click", () => dispatch({ type: "week", delta: -1 }));
  next.addEventListener("click", () => dispatch({ type: "week", delta: 1 }));

  draw();
  return {
    dispatch,
    get state() { return state; },
  };
}
