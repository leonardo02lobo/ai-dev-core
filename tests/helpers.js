"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_BIN = path.join(REPO_ROOT, "bin", "ai-dev-core.js");
const SCRIPTS_DIR = path.join(REPO_ROOT, "scripts");

const BASE_SKILLS = Object.freeze([
  "architecture-planning",
  "codebase-memory",
  "cyber-neo",
  "graphify",
  "openspec-apply-change",
  "openspec-archive-change",
  "openspec-explore",
  "openspec-propose",
  "openspec-sync-specs",
  "openspec-update-change",
  "security-audit-planning",
]);

const FRONTEND_SKILLS = Object.freeze([
  "accessibility",
  "best-practices",
  "core-web-vitals",
  "frontend-architecture",
  "frontend-design",
  "performance",
  "production-ui-rules",
  "seo",
  "web-quality-audit",
]);

const BACKEND_SKILLS = Object.freeze([
  "backend-architecture",
  "backend-patterns",
]);

const QA_SKILLS = Object.freeze(["qa-e2e-planning"]);

const MULTI_REPO_SKILLS = Object.freeze(["multi-agent-orchestration"]);

const ALL_SKILLS = Object.freeze(
  [
    ...BASE_SKILLS,
    ...FRONTEND_SKILLS,
    ...BACKEND_SKILLS,
    ...QA_SKILLS,
    ...MULTI_REPO_SKILLS,
  ].sort()
);

const BASE_AGENTS = Object.freeze(["architect.md", "orchestrator.md"]);

const ALL_AGENTS = Object.freeze([
  "architect.md",
  "backend-dev.md",
  "frontend-dev.md",
  "orchestrator.md",
  "qa-e2e.md",
  "security-auditor.md",
]);

const ALL_TOML_AGENTS = Object.freeze([
  "architect.toml",
  "backend_dev.toml",
  "frontend_dev.toml",
  "orchestrator.toml",
  "qa_e2e.toml",
  "security_auditor.toml",
]);

const VALID_PROFILES = Object.freeze([
  "web",
  "backend",
  "e2e",
  "security",
  "multi-repo",
]);

function makeTempDir(prefix = "ai-dev-core-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function removeDir(dirPath) {
  if (dirPath) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
}

async function withTempDir(prefixOrFn, maybeFn) {
  const prefix =
    typeof prefixOrFn === "string" ? prefixOrFn : "ai-dev-core-test-";
  const fn = typeof prefixOrFn === "function" ? prefixOrFn : maybeFn;
  if (typeof fn !== "function") {
    throw new TypeError("withTempDir requires a callback function");
  }
  const tmpDir = makeTempDir(prefix);
  try {
    return await fn(tmpDir);
  } finally {
    removeDir(tmpDir);
  }
}

function runCli(args = [], opts = {}) {
  const res = spawnSync(process.execPath, [CLI_BIN, ...args], {
    encoding: "utf8",
    ...opts,
  });
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    error: res.error,
  };
}

function runBash(scriptPath, args = [], opts = {}) {
  const res = spawnSync("bash", [scriptPath, ...args], {
    encoding: "utf8",
    ...opts,
  });
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    error: res.error,
  };
}

function parseTomlFile(filePath) {
  const script = [
    "import json, sys, tomllib",
    "with open(sys.argv[1], 'rb') as f:",
    "    data = tomllib.load(f)",
    "print(json.dumps(data))",
  ].join("\n");

  const res = spawnSync("python3", ["-B", "-c", script, filePath], {
    encoding: "utf8",
  });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    throw new Error(
      `Failed to parse TOML file ${filePath} (exit ${res.status}): ${res.stderr || res.stdout}`
    );
  }
  return JSON.parse(res.stdout);
}

function copyRepoFixture(dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  const entries = ["bin", "core", "docker", "scripts", "templates", "package.json"];
  for (const entry of entries) {
    const src = path.join(REPO_ROOT, entry);
    const dst = path.join(dstDir, entry);
    fs.cpSync(src, dst, {
      recursive: true,
      filter: (sourcePath) => path.basename(sourcePath) !== "__pycache__",
    });
  }
  return dstDir;
}

module.exports = {
  REPO_ROOT,
  CLI_BIN,
  SCRIPTS_DIR,
  BASE_SKILLS,
  FRONTEND_SKILLS,
  BACKEND_SKILLS,
  QA_SKILLS,
  MULTI_REPO_SKILLS,
  ALL_SKILLS,
  BASE_AGENTS,
  ALL_AGENTS,
  ALL_TOML_AGENTS,
  VALID_PROFILES,
  makeTempDir,
  removeDir,
  withTempDir,
  runCli,
  runBash,
  parseTomlFile,
  copyRepoFixture,
};
