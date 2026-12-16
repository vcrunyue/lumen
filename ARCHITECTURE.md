# 架构

Next.js App Router 在 Vercel 托管登录页面、相册与同源 /api。固定账号使用 scrypt 校验，HTTP-only 签名 Cookie 保持会话，单实例内限制失败次数。独立同步密钥不能发起回收站操作。

正式环境使用私有 Blob。照片按 UUID 保存在 lumen/profile/originals 和 lumen/gallery/photos，预览图位于 lumen/gallery/thumbnails。lumen/gallery/index.json 包含作品、档案、历史、待清理路径及 SHA-256 删除记录。定妆直接引用作品。服务端先获取存储版本再读最新索引，按版本条件写入，冲突返回 409。永久删除先断开索引引用，再删除文件，失败由后续登录重试。

浏览器申请指定路径、格式和大小的限时上传授权，直传成功后应用校验图片、制作预览并入库。最大 32 MiB、6000 万像素。读取按登录及索引授权，禁止公共缓存。

同步工具在 .private/cache 缓存本地副本，.private/queue 暂存未同步作品。show 和归档会触发同步，离线时仅使用上次成功读取的档案。同步时按照删除记录清除对应缓存，原始导出和历史独立相册不属于该缓存。

### 网页工作台

照片可选字段 note 和 tags 用于搜索，meta 写入需要单个有效 ID 和 revision。profile 忽略重复提交，历史版本包含可选的 savedAt，最多保留 30 条。旧相册无需转换。拼图按传入顺序保存成员，新精修版本通过 parent 关联原图。上传遇到已删除记录时，网页需用户手动确认后另发 force 请求，脚本继续跳过删除记录。

图片响应按 UUID 在浏览器私有缓存一年，JSON 禁止缓存，退出时请求清理浏览器缓存。网页端修图和拼图使用 Canvas，预览与导出共用渲染参数。上传队列逐张执行，避免同时写入单个索引。

## 创作链路

相册的可选 collections、seriesNames 和 inspirations 不改变旧 photos、profile、history 的含义。作品集仅通过 collection 关联。hiddenHistory 仅控制历史展示。创作素材写在 lumen/inspirations/images 和 thumbnails，沿用鉴权和回收站。

为小规模场景把对话轮次、任务、认领和上次在线时间合并在单独的私有 lumen/creations/jobs/index.json，thread 串联对话，parent 串联版本。一次 ETag 条件写入即可同步变更队列与对话。网页使用 Cookie 执行 studio 的 list、submit、cancel、retry、forget。助手使用单独 Bearer 认领，再凭本次任务令牌取指定素材和报告状态，不能操作相册管理接口。同步令牌不能调度。只缓存空闲标记，队列写入后失效，认领读取最新状态。助手空闲约 45 秒轮询，空闲心跳约每小时写入，网页显示最后联系时间，不能实时判断意外关机。

助手串行处理，每次一个随机临时目录。最多取六张本人原照交给模型按角度参考。主原照独立输入，存在两个及以上补充角度时，使用受保护的缩略图拼成一张角度参考图，定妆只取明确设置的 look。Codex 使用临时会话、只读沙箱，忽略用户配置与规则，关闭 shell、网页搜索、插件和应用。仅处理本次 thread 下唯一且可完整解码的生成 PNG。即使最后的文字回复中断，也可以保存该结果。最后一次任务只在本地记录事件编号、调用次数和结果分类用于排错。状态不明时不重跑。可确认的结果先落盘，再上传并用 creation 关联，重传前复用结果，任务完成后清除临时图片。Codex 自身历史和用户导出独立管理。
