import { describe, expect, test } from 'bun:test';
import { flattenJsonLines } from '$lib/utils/json';
import {
  collectEnclosingCollapsedPaths,
  findLineMatches,
  formatJsonLineText,
  splitLineSegments
} from '$lib/utils/responseSearch';

describe('response viewer search utilities', () => {
  test('findLineMatches locates literal matches case-insensitively and case-sensitively', () => {
    const lines = ['"Status": "OK"', '"status": "ok"', 'value = [a.*$](1)'];

    const insensitive = findLineMatches(lines, 'status', false);
    expect(insensitive.matches).toHaveLength(2);
    expect(insensitive.matches[0]).toEqual({
      lineIndex: 0,
      start: 1,
      end: 7,
      matchIndex: 0
    });
    expect(insensitive.matches[1]).toEqual({
      lineIndex: 1,
      start: 1,
      end: 7,
      matchIndex: 1
    });
    expect(insensitive.truncated).toBe(false);

    const sensitive = findLineMatches(lines, 'Status', true);
    expect(sensitive.matches).toHaveLength(1);
    expect(sensitive.matches[0].lineIndex).toBe(0);

    // Regex metacharacters must be matched literally without throwing
    const special = findLineMatches(lines, '[a.*$]', false);
    expect(special.matches).toHaveLength(1);
    expect(special.matches[0].lineIndex).toBe(2);
  });

  test('findLineMatches handles empty queries and enforces maxMatches truncation cap', () => {
    expect(findLineMatches(['hello'], '').matches).toEqual([]);

    const repeated = Array.from({ length: 10 }, () => 'aaa aaa');
    const capped = findLineMatches(repeated, 'a', false, 5);
    expect(capped.matches).toHaveLength(5);
    expect(capped.truncated).toBe(true);
  });

  test('splitLineSegments splits plain, inactive, and active match tokens across line offsets', () => {
    const line = '"token": "abc-token-xyz",';
    const result = findLineMatches([line], 'token', false);
    const lineMatches = result.byLine.get(0);

    // Key slice starts at offset 0: `"token"`
    const keySegments = splitLineSegments('"token"', lineMatches, 1, 0);
    expect(keySegments).toEqual([
      { text: '"', isMatch: false, isActive: false },
      { text: 'token', isMatch: true, isActive: false, matchIndex: 0 },
      { text: '"', isMatch: false, isActive: false }
    ]);

    // Value slice starts at offset 9: `"abc-token-xyz"`
    const valSegments = splitLineSegments('"abc-token-xyz"', lineMatches, 1, 9);
    expect(valSegments).toEqual([
      { text: '"abc-', isMatch: false, isActive: false },
      { text: 'token', isMatch: true, isActive: true, matchIndex: 1 },
      { text: '-xyz"', isMatch: false, isActive: false }
    ]);
  });

  test('formatJsonLineText and collectEnclosingCollapsedPaths locate matches inside folded JSON', () => {
    const json = {
      user: {
        profile: {
          email: 'dev@tireqx.local'
        }
      },
      tags: []
    };

    const lines = flattenJsonLines(json);
    const searchable = lines.map(formatJsonLineText);
    const result = findLineMatches(searchable, 'tireqx', false);
    expect(result.matches).toHaveLength(1);

    const emailLineIdx = result.matches[0].lineIndex;
    expect(searchable[emailLineIdx]).toBe('"email": "dev@tireqx.local"');

    const collapsed = new Set(['$', '$["user"]', '$["user"]["profile"]']);
    const toExpand = collectEnclosingCollapsedPaths(lines, emailLineIdx, collapsed);
    expect(toExpand).toEqual(['$', '$["user"]', '$["user"]["profile"]']);
  });
});
