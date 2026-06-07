# react-markdown 完善 — 实施计划

---

## 技术选型

| 包 | 版本 | 用途 | 大小 |
|----|------|------|------|
| `react-markdown` | 9.0.1 (已有) | AST 驱动 Markdown → React | ~50KB |
| `remark-gfm` | ^4.0.0 | GFM 扩展（表格/删除线/任务列表） | ~15KB |
| `rehype-highlight` | ^7.0.0 | 代码语法高亮 | ~10KB |
| `rehype-sanitize` | ^6.0.0 | XSS 白名单过滤 | ~15KB |
| `highlight.js` | ^11.0.0 (已有，rehype-highlight 依赖) | 高亮引擎 | ~30KB |

**版本选择理由**：
- `rehype-sanitize` 6.x 稳定超过 18 个月，与 react-markdown 9.x 兼容
- `remark-gfm` 4.x 与 remark 15.x (react-markdown 9.x 依赖) 匹配
- `rehype-highlight` 7.x 基于 highlight.js 11.x，主题生态成熟

---

## 架构设计

```
MessageCard.tsx
  └─ MarkdownRenderer.tsx (NEW 独立组件)
       ├─ ReactMarkdown
       │    ├─ remarkPlugins: [remarkGfm]
       │    └─ rehypePlugins: [rehypeSanitize, rehypeHighlight]
       └─ components:
            ├─ code  → CodeBlock (语言标签 + 复制按钮)
            ├─ a     → 引用角标 / 外链新窗口
            ├─ table → 响应式滚动容器
            └─ img   → 懒加载 + 错误占位
```

**职责划分**：
- `MarkdownRenderer`：接收 content 字符串，返回 React 元素。可被任何组件复用。
- `CodeBlock`：独立的代码块展示组件，含语言检测、复制、折叠。
- `MessageCard`：只负责消息布局（头像/时间/角色），调用 MarkdownRenderer 渲染正文。

---

## 实施步骤

### 第 1 步：安装依赖

```bash
npm install remark-gfm rehype-highlight rehype-sanitize
```

### 第 2 步：新建 MarkdownRenderer 组件

- `src/components/MarkdownRenderer.tsx`
- 封装 ReactMarkdown + 所有 plugin + 自定义 components
- 导出 `React.memo(MarkdownRenderer)`

### 第 3 步：新建 CodeBlock 组件

- `src/components/CodeBlock.tsx`
- Props: `language`, `code`
- 功能：语言标签（左上角）、复制按钮（右上角）、highlight.js 渲染
- 复制用 `navigator.clipboard.writeText`

### 第 4 步：改造 MessageCard

- 引入 MarkdownRenderer 替换内联 ReactMarkdown
- MessageCard 自身包 `React.memo`
- 保留引用 popover / 来源面板 / 工具面板（不动）

### 第 5 步：添加 CSS

- 代码块样式：背景色、语言标签、复制按钮、滚动条
- 表格响应式：`overflow-x: auto`
- inline code 与 block code 区分样式

### 第 6 步：样式对齐

- 代码高亮主题对齐当前 dark/light 模式
- highlight.js 主题通过 CSS 变量覆盖

### 第 7 步：全流程验证

- `tsc --noEmit` + `npm run build`
- 启动 server + vite，发消息验证渲染
