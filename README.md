# Lumen 4

作品馆管理照片、作品集与版本。创作室接受场景、服饰、动作三类参考或文字描述，上传的外部图片独立进入灵感库。独立服饰默认 90% 指导强度。每次默认生成一张，多张需确认。选择「从这版改」可从旧版本分支。删除对话、移除版本历史或删除作品集均保留照片。

网站可独立浏览。生成请求保存在云端，需已登录 Codex 的 Windows 电脑运行助手，使用现有账号生图额度。Windows 下在仓库运行 `powershell -NoProfile -File scripts/assistant.ps1 status` 查看运行状态。将 status 换成 pause、resume、stop、start、enable 或 disable 可暂停、恢复、退出、启动、开启或关闭登录自启。暂停和退出会等待当前任务结束。详见 DEPLOYMENT.md。

个人写真馆，Next.js、TypeScript、Tailwind、Motion 与私有 Vercel Blob。正式入口 https://lumen.vcrunyue.top 。

本地使用 Node 24，运行 `npm ci`。将 .env.example 复制到 .env.local 后运行 `npm run dev`，使用 demo / demo 登录内存相册。只用模拟图片测试。Preview 不连接正式存储，冷启动后模拟数据会清空。

运行 `npm test` 和 `npm run build`。全流程测试需要本机 Chrome，使用空白测试实例，设置 LUMEN_MOCK=1 并运行 `npm start -- -H 127.0.0.1 -p 18765`，再运行 `node tests/browser.mjs`。

选中 2–9 张作品即可拼图。调整构图模式拖动照片，交换位置模式将一张拖到另一张上。网页编辑器使用浏览器 Canvas，保存为精修版本或仅下载本地 JPEG。批量下载会打包 ZIP。形象管理允许保存定妆版本、拍摄偏好与本人原照。仅在回收站确认后永久删除。

快捷键包括 / 聚焦搜索，方向键浏览，F 收藏，E 编辑，C 对比，Esc 关闭。网页支持标题、系列、备注和标签检索。历史形象载入后按「保存资料」生效。

在共享设备使用后请退出并清除站点数据。不可变图片允许浏览器私有缓存一年，退出时服务端请求浏览器清理缓存，支持程度依浏览器而异。已保存的本地文件需要单独管理。
