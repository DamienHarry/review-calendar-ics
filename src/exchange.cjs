"use strict";
// Local, date-only iCalendar exchange. Never resolve an attachment or URL.
const CalendarExchange = (() => {
  const planner = typeof module !== "undefined" && module.exports ? require("./balance.cjs") : ReviewPlanner;
  const MAX_ICS = 2 * 1024 * 1024;
  function fail(message, zh) {
    const error = new Error(message);
    error.zh = zh;
    throw error;
  }
  function invalid() {
    fail("Use a complete UTF-8 iCalendar 2.0 file with valid all-day dates.",
         "请选择完整的 UTF-8 iCalendar 2.0 文件，并检查全天事件日期。");
  }

  function fold(line) {
    const encoder = new TextEncoder();
    let out = "", count = 0;
    for (const c of line) {
      const bytes = encoder.encode(c).length;
      if (count + bytes > 75) {
        out += "\r\n ";
        count = 1;
      }
      out += c;
      count += bytes;
    }
    return out;
  }
  function escape(value) {
    return value.replace(/\\/g,"\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[,;]/g, c => "\\" + c);
  }
  function alias(index, zh) {
    return (zh ? "科目 " : "Topic ") + String(index).padStart(2, "0");
  }
  function titles(config, names, zh) {
    const list = planner.calendar(config).subjects;
    return list.map((item, i) => names ? item.topic : alias(i+1, zh));
  }
  function planFile(config, names = false, zh = false) {
    const labels = titles(config, names, zh);
    return {...config, topics: config.topics.map((t, i) => ({topic: labels[i], studied: t.studied}))};
  }
  function calendarFile(config, result, {names = false, zh = false, batch, stamp}) {
    if (result.summary.short) {
      fail("Resolve all pending reviews before exporting iCalendar.", "请先安排完所有待定复习，再导出日历。");
    }
    if (!/^[0-9a-f]{32}$/.test(batch) || !/^\d{8}T\d{6}Z$/.test(stamp)) {
      throw new Error("Expected a batch ID and UTC stamp.");
    }
    const labels = titles(config, names, zh);
    const order = [...config.days].sort((a,b) => a-b);
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Review Calendar//Study plan 1//EN",
                   "CALSCALE:GREGORIAN"];
    for (const row of [...result.rows].sort((a,b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id-b.id))) {
      const round = order.indexOf(row.offset) + 1;
      const summary = labels[row.topic-1] + (zh ? " · 第 " + round + " 次复习" : " · Review " + round);
      const end = planner.iso(planner.day(row.date)+1);
      lines.push("BEGIN:VEVENT", "UID:" + batch + "-" + row.id + "@review-calendar.local",
                 "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + row.date.replaceAll("-",""),
                 "DTEND;VALUE=DATE:" + end.replaceAll("-",""), "TRANSP:TRANSPARENT",
                 "SUMMARY:" + escape(summary), "END:VEVENT");
    }
    return lines.concat("END:VCALENDAR").map(fold).join("\r\n") + "\r\n";
  }

  // Only inspect property names, date boundaries, status and transparency.
  // Separators inside quoted property parameters do not end the header.
  function property(line) {
    let quoted = false, colon = -1;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      if (!quoted && line[i] === ":") { colon = i; break; }
    }
    if (colon < 1) invalid();
    const head = line.slice(0, colon);
    const key = head.split(";",1)[0].toUpperCase();
    if (!/^[A-Z0-9-]+$/.test(key)) invalid();
    return {key, head: head.toUpperCase(), value: line.slice(colon+1)};
  }
  function dateOnly(prop) {
    const s = prop.value;
    if (!/^\d{8}$/.test(s) || (prop.head !== prop.key+";VALUE=DATE" && prop.head !== prop.key)) invalid();
    return planner.day(s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6));
  }
  function rangeFor(item) {
    if (!item.DTSTART) invalid();
    const start = dateOnly(item.DTSTART);
    if (item.DTEND && item.DURATION) invalid();
    let end = start + 1;
    if (item.DTEND) end = dateOnly(item.DTEND);
    if (item.DURATION) {
      const match = /^\+?P(\d{1,6})([WD])$/i.exec(item.DURATION.value);
      if (!match) invalid();
      end = start + +match[1] * (match[2].toUpperCase() === "D" ? 1 : 7);
    }
    if (end <= start) invalid();
    return {start, end};
  }
  function readDays(raw, from, through, includeFree = false) {
    const lo = planner.day(from), hi = planner.day(through);
    if (lo > hi || hi - lo > 365) invalid();
    if (typeof raw !== "string" || raw.length > MAX_ICS || new TextEncoder().encode(raw).length > MAX_ICS) {
      fail("Choose an iCalendar file up to 2 MiB.", "日历文件不得超过 2 MiB。");
    }
    const text = raw.replace(/^\uFEFF/, "").replace(/\r?\n[ \t]/g, "");
    if (/\r(?!\n)|\0/.test(text)) invalid();
    const stack = [], ids = new Set();
    const counts = {events: 0, timed: 0, free: 0, cancelled: 0, outside: 0, included: 0};
    const spans = new Int32Array(hi-lo+2);
    const tracked = new Set(["DTSTART","DTEND","DURATION","TRANSP","STATUS","UID"]);
    let opened = false, closed = false, version = false, item = null, recurring = false;
    function finish() {
      const state = item.STATUS?.value.toUpperCase();
      if (state === "CANCELLED" && !recurring) { counts.cancelled++; return; }
      if (!item.DTSTART) invalid();
      if (/^\d{8}T\d{6}Z?$/i.test(item.DTSTART.value) && !/;VALUE=DATE(?:;|$)/.test(item.DTSTART.head)) {
        counts.timed++;
        return;
      }
      if (recurring) {
        fail("Expand recurring all-day events to individual dates first. No dates were applied.",
             "请先把重复的全天事件展开成单独日期。本次没有应用任何日期。");
      }
      const {start, end} = rangeFor(item);
      if (item.UID) {
        if (ids.has(item.UID.value)) {
          fail("Duplicate all-day event IDs. Export one calendar snapshot first.",
               "存在重复的全天事件编号，请导出单一版本的日历。");
        }
        ids.add(item.UID.value);
      }
      const flag = item.TRANSP?.value.toUpperCase();
      if (flag != null && !["TRANSPARENT","OPAQUE"].includes(flag)) invalid();
      if (!includeFree && flag === "TRANSPARENT") { counts.free++; return; }
      if (start > hi || end <= lo) { counts.outside++; return; }
      counts.included++;
      spans[Math.max(start,lo)-lo]++;
      spans[Math.min(end,hi+1)-lo]--;
    }
    for (const line of text.split(/\r?\n/)) {
      if (!line) continue;
      if (closed || line.length > 65536) invalid();
      const p = property(line), what = p.value.toUpperCase();
      if (p.key === "BEGIN") {
        if (!/^[A-Z0-9-]+$/.test(what) || stack.length >= 8 || what === "VALARM" && !stack.length) invalid();
        if (!stack.length) {
          if (opened || what !== "VCALENDAR") invalid();
          opened = true;
        } else if (what === "VCALENDAR") invalid();
        if (what === "VEVENT") {
          if (stack.length !== 1 || ++counts.events > 5000) invalid();
          item = Object.create(null);
          recurring = false;
        }
        stack.push(what);
      } else if (p.key === "END") {
        if (stack.pop() !== what) invalid();
        if (what === "VEVENT") { finish(); item = null; }
        if (what === "VCALENDAR") closed = true;
      } else if (!stack.length) invalid();
      else if (stack.length === 1) {
        if (p.key === "VERSION") {
          if (version || what !== "2.0") invalid();
          version = true;
        }
        if ((p.key === "CALSCALE" && what !== "GREGORIAN") ||
            (p.key === "METHOD" && what !== "PUBLISH")) invalid();
      } else if (item && stack.length === 2) {
        if (["RRULE","RDATE","EXDATE","EXRULE","RECURRENCE-ID"].includes(p.key)) recurring = true;
        if (tracked.has(p.key)) {
          if (Object.hasOwn(item, p.key)) invalid();
          item[p.key] = p;
        }
      }
    }
    if (!version || !closed || stack.length) invalid();
    const dates = [];
    let n = 0;
    for (let i = 0; i <= hi-lo; i++) {
      n += spans[i];
      if (n) dates.push(planner.iso(lo+i));
    }
    return {counts, dates};
  }

  function closeDates(config, days) {
    const actual = planner.calendar(config).dates;
    const requested = new Set(days);
    const fresh = new Set(actual.filter(d => d.limit && requested.has(d.date)).map(d => d.date));
    return {...config, off: [...config.off, ...fresh].sort(),
            exceptions: config.exceptions.filter(item => !fresh.has(item.date))};
  }
  return {fold, alias, planFile, calendarFile, readDays, closeDates, MAX_ICS};
})();
if (typeof module !== "undefined" && module.exports) module.exports = CalendarExchange;
