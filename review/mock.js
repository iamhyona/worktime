/* 검수용 예시 데이터 — 실제 서버에 연결하지 않음 */
(function(){
  try{sessionStorage.setItem('wt:review','demo');addEventListener('load',()=>{try{sessionStorage.removeItem('wt:review');}catch(_){}});}catch(_){}
  const TEAMS=['1팀','2팀','3팀','4팀','5팀','6팀','비주얼기획','IP팀'];
  let c=0;const NAMES={};TEAMS.forEach((t,i)=>NAMES[t]=Array.from({length:2+i%3},()=>'구성원 '+String.fromCharCode(65+c++)));
  const files=[];let n=0;TEAMS.forEach(t=>NAMES[t].forEach(name=>files.push({id:'p'+(n++),team:t,name,url:'https://docs.google.com/spreadsheets/d/demo'})));
  const pad=v=>String(v).padStart(2,'0'),ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const rnd=s=>{let x=Math.sin(s)*10000;return x-Math.floor(x);};
  function month(id,ym){
    const k=+id.slice(1),[y,m]=ym.split('-').map(Number),first=new Date(y,m-1,1),start=new Date(first);start.setDate(1-((first.getDay()+6)%7));
    const weeks=[];
    for(let w=0;w<6;w++){const days=[];let tot=0;
      for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+w*7+i);
        if(d.getMonth()!==m-1){days.push({d:''});continue;}
        const key=ds(d),r=rnd(k*97+d.getDate()*13+m);
        if(i>4||key>'2026-11-30'){days.push({d:key});continue;}
        const out=18+Math.floor(r*(k%4===0?6:3.4)),om=r>.5?30:0,dn=out>=20?60:0,wmin=(out-9)*60+om-60-dn;tot+=wmin;
        days.push({d:key,i:'09:'+(r>.7?'10':'00'),o:out+':'+pad(om),w:Math.floor(wmin/60)+':'+pad(wmin%60),dn:dn,rs:out>=21?['앨범 내지 수정','굿즈 사양 확정','감리 대기'][k%3]:''});}
      if(days.some(x=>x.d))weeks.push({row:7+w*3,days,tot:Math.floor(tot/60)+':'+pad(tot%60)});
      if(start.getMonth()>m-1&&w>3)break;}
    return {weeks,appr:[k%2===0,k%3===0,false]};
  }
  const api={
    appWtLogin:()=>({admin:true,review:'',email:'admin@example.com',reviewEnabled:true,teams:TEAMS,team:'',files}),
    appWtGet:(p,id,ym)=>{const f=files.find(x=>x.id===id);const d=month(id,ym);return {id,team:f.team,name:f.name,ym,months:[ym],weeks:d.weeks,appr:d.appr};},
    appWtTeam:(p,team,ym)=>({team,ym,people:files.filter(f=>f.team===team).map(f=>{const d=month(f.id,ym);return {id:f.id,name:f.name,weeks:d.weeks.map(w=>({d:w.days.find(x=>x.d).d,tot:w.tot})),appr:d.appr};})}),
    appWtV2:(p,op,arg)=>{if(op==='status')return {people:files.filter(f=>!arg.team||f.team===arg.team).map(f=>{const k=+f.id.slice(1);return {id:f.id,team:f.team,name:f.name,excluded:false,missing:false,department:k%2===0,director:k%3===0,departmentBy:k%2===0?'팀장':'',departmentAt:k%2===0?'26.11.30':'',directorAt:k%3===0?'26.11.30':'',directorBy:k%3===0?(k%2?'본부장B':'본부장A'):'',hr:false};})};if(op==='approveTeam')return {done:['예시'],skip:[]};if(op==='approve')return {saved:true};throw new Error('검수 페이지에서는 저장하지 않습니다');},
  };
  const real=window.fetch.bind(window);
  window.fetch=async(url,opt)=>{if(String(url)!==window.worktimeApi)return real(url,opt);const b=JSON.parse(opt.body);await new Promise(r=>setTimeout(r,120));try{return new Response(JSON.stringify({ok:true,data:api[b.api](...b.args)}));}catch(e){return new Response(JSON.stringify({ok:false,error:e.message}));}};
})();
