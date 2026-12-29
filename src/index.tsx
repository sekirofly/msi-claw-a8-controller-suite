import {useEffect, useRef, useState} from 'react';
import {ButtonItem, PanelSection, PanelSectionRow, SliderField, ToggleField, DropdownItem,
  ConfirmModal, DialogButton, ModalRoot, showModal, Navigation, Router, SidebarNavigation, Focusable, findModule} from '@decky/ui';
import {callable, definePlugin, routerHook} from '@decky/api';

import {monitorGame} from './game-monitor';

const VERSION = '1.0.1';
const route = '/msi-claw-a8-controller-suite';
const t = (zh: string, en: string) => /^zh(?:[-_]|$)/i.test(navigator.language) ? zh : en;
type Rules = Record<string, string[]>;
type Entry = {name: string; rules: Rules; enabled?: boolean};
type Config = {revision: number; default: Rules; games: Record<string, Entry>};
type State = {edit_error?:string|null; config: Config; game: string | null; game_name: string; game_known?: boolean; applied: string | null; apply_error?: string;
  managed: boolean; last_error?: string; call_log?: string[]; consistent?: boolean;
  pid?: number; started?: string;
  rumble_test?: {state: string; code?: string; detail?: string};
  hardware?: {mode: string; left: number; right: number};
  hardware_error?: string; inputplumber_error?: string; inputplumber?: {
    sources: string[]; profile: string; targets: string[]; capabilities?: string[]; version?: string | null; provider?: 'plugin' | 'system' | 'external' | 'fallback';
  }; can_test: boolean};
type Result<T> = {ok: boolean; data: T; error?: string; update_failed?: boolean};
const fetchState = callable<[], Result<State>>('get_state');
let stateRead: Promise<Result<State>>|undefined;
let stateRevision=0;
function invalidateState(){stateRevision++;stateRead=undefined;}
function getState(): Promise<Result<State>> {
  if(stateRead)return stateRead;
  const revision=stateRevision;
  const request:Promise<Result<State>>=fetchState().then(result=>{
    if(result.update_failed){
      updateStatus={...updateStatus,installError:t('上次更新失败，请检查网络后重试。','The last update failed. Check your connection and try again.')};
      publishUpdate();
    }
    return revision===stateRevision?result:getState();
  });stateRead=request;
  const clear=()=>{if(stateRead===request)stateRead=undefined;};
  void request.then(clear,clear);
  return request;
}
const saveConfig = callable<[string, string, Rules, boolean, number], Result<State>>('save_config');
const deleteConfig = callable<[string, number], Result<State>>('delete_config');
const setHardware = callable<[string | null, number | null, number | null], Result<State['hardware']>>('set_hardware');
const testRumble = callable<[], Result<boolean>>('test_rumble');
const manage = callable<[boolean], Result<State>>('set_management');
const repairController = callable<[], Result<boolean>>('repair_controller');
const maintenance = callable<[string, string?], Result<boolean>>('maintenance');
const reportGame = callable<[string | null, string], Result<{retry?:boolean}>>('report_game');
type UpdateInfo = {current: string; latest: string; available: boolean};
type UpdateFailure = {api: string; fallback: string};
const fetchUpdate = callable<[], Result<UpdateInfo>&{failure?:UpdateFailure}>('check_update');
let updateStatus: {checking: boolean; result?: UpdateInfo; failed?: boolean; checkedAt?: number; failure?: UpdateFailure; updating?: boolean; installError?: string} = {checking: false};
const updateListeners = new Set<() => void>();
function publishUpdate(){updateListeners.forEach(fn=>fn());}
async function checkUpdates(){
  if(updateStatus.checking||updateStatus.updating)return;
  updateStatus={checking:true};publishUpdate();
  try {
    const response=await fetchUpdate();
    if(!response.ok)updateStatus={...updateStatus,checking:false,failed:true,failure:response.failure};
    else updateStatus={...updateStatus,checking:false,result:response.data,failed:undefined};
  }catch{updateStatus={...updateStatus,checking:false,failed:true};}
  updateStatus={...updateStatus,checkedAt:Date.now()};publishUpdate();
}

const buttons = ['M2','M1','A','B','X','Y','LB','RB','LS','RS','Up','Down','Left','Right','Menu','View'];
const keys = ['Space','Enter','Esc','Tab','LeftShift','LeftCtrl','LeftAlt', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
const outputs = [...buttons, ...keys.map(k => 'key:Key'+k), 'mouse:Left','mouse:Right','mouse:Middle'];
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const buttonLabel = (key: string) => key==='M2'?t('左 M2','Left M2'):key==='M1'?t('右 M1','Right M1'):key;
function gameLabel(state: State, id: string, name?: string) {
  const label=name?.trim() || state.config.games[id]?.name.trim() || id;
  const names=Object.entries(state.config.games).map(([key,e])=>({id:key,name:e.name}));
  if(state.game && state.game!=='default')names.push({id:state.game,name:state.game_name});
  const duplicate=['默认按键','Default buttons'].includes(label) || names.some(e=>e.id!==id && e.name.trim().toLowerCase()===label.toLowerCase());
  return duplicate?`${label} · ID ${id}`:label;
}
const reliableGame = (id?: string | null): id is string => !!id && /^[0-9]{1,20}$/.test(id) && /[1-9]/.test(id);


function errorText(code?: string): string {
  const messages: Record<string, [string,string]> = {
    not_a8:['未确认是 A8 主机','This device could not be verified as an A8'],
    device_missing:['未找到已确认的内置控制接口','Verified embedded controls were not found'],
    device_ambiguous:['设备不唯一，已停止操作','Ambiguous device; operation blocked'],
    composite_missing:['InputPlumber 尚未识别内置手柄','InputPlumber has not detected the embedded controller'],
    composite_ambiguous:['无法唯一确认内置 InputPlumber 设备','Cannot uniquely identify the embedded InputPlumber device'],
    system_defaults_unavailable:['无法读取本机 A8 系统默认配置，未猜测替代配置；请运行诊断','Installed A8 system defaults are unavailable; run diagnostics'],
    interface_unavailable:['接口不可用，请查看诊断','Interface unavailable; check diagnostics'],
    deck_target_unavailable:['当前 InputPlumber 未提供 Steam Deck 手柄输出','Steam Deck controller output is unavailable in this InputPlumber build'],
    yaml_missing:['需要系统 Python PyYAML','System Python PyYAML is required'],
    external_change:['手柄配置发生变化，请检查冲突后重试','Controller configuration changed. Check for conflicts and retry'],
    stale_edit:['配置已被修改，请重新打开编辑页','Configuration changed; reopen the editor'],
    source_unavailable:['设备未报告该输入，未应用配置','Device does not report this input; configuration not applied'],
    rumble_unavailable:['内置手柄未提供可确认的震动测试接口','Verified embedded rumble test interface unavailable'],
    config_corrupt:['配置文件无法读取，未覆盖原文件','Configuration unreadable; original file was not overwritten'],
    test_busy:['测试进行中，请稍候','Test in progress; please wait'],
    reset_unavailable:['内置手柄未提供软件重置接口','Software reset is unavailable for the embedded controller'],
    controller_reconnect_timeout:['等待内置手柄重新连接超时','Timed out waiting for the embedded controller to reconnect'],
    inputplumber_restart_failed:['无法重新启动 InputPlumber，请查看诊断','Could not restart InputPlumber; check diagnostics'],
    readback_failed:['读取结果与请求不符，请检查设备','Read-back mismatch; check the device'],
    maintenance_pending:['维护已安排，Decky 将重启；若未完成请检查维护日志或重新加载 Decky。','Maintenance scheduled; Decky will restart. If it does not complete, check the maintenance journal or reload Decky.'],
    nonstandard_install:['安装位置异常，请使用终端维护命令。','Nonstandard installation; use the terminal maintenance command.'],
  };
  const m = messages[code ?? ''];
  return m ? t(...m) : t('操作失败，请查看日志：','Operation failed; check logs: ') + (code ?? 'unknown');
}

// One frontend write chain survives panel unmount; backend serializes independently.
let chain: Promise<unknown> = Promise.resolve();
let rumbleTimer: ReturnType<typeof setTimeout> | undefined;
let pending: [number, number] | undefined;
let rumbleWrite: Promise<void> | undefined;
let outstanding = 0;
const rumbleListeners=new Set<(error:string)=>void>();
const stateListeners = new Set<() => void>();
let gameTrackingMode='initializing';
const enqueue = <T,>(action: () => Promise<Result<T>>): Promise<T> => {
  outstanding++;
  // then() hands the previous value to its callback. Never forward it: a
  // zero-argument callable would otherwise reach Python with one extra
  // positional argument and fail before its body runs.
  const next = chain.then(() => {invalidateState();return action().finally(invalidateState);}).then(r => {if (!r.ok) throw new Error(errorText(r.error)); return r.data;}).finally(()=>{outstanding--;});
  chain = next.catch(() => {});
  return next;
};
function flushRumble() {
  clearTimeout(rumbleTimer); rumbleTimer = undefined;
  // Await a save already started by the debounce, but forget settled failures:
  // a stale chain/error must not block every later test.
  if (!pending) return rumbleWrite ?? Promise.resolve();
  const [left,right] = pending; pending = undefined;
  const write = enqueue(() => setHardware(null,left,right)).then(
    () => {if(!pending && rumbleWrite===write)rumbleListeners.forEach(fn=>fn(''));},
    e => {if(!pending && rumbleWrite===write)rumbleListeners.forEach(fn=>fn(String(e)));throw e;});
  rumbleWrite = write;
  const settled = () => {if (rumbleWrite === write) rumbleWrite = undefined;};
  void write.then(settled, settled);
  return write;
}
function scheduleRumble(left: number, right: number) {
  pending = [left,right]; clearTimeout(rumbleTimer);
  rumbleTimer = setTimeout(() => {void flushRumble().catch(() => {});}, 200);
}

function useController() {
  const [state,setState] = useState<State>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [readError,setReadError]=useState('');
  function receive(r:Result<State>){
    setReadError(r.ok?'':r.error||'operation_failed');
    if(r.ok)setState(r.data);
    else if(r.error==='config_corrupt')setState(undefined);
  }
  async function refresh() {receive(await getState());}
  useEffect(() => {let active = true; const read = async () => {
    try {const r = await getState(); if(active)receive(r);}
    catch(e) {if(active) setError(String(e));}
  }; const update=()=>{void read();};stateListeners.add(update);void read(); return () => {active=false;stateListeners.delete(update); void flushRumble().catch(() => {});};}, []);
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try {await flushRumble(); await action(); await refresh();}
    catch(e) {setError(String(e)); await refresh().catch(() => {});}
    finally {setBusy(false);}
  }
  return {state,error:error||(readError?errorText(readError):''),corrupt:readError==='config_corrupt',busy,run,refresh};
}
type Controller = ReturnType<typeof useController>;
const row = (text: string) => <PanelSectionRow key={text}><div style={{fontSize:13, overflowWrap:'anywhere'}}>{text}</div></PanelSectionRow>;
function useUpdateStatus(){
  const [,render]=useState(0);
  useEffect(()=>{const listener=()=>render(value=>value+1);updateListeners.add(listener);return()=>{updateListeners.delete(listener);};},[]);
  return updateStatus;
}
async function installUpdate(version:string){
  if(updateStatus.updating)return;
  updateStatus={...updateStatus,updating:true,installError:undefined};publishUpdate();
  try {await flushRumble();await enqueue(()=>maintenance('update',version));}
  catch(e){updateStatus={...updateStatus,updating:false,installError:String(e)};publishUpdate();}
}
function updateFailureText(code:string){
  const messages:Record<string,[string,string]>={
    timeout:['请求超时','Request timed out'], dns:['域名解析失败','DNS lookup failed'],
    proxy:['代理连接失败','Proxy connection failed'], connection:['无法连接服务器','Connection failed'],
    tls:['TLS 连接失败','TLS connection failed'], tls_certificate:['证书验证失败','Certificate verification failed'],
    curl_missing:['系统缺少 curl','System curl is missing'], invalid_response:['服务器响应无法识别','Unrecognized server response'],
    response_too_large:['响应超过大小限制','Response exceeded size limit'], redirects:['重定向次数超限','Too many redirects'],
    internal_error:['插件内部错误，请查看 Decky 日志','Internal error; check Decky logs'], not_attempted:['未执行','Not attempted'],
    http_error:['HTTP 请求失败','HTTP request failed'],
  };
  if(/^http_[0-9]{3}$/.test(code))return 'HTTP '+code.slice(5);
  return messages[code]?t(...messages[code]):code;
}
function UpdatePanel({disabled=false}:{disabled?:boolean}){
  const {checking,result,failed,checkedAt,failure,updating,installError}=useUpdateStatus();
  return <PanelSection title={t('插件更新','Plugin updates')+' · v'+VERSION}>
    {updating?row(t('正在更新，请等待 Decky 自动重启，暂时不要操作。','Updating. Wait for Decky to restart; avoid operating the plugin.')):<>
      {result&&row(result.available
        ?t('发现新版本：v','New version available: v')+result.latest
        :t('已是最新版本','You are up to date'))}
      {failed&&row(t('检查失败。','Check failed.')+(failure
        ?' GitHub API: '+updateFailureText(failure.api)+t('；发布页：','; release page: ')+updateFailureText(failure.fallback)
        :t('请重试；若持续失败，请查看 Decky 日志。',' Retry; if this persists, check Decky logs.')))}
      {checkedAt!==undefined&&row(t('上次检查：','Last checked: ')+new Date(checkedAt).toLocaleTimeString(navigator.language,{hour:'2-digit',minute:'2-digit',hour12:false}))}
      {installError&&row(installError)}
      {result?.available&&<PanelSectionRow><ButtonItem layout="below" disabled={disabled||checking} onClick={()=>confirm(
        t('更新到 v','Update to v')+result.latest+'?',
        t('保留全部按键方案和管理选择，不重置手柄。确认后请等待 Decky 自动重启；完成后建议保存工作并重启掌机。','Keep all mappings and the management preference without resetting the controller. After confirming, wait for Decky to restart. Save work and reboot the handheld afterward.'),
        ()=>void installUpdate(result.latest))}>
        {t('更新到 v','Update to v')+result.latest}
      </ButtonItem></PanelSectionRow>}
      <PanelSectionRow><ButtonItem layout="below" disabled={disabled||checking} onClick={()=>void checkUpdates()}>
        {checking?t('正在检查…','Checking…'):failed?t('重试','Retry'):result?t('重新检查','Check again'):t('检查更新','Check for updates')}
      </ButtonItem></PanelSectionRow>
    </>}
  </PanelSection>;
}
function confirm(title: string, description: string, action: () => void) {
  showModal(<ConfirmModal strTitle={title} strDescription={description} strOKButtonText={t('确认','Confirm')}
    strCancelButtonText={t('取消','Cancel')} onOK={action}/>);
}

// Steam's ConfirmModal focuses its first button, so a reflex A press would delete.
// This variant puts Cancel first and focuses it: confirming needs a deliberate
// move to the right.
function DangerConfirm({title,description,confirmLabel,onConfirm,onCancel}:
  {title:string;description:string;confirmLabel:string;onConfirm:()=>void;onCancel:()=>void}) {
  return <ModalRoot active={true} onCancel={onCancel} bDestructiveWarning={true}>
    <div style={{padding:'16px 20px', minWidth:460}}>
      <div style={{fontSize:20,fontWeight:600}}>{title}</div>
      <div style={{marginTop:8,fontSize:14,overflowWrap:'anywhere'}}>{description}</div>
      <Focusable flow-children="row" preferredFocus style={{display:'flex',gap:12,marginTop:20}}>
        <DialogButton onClick={onCancel} style={{flex:'1 1 0'}}>{t('取消','Cancel')}</DialogButton>
        <DialogButton onClick={onConfirm} style={{flex:'1 1 0'}}>{confirmLabel}</DialogButton>
      </Focusable>
    </div>
  </ModalRoot>;
}
function confirmDanger(title: string, description: string, action: () => void, confirmLabel = t('删除','Delete')) {
  let handle: {Close: () => void} | undefined;
  const close = () => handle?.Close();
  handle = showModal(<DangerConfirm title={title} description={description} confirmLabel={confirmLabel}
    onCancel={close} onConfirm={()=>{close();action();}}/>);
}
function Feedback({c,showDisabled=false,quick=false}: {c: Controller; showDisabled?: boolean;quick?:boolean}) {
  const s=c.state;
  const disabled=showDisabled && s && !s.managed && !s.apply_error;
  if(s && !c.error && !s.apply_error && !s.hardware_error && !disabled)return null;
  const messages=<>
    {c.error&&(!s?.apply_error||!c.error.includes(errorText(s.apply_error)))&&row(c.error)}
    {c.corrupt&&row(t('请前往“维护与关于”清除配置并重新安装。','Open Maintenance & About to clear configurations and reinstall.'))}
    {!s&&!c.error&&row(t('正在读取…','Reading…'))}
    {disabled&&row(t('管理已停用；修改可保存，启用后生效。','Management disabled; edits can be saved and apply when enabled.'))}
    {s?.apply_error && <>
      {row((quick&&s.managed?'':s.managed?t('尚未生效：','Not applied: '):t('系统默认尚未恢复：','System defaults not yet restored: '))+errorText(s.apply_error))}
      <PanelSectionRow><ButtonItem layout="below" disabled={c.busy} onClick={()=>void c.run(()=>enqueue(()=>manage(s.managed)))}>{t('重试','Retry')}</ButtonItem></PanelSectionRow>
    </>}
    {s?.hardware_error&&s.hardware_error!==s.apply_error&&row(errorText(s.hardware_error))}
  </>;
  return quick?messages:<PanelSection>{messages}</PanelSection>;
}
function RumblePanel({c,shared=true}: {c: Controller; shared?: boolean}) {
  const hw = c.state?.hardware;
  const [values,setValues] = useState<[number,number]>([50,50]);
  const [testing,setTesting] = useState(false);
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  useEffect(() => {if(hw && !pending && !outstanding) setValues([hw.left,hw.right]);}, [hw?.left,hw?.right]);
  function change(index: number, value: number) {
    const next: [number,number] = [...values]; next[index] = value; setValues(next);setSaving(true);
    scheduleRumble(...next);
  }
  useEffect(()=>{let active=true;
    const complete=(error:string)=>{if(active){setSaving(false);setError(error);if(error)void c.refresh().catch(()=>{});}};
    rumbleListeners.add(complete);return ()=>{active=false;rumbleListeners.delete(complete);};
  },[]);
  const refreshTimer=useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(()=>()=>clearTimeout(refreshTimer.current),[]);
  const result = c.state?.rumble_test;
  return <PanelSection title={shared?t('震动 · 所有游戏共用','Rumble · shared by all games'):t('震动','Rumble')}>
    {[0,1].map(i => <PanelSectionRow key={i}><SliderField label={(i===0?t('左','Left'):t('右','Right'))+` ${values[i]}%`}
      value={values[i]} min={0} max={100} step={5} disabled={!hw || testing || c.busy} onChange={v=>change(i,v)}/></PanelSectionRow>)}
    <PanelSectionRow><ButtonItem disabled={!hw || !c.state?.can_test || testing || c.busy} layout="below" onClick={() => {
      setTesting(true);setError('');
      void (async()=>{
        // Saving the slider value and sending the test are different calls; a
        // failed save must not abort or masquerade as a failed test.
        try {
          await flushRumble();
        } catch(e) {
          setError(t('震动值未保存：','Rumble value not saved: ')+String(e));
          setTesting(false); return;
        }
        try {
          await enqueue(() => testRumble());
        } catch(e) {
          setError(t('测试调用失败：','Test call failed: ')+String(e));
        } finally {setTesting(false);}
        clearTimeout(refreshTimer.current);
        refreshTimer.current=setTimeout(()=>{void c.refresh().catch(()=>{});},1100);
      })();
    }}>{testing?t('测试中…','Testing…'):t('测试震动 · 0.5 秒','Test rumble · 0.5 seconds')}</ButtonItem></PanelSectionRow>
    {result?.state==='running'&&row(t('正在发送震动…','Sending the pulse…'))}
    {result?.state==='error'&&row(t('上次测试失败：','Last test failed: ')
      +(result.code&&result.code!=='operation_failed'?errorText(result.code):(result.detail||result.code||'')))}
    {row(error || (saving?t('正在保存…','Saving…'):result?.state==='ok'
      ?t('已发送 0.5 秒测试；滑动自动保存。','Sent a 0.5-second test; changes save automatically.')
      :t('滑动自动保存；测试仅作用于内置手柄。','Changes save automatically; testing targets only the embedded controller.')))}
    {!c.state?.can_test && row(t('此设备的震动测试接口尚不可用','Rumble test interface is unavailable on this device'))}
  </PanelSection>;
}

// Transfer focus only on an explicit view transition, never on status refreshes.
function FocusEntry({active,revision=0,children}: {active:boolean;revision?:number;children:React.ReactNode}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!active)return;
    let frame=0;
    frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
      const root=ref.current;
      const target=root?.querySelector<HTMLElement>('button:not(:disabled), [role="button"]:not([aria-disabled="true"]), select:not(:disabled), input:not(:disabled)')
        ?? root?.querySelector<HTMLElement>('[tabindex="0"]');
      target?.focus();
    });});
    return ()=>cancelAnimationFrame(frame);
  },[active,revision]);
  return <Focusable ref={ref} flow-children="column" preferredFocus={active} noFocusRing>{children}</Focusable>;
}
const mappingGroups = [
  {zh:'背键',en:'Back buttons',rows:[['M2','M1']]},
  {zh:'动作键',en:'Face buttons',rows:[['A','B'],['X','Y']]},
  {zh:'方向键',en:'D-pad',rows:[['Up','Down'],['Left','Right']]},
  {zh:'肩键',en:'Shoulder buttons',rows:[['LB','RB']]},
  {zh:'摇杆按下',en:'Stick clicks',rows:[['LS','RS']]},
  {zh:'菜单键',en:'Menu buttons',rows:[['View','Menu']]},
];
// Keep firmware identifiers visible; descriptions explain when to use each mode.
const MODES = [
  {key:'macro', zh:'Macro（宏）', en:'Macro', detailZh:'用于左右背键映射；不提供宏录制。', detailEn:'For left/right back-button mappings; macro recording is not supported.'},
  {key:'combination', zh:'Combination（组合键）', en:'Combination', detailZh:'用于 Windows 下的背键组合快捷操作。', detailEn:'For back-button combination shortcuts on Windows.'},
  {key:'disabled', zh:'Disabled（禁用）', en:'Disabled', detailZh:'禁用背键硬件功能。', detailEn:'Disable the hardware back-button function.'},
] as const;

function CopyDialog({choices,onCopy,onClose}: {choices:{data:string;label:string;rules:Rules}[];onCopy:(rules:Rules)=>void;onClose:()=>void}) {
  const [source,setSource]=useState(choices[0]?.data);
  return <ConfirmModal strTitle={t('从其他方案复制','Copy from another configuration')}
    strDescription={t('将替换当前编辑内容，保存后生效。','Replaces the current edits. Changes take effect after saving.')}
    strOKButtonText={t('复制','Copy')} strCancelButtonText={t('取消','Cancel')}
    bOKDisabled={!choices.some(c=>c.data===source)} onCancel={onClose} onEscKeypress={onClose}
    onOK={()=>{const selected=choices.find(c=>c.data===source);if(selected){onCopy(clone(selected.rules));onClose();}}}>
    <FocusEntry active><DropdownItem label={t('选择方案','Configuration')} selectedOption={source}
      rgOptions={choices.map(({data,label})=>({data,label}))} onChange={(v:{data:string})=>setSource(v.data)}/></FocusEntry>
  </ConfirmModal>;
}
function ConfigurationCard({title,description,onEdit,onDelete,restoreFocus}: {
  title:string;description:string;onEdit:()=>void;onDelete?:()=>void;restoreFocus:boolean;
}) {
  return <PanelSection title={title}>
    {row(description)}
    <FocusEntry active={restoreFocus}>
      <Focusable flow-children="row" style={{display:'flex',gap:12}}>
        <DialogButton style={{flex:1}} onClick={onEdit}>{t('编辑','Edit')}</DialogButton>
        {onDelete&&<DialogButton style={{flex:1}} onClick={onDelete}>{t('删除','Delete')}</DialogButton>}
      </Focusable>
    </FocusEntry>
  </PanelSection>;
}

function Editor({c,scope,name,onClose}: {c: Controller; scope: string; name: string; onClose: () => void}) {
  const config=c.state!.config;
  const entry = scope==='default'?undefined:config.games[scope];
  const [rules,setRules]=useState<Rules>(()=>clone(entry?.rules ?? config.default));
  const [enabled,setEnabled]=useState(entry?.enabled ?? true);
  const title=scope==='default'?t('默认按键','Default buttons'):gameLabel(c.state!,scope,name);
  const [dirty,setDirty]=useState(false);
  const [copyReturn,setCopyReturn]=useState(0);
  const [revision,setRevision]=useState(config.revision);
  const choices=[...(scope==='default'?[]:[{data:'default',label:t('默认按键','Default buttons'),rules:config.default}]),
    ...Object.entries(config.games).filter(([id])=>id!==scope).map(([id,e])=>({data:id,label:gameLabel(c.state!,id),rules:e.rules}))];
  const copyModal=useRef<ReturnType<typeof showModal> | undefined>(undefined);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;copyModal.current?.Close();};},[]);
  function openCopy() {
    if(!choices.length)return;
    const modal=showModal(<CopyDialog choices={choices} onCopy={copied=>{setRules(copied);setDirty(true);}}
      onClose={()=>modal.Close()}/>,undefined,{fnOnClose:()=>{copyModal.current=undefined;if(mounted.current)setCopyReturn(v=>v+1);}});
    copyModal.current=modal;
  }
  const close=()=>dirty?confirm(t('放弃未保存修改？','Discard unsaved changes?'),t('已保存的配置保持不变。','Saved configuration stays unchanged.'),onClose):onClose();
  return <FocusEntry active><Focusable flow-children="column" onCancel={e=>{e.stopPropagation();close();}}>
    <PanelSection title={t('正在编辑：','Editing: ')+title}>
      {row(scope==='default'?t('影响使用默认按键的游戏，不影响游戏专用方案。','Affects games using default buttons; game-specific configurations are unchanged.'):
        c.state?.game===scope?t('仅影响本游戏；保存并启用后应用。','Applies only to this game after saving with custom buttons enabled.'):
        t('本游戏当前未运行，保存后下次启动生效。','This game is not running; saved changes apply next launch.'))}
      {scope!=='default'&&<PanelSectionRow><ToggleField label={t('使用本游戏专用按键','Use this game’s custom buttons')}
        description={t('关闭后使用默认按键；保存后生效。','When off, use default buttons. Takes effect after saving.')} checked={enabled}
        onChange={v=>{setEnabled(v);setDirty(true);}}/></PanelSectionRow>}
    </PanelSection>
    <PanelSection>
      <FocusEntry active={copyReturn>0} revision={copyReturn}><PanelSectionRow><ButtonItem layout="below" disabled={c.busy||!choices.length}
        description={!choices.length?t('暂无其他可复制的方案','No other configurations to copy'):undefined}
        onClick={openCopy}>{t('从其他方案复制…','Copy from another configuration…')}</ButtonItem></PanelSectionRow></FocusEntry>
    </PanelSection>
    <PanelSection title={t('按键映射','Button mappings')}>
      {mappingGroups.map(group=><div key={group.en} style={{marginBottom:12}}>
        <div style={{fontSize:14,fontWeight:600,margin:'8px 0'}}>{t(group.zh,group.en)}</div>
        {group.rows.map(pair=><Focusable key={pair.join('-')} flow-children="row" style={{display:'flex',gap:12}}>
          {pair.map(b=><div key={b} style={{flex:'1 1 0',minWidth:0}}>
            <DropdownItem layout="below" label={buttonLabel(b)} description={c.state?.inputplumber?.sources.includes(b)?undefined:t('输入待验证','Input unverified')}
              selectedOption={rules[b]?.length===0?'disabled':rules[b]?.[0]??'unchanged'} rgOptions={[{data:'unchanged',label:t('保持基础映射','Keep base mapping')},{data:'disabled',label:t('不输出','No output')},...outputs.map(o=>({data:o,label:buttonLabel(o)}))]}
              onChange={(v:{data:string})=>{const next=clone(rules);if(v.data==='unchanged')delete next[b];else next[b]=v.data==='disabled'?[]:[v.data];setRules(next);setDirty(true);}}/>
          </div>)}
        </Focusable>)}
      </div>)}
      {row(t('Guide/QAM 入口受保护。摇杆和扳机轴保持原始行为。','Guide/QAM are protected. Stick and trigger axes keep their original behavior.'))}
    </PanelSection>
    <PanelSection>
      <PanelSectionRow><ButtonItem layout="below" disabled={c.busy} onClick={()=>void c.run(async()=>{
        const r=await enqueue(()=>saveConfig(scope,name,rules,enabled,revision));
        setRevision(r.config.revision);setDirty(false);
        if(r.edit_error) throw new Error(t('已保存，未生效：','Saved, not applied: ')+errorText(r.edit_error));
        onClose();
      })}>{scope==='default'?t('保存默认按键','Save default buttons'):t('保存到：','Save to: ')+title}</ButtonItem></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={c.busy} onClick={close}>{t('返回','Back')}</ButtonItem></PanelSectionRow>
    </PanelSection>
  </Focusable></FocusEntry>;
}

let requestedScope: {scope:string;name:string}|undefined;
function QuickPanel() {
  const c=useController(); const s=c.state;
  const game=s?.game_known!==false&&reliableGame(s?.game)?s.game:undefined;
  const scope=s?.applied;
  const rules=scope==='default'?s?.config.default:scope?s?.config.games[scope]?.rules:undefined;
  const current=!s?.managed?t('管理已停用','Management disabled'):
    scope==='default'?t('默认按键','Default buttons'):
    scope&&s?gameLabel(s,scope):t('尚未生效','Not applied');
  function outputLabel(key:string) {
    const outputs=rules?.[key];
    return outputs===undefined?t('系统默认映射','System default mapping'):
      outputs.length?outputs.map(buttonLabel).join(' + '):t('不输出','No output');
  }
  function open(scope?:string,name?:string) {
    requestedScope=scope?{scope,name:name??''}:undefined;
    Navigation.Navigate(route);Navigation.CloseSideMenus();
  }
  const gameText=!s?'':s.game===null
    ?t('正在读取…','Reading…')
    :s.game_known===false?t('无法识别，保持当前配置','Unrecognized; keeping current configuration')
    :game?gameLabel(s,game,s.game_name)
    :s.game==='default'?t('当前无游戏运行','No game running')
    :t('无法识别，保持当前配置','Unrecognized; keeping current configuration');
  return <><PanelSection><PanelSectionRow>
    <ButtonItem layout="below" onClick={()=>open()}>{t('打开设置','Open settings')}</ButtonItem>
  </PanelSectionRow></PanelSection>{!s&&<Feedback c={c}/>}{s&&<PanelSection>
    {row(t('当前按键：','Current buttons: ')+current)}
    {row(t('游戏：','Game: ')+gameText)}
    {s.managed&&rules&&['M2','M1'].map(key=>row(buttonLabel(key)+' → '+outputLabel(key)))}
    <Feedback c={c} quick/>
    <PanelSectionRow><ButtonItem layout="below" disabled={c.busy}
      onClick={()=>open(game??'default',game?s.game_name:t('默认按键','Default buttons'))}>
      {game?(s.config.games[game]?t('编辑本游戏专用按键','Edit this game’s custom buttons'):t('为本游戏创建专用按键','Create custom buttons for this game')):t('编辑默认按键','Edit default buttons')}
    </ButtonItem></PanelSectionRow>
  </PanelSection>}{s&&<RumblePanel c={c}/>}<UpdatePanel/></>;
}

function Settings({page}:{page:'configs'|'hardware'|'about'}) {
  const c=useController();const s=c.state;
  const [editing,setEditing]=useState<{scope:string;name:string}|undefined>(()=>{const req=requestedScope;requestedScope=undefined;return page==='configs'?req:undefined;});
  const returnTo=useRef<string|undefined>(undefined);
  const updateState=useUpdateStatus();
  const [maintenancePending,setMaintenancePending]=useState(false);
  const [maintenanceError,setMaintenanceError]=useState('');
  const [repairStatus,setRepairStatus]=useState<'running'|'done'>();
  async function repair() {
    setRepairStatus('running');setMaintenanceError('');
    await c.run(async()=>{
      await enqueue(repairController);
      setRepairStatus('done');
      stateListeners.forEach(fn=>fn());
    });
    setRepairStatus(status=>status==='running'?undefined:status);
  }
  async function startMaintenance(action:string) {
    if(maintenancePending)return;
    setMaintenancePending(true);setMaintenanceError('');setRepairStatus(undefined);
    try {await flushRumble();await enqueue(()=>maintenance(action));}
    catch(e){setMaintenancePending(false);setMaintenanceError(String(e));}
  }

  function openEditor(entry:{scope:string;name:string},origin=entry.scope){returnTo.current=origin;setEditing(entry);}
  function closeEditor(){setEditing(undefined);}
  const mode=MODES.find(item=>item.key===s?.hardware?.mode);
  const controllerTargets=s?.inputplumber?.targets?.filter(id=>!['keyboard','mouse','touchscreen'].includes(id));
  const maintenancePanel=(
      <PanelSection title={t('安装与维护','Installation and maintenance')}>
        {s&&row(t('震动消失时，先用“修复手柄”。手柄恢复连接后，请测试震动。','If rumble stops working, use Repair controller. Test rumble after the controller reconnects.'))}
        {repairStatus==='running'&&row(t('正在修复，请等待手柄重新连接并应用配置。','Repair in progress. Wait for the controller to reconnect and settings to apply.'))}
        {repairStatus==='done'&&row(t('手柄修复完成，请测试震动。','Controller repair complete. Test rumble to confirm.'))}
        {maintenancePending&&row(t('正在维护，请等待 Decky 自动重启，暂时不要操作。','Maintenance in progress. Wait for Decky to restart; avoid operating the plugin.'))}
        {maintenanceError&&row(maintenanceError)}
        {s&&<PanelSectionRow><ButtonItem layout="below" disabled={c.busy||maintenancePending||updateState.updating} onClick={()=>confirm(
          t('修复手柄？','Repair controller?'),
          t('软件重置内置手柄并重新应用配置。手柄可能短暂断开，背键模式和震动强度可能回到设备默认值。','Reset the internal controller and reapply settings. Controllers may briefly disconnect. Back-button mode and rumble strengths may return to device defaults.'),
          ()=>void repair())}>{t('修复手柄','Repair controller')}</ButtonItem></PanelSectionRow>}
        {(['reinstall','uninstall'] as const).map(action=><PanelSectionRow key={action}><ButtonItem layout="below" disabled={c.busy||maintenancePending||updateState.updating} onClick={()=>confirmDanger(
          action==='uninstall'?t('干净卸载插件','Clean uninstall'):t('清除配置并重新安装','Clear configurations and reinstall'),
          action==='uninstall'?t('将删除默认按键和全部游戏专用方案，恢复系统默认并卸载。请等待 Decky 自动重启。','Delete default mappings and all game-specific configurations, restore system defaults and uninstall. Wait for Decky to restart.'):
            t('将删除默认按键和全部游戏专用方案。','Deletes default mappings and all game-specific configurations.')+' '+
            t('随后软件重置内置手柄，背键模式和震动强度可能回到设备默认值。Decky 自动重启后，请保存工作并重启掌机，完成手柄恢复。','Then reset the internal controller; hardware mode and rumble strengths may return to device defaults. After Decky restarts, save work and reboot the handheld to complete recovery.'),
          ()=>void startMaintenance(action),action==='uninstall'?t('卸载','Uninstall'):t('清除并重装','Clear and reinstall'))}>
          {action==='uninstall'?t('干净卸载','Clean uninstall'):t('清除配置并重新安装','Clear configurations and reinstall')}
        </ButtonItem></PanelSectionRow>)}
      </PanelSection>
  );
  if(!s)return <><Feedback c={c}/>{c.corrupt&&page==='about'&&<>
    <UpdatePanel disabled={maintenancePending||c.busy}/>{maintenancePanel}
  </>}</>;
  if(editing)return <><Feedback c={c} showDisabled/><Editor key={editing.scope} c={c} {...editing} onClose={closeEditor}/></>;
  return <><Feedback c={c} showDisabled={page==='configs'}/>
    {page==='configs'&&<>
      <ConfigurationCard title={t('默认按键','Default buttons')} description={t('未启用游戏专用方案时使用','Used when no game-specific configuration is enabled')}
        restoreFocus={returnTo.current==='default'} onEdit={()=>openEditor({scope:'default',name:t('默认按键','Default buttons')})}/>
      {s.game_known!==false&&reliableGame(s.game)&&!s.config.games[s.game]&&<PanelSection>
        <FocusEntry active={returnTo.current===s.game}><PanelSectionRow><ButtonItem layout="below" onClick={()=>openEditor({scope:s.game!,name:s.game_name})}>
          {t('为当前游戏创建：','Create for current game: ')+gameLabel(s,s.game,s.game_name)}</ButtonItem></PanelSectionRow></FocusEntry>
      </PanelSection>}
      {Object.entries(s.config.games).map(([id,e])=><ConfigurationCard key={id} title={gameLabel(s,id)}
        description={e.enabled?t('专用按键已启用','Custom buttons enabled'):t('专用按键已停用，使用默认按键','Custom buttons disabled; uses default buttons')}
        restoreFocus={returnTo.current===id} onEdit={()=>openEditor({scope:id,name:e.name})}
        onDelete={()=>confirmDanger(t('删除专用配置？','Delete custom configuration?'),
          gameLabel(s,id)+' · '+t('删除后使用默认按键。','Default buttons will be used after deletion.'),
          ()=>void c.run(()=>enqueue(()=>deleteConfig(id,s.config.revision))))}/>)}
    </>}
    {page==='hardware'&&<>
      <PanelSection>{row(t('本页设置对所有游戏生效。','Settings on this page apply to all games.'))}</PanelSection>
      {s.managed&&<PanelSection title={t('陀螺仪','Gyroscope')}>
        {row(t('Steam Deck 手柄输出自带陀螺仪数据。可在 Steam Input 的游戏布局里设置瞄准方式和激活键。','Steam Deck controller output includes gyro data. Set aiming behavior and activation in the game’s Steam Input layout.'))}
        {s.inputplumber?.capabilities&&!s.inputplumber.capabilities.includes('Gyroscope:Center')
          &&row(t('InputPlumber 当前未报告内置陀螺仪。','InputPlumber does not currently report the built-in gyroscope.'))}
        {s.inputplumber?.provider==='fallback'&&row(t('未能切换 InputPlumber，体感可能异常。请查看诊断信息。','Could not switch InputPlumber. Gyro may be inaccurate. Check diagnostics.'))}
      </PanelSection>}
      <PanelSection title={t('背键硬件模式','Back-button hardware mode')}>
        {row(t('SteamOS 下通常保持 Macro 即可。','On SteamOS, normally keep Macro selected.'))}
        {MODES.map(mode=><PanelSectionRow key={mode.key}><ButtonItem layout="below" description={t(mode.detailZh,mode.detailEn)} disabled={c.busy||!s.hardware}
          onClick={()=>void c.run(()=>enqueue(()=>setHardware(mode.key,null,null)))}>{s.hardware?.mode===mode.key?'● ':'○ '}{t(mode.zh,mode.en)}</ButtonItem></PanelSectionRow>)}
        {row(t('两个背键共用一个模式，点选立即写入硬件；不改变按键映射，也不会自动更改。','Both back buttons share one mode. Selecting writes it immediately; button mappings are unchanged and it is never set automatically.'))}
      </PanelSection>
      <RumblePanel c={c} shared={false}/>
    </>}
    {page==='about'&&<>
      <PanelSection>
        {row('https://github.com/sekirofly/msi-claw-a8-controller-suite')}
      </PanelSection>
      <UpdatePanel disabled={maintenancePending||c.busy}/>
      <PanelSection title={t('插件管理','Plugin management')}>
        {row(s.managed
          ? s.consistent
            ? t('管理已启用 · Steam Deck 手柄','Management enabled · Steam Deck controller')
            : t('管理已启用','Management enabled')
          : t('管理已停用','Management disabled'))}
        {row(t('映射仅适用于 A8 内置手柄。切换 InputPlumber 时，手柄可能短暂断开。','Mappings apply only to the A8. Switching InputPlumber may briefly disconnect controllers.'))}
        {s.inputplumber_error&&!s.apply_error&&s.inputplumber_error!==s.hardware_error&&row(errorText(s.inputplumber_error))}
        <PanelSectionRow><ButtonItem layout="below" disabled={c.busy} onClick={()=>{
          if(!s.managed){void c.run(()=>enqueue(()=>manage(true)));return;}
          confirm(t('恢复系统默认并停用管理？','Restore system defaults and disable management?'),
            t('恢复系统默认按键与输出，保持停用直到再次启用。背键模式和震动强度不变。','Restore system-default mappings and output, and keep management disabled until enabled again. Back-button mode and rumble strengths stay unchanged.'),
            ()=>void c.run(()=>enqueue(()=>manage(false))));
        }}>{s.managed?t('恢复系统默认并停用','Restore system defaults and disable'):t('启用管理','Enable management')}</ButtonItem></PanelSectionRow>
      </PanelSection>
      {maintenancePanel}
      <PanelSection title={t('诊断信息','Diagnostics')}>
        {s.inputplumber?.version&&row('InputPlumber '+s.inputplumber.version+' · '+(
          s.inputplumber.provider==='plugin'?t('插件提供','Bundled'):
          s.inputplumber.provider==='system'?t('系统提供','System'):
          s.inputplumber.provider==='fallback'?t('切换失败','Switch failed'):s.inputplumber.provider==='external'?t('外部服务','External'):t('来源未知','Unknown source')))}
        {row(t('手柄输出：','Controller output: ')+(controllerTargets?.map(id=>id==='deck-uhid'?'Steam Deck':id).join(' / ')||'—'))}
        {row(t('按键配置：','Mappings: ')+(!s.managed?t('管理已停用','Management disabled'):s.consistent&&s.applied?t('已生效','Applied'):t('尚未生效','Not applied')))}
        {row(t('游戏检测：','Game detection: ')+(gameTrackingMode==='events'?t('事件监听','Events'):gameTrackingMode==='compatibility-5s'?t('兼容模式（5 秒）','Compatibility (5 s)'):t('初始化中','Initializing')))}
        {s.hardware&&row(t('背键模式：','Back-button mode: ')+(mode?t(mode.zh,mode.en):s.hardware.mode))}
        <PanelSectionRow><ButtonItem layout="below" disabled={c.busy} onClick={()=>void c.run(async()=>{})}>{t('刷新诊断','Refresh diagnostics')}</ButtonItem></PanelSectionRow>
        {s.last_error&&row(t('最近的后端错误：','Last backend error: ')+s.last_error)}
      </PanelSection>
    </>}
  </>;
}

export default definePlugin(()=>{
  const stopMonitor=monitorGame(()=>Router.MainRunningApp,async(id,name)=>{invalidateState();try{return await reportGame(id,name);}finally{invalidateState();}},()=>stateListeners.forEach(fn=>fn()),notify=>{
    const cleanups:(()=>void)[]=[];let observed=false;
    try {
      const mobx=findModule(m=>typeof m?.reaction==='function'&&typeof m?.getDependencyTree==='function');
      if(mobx){
        const dispose=mobx.reaction(()=>JSON.stringify([Router.MainRunningApp?.appid,Router.MainRunningApp?.display_name]),notify);
        if(mobx.getDependencyTree(dispose)?.dependencies?.length){cleanups.push(dispose);observed=true;}
        else dispose();
      }
    }catch{/* An unobservable Router uses the compatibility timer. */}
    try {const lifetime=SteamClient.GameSessions.RegisterForAppLifetimeNotifications(notify);cleanups.push(()=>lifetime.unregister());}catch{/* Older Steam client. */}
    gameTrackingMode=observed?'events':'compatibility-5s';
    return {observed,dispose:()=>cleanups.forEach(fn=>{try{fn();}catch{/* Continue disposing remaining listeners. */}})};
  });
  routerHook.addRoute(route,()=> <SidebarNavigation title="MSI Claw A8 Controller Suite" showTitle pages={[
    {title:t('按键配置','Button configurations'),content:<Settings page="configs"/>,route:route+'/configs'},
    {title:t('手柄设置','Device settings'),content:<Settings page="hardware"/>,route:route+'/hardware'},
    {title:t('维护与关于','Maintenance & About'),content:<Settings page="about"/>,route:route+'/about'},
  ]}/>);
  return {name:'MSI Claw A8 Controller Suite',icon:<span>🎮</span>,content:<QuickPanel/>,onDismount(){
    stopMonitor();routerHook.removeRoute(route);void flushRumble().catch(()=>{});
  }};
});
