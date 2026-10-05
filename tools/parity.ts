// Compare one page at a time in a separate process. Use --approve with <case> or <case>/<component> to replace the
// selected references.

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCases } from './cases.ts';

const PAGE_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'parity-page.js');

const args = process.argv.slice(2);
const approve = args.includes('--approve');
const picks = args.filter((arg) => arg !== '--approve');
if (approve && !picks.length) throw new Error('Specify pages to approve with --approve');
const cases = loadCases();
const labels = cases.flatMap((testCase) => [testCase.name, ...testCase.components.map((component) => `${testCase.name}/${component}`)]);
for (const pick of picks) if (!labels.includes(pick)) throw new Error(`Unknown page ${pick}`);

let failures = 0;
for (const testCase of cases) {
  for (const component of testCase.components) {
    const label = `${testCase.name}/${component}`;
    if (picks.length && !picks.includes(testCase.name) && !picks.includes(label)) continue;
    const pageArgs = [PAGE_SCRIPT, testCase.name, component, ...(approve ? ['--approve'] : [])];
    const result = JSON.parse(execFileSync(process.execPath, pageArgs, { encoding: 'utf8' }));
    if (result.skipped) {
      console.log(`skip  ${label} (not ported)`);
      continue;
    }
    if (result.approved) {
      console.log(`approved ${label}`);
      continue;
    }
    const { ink, marks, colors } = result;
    const ok = ink.missing + ink.extra + marks.missing + marks.extra + colors.missing + colors.extra === 0;
    if (!ok) failures++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${label}  ink: missing ${ink.missing} extra ${ink.extra}  marks: missing ${marks.missing} extra ${marks.extra}  colors: missing ${colors.missing} extra ${colors.extra}`);
  }
}
process.exitCode = failures ? 1 : 0;
