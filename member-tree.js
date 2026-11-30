/* 팀 펼침 상태는 화면을 다시 그려도 유지 (다른 팀 눌러도 열린 팀은 그대로) */
window.wtTreeOpen = window.wtTreeOpen || new Set();
/* 팀장 (메뉴·목록 맨 위) — 2026-11-30 실장님 확인 필요: 2·3·5·IP팀은 계정 철자로 추정 */
window.WT_LEADERS = {'1팀':'차희원','2팀':'최은지','3팀':'김나린','4팀':'박현아','5팀':'지영현','6팀':'김현진','IP팀':'한현경'};
const isLeader=(p)=>WT_LEADERS[p.team]===p.name;
const leaderFirst=(L)=>L.slice().sort((a,b)=>(isLeader(b)-isLeader(a))||a.name.localeCompare(b.name,'ko'));
function memberTree(list,team,person,admin,manage,esc){
 const groups=[...new Set(list.map(p=>p.team))];
 const chev='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg>';
 const row=(t,p,label,lead)=>`<button data-tree-team="${esc(t)}" data-tree-person="${esc(p)}" aria-pressed="${p?person===p:!person&&team===t}">${esc(label)}${lead?'<small class="lead">팀장</small>':''}</button>`;
 groups.forEach(t=>{ if(list.some(p=>p.id===person&&p.team===t)||(groups.length===1)) wtTreeOpen.add(t); });
 return `<button type="button" class="tree-shade" aria-label="메뉴 닫기"></button><aside class="member-tree" id="schedule-navigation"><nav aria-label="구성원 탐색"><b><button type="button" class="tree-home" data-action="dash" aria-pressed="${team==='__dash'}" data-tip="근무표 대시보드">근무표</button><button class="tree-close ib" aria-label="메뉴 닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></b>${admin?`<div class="tree-all">${row('전체','','디자인본부 전체')}</div>`:''}${groups.map(t=>`<details data-team="${esc(t)}" ${wtTreeOpen.has(t)?'open':''}><summary class="tree-team" data-tree-toggle="${esc(t)}" aria-pressed="${!person&&team===t}"><span>${esc(t)}</span>${chev}</summary><div>${leaderFirst(list.filter(p=>p.team===t)).map(p=>row(t,p.id,p.name,isLeader(p))).join('')}</div></details>`).join('')}${manage?'<button data-action="roster" class="tree-manage"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M19 8v6M16 11h6"/></svg>구성원 관리</button>':''}</nav></aside>`;
}
function enableDayTooltip(){
 let tip,active;
 function hide(){if(active)active.removeAttribute('aria-describedby');active=null;tip?.remove();}
 function show(event){
   const cell=event.target.closest?.('[data-day-tip]');
   if(!cell||!cell.dataset.dayTip||!cell.isConnected){hide();return;}
   if(cell===active)return;
   hide();active=cell;tip=document.createElement('div');tip.className='day-tooltip';tip.id='workday-tooltip';tip.setAttribute('role','tooltip');tip.textContent=cell.dataset.dayTip;document.body.append(tip);cell.setAttribute('aria-describedby',tip.id);
   const rect=cell.getBoundingClientRect(),box=tip.getBoundingClientRect();
   tip.style.left=Math.max(6,Math.min(rect.left,innerWidth-box.width-6))+'px';
   tip.style.top=(rect.bottom+box.height+8<innerHeight?rect.bottom+6:Math.max(6,rect.top-box.height-6))+'px';
 }
 for(const type of ['pointerover','focusin'])document.addEventListener(type,show);
 for(const type of ['pointerout','focusout'])document.addEventListener(type,e=>{if(active&&!active.contains(e.relatedTarget))hide()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});document.addEventListener('click',hide);window.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
}
enableDayTooltip();
function setTreeOpen(open) {
  const layout=document.querySelector('.tree-layout');
  if(!layout)return;
  layout.classList.toggle('tree-open',open);
  layout.querySelector('.tree-launch').setAttribute('aria-expanded',String(open));
  if(open)layout.querySelector('.tree-close')?.focus();
  else layout.querySelector('.tree-launch')?.focus();
}
document.addEventListener('click',e=>{
  const sum=e.target.closest('summary[data-tree-toggle]');
  if(sum){ e.preventDefault(); const d=sum.parentElement, t=sum.dataset.treeToggle;
    if(d.open){ d.open=false; wtTreeOpen.delete(t); } else { d.open=true; wtTreeOpen.add(t); window.wtSelectTeam?.(t); }
    return; }
  if(e.target.closest('.tree-launch'))setTreeOpen(true);
  else if(e.target.closest('.tree-shade,.tree-close'))setTreeOpen(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.querySelector('.tree-open'))setTreeOpen(false);
});

/* 아이콘만 있는 단추: 마우스 올리면 이름 표시 (data-tip) */
(function(){
  let tip;
  const hide=()=>{tip?.remove();tip=null;};
  document.addEventListener('pointerover',e=>{
    const el=e.target.closest?.('[data-tip]'); if(!el){hide();return;}
    if(tip&&tip._el===el)return; hide();
    tip=document.createElement('div');tip.className='icon-tip';tip.textContent=el.dataset.tip;tip._el=el;document.body.append(tip);
    const r=el.getBoundingClientRect(),b=tip.getBoundingClientRect();
    tip.style.left=Math.max(6,Math.min(r.left+r.width/2-b.width/2,innerWidth-b.width-6))+'px';
    tip.style.top=(r.bottom+6+b.height<innerHeight?r.bottom+6:r.top-b.height-6)+'px';
  });
  document.addEventListener('pointerout',e=>{if(tip&&!tip._el.contains(e.relatedTarget))hide();});
  addEventListener('scroll',hide,true);document.addEventListener('click',hide);
})();
