# 哪吒伏魔录 · M0 灰盒原型

封神题材回合制 RPG 的可玩灰盒原型（第一章「哪吒闹海」），验证核心循环与微信小游戏技术路线。
**所有美术为色块占位、文案为原创**，不含任何 FC 原版素材（合规路线见 `../docs/wx-minigame-plan.md`）。

## 快速开始（Web）

```bash
npm install
npm run build        # 产出 dist/game.js
npm run watch        # 构建 + 本地服务 http://127.0.0.1:8080
# 或任意静态服务器托管本目录，打开 index.html
```

操作：方向键/WASD 移动，`Z`/空格 = A 确认，`X`/Esc = B 取消，`Enter` = START 菜单。
移动端：屏幕下方虚拟十字键 + A/B/START（方向键按住连发）。

## 微信小游戏

```bash
npm run build:wx     # 产出 dist/wx/（game.js + game.json + project.config.json）
```

用微信开发者工具「导入项目」选择 `dist/wx/`（测试号 appid 即可预览），真机预览验证触屏与存档。

## 测试

```bash
npm run typecheck    # tsc 严格模式
npm test             # 16 项单元/模拟测试（node 原生 type-stripping，无需构建）
```

覆盖：法术公式与调研表一致性、敏捷出手序、异常状态互斥、石化跳过行动且不获经验、
中毒回合末结算、Boss 护盾×1% 与秘宝破盾、关键道具不消耗、Boss 禁逃、升级自动成长与习得法术、
**多种子自动战斗模拟：带定海珠可通关 / 无定海珠不可绕过**。

## M0 范围（已验证）

- 网格大地图 + 摄像机卷轴 + 随机遇敌（田野/海岸两种遇敌区）
- DQ 式第一人称回合战斗：战斗/法术/物品/防御/撤退，敏捷出手序
- 异常状态：中毒/错乱/昏睡/石化/死亡（互斥不叠加）
- 秘宝锁钥：定海珠破东海龙王护盾（未破盾伤害×1%）
- 升级自动成长 + 按等级习得法术（小龙女 10 法术表）
- 剧情事件：长老委托 → 海岸招募小龙女 → 宝箱定海珠 → Boss 战 → 海口章节结算
- 菜单：状态/物品/存档（localStorage / wx.storage 双端适配）
- 平台抽象层 `src/platform/`：web 与 wx 共用同一游戏逻辑

## 目录结构

```
src/
├── core/        # 纯逻辑（无 DOM/wx 依赖，可单测）
│   ├── types.ts       # 全部数据结构
│   ├── rng.ts         # 可注入确定性随机源
│   ├── formulas.ts    # 伤害/法术/经验公式（基准来自调研文档）
│   ├── progression.ts # 单位工厂/升级/习得法术
│   └── battle.ts      # 回合制战斗状态机
├── data/        # JSON 配置表（角色/法术/物品/敌人/地图/对话）
├── game/        # 场景主控 + 渲染 + 数据装配
├── platform/    # 平台抽象 / web 适配 / wx 适配
└── main.ts      # 入口（自动识别 wx 环境）
test/            # node:test 单元与自动战斗模拟
wx/              # 小游戏配置模板（构建时复制到 dist/wx）
screenshots/     # M0 冒烟测试截图证据
```

## 已知限制（M1+ 解决）

- 灰盒渲染（色块+文字），无正式美术/音频
- 地图为单章手工 JSON，M1 引入 Tiled 地图与分包
- 战斗无数值飘字/动画队列，事件流已预留（`BattleEvent`）
- 未接微信登录/云存档/广告（M4）
