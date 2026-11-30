function memberTree(list,team,person,admin,manage,esc){
 const groups=[...new Set(list.map(p=>p.team))];
 const chev='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg>';
 const row=(t,p,label)=>`<button data-tree-team="${esc(t)}" data-tree-person="${esc(p)}" aria-pressed="${p?person===p:!person&&team===t}">${esc(label)}</button>`;
 const openTeam=t=>(team===t)||list.some(p=>p.id===person&&p.team===t);
 return `<button type="button" class="tree-shade" aria-label="메뉴 닫기"></button><aside class="member-tree" id="schedule-navigation"><nav aria-label="구성원 탐색"><b>근무표<button class="tree-close ib" aria-label="메뉴 닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></b>${admin?`<div class="tree-all">${row('전체','','디자인본부 전체')}</div>`:''}${groups.map(t=>`<details ${openTeam(t)?'open':''}><summary>${row(t,'',t)}${chev}</summary><div>${list.filter(p=>p.team===t).map(p=>row(t,p.id,p.name)).join('')}</div></details>`).join('')}${manage?'<button data-action="roster" class="tree-manage"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M19 8v6M16 11h6"/></svg>구성원 관리</button>':''}</nav></aside>`;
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
  if(e.target.closest('summary [data-tree-team]'))e.preventDefault();
  if(e.target.closest('.tree-launch'))setTreeOpen(true);
  else if(e.target.closest('.tree-shade,.tree-close'))setTreeOpen(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.querySelector('.tree-open'))setTreeOpen(false);
});
