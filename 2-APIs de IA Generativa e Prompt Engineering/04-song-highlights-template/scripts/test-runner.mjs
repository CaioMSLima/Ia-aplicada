import process from 'node:process';
import { resolve } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

run({
  files: [resolve('tests/chat.e2e.test.ts')],
  concurrency: 1,
  isolation: 'none',
})
  .on('test:fail', () => {
    process.exitCode = 1;
  })
  .compose(spec)
  .pipe(process.stdout);
