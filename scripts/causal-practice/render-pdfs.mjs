import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = process.env.CAUSAL_PRACTICE_PREVIEW || 'http://127.0.0.1:4321';
const requestedRoutes = process.env.CAUSAL_PRACTICE_PDF_ROUTES?.split(',').map(value => value.trim()).filter(Boolean);
const pdfs = [
  ['/econometrics/practice/network-interference-handout/', 'network-interference-student-v1.pdf'],
  ['/econometrics/practice/network-interference-key/', 'network-interference-key-v1.pdf'],
  ['/econometrics/practice/ovb-handout/', 'ovb-student-v1.pdf'],
  ['/econometrics/practice/ovb-key/', 'ovb-key-v1.pdf'],
  ['/econometrics/practice/rct-handout/', 'rct-student-v1.pdf'],
  ['/econometrics/practice/rct-key/', 'rct-key-v1.pdf'],
  ['/econometrics/practice/did-handout/', 'did-student-v1.pdf'],
  ['/econometrics/practice/did-key/', 'did-key-v1.pdf'],
  ['/econometrics/practice/rdd-handout/', 'rdd-student-v1.pdf'],
  ['/econometrics/practice/rdd-key/', 'rdd-key-v1.pdf'],
  ['/econometrics/practice/dpep-handout/', 'dpep-student-v1.pdf'],
  ['/econometrics/practice/dpep-key/', 'dpep-key-v1.pdf'],
  ['/econometrics/practice/reverse-handout/', 'reverse-student-v1.pdf'],
  ['/econometrics/practice/reverse-key/', 'reverse-key-v1.pdf'],
  ['/econometrics/practice/bad-controls-handout/', 'bad-controls-student-v1.pdf'],
  ['/econometrics/practice/bad-controls-key/', 'bad-controls-key-v1.pdf'],
  ['/econometrics/practice/measurement-error-handout/', 'measurement-error-student-v1.pdf'],
  ['/econometrics/practice/measurement-error-key/', 'measurement-error-key-v1.pdf'],
  ['/econometrics/practice/attrition-handout/', 'attrition-lee-student-v1.pdf'],
  ['/econometrics/practice/attrition-key/', 'attrition-lee-key-v1.pdf'],
  ['/econometrics/practice/staggered-did-handout/', 'staggered-did-student-v1.pdf'],
  ['/econometrics/practice/staggered-did-key/', 'staggered-did-key-v1.pdf'],
  ['/econometrics/practice/dlr-minwage-handout/', 'dlr-minwage-student-v1.pdf'],
  ['/econometrics/practice/dlr-minwage-key/', 'dlr-minwage-key-v1.pdf'],
  ['/econometrics/practice/bdm-inference-handout/', 'bdm-inference-student-v1.pdf'],
  ['/econometrics/practice/bdm-inference-key/', 'bdm-inference-key-v1.pdf'],
  ['/econometrics/practice/ak91-qob-handout/', 'ak91-qob-student-v1.pdf'],
  ['/econometrics/practice/ak91-qob-key/', 'ak91-qob-key-v1.pdf'],
  ['/econometrics/practice/lee08-close-elections-handout/', 'lee08-close-elections-student-v1.pdf'],
  ['/econometrics/practice/lee08-close-elections-key/', 'lee08-close-elections-key-v1.pdf'],
  ['/econometrics/practice/prop99-synthetic-control-handout/', 'smoking-prop99-student-v1.pdf'],
  ['/econometrics/practice/prop99-synthetic-control-key/', 'smoking-prop99-key-v1.pdf'],
  ['/econometrics/practice/nsw-matching-handout/', 'nsw-matching-student-v1.pdf'],
  ['/econometrics/practice/nsw-matching-key/', 'nsw-matching-key-v1.pdf'],
  ['/econometrics/practice/card-proximity-iv-handout/', 'card-proximity-student-v1.pdf'],
  ['/econometrics/practice/card-proximity-iv-key/', 'card-proximity-key-v1.pdf'],
  ['/econometrics/practice/small-cluster-rct-handout/', 'small-cluster-rct-student-v1.pdf'],
  ['/econometrics/practice/small-cluster-rct-key/', 'small-cluster-rct-key-v1.pdf'],
  ['/econometrics/practice/did-sensitivity-handout/', 'did-sensitivity-student-v1.pdf'],
  ['/econometrics/practice/did-sensitivity-key/', 'did-sensitivity-key-v1.pdf'],
  ['/econometrics/practice/did-rm-sensitivity-handout/', 'did-rm-sensitivity-student-v1.pdf'],
  ['/econometrics/practice/did-rm-sensitivity-key/', 'did-rm-sensitivity-key-v1.pdf'],
  ['/econometrics/practice/medicaid-did-handout/', 'medicaid-expansion-student-v1.pdf'],
  ['/econometrics/practice/medicaid-did-key/', 'medicaid-expansion-key-v1.pdf'],
  ['/econometrics/practice/hope-small-clusters-handout/', 'hope-georgia-small-clusters-student-v1.pdf'],
  ['/econometrics/practice/hope-small-clusters-key/', 'hope-georgia-small-clusters-key-v1.pdf'],
  ['/econometrics/practice/medicaid-heterogeneity-handout/', 'medicaid-baseline-heterogeneity-student-v1.pdf'],
  ['/econometrics/practice/medicaid-heterogeneity-key/', 'medicaid-baseline-heterogeneity-key-v1.pdf'],
  ['/econometrics/practice/acs-wage-selection-handout/', 'acs-wage-selection-student-v1.pdf'],
  ['/econometrics/practice/acs-wage-selection-key/', 'acs-wage-selection-key-v1.pdf'],
  ['/econometrics/practice/corn-heat-handout/', 'acdc-corn-heat-student-v1.pdf'],
  ['/econometrics/practice/corn-heat-key/', 'acdc-corn-heat-key-v1.pdf'],
];
const selectedPdfs = requestedRoutes ? pdfs.filter(([route]) => requestedRoutes.includes(route)) : pdfs;
const executablePath = process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
try {
  if (requestedRoutes && selectedPdfs.length !== requestedRoutes.length) throw new Error(`Unknown requested practice PDF route: ${requestedRoutes.find(route => !pdfs.some(([candidate]) => candidate === route))}`);
  for (const [route, name] of selectedPdfs) {
    const page = await browser.newPage();
    await page.goto(new URL(route, base).href, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    const target = path.join(root, 'public/data/causal-practice', name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await page.pdf({ path: target, format: 'Letter', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
    console.log(`${route} -> ${target}`);
    await page.close();
  }
} finally {
  await browser.close();
}
