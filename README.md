# Lumen 3

个人写真馆，Next.js、TypeScript、Tailwind、Motion 与私有 Vercel Blob。正式入口 https://lumen.vcrunyue.top 。

本地使用 Node 24，运行 `npm ci`。将 .env.example 复制到 .env.local 后运行 `npm run dev`，使用 demo / demo 登录内存相册。只用模拟图片测试。Preview 不连接正式存储，冷启动后模拟数据会清空。

运行 `npm test` 和 `npm run build`。全流程测试需要本机 Chrome，先创建 .private 目录，设置 LUMEN_MOCK=1 并运行 `npm start -- -H 127.0.0.1 -p 18765`，再运行 `node tests/browser.mjs`。

选中三或四张作品可拼图。批量下载会打包 ZIP。形象管理允许保存定妆版本、拍摄偏好与本人原照。仅在回收站确认后永久删除。
