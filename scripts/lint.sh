#!/usr/bin/env bash
set -euo pipefail

# lint.sh — Local and CI static analysis runner for ai-dev-core (zero npm deps)
# Usage: bash scripts/lint.sh [--strict]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

STRICT_MODE="${STRICT_LINT:-0}"
STRICT_SC="${STRICT_SHELLCHECK:-0}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --strict)
      STRICT_MODE="1"
      STRICT_SC="1"
      shift
      ;;
    -h|--help)
      echo "Usage: bash scripts/lint.sh [--strict]"
      echo "Env:   STRICT_SHELLCHECK=1 | STRICT_LINT=1"
      exit 0
      ;;
    *)
      echo "[FAIL] Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if [[ "${STRICT_MODE}" == "1" ]]; then
  STRICT_SC="1"
fi

cd "${REPO_ROOT}"

FAILURES=0

pass() {
  echo "[PASS] $1"
}

fail() {
  echo "[FAIL] $1" >&2
  FAILURES=$((FAILURES + 1))
}

skip() {
  echo "[SKIP] $1"
}

# Collect shell scripts: scripts/*.sh, core/hooks/*, core/skills/**/*.sh
SHELL_FILES=()
while IFS= read -r file; do
  [[ -n "${file}" ]] && SHELL_FILES+=("${file}")
done < <(
  {
    find scripts -maxdepth 1 -type f -name '*.sh'
    find core/hooks -maxdepth 1 -type f
    find core/skills -type f -name '*.sh'
  } | LC_ALL=C sort -u
)

# 1. Shell syntax (bash -n), executable bit, and shebang
echo "==> 1. Shell syntax, permissions & shebangs"
if [[ ${#SHELL_FILES[@]} -eq 0 ]]; then
  fail "No shell scripts found"
else
  shell_ok=1
  for f in "${SHELL_FILES[@]}"; do
    if ! bash -n "${f}"; then
      fail "bash -n failed: ${f}"
      shell_ok=0
    fi
    if [[ ! -x "${f}" ]]; then
      fail "Missing executable bit (+x): ${f}"
      shell_ok=0
    fi
    first_line="$(head -n 1 "${f}" || true)"
    if [[ "${first_line}" != '#!'* ]]; then
      fail "Missing shebang (#!): ${f}"
      shell_ok=0
    fi
  done

  while IFS= read -r bin_file; do
    [[ -z "${bin_file}" ]] && continue
    if [[ ! -x "${bin_file}" ]]; then
      fail "Missing executable bit (+x): ${bin_file}"
      shell_ok=0
    fi
    first_line="$(head -n 1 "${bin_file}" || true)"
    if [[ "${first_line}" != '#!'* ]]; then
      fail "Missing shebang (#!): ${bin_file}"
      shell_ok=0
    fi
  done < <(find bin -maxdepth 1 -type f -name '*.js' | LC_ALL=C sort)

  if [[ "${shell_ok}" == "1" ]]; then
    pass "Shell syntax, +x permissions, and shebangs (${#SHELL_FILES[@]} shell scripts + bin CLI)"
  fi
fi

# 2. JavaScript syntax (node --check)
echo "==> 2. JavaScript syntax (node --check)"
JS_FILES=()
while IFS= read -r file; do
  [[ -n "${file}" ]] && JS_FILES+=("${file}")
done < <(
  {
    find bin -maxdepth 1 -type f -name '*.js'
    if [[ -d tests ]]; then
      find tests -maxdepth 1 -type f -name '*.js'
    fi
  } | LC_ALL=C sort -u
)

if [[ ${#JS_FILES[@]} -eq 0 ]]; then
  fail "No JavaScript files found in bin/"
else
  js_ok=1
  for f in "${JS_FILES[@]}"; do
    if ! node --check "${f}"; then
      fail "node --check failed: ${f}"
      js_ok=0
    fi
  done
  if [[ "${js_ok}" == "1" ]]; then
    pass "JavaScript syntax (${#JS_FILES[@]} files)"
  fi
fi

# 3. Python syntax (python3 ast.parse, zero __pycache__)
echo "==> 3. Python syntax (ast.parse)"
PY_FILES=()
while IFS= read -r file; do
  [[ -n "${file}" ]] && PY_FILES+=("${file}")
done < <(find core -type f -name '*.py' | LC_ALL=C sort)

if [[ ${#PY_FILES[@]} -eq 0 ]]; then
  skip "No Python files found under core/"
else
  if python3 -B - "${PY_FILES[@]}" <<'PY'
import ast
import pathlib
import sys

errors = 0
for arg in sys.argv[1:]:
    path = pathlib.Path(arg)
    try:
        source = path.read_text(encoding="utf-8")
        ast.parse(source, filename=str(path))
    except Exception as exc:
        print(f"Python syntax error in {path}: {exc}", file=sys.stderr)
        errors += 1

sys.exit(1 if errors else 0)
PY
  then
    pass "Python ast.parse (${#PY_FILES[@]} files, no __pycache__ created)"
  else
    fail "Python ast.parse check failed"
  fi
fi

# 4. JSON & schema sanity
echo "==> 4. JSON & schema sanity"
if node - <<'NODE'
const fs = require("node:fs");
const path = require("node:path");

const errors = [];

function readJson(relPath) {
  try {
    const raw = fs.readFileSync(relPath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

const pkg = readJson("package.json");
if (pkg && typeof pkg === "object") {
  if (typeof pkg.bin === "string") {
    if (!fs.existsSync(pkg.bin)) {
      errors.push(`package.json bin target missing: ${pkg.bin}`);
    }
  } else if (pkg.bin && typeof pkg.bin === "object") {
    for (const [name, target] of Object.entries(pkg.bin)) {
      if (typeof target !== "string" || !fs.existsSync(target)) {
        errors.push(`package.json bin.${name} target missing: ${target}`);
      }
    }
  } else {
    errors.push("package.json is missing a valid 'bin' field");
  }
}

const mcpDir = "core/mcp";
const mcpFiles = fs.readdirSync(mcpDir).filter((f) => f.endsWith(".json")).sort();
if (mcpFiles.length === 0) {
  errors.push("No JSON files found in core/mcp/");
}
for (const file of mcpFiles) {
  const relPath = path.join(mcpDir, file);
  const data = readJson(relPath);
  if (data !== null) {
    if (
      typeof data !== "object" ||
      data === null ||
      typeof data.mcpServers !== "object" ||
      data.mcpServers === null ||
      Array.isArray(data.mcpServers)
    ) {
      errors.push(`${relPath} must define a top-level 'mcpServers' object`);
    }
  }
}

readJson("templates/devcontainer.json");

if (errors.length > 0) {
  for (const e of errors) console.error(e);
  process.exit(1);
}
NODE
then
  pass "JSON syntax, MCP schema, and package.json bin targets"
else
  fail "JSON & schema sanity check failed"
fi

# 5. Repo structural & frontmatter integrity
echo "==> 5. Structural, frontmatter, Dockerfile & README guards"
if node - <<'NODE'
const fs = require("node:fs");
const path = require("node:path");

const errors = [];

function checkFrontmatter(relPath) {
  const content = fs.readFileSync(relPath, "utf8");
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    errors.push(`Missing YAML frontmatter in ${relPath}`);
    return;
  }
  const fm = match[1];
  const lines = fm.split(/\r?\n/);

  function hasNonEmptyKey(key) {
    const keyRe = new RegExp(`^${key}:\\s*(.*)$`);
    for (let i = 0; i < lines.length; i += 1) {
      const m = lines[i].match(keyRe);
      if (!m) continue;
      const val = m[1].trim();
      if (val && !/^[>|][-+]?$/.test(val) && val !== '""' && val !== "''") {
        return true;
      }
      // Block scalar (e.g. description: > or |) or multiline value on indented following lines
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextLine = lines[j];
        if (/^\S/.test(nextLine)) break;
        if (nextLine.trim().length > 0) return true;
      }
      return false;
    }
    return false;
  }

  if (!hasNonEmptyKey("name")) {
    errors.push(`Frontmatter missing non-empty 'name' in ${relPath}`);
  }
  if (!hasNonEmptyKey("description")) {
    errors.push(`Frontmatter missing non-empty 'description' in ${relPath}`);
  }
}

// Check core/agents/*.md
const agentsDir = "core/agents";
const agentFiles = fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md")).sort();
if (agentFiles.length === 0) {
  errors.push("No agent markdown files found in core/agents/");
}
for (const f of agentFiles) {
  checkFrontmatter(path.join(agentsDir, f));
}

// Check core/skills/*/*/SKILL.md
const skillsRoot = "core/skills";
const skillFiles = [];
for (const category of fs.readdirSync(skillsRoot).sort()) {
  const catPath = path.join(skillsRoot, category);
  if (!fs.statSync(catPath).isDirectory()) continue;
  for (const entry of fs.readdirSync(catPath).sort()) {
    const skillMd = path.join(catPath, entry, "SKILL.md");
    if (fs.existsSync(skillMd)) {
      skillFiles.push(skillMd);
    }
  }
}
if (skillFiles.length === 0) {
  errors.push("No SKILL.md files found under core/skills/*/*/");
}
for (const f of skillFiles) {
  checkFrontmatter(f);
}

// Check docker/Dockerfile.ai-core guards
const dockerfile = fs.readFileSync("docker/Dockerfile.ai-core", "utf8");
if (!dockerfile.includes('SHELL ["/bin/bash", "-o", "pipefail", "-c"]')) {
  errors.push('docker/Dockerfile.ai-core must set SHELL ["/bin/bash", "-o", "pipefail", "-c"]');
}
const dockerLines = dockerfile.split(/\r?\n/);
for (let i = 0; i < dockerLines.length; i += 1) {
  const line = dockerLines[i];
  if (/^\s*#/.test(line)) continue;
  if (/\|\|\s*true\b/.test(line)) {
    errors.push(`docker/Dockerfile.ai-core:${i + 1} must not suppress errors with '|| true'`);
  }
}

// Check README.md commands/opsx/ path
const readme = fs.readFileSync("README.md", "utf8");
if (!readme.includes("commands/opsx/")) {
  errors.push("README.md must reference 'commands/opsx/' in the repository structure");
}
if (/(^|[^a-zA-Z0-9_/-])opsx\//.test(readme)) {
  errors.push("README.md contains stale 'opsx/' reference without 'commands/' prefix");
}

if (errors.length > 0) {
  for (const e of errors) console.error(e);
  process.exit(1);
}
NODE
then
  pass "Frontmatter (agents & skills), Dockerfile.ai-core guards, and README.md checks"
else
  fail "Structural & frontmatter checks failed"
fi

# 6. External shell linter (shellcheck)
echo "==> 6. ShellCheck (-x -S style)"
if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck -x -S style "${SHELL_FILES[@]}"; then
    pass "shellcheck -x -S style (${#SHELL_FILES[@]} files)"
  else
    fail "shellcheck reported issues"
  fi
elif [[ "${STRICT_SC}" == "1" ]]; then
  fail "shellcheck not installed (required in strict mode)"
else
  skip "shellcheck not installed (enforced in CI)"
fi

# 7. External infra linters (hadolint, docker compose, actionlint)
echo "==> 7. Infrastructure linters (hadolint, docker compose, actionlint)"

if command -v hadolint >/dev/null 2>&1; then
  if hadolint --config .hadolint.yaml docker/Dockerfile.ai-core \
    && hadolint --config .hadolint.yaml docker/Dockerfile.python docker/Dockerfile.node docker/Dockerfile.java; then
    pass "hadolint (Dockerfile.ai-core + companion Dockerfiles)"
  else
    fail "hadolint reported issues"
  fi
else
  skip "hadolint not installed (enforced in CI)"
fi

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  if docker compose -f docker/docker-compose.base.yml config -q; then
    pass "docker compose -f docker/docker-compose.base.yml config -q"
  else
    fail "docker compose config failed"
  fi
else
  skip "docker compose not installed"
fi

WORKFLOW_FILES=()
if [[ -d .github/workflows ]]; then
  while IFS= read -r file; do
    [[ -n "${file}" ]] && WORKFLOW_FILES+=("${file}")
  done < <(find .github/workflows -maxdepth 1 -type f \( -name '*.yml' -o -name '*.yaml' \) | LC_ALL=C sort)
fi

if [[ ${#WORKFLOW_FILES[@]} -gt 0 ]]; then
  if command -v actionlint >/dev/null 2>&1; then
    if actionlint "${WORKFLOW_FILES[@]}"; then
      pass "actionlint (${#WORKFLOW_FILES[@]} workflow files)"
    else
      fail "actionlint reported issues"
    fi
  else
    skip "actionlint not installed"
  fi
fi

echo ""
if [[ "${FAILURES}" -gt 0 ]]; then
  echo "Static checks finished with ${FAILURES} failure(s)." >&2
  exit 1
fi

echo "All static checks passed."
