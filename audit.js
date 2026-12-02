export const labels = {
  CREDIT_BLOCKED: "Credit blocked",
  MISSING_DELIVERY: "Missing delivery",
  PGI_PENDING: "PGI pending",
  PGI_WITHOUT_DELIVERY: "PGI without delivery",
  BILLING_BEFORE_CONFIRMED_PGI: "Invoice without confirmed PGI",
  BILLING_PENDING: "Billing pending",
};

function parseCSV(input) {
  const rows = [];
  let row = [], field = "", quoted = false, closed = false;
  const endField = () => { row.push(field); field = ""; closed = false; };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };
  const text = input.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
    } else if (char === ",") endField();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      endRow();
    } else if (char === '"' && field === "" && !closed) quoted = true;
    else if (closed) throw new Error("Invalid CSV quoting.");
    else field += char; // a quote inside an unquoted field is literal text, like audit.py
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (row.length || field || closed) endRow();
  return rows;
}

export function audit(text) {
  const [header, ...rows] = parseCSV(text);
  if (header?.join(",") !== "order,item,delivery,pgi,invoice,credit_status") {
    throw new Error("CSV headers must match the sample file.");
  }
  const findings = [];
  rows.forEach((row, index) => {
    const [order, item, delivery, pgiInput, invoice, creditInput] = row.map(value => value.trim());
    const pgi = pgiInput?.toLowerCase();
    const credit = creditInput?.toLowerCase();
    if (row.length !== 6 || !order || !item || !["yes", "no"].includes(pgi)
        || !["clear", "blocked", "unknown"].includes(credit)) {
      throw new Error("Invalid data record " + (index + 1) + ". Check the six fields and status values.");
    }
    const add = code => findings.push([order, item, delivery, invoice, code]);
    if (credit === "blocked") add("CREDIT_BLOCKED");
    if (!delivery) add("MISSING_DELIVERY");
    if (delivery && pgi === "no") add("PGI_PENDING");
    if (pgi === "yes" && !delivery) add("PGI_WITHOUT_DELIVERY");
    if (invoice && (pgi === "no" || !delivery)) add("BILLING_BEFORE_CONFIRMED_PGI");
    if (delivery && pgi === "yes" && !invoice) add("BILLING_PENDING");
  });
  return { count: rows.length, findings };
}

export function report(findings) {
  const escape = value => {
    const safe = /^[=+\-@\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return "order,item,delivery,invoice,finding\r\n" +
    findings.map(row => row.map(escape).join(",")).join("\r\n") + "\r\n";
}
