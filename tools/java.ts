import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const JAVA_SOURCES = path.resolve(ROOT, '..', 'src', 'main', 'java');
export const CLASSES = path.join(ROOT, 'build', 'java-classes');
const HARNESS = path.join(ROOT, 'tools', 'golden');

export function compileJava(...harnessFiles: string[]): void {
  execFileSync(
    'java',
    [path.join(HARNESS, 'Build.java'), JAVA_SOURCES, CLASSES, ...harnessFiles.map((f) => path.join(HARNESS, f))],
    { stdio: 'inherit' },
  );
}

export function runJava(mainClass: string, ...args: string[]): string {
  return execFileSync('java', ['-Djava.awt.headless=true', '-cp', CLASSES, mainClass, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}
