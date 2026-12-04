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
