const STORAGE_KEY = 'sleep-clock-records-v1';
const state = { records: loadRecords(), month: startOfMonth(new Date()), selectedDate: null, installPrompt: null };
const el = id => document.getElementById(id);
const fmt = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const dateFmt = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' });

function loadRecords() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; } }
function saveRecords() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records)); render(); }
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function dateKey(d) { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; }
function localInput(d) { const x=new Date(d); x.setMinutes(x.getMinutes()-x.getTimezoneOffset()); return x.toISOString().slice(0,16); }
function durationHours(r) { return r.sleep && r.wake ? (new Date(r.wake)-new Date(r.sleep))/36e5 : null; }
function completed() { return state.records.filter(r => { const h=durationHours(r); return h !== null && h > 0 && h < 24; }).sort((a,b)=>new Date(b.wake)-new Date(a.wake)); }
function recordDate(r) { return dateKey(r.wake || r.sleep); }

function activeSleep() { return state.records.find(r => r.sleep && !r.wake); }
function sleepNow() {
  if (activeSleep()) return;
  state.records.push({ id: crypto.randomUUID(), sleep: new Date().toISOString(), wake: null });
  saveRecords(); toast('晚安，已记录入睡时间');
}
function wakeNow() {
  const active = activeSleep();
  if (active) active.wake = new Date().toISOString();
  else state.records.push({ id: crypto.randomUUID(), sleep: null, wake: new Date().toISOString() });
  saveRecords(); toast(active ? '早安，睡眠记录已完成' : '早安，已记录醒来时间');
}

function render() { renderHeader(); renderStatus(); renderStats(); renderCalendar(); renderHistory(); }
function renderHeader() {
  const now=new Date(), hour=now.getHours();
  el('todayLabel').textContent=dateFmt.format(now);
  el('greeting').textContent=hour<6?'夜深了':hour<11?'早安':hour<18?'下午好':'晚上好';
}
function renderStatus() {
  const active=activeSleep(), latest=completed()[0];
  if (active) { el('statusTitle').textContent='正在睡眠中'; el('statusCopy').textContent=`${fmt.format(new Date(active.sleep))} 开始 · 醒来后记得打卡`; }
  else if (latest && recordDate(latest)===dateKey(new Date())) { el('statusTitle').textContent=`今天睡了 ${durationHours(latest).toFixed(1)} 小时`; el('statusCopy').textContent=`${fmt.format(new Date(latest.sleep))} 入睡 · ${fmt.format(new Date(latest.wake))} 醒来`; }
  else { el('statusTitle').textContent='今天还没有记录'; el('statusCopy').textContent='睡前和醒来时，各点一次就好。'; }
  el('sleepButton').disabled=Boolean(active); el('wakeButton').disabled=false;
}
function renderStats() {
  const done=completed(), latest=done[0], weekAgo=Date.now()-7*864e5;
  const week=done.filter(r=>new Date(r.wake).getTime()>=weekAgo).map(durationHours);
  el('lastDuration').textContent=latest?durationHours(latest).toFixed(1):'—';
  el('weekAverage').textContent=week.length?(week.reduce((a,b)=>a+b,0)/week.length).toFixed(1):'—';
  const dates=new Set(state.records.map(recordDate)); let streak=0, d=new Date();
  if (!dates.has(dateKey(d))) d.setDate(d.getDate()-1);
  while (dates.has(dateKey(d))) { streak++; d.setDate(d.getDate()-1); }
  el('streak').textContent=streak;
}
function renderCalendar() {
  const y=state.month.getFullYear(), m=state.month.getMonth(); el('monthTitle').textContent=`${y}年 ${m+1}月`;
  const grid=el('calendar'); grid.innerHTML='';
  const offset=(new Date(y,m,1).getDay()+6)%7, days=new Date(y,m+1,0).getDate();
  for(let i=0;i<42;i++) {
    const d=new Date(y,m,i-offset+1), key=dateKey(d), rs=state.records.filter(r=>recordDate(r)===key);
    const b=document.createElement('button'); b.className='day'; b.textContent=d.getDate();
    if(d.getMonth()!==m)b.classList.add('muted'); if(key===dateKey(new Date()))b.classList.add('today'); if(state.selectedDate===key)b.classList.add('selected');
    if(rs.some(r=>r.sleep&&r.wake))b.classList.add('complete'); else if(rs.length)b.classList.add('partial');
    b.addEventListener('click',()=>{state.selectedDate=state.selectedDate===key?null:key; renderCalendar(); renderHistory();}); grid.appendChild(b);
    if(i>=offset+days-1 && (i+1)%7===0) break;
  }
}
function renderHistory() {
  const box=el('historyList'); let items=[...state.records].sort((a,b)=>new Date(b.wake||b.sleep)-new Date(a.wake||a.sleep));
  if(state.selectedDate) items=items.filter(r=>recordDate(r)===state.selectedDate); items=items.slice(0,8); box.innerHTML='';
  if(!items.length){box.innerHTML=`<p class="empty">${state.selectedDate?'这一天没有记录':'还没有睡眠记录'}</p>`;return;}
  items.forEach(r=>{const when=new Date(r.wake||r.sleep), h=durationHours(r), b=document.createElement('button'); b.className='history-item'; b.innerHTML=`<span class="history-date"><strong>${when.getMonth()+1}/${when.getDate()}</strong><small>${['日','一','二','三','四','五','六'][when.getDay()]}</small></span><span class="history-times">${r.sleep?fmt.format(new Date(r.sleep)):'—'} → ${r.wake?fmt.format(new Date(r.wake)):'—'}<small>${r.sleep&&r.wake?'完整记录':'等待补全'}</small></span><span class="duration">${h&&h>0?h.toFixed(1)+'h':'—'}</span>`; b.onclick=()=>openEditor(r); box.appendChild(b);});
}
function openEditor(record=null) {
  el('editId').value=record?.id||''; el('dialogTitle').textContent=record?'编辑记录':'补录睡眠'; el('deleteButton').hidden=!record; el('formError').textContent='';
  const wake=record?.wake?new Date(record.wake):new Date(), sleep=record?.sleep?new Date(record.sleep):new Date(wake.getTime()-8*36e5);
  el('sleepInput').value=localInput(sleep); el('wakeInput').value=localInput(wake); el('editDialog').showModal();
}
el('editForm').addEventListener('submit',e=>{e.preventDefault(); const sleep=new Date(el('sleepInput').value),wake=new Date(el('wakeInput').value); if(wake<=sleep||wake-sleep>24*36e5){el('formError').textContent='醒来时间应晚于入睡时间，且间隔不超过24小时。';return;} const id=el('editId').value, existing=state.records.find(r=>r.id===id); if(existing)Object.assign(existing,{sleep:sleep.toISOString(),wake:wake.toISOString()}); else state.records.push({id:crypto.randomUUID(),sleep:sleep.toISOString(),wake:wake.toISOString()}); el('editDialog').close();saveRecords();toast('记录已保存');});
el('deleteButton').onclick=()=>{state.records=state.records.filter(r=>r.id!==el('editId').value);el('editDialog').close();saveRecords();toast('记录已删除');};
el('closeDialog').onclick=el('cancelDialog').onclick=()=>el('editDialog').close();
el('sleepButton').onclick=sleepNow; el('wakeButton').onclick=wakeNow; el('addButton').onclick=()=>openEditor();
el('prevMonth').onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()-1,1);renderCalendar();};
el('nextMonth').onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()+1,1);renderCalendar();};
function toast(msg){const t=el('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2200);}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();state.installPrompt=e;});
el('installButton').onclick=async()=>{
  if(state.installPrompt){state.installPrompt.prompt();await state.installPrompt.userChoice;state.installPrompt=null;return;}
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  el('installInstructions').innerHTML=ios
    ? '<ol><li>点击 Safari 底部的<strong>分享</strong>按钮（方框向上箭头）</li><li>向下滑，选择<strong>添加到主屏幕</strong></li><li>点击右上角的<strong>添加</strong></li></ol>'
    : '<ol><li>点击浏览器右上角的<strong>菜单</strong></li><li>选择<strong>安装应用</strong>或<strong>添加到主屏幕</strong></li><li>确认安装即可</li></ol>';
  el('installDialog').showModal();
};
el('closeInstall').onclick=el('confirmInstall').onclick=()=>el('installDialog').close();
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js'));
render();
