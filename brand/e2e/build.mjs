// Build the branded app under its test identity. It shares the compiled
// dependencies in src-tauri/target with the normal build.
import { execSync } from "node:child_process";
import path from "node:path";
import { ROOT } from "../scripts/config.mjs";

const out = path.join(ROOT, "brand/out-e2e");
const run = (command, cwd) =>
  execSync(command, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, CARGO_TARGET_DIR: path.join(ROOT, "src-tauri/target") },
  });

run("node brand/scripts/apply.mjs --e2e --out brand/out-e2e", ROOT);
run("pnpm install --frozen-lockfile", out);
run("pnpm tauri build --debug --no-bundle", out);
