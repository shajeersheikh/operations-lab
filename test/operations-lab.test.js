"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const projects = require("../projects.js");

const tool = id => {
  const found = projects.find(project => project.id === id);
  assert.ok(found, `Expected tool "${id}" to exist`);
  return found;
};

test("catalogue contains ten uniquely identified tools", () => {
  assert.equal(projects.length, 10);
  assert.equal(new Set(projects.map(project => project.id)).size, 10);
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
