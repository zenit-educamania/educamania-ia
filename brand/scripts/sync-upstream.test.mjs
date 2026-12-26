import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { latestRelease, startSync } from "./sync-upstream.mjs";

let dir;
let upstream;
let fork;

const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();

async function commit(cwd, file, content, message) {
  await writeFile(path.join(cwd, file), content);
  git(cwd, "add", ".");
  git(cwd, "commit", "-qm", message);
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "brand-sync-"));
  upstream = path.join(dir, "upstream");
  fork = path.join(dir, "fork");
  git(dir, "init", "-q", "-b", "main", upstream);
  await commit(upstream, "app.txt", "one\n", "first");
  git(upstream, "tag", "v1.7.2");
  git(dir, "clone", "-q", "-o", "upstream", upstream, fork);
  git(fork, "config", "user.name", "t");
  git(fork, "config", "user.email", "t@example.com");
  await commit(fork, "ours.txt", "ours\n", "ours");
  await commit(upstream, "app.txt", "two\n", "second");
  git(upstream, "tag", "v1.8.0");
  git(upstream, "tag", "engine-b1");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("latestRelease", () => {
  it("compares versions as numbers and skips other tags", () => {
    assert.equal(latestRelease(["v1.9.0", "v1.10.0", "engine-b9", "edu-v2.0.0", "v2.0.0-beta.1"]), "v1.10.0");
  });
});

describe("startSync", () => {
  it("merges the newest upstream release on a branch of its own", async () => {
    assert.deepEqual(startSync(fork), { tag: "v1.8.0", branch: "sync/v1.8.0", conflicts: [] });
    assert.equal(git(fork, "branch", "--show-current"), "sync/v1.8.0");
    assert.equal(await readFile(path.join(fork, "ours.txt"), "utf8").then((s) => s.trim()), "ours");
    assert.equal(await readFile(path.join(fork, "app.txt"), "utf8").then((s) => s.trim()), "two");
    // Two parents: the next sync needs the shared history.
    assert.equal(git(fork, "log", "-1", "--format=%P").split(" ").length, 2);
  });

  it("does nothing when the release is already in", () => {
    startSync(fork);
    git(fork, "switch", "-q", "main");
    git(fork, "merge", "-q", "--no-edit", "sync/v1.8.0");
    assert.equal(startSync(fork), null);
  });

  it("refuses to start over uncommitted work", async () => {
    await writeFile(path.join(fork, "ours.txt"), "changed\n");
    assert.throws(() => startSync(fork), /uncommitted/);
    assert.equal(git(fork, "branch", "--show-current"), "main");
  });

  it("starts only from main, so unfinished work stays out", () => {
    git(fork, "switch", "-qc", "feat/x");
    assert.throws(() => startSync(fork), /main/);
  });

  it("stops on a conflict and names the files", async () => {
    await commit(fork, "app.txt", "mine\n", "mine");
    assert.deepEqual(startSync(fork).conflicts, ["app.txt"]);
  });

  it("rejects a tag that is not a release", () => {
    assert.throws(() => startSync(fork, "engine-b1"), /not a release/);
  });
});
