# v1 开发步骤 — 引用系统重做

---

## 步骤 1：System Prompt 重写

**改谁**：`server/index.js`

**做什么**：
1. system message 从 4 行扩充为结构化 Prompt：
   - 回答规范：300 字以内、分点、归纳不抄原文、不知道就说不知道
   - 引用规范：关键事实末尾标注 `[[chunk_id]]`、不编造、多来源并列
   - 工具规范：何时检索、检索为空时直接告知

**验收**：
- 启动 server 无报错
- 提问后回答更简洁，有 `[[chunk_id]]` 标记，检索为空时直接告知

---

## 步骤 2：后端 — 引用合法性校验

**改谁**：`server/index.js`

**做什么**：
1. 在 SSE 流结束、发 `done` 事件前，从模型最终回答文本中提取所有 `[[...]]`
2. 与 `gatheredCitations` 做比对，model 编造的 chunk_id 从回答文本中剔除（替换为空字符串）
3. 每个合法 citation 分配 1-based `index` 字段

**验收**：
- Network 面板看 SSE done 事件，citations 数组每项带 `index`
- 如果有非法引用被剔除，回答文本中对应 `[[...]]` 已消失

---

## 步骤 3：前端 — 行内角标渲染

**改谁**：`src/components/MessageCard.tsx` + `src/types/chat.ts`

**做什么**：
1. Citation 类型的 `index` 字段可选（后端给，前端 fallback 用数组下标+1）
2. 在 `ReactMarkdown` 渲染前，用正则替换 `[[chunk-xxx]]` 为自定义标签
3. 构建 `Map<chunkId, Citation>` 映射表
4. `[[chunk-xxx]]` → 渲染为 `<sup class="citation-badge">[n]</sup>`
5. 角标 CSS：小号字、圆角、主题色背景、cursor pointer

**验收**：
- 回答正文中出现蓝色可点击的 `[1]` `[2]` 角标
- 编号与底部来源卡片一一对应

---

## 步骤 4：前端 — 角标 hover 悬浮卡

**改谁**：`src/components/MessageCard.tsx`

**做什么**：
1. 角标 onMouseEnter 时显示一个绝对定位 popover
2. Popover 内容：文档名 + snippet 前 120 字
3. onMouseLeave 消失
4. 纯 state 实现，不引入第三方库

**验收**：
- 鼠标悬停角标，浮出文档名 + snippet 摘要
- 移开消失，无残留

---

## 步骤 5：前端 — 来源卡片瘦身

**改谁**：`src/components/MessageCard.tsx` + `src/styles/components.css`

**做什么**：
1. 底部来源区每张卡片缩减为两行：
   - 第一行：`📄 文档名 · 相关度 85%`
   - 第二行：snippet 前 20 字（引用开头），灰色小字
2. score 从 `0.7234` 转为 `(score * 100).toFixed(0) + '%'`
3. source 路径去掉 "向量知识库 / " 前缀
4. 点击卡片展开完整 snippet

**验收**：
- 底部来源区清爽，每张卡片两行
- score 显示百分比
- 点卡片能展开看完整 snippet

---

## 步骤 6：前端 — 流式期间延迟展示引用

**改谁**：`src/stores/chat.ts`

**做什么**：
1. 流式期间 citation SSE 事件只收集到局部数组，不写入 message.citations
2. `done` 事件到达后，一次性赋给 message.citations，每个带 index
3. MessageCard 中，`status === 'streaming'` 时跳过引用面板渲染

**验收**：
- 流式过程中不出现引用卡片
- 正文结束、status 变 done 后引用一次性出现

---

## 步骤 7：全流程验证

**做什么**：
1. 启动 server + 前端，上传一份测试 md 文件
2. 提问覆盖文件内的具体问题
3. 确认：回答简洁有结构、正文有角标、hover 出摘要、底部来源两行、无幻觉引用
4. 改回无知识库提问：确认模型说 "当前知识库未覆盖该问题" 而不是瞎编
5. `tsc --noEmit` + `npm run build` 通过

---

## 步骤 8：知识库 JSON 持久化

**改谁**：`server/mcp-server.js`

**做什么**：
1. 新增 `loadState()` / `saveState()`，读写 `knowledge-state.json`
2. 启动时自动恢复，增/删/清操作后自动保存
3. `.gitignore` 忽略 `knowledge-state.json`

**验收**：
- 上传文档后，项目根目录生成 `knowledge-state.json`
- 重启服务端，`GET /api/knowledge` 仍返回之前上传的文档
- 完整对话验证检索命中、SSE 流式输出正常
