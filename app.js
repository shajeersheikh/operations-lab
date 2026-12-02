"use strict";

const get = id => document.getElementById(id);
const form = get("form");
let current;
let selected = "All";

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function showCards() {
  get("cards").replaceChildren();
  for (const project of projects.filter(project => selected === "All" || selected === project.group)) {
    const card = element("a", "", "card");
    card.href = "#" + project.id;
    card.append(element("p", project.group, "eyebrow"), element("h3", project.title), element("p", project.description));
    get("cards").append(card);
  }
  for (const button of get("categories").children) button.setAttribute("aria-pressed", button.textContent === selected);
}

for (const category of ["All", ...new Set(projects.map(project => project.group))]) {
  const button = element("button", category);
  button.addEventListener("click", () => { selected = category; showCards(); });
  get("categories").append(button);
}

function run() {
  const output = get("output");
  const error = get("error");
  output.replaceChildren();
  error.textContent = "";
  try {
    const values = Object.fromEntries(current.fields.map(field => {
      const input = form.elements.namedItem(field.key);
      return [field.key, field.type === "number" ? input.valueAsNumber : input.value];
    }));
    const {headers, rows} = current.run(values);
    const table = document.createElement("table");
    const heading = table.createTHead().insertRow();
    for (const text of headers) {
      const cell = element("th", text);
      cell.scope = "col";
      heading.append(cell);
    }
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    const wrapper = element("div", "", "table-wrap");
    wrapper.append(table);
    output.append(wrapper);
  } catch (issue) {
    error.textContent = issue.message;
  }
}

function route() {
  current = projects.find(project => location.hash === "#" + project.id);
  get("home").hidden = Boolean(current);
  get("workspace").hidden = !current;
  if (!current) return;
  get("title").textContent = current.title;
  get("category").textContent = current.group;
  get("description").textContent = current.description;
  build();
  get("title").focus();
  window.scrollTo(0,0);
}

// Rebuilds the form from the current project's defaults. "Load sample" calls this directly so
// keyboard and screen-reader users keep their place instead of being sent back to the page top.
function build() {
  const fields = get("fields");
  fields.replaceChildren();
  for (const field of current.fields) {
    const label = element("label", field.label);
    const tag = ["textarea","select"].includes(field.type) ? field.type : "input";
    const input = document.createElement(tag);
    input.name = field.key;
    input.required = true;
    if (tag === "input") input.type = field.type ?? "text";
    if (tag === "select") {
      for (const [value, text] of field.options) input.add(new Option(text,value));
    }
    for (const attribute of ["min","max","step"]) {
      if (field[attribute] !== undefined) input.setAttribute(attribute,field[attribute]);
    }
    input.value = field.value;
    label.append(input);
    if (field.hint) {
      const hint = element("small",field.hint);
      hint.id = "hint-" + field.key;
      input.setAttribute("aria-describedby",hint.id);
      label.append(hint);
    }
    fields.append(label);
  }
  run();
}

form.addEventListener("submit", event => { event.preventDefault(); run(); });
get("reset").addEventListener("click", build);
window.addEventListener("hashchange", route);
showCards();
route();
