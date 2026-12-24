#!/usr/bin/env bash
# Generates SHA-256 checksums for built TireqX release artifacts.
# Usage:
#   ./scripts/checksums.sh [search_dir] [output_file]
# Defaults:
#   - Scans src-tauri/target/release/bundle and packaging/arch when search_dir is omitted
#   - Writes SHA256SUMS.txt in the repository root (or <output_file>)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

SEARCH_DIR="${1:-}"
OUTPUT_FILE="${2:-${REPO_ROOT}/SHA256SUMS.txt}"

# Resolves the SHA-256 command available on Linux or macOS.
resolve_sha_cmd() {
  if command -v sha256sum >/dev/null 2>&1; then
    echo "sha256sum"
  elif command -v shasum >/dev/null 2>&1; then
    echo "shasum -a 256"
  else
    echo "ERROR: neither sha256sum nor shasum is installed." >&2
    exit 1
  fi
}

SHA_CMD="$(resolve_sha_cmd)"

declare -a SEARCH_PATHS=()
if [[ -n "${SEARCH_DIR}" ]]; then
  SEARCH_PATHS+=("${SEARCH_DIR}")
else
  [[ -d "${REPO_ROOT}/src-tauri/target" ]] && SEARCH_PATHS+=("${REPO_ROOT}/src-tauri/target")
  [[ -d "${REPO_ROOT}/packaging/arch" ]] && SEARCH_PATHS+=("${REPO_ROOT}/packaging/arch")
fi

if [[ ${#SEARCH_PATHS[@]} -eq 0 ]]; then
  echo "No build output directories found. Run 'bun run tauri build' or 'bun run build:arch' first." >&2
  exit 1
fi

if [[ -n "${SEARCH_DIR}" ]]; then
  CLEAN_DIR="${SEARCH_DIR%/}"
  mapfile -t ARTIFACTS < <(
    find "${CLEAN_DIR}" -type f ! -name "*-debug-*.pkg.tar.*" \( \
      -name "*.deb" -o \
      -name "*.rpm" -o \
      -name "*.AppImage" -o \
      -name "*.pkg.tar.zst" -o \
      -name "*.pkg.tar.xz" -o \
      -name "*.dmg" -o \
      -name "*.exe" -o \
      -name "*.msi" \
    \) | sort
  )
else
  mapfile -t ARTIFACTS < <(
    find "${SEARCH_PATHS[@]}" -type f ! -name "*-debug-*.pkg.tar.*" \( \
      -path "*/release/bundle/*" -o -path "*/packaging/arch/*" \
    \) \( \
      -name "*.deb" -o \
      -name "*.rpm" -o \
      -name "*.AppImage" -o \
      -name "*.pkg.tar.zst" -o \
      -name "*.pkg.tar.xz" -o \
      -name "*.dmg" -o \
      -name "*.exe" -o \
      -name "*.msi" \
    \) | sort
  )
fi

if [[ ${#ARTIFACTS[@]} -eq 0 ]]; then
  echo "No release artifacts (.deb, .rpm, .AppImage, .pkg.tar.zst, .dmg, .exe, .msi) found." >&2
  exit 1
fi

mkdir -p "$(dirname "${OUTPUT_FILE}")"
: > "${OUTPUT_FILE}"

for file in "${ARTIFACTS[@]}"; do
  hash_val="$($SHA_CMD "${file}" | awk '{print $1}')"
  base_name="$(basename "${file}")"
  printf '%s  %s\n' "${hash_val}" "${base_name}" >> "${OUTPUT_FILE}"
done

# Sort deterministically by filename
sort -k2 "${OUTPUT_FILE}" -o "${OUTPUT_FILE}"

echo "Generated ${OUTPUT_FILE} (${#ARTIFACTS[@]} artifact(s)):"
cat "${OUTPUT_FILE}"
