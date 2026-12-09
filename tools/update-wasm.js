import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const crate = process.argv[2];
if (!['bidi', 'pathops'].includes(crate)) throw new Error('Expected bidi or pathops');

const root = resolve(import.meta.dirname, '..');
const output = resolve(process.argv[3] ?? join(root, 'vendor', crate));
const cargoHome = resolve(process.env.CARGO_HOME || join(homedir(), '.cargo'));
const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { cwd: root, encoding: 'utf8' }).trim();

// Rust includes source paths in panic messages. Use the same paths in every checkout.
const flags = [
  `--remap-path-prefix=${root}=/workspace`,
  `--remap-path-prefix=${cargoHome}=/cargo`,
  `--remap-path-prefix=${sysroot}=/rust`,
];
execFileSync(
  'wasm-pack',
  ['build', `tools/${crate}`, '--release', '--target', 'web', '--out-dir', output, '--no-gitignore', '--', '--locked'],
  {
    cwd: root,
    env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f') },
    stdio: 'inherit',
  },
);
rmSync(join(output, `${crate}_bg.wasm.d.ts`));

// wasm-pack lists licenses in filesystem order.
const manifest = join(output, 'package.json');
const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
pkg.files.sort();
writeFileSync(manifest, JSON.stringify(pkg, null, 2) + '\n');
