import { spawn } from 'node:child_process';
import { watch } from 'node:fs';

const testArgs = [
  '--experimental-strip-types',
  '--env-file',
  '.env',
  'scripts/test-runner.mjs',
];

let child;
let rerunRequested = false;
let debounceTimer;

function runTests() {
  if (child) {
    rerunRequested = true;
    child.kill();
    return;
  }

  console.log(`\nRunning tests at ${new Date().toLocaleString()}\n`);
  child = spawn(process.execPath, testArgs, {
    cwd: process.cwd(),
    // Preserve the JavaScript Debug Terminal environment so VS Code can
    // auto-attach to this child process and bind TypeScript breakpoints.
    env: process.env,
    stdio: 'inherit',
  });

  child.once('exit', () => {
    child = undefined;
    if (rerunRequested) {
      rerunRequested = false;
      runTests();
    }
  });
}

function scheduleRun() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runTests, 150);
}

const watchers = ['src', 'tests'].map((directory) =>
  watch(directory, { recursive: true }, scheduleRun)
);

function shutdown() {
  clearTimeout(debounceTimer);
  for (const watcher of watchers) watcher.close();
  child?.kill();
}

process.once('SIGINT', () => {
  shutdown();
  process.exit(130);
});
process.once('SIGTERM', () => {
  shutdown();
  process.exit(143);
});

runTests();
