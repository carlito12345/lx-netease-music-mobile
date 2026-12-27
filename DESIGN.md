---
name: "LX-N Music — Apple Design"
description: "全局统一的排版、主题、大图预览与原生音乐视效。"
colors:
  auralis-dark-gold: "#e8b94f"
  auralis-dark-on-gold: "#17130a"
  auralis-dark-background: "#080d13"
  auralis-dark-surface: "#101925"
  auralis-dark-raised: "#162130"
  auralis-dark-border: "#273242"
  auralis-dark-text: "#f3f5f8"
  auralis-dark-muted: "#a0adbf"
  auralis-light-gold: "#8b5f11"
  auralis-light-on-gold: "#ffffff"
  auralis-light-background: "#f5f6f8"
  auralis-light-surface: "#ffffff"
  auralis-light-raised: "#e9edf3"
  auralis-light-border: "#cdd5e0"
  auralis-light-text: "#19202b"
  auralis-light-muted: "#566479"
  liquid-dark-gold: "#ffb389"
  liquid-dark-on-gold: "#2c1714"
  liquid-dark-accent-end: "#ff7f82"
  liquid-dark-background: "#151416"
  liquid-dark-surface: "#242224"
  liquid-dark-raised: "#353034"
  liquid-dark-border: "#62565b"
  liquid-dark-text: "#fbf7f4"
  liquid-dark-muted: "#ccc1bc"
  liquid-dark-glow: "#663d2f"
  liquid-dark-haze: "#50303e"
  liquid-light-gold: "#a74622"
  liquid-light-on-gold: "#fff9f5"
  liquid-light-accent-end: "#a93646"
  liquid-light-background: "#f4f1ee"
  liquid-light-surface: "#fffdfa"
  liquid-light-raised: "#eee4dd"
  liquid-light-border: "#cbb9ad"
  liquid-light-text: "#292020"
  liquid-light-muted: "#6f5850"
  liquid-light-glow: "#e4bc9f"
  liquid-light-haze: "#e5b3b6"
typography:
  display:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: "42px"
    letterSpacing: "-0.5px"
  heading:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: "38px"
    letterSpacing: "-0.35px"
  section:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: "29px"
    letterSpacing: "-0.2px"
  title:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "24px"
  body:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "25px"
  detail:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "21px"
  nav:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
  gallery-name:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "19px"
    fontWeight: 700
  gallery-action:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "16px"
    fontWeight: 400
  gallery-action-selected:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "16px"
    fontWeight: 700
  player-title:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "29px"
    fontWeight: 700
  player-title-compact:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "23px"
    fontWeight: 700
  clock:
    fontFamily: "LXSourceHanSansCN, sans-serif"
    fontSize: "42px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  sm: "8px"
  md: "12px"
  control: "14px"
  cover: "16px"
  surface: "20px"
  card: "22px"
  pill: "24px"
  action: "26px"
  sheet: "28px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  gap: "18px"
  xl: "20px"
  gutter: "22.5px"
  xxl: "24px"
  section: "28px"
components:
  button-accent:
    backgroundColor: "{colors.auralis-dark-gold}"
    textColor: "{colors.auralis-dark-on-gold}"
    typography: "{typography.gallery-action-selected}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
    height: "48px"
  button-surface:
    backgroundColor: "{colors.auralis-dark-raised}"
    textColor: "{colors.auralis-dark-gold}"
    typography: "{typography.gallery-action}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
    height: "48px"
  button-icon:
    textColor: "{colors.auralis-dark-text}"
    rounded: "{rounded.action}"
    size: "52px"
  input-search:
    backgroundColor: "{colors.auralis-dark-surface}"
    textColor: "{colors.auralis-dark-text}"
    typography: "{typography.body}"
    rounded: "{rounded.surface}"
    padding: "0px 16px"
    height: "48px"
  chip-selected:
    backgroundColor: "{colors.auralis-dark-gold}"
    textColor: "{colors.auralis-dark-on-gold}"
    typography: "{typography.gallery-action}"
    rounded: "{rounded.pill}"
    padding: "0px 18px"
    height: "48px"
  navigation-selected:
    backgroundColor: "transparent"
    textColor: "{colors.auralis-dark-gold}"
    typography: "{typography.nav}"
    rounded: "{rounded.control}"
    height: "62px"
  choice-row:
    textColor: "{colors.auralis-dark-text}"
    typography: "{typography.body}"
    padding: "14px 0px"
    height: "60px"
  gallery-preview:
    backgroundColor: "{colors.auralis-dark-surface}"
    textColor: "{colors.auralis-dark-text}"
    rounded: "{rounded.surface}"
    height: "190px"
  download-board:
    backgroundColor: "{colors.auralis-dark-surface}"
    textColor: "{colors.auralis-dark-text}"
    rounded: "{rounded.card}"
    width: "256px"
  download-board-expanded:
    backgroundColor: "{colors.auralis-dark-surface}"
    textColor: "{colors.auralis-dark-text}"
    rounded: "{rounded.card}"
    width: "360px"
  sheet:
    backgroundColor: "{colors.auralis-dark-surface}"
    textColor: "{colors.auralis-dark-text}"
    rounded: "{rounded.sheet}"
    padding: "0px 24px 12px"
    width: "min(620px, 100%)"
  sheet-liquid:
    backgroundColor: "{colors.liquid-dark-surface}"
    textColor: "{colors.liquid-dark-text}"
    rounded: "{rounded.sheet}"
    padding: "0px 24px 12px"
    width: "min(620px, 100%)"
---

# LX-N Music 界面规范

## Overview

**设计方向：“Apple Design，全局一致”**

首页、精简模式、搜索、歌单、账号、授权、设置、全部功能图库、播放器、沉浸歌词和下载看板共用清楚的主次层级。页面先让人看懂当前内容，再提供顺手的操作。保留全部主题配色；用户切换主题后，导航、弹层、播放器与原生窗口一起换色。

音乐画面保留表达空间。歌词可使用在线艺术字体、整句连续渐变、发光、聚焦和 3D 交替；封面墙、粒子歌词与音乐视效保留各自表现。普通控件的反馈快、轻、可打断，Android 返回、权限、键盘和窗口行为遵循平台习惯。

**主要特点：**

- 标题、正文、说明和操作分层清楚，界面默认使用思源黑体。
- 首页、播放器与沉浸页共用一个扩展中心，在同处选择、下载、管理、整体预览和应用。
- 同一主题提供深浅色；手机、1440×1920 竖屏平板和横屏车机按可用空间重排。
- 界面由 Kotlin 主导，React Native 继续管理播放、设置和插件业务；播放器、沉浸歌词、封面墙、粒子歌词与音乐视效使用 Canvas 和 OpenGL ES。

字号与行高来自 `src/theme/musicTypography.ts`，通用控件来自 `src/screens/Home/Auralis/Primitives.tsx`，原生图库来自 `ui/NativeFeatureGallery.kt`，原生播放器与沉浸页使用各自的字号适配。前置区记录源码已有的数值；为便于设计面板显示，长度写成 CSS 的 px。应用布局使用对应数值的 dp，文字使用 sp 并跟随系统字体大小。颜色示例取自曜金主题，运行时始终读取用户当前主题。

`.impeccable/design.json` 中的 HTML／CSS 仅用于设计面板示意，实际应用以 React Native 与 Android 原生源码为准。

当前交付为 Release 72080，应用源码为 `381a36792c9cad0ca11bdfbe3920dfe981099618`。Android 10 及以上 ARM64、Android 9 兼容 ARM64 和 x86_64 均在 NAS 构建，沿用原签名，启用 R8、资源裁剪与 AES-256-GCM。

本轮画面与操作记录位于 `.impeccable/review/cover85-release`。独立 Android 11 模拟器核对普通主页、精简主页、横屏、浅色手机与字体比例 1.3；主页入口、打开返回、3D 歌词随播放推进及暂停均已执行。实车表现与汽水真实账号播放留待对应设备确认。

## Colors

所有页面和原生窗口共用 `useAuralis()` 的八个颜色角色。前置区提供曜金的深浅色；其他主题使用各自的完整配色，保留现有主题目录。

### 强调色

- **暖金强调色**：对应 `gold`，用于当前选择、播放状态和主要操作。名称沿用源码，实际颜色随主题变化。
- **强调色上的文字**：对应 `onGold`，与同一主题的强调色成对使用。

### 基础色

- **页面底色**：`background` 铺满整个窗口。
- **内容表面**：`surface` 用于分组、图库预览、输入框和弹层。
- **抬高的表面**：`raised` 区分选中项、轻按反馈和次级区域。
- **分隔线**：`border` 只在内容确实需要分开时使用。
- **正文与说明**：`text` 承载标题和主要信息，`muted` 承载来源、状态和补充说明。

**主题同源：** React Native 与 Android 原生界面读取同一组颜色角色；每次选择主题都保留当前曲目、队列和歌词样式。

正文与背景的对比度要求至少 4.5∶1，大字至少 3∶1。歌词渐变读取所选歌词配色；开启跟随主题时，以当前主题为基础。

液态玻璃是独立可选主题，配色来自 `src/theme/liquidGlass.json`，随独立 v2 加密包提供。强调色从暖橙过渡到珊瑚红，沿用 `gold`、`onGold` 与 `accentEnd` 的角色名；深浅模式各自提供完整的中性底色、表面、分隔线与文字色。`glow` 与 `haze` 用于页面背景的柔光，功能层的边缘光由原生材质绘制。前置区的 `liquid-*` 记录这组颜色，材质参数记录在侧车文件的 `extensions.materials`。这组配色只作用于液态玻璃主题，其它主题继续读取各自的颜色。

**浅色玻璃淡彩：** 浅色液态玻璃从现有 `gold` 与 `accentEnd` 混入白色，增加淡橙、淡粉层次和边缘反光。基础配色与文字颜色沿用现有主题；填色和光学淡彩的混色参数记录在侧车文件的 `extensions.materials`，渐变按尺寸与主题颜色缓存。

**预览同源：** 整体预览读取当前草稿的深浅色与颜色角色，浅色预览使用浅底深字；预览与应用复用原生布局和绘制。

## Typography

默认界面字族为思源黑体（`LXSourceHanSansCN`），包含常规与粗体。字库通过独立在线加密包获取，下载后离线使用；尚未载入时使用系统后备字族。用户可以在设置中选择系统字体。

### 文字层级

- `display` 与 `heading` 用于主标题和次级页面标题。
- `section` 用于设置分组、歌曲区域和图库分区。
- `title` 与 `body` 用于歌名、列表、选择项和设置正文。
- `detail` 用于状态、来源与说明，`nav` 用于主导航文字。
- 原生图库名称使用 `gallery-name`，名称与说明置于图片外；播放器歌名使用 `player-title`，窄窗和大字号下使用紧凑值。
- 时钟使用等宽数字特性。沉浸歌词字号按样式、窗口和用户设置计算，艺术字体沿用原字形。

**字体分工：** 艺术字体用于普通、沉浸和粒子歌词；界面正文、曲目信息和控件跟随全局字族。

字体库保留原字体绘制的预览、来源、许可和需授权标记。用户选择后下载完整字库；列表中的数量按字体文件条目计数。

## Layout

页面边距使用 `lg` 到 `xxl`，关联内容使用 `sm` 到 `md`，分区使用 `xxl` 到 `section`。浏览页保留 `gutter` 与 `gap` 的现有节奏；窄窗优先给正文留空间，搜索框可独占一行。

主界面由标题、内容、迷你播放器和主导航组成。标准模式有发现、歌单、排行榜、原车媒体、我的五个入口；精简模式保留推荐与我的。标准模式在手机使用底部图标与文字导航，精简模式使用胶囊播放器与两侧圆形入口。宽屏横向窗口使用侧栏；短而宽的车机窗口调整为紧凑侧栏与内嵌播放区。

扩展中心按主题、播放器、沉浸歌词、字体、功能分区。紧凑窗口将整体预览放在选项上方，输入字体搜索时收起预览。窗口宽度至少 680 dp，且宽度除以系统字体比例至少 560 dp 时，选项与预览并排；宽度至少 1040 dp，且该值至少 850 dp 时，再展开侧导航。横向导航保留单行名称，空间不足时可滚动；每项触摸区至少 48 dp。功能页直接列出 EQ 与播放扩展。

原生图库复用 `GridView` 的可见卡片，采用 1～3 列。两侧留白 24 dp，横向间隔 20 dp，纵向间隔 24 dp。列数为 `clamp(floor((窗口宽度 dp − 48) ÷ 单列宽度), 1, 3)`；普通字号使用 270 dp 单列宽度，系统字体比例达到 1.3 时使用 320 dp。外观缩略图通常为 190 dp，字体预览为 150 dp，名称与说明可换行。播放队列使用单列歌曲行、56 dp 小封面和歌曲信息，整行可直接播放。普通选项使用紧凑单选列表。设置使用分组卡片，开关与滑块直接操作；只有能帮助选择外观的内容才显示预览。

播放器按真实可用高度收缩封面，给歌名、进度和播放按钮留空间。横屏时，封面与曲目信息并排，工具移入顶部；长歌名允许换行。沉浸页保留独立返回路径，普通播放器和沉浸页共用播放位置。

触摸区统一要求至少 48×48 dp。布局要容纳系统字体增大、键盘、状态栏和导航栏；1440×1920 是主要设备画面尺寸，布局数值使用应用 dp。本轮素材覆盖主要窗口、手机大字号与横屏窗口，素材来源逐项记录。

## Elevation & Depth

日常页面靠底色、内容表面与留白分层。迷你播放器和下载看板位于滚动内容上方，底部内容给播放区域留足空间。下载看板使用 Android 浮起高度（`elevation`，8 dp）；弹层遮罩共用 `overlayScrim`。

音乐画面可使用明确的纵深：封面反射逐渐隐去，封面墙在拖动时让中间封面放大、两侧后退，松手后随惯性落位。歌词的聚焦、3D 交替与发光分别由用户控制；系统减少动态效果时保留清楚的静态文字和可操作控件。

**玻璃分层：** 选择液态玻璃主题后，内容行、卡片、图标底座和设置内容组使用中性普通表面；导航、弹层外壳与浮动播控按需使用玻璃。`NativeGlassBackdrop` 采集真实窗口，`GlassOptics` 用 Canvas 网格表现背景放大、边缘折射和 RGB 分色。菜单文字区增加磨砂与遮色，清透外缘保留背景细节。播放器的曲目信息与播控卡片使用固定透明度的中性遮色，中心透出实时背景，外缘单独取样折射。OpenGL 背景使用 Android PixelCopy 取样，再合成普通视图；取样完成前后保持相同遮色。

导航按住后出现透镜，背景与导航文字一起放大；拖动时透镜跟手，快速拖动产生拉伸，释放后吸附到导航项并回弹。光学公式来自画心人（simot0etf）· YeMotion，使用 MIT 许可，原文保留在 `docs/licenses/yemotion-glass-MIT.txt`。

原生玻璃在布局、滚动或交互时更新局部取样，单次不超过 180,000 像素；滚动取样间隔至少 100 ms，停稳与后台停止主动刷新。文字区的磨砂由 Fresco（MIT）在单独后台线程处理，缓存后复用。Android 高对比文字模式使用清楚的普通表面。`NativeSurface.drawable` 默认生成普通表面，功能层可通过 `glass=true` 启用透底填色与边缘光。

## Shapes

输入框和预览采用柔和圆角，操作按钮采用圆形或胶囊形。图库预览使用 `surface` 圆角，选择按钮使用 `pill`，下载看板使用 `card`，通用弹层使用 `sheet`。主题图片与专辑封面保留各自的形状配置。

图标统一复用 `PlayerGlyph` 的 SVG 路径。Android 的 `NativeGlyphButton` 用 Canvas 绘制相同路径，保持笔画和播放符号一致。

## Components

### 按钮

主要操作读取强调色与成对前景色；普通操作使用表面或透明背景。选中项同时给出“已选中”或勾选标记。共用原生按压通过 `NativeMotion` 弹簧缩至 0.94，松开后从当前状态回弹；鼠标靠近时按钮轻微迎向指针。React Native 共用控件使用 90 ms 按下与 130 ms 松开反馈。设置入口与关闭按钮保持固定点击区域，弹层拖动仅由顶部把手响应。

### 分类按钮

歌单分类使用胶囊形按钮，文字和底色随主题变化；选中项使用强调色。名称按内容显示，触摸区与相邻按钮保持清楚的间隔。

原生筛选项同时以强调色和勾选显示当前选择，Android 节点提供可选、已选中与已勾选状态。每行按实际内容测高，筛选项至少 48 dp，末行不满列时仍保留完整高度。

### 卡片与容器

播放设置按播放与歌曲、画面与视效、封面与歌词、性能与动态效果、播放习惯分组。卡片内按内容选择操作行、单选摘要、开关、滑块或外观预览。关闭视效后隐藏相关调节项；开启自动进入后才显示等待时间与权限入口。歌词设置分为排版、字体、高亮和动态效果。

主题、歌词样式、音乐视效、字体与 EQ 预设按需要提供图文预览，图片和说明位于同一卡片内。缩略图静止，点图放大后仅单个预览持续绘制，退出时释放。歌曲列表保持紧凑，点歌曲直接播放。

### 输入框

搜索使用柔和底色与清楚的提示文字。图库超过八项时显示搜索栏。文字、光标和提示色读取当前主题，输入区域随 Android 键盘调整可用高度。

### 导航

底部导航与侧栏均显示图标、名称和选中状态，保留各主题的导航形式与精简模式的胶囊迷你播放器。同一枚圆角高亮底片在选项间移动，连续切换时保留移动速度。二级页面有明确标题和返回操作；Android 返回键或边缘手势先关闭当前详情或弹层，再返回上一层。账号、授权与设置沿用相同的分组、文字和操作层级。

### 播放器与沉浸歌词

播放器、独立沉浸页与原车媒体入口复用既有业务动作。沉浸页静置时收起控制区，点时钟或画面重新显示，返回随菜单显示。歌词浏览后可回到当前句；进入字体库前完成沉浸页关闭，再按当前设置继续使用所选字族。

普通播放器在顶部原标题位置显示“封面／歌词”原生胶囊，触摸高度为 48 dp，选中项清楚可见。点封面进入歌词，点胶囊可双向切换，点歌词空白处回到封面；点具体歌词仍跳到对应进度。切换复用当前播放器，保留曲目、队列与播放位置。

逐字高亮按真实歌词时间推进。连续渐变沿整句字形分配颜色，发光附着于已唱字形；聚焦和 3D 交替保留独立开关。粒子以正在使用的字形为终点，落定后交给同一套歌词绘制。原生画面遵守保存的 20／30 帧偏好，音频时间继续连续累计。

每个样式或功能使用独立 AES-256-GCM `.lxpack`。16 款歌词与 7 款 EQ 共 23 项随包提供，其它插件按需在线下载，下载后离线使用；图库中的安装状态与当前选择分别显示。

封面墙提供总览入口，打开后摊为原生封面网格。点卡片直接播放，总览的一次取样保留在 Kotlin 容器下层，播放器内容从所选卡片展开。原网格保留至播放器首帧提交，交接全程接续原网格背景；React Native 播放器关闭后，内容收回所选卡片，恢复原来的总览窗口与位置。透视轮播让当前封面靠前、邻近封面后退，原生层同步封面均色与背景。

### 封面视界

普通主页和精简主页的顶部均提供“封面视界”文字胶囊，直接打开现有原生窗口。入口沿用当前主题的表面、文字、字体与按压反馈，触摸高度为 48 dp；横屏和大字体下保留搜索及其它工具按钮。

封面视界使用独立原生窗口，提供平铺和 3D 两种模式。顶部按歌单、专辑、歌手、在播队列分类，进入分组后显示返回入口。底部胶囊持续显示当前曲目、定位、播放／暂停和下一首；点封面继续交给现有 React Native 播放核心执行。窗口的状态栏与导航栏图标随深浅色切换。

平铺支持四向循环拖动和惯性浏览，固定数量的 Fresco 图片控件随可见内容复用。标题保留两行空间，长标题换行，超长文字在末尾显示省略标记。3D 模式复用原生封面轮播，中间封面放大，两侧封面后退；此模式只显示正面卡片，横向位置依次展开，倾角最多 64°，仅居中卡片显示歌名与歌手。专用纵深配置只作用于此模式，原推荐轮播保持原有行为。减少动态效果时停止惯性与过渡，离页停止滚动和绘制。

歌词净化在现有设置路径提供关闭、标准、深度。它在解析前按规则清理广告和非正文，保留原始歌词文件、时间轴、空白停顿、重复副歌、翻译和原文身份。封面视界、3D 封面墙与歌词净化各有独立加密插件，入口复用扩展中心的功能分类；播放设置也可打开封面视界和配置歌词净化。

3D 封面下方显示当前歌词，复用 ImmersiveLyricCanvas 与同一播放时钟，沿用已选字体、高亮、发光和翻译。歌词独立占用空间；切回平铺或关闭窗口时停止绘制。曲目和歌词到达后分别同步，没有歌词时显示明确提示。

### 扩展中心

首页、播放器与沉浸页进入唯一的原生扩展中心。中心按主题、播放器、沉浸歌词、字体、功能组织；下载、调节、插件管理、整体预览和应用都在同一处完成。选择先改变当前草稿，点“应用当前搭配”后保存；主题可预览首页、播放器与沉浸页，放大预览时给画面留出完整空间。

字体与功能使用可复用的原生列表，其它外观选项按内容排列。分类、已下载与搜索共同缩小范围，字体保留来源与许可入口。“调节与管理”集中导入、更新、移除、重新下载和上一版恢复；操作按当前插件状态显示，移除前明确确认。功能页提供 EQ 与播放扩展，EQ 复用现有均衡器。下载过程继续使用同一下载任务看板。

### 下载看板

悬浮看板有任务时显示，空任务时隐藏。收起后显示总进度和摘要；展开后逐项显示排队、准备、下载、安装、完成或失败。最多三项并行下载，安装提交依次完成，失败项可单独重试或移除。

看板可拖动，展开宽度按窗口收缩，任务区可滚动。进度变化只更新原生文字和进度条，保留当前页面与播放操作。

### 动效

React Native 通用按压采用 `cubic-bezier(.23, 1, .32, 1)`，弹层采用 `cubic-bezier(.25, .8, .25, 1)`，原生图标与封面回位采用 `cubic-bezier(.22, 1, .36, 1)`。这些曲线都快速起步、平缓收尾。常规内容切换使用 140 ms，页面进入使用 180 ms，通用弹层进入使用 220 ms，退出使用 140 ms。

全局原生交互共用 `NativeMotion`，覆盖流体菜单高亮、指针局部边缘追光、标题与内容错落浮现、原位展开收回、磁吸与按压弹簧、封面总览、透视轮播与均色背景同步、玻璃停靠栏邻项抬升。卡片追光只描亮指针附近的边缘；标题先出现，首次进入可见区的内容随后依次出现，快速滚动不重复入场。封面总览与所选播放器内容从触发位置展开，关闭回到来源。播放设置、播放队列和扩展中心保持全页布局，进入淡入 140 ms、退出淡出 90 ms；窗口透明合成，保留下层播放器与背景。停靠栏按指针距离抬升相邻按钮，不改变布局尺寸。

原生内容浮现与展开使用 `cubic-bezier(.18, .9, .28, 1)`；浮现 220 ms，错落延迟最多 96 ms，原位展开 280 ms、收回 180 ms。弹簧保留当前速度，新的手势可随时打断。鼠标使用悬停与靠近反馈，触屏使用按压和拖动。共用帧时钟只在控件尚未停稳时运行，停稳、离页与后台停止主动刷新；系统关闭动画时直接呈现最终状态。

沉浸控制区显示与隐藏使用 120 ms，静置 4500 ms 后收起。暂停、页面遮挡或退到后台时停止无用绘制；系统减少动态效果时保留清楚的静态内容与可操作控件。

## Do's and Don'ts

### 建议

- 全局读取所选主题的颜色角色，成对使用强调色与前景色。
- 用同一套标题、正文、说明和 48 dp 触摸范围组织所有页面。
- 保留思源黑体、在线艺术字体、整句连续渐变、发光与 3D 歌词表现。
- 在手机、1440×1920 竖屏平板、横屏车机和大字号下重排内容。
- 按任务选择列表、设置卡片或图文预览，仅让单个放大预览持续绘制。
- 保留 Android 返回、权限、窗口行为和减少动态效果设置。

### 避免

- 不要因切换主题、歌词样式或视效而重置曲目与播放队列。
- 不要把艺术字体用作界面正文，或把字体文件条目数写成独立字体家族数。
- 不要在浏览图库时让多张缩略图持续绘制。
- 不要用截图的物理像素固定应用布局，或让播放操作落到窗口外。
- 不要对全部在线字体统一承诺可商用；每项保留自己的来源与许可。
