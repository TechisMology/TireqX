export type McpConfigMode = 'bridge' | 'direct';

export interface McpClientConfigOptions {
  executablePath: string;
  mode: McpConfigMode;
  port: number;
  allowWrite: boolean;
}

/**
 * Validates and normalizes a localhost TCP port number for the MCP live bridge.
 * @param {unknown} raw - Raw port value from user input.
 * @returns {number | null} Valid port integer in `1..=65535`, or `null` when invalid.
 */
export function parseBridgePortInput(raw: unknown): number | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : String(raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return null;
  return num;
}

/**
 * Builds the `mcpServers` JSON snippet ready to paste into Claude Desktop, Cursor, or other MCP clients.
 * @param {McpClientConfigOptions} options - Binary path, transport mode, bridge port, and write permission.
 * @returns {string} Pretty-printed JSON configuration snippet.
 */
export function buildMcpClientConfigJson(options: McpClientConfigOptions): string {
  const command = options.executablePath.trim() || 'tireqx';
  const args: string[] = ['mcp'];

  if (options.mode === 'bridge') {
    const safePort = parseBridgePortInput(options.port) ?? 9878;
    args.push('--bridge', String(safePort));
  }
  if (!options.allowWrite) {
    args.push('--no-write');
  }

  return JSON.stringify(
    {
      mcpServers: {
        tireqx: {
          command,
          args
        }
      }
    },
    null,
    2
  );
}
