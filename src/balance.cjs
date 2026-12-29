"use strict";
// Day-level allocation for Review Calendar. The browser and CLI share this file.
const ReviewPlanner = (() => {
  const DAY = 86400000;
  const MAX_BYTES = 262144;
  const MAX_TOPICS = 24, MAX_TASKS = 180, MAX_FLEX = 14;

  function fail(message, zh) {
    const error = new Error(message);
    error.zh = zh;
    throw error;
  }
  function integer(value, a, b) {
    return Number.isInteger(value) && value >= a && value <= b;
  }
  function shape(obj, fields) {
    return obj && typeof obj === "object" && !Array.isArray(obj) &&
      Object.keys(obj).length === fields.length && fields.every(k => Object.hasOwn(obj, k));
  }
  function day(value) {
    if (typeof value === "string" && /^(?!0000)\d{4}-\d\d-\d\d$/.test(value)) {
      const d = Date.parse(value + "T00:00:00Z") / DAY;
      if (Number.isInteger(d) && iso(d) === value) return d;
    }
    fail("Enter a real date as YYYY-MM-DD.", "请用 YYYY-MM-DD 输入实际存在的日期。");
  }
  function iso(d) {
    const date = new Date(d * DAY);
    if (!(date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999)) {
      fail("Review dates must fit years 0001–9999.", "复习日期须位于公元 1 至 9999 年内。");
    }
    return date.toISOString().slice(0, 10);
  }

  // Never silently use the last copy of a repeated limit, subject or date.
  function parse(text) {
    if (typeof text !== "string" || text.length > MAX_BYTES ||
        new TextEncoder().encode(text).length > MAX_BYTES) {
      fail("Use one UTF-8 JSON file up to 256 KiB.", "请选择不超过 256 KiB 的 UTF-8 JSON 文件。");
    }
    text = text.replace(/^\uFEFF/, "");
    let input;
    try { input = JSON.parse(text); }
    catch { fail("Check the JSON syntax.", "请检查 JSON 格式。"); }
    const stack = [];
    for (const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
      const token = m[0];
      if (token === "{" || token === "[") {
        stack.push(token === "{" ? new Set() : null);
        if (stack.length > 8) fail("Too many nesting levels.", "文件嵌套层级过多。");
      } else if (token === "}" || token === "]") stack.pop();
      else if (token[0] === '"') {
        let at = m.index + token.length;
        while (/\s/.test(text[at])) at++;
        if (text[at] !== ":") continue;
        const seen = stack[stack.length - 1], key = JSON.parse(token);
        if (seen.has(key)) fail("Repeated property in JSON.", "JSON 中有重复属性。");
        seen.add(key);
      } else if (!/^\d{1,4}$/.test(token)) {
        fail("Use small whole numbers in JSON.", "JSON 数值请使用非负整数。");
      }
    }
    return input;
  }

  function topics(raw) {
    if (!Array.isArray(raw) || !integer(raw.length, 1, MAX_TOPICS)) {
      fail("Choose 1–24 different topics.", "请选择 1 至 24 个不同的主题。");
    }
    const names = new Set();
    return raw.map((item, i) => {
      if (!shape(item, ["topic", "studied"]) || typeof item.topic !== "string" ||
          !item.topic.trim() || item.topic.length > 160 ||
          /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u.test(item.topic)) {
        fail("Check the topic on row " + (i+1) + ". Use 1–160 printable characters.",
             "请检查第 " + (i+1) + " 行。主题须有 1 至 160 个可显示的字符。");
      }
      const name = item.topic.trim().normalize("NFC");
      if (names.has(name)) {
        fail("Use one study date per topic. Check row " + (i+1) + ".",
             "每个主题只填一个学习日，请检查第 " + (i+1) + " 行。");
      }
      names.add(name);
      day(item.studied);
      return {topic: name, studied: item.studied};
    });
  }

  function calendar(input) {
    const fields = ["format", "from", "through", "limit", "days", "flex",
                    "skipWeekends", "off", "exceptions", "topics"];
    if (!shape(input, fields) || input.format !== "review-plan/1") {
      fail("Expected a review-plan/1 file. Do not import a journal backup.",
           "请选择 review-plan/1 计划文件。请勿导入日志备份。");
    }
    const from = day(input.from), through = day(input.through);
    if (!integer(through - from, 0, 365) || input.through === "9999-12-31") {
      fail("Plan 1–366 consecutive days, ending by 9999-12-30.",
           "计划需覆盖连续的 1 至 366 天，最晚到 9999-12-30。");
    }
    if (!integer(input.limit, 1, MAX_TOPICS) || !integer(input.flex, 0, MAX_FLEX)) {
      fail("Set a daily limit of 1–24 and a shift of 0–14 days.",
           "每天可排 1 至 24 次，每次最多挪动 0 至 14 天。");
    }
    if (!Array.isArray(input.days) || !integer(input.days.length, 1, 12) ||
        input.days.some(d => !integer(d, 1, 365)) || new Set(input.days).size !== input.days.length) {
      fail("Use 1–12 distinct day offsets between 1 and 365.",
           "请输入 1 至 12 个不同的复习间隔，每个为 1 至 365 天。");
    }
    if (!Array.isArray(input.off) || !Array.isArray(input.exceptions) ||
        input.off.length + input.exceptions.length > 366 || typeof input.skipWeekends !== "boolean") {
      fail("Check the dates off and daily limits.", "请检查休息日和每日上限。");
    }
    const overrides = new Map();
    function special(date, limit) {
      const d = day(date);
      if (d < from || d > through || overrides.has(d) || !integer(limit, 0, MAX_TOPICS)) {
        fail("Use each special date once inside the plan. Limits can be 0–24.",
             "休息日与调整日期须在计划内，不能重复。单日上限为 0 至 24 次。");
      }
      overrides.set(d, limit);
    }
    for (const date of input.off) special(date, 0);
    for (const row of input.exceptions) {
      if (!shape(row, ["date", "limit"])) {
        fail("Each exception needs a date and a limit.", "单日调整需要日期和上限。");
      }
      special(row.date, row.limit);
    }
    const list = topics(input.topics);
    if (list.length * input.days.length > MAX_TASKS) {
      fail("Use up to 180 reviews. Reduce topics or intervals.", "复习总数最多 180 次，请减少主题或间隔。");
    }
    const dates = Array.from({length: through-from+1}, (_, index) => {
      const d = from + index, weekend = [0, 6].includes(new Date(d * DAY).getUTCDay());
      const limit = overrides.get(d) ?? (weekend && input.skipWeekends ? 0 : input.limit);
      return {date: iso(d), limit, weekend};
    });
    const intervals = [...input.days].sort((a, b) => a-b);
    const tasks = [];
    for (const [i, data] of list.entries()) {
      const anchor = day(data.studied);
      for (const offset of intervals) {
        const target = anchor + offset;
        tasks.push({id: tasks.length + 1, topic: i+1, offset, due: iso(target),
                    center: target-from, first: Math.max(0, anchor+1-from)});
      }
    }
    return {dates, tasks, subjects: list, flex: input.flex};
  }


  // A unit of flow represents one review. The intermediate (topic, day)
  // vertex gives that topic at most one review per day, across all offsets.
  function graph(data, flex, costed, expand = false) {
    const {tasks, dates, subjects} = data, n = tasks.length;
    const edges = [[], []]; // 0 source, 1 sink
    function vertex() { edges.push([]); return edges.length - 1; }
    function connect(a, b, room, cost = 0) {
      const edge = {to: b, room, cost, rev: edges[b].length};
      edges[a].push(edge);
      edges[b].push({to: a, room: 0, cost: -cost, rev: edges[a].length-1});
      return edge;
    }
    function send(u, e, quantity) {
      e.room -= quantity;
      edges[e.to][e.rev].room += quantity;
    }
    const unit = 1 + n * (n - 1) / 2; // larger than all possible pairs
    const addedSlot = (1 + n * flex * flex) * unit;
    const calendarNodes = dates.map(({limit}) => {
      const id = vertex();
      if (!costed) connect(id, 1, limit);
      else {
        // An extra slot costs more than every possible move and load pair.
        // Parallel arcs with cost 0,1,... count pairs that share a day.
        const bound = expand && limit ? subjects.length : Math.min(limit, subjects.length);
        for (let k = 0; k < bound; k++) connect(id, 1, 1, k + (k >= limit ? addedSlot : 0));
      }
      return id;
    });
    const pairs = new Map();
    const offers = tasks.map(task => {
      const id = vertex(), options = [];
      connect(0, id, 1);
      const lo = Math.max(task.first, task.center - flex);
      const hi = Math.min(dates.length - 1, task.center + flex);
      for (let d = lo; d <= hi; d++) {
        // Closed dates matter for the shortage explanation, even at cap 0.
        if (costed && !dates[d].limit) continue;
        const key = task.topic * dates.length + d;
        if (!pairs.has(key)) {
          const v = vertex();
          connect(v, calendarNodes[d], 1);
          pairs.set(key, v);
        }
        const cost = costed ? (d-task.center) ** 2 * unit : 0;
        // Greater than the entire source flow. A finite minimum cut never
        // crosses this edge, so all options of a reachable task stay visible.
        options.push({d, link: connect(id, pairs.get(key), n+1, cost)});
      }
      return {task, id, options};
    });
    return {edges, offers, send};
  }

  // Dinic feasibility check. After the final failed augmentation, the source
  // side of the cut also gives a concrete set of requests with too few slots.
  function capacity(data, flex, explain = false) {
    const {edges, offers, send} = graph(data, flex, false);
    const level = new Int32Array(edges.length);
    const next = new Int32Array(edges.length);
    const queue = new Int32Array(edges.length);
    function reachable() {
      level.fill(-1);
      level[0] = 0;
      queue[0] = 0;
      let last = 1;
      for (let i = 0; i < last; i++) {
        const u = queue[i];
        for (const e of edges[u]) {
          if (e.room && level[e.to] < 0) {
            level[e.to] = level[u] + 1;
            queue[last++] = e.to;
          }
        }
      }
      return level[1] >= 0;
    }
    // All augmenting paths here have unit bottlenecks at the source.
    function augment(u) {
      if (u === 1) return true;
      while (next[u] < edges[u].length) {
        const e = edges[u][next[u]];
        if (e.room && level[e.to] === level[u]+1 && augment(e.to)) {
          send(u, e, 1);
          return true;
        }
        next[u]++;
      }
      return false;
    }
    let count = 0;
    while (reachable()) {
      next.fill(0);
      while (augment(0)) count++;
    }
    if (!explain || count === offers.length) return {count};
    const indices = [], available = new Map();
    for (const {task, id, options} of offers) {
      if (level[id] < 0) continue;
      indices.push(task.id);
      for (const {d} of options) {
        if (!available.has(d)) available.set(d, new Set());
        available.get(d).add(task.topic);
      }
    }
    const days = [...available.keys()].sort((a,b) => a-b).map(d => {
      const {date, limit} = data.dates[d];
      const distinct = available.get(d).size;
      return {date, limit, distinct, usable: Math.min(limit, distinct)};
    });
    const slots = days.reduce((acc, d) => acc + d.usable, 0);
    if (indices.length-slots !== offers.length-count) throw new Error("Inconsistent shortage certificate.");
    return {count, proof: {tasks: indices, days, required: indices.length, slots, short: indices.length-slots}};
  }

  // Binary heap ordered by (distance, node) for reproducible shortest paths.
  function before(a, b) { return a.dist < b.dist || (a.dist === b.dist && a.id < b.id); }
  function push(heap, item) {
    let i = heap.length;
    heap.push(item);
    while (i > 0) {
      const parent = (i-1) >> 1;
      if (!before(item, heap[parent])) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = item;
  }
  function pop(heap) {
    const head = heap[0], tail = heap.pop();
    if (heap.length) {
      let i = 0;
      while (2*i+1 < heap.length) {
        let child = 2*i+1;
        if (child+1 < heap.length && before(heap[child+1], heap[child])) child++;
        if (!before(heap[child], tail)) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = tail;
    }
    return head;
  }

  // Successive shortest augmenting paths with reduced costs. Reverse edges
  // can reassign earlier choices. Every cost is an exact, safe integer.
  function assign(data, flex, count, expand = false) {
    const {edges, offers, send} = graph(data, flex, true, expand);
    const potential = new Float64Array(edges.length);
    const dist = new Float64Array(edges.length);
    const previous = new Int32Array(edges.length);
    const path = new Array(edges.length);
    for (let step = 0; step < count; step++) {
      const heap = [{id: 0, dist: 0}];
      dist.fill(Infinity);
      dist[0] = 0;
      while (heap.length) {
        const {id: u, dist: best} = pop(heap);
        if (best !== dist[u]) continue;
        for (const e of edges[u]) {
          if (!e.room) continue;
          const d = best + e.cost + potential[u] - potential[e.to];
          if (d >= dist[e.to]) continue;
          dist[e.to] = d;
          previous[e.to] = u;
          path[e.to] = e;
          push(heap, {id: e.to, dist: d});
        }
      }
      if (!Number.isFinite(dist[1])) {
        if (expand) return null;
        throw new Error("Schedule does not match its feasibility bound.");
      }
      for (let i = 0; i < dist.length; i++) if (Number.isFinite(dist[i])) potential[i] += dist[i];
      for (let v = 1; v !== 0; v = previous[v]) send(previous[v], path[v], 1);
    }
    const load = data.dates.map(() => 0);
    const rows = offers.map(({task, id, options}) => {
      const picked = options.find(o => edges[o.link.to][o.link.rev].room);
      if (picked) load[picked.d]++;
      return {
        id: task.id, topic: task.topic, offset: task.offset, due: task.due,
        date: picked ? data.dates[picked.d].date : null,
        shift: picked ? picked.d - task.center : null,
      };
    });
    return {rows, load};
  }


  function minimumFlex(data, count, lo, hi) {
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (capacity(data, mid).count >= count) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }
  function solve(input) {
    const data = calendar(input);
    const {dates, tasks, flex} = data;
    const {count, proof} = capacity(data, flex, true);
    const short = tasks.length - count;
    const smallest = minimumFlex(data, count, 0, flex);
    const {rows, load} = assign(data, smallest, count);
    const onTarget = dates.map(() => 0);
    let outside = 0;
    for (const task of tasks) {
      if (task.center >= 0 && task.center < dates.length) onTarget[task.center]++;
      else outside++;
    }
    const changes = rows.filter(r => r.shift !== null && r.shift !== 0);
    const summary = {
      format: "review-counts/1", topics: data.subjects.length, reviews: rows.length, assigned: count, short,
      available: dates.reduce((n, d) => n + d.limit, 0),
      outside, moved: changes.length, maxShift: smallest,
      squaredDays: changes.reduce((n, r) => n + r.shift ** 2, 0),
      pairs: load.reduce((n, x) => n + x*(x-1)/2, 0),
    };
    const result = {
      format: "review-schedule/1", summary, rows,
      dates: dates.map((p, i) => ({...p, target: onTarget[i], used: load[i]})),
      proof: proof || null, repair: null, widen: null,
    };
    if (short) {
      // Preview two alternatives. Neither may open a closed day, change the
      // period, drop a target or put two sessions of one topic on a date.
      const relaxed = assign(data, flex, rows.length, true);
      if (relaxed) {
        result.repair = relaxed.load.flatMap((limit, i) =>
          limit > dates[i].limit ? [{date: dates[i].date, limit, add: limit-dates[i].limit}] : []);
      }
      if (flex < MAX_FLEX && capacity(data, MAX_FLEX).count === rows.length) {
        result.widen = minimumFlex(data, rows.length, flex+1, MAX_FLEX);
      }
    }
    return result;
  }
  function apply(input, result, choice) {
    if (choice === "widen" && result.widen != null) return {...input, flex: result.widen};
    if (choice === "repair" && result.repair) {
      const limits = new Map(input.exceptions.map(item => [item.date, item.limit]));
      for (const {date, limit} of result.repair) limits.set(date, limit);
      return {...input, exceptions: Array.from(limits, ([date, limit]) => ({date, limit}))};
    }
    fail("This adjustment is unavailable.", "当前没有可选的调整。");
  }

  function roster(value) {
    if (!shape(value, ["format", "topics"]) || value.format !== "study-dates/1") {
      fail("Select study-dates/1 or review-plan/1. Keep journal backups in Study Session Ledger.",
           "请选择 study-dates/1 或 review-plan/1。日志备份请留在学习日志里。");
    }
    return topics(value.topics);
  }
  function scheduleFor(list, days = [1, 3, 7], flex = 1) {
    const anchors = list.map(t => day(t.studied));
    return {
      format: "review-plan/1", topics: list, days, flex, limit: 2, skipWeekends: false,
      from: iso(Math.min(...anchors) + Math.max(1, Math.min(...days)-flex)),
      through: iso(Math.max(...anchors) + Math.max(...days)+flex),
      off: [], exceptions: [],
    };
  }

  return {day, iso, parse, calendar, solve, apply, roster, scheduleFor, MAX_BYTES};
})();
if (typeof module !== "undefined" && module.exports) module.exports = ReviewPlanner;
