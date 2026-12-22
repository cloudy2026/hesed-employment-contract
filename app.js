const $=id=>document.getElementById(id), fmt=(v,n=0)=>v==null?'—':v.toLocaleString('ko-KR',{maximumFractionDigits:n}),won=v=>v==null?'—':fmt(v)+'원',pct=v=>v==null?'—':fmt(v,2)+'%';
const layout={rev:0};
let cats=['카츠','소스 카츠','파스타','사이드','소스','반찬','에이드','하이볼','배민','배민1','요기요','요기패스','쿠팡이츠'];
const palette=['#ffce68','#36bfaa','#bd9cf0','#70aff9','#f98478','#99bc76','#65c4ea','#e492b8'];
function calc(m){
 let total=0,items=0,parts=[],section=null,bad=false,variable=0,fixed=0;
 const rows=m.rows.map(r=>{
  if(r.group){section={name:r.name||'미분류',value:0};parts.push(section);return section}
  const net=r.weight-r.loss,price=r.rate==null?r.price:m.price*r.rate/100;
  const invalid=net<=0||r.loss<0||price<0;
  const unit=invalid?0:price/net,cost=unit*r.qty;
  if(invalid)bad=true;
  if(r.rate!=null&&!invalid)variable+=r.rate/100*r.qty/net;else fixed+=cost;
  total+=cost;items++;
  if(section)section.value+=cost;else parts.push({name:r.name||'재료',value:cost});
  return {net,unit,cost,invalid};
 });
 const target=m.target/100;
 const goal=target>variable&&fixed>0?Math.ceil(fixed/(target-variable)-1e-8):null;
 return {total,items,parts,rows,bad,goal,percent:m.price&&!bad?total/m.price*100:null};
}
let admin=false;
let menus=[],current,expanded='카츠',undo=[],saving=false,timer,blocked=false;
const dirty=new Set(),removed=new Set();
function el(tag,txt='',cls=''){const e=document.createElement(tag);e.textContent=txt;e.className=cls;return e}
function button(txt,fn,cls=''){let b=el('button',txt,cls);b.onclick=fn;return b}
const paths={
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 settings:'M9 3h6l.6 2.5 2 1L20 6l2 4-2 2v1l2 2-2 4-3-1-1.5 1-.5 2H9l-.5-2L7 18l-3 1-2-4 2-2v-2l-2-1 2-4 3 .5 1.5-1zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 tag:'M3 3h9l10 10-9 9L3 12z M9 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
 coins:'M20 6a8 3 0 1 1-16 0 8 3 0 0 1 16 0v12a8 3 0 0 1-16 0V6m0 4a8 3 0 0 0 16 0M4 14a8 3 0 0 0 16 0',
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9m-4 4V3m0 4h4',
 bars:'M3 3v18h19M8 17v-6m5 6V6m5 11V9',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 print:'M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zM17 11h1',
 save:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
 pen:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
 undo:'M9 4L3 10l6 6M3 10h11q7 0 7 8',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 copy:'M8 8h13v13H8zM15 5V3H3v12h2',
 sliders:'M3 7h4m4 0h10M3 17h9m4 0h5M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 moon:'M20 15A9 9 0 1 1 9 3a9 9 0 0 0 11 12z',
 카츠:'M2 17h20M4 17a8 8 0 0 1 16 0M10 9V6h4v3M6 20h12',
 '소스 카츠':'M2 15Q6 6 14 10l5 3 3-3q-1 8-11 8-6 0-9-3M9 18l-1 3h7l-1-3M6 8l2-4m2 3 2-4',
 파스타:'M2 12h20q-2 8-10 8t-10-8M6 12V9a3 3 0 0 1 6 0v3M9 12V6a3 3 0 0 1 6 0v6M15 6l6-3m-6 5 7-2',
 사이드:'M4 10q8 4 16 0l-2 11H6zM7 11 5 4h3l2 7V2h3v9l2-8 3 1-2 7',
 소스:'M9 3h6v5l3 4v9H6v-9l3-4zM9 6h6M6 13h12M6 18h12',
 반찬:'M2 11h20q-1 8-10 8t-10-8M9 21h6M5 11a7 6 0 0 1 14 0',
 에이드:'M5 6h14l-2 15H7zM6 11h12M13 14l3-12h4',
 하이볼:'M3 4h18l-9 10zM12 14v7M7 21h10M7 8h10',
 delivery:'M7 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M22 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M7 17h6l4-7-2-5h-3M3 12h7V6H3zM17 10l3 7',
 down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',camera:'M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
};
function icon(key){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','glyph');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',Object.hasOwn(paths,key)?paths[key]:paths.카츠);svg.append(p);return svg;
}
document.querySelectorAll('[data-icon]').forEach(node=>node.prepend(icon(node.dataset.icon)));
const delivery=new Set(['배민','배민1','요기요','요기패스','쿠팡이츠']);
const categoryIcon=c=>icon(delivery.has(c)?'delivery':c);
const folded=new WeakSet();
const menuPhotos={안심카츠:5,등심카츠:6,치즈카츠:7,불닭카츠:10,갈릭카츠:11,카츠카레:12,투움바카츠:13,투움바파스타:16,까르보나라:17,루꼴라알리오올리오:18,알포모도로:19,샐러드파스타:20,토마토짬뽕파스타:0,투움바떡볶이:27,카츠동:14,매운카츠동:15,안심카츠산도:1,불닭소스:30,카레:29,자몽에이드:35,레몬에이드:36,산토리하이볼:39,자몽하이볼:41};
const photoLabels=["해산물 토마토 짬뽕파스타", "안심 카츠 산도", "경양식 카츠 정식", "특 등심 산도", "특등심 카츠 정식", "안심 카츠 정식", "등심 카츠 정식", "치즈 카츠 정식", "안심 X 등심 카츠 정식", "안심 X 치즈 카츠 정식", "불닭 카츠 정식", "갈릭 카츠 정식", "카츠 카레 정식", "투움바 카츠 정식", "카츠동 정식", "매운 카츠동 정식", "투움바 파스타", "까르보나라", "루꼴라 알리오올리오", "모짜렐라 알 포모도로", "샐러드 파스타", "카츠 산도", "치즈 카츠 산도", "후라이드 카츠", "양념 후라이드 카츠", "허니갈릭 후라이드 카츠", "뿌라클 후라이드 카츠", "투움바 떡볶이", "어묵우동", "한입카레 소스", "한입 불닭 소스", "콜라 뚱캔", "제로 콜라 뚱캔", "스프라이트 뚱캔", "오렌지 주스", "자몽 에이드", "레몬 에이드", "샤인 머스켓 에이드", "블루 레몬 에이드", "산토리 하이볼", "얼그레이 하이볼", "자몽 하이볼", "샤인 머스켓 하이볼", "블루 큐라소 하이볼", "기린 맥주", "아사히 맥주"];
function dishImage(id){
 const img=el('img');img.src='/media/'+id+'.jpg?v=full';img.alt='카츠헤세드 덕정점 '+photoLabels[id];img.loading='lazy';return img;
}
function showPhoto(){
 const key=current.name.replace(/\s+/g,'').replace(/^투움바카츠\d+$/,'투움바카츠');
 const id=current.photo??(Object.hasOwn(menuPhotos,key)?menuPhotos[key]:-1);
 const place=$('photo');place.replaceChildren(categoryIcon(current.cat));
 if(Number.isInteger(id)&&photoLabels[id]){
  const img=dishImage(id);img.loading='eager';img.onerror=()=>place.replaceChildren(categoryIcon(current.cat));place.replaceChildren(img);
 }
 place.title=(photoLabels[id]?'덕정점 · '+photoLabels[id]:'대표 사진 선택')+' · 변경';
}
$('changePhoto').onclick=$('photo').onclick=()=>{
 const root=$('gallery');root.replaceChildren();
 function select(id){remember();current.photo=id;showPhoto();$('undo').disabled=false;mark();$('photos').close()}
 root.append(button('분류 아이콘',()=>select(-1)));
 photoLabels.forEach((name,i)=>{
  if(!name)return;
  const b=button(name,()=>select(i));b.prepend(dishImage(i));root.append(b);
 });
 $('photos').showModal();
};
$('closePhoto').onclick=()=>$('photos').close();
$('quickNew').onclick=()=>$('new').click();

function status(t,error=false){$('status').textContent=t;$('status').style.color=error?'var(--red)':''}
function mark(m=current){
 if(!admin){status('임시 계산 · 새로고침 시 초기화');return}
 dirty.add(m);if(blocked)return;
 clearTimeout(timer);status('저장 중…');timer=setTimeout(save,450);
}
async function save(){
 if(saving||blocked)return;
 saving=true;
 while(dirty.size){
  const m=dirty.values().next().value;dirty.delete(m);
  try {
   const {id,rev,changed,...content}=m;
   const ordering=m===layout;
   const res=await fetch(ordering?'/layout':'/api',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(ordering?{rev,cats,ids:menus.map(menu=>menu.id)}:{id,rev,menu:removed.has(m)?null:{...content,id}})});
   if(!res.ok)throw Error(res.status===409?'다른 곳에서 변경됨 · 백업 후 새로고침':'저장 실패 · 백업 후 새로고침');
   Object.assign(m,await res.json());if(!dirty.has(m))removed.delete(m);
  }catch(e){dirty.add(m);blocked=true;status(e.message.includes('백업')?e.message:'연결 실패 · 백업 후 새로고침',true);break}
 }
 saving=false;if(!blocked)status('✓ 저장됨 · '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}));
}
window.onbeforeunload=e=>{if(saving||dirty.size){e.preventDefault();e.returnValue=''}};
function remember(){undo.push(structuredClone(current));if(undo.length>30)undo.shift();$('undo').disabled=false}
function nav(){
 const q=$('search').value.trim().toLowerCase(),root=$('nav');root.replaceChildren();$('count').textContent=menus.length;
 cats.forEach((c,i)=>{
  const list=menus.filter(m=>m.cat===c&&(!q||[m.name,m.cat,...m.rows.map(r=>r.name)].some(t=>t.toLowerCase().includes(q))));
  if(!list.length&&q)return;

  const open=q||expanded===c;
  const b=button('',()=>{expanded=open&&!q?'':c;$('search').value='';nav();if(expanded)root.querySelector('[aria-expanded=true]')?.scrollIntoView({block:'nearest',inline:'start'})},'navrow'+(current?.cat===c?' active':''));
  b.append(categoryIcon(c),el('span',c),el('small',list.length),icon(open?'down':'right'));b.setAttribute('aria-expanded',!!open);root.append(b);
  if(open)for(const m of list){
   const entry=button('',()=>choose(m),'item'+(current===m?' selected':''));
   entry.append(el('span',m.name),el('small',pct(calc(m).percent)));root.append(entry);
  }
 });
 if(!root.children.length)root.append(el('small','검색 결과가 없습니다.'));
}
function choose(m){
 $('print').disabled=!m;current=m;expanded=m?.cat;undo=[];document.querySelector('.scroll').scrollTop=0;$('search').value='';$('main').hidden=!m;$('empty').hidden=!!m;
 nav();if(!m)return;localStorage.setItem('last',m.id);draw();
}
function draw(){
 $('title').textContent=current.name;$('category').textContent=(delivery.has(current.cat)?'배달 플랫폼':'매장 메뉴')+'   /   '+current.cat;showPhoto();
 for(const k of ['price','target','notes'])$(k).value=k==='price'?fmt(current[k],4):current[k];
 $('undo').disabled=!undo.length;
 const body=$('body');body.replaceChildren();
 let hidden=false;
 current.rows.forEach((r,i)=>{
  const tr=body.insertRow(),cell=()=>tr.insertCell();
  function input(k,label){
   const x=el('input');x.setAttribute('aria-label',(r.name||'새 재료')+' '+label);
   if(k!=='name'){x.inputMode='decimal';x.autocomplete='off'}
   const show=()=>{x.value=k==='name'?r[k]:fmt(r[k],4);x.title=String(r[k])};
   show();
   let fresh=true;
   x.onfocus=()=>{x.value=r[k];x.select()};
   x.onblur=()=>{fresh=true;show()};
   x.oninput=()=>{
    const raw=x.value.replaceAll(',','').trim();
    if(k!=='name'&&(!Number.isFinite(+raw)||Math.abs(+raw)>1e12||(k!=='qty'&&+raw<0)))return;
    if(fresh){remember();fresh=false}
    r[k]=k==='name'?x.value:+raw;update();mark();
   };
   return x;
  }
  const first=cell();first.append(input('name',r.group?'구분':'재료명'));
  if(r.group){
   tr.className='group';first.colSpan=6;
   hidden=folded.has(r);
   const toggle=button('',()=>{
    if(folded.has(r))folded.delete(r);else folded.add(r);
    draw();
   },'fold');
   toggle.append(icon(hidden?'right':'down'));toggle.setAttribute('aria-expanded',!hidden);
   toggle.setAttribute('aria-label',r.name+(hidden?' 펼치기':' 접기'));first.prepend(toggle);
   const add=button('＋ 재료',()=>{folded.delete(r);insert(false,i+1)});first.append(add);cell().className='subtotal';
  }else{
   tr.hidden=hidden;cell().append(input('weight','구입량'));cell().append(input('loss','손실량'));cell();
   const price=cell();if(r.rate!=null){const wrap=el('div','','rate');wrap.append(input('rate','판매가 대비 수수료율'),'%');price.append(wrap);price.title='판매가에 적용하는 수수료율'}else price.append(input('price','구입가'));
   cell();cell().append(input('qty','사용량'));cell();
  }
  const remove=button('×',()=>{if(r.name&&!confirm(r.name+(r.group?' 구분만 삭제할까요?':' 항목을 삭제할까요?')))return;remember();current.rows.splice(i,1);draw();mark()});remove.title='삭제';remove.setAttribute('aria-label',r.name+' 삭제');cell().append(remove);
 });
 update();
}
function insert(group,i=current.rows.length){
 if(!group){const parent=current.rows.slice(0,i).reverse().find(row=>row.group);if(parent)folded.delete(parent)}
 remember();current.rows.splice(i,0,group?{name:'',group:true}:{name:'',weight:1,loss:0,price:0,qty:1});draw();mark();$('body').rows[i].querySelector('input').focus();
}
function update(){
 const m=current,c=calc(m);
 c.rows.forEach((v,i)=>{
  const cells=$('body').rows[i].cells;
  if(m.rows[i].group){cells[1].textContent=won(v.value);return}
  cells[3].textContent=v.invalid?'확인':fmt(v.net,3);cells[3].classList.toggle('bad',v.invalid);cells[3].title='구입량이 손실량보다 커야 합니다.';
  cells[5].textContent=v.invalid?'—':fmt(v.unit,3);cells[7].textContent=v.invalid?'—':fmt(v.cost,2);
 });
 const t=c.bad?null:c.total;
 $('sum').textContent=$('total').textContent=won(t);
 $('size').textContent=c.bad?'구입량·손실량·가격 확인':c.items+'개 재료 및 비용';
 $('percent').textContent=pct(c.percent);$('percent').style.color=c.percent==null?'':c.percent>m.target?'var(--red)':'var(--green)';
 const meter=$('progress').firstElementChild;
 meter.style.width=Math.max(0,Math.min(100,c.percent||0))+'%';meter.style.background=$('percent').style.color;
 const gap=c.percent-m.target;
 $('difference').textContent=c.percent==null?(c.bad?'입력값 확인':'판매가 미설정'):'목표 '+pct(m.target)+' · '+(gap>0?'+':'')+fmt(gap,2)+'%p';
 $('profit').textContent=won(m.price&&!c.bad?m.price-t:null);
 $('goal').textContent=won(c.bad?null:c.goal);$('apply').disabled=!c.goal||c.bad;$('suggest').textContent=won(c.bad?null:t*3.3);
 const parts=c.parts.filter(p=>p.value!==0).sort((a,b)=>b.value-a.value);
 const positive=parts.reduce((s,p)=>s+Math.max(0,p.value),0);let start=0,stops=[];
 $('parts').replaceChildren();$('percents').replaceChildren();
 parts.forEach((p,i)=>{
  const col=p.value<0?'var(--red)':palette[i%palette.length],end=start+Math.max(0,p.value)/(positive||1)*100;
  if(end>start)stops.push(col+' '+start+'% '+end+'%');
  const share=end-start;
  if(share>=5){
   const rad=(start+end)*Math.PI/100;
   const number=el('span',fmt(share)+'%');
   number.style.left=50+39*Math.sin(rad)+'%';number.style.top=50-39*Math.cos(rad)+'%';
   $('percents').append(number);
  }
  start=end;
  const line=el('div','','legend'),dot=el('i');dot.style.background=col;
  line.append(dot,el('span',p.name),el('small',share>0?pct(share):'차감'),el('b',won(p.value)));$('parts').append(line);
 });
 $('ring').style.background=stops.length?'conic-gradient('+stops.join(',')+')':'var(--line)';
 if(parts.some(p=>p.value<0))$('parts').append(el('small','차감액은 합계에만 반영됩니다.'));
 nav();
}
for(const k of ['price','target','notes']){
 const x=$(k);let fresh=true;x.onfocus=()=>{fresh=true;if(k==='price')x.value=current.price;if(k!=='notes')x.select()};
 x.oninput=()=>{const n=Number(x.value.replaceAll(',',''));if(k==='price'&&(!Number.isFinite(n)||n<0||n>1e12))return;if(k!=='notes'&&(!x.checkValidity()||(!x.value&&k==='target')))return;if(fresh){remember();fresh=false}current[k]=k==='notes'?x.value:n;update();mark()};
 x.onblur=()=>{x.value=k==='price'?fmt(current.price,4):current[k]};
}
$('add').onclick=()=>insert(false);$('group').onclick=()=>insert(true);
$('apply').onclick=()=>{remember();current.price=calc(current).goal;draw();mark()};
$('undo').onclick=()=>{const prev=undo.pop();if(prev){const {rev,changed}=current;delete current.photo;Object.assign(current,prev,{rev,changed});draw();mark()}};
$('rename').onclick=()=>{const name=prompt('메뉴명',current.name)?.trim();if(name){remember();current.name=name;draw();mark()}};
function create(m){const menu={...m,id:crypto.randomUUID(),rev:0};menus.push(menu);choose(menu);mark()}
$('copy').onclick=()=>{const name=prompt('복제할 메뉴명',current.name+' 복사본')?.trim();if(name)create({...structuredClone(current),name})};
$('remove').onclick=()=>{if(!confirm(current.name+(admin?' 메뉴와 재료를 삭제할까요? 되돌릴 수 없습니다.':' 메뉴를 임시 화면에서 제거할까요?')))return;const m=current;menus=menus.filter(x=>x!==m);removed.add(m);mark(m);choose(menus.find(x=>x.cat===m.cat)||menus[0])};

$('new').onclick=()=>{$('name').value='';options($('cat'),expanded||current?.cat);$('dialog').showModal();$('name').focus()};
$('cancel').onclick=()=>$('dialog').close();
$('create').onsubmit=e=>{e.preventDefault();const name=$('name').value.trim();if(!name)return;create({cat:$('cat').value,name,price:0,target:35,rows:[{name:'',weight:1,loss:0,qty:1,price:0}],notes:''});$('dialog').close()};
$('search').oninput=nav;
function theme(light){document.documentElement.classList.toggle('light',light);$('theme').replaceChildren(icon(light?'moon':'sun'));localStorage.setItem('theme',light?'light':'dark')}
theme(localStorage.getItem('theme')==='light');$('theme').onclick=()=>theme(!document.documentElement.classList.contains('light'));

$('backup').onclick=()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(menus,null,2)],{type:'application/json'}));a.download='헤세드-원가표-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('new').disabled=$('backup').disabled=true;
Promise.all([fetch('/api').then(r=>r.json()),fetch('/account').then(r=>r.json()).catch(()=>({admin:false})),fetch('/layout').then(r=>{if(!r.ok)throw Error();return r.json()})]).then(([data,account,order])=>{
 admin=account.admin===true;
 $('login').hidden=admin;$('logout').hidden=!admin;
 layout.rev=order.rev;
 cats=[...new Set([...(order.cats||cats),...data.map(m=>m.cat)])];
 const ranks=new Map((order.ids||[]).map((id,i)=>[id,i]));
 menus=data.sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
 $('quickNew').disabled=$('organize').disabled=false;choose(menus.find(x=>x.id===localStorage.getItem('last'))||menus[0]);status(admin?'Admin · 자동 저장':location.search.includes('signin=')?'로그인 확인 필요 · 임시 계산':'공개 보기 · 변경은 임시 적용');$('new').disabled=$('backup').disabled=false}).catch(()=>status('데이터를 불러오지 못했습니다. 새로고침해 주세요.',true));

$('close').onclick=()=>$('summary').close();
$('overview').onclick=()=>{
 const root=$('overviewList');root.replaceChildren();
 for(const cat of cats){
  const group=menus.filter(m=>m.cat===cat);if(!group.length)continue;
  const header=el('div','','summaryrow');
  for(const label of [cat,'판매가','원가','원가율'])header.append(el('b',label));
  root.append(header);
  for(const menu of group){
   const result=calc(menu);
   const b=button('',()=>{$('summary').close();choose(menu);window.scrollTo(0,0)},'summaryrow');
   for(const v of [menu.name,won(menu.price),won(result.bad?null:result.total),pct(result.percent)])b.append(el('span',v));
   if(result.percent!=null)b.lastChild.style.color=result.percent>menu.target?'var(--red)':'var(--green)';
   root.append(b);
  }
 }
 $('summary').showModal();
};

// Category and order controls share the normal save queue and revision checks.
function options(select,value){
 select.replaceChildren(...cats.map(c=>new Option(c,c)));
 select.value=cats.includes(value)?value:cats[0];
}
let sortMode='menu';
function addCategory(){
 const name=prompt('추가할 분류명 (40자 이내)')?.trim();
 if(!name)return;
 if(name.length>40||cats.includes(name))return alert('40자 이내의 중복되지 않는 이름을 입력하세요.');
 cats.push(name);expanded=name;mark(layout);nav();
 options($('cat'),name);options($('sortCat'),name);
 if($('sorter').open)showOrder();
}
function deleteCategory(cat){
 if(cats.length===1)return alert('분류는 한 개 이상 필요합니다.');
 if(menus.some(m=>m.cat===cat))return alert('메뉴가 남아 있습니다. 분류 · 메뉴 관리에서 다른 분류로 먼저 옮겨 주세요.');
 if(!confirm('비어 있는 분류 ‘'+cat+'’를 삭제할까요?'))return;
 cats.splice(cats.indexOf(cat),1);
 if(expanded===cat)expanded=current?.cat||cats[0];
 mark(layout);nav();options($('cat'),expanded);options($('sortCat'),expanded);
 if($('sorter').open)showOrder();
}
$('newcat').onclick=$('moreCat').onclick=addCategory;
$('delcat').onclick=()=>deleteCategory($('cat').value);
function openOrder(mode){
 options($('sortCat'),expanded||current?.cat);
 sortMode=mode;showOrder();$('sorter').showModal();
}
$('organize').onclick=()=>openOrder('menu');
$('sortRows').onclick=()=>openOrder('rows');
$('finish').onclick=()=>$('sorter').close();
$('categories').onclick=()=>{sortMode='cats';showOrder()};
$('menuOrder').onclick=()=>{sortMode='menu';showOrder()};
$('sortCat').onchange=showOrder;
function showOrder(){
 const rows=sortMode==='rows',categories=sortMode==='cats',cat=$('sortCat').value;
 const list=rows?current.rows:categories?cats:menus.filter(m=>m.cat===cat);
 $('catalogTools').hidden=rows;
 $('sortCat').hidden=categories;
 $('categories').classList.toggle('gold',categories);
 $('menuOrder').classList.toggle('gold',!categories);
 $('sortTitle').textContent=rows?current.name+' · 재료 순서':'분류 · 메뉴 관리';
 $('sortHint').textContent='끌어서 놓거나 ↑ ↓ 버튼으로 옮기세요.'+(rows?' 구분선도 한 줄씩 이동합니다.':categories?' 빈 분류만 삭제할 수 있습니다.':' 오른쪽에서 분류를 바꿀 수 있습니다.');
 const root=$('orderList');root.replaceChildren();
 if(!list.length)root.append(el('p','이 분류에 등록된 메뉴가 없습니다.'));
 let drag=-1;
 function move(from,to){
  if(from<0||from===to||to<0||to>=list.length)return;
  if(rows)remember();
  list.splice(to,0,list.splice(from,1)[0]);
  if(rows){draw();mark()}
  else {
   if(!categories){let i=0;menus=menus.map(m=>m.cat===cat?list[i++]:m)}
   mark(layout);nav();
  }
  showOrder();root.children[to]?.scrollIntoView({block:'nearest'});
 }
 list.forEach((item,i)=>{
  const line=el('div','','sortline'+(item.group?' dividerrow':''));
  line.draggable=true;
  line.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i))};
  line.ondragover=e=>{if(drag<0)return;e.preventDefault();line.classList.add('over')};
  line.ondragleave=()=>line.classList.remove('over');
  line.ondragend=()=>{drag=-1;root.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))};
  line.ondrop=e=>{e.preventDefault();line.classList.remove('over');move(drag,i);drag=-1};
  const label=categories?item:item.name||'이름 없음';
  line.append(el('span','⠿','grip'),el('span',(item.group?'구분 · ':'')+label,'sortname'));
  if(categories)line.append(button('삭제',()=>deleteCategory(item)));
  else if(!rows){
   const dest=el('select');options(dest,cat);dest.setAttribute('aria-label',label+' 분류 이동');
   dest.onchange=()=>{
    item.cat=dest.value;
    if(current===item){undo=[];expanded=item.cat;draw()}else nav();
    mark(item);showOrder();
   };
   line.append(dest);
  }
  for(const step of [-1,1]){
   const b=button(step===1?'↓':'↑',()=>move(i,i+step));
   b.setAttribute('aria-label',label+(step===1?' 아래로':' 위로'));
   b.disabled=i+step<0||i+step>=list.length;line.append(b);
  }
  root.append(line);
 });
}

// One scalable vector page shared by the on-screen preview and the print dialog.
function printPage(m){
 const result=calc(m),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const W=1000,H=1432;
 function shape(tag,attrs,text){
  const node=document.createElementNS(svg.namespaceURI,tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  if(text!==undefined)node.textContent=text;
  svg.append(node);return node;
 }
 function rect(x,y,width,height,fill){shape('rect',{x,y,width,height,fill})}
 function text(x,y,value,size=16,bold=false,anchor='start',fill='#1c2733',limit=0){
  const t=String(value),attrs={x,y,'font-size':size,'font-weight':bold?700:400,'text-anchor':anchor,fill};
  const estimate=Array.from(t).reduce((n,ch)=>n+(ch.charCodeAt(0)>255?1:.58),0)*size;
  if(limit&&estimate>limit){attrs.textLength=limit;attrs.lengthAdjust='spacingAndGlyphs'}
  shape('text',attrs,t);
 }
 const total=result.bad?null:result.total;
 text(0,22,'KATSU HESED   /   직영 원가표',16,true);
 text(W,22,m.cat+'   ·   1 / 1',16,true,'end','#52606d',550);
 text(0,71,m.name,36,true,'start','#151b22',W-6);
 rect(0,92,W,86,'#f3f5f8');
 const values=[['판매가',won(m.price)],['레시피 원가',won(total)],['원가율',pct(result.percent)],['판매가 − 원가',m.price&&total!=null?won(m.price-total):'—']];
 values.forEach(([title,value],i)=>{
  text(16+i*250,121,title,16,false,'start','#485665');
  text(16+i*250,159,value,26,true,'start','#122b48',216);
 });
 text(0,211,'목표 원가율  '+pct(m.target),17,true);
 text(285,211,'목표 판매가  '+won(result.bad?null:result.goal),17,true,'start','#1c2733',345);
 text(W,211,'엑셀 권장가  '+won(total===null?null:total*3.3),17,true,'end','#1c2733',345);
 const notes=[];
 for(const paragraph of m.notes.split('\n')){
  let line='',width=0;
  for(const ch of paragraph.replaceAll('\t','    ')){
   const w=ch.charCodeAt(0)>255?17:11;
   if(width+w>960){notes.push(line);line='';width=0}
   width+=w;line+=ch;
  }
  notes.push(line);
 }
 const n=m.rows.length,foot=85+(m.notes?42+notes.length*23:0);
 const rowH=Math.min(43,Math.max(25,Math.floor((H-275-foot)/Math.max(n,1))));
 const ends=[250,350,450,550,680,774,870,1000];
 const labels=['식재료명','구입량','손실량','실중량','구입가(원)','단가','사용량','원가(원)'];
 let y=236;
 rect(0,y,W,36,'#253245');
 labels.forEach((label,i)=>text(i?ends[i]-10:10,y+24,label,16,true,i?'end':'start','#fff'));
 y+=36;
 m.rows.forEach((r,i)=>{
  const v=result.rows[i],base=y+rowH/2+6;
  if(r.group){
   rect(0,y,W,rowH,'#ede9df');
   text(10,base,r.name,16,true,'start','#493c23',785);
   text(W-10,base,won(v.value),16,true,'end','#493c23',185);
  }else{
   const fields=[r.name,fmt(r.weight,5),fmt(r.loss,5),fmt(v.net,5),r.rate==null?fmt(r.price,4):pct(r.rate),v.invalid?'확인':fmt(v.unit,3),fmt(r.qty,6),v.invalid?'—':fmt(v.cost,2)];
   fields.forEach((val,k)=>text(k?ends[k]-10:10,base,val,rowH>=32?18:16,k===7,k?'end':'start','#172637',ends[k]-(ends[k-1]||0)-20));
  }
  y+=rowH;rect(0,y-1,W,1,'#cdd3d9');
 });
 rect(0,y,W,2,'#253245');
 text(10,y+33,'합계  ·  '+result.items+'개 항목',19,true);
 text(W-10,y+33,won(total),21,true,'end');y+=64;
 text(0,y,'구입가는 부가세 포함  ·  엑셀 권장가 = 원가 × 3 × 1.1  ·  판매가와 원가의 차액은 인건비·임차료 등 차감 전입니다.',14,false,'start','#52606d',W-5);
 if(m.notes){
  y+=38;text(0,y,'비고',17,true);
  for(const line of notes){y+=23;text(0,y,line,16,false,'start','#1c2733',W-10)}
 }
 svg.setAttribute('viewBox','0 0 '+W+' '+Math.max(H,y+15));
 svg.setAttribute('preserveAspectRatio','xMidYMin meet');
 svg.setAttribute('role','img');svg.setAttribute('aria-label',m.name+' 재료 원가표');
 $('paper').replaceChildren(svg);
}
$('print').onclick=()=>{
 if(!current)return;
 printPage(current);$('preview').hidden=false;$('preview').scrollTop=0;
 document.body.classList.add('previewing');$('goPrint').focus();
};
$('exitPrint').onclick=()=>{$('preview').hidden=true;document.body.classList.remove('previewing');$('print').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('preview').hidden)$('exitPrint').click()});
$('goPrint').onclick=()=>window.print();
window.addEventListener('beforeprint',()=>{if(current)printPage(current)});
