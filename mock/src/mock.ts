// @ts-nocheck -- a throwaway mock: made-up content, nothing saved, no real chats read.
import getStroke from '../../hooks/vendor/perfect-freehand'
const $=(s,r=document)=>r.querySelector(s), H=['yellow','green','pink','blue','orange'], INK=['#17263f','#1f49b6','#d1344f','#1c7c4a','#c2620c']
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const APPS=['Claude Code','Codex','T3 Code','Antigravity']
let id=0;const pg=(title,items=[],extra={})=>({id:++id,title,items,stickies:[],strokes:[],...extra})
const hl=(text,color,app,when,why='',chat=0)=>({k:'hl',text,color,app,when,why,chat}), tx=text=>({k:'tx',text})
const books=[
 {name:'Side projects',c:'#2f7f86',sections:[
  {name:'Bus tracker',c:'#ffd24a',pages:[
   pg('Making arrival times honest',[
    hl('Show a range when the last GPS ping is older than two minutes. A single number looks more certain than it is.','yellow','Codex','Mon 21 Dec','This is the whole idea. Put it on the first screen.',1),
    hl('Cache the route shapes on the phone; they change a few times a year.','green','Claude Code','Sun 20 Dec','',0),
    tx('Ask two drivers how often the tracker drops near the flyover.')],
    {stickies:[{x:596,y:372,color:'pink',text:'Try it on route 14 first'}],demo:true}),
   pg('Offline maps',[hl('Vector tiles for the whole city fit in about 40 MB.','blue','T3 Code','Sat 19 Dec','',2)],{sub:1}),
   pg('Words for delays',[tx('')],{sub:1}),pg('Launch list',[tx('')])]},
  {name:'Seed library',c:'#9ad0a0',pages:[pg('Label design',[tx('')])]},
  {name:'Archive',c:'#b9c3d6',pages:[pg('Old ideas',[tx('')])]}]},
 {name:'Personal',c:'#b8455f',sections:[{name:'Reading',c:'#f5a9b8',pages:[pg('Books to finish',[tx('')])]},{name:'Home',c:'#a9d3ee',pages:[pg('Shelf measurements',[tx('')])]}]},
 {name:'Learning',c:'#d08a1d',sections:[{name:'SQL',c:'#ffc37a',pages:[pg('Window functions',[tx('')])]}]}]
const chats=[
 {app:0,title:'Route data on the phone',when:'Sun 20 Dec',msgs:[['me','What should we keep on the device?'],['bot','Cache the route shapes on the phone; they change a few times a year.\nFetch live positions every fifteen seconds while the screen is open, and stop when it closes.']]},
 {app:1,title:'Arrival time accuracy',when:'Mon 21 Dec',msgs:[['me','The arrival times are wrong when the signal drops. What do we do?'],['bot','Show a range when the last GPS ping is older than two minutes. A single number looks more certain than it is.\nUse the usual travel time for that stretch and hour to set the width of the range. When a fresh ping arrives, narrow it again.\nDo not hide the bus. People at the stop would rather see “6 to 11 minutes” than nothing.']]},
 {app:2,title:'Map tiles without a network',when:'Sat 19 Dec',msgs:[['me','How big is an offline map?'],['bot','Vector tiles for the whole city fit in about 40 MB.\nDownload them once over Wi-Fi and refresh monthly.']]},
 {app:3,title:'Stop names in two scripts',when:'Fri 18 Dec',msgs:[['me','Stop names overflow in Telugu.'],['bot','Let the name wrap to two lines and shrink the distance label first.\nTest with the ten longest stop names, not the average one.']]}]
const S={b:0,s:0,p:0,mode:'book',chat:1,app:-1,tool:'type',hi:'yellow',ink:INK[1],only:false,q:''}
const book=()=>books[S.b],sec=()=>book().sections[S.s],page=()=>sec().pages[S.p]
let undo=[],timer
const toast=(m,act,fn)=>{const t=$('#toast');t.innerHTML=esc(m)+(act?`<button>${act}</button>`:'');if(act)$('button',t).onclick=()=>{t.className='';fn()};t.className='on';clearTimeout(timer);timer=setTimeout(()=>t.className='',4200)}
function rail(){$('#rail').innerHTML=`<div id="brand"><i></i><span>Margin</span></div>`+books.map((b,i)=>`<button class="book" style="--c:${b.c}" data-b="${i}" aria-label="${b.name}" aria-current="${S.mode=='book'&&S.b==i}"><i></i><b style="font-weight:inherit">${b.name}</b></button>`).join('')+`<button class="quiet" id="addb">Add notebook</button><hr><button class="book" style="--c:#17263f" id="chats" aria-label="Chats" aria-current="${S.mode=='chats'}"><i></i><b style="font-weight:inherit">Chats</b></button><button class="quiet end" id="only">Just the page</button>`
 document.querySelectorAll('[data-b]').forEach(e=>e.onclick=()=>{Object.assign(S,{mode:'book',b:+e.dataset.b,s:0,p:0});draw()});$('#chats').onclick=()=>{S.mode='chats';S.tool='type';draw()}
 $('#only').onclick=()=>{S.only=true;S.mode='book';draw();toast('Everything else is hidden','Show it',()=>{S.only=false;draw()})}
 $('#addb').onclick=()=>{books.push({name:'New notebook',c:'#6b5ca5',sections:[{name:'Notes',c:'#cfc4f2',pages:[pg('First page',[tx('')])]}]});Object.assign(S,{mode:'book',b:books.length-1,s:0,p:0});draw()}}
function top(){const t=$('#top');if(S.mode=='chats'){t.innerHTML=`<div class="apps">${['All',...APPS].map((a,i)=>`<button class="ap" data-a="${i-1}" aria-selected="${S.app==i-1}">${a}</button>`).join('')}</div>`;t.querySelectorAll('.ap').forEach(e=>e.onclick=()=>{S.app=+e.dataset.a;const f=chats.findIndex(c=>S.app<0||c.app==S.app);if(S.app>=0&&chats[S.chat].app!=S.app)S.chat=f;draw()});return}
 t.innerHTML=book().sections.map((s,i)=>`<button class="tab" style="--c:${s.c}" data-s="${i}" aria-selected="${S.s==i}">${s.name}</button>`).join('')+`<input id="find" placeholder="Find" aria-label="Find in this section" value="${esc(S.q)}">`
 t.querySelectorAll('.tab').forEach(e=>e.onclick=()=>{S.s=+e.dataset.s;S.p=0;S.q='';draw()});$('#find').oninput=e=>{S.q=e.target.value;list()}}
function list(){const L=$('#pages');if(S.mode=='chats'){L.innerHTML=chats.map((c,i)=>S.app<0||c.app==S.app?`<button class="ct" data-i="${i}" aria-current="${S.chat==i}"><b>${esc(c.title)}</b><small>${APPS[c.app]}, ${c.when}</small></button>`:'').join('');L.querySelectorAll('.ct').forEach(e=>e.onclick=()=>{S.chat=+e.dataset.i;draw()});return}
 const q=S.q.toLowerCase(),hit=p=>!q||(p.title+p.items.map(x=>x.text+(x.why||'')).join(' ')).toLowerCase().includes(q);const h=sec().pages.map((p,i)=>hit(p)?`<button class="pg ${p.sub?'sub':''}" data-p="${i}" aria-current="${S.p==i}">${esc(p.title)}</button>`:'').join('')
 L.innerHTML=`<button class="add">Add page</button>`+(h||`<p class="quiet">Nothing in this section matches.</p>`);$('.add',L).onclick=()=>{sec().pages.push(pg('Untitled page',[tx('')]));S.p=sec().pages.length-1;draw();$('#page h1').focus()};L.querySelectorAll('.pg').forEach(e=>e.onclick=()=>{S.p=+e.dataset.p;draw()})}
const path=(pts,size,hi)=>{const o=getStroke(pts,{size,thinning:hi?0:.55,smoothing:.6,streamline:.5,simulatePressure:!hi});return o.length?'M'+o.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')+'Z':''}
const strokes=()=>page().strokes.map((s,i)=>`<path data-i="${i}" d="${path(s.pts,s.size,s.hi)}" fill="${s.c}" ${s.hi?'style="mix-blend-mode:multiply" opacity=".75"':''}/>`).join('')
function paper(){const D=$('#desk'),P=page();D.style.setProperty('--c',sec().c);D.innerHTML=`<div id="page"><h1 contenteditable spellcheck="false">${esc(P.title)}</h1>${P.items.map((x,i)=>x.k=='hl'?`<div class="line"><button class="src" data-i="${i}" title="Open this chat"><b>${x.app}</b>${x.when}</button><mark style="--h:var(--${x.color})">${esc(x.text)}</mark>${x.why?`<span class="why">${esc(x.why)}</span>`:''}</div>`:`<div class="line"><div contenteditable data-i="${i}">${esc(x.text)}</div></div>`).join('')}${P.stickies.map((s,i)=>`<div class="sticky" data-i="${i}" style="left:${s.x}px;top:${s.y}px;--h:var(--${s.color})"><div contenteditable spellcheck="false">${esc(s.text)}</div><button aria-label="Remove note">×</button></div>`).join('')}<svg id="ink">${strokes()}</svg></div>`
 if(P.shift){P.shift=false;const d=$('.line',D).offsetHeight+32;P.stickies.forEach(s=>s.y+=d);P.strokes.forEach(s=>s.pts.forEach(p=>p[1]+=d));return paper()}
 $('h1',D).oninput=e=>{P.title=e.target.textContent;list()};D.querySelectorAll('.line [contenteditable]').forEach(e=>e.oninput=()=>P.items[e.dataset.i].text=e.textContent)
 D.querySelectorAll('.src').forEach(e=>e.onclick=()=>{S.mode='chats';S.app=-1;S.chat=P.items[e.dataset.i].chat;S.only=false;draw()})
 D.querySelectorAll('.sticky').forEach(e=>{const s=P.stickies[e.dataset.i];$('div',e).oninput=()=>s.text=$('div',e).textContent;$('button',e).onclick=()=>{const n=P.stickies.indexOf(s);P.stickies.splice(n,1);paper();toast('Note removed','Undo',()=>{P.stickies.splice(n,0,s);paper()})}
  e.onpointerdown=v=>{if(v.target!==e)return;const x=v.clientX-s.x,y=v.clientY-s.y;e.setPointerCapture(v.pointerId);e.onpointermove=m=>{s.x=Math.max(0,m.clientX-x);s.y=Math.max(0,m.clientY-y);e.style.left=s.x+'px';e.style.top=s.y+'px'};e.onpointerup=()=>e.onpointermove=null}})
 D.className=['pen','hi','erase'].includes(S.tool)?'draw':'';const svg=$('#ink');let cur
 const at=e=>{const r=svg.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top,e.pressure||.5]}
 const rub=e=>{const el=document.elementFromPoint(e.clientX,e.clientY);if(el?.tagName=='path'&&svg.contains(el)){const s=P.strokes.splice(+el.dataset.i,1)[0];undo.push(()=>P.strokes.push(s));svg.innerHTML=strokes()}}
 svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);if(S.tool=='erase'){cur='rub';return rub(e)}cur={pts:[at(e)],hi:S.tool=='hi',size:S.tool=='hi'?20:5,c:S.tool=='hi'?`var(--${S.hi})`:S.ink};P.strokes.push(cur);const s=cur;undo.push(()=>P.strokes.splice(P.strokes.indexOf(s),1))}
 svg.onpointermove=e=>{if(!cur)return;if(cur=='rub')return rub(e);cur.pts.push(at(e));svg.innerHTML=strokes()};svg.onpointerup=()=>{cur=null;tray()}}
function chat(){const c=chats[S.chat],D=$('#desk');D.className='';D.innerHTML=`<div class="chat"><h1>${esc(c.title)}</h1><p class="meta">${APPS[c.app]}, ${c.when}<button id="back">Open in ${APPS[c.app]}</button></p>${c.msgs.map(([w,t])=>w=='me'?`<div class="me">${esc(t)}</div>`:`<div class="bot">${t.split('\n').map(p=>{let h=esc(p);for(const b of books)for(const s of b.sections)for(const g of s.pages)for(const x of g.items)if(x.k=='hl'&&x.chat==S.chat)h=h.replace(esc(x.text),m=>`<mark style="--h:var(--${x.color})">${m}</mark>`);return`<p>${h}</p>`}).join('')}</div>`).join('')}</div>`
 $('#back').onclick=()=>toast(`The real app opens ${APPS[c.app]} here`)}
function tray(){const T=$('#tray');T.style.display=S.mode=='chats'?'none':'flex';const tools=[['type','Type'],['pen','Pen'],['hi','Highlighter'],['erase','Eraser'],['note','Sticky note']]
 const col=S.tool=='pen'?INK:S.tool=='hi'?H.map(h=>`var(--${h})`):[],on=S.tool=='pen'?S.ink:`var(--${S.hi})`
 T.innerHTML=tools.map(([k,n])=>`<button class="t" data-t="${k}" aria-pressed="${S.tool==k}">${n}</button>`+(k==S.tool&&col.length?`<span id="cols">${col.map((c,i)=>`<button class="dot" data-c="${i}" style="--h:${c};${S.tool=='pen'?'border-color:#8fa0ba':''}" aria-label="${S.tool=='pen'?['Black','Blue','Red','Green','Orange'][i]:H[i]}" aria-pressed="${c==on}"></button>`).join('')}</span>`:'')).join('')+(undo.length?`<button class="t" id="un">Undo</button>`:'')
 T.querySelectorAll('[data-t]').forEach(e=>e.onclick=()=>{if(e.dataset.t=='note'){S.tool='type';const N=page().stickies,q={x:596,y:([...document.querySelectorAll('.line')].pop()?.offsetTop||100)+66,color:H[N.length%5],text:''};while(N.some(o=>Math.abs(o.x-q.x)<190&&Math.abs(o.y-q.y)<135))q.x>230?q.x-=200:(q.x=596,q.y+=140);N.push(q);draw();[...document.querySelectorAll('.sticky div')].pop().focus()}else{S.tool=e.dataset.t;draw()}})
 T.querySelectorAll('[data-c]').forEach(e=>e.onclick=()=>{S.tool=='pen'?S.ink=INK[e.dataset.c]:S.hi=H[e.dataset.c];tray()});if($('#un'))$('#un').onclick=()=>{undo.pop()();draw()}
 const r=$('#desk').getBoundingClientRect();T.style.left=Math.max(6,r.left+(r.width-T.offsetWidth)/2)+'px'}
function draw(){document.body.className=S.only?'only':'';$('#app').className=S.mode=='chats'?'chats':'';rail();top();list();S.mode=='chats'?chat():paper();tray()}
const pop=$('#pop');document.addEventListener('pointerup',e=>{if(pop.contains(e.target))return;setTimeout(()=>{const g=getSelection(),t=String(g).trim();if(S.mode!='chats'||!t||!g.anchorNode?.parentElement?.closest('.bot'))return pop.style.display='none';const r=g.getRangeAt(0).getBoundingClientRect();pop.innerHTML=H.map(h=>`<button class="dot" data-h="${h}" style="--h:var(--${h})" aria-label="Highlight ${h}"></button>`).join('');pop.style.display='flex';pop.style.left=r.left+'px';pop.style.top=Math.min(innerHeight-60,r.bottom+9)+'px'
 pop.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{const c=chats[S.chat];page().items.unshift(hl(t,b.dataset.h,APPS[c.app],c.when,'',S.chat));page().shift=true;pop.style.display='none';g.removeAllRanges();chat();toast(`Kept in ${page().title}`,'See it',()=>{S.mode='book';draw()})})},0)})
addEventListener('keydown',e=>{if(e.key=='Escape'&&S.only){S.only=false;draw()}});addEventListener('resize',tray)
// a drawn arrow and underline so the first page shows what the pens do
{const p=books[0].sections[0].pages[0],a=[];for(let i=0;i<=26;i++){const t=i/26;a.push([584-96*t,428-14*Math.sin(t*3)-88*t,.5])}p.strokes.push({pts:a,size:5,c:INK[2]},{pts:[[482,360,.5],[484,350,.5],[487,340,.5],[498,342,.5],[509,347,.5]],size:5,c:INK[2]})}
draw()
