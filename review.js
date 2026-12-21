(function(){
  "use strict";
  const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
  const prefix="outfit56-public-v1",genders=["男","女","不便透露"];
  let data=null,cases=[],images={},profile=null,votes={},current=null,filtered=[],persistent=true;
  const memory=new Map();
  function read(key,fallback){try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch(_){persistent=false;return memory.has(key)?memory.get(key):fallback;}}
  function write(key,value){memory.set(key,value);try{localStorage.setItem(key,JSON.stringify(value));}catch(_){persistent=false;}}
  function validProfile(p){return p&&typeof p.id==="string"&&typeof p.name==="string"&&p.name.trim().length>0&&p.name.length<=60&&genders.includes(p.gender);}
  function storageKey(){return prefix+":"+data.batch+":"+profile.id;}
  function reviewerOrder(source,id,batch){
    let seed=2166136261;
    for(const ch of batch+"\0"+id){seed=Math.imul(seed^ch.codePointAt(0),16777619)>>>0;}
    function random(){
      seed=(seed+0x6D2B79F5)>>>0;
      let value=Math.imul(seed^(seed>>>15),1|seed);
      value^=value+Math.imul(value^(value>>>7),61|value);
      return ((value^(value>>>14))>>>0)/4294967296;
    }
    const ordered=source.slice();
    for(let i=ordered.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ordered[i],ordered[j]]=[ordered[j],ordered[i]];}
    return ordered;
  }
  function status(text,error=false){$("save-status").textContent=text;$("save-status").dataset.error=String(error);}
  function save(){write(storageKey(),{profile,votes,current});status(persistent?"已保存到本机浏览器，可导出CSV。":"当前浏览器无法持久保存，请导出CSV留存。");}
  async function load(){
    if(data)return;
    const response=await fetch("review-data.json",{cache:"no-cache"});
    if(!response.ok)throw new Error("题目加载失败，请检查网络后重试。");
    const incoming=await response.json();
    if(!incoming||!Array.isArray(incoming.cases)||incoming.cases.length!==56||!incoming.images)throw new Error("题目数据异常，请联系组织者。");
    for(const c of incoming.cases){
      if(!c.id||!c.prompt||!c.groups||!Array.isArray(c.groups.A)||!Array.isArray(c.groups.B))throw new Error("题目数据不完整，请联系组织者。");
      const keys=[...c.groups.A,...c.groups.B,...(c.context?.photos||[])];
      if(keys.some(k=>!/^images\/[a-f0-9]{64}\.(webp|jpg|png)$/.test(incoming.images[k]||"")))throw new Error("图片路径异常，请联系组织者。");
    }
    data=incoming;cases=data.cases;images=data.images;
  }
  function showLogin(){for(const id of ["review-header","review-main","review-footer"])$(id).hidden=true;$("login-panel").hidden=false;}
  function cleanVotes(value){const out={};if(!value||typeof value!=="object"||Array.isArray(value))return out;for(const c of cases){const v=value[c.id];if(v&&["A","B","tie","uncertain"].includes(v.choice))out[c.id]={choice:v.choice,note:String(v.note||""),updated_at:String(v.updated_at||"")};}return out;}
  function activate(p){
    profile=p;cases=reviewerOrder(data.cases,profile.id,data.batch);
    const saved=read(storageKey(),{});votes=cleanVotes(saved.votes);
    current=cases.some(c=>c.id===saved.current)?saved.current:cases[0].id;filtered=cases.slice();
    $("search").value="";$("state").value="all";$("reviewer-label").textContent="当前评审："+profile.name+" · "+profile.gender;
    write(prefix+":active",profile);$("login-panel").hidden=true;
    for(const id of ["review-header","review-main","review-footer"])$(id).hidden=false;
    render();status(persistent?"偏好只保存在当前浏览器，评完请导出CSV。":"浏览器无法持久保存，请导出CSV留存。");
  }
  $("login-form").addEventListener("submit",async e=>{
    e.preventDefault();const name=$("reviewer-name").value.trim(),gender=$("reviewer-gender").value;
    $("login-error").textContent="";
    if(!name||name.length>60||!genders.includes(gender)){$("login-error").textContent="请填写姓名或昵称，并选择性别。";return;}
    $("login-submit").disabled=true;$("login-submit").textContent="正在加载题目…";
    try{
      await load();const registry=read(prefix+":profiles",{}),key=JSON.stringify([name.normalize("NFKC").toLocaleLowerCase(),gender]);
      const p=validProfile(registry[key])?{...registry[key],name,gender}:{id:crypto.randomUUID(),name,gender};
      registry[key]=p;write(prefix+":profiles",registry);activate(p);
    }catch(error){$("login-error").textContent=error.message||"无法开始评审，请刷新后重试。";}
    finally{$("login-submit").disabled=false;$("login-submit").textContent="开始评审";}
  });
  $("logout").addEventListener("click",()=>{
    save();write(prefix+":active",null);profile=null;votes={};current=null;
    $("groups").replaceChildren();$("context").replaceChildren();$("question").replaceChildren();
    $("reviewer-name").value="";$("reviewer-gender").value="";$("login-error").textContent="";
    showLogin();$("reviewer-name").focus();
  });
  function renderList(){
    $("list-count").textContent=`${filtered.length} / ${cases.length}`;
    $("voted-count").textContent=cases.filter(c=>votes[c.id]?.choice).length;
    $("case-list").innerHTML=filtered.map(c=>`<button class="case-button" data-id="${c.id}" aria-current="${current===c.id}"><span class="code">${c.id}</span><span class="copy">${esc(c.prompt)}</span>${votes[c.id]?.choice?'<span class="done" aria-label="已记录">✓</span>':""}</button>`).join("");
  }
  function renderReader(){
    const c=filtered.find(c=>c.id===current);
    if(!c){$("question").innerHTML='<p class="empty">没有匹配题目。</p>';$("context").replaceChildren();$("groups").replaceChildren();$("vote-panel").hidden=true;return;}
    $("vote-panel").hidden=false;const i=filtered.indexOf(c);
    $("position").textContent=`${i+1} / ${filtered.length} · ${c.id}`;$("previous").disabled=i===0;$("next").disabled=i===filtered.length-1;
    $("question").innerHTML=`<h2>${esc(c.prompt)}</h2>`;
    const context=c.context||{},photos=context.photos||[],lines=context.lines||[];
    $("context").innerHTML=photos.length||lines.length?`<div class="context">${photos.map((key,i)=>`<figure class="context-photo"><button data-photo="${key}" data-caption="${esc(context.photo_labels?.[i]||"题目参考照片")}" aria-label="放大参考照片"><img src="${images[key]}" alt="${esc(context.photo_labels?.[i]||"题目参考照片")}"></button>${context.photo_labels?.[i]?`<figcaption>${esc(context.photo_labels[i])}</figcaption>`:""}</figure>`).join("")}<div class="context-copy"><h3>${esc(context.title||"题目参考")}</h3>${lines.map(t=>`<p>${esc(t)}</p>`).join("")}</div></div>`:"";
    $("groups").innerHTML=["A","B"].map(g=>`<section class="group" data-group="${g}"><header class="group-title"><h3>${g}组</h3></header><div class="cards" style="--columns:${c.groups[g].length}">${c.groups[g].map(key=>`<article class="image-card"><button class="image-button" data-photo="${key}" data-caption="${c.id} · ${g}组" aria-label="放大${g}组穿搭"><img src="${images[key]}" alt="${g}组穿搭图片"></button></article>`).join("")}</div></section>`).join("");
    const v=votes[c.id]||{};$("note").value=v.note||"";document.querySelectorAll("[data-vote]").forEach(b=>b.setAttribute("aria-pressed",String(v.choice===b.dataset.vote)));
  }
  function render(){if(!profile||!data)return;renderList();renderReader();}
  function filter(){const q=$("search").value.trim().toLowerCase(),state=$("state").value;filtered=cases.filter(c=>(!q||(c.id+" "+c.prompt).toLowerCase().includes(q))&&(state==="all"||(state==="voted"?votes[c.id]?.choice:!votes[c.id]?.choice)));if(!filtered.some(c=>c.id===current))current=filtered[0]?.id;render();}
  function select(id){if(!profile)return;current=id;write(storageKey(),{profile,votes,current});render();}
  function move(step){const c=filtered[filtered.findIndex(c=>c.id===current)+step];if(c)select(c.id);}
  $("search").addEventListener("input",filter);$("state").addEventListener("change",filter);
  $("case-list").addEventListener("click",e=>{const b=e.target.closest("[data-id]");if(b)select(b.dataset.id);});
  $("previous").addEventListener("click",()=>move(-1));$("next").addEventListener("click",()=>move(1));
  $("next-unvoted").addEventListener("click",()=>{const i=filtered.findIndex(c=>c.id===current),c=[...filtered.slice(i+1),...filtered.slice(0,i+1)].find(c=>!votes[c.id]?.choice);if(c)select(c.id);});
  $("vote-buttons").addEventListener("click",e=>{const b=e.target.closest("[data-vote]");if(!b||!profile||!current)return;votes[current]={choice:b.dataset.vote,note:$("note").value,updated_at:new Date().toISOString()};save();render();});
  $("note").addEventListener("input",()=>{if(!profile||!current)return;votes[current]={...votes[current],note:$("note").value,updated_at:new Date().toISOString()};save();});
  $("clear").addEventListener("click",()=>{if(!profile||!current)return;delete votes[current];save();render();});
  function download(bytes,name,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  const cell=x=>'"'+String(x??"").replace(/"/g,'""')+'"';
  $("export").addEventListener("click",()=>{if(!profile)return;const header=["batch","reviewer_id","reviewer_name","reviewer_gender","question_id","user_prompt","choice","note","updated_at"],rows=cases.filter(c=>votes[c.id]?.choice).map(c=>[data.batch,profile.id,profile.name,profile.gender,c.id,c.prompt,votes[c.id].choice,votes[c.id].note,votes[c.id].updated_at]);const name=profile.name.replace(/[\\/:*?"<>|]/g,"_");download("\ufeff"+[header,...rows].map(r=>r.map(cell).join(",")).join("\r\n"),"穿搭56题_"+name+"_偏好记录.csv","text/csv;charset=utf-8");});
  function parseCSV(text){
    text=text.replace(/^\ufeff/,"");const rows=[];let row=[],field="",quoted=false;
    for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else quoted=false;}else field+=ch;}
      else if(ch==='"'){if(field)throw new Error("CSV引号格式异常。");quoted=true;}
      else if(ch===","){row.push(field);field="";}
      else if(ch==="\r"||ch==="\n"){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(field);if(row.some(v=>v!==""))rows.push(row);row=[];field="";}
      else field+=ch;}
    if(quoted)throw new Error("CSV引号未闭合。");
    if(field||row.length){row.push(field);rows.push(row);}
    if(!rows.length)throw new Error("CSV为空。");const header=rows.shift();
    for(const key of ["batch","question_id","user_prompt","choice"])if(!header.includes(key))throw new Error("请选择本评测导出的偏好CSV。");
    return rows.map(row=>{if(row.length!==header.length)throw new Error("CSV列数不一致。");return Object.fromEntries(header.map((h,i)=>[h,row[i]]));});
  }
  $("import-votes").addEventListener("click",()=>{if(profile)$("csv-input").click();});
  $("csv-input").addEventListener("change",async e=>{
    const file=e.target.files[0];if(!file||!profile)return;const activeId=profile.id;
    try{
      const rows=parseCSV(await file.text()),incoming={},seen=new Set();
      if(!profile||profile.id!==activeId)throw new Error("评审身份已切换，请重新导入。");
      for(const r of rows){
        const c=cases.find(c=>c.id===r.question_id);
        if(r.batch!==data.batch||!c||r.user_prompt!==c.prompt)throw new Error("CSV版本或题目不匹配，请使用这56题的偏好记录。");
        if(seen.has(c.id))throw new Error("CSV中题号重复。");seen.add(c.id);
        if(r.reviewer_name&&r.reviewer_name!==profile.name)throw new Error("CSV属于其他昵称，请切换到对应评审后导入。");
        if(r.reviewer_gender&&r.reviewer_gender!==profile.gender)throw new Error("CSV评审信息不匹配，请核对性别选择。");
        if(!["A","B","tie","uncertain"].includes(r.choice))throw new Error("CSV包含无法识别的偏好。");
        incoming[c.id]={choice:r.choice,note:r.note||"",updated_at:r.updated_at||new Date().toISOString()};
      }
      Object.assign(votes,incoming);save();filter();status("已导入"+rows.length+"题评价，可继续修改和导出。");
    }catch(error){status(error.message||"导入失败，请检查CSV。",true);}
    finally{e.target.value="";}
  });
  document.addEventListener("click",e=>{const photo=e.target.closest("[data-photo]");if(photo&&profile){$("large-photo").src=images[photo.dataset.photo];$("caption").textContent=photo.dataset.caption;$("photo-dialog").showModal();}});
  $("close-photo").addEventListener("click",()=>$("photo-dialog").close());$("photo-dialog").addEventListener("click",e=>{if(e.target===$("photo-dialog"))$("photo-dialog").close();});
  document.addEventListener("keydown",e=>{if(!profile||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||$("photo-dialog").open)return;if(e.key==="ArrowRight")move(1);if(e.key==="ArrowLeft")move(-1);});
  document.addEventListener("error",e=>{if(e.target.tagName==="IMG"){e.target.alt="图片加载失败，请刷新后重试";status("图片加载失败，请检查网络后刷新。",true);}},true);
  const previous=read(prefix+":active",null);
  showLogin();
  if(validProfile(previous)){
    $("reviewer-name").value=previous.name;$("reviewer-gender").value=previous.gender;
    $("login-form").requestSubmit();
  }
})();
