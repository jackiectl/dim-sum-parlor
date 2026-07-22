# CLAUDE.md — site-3d (Dim Sum Parlor)

3D 站. 上层 `personal_website/CLAUDE.md` 和全局 `~/.claude/CLAUDE.md` 自动加载, 这里不重复,
只写本仓库特有的. 冲突时以本文件为准.

- **仓库**: `jackiectl/dim-sum-parlor`. `upstream` = `henryjeff/portfolio-website`.
- **域名**: `jackiectl.com` (未买). 先部署 Vercel, 拿到域名后在 Vercel 后台绑定, **代码不用改**.

## 0. 分支模型 ★ 用户 2026-07-11 定的

**两条长期分支, 一个阶段一条. 没有 `master`** (本地 `master` 已改名为 `monitor`, 远端从来没有 master).

| 分支 | 内容 | 状态 |
|---|---|---|
| **`monitor`** ← 默认分支 | 阶段一: Henry 的 90 年代房间 + 我们自己的 DSP-OS 桌面 | ✅ 已 push (`4bcb7d7`), tag `v1-monitor` |
| **`dim-sum`** | 阶段二: Ramen-Shop 式的点心茶楼 | 从 `monitor` 开出, 目前内容相同, 等改造 |

用户明确说 **"Vercel 切换分支部署就按几下按钮"**, 所以不采用"master=线上 + feature 分支"的常规模型.
→ **Vercel 的 Production Branch 由用户手动切**. 现在指向 `monitor`; 点心店做好了就切到 `dim-sum`.
→ **两条分支不需要互相 merge**. 阶段二是重做场景, 不是渐进改动.
   但 `src/inner/` (DSP-OS) 和 `src/data/profile.json` (内容层) 是**共用资产**, 值得从 `monitor` cherry-pick 过去.

---

## 1. 阶段一已完成 (2026-07-11, commit `b9419c8`)

Henry 的 3D 房间 + **我们自己写的 DSP-OS** 内嵌终端. 品牌/文案/贴图全部换成用户的.

### 三个压缩包的结论 ★ 别再重查

用户在 `pw-cache/` 放了三个 zip (`sandbox/uploads/` 下已解开):

| zip | 真身 | LICENSE (2026-07-11 经 GitHub API 现场核实) |
|---|---|---|
| `monitor-mstr.zip` | `henryjeff/portfolio-website` | **MIT ✅** — 且与本仓库 `src/` 逐字节相同, **冗余** |
| `inside-monitor.zip` | `henryjeff/portfolio-inner-site` | `license: null`, 无 LICENSE 文件. issue #4 求 MIT, **作者从未回复** ❌ |
| `rms.zip` | `enderh3art/Ramen-Shop` | `license: null` + `package.json` 写死 `UNLICENSED` ❌ |

**用户口径 (原话)**: "没有 license 也可以弄的呀, 我又不做什么商业用途" → 被劝阻后接受了
**"看他的代码、学他的代码, 不直接复制"**. 这是当前的工作约定:

- ✅ **读**这两个仓库 (GitHub ToS 给 view 权限, zip 就在 scratch 上, 随便读, 随便学结构)
- ❌ **不把它们的文件拷进任何会 push 的仓库** (= 未经授权的再分发, 铁律 0)
- 📮 **未办**: 给 Henry (`henryheffernan@gmail.com`) 发邮件要 inner-site 授权.
  他 2024-06-24 才给 portfolio-website 补了 MIT (`c53c5a5`), **说明他是会回应的人**, 值得一问.
  Jesse (Ramen-Shop) 两年没回过 license 请求, 别指望.

### 显示器里放什么 —— 已解决

Henry 的 `MonitorScreen.ts` 原本硬编码 `iframe.src = 'https://os.henryheffernan.com/'`
(即 inner-site, 无许可证). **已换成 `os/index.html`** —— 我们自己写的 **DSP-OS**.

🔴 **关键约束: 内嵌页面必须同源, 且必须主动 postMessage**.
iframe 里的事件不会冒泡到父页面, 所以"鼠标移到屏幕上镜头就推近"这个交互, 靠的是
**内嵌页把 mousemove/mousedown/mouseup/keydown/keyup 用 `window.parent.postMessage` 发回来**
(消息格式由 MIT 那侧的 `MonitorScreen.ts:150` 决定). 这段桥在 `src/inner/index.html` 的
inline script 里, **删了镜头交互就死**. `<base target="_parent">` 也不能删, 否则链接在 CRT 里打开.

→ 因此**不能**直接 iframe `jackiectl.github.io` (跨源 + 它不发 postMessage).

---

## 2. 本仓库结构 (相对上游的改动)

```
src/
├── inner/            ★ 新增 —— DSP-OS, 我们自己的代码. webpack 第二入口 → /os/index.html
│   ├── index.html    postMessage 桥 + <base target="_parent">
│   ├── inner.tsx     CRT 终端 UI. 6 节, 键盘 1-6/↑↓, hash 深链 (/os/#research)
│   └── inner.css     绿磷光配色
├── data/profile.json ★ 新增 —— 内容源 (铁律 B). 从 ../profile-readme/data/profile.json 拷来
tools/
├── sync-profile.js   `npm run sync-profile` 重新拷一份 (Vercel 只 clone 本仓库, 所以必须是拷贝不是软链)
└── repaint_credits.py 重画烘焙贴图里那张 credits 海报 (见下)
vercel.json           outputDirectory = public/
```

**已删**: `server/` (Henry 的 nodemailer 联系表单, 里面写死他的 gmail), `buildspec.yaml` (他的 AWS).

### 🔴 烘焙贴图里藏着他的名字

`static/models/Decor/baked_decor_modified.jpg` (4096², 实际加载的那张) 的左上角
**烘焙了一张挂在墙上的 credits 海报, 写着 "Henry Heffernan Showcase 2022"**.
已用 `tools/repaint_credits.py` 重画 (仍然 credit Henry, MIT 要求). 原图备份在
`pw-cache/assets-src/baked_decor_modified.ORIGINAL.jpg`.
**以后再动贴图, 先看一眼有没有别人的名字.**

---

## 3. 本机工具链的坑

- `module load node.js/22.14.0`
- 🔴 **`npm run build` 会被 OOM kill (exit 137/143)**. 登录节点有 per-process 内存限额,
  webpack + source map + 113 MB 静态资源撑爆. 解法: `NODE_OPTIONS=--max-old-space-size=3072`.
  **dev server 和 build 不要同时跑.**
- 🔴 **TS 4.6 (Henry 锁的) 解析不了 2026 年的 `@types/node`** —— 50 个 parse error, 全在
  `ffi.d.ts`. 已在 `src/tsconfig.json` 修: `"types": []` 踢掉 ambient node 类型,
  并显式 `"lib": ["ES2020","DOM","DOM.Iterable"]` (否则 `Object.entries` 报错, 之前是
  `@types/node` 顺手补的).
- 🔴 **"3D 场景在登录节点上截不了图" 这条已被推翻 (2026-07-22).** 旧结论只对 **Firefox** 成立:
  `firefox --headless` 在无 X server / 无 GPU 的登录节点上拿不到 WebGL, 截出来纯黑.
  **Playwright 的 Chromium 可以** —— 它带 SwiftShader 软件渲染, 不需要 GPU. 实测完整渲染出
  3D 房间和 CRT, 控制台 0 error (只有 "GPU stall due to ReadPixels" 性能警告, 无害).
  → `docs/screenshot-*.jpg` 就是这么截的. 步骤:
  1. `npm run build` 已有产物时直接 `cd public && python3 -m http.server <port>` (不用起 dev server)
  2. Playwright: navigate → 点 `START` → 等 ~12s 让开场镜头走完 → 截图
  3. **有两道门**: 先 `START` 按钮, 再 "Click anywhere to begin". 第二道点不动 ——
     `#css` 那层 CSS3D 会 intercept pointer events, 要用 `browser_evaluate` 往
     `#webgl canvas` 直接 dispatch `pointerdown/mousedown/pointerup/mouseup/click`.
  4. 存图用 **JPEG 不要用调色板 PNG**: 场景是大面积平滑灰度渐变, 量化成 192 色会满屏颗粒.
     1200px 宽 / quality 90 → ~120 KB, 肉眼无损.
  ⚠ DSP-OS 是纯 DOM, Firefox 也能截; 但截图和 `.content` 的 0.18s 淡入有**竞态**, 偶尔
  截出空白内容区 —— 不是 bug, 重截一次即可. (同理: 上游 stats 卡有 0.8s 淡入, 截图会全白.)
- 看图要 PIL: venv 在 `pw-cache/venv-img/`. 中文字体: `/usr/share/fonts/google-droid/DroidSansFallback.ttf`.

---

## 4. 阶段二 (未开始)

Ramen-Shop 式的点心店 —— 见上层 `CLAUDE.md` §3/§4 的元素映射表.
**Ramen-Shop 的代码不能进这个仓库** (UNLICENSED, 铁律 0), 只能读 `pw-cache/sandbox/uploads/rms/` 学结构.
好消息: 两边的引擎骨架都是 Bruno Simon 的 Three.js Journey 模板, 从 Henry 这边出发拿到的架子一样.

DSP-OS 和 `profile.json` 数据层在阶段二**可以留着** (显示器可以变成茶楼里的一块屏/水牌).
