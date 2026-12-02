"use strict";

const quantity = (key, label, value, extra = {}) => ({key, label, value, type: "number", min: 0, step: "any", ...extra});
const area = (key, label, value, hint) => ({key, label, value, hint, type: "textarea"});
const choice = (key, label, value, options) => ({key, label, value, options, type: "select"});
const money = value => value.toLocaleString("en-PK", {style:"currency", currency:"PKR", maximumFractionDigits:2});
const number = value => new Intl.NumberFormat("en", {maximumFractionDigits:2}).format(value);
const date = value => value.toISOString().slice(0,10);

function lines(text, columns) {
  const records = text.trim().split(/\r?\n/).filter(line => line.trim());
  if (!records.length) throw Error("Enter at least one row.");
  return records.map((line, index) => {
    const fields = line.split(",").map(value => value.trim());
    if (fields.length !== columns || fields.some(value => value === "")) throw Error("Check the values in row " + (index + 1) + ".");
    return fields;
  });
}

// Round away float noise (1.1 * 50 = 55.00000000000001) before taking a ceiling.
const ceil = value => Math.ceil(Number(value.toFixed(6)));

function csvRows(text) {
  const rawText = String(text || "");
  const source = rawText.charCodeAt(0) === 0xFEFF ? rawText.slice(1) : rawText;
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      if (cell.length) throw Error("Unexpected quote in CSV field.");
      quoted = true;
    } else if (char === ",") {
      row.push(cell); cell = "";
    } else if (char === "\n") {
      row.push(cell); rows.push(row); row = []; cell = "";
    } else if (char === "\r") {
      if (source[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else {
      cell += char;
    }
  }

  if (quoted) throw Error("CSV contains an unmatched quote.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function amount(text) {
  const clean = String(text).trim();
  const value = /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN; // plain decimals only: no 0x10, 1e21 or signs
  if (!Number.isFinite(value) || value > 1e12) throw Error("Use valid, nonnegative amounts.");
  return value;
}

function parseDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw Error("Use a date in YYYY-MM-DD format.");
  const value = new Date(text + "T00:00:00Z");
  if (!Number.isFinite(+value) || date(value) !== text) throw Error("Enter a valid calendar date.");
  return value;
}

const projects = [
  {
    id:"pricing", group:"SAP SD", title:"Pricing Priority Simulator",
    description:"Resolve a sales price from active condition records. This demo uses a configurable lookup order and selects the latest valid-from date when a table has overlapping records.",
    fields:[
      {key:"priority",label:"Table priority",value:"191,150,350,516"},
      {key:"asOf",label:"Pricing date",value:"2026-11-29",type:"date"},
      area("records","Condition records","150,2026-01-01,2026-12-31,1240\n191,2026-12-01,2027-02-28,1180\n350,2026-01-01,2027-03-31,1290","One per line. Table, valid from, valid to, price.")
    ],
    run({priority, asOf, records}){
      const tables = priority.split(",").map(value => value.trim());
      if (tables.some(value => !/^\d+$/.test(value)) || new Set(tables).size !== tables.length) throw Error("Enter unique comma-separated numeric table IDs.");
      const day = parseDate(asOf);
      const parsed = lines(records,4).map(([table,start,end,rate]) => {
        const from = parseDate(start), until = parseDate(end);
        if (from > until) throw Error("Valid-to must be on or after valid-from.");
        return {table,from,until,rate:amount(rate)};
      });
      let winner;
      const rows = tables.map(table => {
        const matches = parsed.filter(record => record.table === table && record.from <= day && day <= record.until)
          .sort((left,right) => right.from - left.from);
        if (!matches.length) return [table,"No active record","—"];
        if (winner) return [table,"Lower priority",money(matches[0].rate)];
        winner = matches[0];
        return [table,"Selected",money(winner.rate)];
      });
      return {headers:["Table","Lookup result","Rate"],rows};
    }
  },
  {
    id:"credit",group:"SAP SD",title:"Credit Exposure Simulator",
    description:"Estimate whether a proposed order fits a credit segment limit using a simplified sum of existing exposure and the new order.",
    fields:[quantity("limit","Segment limit (PKR)",500000),quantity("orders","Open orders (PKR)",100000),quantity("deliveries","Unbilled deliveries (PKR)",70000),quantity("ar","Open receivables (PKR)",230000),quantity("proposed","New order value (PKR)",130000)],
    run({limit,orders,deliveries,ar,proposed}){
      if (![limit,orders,deliveries,ar,proposed].every(value => Number.isFinite(value) && value >= 0)) throw Error("Enter valid, non-negative credit values.");
      if (limit <= 0) throw Error("Credit limit must be greater than zero.");
      const current = orders + deliveries + ar;
      const after = current + proposed;
      return {headers:["Metric","Result"],rows:[["Current exposure",money(current)],["Exposure after order",money(after)],["Remaining limit",money(limit-after)],["Simulated decision",after > limit ? "Block for review" : "Within credit limit"]]};
    }
  },
  {
    id:"invoice",group:"SAP SD",title:"Invoice Split Planner",
    description:"Plan an invoice per item or group eligible items by payer, billing date and currency. This is a simplified grouping model for practicing billing scenarios.",
    fields:[choice("mode","Grouping method","item",[["item","One invoice per item"],["group","Group matching billing fields"]]),area("items","Billing items","000010,P100,2026-11-29,PKR,9000\n000020,P100,2026-11-29,PKR,4500\n000030,P200,2026-11-29,PKR,7100","Item, payer, billing date, currency, amount.")],
    run({mode,items}){
      const groups = new Map();
      lines(items,5).forEach(([item,payer,day,currency,value],index) => {
        parseDate(day);
        currency = currency.toUpperCase();
        if (!/^[A-Z]{3}$/.test(currency)) throw Error("Use three-letter currency codes.");
        const key = mode === "item" ? index : JSON.stringify([payer,day,currency]);
        const record = groups.get(key) ?? {payer,day,currency,items:[],total:0};
        record.items.push(item);
        record.total += amount(value);
        groups.set(key,record);
      });
      return {headers:["Payer","Billing date","Items","Amount"],rows:Array.from(groups.values(), row => [row.payer,row.day,row.items.join(", "),row.currency+" "+number(row.total)])};
    }
  },
  {
    id:"cancellation",group:"SAP SD",title:"Invoice Cancellation Check",
    description:"Evaluate a custom VF11 policy. An open posting period and absence of completed PGI are required under this policy.",
    fields:[choice("pgi","PGI completed","yes",[["yes","Yes"],["no","No"]]),choice("period","Posting period","open",[["open","Open"],["closed","Closed"]])],
    run({pgi,period}){
      const reasons = [];
      if (period === "closed") reasons.push(["Posting period","Closed"]);
      if (pgi === "yes") reasons.push(["Goods issue","PGI completed"]);
      return {headers:["Check","Result"],rows:[["Decision",reasons.length ? "Block cancellation" : "Allowed by this policy"],...reasons]};
    }
  },
  {
    id:"reorder",group:"Retail",title:"Stock Reorder Planner",
    description:"Calculate the reorder point and suggested purchase quantity using average demand, lead time and a safety-stock buffer.",
    fields:[quantity("daily","Average daily demand",12),quantity("lead","Supplier lead time (days)",5),quantity("safety","Safety stock",20),quantity("onHand","Stock on hand",51),quantity("incoming","Incoming purchase quantity",10),quantity("coverage","Additional coverage after lead time (days)",7)],
    run({daily,lead,safety,onHand,incoming,coverage}){
      if (![daily,lead,safety,onHand,incoming,coverage].every(value => Number.isFinite(value) && value >= 0)) throw Error("Enter valid, non-negative inventory values.");
      if (daily <= 0) throw Error("Average daily demand must be greater than zero.");
      const reorderPoint = ceil(daily*lead+safety);
      const position = onHand+incoming;
      const target = ceil(daily*(lead+coverage)+safety);
      const order = position <= reorderPoint ? Math.max(0,target-position) : 0;
      return {headers:["Metric","Units"],rows:[["Inventory position",number(position)],["Reorder point",number(reorderPoint)],["Target level",number(target)],["Suggested order",number(order)]]};
    }
  },
  {
    id:"abc",group:"Retail",title:"ABC Inventory Analyzer",
    description:"Rank SKUs by annual consumption value. Items that cross a cutoff stay in the class they started in. Default cutoffs are 80% for A and 95% for B.",
    fields:[area("items","SKU activity","RICE-5KG,800,1400\nOIL-1L,500,490\nSOAP,900,80\nTEA,230,250\nSALT,160,70","SKU, annual quantity, unit cost (PKR).")],
    run({items}){
      const parsed = lines(items,3);
      const seen = new Set();
      for (const [sku] of parsed) {
        const key = sku.toLowerCase();
        if (seen.has(key)) throw Error("Duplicate SKU: "+sku+".");
        seen.add(key);
      }
      const records = parsed.map(([sku,volume,cost])=>[sku,amount(volume)*amount(cost)]).sort((left,right)=>right[1]-left[1]);
      const total = records.reduce((sum,row)=>sum+row[1],0);
      if (!total) throw Error("At least one SKU must have positive annual value.");
      let cumulative=0;
      return {headers:["SKU","Annual value","Cumulative","Class"],rows:records.map(([sku,value])=>{
        const previous = cumulative/total;
        const tier = previous < 0.8 ? "A" : previous < 0.95 ? "B" : "C";
        cumulative += value;
        return [sku,money(value),number(100*cumulative/total)+"%",tier];
      })};
    }
  },
  {
    id:"udhaar",group:"Retail",title:"Udhaar Ledger",
    description:"Reconcile customer credit sales and repayments. Use consistent customer names to see outstanding balances.",
    fields:[area("ledger","Transaction log","Ali,credit,1200\nSana,credit,850\nAli,payment,500\nSana,payment,250\nAhmed,credit,450","Customer, credit or payment, amount (PKR). Edit or append rows and rerun.")],
    run({ledger}){
      const balances = new Map();
      for (const [name,kind,value] of lines(ledger,3)){
        if (!["credit","payment"].includes(kind)) throw Error("Transaction type must be credit or payment.");
        const account = balances.get(name) ?? {credit:0,payment:0};
        account[kind] += Math.round(amount(value)*100);
        balances.set(name,account);
      }
      return {headers:["Customer","Credit sales","Paid","Net balance"],rows:Array.from(balances,([name,account])=>[name,money(account.credit/100),money(account.payment/100),money((account.credit-account.payment)/100)])};
    }
  },
  {
    id:"sla",group:"Support",title:"SLA Deadline Calculator",
    description:"Calculate a response deadline using elapsed clock hours. The tool uses UTC and counts weekends and holidays.",
    fields:[{key:"received",label:"Ticket opened (UTC)",type:"datetime-local",value:"2026-11-29T09:30"},{key:"review",label:"Check status at (UTC)",type:"datetime-local",value:"2026-11-29T14:00"},quantity("sla","Target response hours",4)],
    run({received,review,sla}){
      const start = Date.parse(received+"Z");
      const checked = Date.parse(review+"Z");
      if (!Number.isFinite(start) || !Number.isFinite(checked)) throw Error("Enter valid ticket and check times.");
      if (!Number.isFinite(sla) || sla <= 0) throw Error("SLA target must be greater than zero hours.");
      if (checked < start) throw Error("Check time must be on or after the ticket creation time.");
      const deadline = new Date(start+sla*3600000);
      if (!Number.isFinite(+deadline)) throw Error("SLA deadline is outside the supported date range.");
      const minutes = (deadline-checked)/60000;
      return {headers:["Metric","Result"],rows:[["Deadline (UTC)",deadline.toISOString().slice(0,16).replace("T"," ")],["Status",minutes < 0 ? "Breached" : minutes === 0 ? "Due now" : "Within SLA"],[minutes < 0 ? "Minutes overdue" : "Minutes remaining",number(Math.abs(minutes))]]};
    }
  },
  {
    id:"capacity",group:"Support",title:"Ticket Queue Capacity Planner",
    description:"Estimate how many tickets a team can resolve in a shift and whether the queue is expected to grow.",
    fields:[quantity("agents","Available agents",7,{step:1}),quantity("hours","Shift length (hours)",8),quantity("focus","Time available for ticket work (%)",75,{max:100}),quantity("handle","Average handle time (minutes)",12,{min:0.1}),quantity("newCount","Expected new tickets",180,{step:1}),quantity("backlog","Starting backlog",45,{step:1})],
    run({agents,hours,focus,handle,newCount,backlog}){
      if (!Number.isInteger(agents) || agents < 1) throw Error("Available agents must be a whole number of at least one.");
      if (!Number.isFinite(hours) || hours <= 0) throw Error("Shift length must be greater than zero.");
      if (!Number.isFinite(focus) || focus < 0 || focus > 100) throw Error("Available ticket-work time must be between 0% and 100%.");
      if (!Number.isFinite(handle) || handle <= 0) throw Error("Average handle time must be greater than zero.");
      if (!Number.isInteger(newCount) || newCount < 0 || !Number.isInteger(backlog) || backlog < 0) throw Error("Ticket counts must be non-negative whole numbers.");
      const capacity = Math.floor(agents*hours*60*focus/100/handle);
      const demand = newCount+backlog;
      return {headers:["Metric","Tickets"],rows:[["Total demand",number(demand)],["Estimated resolution capacity",number(capacity)],["Projected ending backlog",number(Math.max(0,demand-capacity))],["Spare capacity",number(Math.max(0,capacity-demand))]]};
    }
  },
  {
    id:"qa",group:"Support",title:"Support QA Scorecard",
    description:"Score ticket handling against weighted criteria. A critical policy failure triggers review regardless of the numerical score.",
    fields:[quantity("accuracy","Policy accuracy (0–100)",90,{max:100}),quantity("resolution","Resolution quality (0–100)",85,{max:100}),quantity("communication","Communication (0–100)",92,{max:100}),quantity("process","Documentation and process (0–100)",90,{max:100}),choice("critical","Critical policy failure","no",[["yes","Yes"],["no","No"]])],
    run({accuracy,resolution,communication,process,critical}){
      if (![accuracy,resolution,communication,process].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) throw Error("Each QA score must be between 0 and 100.");
      if (!["yes","no"].includes(critical)) throw Error("Select whether a critical policy failure occurred.");
      // Round first so the decision uses the value that is displayed (84.9965 shows as 85% and must pass).
      const score = Math.round(accuracy*35+resolution*30+communication*20+process*15)/100;
      return {headers:["Metric","Result"],rows:[["Weighted QA score",number(score)+"%"],["Decision",critical==="yes"?"Critical failure review":score>=85?"Pass":"Coaching needed"],["Pass threshold","85%"],["Weights","Accuracy 35%, resolution 30%, communication 20%, process 15%"]]};
    }
  }
  ,{
    id:"trends",group:"Analytics",title:"Google Trends CSV Analyzer",
    description:"Analyze exported Google Trends interest-over-time data and keep the observation date, region, source URL, and evidence note with each result.",
    fields:[
      {key:"region",label:"Region",value:"Pakistan",type:"text"},
      {key:"observedAt",label:"Observation date",value:"",type:"date"},
      {key:"sourceUrl",label:"Google Trends source URL",value:"",type:"url"},
      area("evidence","Evidence note","","Add the export time, selected time range, or a short note about the source snapshot."),
      area("csv","Google Trends CSV export","Category: All categories\nCountry: Pakistan\n\nWeek,sample topic A,sample topic B,sample topic C\n2026-11-03,25,10,4\n2026-11-10,45,18,8\n2026-11-17,68,20,12\n2026-11-24,90,32,15","Paste the full Google Trends CSV export. Metadata rows such as Category and Country are skipped; the first column should be Week, Day, Month, Date, or Time.")
    ],
    run({region,observedAt,sourceUrl,evidence,csv}){
      const selectedRegion = String(region || "").trim();
      if (!selectedRegion) throw Error("Enter the region used for the Google Trends export.");
      const observed = observedAt ? date(parseDate(observedAt)) : "Not recorded";
      const source = String(sourceUrl || "").trim();
      if (source && !(source.startsWith("https://") || source.startsWith("http://"))) throw Error("Source URL must begin with http:// or https://.");
      const evidenceNote = String(evidence || "").trim() || "No evidence note supplied.";

      const records = csvRows(csv);
      const headerIndex = records.findIndex(row => /^(week|day|month|date|time)$/i.test(String(row[0] || "").trim()) && row.length >= 2);
      if (headerIndex < 0) throw Error("Could not find a Google Trends header row. Include a Week, Day, Month, Date, or Time column.");
      const headers = records[headerIndex].map(value => value.trim());
      const hasPartial = /^(ispartial|is_partial)$/i.test(headers[headers.length - 1]);
      const terms = headers.slice(1, hasPartial ? -1 : undefined);
      if (!terms.length || terms.some(term => !term) || new Set(terms.map(term => term.toLowerCase())).size !== terms.length) {
        throw Error("Search-term headers must be present and unique.");
      }

      const dataRows = records.slice(headerIndex + 1).filter(row => row.some(value => value.trim()));
      // Export rows are normally oldest first; sort when every period is a real date so "latest" is the newest.
      if (dataRows.every(cells => /^\d{4}-\d{2}-\d{2}$/.test(cells[0].trim()) && !Number.isNaN(Date.parse(cells[0].trim())))) {
        dataRows.sort((x,y) => Date.parse(x[0].trim()) - Date.parse(y[0].trim()));
      }
      if (dataRows.length < 2) throw Error("Include a header row and at least two time periods.");
      const series = terms.map((term,index) => {
        const values = dataRows.map((cells,rowIndex) => {
          if (cells.length !== headers.length || !cells[0].trim()) throw Error("Check the number of columns in data row " + (rowIndex + 1) + ".");
          const raw = cells[index + 1].trim();
          if (raw === "") throw Error("Empty value for " + term + " on " + cells[0].trim() + ". Enter a number from 0 to 100, or <1.");
          const value = raw === "<1" ? 0.5 : Number(raw);
          if (!Number.isFinite(value) || value < 0 || value > 100) throw Error("Trend values must be between 0 and 100 (or <1).");
          return value;
        });
        const first = values[0], latest = values[values.length - 1], peak = Math.max(...values);
        const average = values.reduce((sum,value) => sum + value,0) / values.length;
        const change = latest - first;
        return {term,latest,peak,average,change,direction:change > 0 ? "Rising" : change < 0 ? "Falling" : "Stable"};
      }).sort((a,b) => b.latest - a.latest);

      return {
        headers:["Observed date","Region","Source URL","Evidence note","Search term","Latest index","Peak index","Average index","Change vs first","Direction"],
        rows:series.map(item => [observed,selectedRegion,source || "Not recorded",evidenceNote,item.term,number(item.latest),number(item.peak),number(item.average),(item.change > 0 ? "+" : "") + number(item.change),item.direction])
      };
    }
  }

];

if (typeof module !== "undefined") module.exports = projects;
