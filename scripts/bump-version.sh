#!/usr/bin/env bash
# Synchronizes or validates TireqX version across package.json, Cargo.toml, tauri.conf.json, and PKGBUILD.
# Usage:
#   ./scripts/bump-version.sh <version>             # Bump all manifests (e.g. 0.2.0 or v0.2.0)
#   ./scripts/bump-version.sh --check [vX.Y.Z]      # Verify all manifests match (and optional git tag)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

PKG_JSON="${REPO_ROOT}/package.json"
TAURI_CONF="${REPO_ROOT}/src-tauri/tauri.conf.json"
CARGO_TOML="${REPO_ROOT}/src-tauri/Cargo.toml"
PKGBUILD="${REPO_ROOT}/packaging/arch/PKGBUILD"

# Reads the current version from each manifest file using Python for safe JSON/TOML parsing.
read_versions() {
  python3 - "${PKG_JSON}" "${TAURI_CONF}" "${CARGO_TOML}" "${PKGBUILD}" <<'PY'
import json, re, sys

pkg_path, tauri_path, cargo_path, pkgbuild_path = sys.argv[1:5]

pkg_ver = json.load(open(pkg_path, encoding="utf-8"))["version"]
tauri_ver = json.load(open(tauri_path, encoding="utf-8"))["version"]

cargo_text = open(cargo_path, encoding="utf-8").read()
m_cargo = re.search(r'(?ms)^\[package\].*?^version\s*=\s*"([^"]+)"', cargo_text)
cargo_ver = m_cargo.group(1) if m_cargo else ""

pkgbuild_text = open(pkgbuild_path, encoding="utf-8").read()
m_arch = re.search(r'(?m)^pkgver=([^\s#]+)', pkgbuild_text)
arch_ver = m_arch.group(1) if m_arch else ""

print(f"{pkg_ver} {tauri_ver} {cargo_ver} {arch_ver}")
PY
}

if [[ $# -lt 1 ]]; then
  echo "Usage:" >&2
  echo "  $0 <new-version>          (e.g. 0.2.0 or v0.2.0)" >&2
  echo "  $0 --check [expected-tag] (verify all manifests match)" >&2
  exit 1
fi

if [[ "$1" == "--check" ]]; then
  read -r PKG_VER TAURI_VER CARGO_VER ARCH_VER <<< "$(read_versions)"
  echo "package.json            : ${PKG_VER}"
  echo "src-tauri/tauri.conf.json: ${TAURI_VER}"
  echo "src-tauri/Cargo.toml    : ${CARGO_VER}"
  echo "packaging/arch/PKGBUILD : ${ARCH_VER}"

  EXPECTED_ARCH_VER="${PKG_VER//-/_}"
  if [[ "${PKG_VER}" != "${TAURI_VER}" || "${PKG_VER}" != "${CARGO_VER}" || "${EXPECTED_ARCH_VER}" != "${ARCH_VER}" ]]; then
    echo "ERROR: Version mismatch detected across manifests! Run 'bun run version:bump <version>'." >&2
    exit 1
  fi

  if [[ -n "${2:-}" ]]; then
    EXPECTED="${2#v}"
    if [[ "${PKG_VER}" != "${EXPECTED}" ]]; then
      echo "ERROR: Manifest version (${PKG_VER}) does not match expected tag version (${EXPECTED})." >&2
      exit 1
    fi
  fi

  echo "OK: All manifests are synchronized at version ${PKG_VER}."
  exit 0
fi

NEW_VER="${1#v}"
if [[ ! "${NEW_VER}" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.-]+)?$ ]]; then
  echo "ERROR: Invalid SemVer '${1}'. Expected format like 0.2.0 or 1.0.0-beta.1." >&2
  exit 1
fi

# Note: Arch PKGBUILD pkgver cannot contain hyphens; convert '-' to '_' if prerelease
ARCH_PKGVER="${NEW_VER//-/_}"

python3 - "${NEW_VER}" "${ARCH_PKGVER}" "${PKG_JSON}" "${TAURI_CONF}" "${CARGO_TOML}" "${PKGBUILD}" <<'PY'
import re, sys

new_ver, arch_ver, pkg_path, tauri_path, cargo_path, pkgbuild_path = sys.argv[1:7]

def replace_once(path: str, pattern: str, replacement: str, flags: int = 0) -> None:
    content = open(path, encoding="utf-8").read()
    updated, count = re.subn(pattern, replacement, content, count=1, flags=flags)
    if count != 1:
        raise SystemExit(f"ERROR: Could not locate version field in {path}")
    open(path, "w", encoding="utf-8").write(updated)

replace_once(pkg_path, r'("version"\s*:\s*")[^"]+(")', rf'\g<1>{new_ver}\2')
replace_once(tauri_path, r'("version"\s*:\s*")[^"]+(")', rf'\g<1>{new_ver}\2')
replace_once(
    cargo_path,
    r'(^\[package\][\s\S]*?^version\s*=\s*")[^"]+(")',
    rf'\g<1>{new_ver}\2',
    flags=re.MULTILINE,
)
replace_once(pkgbuild_path, r'^pkgver=[^\s#]+', f'pkgver={arch_ver}', flags=re.MULTILINE)
replace_once(pkgbuild_path, r'^pkgrel=[^\s#]+', 'pkgrel=1', flags=re.MULTILINE)
PY

echo "Updated version to ${NEW_VER}:"
bash "$0" --check
