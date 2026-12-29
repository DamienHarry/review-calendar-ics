"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {spawnSync} = require("node:child_process");
const p = require("./src/balance.cjs");
const io = require("./src/exchange.cjs");
const sample = name => fs.readFileSync(path.join(__dirname,"examples",name),"utf8");
const week = p.parse(sample("week.json"));
const order = (a,b) => a-b;
const options = {batch:"0a2ad2f24e2848038bc4e08002ee61b4", stamp:"20280201T000000Z"};
const moved = p.solve(week);

test("twelve slots and nine requests still leave one shortage on leap day", () => {
  assert.deepEqual(moved, JSON.parse(sample("proof.json")));
  assert.deepEqual(moved.dates.map(d => d.target), [3,0,3,0,0,0,3]);
  assert.deepEqual(moved.dates.map(d => d.used), [2,0,2,1,0,1,2]);
  assert.deepEqual(moved.proof.tasks, [1,4,7]);
  assert.deepEqual(moved.proof.days.map(d => [d.date,d.usable]), [["2028-02-28",2],["2028-02-29",0]]);
  assert.equal(moved.proof.short, 1);
  assert.equal(moved.summary.available, 12);
  assert.ok(!/Optics|Waves|Circuits/.test(JSON.stringify(moved)));
  assert.ok(!/2028|02-29/.test(JSON.stringify(moved.summary)));
});

test("add one place or widen by one day, preserving the day off and original input", () => {
  const a = p.apply(week, moved, "repair"), b = p.apply(week, moved, "widen");
  assert.deepEqual(a, JSON.parse(sample("adjusted.json")));
  assert.deepEqual(p.solve(a), JSON.parse(sample("scheduled.json")));
  assert.equal(b.flex, 2);
  assert.deepEqual(p.solve(b).dates.map(d => d.used), [2,0,2,2,0,1,2]);
  assert.deepEqual(a.off, week.off);
  assert.equal(p.solve(a).summary.squaredDays, 2);
  assert.equal(p.solve(b).summary.squaredDays, 7);
  assert.equal(p.solve(b).summary.moved, 4);
  assert.deepEqual(week, JSON.parse(sample("week.json")));
  assert.throws(() => p.apply(a, p.solve(a), "widen"));
});

test("the same topic cannot be placed twice in a day even with a large daily capacity", () => {
  const spec = {...week, through:week.from, topics:week.topics.slice(0,1), limit:24,
                days:[2,1,4], flex:14, off:[]};
  const result = p.solve(spec);
  assert.equal(result.summary.assigned, 1);
  assert.equal(result.summary.short, 2);
  assert.equal(result.proof.slots, 1);
  assert.equal(result.proof.days[0].distinct, 1);
  assert.equal(result.proof.days[0].limit, 24);
  assert.equal(result.repair, null);
  assert.equal(result.widen, null);
});

test("all targets are counted, even outside the period or before any legal day", () => {
  const spec = {...week, topics:[{topic:"x",studied:"2028-03-06"}], flex:14};
  const r = p.solve(spec);
  assert.equal(r.summary.outside, 3);
  assert.equal(r.proof.days.length, 0);
  assert.equal(r.summary.short, 3);
  assert.equal(r.summary.maxShift, 0);
  assert.equal(r.repair, null);
  const inside = p.solve({...week, topics:[{topic:"x",studied:"2028-02-28"}], flex:2});
  assert.equal(inside.summary.short, 0);
  assert.equal(inside.summary.outside, 1);
  assert.ok(inside.rows.every(r => r.date > "2028-02-28"));
});

test("a weekend exception reopens just one date, a proposed fix never opens another", () => {
  const config = {...week, skipWeekends:true, exceptions:[{date:"2028-03-05",limit:1}]};
  const result = p.solve(config);
  assert.deepEqual(result.dates.map(d => d.limit), [2,0,2,2,2,0,1]);
  assert.deepEqual(result.repair.map(d => d.date), ["2028-02-28","2028-03-05"]);
  const updated = p.apply(config, result, "repair");
  assert.deepEqual(updated.exceptions.map(d => d.limit), [3,3]);
  assert.equal(p.solve(updated).summary.short, 0);
});

test("strict dates, normalized topic names and bounded JSON never show private payloads", () => {
  assert.equal(p.iso(p.day("0001-01-01")), "0001-01-01");
  assert.equal(p.iso(p.day("2028-02-29")), "2028-02-29");
  for (const date of ["0000-01-01","2027-02-29","2028-2-29","2028-04-31","not a date",null]) {
    assert.throws(() => p.day(date));
  }
  const topic = name => ({topic:name,studied:week.from});
  for (const fields of [
    {format:"backup"}, {notes:"SECRET"}, {topics:[]}, {topics:[topic("SECRET\nA")]},
    {topics:[topic("e\u0301"),topic("é ")]}, {topics:[topic("SECRET\u202e")]},
    {topics:[{...topic("A"),notes:"SECRET"}]}, {topics:[topic("\ud800")]},
    {flex:true}, {flex:15}, {limit:25}, {limit:0}, {limit:"4"}, {through:"2029-04-01"},
    {from:"2028-03-06"}, {off:[week.from, week.from]}, {off:["2027-01-01"]},
    {days:[1,1]}, {days:[0]}, {days:[3.5]}, {days:[]}, {days:[366]},
    {exceptions:[{date:week.off[0],limit:1}]}, {skipWeekends:"no"},
  ]) assert.throws(() => p.solve({...week,...fields}), err => !!err.zh && !err.message.includes("SECRET"));
  for (const raw of ['{"\\u0061":1,"a":2}','{"n":1.00000000000000000000001}', "1e3", "[", "[[[[[[[[[]]]]]]]]]",
                     sample("week.json")+" ".repeat(p.MAX_BYTES)]) {
    assert.throws(() => p.parse(raw));
  }
  assert.deepEqual(p.parse("\ufeff"+sample("week.json")), week);
  assert.equal(p.calendar({...week,topics:[topic("🎻")]}).subjects[0].topic, "🎻");
});

test("a Study Session Ledger handoff can contain only the last date and subject", () => {
  const list = p.roster(p.parse(sample("study-dates.json")));
  assert.deepEqual(list, week.topics);
  const spec = p.scheduleFor(list);
  assert.deepEqual([spec.from,spec.through],["2028-02-28","2028-03-06"]);
  assert.equal(p.solve(spec).summary.assigned, 9);
  assert.throws(() => p.roster([{id:1,notes:"private"}]));
  assert.throws(() => p.roster({format:"study-dates/1",topics:[{...list[0],notes:"private"}]}));
  const copy = io.planFile(week);
  assert.equal(copy.topics[0].topic,"Topic 01");
  assert.ok(!JSON.stringify(copy).includes("Optics"));
  assert.deepEqual(p.solve(copy), moved);
});

test("calendar output is opaque by default, folded at 75 octets and marked free", () => {
  const adjusted = p.apply(week, moved, "repair");
  const result = p.solve(adjusted);
  assert.throws(() => io.calendarFile(week,moved,options));
  const text = io.calendarFile(adjusted,result,options);
  assert.equal(text,sample("adjusted.ics"));
  assert.ok(!/Optics|Waves|Circuits/.test(text));
  assert.equal(new Set(text.match(/^UID:.*$/gm)).size,9);
  assert.equal(text.match(/^TRANSP:TRANSPARENT$/gm).length,9);
  assert.match(text,/DTSTART;VALUE=DATE:20280228\r\nDTEND;VALUE=DATE:20280229/);
  const topic = "光🎻,A;B\\C".repeat(16);
  const named = {...adjusted,topics:[{...week.topics[0],topic}, ...week.topics.slice(1)]};
  const output = io.calendarFile(named,p.solve(named),{...options,names:true,zh:true});
  assert.ok(output.split("\r\n").every(l => Buffer.byteLength(l) <= 75));
  const unfolded = output.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("光🎻\\,A\\;B\\\\C".repeat(16)+" · 第 1 次复习"));
  assert.deepEqual(output.match(/^UID:.*$/gm),text.match(/^UID:.*$/gm));
  assert.equal(io.readDays(text,week.from,week.through).counts.free,9);
  assert.equal(io.readDays(text,week.from,week.through,true).dates.length,5);
});


function days(...entries) {
  const raw = ["BEGIN:VCALENDAR","VERSION:2.0",
               ...entries.flatMap(s => ["BEGIN:VEVENT",s,"END:VEVENT"]), "END:VCALENDAR",""].join("\n");
  return io.readDays(raw,week.from,week.through);
}
test("read only all-day availability, not event descriptions, alarms, times or URLs", () => {
  const events = io.readDays(sample("closed.ics"), week.from, week.through);
  assert.deepEqual(events,{counts:{events:3,timed:1,free:1,cancelled:0,outside:0,included:1},dates:["2028-02-29"]});
  assert.deepEqual(io.readDays(sample("closed.ics"),week.from,week.through,true).dates,["2028-02-29","2028-03-03"]);
  const read = days(
    'DTSTART;VALUE=DATE:20280226\nDTEND;VALUE=DATE:20280301\nSUMMARY;LANGUAGE="en:US":SECRET',
    "DTSTART;VALUE=DATE:20280229\nDURATION:P2D\nBEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:SECRET\nEND:VALARM",
    "dtstart;value=date:20280\n 304\nDURATION:P1W\nURL:https://example.invalid/SECRET",
    "DTSTART:20280102\nDURATION:P1D",
    "DTSTART:20280303\nSTATUS:CANCELLED",
    "DTSTART;TZID=Europe/Berlin:20280302T090000\nRRULE:FREQ=DAILY");
  assert.deepEqual(read.dates,["2028-02-28","2028-02-29","2028-03-01","2028-03-04","2028-03-05"]);
  assert.deepEqual(read.counts,{events:6,timed:1,free:0,cancelled:1,outside:1,included:3});
  assert.ok(!JSON.stringify(read).includes("SECRET"));
  const input = {...week,exceptions:[{date:week.from,limit:4}]};
  const closed = io.closeDates(input, read.dates);
  assert.deepEqual(closed.off,read.dates);
  assert.equal(closed.exceptions.length,0);
  assert.deepEqual(io.closeDates(closed, read.dates),closed);
  assert.equal(input.exceptions[0].limit,4);
});

test("incomplete, recurring or contradictory all-day files stop before applying dates", () => {
  const event = "DTSTART;VALUE=DATE:20280229";
  for (const line of ["RRULE:FREQ=YEARLY","EXDATE:20280229","RDATE:20280229","DTSTART:20280229",
                      "DTEND;VALUE=DATE:20280229","DTEND:20280228","DURATION:-P1D","DURATION:PT1H",
                      "DURATION:P1D\nDTEND:20280301","TRANSP:UNKNOWN","END:VALARM","SUMMARY"]){
    assert.throws(() => days(event+"\n"+line));
  }
  assert.throws(() => days(event+"\nUID:same",event+"\nUID:same"));
  for (const text of ["","BEGIN:VCALENDAR\nVERSION:2.0",sample("closed.ics").repeat(2),"a".repeat(io.MAX_ICS+1)]) {
    assert.throws(() => io.readDays(text,week.from,week.through));
  }
});


// Direct enumeration of legal dates plus the pending choice. Does not use
// the planner's network, path costs, date iteration or tiebreak implementation.
function brute(config) {
  const add = (date,n) => new Date(Date.parse(date) + 86400000*n).toISOString().slice(0,10);
  const dates = [];
  for (let d = config.from; d <= config.through; d = add(d,1)) dates.push(d);
  const tasks = config.topics.flatMap((v,i) => config.days.map(offset => ({
    topic:i, eligible:dates.flatMap((d,k) => {
      const diff = Math.abs((Date.parse(d)-Date.parse(v.studied))/86400000-offset);
      if (config.off.includes(d) || d<=v.studied || diff>config.flex) return [];
      return [{index:k,diff}];
    }),
  })));
  const load = dates.map(() => new Set());
  let best = [Infinity,Infinity,Infinity,Infinity];
  function visit(k, missed, max, squares, pairs) {
    if (missed>best[0]) return;
    if (k === tasks.length) {
      const current = [missed,max,squares,pairs];
      for (let j=0;j<4;j++) {
        if (current[j] !== best[j]) {
          if (current[j] < best[j]) best=current;
          break;
        }
      }
      return;
    }
    const {topic, eligible} = tasks[k];
    for (const {index,diff} of eligible) {
      const group = load[index];
      if (group.size>=config.limit || group.has(topic)) continue;
      group.add(topic);
      visit(k+1, missed, Math.max(max,diff), squares+diff*diff, pairs+group.size-1);
      group.delete(topic);
    }
    visit(k+1,missed+1,max,squares,pairs);
  }
  visit(0,0,0,0,0);
  return best;
}

test("all four scheduling objectives match exhaustive enumeration on 450 small instances", () => {
  let x = 9991;
  const rnd = limit => ((x = (Math.imul(x,1664525)+1013904223) >>> 0) >>> 4) % limit;
  for (let i=0;i<450;i++) {
    const n = 1+rnd(3);
    const dates = ["2028-02-28","2028-02-29","2028-03-01","2028-03-02"].slice(0,1+rnd(4));
    const spec = {
      ...week, through:dates.at(-1), days:[1, 2+rnd(3)], flex:rnd(4), limit:1+rnd(3),
      off:dates.filter(() => rnd(5)===0),
      topics:week.topics.slice(0,n).map(t => ({...t, studied:["2028-02-26","2028-02-27","2028-02-28"][rnd(3)]})),
    };
    const r = p.solve(spec), s = r.summary;
    assert.deepEqual([s.short,s.maxShift,s.squaredDays,s.pairs],brute(spec),JSON.stringify(spec));
    if (r.proof) assert.equal(r.proof.required-r.proof.slots,s.short);
    for (const change of ["repair","widen"]) {
      if (r[change] !== null) assert.equal(p.solve(p.apply(spec,r,change)).summary.short,0);
    }
  }
});

test("up to 180 reviews, 366 days, and 14 days of flexibility", () => {
  const subjects = Array.from({length:15}, (_,i) => ({topic:"Unit "+i, studied:"2027-12-31"}));
  const spec = {...week,from:"2028-01-01",through:"2028-12-31",topics:subjects,off:[],
                days:Array.from({length:12},(_,i) => i*30+1),limit:1,flex:14};
  const r = p.solve(spec);
  assert.equal(r.summary.assigned,180);
  assert.equal(new Set(r.rows.map(x => x.date)).size,180);
  assert.equal(r.summary.maxShift,14);
  const extra = {topic:"Unit 16",studied:"2027-12-31"};
  assert.throws(() => p.solve({...spec,topics:[...subjects,extra]}));
});

function cli(args, code = 0) {
  const r = spawnSync(process.execPath, ["balance.cjs", ...args], {cwd: __dirname, encoding:"utf8"});
  assert.equal(r.status,code,r.stderr);
  if (code === 2) assert.equal(r.stdout,"");
  return r;
}
test("CLI supports checks, both remedies, protected output, and no name leakage", () => {
  const file = "examples/week.json";
  const run = cli([file,"--check"],1);
  assert.deepEqual(JSON.parse(run.stdout), moved);
  const counts = cli([file,"--format","counts"]);
  assert.deepEqual(JSON.parse(counts.stdout),moved.summary);
  const slots = cli([file,"--adjust","slots","--format","plan","--check"]);
  assert.deepEqual(p.solve(p.parse(slots.stdout)), JSON.parse(sample("scheduled.json")));
  assert.ok(!slots.stdout.includes("Optics"));
  const days = cli([file,"--adjust","days","--format","ics","--zh","--check"]);
  assert.equal(days.stdout.match(/^BEGIN:VEVENT$/gm).length,9);
  assert.ok(days.stdout.includes("科目 01"));
  const named = cli([file,"--adjust","slots","--format","ics","--names"]);
  assert.ok(named.stdout.includes("Optics"));
  const viaLedger = cli(["examples/study-dates.json","--off","examples/closed.ics","--check"],1);
  assert.equal(JSON.parse(viaLedger.stdout).summary.short,1);
  assert.ok(!viaLedger.stderr.includes("closed.ics") && viaLedger.stderr.includes('"timed":1'));
  for (const flags of [["--format","ics"],["--names"],["--check","--check"],["--include-free"],
                        ["--format","other"],["--output",""],["--off",file]]) cli([file,...flags],2);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"review-cli-"));
  try {
    const dest=path.join(dir,"PRIVATE_LOCATION.ics");
    cli([file,"--adjust","days","--format","ics","-o",dest]);
    const actual=fs.readFileSync(dest,"utf8");
    assert.ok(actual.startsWith("BEGIN:VCALENDAR\r\n"));
    const repeat=cli([file,"-o",dest],2);
    assert.ok(!repeat.stderr.includes("PRIVATE_LOCATION"));
    assert.equal(fs.readFileSync(dest,"utf8"),actual);
    fs.writeFileSync(dest,"{\"TOP_SECRET\":0,");
    assert.ok(!cli([dest],2).stderr.includes("TOP_SECRET"));
    fs.writeFileSync(dest,new Uint8Array([0xff]));
    cli([dest],2);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
