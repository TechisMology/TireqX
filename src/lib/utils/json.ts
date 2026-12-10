export type JsonValueType = 'string' | 'number' | 'boolean' | 'null';

export interface JsonLine {
  lineNumber: number;
  depth: number;
  kind: 'open' | 'close' | 'primitive' | 'empty';
  path: string;
  keyName?: string;
  openBracket?: '{' | '[';
  closeBracket?: '}' | ']';
  summary?: string;
  closeIndex?: number;
  valueType?: JsonValueType;
  primitiveText?: string;
  hasComma: boolean;
}

export type ParsedJsonResult =
  | { ok: true; value: unknown; formatted: string }
  | { ok: false };

/**
 * Attempts to parse a raw response string as JSON and formats it with 2-space indentation.
 * @param {string} raw - Raw text body returned by the HTTP response.
 * @returns {ParsedJsonResult} Parsed JSON result containing the value and formatted string, or `{ ok: false }`.
 */
export function parseJsonSafe(raw: string): ParsedJsonResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false };

  try {
    const value = JSON.parse(trimmed);
    return {
      ok: true,
      value,
      formatted: JSON.stringify(value, null, 2)
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Formats an item or key count into a concise summary label for collapsed JSON blocks.
 * @param {number} count - Number of object keys or array elements.
 * @param {boolean} isArray - Whether the container is a JSON array.
 * @returns {string} Summary text such as `3 keys` or `5 items`.
 */
function formatContainerSummary(count: number, isArray: boolean): string {
  if (isArray) {
    return `${count} ${count === 1 ? 'item' : 'items'}`;
  }
  return `${count} ${count === 1 ? 'key' : 'keys'}`;
}

/**
 * Converts a parsed JSON value into a flat list of numbered lines suitable for folding and syntax highlighting.
 * @param {unknown} rootValue - Parsed JSON value returned by `JSON.parse`.
 * @returns {JsonLine[]} Ordered array of flattened JSON lines with matching open/close indices.
 */
export function flattenJsonLines(rootValue: unknown): JsonLine[] {
  const lines: JsonLine[] = [];

  /**
   * Recursively appends flattened lines for a JSON node at the given depth and path.
   * @param {unknown} val - Current JSON value.
   * @param {number} depth - Indentation depth level.
   * @param {string} path - Unique path identifier for collapse tracking.
   * @param {string | undefined} keyName - Property name if inside a JSON object.
   * @param {boolean} hasComma - Whether a trailing comma follows this entry.
   * @returns {void}
   */
  function visit(
    val: unknown,
    depth: number,
    path: string,
    keyName: string | undefined,
    hasComma: boolean
  ): void {
    if (Array.isArray(val)) {
      if (val.length === 0) {
        lines.push({
          lineNumber: lines.length + 1,
          depth,
          kind: 'empty',
          path,
          keyName,
          openBracket: '[',
          closeBracket: ']',
          hasComma
        });
        return;
      }

      const openIdx = lines.length;
      lines.push({
        lineNumber: openIdx + 1,
        depth,
        kind: 'open',
        path,
        keyName,
        openBracket: '[',
        closeBracket: ']',
        summary: formatContainerSummary(val.length, true),
        hasComma
      });

      val.forEach((item, idx) => {
        visit(item, depth + 1, `${path}[${idx}]`, undefined, idx < val.length - 1);
      });

      const closeIdx = lines.length;
      lines.push({
        lineNumber: closeIdx + 1,
        depth,
        kind: 'close',
        path,
        closeBracket: ']',
        hasComma
      });
      lines[openIdx].closeIndex = closeIdx;
      return;
    }

    if (val !== null && typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      if (entries.length === 0) {
        lines.push({
          lineNumber: lines.length + 1,
          depth,
          kind: 'empty',
          path,
          keyName,
          openBracket: '{',
          closeBracket: '}',
          hasComma
        });
        return;
      }

      const openIdx = lines.length;
      lines.push({
        lineNumber: openIdx + 1,
        depth,
        kind: 'open',
        path,
        keyName,
        openBracket: '{',
        closeBracket: '}',
        summary: formatContainerSummary(entries.length, false),
        hasComma
      });

      entries.forEach(([k, v], idx) => {
        visit(v, depth + 1, `${path}[${JSON.stringify(k)}]`, k, idx < entries.length - 1);
      });

      const closeIdx = lines.length;
      lines.push({
        lineNumber: closeIdx + 1,
        depth,
        kind: 'close',
        path,
        closeBracket: '}',
        hasComma
      });
      lines[openIdx].closeIndex = closeIdx;
      return;
    }

    let valueType: JsonValueType = 'null';
    if (typeof val === 'string') valueType = 'string';
    else if (typeof val === 'number') valueType = 'number';
    else if (typeof val === 'boolean') valueType = 'boolean';

    lines.push({
      lineNumber: lines.length + 1,
      depth,
      kind: 'primitive',
      path,
      keyName,
      valueType,
      primitiveText: JSON.stringify(val),
      hasComma
    });
  }

  visit(rootValue, 0, '$', undefined, false);
  return lines;
}
