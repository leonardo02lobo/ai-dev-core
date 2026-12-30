#!/usr/bin/env node
"use strict";

const { spawnSync } = require("child_process");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const cmd = args[0] || "init";

const scriptMap = {
  init: path.join(rootDir, "scripts", "ai-init.sh"),
  bootstrap: path.join(rootDir, "scripts", "bootstrap.sh"),
  sync: path.join(rootDir, "scripts", "ai-sync.sh"),
  doctor: path.join(rootDir, "scripts", "ai-doctor.sh"),
};

if (cmd === "-h" || cmd === "--help" || !scriptMap[cmd]) {
  console.log(`ai-dev-core CLI

Uso:
  ai-dev-core init [ruta] [--profile web|backend|e2e|security|multi-repo] [--copy] [--dry-run]
  ai-dev-core bootstrap [--lang node|python|java] [--profile ...] [--fresh-git]
  ai-dev-core sync [src_agents_dir] [dst_codex_dir]
  ai-dev-core doctor [ruta] [--json]
`);
  process.exit(cmd === "-h" || cmd === "--help" ? 0 : 1);
}

const result = spawnSync("bash", [scriptMap[cmd], ...args.slice(1)], {
  stdio: "inherit",
  env: { ...process.env, AI_DEV_CORE_HOME: rootDir },
});

process.exit(result.status ?? 1);
