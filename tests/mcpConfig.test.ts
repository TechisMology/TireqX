import { describe, expect, test } from 'bun:test';
import { buildMcpClientConfigJson, parseBridgePortInput } from '$lib/utils/mcpConfig';

describe('MCP client config & port helpers', () => {
  test('parseBridgePortInput validates integer TCP ports cleanly', () => {
    expect(parseBridgePortInput('9878')).toBe(9878);
    expect(parseBridgePortInput(' 65535 ')).toBe(65535);
    expect(parseBridgePortInput('0')).toBeNull();
    expect(parseBridgePortInput('70000')).toBeNull();
    expect(parseBridgePortInput('abc')).toBeNull();
    expect(parseBridgePortInput('98.5')).toBeNull();
  });

  test('buildMcpClientConfigJson generates valid JSON for bridge/direct and read-only modes', () => {
    const bridgeFull = JSON.parse(
      buildMcpClientConfigJson({
        executablePath: '/usr/bin/tireqx',
        mode: 'bridge',
        port: 9878,
        allowWrite: true
      })
    );
    expect(bridgeFull).toEqual({
      mcpServers: {
        tireqx: {
          command: '/usr/bin/tireqx',
          args: ['mcp', '--bridge', '9878']
        }
      }
    });

    const directReadOnly = JSON.parse(
      buildMcpClientConfigJson({
        executablePath: '  ',
        mode: 'direct',
        port: 9878,
        allowWrite: false
      })
    );
    expect(directReadOnly).toEqual({
      mcpServers: {
        tireqx: {
          command: 'tireqx',
          args: ['mcp', '--no-write']
        }
      }
    });
  });
});
