#!/usr/bin/env node
// Merge an upstream release into a branch of its own, then brand and test it.
//
//   node brand/scripts/sync-upstream.mjs [vX.Y.Z]
//   node brand/scripts/sync-upstream.mjs --check    # only report a new release
//
// Nothing is pushed. Merge the branch with a merge commit, never squash: the
// next sync needs the shared history.

import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./config.mjs";

const RELEASE = /^v(\d+)\.(\d+)\.(\d+)$/;

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();

export function latestRelease(tags) {
  const parts = (tag) => RELEASE.exec(tag).slice(1).map(Number);
  return tags
    .filter((tag) => RELEASE.test(tag))
    .sort((a, b) => {
      const [x, y] = [parts(a), parts(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    })
    .at(-1);
}

function contains(cwd, tag) {
  return spawnSync("git", ["merge-base", "--is-ancestor", tag, "HEAD"], { cwd }).status === 0;
}

/** The newest upstream release that is not merged yet, or null. */
export function pendingRelease(cwd) {
  git(cwd, "fetch", "--quiet", "--tags", "upstream");
  const tag = latestRelease(git(cwd, "tag").split("\n"));
  return tag && !contains(cwd, tag) ? tag : null;
}

/** Start `sync/<tag>` and merge. Null when there is nothing to merge. */
export function startSync(cwd, wanted) {
  if (wanted && !RELEASE.test(wanted)) throw new Error(`${wanted} is not a release tag`);
  if (git(cwd, "status", "--porcelain")) throw new Error("There are uncommitted changes. Commit them first.");
  if (git(cwd, "branch", "--show-current") !== "main") throw new Error("Switch to main first.");
  const newest = pendingRelease(cwd);
  const tag = wanted ?? newest;
  if (!tag || contains(cwd, tag)) return null;
  const branch = `sync/${tag}`;
  git(cwd, "switch", "--quiet", "-c", branch);
  const merge = spawnSync("git", ["merge", "--no-ff", "-m", `chore: merge upstream ${tag}`, tag], { cwd, encoding: "utf8" });
  const conflicts = git(cwd, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
  if (merge.status !== 0 && conflicts.length === 0) throw new Error(merge.stderr || merge.stdout);
  return { tag, branch, conflicts };
}

function run(command, cwd) {
  console.log(`\n> ${command}`);
  const result = spawnSync(command, { cwd, stdio: "inherit", shell: true });
  if (result.status !== 0) throw new Error(`Failed: ${command}`);
}

function main(args) {
  if (args.includes("--check")) {
    const tag = pendingRelease(ROOT);
    console.log(tag ?? "");
    return;
  }
  const sync = startSync(ROOT, args[0]);
  if (!sync) {
    console.log("Already up to date.");
    return;
  }
  if (sync.conflicts.length > 0) {
    throw new Error(`Resolve these files on ${sync.branch}, commit, then run the checks:\n${sync.conflicts.join("\n")}`);
  }
  const out = path.join(ROOT, "brand/out");
  run('node --test "brand/scripts/*.test.mjs"', ROOT);
  run("node brand/scripts/apply.mjs", ROOT);
  run("pnpm install --frozen-lockfile", out);
  run("pnpm check", out);
  run("pnpm lint", out);
  run("pnpm test", out);
  run("cargo test --manifest-path src-tauri/Cargo.toml --locked", out);
  console.log(`\n${sync.branch} is ready to review.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
