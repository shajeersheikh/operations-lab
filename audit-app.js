import { audit, labels, report } from "./audit.js";
const get = id => document.getElementById(id);
const filter = get("filter");
let data = { count: 0, findings: [] };
let loaded = false;
let request = 0;
let visible = [];
for (const [code, label] of Object.entries(labels)) filter.add(new Option(label, code));

function render() {
  get("rows").textContent = data.count;
  get("total").textContent = data.findings.length;
  get("blocked").textContent = data.findings.filter(row => row[4] === "CREDIT_BLOCKED").length;
  visible = data.findings.filter(row => !filter.value || row[4] === filter.value);
  const body = get("results");
  body.replaceChildren();
  for (const [order, item, delivery, invoice, code] of visible) {
    const row = body.insertRow();
    for (const value of [order, item, delivery, invoice]) row.insertCell().textContent = value || "—";
    const label = document.createElement("span");
    label.className = code === "CREDIT_BLOCKED" || code === "BILLING_BEFORE_CONFIRMED_PGI" ? "tag critical" : "tag";
    label.textContent = labels[code];
    row.insertCell().append(label);
  }
  const empty = get("empty");
  empty.hidden = visible.length > 0;
  empty.textContent = loaded ? "No findings match this view." : "Findings will appear here after an audit.";
  get("export").disabled = visible.length === 0;
}

async function run(read, name) {
  const current = ++request;
  const status = get("status");
  status.className = "";
  status.textContent = "Reading " + name + "…";
  data = { count: 0, findings: [] };
  loaded = false;
  filter.value = "";
  render();
  try {
    const next = audit(await read());
    if (current !== request) return;
    data = next;
    loaded = true;
    status.textContent = name + " audited. " + data.count + " rows checked.";
  } catch (error) {
    if (current !== request) return;
    status.className = "error";
    status.textContent = error.message;
  }
  render();
}

get("file").addEventListener("change", event => {
  const file = event.target.files[0];
  if (file) run(() => file.text(), file.name);
  event.target.value = "";
});
get("demo").addEventListener("click", () => run(async () => {
  const response = await fetch("sample.csv");
  if (!response.ok) throw new Error("The demo CSV could not be loaded.");
  return response.text();
}, "Synthetic demo"));
filter.addEventListener("change", render);
get("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([report(visible)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sap-o2c-findings.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
render();
