// Runs audit.js and audit.py on the same tricky CSV files and requires the same outcome.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { audit } from "../audit.js";

const HEADER = "order,item,delivery,pgi,invoice,credit_status";
const python = spawnSync("python3", ["--version"]).status === 0;
const folder = mkdtempSync(join(tmpdir(), "audit-parity-"));

const cases = {
  "clean file": `${HEADER}\n1,10,8,yes,,clear\n2,10,,no,9,blocked\n`,
  "UTF-8 BOM": `﻿${HEADER}\n1,10,8,yes,,clear\n`,
  "CRLF line endings": `${HEADER}\r\n1,10,8,yes,,clear\r\n2,10,,no,9,blocked\r\n`,
  "blank lines": `${HEADER}\n\n1,10,8,yes,,clear\n\n`,
  "upper-case values": `${HEADER}\n1,10,8,YES,,CLEAR\n`,
  "quoted field with a comma": `${HEADER}\n"1,a",10,8,yes,,clear\n`,
  "quote inside an unquoted field": `${HEADER}\n1,ab"c,8,yes,9,clear\n`,
  "space before a quoted field": `${HEADER}\n1, "x",8,yes,9,clear\n`,
  "too few fields": `${HEADER}\n1,10,8\n`,
  "bad PGI value": `${HEADER}\n1,10,8,maybe,,clear\n`,
  "bad credit status": `${HEADER}\n1,10,8,yes,,pending\n`,
  "wrong header": "a,b,c\n1,2,3\n"
};

function runJs(text) {
  try {
    return { ok: true, rows: audit(text).findings.map(row => row[4]).sort() };
  } catch {
    return { ok: false };
  }
}

function runPython(text, name) {
  const input = join(folder, `${name.replace(/\W+/g, "_")}.csv`);
  const output = `${input}.out`;
  writeFileSync(input, text, "utf8");
  const result = spawnSync("python3", ["audit.py", input, "--output", output], { encoding: "utf8" });
  if (result.status !== 0) return { ok: false };
  const lines = readFileSync(output, "utf8").trim().split(/\r?\n/).slice(1).filter(Boolean);
  return { ok: true, rows: lines.map(line => line.slice(line.lastIndexOf(",") + 1)).sort() };
}

for (const [name, text] of Object.entries(cases)) {
  test(`audit.js and audit.py agree: ${name}`, { skip: !python && "python3 not available" }, () => {
    const js = runJs(text);
    const py = runPython(text, name);
    assert.equal(js.ok, py.ok, `JS ok=${js.ok}, Python ok=${py.ok}`);
    if (js.ok) assert.deepEqual(js.rows, py.rows);
  });
}
