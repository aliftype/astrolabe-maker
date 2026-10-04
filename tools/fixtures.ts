// Needs a Java 22+ runtime that includes the jdk.compiler module.

import path from 'node:path';
import { ROOT, compileJava, runJava } from './java.ts';

compileJava('MathFixtures.java');
const output = path.join(ROOT, 'test', 'fixtures', 'math.json');
runJava('MathFixtures', output);
console.log('wrote', path.relative(ROOT, output));
