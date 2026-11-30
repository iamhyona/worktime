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
const dateLabel = (d) => shortDate(d) + ' (' + dayNames[weekday(d)] + ')';
const monthLabel = (ym) => `${ym.slice(0,4)}년 ${+ym.slice(5)}월`;
const time = (v) => String(v || '').replace(/^(\d):/, '0$1:');
const minutes = (v) => { const t = String(v || '').trim(); let m = t.match(/^(\d+)\s*시간\s*(?:(\d+)\s*분)?/); if (m) return +m[1]*60 + +(m[2]||0); m = t.match(/^(\d+):(\d\d)(?::\d\d)?$/); if (m) return +m[1]*60 + +m[2]; m = t.match(/^(\d+)\s*분$/); return m ? +m[1] : 0; };
const duration = (v) => { const m = typeof v === 'number' ? v : minutes(v); return m ? [Math.floor(m/60) ? Math.floor(m/60)+'시간' : '', m%60 ? m%60+'분' : ''].filter(Boolean).join(' ') : '0시간'; };
const tier = (v) => minutes(v)>3720 ? 'red' : minutes(v)>3120 ? 'amber' : '';
const isMonth = (v) => /^20\d\d-(0[1-9]|1[0-2])$/.test(v);
const collator = new Intl.Collator('ko', {numeric:true});
const app = $('#app');
const modal = $('#modal');
const state = {ym:now.slice(0,7),team:'전체',person:'',view:'weeks',filter:'',date:now,me:null,credential:'',revision:0,cache:new Map()};
const reviewMode = window.worktimeReview;
function saved(k,v) { try { if (v===undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k,v); else localStorage.removeItem(k); } catch (_) {} return ''; }
function reviewToken(v) { try { if (v===undefined) return sessionStorage.getItem('wt:review') || ''; if (v) sessionStorage.setItem('wt:review',v); else sessionStorage.removeItem('wt:review'); } catch (_) {} return ''; }
function legacyPin() { return saved('wt:pin') || (document.cookie.match(/(?:^|; )wt_pin=([^;]*)/)?.[1] ? decodeURIComponent(document.cookie.match(/(?:^|; )wt_pin=([^;]*)/)[1]) : ''); }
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
  app.innerHTML=`<main class="panel login-card"><h1>${new URLSearchParams(location.search).get('review')==='1'?'근무표 결재':'디자인본부 근무표'}</h1><p>${reviewMode?'지정된 Google 계정으로 로그인해 주세요.':'근무표 비밀번호를 입력해 주세요.'}</p>${reviewMode?'<div id="google-signin"></div><a class="alt" href="?login=pin">근무표 비밀번호로 접속</a>':'<form id="login"><label><span class="sr-only">근무표 비밀번호</span><input required type="password" autocomplete="current-password" id="pin" placeholder="근무표 비밀번호"></label><button class="btn primary" type="submit">접속</button></form><a class="alt" href="?review=1">본부장 · 인사팀 결재</a>'}<p id="login-msg" class="alert" role="alert">${esc(message)}</p></main>`;
  if (!reviewMode) {
    $('#login').onsubmit=async e=>{e.preventDefault(); e.submitter.disabled=true; await login($('#pin').value.trim());};
    return;
  }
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
async function login(pin) {
  try {
    const me=await rpc('appWtLogin',pin,state.ym);
    state.credential=pin; state.me=me; state.team=me.admin?'전체':me.team; state.view=reviewMode && new URLSearchParams(location.search).get('review')==='1'?'review':'weeks';
    if (reviewMode) reviewToken(pin); else saved('wt:pin',pin);
    render();
  } catch (e) { if (reviewMode) reviewToken(''); loginScreen(e.message); }
}
function signOut() {
  state.revision++; state.me=null; state.credential=''; state.cache.clear();
  if (reviewMode) reviewToken(''); else { saved('wt:pin',''); document.cookie='wt_pin=; path=/worktime; max-age=0; SameSite=Lax; Secure'; }
  loginScreen();
}
const files=()=>state.me?.files || [];
const people=()=>files().filter(p=>state.team==='전체'||p.team===state.team).slice().sort((a,b)=>collator.compare(a.team,b.team)||collator.compare(a.name,b.name));
const selected=()=>files().find(x=>x.id===state.person);
const teams=()=>[...new Set(files().map(p=>p.team))];
const option=(value,label,chosen)=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`;
const views=[['weeks','주간 현황'],['calendar','캘린더'],['reasons','야근 사유'],['review','결재 · PDF']];
const btn=(name,label,cls='')=>`<button type="button" class="btn ${cls}" data-action="${name}">${label}</button>`;
function shell() {
  const p=selected();
  const extra=state.me.admin?views:views.slice(0,3);
  app.innerHTML=`<header class="top"><div class="top-inner"><div class="brand"><span class="brand-mark" aria-hidden="true"></span><div><strong>디자인본부 근무표</strong><small>${state.me.review==='hr'?'인사팀 결재':state.me.review==='director'?'본부장 결재':'근무 기록'}</small></div></div><div class="top-actions">${!reviewMode?'<a href="?review=1">결재 계정 로그인</a>':''}<button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button></div></div></header>
  <main class="frame"><div class="heading"><div><h1>${monthLabel(state.ym)} 근무표</h1><p>${p?`${esc(p.team)} · ${esc(p.name)}`:state.team==='전체'?'디자인본부 전체':esc(state.team)}</p></div><div class="month-nav"><button data-action="back" aria-label="이전 달">‹</button><input type="month" id="month" aria-label="조회 월" value="${state.ym}" min="2000-01" max="2099-12"><button data-action="next" aria-label="다음 달">›</button></div></div>
  <div class="filters">${state.me.admin?`<label><span>팀</span><select id="team">${option('전체','전체 팀',state.team)}${teams().map(t=>option(t,t,state.team)).join('')}</select></label>`:''}<label><span>구성원</span><select id="person">${option('','전체 구성원',state.person)}${people().map(f=>option(f.id,state.team==='전체'?`${f.name} · ${f.team}`:f.name,state.person)).join('')}</select></label><div class="actions">${p?.url && /^https:\/\/docs\.google\.com\//.test(p.url)?`<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">원본 시트 ↗</a>`:''}${state.me.admin&&!state.me.review?btn('roster','구성원 관리'):''}</div></div>
  <nav class="tabs" aria-label="보기 방식">${extra.map(([key,label])=>`<button data-view="${key}" aria-pressed="${state.view===key}">${label}</button>`).join('')}</nav><div id="content" aria-live="polite"></div></main>`;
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
  const w=Math.min(minutes(total)/48,100);
  return `<div class="timeline ${tier(total)}" role="img" aria-label="총 ${duration(total)}. 기준선 52시간, 62시간"><span style="width:${w}%"></span><i style="left:65%"></i><i style="left:77.5%"></i></div><div class="week-scale-labels"><span style="left:65%">52시간</span><span style="left:77.5%">62시간</span></div>`;
}
const personButton=(p)=>`<button class="person-link" data-person="${esc(p.id)}">${esc(p.name)}</button>`;
function marks(appr=[]) { return `<span class="marks" aria-label="부서장 ${appr[0]?'완료':'대기'}, 본부장 ${appr[1]?'완료':'대기'}, 인사팀 ${appr[2]?'완료':'대기'}">${['부서','본부','인사'].map((n,i)=>`<span class="${appr[i]?'on':''}">${n}</span>`).join('')}</span>`; }
function teamMetrics(records) {
  const list=records.flatMap(p=>p.weeks||[]);
  const counts={red:list.filter(w=>tier(w.tot)==='red').length,amber:list.filter(w=>tier(w.tot)==='amber').length};
  return `<div class="metrics">${[['','조회 구성원',records.length,'명','선택한 범위'],['amber','52시간 초과',counts.amber,'건','62시간 이하'],['red','62시간 초과',counts.red,'건','주간 근무시간']].map(([tone,label,value,unit,note])=>`<button type="button" class="metric ${tone}" data-tier="${tone}" aria-pressed="${state.filter===tone}"><div class="label">${label}</div><div class="number">${value}<small> ${unit}</small></div><small>${note}</small></button>`).join('')}</div>`;
}
async function weeks(alive) {
  if (state.person) {
    const d=await getMonth(state.person,state.ym); if(!alive())return;
    const ws=d.ym===state.ym?d.weeks||[]:[];
    if(!ws.length) return put(empty('선택한 월의 근무표 탭이 없습니다.'));
    put(`<div class="legend"><span class="tag amber">52시간 초과 · 62시간 이하</span><span class="tag red">62시간 초과</span></div>${ws.map(w=>{
      const days=w.days.filter(x=>x.d); const range=days.length?`${shortDate(days[0].d)} – ${shortDate(days.at(-1).d)}`:'주간 합계';
      return panel(range,`${weeklyMeter(w.tot)}<div class="safe-scroll"><table class="person-table"><thead><tr><th>날짜</th><th>출근</th><th>퇴근</th><th>실 근무</th><th>저녁</th><th>야근 사유</th></tr></thead><tbody>${days.map(x=>`<tr><td><button class="person-link" data-edit="${x.d}" data-source="${d.ym}">${dateLabel(x.d)}</button></td><td class="num">${esc(time(x.i)||'—')}</td><td class="num">${esc(time(x.o)||'—')}</td><td>${x.w?duration(x.w):'—'}</td><td>${+x.dn?`${+x.dn}분`:'—'}</td><td>${reasonItems(x).length?`<button class="person-link" data-edit="${x.d}" data-source="${d.ym}">보기</button>`:'—'}</td></tr>`).join('')}</tbody></table></div>`,`<span class="tag ${tier(w.tot)}">총 ${duration(w.tot)}</span>`);
    }).join('')}`);
    return;
  }
  const ts=await getTeams(state.team==='전체'?teams():[state.team],state.ym); if(!alive())return;
  const records=ts.flatMap(t=>t.people||[]);
  const dates=[...new Set(records.flatMap(p=>(p.weeks||[]).map(weekStart)).filter(Boolean))].sort();
  const starts=dates.length?dates:[''];
  put(teamMetrics(records)+`<div class="legend"><span class="tag amber">52시간 초과 · 62시간 이하</span><span class="tag red">62시간 초과</span><span>선택한 월 시트의 주간 합계</span></div>`+ts.map(t=>{
    const rows=(t.people||[]).filter(p=>!state.filter||(p.weeks||[]).some(w=>tier(w.tot)===state.filter));
    if(!rows.length) return '';
    return panel(esc(t.team),`<div class="safe-scroll"><table class="team-table"><thead><tr><th>이름</th>${starts.map(x=>`<th>${x?shortDate(x)+'~':'주간 기록'}</th>`).join('')}<th>결재</th></tr></thead><tbody>${rows.map(p=>`<tr><th scope="row">${personButton(p)}</th>${p.err||!p.weeks?.length?`<td class="muted" colspan="${Math.max(1,starts.length)}">${p.err?'읽기 실패':'월 근무표 탭 없음'}</td>`:starts.map(date=>{const w=p.weeks.find(x=>weekStart(x)===date);return `<td class="heat ${tier(w?.tot)} ${w?.tot?'':'empty-cell'}"><span class="value num">${w?.tot?duration(w.tot):'—'}<span class="heat-meter" aria-hidden="true"><i style="--worked:${Math.max(0,Math.min(100,minutes(w?.tot || 0)/48))}%"></i></span></span></td>`;}).join('')}<td>${marks(p.appr || [])}</td></tr>`).join('')}</tbody></table></div>`,`<small class="muted">${rows.length}명</small>`);
  }).join('')+(!ts.some(t=>(t.people||[]).some(p=>!state.filter||(p.weeks||[]).some(w=>tier(w.tot)===state.filter)))?empty('해당하는 구성원이 없습니다.') : ''));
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
      return `<button class="day ${x?.i||x?.o?'':'off'} ${date===now?'today':''} ${x&&reasonItems(x).length?'has-reason':''}" ${hit?`data-edit="${date}" data-source="${esc(hit.s.ym)}"`:'disabled'} aria-label="${dateLabel(date)}${x?.w?', 실 근무 '+duration(x.w):''}"><time datetime="${date}">${+date.slice(8)}</time>${x?.i||x?.o?`<span class="io num">${esc(time(x.i)||'—')}<span class="dash">–</span><span class="out">${esc(time(x.o)||'—')}</span></span><small>${x.w?duration(x.w):'시간 미입력'}</small>`:'<small class="dash">—</small>'}</button>`;
    });
    put(panel('출근 · 퇴근 · 실 근무',grid,'<small class="muted">• 야근 사유 있음</small>')+renderReasonList([...d.values()].filter(({x})=>reasonItems(x).length).map(({x,s})=>({x,s,p:selected()})),true));
    return;
  }
  const day=state.date.startsWith(ym+'-')?state.date:ym+'-01';
  const grid=calendarGrid(ym,date=>`<button class="day ${date===day?'selected':''} ${date===now?'today':''}" data-date="${date}" aria-pressed="${date===day}"><time datetime="${date}">${+date.slice(8)}</time></button>`);
  put(panel('날짜별 출퇴근',grid,'<small class="muted">날짜를 선택해 구성원 기록을 확인하세요.</small>')+`<div id="day-detail">${loading()}</div>`);
  const roster=people();
  const src=monthMove(ym,0);
  const thursday=moveDate(day,3-((weekday(day)+6)%7)).slice(0,7);
  const output=await mapLimit(roster,5,async p=>{
    const primary=await getMonth(p.id,thursday).catch(e=>{if(thursday===src)throw e;return null;});
    const hit=primary?dayMap([primary],ym).get(day):null;
    if(hit||thursday===src)return hit;
    return dayMap([await getMonth(p.id,src)],ym).get(day);
  });
  if(!alive())return;
  $('#day-detail').innerHTML=panel(dateLabel(day),roster.length?`<div class="safe-scroll"><table class="person-table"><thead><tr><th>이름</th><th>팀</th><th>출근</th><th>퇴근</th><th>실 근무</th><th>야근 사유</th></tr></thead><tbody>${roster.map((p,i)=>{const r=output[i],hit=r.value,x=hit?.x;return `<tr><td>${personButton(p)}</td><td>${esc(p.team)}</td>${r.error?'<td colspan="4" class="alert">읽기 실패</td>':`<td class="num">${esc(time(x?.i)||'—')}</td><td class="num">${esc(time(x?.o)||'—')}</td><td>${x?.w?duration(x.w):'—'}</td><td>${x&&reasonItems(x).length?`<button class="person-link" data-edit="${day}" data-id="${esc(p.id)}" data-source="${esc(hit.s.ym)}">보기</button>`:'—'}</td>`}</tr>`;}).join('')}</tbody></table></div>`:empty('표시할 구성원이 없습니다.'));
}
function renderReasonList(entries,personal=false) {
  const list=entries.slice().sort((a,b)=>b.x.d.localeCompare(a.x.d)||collator.compare(a.p.name,b.p.name));
  return panel('날짜별 야근 사유',list.length?`<ul class="reason-list">${list.map(({x,s,p})=>`<li class="reason"><time datetime="${x.d}">${dateLabel(x.d)}</time><div>${personal?`<strong>${esc(time(x.o)||'—')}</strong>`:`${personButton(p)} <small class="muted">${esc(p.team)}</small>`}</div><aside>${reasonItems(x).map(v=>`<p class="reason-text"><span class="tag ${v.type==='댓글'?'amber':''}">${esc(v.type)}</span>${esc(v.text)}</p>`).join('')}<button class="person-link" data-edit="${x.d}" data-id="${esc(p.id)}" data-source="${esc(s.ym)}">날짜 기록</button></aside></li>`).join('')}</ul>`:empty('등록된 메모 또는 댓글이 없습니다.'),`<small class="muted">${list.length}일 기록</small>`);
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
    return `<div class="review-row"><div>${personButton(p)}${p.excluded?'<small class="muted">PDF 제외</small>':''}</div><span class="team-label muted">${esc(p.team)}</span><div>${p.missing?'<span class="tag red">월 근무표 확인 필요</span>':`<span class="tag ${p.department?'':'missing'}">부서장 ${p.department?'완료':'대기'}</span> <span class="tag ${p.director?'':'missing'}">본부장 ${p.director?'완료':'대기'}</span> <span class="tag ${p.hr?'':'missing'}">인사팀 ${p.hr?'완료':'대기'}</span>`}</div><div>${action}</div></div>`;
  }).join('');
  put(panel('월 마감 · PDF',`${state.me.reviewEnabled?'':'<p class="alert">본부장 · 인사팀 계정 활성화 대기 중</p>'}<p>PDF 대상 중 본부장 결재 <strong>${done} / ${eligible.length}명</strong></p><p class="archive-note">윤정윤 · 박현아는 ZIP에서 제외됩니다. 각 구성원의 선택 월 구글시트 탭을 PDF로 저장합니다.</p><div class="actions archive-note">${who!=='hr'?`<button class="btn primary" data-action="export" ${canExport?'':'disabled'}>PDF ZIP 다운로드</button>`:''}</div><p id="archive-status" class="muted" role="status"></p>`)+panel('구성원 결재',rows?`<div class="review-list">${rows}</div>`:empty('결재할 구성원이 없습니다.')));
}
function dialog(title,body,submitLabel,submit) {
  modal.innerHTML=`<form id="dialog-form"><div class="dialog-head"><h2>${title}</h2><button type="button" class="btn" data-action="close">닫기</button></div>${body}<p class="form-error" role="alert" hidden></p>${submit?`<div class="form-actions"><button class="btn primary" type="submit">${submitLabel}</button></div>`:''}</form>`;
  if(!modal.open)modal.showModal();
  if(submit)$('#dialog-form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;const er=modal.querySelector('.form-error');er.hidden=true;try{await submit(new FormData(e.currentTarget));}catch(ex){er.textContent=ex.message;er.hidden=false;}finally{b.disabled=false;}};
}
function rosterDialog() {
  const rows=people().map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.team)}</td><td>${p.archived?'제외':'재직'}</td><td><button type="button" class="btn" data-roster="${esc(p.id)}">이동 · 제외</button></td></tr>`).join('');
  dialog('구성원 관리',`<p class="dialog-sub">반영 월부터 조회와 월 마감 대상에 적용됩니다. 원본 근무표는 계속 보관됩니다.</p>${btn('add-person','구성원 추가','primary')}<div class="safe-scroll"><table class="person-table"><thead><tr><th>이름</th><th>팀</th><th>상태</th><th>관리</th></tr></thead><tbody>${rows}</tbody></table></div>`);
}
function rosterForm(id) {
  const existing=files().find(x=>x.id===id);
  const rosterTeams=state.me.teams||teams();
  const options=rosterTeams.map(t=>option(t,t,existing?.team||state.team)).join('');
  dialog(existing?'구성원 이동 · 제외':'구성원 추가',`<p class="dialog-sub">${existing?esc(existing.name)+' · '+esc(existing.team):'기존 근무표 링크를 연결하거나 이름과 팀을 입력해 새 근무표를 만듭니다.'}</p><div class="form-grid">${existing?'':`<label><span>이름</span><input name="name" maxlength="40" required></label>`}<label><span>팀</span><select name="team" required>${options}</select></label><label><span>반영 월</span><input type="month" name="ym" value="${state.ym}" required></label>${existing?`<label class="wide inline-check"><input type="checkbox" name="remove" value="1">반영 월부터 구성원에서 제외</label>`:'<label class="wide"><span>기존 Google Sheets 링크 (선택)</span><input type="url" name="url" placeholder="https://docs.google.com/spreadsheets/d/…"></label>'}</div>`,'저장',async form=>{
    const arg=Object.fromEntries(form.entries()); if(existing)arg.id=id;
    await ops('roster',arg);modal.close();await reloadRoster();notify('구성원 정보를 저장했습니다.');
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
    if(b.dataset.action)return action(b.dataset.action,b);
    if(b.dataset.view){state.view=b.dataset.view;return render();}
    if(b.dataset.person){const p=files().find(x=>x.id===b.dataset.person);if(!p)return;state.person=p.id;state.team=['전체',p.team].includes(state.team)?state.team:p.team;state.view='calendar';return render();}
    if(b.dataset.tier!==undefined){state.filter=b.dataset.tier;return render();}
    if(b.dataset.date){state.date=b.dataset.date;return render();}
    if(b.dataset.edit)return editDay(b.dataset.id||state.person,b.dataset.edit,b.dataset.source);
    if(b.dataset.roster)return rosterForm(b.dataset.roster);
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
const credential=reviewMode?reviewToken():legacyPin();
if(credential)login(credential);else loginScreen();
