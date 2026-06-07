import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpManager } from './mcp-manager.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter(_req, file, cb) {
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, true);
  }
});

app.use(cors());
app.use(express.json({ limit: '4mb' }));

const config = {
  apiKey: process.env.QWEN_API_KEY,
  baseUrl: (process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, ''),
  model: process.env.QWEN_MODEL || 'qwen-plus',
  port: Number(process.env.SERVER_PORT || 8787)
};

const mcpManager = new McpManager();

function createAppError(code, message, details = '', status = 500) {
  const error = new Error(message);
  error.code = code;
  error.details = details;
  error.status = status;
  return error;
}

function getErrorPayload(error, fallbackMessage) {
  if (error && typeof error === 'object' && 'message' in error) {
    return {
      code: error.code || 'UNKNOWN_ERROR',
      message: error.message || fallbackMessage,
      details: error.details || '',
      status: error.status || 500
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: fallbackMessage,
    details: '',
    status: 500
  };
}

async function qwenFetch(endpoint, body, stream = false) {
  if (!config.apiKey) {
    throw createAppError('MISSING_API_KEY', '缺少 Qwen API Key', '请检查服务端 `.env.local` 中的 `QWEN_API_KEY` 配置。', 500);
  }

  let response;
  try {
    response = await fetch(`${config.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw createAppError(
      'NETWORK_UNREACHABLE',
      '无法连接到 Qwen 服务',
      '当前运行环境访问 DashScope 失败。请检查网络、代理、VPN 或防火墙设置。',
      502
    );
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    if (response.status === 401) {
      throw createAppError('INVALID_API_KEY', 'Qwen API Key 无效或已过期', text || '请检查 `QWEN_API_KEY` 是否正确。', 401);
    }

    if (response.status === 429) {
      throw createAppError('RATE_LIMITED', 'Qwen 请求过于频繁', text || '请稍后重试，或检查账户配额是否充足。', 429);
    }

    throw createAppError('QWEN_HTTP_ERROR', `Qwen 请求失败（${response.status}）`, text || '上游模型服务返回异常响应。', 502);
  }

  if (stream) {
    return response;
  }

  return response.json();
}

function sendSse(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function normalizeStructuredContent(result) {
  if (result && typeof result === 'object' && 'structuredContent' in result && result.structuredContent) {
    return result.structuredContent;
  }
  if (result && typeof result === 'object' && 'toolResult' in result) {
    return result.toolResult;
  }
  return {};
}

function contentToText(result) {
  if (!result || typeof result !== 'object' || !('content' in result) || !Array.isArray(result.content)) {
    return '';
  }

  return result.content
    .filter((item) => item && typeof item === 'object' && item.type === 'text')
    .map((item) => item.text || '')
    .join('\n')
    .trim();
}

function buildToolDefinitions(tools) {
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description || '',
      parameters: tool.inputSchema || {
        type: 'object',
        properties: {}
      }
    }
  }));
}

async function executeToolCallWithMcp(toolCall) {
  const name = toolCall.function?.name || 'unknown';
  const args = toolCall.function?.arguments ? JSON.parse(toolCall.function.arguments) : {};
  const result = await mcpManager.callTool(name, args);

  const structured = normalizeStructuredContent(result);
  const text = contentToText(result);
  const isError = !!(result && typeof result === 'object' && 'isError' in result && result.isError);

  return {
    args,
    isError,
    resultText: text || JSON.stringify(structured, null, 2),
    resultPayload: structured,
    citations: Array.isArray(structured?.citations) ? structured.citations : []
  };
}

function validateCitations(content, gatheredCitations) {
  const validChunkIds = new Set(gatheredCitations.map((c) => c.id));
  const pattern = /\[\[(chunk-[a-zA-Z0-9-]+)\]\]/g;

  let match;
  while ((match = pattern.exec(content)) !== null) {
    if (!validChunkIds.has(match[1])) {
      content = content.replace(match[0], '');
    }
  }

  const citations = gatheredCitations.map((c, i) => ({ ...c, index: i + 1 }));

  return { content, citations };
}

app.get('/api/health', async (_, res) => {
  try {
    const session = await mcpManager._getOrCreate('knowledge');
    const result = await session.client.callTool({
      name: 'list_knowledge_documents',
      arguments: {}
    });

    const structured = normalizeStructuredContent(result);
    res.json({
      ok: true,
      documents: Array.isArray(structured.documents) ? structured.documents.length : 0,
      mcp: true
    });
  } catch (error) {
    const payload = getErrorPayload(error, 'MCP 健康检查失败');
    res.status(payload.status).json({
      ok: false,
      code: payload.code,
      error: payload.message,
      details: payload.details
    });
  }
});

app.get('/api/knowledge', async (_, res) => {
  try {
    const session = await mcpManager._getOrCreate('knowledge');
    const result = await session.client.callTool({
      name: 'list_knowledge_documents',
      arguments: {}
    });

    const structured = normalizeStructuredContent(result);
    res.json({
      documents: structured.documents || []
    });
  } catch (error) {
    const payload = getErrorPayload(error, '加载知识库失败');
    res.status(payload.status).json({
      error: payload.message,
      code: payload.code,
      details: payload.details
    });
  }
});

app.post('/api/knowledge/upload', upload.array('files'), async (req, res) => {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    const session = await mcpManager._getOrCreate('knowledge');
    const result = await session.client.callTool({
      name: 'ingest_knowledge_documents',
      arguments: {
        documents: files.map((file) => ({
          name: file.originalname,
          content: file.buffer.toString('utf-8')
        }))
      }
    });

    const structured = normalizeStructuredContent(result);
    if (result.isError) {
      throw createAppError(structured.code || 'MCP_TOOL_ERROR', structured.message || '知识库导入失败', structured.details || '', 400);
    }

    res.json({
      documents: structured.documents || [],
      message: structured.message || '上传成功'
    });
  } catch (error) {
    const payload = getErrorPayload(error, '知识库导入失败');
    res.status(payload.status).json({
      error: payload.message,
      code: payload.code,
      details: payload.details
    });
  }
});

app.delete('/api/knowledge/:id', async (req, res) => {
  try {
    const session = await mcpManager._getOrCreate('knowledge');
    const result = await session.client.callTool({
      name: 'delete_knowledge_document',
      arguments: { id: req.params.id }
    });

    const structured = normalizeStructuredContent(result);
    if (result.isError) {
      throw createAppError(structured.code || 'MCP_TOOL_ERROR', structured.message || '删除失败', structured.details || '', 400);
    }

    res.json({ ok: true });
  } catch (error) {
    const payload = getErrorPayload(error, '删除失败');
    res.status(payload.status).json({
      error: payload.message,
      code: payload.code,
      details: payload.details
    });
  }
});

app.delete('/api/knowledge', async (_, res) => {
  try {
    const session = await mcpManager._getOrCreate('knowledge');
    const result = await session.client.callTool({
      name: 'clear_knowledge_documents',
      arguments: {}
    });

    const structured = normalizeStructuredContent(result);
    if (result.isError) {
      throw createAppError(structured.code || 'MCP_TOOL_ERROR', structured.message || '清空失败', structured.details || '', 400);
    }

    res.json({ ok: true });
  } catch (error) {
    const payload = getErrorPayload(error, '清空失败');
    res.status(payload.status).json({
      error: payload.message,
      code: payload.code,
      details: payload.details
    });
  }
});

app.post('/api/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  try {
    const { tools: availableTools } = await mcpManager.listAllTools();
    console.error(`[chat] 可用工具: ${availableTools.length} 个 (${availableTools.map(t => t.name).join(', ')})`);
    const incomingMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];

    // 预检索：每次请求自动检索知识库，不依赖模型决策
    const lastUserMessage = [...incomingMessages].reverse().find(m => m.role === 'user');
    let preRetrievedContext = '';
    const preRetrievedCitations = [];
    if (lastUserMessage?.content) {
      try {
        const preResult = await mcpManager.callTool('retrieve_knowledge', { query: lastUserMessage.content, topK: 4 });
        const structured = normalizeStructuredContent(preResult);
        if (Array.isArray(structured?.citations) && structured.citations.length > 0) {
          preRetrievedCitations.push(...structured.citations);
          preRetrievedContext = [
            '【知识库检索结果 — 必须基于以下内容回答】',
            ...structured.citations.map((c, i) => `[来源${i + 1}] (${c.chunk_id}) ${c.document_name}: ${c.snippet}`),
            '回答时标注引用 [[chunk_id]]，禁止标注未出现的 chunk_id。'
          ].join('\n');
          console.error(`[chat] 预检索命中 ${structured.citations.length} 条`);
        } else {
          console.error('[chat] 预检索未命中任何内容');
        }
      } catch (err) {
        console.error(`[chat] 预检索失败: ${err.message}`);
      }
    }

    const messages = [
      {
        role: 'system',
        content: [
          '你是一个中文 AI 知识助手，可以检索内部知识库，也可以操作 GitHub。',
          '',
          ...(preRetrievedContext ? [preRetrievedContext] : ['（知识库未检索到相关内容，请基于自身知识作答。）']),
          '',
          '【回答规范】',
          '- 篇幅控制在 300 字以内，用分点 + 短段落，不要大段复述文档原文。',
          '- 对检索到的信息进行归纳提炼，而不是整段照抄。',
          '- 直接回答问题本身，不要评价用户提问，不要用 ✅❌ 等 emoji。',
          '- 如果知识库无相关内容且自身知识也无法确定，如实说明。',
          '',
          '【引用规范】',
          '- 每个关键事实末尾标注来源编号，格式 [[chunk_id]]。',
          '- 禁止标注没有出现在上述检索结果中的 chunk_id。',
          '- 同一事实引用多个来源时并列书写：[[chunk-a]][[chunk-b]]'
        ].join('\n')
      },
      ...(process.env.GITHUB_TOKEN ? [{
        role: 'system',
        content: '当前已接入 GitHub MCP，你可以使用 search_repositories 搜索仓库、get_file_contents 读取文件、search_code 搜索代码、create_issue 创建 Issue 等 26 个 GitHub 工具。当用户问 GitHub 相关问题时，直接调用对应工具。'
      }] : []),
      ...incomingMessages
    ];

    const gatheredCitations = [];
    gatheredCitations.push(...preRetrievedCitations);
    const gatheredTools = [];
    const toolDefinitions = buildToolDefinitions(availableTools);

    for (let round = 0; round < 4; round += 1) {
      const completion = await qwenFetch('/chat/completions', {
        model: config.model,
        stream: false,
        temperature: 0.4,
        messages,
        tools: toolDefinitions,
        tool_choice: 'auto'
      });

      const choice = completion.choices?.[0]?.message;
      const toolCalls = choice?.tool_calls || [];

      if (!toolCalls.length) {
        if (choice) {
          messages.push(choice);
        }
        break;
      }

      messages.push({
        role: 'assistant',
        content: choice.content || '',
        tool_calls: toolCalls
      });

      for (const toolCall of toolCalls) {
        const previewArgs = toolCall.function?.arguments ? JSON.parse(toolCall.function.arguments) : {};
        sendSse(res, 'tool', {
          id: toolCall.id,
          name: toolCall.function?.name,
          args: previewArgs,
          status: 'running'
        });

        const executed = await executeToolCallWithMcp(toolCall);

        gatheredCitations.push(...executed.citations);
        gatheredTools.push({
          id: toolCall.id,
          name: toolCall.function?.name,
          args: executed.args,
          status: executed.isError ? 'error' : 'success',
          result: executed.resultText
        });

        sendSse(res, 'tool', {
          id: toolCall.id,
          name: toolCall.function?.name,
          args: executed.args,
          status: executed.isError ? 'error' : 'success',
          result: executed.resultPayload
        });

        if (executed.citations.length) {
          sendSse(res, 'citations', { citations: executed.citations });
        }

        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(executed.resultPayload)
        });
      }
    }

    const streamResponse = await qwenFetch('/chat/completions', {
      model: config.model,
      stream: true,
      temperature: 0.4,
      messages
    }, true);

    const reader = streamResponse.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullContent = '';

    // 客户端断开时取消上游拉流，避免浪费 Qwen token
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';

      for (const event of events) {
        const lines = event.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (raw === '[DONE]') {
            const validated = validateCitations(fullContent, gatheredCitations);
            sendSse(res, 'done', {
              citations: validated.citations,
              tools: gatheredTools,
              content: validated.content
            });
            res.end();
            return;
          }

          try {
            const json = JSON.parse(raw);
            const token = json.choices?.[0]?.delta?.content;
            if (token) {
              fullContent += token;
              sendSse(res, 'token', { token });
            }
          } catch {
            // ignore invalid chunks
          }
        }
      }
    }

    const validated = validateCitations(fullContent, gatheredCitations);
    sendSse(res, 'done', {
      citations: validated.citations,
      tools: gatheredTools,
      content: validated.content
    });
    res.end();
  } catch (error) {
    const payload = getErrorPayload(error, '服务异常');
    sendSse(res, 'error', {
      code: payload.code,
      message: payload.message,
      details: payload.details
    });
    res.end();
  }
});

app.use(express.static(path.resolve(__dirname, '../dist')));
app.get('*', (_, res) => {
  res.sendFile(path.resolve(__dirname, '../dist/index.html'));
});

app.listen(config.port, '127.0.0.1', () => {
  console.log(`Server running at http://127.0.0.1:${config.port}`);
});
