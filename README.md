**[简体中文](README.md)** | [English](README.en.md)

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# AURORA RESCUE（极光夜航）

**8 次出击 · 32 个信标 · 24 项功绩 · 16 项改装 · 5 场极光风暴 · 3 档幽灵对手 · 3 种涂装 · 8 套救援系统**

**Aurora Rescue（极光夜航）**是一款原创 3D 北极夜间搜救飞行游戏，用 Three.js（r128，本地 vendored、零网络请求）构建。驾驶双引擎水陆两栖救援水上飞机，在动画的翡翠、紫罗兰、日冕品红与极地涡旋极光幕下，穿越月光冰封峡湾、雪冠山脊与漂流冰山。用体积探照灯、**救援绞车（`H`）**、**声呐脉冲（`F`）**、**照明弹（`G`）**、**FLIR 热成像相机（`V`）**、**医疗分诊**、**补给箱空投（`B`）**、**极光预报**与**破冰船会合**，在 **8 次逐步升级的出击**中救援 **32 个被困幸存者信标**，熬过 **5 场极光风暴**，与全息**幽灵对手**竞速，安装 **16 项机库改装**，解锁 **24 项功绩**，并降落在照明的**北极冰跑道**上。

## 系统与量化深度

- **8 次逐步升级的出击 + 选段练习**：
  1. *S-01 Fjord First Light 峡湾初光*（晴朗极夜，3400m）
  2. *S-02 Glacier Crosswind 冰川侧风*（风暴 1：太阳风阵风，3900m）
  3. *S-03 Whiteout Squall 白化雪暴*（风暴 2：大雪与快速机翼结冰，4400m）
  4. *S-04 Geomagnetic Storm 地磁风暴*（风暴 3：电紫极光、峡湾闪电与强切变，4900m）
  5. *S-05 Icebreaker Rendezvous 破冰船会合*（风暴 3：照明破冰船 *R/V Borealis* 加油与绞车作业，5300m）
  6. *S-06 Aurora Crown 极光之冠*（风暴 4：日冕极光冠涌，5700m）
  7. *S-07 Avalanche Valley 雪崩谷*（风暴 4：雪崩掩埋探险队与 FLIR 热搜，6100m）
  8. *S-08 Polar Dawn Medevac 极地黎明医疗后送*（风暴 5：极地涡旋崩塌终章与黎明边缘光，6500m）
- **32 个命名的被困幸存者信标**：搁浅极地营地（探险帐篷、损毁雪地车、无线电杆、浮冰），带高耸暖橙信号弹柱、发光双环空投圈、确定性分诊等级（`CRITICAL` 危重 / `SERIOUS` 重伤 / `STABLE` 稳定）、靶心计分与动画降落伞空投。
- **8 套主动北极救援系统（`rescue-systems.js` + `medevac-systems.js`）**：
  - **救援绞车（`H`）**：在幸存者营地附近低飞（<70m）慢飞（<34 m/s）放下绞车缆与发光救援篮，把幸存者直接接上机（`ABOARD n`），同时清除信标得奖励分与燃油。
  - **声呐脉冲（`F`）**：发出扩张的 3D 声环穿透白化雾，锁定最近未清除信标，HUD 实时显示距离/方位并脉冲照亮信号弹。
  - **照明弹（`G`）**：投下缓降的伞减速镁光照明弹照亮下方地形与营地；照明时穿过信标环得 **Flare-Guided Drop（照明引导空投）**奖励。
  - **极光预报**：在 *Calm 平静*、*Building 积聚*、*Substorm Peak 亚暴峰值*、*Decay 衰减*阶段间循环，带实时倒计时，动态调节侧风阵风强度。
  - **破冰船会合**：泛光照明的北极破冰船 *R/V Borealis* 沿峡湾开出开阔水道；低慢飞过其甲板加油并除机翼冰。
  - **FLIR 热成像相机（`V`）**：切换红外热光学——稀释白化雾、场景转高对比 FLIR 色板、脉冲显示热营地与信标特征、显示实时 `FLIR THERMAL: n heat signatures, nearest <name> <dist>m` 遥测，并奖励 **Thermal-Guided（热引导）**救援。
  - **医疗分诊与客舱稳定**：每个营地有确定性 `CRITICAL` / `SERIOUS` / `STABLE` 医疗等级，显示在 HUD 与信标准星；救援危重/重伤营地付大额分诊奖励，并跟踪实时客舱医疗舱稳定度（`CABIN: n aboard · m critical · stabilized x%`），客舱医疗舱加热器改装可加速。
  - **补给箱空投（`B`）**：投放有限的降落伞医疗补给箱（基础 4 个，改装可扩）；落在未清除营地空投半径内标记为 `SUPPLIED`，得分数、燃油与时间额度。
- **16 项机库改装（出击间按 7 / 8 / 9）**：除冰加热靴、辅助油箱、涡桨超速、升力北极襟翼、长束探照灯、风暴稳定陀螺、精密伞绞车、低温燃油喷射器、钛冰浮筒、绞车伺服、声呐阵列、照明弹发射器、**FLIR 热云台**、**客舱医疗舱加热器**、**补给箱架**、**雪崩信标接收器**。
- **24 项可解锁功绩与持久本地记录**：实时成就跟踪涵盖环空投、靶心、除冰恢复、峡湾掠飞、幽灵对手胜利、羽毛般触地、燃油储备纪律、IFR 驾驶舱飞行、绞车提取、白化声呐、照明引导空投、破冰船加油、极光冠王牌、**Medbay 100%**、**FLIR Thermal Lock**、**Critical Medevac**、**Supply Cache Drop**、**Avalanche Valley**、**Polar Vortex Ace**、**32-Beacon Vanguard**，持久化在 `localStorage`。
- **幽灵救援机对手（3 档配速）与双相机航电**：全息双桨水上飞机三档配速（*Coast Guard Patrol 海岸警卫巡逻*、*Nordic Ace 北欧王牌*、*Aurora Ghost 极光幽灵*）带实时分段差，外部追逐 HUD 带紧凑 8 系统救援与医疗面板 + 小地图，以及磨砂座舱盖 **Cockpit IFR 驾驶舱仪表飞行视图**，带背光表盘、ADI 球、圆形雷达、预报、声呐锁定、FLIR 与客舱分诊条。

## 操作

| 按键 | 动作 |
|---|---|
| `方向键` / `W A S D` | 俯仰与滚转（`I` 反转俯仰） |
| `Shift` / `Ctrl`（或 `T` 配 `W`/`S`） | 油门加 / 减 |
| `Space` | 涡轮加速 / 热除冰与空投奖励 |
| `H` | 救援绞车（营地上方低慢飞） |
| `F` | 声呐脉冲（白化信标锁定、方位与信号弹增强） |
| `G` | 投照明弹（照亮营地与照明引导空投奖励） |
| `V` | FLIR 热成像相机（热特征与热引导奖励） |
| `B` | 补给箱空投（降落伞医疗箱投到未清除营地） |
| `C` | 切换相机（追逐视图 / 磨砂驾驶舱 IFR） |
| `M` | 开关可选鼠标转向 |
| `7` / `8` / `9` | 出击间选机库改装 |
| `P` / `R` / `N` | 暂停 / 重开出击 / 程序化音效静音 |

## 玩法

直接用 `file://` 打开 `game/index.html`，或运行本地静态服务器：

```bash
node serve.ts
# 打开 http://localhost:8080
```

1. 在标题画面选**涂装**（3 种）与**幽灵对手配速档**（3 种），查看**极光预报**，点 **LAUNCH CAMPAIGN**（或点任意 **8 张出击卡**选段练习）。
2. 大白化时开 **FLIR 热成像相机（`V`）**或打**声呐脉冲（`F`）**定位掩埋营地，投**照明弹（`G`）**与**补给箱（`B`）**，用空中空投环或**救援绞车（`H`）**优先 **CRITICAL** 分诊营地。
3. 盯**机翼结冰**、**客舱医疗舱稳定度**与**极光预报**亚暴峰值计时——出击中途低飞过照明破冰船 *R/V Borealis* 加油除冰，或按 **Space** 热加速除冰。
4. 本次出击 4 个信标全变翡翠绿后，对准脉冲绿色进近频闪的**照明冰跑道**，轻拉平、柔和触地拿评级，在下一次出击前选**机库改装（7/8/9）**。
