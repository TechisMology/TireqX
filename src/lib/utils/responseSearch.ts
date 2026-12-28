import type { JsonLine } from '$lib/utils/json';

export interface SearchMatch {
  lineIndex: number;
  start: number;
  end: number;
  matchIndex: number;
}

export interface SearchResult {
  matches: SearchMatch[];
  byLine: Map<number, SearchMatch[]>;
  truncated: boolean;
}

export interface TextSegment {
  text: string;
  isMatch: boolean;
  isActive: boolean;
  matchIndex?: number;
}

export const DEFAULT_MAX_SEARCH_MATCHES = 5000;

/**
 * Reconstructs the searchable text of a flattened `JsonLine` (without leading indentation).
 * @param {JsonLine} line - Flattened JSON line metadata.
 * @returns {string} Exact unindented display string for the line.
 */
export function formatJsonLineText(line: JsonLine): string {
  const keyPrefix = line.keyName !== undefined ? `${JSON.stringify(line.keyName)}: ` : '';
  const comma = line.hasComma ? ',' : '';

  if (line.kind === 'open') {
    return `${keyPrefix}${line.openBracket ?? ''}`;
  }
  if (line.kind === 'empty') {
    return `${keyPrefix}${line.openBracket ?? ''}${line.closeBracket ?? ''}${comma}`;
  }
  if (line.kind === 'close') {
    return `${line.closeBracket ?? ''}${comma}`;
  }
  return `${keyPrefix}${line.primitiveText ?? ''}${comma}`;
}

/**
 * Finds all non-overlapping literal occurrences of `query` across an array of text lines.
 * @param {string[]} lines - Ordered lines to search.
 * @param {string} query - Literal keyword string to match.
 * @param {boolean} [caseSensitive=false] - Whether matching should be case-sensitive.
 * @param {number} [maxMatches=DEFAULT_MAX_SEARCH_MATCHES] - Safety cap to keep huge responses responsive.
 * @returns {SearchResult} Match list, per-line lookup map, and truncation indicator.
 */
export function findLineMatches(
  lines: string[],
  query: string,
  caseSensitive = false,
  maxMatches = DEFAULT_MAX_SEARCH_MATCHES
): SearchResult {
  const byLine = new Map<number, SearchMatch[]>();
  if (!query) {
    return { matches: [], byLine, truncated: false };
  }

  const needle = caseSensitive ? query : query.toLowerCase();
  const needleLen = needle.length;
  const matches: SearchMatch[] = [];
  let truncated = false;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const rawLine = lines[lineIndex];
    if (!rawLine || rawLine.length < needleLen) continue;

    const haystack = caseSensitive ? rawLine : rawLine.toLowerCase();
    let searchFrom = 0;

    while (searchFrom <= haystack.length - needleLen) {
      const found = haystack.indexOf(needle, searchFrom);
      if (found < 0) break;

      if (matches.length >= maxMatches) {
        truncated = true;
        return { matches, byLine, truncated };
      }

      const match: SearchMatch = {
        lineIndex,
        start: found,
        end: found + needleLen,
        matchIndex: matches.length
      };
      matches.push(match);

      const list = byLine.get(lineIndex);
      if (list) {
        list.push(match);
      } else {
        byLine.set(lineIndex, [match]);
      }

      searchFrom = found + needleLen;
    }
  }

  return { matches, byLine, truncated };
}

/**
 * Splits a text token (at `rangeStart` within its parent line) into plain and highlighted segments.
 * @param {string} text - Token text to segment.
 * @param {SearchMatch[] | undefined} lineMatches - Matches belonging to the parent line.
 * @param {number} activeMatchIndex - Global index of the currently focused search match.
 * @param {number} [rangeStart=0] - Character start offset of `text` within its parent line.
 * @returns {TextSegment[]} Ordered segments ready for safe Svelte rendering without `innerHTML`.
 */
export function splitLineSegments(
  text: string,
  lineMatches: SearchMatch[] | undefined,
  activeMatchIndex: number,
  rangeStart = 0
): TextSegment[] {
  if (!text) return [];
  if (!lineMatches || lineMatches.length === 0) {
    return [{ text, isMatch: false, isActive: false }];
  }

  const rangeEnd = rangeStart + text.length;
  const segments: TextSegment[] = [];
  let cursor = rangeStart;

  for (const match of lineMatches) {
    if (match.end <= cursor) continue;
    if (match.start >= rangeEnd) break;

    const overlapStart = Math.max(match.start, cursor);
    const overlapEnd = Math.min(match.end, rangeEnd);

    if (overlapStart > cursor) {
      segments.push({
        text: text.slice(cursor - rangeStart, overlapStart - rangeStart),
        isMatch: false,
        isActive: false
      });
    }

    if (overlapEnd > overlapStart) {
      segments.push({
        text: text.slice(overlapStart - rangeStart, overlapEnd - rangeStart),
        isMatch: true,
        isActive: match.matchIndex === activeMatchIndex,
        matchIndex: match.matchIndex
      });
      cursor = overlapEnd;
    }
  }

  if (cursor < rangeEnd) {
    segments.push({
      text: text.slice(cursor - rangeStart),
      isMatch: false,
      isActive: false
    });
  }

  return segments;
}

/**
 * Returns collapsed ancestor JSON container paths that currently hide `targetLineIndex`.
 * @param {JsonLine[]} lines - Complete flattened JSON line array.
 * @param {number} targetLineIndex - Zero-based line index of the active search match.
 * @param {Set<string>} collapsedPaths - Set of currently collapsed JSON paths.
 * @returns {string[]} Collapsed paths that must be expanded to reveal `targetLineIndex`.
 */
export function collectEnclosingCollapsedPaths(
  lines: JsonLine[],
  targetLineIndex: number,
  collapsedPaths: Set<string>
): string[] {
  if (collapsedPaths.size === 0 || targetLineIndex < 0 || targetLineIndex >= lines.length) {
    return [];
  }

  const pathsToExpand: string[] = [];
  for (let i = 0; i < targetLineIndex; i++) {
    const line = lines[i];
    if (
      line.kind === 'open' &&
      line.closeIndex !== undefined &&
      line.closeIndex >= targetLineIndex &&
      collapsedPaths.has(line.path)
    ) {
      pathsToExpand.push(line.path);
    }
  }
  return pathsToExpand;
}
