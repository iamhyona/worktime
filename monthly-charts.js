function workloadBar(value,scale,markers=[40,52,62]){
 const widths=[Math.min(value,3120),Math.min(Math.max(value-3120,0),600),Math.max(value-3720,0)];
 const fill=widths.map((n,i)=>n?`<i class="band${i}" style="width:${n/(scale*60)*100}%"></i>`:'').join('');
 return `<span class="sc-track">${fill}${markers.map(h=>`<b style="left:${100*h/scale}%"></b>`).join('')}</span>`;
}
/* Monthly workforce statistics, shared by live and preview screens. */
function scheduleCharts(people,month,filter,esc,minutes) {
  const values=p=>(p.weeks||[]).map(w=>typeof w.tot==='number'?w.tot:minutes(w.tot));
  const above=(p,h)=>!p.err&&values(p).some(v=>h===62?v>=3720:v>h*60);
  const count=h=>people.filter(p=>above(p,h)).length;
  const pct=(v,total)=>total?100*v/total:0;
  const span=(v)=>Math.floor(v/60)+'시간'+(v%60?' '+v%60+'분':'');
  const rows=filter?people.filter(p=>above(p,+filter)):people;
  const scale=Math.max(80, ...people.flatMap(p=>values(p).map(v=>Math.ceil(v/600)*10)));
  const weeks=new Map();
  const cards=people.map(p=>{
    const vals=values(p),list=p.weeks||[];
    const bars=list.map((w,i)=>{
      const day=w.d||w.days?.find(x=>x.d)?.d;
      const label=day?day.slice(5).replace('-','/'):(i+1)+'주';
      const v=vals[i],range=v>=3720?2:v>3120?1:0;
      if(!p.err&&w.tot&&v>0){if(!weeks.has(label))weeks.set(label,[0,0,0]);weeks.get(label)[range]++;}
      return `<div class="sc-line"><small>${esc(label)}</small>${workloadBar(v,scale)}<strong>${w.tot?span(v):'—'}${range?` <em class="level${range}">${range===2?62:52}↑</em>`:''}</strong></div>`;
    }).join('');
    if(!rows.includes(p))return '';
    const days=list.flatMap(w=>w.days||[]).filter(x=>x.d?.startsWith(month));
    const meal=days.reduce((n,x)=>n+(Number(x.dn)||0),0);
    return `<article class="sc-card"><header class="sc-head"><button data-chart-person="${esc(p.id)}">${esc(p.name)}</button><small>${esc(p.team||'')} · ${p.appr?.[2]?'인사팀 결재':p.appr?.[1]?'본부장 결재':p.appr?.[0]?'부서장 결재':'결재 대기'}</small></header>${p.err?'조회 실패':vals.some(v=>v>0)?`${days.length?`<p class="sc-meal">저녁 식사 ${days.filter(x=>+x.dn>0).length}일 · ${meal}분</p>`:''}<div class="sc-sub">주별 근무시간 <small>기준선 40 · 52 · 62시간</small></div>${bars}`:'이번 달 기록 없음'}</article>`;
  }).join('');
  const stats=[['','전체 구성원',people.length],['52','52시간 초과자',count(52)],['62','62시간 이상자',count(62)]].map(([k,l,n])=>`<button class="sc-stat" data-chart-filter="${k}" aria-pressed="${String(filter||'')===k}">${l}<strong>${n}<small>명</small></strong><i><b style="width:${pct(n,people.length)}%"></b></i></button>`).join('');
  const legend=['52시간 이하','52시간 초과~62시간 미만','62시간 이상'];
  const dist=[...weeks].sort(([a],[b])=>a.localeCompare(b,'ko',{numeric:true})).map(([date,nums])=>`<div class="sc-dist"><small>${esc(date)}</small><div>${nums.map((v,i)=>v?`<span class="band${i}" style="flex:${v}" title="${legend[i]} ${v}명">${v}</span>`:'').join('')}</div></div>`).join('');
  return `<section class="sc"><h2>${Number(month.slice(5))}월 합계</h2><div class="sc-stats">${stats}</div><small class="sc-note">월 내 한 주라도 초과한 인원 · 52시간 초과자에 62시간 이상자 포함</small>${dist?`<article class="sc-card sc-distribution"><b>주차별 근무시간 분포</b><div class="sc-key">${legend.map((l,i)=>`<span><i class="band${i}"></i>${l}</span>`).join('')}</div>${dist}</article>`:''}<div class="sc-cards">${cards||'<p>해당 구성원이 없습니다.</p>'}</div></section>`;
}