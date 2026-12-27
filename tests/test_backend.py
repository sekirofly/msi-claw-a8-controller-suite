import asyncio
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
import threading
from unittest.mock import Mock, patch
from backend.config import Store, SuiteError
from main import Plugin


class BackendTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.plugin=Plugin();self.plugin.store=Store(Path(self.tmp.name)/'config.json')
        self.applied=[]
        self.plugin.ip=SimpleNamespace(enabled=True, reconcile=lambda rules:self.applied.append(rules))
        self.plugin.status=lambda:{'config':self.plugin.store.snapshot(),'apply_error':self.plugin.apply_error}

    async def test_update_check_does_not_initialize_or_mutate_controller(self):
        with patch.object(self.plugin, 'setup', side_effect=AssertionError('device access')), \
             patch('backend.updates.check_latest', return_value={'available': True}) as check:
            result = await self.plugin.check_update()
        self.assertEqual(result, {'ok': True, 'data': {'available': True}})
        check.assert_called_once()
        self.assertEqual(self.applied, [])
        self.assertFalse(self.plugin.lock.locked())
        with patch('backend.updates.check_latest', side_effect=TimeoutError):
            result = await self.plugin.check_update()
        self.assertEqual(result['error'], 'update_unavailable')
        self.assertEqual(result['failure']['api'], 'internal_error')
        from backend.updates import UpdateCheckError
        with patch('backend.updates.check_latest', side_effect=UpdateCheckError('http_403', 'timeout')):
            result = await self.plugin.check_update()
        self.assertEqual(result['failure'], {'api': 'http_403', 'fallback': 'timeout'})

        self.assertEqual(self.applied, [])

    async def test_update_schedules_pinned_install_without_controller_reset(self):
        import json
        import os
        import shutil
        import subprocess
        import main
        home = Path(self.tmp.name) / 'homebrew'
        root = home / 'plugins' / 'msi-claw-a8-controller-suite'
        root.mkdir(parents=True)
        source = Path(main.__file__).parent
        for name in ('installer.py', 'maintenance_runner.py', 'plugin.json'):
            shutil.copyfile(source / name, root / name)
        settings = home / 'settings' / 'msi-claw-a8-controller-suite'
        settings.mkdir(parents=True)
        job = Path(self.tmp.name) / 'job'
        job.mkdir()
        env = {'DECKY_HOME': str(home), 'DECKY_PLUGIN_SETTINGS_DIR': str(settings)}
        with patch.dict(os.environ, env), patch('main.__file__', str(root / 'main.py')), \
             patch('tempfile.mkdtemp', return_value=str(job)), \
             patch('subprocess.run', return_value=subprocess.CompletedProcess([], 0)) as launch:
            (settings / 'config.json').write_text('{')
            self.plugin.store = None
            result = await self.plugin.maintenance('update', '9.8.7')
            self.assertIsNone(self.plugin.store)
        self.assertTrue(result['ok'], result)
        args = launch.call_args.args[0]
        self.assertEqual(args[-5:], ['install', '--decky-home', str(home), '--update-version', '9.8.7'])
        self.assertNotIn('--reset-controller', args)
        self.assertTrue(self.plugin.maintaining)
        self.assertEqual(self.applied, [])
        self.assertEqual(json.loads((root / 'plugin.json').read_text())['name'], 'MSI Claw A8 Controller Suite')

    async def test_update_rejects_invalid_or_nonnewer_release_before_launch(self):
        import subprocess
        for version in (None, '../main', '0.0.1', '9.8.7-alpha.1'):
            with self.subTest(version=version), patch.object(subprocess, 'run') as launch:
                result = await self.plugin.maintenance('update', version)
                self.assertEqual(result['error'], 'invalid_rules')
                launch.assert_not_called()
                self.assertFalse(self.plugin.maintaining)

    async def test_status_reuses_one_fresh_hardware_discovery(self):
        identity = {'usb': 'internal', 'events': []}
        self.plugin.ip = SimpleNamespace(enabled=True, ready=True, restore_pending=False,
                                         expected_targets=['deck-uhid'], status=lambda found: {'targets':['deck-uhid'], 'profile_matches':True})
        with patch.object(self.plugin.hardware, 'discover', return_value=identity) as discover, \
             patch.object(self.plugin.hardware, 'state', return_value={'mode':'macro'}) as state:
            result = Plugin.status(self.plugin)
        discover.assert_called_once()
        state.assert_called_once_with(identity)
        self.assertTrue(result['consistent'])

    async def test_repair_restarts_inputplumber_once_for_missing_back_buttons(self):
        old = {'path': 'old-hid', 'usb': 'internal'}
        new = {'path': 'new-hid', 'usb': 'internal'}
        self.plugin.hardware = Mock()
        self.plugin.hardware.discover.side_effect = [old, old, SuiteError('device_missing'), new]
        self.plugin.game = '42'
        self.plugin.store.save('42', 'Game', {'M2': ['B']}, True, 0)
        reconcile = Mock(side_effect=[SuiteError('source_unavailable')] * 3 +
                         [SuiteError('composite_missing'), None])
        self.plugin.ip = SimpleNamespace(enabled=True, restore_pending=False, ready=True, reconcile=reconcile)
        with patch('main.time.sleep'), patch('main.subprocess.run') as restart:
            result = await self.plugin.repair_controller()
        self.assertEqual(result, {'ok': True, 'data': True})
        self.plugin.hardware.reset_controller.assert_called_once_with()
        restart.assert_called_once()
        self.assertEqual(restart.call_args.args[0], ['systemctl', 'restart', 'inputplumber.service'])
        self.assertEqual(reconcile.call_count, 5)
        self.assertTrue(all(call.args == ({'M2': ['B']},) for call in reconcile.call_args_list))
        self.assertEqual(self.plugin.applied, '42')

    async def test_repair_keeps_management_disabled(self):
        self.plugin.hardware = Mock()
        self.plugin.hardware.discover.side_effect = [{'path': path, 'usb': 'internal'} for path in ('old', 'new')]
        self.plugin.ip = SimpleNamespace(enabled=False, restore_pending=False, ready=False, reconcile=Mock())
        with patch('main.subprocess.run') as restart:
            result = await self.plugin.repair_controller()
        self.assertTrue(result['ok'], result)
        restart.assert_not_called()
        self.assertFalse(self.plugin.ip.enabled)
        self.assertIsNone(self.plugin.applied)

    async def test_repair_does_not_retry_or_restart_for_ambiguous_device(self):
        self.plugin.hardware = Mock()
        self.plugin.hardware.discover.side_effect = [{'path': path, 'usb': 'internal'} for path in ('old', 'new')]
        reconcile = Mock(side_effect=SuiteError('composite_ambiguous'))
        self.plugin.ip = SimpleNamespace(enabled=True, restore_pending=False, ready=True, reconcile=reconcile)
        with patch('main.subprocess.run') as restart:
            result = await self.plugin.repair_controller()
        self.assertEqual(result, {'ok': False, 'error': 'composite_ambiguous'})
        restart.assert_not_called()
        reconcile.assert_called_once()

    async def test_identical_game_reports_do_not_reapply(self):
        await self.plugin.report_game('1', 'One')
        await self.plugin.report_game('1', 'Renamed')
        self.assertEqual(self.applied, [{}])
        self.assertEqual(self.plugin.game_name, 'Renamed')

    async def test_read_traces_do_not_write_and_log_rotation_is_bounded(self):
        import os
        directory = Path(self.tmp.name)
        with patch.dict(os.environ, {'DECKY_PLUGIN_SETTINGS_DIR': str(directory)}):
            for _ in range(100):
                self.plugin.trace('get_state', 'start')
                self.plugin.trace('get_state', 'ok')
            self.assertFalse((directory / 'calls.log').exists())
            self.plugin.trace('save_config', 'error unavailable')
            size = (directory / 'calls.log').stat().st_size
            self.plugin.trace('save_config', 'error unavailable')
            self.assertEqual((directory / 'calls.log').stat().st_size, size)
            (directory / 'calls.log').write_bytes(b'x' * 70000)
            self.plugin.trace('save_config', 'ok')
            self.assertLessEqual((directory / 'calls.log.1').stat().st_size, 65536)
            self.assertLessEqual((directory / 'calls.log').stat().st_size, 65536)
            self.assertLessEqual(len(self.plugin.call_log), 40)

    async def test_saving_inactive_game_does_not_apply_its_rules(self):
        self.plugin.game='1'
        result=await self.plugin.save_config('2','Other',{'M1':['A']},True,0)
        self.assertTrue(result['ok'])
        await self.plugin.delete_config('2',1)
        self.assertEqual(self.applied,[])

    async def test_corruption_does_not_block_maintenance(self):
        import os
        for file in ('config.json', 'management.json'):
            with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, DECKY_PLUGIN_SETTINGS_DIR=directory):
                path = Path(directory) / file
                path.write_text('{')
                plugin = Plugin()
                self.assertEqual((await plugin.get_state())['error'], 'config_corrupt')
                with patch('main.asyncio.wait_for', side_effect=AssertionError('permanent error')):
                    await plugin._main()
                self.assertEqual((await plugin.maintenance('invalid'))['error'], 'invalid_rules')
                self.assertEqual(path.read_text(), '{')

    async def test_inactive_save_does_not_report_unrelated_failure(self):
        self.plugin.game = '1'
        self.plugin.apply_error = 'source_unavailable'
        result = await self.plugin.save_config('2','Other',{'M1':['A']},True,0)
        self.assertIsNone(result['data']['edit_error'])
        self.assertEqual(result['data']['apply_error'], 'source_unavailable')

    async def test_only_effective_edits_apply(self):
        self.plugin.game = '1'
        await self.plugin.save_config('1', 'Game', {'M1':['A']}, True, 0)
        await self.plugin.save_config('default', '', {'M1':['B']}, True, 1)
        await self.plugin.save_config('1', 'Renamed', {'M1':['A']}, True, 2)
        await self.plugin.delete_config('1', 3)
        self.assertEqual(self.applied, [{'M1':['A']}, {'M1':['B']}])

    async def test_retry_same_game_only_on_transient_failure(self):
        apply = self.plugin.ip.reconcile = Mock(side_effect=[
            SuiteError('composite_missing'), None, SuiteError('external_change')])
        for game, retry in [('1', True), ('1', False), ('2', False), ('2', False)]:
            result = await self.plugin.report_game(game, 'Test')
            self.assertEqual(result['data']['retry'], retry)
        self.assertEqual(apply.call_count, 3)

    async def test_profile_drift_hides_stale_applied_scope_without_writing(self):
        self.plugin.applied = 'default'
        ip = self.plugin.ip
        ip.ready = True
        ip.expected_targets = ['deck-uhid']
        ip.status = lambda identity: {'targets': ip.expected_targets, 'profile_matches': False}
        with patch.object(self.plugin.hardware, 'discover', return_value={}):
            state = Plugin.status(self.plugin)
        self.assertFalse(state['consistent'])
        self.assertIsNone(state['applied'])
        self.assertEqual(state['apply_error'], 'external_change')
        self.assertEqual(self.applied, [])

    async def test_save_survives_apply_failure(self):
        self.plugin.game='1'
        def fail(rules):raise RuntimeError('offline')
        self.plugin.ip.reconcile=fail
        result=await self.plugin.save_config('1','Game',{'M1':['A']},True,0)
        self.assertTrue(result['ok'])
        self.assertEqual(result['data']['apply_error'],'operation_failed')
        self.assertEqual(result['data']['edit_error'],'operation_failed')
        self.assertEqual(self.plugin.store.selected('1')[1],{'M1':['A']})

    async def test_unknown_game_does_not_apply_default(self):
        result=await self.plugin.report_game(None,'')
        self.assertTrue(result['ok'])
        self.assertEqual(self.applied,[])

    async def test_operations_serialized(self):
        order=[]
        import time
        def first():order.append('start');time.sleep(.03);order.append('end')
        await asyncio.gather(self.plugin.operation(first),self.plugin.operation(lambda:order.append('second')))
        self.assertEqual(order,['start','end','second'])

    async def test_backend_starts_without_frontend_and_unloads(self):
        task = asyncio.create_task(self.plugin._main())
        for _ in range(50):
            if self.applied:
                break
            await asyncio.sleep(.01)
        await self.plugin._unload()
        await asyncio.wait_for(task, 1)
        self.assertEqual(self.applied, [{}])

    async def test_unknown_report_retains_known_game(self):
        await self.plugin.report_game('12', 'Game')
        await self.plugin.report_game(None, '')
        self.assertEqual(self.plugin.game, '12')
        self.assertEqual(self.plugin.game_name, 'Game')
        self.assertFalse(self.plugin.game_known)
        self.assertEqual(self.applied, [{}])
        await self.plugin.report_game('12', 'Game')
        self.assertTrue(self.plugin.game_known)

    async def test_cancelled_unload_does_not_strand_lock(self):
        entered = threading.Event()
        real_lock = self.plugin.lock
        class ObservedLock:
            def acquire(self, **kwargs):
                entered.set()
                return real_lock.acquire(**kwargs)
            def release(self):
                real_lock.release()
        self.plugin.lock = ObservedLock()
        real_lock.acquire()
        task = asyncio.create_task(self.plugin._unload())
        try:
            self.assertTrue(await asyncio.to_thread(entered.wait, 1))
            task.cancel()
            await task
        finally:
            real_lock.release()
        # Let the cancelled worker finish, then ensure future work can acquire.
        await asyncio.sleep(.05)
        acquired = real_lock.acquire(timeout=.2)
        self.assertTrue(acquired)
        if acquired:
            real_lock.release()

    async def test_long_rumble_cannot_overlap_and_maintenance_does_not_mark_running(self):
        release = threading.Event()
        finished = threading.Event()
        def pulse(hardware):
            try:
                release.wait(2)
            finally:
                finished.set()
        with patch('main.rumble.pulse', side_effect=pulse) as mocked:
            try:
                self.assertTrue((await self.plugin.test_rumble())['ok'])
                self.plugin.last_test = 0  # cooldown expired, pulse still running
                self.assertEqual((await self.plugin.test_rumble())['error'], 'test_busy')
                self.assertEqual(mocked.call_count, 1)
            finally:
                release.set()
                await asyncio.to_thread(finished.wait, 1)
        self.plugin.maintaining = True
        self.plugin.rumble_test = {'state': 'idle', 'code': '', 'detail': ''}
        self.assertEqual((await self.plugin.test_rumble())['error'], 'maintenance_pending')
        self.assertEqual(self.plugin.rumble_test['state'], 'idle')

    async def test_startup_retries_setup_failure(self):
        calls = []
        async def operation(*args):
            calls.append(True)
            if len(calls) == 1:
                return {'ok': False, 'error': 'operation_failed'}
            return {'ok': True, 'data': None}
        async def immediate_timeout(awaitable, timeout):
            awaitable.close()
            raise asyncio.TimeoutError
        with patch.object(self.plugin, 'operation', side_effect=operation), \
             patch('main.asyncio.wait_for', side_effect=immediate_timeout):
            await self.plugin._main()
        self.assertEqual(len(calls), 2)
