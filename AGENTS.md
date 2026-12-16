# Lumen 开发约定

- 修改前检查 main 和当前工作树。保留并行协作者的改动。GitHub 平台操作只用 gh，Vercel 平台操作只用 vercel。代码版本管理用 Git。
- 前端修改需复测手机、平板、桌面、主题切换、键盘及触摸交互。后端需测试登录隔离、冲突处理与删除保护。
- 不提交或打印用户照片、档案、密钥或 .private 文件。只使用合成测试图验证删除。正式数据不可用于 Preview。
- 具备生图能力的 Codex 使用独立 Skill 和 scripts/sync.mjs。网站无需其他协作者启动 Codex 或配置生图 API。
- 修改后运行 npm test 和 npm run build。确认部署结果，必要时同步维护文档。
