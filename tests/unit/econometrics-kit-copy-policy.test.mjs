import test from "node:test";
import assert from "node:assert/strict";
import { findRetiredCopy } from "../../scripts/econometrics-kit-copy-policy.mjs";
const builder = "learn/econometrics-kit/ScriptLibrary/builder.html";
const other = "learn/econometrics-kit/index.html";
test("only reviewed builder references are exempt", () => {
  const references = ["Stata’s working directory", "Stata (.dta)", "Stata uses the first worksheet when this field is blank", "Stata’s type detection", "Stata date values", "Generated Stata code"];
  for (const reference of references) {
    assert.equal(findRetiredCopy(reference, builder), null);
    assert.equal(findRetiredCopy(reference, other), "Stata");
  }
});
test("retired branding and unreviewed references still fail", () => {
  assert.equal(findRetiredCopy("StataVerse", builder), "StataVerse");
  assert.equal(findRetiredCopy("Econometrics Verse", builder), "Econometrics Verse");
  assert.equal(findRetiredCopy("Welcome to Stata", builder), "Stata");
  assert.equal(findRetiredCopy("Generated Stata code for StataVerse", builder), "StataVerse");
  assert.equal(findRetiredCopy("Econometrics Kit", other), null);
});
