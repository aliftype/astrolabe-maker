// Run test-render-page.ts sequentially in separate processes to limit memory use. Use --update with <case> or
// <case>/<component> to replace those references.

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCases } from './cases.ts';

const PAGE_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'test-render-page.ts');

const args = process.argv.slice(2);
const update = args.includes('--update');
const picks = args.filter((arg) => arg !== '--update');
if (update && !picks.length) throw new Error('Specify pages to update with --update');
const cases = loadCases();
const labels = cases.flatMap((testCase) => [
  testCase.name,
  ...testCase.components.map((component) => `${testCase.name}/${component}`),
]);
for (const pick of picks) if (!labels.includes(pick)) throw new Error(`Unknown page ${pick}`);

let failures = 0;
for (const testCase of cases) {
  for (const component of testCase.components) {
    const label = `${testCase.name}/${component}`;
    if (picks.length && !picks.includes(testCase.name) && !picks.includes(label)) continue;
    const pageArgs = [
      '--import',
      import.meta.resolve('tsx'),
      PAGE_SCRIPT,
      testCase.name,
      component,
      ...(update ? ['--update'] : []),
    ];
    const result = JSON.parse(execFileSync(process.execPath, pageArgs, { encoding: 'utf8' }));
    if (result.skipped) {
      console.log(`skip  ${label} (not ported)`);
      continue;
    }
    if (result.missing) {
      failures++;
      console.log(`FAIL ${label} missing reference`);
      continue;
    }
    if (result.updated) {
      console.log(`updated ${label}`);
      continue;
    }
    const { ink, marks, colors } = result;
    const ok = ink.missing + ink.extra + marks.missing + marks.extra + colors.missing + colors.extra === 0;
    if (!ok) failures++;
    console.log(
      `${ok ? 'ok   ' : 'FAIL '} ${label}  ink: missing ${ink.missing} extra ${ink.extra}  marks: missing ${marks.missing} extra ${marks.extra}  colors: missing ${colors.missing} extra ${colors.extra}`,
    );
  }
}
process.exitCode = failures ? 1 : 0;
