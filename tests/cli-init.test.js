"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  REPO_ROOT,
  BASE_SKILLS,
  FRONTEND_SKILLS,
  BACKEND_SKILLS,
  QA_SKILLS,
  MULTI_REPO_SKILLS,
  ALL_SKILLS,
  BASE_AGENTS,
  ALL_AGENTS,
  ALL_TOML_AGENTS,
  withTempDir,
  runCli,
  parseTomlFile,
} = require("./helpers.js");

function sortedEntries(dirPath) {
  return fs.readdirSync(dirPath).sort();
}

function sortedUnion(...lists) {
  return [...new Set(lists.flat())].sort();
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function assertSymlinkTo(linkPath, expectedRepoRelPath) {
  const stat = fs.lstatSync(linkPath);
  assert.equal(stat.isSymbolicLink(), true, `${linkPath} should be a symlink`);
  const actual = fs.realpathSync(linkPath);
  const expected = fs.realpathSync(path.join(REPO_ROOT, expectedRepoRelPath));
  assert.equal(actual, expected, `${linkPath} should resolve to ${expected}`);
}

function assertSymlinkUnderCoreSkills(linkPath) {
  const stat = fs.lstatSync(linkPath);
  assert.equal(stat.isSymbolicLink(), true, `${linkPath} should be a symlink`);
  const actual = fs.realpathSync(linkPath);
  const skillsRoot = fs.realpathSync(path.join(REPO_ROOT, "core", "skills"));
  assert.ok(
    actual.startsWith(skillsRoot + path.sep),
    `${linkPath} should resolve under ${skillsRoot}, got ${actual}`
  );
}

function assertNotSymlink(targetPath) {
  const stat = fs.lstatSync(targetPath);
  assert.equal(stat.isSymbolicLink(), false, `${targetPath} should not be a symlink`);
  return stat;
}

describe("bin/ai-dev-core.js dispatcher", () => {
  for (const flag of ["--help", "-h"]) {
    it(`prints usage mentioning all subcommands and exits 0 for ${flag}`, () => {
      const res = runCli([flag]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      for (const cmd of ["init", "bootstrap", "sync", "doctor"]) {
        assert.ok(
          res.stdout.includes(cmd),
          `help output should mention "${cmd}", got:\n${res.stdout}`
        );
      }
    });
  }

  it("exits 1 and prints usage for an unknown subcommand", () => {
    const res = runCli(["nonexistent"]);
    assert.equal(res.status, 1);
    const output = `${res.stdout}\n${res.stderr}`;
    assert.ok(output.includes("Uso:"), `expected usage output, got:\n${output}`);
  });

  it("defaults to init in cwd when invoked with no subcommand", async () => {
    await withTempDir("ai-dev-core-cli-default-", async (tmpDir) => {
      const res = runCli([], { cwd: tmpDir });
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), ALL_SKILLS);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), ALL_SKILLS);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "agents")), ALL_AGENTS);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".codex", "agents")), ALL_TOML_AGENTS);
      assert.equal(fs.existsSync(path.join(tmpDir, ".mcp.json")), true);
      assert.equal(fs.existsSync(path.join(tmpDir, "CLAUDE.md")), true);
      assert.equal(fs.existsSync(path.join(tmpDir, "AGENTS.md")), true);
      assert.equal(fs.existsSync(path.join(tmpDir, "openspec", "specs")), true);
      assert.equal(fs.existsSync(path.join(tmpDir, "openspec", "changes")), true);
    });
  });
});

describe("ai-dev-core init — default zero-flag mode (symlinks)", () => {
  it("installs all 24 skills, 6 agents, TOML sync, templates, and base MCP without orchestration/", async () => {
    await withTempDir("ai-dev-core-init-default-", async (tmpDir) => {
      const res = runCli(["init", tmpDir]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const claudeSkillsDir = path.join(tmpDir, ".claude", "skills");
      const agentsSkillsDir = path.join(tmpDir, ".agents", "skills");
      assert.deepEqual(sortedEntries(claudeSkillsDir), ALL_SKILLS);
      assert.deepEqual(sortedEntries(agentsSkillsDir), ALL_SKILLS);

      for (const skill of ALL_SKILLS) {
        const claudeSkillPath = path.join(claudeSkillsDir, skill);
        const agentsSkillPath = path.join(agentsSkillsDir, skill);
        assertSymlinkUnderCoreSkills(claudeSkillPath);
        assertSymlinkUnderCoreSkills(agentsSkillPath);
        assert.equal(fs.existsSync(path.join(claudeSkillPath, "SKILL.md")), true);
      }

      assertSymlinkTo(
        path.join(tmpDir, ".claude", "commands"),
        path.join("core", "skills", "workflow", "commands")
      );
      assertSymlinkTo(path.join(tmpDir, ".claude", "hooks"), path.join("core", "hooks"));

      const claudeAgentsDir = path.join(tmpDir, ".claude", "agents");
      assert.deepEqual(sortedEntries(claudeAgentsDir), ALL_AGENTS);
      for (const agentFile of ALL_AGENTS) {
        assertSymlinkTo(
          path.join(claudeAgentsDir, agentFile),
          path.join("core", "agents", agentFile)
        );
      }

      const codexAgentsDir = path.join(tmpDir, ".codex", "agents");
      assert.deepEqual(sortedEntries(codexAgentsDir), ALL_TOML_AGENTS);
      for (const tomlFile of ALL_TOML_AGENTS) {
        const tomlPath = path.join(codexAgentsDir, tomlFile);
        const stat = assertNotSymlink(tomlPath);
        assert.equal(stat.isFile(), true);
        const parsed = parseTomlFile(tomlPath);
        assert.equal(typeof parsed.name, "string");
        assert.ok(parsed.name.length > 0);
        assert.equal(typeof parsed.description, "string");
        assert.equal(typeof parsed.developer_instructions, "string");
        assert.ok(parsed.developer_instructions.length > 0);
      }

      const mcpPath = path.join(tmpDir, ".mcp.json");
      assertSymlinkTo(mcpPath, path.join("core", "mcp", "mcp.base.json"));
      const mcp = readJson(mcpPath);
      assert.ok(mcp.mcpServers["codebase-memory-mcp"]);
      assert.equal(mcp.mcpServers["playwright-test"], undefined);

      const claudeMdPath = path.join(tmpDir, "CLAUDE.md");
      assert.equal(assertNotSymlink(claudeMdPath).isFile(), true);
      const claudeMd = fs.readFileSync(claudeMdPath, "utf8");
      assert.ok(claudeMd.includes(path.basename(tmpDir)));
      assert.equal(claudeMd.includes("{{PROJECT_NAME}}"), false);

      const agentsMdPath = path.join(tmpDir, "AGENTS.md");
      assert.equal(assertNotSymlink(agentsMdPath).isFile(), true);
      assert.ok(fs.readFileSync(agentsMdPath, "utf8").trim().length > 0);

      assert.equal(fs.statSync(path.join(tmpDir, "openspec", "specs")).isDirectory(), true);
      assert.equal(fs.statSync(path.join(tmpDir, "openspec", "changes")).isDirectory(), true);
      assert.equal(fs.existsSync(path.join(tmpDir, "orchestration")), false);
    });
  });
});

describe("ai-dev-core init — explicit --profile isolation", () => {
  it("--profile web installs base + frontend skills (20), frontend-dev agent, and base MCP", async () => {
    await withTempDir("ai-dev-core-profile-web-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "web"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, FRONTEND_SKILLS);
      assert.equal(expectedSkills.length, 20);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS, ["frontend-dev.md"])
      );
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".codex", "agents")),
        ["architect.toml", "frontend_dev.toml", "orchestrator.toml"]
      );
      assertSymlinkTo(path.join(tmpDir, ".mcp.json"), path.join("core", "mcp", "mcp.base.json"));
      assert.equal(fs.existsSync(path.join(tmpDir, "orchestration")), false);
    });
  });

  it("--profile backend installs base + backend skills (13) and backend-dev agent", async () => {
    await withTempDir("ai-dev-core-profile-backend-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "backend"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, BACKEND_SKILLS);
      assert.equal(expectedSkills.length, 13);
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
    });
  });

  it("--profile e2e installs base + qa skills (12), qa-e2e agent, and e2e MCP with playwright-test", async () => {
    await withTempDir("ai-dev-core-profile-e2e-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "e2e"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, QA_SKILLS);
      assert.equal(expectedSkills.length, 12);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS, ["qa-e2e.md"])
      );
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".codex", "agents")),
        ["architect.toml", "orchestrator.toml", "qa_e2e.toml"]
      );
      const mcpPath = path.join(tmpDir, ".mcp.json");
      assertSymlinkTo(mcpPath, path.join("core", "mcp", "mcp.e2e.json"));
      const mcp = readJson(mcpPath);
      assert.ok(mcp.mcpServers["playwright-test"]);
    });
  });

  it("--profile security installs base skills (11) and security-auditor agent", async () => {
    await withTempDir("ai-dev-core-profile-security-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "security"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS);
      assert.equal(expectedSkills.length, 11);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS, ["security-auditor.md"])
      );
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".codex", "agents")),
        ["architect.toml", "orchestrator.toml", "security_auditor.toml"]
      );
    });
  });

  it("--profile multi-repo installs multi-agent-orchestration skill and orchestration files", async () => {
    await withTempDir("ai-dev-core-profile-multirepo-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "multi-repo"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, MULTI_REPO_SKILLS);
      assert.equal(expectedSkills.length, 12);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS)
      );

      const contractPath = path.join(tmpDir, "orchestration", "CONTRACT.md");
      const boardPath = path.join(tmpDir, "orchestration", "BOARD.md");
      const promptPath = path.join(tmpDir, "orchestration", "agent-prompt.template.md");
      assert.equal(assertNotSymlink(contractPath).isFile(), true);
      assert.equal(assertNotSymlink(boardPath).isFile(), true);
      assertSymlinkTo(promptPath, path.join("core", "orchestration", "agent-prompt.template.md"));
    });
  });

  it("--profile multi-repo --copy creates orchestration/agent-prompt.template.md as a regular file", async () => {
    await withTempDir("ai-dev-core-profile-multirepo-copy-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "multi-repo", "--copy"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const promptPath = path.join(tmpDir, "orchestration", "agent-prompt.template.md");
      assert.equal(assertNotSymlink(promptPath).isFile(), true);
      assert.ok(fs.readFileSync(promptPath, "utf8").trim().length > 0);
    });
  });

  it("combines multiple --profile flags (web + backend + e2e)", async () => {
    await withTempDir("ai-dev-core-profile-combined-", async (tmpDir) => {
      const res = runCli([
        "init",
        tmpDir,
        "--profile",
        "web",
        "--profile",
        "backend",
        "--profile",
        "e2e",
      ]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const expectedSkills = sortedUnion(BASE_SKILLS, FRONTEND_SKILLS, BACKEND_SKILLS, QA_SKILLS);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".claude", "skills")), expectedSkills);
      assert.deepEqual(sortedEntries(path.join(tmpDir, ".agents", "skills")), expectedSkills);
      assert.deepEqual(
        sortedEntries(path.join(tmpDir, ".claude", "agents")),
        sortedUnion(BASE_AGENTS, ["frontend-dev.md", "backend-dev.md", "qa-e2e.md"])
      );
      const mcpPath = path.join(tmpDir, ".mcp.json");
      assertSymlinkTo(mcpPath, path.join("core", "mcp", "mcp.e2e.json"));
      assert.ok(readJson(mcpPath).mcpServers["playwright-test"]);
    });
  });
});

describe("ai-dev-core init — --copy vs symlink mode", () => {
  it("--copy creates real files and directories with readable skill contents", async () => {
    await withTempDir("ai-dev-core-init-copy-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--copy"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      for (const skill of ALL_SKILLS) {
        const claudeSkillDir = path.join(tmpDir, ".claude", "skills", skill);
        const agentsSkillDir = path.join(tmpDir, ".agents", "skills", skill);
        assert.equal(assertNotSymlink(claudeSkillDir).isDirectory(), true);
        assert.equal(assertNotSymlink(agentsSkillDir).isDirectory(), true);

        const skillMdPath = path.join(claudeSkillDir, "SKILL.md");
        assert.equal(assertNotSymlink(skillMdPath).isFile(), true);
        assert.ok(fs.readFileSync(skillMdPath, "utf8").trim().length > 0);
      }

      for (const agentFile of ALL_AGENTS) {
        assert.equal(
          assertNotSymlink(path.join(tmpDir, ".claude", "agents", agentFile)).isFile(),
          true
        );
      }

      assert.equal(assertNotSymlink(path.join(tmpDir, ".claude", "commands")).isDirectory(), true);
      assert.equal(assertNotSymlink(path.join(tmpDir, ".claude", "hooks")).isDirectory(), true);
      assert.equal(assertNotSymlink(path.join(tmpDir, ".mcp.json")).isFile(), true);
      assert.ok(readJson(path.join(tmpDir, ".mcp.json")).mcpServers["codebase-memory-mcp"]);
    });
  });
});

describe("ai-dev-core init — Playwright auto-detection", () => {
  for (const configName of ["playwright.config.ts", "playwright.config.js"]) {
    it(`selects mcp.e2e.json in default mode when ${configName} is present`, async () => {
      await withTempDir("ai-dev-core-pw-auto-", async (tmpDir) => {
        fs.writeFileSync(path.join(tmpDir, configName), "export default {};\n", "utf8");
        const res = runCli(["init", tmpDir]);
        assert.equal(res.status, 0, `stderr: ${res.stderr}`);

        const mcp = readJson(path.join(tmpDir, ".mcp.json"));
        assert.ok(mcp.mcpServers["playwright-test"]);
      });
    });
  }

  it("uses mcp.base.json in default mode when no playwright.config.* exists", async () => {
    await withTempDir("ai-dev-core-pw-none-", async (tmpDir) => {
      const res = runCli(["init", tmpDir]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const mcp = readJson(path.join(tmpDir, ".mcp.json"));
      assert.ok(mcp.mcpServers["codebase-memory-mcp"]);
      assert.equal(mcp.mcpServers["playwright-test"], undefined);
    });
  });

  it("keeps mcp.base.json for explicit --profile web even when playwright.config.ts exists", async () => {
    await withTempDir("ai-dev-core-pw-explicit-web-", async (tmpDir) => {
      fs.writeFileSync(path.join(tmpDir, "playwright.config.ts"), "export default {};\n", "utf8");
      const res = runCli(["init", tmpDir, "--profile", "web"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);

      const mcp = readJson(path.join(tmpDir, ".mcp.json"));
      assert.ok(mcp.mcpServers["codebase-memory-mcp"]);
      assert.equal(mcp.mcpServers["playwright-test"], undefined);
    });
  });
});

describe("ai-dev-core init — idempotency, preservation & mode switching", () => {
  it("preserves custom CLAUDE.md, AGENTS.md, orchestration docs, and openspec files on re-run", async () => {
    await withTempDir("ai-dev-core-idempotent-multi-", async (tmpDir) => {
      const first = runCli(["init", tmpDir, "--profile", "multi-repo"]);
      assert.equal(first.status, 0, `stderr: ${first.stderr}`);

      const sentinels = new Map([
        [path.join(tmpDir, "CLAUDE.md"), "# Custom CLAUDE sentinel\n"],
        [path.join(tmpDir, "AGENTS.md"), "# Custom AGENTS sentinel\n"],
        [path.join(tmpDir, "orchestration", "CONTRACT.md"), "# Custom CONTRACT sentinel\n"],
        [path.join(tmpDir, "orchestration", "BOARD.md"), "# Custom BOARD sentinel\n"],
        [path.join(tmpDir, "openspec", "specs", "custom.md"), "# Custom OpenSpec sentinel\n"],
      ]);

      for (const [filePath, content] of sentinels.entries()) {
        if (fs.existsSync(filePath)) {
          assertNotSymlink(filePath);
        }
        fs.writeFileSync(filePath, content, "utf8");
      }

      const second = runCli(["init", tmpDir, "--profile", "multi-repo"]);
      assert.equal(second.status, 0, `stderr: ${second.stderr}`);

      for (const [filePath, expected] of sentinels.entries()) {
        assert.equal(fs.readFileSync(filePath, "utf8"), expected, `${filePath} should be preserved`);
      }
    });
  });

  it("is idempotent across repeated --copy runs and preserves custom templates", async () => {
    await withTempDir("ai-dev-core-idempotent-copy-", async (tmpDir) => {
      const first = runCli(["init", tmpDir, "--copy"]);
      assert.equal(first.status, 0, `stderr: ${first.stderr}`);

      const claudePath = path.join(tmpDir, "CLAUDE.md");
      const agentsPath = path.join(tmpDir, "AGENTS.md");
      fs.writeFileSync(claudePath, "# Keep CLAUDE\n", "utf8");
      fs.writeFileSync(agentsPath, "# Keep AGENTS\n", "utf8");

      const second = runCli(["init", tmpDir, "--copy"]);
      assert.equal(second.status, 0, `stderr: ${second.stderr}`);

      assert.equal(fs.readFileSync(claudePath, "utf8"), "# Keep CLAUDE\n");
      assert.equal(fs.readFileSync(agentsPath, "utf8"), "# Keep AGENTS\n");
      assert.equal(
        assertNotSymlink(path.join(tmpDir, ".claude", "skills", "architecture-planning")).isDirectory(),
        true
      );
    });
  });

  it("switches cleanly from --copy mode to symlink mode without nested symlinks", async () => {
    await withTempDir("ai-dev-core-switch-copy-to-link-", async (tmpDir) => {
      const copyRun = runCli(["init", tmpDir, "--copy"]);
      assert.equal(copyRun.status, 0, `stderr: ${copyRun.stderr}`);

      const skillPath = path.join(tmpDir, ".claude", "skills", "architecture-planning");
      assert.equal(assertNotSymlink(skillPath).isDirectory(), true);

      const linkRun = runCli(["init", tmpDir]);
      assert.equal(linkRun.status, 0, `stderr: ${linkRun.stderr}`);

      assertSymlinkTo(skillPath, path.join("core", "skills", "architecture", "architecture-planning"));
      assert.equal(
        fs.existsSync(path.join(skillPath, "architecture-planning")),
        false,
        "must not leave a nested symlink inside the skill directory"
      );
      assertSymlinkTo(
        path.join(tmpDir, ".claude", "commands"),
        path.join("core", "skills", "workflow", "commands")
      );
      assertSymlinkTo(path.join(tmpDir, ".claude", "hooks"), path.join("core", "hooks"));
      assertSymlinkTo(path.join(tmpDir, ".mcp.json"), path.join("core", "mcp", "mcp.base.json"));
    });
  });

  it("switches cleanly from symlink mode to --copy mode", async () => {
    await withTempDir("ai-dev-core-switch-link-to-copy-", async (tmpDir) => {
      const linkRun = runCli(["init", tmpDir]);
      assert.equal(linkRun.status, 0, `stderr: ${linkRun.stderr}`);

      const skillPath = path.join(tmpDir, ".claude", "skills", "architecture-planning");
      assertSymlinkTo(skillPath, path.join("core", "skills", "architecture", "architecture-planning"));

      const copyRun = runCli(["init", tmpDir, "--copy"]);
      assert.equal(copyRun.status, 0, `stderr: ${copyRun.stderr}`);

      assert.equal(assertNotSymlink(skillPath).isDirectory(), true);
      assert.equal(assertNotSymlink(path.join(skillPath, "SKILL.md")).isFile(), true);
      assert.equal(assertNotSymlink(path.join(tmpDir, ".claude", "commands")).isDirectory(), true);
      assert.equal(assertNotSymlink(path.join(tmpDir, ".claude", "hooks")).isDirectory(), true);
      assert.equal(assertNotSymlink(path.join(tmpDir, ".mcp.json")).isFile(), true);
      assert.equal(
        assertNotSymlink(path.join(tmpDir, ".claude", "agents", "orchestrator.md")).isFile(),
        true
      );
    });
  });
});

describe("ai-dev-core init — strict validation & error cases", () => {
  it("fails fast with exit 1 on unknown --profile without mutating target dir", async () => {
    await withTempDir("ai-dev-core-err-bogus-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "bogus"]);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Perfil desconocido/i);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("fails fast when one of multiple --profile flags is invalid without partial mutation", async () => {
    await withTempDir("ai-dev-core-err-mixed-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "web", "--profile", "bogus"]);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /Perfil desconocido/i);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("fails fast when --profile is missing a value", async () => {
    await withTempDir("ai-dev-core-err-missing-val-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile"]);
      assert.equal(res.status, 1);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("fails fast when --profile is immediately followed by another flag", async () => {
    await withTempDir("ai-dev-core-err-flag-as-val-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "--copy"]);
      assert.equal(res.status, 1);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("fails fast on an unknown flag without mutating target dir", async () => {
    await withTempDir("ai-dev-core-err-unknown-flag-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--unknown-flag"]);
      assert.equal(res.status, 1);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("exits 1 when target directory does not exist", async () => {
    await withTempDir("ai-dev-core-err-nonexistent-", async (tmpDir) => {
      const missingDir = path.join(tmpDir, "does-not-exist", "nested");
      const res = runCli(["init", missingDir]);
      assert.equal(res.status, 1);
    });
  });

  it("prints help including --dry-run and exits 0 for init --help", () => {
    const res = runCli(["init", "--help"]);
    assert.equal(res.status, 0, `stderr: ${res.stderr}`);
    assert.ok(res.stdout.includes("--dry-run"), `expected --dry-run in help:\n${res.stdout}`);
  });
});

describe("ai-dev-core init — --dry-run mode", () => {
  it("prints [dry-run] plan and leaves target directory completely empty", async () => {
    await withTempDir("ai-dev-core-dry-run-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--dry-run"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.ok(res.stdout.includes("[dry-run]"), `expected [dry-run] output, got:\n${res.stdout}`);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("supports --dry-run combined with --profile and --copy with zero writes", async () => {
    await withTempDir("ai-dev-core-dry-run-opts-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "web", "--copy", "--dry-run"]);
      assert.equal(res.status, 0, `stderr: ${res.stderr}`);
      assert.ok(res.stdout.includes("[dry-run]"), `expected [dry-run] output, got:\n${res.stdout}`);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });

  it("still exits 1 on invalid --profile when --dry-run is set", async () => {
    await withTempDir("ai-dev-core-dry-run-invalid-", async (tmpDir) => {
      const res = runCli(["init", tmpDir, "--profile", "bogus", "--dry-run"]);
      assert.equal(res.status, 1);
      assert.deepEqual(fs.readdirSync(tmpDir), []);
    });
  });
});
