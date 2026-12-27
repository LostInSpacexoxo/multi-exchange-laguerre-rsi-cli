import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import manifest from "../package.json" with { type: "json" };

const scratch = resolve(".scratch");
mkdirSync(scratch, { recursive: true });
const consumer = mkdtempSync(join(scratch, "consumer-"));
const run = (file, args, cwd = consumer) =>
  execFileSync(file, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: consumer },
  });

const sensitive = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|npm_|sk-[a-zA-Z]|AKIA)[a-zA-Z0-9_-]{16,}/,
  /(?:api[_-]?key|secret|password|passphrase|access[_-]?token|_authToken)["']?\s*[:=]\s*["']?[\w+./=-]{6,}/i,
  /https?:\/\/[^\s/]+:[^\s/]+@/,
  /\/(?:home|Users|workspaces?|private|root|tmp)\/|[a-z]:\\Users\\/i,
];

try {
  run("npm", ["pack", "--pack-destination", consumer, "--silent"], process.cwd());
  const file = join(consumer, `${manifest.name}-${manifest.version}.tgz`);
  const paths = run("tar", ["-tzf", file]).trim().split("\n");
  for (const required of [
    "package.json",
    "README.md",
    "LICENSE",
    "dist/cli.js",
    "dist/index.js",
    "dist/index.d.ts",
  ]) {
    assert.ok(paths.includes(`package/${required}`), `Missing ${required}`);
  }
  for (const path of paths) {
    assert.match(
      path,
      /^package\/(?:package\.json|README\.md|LICENSE|dist\/[\w-]+\.(?:js|d\.ts))$/,
    );
    const content = run("tar", ["-xOzf", file, path]);
    if (sensitive.some((pattern) => pattern.test(content)))
      throw new Error(`Potential secret or private path in ${path}`);
  }
  console.log(`PASS tarball scan (${paths.length} files)`);

  writeFileSync(join(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }));
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", file]);
  run("npm", ["ls", "--omit=dev", "--all"]);
  // Block module fallback to the checkout surrounding this temporary directory.
  const permissions = ["--permission", `--allow-fs-read=${consumer}`];
  run(process.execPath, [
    ...permissions,
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict";
    import {compare, laguerreRsi, venues} from "${manifest.name}";
    assert.equal(typeof compare,"function");
    assert.equal(venues.length,10);
    assert.deepEqual(laguerreRsi([10,11,12],2),[{rsi:100,filtered:100}]);
  `,
  ]);
  const help = run(join(consumer, "node_modules", ".bin", manifest.name), ["--help"]);
  assert.match(help, /--venues/);
  console.log("PASS isolated install, ESM import, indicator and CLI");
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
