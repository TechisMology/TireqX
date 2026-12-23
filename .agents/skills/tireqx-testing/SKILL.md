---
name: tireqx-testing
description: >-
  Enforces TireqX testing conventions, dedicated test folder structure,
  function-level unit/integration test coverage, JSDoc/Rustdoc standards,
  and verification commands. Use this skill whenever adding, modifying, or
  reviewing TypeScript utilities, Rust backend functions, or test suites in TireqX.
---

# TireqX Contributor Testing Standard

Follow this workflow whenever adding or changing functions in TireqX so all contributor code stays consistent, well-tested, and cleanly separated from production bundles.

## 1. Dedicated Test Directories (Never Inline Tests)

Keep production source directories clean by placing all automated tests in dedicated test folders:

- **Rust Backend (`src-tauri/tests/<domain>_tests.rs`):**
  - Place all Rust tests in `src-tauri/tests/` (e.g., `db_tests.rs`, `crypto_tests.rs`, `http_tests.rs`).
  - Do **not** add inline `#[cfg(test)] mod tests` blocks inside `src-tauri/src/*.rs`.
  - Expose pure Rust helper functions (`pub fn`) on their module (`pub mod commands`, `pub mod db`, `pub mod crypto`, `pub mod models`) so `src-tauri/tests/` can test them directly.
- **Frontend Utilities (`tests/<module>.test.ts`):**
  - Place all TypeScript utility tests in `tests/` at the repository root using Bun's built-in `bun:test` (`import { describe, expect, test } from 'bun:test'`).
  - Do **not** place `*.test.ts` files inside `src/`.
- **Svelte Components (`tests/components/<ComponentName>.test.ts`):**
  - Place Svelte component tests in `tests/components/` using `render(Component, { props })` from `svelte/server` (automatically compiled via `bunfig.toml` + `tests/setup/svelte-plugin.ts`).
  - Follow `tests/components/MethodBadge.test.ts` as the reference example.

## 2. Function-Level Testing Requirements

Whenever you create or modify a function with non-trivial logic (parsing, validation, sanitization, encryption, DB migration, URL/param sync, variable resolution, scripting, cURL generation, import/export):

1. **Test every core function directly** with focused test cases:
   - **Happy path:** standard expected inputs and outputs.
   - **Edge cases:** empty strings, disabled rows, case-insensitive keys, special characters, nested data.
   - **Error & security paths:** invalid URLs/JSON/syntax, tampered ciphertext, secret redaction (`[REDACTED]`), legacy plaintext migration.
2. **Isolate filesystem & SQLite tests:**
   - Rust DB/crypto tests MUST use a unique temporary directory:
     `env::temp_dir().join(format!("tireqx-<topic>-{}", next_id("t")))`
   - Always drop `Connection` and remove the temp directory (`let _ = fs::remove_dir_all(&dir);`) at the end of the test.
   - Never touch the user's real `tireqx.db`, and never reintroduce dummy seed data into `init_db()`.
3. **Document every function:**
   - TypeScript/Svelte functions MUST have JSDoc (`/** ... @param {...} ... @returns {...} */`).
   - Rust functions (including `#[test]` functions) MUST have `///` doc comments.

## 3. Verification Workflow

Run the full check and test suite before opening a PR or tagging a release:

```bash
# 1. Verify version consistency across package.json, Cargo.toml, tauri.conf.json, PKGBUILD
bun run version:check

# 2. Type-check SvelteKit & TypeScript
bun run check

# 3. Run all frontend (bun:test) and Rust (cargo test) suites
bun run test
```

Individual suites can also be run while iterating:
- Frontend only: `bun run test:fe`
- Rust backend only: `bun run test:rs`

## 4. Checklist Before Finishing a Task

- [ ] New/modified pure functions have function-level tests in `tests/` or `src-tauri/tests/`.
- [ ] No inline `#[cfg(test)]` blocks added to `src-tauri/src/` and no `*.test.ts` files inside `src/`.
- [ ] All new/modified functions have JSDoc (TS/Svelte) or `///` doc comments (Rust).
- [ ] `bun run check`, `bun run test`, and `bun run version:check` all pass with 0 errors and 0 warnings.
