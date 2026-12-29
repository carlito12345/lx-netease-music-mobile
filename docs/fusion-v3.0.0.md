# 内置融合音源 v3.0.0 模块清单

- 状态数据来源：https://anhe-player.loc.cc/sources/ （sources-status.json，生成时间 2026-12-29T00:07:40.436Z）
- 脚本位置：`android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js`
- 融合模块数：22，脚本内保留各模块原始作者与许可头部信息。

| 模块 | 名称 | 版本 | 作者 | 来源 | 站点检测通过 |
| --- | --- | --- | --- | --- | --- |
| anime | lx-animemusic | 3.0.1 | 惜缘惜梦（次惜科技） | v2.0.0 保留 | 历史内置模块 |
| kh | K×H测试 | 1.7.17 | HYW & Koneko | v2.0.0 保留 | 历史内置模块 |
| hei | Hei Music聚合源 | v2.2.2-261031-fix | Compile by CatXiaolan | v2.0.0 保留 | 历史内置模块 |
| hello | 𝖧౿ᥣᥣ𝗈 Ԝ𝗈𝗋ᥣᑯ | 260925 | hello world | v2.0.0 保留 | 历史内置模块 |
| fish | fish_music | 1.10.7 | 大鱼吃小鱼 | anhe-player/c095f10d9b | 3/5 |
| star | 星海音乐源 | v3.2.23 | 万去了了 / 科学大魔王 | anhe-player/c972da8450 | 3/6 |
| san | 三音源融合 | 9.9.9 | 三源融合 | anhe-player/80d7bb737c | 6/6 |
| lxs | 豆包定制[聚合音源] | 11.11 接口满编版 | 豆包定制 | anhe-player/f600412fe0 | 5/5 |
| gate | 小q | 1.0.0 | jiangbkvir | anhe-player/4b451a5c8d | 6/6 |
| annie | 安妮独家音源 v7 洛雪版（QQ 修复） | 7.0.1 | 电狗（原音源）/ 移植：风宝 / QQ 修复：- | anhe-player/6b25af84a5 | 3/4 |
| xingchen | 星尘音乐源 | 1.1.0 |  | anhe-player/6f254c802c | 4/5 |
| qixian | 栖弦Dev1.1.2蛊 | 橘子·最后更新·2026-11-19 |  | anhe-player/45d10645f1 | 4/5 |
| shiguang | 拾光音源 | 春·谷雨 | 栀夏 | anhe-player/acefbc2aa8 | 4/5 |
| huibi | 回避聚合 (HuiBi Aggregate) | 0.0.1 | 回避 | anhe-player/2e8e5efc47 | 3/5 |
| stellar | 星澜聚合音源 (StellarWave) | v4.0.2 | 星澜团队 | anhe-player/89b501e4bd | 3/6 |
| huyw | HYWmusic_公益版 | v1.3.2 | Ryn | anhe-player/190d29b415 | 3/6 |
| yuzhou | 宇宙音源 | 1.0.3 | Toskysun | anhe-player/5014830ea8 | 3/6 |
| kulao | 👖裤佬SVIP音源(二改整合版) | v3.1.0 | 裤佬 \| 安妮 \| 星海 \| 墨澜 | anhe-player/6183b6cac3 | 2/5 |
| qingliang | 轻量音源（四平台多源并行） | 2.1.0 | 本地定制 | anhe-player/9d9ade935a | 2/4 |
| verydao | 非常刀 | v5 | 群主要进去 | anhe-player/2ddb3474ec | 1/6 |
| jiexiang | 杰翔聚合音源 | 2.4.9 | https://qm.qq.com/cgi-bin/qm/qr?k=dEBGYbmu1lIRp7bAgHFim0W1uD | anhe-player/1b70033fc1 | 2/5 |
| dujia | 独家音源 | 9 | w | anhe-player/a2536a3801 | 2/5 |

## 路由策略

- 按平台（kw/kg/tx/wy/mg）和音质（128k/320k/flac/hires/atmos/atmos_plus/master）分别生成候选模块列表。
- 候选排序优先使用站点最新检测通过且耗时较短的模块，未检测/失败的模块置于后备，历史内置模块作为补充兜底。
- 运行时按 2 路受控并发、单模块超时取消、音频文件头校验和失败冷却进行回退，返回首个有效播放地址并缓存 30 秒。
- 相比 v2.0.0：升级星海 v3.2.23、fish_music 1.10.07，新增三音源融合 V9.9.9、lx-source、小Q_lxgateway、安妮 v7.01、星尘、栖弦、拾光、回避聚合、stellarwave v4.0.2、HYWmusic、宇宙、裤佬、轻量音源、非常刀、杰翔、独家音源等模块。
