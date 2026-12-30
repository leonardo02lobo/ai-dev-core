"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  REPO_ROOT,
  SCRIPTS_DIR,
  withTempDir,
  runCli,
  runBash,
} = require("./helpers.js");

function parseDoctorJson(result) {
  let report;
  assert.doesNotThrow(
    () => {
      report = JSON.parse(result.stdout);
    },
    `Expected valid JSON on stdout, got:\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`
  );
  assert.equal(typeof report, "object");
  assert.notEqual(report, null);
  assert.equal(typeof report.ok, "boolean");
  assert.equal(typeof report.summary, "object");
  assert.notEqual(report.summary, null);
  assert.equal(typeof report.summary.pass, "number");
  assert.equal(typeof report.summary.warn, "number");
  assert.equal(typeof report.summary.fail, "number");
  assert.ok(Array.isArray(report.checks), "report.checks must be an array");

  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const check of report.checks) {
    assert.equal(typeof check.id, "string");
    assert.ok(
      ["pass", "warn", "fail"].includes(check.status),
      `Unexpected check status "${check.status}" for ${check.id}`
    );
    assert.equal(typeof check.message, "string");
    counts[check.status] += 1;
  }
  assert.deepEqual(report.summary, counts);

  return report;
}

function findCheck(report, id) {
  const check = report.checks.find((c) => c.id === id);
  assert.ok(
    check,
    `Expected check "${id}" in report; found: ${report.checks.map((c) => c.id).join(", ")}`
  );
  return check;
}

describe("ai-dev-core doctor — healthy projects", () => {
  it("exits 0 with ok: true on a default symlink-initialized project", async () => {
    await withTempDir("ai-dev-core-doctor-symlink-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 0, `stdout: ${res.stdout}\nstderr: ${res.stderr}`);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, true);
      assert.equal(report.summary.fail, 0);
      assert.ok(report.summary.pass > 0);
      assert.equal(fs.realpathSync(report.target), fs.realpathSync(tmpDir));

      for (const id of [
        "runtime.bash",
        "runtime.python3",
        "runtime.git",
        "project.dirs",
        "project.templates",
        "project.commands_hooks",
        "project.symlinks",
        "project.mcp_json",
        "project.skills",
        "project.agents_sync",
        "project.codex_toml",
      ]) {
        assert.equal(findCheck(report, id).status, "pass", `${id} should pass`);
      }
    });
  });

  it("exits 0 with ok: true on a --copy initialized project", async () => {
    await withTempDir("ai-dev-core-doctor-copy-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 0, `stdout: ${res.stdout}\nstderr: ${res.stderr}`);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, true);
      assert.equal(report.summary.fail, 0);
      assert.ok(report.summary.pass > 0);
    });
  });

  it("exits 0 with passing project.orchestration check on a --profile multi-repo project", async () => {
    await withTempDir("ai-dev-core-doctor-multirepo-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--profile", "multi-repo"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 0, `stdout: ${res.stdout}\nstderr: ${res.stderr}`);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, true);
      assert.equal(report.summary.fail, 0);
      assert.equal(findCheck(report, "project.orchestration").status, "pass");
    });
  });

  it("defaults target path to cwd when omitted and works via scripts/ai-doctor.sh directly", async () => {
    await withTempDir("ai-dev-core-doctor-cwd-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const cliRes = runCli(["doctor", "--json"], { cwd: tmpDir });
      assert.equal(cliRes.status, 0, `stdout: ${cliRes.stdout}\nstderr: ${cliRes.stderr}`);
      const cliReport = parseDoctorJson(cliRes);
      assert.equal(cliReport.ok, true);

      const bashRes = runBash(path.join(SCRIPTS_DIR, "ai-doctor.sh"), [tmpDir, "--json"], {
        env: { ...process.env, AI_DEV_CORE_HOME: REPO_ROOT },
      });
      assert.equal(bashRes.status, 0, `stdout: ${bashRes.stdout}\nstderr: ${bashRes.stderr}`);
      const bashReport = parseDoctorJson(bashRes);
      assert.equal(bashReport.ok, true);
    });
  });
});

describe("ai-dev-core doctor — unhealthy project diagnostics", () => {
  it("exits 1 with failures for dirs, templates, and mcp_json on an empty directory", async () => {
    await withTempDir("ai-dev-core-doctor-empty-", async (tmpDir) => {
      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.ok(report.summary.fail > 0);
      assert.equal(findCheck(report, "project.dirs").status, "fail");
      assert.equal(findCheck(report, "project.templates").status, "fail");
      assert.equal(findCheck(report, "project.mcp_json").status, "fail");
    });
  });

  it("detects dangling symlinks and fails project.symlinks", async () => {
    await withTempDir("ai-dev-core-doctor-symlink-broken-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const brokenLink = path.join(tmpDir, ".claude", "hooks");
      assert.equal(fs.lstatSync(brokenLink).isSymbolicLink(), true);
      fs.unlinkSync(brokenLink);
      fs.symlinkSync("/nonexistent/ai-dev-core-dangling-target", brokenLink);

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.symlinks").status, "fail");
    });
  });

  it("detects corrupt .mcp.json and fails project.mcp_json", async () => {
    await withTempDir("ai-dev-core-doctor-mcp-corrupt-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const mcpPath = path.join(tmpDir, ".mcp.json");
      assert.equal(fs.lstatSync(mcpPath).isSymbolicLink(), false);
      fs.writeFileSync(mcpPath, "{broken", "utf8");

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.mcp_json").status, "fail");
    });
  });

  it("detects corrupt .codex/agents/*.toml and fails project.codex_toml", async () => {
    await withTempDir("ai-dev-core-doctor-toml-corrupt-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const tomlPath = path.join(tmpDir, ".codex", "agents", "architect.toml");
      fs.writeFileSync(tomlPath, 'name = "unterminated\n', "utf8");

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.codex_toml").status, "fail");
    });
  });

  it("detects out-of-sync agents when a .codex/agents/*.toml file is missing", async () => {
    await withTempDir("ai-dev-core-doctor-agents-missing-toml-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      fs.unlinkSync(path.join(tmpDir, ".codex", "agents", "architect.toml"));

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.agents_sync").status, "fail");
    });
  });

  it("detects out-of-sync agents when an unsynced .claude/agents/*.md file is added", async () => {
    await withTempDir("ai-dev-core-doctor-agents-orphan-md-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      fs.writeFileSync(
        path.join(tmpDir, ".claude", "agents", "orphan.md"),
        "---\nname: orphan\ndescription: Unsynced test agent\n---\n\nBody.\n",
        "utf8"
      );

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.agents_sync").status, "fail");
    });
  });

  it("detects incomplete orchestration/ directory and fails project.orchestration", async () => {
    await withTempDir("ai-dev-core-doctor-orch-missing-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--profile", "multi-repo", "--copy"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      fs.unlinkSync(path.join(tmpDir, "orchestration", "CONTRACT.md"));

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 1);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, false);
      assert.equal(findCheck(report, "project.orchestration").status, "fail");
    });
  });
});

describe("ai-dev-core doctor — advisory warnings, human mode & CLI errors", () => {
  it("emits non-fatal warn for project.playwright_mcp when playwright.config.ts exists without playwright-test MCP", async () => {
    await withTempDir("ai-dev-core-doctor-pw-warn-", async (tmpDir) => {
      const initRes = runCli(["init", tmpDir, "--profile", "web"]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      fs.writeFileSync(path.join(tmpDir, "playwright.config.ts"), "export default {};\n", "utf8");

      const res = runCli(["doctor", tmpDir, "--json"]);
      assert.equal(res.status, 0, `stdout: ${res.stdout}\nstderr: ${res.stderr}`);

      const report = parseDoctorJson(res);
      assert.equal(report.ok, true);
      assert.equal(report.summary.fail, 0);
      assert.equal(findCheck(report, "project.playwright_mcp").status, "warn");
      assert.ok(report.summary.warn >= 1);
    });
  });

  it("supports human-readable mode (without --json) on healthy and unhealthy projects", async () => {
    await withTempDir("ai-dev-core-doctor-human-", async (tmpDir) => {
      const emptyRes = runCli(["doctor", tmpDir]);
      assert.equal(emptyRes.status, 1);
      assert.ok(
        `${emptyRes.stdout}\n${emptyRes.stderr}`.trim().length > 0,
        "expected human-readable diagnostic output on unhealthy project"
      );

      const initRes = runCli(["init", tmpDir]);
      assert.equal(initRes.status, 0, `stderr: ${initRes.stderr}`);

      const healthyRes = runCli(["doctor", tmpDir]);
      assert.equal(healthyRes.status, 0, `stderr: ${healthyRes.stderr}`);
      assert.ok(
        healthyRes.stdout.trim().length > 0,
        "expected human-readable summary on healthy project"
      );
    });
  });

  it("exits 1 for a non-existent target directory in plain and --json modes", async () => {
    await withTempDir("ai-dev-core-doctor-nonexistent-", async (tmpDir) => {
      const missingDir = path.join(tmpDir, "does-not-exist");

      const plainRes = runCli(["doctor", missingDir]);
      assert.equal(plainRes.status, 1);

      const jsonRes = runCli(["doctor", missingDir, "--json"]);
      assert.equal(jsonRes.status, 1);
      let report;
      assert.doesNotThrow(
        () => {
          report = JSON.parse(jsonRes.stdout);
        },
        `Expected valid JSON on stdout for missing target dir, got:\n${jsonRes.stdout}`
      );
      assert.equal(report.ok, false);
      assert.ok(Array.isArray(report.checks));
      assert.equal(findCheck(report, "project.target_dir").status, "fail");
      if (report.summary) {
        assert.ok(report.summary.fail >= 1);
      }
    });
  });

  it("exits 1 on an unknown flag", () => {
    const res = runCli(["doctor", "--unknown-flag"]);
    assert.equal(res.status, 1);
  });

  it("exits 0 and prints usage for --help", () => {
    const res = runCli(["doctor", "--help"]);
    assert.equal(res.status, 0, `stderr: ${res.stderr}`);
    assert.ok(res.stdout.includes("Uso:"), `expected usage output, got:\n${res.stdout}`);
    assert.ok(res.stdout.includes("--json"), `expected --json in usage, got:\n${res.stdout}`);
  });
});
