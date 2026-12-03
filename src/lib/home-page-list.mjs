import { TOPIC_NAMES, TOPIC_ORDER } from "../data/field-topics.mjs";
import { homeLabel } from "../data/home-graph.mjs";

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// The dev server uses the checked-in snapshot. Release builds use the generated nodes.
export function homePageList(nodes) {
  const sections = TOPIC_ORDER.map(topic => {
    const pages = nodes.filter(node => (node.topics[0] || "profile") === topic);
    if (!pages.length) return "";
    pages.sort((a, b) => homeLabel(a).localeCompare(homeLabel(b), "en", { numeric: true }));
    const links = pages.map(node => `<li><a href="${escape(node.id)}">${escape(homeLabel(node))}</a></li>`).join("");
    return `<section aria-labelledby="hg-all-${topic}"><h3 id="hg-all-${topic}">${escape(TOPIC_NAMES[topic])}</h3><ul>${links}</ul></section>`;
  });
  return `<summary>All ${nodes.length} pages, by topic</summary><div class="hg-all-groups">${sections.join("")}</div>`;
}
