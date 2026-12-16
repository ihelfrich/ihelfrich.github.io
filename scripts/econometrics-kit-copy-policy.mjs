// The builder generates software-specific code; these are technical references, not site branding.
const builderPage = "learn/econometrics-kit/ScriptLibrary/builder.html";
const builderReferences = [
  "Stata’s working directory",
  "Stata (.dta)",
  "Stata uses the first worksheet when this field is blank",
  "Stata’s type detection",
  "Stata date values",
  "Generated Stata code",
];
const retired = /\b(?:stata(?:verse)?|econometrics\s+verse)\b/i;
export function findRetiredCopy(visibleText, relativePath) {
  let candidate = visibleText;
  if (relativePath === builderPage) {
    for (const reference of builderReferences) candidate = candidate.replaceAll(reference, "");
  }
  return candidate.match(retired)?.[0] ?? null;
}
