# 2026，未完待续

> 把零碎的日子，整理成属于你的故事。

访问 [年终报告网站](https://annual-summary-2026.onrender.com/)。后续版本沿用同一个 Render 服务，发布分支为 `main`。[健康检查](https://annual-summary-2026.onrender.com/api/health) 返回运行版本的提交号和模型配置状态，不会调用模型。

从首页「看看示例」体验互动年报。首次生成后自动播放，支持水平滑动、左右方向键和页码按钮。点击月份查看事件，点选兴趣主题，点击多图照片切换，最后拆开给 2027 的信。退出后可继续编辑，分享或导出长图。

不需要账号。草稿保留在当前浏览器。整篇生成、单段重写和创建公开链接分别说明发送范围。

---

## 功能

### 五步流程

1. **写下经历**。自由记录、8 个引导问题和按月事件均可选填。有效素材计入文字、回答、事件内容、照片说明、时间和地点，按非空白 Unicode 码点计数，排除控制符与自动关联标签。至少 20 字，最多 12000 字，允许先整理照片。
2. **整理照片**：批量上传、压缩、预览、删除、桌面端拖拽排序（移动端提供上移 / 下移），填写时间、地点、简短说明，关联到月份或年度事件，选择封面。
3. **选择风格**：文字风格（5 种）、叙事结构（4 种）、篇幅（3 种）、视觉模板（3 种）。
4. **生成总结**：明确数据发送范围并勾选确认；生成中有进度提示；失败时保留所有输入。
5. **回看、编辑与分享**。首次生成直接播放。再次生成或重写一段先显示新旧对照，确认才应用。整篇默认保留当前标题。当前会话可撤销最近一次替换，刷新后失效。单段撤销保留其他编辑。原有编辑、切换模板、复制和本地图片导出功能保留。

### 兴趣与配乐

- 第一步的「从文件整理兴趣」读取 2 MB 以内的 UTF-8 TXT、CSV 或 JSON 数组。请先筛选 2026 年并去掉表头。文本与 CSV 按非空行计数，JSON 使用字符串或对象的顶层字符串值。每条记录在同一主题下只计一次，可同时命中多个主题。关键词匹配无法分辨否定与愿望。
- 原文件只在本机分析，只有确认加入的可编辑摘要才进入草稿。播放时优先使用最近一条符合摘要格式的统计，否则按草稿文字、回答、事件和照片说明分句匹配。不自动访问第三方账号。兴趣图表及月份记录不进入分享数据，但成稿文字可能引用这些信息。
- 原创纯音乐《靠窗的座位》随互动年报、示例及访客页自动循环播放。若浏览器阻止，则用「开启音乐」。切到后台或退出播放会暂停。音频资源是 [MP3](public/music/window-seat.mp3)，时长 72 秒。

### 公开链接

1. 在结果页打开「分享链接」，核对访客预览。默认仅发布当前标题、关键词、开篇、章节及结语。可以单独勾选寄语和成稿里的压缩照片（最长边 800px）。原始记录、备选标题、朋友圈文案、照片元数据和内部指纹不随请求提交。
2. 确认后创建一份独立快照。所有获得 `/#/s/<id>` 的人均可阅读并转发。7 天到期，后续编辑不同步。要分享给他人，请在公网 HTTPS 部署上创建链接。本机地址仅用于自测。
3. 撤销凭证保存在创建链接的浏览器。清空本机数据前请先在「分享链接」中撤销。撤销只阻止后续访问，无法回收已保存的副本。
4. 服务用 SQLite 存储快照、删除凭证摘要和过期时间。默认文件 `.annual-data/shares.sqlite`，可通过 `SHARE_DB` 指向非公开的持久化目录。务必保持目录可写。容器部署时挂载 `/app/.annual-data`，Compose 已配置命名卷。没有持久磁盘的部署可能在重启或重新部署后提前失效。过期后立即拒绝读取，进程启动时和每小时清理。单条请求上限 3 MB，快照内容合计上限 512 MiB，适合单实例。
5. 发布接口为 `POST /api/shares`，只读接口为 `GET /api/shares/:id`，撤销接口为 `POST /api/shares/:id/revoke`。发布限额独立于模型限额。

### 三种视觉模板（不只是换颜色）

- **温暖手账**：米白纸张、楷体标题、胶带拍立得照片、较大的段落呼吸感。
- **极简杂志**：宋体、大号 2026、细线分隔、全宽 3:2 照片、不同的留白与段落间距。
- **胶片回忆**：深色胶片背板、齿孔边框、等宽字体标签与暖色正文。

### AI 与内容约束

- 只调用文字模型（DeepSeek）；**生成与重写不发送照片文件**。
- 生成结果严格经过 JSON 校验，包含：3 个备选标题、3–6 个关键词、开篇、若干带小标题的正文段落（含照片 ID）、结语、给 2027 年的寄语、朋友圈文案。
- 提示词要求：只使用用户提供的事实、不虚构人物 / 事件 / 地点 / 对话；素材少就写短；允许遗憾与迷茫；不强制正能量；不描述没有说明的照片；每张照片最多出现一次。
- AI 返回后服务端会再次清洗：补齐异常缺字段、过滤不存在的照片 ID、去重并保证每张照片只出现一次。
- 本机还会把封面照片从正文段落里移除，确保封面 + 正文中每张照片最多使用一次。

### 隐私设计

- 不收集姓名、邮箱、手机号，不注册账号，不建作品库。
- 照片的预览、压缩、排序、排版和导出全部在浏览器里完成；照片存浏览器 IndexedDB，文字草稿存 localStorage。
- 可以关闭自动保存，也可以一键清空全部本地数据。
- 服务端不记录生成输入和成稿正文到日志。只有主动发布的快照在 SQLite 保存。
- 整篇生成会转发素材、问答、事件、照片文字信息与写作设置。单段重写只发送当前小标题、正文（包括手动修改）和写作设置。服务端拒绝旧的整篇重写请求体。DeepSeek 可能按其隐私政策处理和保留数据。
- 第三方 AI 隐私政策：[DeepSeek 隐私政策（2026-02-10 更新）](https://cdn.deepseek.com/policies/zh-CN/deepseek-privacy-policy.html)。

---

## 技术栈

| 层 | 选择 |
|---|---|
| 前端 | React 19 + TypeScript + Vite 8 |
| 样式 | 手写 CSS（纸感、胶片、三套模板 CSS 变量） |
| 后端 | Node.js + Express 5 + SQLite（生成、快照与静态文件） |
| AI | DeepSeek `deepseek-flash`（关闭思考模式），JSON mode，服务端 Key |
| 草稿 | localStorage + IndexedDB（手写轻量封装） |
| 图片处理 | 浏览器 Canvas；HEIC/HEIF 用 `heic2any` 懒加载转换 |
| 导出 | 浏览器 Canvas 2D 自绘长图 / 分享卡片（1080px 宽，JPEG） |
| 部署 | Render 免费 Docker 托管（`render.yaml`），或 Docker Compose + Caddy（自动 HTTPS） |
| 测试 | Node 内置 test runner + playwright-core（Edge） |

---

## 目录结构

```text
annual-summary-2026/
  server/               AI 代理、提示词、校验、清洗、限流
    app.mjs             Express 应用（安全响应头、CORS、静态资源）
    ai.mjs              DeepSeek 调用、错误映射、用量日志
    prompts.mjs         系统提示词、完整生成 / 单段重写提示
    facts.mjs           实验用的分类摘录与出处核对
    shares.mjs          被动读取、主动发布及撤销
  eval/                 虚构用例、对照结果、初审与盲评表
    validate.mjs        请求校验与长度限制
    sanitize.mjs        AI 输出结构清洗与照片去重
    mock.mjs            仅开发用的模拟生成
    rateLimit.mjs       内存频率限制（哈希 IP）
  src/
    components/         Landing、五步页面、弹窗、报告排版等
    lib/                图片压缩、IndexedDB、AI 客户端、Canvas 导出等
    state/              草稿状态、自动保存、UI 提示 / 确认框
    styles/             base / landing / wizard / report / templates / overlays
    data/options.ts     问题、风格选项、常量
    types/              共享类型
  public/               首页展示照片、favicon
  tests/
    server/             校验 / 清洗 / 限流单元测试
    e2e/                Playwright 端到端测试与截图
  Caddyfile
  docker-compose.yml
  Dockerfile
  render.yaml           Render 免费 Web Service 部署配置
```

---

## 本地运行

### 环境

- Node.js 22.13+ 或 24 LTS（使用内置 `node:sqlite`）
- npm
- 使用真实 AI 时需要 DeepSeek API Key；也可以先用 `MOCK_AI=1` 调试界面

### 安装与开发

```bash
cd annual-summary-2026
cp .env.example .env
# 编辑 .env：填入 DEEPSEEK_API_KEY；只想看界面可设 MOCK_AI=1
npm ci
npm run dev
```

- 前端开发地址：<http://localhost:5173>
- API：<http://localhost:8787>（Vite 已代理 `/api`）
- 生产构建与本地预览：

```bash
npm run build
npm start
# http://localhost:3000
```

> `MOCK_AI=1` 只用固定模拟内容，**公开部署必须设为 0**，并确认启动日志显示 `ai=deepseek`。生产模式下误开 mock 时启动日志会给出警告。

### 环境变量

见 [`.env.example`](.env.example)。关键项：

- `DEEPSEEK_API_KEY`：只在服务端使用，不进入前端构建。
- `DEEPSEEK_MODEL`：默认 `deepseek-flash`（DeepSeek 2026 年官方模型名；旧名 `deepseek-chat` 可能不再可用）。
- `MOCK_AI`：`1` 为本地模拟；`0` 为真实调用。
- `TRUST_PROXY`：在 Caddy / Nginx 后设为 `1`（Docker Compose 已设置），直接暴露 Node 时保持 `0`。
- `PER_IP_WINDOW_LIMIT` / `PER_IP_WINDOW_MS` / `PER_IP_DAILY_LIMIT` / `GLOBAL_DAILY_LIMIT`：成本保护。
- `AI_TIMEOUT_MS`：服务端等待 AI 的超时时间（默认 120 秒）。
- `DOMAIN`：仅 Docker Compose + Caddy 使用，填写指向服务器的域名（不含 `https://`）。
- `HOST`：监听地址，默认 `0.0.0.0`。Render / Docker 不用改；仅在本地做 IPv6 隧道调试时可设为 `::`。

限流计数保存在单进程内存中，重启服务会重置；当前按单实例设计。分享快照需要独立的持久化存储。

---

## 测试

### 课程答辩与事实核对

- [实验结果与计数口径](eval/REPORT.md) 和 [离线人工盲评表](eval/review.html) 均可直接查看。下载后在浏览器打开 HTML，逐篇核对并导出 CSV。现有数字来自 Codex 初审，人工分需独立评阅。
- `npm run eval:facts` 离线验证 4 组素材。`npm run eval:facts -- --live` 读取服务端配置，分步写入 `eval/results/`。已有结果会被跳过，避免重复计费。若需另跑一轮，请先将整个结果目录另行归档。一次完整评测最多调用模型 12 次。
- 对照组沿用线上单次写作。实验组先按来源逐字摘录并标注时态，核对引文后再写作。摘录来自原文也可能遗漏上下文或被错误分类。线上仍使用单次写作。
- `node eval/report.mjs` 根据该次八篇输出与 `eval/annotations.mjs` 的标记生成报告及盲评表。换一轮输出后，应重新标注并更新结论，不能沿用旧分数。

### 单元测试

```bash
npm run test:unit
```

覆盖：请求校验、输入长度上限、AI 输出清洗（补标题、关键词数量、照片去重 / 补位、容错字段名）、单段输出清洗、IP 窗口 / 日限额 / 全局限额 / UTC 跨日重置。

### 端到端测试

安装 Edge 后运行 `npm run build` 和 `npm run test:local`。脚本启动临时本机服务，强制使用模拟 AI 和内存数据库，并运行以下测试。

- 音乐播放、暂停与退出、事件与兴趣图、拆信、导入摘要、最小化重写请求、预览和撤销、访客访问和链接撤销。

- 桌面端完整链路：上传 5 张照片 → 拖拽排序 → 封面 / 时间 / 地点 / 关联 → 选择风格 → 勾选说明 → 生成 → 编辑标题 → 单段重写 → 移除 / 替换照片 → 切换三种模板 → 复制全文 / 朋友圈 → 导出长图 + 分享卡片 → 刷新后恢复草稿 → 整篇重新生成 → 关闭自动保存 → 清空本地数据。
- 移动端视口（390×844）完整链路与长图导出，并断言没有横向溢出。
- 错误处理：空白输入在前端被拦截且不发起请求；模拟 AI 返回 503 时显示错误、保留输入。
- HEIC：`tests/e2e/heic.mjs` 上传一个 HEIC 文件，验证浏览器端转换后能正常加入照片列表。

单独运行 HEIC 测试（需要服务运行在 3100 端口、本机有 Edge）：

```bash
npm run test:heic
```

启动被测服务（建议 mock，不消耗真实 AI 额度）：

```powershell
# PowerShell 示例
$env:MOCK_AI="1"; $env:PORT="3100"; npm start
```

另一个终端：

```bash
BASE_URL=http://127.0.0.1:3100 npm run test:e2e
```

截图与导出的测试图片会写到 `tests/e2e/artifacts/`（已被 `.gitignore` 忽略）。在 Windows 上执行 E2E 时，如果 Edge 在沙箱环境中无法启动，需要给测试进程正常的桌面 / 浏览器启动权限。

> 真实 DeepSeek API 的生成质量、延迟与 Key 配置需要在填入真实 Key 后再做一次人工验收；自动化 E2E 使用 `MOCK_AI=1`，不会消耗线上额度。

真实 API 冒烟测试（会消耗真实额度）已经单独封装：

```bash
# 先用真实 Key 启动服务（MOCK_AI=0），再运行：
BASE_URL=http://127.0.0.1:3000 npm run test:real
```

脚本会真实生成一篇总结，检查标题、关键词、段落和照片只使用一次，然后用 UI 触发一次真实“单段重写”。开发阶段已用有效 Key 跑通该流程。

---

## 更新现有网站

先合并远端更新，运行 `npm run build`、`npm run test:unit` 和 `npm run test:local`。将验证后的版本推送到 `origin/main`。在原有 Render 服务确认部署，核对健康检查中的 `commit` 与 `git rev-parse HEAD`。若使用公开仓库 URL 且未关联 GitHub 账号，需在同一服务选择 **Manual Deploy → Deploy latest commit**。详见 [Render 部署说明](https://render.com/docs/deploys)。

网站地址固定。免费实例使用临时文件系统，个人年报分享链接最长有效 7 天，休眠、重启或更新时可能提前失效。建议同时保存长图。浏览器草稿不受服务重启影响。详见 [Render 免费实例说明](https://render.com/docs/free)。

## 首次部署其他实例（Render 免费托管，长期 HTTPS）

适用：没有云服务器，但想要一个不依赖自己电脑开机的长期 HTTPS 链接。Render 免费 Web Service 会自动提供 `https://<service>.onrender.com`；免费实例约 15 分钟无访问会休眠，下一次访问需要等待冷启动（可能几十秒），适合课程作业。

准备工作：

1. 一个 GitHub 账号，以及一个包含本项目的仓库（`main` 分支，不要把 `.env` 推上去）。
2. 一个 Render 账号（可以直接用 GitHub 登录）。

步骤：

1. 在 GitHub 新建仓库 `annual-summary-2026`，将本项目推送上去。本目录已经包含 `render.yaml`。
2. 登录 Render → **New +** → **Blueprint**（或 **Web Service**），连接该仓库。
3. Render 会读取 `render.yaml`。在创建界面填写 `DEEPSEEK_API_KEY`；它标记为 `sync: false`，不会被写入仓库。
4. 确认 Web Service、Runtime Docker、Free plan、Singapore 区域，然后点击 Deploy。
5. 构建完成后访问 `https://<service-name>.onrender.com/api/health`，确认 `ok` 和 `aiConfigured` 均为 `true`。后者仅表示已配置非模拟模型密钥，不检查余额和密钥有效性。

说明：

- `render.yaml` 已配置 `MOCK_AI=0`、`TRUST_PROXY=1`、`deepseek-flash` 和较保守的每日调用上限。
- Render 通过 HTTPS 反向代理到容器，容器监听平台注入的 `PORT`；Dockerfile 的健康检查会读取该端口。
- 免费实例休眠后首次打开较慢；如果作业要求随时秒开，需要使用付费实例或一台常开的云服务器。
- 绝对不要把 `.env` 或 API Key 推到 GitHub；Render 中只填写密钥环境变量。
- 如果 Render 的 Blueprint 因配置字段变化无法构建，可以改用 **New + → Web Service** 手动选择 Docker、Plan Free，再逐项填同样的环境变量。

## 部署（Docker Compose + Caddy，HTTPS）

适用：一台有公网 IP 的 Linux 云服务器，能安装 Docker / Docker Compose，安全组放行 **80** 和 **443** 端口，并有一个解析到该服务器的域名。

1. 将项目上传到服务器（整个目录，不需要 `node_modules`、`dist`）。
2. 在服务器上创建 `.env`：

   ```dotenv
   DEEPSEEK_API_KEY=sk-...
   DEEPSEEK_BASE_URL=https://api.deepseek.com
   DEEPSEEK_MODEL=deepseek-flash
   MOCK_AI=0
   DOMAIN=2026.example.com
   ```

   其余频率、超时配置使用默认值即可。**不要把 `.env` 提交到 Git。**

3. 启动：

   ```bash
   docker compose up -d --build
   ```

   - Caddy 会自动申请 / 续期 HTTPS 证书；首次启动需要域名解析已生效、80/443 可从公网访问。
   - 应用容器只在内网暴露 3000；公网只由 Caddy 提供 HTTPS。
   - 查看日志：`docker compose logs -f app`（只包含请求元数据与 AI token 用量，不包含你的输入内容）。
   - 健康检查：`https://你的域名/api/health` 应返回 `{"ok":true}`。

4. 更新代码后：

   ```bash
   docker compose up -d --build
   ```

### 没有域名 / 服务器在中国大陆

- 中国大陆服务器用域名走 80/443 通常要求 ICP 备案；没有备案时，可以选择海外服务器，或先按下面的「不带 HTTPS 的临时检查」在本地 / 内网验证。
- 没有自己的域名时，可以用把服务器 IP 编码进域名的临时域名（如 `你的IP.sslip.io`）配合 Caddy 申请证书；这依赖第三方 DNS 服务，仅适合临时给同学使用，正式使用建议自有域名。
- 如果 80/443 被限制、域名没有备案，可考虑 Cloudflare Tunnel 等方式把本地 3000 端口暴露为 HTTPS；这种方式需要额外维护隧道进程，不在本仓库的自动化配置范围内。

### 不用 Docker 的临时检查

```bash
npm ci
npm run build
PORT=3000 npm start
```

此时是 HTTP；可以用于本机或内网验证，但正式分享给同学请放在 Caddy / 其他 HTTPS 反向代理之后，并将 `TRUST_PROXY` 设为 `1`。若用 Nginx，请把 `proxy_read_timeout` 至少设为 180 秒（AI 生成请求可能等待较久）。

### 没有服务器时的临时 HTTPS 演示（仅供课程演示 / 临时试玩）

如果还没有云服务器，只是先给同学试用，可以临时用本机 + SSH 隧道生成 HTTPS 链接。这种方式依赖第三方隧道服务和本机持续运行，不是永久部署：

```bash
# 终端 1：在本机启动生产服务（需要先 npm run build）
# 设置 TRUST_PROXY=1 以在隧道后正确识别客户端 IP
PORT=3000 TRUST_PROXY=1 npm start

# 终端 2：启动隧道，命令会输出一个 https 地址
ssh -T -o ServerAliveInterval=30 -R 80:127.0.0.1:3000 nokey@localhost.run
```

Windows PowerShell 可先执行：

```powershell
$env:PORT="3000"; $env:TRUST_PROXY="1"; npm start
```

- 电脑必须保持开机、不休眠，并且服务与隧道都不要关闭；关闭后链接失效。
- localhost.run 免费版域名可能轮换、有带宽限制；Cloudflare Quick Tunnel 也可以作为备选（部分网络下可能被限流）。
- **不要**把老师 / 团队共享的 API Key 放在公开站点上，除非已经得到明确许可，并把 `GLOBAL_DAILY_LIMIT` 等额度调低。个人 Key 也建议在 DeepSeek 控制台设置消费上限。

### API 费用参考（2026-12 官方价）

以 DeepSeek 官方 [模型 & 价格页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 为准：`deepseek-flash` 按 token 计费；峰值时段（北京时间工作日 9:00–12:00、14:00–18:00）输入（缓存未命中）2 元/百万 tokens、输出 8 元/百万 tokens，空闲时段半价。本项目已关闭思考模式（见 [Thinking Mode](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/)），正常一次年度总结通常预计在几分钱量级，具体取决于输入长度、篇幅、重试与峰谷时段。

**20 元**对课程演示和小范围朋友使用通常足够，**50 元**更宽裕；Key 本身免费，费用按实际用量从充值余额中扣。最低充值金额、赠送余额和当期价格以 DeepSeek 平台页面及账单为准。

### AI 成本控制建议

- 在 DeepSeek 控制台设置消费上限 / 余额提醒。
- 按站点规模调整 `PER_IP_*` 和 `GLOBAL_DAILY_LIMIT`；当前默认值适合小范围分享。
- 限流只统计有效请求；AI 失败也会消耗一次调用额度。非法请求不会消耗额度。
- 服务是单实例内存限流，重启后计数清零；如果以后横向扩容，需要把限流状态放到共享存储（当前未实现）。

---

## 安全与隐私要点

- **没有账号**：不收集用户身份信息，没有登录和公开主页。
- 照片在本机压缩、排序和导出。仅勾选公开照片并确认创建链接时上传压缩副本。\n- **AI 输入范围明确**：生成前显示发送范围并需要主动勾选确认；照片文件、图片 URL 都不会发送。
- **服务端校验**：生成请求体 256KB 上限、整篇输入 20–12000 字符、照片 ≤ 20 个 ID、输出 schema 清洗、未知照片 ID 丢弃。
- **提示词注入防护**：系统提示词明确忽略素材中任何试图修改规则或格式的指令。
- **安全响应头**：CSP、X-Frame-Options、Referrer-Policy、Permissions-Policy 等；在 HTTPS 下追加 HSTS。
- **频率限制**：单 IP 滑动窗口 + 单 IP 日限额 + 全站日限额；限流器以每进程随机盐哈希 IP，不存原始 IP。
- **本地数据控制**：可关闭自动保存；`草稿 → 清空全部本地数据` 会移除 localStorage 草稿、IndexedDB 照片、链接管理凭证和自动保存设置。
- **第三方 AI 告知**：隐私弹窗与《DeepSeek 隐私政策》链接里说明，DeepSeek 可能按其政策处理与保留数据，本站无法控制其政策。

---

## 已知限制与未做项

- **PDF 导出**：按要求优先完成核心链路，未实现 PDF。
- **跨设备草稿**：没有账号；草稿只在当前浏览器的 localStorage + IndexedDB 中，清 cookie / 换设备 / 清除站点数据后不可见。
- 没有公开作品库或跨设备的分享管理。请妥善保护分享链接及本地撤销凭证。
- **分享卡片的样式**：随视觉模板变化，但不包含正文段落；只包含封面、标题、关键词和少量装饰性文字。
- **HEIC 支持**：通过 `heic2any` 在浏览器端转换；极少数设备 / 格式仍可能无法读取，届时会提示用户先转为 JPG。
- **系统字体差异**：导出使用系统中文字体（宋体 / 楷体类），不同系统上字形会有轻微差异。
- **长图尺寸**：基础宽度 1080px；如果内容特别长，会自动按比例缩小以适配移动端 Canvas 的尺寸限制。
- **AI 返回异常**：如果模型返回的结构严重不完整，会显示可重试的错误提示，不会丢失本机输入；极少见情况下会需要重新生成。
- **单实例限流**：多副本或 Serverless 部署需要额外的共享限流；当前 Docker 方案按单实例设计。
- **审核与举报**：这是给朋友小范围使用的轻量站点，没有内容审核后台或举报系统；公开大规模运营前需要另行评估合规要求。

---

## 设计说明

首页和互动年报使用海边列车与灯塔夜景，详见[插画与生成提示](docs/visuals.md)。\n\n- 三套模板在颜色之外，分别改变了标题字体、图片裁切比例与边框、照片列数、段落间距、页脚和分隔线。

> 页面中的展示照片由 AI 生成，仅用于营造氛围；不会出现在用户的年度总结里，也不会被当作示例内容提交给 AI。
