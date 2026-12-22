const $=id=>document.getElementById(id), fmt=(v,n=0)=>v==null?'—':v.toLocaleString('ko-KR',{maximumFractionDigits:n}),won=v=>v==null?'—':fmt(v)+'원',pct=v=>v==null?'—':fmt(v,2)+'%';
const cats=['카츠','소스 카츠','파스타','사이드','소스','반찬','에이드','하이볼','배민','배민1','요기요','요기패스','쿠팡이츠'];
const palette=['#f3bd64','#729ef3','#50c7b0','#be98ed','#ec8671','#94bb68','#81c7ea','#d877a5'];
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
   const res=await fetch('/api',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,rev,menu:removed.has(m)?null:{...content,id}})});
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
  if(!list.length)return;
  if(!q&&(i===0||i===8))root.append(el('div',i?'배달 플랫폼':'매장 메뉴','navlabel'));
  const open=q||expanded===c;
  const b=button('',()=>{expanded=open&&!q?'':c;$('search').value='';nav();if(expanded)root.querySelector('[aria-expanded=true]')?.scrollIntoView({block:'nearest',inline:'start'})},'navrow'+(current?.cat===c?' active':''));
  b.append(el('span',c),el('small',list.length),el('span',open?'⌄':'›'));b.lastChild.style.marginRight='0';b.setAttribute('aria-expanded',!!open);root.append(b);
  if(open)for(const m of list){
   const entry=button('',()=>choose(m),'item'+(current===m?' selected':''));
   entry.append(el('span',m.name),el('small',pct(calc(m).percent)));root.append(entry);
  }
 });
 if(!root.children.length)root.append(el('small','검색 결과가 없습니다.'));
}
function choose(m){
 current=m;expanded=m?.cat;undo=[];$('search').value='';$('main').hidden=!m;$('empty').hidden=!!m;
 nav();if(!m)return;localStorage.setItem('last',m.id);draw();
}
function draw(){
 $('title').textContent=current.name;$('category').textContent=current.cat+'  /  직영';
 for(const k of ['price','target','notes'])$(k).value=current[k];
 $('undo').disabled=!undo.length;
 const body=$('body');body.replaceChildren();
 current.rows.forEach((r,i)=>{
  const tr=body.insertRow(),cell=()=>tr.insertCell();
  function input(k,label){
   const x=el('input');x.setAttribute('aria-label',(r.name||'새 재료')+' '+label);
   if(k!=='name'){x.type='number';x.step='any';if(k!=='qty')x.min=0}
   x.value=r[k];if(k==='qty'&&String(r[k]).length>9)x.value=+r[k].toFixed(6);
   x.onfocus=()=>{x.select()};let fresh=true;x.onblur=()=>{fresh=true};
   x.oninput=()=>{if(fresh){remember();fresh=false}r[k]=k==='name'?x.value:+x.value;update();if(x.validity.rangeUnderflow){status('음수는 사용량에만 입력하세요.',true);return} mark()};
   x.onchange=()=>{if(k!=='name'&&k!=='qty'&&r[k]<0){r[k]=0;x.value=0;update();mark()}};
   return x;
  }
  const first=cell();first.append(input('name',r.group?'구분':'재료명'));
  if(r.group){
   tr.className='group';first.colSpan=6;
   const add=button('＋ 재료',()=>insert(false,i+1));first.append(add);first.firstChild.style.display='inline-block';cell().className='subtotal';
  }else{
   cell().append(input('weight','구입량'));cell().append(input('loss','손실량'));cell();
   const price=cell();if(r.rate!=null){const wrap=el('div','','rate');wrap.append(input('rate','판매가 대비 수수료율'),'%');price.append(wrap);price.title='판매가에 적용하는 수수료율'}else price.append(input('price','구입가'));
   cell();cell().append(input('qty','사용량'));cell();
  }
  const remove=button('×',()=>{if(r.name&&!confirm(r.name+(r.group?' 구분만 삭제할까요?':' 항목을 삭제할까요?')))return;remember();current.rows.splice(i,1);draw();mark()});remove.title='삭제';remove.setAttribute('aria-label',r.name+' 삭제');cell().append(remove);
 });
 update();
}
function insert(group,i=current.rows.length){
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
 const gap=c.percent-m.target;
 $('difference').textContent=c.percent==null?(c.bad?'입력값 확인':'판매가 미설정'):'목표 '+pct(m.target)+' · '+(gap>0?'+':'')+fmt(gap,2)+'%p';
 $('profit').textContent=won(m.price&&!c.bad?m.price-t:null);
 $('goal').textContent=won(c.bad?null:c.goal);$('apply').disabled=!c.goal||c.bad;$('suggest').textContent=won(c.bad?null:t*3.3);
 const parts=c.parts.filter(p=>p.value!==0).sort((a,b)=>b.value-a.value);
 const positive=parts.reduce((s,p)=>s+Math.max(0,p.value),0);let start=0,stops=[];
 $('parts').replaceChildren();
 parts.forEach((p,i)=>{
  const col=p.value<0?'var(--red)':palette[i%palette.length],end=start+Math.max(0,p.value)/(positive||1)*100;
  if(end>start)stops.push(col+' '+start+'% '+end+'%');start=end;
  const line=el('div','','legend'),dot=el('i');dot.style.background=col;
  line.append(dot,el('span',p.name),el('b',won(p.value)));$('parts').append(line);
 });
 $('ring').style.background=stops.length?'conic-gradient('+stops.join(',')+')':'var(--line)';
 if(parts.some(p=>p.value<0))$('parts').append(el('small','차감액은 합계에만 반영됩니다.'));
 nav();
}
for(const k of ['price','target','notes']){
 const x=$(k);let fresh=true;x.onfocus=()=>{fresh=true;if(k!=='notes')x.select()};
 x.oninput=()=>{if(k!=='notes'&&(!x.checkValidity()||(!x.value&&k==='target')))return;if(fresh){remember();fresh=false}current[k]=k==='notes'?x.value:+x.value;update();mark()};
 x.onblur=()=>{x.value=current[k]};
}
$('add').onclick=()=>insert(false);$('group').onclick=()=>insert(true);
$('apply').onclick=()=>{remember();current.price=calc(current).goal;draw();mark()};
$('undo').onclick=()=>{const prev=undo.pop();if(prev){const {rev,changed}=current;Object.assign(current,prev,{rev,changed});draw();mark()}};
$('rename').onclick=()=>{const name=prompt('메뉴명',current.name)?.trim();if(name){remember();current.name=name;draw();mark()}};
function create(m){const menu={...m,id:crypto.randomUUID(),rev:0};menus.push(menu);choose(menu);mark()}
$('copy').onclick=()=>{const name=prompt('복제할 메뉴명',current.name+' 복사본')?.trim();if(name)create({...structuredClone(current),name})};
$('remove').onclick=()=>{if(!confirm(current.name+(admin?' 메뉴와 재료를 삭제할까요? 되돌릴 수 없습니다.':' 메뉴를 임시 화면에서 제거할까요?')))return;const m=current;menus=menus.filter(x=>x!==m);removed.add(m);mark(m);choose(menus.find(x=>x.cat===m.cat)||menus[0])};
for(const cat of cats)$('cat').add(new Option(cat,cat));
$('new').onclick=()=>{$('name').value='';$('cat').value=current?.cat||cats[0];$('dialog').showModal();$('name').focus()};
$('cancel').onclick=()=>$('dialog').close();
$('create').onsubmit=e=>{e.preventDefault();const name=$('name').value.trim();if(!name)return;create({cat:$('cat').value,name,price:0,target:35,rows:[{name:'',weight:1,loss:0,qty:1,price:0}],notes:''});$('dialog').close()};
$('search').oninput=nav;
function theme(light){document.documentElement.classList.toggle('light',light);$('theme').textContent=light?'☾':'☀';localStorage.setItem('theme',light?'light':'dark')}
theme(localStorage.getItem('theme')==='light');$('theme').onclick=()=>theme(!document.documentElement.classList.contains('light'));
$('print').onclick=()=>window.print();
$('backup').onclick=()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(menus,null,2)],{type:'application/json'}));a.download='헤세드-원가표-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('new').disabled=$('backup').disabled=true;
Promise.all([fetch('/api').then(r=>r.json()),fetch('/account').then(r=>r.json()).catch(()=>({admin:false}))]).then(([data,account])=>{
 admin=account.admin===true;
 $('login').hidden=admin;$('logout').hidden=!admin;
 menus=data;choose(menus.find(x=>x.id===localStorage.getItem('last'))||menus[0]);status(admin?'Admin · 자동 저장':location.search.includes('signin=')?'로그인 확인 필요 · 임시 계산':'공개 보기 · 변경은 임시 적용');$('new').disabled=$('backup').disabled=false}).catch(()=>status('데이터를 불러오지 못했습니다. 새로고침해 주세요.',true));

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
