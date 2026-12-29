# MSI Claw A8 Controller Suite

[![最新版本](https://img.shields.io/github/v/release/sekirofly/msi-claw-a8-controller-suite?style=for-the-badge&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=C2410C&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases/latest)
[![累计下载](https://img.shields.io/github/downloads/sekirofly/msi-claw-a8-controller-suite/total?style=for-the-badge&label=%E7%B4%AF%E8%AE%A1%E4%B8%8B%E8%BD%BD&color=15803D&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases)

这款 Decky 插件为运行 SteamOS 的 MSI Claw A8 提供陀螺仪支持、按键映射、背键管理、震动调节和一键手柄修复。

支持 **MSI Claw A8（BZ2EM / MS-1T8K）** 的内置手柄。本项目由社区开发，与 MSI 官方无关。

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

| 功能 | 说明 |
| --- | --- |
| 陀螺仪 | 在 Steam Input 中设置体感瞄准和激活条件 |
| 按键映射 | 将内置手柄按键映射为手柄、键盘或鼠标按键 |
| 游戏专用方案 | 随游戏自动切换方案，也可从已有方案复制映射 |
| 背键管理 | 自定义左 M2 和右 M1，切换三种背键硬件模式 |
| 震动调节 | 分别调整左右震动强度，自动保存并支持 0.5 秒测试 |
| 一键修复 | 休眠后震动消失时，离线重置内置手柄并重新应用当前方案 |
| 一键更新 | 手动检查正式版并在插件内更新，保留按键方案和管理选择 |

## 安装与更新

**前置条件：**安装 [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader)，并禁用所有其他手柄管理插件，例如 DeckyPlumber。

插件会自动为标准 SteamOS 安装选择兼容的 InputPlumber 版本，通常无需手动升级。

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

### 插件内更新

在主页底部或 **维护与关于** 顶部选择 **检查更新**。发现新版本后，确认更新并等待 Decky 自动重启。更新不会重置手柄，插件也不会在后台检查更新。

<details>
<summary>InputPlumber 与陀螺仪</summary>

建议使用 **0.85.0 或更新版本**。在 A8 上，0.78.0 的体感幅度偏小，方向也可能有误。在线安装、离线 ZIP 和插件内更新均包含 0.85.0。插件启动或启用管理时检查版本，系统版较旧时自动使用随包版本。切换会重启 InputPlumber，手柄可能短暂断开。

在“维护与关于 → 诊断信息”查看版本和来源，或在 Konsole 运行以下命令检查正在运行的服务。

```sh
sudo "/proc/$(systemctl show -p MainPID --value inputplumber.service)/exe" --version
```

插件通过 systemd 覆盖文件选择版本，保留 SteamOS 原程序。停用管理、使用插件的“干净卸载”或系统升级到 0.85.0 及以上后再次启动插件，都会恢复系统版。自定义服务由用户管理。切换失败时请查看诊断，旧版本的体感可能不准确。

</details>

## 使用说明

首次安装默认启用管理，按键映射仅作用于内置手柄。在 **维护与关于** 选择 **恢复系统默认并停用** 后，即使重启也会保持停用，直到手动重新启用。

- **陀螺仪** — 为游戏启用 Steam Input，打开该游戏的控制器布局，在“陀螺仪”中选择瞄准方式、灵敏度和激活键。插件提供 Steam Deck 手柄输出，因此布局中可能出现 A8 没有的触摸板和额外背键，留空即可。
- **背键** — 左 M2 默认对应 L4，右 M1 对应 R4。SteamOS 下建议保持 **Macro**。**Combination** 用于 Windows 组合快捷键，**Disabled** 禁用背键。两个背键共用同一硬件模式。
- **游戏专用方案** — 启动游戏，打开插件主页，选择 **为本游戏创建专用按键**。设置映射或复制已有方案，启用 **使用本游戏专用按键** 并保存。未启用专用方案的游戏使用默认按键。

## 维护与卸载

| 操作 | 按键方案 | 手柄处理 |
| --- | --- | --- |
| 修复手柄 | 保留 | 软件重置内置手柄，管理启用时重新应用当前按键方案 |
| 清除配置并重新安装 | 删除默认和全部游戏方案 | 重装文件并软件重置内置手柄 |
| 干净卸载 | 删除 | 恢复系统默认后移除插件 |

修复手柄后，等待手柄重新连接，再测试震动。如果 InputPlumber 仍缺少方案所需的输入，插件会重启该服务一次并自动重新应用。手柄可能短暂断开，背键模式和震动强度可能回到设备默认值。

重装和卸载需要等待 Decky 自动重启。重装后还需要**正常重启整台掌机**。

修复手柄和干净卸载可离线执行。清除配置并重新安装需要联网下载发行包。

<details>
<summary>终端维护命令</summary>

```sh
# 清除方案、重装并软件重置手柄，完成后重启掌机
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- reinstall --reset-controller
# 卸载
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- uninstall
# 使用已安装文件离线卸载
python3 ~/homebrew/plugins/msi-claw-a8-controller-suite/installer.py uninstall
```

卸载恢复失败会保留安装。明确需要跳过恢复时可加 `--skip-restore`，此时设备状态不会恢复。旧 recovery.json 仅作备份，不参与运行；清除配置前归档到 `~/homebrew/.msi-claw-a8-controller-suite-recovery/`。

</details>

## 常见问题

**休眠唤醒后没有震动怎么办？**

在 **维护与关于** 选择 **修复手柄**，等待手柄重新连接后测试震动。通常无需重装或重启掌机。仍无效时可参考 [MSI 官方 EC 重置说明](https://www.msi.com/support/technical_details/HH_EC_Reset)。

**体感幅度很小怎么办？**

在 **维护与关于 → 诊断信息** 查看 InputPlumber 版本和来源。建议使用 0.85.0 或更高版本。确认游戏布局中的陀螺仪激活条件已满足。

**配置损坏后还能维护吗？**

可以。打开 **维护与关于** 仍可检查更新、重装或卸载。重装和卸载都会删除所有按键方案，请先备份。重装保留有效的管理选择，管理文件损坏时默认停用。

**更新后还是旧版怎么办？**

重新打开插件查看失败提示，确认网络可用后再试。也可以使用上面的离线安装步骤。

<details>
<summary>高级诊断</summary>

诊断脚本会列出系统和实际运行的 InputPlumber 版本、当前映射及本次开机后的近期休眠记录。分享输出前，请检查设备标识、按键映射和日志中的个人信息。

```sh
sudo bash ~/homebrew/plugins/msi-claw-a8-controller-suite/diagnostics.sh
journalctl -u msi-claw-a8-controller-suite-maintenance --no-pager -n 100
```

诊断只读取本地信息。“游戏检测”显示“事件监听”或“兼容模式（5 秒）”。后者状态不变时不调用后端或写设备。calls.log 与一个备份合计约 128 KiB，普通状态读取仅保留内存记录；宿主日志由 Decky/系统配置管理。

</details>

<details>
<summary>开发与构建</summary>

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
node --test tests/frontend.cjs
python3 -m unittest discover -s tests -v
python3 scripts/check_versions.py
```

打包需要 PyYAML 6.0.3：运行 `python3 scripts/package.py` 和 `python3 scripts/verify_package.py`。CI 另检查 Python 3.11/3.13、Ruff 和 Shell 语法。

系统默认读取 InputPlumber 系统数据目录中的 `profiles/default.yaml` 和 `devices/50-msi_claw_a8_bz2e.yaml`，优先 `/usr/local/share/inputplumber`，再用 `/usr/share/inputplumber`。不采用第三方 `/etc` 覆盖作为默认。包内包含纯 Python PyYAML，不修改系统 Python。

</details>

## 许可证

GPL-3.0-only；依赖及原项目来源见 [THIRD_PARTY.md](THIRD_PARTY.md)。[历史设计](docs/design.zh-CN.md)、[整合评审](docs/integration-review.zh-CN.md)与[研究记录](docs/research.zh-CN.md)仅作追溯。

## 致谢

- 感谢 aarron-lee 及贡献者维护的 [DeckyPlumber](https://github.com/aarron-lee/DeckyPlumber)，为本项目提供架构与 InputPlumber API 用法参考。
- 感谢 [InputPlumber](https://github.com/ShadowBlip/InputPlumber) 提供手柄输入处理与虚拟设备支持。
- 感谢 [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) 提供插件平台与 Steam 界面集成。
- 本项目的硬件控制实现基于 [MSI Claw A8 Back Buttons & Rumble](https://github.com/sekirofly/msi-claw-a8-back-buttons-rumble)。

来源、复用范围和许可声明见 [THIRD_PARTY.md](THIRD_PARTY.md) 与 [third_party/](third_party/)。
