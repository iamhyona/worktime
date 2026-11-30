function workloadBar(value,scale,markers=[40,52,62]){
 const widths=[Math.min(value,3120),Math.min(Math.max(value-3120,0),600),Math.max(value-3720,0)];
 const fill=widths.map((n,i)=>n?`<i class="band${i}" style="width:${n/(scale*60)*100}%"></i>`:'').join('');
 return `<span class="sc-track">${fill}${markers.map(h=>`<b style="left:${100*h/scale}%"></b>`).join('')}</span>`;
}
/* Monthly workforce statistics, shared by live and preview screens. */
function scheduleCharts(people,month,filter,esc,minutes,link=()=>'') {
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
      return `<div class="sc-line"><small>${esc(label)}</small>${workloadBar(v,scale)}<strong>${v>0?span(v):'—'}${range?` <em class="level${range}">${range===2?62:52}↑</em>`:''}</strong></div>`;
    }).join('');
    if(!rows.includes(p))return '';


    return `<article class="sc-card"><header class="sc-head"><span class="nm"><button data-chart-person="${esc(p.id)}">${esc(p.name)}</button>${link(p.id)}</span><small>${esc(p.team||'')} · ${p.appr?.[2]?'인사팀 결재':p.appr?.[1]?'본부장 결재':p.appr?.[0]?'부서장 결재':'결재 대기'}</small></header>${p.err?'조회 실패':vals.some(v=>v>0)?`<div class="sc-sub">주별 근무시간 <small>기준선 40 · 52 · 62</small></div>${bars}`:'이번 달 기록 없음'}</article>`;
  }).join('');
  const all=people.filter(p=>!p.err).flatMap(values).filter(v=>v>0);
  const avg=all.length?Math.round(all.reduce((a,b)=>a+b,0)/all.length):0;
  const stats=[['','전체 구성원',people.length,'명'],['52','52시간 초과',count(52),'명'],['62','62시간 이상',count(62),'명']].map(([k,l,n,u])=>`<button class="sc-stat ${k&&n?'t'+k:''}" data-chart-filter="${k}" aria-pressed="${String(filter||'')===k}"><span>${l}</span><strong>${n}<small>${u}</small></strong><i><b style="width:${pct(n,people.length)}%"></b></i></button>`).join('')+`<div class="sc-stat"><span>평균 주 근무</span><strong>${Math.floor(avg/60)}<small>시간${avg%60?' '+avg%60+'분':''}</small></strong><i><b style="width:${Math.min(100,avg/37.2)}%"></b></i></div>`;
  const legend=['52시간 이하','52시간 초과~62시간 미만','62시간 이상'];
  const dist=[...weeks].sort(([a],[b])=>a.localeCompare(b,'ko',{numeric:true})).map(([date,nums])=>`<div class="sc-dist"><small>${esc(date)}</small><div>${nums.map((v,i)=>v?`<span class="band${i}" style="flex:${v}" title="${legend[i]} ${v}명">${v}</span>`:'').join('')}</div></div>`).join('');
  return `<section class="sc"><div class="sc-top"><div><div class="sc-stats">${stats}</div><small class="sc-note">한 달 중 한 주라도 넘은 인원 · 52시간 초과에 62시간 이상 포함</small></div><article class="sc-card sc-distribution"><b>주차별 근무시간 분포</b><div class="sc-key">${legend.map((l,i)=>`<span><i class="band${i}"></i>${l}</span>`).join('')}</div>${dist||'<p class="muted">기록 없음</p>'}</article></div><div class="sc-cards">${cards||'<p>해당 구성원이 없습니다.</p>'}</div></section>`;
}