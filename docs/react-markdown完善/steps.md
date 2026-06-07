# react-markdown 完善 — 开发步骤

---

## 步骤 1：安装依赖

```bash
cd Desktop/前端/react-agent-yi-fix-20260511
npm install remark-gfm rehype-highlight rehype-sanitize
```

**验收**：`package.json` 新增 3 个依赖，`npm ls remark-gfm` 无报错。

---

## 步骤 2：新建 CodeBlock 组件

**新建**：`src/components/CodeBlock.tsx`

**做什么**：
1. Props：`language: string`、`code: string`
2. 左上角显示语言标签（如 `typescript`、`bash`）
3. 右上角复制按钮，点击调用 `navigator.clipboard.writeText(code)`，复制后按钮文字短暂变为"已复制"
4. `<pre><code className={language ? `language-${language}` : ''}>{code}</code></pre>`
5. 组件用 `React.memo` 包裹

**状态**：
- `const [copied, setCopied] = useState(false)` — 复制反馈

**验收**：
- 代码块渲染正常，语言标签和复制按钮可见
- 点击复制后按钮文字变为"已复制"，1.5s 后恢复

---

## 步骤 3：新建 MarkdownRenderer 组件

**新建**：`src/components/MarkdownRenderer.tsx`

**做什么**：
1. Props：
   - `content: string`
   - `citationMap?: Map<string, Citation>`（可选，用于引用角标渲染）
   - `onCitationEnter?: (e, chunkId) => void` / `onCitationLeave?: () => void`（可选）
2. 内部组装 ReactMarkdown：
   ```tsx
   <ReactMarkdown
     remarkPlugins={[remarkGfm]}
     rehypePlugins={[rehypeSanitize, rehypeHighlight]}
     components={{ code, a, table, img }}
   >
     {processContent(content, citationMap)}
   </ReactMarkdown>
   ```
3. `processContent` 逻辑从 MessageCard 迁移过来
4. 自定义 `code` 组件：inline 用 `<code>`，block 用 `<CodeBlock>`
5. 自定义 `table` 组件：包一层 `<div className="table-scroll">` 实现响应式滚动
6. 自定义 `img` 组件：`loading="lazy"` + onError 显示占位
7. 组件用 `React.memo` 包裹

**验收**：
- 独立组件可渲染，不依赖 MessageCard
- 代码块有高亮，表格可横向滚动

---

## 步骤 4：改造 MessageCard

**改谁**：`src/components/MessageCard.tsx`

**做什么**：
1. 移除内联的 `ReactMarkdown` import 和 `CITE_REGEX` / `processContent` / `buildCitationMap`
2. 引入 `MarkdownRenderer` 和 `CodeBlock`（如仍需要）
3. `processContent` / `buildCitationMap` 逻辑移到 MarkdownRenderer 内部
4. 引用相关的回调（`handleBadgeEnter` / `handleBadgeLeave`）通过 props 传给 MarkdownRenderer
5. MessageCard 包裹 `React.memo`，比较函数只比 `message.id` + `message.content.length` + `message.status`

**验收**：
- 消息渲染效果与改造前完全一致
- React DevTools profiler：流式输出时，旧消息不重渲染

---

## 步骤 5：添加 CSS 样式

**改谁**：`src/styles/components.css`

**做什么**：
1. 代码块容器：
   ```css
   .code-block-wrapper {
     position: relative;
     border-radius: 8px;
     overflow: hidden;
     margin: 12px 0;
   }
   .code-block-header {
     display: flex; justify-content: space-between; align-items: center;
     padding: 6px 12px;
     background: var(--color-surface-2);
     font-size: 12px;
   }
   .code-block-body {
     overflow-x: auto;
     padding: 12px;
   }
   .code-block-body pre { margin: 0; }
   ```
2. 复制按钮：小号、透明背景、hover 变色
3. 表格响应式：
   ```css
   .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
   .table-scroll table { min-width: 100%; border-collapse: collapse; }
   ```
4. inline code 样式：`background + border-radius + padding`，与 block code 区分
5. 暗色/亮色主题下的代码块背景色分别定义

**验收**：
- 代码块有深色背景 + 语言标签 + 复制按钮
- 窄屏下表格可横向滑动

---

## 步骤 6：主题适配

**改谁**：`src/styles/colors-dark.css`、`src/styles/colors-light.css`、`src/styles.css`

**做什么**：
1. 在 `index.html` 引入 highlight.js 主题 CSS（或直接在 styles.css 中定义代码高亮变量）
2. 推荐：不用外部主题 CSS，而是在 tokens.css 中定义 highlight.js 颜色变量，两组主题分别赋值
3. 代码块背景色、文字色、关键字色等与当前主题协调（暗色用深灰底，亮色用浅灰底）

**验收**：
- 切换 dark/light 时，代码块颜色跟随变化
- 语法高亮颜色可辨识（关键字/字符串/注释颜色不同）

---

## 步骤 7：DOMPurify 兜底

**改谁**：`src/components/MarkdownRenderer.tsx`

**做什么**：
1. 在 `processContent` 返回后、交给 ReactMarkdown 之前，跑一次 `DOMPurify.sanitize()`
2. 作为 rehype-sanitize 之后的第二道防线（防御纵深）
3. 只对最终 HTML 字符串做，不额外处理

**注意**：ReactMarkdown 输出是 React 元素不是 HTML 字符串，DOMPurify 实际上用不到——因为 rehype-sanitize 已经在 AST 层做了过滤。如果要用 DOMPurify，需要先 `renderToString` 再 sanitize，成本太高。因此 DOMPurify 可以：
- 或者不引入（rehype-sanitize 已足够）
- 或者在 MarkdownRenderer 中对原始 content 字符串做一次预过滤（`DOMPurify.sanitize(content, { ALLOWED_TAGS: [] })`），清除所有 HTML 标签，只保留纯文本 → 然后交给 Markdown 解析器

**验收**：
- 输入 `<img onerror="alert(1)" src=x>` 安全渲染，不触发 JS

---

## 步骤 8：全流程验证

**做什么**：
1. `npx tsc --noEmit` 通过
2. `npm run build` 通过
3. 启动 `npm run dev`，发送包含以下内容的测试消息：
   - 一段普通文本（验证基础渲染）
   - 代码块 ` ```typescript\nconst x = 1;\n``` `（验证高亮 + 复制）
   - GFM 表格（验证表格渲染 + 移动端滚动）
   - `~~删除线~~` + `- [x] 任务`（验证 GFM）
   - `<script>alert(1)</script>`（验证 XSS 过滤）
4. 上传知识库文件，提问触发 `[[chunk_id]]` 引用（验证引用角标不受影响）
5. React DevTools profiler 确认流式输出时旧消息不重渲染
6. 切换 dark/light 确认代码块颜色跟随
