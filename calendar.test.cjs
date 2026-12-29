const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const html = readFileSync(join(__dirname,"index.html"),"utf8");
const code = html.slice(html.indexOf("function buildPlan("),html.indexOf("function icsText(",html.indexOf("function buildPlan(")));
const build=new Function(code+"\nreturn buildPlan;")();
test("count back across leap day and export exclusive ends",()=>{
 const p=build("折子戏","2028-03-01","0,1,7","before");
 assert.deepEqual(p.map(x=>x.date),["2028-02-23","2028-02-29","2028-03-01"]);
 assert.equal(p[1].end,"2028-03-01");assert.equal(p[1].offset,-1);
});
test("forward schedules keep the original meaning",()=>{
 assert.equal(build("Study","2028-02-28","1")[0].date,"2028-02-29");
 assert.throws(()=>build("Study","0001-01-01","1","before"));
});

const script=html.split("<script>")[1].split("</script>")[0];
const {asICS,unavailable,busy,alternatives,foldLine}=new Function(
  script.slice(script.indexOf("function buildPlan("),script.indexOf("let plan ="))+
  "\nreturn {asICS,unavailable,busy,alternatives,foldLine};")();

test("only real days, supported direction and printable single-line topics work",()=>{
  for(const invalid of ["2027-02-29","2028-13-20","0000-01-01","9999-12-31","1/1/2028"])
    assert.throws(()=>build("A",invalid,"0"));
  for(const invalid of ["", " \n ","x\0q","a\r\nUID:x","x".repeat(161)])
    assert.throws(()=>build(invalid,"2028-01-01","1"));
  assert.throws(()=>build("A","2028-01-01","2","unknown"));
  assert.throws(()=>build("A","2028-01-01",Array.from({length:151},(_,i)=>i).join(",")));
  assert.equal(build("A","2028-01-01","0","before")[0].offset,0);
  assert.throws(()=>unavailable("2028-02-29,2028-02-30"));
  assert.throws(()=>unavailable("0000-01-01"));
});
test("day-off conflicts and proposed alternatives preserve signed slots across a leap day",()=>{
  const anchor="2028-03-01",rules=unavailable("2028-02-29，2028-02-24\n2028-02-29");
  const plan=build("排练",anchor,"0, 1, 7","before");
  assert.equal(rules.dates.size,2);
  assert.deepEqual(plan.filter(r=>busy(r.date,rules)).map(r=>r.offset),[-1]);
  const choices=alternatives(plan,anchor,rules);
  assert.equal(choices.length,4);
  assert.equal(choices[0].delta,2);
  assert.equal(choices[0].anchor,"2028-03-03");
  for(const choice of choices){
    const p=build("排练",choice.anchor,"0,1,7","before");
    assert.ok(p.every(slot=>!busy(slot.date,rules)));
  }
  assert.equal(plan[1].date,"2028-02-29");
});
test("all-week plans cannot avoid weekends by shifting the reference",()=>{
  const plan=build("x","2029-01-01","0 1 2 3 4 5 6");
  assert.deepEqual(alternatives(plan,"2029-01-01",unavailable("",true)),[]);
  const edge=build("x","0001-01-01","0");
  assert.ok(alternatives(edge,"0001-01-01",unavailable("0001-01-01")).every(a=>a.delta>0));
  const high=build("x","9999-12-30","0");
  assert.ok(alternatives(high,"9999-12-30",unavailable("9999-12-30")).every(a=>a.delta<0));
});
test("UTF-8 lines fold at 75 octets with valid escaped calendar text and stable identities",()=>{
  const topic="🎼光谱,相位;组\\A".repeat(12);
  const plan=build(topic,"2028-02-28","3,1,1");
  const raw=asICS(plan,"20260201T120000Z");
  assert.ok(raw.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
  const unfolded=raw.replace(/\r\n /g,"");
  assert.match(unfolded,/SUMMARY:🎼光谱\\,相位\\;组\\\\A/);
  assert.match(unfolded,/DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301/);
  assert.equal(unfolded.match(/BEGIN:VEVENT/g).length,2);
  const ids=text=>text.replace(/\r\n /g,"").match(/^UID:.+$/gm);
  assert.deepEqual(ids(raw),ids(asICS(plan,"20261110T080001Z")));
  assert.equal(foldLine("a".repeat(75)+"🌲").split("\r\n")[1]," 🌲");
});
test("suggestions match an independent exhaustive search on 150 calendars",()=>{
  let seed=17;
  const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  const iso=n=>new Date(n*86400000).toISOString().slice(0,10);
  for(let i=0;i<150;i++){
    const start=18262+random(4900);
    const dates=new Set(Array.from({length:10},()=>start+random(70)-35));
    const days=Array.from({length:6},()=>random(18));
    const direction=i%2?"after":"before",weekends=i%3===0;
    const rules=unavailable([...dates].map(iso).join(" "),weekends);
    const plan=build("x",iso(start),days.join(","),direction);
    const expected=[];
    for(let d=1;d<=14;d++)for(const delta of [d,-d]){
      const actual=days.map(day=>start+delta+(direction==="after"?day:-day));
      if(!actual.some(day=>dates.has(day)||(weekends&&(day+3)%7>4)))expected.push(delta);
    }
    assert.deepEqual(alternatives(plan,iso(start),rules).map(r=>r.delta),expected.slice(0,4));
  }
});
