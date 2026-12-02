"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const projects = require("../projects.js");

const tool = id => {
  const found = projects.find(project => project.id === id);
  assert.ok(found, `Expected tool "${id}" to exist`);
  return found;
};

test("catalogue contains eleven uniquely identified tools", () => {
  assert.equal(projects.length, 11);
  assert.equal(new Set(projects.map(project => project.id)).size, 11);
});

test("pricing simulator selects the first active table by configured priority", () => {
  const result = tool("pricing").run({
    priority: "191,150,350,516",
    asOf: "2026-11-29",
    records: "150,2026-01-01,2026-12-31,1240\n191,2026-12-01,2027-02-28,1180"
  });
  assert.deepEqual(result.rows[0], ["191", "No active record", "—"]);
  assert.equal(result.rows[1][0], "150");
  assert.equal(result.rows[1][1], "Selected");
  assert.match(result.rows[1][2].replace(/\\s/g, ""), /1,240/);
});

test("credit simulator flags exposure above the segment limit", () => {
  const result = tool("credit").run({limit:500000,orders:100000,deliveries:70000,ar:230000,proposed:130000});
  assert.equal(result.rows[3][1], "Block for review");
});

test("invoice split planner groups matching payer, date and currency", () => {
  const result = tool("invoice").run({
    mode:"group",
    items:"000010,P100,2026-11-29,PKR,9000\n000020,P100,2026-11-29,PKR,4500\n000030,P200,2026-11-29,PKR,7100"
  });
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0][2], "000010, 000020");
});

test("invoice cancellation policy blocks when PGI is complete", () => {
  const result = tool("cancellation").run({pgi:"yes",period:"open"});
  assert.equal(result.rows[0][1], "Block cancellation");
});

test("stock reorder planner calculates a positive replenishment quantity", () => {
  const result = tool("reorder").run({daily:12,lead:5,safety:20,onHand:51,incoming:10,coverage:7});
  assert.deepEqual(result.rows[1], ["Reorder point", "80"]);
  assert.deepEqual(result.rows[3], ["Suggested order", "103"]);
});

test("udhaar ledger nets payments against credit sales", () => {
  const result = tool("udhaar").run({ledger:"Ali,credit,1200\nAli,payment,500"});
  assert.equal(result.rows[0][0], "Ali");
  assert.deepEqual(result.rows[0].slice(1).map(value => value.replaceAll(String.fromCharCode(160), "")), ["Rs1,200", "Rs500", "Rs700"]);
});

test("SLA calculator identifies a breached response target", () => {
  const result = tool("sla").run({received:"2026-11-29T09:30",review:"2026-11-29T14:00",sla:4});
  assert.equal(result.rows[1][1], "Breached");
  assert.equal(result.rows[2][1], "30");
});

test("queue planner estimates ending backlog", () => {
  const result = tool("capacity").run({agents:7,hours:8,focus:75,handle:12,newCount:180,backlog:45});
  assert.deepEqual(result.rows[2], ["Projected ending backlog", "15"]);
});

test("QA scorecard passes the sample score when no critical failure exists", () => {
  const result = tool("qa").run({accuracy:90,resolution:85,communication:92,process:90,critical:"no"});
  assert.equal(result.rows[1][1], "Pass");
});

test("pricing simulator rejects invalid calendar dates", () => {
  assert.throws(() => tool("pricing").run({
    priority:"191",
    asOf:"2026-02-30",
    records:"191,2026-01-01,2026-12-31,100"
  }), /valid calendar date/i);
});

test("credit simulator rejects negative and non-finite inputs", () => {
  assert.throws(() => tool("credit").run({limit:500000,orders:-1,deliveries:0,ar:0,proposed:0}));
  assert.throws(() => tool("credit").run({limit:0,orders:0,deliveries:0,ar:0,proposed:0}));
});
test("reorder planner rejects zero demand and negative stock", () => {
  assert.throws(() => tool("reorder").run({daily:0,lead:5,safety:20,onHand:10,incoming:0,coverage:7}));
  assert.throws(() => tool("reorder").run({daily:1,lead:5,safety:20,onHand:-1,incoming:0,coverage:7}));
});
test("SLA and queue planners reject invalid operational inputs", () => {
  assert.throws(() => tool("sla").run({received:"2026-11-29T09:30",review:"2026-11-29T14:00",sla:0}));
  assert.throws(() => tool("capacity").run({agents:1.5,hours:8,focus:75,handle:12,newCount:0,backlog:0}));
  assert.throws(() => tool("capacity").run({agents:1,hours:8,focus:101,handle:12,newCount:0,backlog:0}));
});
test("QA scorecard rejects out-of-range scores and invalid critical flag", () => {
  assert.throws(() => tool("qa").run({accuracy:101,resolution:85,communication:92,process:90,critical:"no"}));
  assert.throws(() => tool("qa").run({accuracy:90,resolution:85,communication:92,process:90,critical:"maybe"}));
});


test("QA decision agrees with the displayed score", () => {
  const run = accuracy => tool("qa").run({ accuracy, resolution: 85, communication: 85, process: 85, critical: "no" }).rows;
  assert.equal(run(84.99)[0][1], "85%");
  assert.equal(run(84.99)[1][1], "Pass");
  assert.equal(run(84)[1][1], "Coaching needed");
});

test("reorder planner ignores floating-point noise (1.1 x 50 is 55, not 56)", () => {
  const rows = tool("reorder").run({ daily: 1.1, lead: 50, safety: 0, onHand: 0, incoming: 0, coverage: 0 }).rows;
  assert.equal(rows.find(row => row[0] === "Reorder point")[1], "55");
});

test("ABC analyzer rejects duplicate SKUs", () => {
  assert.throws(() => tool("abc").run({ items: "A,5,5\na,1,1" }), /Duplicate SKU/);
});

test("amounts accept plain decimals only (no hex, exponent or absurd sizes)", () => {
  const run = value => tool("invoice").run({ items: `3,p,2024-02-29,PKR,${value}` });
  assert.throws(() => run("0x10"));
  assert.throws(() => run("1e21"));
  assert.doesNotThrow(() => run("1200.50"));
});

test("trends rejects empty cells and short rows instead of treating them as zero", () => {
  const run = csv => tool("trends").run({ region: "Pakistan", csv });
  assert.throws(() => run("Week,a,b\n2026-01-01,5,\n2026-01-08,6,7\n2026-01-15,9,9"), /Empty value/);
  assert.throws(() => run("Week,a,b\n2026-01-01,5,5\n2026-01-08\n2026-01-15,9,9"), /columns/);
});

test("trends orders periods by date so latest is the newest", () => {
  const row = tool("trends").run({ region: "Pakistan", csv: "Week,a\n2026-01-08,5\n2026-01-01,1\n2026-01-15,9" }).rows[0];
  assert.deepEqual([row[5], row[9]], ["9", "Rising"]);
  assert.equal(row[8], "+8");
});

test("Google Trends CSV analyzer ranks latest relative interest and momentum",()=>{
  const r=tool("trends").run({region:"Pakistan",csv:["Week,alpha,beta","2026-11-03,20,40","2026-11-10,60,25","2026-11-17,80,10"].join("\n")});
  assert.equal(r.rows[0][4],"alpha");
  assert.equal(r.rows[0][5],"80");
  assert.equal(r.rows[0][9],"Rising");
  assert.equal(r.rows[1][9],"Falling");
});
test("Google Trends CSV analyzer rejects short data and out-of-range indexes",()=>{assert.throws(()=>tool("trends").run({region:"Pakistan",csv:"Week,alpha\n2026-11-03,20"}),/two time periods/);assert.throws(()=>tool("trends").run({region:"Pakistan",csv:"Week,alpha\n2026-11-03,120\n2026-11-10,30"}),/between 0 and 100/);});


test("Google Trends CSV analyzer skips export metadata and retains provenance",()=>{
  const source="https://trends.google.com/trends/explore?date=now%207-d&geo=PK";
  const r=tool("trends").run({
    region:"Pakistan",
    observedAt:"2026-12-01",
    sourceUrl:source,
    evidence:"Google Trends export; past 7 days.",
    csv:[
      "\uFEFFCategory: All categories",
      "Country: Pakistan",
      "",
      '"Week","Pakistan, retail","AI tools","isPartial"',
      "2026-11-03,20,5,false",
      "2026-11-10,80,<1,true"
    ].join("\r\n")
  });
  assert.equal(r.rows[0][0],"2026-12-01");
  assert.equal(r.rows[0][1],"Pakistan");
  assert.equal(r.rows[0][2],source);
  assert.equal(r.rows[0][3],"Google Trends export; past 7 days.");
  assert.equal(r.rows[0][4],"Pakistan, retail");
  assert.equal(r.rows[0][5],"80");
  assert.equal(r.rows[1][5],"0.5");
});

test("Google Trends CSV analyzer rejects malformed CSV and non-HTTP source URLs",()=>{
  assert.throws(()=>tool("trends").run({region:"Pakistan",sourceUrl:"javascript:alert(1)",csv:"Week,alpha\n2026-11-03,10\n2026-11-10,20"}),/Source URL/);
  assert.throws(()=>tool("trends").run({region:"Pakistan",csv:`Week,alpha
2026-11-03,10
2026-11-10,"20`}),/unmatched quote/i);
});
