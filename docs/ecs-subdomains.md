# 方案一：成都 ECS 子域名接入

此方案不迁移主站。`wenyihao.cn`、`rt.wenyihao.cn`、音乐、下载及支付保留原架构。仅在公网验收后启用游戏独立后端；`public/shared/realtime-config.json` 的 `exclusiveEndpoint` 为 `null` 时仍使用原有 Cloudflare 房间。

## 部署和验收顺序

1. 核实备案接入状态及本次核查要求。Cloudflare 为 `game` 和 `status` 各建一条 A 记录，指向成都 ECS 公网 IPv4，选择仅 DNS，检查无冲突的 AAAA、CNAME。不要改根域名或 `rt`。公网只需现有 HTTP/HTTPS 入口，不对外开放 8788、监控目录或 Caddy 管理端口。
2. ECS 的 80/443 已由 `directdesk-https` 占用。将 `public/admin/` 的 `index.html`、`status.css`、`status.js`、`moon.webp` 安装到 `/srv/website-status/admin/`，将 `server/website-subdomains.caddy` 安装到 `/etc/website-subdomains/`。只在现有 Caddyfile 顶层追加一次 `import /etc/website-subdomains/website-subdomains.caddy`，不改原 IP 站点、TLS 或管理端设置。先备份原件，用 `/opt/directdesk/caddy adapt --config <候选文件> --adapter caddyfile --validate` 校验合并配置。确认 `website-monitor.timer` 在运行、`nft list quota inet website_budget month` 额度充足。
3. 确认 `website-games` 没有在线玩家，备份 `/etc/website-games.env`，设置 `GAME_ORIGINS=https://wenyihao.cn` 后重启游戏服务并检查本机 `/healthz`。仅在确认维护窗口后加载 Caddy 合并配置；现有进程关闭了 admin API，不能假设 `systemctl reload` 可用。确认原 IP 站点仍正常、两个域名的 HTTPS 证书有效。
4. 检查 `https://status.wenyihao.cn/`、样式、脚本和 `/api/status`。状态页只读主站公开汇总，禁止转发写入接口。原站 `/admin/` 保留作故障时备用。在主站提供状态页链接。用 `node server/test-connection.mjs wss://game.wenyihao.cn https://wenyihao.cn --rooms` 验证三款游戏的双人消息；测试会创建并离开测试房间。
5. 约定停局窗口，告知玩家旧房间不迁移。将 `exclusiveEndpoint` 改为 `https://game.wenyihao.cn`，保留 `enabledFor` 与 `endpoints` 用于回退。运行 `node --test test/*.test.js`，前端与主 Worker 同版发布。独立模式不测速择优、不回退；旧主站和镜像拒绝新建 Cloudflare 连接，已建立的长连接不会自动关闭。两个独立浏览器刷新后核实同一房间、断线重连及 ECS 连接变化。核对真实访问和阿里云复查结果，DNS 生效本身不代表整改通过。

## 回退

先停止新开局，待玩家退出后将 `exclusiveEndpoint` 恢复为 `null` 并重新发布主 Worker 和静态资源，通知双方刷新。需要撤回子域名时先撤掉主站链接，再恢复已备份的 Caddyfile 和游戏环境文件并验证原服务。不要删除任何一侧的房间数据或更改 DirectDesk 的原域名配置。
