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
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14.5c1.8.8 3 2.6 3 5"/>'
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const iconBtn = (action,k,label) => `<button type="button" class="ib" data-action="${action}" aria-label="${label}" title="${label}">${svg(k)}</button>`;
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
  app.innerHTML=`<main class="panel login-card"><h1>${reviewPage?'근무표 결재':'디자인본부 근무표'}</h1><p>${reviewPage?'본부장 · 인사팀 Google 계정으로 로그인해 주세요.':'관리자 · 결재 계정은 Google로, 팀원은 팀 비밀번호로 접속합니다.'}</p><div id="google-signin"></div>${reviewPage?'':'<div class="login-or"><span>또는 팀 비밀번호</span></div><form id="login"><label><span class="sr-only">근무표 비밀번호</span><input required type="password" autocomplete="current-password" id="pin" placeholder="근무표 비밀번호"></label><button class="btn primary" type="submit">접속</button></form>'}<p id="login-msg" class="alert" role="alert">${esc(message)}</p></main>`;
  $('#login')?.addEventListener('submit',async e=>{e.preventDefault(); e.submitter.disabled=true; await login($('#pin').value.trim(),'pin');});
  const signin=()=>{
    if (!window.google?.accounts?.id || !$('#google-signin')) return;
    google.accounts.id.initialize({client_id:'796915285398-n9gvmtacfb6schg9je2bknmlkgt4jkao.apps.googleusercontent.com',callback:async ({credential})=>{
      try { const r=await rpc('appWtReviewLogin',credential); await login(r.token); }
      catch (e) { $('#login-msg').textContent=e.message; }
    }});
    google.accounts.id.renderButton($('#google-signin'),{theme:'outline',size:'large',text:'signin_with',locale:'ko'});
  };
  if (window.google?.accounts?.id) signin();
  else {
    const script=document.createElement('script'); script.src='https://accounts.google.com/gsi/client'; script.async=true; script.onload=signin;
    script.onerror=()=>{$('#login-msg').textContent='Google 로그인 화면을 불러오지 못했습니다.';}; document.head.append(script);
  }
}
async function login(pin,kind='google') {
  try {
    const me=await rpc('appWtLogin',pin,state.ym);
    state.credential=pin; state.me=me; state.team=me.admin?'전체':me.team; state.view=me.review?'review':'weeks';
    if (kind==='pin') saved('wt:pin',pin); else reviewToken(pin);
    render();
  } catch (e) { if (kind==='pin') saved('wt:pin',''); else reviewToken(''); loginScreen(e.message); }
}
function signOut() {
  state.revision++; state.me=null; state.credential=''; state.cache.clear();
  reviewToken(''); saved('wt:pin','');
  loginScreen();
}
const files=()=>state.me?.files || [];
const people=()=>files().filter(p=>state.team==='전체'||p.team===state.team).slice().sort((a,b)=>collator.compare(a.team,b.team)||collator.compare(a.name,b.name));
const selected=()=>files().find(x=>x.id===state.person);
const teams=()=>[...new Set(files().map(p=>p.team))];
const option=(value,label,chosen)=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`;
const views=[['weeks','주간 현황'],['calendar','캘린더'],['reasons','야근 사유'],['review','결재']];
const btn=(name,label,cls='')=>`<button type="button" class="btn ${cls}" data-action="${name}">${label}</button>`;
function shell() {
  const p=selected();
  const extra=state.me.admin?views:views.slice(0,3);
  const scope=p?esc(p.name):state.team==='전체'?'디자인본부 전체':esc(state.team);
  const role=state.me.review==='hr'?'인사팀 결재':state.me.review==='director'?'본부장 결재':'';
  const sheet=p?.url && /^https:\/\/docs\.google\.com\//.test(p.url)?`<a class="ib" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="원본 시트" title="원본 시트">${svg('sheet')}</a>`:'';
  app.innerHTML=`<div class="tree-layout">${memberTree(state.me.admin?files():people(),state.team,state.person,state.me.admin,state.me.admin&&!state.me.review,esc)}<main class="frame">
  <header class="top"><button type="button" class="ib tree-launch" aria-controls="schedule-navigation" aria-expanded="false" aria-label="메뉴">${svg('menu')}</button><div class="scope"><h1>${scope}</h1>${p?`<small>${esc(p.team)}</small>`:''}${role?`<small class="role">${role}</small>`:''}</div><div class="top-actions">${sheet}${iconBtn('refresh','refresh','새로고침')}${iconBtn('logout','logout','로그아웃')}</div></header>
  <div class="bar"><div class="month-nav"><button type="button" class="ib sm" data-action="back" aria-label="이전 달">${svg('prev')}</button><label class="ym"><span>${ymShort(state.ym)}</span><input type="month" id="month" aria-label="조회 월" value="${state.ym}" min="2000-01" max="2099-12"></label><button type="button" class="ib sm" data-action="next" aria-label="다음 달">${svg('next')}</button>${state.ym!==now.slice(0,7)?'<button type="button" class="chip" data-action="today">오늘</button>':''}</div></div>
  <nav class="tabs" aria-label="보기 방식">${extra.map(([key,label])=>`<button data-view="${key}" aria-pressed="${state.view===key}">${label}</button>`).join('')}</nav><div id="content" aria-live="polite"></div></main></div>`;
  const mi=$('#month'); mi?.parentElement.addEventListener('click',e=>{if(e.target!==mi){try{mi.showPicker();}catch(_){mi.focus();}}});
}
function panel(title,body,extra='') { return `<section class="panel"><div class="section-head"><h2>${title}</h2>${extra}</div>${body}</section>`; }
const loading=(s='불러오는 중…')=>`<p class="loading">${s}</p>`;
const empty=(s)=>`<p class="empty">${esc(s)}</p>`;
const put=(body)=>{$('#content').innerHTML=body;};
function render() {
  if (!state.me) return;
  const rev=++state.revision;
  shell(); put(loading());
  const alive=()=>rev===state.revision && !!state.me;
  Promise.resolve().then(()=>({weeks,calendar,reasons,review})[state.view](alive)).catch(e=>{if(alive())put(`<p class="alert" role="alert">${esc(e.message)}</p>${btn('refresh','다시 불러오기')}`);});
}
function weekStart(w) {
  const d=w.d || w.days?.find(x=>x.d)?.d;
  return d ? moveDate(d,-((weekday(d)+6)%7)) : '';
}
function weeklyMeter(total) {
  const scale=Math.max(80,Math.ceil(minutes(total)/600)*10);
  return `${workloadBar(minutes(total),scale,[52,62])}<div class="week-scale-labels"><span style="left:${5200/scale}%">52시간</span><span style="left:${6200/scale}%">62시간</span></div>`;
}
const personButton=(p)=>`<button class="person-link" data-person="${esc(p.id)}">${esc(p.name)}</button>`;
function marks(appr=[]) { return `<span class="marks" aria-label="부서장 ${appr[0]?'완료':'대기'}, 본부장 ${appr[1]?'완료':'대기'}, 인사팀 ${appr[2]?'완료':'대기'}">${['부서','본부','인사'].map((n,i)=>`<span class="${appr[i]?'on':''}">${n}</span>`).join('')}</span>`; }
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
  const ts=await getTeams(state.team==='전체'?teams():[state.team],state.ym); if(!alive())return;
  const records=ts.flatMap(t=>(t.people||[]).map(p=>({...p,team:t.team})));
  const draw=()=>put(scheduleCharts(records,state.ym,state.filter,esc,minutes));
  draw();
  await mapLimit(records.filter(p=>!p.err && p.weeks?.length && !p.weeks.some(w=>w.days?.length)),4,async p=>{
    if(!alive())return;
    const detail=await getMonth(p.id,state.ym);
    if(detail.ym===state.ym && detail.weeks?.length)p.weeks=detail.weeks;
  });
  if(alive())draw();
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
    put(panel('출근 · 퇴근 · 실 근무',grid,`<small class="muted key">${svg('meal')}저녁 ${svg('note')}야근 사유 · 10시간 넘으면 빨강</small>`)+renderReasonList([...d.values()].filter(({x})=>reasonItems(x).length).map(({x,s})=>({x,s,p:selected()})),true));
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
  return panel('날짜별 야근 사유',list.length?`<ul class="reason-list">${list.map(({x,s,p})=>`<li class="reason"><time datetime="${x.d}">${dateHtml(x.d)}</time><div>${personal?`<strong>${esc(time(x.o)||'—')}</strong>`:`${personButton(p)} <small class="muted">${esc(p.team)}</small>`}</div><aside>${reasonItems(x).map(v=>`<p class="reason-text"><span class="tag ${v.type==='댓글'?'amber':''}">${esc(v.type)}</span>${esc(v.text)}</p>`).join('')}<button class="person-link" data-edit="${x.d}" data-id="${esc(p.id)}" data-source="${esc(s.ym)}">날짜 기록</button></aside></li>`).join('')}</ul>`:empty('등록된 메모 또는 댓글이 없습니다.'),`<small class="muted">${list.length}일 기록</small>`);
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
async function review(alive) {
  const ym=state.ym;
  const requests=teams().map(team=>cache(`status:${team}:${ym}`,()=>ops('status',{ym,team})));
  const statuses=await Promise.all(requests); if(!alive())return;
  const list=statuses.flatMap(data=>data.people);
  const inScope=list.filter(p=>(state.team==='전체'||p.team===state.team)&&(!state.person||p.id===state.person));
  const who=state.me.review;
  const eligible=list.filter(p=>!p.excluded);
  const done=eligible.filter(p=>p.director).length;
  const canExport=state.me.reviewEnabled && eligible.length>0 && done===eligible.length && who!=='hr';
  const rows=inScope.map(p=>{
    const action=!p.missing && (!who || who==='director' || (who==='hr'&&p.director)) ? `<button class="btn ${p[who||'department']?'':'primary'}" data-approval="${esc(p.id)}" data-value="${p[who||'department']?'0':'1'}">${p[who||'department']?'결재 취소':who?'결재':'부서장 결재'}</button>`:'';
    return `<div class="review-row"><div>${personButton(p)}${p.excluded?'<small class="muted">PDF 제외</small>':''}</div><span class="team-label muted">${esc(p.team)}</span><div>${p.missing?'<span class="tag red">월 근무표 확인 필요</span>':`<span class="tag ${p.department?'':'missing'}">부서장 ${p.department?'완료':'대기'}</span> <span class="tag ${p.director?'':'missing'}">본부장 ${p.director?'완료'+(p.directorBy?' · '+esc(p.directorBy.split('@')[0]):''):'대기'}</span> <span class="tag ${p.hr?'':'missing'}">인사팀 ${p.hr?'완료':'대기'}</span>`}</div><div>${action}</div></div>`;
  }).join('');
  put(panel('월 마감 · PDF',`${state.me.reviewEnabled?'':'<p class="alert">본부장 · 인사팀 계정 활성화 대기 중</p>'}<p>PDF 대상 중 본부장 결재 <strong>${done} / ${eligible.length}명</strong></p><p class="archive-note">윤정윤 · 박현아는 ZIP에서 제외됩니다. 각 구성원의 선택 월 구글시트 탭을 PDF로 저장합니다.</p><div class="actions archive-note">${who!=='hr'?`<button class="btn primary" data-action="export" ${canExport?'':'disabled'}>PDF ZIP 다운로드</button>`:''}</div><p id="archive-status" class="muted" role="status"></p>`)+panel('구성원 결재',rows?`<div class="review-list">${rows}</div>`:empty('결재할 구성원이 없습니다.')));
}
function dialog(title,body,submitLabel,submit) {
  modal.innerHTML=`<form id="dialog-form"><div class="dialog-head"><h2>${title}</h2><button type="button" class="btn" data-action="close">닫기</button></div>${body}<p class="form-error" role="alert" hidden></p>${submit?`<div class="form-actions"><button class="btn primary" type="submit">${submitLabel}</button></div>`:''}</form>`;
  if(!modal.open)modal.showModal();
  if(submit)$('#dialog-form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;const er=modal.querySelector('.form-error');er.hidden=true;try{await submit(new FormData(e.currentTarget));}catch(ex){er.textContent=ex.message;er.hidden=false;}finally{b.disabled=false;}};
}
function rosterDialog() {
  const rows=files().map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.team)}</td><td><div class="roster-actions"><button type="button" class="btn" data-roster="${esc(p.id)}" data-mode="move">팀 이동</button><button type="button" class="btn" data-roster="${esc(p.id)}" data-mode="remove">제외</button><button type="button" class="btn danger" data-roster="${esc(p.id)}" data-mode="delete">삭제</button></div></td></tr>`).join('');
  dialog('구성원 관리',`<p class="dialog-sub">${monthLabel(state.ym)} 기준 · 팀 이동과 제외는 반영 월부터 적용되고, 삭제는 모든 달 목록에서 빠집니다. 원본 근무표 시트는 드라이브에 그대로 남습니다.</p><div class="actions">${btn('add-person','+ 구성원 추가','primary')}</div><div class="safe-scroll"><table class="person-table roster-table"><thead><tr><th>이름</th><th>팀</th><th>관리</th></tr></thead><tbody>${rows||'<tr><td colspan="3" class="muted">등록된 구성원이 없습니다.</td></tr>'}</tbody></table></div>`);
}
async function saveRoster(arg,msg) { await ops('roster',{ym:state.ym,...arg});modal.close();await reloadRoster();notify(msg); }
function rosterForm(id,mode='move') {
  const existing=files().find(x=>x.id===id);
  const rosterTeams=state.me.teams?.length?state.me.teams:teams();
  if(existing&&mode==='delete') return dialog('구성원 삭제',`<p class="dialog-sub"><b>${esc(existing.team)} · ${esc(existing.name)}</b>님을 근무표 목록에서 완전히 삭제합니다.</p><p class="dialog-sub">모든 달의 조회·결재·PDF 대상에서 빠집니다. 원본 구글 시트 파일은 지우지 않습니다. 퇴사 처리는 '제외'를 쓰면 이전 달 기록이 남습니다.</p>`,'삭제',async()=>saveRoster({id,del:'1',team:existing.team},`${existing.name}님을 삭제했습니다.`));
  if(existing&&mode==='remove') return dialog('구성원 제외',`<p class="dialog-sub"><b>${esc(existing.team)} · ${esc(existing.name)}</b> · 반영 월부터 목록·결재 대상에서 빠지고 이전 달 기록은 그대로 보입니다.</p><div class="form-grid"><label><span>반영 월</span><input type="month" name="ym" value="${state.ym}" required></label></div>`,'제외',async form=>saveRoster({id,team:existing.team,remove:'1',ym:form.get('ym')},`${existing.name}님을 제외했습니다.`));
  const options=rosterTeams.map(t=>option(t,t,existing?.team||(state.team==='전체'?rosterTeams[0]:state.team))).join('');
  dialog(existing?'팀 이동':'구성원 추가',`<p class="dialog-sub">${existing?esc(existing.name)+' · 현재 '+esc(existing.team):'이름과 팀을 입력하면 양식에서 새 근무표를 만듭니다. 이미 쓰던 근무표가 있으면 링크를 넣어 주세요.'}</p><div class="form-grid">${existing?'':`<label><span>이름</span><input name="name" maxlength="40" required></label>`}<label><span>${existing?'옮길 팀':'팀'}</span><select name="team" required>${options}</select></label><label><span>반영 월</span><input type="month" name="ym" value="${state.ym}" required></label>${existing?'':'<label class="wide"><span>기존 Google Sheets 링크 (선택)</span><input type="url" name="url" placeholder="https://docs.google.com/spreadsheets/d/…"></label>'}</div>`,existing?'이동':'추가',async form=>{
    const arg=Object.fromEntries(form.entries()); if(existing){arg.id=id; if(arg.team===existing.team)throw new Error('지금과 다른 팀을 골라 주세요.');}
    await saveRoster(arg,existing?`${existing.name}님을 ${arg.team}(으)로 옮겼습니다.`:`${arg.name}님을 추가했습니다.`);
  });
}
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
  if(name==='refresh')return reloadRoster();
  if(name==='back'||name==='next')return setMonth(monthMove(state.ym,name==='back'?-1:1));
  if(name==='today')return setMonth(now.slice(0,7));
  if(name==='close')return modal.close();
  if(name==='roster')return rosterDialog();
  if(name==='add-person')return rosterForm('');
  if(name==='export') {
    button.disabled=true; const status=$('#archive-status'); status.textContent='개인별 PDF를 만들고 압축하는 중…';
    try {const data=await ops('export',{ym:state.ym});downloadZip(data);status.textContent=`PDF ${data.count}개를 ZIP에 저장했습니다.`;}
    catch(e){status.textContent=e.message;status.classList.add('alert');}
    finally{button.disabled=false;}
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const run=async()=>{
    if(b.dataset.treeTeam!==undefined){state.team=b.dataset.treeTeam;state.person=b.dataset.treePerson;state.filter='';state.view=state.person?'calendar':'weeks';return render();}
    if(b.dataset.team!==undefined){state.team=b.dataset.team;state.person='';state.filter='';return render();}
    if(b.dataset.scopePerson!==undefined){state.person=b.dataset.scopePerson;state.filter='';return render();}
    if(b.hasAttribute('data-chart-filter')){state.filter=b.dataset.chartFilter;return render();}
    if(b.dataset.chartPerson){state.person=b.dataset.chartPerson;state.view='calendar';return render();}
    if(b.dataset.action)return action(b.dataset.action,b);
    if(b.dataset.view){state.view=b.dataset.view;return render();}
    if(b.dataset.person){const p=files().find(x=>x.id===b.dataset.person);if(!p)return;state.person=p.id;state.team=['전체',p.team].includes(state.team)?state.team:p.team;state.view='calendar';return render();}
    if(b.dataset.tier!==undefined){state.filter=b.dataset.tier;return render();}
    if(b.dataset.date){state.date=b.dataset.date;return render();}
    if(b.dataset.edit)return editDay(b.dataset.id||state.person,b.dataset.edit,b.dataset.source);
    if(b.dataset.roster)return rosterForm(b.dataset.roster,b.dataset.mode);
    if(b.dataset.approval) {
      b.disabled=true;
      const id=b.dataset.approval, ym=state.ym, value=b.dataset.value==='1', role=state.me.review, p=files().find(f=>f.id===id);
      try {
        if(role) await ops('approve',{id,ym,value}); else await call('appWtAppr',{id,ym,w:0,v:value});
        if(p) {
          const data=await state.cache.get(`status:${p.team}:${ym}`);
          const row=data?.people.find(f=>f.id===id);
          if(row) { row[role||'department']=value; if(role==='director'&&!value)row.hr=false; }
          state.cache.delete(`t:${p.team}:${ym}`);
          state.cache.delete(`p:${id}:${ym}`);
        }
        render(); notify(value?'월 근무표를 결재했습니다.':'결재를 취소했습니다.');
      } finally { b.disabled=false; }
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
const credential=reviewToken();
if(credential)login(credential);else if(!reviewPage&&saved('wt:pin'))login(saved('wt:pin'),'pin');else loginScreen();
