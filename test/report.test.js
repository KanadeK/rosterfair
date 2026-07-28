import test from "node:test";
import assert from "node:assert/strict";
import { renderCsv, renderHtml, renderJson } from "../src/report.js";
import { validateScenario } from "../src/schema.js";
import { solveScenario } from "../src/solver.js";

function solvedFixture() {
  const scenario = validateScenario({
    name: '<script>alert("x")</script>',
    participants: [
      { id: "a", name: 'Ada, "Ace"' },
      { id: "b", name: "<img src=x onerror=alert(1)>" }
    ],
    groups: [{ id: "g", name: "Group, One", capacity: 2 }]
  });
  return { scenario, result: solveScenario(scenario, { iterations: 0 }) };
}

test("CSV follows RFC-style quote escaping", () => {
  const { result } = solvedFixture();
  const csv = renderCsv(result);
  assert(csv.includes('"Group, One"'));
  assert(csv.includes('"Ada, ""Ace"""'));
});

test("HTML escapes headings and embedded JSON", () => {
  const { scenario, result } = solvedFixture();
  const html = renderHtml(result, scenario);
  assert(!html.includes('<script>alert("x")</script>'));
  assert(html.includes("&lt;script&gt;alert"));
  assert(!html.includes("<img src=x onerror=alert(1)>"));
  assert(html.includes("\\u003cimg src=x onerror=alert(1)\\u003e"));
  assert(html.includes("This report is self-contained"));
});

test("JSON renderer is newline terminated and parseable", () => {
  const { result } = solvedFixture();
  const json = renderJson(result);
  assert(json.endsWith("\n"));
  assert.deepEqual(JSON.parse(json), result);
});
