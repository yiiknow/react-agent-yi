# MCP 会话管理 & 崩溃恢复

---

## Q: MCP Server 是子进程，它怎么管理？崩了怎么办？

Express 主进程和 MCP Server 子进程的关系是"单例 + 健康检查"：

```js
let mcpSessionPromise = null;  // 全局只有一个 session

async function createMcpSession() {
  // 已有 session 且存活 → 直接复用
  if (mcpSessionPromise) {
    const session = await mcpSessionPromise;
    if (session._alive) return session;
    await session.close();  // 死了就清理
    mcpSessionPromise = null;
  }

  // 创建新 session
  mcpSessionPromise = (async () => {
    const client = new McpClient({ name: '...', version: '1.0.0' });
    const transport = new StdioClientTransport({
      command: 'node', args: ['mcp-server.js']
    });
    await client.connect(transport);

    // 监听子进程退出 → 标记死亡
    transport.process?.on('exit', () => {
      session._alive = false;
    });

    return { client, transport, _alive: true, close };
  })();

  return mcpSessionPromise;
}
```

**三个设计点：**

| 设计 | 做了什么 | 为什么 |
|------|---------|--------|
| **单例会话** | 整个 Express 进程共用一个 MCP 连接 | 不每次请求重连（太慢），也不假设永远不死（太脆） |
| **`_alive` 标记** | 子进程退出自动标记 `_alive = false` | 下次请求进来检测到死亡 → 自动 close + 重建，用户无感知 |
| **stderr 管道** | 子进程报错转发到 Express 日志 | 出问题第一时间看到 MCP 端的日志 |

## Q: MCP 子进程崩溃时，用户正在进行的对话会怎样？

当前请求会失败（工具调用进行中），但不会白屏。Express 的错误处理会推送 `event: error` 给前端 → 前端显示错误 banner + "重试"按钮。

用户点重试时，`createMcpSession` 检测到 `_alive = false` → 自动 close 旧连接 → 创建新 session → 恢复对话。之前上传的知识库因为做了 JSON 持久化（`knowledge-state.json`），新 MCP Server 启动后自动恢复数据，不会丢。
