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
- 🔴 **`node_modules` 软链到 scratch 时, scratch 上的目标目录必须叫 `node_modules`.**
  2026-07-12 踩过: 目标叫 `pw-cache/site-3d-node_modules/` → **webpack 起不来, MODULE_NOT_FOUND**.
  原因: Node 先 realpath 掉软链, 再逐级向上找**名叫 `node_modules`** 的目录. realpath 后是
  `/pw-cache/site-3d-node_modules/webpack/bin/`, 它向上找 `/pw-cache/site-3d-node_modules/node_modules/`
  —— 名字对不上, 兄弟包全部解析失败.
  → 正确布局: **`pw-cache/site-3d/node_modules/`**, 软链 `site-3d/node_modules` 指过去.
  (上层 CLAUDE.md 铁律 C 的表里写的 `site-3d-node_modules/` 是**坏的**, 已按此修正.)

### ★ 3D 场景在登录节点上**能**截图 (2026-07-12 推翻旧记录)

早期记的 "无 X server / GPU, headless Firefox 拿不到 WebGL, 截出来纯黑" —— 现象对, **归因错**.
**瓶颈从来不是 GPU, 是缺 X server**: Firefox 走 GLX, 必须连 X. 所以 `salloc` 一个 GPU 节点
**也没用** —— 计算节点同样没有 X server, 而且 CUDA 不是 OpenGL context.

两条都验证过, 纯 CPU, 登录节点上直接跑:

| 办法 | 命令 | 拿到什么 |
|---|---|---|
| Xvfb + Firefox | `LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe xvfb-run -a firefox --headless --screenshot out.png <url>` | WebGL 2.0 / llvmpipe. 但 `--screenshot` 在 load 事件就截, **等不了 three.js 渲完**, 也点不了按钮 |
| **Chromium SwiftShader** ★ 用这个 | `node tools/shoot.js` | 连 Xvfb 都不用. 能等、能点、能抓 console, 还能驱动相机切机位 |

**`tools/shoot.js`**: puppeteer + Chromium(SwiftShader CPU 光栅化). 起 dev server 后跑:
```bash
npx webpack serve --config ./bundler/webpack.dev.js --port 8099   # 注意: 只绑外网 IP, 不绑 localhost
node tools/shoot.js --zones hall,cart,menu,counter,table          # → tools/blender/preview/gl-*.png
```
它顺带把 **mesh 数 / 热点 / 推车页数 / 每张卡的标题 / console 错误 / 404** 全打出来 —— 是当前的冒烟测试.

- **puppeteer 和 Chromium 装在 scratch, 不进 `package.json`** (`pw-cache/shot-env/` + `pw-cache/puppeteer-cache/`, 568 MB).
  进了 devDependencies 的话, Vercel 每次部署都要下 170 MB 浏览器来构建一个静态站.
- **`?autostart`**: loading 屏自己走进去 (headless 没人点按钮). `?debug` / `?autostart` 会把
  `window.Application` 挂出来, 供 shoot.js 驱动相机.
- DSP-OS 是纯 DOM, 本来就能截 (`firefox --headless --screenshot`).
  ⚠ 截图和 `.content` 的 0.18s 淡入动画有**竞态**, 偶尔截出空白内容区 —— 不是 bug, 重截一次即可.
- 看图要 PIL: venv 在 `pw-cache/venv-img/`. 中文字体: `/usr/share/fonts/google-droid/DroidSansFallback.ttf`.

---

## 4. 阶段二 · 点心茶楼 (进行中, 2026-07-12 起)

**骨架已经跑通, 剩下的全是美术.** Ramen-Shop 的代码一行没进仓库 (铁律 0), 只读
`pw-cache/sandbox/uploads/rms/` 学了它的**做法**.

### 已完成

| 件 | 在哪 | 说明 |
|---|---|---|
| **茶楼几何** | `tools/blender/parlor.py` → `static/models/Parlor/parlor.glb` (0.54 MB) | 113 个 mesh, **全脚本生成**. 改布局 = 改 `LAYOUT` 常量, 不用手动建模 |
| **场景** | `src/Application/World/Parlor.ts` | 按名字索引 mesh. Henry 的卧室 (3 个 glb + 3 张 4K 烘焙图, ~113 MB) **已从 sources.ts 全部移除** |
| **交互** | `src/Application/World/Interactables.ts` | raycast + hover + 点击. 6 个热点 |
| **内容** | `src/Application/World/Content.ts` | **CanvasTexture 运行时从 `profile.json` 画字** (铁律 B) |
| **机位** | `src/Application/Camera/CameraKeyframes.ts` | 6 个 zone. 坐标直接从 `parlor.py` 的 `VIEWS` 换算 |
| **截图** | `tools/shoot.js` | 见 §3 |

### 🔴 坐标系 (最容易搞错的一条)

glTF 导出把 Blender 的 Z-up 转成 Y-up: **Blender `(x, y, z)` → three `(x, z, -y)`. 深度轴取反.**
→ 在 three 里 **大门在 -Z, 吧台在 +Z**, 和 Blender 里读起来正好相反.
单位 mm (`parlor.py` 用米建模, 导出前 root scale ×1000).

`parlor.py` 的 `VIEWS` 和 `CameraKeyframes.ts` 的 `keys` 是**同一批机位**的两种坐标.
→ 在 Blender 渲染里认可的角度, 换算一下就是线上的角度. 别让两边漂移.

### 元素映射 (已落地)

| 物件 | mesh | 承载 | 现状 |
|---|---|---|---|
| 点心推车 | `cart` / `cartBasketLid0-2` | **research** (5) + coming_soon (2) | ✅ 自动分 **3 页**, 一车 3 笼. 加项目 = 加一条 JSON |
| 水牌 (侧墙) | `menuBoard` / `menuFace` | bio / skills / experience / timeline | ✅ 全部 CanvasTexture |
| 茶壺 | `teapot` / `teapotLid` | Contact | ✅ 点了掀盖 + `mailto:` |
| 靚湯 | `soupPotLid` | **Publications** | ✅ 现在空的, 写 "In preparation" (铁律 B ④) |
| 報紙架 | `rackPaper0-2` | → 2D 站 | ✅ `window.open` |
| 麻雀檯 | `mahjongTop` | Credits | ⬜ 只有热点, 还没内容 |
| 蒸笼塔 | `steamer0-6` | `.sum(dim=-1)` 的梗 | ✅ 几何在, 还没写字 |
| 霓虹 | `neonDimSum` / `neonSumDim` | 招牌 | ⚠️ 只是发光方块, **没有 bloom, 不像霓虹** |

### ⬜ 下一步 —— 全是美术, 骨架不用再动

1. **配色/材质**: 现在是灰模色板 (`parlor.py` 的 `PALETTE`), 一片苍白, 像宜家展厅不像茶楼.
   要暖木色 + 蒸汽 + 红金.
2. **烘焙**: 现在是 three 里三盏 PointLight 实时打光, 又平又假. 走 Blender Cycles 烘焙 →
   一张 lightmap + `MeshBasicMaterial` (Henry/Ramen 都是这么干的, `BakedModel.ts` 现成).
3. **Bloom**: 霓虹要辉光. Ramen 用的是 selective bloom (mesh 进 layer 1 + `EffectComposer`).
4. **真几何**: 虾饺/烧卖/叉烧包. 参数化建不出来 → 走 CC0 (Sketchfab / Poly Haven) 再脚本组装.
5. 蒸汽粒子 (`CoffeeSteam.ts` 是现成的, 上游写好的).
6. 麻雀檯的 Credits 内容.

### 与 monitor 分支的关系

**不 merge.** 阶段二是重做场景, 不是渐进改动.
DSP-OS (`src/inner/`) 在 dim-sum 分支**还留着** (webpack 第二入口, `/os/index.html` 仍会构建),
但**茶楼里没有任何东西指向它** —— 没有 CRT 了. 要么以后当茶楼里的一块屏, 要么删掉.
`src/data/profile.json` 是两条分支的**共用内容源**, 谁改了都该同步过去.
