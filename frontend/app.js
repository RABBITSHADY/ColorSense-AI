import {report} from './report.js'
import {docs, solutions} from './docs.js'
const $=s=>document.querySelector(s), main=$('main'),mode=document.documentElement.dataset.mode
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let cases=[], route='', gen=0, key='', urls=[], round=[], ix=0, votes=[], flipped=false, split=false, vote='', locked=false
const pct=p=>(100*p).toFixed(2)+'%'
const choice=x=>x==='tie'?'平局':'版本 '+x
const resetUrls=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}
const object=f=>{const u=URL.createObjectURL(f);urls.push(u);return u}
function error(e){const el=$('#error')||main;el.textContent=e.message||e;el.scrollIntoView({block:'nearest'})}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
async function read(url,opt={}){
 const res=await fetch(url,{signal:AbortSignal.timeout(35000),...opt})
 if(!res.ok){const d=await res.json().catch(()=>({}));throw Error([res.status,d.detail||'资源暂不可用，请重试',d.request_id].join(' '))}
 return res
}
async function status(){
 if(mode==='static')return false
 let ok=false
 try{ok=(await (await read('api/ready',{signal:AbortSignal.timeout(2500)})).json()).ready}catch{}
 $('#state').textContent=ok?'实时服务就绪':'实时服务离线'
 $('.live').classList.toggle('online',ok)
 return ok
}
function slider(a,b,caption=''){
 return `<figure class="photo"><img src="${b}" alt="版本 B"><img class="front" src="${a}" alt="版本 A"><span class="tag">A</span><span class="tagb">B</span><div class="divider"></div>${caption?`<figcaption>${caption}</figcaption>`:''}<input type="range" min="1" max="99" value="50" aria-label="拖动对比两版色温"></figure>`
}
main.addEventListener('input',e=>{if(e.target.type==='range')e.target.parentNode.style.setProperty('--x',e.target.value+'%')})
main.addEventListener('click',e=>{
 const z=e.target.closest('[data-zoom]')
 if(z){$('dialog img').src=z.dataset.zoom;$('dialog').showModal()}
})
$('dialog .close').onclick=()=>$('dialog').close()
function home(){
 let c=cases[0]
 main.innerHTML=`<div class="hero"><div><div class="eyebrow">智能图像色温评估平台</div><h1>同一幅画面，<br>你选<strong>哪种色温？</strong></h1><p>并排比较两版调色，先选出更喜欢的一张，再看 AI 的选择。让每一次选片都有记录可查。</p><div class="row"><a class="btn primary" href="#play">开始偏好对比　→</a><a class="btn" href="#video">▷　观看演示</a></div></div>${slider(c.image_a,c.image_b,'山谷晨曦　 /　拖动分隔线查看冷暖变化')}</div>
 <div class="between"><h2>从一组照片开始</h2><a href="#play">全部 ${cases.length} 组案例　→</a></div>
 <div class="gallery">${[1,4,5,3].map(i=>`<a href="#play/${i}" class="thumb"><img src="${cases[i].image_a}" alt="${cases[i].title}"><span class="between">${cases[i].title}<small>${cases[i].category}</small></span></a>`).join('')}</div>
 <section class="section"><h2>从个人偏好到团队复核</h2><div class="cards steps">${[['选取同场景版本','使用预评估案例，或在授权环境上传两张图片和一条共同描述。'],['比较偏好','切换并排和滑动模式，查看图对内原始分数与偏好概率。'],['留存评估记录','下载 PDF，或在私有工作台分批处理并导出表格供人工复核。']].map(([t,p])=>`<article><h3>${t}</h3><p>${p}</p></article>`).join('')}</div></section>${solutions()}
 <section class="section"><div class="cols"><div><h2>公开案例与私有推理</h2><p>案例体验读取模型的预先评估结果，无需启动推理服务。自有图片可在授权工作台中通过同源接口提交给 CPU 模型。</p><div class="row"><a href="#api">开发者中心 →</a><a href="#live">实时推理 →</a><a href="#help">帮助中心 →</a></div></div><div><h2>接入现有图片管理系统</h2><p>通过 REST API 或 Python SDK 提交图像对，按请求编号追踪结果。支持原生部署和容器化方案。</p><a href="#project">GitHub 项目与部署说明 ↗</a></div></div></section>`
}
function result(c,extra=''){
 const source=c.source==='live'?'实时推理 · '+c.inference_ms+' ms':'当前结果来自模型对该案例的预先评估。'
 return `<section class="summary" id="result"><div class="between"><h2>AI 偏好　${choice(c.winner)}</h2><button id="report">下载 PDF 报告 ↓</button></div><p>${extra}${source}</p><div class="between metrics"><b>A　${pct(c.probability_a)}</b><b>B　${pct(c.probability_b)}</b></div><div class="track"><div style="width:${100*c.probability_a}%"></div></div><div class="between code">${['a','b'].map(k=>`<span>原始分 ${c['score_'+k].toPrecision(7)}</span>`).join('')}</div>
 <p>图对偏好概率仅用于本次比较，未经人群选择率校准。原始分不适用于跨场景排名。请人工复核。</p><small>${c.model}　${c.request_id||c.id}　未提供人工标注</small></section>`
}
function bindReport(c){
 $('#report').onclick=async e=>{let b=e.currentTarget;b.disabled=true;try{download(await report(c),(c.id||c.request_id)+'.pdf')}catch{error('报告生成失败，请检查图像后重试。')}finally{b.disabled=false}}
}
function frame(src,k){
 return `<div class="frame"><img src="${src}" alt="候选 ${k}"><span class="tag">${k}</span><button type="button" class="zoom" data-zoom="${src}" aria-label="放大 ${k}">放大 ↗</button></div>`
}
function startRound(cat='全部',index=0){
 round=cases.filter(c=>cat==='全部'||c.category===cat)
 round=round.slice(index).concat(round.slice(0,index))
 ix=0;votes=[];next(cat)
}
function next(cat){flipped=Math.random()<.5;locked=false;vote='';split=false;show(cat)}
function show(cat){
 const orig=round[ix], c=flipped?{...orig,...orig.reverse,image_a:orig.image_b,image_b:orig.image_a,id:orig.id+'-R'}:orig
 main.innerHTML=`<div class="between"><div><div class="eyebrow">案例体验　 /　预先评估　 ${ix+1} / ${round.length}</div><h1>你的审美偏好与 AI 一致吗？</h1></div><select id="category" aria-label="选择分类">${['全部',...new Set(cases.map(c=>c.category))].map(k=>`<option ${k===cat?'selected':''}>${k}</option>`).join('')}</select></div>
 <p class="between"><span>${c.title}　 /　${c.description}</span><span class="row"><button id="split" class="mini">${split?'并排查看':'滑动对比'}</button><button id="swap" class="mini" ${locked?'disabled':''}>⇄ 交换</button></span></p>
 <div class="pairs">${split?slider(c.image_a,c.image_b):''}${['A','B'].map(k=>`<div>${split?'':frame(c['image_'+k.toLowerCase()],k)}<button class="choice ${vote===k?'selected':''}" aria-pressed="${vote===k}" ${locked?'disabled':''} data-vote="${k}">${vote===k?'✓ 已选 ':'我选 '}${k}</button></div>`).join('')}</div>
 <div id="error" role="alert" class="error"></div>${locked?result(c,'你选了 '+vote+'，与 AI '+(vote===c.winner?'一致':'有分歧')+'。')+
 `<div class="between notice">本轮一致 ${votes.filter(x=>x.match).length} / ${votes.length}<button class="primary" id="next">${ix+1<round.length?'下一组 →':'生成总结'}</button><button id="finish">查看本轮总结</button></div>`:
 `<div class="between"><span class="muted">先选 A 或 B，个人选择只在本页保留。</span><button class="primary" id="reveal" ${vote?'':'disabled'}>查看 AI 选择 →</button></div>`
 }<small>摄影　${c.credit}　<a href="${c.origin}" target="_blank" rel="noreferrer">${c.license} ↗</a>　同一原图的两种模拟调色</small>`
 $('#category').onchange=e=>startRound(e.target.value)
 $('#split').onclick=()=>{split=!split;show(cat)}
 $('#swap').onclick=()=>{flipped=!flipped;vote='';show(cat)}
 if(!locked){
 document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=()=>{vote=b.dataset.vote;show(cat);$('#reveal').focus({preventScroll:true})})
 $('#reveal').onclick=()=>{if(!vote)return;locked=true;votes.push({id:c.id,title:c.title,vote,winner:c.winner,match:vote===c.winner});show(cat);$('#result').scrollIntoView({block:'nearest'})}
 }else{
 bindReport(c);$('#finish').onclick=finish
 $('#next').onclick=()=>{if(++ix===round.length)return finish();next(cat);scrollTo(0,0)}
 }
}
function finish(){
 const count=votes.filter(v=>v.match).length
 main.innerHTML=`<div class="eyebrow">本轮偏好总结</div><h1>${votes.length} 组照片中，你和 AI 有 ${count} 次选择相同</h1><p>只统计本轮所选版本。图对及顺序会影响结果，请勿用作审美能力或性格测评。</p><table><tr><th>场景</th><th>你</th><th>AI</th><th>一致</th></tr>${votes.map(v=>`<tr><td>${v.title}　${v.id}</td><td>${v.vote}</td><td>${v.winner}</td><td>${v.match?'是':'否'}</td></tr>`).join('')}</table><p class="row"><button id="again">再试一轮</button><button id="save">保存记录</button></p>`
 $('#again').onclick=()=>startRound()
 $('#save').onclick=()=>download(new Blob([JSON.stringify(votes,null,2)]),'preferences.json')
 scrollTo(0,0)
}
async function live(batch=false){
 if(mode==='static'){
 main.innerHTML=`<div class="eyebrow">案例服务可用　 /　实时入口未配置</div><h1>在授权工作台评估自己的照片</h1><article><p>此页面只提供预先评估的案例，不会连接你的设备或上传文件。实时演示期间，请从演示人提供的临时链接进入，输入单独收到的访问码。</p><p>准备两张同场景 JPEG 或 PNG，每张不超过 5 MiB、1600 万像素。请勿提交敏感图像。</p><div class="row"><a class="btn primary" href="#play">体验真实案例</a><a href="#video">观看演示 →</a></div></article>`;return}
 if(batch&&mode==='guest')return live()
 const current=gen
 main.innerHTML=`<div class="between"><h1>${batch?'批量评估':'实时图像对评估'}</h1><div class="row"><a href="#play">案例体验</a>${mode==='live'?`<a href="#${batch?'live':'batch'}">${batch?'单组评估':'批量评估'} →</a>`:''}</div></div><p>每张静态 JPEG / PNG ≤ 5 MiB、1600 万像素。仅提交有权使用的图片，服务器处理后清理原图。${mode==='guest'?'临时代理转发，访客共享 3 次/分钟、20 次/日。':'本机模式，每批最多 3 组。'}</p>
 <div class="row"><input type="password" autocomplete="off" id="key" placeholder="临时访问码" aria-label="访问码"><button id="example">载入案例</button><span id="health">正在检查服务…</span></div><div id="groups"></div><div id="error" class="error" role="alert"></div><div class="row">${batch?'<button id="add">＋ 添加一组</button>':'<button id="slide">滑动对比</button>'}<button class="primary" id="submit">开始评估 →</button><button id="clear">重置</button></div><div id="output"></div>`
 $('#key').value=key
 $('#key').oninput=e=>key=e.target.value.trim()
 let entries=[],busy=false,last=[],index=0
 const auth=()=>({Authorization:'Bearer '+key})
 function clear(){ $('#output').replaceChildren();$('#error').textContent='';last=[] }
 function draw(){
 $('#groups').innerHTML=entries.map((x,i)=>`<div class="pairs">${['a','b'].map(k=>`<div>${x[k]?frame(x[k].url,k.toUpperCase()):`<label class="drop">＋ 拖入或选择图片 ${k.toUpperCase()}<input type="file" aria-label="上传 ${k}" data-i="${i}" data-k="${k}" accept="image/jpeg,image/png"></label>`}${x[k]?`<button class="mini" data-remove="${i}${k}">移除 ${k.toUpperCase()}</button>`:''}</div>`).join('')}</div>
 <div class="between"><label for="desc${i}">${i+1}　共同场景描述</label><div class="row"><button class="mini" data-swap="${i}">⇄ 交换</button>${entries.length>1?`<button class="mini" data-del="${i}">删除组</button>`:''}</div></div><textarea id="desc${i}" data-desc="${i}" rows="2" maxlength="500" placeholder="简要描述共同主体、场景和光线">${safe(x.d)}</textarea>`).join('')
 for(const el of document.querySelectorAll('[data-desc]'))el.oninput=()=>{entries[+el.dataset.desc].d=el.value;clear()}
 for(const el of document.querySelectorAll('[data-swap]'))el.onclick=()=>{let x=entries[el.dataset.swap];[x.a,x.b]=[x.b,x.a];clear();draw()}
 for(const el of document.querySelectorAll('[data-del]'))el.onclick=()=>{entries.splice(+el.dataset.del,1);clear();draw()}
 for(const el of document.querySelectorAll('[data-remove]'))el.onclick=()=>{const [i,k]=el.dataset.remove;URL.revokeObjectURL(entries[i][k].url);entries[i][k]=null;clear();draw()}
 for(const el of document.querySelectorAll('input[type=file]')){
  const x=entries[el.dataset.i],k=el.dataset.k
  async function pick(files){
   if(busy)return
   clear()
   const f=files[0];el.value=''
   if(files.length!==1||!f||!['image/jpeg','image/png'].includes(f.type)||!f.size||f.size>5242880)return error('请选择一张不超过 5 MiB 的 JPEG 或 PNG。')
   const img=new Image();img.src=object(f)
   try{await img.decode();if(img.naturalWidth*img.naturalHeight>16000000)throw Error()
    if(gen===current&&!busy){x[k]={file:f,url:img.src};clear();draw()}}catch{error('图片损坏或像素超出限制。')}
  }
  el.onchange=()=>pick([...el.files])
  el.parentNode.ondragover=e=>e.preventDefault()
  el.parentNode.ondrop=e=>{e.preventDefault();pick([...e.dataTransfer.files])}
 }
 if(batch)$('#add').disabled=entries.length>=3
 }
 function lock(value){
 busy=value;$('#groups').inert=value;$('#submit').textContent=value?'正在评估…':'开始评估 →'
 for(let el of document.querySelectorAll('#key,#example,#submit,#clear,#slide,#add'))el.disabled=value||el.id==='add'&&entries.length>=3
 }
 $('#example').onclick=async()=>{
  if(busy)return;clear();lock(true)
  try{
   const list=[]
   for(let c of cases.slice(0,batch?2:1)){
    let x={d:c.description}
    for(let k of ['a','b']){let url=c['image_'+k];let blob=await (await read(url)).blob();x[k]={file:new File([blob],k+'.jpg',{type:'image/jpeg'}),url}}
    list.push(x)
   }
   if(gen===current){resetUrls();entries=list;draw()}
  }catch{if(gen===current)error('案例载入失败，请重试。')}finally{if(gen===current)lock(false)}
 }
 $('#clear').onclick=()=>{resetUrls();clear();entries=[{d:''}];draw()}
 $('#clear').click()
 if(batch)$('#add').onclick=()=>{if(entries.length<3){entries.push({d:''});clear();draw()}}
 else $('#slide').onclick=()=>{const x=entries[0];if(x.a&&x.b)$('#output').innerHTML=slider(x.a.url,x.b.url);else error('请先载入两张图。')}
 async function send(list){
 if(!key)return error('请先填写访问码。')
 const form=new FormData()
 for(let x of list){
  if(!x.a||!x.b||!x.d.trim())return error('请为每组补齐两张图片和一条场景描述。')
  for(let k of ['a','b'])form.append('image_'+k,x[k].file,'input')
  form.append('description',x.d.trim())
 }
 clear();lock(true)
 try{
 const d=await (await read('api/v1/'+(batch?'batch':'compare'),{method:'POST',headers:auth(),body:form})).json()
 if(current!==gen)return
 if(!batch){
 const x=list[0],c={...d,image_a:x.a.url,image_b:x.b.url,description:x.d.trim()}
 $('#output').innerHTML=result(c)+`<details><summary>查看 API 返回</summary><pre>${safe(JSON.stringify(d,null,2))}</pre></details>`;bindReport(c)
 }else{
 const url='api/v1/tasks/'+d.task_id
 let t
 for(let i=0;i<200;i++){
 t=await (await read(url,{headers:auth()})).json()
 if(current!==gen)return
 $('#output').textContent='已处理 '+t.results.length+' / '+t.total
 if(t.status==='done')break
 await new Promise(done=>setTimeout(done,500))
 }
 if(t.status!=='done')throw Error('等待任务超时')
 const render=(filter='全部')=>{
 $('#output').innerHTML=`<article><h2>成功 ${t.success} 组，失败 ${t.failed} 组</h2><p>实时推理　${t.task_id}</p><div class="row"><select id="filter" aria-label="筛选状态">${['全部','成功','失败'].map(k=>`<option ${k===filter?'selected':''}>${k}</option>`).join('')}</select><button id="retry" ${t.failed?'':'disabled'}>重试失败组</button><button data-format="csv">导出 CSV</button><button data-format="xlsx">导出 Excel</button></div><div class="scroll"><table><tr><th>序号</th><th>状态</th><th>AI 偏好</th><th>A 概率</th><th>耗时 ms</th></tr>${t.results.filter(r=>filter==='全部'||(r.status==='ok')===(filter==='成功')).map(r=>`<tr><td>${entries.indexOf(list[r.index-1])+1}</td><td>${r.code||'成功'}</td><td>${r.winner||'—'}</td><td>${r.status==='ok'?pct(r.probability_a):'—'}</td><td>${r.inference_ms??'—'}</td></tr>`).join('')}</table></div></article>`
 $('#filter').onchange=e=>render(e.target.value)
 $('#retry').onclick=()=>send(t.results.filter(x=>x.status!=='ok').map(r=>list[r.index-1]))
 document.querySelectorAll('[data-format]').forEach(b=>b.onclick=async()=>{try{let ext=b.dataset.format;download(await(await read(url+'?format='+ext,{headers:auth()})).blob(),'ColorSense.'+ext)}catch(e){error(e)}})
 }
 render()
 }
 $('#output').scrollIntoView({block:'nearest'})
 }catch(e){if(current===gen){error(e.name==='TimeoutError'?'等待服务超时，请稍后重试。':e instanceof TypeError?'无法连接服务，请检查网络或切换案例体验。':e);status()}}
 finally{if(current===gen)lock(false)}
 }
 $('#submit').onclick=()=>send(entries)
 const ok=await status()
 if(current===gen)$('#health').textContent=ok?'已就绪':'服务离线，请切换案例体验'
}
async function go(){
 const id=++gen;resetUrls();scrollTo(0,0)
 const [r,sub]=(location.hash.slice(1)||'home').split('/');route=r
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+route))
 if(!cases.length)cases=await(await read('cases.json')).json()
 if(id!==gen)return
 if(r==='home')home()
 else if(r==='play')startRound('全部',Number(sub)||0)
 else if(r==='live'||r==='batch')await live(r==='batch')
 else main.innerHTML=await docs(r,sub,mode,cases)
}
function routeChange(){go().catch(()=>{main.innerHTML='<p role="alert">页面载入失败，请刷新重试或返回首页。</p>'})}
window.addEventListener('hashchange',routeChange)
routeChange();status()
