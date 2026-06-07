# react-markdown 完善 — 需求规格

---

## 背景

当前 `MessageCard.tsx` 中 react-markdown 是最简用法——只自定义了 `a` 标签做引用角标，其余全部依赖默认渲染。对照面试话术中描述的完整方案，以下能力全部缺失。

---

## 需求范围

### P0: 安全 + 代码块 (半天)

| # | 需求 | 说明 |
|---|------|------|
| 1 | XSS 防护 | LLM 输出不可信，必须 sanitize。方案：`rehype-sanitize` 白名单过滤，禁止 `<script>` / `onerror` 等 |
| 2 | 代码块语法高亮 | 方案：`rehype-highlight` + highlight.js CSS 主题 |
| 3 | 自定义 code 组件 | 包裹语言标签 + 复制按钮，inline code 与 block code 分别处理 |

### P1: GFM + 插件生态 (半天)

| # | 需求 | 说明 |
|---|------|------|
| 4 | GFM 支持 | `remark-gfm`：表格、任务列表、删除线、自动链接 |
| 5 | 表格响应式 | 自定义 table 组件，移动端横向滚动不溢出 |
| 6 | 链接安全 | 所有外链 `target="_blank" rel="noopener noreferrer"` |

### P2: 性能 + 工程化 (半天)

| # | 需求 | 说明 |
|---|------|------|
| 7 | React.memo | MessageCard 包裹 memo，避免已完成的旧消息被流式新 token 触发重渲染 |
| 8 | MarkdownRenderer 组件抽离 | 从 MessageCard 中拆出独立的 MarkdownRenderer，单一职责 |
| 9 | DOMPurify 兜底 | 已安装 `dompurify` 但未使用，作为 rehype-sanitize 的第二道防线 |

---

## 不改

- 数学公式（`remark-math` + `rehype-katex`）— 当前场景无公式需求，不引入额外 200KB+
- `rehype-raw`（HTML 直通）— 与 sanitize 冲突，禁掉更安全
- 增量 AST 解析 — markdown 流式全量渲染 + React diff 已足够

---

## 验收标准

1. 模型输出 `<script>alert(1)</script>` 不执行，原样展示或过滤
2. 代码块有语法高亮、语言标签，可一键复制
3. 表格正常渲染，移动端可横向滚动
4. `remark-gfm` 的删除线 `~~text~~`、任务列表 `- [ ]` 正常渲染
5. 流式输出新 token 时，已完成的历史消息不重渲染（React DevTools profiler 验证）
6. `tsc --noEmit` + `npm run build` 通过
