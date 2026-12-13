# Source provenance and acknowledgments

Implementation provenance: `backend/hardware.py` derives from the existing v1.0.1 MIT sysfs discovery/read/write implementation, expanded with board/topology checks. Full original notice is retained in `third_party/hardware-controls-MIT.txt`. Build configuration, dependency lockfile, installer/maintenance runner, diagnostics and installer tests also derive from that MIT project.

| Source | Reviewed revision | Declared license | Role |
| --- | --- | --- | --- |
| [sekirofly/msi-claw-a8-back-buttons-rumble](https://github.com/sekirofly/msi-claw-a8-back-buttons-rumble) | v1.0.1 / 5f5dea3667e8dab47fe48aa83c65bebf7a9c2a38 | MIT, copyright 2026 sekirofly | Hardware-control baseline; MIT notice retained. |
| [aarron-lee/DeckyPlumber](https://github.com/aarron-lee/DeckyPlumber) | cebd2fcab2f6bc17968d1d4c4bf8cb9fa992b3a5 | GPL v3 license text; package identifies GPL V3.0 | Architectural and InputPlumber API usage reference; shared-profile store and UI were not copied. |
| [ShadowBlip/InputPlumber](https://github.com/ShadowBlip/InputPlumber) | v0.85.0 / 0f4b1995e9427463ac8af68ddcf316d07ca8a4dd | GPL-3.0-or-later | Unmodified [x86_64 release](https://github.com/ShadowBlip/InputPlumber/releases/tag/v0.85.0), corresponding source including build scripts and license in `third_party/inputplumber-x86_64.tar.gz`, `third_party/inputplumber-source.tar.gz` and `third_party/InputPlumber-LICENSE`. |

Project license choice: GPL-3.0-only. The GNU GPL v3 text in LICENSE is the standard license text, copied from the reviewed DeckyPlumber LICENSE. This does not imply upstream endorsement. DeckyPlumber is an architectural and API usage reference; its shared-profile store and UI were not copied into this implementation.

Before importing source, record source paths/revisions and preserve each applicable copyright/license notice. Audit Decky API/UI and other dependency requirements when dependencies are introduced. Existing MIT code retains its MIT notice within any GPL-distributed combined work.

Frontend dependency: `@decky/api` 1.1.3 is LGPL-2.1. `scripts/package.py` includes its source/license and this project's rebuildable sources in the CI development archive. React and UI are provided by Decky at runtime. The release archive also bundles pure-Python PyYAML 6.0.3 and its MIT license. Audit any additional dependencies before distribution.
