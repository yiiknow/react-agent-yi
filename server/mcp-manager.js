import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createSession(name, command, args, extraEnv = {}) {
  return (async () => {
    const client = new McpClient({ name: `${name}-client`, version: '1.0.0' });
    const transport = new StdioClientTransport({
      command,
      args,
      env: { ...process.env, ...extraEnv, NODE_ENV: process.env.NODE_ENV || 'development' },
      stderr: 'pipe'
    });

    if (transport.stderr) {
      transport.stderr.on('data', (chunk) => {
        const message = chunk.toString().trim();
        if (message) console.error(`[mcp-${name}] ${message}`);
      });
    }

    await client.connect(transport);

    const session = {
      name,
      client,
      transport,
      _alive: true,
      async close() {
        session._alive = false;
        await client.close().catch(() => {});
        await transport.close().catch(() => {});
      }
    };

    transport.process?.on('exit', () => {
      session._alive = false;
      console.error(`[mcp-${name}] 子进程已退出，下次请求将自动重连`);
    });

    return session;
  })();
}

function buildServerConfigs() {
  const configs = [
    {
      name: 'knowledge',
      command: process.execPath,
      args: [path.resolve(__dirname, './mcp-server.js')]
    }
  ];

  // GitHub MCP 可选，有 token 才注册
  if (process.env.GITHUB_TOKEN) {
    configs.push({
      name: 'github',
      command: process.execPath,
      args: [path.resolve(__dirname, '../node_modules/@modelcontextprotocol/server-github/dist/index.js')],
      env: { GITHUB_PERSONAL_ACCESS_TOKEN: process.env.GITHUB_TOKEN }
    });
  } else {
    console.error('[mcp-manager] 未配置 GITHUB_TOKEN，跳过 GitHub MCP');
  }

  return configs;
}

export class McpManager {
  constructor() {
    this.sessionPromises = new Map();
    this.toolServerMap = new Map();
    this.configs = buildServerConfigs();
  }

  async _getOrCreate(name) {
    let promise = this.sessionPromises.get(name);
    if (promise) {
      try {
        const session = await promise;
        if (session._alive) return session;
        await session.close().catch(() => {});
      } catch {
        // session creation failed, will recreate
      }
      this.sessionPromises.delete(name);
    }

    const config = this.configs.find((c) => c.name === name);
    if (!config) throw new Error(`未知的 MCP Server: ${name}`);

    promise = createSession(config.name, config.command, config.args, config.env || {}).catch(
      (error) => {
        this.sessionPromises.delete(name);
        throw error;
      }
    );

    this.sessionPromises.set(name, promise);
    return promise;
  }

  async listAllTools() {
    const allTools = [];
    this.toolServerMap.clear();

    for (const config of this.configs) {
      try {
        const session = await this._getOrCreate(config.name);
        const result = await session.client.listTools();
        for (const tool of result.tools || []) {
          allTools.push(tool);
          this.toolServerMap.set(tool.name, config.name);
        }
      } catch (error) {
        console.error(`[mcp-manager] ${config.name} 工具列表获取失败: ${error.message}`);
      }
    }

    return { tools: allTools };
  }

  async callTool(toolName, args) {
    const serverName = this.toolServerMap.get(toolName);
    if (!serverName) {
      throw new Error(`工具 ${toolName} 未注册到任何 MCP Server`);
    }

    const session = await this._getOrCreate(serverName);
    return session.client.callTool({ name: toolName, arguments: args });
  }
}
