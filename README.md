# Lumen 3

个人写真馆，Next.js、TypeScript、Tailwind、Motion 与私有 Vercel Blob。正式入口 https://lumen.vcrunyue.top 。

本地使用 Node 24，运行 `npm ci`。将 .env.example 复制到 .env.local 后运行 `npm run dev`，使用 demo / demo 登录内存相册。只用模拟图片测试。Preview 不连接正式存储，冷启动后模拟数据会清空。

运行 `npm test` 和 `npm run build`。全流程测试需要本机 Chrome，使用空白测试实例，设置 LUMEN_MOCK=1 并运行 `npm start -- -H 127.0.0.1 -p 18765`，再运行 `node tests/browser.mjs`。

选中 2–9 张作品即可拼图。调整构图模式拖动照片，交换位置模式将一张拖到另一张上。网页编辑器使用浏览器 Canvas，保存为精修版本或仅下载本地 JPEG。批量下载会打包 ZIP。形象管理允许保存定妆版本、拍摄偏好与本人原照。仅在回收站确认后永久删除。

快捷键包括 / 聚焦搜索，方向键浏览，F 收藏，E 编辑，C 对比，Esc 关闭。网页支持标题、系列、备注和标签检索。历史形象载入后按「保存资料」生效。

在共享设备使用后请退出并清除站点数据。不可变图片允许浏览器私有缓存一年，退出时服务端请求浏览器清理缓存，支持程度依浏览器而异。已保存的本地文件需要单独管理。
