"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g,"\n");
const sample = JSON.stringify(JSON.parse(read("examples/week.json"))).replace(/</g, "\\u003c");
const scripts = [read("src/balance.cjs"), read("src/exchange.cjs"), "(() => {",
                 "const SAMPLE = " + sample + ";", read("src/planner.js"), "})();"].join("\n");
if (/<\/script\b/i.test(scripts)) throw Error("Unescaped script closing tag.");
const page = read("src/calendar.in.html")
  .replace("<!-- PLANNER -->", () => read("src/planner.html"))
  .replace("/* PLANNER_CSS */", () => read("src/planner.css"))
  .replace("/* PLANNER_CODE */", () => scripts);
const extracted = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (extracted.length !== 2) throw Error("Unexpected number of scripts.");
new vm.Script(extracted.join("\n"));
if (process.argv.length === 2) fs.writeFileSync(path.join(__dirname, "index.html"), page);
else if (process.argv.length === 3 && process.argv[2] === "--check") {
  if (read("index.html") !== page) throw Error("Rebuild index.html with node build.cjs");
} else throw Error("Use node build.cjs [--check]");
console.log("index.html · " + Buffer.byteLength(page) + " bytes");
