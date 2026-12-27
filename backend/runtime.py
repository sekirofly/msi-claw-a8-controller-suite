"""Select a verified InputPlumber service on A8, leaving SteamOS files intact."""
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import time

from .config import SuiteError

SYSTEM = Path('/usr/bin/inputplumber')
ROOT = Path('/var/lib/msi-claw-a8-inputplumber-085')
UNIT = Path('/etc/systemd/system/inputplumber.service.d/90-controller-suite.conf')
LEGACY = UNIT.with_name('90-claw-inputplumber-085.conf')
TRIAL = Path('/run/systemd/system/inputplumber.service.d/90-claw-gyro-trial.conf')
ARCHIVE = Path(__file__).resolve().parents[1] / 'third_party/inputplumber-x86_64.tar.gz'
DIGEST = '8200b08a328d516c26c27b385091293127188c6a04802ee3412f138ce8819939'
BINARY_HASH = '22eda83e6bb37119186f4d6bae5293f372c698f51ccbaf79b37d2c46f7c2fe04'


def run(*args):
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=18).stdout.strip()


def version(binary):
    value = run(str(binary), '--version')
    match = re.fullmatch(r'inputplumber (\d+)\.(\d+)\.(\d+)', value)
    if not match:
        raise ValueError('Unrecognized InputPlumber version')
    return tuple(map(int, match.groups()))


def running():
    pid = int(run('systemctl', 'show', '-p', 'MainPID', '--value', 'inputplumber.service'))
    return Path(f'/proc/{pid}/exe').readlink()


# Files used by the A8 composite, pinned to the verified 0.85.0 archive.
A8_FILES = {
    'devices/50-msi_claw_a8_bz2e.yaml': '098e2e6708bdaa524230ddc2653e7d70c253bb43500a455dc3d7f707aa478756',
    'profiles/default.yaml': 'f73795f5292f21ea183add122d88dbdf02dfd2f3f7df8227f5b72fc5da92df40',
    'capability_maps/msiclaw_type1.yaml': 'ff70954530b3863ceed51cd5f60d0d07be601c563b314a3d2184858d98f2d56c',
}


def install_runtime():
    repairs = []
    share = ROOT / 'share/inputplumber'
    if ROOT.exists():
        if (ROOT.is_symlink() or not (ROOT / '.suite').is_file()
                or hashlib.sha256((ROOT / 'bin/inputplumber').read_bytes()).hexdigest() != BINARY_HASH):
            raise ValueError('Unexpected runtime directory')
        resolved_share = ROOT.resolve() / "share/inputplumber"
        for name, digest in A8_FILES.items():
            path = share / name
            if path.resolve() != resolved_share / name:
                raise ValueError('Unexpected runtime symlink')
            if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                repairs.append(name)
        if not repairs:
            return False
    with tempfile.TemporaryDirectory(dir=ROOT.parent) as temp:
        with ARCHIVE.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != DIGEST:
                raise ValueError('Invalid bundled archive')
            stream.seek(0)
            with tarfile.open(fileobj=stream, mode='r:gz') as archive:
                for item in archive:
                    if item.isfile() and (item.name == 'inputplumber/usr/bin/inputplumber'
                                          or item.name.startswith('inputplumber/usr/share/inputplumber/')):
                        archive.extract(item, temp, filter='data')
        staged = Path(temp) / 'inputplumber/usr'
        if version(staged / 'bin/inputplumber') != (0, 85, 0):
            raise ValueError('Unexpected bundled version')
        if repairs:
            for name in repairs:
                path = share / name
                path.parent.mkdir(parents=True, exist_ok=True)
                os.replace(staged / 'share/inputplumber' / name, path)
            return True
        (staged / '.suite').touch()
        staged.rename(ROOT)
        return False


def write_unit(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        stream.write(content)
    os.replace(stream.name, path)


def restart(expected, discover):
    run('systemctl', 'daemon-reload')
    run('systemctl', 'restart', 'inputplumber.service')
    for _ in range(24):
        try:
            if running() == expected:
                discover()
                return
        except (SuiteError, OSError, subprocess.SubprocessError):
            pass
        time.sleep(.25)
    raise SuiteError('inputplumber_restart_failed')


def remove_runtime():
    if not ROOT.is_symlink() and (ROOT / '.suite').is_file():
        shutil.rmtree(ROOT)


def select(enabled, discover):
    binary = ROOT / 'bin/inputplumber'
    # A missing /var payload must not prevent the stock service from booting.
    ours = (f"[Service]\nExecStart=\nExecStart=/bin/sh -c 'if [ -x {binary} ] && "
            f"[ -r {ROOT}/share/inputplumber/devices/50-msi_claw_a8_bz2e.yaml ]; then "
            f"exec /usr/bin/env XDG_DATA_HOME={ROOT}/share "
            f"XDG_DATA_DIRS={ROOT}/share:/usr/local/share:/usr/share {binary}; "
            f"fi; exec {SYSTEM}'\n").encode()
    previous = {}
    for path, marker in ((UNIT, ours), (LEGACY, b'/var/lib/claw-inputplumber-0.85.0/bin/inputplumber'),
                         (TRIAL, b'/run/claw-inputplumber-085/')):
        if path.exists():
            data = path.read_bytes()
            if path.is_symlink() or (data != ours if path == UNIT else marker not in data):
                raise ValueError('Unrecognized service override')
            previous[path] = data
    if not enabled and not previous and not ROOT.exists():
        return 'system'
    try:
        current = running()
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        # Never remove a custom override or race a service still starting.
        # A failed bundled daemon has no D-Bus device to discover first.
        if set(previous) == {UNIT}:
            state = run('systemctl', 'show', '-p', 'ActiveState', '--value', 'inputplumber.service')
            if (state == 'failed' or (not enabled and state == 'inactive')) and run(
                    'systemctl', 'show', '-p', 'MainPID', '--value', 'inputplumber.service') == '0':
                if UNIT.is_symlink() or UNIT.read_bytes() != ours:
                    raise ValueError('Changed service override')
                UNIT.unlink()
                # Do not roll back to a known broken override on discovery timeout.
                run('systemctl', 'daemon-reload')
                run('systemctl', 'reset-failed', 'inputplumber.service')
                run('systemctl', 'restart', 'inputplumber.service')
                if not enabled:
                    remove_runtime()
                return 'fallback' if enabled else 'system'
        # Decky can start before systemd has assigned the daemon a PID.
        raise SuiteError('interface_unavailable') from exc
    if current not in (SYSTEM, binary) and not any(
            str(current).startswith(prefix) and path in previous for path, prefix in (
                (TRIAL, '/run/claw-inputplumber-085/'), (LEGACY, '/var/lib/claw-inputplumber-0.85.0/'))):
        if previous:
            raise ValueError('Conflicting InputPlumber service')
        return 'external'
    bundled = enabled and version(SYSTEM) < (0, 85, 0)
    expected = binary if bundled else SYSTEM
    desired = {UNIT: ours} if bundled else {}
    repaired = bundled and install_runtime()
    if repaired or previous != desired or current != expected:
        try:
            for path, data in desired.items():
                write_unit(path, data)
            for path in previous.keys() - desired.keys():
                path.unlink()
            restart(expected, discover)
        except Exception:
            for path, data in previous.items():
                write_unit(path, data)
            for path in desired.keys() - previous.keys():
                path.unlink(missing_ok=True)
            run('systemctl', 'daemon-reload')
            run('systemctl', 'restart', 'inputplumber.service')
            if bundled and UNIT not in previous:
                remove_runtime()
            raise
    if not bundled:
        remove_runtime()
    return 'plugin' if bundled else 'system'
