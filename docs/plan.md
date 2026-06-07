# react-agent-yi 开发计划

---

## v0 — Vue→React 迁移 (2026-05-06) ✅

| 步骤 | 内容 | 状态 |
|------|------|------|
| 1-7 | 项目骨架 + 组件转换 (Pinia→Zustand, Vue→React) | ✅ |
| 8-11 | CSS 架构重组 + 暗色模式 + 薄荷绿配色 | ✅ |

---

## v1 — 引用系统重做 P0 (2026-05-07)

### 目标
把 demo 里最乱的引用展示改成面试能拿得出手的样子。

### 范围（仅 P0）

| # | 改动 | 文件 |
|---|------|------|
| 1 | 后端 system prompt 重写：回答规范 + 引用格式 + 工具规范 | `server/index.js` |
| 2 | 后端 done 前校验引用合法性，剔除幻觉引用 | `server/index.js` |
| 3 | 前端解析正文中的 `[[chunk_id]]`，渲染为可点击行内角标 `[n]` | `src/components/MessageCard.tsx` |
| 4 | 角标 hover 显示悬浮摘要卡片 | `src/components/MessageCard.tsx` |
| 5 | 来源卡片瘦身：一行摘要（文档名 + 百分比 + 20字引用开头），snippet 折叠 | `src/components/MessageCard.tsx` + `src/styles/components.css` |
| 6 | 流式期间不渲染引用面板，done 事件后再展示 | `src/stores/chat.ts` |

### 追加
| 7 | 工具面板折叠：默认只显示名称+状态，点击展开参数和结果 | `src/components/MessageCard.tsx` + `src/styles/components.css` |

### 不改
- 知识库面板、移动端体验等 → v2
- 向量存储、Rerank、权限等架构层 → 真实项目才上

#### 技术栈
- React 18 + TypeScript + Zustand
- react-markdown (已有)
- Express + MCP Server (stdio)
- Qwen API (qwen-plus / text-embedding-v3)

### 验收标准
- 上传知识库文件，提问后回答正文中看到可点击的 `[1]` `[2]` 角标
- 角标 hover 出 snippet 悬浮卡片
- 底部来源区只显示一行摘要
- 模型如果编造了不存在的引用，前端不展示

---

## v1.1 — Code Review 修复 (2026-05-11) ✅

- MCP 崩溃自动恢复、Error Boundary、SSE `\r\n` 兼容、stopStreaming 去重

---

## v1.2 — 知识库持久化 + GitHub MCP + Bug 修复 (2026-05-12) ✅

- JSON 文件持久化、多 MCP 架构（接入 GitHub MCP 26 个工具）、delete body 消费修复

---

## v2 — 检索链路升级（面试核心）

### 目标
把 demo 版「全量余弦」替换为生产级 Hybrid Search，让面试描述的每个技术点都有对应代码。

### P0: 双路召回 + 归一化（半天）

| # | 改动 | 文件 |
|---|------|------|
| 1 | BM25 关键词检索，与余弦向量路并行 | `server/mcp-server.js` |
| 2 | RRF 融合排序（`1/(k+rank)`，k=60） | `server/mcp-server.js` |
| 3 | Embedding 入库前 L2 归一化 | `server/mcp-server.js` |

**方案**：
- BM25 用 `natural` 库的 TfIdf，对 chunks 建索引，query 时分词算分
- 两路各取 Top 25，RRF 合并 → 取 Top 4
- L2 归一化：`v.map(x => x / Math.sqrt(v.reduce((s,x) => s + x*x, 0)))`，入库时跑一次

**验收**：传一份包含精确关键词（工单号/型号）的文档，提问时 BM25 路命中精确词、向量路命中语义相近词，RRF 后结果优于单独任一路

### P1: 语义分块 + 批量 Embedding（一天）

| # | 改动 | 文件 | 状态 |
|---|------|------|------|
| 4 | 按 `\n##` Markdown 标题边界做语义切分，不规范文档退回到固定窗口 | `server/mcp-server.js` | ✅ |
| 5 | Embedding API 调用改为批量 `input: string[]` | `server/mcp-server.js` |  |

**方案**：
- 先按 `\n##` 切出段落块，每块控制在 300-800 token（估字符 / 3），超长的做二次固定窗口切分
- 没有标题的纯文本直接走固定窗口兜底
- Embedding 批量一次传 20 个，网络 IO 从 N 次变成 ceil(N/20) 次

**验收**：上传带 `## 标题` 层级的 md 文件，chunk 边界对齐标题；上传无格式纯文本，自动退化为固定窗口

### P2: Milvus Lite 换内存数组（一天）

| # | 改动 | 文件 |
|---|------|------|
| 6 | `state.chunks` 内存数组 → Milvus Lite 向量库 | `server/mcp-server.js` |

**方案**：
- `npm install @zilliz/milvus2-sdk-node` + Python `milvus-lite`
- 改 `searchKnowledge()` → Milvus ANN 检索 + metadata filter
- 改 `ingestDocuments()` → Milvus insert
- 改 `deleteDocument()` → Milvus delete by filter
- **接口签名不变**，`searchKnowledge(query, topK)` 对外完全一致

**验收**：`searchKnowledge()` 调用 Milvus 而非遍历数组；服务重启文档不丢（Milvus 自带持久化，可去掉 `knowledge-state.json`）

### P3: 其他（可选）

| # | 改动 | 说明 |
|---|------|------|
| 7 | Rerank（Cross-Encoder） | `@xenova/transformers` 本地跑小模型精排 Top 50 → Top 4 |
| 8 | Content hash 去重 | 同文件 MD5 一样就不重新 embedding |
| 9 | 异步上传 | 大文件先返回"处理中"，后台跑完通知 |
| 10 | 上下文配额 + 「两头夹中间」排序 | Token 预算管理，rerank 分高的放 prompt 首尾 |

### 不改
- 权限系统（需要先有用户认证层）
- Query 改写（多一次 LLM 调用，延迟太高）
- LanceDB / Qdrant 等其他向量库（Milvus 够用）

---

## v3 — 前端体验完善 + 工程质量

### P0: 前端精致化（一天）

| # | 改动 | 文件 |
|---|------|------|
| 1 | 错误状态 UI：网络异常 banner、工具调用失败红色卡片 + 重试按钮 | `MessageCard.tsx` + `ChatPanel.tsx` |
| 2 | 空状态 UI：无知识库时上传引导、无搜索结果时提示换关键词 | `KnowledgePanel.tsx` + `MessageCard.tsx` |
| 3 | Loading 骨架屏：消息加载中 shimmer 动画、知识库面板加载态 | `ChatPanel.tsx` + `KnowledgePanel.tsx` |
| 4 | 移动端基础适配：消息区 max-width 100%、卡片 100%宽、角标可点击区域加大 | `src/styles/` |

### P1: 测试（一天）

| # | 改动 | 说明 |
|---|------|------|
| 5 | Vitest 单元测试 | `mcp-server.js` 核心函数：cosineSimilarity、validateCitations、buildCitation |
| 6 | 前端组件测试 | MessageCard 四种渲染产物 smoke test |
| 7 | SSE 链路集成测试 | mock Qwen API → Express → 前端，验证 tool→done 事件顺序 |

### P2: 其他可选

| # | 改动 | 说明 |
|---|------|------|
| 8 | E2E 测试 | Playwright 录一条完整对话链路 |
| 9 | 暗色模式完善 | 所有组件暗色适配（工具面板、引用面板） |
| 10 | a11y | 键盘导航、屏幕阅读器支持