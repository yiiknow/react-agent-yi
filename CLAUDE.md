# react-agent-yi 开发规范

## 改完代码自动验证

每次改完代码后，自动执行以下验证流程，不要等用户说：

1. `tsc --noEmit` + `npm run build` 确认编译通过
2. 启动 server 和 vite dev server
3. 创建测试文档 → 上传知识库 → 发 SSE 请求验证引用链路
4. 确认：工具调用、`[[chunk_id]]` 出现在流中、done 事件带 index、非法引用被过滤
5. 验证完后清理测试文件

每次声称代码改动完成前，必须先跑完这套验证。
