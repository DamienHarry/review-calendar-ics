#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const {randomBytes} = require("node:crypto");
const {parseArgs} = require("node:util");
const planner = require("./src/balance.cjs");
const io = require("./src/exchange.cjs");

const HELP = `Usage: node balance.cjs plan.json [options]
  --format audit|counts|plan|ics    Default audit omits names. Counts also omits dates.
  --off dates.ics                   Block all-day events in the selected period.
  --include-free                    With --off, include transparent all-day events.
  --adjust slots|days               Use the proposed limit changes or wider date window.
  --names                           Include topic names in plan or ICS output.
  --zh                              Use Chinese aliases and event titles in plan or ICS.
  --check                           Exit 1 with valid output if reviews are still pending.
  -o, --output filename             Create a new file without replacing any existing file.
Only complete schedules can be written as ICS. Invalid input or usage exits 2.
`;

function read(file, bound) {
  const fd = fs.openSync(file, "r");
  try {
    const stats = fs.fstatSync(fd);
    if (!stats.isFile() || stats.size > bound) throw Error("Check input type and size.");
    const bytes = Buffer.alloc(bound+1);
    let size = 0;
    for (;;) {
      const got = fs.readSync(fd, bytes, size, bytes.length-size, null);
      if (!got) break;
      size += got;
      if (size > bound) throw Error("Input exceeds the size limit.");
    }
    return new TextDecoder("utf-8", {fatal:true}).decode(bytes.subarray(0, size));
  } finally { fs.closeSync(fd); }
}

function main() {
  let opts;
  try {
    opts = parseArgs({allowPositionals:true, options:{
      format:{type:"string", default:"audit"}, off:{type:"string"},
      "include-free":{type:"boolean"}, adjust:{type:"string"},
      names:{type:"boolean"}, zh:{type:"boolean"}, check:{type:"boolean"},
      output:{type:"string", short:"o"}, help:{type:"boolean", short:"h"},
    }, tokens:true});
  } catch { throw Error(HELP); }
  const {values:v, positionals:files} = opts;
  const flags = opts.tokens.filter(t => t.kind === "option").map(t => t.name);
  if (v.help) { process.stdout.write(HELP); return; }
  if (new Set(flags).size !== flags.length || files.length !== 1 || v.output === "" || v.off === "" ||
      !["audit","counts","plan","ics"].includes(v.format) || (v["include-free"] && !v.off) ||
      (v.adjust !== undefined && !["slots","days"].includes(v.adjust)) ||
      ((v.names || v.zh) && !["plan","ics"].includes(v.format))) throw Error(HELP);
  const raw = planner.parse(read(files[0], planner.MAX_BYTES));
  let input = raw?.format === "study-dates/1" ? planner.scheduleFor(planner.roster(raw)) : raw;
  planner.calendar(input);
  if (v.off) {
    const {counts, dates} = io.readDays(read(v.off, io.MAX_ICS), input.from, input.through, v["include-free"]);
    input = io.closeDates(input, dates);
    process.stderr.write("Calendar events " + JSON.stringify(counts) + "\n");
  }
  let result = planner.solve(input);
  if (v.adjust) {
    input = planner.apply(input, result, v.adjust === "days" ? "widen" : "repair");
    result = planner.solve(input);
  }
  let payload;
  if (v.format === "ics") {
    payload = io.calendarFile(input, result, {
      names: v.names, zh: v.zh, batch: randomBytes(16).toString("hex"),
      stamp: new Date().toISOString().replace(/[-:]/g,"").slice(0,15) + "Z",
    });
  } else {
    const data = v.format === "counts" ? result.summary :
      v.format === "plan" ? io.planFile(input, v.names, v.zh) : result;
    payload = JSON.stringify(data, null, 2) + "\n";
  }
  if (v.output) fs.writeFileSync(v.output, payload, {encoding:"utf8", flag:"wx"});
  else process.stdout.write(payload);
  if (v.check && result.summary.short) process.exitCode = 1;
}

try { main(); }
catch (error) {
  const safe = error.zh || error.message === HELP ? error.message : "Check input paths, UTF-8 encoding, size limits and the output filename.";
  process.stderr.write("Review Calendar · " + safe.trimEnd() + "\n");
  process.exitCode = 2;
}
