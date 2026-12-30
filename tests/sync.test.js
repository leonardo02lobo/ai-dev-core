"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  REPO_ROOT,
  SCRIPTS_DIR,
  ALL_TOML_AGENTS,
  withTempDir,
  runCli,
  runBash,
  parseTomlFile,
} = require("./helpers");

const SYNC_SCRIPT = path.join(SCRIPTS_DIR, "ai-sync.sh");
const REAL_AGENTS_DIR = path.join(REPO_ROOT, "core", "agents");

describe("ai-sync.sh and ai-dev-core sync", () => {
  it("syncs all 6 real core/agents/*.md into isolated dstDir with valid TOML", async () => {
    await withTempDir("ai-dev-core-sync-real-", (tmpDir) => {
      const dstDir = path.join(tmpDir, "codex-agents");
      const res = runBash(SYNC_SCRIPT, [REAL_AGENTS_DIR, dstDir]);

      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const generated = fs.readdirSync(dstDir).sort();
      assert.deepEqual(generated, [...ALL_TOML_AGENTS]);

      const expectedNames = {
        "architect.toml": "architect",
        "backend_dev.toml": "backend-dev",
        "frontend_dev.toml": "frontend-dev",
        "orchestrator.toml": "orchestrator",
        "qa_e2e.toml": "qa-e2e",
        "security_auditor.toml": "security-auditor",
      };

      for (const tomlFile of generated) {
        const parsed = parseTomlFile(path.join(dstDir, tomlFile));
        assert.equal(
          parsed.name,
          expectedNames[tomlFile],
          `Unexpected TOML name in ${tomlFile}`
        );
        assert.ok(
          typeof parsed.description === "string" &&
            parsed.description.length > 0,
          `Expected non-empty description in ${tomlFile}`
        );
        assert.ok(
          typeof parsed.developer_instructions === "string" &&
            parsed.developer_instructions.trim().length > 0,
          `Expected non-empty developer_instructions in ${tomlFile}`
        );
        assert.ok(
          !parsed.developer_instructions.startsWith("---\n"),
          `developer_instructions in ${tomlFile} should not start with frontmatter delimiter`
        );
        assert.ok(
          parsed.developer_instructions.includes("# "),
          `developer_instructions in ${tomlFile} should include Markdown heading`
        );
      }
    });
  });

  it("handles single-quoted and double-quoted frontmatter values", async () => {
    await withTempDir("ai-dev-core-sync-quotes-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      fs.mkdirSync(srcDir, { recursive: true });

      fs.writeFileSync(
        path.join(srcDir, "single-quoted.md"),
        [
          "---",
          "name: 'single-quoted'",
          "description: 'Single quoted agent description'",
          "---",
          "",
          "# Single Quoted Agent",
          "Instructions body.",
        ].join("\n"),
        "utf8"
      );

      fs.writeFileSync(
        path.join(srcDir, "double-quoted.md"),
        [
          "---",
          'name: "double-quoted"',
          'description: "Double quoted agent description"',
          "---",
          "",
          "# Double Quoted Agent",
          "Instructions body.",
        ].join("\n"),
        "utf8"
      );

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const single = parseTomlFile(path.join(dstDir, "single_quoted.toml"));
      assert.equal(single.name, "single-quoted");
      assert.equal(single.description, "Single quoted agent description");
      assert.equal(
        single.developer_instructions.trim(),
        "# Single Quoted Agent\nInstructions body."
      );

      const dbl = parseTomlFile(path.join(dstDir, "double_quoted.toml"));
      assert.equal(dbl.name, "double-quoted");
      assert.equal(dbl.description, "Double quoted agent description");
      assert.equal(
        dbl.developer_instructions.trim(),
        "# Double Quoted Agent\nInstructions body."
      );
    });
  });

  it("handles agent markdown without frontmatter using filename stem fallback", async () => {
    await withTempDir("ai-dev-core-sync-nofm-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      fs.mkdirSync(srcDir, { recursive: true });

      const rawBody = "# Plain Agent\n\nRuns without YAML frontmatter.\n";
      fs.writeFileSync(path.join(srcDir, "plain-agent.md"), rawBody, "utf8");

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const parsed = parseTomlFile(path.join(dstDir, "plain_agent.toml"));
      assert.equal(parsed.name, "plain-agent");
      assert.equal(parsed.description, "");
      assert.equal(parsed.developer_instructions.trim(), rawBody.trim());
    });
  });

  it("escapes double quotes, triple quotes, and preserves Spanish UTF-8 characters", async () => {
    await withTempDir("ai-dev-core-sync-special-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      fs.mkdirSync(srcDir, { recursive: true });

      const bodyLines = [
        "# Agente Especial",
        'Comillas dobles: "hola mundo"',
        'Comillas triples: """bloque citado"""',
        "Caracteres UTF-8: áéíóúñ ÁÉÍÓÚÑ ¿acción? ¡éxito!",
      ];

      fs.writeFileSync(
        path.join(srcDir, "special-utf8.md"),
        [
          "---",
          "name: special-utf8",
          'description: \'Agente con "comillas" y acentos áéíóúñ en descripción\'',
          "---",
          "",
          ...bodyLines,
        ].join("\n"),
        "utf8"
      );

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const parsed = parseTomlFile(path.join(dstDir, "special_utf8.toml"));
      assert.equal(parsed.name, "special-utf8");
      assert.equal(
        parsed.description,
        'Agente con "comillas" y acentos áéíóúñ en descripción'
      );
      assert.equal(parsed.developer_instructions.trim(), bodyLines.join("\n"));
    });
  });

  it("escapes backslashes in description and body so TOML round-trips cleanly", async () => {
    await withTempDir("ai-dev-core-sync-backslash-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      fs.mkdirSync(srcDir, { recursive: true });

      const bodyLines = [
        "# Backslash Agent",
        "Regex pattern: \\d+\\s+\\w+",
        "Windows path: C:\\Users\\dev\\project",
        'Mixed: """\\d+\\s+""" and "C:\\Users\\dev"',
      ];

      fs.writeFileSync(
        path.join(srcDir, "backslash-agent.md"),
        [
          "---",
          "name: backslash-agent",
          "description: 'Matches \\d+\\s+ and Windows path C:\\Users\\dev cleanly'",
          "---",
          "",
          ...bodyLines,
        ].join("\n"),
        "utf8"
      );

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const parsed = parseTomlFile(path.join(dstDir, "backslash_agent.toml"));
      assert.equal(parsed.name, "backslash-agent");
      assert.equal(
        parsed.description,
        "Matches \\d+\\s+ and Windows path C:\\Users\\dev cleanly"
      );
      assert.equal(parsed.developer_instructions.trim(), bodyLines.join("\n"));
    });
  });

  it("skips non-.md files and subdirectories in srcDir without error", async () => {
    await withTempDir("ai-dev-core-sync-skip-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      const nestedDir = path.join(srcDir, "nested");
      fs.mkdirSync(nestedDir, { recursive: true });

      fs.writeFileSync(path.join(srcDir, "README.txt"), "ignore me", "utf8");
      fs.writeFileSync(path.join(srcDir, "ignored.json"), "{}", "utf8");
      fs.writeFileSync(
        path.join(nestedDir, "inside.md"),
        "# Nested file should not be synced",
        "utf8"
      );
      fs.writeFileSync(
        path.join(srcDir, "valid-agent.md"),
        "---\nname: valid-agent\ndescription: Valid\n---\n\n# Valid\n",
        "utf8"
      );

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);

      const generated = fs.readdirSync(dstDir).sort();
      assert.deepEqual(generated, ["valid_agent.toml"]);
      const parsed = parseTomlFile(path.join(dstDir, "valid_agent.toml"));
      assert.equal(parsed.name, "valid-agent");
    });
  });

  it("succeeds on an empty srcDir and creates dstDir", async () => {
    await withTempDir("ai-dev-core-sync-empty-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "empty-src");
      const dstDir = path.join(tmpDir, "new-dst");
      fs.mkdirSync(srcDir, { recursive: true });

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 0, `ai-sync.sh failed: ${res.stderr}`);
      assert.ok(fs.existsSync(dstDir) && fs.statSync(dstDir).isDirectory());
      assert.deepEqual(fs.readdirSync(dstDir), []);
    });
  });

  it("exits non-zero cleanly when srcDir does not exist", async () => {
    await withTempDir("ai-dev-core-sync-missing-", (tmpDir) => {
      const missingSrc = path.join(tmpDir, "does-not-exist");
      const dstDir = path.join(tmpDir, "dst");

      const res = runBash(SYNC_SCRIPT, [missingSrc, dstDir]);
      assert.notEqual(res.status, 0, "Expected non-zero exit for missing srcDir");
      assert.ok(
        !res.stderr.includes("Traceback"),
        `Expected clean error without Python traceback, got: ${res.stderr}`
      );
    });
  });

  it("produces identical output via ai-dev-core sync CLI and scripts/ai-sync.sh", async () => {
    await withTempDir("ai-dev-core-sync-cli-", (tmpDir) => {
      const dstBash = path.join(tmpDir, "dst-bash");
      const dstCli = path.join(tmpDir, "dst-cli");

      const bashRes = runBash(SYNC_SCRIPT, [REAL_AGENTS_DIR, dstBash]);
      const cliRes = runCli(["sync", REAL_AGENTS_DIR, dstCli]);

      assert.equal(bashRes.status, 0, `ai-sync.sh failed: ${bashRes.stderr}`);
      assert.equal(cliRes.status, 0, `ai-dev-core sync failed: ${cliRes.stderr}`);

      const bashFiles = fs.readdirSync(dstBash).sort();
      const cliFiles = fs.readdirSync(dstCli).sort();
      assert.deepEqual(cliFiles, [...ALL_TOML_AGENTS]);
      assert.deepEqual(cliFiles, bashFiles);

      for (const fileName of cliFiles) {
        const bashContent = fs.readFileSync(path.join(dstBash, fileName), "utf8");
        const cliContent = fs.readFileSync(path.join(dstCli, fileName), "utf8");
        assert.equal(
          cliContent,
          bashContent,
          `CLI output differed from scripts/ai-sync.sh for ${fileName}`
        );
      }
    });
  });

  it("prints usage and exits 0 for --help and -h (script and CLI)", () => {
    const bashHelp = runBash(SYNC_SCRIPT, ["--help"]);
    assert.equal(bashHelp.status, 0, `stderr: ${bashHelp.stderr}`);
    assert.ok(bashHelp.stdout.includes("Uso:"), `expected usage output, got: ${bashHelp.stdout}`);

    const bashShort = runBash(SYNC_SCRIPT, ["-h"]);
    assert.equal(bashShort.status, 0, `stderr: ${bashShort.stderr}`);
    assert.ok(bashShort.stdout.includes("Uso:"), `expected usage output, got: ${bashShort.stdout}`);

    const cliHelp = runCli(["sync", "--help"]);
    assert.equal(cliHelp.status, 0, `stderr: ${cliHelp.stderr}`);
    assert.ok(cliHelp.stdout.includes("Uso:"), `expected usage output, got: ${cliHelp.stdout}`);
  });

  it("rejects path traversal and invalid frontmatter agent names with exit 1", async () => {
    await withTempDir("ai-dev-core-sync-traversal-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src");
      const dstDir = path.join(tmpDir, "dst");
      fs.mkdirSync(srcDir, { recursive: true });

      fs.writeFileSync(
        path.join(srcDir, "evil.md"),
        [
          "---",
          "name: ../escaped",
          "description: Path traversal test",
          "---",
          "",
          "# Evil",
        ].join("\n"),
        "utf8"
      );

      const res = runBash(SYNC_SCRIPT, [srcDir, dstDir]);
      assert.equal(res.status, 1);
      assert.ok(res.stderr.trim().length > 0, "expected error message on stderr");
      assert.ok(
        !res.stderr.includes("Traceback"),
        `Expected clean error without Python traceback, got: ${res.stderr}`
      );
      assert.equal(fs.existsSync(path.join(tmpDir, "escaped.toml")), false);
      assert.deepEqual(fs.readdirSync(dstDir), []);
    });
  });
});
