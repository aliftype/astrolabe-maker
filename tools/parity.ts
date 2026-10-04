// Run parity-page.js sequentially in a fresh process for each page to limit memory use.

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCases } from './cases.ts';

const PAGE_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'parity-page.js');

let failures = 0;
for (const testCase of loadCases()) {
  for (const component of testCase.components) {
    const label = `${testCase.name}/${component}`;
    const result = JSON.parse(execFileSync(process.execPath, [PAGE_SCRIPT, testCase.name, component], { encoding: 'utf8' }));
    if (result.skipped) {
      console.log(`skip  ${label} (not ported)`);
      continue;
    }
    const { ink, marks, colors } = result;
    const ok = ink.missing + ink.extra + marks.missing + marks.extra + colors.missing + colors.extra === 0;
    if (!ok) failures++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${label}  ink: missing ${ink.missing} extra ${ink.extra}  marks: missing ${marks.missing} extra ${marks.extra}  colors: missing ${colors.missing} extra ${colors.extra}`);
  }
}
process.exitCode = failures ? 1 : 0;
