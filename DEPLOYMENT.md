# 发布与维护

GitHub 私有仓库 main 自动触发 Actions 检查及 Vercel Production 构建，两者并行。其他分支仅供预览。使用 gh run list 和 vercel inspect 查看结果。Cloudflare 的 lumen CNAME 采用 DNS Only，使用 vercel domains verify lumen.vcrunyue.top 确认目标与证书。

仅 Production 绑定私有 Blob。设置 LUMEN_USER，LUMEN_HASH 为随机盐和 Node scryptSync(password,salt,64) 的十六进制结果，用冒号连接。LUMEN_SESSION 和 LUMEN_SYNC 分别使用独立的 32 字节随机密钥。用 vercel env add 的标准输入设置敏感值，重新部署生效。轮换后停用仍持有旧密钥的历史部署。同步密钥仅保存在本地 .private/sync.json 的 key，origin 为正式 HTTPS 地址。

使用 Node 24 运行 node --use-env-proxy scripts/sync.mjs show 或 verify。迁移读取本地 .private/migration.json，包含 profile、items，按原照和作品从旧到新排列。每项含 file、id、parent、meta。按 SHA-256 去重，遇到已永久删除的内容跳过。

发布前保留独立备份。用 vercel blob list 清点，再用 vercel blob get 导出私有索引与引用文件至受保护的本地目录并校验哈希。备份与旧相册需要单独管理。恢复时合并最新删除记录，禁止直接覆盖当前索引。回滚代码可使用 vercel rollback 到已验证且兼容当前索引的部署，随后复核登录、索引和图片。部署不会重置数据。

## Windows 创作助手

Node 24、PowerShell、已登录且支持内置生图的 codex.exe。生成独立 32 字节随机密钥，使用 vercel env add LUMEN_WORKER --environment production --sensitive 从标准输入写入后重新部署。仅在本机 .private/worker.json 配置 origin（https://lumen.vcrunyue.top）、key 和可选 codex 可执行路径。不得与同步令牌共用。撤销时停止助手、移除或轮换该环境变量并重新部署，处理仍可访问的旧部署。

运行 powershell -NoProfile -File scripts/assistant.ps1 enable 即可为当前用户添加启动快捷方式并隐藏运行。disable 只移除自启，stop 退出。若电脑休眠，任务等到电脑恢复联网后处理。网络异常查看 .private/worker-status 的状态码。保留 pending-result.json 和对应 PNG 以便恢复上传。超过 25 分钟未完成且助手重新领取时会标为异常，先查作品再决定是否重试。升级 CLI 后若事件格式变化或生成结果数量异常，助手拒绝猜测图片来源。

手工集成测试需要全新本地空白模拟实例，服务与测试进程设置相同的临时 LUMEN_WORKER。运行 node scripts/probe.mjs 会消耗两次实际 Codex 生图额度，不纳入自动 CI。常规 npm test 和 tests/browser.mjs 没有生图消耗。回滚到旧版前暂停助手。
