# MSI Claw A8 Controller Suite

[![release](https://img.shields.io/github/v/release/sekirofly/msi-claw-a8-controller-suite?style=for-the-badge&label=release&color=C2410C&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases/latest)
[![downloads](https://img.shields.io/github/downloads/sekirofly/msi-claw-a8-controller-suite/total?style=for-the-badge&label=downloads&color=15803D&labelColor=141417)](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases)

A Decky plugin for MSI Claw A8 on SteamOS. Adds gyro support, per-game button remapping, back-button controls, rumble adjustment and one-click controller recovery.

Built for the internal controller on **MSI Claw A8 (BZ2EM / MS-1T8K)**. This community project is independent of MSI.

[简体中文](README.zh-CN.md)

## Interface preview

Simulated previews rendered from the plugin's UI components with sample data. Steam's native appearance may differ.

| Home (quick panel) | Button mappings |
| --- | --- |
| ![Plugin home: current game, mappings and rumble controls](docs/assets/ui/en-home.png) | ![Button mapping editor](docs/assets/ui/en-mappings.png) |

| Controller settings | Maintenance & About |
| --- | --- |
| ![Back-button modes and rumble controls](docs/assets/ui/en-hardware.png) | ![Plugin management and controller repair](docs/assets/ui/en-maintenance.png) |

## Features

| Feature | What you can do |
| --- | --- |
| Gyroscope | Configure motion aiming and activation in Steam Input |
| Button remapping | Map built-in buttons to gamepad buttons, keyboard keys or mouse buttons |
| Per-game layouts | Switch layouts automatically with each game and copy existing mappings |
| Back buttons | Remap Left M2 and Right M1 and switch between three hardware modes |
| Rumble | Adjust each side independently with automatic saving and a half-second test pulse |
| One-click repair | Reset the controller offline and reapply active mappings if rumble stops after sleep |
| In-plugin updates | Check for stable releases and update while keeping your layouts and management preference |

## Install and update

**Prerequisites:** Install [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) and disable all other controller-management plugins, such as DeckyPlumber.

On a standard SteamOS installation, the plugin automatically selects a compatible InputPlumber version.

### Online installation

This fixed command installs or updates to the latest published stable release.

Run as your normal desktop user in SteamOS Konsole:

```sh
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash
```

Updates retain mappings and the management preference. After installation, save your work and reboot the handheld.

<details>
<summary>Advanced: custom Decky directory</summary>

The default Decky directory is `~/homebrew`. Specify a directory only if Decky is installed elsewhere. Replace the example path below with your actual Decky directory.

```sh
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- install --decky-home /absolute/homebrew
```

</details>

### Offline installation

1. On a connected device, download the `msi-claw-a8-controller-suite.zip` release asset from [Releases](https://github.com/sekirofly/msi-claw-a8-controller-suite/releases/latest). **Do not use GitHub's Source code archives.**
2. Copy the ZIP to the handheld, for example into `~/Downloads/`, using a USB drive. Keep the ZIP intact; do not extract it.
3. Open Decky Settings → General and enable Developer mode.
4. Open Developer → Install Plugin from ZIP File → Browse, select the local ZIP, and confirm Decky's installation prompts.
5. Save work, reboot the handheld after installation, and check plugin status.

This path does not run `install.sh`. The ZIP includes the prebuilt plugin and its required Python dependencies, so installation requires no network downloads.

<details>
<summary>Optional: verify the downloaded file</summary>

Download `msi-claw-a8-controller-suite.zip.sha256` from the same release and put it alongside the ZIP. Run the following in desktop-mode Konsole to check for download or transfer corruption. Decky's local ZIP installer does not require this file.

```sh
cd ~/Downloads
sha256sum -c msi-claw-a8-controller-suite.zip.sha256
```

</details>

### Update from the plugin

Select **Check for updates** at the bottom of the home panel or the top of **Maintenance & About**. If a release is available, confirm the update and wait for Decky to restart. Updates leave the controller untouched. The plugin only checks when you ask.

<details>
<summary>InputPlumber and gyro support</summary>

Use **0.85.0 or later**. On the A8, 0.78.0 reports too little motion and can mix up axes. Online installs, local ZIPs and in-plugin updates include 0.85.0. At startup or when you enable management, the plugin checks the system version and uses the bundled copy on older systems. Switching restarts InputPlumber and can briefly disconnect controllers.

Check the version and provider under Maintenance & About → Diagnostics, or run this in Konsole to check the running service.

```sh
sudo "/proc/$(systemctl show -p MainPID --value inputplumber.service)/exe" --version
```

The plugin uses a systemd drop-in and keeps the SteamOS binary intact. Disabling management, using Clean uninstall, or starting the plugin after SteamOS supplies 0.85.0 or later returns control to the system. Custom services remain user-managed. If switching fails, check Diagnostics. Gyro readings on older versions may be inaccurate.

</details>

## Getting started

Management starts enabled and mappings apply only to the built-in controller. Select **Restore system defaults and disable** in **Maintenance & About** to keep management off across reboots until you enable it again.

- **Gyro** — Enable Steam Input for the game. Open its controller layout and choose the gyro behavior, sensitivity and activation button under **Gyro**. Steam may show trackpads and extra back buttons because the plugin emulates a Steam Deck controller. Leave those unused on the A8.
- **Back buttons** — Left M2 maps to L4 and Right M1 to R4 by default. Keep **Macro** on SteamOS. **Combination** supports Windows shortcuts and **Disabled** turns off both back buttons. Both share one hardware mode.
- **Per-game layouts** — Launch a game and choose **Create custom buttons for this game** in the home panel. Edit or copy mappings, turn on **Use this game’s custom buttons** and save. Games without an enabled custom layout use the default buttons.

## Maintenance and removal

| Action | Mappings | Controller |
| --- | --- | --- |
| Repair controller | Retain | Software-reset the internal controller and reapply the active mappings if management is enabled |
| Clear configurations and reinstall | Delete default and all game configurations | Reinstall files and software-reset the controller |
| Clean uninstall | Delete | Restore system defaults, then remove plugin |

For Repair controller, wait for the controller to reconnect and then test rumble. If InputPlumber still cannot see the required inputs, the plugin restarts that service once and retries applying the mappings. Controllers may briefly disconnect. Hardware mode and rumble strengths may return to device defaults after a software reset.

For reinstall or uninstall, wait for Decky to restart. Reinstall also requires a **full handheld reboot**.

Repair and clean uninstall work offline. Clearing configurations and reinstalling requires an internet connection.

<details>
<summary>Maintenance commands</summary>

```sh
# Clear mappings, reinstall and reset controller; reboot afterward
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- reinstall --reset-controller
# Uninstall
curl -fsSL https://raw.githubusercontent.com/sekirofly/msi-claw-a8-controller-suite/main/install-latest.sh | bash -s -- uninstall
# Offline uninstall using installed files
python3 ~/homebrew/plugins/msi-claw-a8-controller-suite/installer.py uninstall
```

Failed uninstall restoration preserves the installation. `--skip-restore` explicitly bypasses restoration. Legacy recovery.json files are backups only, archived under `~/homebrew/.msi-claw-a8-controller-suite-recovery/` before clearing configuration.

</details>

## FAQ

**Rumble stopped after sleep. How do I restore it?**

Select **Repair controller** in **Maintenance & About**. Wait for reconnection and test rumble. A reinstall or reboot is usually unnecessary. If rumble still fails, follow [MSI’s EC reset instructions](https://www.msi.com/support/technical_details/HH_EC_Reset).

**Why is gyro movement so small?**

Check the InputPlumber version and source under **Maintenance & About → Diagnostics**. We recommend 0.85.0 or later. Check the gyro activation conditions in the game’s controller layout as well.

**Can I still use maintenance with damaged settings?**

Yes. **Maintenance & About** still offers updates, reinstall and uninstall. Back up your mappings first, as reinstall and uninstall delete all layouts. Reinstall keeps a valid management preference and disables management if that preference is corrupt.

**Why do I still see the old version after updating?**

Reopen the plugin to check for a failure notice. Check your connection and try again, or use the offline installation steps above.

<details>
<summary>Advanced diagnostics</summary>

The diagnostic script lists the system and running InputPlumber versions, live mappings and recent suspend events from this boot. Review device identifiers, mappings and logs for private information before sharing.

```sh
sudo bash ~/homebrew/plugins/msi-claw-a8-controller-suite/diagnostics.sh
journalctl -u msi-claw-a8-controller-suite-maintenance --no-pager -n 100
```

Diagnostics are read-only and local. Game detection shows **Events** or **Compatibility (5 s)**. Compatibility mode checks frontend state every five seconds without backend calls or device writes when unchanged. calls.log plus one backup is bounded near 128KiB; successful state reads stay in memory. Decky/system logs follow host policies.

</details>

<details>
<summary>Development and build</summary>

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
node --test tests/frontend.cjs
python3 -m unittest discover -s tests -v
python3 scripts/check_versions.py
```

Packaging requires PyYAML 6.0.3: run scripts/package.py and scripts/verify_package.py. CI also checks Python 3.11/3.13, Ruff and shell syntax.

Installed defaults use profiles/default.yaml and devices/50-msi_claw_a8_bz2e.yaml under `/usr/local/share/inputplumber` when present, otherwise `/usr/share/inputplumber`. Third-party `/etc` overrides are not treated as defaults. Pure-Python PyYAML is bundled; system Python is not modified.

</details>

## License

GPL-3.0-only. Dependencies and original project attribution: [THIRD_PARTY.md](THIRD_PARTY.md). [Design](docs/design.zh-CN.md), [integration review](docs/integration-review.zh-CN.md) and [research](docs/research.md) remain historical references.

## Acknowledgments

- [DeckyPlumber](https://github.com/aarron-lee/DeckyPlumber) by aarron-lee and its contributors, for the architectural and InputPlumber API usage reference.
- [InputPlumber](https://github.com/ShadowBlip/InputPlumber), which provides controller input processing and virtual device support.
- [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader), which provides the plugin platform and Steam UI integration.
- [MSI Claw A8 Back Buttons & Rumble](https://github.com/sekirofly/msi-claw-a8-back-buttons-rumble), the original hardware-control implementation this suite builds on.

Source provenance, reuse details and license notices are recorded in [THIRD_PARTY.md](THIRD_PARTY.md) and [third_party/](third_party/).
