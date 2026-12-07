import { readFile } from "node:fs/promises";
import * as pagefind from "pagefind";

// Index rendered pages and the individual lessons that share a rendered shell.
function check(result) {
  if (result.errors?.length) throw new Error(result.errors.join("\n"));
  return result;
}
try {
  const {index} = check(await pagefind.createIndex());
  check(await index.addDirectory({path:"dist"}));
  const field=JSON.parse(await readFile("dist/field.json","utf8"));
  const records=[...field.nodes.filter(n=>n.id.includes("?id=")),...field.experiments];
  for (const page of records) {
    check(await index.addCustomRecord({url:page.id,language:"en",meta:{title:page.title},
      content:[page.title,page.label,page.desc,page.section].join("\n")}));
  }
  check(await index.writeFiles({outputPath:"dist/pagefind"}));
  console.log(`Indexed the rendered website and ${records.length} individual lessons, concepts, and scripts.`);
} finally {
  await pagefind.close();
}
