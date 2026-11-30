function memberTree(list,team,person,admin,manage,esc){
 const groups=[...new Set(list.map(p=>p.team))];
 const row=(t,p,label)=>`<button data-tree-team="${esc(t)}" data-tree-person="${esc(p)}" aria-pressed="${p?person===p:!person&&team===t}">${esc(label)}</button>`;
 return `<button type="button" class="tree-launch" aria-controls="schedule-navigation" aria-expanded="false">☰ 메뉴</button><button type="button" class="tree-shade" aria-label="메뉴 닫기"></button><aside class="member-tree" id="schedule-navigation"><nav aria-label="구성원 탐색"><b>근무표<button class="tree-close" aria-label="메뉴 닫기">×</button></b>${admin?row('전체','','전체 보기'):''}${groups.map(t=>`<details ${team===t||team==='전체'||list.some(p=>p.id===person&&p.team===t)?'open':''}><summary>${esc(t)}</summary><div>${row(t,'','팀 전체')}${list.filter(p=>p.team===t).map(p=>row(t,p.id,p.name)).join('')}</div></details>`).join('')}${manage?'<button data-action="roster" class="tree-manage">구성원 관리</button>':''}</nav></aside>`;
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
  if(e.target.closest('.tree-launch'))setTreeOpen(true);
  else if(e.target.closest('.tree-shade,.tree-close'))setTreeOpen(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.querySelector('.tree-open'))setTreeOpen(false);
});
