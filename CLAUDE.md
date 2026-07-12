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

### 🔴 glTF **不把 object scale 烤进顶点** —— 要尺寸必须用 world scale

`parlor.py` 的 `box()` 是靠 `obj.scale = size` 来定尺寸的. 导出时这个 scale 作为 **node 的 TRS**
出去, **不会** apply 到 mesh data (`export_apply=True` 只 apply modifier, 不 apply transform).

→ 在 three 里 `mesh.geometry.boundingBox` 是个**单位立方体**, 真实尺寸散在整条 transform 链上:
物体自己的 `1.4 x 0.4` × parlor root 的 `1000`.

```ts
mesh.getWorldScale(v);              // ✅ 1400 mm
box.getSize(s).multiply(v);
// mesh.scale 单独用 ❌ → 1.4, 差 1000 倍
```

2026-07-12 踩过: 霓虹招牌被算成 **1.4 mm**, canvas 开成 **2×0 像素** —— 字不是"太淡"或"位置不对",
是**根本没有地方可画**. 编译过, 运行不报错, 就是什么都看不见.

### 🔴 烘焙: `float_buffer=True` 是命门

**Cycles bake 写的是 raw linear radiance, 直接进 buffer, 不过 view transform.**
所以 AgX/Filmic 的高光滚降 (正是防止高光变白的那一步) **对烘焙完全无效**.

8-bit buffer 会在**写入时**就把 >1.0 的值 clip 掉, 等 `save_render()` 再做 tone map, 已经没东西可救了.
→ 症状: 大理石桌面 / 金属推车台面 **烤成一片死白**(它们正对吊灯, 高光超过 1.0).

```python
img = bpy.data.images.new("parlorBaked", size, size, float_buffer=True)   # ← 必须
...
scene.view_settings.view_transform = "AgX"
img.save_render(path)      # 32-bit 存着 overshoot, 这一步才把它压回 JPEG
```

**烘焙上 Slurm GPU 节点**: `sbatch tools/bake.sbatch [size] [samples]` (默认 2048 / 128, 约 15 分钟).
登录节点 CPU 跑 1024/16 要 **40 分钟** —— 太慢, 而且对共享节点不礼貌.
(注意区分: 烘焙**要** GPU (Cycles 走 CUDA, 不需要 X); 截 WebGL 图**不要** GPU, 要的是 X server —— 见 §3.)

### 🔴 烘焙之后的三个连锁反应

1. **场景里一盏灯都没有了**. 全是 `MeshBasicMaterial` + 一张 lightmap. 移动物体**不会改变它的光照**;
   新加的物体在重新烘焙前是"没有光"的.
2. **hover 高亮不能再用 `emissive`** —— `MeshBasicMaterial` **没有** emissive 通道, 改了静默无效,
   所有热点会悄悄不再发光. 改用 `color` (它会乘上 map). `Interactables.paint()` 两种材质都支持了.
3. **UV 被 `smart_project` 全部重排** → box 的面不再有干净的 `[0,1]`.
   所以任何要贴 CanvasTexture 的东西 (水牌 / 项目卡 / 霓虹的字 / Credits) 都**不能贴在原 mesh 上**,
   必须在它前面**另起一个 PlaneGeometry**. 这也是为什么 `Content.ts` 全程在建 plane.

### 🔴 霓虹: 辉光烘焙, 字不烘焙

霓虹管在 Blender 里 emit 9.0, 墙上/天花板那圈粉光是**烤进去的 bounce**, 必须保留.
但那么亮的管子在 8-bit JPEG 里**必然过曝成白色矩形** —— 店名会以"霓虹唯一不可能的颜色"呈现.
→ **管子本体在 three 里给暗色背板 (`NEON_BOARD`), 字用透明 CanvasTexture 另贴一个 quad.**
**Bounce from the bake, letters from here.**

### 元素映射 (已落地)

| 物件 | mesh | 承载 | 现状 |
|---|---|---|---|
| 点心推车 | `cart` / `cartBasketLid0-2` | **research** (5) + coming_soon (2) | ✅ 自动分 **3 页**, 一车 3 笼. 加项目 = 加一条 JSON |
| 水牌 (侧墙) | `menuBoard` / `menuFace` | bio / skills / experience / timeline | ✅ 全部 CanvasTexture |
| 茶壺 | `teapot` / `teapotLid` | Contact | ✅ 点了掀盖 + `mailto:` |
| 靚湯 | `soupPotLid` | **Publications** | ✅ 现在空的, 写 "In preparation" (铁律 B ④) |
| 報紙架 | `rackPaper0-2` | → 2D 站 | ✅ `window.open` |
| 麻雀檯 | `mahjongTop` | Credits | ✅ 台面上摊开一张 credits (credit Henry + Ramen). 有自己的机位, 俯视看 |
| 蒸笼塔 | `steamer0-6` | `.sum(dim=-1)` 的梗 | ✅ 几何在, 顶上冒蒸汽 |
| **點心** | `display{0-2}Piece*` | 虾饺 / 烧卖 / 叉烧包 | ✅ 吧台上 3 个**开口**蒸笼. 全参数化 (`har_gow` / `siu_mai` / `bao`), 没下任何模型 |
| 蒸汽 | — (`Steam.ts`) | 氛围 | ✅ 蒸笼塔 / 汤锅 / 推车上的笼都在冒 |
| 霓虹 | `neonDimSum` / `neonSumDim` | 招牌 | ✅ **點心** + **.sum(dim=-1)** 亮着, 辉光是烘焙的 |

### ★ 烘焙 (2026-07-12 完成) —— 场景里**一盏灯都没有**

three 侧是 **`MeshBasicMaterial` + 一张 lightmap** (`baked_parlor.jpg`, 0.55 MB), 零 light 对象.
吧台的阴影 / 灯下的暖光 / 霓虹打在天花板上的粉color 全是**烤进贴图的像素**.
`Parlor.ts` 里已经没有 `setLights()` 和 envMap 了.

```bash
sbatch tools/bake.sbatch          # 2048px / 128 spp, A40 上 12 分钟
sbatch tools/bake.sbatch 4096 256 # 更狠的
```

🔴 **这一步是真的要 GPU 的, 和"截图要不要 GPU"是两个问题, 别搞混**:
- **截图**: 要 **X server** (Firefox 走 GLX). GPU 节点也没 X → `salloc` GPU **没用**. 解法是 SwiftShader/Xvfb (见 §3).
- **烘焙**: Cycles 走 **OptiX/CUDA**, **完全不需要 display**, headless 计算节点直接跑.
  - 登录节点 CPU: 1024px / 16 spp → **40 分钟** (还占满 CPU, 不礼貌)
  - A40 (OptiX): 2048px / 128 spp → **12 分 34 秒** (~32 倍的活, 1/3 的时间)
- 🔴 **GPU 账号 (2026-07-12 实测修正, 旧记录是错的)**: `nmasoud_owned1` **能**提交到
  `spgpu` (A40) 和 `spgpu2` (L40S) —— "Neda 组没 GPU" 只对它自家 `arph` 分区成立,
  公共 GPU 分区照用. 反而 **engin1 不能用 spgpu2** (Invalid account/partition).
  drjieliu99 还能用 `gpu-rtx6000` (Blackwell 6000). **默认: nmasoud_owned1 + spgpu2**
  (L40S 新, 队短; A40 队常排到第二天), bake.sbatch 已改.

🔴 **不 join mesh.** Ramen 烤成 `ramenShopJoined` (1 mesh / 1 atlas / 1 draw call), 但我们
**按名字找 mesh** (`cartBasketLid0` / `teapotLid` / `soupPotLid`), **join 会把名字全抹掉, 热点静默失效**.
→ 114 个 object 全保留, 只是**共享一套 UV** (multi-object unwrap 一次 pack).
draw call 多一些, 值得.

### 🔴 烘焙踩的两个坑 (都是静默的, 不报错)

1. **hover 高亮死了**. 它改的是 `emissive`, 而 **`MeshBasicMaterial` 根本没有 emissive 通道** ——
   代码照跑, 就是什么都不发生. 现在改 `color` (它会乘到 map 上). 见 `Interactables.paint()`.
2. **霓虹烤糊了**. 亮到能打出那圈辉光的灯管, 会**冲破 8-bit JPEG 的上限**, 在图集里 clip 成
   **纯白方块** —— 店名被渲染成霓虹唯一不可能的颜色. 
   → **霓虹 mesh 不读烘焙贴图**, 在 three 里用纯色 `MeshBasicMaterial` (`Parlor.ts` 的 `NEON` 表).
     **辉光来自烘焙, 颜色来自材质.**
3. `texture.flipY = false` 必须设 —— glTF 的 UV 原点在上, Blender 在下. 不设整张图**上下颠倒**,
   而且乍看还挺像那么回事, 能骗掉一小时.

### 🔴 后期 (`Renderer.ts`) —— 加了 EffectComposer 就必须还 gamma

**composer 走 LINEAR render target, 而 `renderer.outputEncoding` 只对"直接 render"生效**
—— 而 composer 恰恰把那次直接 render 替换掉了.
→ 链尾不加 `GammaCorrectionShader`, 线性 buffer 会被当成 sRGB 送屏, **整个场景暗两档、发闷**.
这是"给一个本来没有后期的场景加后期"的固定代价, 不是 bug.

**Selective bloom**: **不能整场 bloom** —— 烘焙之后大理石和白瓷**本来就亮**, 整场 bloom 糊成一片.
做法: 把非霓虹的 mesh 临时涂黑渲一遍 (只剩灯管) → bloom → 再和正常画面相加.
霓虹 quad `layers.enable(BLOOM_LAYER)`.
**墙上的辉光是烘焙的 (死的), 镜头里的光晕是实时的 (活的).**

**`ShaderMaterial` 不理会 `material.opacity`** —— alpha 完全由 fragment 决定.
所以蒸汽 (`Steam.ts`) 加了 `uOpacity` uniform. 传 `opacity:` 给构造函数是**静默无效**的.

### ★ 材质 (2026-07-12) —— 在烘焙场景里, 程序化贴图是**白送的**

`parlor.py` 的 `SURFACES` 表. 每个 PALETTE key 可以挂一个 node-tree builder,
`material()` 自动调用 (霓虹除外 —— 那是发光气体, 没有"表面"可以脏).

**为什么这里几乎零成本**: 烘焙是 `type="COMBINED"` —— **底色和光照烤进同一张图**.
所以加程序化纹理只让那张 JPEG 多一点熵, **运行时一分钱不花**:
浏览器仍然是一个 `MeshBasicMaterial` 读一张 lightmap.
在有实时光的渲染器里, 这些细节要 normal map + roughness map + 第二套 UV;
在烘焙渲染器里, 它只是"我们本来就要下载的那个文件里, 更有意思的像素".

#### 🔴 必须用 **world position**, 不能用 UV / Generated / Object

三个都不报错, 只是**默默出错**, 所以值得记死:

| 坐标系 | 为什么错 |
|---|---|
| **UV** | `bake()` 用 `smart_project` **重排了所有 UV**. UV 驱动的程序化纹理会被切碎, 散进 atlas 的各个 island |
| **Generated / Object** | 每个 prop 都是**单位图元 + object scale** (见 `box()`). 这两个空间会把 scale 归一化掉 → 一个茶杯和一面 6 米墙拿到**同样数量的噪声格子** |

**只有 world position 里, "4cm 的水磨石碎片" 在全屋每个物体上都真的是 4cm.**

#### 各向异性 = 木纹

`coords(nt, scale=(0.28, 6.5, 6.5))` —— 把坐标在某个轴上**缩小**, 噪声沿该轴变化就慢,
图案被拉成沿该轴的**条纹**. 这就是木纹的全部秘密. **各向同性的噪声打在木头上, 看起来是大理石.**
(X 是吧台/搁板/桌裙的长轴 —— 你会站在旁边看的那些面.)

#### Voronoi 就是水磨石本身

`DISTANCE_TO_EDGE` = 到格子**边界**的距离 = 水泥缝的所在. 别的 feature 都不知道这件事.
水磨石 (水磨石 = 石子磨平嵌进水泥) 和 Voronoi (随机区域 + 随机颜色) 是**同一个东西**,
所以这里 Voronoi 不是"廉价把戏", 是这个材料的**字面模型**.

#### 两次翻车 (都渲出来才看见)

1. **Mix 的 Fac 接反** —— `cement` 在**边界**上是 1. `mix(chips, fines, fac=cement)`
   才是"格子里是石子, 边界是水泥". 反过来就是**把石子画进了水泥缝里**.
2. **大理石纹变成了等高线图** —— Wave distortion 开到 13 + ramp 掐成 0.04 宽,
   得到的是白板上乱爬的**细线**. 石纹是**很宽的、柔和的**一团异色岩;
   **宽度决定一切** —— 大理石和"裂了的墙灰"的全部区别就在那几个数字里.
   → distortion 降到 6, ramp band 放宽 4 倍, 纹色只比底色深一点点.
3. **地板不能变亮** —— 这是**设计约束, 不是审美**. PALETTE 注释写死了:
   地板是近黑的绿色, 是为了**给霓虹一个暗底去顶**. 第一版把碎片调到接近白 + 加了红石子,
   确实是真实的水磨石, 但**整个地板亮起来跟招牌抢戏**, 把暗色调的意义全毁了.

### 🔴🔴 烘焙前**必须 apply scale**, 否则 atlas 被分配得一塌糊涂 (2026-07-12, 最贵的一个坑)

**症状**: 水磨石在 Cycles 里颗颗分明, 烤出来在浏览器里是**一滩湿水泥**.
看起来 100% 像"贴图分辨率不够" —— 我因此把 atlas 从 2048 提到 4096, **烤了 80 分钟, 毫无改善**.

**真因**: `smart_project` 在 **local space** 里展 UV. 而本文件里每个 prop 都是
**单位图元 + 把真实尺寸放在 object scale 里** (见 `box()`).
→ **在 local space 里, 6.6×5.6m 的地板和 4cm 的茶杯都是 1×1.**
→ 展开器给了它们**一样大的 island**. 房间里有 **28 个茶杯**.
→ 地板 / 墙 / 天花板 —— **你看得最久的三个面** —— 每个只拿到一个茶杯的贴图预算.

**证据**: 把 atlas 缩图直接看一眼 —— 修之前**满屏一样大的方块**; 修之后大面积是
墙/地/天花板的大 island, 茶杯缩成边角的小点.

```python
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)   # ← 在 smart_project 之前
```

**这是 `SURFACES` 那条 (单位图元 + scale 在 object 上) 的同一个坑, 在第二个地方又咬了一次.**
我甚至已经把警告写进 CLAUDE.md 了, 然后照样在 UV 展开这里踩进去.
**以后凡是"某某按物体大小分配"的操作 (UV 展开 / 贴图坐标 / decimate / remesh), 先问一句: scale apply 了吗?**

★ **别被"提高分辨率"骗了**: atlas 分配错了的话, **4096 一点用都没有** ——
钱花在了 28 个茶杯上. 修好分配之后, **2048 可能就够了**.

### 🔴 烘焙贴图要开各向异性过滤 (anisotropy)

`texture.anisotropy` 默认是 **1**. 地板是**掠射角**看的 (往远处跑, 竖直方向被压扁),
默认采样会去取一个**极小的 mip**, 于是地板细节被平均成糊状.
`Parlor.ts` 里给烘焙 atlas 开了 `getMaxAnisotropy()`. 一行, 现代 GPU 上几乎免费.
(注意: **SwiftShader 不一定实现它**, 所以 `tools/shoot.js` 的截图**验证不了这条** —— 得看真 GPU.)

### ★ 夜景霓虹化 + 交互补全 (2026-07-12 下午, 用户点名对齐 Ramen-Shop 品质)

用户三点要求: ① 画质对齐 Ramen Shop (霓虹赛博) ② hover/drag 补全 ③ 点进去有内容 + 退出机制.
Ramen-Shop-main/ 被用户放进了本文件夹 —— **已加 .gitignore (铁律 0), 只读学习**.

**从 Ramen 源码学到的配方 (已全部落地, 无一行代码复制):**

| Ramen 的做法 | 我们的落地 |
|---|---|
| OrbitControls **常开** + 每 zone 一组 min/max 角度/距离夹紧 | `Camera.ts` 的 `ORBIT` 表: 停靠方位角 ±az / 极角 ±pol / 距离 mm. r137 的 OrbitControls 支持跨 ±π 环绕窗口 (本房间大多数机位朝 +Z = θ≈π, 必须靠这个) |
| gsap 飞行中 disable rotate/zoom, 到位后再上夹紧 | TWEEN 飞行中 `controls.enabled=false`, `park()` 时算球坐标设窗口 |
| pointerdown/up 位置差 ±10% 判 click vs drag | 已有更好的 (像素距离 DRAG_SLOP), 保留 |
| 双 composer 选择性 bloom + **SMAAPass 收尾** | SMAA 已补 —— **composer 会绕过 canvas MSAA, `antialias:true` 在有 composer 时完全无效**, 这是之前锯齿的真因 |
| **Reflector 湿地** (opacity ~0.04 overlay) | three 自带 Reflector + 改 fragmentShader 加 opacity uniform (7%, 半分辨率). 加了 `renderingBloom` 门: bloom pass 里跳过反射渲染, 否则一帧渲 4 遍场景 |
| 屏幕 = uTime 动画 ShaderMaterial + progress 交叉淡化 | 暂未用 (水牌是静态 CanvasTexture, 够用) |
| fps 阶梯降级 (关反射→停视频→关 bloom) | 未做, 见下一步 |

**夜景烘焙的坑 (第二次烘焙才对):**

1. **深色底板上, 绝对色标的 ramp = 迷彩**. surf_wall 的 blotch ramp 原来是为米色墙写死的
   绝对颜色 (0.44/0.67), 在 0.10 的夜墙上比底色亮 4-6 倍 → 墙全是霉斑.
   **改成 rgb 的倍数** (×0.62 / ×1.45). 乘法 dirt ramp 同理要收敛到 1 附近.
2. **裸灯带 (无字霓虹) 在 three 里也不能读烘焙** —— 和字招牌同一个 8-bit clip 问题.
   `Parlor.ts` 新增 `STRIPS` 表: 名字前缀 `neonStrip*` → 平色 MeshBasicMaterial + BLOOM_LAYER.
3. 曝光: 夜景烘焙诚实地暗, combine shader 里 `baseTexture * 1.12` 补了 1/3 档.
4. 蒸汽/hover 色都要跟着夜景重调: 蒸汽透明度砍半 + 冷灰 (深底上白雾=白漆),
   hover 高亮从橙改电青 0x7fe7ff.

**交互层新增 (全部数据驱动, 铁律 B):**

- **内页**: 停在 cart 时点单个笼 (`orderedBaskets[i]` + 笼卡) → `projectDetail` 事件 →
  `ParlorUI.tsx` 的霓虹玻璃 sheet, 内容 = profile.json 的 `detail` 字段. 关闭: ×/点罩层/Esc.
- **退出链**: sheet 开 → Esc 关 sheet (capture 阶段拦截, 镜头不动); sheet 关 → Esc 回大堂;
  任何非 hall zone 显示 "← 返 大堂" 按钮 (`cameraZone` 事件驱动).
- **彩蛋**: 蒸笼塔点击 = `.sum(dim=-1)` 塌缩 (缩放 steamerStack empty 的 y) + toast;
  三笼展示点心 hover 报名字, 点击列队小跳; 汤锅盖点击掀盖再弹回.
- 事件总线新增: `cameraZone` / `projectDetail` / `toast` / `backToHall`.

**踩过的非显然坑:**

1. 🔴 **webpack CopyPlugin 的 static/ 是编译时快照** —— sbatch 烘焙完成晚于最后一次热编译,
   dev server 一直 serve 旧贴图, 截图看着"烘焙没生效". **烘焙落盘后要 touch 一个 src 文件
   或重启 dev server** (touch 有时也不够 —— CopyPlugin 不 watch static/, 重启最稳).
2. 🔴 **framer-motion 6 嵌套 exit**: AnimatePresence 要等所有退出后代动画完成才卸载,
   嵌套两层 exit 有卡死风险 —— 内层不要写 exit, 外层罩层的淡出足够.
3. 🔴 **SwiftShader 下一切动画时间膨胀**: framer-motion 钳制每帧 delta (~33ms), 1fps 软渲染下
   0.25s 的动画要 5-8s 墙钟 (实测 6.6s). **headless 里"动画没完成"不是 bug**,
   probe 一律用 waitForFunction 轮询, 不要用固定 sleep 判定.
4. `#ui` 全屏 div 会吃掉 canvas 的拖拽; LoadingScreen 的 start 已把它设为 pointer-events:none,
   新加的可点 UI (back 按钮/sheet) 各自 `pointer-events:auto`. `#webgl` 改为 auto (index.html).
5. 两个 GPU bake 都在 engin1/spgpu (A40): 2048px/160spp + 176 mesh ≈ **22 分钟**.
   ~~nmasoud_owned1 没 GPU~~ ← **这句当天晚上就被实测推翻了**, 见 §6 上方的
   "GPU 账号 (2026-07-12 实测修正)": nmasoud_owned1 能用 spgpu + spgpu2,
   engin1 反而不能用 spgpu2. 以后默认 nmasoud_owned1 + spgpu2 (L40S).

**验证工具**: `tools/probe-interactions.js` —— puppeteer 驱动真实事件流:
drag 环绕 → 点笼开 sheet → Esc×2 退出链 → 蒸笼塌缩, 全程收集 console error.

### ★ 第三人称包仔 + 360° + 开局引导 (2026-07-12 晚, 用户点名对齐 messenger.abeto.co)

**学习来源**: 直接抓了 messenger.abeto.co 的 App3D bundle (1.9MB) 逐段精读
(用户建议的 clone-any-website-skill 对 three.js 站无效 —— DOM 里只有空 canvas,
读 bundle 才是对的). 配方: 按键→归一化意图向量→按相机方位角旋转→速度用
**FPS 无关 lerp** 追赶 (`1-pow(1-k, dt*60)`)→身体最短角转向; follow 相机 =
绕角色头顶球坐标, 旋转/半径/目标三路分别平滑.

**落地 (全自写, `Character.ts` + Camera 改造):**
- **包仔 mascot**: 全部 three 图元 (压扁球+顶褶+眼睛+腮红+半球脚), 材质
  **MeshMatcapMaterial + canvas 手绘 matcap** —— 烘焙场景没有灯, 动态物体必须
  自带光照, matcap 是 Ramen 给转盘用的同一招. 脚下贴 blob shadow 圆片.
  跑步动画全程序化 (跳跃 |sin|, 双脚交替, 前倾, idle 呼吸缩放).
- **大堂 = follow 模式**: OrbitControls target 每帧跟角色头 (target 和相机同
  delta 平移 → 走路不改变环绕角, 拖拽管角度, 键盘管位置). az 无限 = 360°;
  极角绝对 clamp [0.85, 1.55]; 滚轮 900-4600mm. 相机位置每帧 clamp 进房间盒
  (`WALLS`), 360° 转到墙边 = 半径缩短而不是穿墙.
- **碰撞**: 圆 vs AABB(柜台/麻雀/报架/推车) + 圆(两张圆桌), 两轮迭代解穿透.
  🔴 出生点要避开家具的碰撞余量 —— 第一版出生在大桌 clearance 里, 第一帧就被
  推歪. 现 (-300, 0, -1100).
- **zone FOV**: 大堂 58° / 阅读区 48°, update 里缓动.
- **开局引导** (`ParlorUI.Onboarding`): step0 "This is a 3D website" + 2D 站
  出口链接; step1 操作表 + 楼面对照表 (EN 为主 + 繁中). `?autostart` 跳过
  (截图 rig 用); 右下 "?" 随时重开.
  🔴 **坑: 它挂载的前提就是 loadingScreenDone 已发生**, 在 useEffect 里再订阅
  该事件 = 永远等不到. 挂载即显示.

**又修掉的两个画质真凶 (用户抱怨"八九十年代电视机"的来源):**
1. 🔴 **EffectComposer 不继承 renderer 的 pixelRatio** —— render target 一直是
   CSS 像素尺寸, 高 DPI 屏上全场景**半分辨率渲染再拉伸**. `setPixelRatio` 两个
   composer 都要设 (创建时 + resize), SMAAPass 构造参数也要乘 ratio.
2. 🔴 **Henry 的 CRT 噪点 overlay** (第二个 WebGLRenderer, soft-light 混合动态
   噪声) 一直叠在每一帧上 —— 对显示器站是风味, 对茶楼是"坏电视". 已整体拆除.

**其他坑:**
- 卡片 quad 必须 **FrontSide** —— 360° 相机绕到推车背面, DoubleSide = 镜像文字.
- matcap 脸部件坐标要落在**压扁椭球面上** (椭球方程验证), 半埋的眼睛看着像鼻孔.
- `pkill -f "webpack.*8098"` 会连自己的 bash 一起杀 (命令串就含该模式), 且 shell
  重置后 cwd 回父目录 —— npx 在父目录找不到 node_modules 会试图联网装 webpack.
- headless 里位移/动画都按 1fps 慢放 (dt clamp 66ms), **不是 bug**; probe 判定
  一律轮询, 不用固定 sleep.
- 烘焙升 4096/192: A40 上 ~45-60 分钟.

### ★ § 导航栏 + A* 寻路 + 2D↔3D 转场 (2026-07-12 深夜, 对齐 wangyq.me/3d)

**学习来源**: wangyq.me/3d ("the cataloger's desk", Astro + three, 抓 `_astro/app.*.js`
722KB bundle 逐段读). 它的交互模型: **纯相机站点 (无小人)**, ←/→ = 上/下一个 section
(环形), Esc = 关闭/跳过 intro, Enter = 打开该区第一个可读物, W/S/A/D = 站内视角微调
(划到边缘自动进下一区), hash 路由 + history.pushState, 底部 § 导航, "back to the
catalog ↗" 同页跳回 2D. 我们有小人, 所以把"传送"升级成"跑过去".

**落地:**
- **§ 导航栏** (`ParlorUI.NavBar`): §1-§6 + "2D site ↗", active 跟 `cameraZone` 事件.
  点击 → `navSection` 事件 → World 查 `STANDS` 表 → **包仔 A* 寻路跑到站位, 到位后
  相机自动飞进阅读机位**. 手动按键随时抢回控制权 (cancelWalk).
- **A***: `Character.walkTo` — 220mm 网格 (~28×24), 家具障碍 + 半径膨胀, 8 向
  (禁切角), 全室 <700 格无需任何优化. 站位点必须避开障碍膨胀圈 (STANDS 表注释).
- **←/→ 翻页**: 阅读区里箭头翻推车页/水牌页 (大堂里箭头依然是脚).
- **转场 veil**: 出站 (`leaveTo` 事件, 報紙架/导航栏/引导页共用) 黑幕 0.5s 后同页跳
  2D 站; 入站 `?from=2d` = 黑幕揭开直接进店 (LoadingScreen 视同 autostart 300ms,
  Onboarding 跳过). **2D 侧还没加回链** (等 jackiectl.com 买好、Vercel 切到 dim-sum
  分支后再加, 否则链到空域名).

**坑:**
- 🔴 **puppeteer `waitForFunction` 默认 rAF 轮询, SwiftShader 下会饿死** —— 同一谓词
  手动 `sleep+evaluate` 轮询立刻就过. probe 里一律手动轮询.
- 重启 dev server 时 `pkill -f webpack` 会误杀自己 (命令串含模式), 改用
  `/proc/*/cwd` 精确匹配工作目录再 kill.
- nav probe 实测: §2 → 包仔走到 (-1098,-1047) vs 站位 (-1050,-1050), 相机自动进
  cart, ArrowRight 翻页 0→1, veil-out 挂类 ✓, 零 console error.

### ⬜ 下一步

骨架和美术都到位了. 剩下的:

1. ⚠️ **改了几何/材质/灯光就要重烤** —— 烘焙之后场景对光**完全没反应**, 新加的东西是"没有光"的.
   `sbatch tools/bake.sbatch 4096 160` (约 15-25 分钟). **改材质也要重烤** (见上, 底色也在 atlas 里).
2. ~~墙面没质感~~ ✅ 已做 (`SURFACES`).
3. **移动端**: ✅ 已修两个真 bug (见下), 但**仍然没在真机上测过**.
4. **性能**: 已实测 (`node tools/shoot.js --zones hall`) —— **630 draw call / 71k 三角形每帧**.
   三角形数完全不是问题; 630 draw call 超出手机的常规预算 (~150), 桌面无所谓.
   来源: 172 个 mesh 没 join, 再被 bloom **乘以 2** (bloom 要把整个场景涂黑再渲一遍).
   缓解因素: 全场**同一个 MeshBasicMaterial + 同一张贴图**, 所以这 630 次调用之间
   没有 shader/texture 切换, 单次很便宜.
   **没有实测到卡顿之前不要动它** —— 而且 join 有两个坑:
   - **join 会丢 mesh 名字**, 而热点/蒸汽/贴纸**全靠名字找** (`cart` `cartBasketLid*`
     `menuFace` `teapotLid` `soupPotLid` `steamerLid` `mahjongTop` `rackPaper` `neon*` …)
   - **join 了不同材质的物体, glTF 仍会按材质拆成多个 primitive** → draw call 一个不少.
     真要 join, 必须**在烘焙之后**把 scenery 统一换成一个材质再 join
     (烘焙之后材质不再携带任何视觉信息, 全在 atlas 里 —— 这是烘焙场景独有的自由).
   `renderer.info` **每次 `render()` 都会重置**, 而 composer 最后一步是全屏 quad ——
   直接读会得到 "1 draw call" 的假象. 要 `info.autoReset = false` + 隔一帧再读.
5. **報紙架**指向 `jackiectl.github.io`. 买了 `jackiectl.com` 之后要改.
6. 水牌只有一页 (bio + skills + experience + timeline 全塞一张). 内容多了要像推车那样分页.

### 🔴 移动端 (2026-07-12) —— three 的 `fov` 是**竖直**视角

`PerspectiveCamera.fov` 是**垂直** FOV. 固定 48° 意味着窗口越窄, **水平**视野越窄 ——
竖屏手机 (aspect ≈ 0.46) 算下来水平只剩 **~23°**: 看到的是一条吧台, 霓虹全被裁掉.
这个房间的每一个 keyframe 都是在宽屏上定的, **没有一个能扛住转屏**.

→ `Camera.applyFov()`: aspect 窄于 16:9 时**放大竖直 FOV**, 让**水平** FOV 保持不变.
不设上限的话手机要 120° (鱼眼), 所以封顶 78°.
**手机站在门口本来就看不完一个 6.6 米的房间, 投影数学救不了** —— 封顶只决定它**怎么优雅地失败**, 剩下交给 orbit.

另一个真 bug: **手指没有 hover**. 触摸时 `pointermove` 只在按下的那一刻发一次, 之后再也不发 ——
所以点过的东西会**永远亮着**. `Interactables` 在 `pointerup` 时按 `e.pointerType !== 'mouse'` 清掉 hover.
(好消息: 输入用的是 **Pointer Events**, 触摸本来就能点 —— `pick()` 读的是事件自己的坐标, 不是存下来的 NDC.)

### 🔴 worktree (2026-07-12) —— 两个 session 抢同一个工作区

`site-3d/` 和 `site-3d-dimsum/` 是**同一个仓库的两个 worktree**, 共用一个 `.git`:

| 目录 | 分支 |
|---|---|
| `site-3d/` | `monitor` |
| `site-3d-dimsum/` | `dim-sum` ← 阶段二在这里做 |

起因: 另一个 session 在 `site-3d/` 里 `git checkout monitor`, 把这边的工作区抽走了
(`parlor.py` 当场消失). worktree 之后互不干扰. `node_modules` 软链到同一个 scratch 目录.
dev server: `site-3d` 用 8099, `site-3d-dimsum` 用 **8098**.

### 与 monitor 分支的关系

**不 merge.** 阶段二是重做场景, 不是渐进改动.
DSP-OS (`src/inner/`) 在 dim-sum 分支**还留着** (webpack 第二入口, `/os/index.html` 仍会构建),
但**茶楼里没有任何东西指向它** —— 没有 CRT 了. 要么以后当茶楼里的一块屏, 要么删掉.
`src/data/profile.json` 是两条分支的**共用内容源**, 谁改了都该同步过去.
