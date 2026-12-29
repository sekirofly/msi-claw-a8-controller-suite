import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from backend import runtime


class RuntimeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        for key in ('ROOT', 'UNIT', 'LEGACY', 'TRIAL', 'SYSTEM'):
            override = patch.object(runtime, key, self.base / key)
            override.start()
            self.addCleanup(override.stop)
        self.binary = runtime.ROOT / 'bin/inputplumber'
        for name in ('running', 'run', 'restart'):
            mock = patch.object(runtime, name)
            setattr(self, name, mock.start())
            self.addCleanup(mock.stop)
        self.running.return_value = runtime.SYSTEM
        self.run.side_effect = lambda *args: ('inputplumber 0.78.0' if args[0] == str(runtime.SYSTEM)
                                             else 'inputplumber 0.85.0')

    def test_offline_install_reuse_and_disable(self):
        self.assertEqual(runtime.select(True, Mock()), 'plugin')
        self.assertEqual(hashlib.sha256(self.binary.read_bytes()).hexdigest(), runtime.BINARY_HASH)
        self.assertTrue((runtime.ROOT / 'share/inputplumber/devices/50-msi_claw_a8_bz2e.yaml').is_file())
        self.running.return_value = self.binary
        runtime.select(True, Mock())
        self.restart.assert_called_once()
        self.assertEqual(runtime.select(False, Mock()), 'system')
        self.assertFalse(runtime.UNIT.exists())
        self.assertFalse(runtime.ROOT.exists())

    def test_missing_or_modified_a8_files_are_repaired_once(self):
        runtime.select(True, Mock())
        self.running.return_value = self.binary
        base = runtime.ROOT / 'share/inputplumber'
        for index, name in enumerate(runtime.A8_FILES):
            path = base / name
            if index:
                path.write_bytes(b'damaged')
            else:
                path.unlink()
        runtime.select(True, Mock())
        for name, digest in runtime.A8_FILES.items():
            self.assertEqual(hashlib.sha256((base / name).read_bytes()).hexdigest(), digest)
        runtime.select(True, Mock())
        self.assertEqual(self.restart.call_count, 2)

    def test_upgrade_hands_back_to_system(self):
        runtime.select(True, Mock())
        self.running.return_value = self.binary
        self.run.side_effect = None
        self.run.return_value = 'inputplumber 0.86.0'
        self.assertEqual(runtime.select(True, Mock()), 'system')
        self.assertFalse(runtime.UNIT.exists())
        self.assertEqual(self.restart.call_args.args[0], runtime.SYSTEM)

    def test_trial_rollback(self):
        trial = b'ExecStart=/run/claw-inputplumber-085/bin/inputplumber'
        runtime.TRIAL.write_bytes(trial)
        self.restart.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            runtime.select(True, Mock())
        self.assertFalse(runtime.UNIT.exists())
        self.assertEqual(runtime.TRIAL.read_bytes(), trial)
        self.run.assert_called_with('systemctl', 'restart', 'inputplumber.service')

    def test_corrupt_payload_leaves_service_untouched(self):
        archive = self.base / 'bad'
        archive.write_bytes(b'bad archive')
        with patch.object(runtime, 'ARCHIVE', archive), self.assertRaises(ValueError):
            runtime.select(True, Mock())
        self.restart.assert_not_called()
        self.assertFalse(runtime.UNIT.exists())

    def test_system_already_current(self):
        self.run.side_effect = None
        self.run.return_value = 'inputplumber 0.85.0'
        self.assertEqual(runtime.select(True, Mock()), 'system')
        self.restart.assert_not_called()
        self.assertFalse(runtime.ROOT.exists())

    def test_early_start_leaves_version_check_pending(self):
        self.running.side_effect = FileNotFoundError()
        with self.assertRaisesRegex(runtime.SuiteError, 'interface_unavailable'):
            runtime.select(True, Mock())
        self.restart.assert_not_called()

    def test_external_service_is_not_replaced(self):
        self.running.return_value = Path('/opt/custom/inputplumber')
        self.assertEqual(runtime.select(True, Mock()), 'external')
        self.restart.assert_not_called()

    def test_failed_owned_service_recovers_without_dbus(self):
        runtime.select(True, Mock())
        self.running.side_effect = FileNotFoundError()
        self.run.side_effect = lambda *args: 'failed' if 'ActiveState' in args else '0'
        discover = Mock(side_effect=AssertionError('no device yet'))
        self.assertEqual(runtime.select(True, discover), 'fallback')
        self.assertFalse(runtime.UNIT.exists())
        self.run.assert_called_with('systemctl', 'restart', 'inputplumber.service')

    def test_inactive_service_explicit_disable(self):
        runtime.select(True, Mock())
        self.running.side_effect = FileNotFoundError()
        self.run.side_effect = lambda *args: 'inactive' if 'ActiveState' in args else '0'
        self.assertEqual(runtime.select(False, Mock()), 'system')
        self.assertFalse(runtime.UNIT.exists())
        self.assertFalse(runtime.ROOT.exists())

    def test_cleanup_keeps_unmarked_directory(self):
        runtime.ROOT.mkdir()
        runtime.remove_runtime()
        self.assertTrue(runtime.ROOT.exists())

    def test_starting_or_modified_service_is_left_alone(self):
        runtime.select(True, Mock())
        self.running.side_effect = FileNotFoundError()
        self.run.side_effect = lambda *args: 'activating'
        with self.assertRaisesRegex(runtime.SuiteError, 'interface_unavailable'):
            runtime.select(True, Mock())
        self.assertTrue(runtime.UNIT.exists())
        runtime.UNIT.write_bytes(b'custom')
        with self.assertRaises(ValueError):
            runtime.select(False, Mock())
        self.assertEqual(runtime.UNIT.read_bytes(), b'custom')
