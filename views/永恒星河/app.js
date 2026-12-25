"use strict";
const types={conversation_summary:"对话回忆",bot_observed_activity:"日常观察",self_action:"行动记录",
  bot_detail_fragment:"生活片段",assertion:"事实记录",photo_generation:"照片记忆",persona_life:"生活轨迹",
  user_preference:"个人偏好",image_observation:"图像印象",tool_memory:"工具记忆",proactive_message:"主动联系",
  bot_daily_diary:"日记",core_memory:"核心记忆",user_profile:"人物画像",explicit_memory:"指定记忆",
  bot_window_snapshot:"时段回顾",bot_schedule_reconciliation:"日程回顾",
  companion_note:"陪伴笔记",relationship_claim:"关系记录",qzone_action:"空间动态"};
const states={active:"有效",retained:"独立留存",archived:"已归档",superseded:"已替代",expired:"已过期"};
const title=p=>types[p.kind]||"记忆片段";
const placeholder=body=>/^bot personal archive reference \[[^\]]+\]$/i.test(body.trim());
const datetime=t=>new Date(t*1000).toLocaleString("zh-CN",{hour12:false});
const day=p=>/^\d{4}-\d\d-\d\d/.test(p.born)?p.born.slice(0,10):"";
const info=p=>(day(p)||"日期未知")+"  ·  "+states[p.state]+"  ·  重要度 "+Math.round(p.weight*100)+"%";
const article=$("article"),aside=$("aside"),tip=$("#tip"),range=$("#date"),query=$("#query");
let rows=[],visible=[],dates=[],mode="all",known=null,selection=null,requestId=0,term="",seq=0,timeout;
let hovering=null,timer,limit=60;
function add(tag,text,cls="",parent=article){
  const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node;
}
async function api(op,params={}){
  const bridge=window.AstrBotPluginView||window.AstrBotPluginPage;
  if(!bridge)throw Error("请从 AstrBot 管理面板打开永恒星河");
  let deadline;
  const send=async()=>{
    if(bridge.ready)await bridge.ready();
    return bridge.apiPost("page/galaxy",{op,...params});
  };
  let result;
  try{
    result=await Promise.race([send(),new Promise((_,reject)=>{
      deadline=setTimeout(()=>reject(Error("面板连接超时")),15000);
    })]);
  }finally{clearTimeout(deadline)}
  if(typeof result==="string")result=JSON.parse(result);
  if(!result||result.status==="error")throw Error(result?.message||"无法连接星图");
  return result.data??result;
}
function notice(message){
  $("#notice").textContent=message;$("#notice").hidden=!message;
}
let closeTimer, savedScroll=0, fromResults=false;
function closePanel(){
  if(aside.hidden||aside.classList.contains("leaving"))return;
  selection=null;seq++;sky.select(null);document.body.classList.remove("reading");
  aside.inert=true;aside.classList.add("leaving");
  closeTimer=setTimeout(()=>{
    aside.hidden=true;aside.classList.remove("leaving","panel-in");article.replaceChildren();
  },sky.reduced?0:200);
}
function showPanel(name){
  clearTimeout(closeTimer);
  const opening=aside.hidden||aside.inert;
  document.body.classList.add("reading");
  $("#section").textContent=name;aside.inert=false;aside.hidden=false;
  if(document.activeElement===query)query.blur();
  aside.classList.remove("leaving");
  aside.classList.toggle("panel-in",opening);
  article.replaceChildren();article.scrollTop=0;
  article.classList.remove("reveal");sky.onHover(null);
}
function list(more=false,restore=false){
  const count=restore?Math.max(60,limit):60;
  if(!more){
    ++seq;selection=null;sky.select(null);
    showPanel("记忆列表 · "+visible.length.toLocaleString());limit=0;
  }
  $("#more")?.remove();
  const slice=visible.slice(limit,limit+count);
  for(const p of slice){
    const b=add("button",(p.weight>=.8?"✦  ":"·  ")+title(p),"item"+(p.weight>=.8?" rare":""));
    add("span",info(p),"",b);
    b.onclick=()=>{savedScroll=article.scrollTop;detail(p,true)};
  }
  limit+=slice.length;
  if(limit<visible.length){const b=add("button","查看更多");b.id="more";b.onclick=()=>list(true)}
  if(!limit)add("p","当前筛选没有匹配的记忆。");
  if(restore)article.scrollTop=savedScroll;
}
// Only display intact source sentences. Prefer search matches, explicit preferences
// and commitments; fall back to the original when extraction adds no value.
function excerpts(body){
  if(body.length<=96)return [];
  const sentences=body.match(/[^。！？!?\n]+[。！？!?]*[”’」』]?/gu)||[];
  const needle=term.toLowerCase();
  const options=[...new Set(sentences.map(s=>s.trim()))].map((s,i)=>({
    s,i,score:(needle&&s.toLowerCase().includes(needle)?20:0)
      +(/记得|约好|希望|喜欢|不想|第一次|重要|特别|决定|约定|答应|在意|偏好|计划|最爱|提醒/.test(s)?4:0)
      +(i===0?2:0)+(s.length<70?1:0)
  })).filter(({s})=>s.length>=8&&s.length<=128);
  const chosen=options.sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,body.length>260?3:2);
  if(!chosen.length||chosen.reduce((n,x)=>n+x.s.length,0)>.84*body.length)return [];
  return chosen.sort((a,b)=>a.i-b.i).map(x=>x.s);
}
function paragraph(parent,s){
  const p=add("p","","",parent);
  if(!term){p.textContent=s;return}
  const re=new RegExp(term.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"),"giu");
  let start=0;
  for(const m of s.matchAll(re)){
    p.append(s.slice(start,m.index));add("mark",m[0],"",p);start=m.index+m[0].length;
  }
  p.append(s.slice(start));
}
function content(data){
  if(!data.body?.trim()||placeholder(data.body)){
    add("p","这条记录暂时没有可读的摘要。","meta");return;
  }
  const parts=data.body.split(/\r?\n\r?\n/);
  const plan=data.kind==="bot_detail_fragment"&&/^计划( · |$)/.test(parts[0]);
  if(plan)add("div",parts.shift()+" · 未确认完成","plan");
  const body=parts.join("\n\n").trim();
  if(!body)return;
  const points=excerpts(body);
  const box=add("section","","digest");
  add("h3",points.length?"记忆要点 · 原文摘录":data.kind.startsWith("bot_")?"个人档案 · 摘要":"记忆原文","",box);
  for(const s of points.length?points:[body])paragraph(box,s);
  if(points.length){
    const all=add("details","");
    add("summary","展开全文 · "+body.length+" 字","",all);
    paragraph(all,body);
    all.open=!!term&&body.toLowerCase().includes(term.toLowerCase())&&!box.querySelector("mark");
    all.ontoggle=()=>all.querySelector("summary").textContent=all.open?"收起全文":"展开全文 · "+body.length+" 字";
  }
}
function adjacent(dir){
  const i=visible.findIndex(row=>row.id===selection);
  if(i>=0&&visible[i+dir])detail(visible[i+dir],fromResults);
}
function navigation(){
  article.querySelector(".nav")?.remove();
  const nav=add("div","","nav"),i=visible.findIndex(row=>row.id===selection);
  article.prepend(nav);
  add("button",fromResults?"‹ 返回列表":"记忆列表","",nav).onclick=()=>list(false,fromResults);
  add("span",(i+1).toLocaleString()+" / "+visible.length.toLocaleString(),"",nav);
  for(const dir of [-1,1]){
    const b=add("button",dir===1?"下一颗":"上一颗","",nav);
    b.disabled=!visible[i+dir];b.onclick=()=>adjacent(dir);
  }
}
async function detail(p,fromList=false){
  if(!p){closePanel();return}
  if(document.body.classList.contains("zen"))return;
  const ticket=++seq;
  fromResults=fromList;selection=p.id;showPanel("星辰详情");sky.focus(p);
  navigation();
  const loading=add("p","正在读取记忆…","meta");
  try{
    const data=await api("detail",{id:p.id});
    if(ticket!==seq)return;
    loading.remove();article.classList.add("reveal");
    add("h2",(data.weight>=.8?"✦ ":"")+title(data));add("div",info(data),"meta");
    content(data);
    add("div","首次收录于 "+datetime(data.seen),"meta");
    data.history=(data.history||[]).filter(v=>!placeholder(v.body));
    if(data.history.length){
      const d=add("details","");
      add("summary","历史版本 · "+data.history.length,"",d);
      for(const old of data.history){
        add("div",datetime(old.saved)+"  ·  "+Math.round(old.weight*100)+"%","meta",d);
        add("p",old.body,"",d);
      }
    }
    const remove=add("button","移除银河副本","danger");
    remove.onclick=()=>{
      remove.remove();
      add("p","这会永久移除这颗星和全部历史版本，并阻止同一编号再次收录。原插件记录不受影响。","meta");
      const yes=add("button","确认永久移除","danger");
      const no=add("button","取消");
      no.onclick=()=>detail(p,fromList);
      yes.onclick=async()=>{
        yes.disabled=no.disabled=true;
        try{
          const r=await api("forget",{id:p.id,confirm:p.id,token:data.token});
          if(!r.removed)throw Error();
          if(ticket===seq)closePanel();
          rows=rows.filter(s=>s.id!==p.id);render();refresh();
        }catch{if(ticket===seq){add("p","移除失败，请重新打开星辰。");no.disabled=false}}
      };
      article.scrollTop=article.scrollHeight;
    };
  }catch{if(ticket===seq){loading.remove();add("p","暂时无法打开这颗星，请重新登录面板或稍后重试。","meta")}}
}
function render(newIds){
  const until=dates[+range.value],previous=visible;
  range.style.setProperty("--progress",100*(dates.length?+range.value/dates.length:1)+"%");
  range.setAttribute("aria-valuetext",until||"至今");
  $("#until").textContent=until||"至今";
  visible=rows.filter(p=>(!until||day(p)&&day(p)<=until)&&
    (mode==="all"||mode==="bright"&&p.weight>=.8||mode==="old"&&p.state!=="active"));
  $("#count").textContent=visible.length.toLocaleString();
  $("#caption").textContent=(term?"匹配的星辰":"记忆星辰")+"  ·  "+visible.filter(p=>p.weight>=.8).length.toLocaleString()+" 颗珍贵";
  const changed=previous.length!==visible.length||visible.some((p,i)=>{
    const q=previous[i];return q.id!==p.id||q.weight!==p.weight||q.born!==p.born||q.kind!==p.kind||q.state!==p.state;
  });
  if(changed){
    sky.set(visible,newIds);
    if(selection){
      if(visible.some(p=>p.id===selection))navigation();else closePanel();
    }else if(!aside.hidden&&!aside.inert)list();
  }
  notice(visible.length?"":term||mode!=="all"||until?"没有匹配的记忆，试试切换筛选条件":"等待首次收录");
}
async function refresh(){
  const ticket=++requestId,q=query.value.trim();
  try{
    const data=await api("list",{q});
    if(ticket!==requestId)return;
    const name=String(data.title||"").trim();
    const size=Array.from(name).length;
    $("h1").textContent=name||"记忆星河";
    $("h1").style.fontSize=size>5?"clamp(17px, 4vw, 22px)":"";
    $("#enter-label").textContent=name?"进入"+name+"的记忆":"进入记忆星河";
    const oldDate=term===q?dates[+range.value]:null;
    const newIds=new Set();
    if(!q){
      if(known)for(const p of data.stars)if(!known.has(p.id))newIds.add(p.id);
      known=new Set(data.stars.map(p=>p.id));
    }
    if(term!==q&&selection)closePanel();
    term=q;rows=data.stars;
    dates=[...new Set(rows.map(day).filter(Boolean))].sort();
    const months=$("#months");
    months.replaceChildren();
    let labelAt=-1;
    dates.forEach((value,i)=>{
      if(i&&dates[i-1].slice(0,7)===value.slice(0,7))return;
      const position=i/dates.length;
      if(position-labelAt<(innerWidth<720?.31:.19)||position>.94)return;
      const tick=add("span",Number(value.slice(5,7))+"月","",months);
      tick.style.left=(position*100)+"%";labelAt=position;
    });
    range.max=dates.length;
    range.value=dates.includes(oldDate)?dates.indexOf(oldDate):dates.length;
    $("#status").textContent=(data.online?"已同步 ":"同步暂停 ")+(data.sync?new Date(data.sync*1000).toTimeString().slice(0,8):"");
    $(".indicator").classList.toggle("online",!!data.online);
    render(newIds);
    const problem={
      checking:"正在识别本机记忆库…",
      missing:"等待「我会牢牢记住你」创建数据库。请在同一 AstrBot 实例中安装并启用该插件。",
      incompatible:"记忆表结构不兼容，已暂停收录。请检查记忆插件版本。",
      unavailable:"数据库暂不可读，请检查文件权限或稍后重试。",
      failed:"暂时无法收录，请检查记忆库格式。"
    }[data.source_status]||"暂时无法读取记忆库。";
    const retry=problem+" 每 "+(data.interval||30)+" 秒自动重试。";
    $("#status").title=data.online?"已连接本机「我会牢牢记住你」":retry;
    if(!data.online&&!rows.length)notice(retry);
    if(data.online&&!term&&!rows.length)notice("已连接「我会牢牢记住你」，等待可收录的记忆。");
  }catch{
    if(ticket!==requestId)return;
    $(".indicator").classList.remove("online");$("#status").textContent="连接中断";
    rows=[];visible=[];sky.set([]);closePanel();sky.onHover(null);
    $("#count").textContent="—";$("#caption").textContent="等待重新连接";
    notice("请从已登录的 AstrBot 管理员面板打开永恒星河");
  }
}
sky.onSelect=p=>detail(p);
sky.onHover=(p,x,y)=>{
  if(!p||document.body.classList.contains("zen")){
    hovering=null;tip.hidden=true;clearTimeout(timer);return;
  }
  if(hovering!==p.id){
    hovering=p.id;clearTimeout(timer);tip.hidden=false;
    tip.textContent=title(p)+"\n"+info(p);
    timer=setTimeout(async()=>{
      try{
        const d=await api("detail",{id:p.id});
        if(hovering===p.id&&!placeholder(d.body))tip.textContent+="\n"+d.body.slice(0,60)+(d.body.length>60?"…":"");
      }catch{}
    },420);
  }
  tip.style.left=Math.max(4,Math.min(x+15,innerWidth-305))+"px";
  tip.style.top=Math.max(4,Math.min(y+16,innerHeight-180))+"px";
};
$("#results").onclick=async()=>{
  if(term!==query.value.trim()){clearTimeout(timeout);await refresh()}
  list();
};
$("#close").onclick=closePanel;
query.oninput=()=>{clearTimeout(timeout);requestId++;timeout=setTimeout(refresh,300)};
query.onkeydown=e=>{if(e.key==="Enter"){clearTimeout(timeout);refresh().then(()=>list())}};
for(const b of document.querySelectorAll("[data-mode]"))b.onclick=()=>{
  for(const btn of document.querySelectorAll("[data-mode]")){
    btn.classList.toggle("on",btn===b);btn.setAttribute("aria-pressed",btn===b);
  }
  $(".modes").style.setProperty("--pos",["all","bright","old"].indexOf(b.dataset.mode));
  mode=b.dataset.mode;render();
};
range.oninput=()=>render();
function zen(on){
  closePanel();sky.onHover(null);document.body.classList.toggle("zen",on);
  $("#zen").setAttribute("aria-label",on?"退出沉浸模式":"进入沉浸模式");
}
$("#zen").onclick=()=>zen(!document.body.classList.contains("zen"));
window.addEventListener("keydown",e=>{
  if(e.key==="Escape")zen(false);
  if(selection&&!e.target.matches("input,select")&&["ArrowLeft","ArrowRight"].includes(e.key)){
    e.preventDefault();adjacent(e.key==="ArrowLeft"?-1:1);
  }
});
window.addEventListener("pageshow",()=>refresh());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
setInterval(()=>{if(!document.hidden)refresh()},30000);
