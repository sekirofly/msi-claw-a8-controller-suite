# MSI Claw A8 Controller Suite

[![最新版本](https://img.shields.io/github/v/release/sekirofly/msi-claw-a8-controller-suite?style=for-the-badge&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=C2410C&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases/latest)
[![累计下载](https://img.shields.io/github/downloads/sekirofly/msi-claw-a8-controller-suite/total?style=for-the-badge&label=%E7%B4%AF%E8%AE%A1%E4%B8%8B%E8%BD%BD&color=15803D&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases)

MSI Claw A8（BZ2EM / MS-1T8K）内置手柄的 Decky 插件。本项目非 MSI 官方产品，不支持将其他 Claw 型号视为已兼容设备。

[English](README.md)

## 界面预览

以下为使用插件实际界面组件和示例数据生成的模拟预览，Steam 原生外观可能略有不同。

| 主页（快捷面板） | 按键映射 |
| --- | --- |
| ![插件主页：当前游戏、按键方案与震动控制](docs/assets/ui/zh-home.png) | ![按键映射编辑器](docs/assets/ui/zh-mappings.png) |

| 手柄设置 | 维护与关于 |
| --- | --- |
| ![背键模式与震动设置](docs/assets/ui/zh-hardware.png) | ![插件管理与手柄修复](docs/assets/ui/zh-maintenance.png) |

## 功能

- **按键映射：**将内置手柄按键（包括左 M2、右 M1）映射为手柄按键、键盘按键或鼠标按键。
- **默认与游戏专用方案：**设置通用的默认按键，为不同游戏创建专用方案，并在方案之间复制映射。
- **陀螺仪：**启用管理时，内置手柄使用带陀螺仪数据的 Steam Deck 手柄输出。可在 Steam Input 的游戏布局中设置陀螺仪。左 M2 和右 M1 在基础映射中对应 L4 和 R4。运动输出已在 A8 上用 InputPlumber 0.85.0 验证。
- **震动调整与测试：**分别调整左右震动强度，并向内置手柄发送短暂震动进行测试。调整自动保存，对所有游戏生效。
- **背键硬件模式：**提供 Macro、Combination、Disabled 三种模式的切换入口。SteamOS 推荐使用 Macro；Combination 用于 Windows 下的背键组合快捷操作。
- **一键修复手柄** 休眠唤醒后震动消失时，点“维护与关于 → 修复手柄”。插件会软件重置内置手柄，等它重新连接后自动重试当前映射。若仍缺少背键等输入，会重启一次 InputPlumber 并再次应用。全程离线，通常无需重装或重启掌机。完成后请测试震动。
- **检查与一键更新：**在主页底部或“维护与关于”顶部手动检查最新正式版，有新版时确认即可更新。保留配置、自动重启 Decky，不重置手柄，不在后台自动检查。

首次安装默认启用管理。选择“恢复系统默认并停用”后，内置手柄恢复系统默认配置，管理保持停用，直到再次启用。按键映射只针对内置手柄。

## 安装与更新

**前置条件：**安装 [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader)，并禁用所有其他手柄管理插件，例如 DeckyPlumber。

### InputPlumber 与陀螺仪

建议使用 **0.85.0 或更新版本**。在 A8 上，0.78.0 的体感幅度偏小，方向也可能有误。在线安装、离线 ZIP 和插件内更新均包含 0.85.0。插件启动或启用管理时检查版本，系统版较旧时自动使用随包版本。切换会重启 InputPlumber，手柄可能短暂断开。

在“维护与关于 → 诊断信息”查看版本和来源，或在 Konsole 运行以下命令检查正在运行的服务。

```sh
sudo "/proc/$(systemctl show -p MainPID --value inputplumber.service)/exe" --version
```

插件通过 systemd 覆盖文件选择版本，保留 SteamOS 原程序。停用管理、使用插件的“干净卸载”或系统升级到 0.85.0 及以上后再次启动插件，都会恢复系统版。自定义服务由用户管理。切换失败时请查看诊断，旧版本的体感可能不准确。

### 在线安装

以下固定命令会安装或更新到最新发布的正式版。

在 SteamOS 桌面模式打开 Konsole，以普通用户运行：

```sh
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash
```

更新保留按键方案和管理选择。安装完成后，请保存工作并重启掌机。

<details>
<summary>高级选项：自定义 Decky 目录</summary>

默认 Decky 目录为 `~/homebrew`。只有 Decky 安装在其他位置时才需要指定实际目录；将下方示例路径替换为你的 Decky 目录。

```sh
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- install --decky-home /绝对路径/homebrew
```

</details>

### 离线安装

1. 在有网的设备上，从 [Releases](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases/latest) 下载附件 `msi-claw-a8-controller-suite.zip`，**不要下载 GitHub 的 Source code 压缩包**。
2. 通过 U 盘等方式将 ZIP 拷到掌机，例如 `~/Downloads/`。保留 ZIP，不要解压。
3. 打开 Decky 设置 → 通用，开启“开发者模式”。
4. 进入“开发者”→“从 ZIP 压缩文件安装插件”→“浏览文件”，选择本地 ZIP，按 Decky 提示确认安装。
5. 安装完成后保存工作、重启掌机，再打开插件检查状态。

此安装路径不运行 `install.sh`，安装所需代码和 Python 依赖已在 ZIP 内，无需联网下载。

<details>
<summary>可选：校验下载文件</summary>

从同一版本的发布页额外下载 `msi-claw-a8-controller-suite.zip.sha256`，与 ZIP 放在同一目录。在桌面模式 Konsole 中运行以下命令，检查下载或传输是否损坏。Decky 本地安装不需要这个校验文件。


```sh
cd ~/Downloads
sha256sum -c msi-claw-a8-controller-suite.zip.sha256
```

</details>

这是 Decky 自带的本地安装入口，无需另一个安装包。“清除配置并重新安装”会联网下载发行包。

## 维护与卸载

| 操作 | 按键方案 | 手柄处理 |
| --- | --- | --- |
| 修复手柄 | 保留 | 软件重置内置手柄，管理启用时重新应用当前按键方案 |
| 清除配置并重新安装 | 删除默认和全部游戏方案 | 重装文件并软件重置内置手柄 |
| 干净卸载 | 删除 | 恢复系统默认后移除插件 |

修复手柄后，等待手柄重新连接，再测试震动。如果 InputPlumber 仍缺少方案所需的输入，插件会重启该服务一次并自动重新应用。手柄可能短暂断开，背键模式和震动强度可能回到设备默认值。

重装和卸载需要等待 Decky 自动重启。重装后还需要**正常重启整台掌机**。

终端入口（`reinstall` 清除按键方案，保留管理启用选择）：

```sh
# 清除方案、重装并软件重置手柄，完成后重启掌机
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- reinstall --reset-controller
# 卸载
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- uninstall
# 使用已安装文件离线卸载
python3 ~/homebrew/plugins/msi-claw-a8-controller-suite/installer.py uninstall
```

卸载恢复失败会保留安装。明确需要跳过恢复时可加 `--skip-restore`，此时设备状态不会恢复。旧 recovery.json 仅作备份，不参与运行；清除配置前归档到 `~/homebrew/.msi-claw-a8-controller-suite-recovery/`。

## 排查问题

先看“维护与关于”的诊断和重试提示。震动异常时先用“修复手柄”，再测试震动。仍无效可参考 [MSI 官方 EC 重置说明](https://www.msi.com/support/technical_details/HH_EC_Reset)。

诊断脚本会列出系统和实际运行的 InputPlumber 版本、当前映射及本次开机后的近期休眠记录。分享输出前，请检查设备标识、按键映射和日志中的个人信息。

```sh
sudo bash ~/homebrew/plugins/msi-claw-a8-controller-suite/diagnostics.sh
journalctl -u msi-claw-a8-controller-suite-maintenance --no-pager -n 100
```

如果配置文件损坏，打开“设置 → 维护与关于”仍可检查更新、清除配置并重新安装或干净卸载。重装和卸载都会删除全部按键方案，请先备份。重装会保留有效的管理选择。管理文件损坏时，重装后默认停用管理。插件内更新失败后，Decky 重启并重新打开插件时会显示提示。

诊断只读取本地信息。“游戏检测”显示“事件监听”或“兼容模式（5 秒）”。后者状态不变时不调用后端或写设备。calls.log 与一个备份合计约 128 KiB，普通状态读取仅保留内存记录；宿主日志由 Decky/系统配置管理。

系统默认读取 InputPlumber 系统数据目录中的 `profiles/default.yaml` 和 `devices/50-msi_claw_a8_bz2e.yaml`，优先 `/usr/local/share/inputplumber`，再用 `/usr/share/inputplumber`。不采用第三方 `/etc` 覆盖作为默认。包内包含纯 Python PyYAML，不修改系统 Python。

## 开发与许可

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
node --test tests/frontend.cjs
python3 -m unittest discover -s tests -v
python3 scripts/check_versions.py
```

打包需要 PyYAML 6.0.3：运行 `python3 scripts/package.py` 和 `python3 scripts/verify_package.py`。CI 另检查 Python 3.11/3.13、Ruff 和 Shell 语法。

GPL-3.0-only；依赖及原项目来源见 [THIRD_PARTY.md](THIRD_PARTY.md)。[历史设计](docs/design.zh-CN.md)、[整合评审](docs/integration-review.zh-CN.md)与[研究记录](docs/research.zh-CN.md)仅作追溯。

## 致谢

- 感谢 aarron-lee 及贡献者维护的 [DeckyPlumber](https://github.com/aarron-lee/DeckyPlumber)，为本项目提供架构与 InputPlumber API 用法参考。
- 感谢 [InputPlumber](https://github.com/ShadowBlip/InputPlumber) 提供手柄输入处理与虚拟设备支持。
- 感谢 [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) 提供插件平台与 Steam 界面集成。
- 本项目的硬件控制实现基于 [MSI Claw A8 Back Buttons & Rumble](https://github.com/sekirofly/msi-claw-a8-back-buttons-rumble)。

来源、复用范围和许可声明见 [THIRD_PARTY.md](THIRD_PARTY.md) 与 [third_party/](third_party/)。
