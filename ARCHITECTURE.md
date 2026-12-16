# 架构

Next.js App Router 在 Vercel 托管登录页面、相册与同源 /api。固定账号使用 scrypt 校验，HTTP-only 签名 Cookie 保持会话，单实例内限制失败次数。独立同步密钥不能发起回收站操作。

正式环境使用私有 Blob。照片按 UUID 保存在 lumen/profile/originals 和 lumen/gallery/photos，预览图位于 lumen/gallery/thumbnails。lumen/gallery/index.json 包含作品、档案、历史、待清理路径及 SHA-256 删除记录。定妆直接引用作品。服务端先获取存储版本再读最新索引，按版本条件写入，冲突返回 409。永久删除先断开索引引用，再删除文件，失败由后续登录重试。

浏览器申请指定路径、格式和大小的限时上传授权，直传成功后应用校验图片、制作预览并入库。最大 32 MiB、6000 万像素。读取按登录及索引授权，禁止公共缓存。

同步工具在 .private/cache 缓存本地副本，.private/queue 暂存未同步作品。show 和归档会触发同步，离线时仅使用上次成功读取的档案。同步时按照删除记录清除对应缓存，原始导出和历史独立相册不属于该缓存。
