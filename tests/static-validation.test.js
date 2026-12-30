"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const {
  REPO_ROOT,
  CLI_BIN,
  SCRIPTS_DIR,
  ALL_SKILLS,
  ALL_AGENTS,
} = require("./helpers");

function walkFiles(dirPath, predicate) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, predicate));
    } else if (entry.isFile() && predicate(fullPath, entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function findDirsNamed(dirPath, targetName) {
  const found = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === targetName) {
        found.push(fullPath);
      } else {
        found.push(...findDirsNamed(fullPath, targetName));
      }
    }
  }
  return found;
}

/**
 * Minimal YAML frontmatter extractor supporting single-line values
 * (unquoted, single-quoted, double-quoted) and folded/literal block
 * scalars (`>`, `>-`, `|`, `|-`, `>+`, `|+`).
 */
function parseFrontmatter(markdownText) {
  const match = markdownText.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return null;
  }

  const lines = match[1].split(/\r?\n/);
  const fields = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):(.*)$/);
    if (!keyMatch) {
      i += 1;
      continue;
    }

    const key = keyMatch[1];
    const rawVal = keyMatch[2].trim();

    if (/^[>|][+-]?$/.test(rawVal)) {
      const blockLines = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i] === "")) {
        blockLines.push(lines[i].trim());
        i += 1;
      }
      fields[key] = blockLines.filter((l) => l.length > 0).join(" ").trim();
      continue;
    }

    let val = rawVal;
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    fields[key] = val;
    i += 1;
  }

  return fields;
}

describe("static repository validation", () => {
  it("parses all repository JSON files and validates MCP config schemas", () => {
    const jsonRelPaths = [
      "package.json",
      "core/mcp/mcp.base.json",
      "core/mcp/mcp.e2e.json",
      "templates/devcontainer.json",
    ];

    const parsed = {};
    for (const rel of jsonRelPaths) {
      const fullPath = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(fullPath), `Missing JSON file: ${rel}`);
      const raw = fs.readFileSync(fullPath, "utf8");
      assert.doesNotThrow(
        () => {
          parsed[rel] = JSON.parse(raw);
        },
        `Invalid JSON in ${rel}`
      );
    }

    for (const mcpFile of ["core/mcp/mcp.base.json", "core/mcp/mcp.e2e.json"]) {
      const servers = parsed[mcpFile].mcpServers;
      assert.ok(
        servers && typeof servers === "object" && !Array.isArray(servers),
        `${mcpFile} must contain an mcpServers object`
      );
      assert.ok(
        servers["codebase-memory-mcp"],
        `${mcpFile} must define codebase-memory-mcp`
      );
    }

    assert.equal(
      parsed["core/mcp/mcp.base.json"].mcpServers["playwright-test"],
      undefined,
      "mcp.base.json must not include playwright-test"
    );
    assert.ok(
      parsed["core/mcp/mcp.e2e.json"].mcpServers["playwright-test"],
      "mcp.e2e.json must include playwright-test"
    );
  });

  it("enforces package.json contract (bin, files, zero dependencies, scripts, engines)", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")
    );

    assert.ok(pkg.bin && pkg.bin["ai-dev-core"], "package.json must define bin.ai-dev-core");
    const binPath = path.resolve(REPO_ROOT, pkg.bin["ai-dev-core"]);
    assert.ok(fs.existsSync(binPath), `bin target does not exist: ${binPath}`);
    const binStat = fs.statSync(binPath);
    assert.notEqual(
      binStat.mode & 0o111,
      0,
      `bin target must be executable: ${binPath}`
    );

    assert.ok(Array.isArray(pkg.files) && pkg.files.length > 0, "package.json must define non-empty files array");
    for (const entry of pkg.files) {
      const entryPath = path.join(REPO_ROOT, entry);
      assert.ok(
        fs.existsSync(entryPath),
        `package.json files entry missing on disk: ${entry}`
      );
    }

    assert.equal(
      Object.keys(pkg.dependencies || {}).length,
      0,
      "package.json must have zero runtime dependencies"
    );
    assert.equal(
      Object.keys(pkg.devDependencies || {}).length,
      0,
      "package.json must have zero devDependencies"
    );

    assert.ok(pkg.engines && pkg.engines.node, "package.json must define engines.node");
    assert.ok(pkg.scripts && typeof pkg.scripts === "object", "package.json must define scripts");

    const requiredScripts = [
      "test",
      "test:cli",
      "test:bootstrap",
      "test:sync",
      "test:doctor",
      "test:static",
      "lint",
      "check",
      "doctor",
    ];
    for (const scriptName of requiredScripts) {
      assert.ok(
        typeof pkg.scripts[scriptName] === "string" &&
          pkg.scripts[scriptName].length > 0,
        `package.json must define scripts.${scriptName}`
      );
    }
  });

  it("passes bash -n syntax check on scripts/*.sh, core/hooks/*, and core/skills/**/*.sh", () => {
    const repoScripts = fs
      .readdirSync(SCRIPTS_DIR)
      .filter((f) => f.endsWith(".sh"))
      .sort()
      .map((f) => path.join(SCRIPTS_DIR, f));

    const hooksDir = path.join(REPO_ROOT, "core", "hooks");
    const hookScripts = fs
      .readdirSync(hooksDir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(hooksDir, e.name))
      .sort();

    const skillScripts = walkFiles(
      path.join(REPO_ROOT, "core", "skills"),
      (_full, name) => name.endsWith(".sh")
    );

    assert.ok(repoScripts.length > 0, "Expected at least one script in scripts/");
    assert.ok(hookScripts.length > 0, "Expected at least one hook in core/hooks/");
    assert.ok(skillScripts.length > 0, "Expected at least one .sh script in core/skills/");

    for (const scriptPath of [...repoScripts, ...hookScripts, ...skillScripts]) {
      const res = spawnSync("bash", ["-n", scriptPath], { encoding: "utf8" });
      assert.equal(
        res.status,
        0,
        `bash -n failed for ${path.relative(REPO_ROOT, scriptPath)}: ${res.stderr}`
      );
    }
  });

  it("passes node --check on bin/ai-dev-core.js", () => {
    const res = spawnSync(process.execPath, ["--check", CLI_BIN], {
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `node --check failed for ${CLI_BIN}: ${res.stderr}`);
  });

  it("passes Python AST syntax check on core/skills/**/*.py without creating __pycache__", () => {
    const pyFiles = walkFiles(
      path.join(REPO_ROOT, "core", "skills"),
      (_full, name) => name.endsWith(".py")
    );
    assert.ok(pyFiles.length > 0, "Expected at least one .py script in core/skills/");

    const astSnippet =
      'import ast, sys; ast.parse(open(sys.argv[1], encoding="utf-8").read(), filename=sys.argv[1])';

    for (const pyFile of pyFiles) {
      const res = spawnSync("python3", ["-B", "-c", astSnippet, pyFile], {
        encoding: "utf8",
      });
      assert.equal(
        res.status,
        0,
        `Python AST check failed for ${path.relative(REPO_ROOT, pyFile)}: ${res.stderr}`
      );
    }

    const pycacheDirs = findDirsNamed(path.join(REPO_ROOT, "core"), "__pycache__");
    assert.deepEqual(
      pycacheDirs,
      [],
      `Found unexpected __pycache__ directories: ${pycacheDirs.join(", ")}`
    );
  });

  it("sets executable mode bits on bin/ai-dev-core.js, scripts/*.sh, and core/hooks/*", () => {
    const repoScripts = fs
      .readdirSync(SCRIPTS_DIR)
      .filter((f) => f.endsWith(".sh"))
      .sort()
      .map((f) => path.join(SCRIPTS_DIR, f));

    const hooksDir = path.join(REPO_ROOT, "core", "hooks");
    const hookScripts = fs
      .readdirSync(hooksDir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(hooksDir, e.name))
      .sort();

    for (const filePath of [CLI_BIN, ...repoScripts, ...hookScripts]) {
      const stat = fs.statSync(filePath);
      assert.notEqual(
        stat.mode & 0o111,
        0,
        `Expected executable bit on ${path.relative(REPO_ROOT, filePath)}`
      );
    }
  });

  it("validates all 24 skills in core/skills/<category>/<skill>/ have SKILL.md with YAML frontmatter", () => {
    const skillsRoot = path.join(REPO_ROOT, "core", "skills");
    const categories = fs
      .readdirSync(skillsRoot, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();

    const discoveredSkills = [];
    for (const category of categories) {
      const catDir = path.join(skillsRoot, category);
      for (const entry of fs.readdirSync(catDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (category === "workflow" && entry.name === "commands") continue;

        const skillDir = path.join(catDir, entry.name);
        const skillMd = path.join(skillDir, "SKILL.md");
        assert.ok(
          fs.existsSync(skillMd),
          `Missing SKILL.md in ${path.relative(REPO_ROOT, skillDir)}`
        );

        const content = fs.readFileSync(skillMd, "utf8");
        const fm = parseFrontmatter(content);
        assert.ok(
          fm,
          `Missing YAML frontmatter in ${path.relative(REPO_ROOT, skillMd)}`
        );
        assert.ok(
          typeof fm.name === "string" && fm.name.length > 0,
          `Missing non-empty frontmatter name in ${path.relative(REPO_ROOT, skillMd)}`
        );
        assert.equal(
          fm.name,
          entry.name,
          `Frontmatter name "${fm.name}" does not match directory "${entry.name}"`
        );
        assert.ok(
          typeof fm.description === "string" && fm.description.length > 0,
          `Missing non-empty frontmatter description in ${path.relative(REPO_ROOT, skillMd)}`
        );

        discoveredSkills.push(entry.name);
      }
    }

    assert.equal(discoveredSkills.length, 24, "Expected exactly 24 skills");
    assert.deepEqual(discoveredSkills.sort(), [...ALL_SKILLS]);
  });

  it("validates all 6 agents in core/agents/*.md have YAML frontmatter with matching name and description", () => {
    const agentsDir = path.join(REPO_ROOT, "core", "agents");
    const agentFiles = fs
      .readdirSync(agentsDir)
      .filter((f) => f.endsWith(".md"))
      .sort();

    assert.equal(agentFiles.length, 6, "Expected exactly 6 agent markdown files");
    assert.deepEqual(agentFiles, [...ALL_AGENTS]);

    for (const fileName of agentFiles) {
      const fullPath = path.join(agentsDir, fileName);
      const expectedName = fileName.replace(/\.md$/, "");
      const content = fs.readFileSync(fullPath, "utf8");
      const fm = parseFrontmatter(content);

      assert.ok(fm, `Missing YAML frontmatter in core/agents/${fileName}`);
      assert.equal(
        fm.name,
        expectedName,
        `Agent frontmatter name "${fm.name}" must match stem "${expectedName}"`
      );
      assert.ok(
        typeof fm.description === "string" && fm.description.length > 0,
        `Agent core/agents/${fileName} must have a non-empty description`
      );
    }
  });

  it("verifies required templates, commands, orchestration templates, and Docker files exist", () => {
    const claudeTemplatePath = path.join(
      REPO_ROOT,
      "templates",
      "CLAUDE.template.md"
    );
    assert.ok(fs.existsSync(claudeTemplatePath), "Missing templates/CLAUDE.template.md");
    const claudeTemplate = fs.readFileSync(claudeTemplatePath, "utf8");
    assert.ok(
      claudeTemplate.includes("{{PROJECT_NAME}}"),
      "templates/CLAUDE.template.md must contain {{PROJECT_NAME}} placeholder"
    );

    const requiredFiles = [
      "templates/AGENTS.template.md",
      "templates/devcontainer.json",
      "core/orchestration/CONTRACT.template.md",
      "core/orchestration/BOARD.template.md",
      "core/orchestration/agent-prompt.template.md",
      "core/skills/workflow/commands/opsx/apply.md",
      "core/skills/workflow/commands/opsx/archive.md",
      "core/skills/workflow/commands/opsx/explore.md",
      "core/skills/workflow/commands/opsx/propose.md",
      "core/skills/workflow/commands/opsx/sync.md",
      "core/skills/workflow/commands/opsx/update.md",
      "docker/Dockerfile.ai-core",
      "docker/Dockerfile.node",
      "docker/Dockerfile.python",
      "docker/Dockerfile.java",
      "docker/docker-compose.base.yml",
    ];

    for (const rel of requiredFiles) {
      const fullPath = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(fullPath), `Missing required asset: ${rel}`);
      assert.ok(
        fs.statSync(fullPath).size > 0,
        `Required asset is empty: ${rel}`
      );
    }
  });
});
