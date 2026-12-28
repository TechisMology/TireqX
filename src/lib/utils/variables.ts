import type { EnvironmentVar } from '$lib/services/tauri';

export interface VariableTrigger {
  start: number;
  end: number;
  query: string;
}

export interface VariableInsertResult {
  nextValue: string;
  nextCursor: number;
}

export interface ScopedEnvironmentVar extends EnvironmentVar {
  scope: 'global' | 'environment';
}

/**
 * Merges workspace global variables and active environment variables so environment entries override globals of the same key.
 * @param {EnvironmentVar[]} globalVars - Enabled/disabled workspace global variables.
 * @param {EnvironmentVar[]} envVars - Enabled/disabled variables from the active environment.
 * @returns {ScopedEnvironmentVar[]} Deduplicated list of enabled variables with their effective scope.
 */
export function mergeScopedVariables(
  globalVars: EnvironmentVar[],
  envVars: EnvironmentVar[]
): ScopedEnvironmentVar[] {
  const byKey = new Map<string, ScopedEnvironmentVar>();

  for (const item of globalVars) {
    const trimmed = item.key.trim();
    if (!item.enabled || !trimmed) continue;
    byKey.set(trimmed, { ...item, scope: 'global' });
  }

  for (const item of envVars) {
    const trimmed = item.key.trim();
    if (!item.enabled || !trimmed) continue;
    byKey.set(trimmed, { ...item, scope: 'environment' });
  }

  return [...byKey.values()];
}

/**
 * Detects an active `{{variable` trigger ending at the current text cursor position.
 * @param {string} text - Full input or textarea string value.
 * @param {number} cursorPos - Current caret offset within `text`.
 * @returns {VariableTrigger | null} Active trigger span and filter query, or `null` if none.
 */
export function extractVariableTrigger(
  text: string,
  cursorPos: number
): VariableTrigger | null {
  if (cursorPos < 2) return null;

  const beforeCursor = text.slice(0, cursorPos);
  const openIdx = beforeCursor.lastIndexOf('{{');
  if (openIdx < 0) return null;

  const inside = beforeCursor.slice(openIdx + 2);
  if (inside.includes('}}') || inside.includes('\n') || inside.includes('\r')) {
    return null;
  }

  if (!/^\s*[\w.-]*$/.test(inside)) {
    return null;
  }

  return {
    start: openIdx,
    end: cursorPos,
    query: inside.trim()
  };
}

/**
 * Filters enabled environment variables by query string, prioritizing prefix matches.
 * @param {T[]} variables - Variables defined in the active environment and/or global scope.
 * @param {string} query - Partial variable name typed after `{{`.
 * @returns {T[]} Ordered list of matching enabled variables.
 */
export function filterEnvironmentVariables<T extends EnvironmentVar>(
  variables: T[],
  query: string
): T[] {
  const enabledVars = variables.filter((v) => v.enabled && v.key.trim() !== '');
  const q = query.trim().toLowerCase();
  if (!q) return enabledVars;

  return enabledVars
    .filter((v) => v.key.trim().toLowerCase().includes(q))
    .sort((a, b) => {
      const aPrefix = a.key.trim().toLowerCase().startsWith(q) ? 0 : 1;
      const bPrefix = b.key.trim().toLowerCase().startsWith(q) ? 0 : 1;
      return aPrefix - bPrefix;
    });
}

/**
 * Replaces an active `{{...` trigger span with a complete `{{key}}` placeholder.
 * @param {string} text - Original input or textarea value.
 * @param {VariableTrigger} trigger - Active trigger range from `extractVariableTrigger`.
 * @param {string} key - Selected environment variable name.
 * @returns {VariableInsertResult} Updated string and new cursor position right after `}}`.
 */
export function insertVariableSuggestion(
  text: string,
  trigger: VariableTrigger,
  key: string
): VariableInsertResult {
  const prefix = text.slice(0, trigger.start);
  let suffix = text.slice(trigger.end);

  if (suffix.startsWith('}}')) {
    suffix = suffix.slice(2);
  } else if (suffix.startsWith('}')) {
    suffix = suffix.slice(1);
  }

  const token = `{{${key.trim()}}}`;
  return {
    nextValue: `${prefix}${token}${suffix}`,
    nextCursor: prefix.length + token.length
  };
}
