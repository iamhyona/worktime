'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayNames = ['일','월','화','수','목','금','토'];
const iso = (d) => d.toISOString().slice(0, 10);
const now = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const moveDate = (s,n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const weekday = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
const monthMove = (ym,n) => { const d = new Date(ym + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); return iso(d).slice(0,7); };
const shortDate = (d) => d ? d.slice(5).replace('-','/') : '—';
const dateLabel = (d) => d ? d.slice(2).replace(/-/g,'.') + '(' + dayNames[weekday(d)] + ')' : '—';
const dateHtml = (d) => d ? `${d.slice(2).replace(/-/g,'.')} <small class="dw">${dayNames[weekday(d)]}</small>` : '—';
const ymShort = (ym) => ym.slice(2).replace('-','.');
const ICON = {
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
  logout:'<path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>',
  sheet:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  prev:'<path d="M14 6l-6 6 6 6"/>', next:'<path d="M10 6l6 6-6 6"/>',
  meal:'<path d="M7 3v8a2 2 0 0 0 2 2v8"/><path d="M11 3v8"/><path d="M17 3c-1.7 1-2.5 3-2.5 6s.8 4 2.5 4v8"/>',
  note:'<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>',
  out:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6 1.6 0 3 .6 4.1 1.6"/><path d="M16 17h6"/>',
  move:'<path d="M7 7h12l-3-3"/><path d="M17 17H5l3 3"/>',
  trash:'<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  download:'<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 19h14"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14.5c1.8.8 3 2.6 3 5"/>'
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const iconBtn = (action,k,label) => `<button type="button" class="ib" data-action="${action}" aria-label="${label}" data-tip="${label}">${svg(k)}</button>`;
const monthLabel = (ym) => `${ym.slice(0,4)}년 ${+ym.slice(5)}월`;
const time = (v) => String(v || '').replace(/^(\d):/, '0$1:');
const minutes = (v) => { const t = String(v || '').trim(); let m = t.match(/^(\d+)\s*시간\s*(?:(\d+)\s*분)?/); if (m) return +m[1]*60 + +(m[2]||0); m = t.match(/^(\d+):(\d\d)(?::\d\d)?$/); if (m) return +m[1]*60 + +m[2]; m = t.match(/^(\d+)\s*분$/); return m ? +m[1] : 0; };
const duration = (v) => { const m = typeof v === 'number' ? v : minutes(v); return m ? [Math.floor(m/60) ? Math.floor(m/60)+'시간' : '', m%60 ? m%60+'분' : ''].filter(Boolean).join(' ') : '0시간'; };
const tier = (v) => minutes(v)>=3720 ? 'red' : minutes(v)>3120 ? 'amber' : '';
const isMonth = (v) => /^20\d\d-(0[1-9]|1[0-2])$/.test(v);
const collator = new Intl.Collator('ko', {numeric:true});
const app = $('#app');
const modal = $('#modal');
const state = {ym:now.slice(0,7),team:'전체',person:'',view:'weeks',filter:'',date:now,me:null,credential:'',revision:0,cache:new Map()};
const reviewPage = new URLSearchParams(location.search).get('review') === '1';
function saved(k,v) { try { if (v===undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k,v); else localStorage.removeItem(k); } catch (_) {} return ''; }
function reviewToken(v) { try { if (v===undefined) return sessionStorage.getItem('wt:review') || ''; if (v) sessionStorage.setItem('wt:review',v); else sessionStorage.removeItem('wt:review'); } catch (_) {} return ''; }
async function rpc(api,...args) {
  const response = await fetch(window.worktimeApi, {method:'POST',body:JSON.stringify({api,args})});
  if (!response.ok) throw new Error('서버에 연결하지 못했습니다.');
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || '요청을 처리하지 못했습니다.');
  return result.data;
}
const call = (name,...args) => rpc(name,state.credential,...args);
const ops = (name,arg) => call('appWtV2',name,arg);
function cache(key,load) {
  if (!state.cache.has(key)) state.cache.set(key,Promise.resolve().then(load).catch(e=>{state.cache.delete(key);throw e;}));
  return state.cache.get(key);
}
const getMonth = (id,ym) => cache(`p:${id}:${ym}`,()=>call('appWtGet',id,ym));
const getTeams = (teams,ym) => Promise.all(teams.map(t=>cache(`t:${t}:${ym}`,()=>call('appWtTeam',t,ym))));
function notify(msg) { const t=$('#toast'); t.textContent=msg; t.hidden=false; clearTimeout(notify.timer); notify.timer=setTimeout(()=>t.hidden=true,3400); }
function loginScreen(message='') {
  app.innerHTML=`<main class="panel login-card"><h1>디자인본부 근무표</h1><p>팀장 · 본부장 · 인사팀 Google 계정으로 로그인해 주세요.</p><div id="google-signin"></div><p id="login-msg" class="alert" role="alert">${esc(message)}</p></main>`;
  const signin=()=>{
    if (!window.google?.accounts?.id || !$('#google-signin')) return;
    google.accounts.id.initialize({client_id:'796915285398-n9gvmtacfb6schg9je2bknmlkgt4jkao.apps.googleusercontent.com',callback:async ({credential})=>{
      try { const r=await rpc('appWtReviewLogin',credential); await login(r.token); }
      catch (e) { $('#login-msg').textContent=e.message; }
    }});
    google.accounts.id.renderButton($('#google-signin'),{theme:'outline',size:'large',shape:'pill',text:'signin_with',logo_alignment:'center',width:280,locale:'ko'});
  };
  if (window.google?.accounts?.id) signin();
  else {
    const script=document.createElement('script'); script.src='https://accounts.google.com/gsi/client'; script.async=true; script.onload=signin;
    script.onerror=()=>{$('#login-msg').textContent='Google 로그인 화면을 불러오지 못했습니다.';}; document.head.append(script);
  }
}
async function login(pin,kind='google') {
  app.innerHTML=`<main class="panel login-card">${loading('로그인 확인 중…')}</main>`;
  try {
    const me=await rpc('appWtLogin',pin,state.ym);
    state.credential=pin; state.me=me; state.team=me.admin?'전체':me.team; state.view='dash'; state.person='';
    if (kind==='pin') saved('wt:pin',pin); else reviewToken(pin);
    render();
  } catch (e) { if (kind==='pin') saved('wt:pin',''); else reviewToken(''); loginScreen(/^wtr1\./.test(pin)?e.message:''); }
}
function signOut() {
  state.revision++; state.me=null; state.credential=''; state.cache.clear();
  reviewToken(''); saved('wt:pin','');
  /* 비공개 주소에서는 로그인 문도 함께 닫는다 */
  if (/\.pages\.dev$/.test(location.hostname)) { fetch('/__auth/logout',{method:'POST'}).finally(()=>location.reload()); return; }
  loginScreen();
}
const files=()=>state.me?.files || [];
const people=()=>files().filter(p=>state.team==='전체'||p.team===state.team).slice().sort((a,b)=>collator.compare(a.team,b.team)||collator.compare(a.name,b.name));
const selected=()=>files().find(x=>x.id===state.person);
const teams=()=>[...new Set(files().map(p=>p.team))];
const option=(value,label,chosen)=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`;
const views=[['weeks','주간 현황'],['calendar','캘린더'],['reasons','야근 사유'],['review','결재']];
const role=()=>state.me?.review||(state.me?.email?'admin':'pin');
const isFull=()=>['admin','director','hr'].includes(role());
const canManage=()=>isFull()||role()==='leader';
const COLS=[['department','부서장'],['director','본부장'],['hr','인사팀']];
const NO_DEPT=['비주얼기획']; // 팀장 없는 팀 = 부서장 결재 없음
const na=(team,c)=>c==='department'&&NO_DEPT.includes(team);
const myCols=()=>role()==='leader'?['department']:role()==='hr'?['department','director','hr']:isFull()?['department','director']:[];
const sheetLink=(id)=>{const f=files().find(x=>x.id===id);return f?.url&&/^https:\/\/docs\.google\.com\//.test(f.url)?`<a class="sl" href="${esc(f.url)}" target="_blank" rel="noopener" aria-label="${esc(f.name)} 근무표 시트 열기" data-tip="${esc(f.name)} 근무표 시트">${svg('sheet')}</a>`:'';};
window.wtSelectTeam=(t)=>{if(!state.me)return;state.team=t;state.person='';state.filter='';if(state.view==='dash')state.view='weeks';render();};
const btn=(name,label,cls='')=>`<button type="button" class="btn ${cls}" data-action="${name}">${label}</button>`;
function shell() {
  const p=selected();
  const extra=views;
  const scope=state.view==='dash'?(role()==='leader'?esc(state.me.team)+' 대시보드':'근무표 대시보드'):p?esc(p.name):state.team==='전체'?'디자인본부 전체':esc(state.team);
  const roleName={hr:'인사팀',director:'본부장',leader:'팀장 · '+(state.me.team||''),admin:'관리자'}[role()]||'';
  const sheet=p?.url && /^https:\/\/docs\.google\.com\//.test(p.url)?`<a class="ib" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="원본 시트" data-tip="${esc(p.name)} 근무표 시트">${svg('sheet')}</a>`:'';
  app.innerHTML=`<div class="tree-layout">${memberTree(files(),state.team,state.person,state.me.admin,canManage(),esc)}<main class="frame">
  <header class="top"><button type="button" class="ib tree-launch" aria-controls="schedule-navigation" aria-expanded="false" aria-label="메뉴" data-tip="메뉴">${svg('menu')}</button><div class="scope"><h1>${scope}</h1>${p?`<small>${esc(p.team)}</small>`:''}${roleName?`<small class="role">${esc(roleName)}</small>`:''}</div><div class="top-actions">${sheet}${(isFull()||role()==='leader')?iconBtn('zipall','download',`${monthLabel(state.ym)} ${role()==='leader'?esc(state.me.team):state.team==='전체'?'전체':esc(state.team)} 근무표 PDF 한번에 받기`):''}${iconBtn('refresh','refresh','새로고침')}${iconBtn('logout','logout','로그아웃')}</div></header>
  <div class="bar"><div class="month-nav"><button type="button" class="ib sm" data-action="back" aria-label="이전 달" data-tip="이전 달">${svg('prev')}</button><label class="ym"><span>${ymShort(state.ym)}</span><input type="month" id="month" aria-label="조회 월" value="${state.ym}" min="2000-01" max="2099-12"></label><button type="button" class="ib sm" data-action="next" aria-label="다음 달" data-tip="다음 달">${svg('next')}</button>${state.ym!==now.slice(0,7)?'<button type="button" class="chip" data-action="today">오늘</button>':''}</div></div>
  ${state.view==='dash'?'':`<nav class="tabs" aria-label="보기 방식">`}${state.view==='dash'?'':extra.map(([key,label])=>`<button data-view="${key}" aria-pressed="${state.view===key}">${label}</button>`).join('')+'</nav>'}<div id="appr"></div><div id="content" aria-live="polite"></div></main></div>`;
  if(state.view==='dash'){$('.tree-home')?.setAttribute('aria-pressed','true');document.querySelectorAll('.tree-all [aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'));}
  const mi=$('#month'); mi?.parentElement.addEventListener('click',e=>{if(e.target!==mi){try{mi.showPicker();}catch(_){mi.focus();}}});
}
function panel(title,body,extra='') { return `<section class="panel"><div class="section-head"><h2>${title}</h2>${extra}</div>${body}</section>`; }
const WAIT_MSG='근무표 데이터가 많아 처음 불러올 때 약 1분 정도 걸려요.<br>창을 닫거나 다른 곳으로 이동하지 말고 잠시만 기다려 주세요.';
const loading=(s)=>`<div class="loading wait"><span class="spin" aria-hidden="true"></span><p>${s||'불러오는 중…'}</p><small>${WAIT_MSG}</small></div>`;
const empty=(s)=>`<p class="empty">${esc(s)}</p>`;
const put=(body)=>{const ap=$('#appr'),ct=$('#content');if(ap&&ct.contains(ap))ct.before(ap);ct.innerHTML=body;};
function render() {
  if (!state.me) return;
  const rev=++state.revision;
  shell(); put(loading());
  const alive=()=>rev===state.revision && !!state.me;
  apprStrip(alive);
  Promise.resolve().then(()=>({dash,weeks,calendar,reasons,review})[state.view](alive)).catch(e=>{if(alive())put(`<p class="alert" role="alert">${esc(e.message)}</p>${btn('refresh','다시 불러오기')}`);});
}
function weekStart(w) {
  const d=w.d || w.days?.find(x=>x.d)?.d;
  return d ? moveDate(d,-((weekday(d)+6)%7)) : '';
}
function weeklyMeter(total) {
  const scale=Math.max(80,Math.ceil(minutes(total)/600)*10);
  return `${workloadBar(minutes(total),scale,[52,62])}<div class="week-scale-labels"><span style="left:${5200/scale}%">52시간</span><span style="left:${6200/scale}%">62시간</span></div>`;
}
const personButton=(p)=>`<span class="nm"><button class="person-link" data-person="${esc(p.id)}">${esc(p.name)}</button>${sheetLink(p.id)}</span>`;
function marks(appr=[]) { return `<span class="marks" aria-label="부서장 ${appr[0]?'완료':'대기'}, 본부장 ${appr[1]?'완료':'대기'}, 인사팀 ${appr[2]?'완료':'대기'}">${['부서','본부','인사'].map((n,i)=>`<span class="${appr[i]?'on':''}">${n}</span>`).join('')}</span>`; }
async function dash(alive) {
  const tl=role()==='leader'?[state.me.team]:teams(), ym=state.ym, got=new Map();
  const val=w=>typeof w.tot==='number'?w.tot:minutes(w.tot);
  const hm=v=>`${Math.floor(v/60)}<small>시간${v%60?' '+v%60+'분':''}</small>`;
  const draw=()=>{
    const recs=tl.filter(t=>got.has(t)).flatMap(t=>(got.get(t).people||[]).filter(p=>!p.err).map(p=>({...p,team:t})));
    const weeksOf=p=>(p.weeks||[]).map(val).filter(v=>v>0);
    const all=recs.flatMap(weeksOf), avg=all.length?Math.round(all.reduce((a,b)=>a+b,0)/all.length):0;
    const over=h=>recs.filter(p=>weeksOf(p).some(v=>h===62?v>=3720:v>h*60)).length;
    const kpi=[['전체 구성원',`${recs.length}<small>명</small>`,''],['52시간 초과',`${over(52)}<small>명</small>`,over(52)?'t52':''],['62시간 이상',`${over(62)}<small>명</small>`,over(62)?'t62':''],['평균 주 근무',hm(avg),'']].map(([l,v,c])=>`<div class="sc-stat ${c}"><span>${l}</span><strong>${v}</strong></div>`).join('');
    const teamRows=tl.filter(t=>got.has(t)).map(t=>{const L=recs.filter(p=>p.team===t),W=L.flatMap(weeksOf),a=W.length?Math.round(W.reduce((x,y)=>x+y,0)/W.length):0,o=L.filter(p=>weeksOf(p).some(v=>v>3120)).length;
      return `<button type="button" class="tb" data-dash-team="${esc(t)}"><span class="tn">${esc(t)}</span><span class="track"><i class="${a>3120?'band1':'band0'}" style="width:${Math.min(100,a/37.2)}%"></i><b style="left:${4000/62}%"></b><b style="left:${5200/62}%"></b></span><span class="tv">${Math.floor(a/60)}시간${a%60?' '+a%60+'분':''}</span><span class="to ${o?'on':''}">${o?'초과 '+o+'명':'—'}</span></button>`;}).join('');
    const top=recs.map(p=>({p,m:Math.max(0,...weeksOf(p))})).filter(x=>x.m>0).sort((a,b)=>b.m-a.m).slice(0,5)
      .map(({p,m},i)=>`<li><span class="rk">${i+1}</span>${personButton(p)}<small class="muted">${esc(p.team)}</small><strong class="${m>=3720?'r2':m>3120?'r1':''}">${Math.floor(m/60)}시간${m%60?' '+m%60+'분':''}</strong></li>`).join('');
    const weeksMap=new Map();
    recs.forEach(p=>(p.weeks||[]).forEach((w,i)=>{const v=val(w);if(!(v>0))return;const d=w.d||'';const k=d?d.slice(5).replace('-','/'):(i+1)+'주';if(!weeksMap.has(k))weeksMap.set(k,[0,0,0]);weeksMap.get(k)[v>=3720?2:v>3120?1:0]++;}));
    const legend=['52시간 이하','52시간 초과~62시간 미만','62시간 이상'];
    const dist=[...weeksMap].sort(([a],[b])=>a.localeCompare(b)).map(([d,n])=>`<div class="sc-dist"><small>${d}</small><div>${n.map((v,i)=>v?`<span class="band${i}" style="flex:${v}" title="${legend[i]} ${v}명">${v}</span>`:'').join('')}</div></div>`).join('');
    put((got.size<tl.length?`<p class="partial muted"><span class="spin sm" aria-hidden="true"></span>${got.size}/${tl.length}팀 불러옴 · 나머지 팀은 들어오는 대로 더해집니다</p>`:'')+
      `<section class="dash"><div class="sc-stats k4">${kpi}</div><div id="dash-appr"></div><div class="dash-grid"><article class="sc-card"><b>팀별 평균 주 근무</b><small class="muted sub">기준선 40 · 52시간 · 팀을 누르면 팀 화면</small><div class="teams">${teamRows||'<p class="muted">불러오는 중…</p>'}</div></article><article class="sc-card"><b>이번 달 주 근무시간 TOP 5</b><small class="muted sub">한 주 최대 근무시간 기준</small><ol class="top5">${top||'<p class="muted">기록 없음</p>'}</ol></article></div><article class="sc-card sc-distribution"><b>주차별 근무시간 분포</b><div class="sc-key">${legend.map((l,i)=>`<span><i class="band${i}"></i>${l}</span>`).join('')}</div>${dist||'<p class="muted">기록 없음</p>'}</article></section>`);
    const ap=$('#appr'),slot=$('#dash-appr'); if(ap&&slot)slot.replaceWith(ap);
  };
  draw();
  await Promise.all(tl.map(t=>cache(`t:${t}:${ym}`,()=>call('appWtTeam',t,ym)).then(r=>{if(!alive())return;got.set(t,r);draw();})));
}
async function weeks(alive) {
  if (state.person) {
    const d=await getMonth(state.person,state.ym); if(!alive())return;
    const ws=d.ym===state.ym?d.weeks||[]:[];
    if(!ws.length) return put(empty('선택한 월의 근무표 탭이 없습니다.'));
    put(`${ws.map(w=>{
      const days=w.days.filter(x=>x.d); const range=days.length?`${shortDate(days[0].d)} – ${shortDate(days.at(-1).d)}`:'주간 합계';
      return panel(range,`${weeklyMeter(w.tot)}<div class="safe-scroll"><table class="person-table"><thead><tr><th>날짜</th><th>출근</th><th>퇴근</th><th>실 근무</th><th>저녁</th><th>야근 사유</th></tr></thead><tbody>${days.map(x=>`<tr><td><button class="person-link" data-edit="${x.d}" data-source="${d.ym}">${dateHtml(x.d)}</button></td><td class="num">${esc(time(x.i)||'—')}</td><td class="num">${esc(time(x.o)||'—')}</td><td>${x.w?duration(x.w):'—'}</td><td>${+x.dn?`${+x.dn}분`:'—'}</td><td>${reasonItems(x).length?`<button class="person-link" data-edit="${x.d}" data-source="${d.ym}">보기</button>`:'—'}</td></tr>`).join('')}</tbody></table></div>`,`<span class="tag ${tier(w.tot)}">${duration(w.tot)}</span>`);
    }).join('')}`);
    return;
  }
  const tl=state.team==='전체'?teams():[state.team], ym=state.ym, got=new Map();
  const draw=()=>{
    const records=tl.filter(t=>got.has(t)).flatMap(t=>(got.get(t).people||[]).map(p=>({...p,team:t})));
    put((got.size<tl.length?`<p class="partial muted"><span class="spin sm" aria-hidden="true"></span>${got.size}/${tl.length}팀 불러옴 · 나머지 팀은 들어오는 대로 더해집니다</p>`:'')+scheduleCharts(records,ym,state.filter,esc,minutes,sheetLink));
    const ap=$('#appr'), top=document.querySelector('.sc-top'); if(ap&&top)top.after(ap);
  };
  await Promise.all(tl.map(t=>cache(`t:${t}:${ym}`,()=>call('appWtTeam',t,ym)).then(r=>{if(!alive())return;got.set(t,r);draw();})));
}
function reasonItems(x) {
  if (Array.isArray(x.reasons)) return x.reasons.filter(v=>String(v.text||'').trim());
  return x.rs ? [{text:x.rs,type:x.rc?'댓글':'메모'}] : [];
}
function dayMap(sheets,ym) {
  const d=new Map();
  sheets.forEach(s=>(s.weeks||[]).forEach(w=>w.days.forEach(x=>{
    if(x.d?.startsWith(ym+'-') && (!d.has(x.d)||s.ym===ym)) d.set(x.d,{x,s,w});
  })));
  return d;
}
async function personDays(id,ym) {
  const responses=await Promise.allSettled([ym,monthMove(ym,-1),monthMove(ym,1)].map(m=>getMonth(id,m)));
  if(responses[0].status==='rejected')throw responses[0].reason;
  const seen=new Set();
  return dayMap(responses.filter(r=>r.status==='fulfilled').map(r=>r.value).filter(d=>d.ym&&!seen.has(d.ym)&&seen.add(d.ym)),ym);
}
const monthDates=(ym)=>{const a=[];for(let d=ym+'-01';d.startsWith(ym+'-');d=moveDate(d,1))a.push(d);return a;};
function calendarGrid(ym,make) {
  return `<div class="calendar">${[1,2,3,4,5,6,0].map(i=>`<span class="dow">${dayNames[i]}</span>`).join('')}${'<span aria-hidden="true"></span>'.repeat((weekday(ym+'-01')+6)%7)}${monthDates(ym).map(make).join('')}</div>`;
}
async function mapLimit(rows,limit,fn) {
  const out=new Array(rows.length); let cursor=0;
  await Promise.all(Array.from({length:Math.min(limit,rows.length)},async()=>{while(cursor<rows.length){const i=cursor++;try{out[i]={value:await fn(rows[i],i)};}catch(e){out[i]={error:e};}}}));
  return out;
}
async function calendar(alive) {
  const ym=state.ym;
  if (state.person) {
    const d=await personDays(state.person,ym);if(!alive())return;
    const grid=calendarGrid(ym,date=>{
      const hit=d.get(date), x=hit?.x;
      const reason=x?reasonItems(x).map(r=>r.text).join(' · '):'';
      const hint=x ? '저녁 식사 '+(+x.dn||0)+'분\n야근 사유 '+(reason||'미기록') : '';
      return `<button data-day-tip="${esc(hint)}" class="day ${x?.i||x?.o?'':'off'} ${date===now?'today':''} ${x&&reasonItems(x).length?'has-reason':''}" ${hit?`data-edit="${date}" data-source="${esc(hit.s.ym)}"`:'disabled'} aria-label="${dateLabel(date)}${x?.w?', 실 근무 '+duration(x.w):''}"><time datetime="${date}">${+date.slice(8)}</time>${x?.i||x?.o?`<span class="io num">${esc(time(x.i)||'—')}<span class="dash">–</span><span class="out">${esc(time(x.o)||'—')}</span></span><small class="${minutes(x.w)>600?'over':''}">${x.w?duration(x.w):'시간 미입력'}</small><span class="ic">${+x.dn?svg('meal'):''}${reasonItems(x).length?svg('note'):''}</span>`:''}</button>`;
    });
    const WS=window.PLYSH_WTSTATS, wkL=(d.ym===ym?d.weeks||[]:[]).map(w=>({tot:minutes(w.tot)}));
    const dsx=WS?WS.dayStats([...d.values()].map(({x})=>{const i=time(x.i),o=time(x.o);return x.i&&x.o&&o>i?{i:+i.slice(0,2)*60+ +i.slice(3),o:+o.slice(0,2)*60+ +o.slice(3),m:minutes(x.w)||0}:null;}).filter(Boolean)):null;
    const hk=m=>m==null?'-':Math.floor(m/60)+'시간'+(m%60?' '+m%60+'분':'');
    const statPanel=WS&&dsx?panel('이 달 통계',`<div class="stat-grid"><div><small>평균 실근무</small><b>${hk(dsx.avgWork)}</b></div><div><small>주당 평균 초과근무</small><b>${hk(WS.avgOver(wkL))}</b><span>주 40시간 초과 · 휴가·빈 주 제외</span></div><div><small>지난주 대비</small><b>${WS.lastWeekDelta(wkL)==null?'-':(WS.lastWeekDelta(wkL)>=0?'+':'−')+hk(Math.abs(WS.lastWeekDelta(wkL)))}</b></div><div><small>야근한 날</small><b>${dsx.night}일</b><span>18시 30분 이후 퇴근</span></div></div>`):'';
    put(statPanel+panel('출근 · 퇴근 · 실 근무',grid,`<small class="muted key">${svg('meal')}저녁 ${svg('note')}야근 사유 · 10시간 넘으면 빨강</small>`)+renderReasonList([...d.values()].filter(({x})=>reasonItems(x).length).map(({x,s})=>({x,s,p:selected()})),true));
    return;
  }
  const day=state.date.startsWith(ym+'-')?state.date:ym+'-01';
  const grid=calendarGrid(ym,date=>`<button class="day ${date===day?'selected':''} ${date===now?'today':''}" data-date="${date}" aria-pressed="${date===day}"><time datetime="${date}">${+date.slice(8)}</time><span class="sum" data-sum="${date}"></span></button>`);
  put(panel('날짜별 출퇴근',grid,`<small class="muted key">${svg('users')}출근 인원 · 가장 늦은 퇴근 (21시 이후 빨강)</small>`)+`<div id="day-detail">${loading()}</div>`);
  const roster=people();
  mapLimit(roster,5,p=>getMonth(p.id,ym)).then(res=>{
    if(!alive())return; const agg=new Map();
    res.forEach(r=>{if(!r.value)return; dayMap([r.value],ym).forEach(({x},date)=>{if(!x.i&&!x.o)return; const a=agg.get(date)||{n:0,late:''}; a.n++; const o=time(x.o); if(o>a.late)a.late=o; agg.set(date,a);});});
    agg.forEach((a,date)=>{const el=document.querySelector(`[data-sum="${date}"]`); if(el)el.innerHTML=`<span class="n">${svg('users')}${a.n}</span>${a.late?`<span class="late ${a.late>='21:00'?'over':''}">${a.late}</span>`:''}`;});
  });
  const src=monthMove(ym,0);
  const thursday=moveDate(day,3-((weekday(day)+6)%7)).slice(0,7);
  const output=await mapLimit(roster,5,async p=>{
    const primary=await getMonth(p.id,thursday).catch(e=>{if(thursday===src)throw e;return null;});
    const hit=primary?dayMap([primary],ym).get(day):null;
    if(hit||thursday===src)return hit;
    return dayMap([await getMonth(p.id,src)],ym).get(day);
  });
  if(!alive())return;
  $('#day-detail').innerHTML=panel(dateHtml(day),roster.length?`<div class="safe-scroll"><table class="person-table"><thead><tr><th>이름</th><th>팀</th><th>출근</th><th>퇴근</th><th>실 근무</th><th>저녁 식사</th><th>야근 사유</th></tr></thead><tbody>${roster.map((p,i)=>{const r=output[i],hit=r.value,x=hit?.x;return `<tr><td>${personButton(p)}</td><td>${esc(p.team)}</td>${r.error?'<td colspan="5" class="alert">읽기 실패</td>':`<td class="num">${esc(time(x?.i)||'—')}</td><td class="num">${esc(time(x?.o)||'—')}</td><td>${x?.w?duration(x.w):'—'}</td><td>${x?(+x.dn||0)+'분':'—'}</td><td>${x&&reasonItems(x).length?`<button class="person-link" data-edit="${day}" data-id="${esc(p.id)}" data-source="${esc(hit.s.ym)}">${esc(reasonItems(x).map(r=>r.text).join(' · '))}</button>`:'—'}</td>`}</tr>`;}).join('')}</tbody></table></div>`:empty('표시할 구성원이 없습니다.'));
}
function renderReasonList(entries,personal=false) {
  const list=entries.slice().sort((a,b)=>b.x.d.localeCompare(a.x.d)||collator.compare(a.p.name,b.p.name));
  const card=({x,s,p})=>{const texts=[...new Set(reasonItems(x).map(v=>String(v.text).trim()).filter(Boolean))];
    return `<article class="rc" data-edit="${x.d}" data-id="${esc(p.id)}" data-source="${esc(s.ym)}" tabindex="0" role="button"><header><time datetime="${x.d}">${dateHtml(x.d)}</time>${personal?'':`<span class="who">${personButton(p)}<small>${esc(p.team)}</small></span>`}<span class="io num">${esc(time(x.i)||'')}${x.o?'–'+esc(time(x.o)):''}</span></header><div class="rc-body">${texts.map(t=>`<p>${esc(t)}</p>`).join('')}</div></article>`;};
  return panel('날짜별 야근 사유',list.length?`<div class="rc-grid">${list.map(card).join('')}</div>`:empty('등록된 야근 사유가 없습니다.'),`<small class="muted">${list.length}건</small>`);
}
async function reasons(alive) {
  const roster=state.person?[selected()].filter(Boolean):people(); const ym=state.ym;
  let done=0;
  put(panel('날짜별 야근 사유',`<p class="loading" id="reason-progress">날짜별 기록을 확인하는 중… 0 / ${roster.length}</p>`));
  const result=await mapLimit(roster,3,async p=>{
    try { const d=await personDays(p.id,ym); return [...d.values()].filter(({x})=>reasonItems(x).length).map(({x,s})=>({x,s,p})); }
    finally { done++; if(alive())$('#reason-progress').textContent=`날짜별 기록을 확인하는 중… ${done} / ${roster.length}`; }
  });
  if(!alive())return;
  const errors=result.map((r,i)=>r.error?roster[i].name:'').filter(Boolean);
  put(renderReasonList(result.flatMap(r=>r.value||[]))+ (errors.length?`<p class="alert">읽기 실패 ${esc(errors.join(', '))}</p>`:''));
}
const statusOf=(team)=>cache(`status:${team}:${state.ym}`,()=>ops('status',{ym:state.ym,team}));
const scopeTeams=()=>state.team==='전체'?teams():[state.team];
function apprBtn(col,label,attrs,done){return `<button type="button" class="btn sm ${done?'':'primary'}" ${attrs} data-col="${col}" data-value="${done?'0':'1'}">${done?label+' 취소':label+' 결재'}</button>`;}
/* 결재 라인 카드: 부서장 ── 본부장 ── 인사팀. 빈 동그라미 누르면 결재, 도장 누르면 취소 */
const CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function lineSteps(cells,attrs,titleText,mini){
  return `<div class="aline ${mini?'mini':''}">${COLS.map(([c,l],i)=>{const x=cells[c];if(x.na){return `<div class="step na"><span class="dot na" data-tip="부서장 결재 없음">—</span><small>${l}</small><em class="muted">해당 없음</em></div>`;}const state=x.all?'done':x.k?'part':'';
    const dot=x.all?CHECK:(x.n>1?`<span>${x.k}/${x.n}</span>`:'');
    const node=x.can?`<button type="button" class="dot ${state}" ${attrs} data-col="${c}" data-value="${x.all?'0':'1'}" data-tip="${esc(titleText)} ${l} ${x.all?'결재 취소':'결재하기'}">${dot}</button>`:`<span class="dot ${state}">${dot}</span>`;
    const link=i?`<i class="ln ${(cells[COLS[i-1][0]].all||cells[COLS[i-1][0]].na)&&x.all?'on':''}"></i>`:'';
    return `${link}<div class="step">${node}<small>${l}</small>${x.by?`<em>${esc(x.by)}</em>`:''}${x.at?`<time class="at">${esc(x.at)}</time>`:''}</div>`;}).join('')}</div>`;
}
function stampBox(title,cells,attrs){
  const t=title.replace(/<[^>]+>/g,''), tot=COLS.filter(([c])=>!cells[c].na).length, done=COLS.filter(([c])=>!cells[c].na&&cells[c].all).length;
  return `<div class="aline-card"><div class="ac-head"><b>${title}</b><small>${done===tot?'결재 완료':done?`${done}/${tot} 단계`:'결재 대기'}</small></div>${lineSteps(cells,attrs,t)}</div>`;
}
async function apprStrip(alive) {
  const box=$('#appr'); if(!box||!myCols().length)return;
  box.innerHTML='<div class="appr"><span class="muted">결재 상태 확인 중…</span></div>';
  try {
    const tl=scopeTeams(), data=await Promise.all(tl.map(statusOf)); if(!alive())return;
    const cols=myCols();
    const cellsOf=(L0,team)=>Object.fromEntries(COLS.map(([c])=>{if(team&&na(team,c))return [c,{na:true}];const L=c==='department'?L0.filter(p=>!NO_DEPT.includes(p.team)):L0;const n=L.length,k=L.filter(p=>p[c]).length,names=[...new Set(L.filter(p=>p[c]).map(p=>p[c+'By']).filter(Boolean))];return [c,{n,k,all:n>0&&k===n,by:names.length===1?names[0]:names.length>1?names[0]+' 외':'',at:(()=>{const ds=L.filter(p=>p[c]).map(p=>p[c+'At']).filter(Boolean).sort();return n>0&&k===n&&ds.length?ds.at(-1):'';})(),can:cols.includes(c)&&n>0&&c!=='hr'}];}));
    if(state.person){
      const p=data.flatMap(d=>d.people).find(x=>x.id===state.person); if(!p||p.missing){box.innerHTML='';return;}
      const cells=Object.fromEntries(COLS.map(([c])=>[c,na(p.team,c)?{na:true}:{n:1,k:p[c]?1:0,all:!!p[c],by:p[c]?p[c+'By']:'',at:p[c]?p[c+'At']:'',can:cols.includes(c)&&!(c==='hr'&&!p.director)}]));
      box.innerHTML=`<div class="appr open">${stampBox(esc(p.name),cells,`data-approval="${esc(p.id)}"`)}</div>`;
      return;
    }
    const allL=data.flatMap(d=>d.people.filter(p=>!p.missing));
    const cards=(state.team==='전체'&&isFull()&&tl.length>1?stampBox('전체',cellsOf(allL),'data-approve-all="1"'):'')+data.map((d,i)=>stampBox(esc(tl[i]),cellsOf(d.people.filter(p=>!p.missing),tl[i]),`data-approve-team="${esc(tl[i])}"`)).join('');
    const sum=COLS.map(([c,l])=>{const LL=c==='department'?allL.filter(p=>!NO_DEPT.includes(p.team)):allL,n=LL.length,k=LL.filter(p=>p[c]).length;return `<span class="${n&&k===n?'on':''}">${l} <b>${k}/${n}</b></span>`;}).join('');
    const open=saved('wt:apprOpen')==='1';
    box.innerHTML=`<details class="appr-fold" ${open?'open':''}><summary><span class="t">결재</span>${sum}<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg></summary><div class="appr">${cards}</div></details>`;
    box.querySelector('details').addEventListener('toggle',e=>saved('wt:apprOpen',e.target.open?'1':''));
  } catch(e){ if(alive())box.innerHTML=`<div class="appr"><span class="alert">${esc(e.message)}</span></div>`; }
}
async function review(alive) {
  const statuses=await Promise.all(scopeTeams().map(statusOf)); if(!alive())return;
  const list=statuses.flatMap(data=>data.people);
  const inScope=list.filter(p=>!state.person||p.id===state.person);
  const cols=myCols();
  const eligible=list.filter(p=>!p.excluded);
  const done=eligible.filter(p=>p.director).length;
  const canExport=isFull() && state.me.reviewEnabled && eligible.length>0 && done===eligible.length;
  const who=(e)=>e?` · ${esc(String(e).split('@')[0])}`:'';
  const rows=inScope.map(p=>`<div class="review-row"><div>${personButton(p)}</div><span class="team-label muted">${esc(p.team)}</span><div>${p.missing?'<span class="tag red">월 근무표 확인 필요</span>':lineSteps(Object.fromEntries(COLS.map(([c])=>[c,na(p.team,c)?{na:true}:{n:1,k:p[c]?1:0,all:!!p[c],by:p[c]?p[c+'By']:'',at:p[c]?p[c+'At']:'',can:cols.includes(c)&&!(c==='hr'&&!p.director)}])),`data-approval="${esc(p.id)}"`,p.name,true)}</div></div>`).join('');
  put((isFull()?panel('월 마감 · PDF',`${state.me.reviewEnabled?'':'<p class="alert">본부장 · 인사팀 계정 활성화 대기 중</p>'}<p>PDF 대상 중 본부장 결재 <strong>${done} / ${eligible.length}명</strong></p><p class="archive-note">각 구성원의 선택 월 구글시트 탭을 PDF로 저장합니다.</p><div class="actions archive-note"><button class="btn primary" data-action="export" ${canExport?'':'disabled'}>PDF ZIP 다운로드</button></div><p id="archive-status" class="muted" role="status"></p>`):'')+panel('구성원 결재',rows?`<div class="review-list">${rows}</div>`:empty('결재할 구성원이 없습니다.')));
}
function dialog(title,body,submitLabel,submit) {
  modal.innerHTML=`<form id="dialog-form"><div class="dialog-head"><h2>${title}</h2><button type="button" class="btn" data-action="close">닫기</button></div>${body}<p class="form-error" role="alert" hidden></p>${submit?`<div class="form-actions"><button class="btn primary" type="submit">${submitLabel}</button></div>`:''}</form>`;
  if(!modal.open)modal.showModal();
  if(submit)$('#dialog-form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;const er=modal.querySelector('.form-error');er.hidden=true;try{await submit(new FormData(e.currentTarget));}catch(ex){er.textContent=ex.message;er.hidden=false;}finally{b.disabled=false;}};
}
const ALL_TEAMS_DEFAULT=['1팀','2팀','3팀','4팀','5팀','6팀','비주얼기획','IP팀'];
const allTeams=()=>state.me?.allTeams?.length?state.me.allTeams:(state.me?.teams?.length?state.me.teams:ALL_TEAMS_DEFAULT);
let rosterYm='';
const rosterOpen=new Set();
function rosterDialog() {
  rosterYm=rosterYm||state.ym;
  const mine=role()==='leader'?[state.me.team]:allTeams();
  if(!rosterOpen.size)rosterOpen.add(role()==='leader'?state.me.team:(state.team!=='전체'?state.team:mine[0]));
  const opts=(cur)=>allTeams().map(t=>`<option value="${esc(t)}"${t===cur?' selected':''}>${esc(t)}</option>`).join('');
  const sec=mine.map(t=>{const L=leaderFirst(files().filter(f=>f.team===t));return `<details class="rs" data-rs="${esc(t)}" ${rosterOpen.has(t)?'open':''}><summary><b>${esc(t)}</b><small>${L.length}명</small><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg></summary>${L.map(f=>`<div class="rs-row"><span class="nm">${esc(f.name)}${isLeader(f)?'<small class="lead">팀장</small>':''}${sheetLink(f.id)}</span><label class="rs-move" data-tip="팀 이동">${svg('move')}<select class="rs-team" data-roster-move="${esc(f.id)}" aria-label="${esc(f.name)} 팀 이동">${opts(f.team)}</select></label><button type="button" class="pb" data-roster-out="${esc(f.id)}" data-tip="반영 월부터 목록에서 빠짐 · 이전 달 기록 유지">${svg('out')}퇴사</button><button type="button" class="pb danger" data-roster-del="${esc(f.id)}" data-tip="모든 달에서 빠짐 · 시트 파일은 보관">${svg('trash')}삭제</button></div>`).join('')}<div class="rs-add" data-roster-add="${esc(t)}"><input name="name" maxlength="40" placeholder="새 구성원 이름"><input name="email" type="email" placeholder="지메일 주소 (시트 편집 권한)"><button class="btn sm primary" type="button" data-roster-addbtn>추가</button></div></details>`;}).join('');
  const teamMgr=isFull()?`<details class="rs tm" ${rosterOpen.has('__team')?'open':''} data-rs="__team"><summary><b>팀 관리</b><small>추가 · 이름 변경 · 삭제</small><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg></summary>${allTeams().map(t=>{const n=files().filter(f=>f.team===t).length;return `<div class="tm-row"><input value="${esc(t)}" data-team-old="${esc(t)}" aria-label="${esc(t)} 이름"><button type="button" class="pb" data-team-rename="${esc(t)}" data-tip="입력한 이름으로 바꾸기">${svg('move')}이름 변경</button><button type="button" class="pb danger" data-team-del="${esc(t)}" ${n?'disabled':''} data-tip="${n?'구성원이 있으면 삭제할 수 없어요':'팀 삭제'}">${svg('trash')}삭제</button></div>`;}).join('')}<div class="rs-add one"><input id="team-new" maxlength="20" placeholder="새 팀 이름"><button class="btn sm primary" type="button" data-team-add>팀 추가</button></div></details>`:'';
  dialog('구성원 관리',`<div class="rs-top"><span>반영 월</span><input type="month" id="roster-ym" value="${rosterYm}"></div>${sec}${teamMgr}`);
  $('#roster-ym').onchange=e=>{rosterYm=e.target.value;};
  modal.querySelectorAll('details.rs').forEach(d=>d.addEventListener('toggle',()=>{d.open?rosterOpen.add(d.dataset.rs):rosterOpen.delete(d.dataset.rs);}));
}
async function rosterRun(arg,msg) {
  await ops('roster',{ym:rosterYm||state.ym,...arg});
  state.cache.clear();
  state.me=await call('appWtLogin',state.ym);
  notify(msg); render(); rosterDialog();
}
document.addEventListener('change',async e=>{
  const sel=e.target.closest?.('[data-roster-move]'); if(!sel)return;
  const f=files().find(x=>x.id===sel.dataset.rosterMove); if(!f||sel.value===f.team)return;
  sel.disabled=true;
  try{await rosterRun({id:f.id,team:sel.value},`${f.name}님을 ${sel.value}(으)로 옮겼습니다 (${(rosterYm||state.ym).slice(2).replace('-','.')}부터).`);}
  catch(err){notify(err.message);sel.value=f.team;sel.disabled=false;}
});
async function rosterAdd(box){
  const name=box.querySelector('[name=name]').value.trim(), email=box.querySelector('[name=email]').value.trim(), url='', btn=box.querySelector('button');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){notify('지메일 주소를 확인해 주세요.');return;}
  if(!name){notify('이름을 적어 주세요.');return;}
  btn.disabled=true;
  try{await rosterRun({name,email,team:box.dataset.rosterAdd,url},`${name}님을 ${box.dataset.rosterAdd}에 추가했습니다${email?' · '+email+' 편집 권한':''}.`);}
  catch(err){notify(err.message);btn.disabled=false;}
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-roster-addbtn]');if(b)rosterAdd(b.closest('[data-roster-add]'));});
async function teamOp(arg,msg,btn){
  if(btn)btn.disabled=true;
  try{ await ops('team',{ym:state.ym,...arg}); state.cache.clear(); state.me=await call('appWtLogin',state.ym); if(arg.act==='rename'&&state.team===arg.name)state.team=arg.to; notify(msg); render(); rosterOpen.add('__team'); rosterDialog(); }
  catch(err){ notify(err.message); if(btn)btn.disabled=false; }
}
document.addEventListener('click',e=>{
  const add=e.target.closest?.('[data-team-add]'), ren=e.target.closest?.('[data-team-rename]'), del=e.target.closest?.('[data-team-del]');
  if(add){const to=$('#team-new').value.trim(); if(!to){notify('팀 이름을 적어 주세요.');return;} teamOp({act:'add',to},`${to}을(를) 추가했습니다.`,add);}
  if(ren){const name=ren.dataset.teamRename, to=ren.parentElement.querySelector('input').value.trim(); if(!to||to===name){notify('바꿀 이름을 입력칸에 적어 주세요.');return;} teamOp({act:'rename',name,to},`${name} → ${to} 이름을 바꿨습니다.`,ren);}
  if(del){const name=del.dataset.teamDel; if(!del.dataset.sure){del.dataset.sure='1';del.classList.add('confirm');notify(`한 번 더 누르면 ${name}이(가) 삭제됩니다.`);setTimeout(()=>{if(del.isConnected){delete del.dataset.sure;del.classList.remove('confirm');}},4000);return;} teamOp({act:'delete',name},`${name}을(를) 삭제했습니다.`,del);}
});
document.addEventListener('keydown',e=>{const box=e.target.closest?.('[data-roster-add]');if(box&&e.key==='Enter'){e.preventDefault();rosterAdd(box);}});
document.addEventListener('click',async e=>{
  const out=e.target.closest?.('[data-roster-out]'), del=e.target.closest?.('[data-roster-del]'); const b=out||del; if(!b)return;
  const f=files().find(x=>x.id===(b.dataset.rosterOut||b.dataset.rosterDel)); if(!f)return;
  if(!b.dataset.sure){b.dataset.sure='1';b.classList.add('confirm');notify(`한 번 더 누르면 ${f.name}님 ${out?'퇴사':'삭제'} 처리됩니다.`);setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.classList.remove('confirm');}},4000);return;}
  b.disabled=true;
  try{ if(out) await rosterRun({id:f.id,team:f.team,remove:'1'},`${f.name}님 퇴사 처리 (${(rosterYm||state.ym).slice(2).replace('-','.')}부터 목록 제외).`);
       else await rosterRun({id:f.id,team:f.team,del:'1'},`${f.name}님을 목록에서 삭제했습니다.`); }
  catch(err){notify(err.message);b.disabled=false;}
});
function normalizeTime(input) {
  const raw=String(input||'').trim(); if(!raw)return '';
  const str=/^\d{1,2}:\d{2}$/.test(raw)?raw:/^\d{1,2}$/.test(raw)?raw+':00':/^\d{3,4}$/.test(raw)?raw.slice(0,-2)+':'+raw.slice(-2):'';
  const [h,m]=str.split(':').map(Number); if(!str||h>30||m>59)throw new Error('시각을 09:00 형식으로 입력해 주세요.');
  return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
}
async function editDay(id,date,source) {
  const d=await getMonth(id,source);
  const w=(d.weeks||[]).find(y=>y.days.some(x=>x.d===date));
  if(!w)throw new Error('해당 날짜의 근무 기록을 찾지 못했습니다.');
  const k=w.days.findIndex(x=>x.d===date),x=w.days[k];
  const existingReasons=reasonItems(x);
  const readOnly=!!state.me.review;
  const reasonField=`<label class="wide"><span>야근 사유 메모</span><textarea name="reason" rows="3" maxlength="500">${esc(x.note??(x.rc?'':(x.rs||'')))}</textarea></label>`;
  const reasonPreview=existingReasons.map(r=>`<p class="dialog-sub"><b>${esc(r.type)}</b> ${esc(r.text)}</p>`).join('');
  const nums=[['i','출근',time(x.i)],['o','퇴근',time(x.o)],['dn','저녁 차감(분)',+x.dn||0]];
  dialog(dateLabel(date),`<p class="dialog-sub">${esc(d.name)} · ${esc(d.team)}${x.w?' · 실 근무 '+duration(x.w):''}</p>${reasonPreview}<div class="form-grid">${nums.map(([name,label,v])=>`<label><span>${label}</span><input name="${name}" ${name==='dn'?'type="number" min="0" max="600"':'inputmode="numeric" maxlength="5"'} value="${esc(v)}" ${readOnly?'readonly':''}></label>`).join('')}${readOnly?'':reasonField}</div>`, '시트에 저장',readOnly?null:async form=>{
    const i=normalizeTime(form.get('i')); let o=normalizeTime(form.get('o'));
    if(i&&o&&o<i&&+o.slice(0,2)<7)o=(24 + +o.slice(0,2))+o.slice(2);
    if((!!i!==!!o)||(i&&(+i.slice(0,2)>23||o<=i)))throw new Error('출근과 퇴근을 함께 입력하고 시각 순서를 확인해 주세요.');
    await call('appWtSet',{id,ym:d.ym,row:w.row,k,i,o,dn:+form.get('dn')||0,rs:String(form.get('reason')||'').trim(),noteOnly:true});
    modal.close();state.cache.clear();render();notify('근무표에 저장했습니다.');
  });
}
async function reloadRoster() {
  const ym=state.ym, rev=++state.revision;
  state.cache.clear();shell();put(loading());
  try {
    const me=await call('appWtLogin',ym); if(rev!==state.revision||!state.me)return;
    state.me=me;
    if(me.admin&&!teams().includes(state.team))state.team='전체';
    if(!selected())state.person='';
    render();
  } catch(e) {if(rev===state.revision)put(`<p class="alert">${esc(e.message)}</p>${btn('refresh','다시 불러오기')}`);}
}
function setMonth(ym) {
  if(!isMonth(ym)||ym===state.ym)return;
  state.ym=ym;state.date=ym===now.slice(0,7)?now:ym+'-01';state.filter='';reloadRoster();
}
function downloadZip(data) {
  const bytes=Uint8Array.from(atob(data.base64),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));
  const link=document.createElement('a');link.href=url;link.download=data.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function action(name,button) {
  if(name==='logout')return signOut();
  if(name==='dash'){state.view='dash';state.person='';state.filter='';state.team=role()==='leader'?state.me.team:'전체';document.querySelector('.tree-open')&&setTreeOpen(false);return render();}
  if(name==='refresh')return reloadRoster();
  if(name==='back'||name==='next')return setMonth(monthMove(state.ym,name==='back'?-1:1));
  if(name==='today')return setMonth(now.slice(0,7));
  if(name==='close')return modal.close();
  if(name==='roster')return rosterDialog();
  if(name==='zipall') {
    if(button.disabled)return; button.disabled=true; button.classList.add('busy');
    notify('근무표 PDF를 만들고 있어요. 인원이 많으면 30초~1분 걸려요.');
    try {
      const data=await ops('export',{ym:state.ym,team:role()==='leader'?state.me.team:state.team});
      downloadZip(data);
      notify(`PDF ${data.count}개를 받았어요`+(data.pending&&data.pending.length?` · 본부장 결재 전 ${data.pending.length}명 포함 (${data.pending.join(', ')})`:''));
    } catch(e){ notify(e.message); }
    finally{ button.disabled=false; button.classList.remove('busy'); }
    return;
  }
  if(name==='export') {
    button.disabled=true; const status=$('#archive-status'); status.textContent='개인별 PDF를 만들고 압축하는 중…';
    try {const data=await ops('export',{ym:state.ym});downloadZip(data);status.textContent=`PDF ${data.count}개를 ZIP에 저장했습니다.`;}
    catch(e){status.textContent=e.message;status.classList.add('alert');}
    finally{button.disabled=false;}
  }
}
document.addEventListener('click',e=>{
  const rc=e.target.closest('article.rc'); if(rc&&!e.target.closest('a,button')){const id=rc.dataset.id||state.person;editDay(id,rc.dataset.edit,rc.dataset.source).catch(err=>notify(err.message));return;}
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const run=async()=>{
    if(b.dataset.treeTeam!==undefined){state.team=b.dataset.treeTeam;state.person=b.dataset.treePerson;state.filter='';state.view=state.person?'calendar':(state.view==='dash'?'weeks':state.view);return render();}
    if(b.dataset.team!==undefined){state.team=b.dataset.team;state.person='';state.filter='';return render();}
    if(b.dataset.scopePerson!==undefined){state.person=b.dataset.scopePerson;state.filter='';return render();}
    if(b.hasAttribute('data-chart-filter')){state.filter=b.dataset.chartFilter;return render();}
    if(b.dataset.chartPerson){state.person=b.dataset.chartPerson;state.view='calendar';return render();}
    if(b.dataset.dashTeam){state.team=b.dataset.dashTeam;state.person='';state.view='weeks';return render();}
    if(b.dataset.action)return action(b.dataset.action,b);
    if(b.dataset.view){state.view=b.dataset.view;return render();}
    if(b.dataset.person){const p=files().find(x=>x.id===b.dataset.person);if(!p)return;state.person=p.id;state.team=['전체',p.team].includes(state.team)?state.team:p.team;state.view='calendar';return render();}
    if(b.dataset.tier!==undefined){state.filter=b.dataset.tier;return render();}
    if(b.dataset.date){state.date=b.dataset.date;return render();}
    if(b.dataset.edit)return editDay(b.dataset.id||state.person,b.dataset.edit,b.dataset.source);
    if(b.dataset.approveAll){
      const value=b.dataset.value==='1', col=b.dataset.col, label=COLS.find(x=>x[0]===col)[1];
      b.disabled=true; let n=0; const skip=[];
      try{ for(const t of teams()){ notify(`${t} ${label} ${value?'결재':'취소'} 중…`); const r=await ops('approveTeam',{ym:state.ym,team:t,col,value}); n+=r.done.length; skip.push(...r.skip); }
        notify(`전체 ${label} ${value?'결재':'취소'} ${n}명${skip.length?' · 제외 '+skip.join(', '):''}`); }
      catch(e){notify(e.message);}
      [...state.cache.keys()].filter(k=>k.startsWith('status:')).forEach(k=>state.cache.delete(k));
      render(); return;
    }
    if(b.dataset.approval||b.dataset.approveTeam){
      const value=b.dataset.value==='1', col=b.dataset.col, ym=state.ym, label=COLS.find(x=>x[0]===col)[1];
      b.disabled=true;
      try{
        if(b.dataset.approveTeam){const r=await ops('approveTeam',{ym,team:b.dataset.approveTeam,col,value});notify(`${b.dataset.approveTeam} ${label} ${value?'결재':'취소'} ${r.done.length}명${r.skip.length?' · 제외 '+r.skip.join(', '):''}`);}
        else {await ops('approve',{id:b.dataset.approval,ym,col,value});notify(`${label} ${value?'결재했습니다.':'결재를 취소했습니다.'}`);}
        [...state.cache.keys()].filter(k=>k.startsWith('status:')).forEach(k=>state.cache.delete(k));
        render();
      }catch(e){notify(e.message);b.disabled=false;}
      return;
    }
  };
  run().catch(e=>notify(e.message));
});
app.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='month')setMonth(el.value);
  if(el.id==='team'){state.team=el.value;state.person='';state.filter='';render();}
  if(el.id==='person'){state.person=el.value;state.filter='';render();}
});
saved('wt:pin','');
const credential=reviewToken();
if(credential)login(credential);else loginScreen();
