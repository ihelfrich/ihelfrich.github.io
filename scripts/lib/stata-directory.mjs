// The native app stores glossary entries and runnable scripts behind two query routes.
export const catalogs = [
  {
    index: "Glossary/index.html",
    template: "Glossary/concept.html",
    file: "assets/data/glossary.json",
    label: "Glossary entries",
    title: "term",
    description: "plainEnglish",
  },
  {
    index: "ScriptLibrary/index.html",
    template: "ScriptLibrary/script.html",
    file: "ScriptLibrary/scripts.json",
    label: "Stata scripts",
    title: "title",
    description: "summary",
  },
];
export function catalogPages(catalog, items) {
  return items.map((item) => ({
    route:
      "/learn/stata/" + catalog.template + "?id=" + encodeURIComponent(item.id),
    title: item[catalog.title],
    description: item[catalog.description],
    parent: "/learn/stata/" + catalog.index.replace(/index\.html$/, ""),
  }));
}
export function routeFile(route) {
  const { pathname } = new URL(route, "https://ihelfrich.github.io");
  return pathname.endsWith("/") ? pathname + "index.html" : pathname;
}
