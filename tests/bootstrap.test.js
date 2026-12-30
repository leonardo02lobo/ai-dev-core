"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const {
  REPO_ROOT,
  BASE_SKILLS,
  BACKEND_SKILLS,
  ALL_SKILLS,
  BASE_AGENTS,
  ALL_AGENTS,
  ALL_TOML_AGENTS,
  withTempDir,
  runBash,
  parseTomlFile,
  copyRepoFixture,
} = require("./helpers.js");

function sortedEntries(dirPath) {
  return fs.readdirSync(dirPath).sort();
}

function sortedUnion(...lists) {
  return [...new Set(lists.flat())].sort();
}

function assertNotSymlink(targetPath) {
  const stat = fs.lstatSync(targetPath);
  assert.equal(stat.isSymbolicLink(), false, `${targetPath} should be a real copy, not a symlink`);
  return stat;
}

function runIsolatedBootstrap(cloneDir, args = []) {
  const resolvedClone = path.resolve(cloneDir);
  const resolvedRepo = path.resolve(REPO_ROOT);
  assert.notEqual(
    resolvedClone,
    resolvedRepo,
    "SAFETY: bootstrap.sh must NEVER run against REPO_ROOT"
  );
  assert.equal(
    resolvedClone.startsWith(resolvedRepo + path.sep),
    false,
    "SAFETY: bootstrap clone directory must live outside REPO_ROOT"
  );

  const scriptPath = path.join(cloneDir, "scripts", "bootstrap.sh");
  return runBash(scriptPath, args, {
    cwd: cloneDir,
    env: {
      ...process.env,
      AI_DEV_CORE_HOME: cloneDir,
    },
  });
}

function runGit(repoDir, args) {
  const res = spawnSync("git", ["-C", repoDir, ...args], { encoding: "utf8" });
  assert.equal(
    res.status,
    0,
    `git ${args.join(" ")} failed (status ${res.status}):\nSTDOUT: ${res.stdout}\nSTDERR: ${res.stderr}`
  );
  return res.stdout.trim();
}

function assertDefaultCopiedArtifacts(cloneDir) {
  assert.deepEqual(sortedEntries(path.join(cloneDir, ".claude", "skills")), ALL_SKILLS);
  assert.deepEqual(sortedEntries(path.join(cloneDir, ".agents", "skills")), ALL_SKILLS);
  assert.deepEqual(sortedEntries(path.join(cloneDir, ".claude", "agents")), ALL_AGENTS);
  assert.deepEqual(sortedEntries(path.join(cloneDir, ".codex", "agents")), ALL_TOML_AGENTS);

  assert.equal(
    assertNotSymlink(path.join(cloneDir, ".claude", "skills", "architecture-planning")).isDirectory(),
    true
  );
  assert.equal(
    assertNotSymlink(path.join(cloneDir, ".agents", "skills", "architecture-planning")).isDirectory(),
    true
  );
  assert.equal(
    assertNotSymlink(path.join(cloneDir, ".claude", "agents", "orchestrator.md")).isFile(),
    true
  );
  assert.equal(assertNotSymlink(path.join(cloneDir, ".claude", "commands")).isDirectory(), true);
  assert.equal(assertNotSymlink(path.join(cloneDir, ".claude", "hooks")).isDirectory(), true);
  assert.equal(assertNotSymlink(path.join(cloneDir, ".mcp.json")).isFile(), true);
  assert.equal(assertNotSymlink(path.join(cloneDir, "CLAUDE.md")).isFile(), true);
  assert.equal(assertNotSymlink(path.join(cloneDir, "AGENTS.md")).isFile(), true);
  assert.equal(fs.statSync(path.join(cloneDir, "openspec", "specs")).isDirectory(), true);
  assert.equal(fs.statSync(path.join(cloneDir, "openspec", "changes")).isDirectory(), true);

  for (const tomlFile of ALL_TOML_AGENTS) {
    const parsed = parseTomlFile(path.join(cloneDir, ".codex", "agents", tomlFile));
    assert.equal(typeof parsed.name, "string");
    assert.ok(parsed.name.length > 0);
  }
}

describe("scripts/bootstrap.sh (isolated repo fixture clones)", () => {
  for (const lang of ["node", "python", "java"]) {
    it(`--lang ${lang} copies docker/Dockerfile.${lang} verbatim and initializes in --copy mode`, async () => {
      await withTempDir(`ai-dev-core-bootstrap-${lang}-`, async (tmpDir) => {
        copyRepoFixture(tmpDir);

        const res = runIsolatedBootstrap(tmpDir, ["--lang", lang]);
        assert.equal(res.status, 0, `stderr: ${res.stderr}`);

        const dockerfilePath = path.join(tmpDir, "Dockerfile");
        const sourceDockerfile = path.join(tmpDir, "docker", `Dockerfile.${lang}`);
        assert.equal(fs.existsSync(dockerfilePath), true);
        assert.equal(
          fs.readFileSync(dockerfilePath, "utf8"),
          fs.readFileSync(sourceDockerfile, "utf8")
        );

        assertDefaultCopiedArtifacts(tmpDir);
      });
    });
  }

  it("initializes all default artifacts in --copy mode without creating Dockerfile when --lang is omitted", async () => {
    await withTempDir("ai-dev-core-bootstrap-nolang-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, []);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
      assertDefaultCopiedArtifacts(tmpDir);
    });
  });

  it("exits 1 with stderr error and does not create Dockerfile on invalid --lang ruby", async () => {
    await withTempDir("ai-dev-core-bootstrap-badlang-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "ruby"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
    });
  });

  it("exits 1 with stderr error when --lang value is missing", async () => {
    await withTempDir("ai-dev-core-bootstrap-missinglang-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--lang"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
    });
  });

  it("exits 1 when --lang is immediately followed by another flag", async () => {
    await withTempDir("ai-dev-core-bootstrap-flaglang-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "--fresh-git"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
    });
  });

  it("forwards --profile backend and installs only base + backend skills and agents in --copy mode", async () => {
    await withTempDir("ai-dev-core-bootstrap-profile-backend-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--profile", "backend"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, BACKEND_SKILLS);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS, ["backend-dev.md"])
      );
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".codex", "agents")),
        ["architect.toml", "backend_dev.toml", "orchestrator.toml"]
      );
      assert.equal(
        assertNotSymlink(path.join(tmpDir, ".claude", "skills", "backend-patterns")).isDirectory(),
        true
      );
    });
  });

  it("exits 1 when forwarded --profile is invalid", async () => {
    await withTempDir("ai-dev-core-bootstrap-profile-invalid-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--profile", "invalid"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
    });
  });

  it("exits 1 when --profile value is missing", async () => {
    await withTempDir("ai-dev-core-bootstrap-profile-missing-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--profile"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
    });
  });

  it("--fresh-git resets existing git history to 0 commits on branch main", async () => {
    await withTempDir("ai-dev-core-bootstrap-freshgit-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      runGit(tmpDir, ["init"]);
      runGit(tmpDir, ["checkout", "-b", "old-branch"]);
      runGit(tmpDir, ["config", "user.name", "Test Runner"]);
      runGit(tmpDir, ["config", "user.email", "test@example.com"]);
      runGit(tmpDir, ["config", "commit.gpgsign", "false"]);
      runGit(tmpDir, ["add", "package.json"]);
      runGit(tmpDir, ["commit", "-m", "Initial fixture commit"]);

      assert.equal(runGit(tmpDir, ["rev-list", "--all", "--count"]), "1");
      assert.equal(runGit(tmpDir, ["symbolic-ref", "--short", "HEAD"]), "old-branch");

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "node", "--fresh-git"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      assert.equal(fs.existsSync(path.join(tmpDir, ".git")), true);
      assert.equal(runGit(tmpDir, ["rev-list", "--all", "--count"]), "0");
      assert.equal(runGit(tmpDir, ["symbolic-ref", "--short", "HEAD"]), "main");
      assert.equal(
        fs.readFileSync(path.join(tmpDir, "Dockerfile"), "utf8"),
        fs.readFileSync(path.join(tmpDir, "docker", "Dockerfile.node"), "utf8")
      );
    });
  });

  it("--help exits 0 without creating Dockerfile or .claude/", async () => {
    await withTempDir("ai-dev-core-bootstrap-help-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--help"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.ok(res.stdout.includes("Uso:"), `expected usage output, got:\n${res.stdout}`);
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
      assert.equal(fs.existsSync(path.join(tmpDir, ".claude")), false);
    });
  });

  it("--lang node --fresh-git --dry-run exits 0 without creating Dockerfile or destroying git history", async () => {
    await withTempDir("ai-dev-core-bootstrap-dryrun-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      runGit(tmpDir, ["init"]);
      runGit(tmpDir, ["checkout", "-b", "important-branch"]);
      runGit(tmpDir, ["config", "user.name", "Test Runner"]);
      runGit(tmpDir, ["config", "user.email", "test@example.com"]);
      runGit(tmpDir, ["config", "commit.gpgsign", "false"]);
      runGit(tmpDir, ["add", "package.json"]);
      runGit(tmpDir, ["commit", "-m", "Preserve this commit"]);

      assert.equal(runGit(tmpDir, ["rev-list", "--all", "--count"]), "1");
      assert.equal(runGit(tmpDir, ["symbolic-ref", "--short", "HEAD"]), "important-branch");

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "node", "--fresh-git", "--dry-run"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.ok(res.stdout.includes("[dry-run]"), `expected [dry-run] output, got:\n${res.stdout}`);
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
      assert.equal(fs.existsSync(path.join(tmpDir, ".claude")), false);
      assert.equal(runGit(tmpDir, ["rev-list", "--all", "--count"]), "1");
      assert.equal(runGit(tmpDir, ["symbolic-ref", "--short", "HEAD"]), "important-branch");
    });
  });

  it("exits 1 and does not create Dockerfile on disallowed --lang ai-core", async () => {
    await withTempDir("ai-dev-core-bootstrap-lang-aicore-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "ai-core"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
    });
  });

  it("validates --profile upfront before creating Dockerfile on --lang node --profile bogus", async () => {
    await withTempDir("ai-dev-core-bootstrap-lang-bogus-profile-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["--lang", "node", "--profile", "bogus"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
      assert.equal(fs.existsSync(path.join(tmpDir, ".claude")), false);
    });
  });

  it("exits 1 and does not mutate files on unexpected positional argument", async () => {
    await withTempDir("ai-dev-core-bootstrap-positional-", async (tmpDir) => {
      copyRepoFixture(tmpDir);

      const res = runIsolatedBootstrap(tmpDir, ["unexpected-dir"]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.equal(fs.existsSync(path.join(tmpDir, "Dockerfile")), false);
      assert.equal(fs.existsSync(path.join(tmpDir, ".claude")), false);
    });
  });
});
