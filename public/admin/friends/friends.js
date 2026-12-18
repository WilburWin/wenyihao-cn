const $=id=>document.getElementById(id);
const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
let password='',issued=null,items=[],offset=0,timeout,request=null;
function notice(text,error=false){$('notice').textContent=text;$('notice').classList.toggle('error',error);}
function setBusy(busy){for(const button of $('manager').querySelectorAll('button:not(#logout):not(#dismiss)'))button.disabled=busy;}
function syncHours(){for(const b of $('presets').children)b.setAttribute('aria-pressed',String(b.value===$('duration').value));const custom=$('duration').value==='custom';$('hours-field').hidden=$('hours').disabled=!custom;}
function render(){
  const now=Date.now()+offset;
  items=items.filter(row=>row.until>now);
  if(issued&&!items.some(row=>row.id===issued.id))issued=null;
  $('issued').hidden=!issued;$('code').textContent=issued?.code||'';
  $('expiration').textContent=issued?`北京时间 ${date.format(issued.until)} 到期`:'';
  $('count').textContent=items.length;
  $('rows').replaceChildren();
  if(!items.length)$('rows').textContent='暂无有效的临时访问码。';
  for(const row of items){
    const li=document.createElement('li'),label=document.createElement('div'),expiry=document.createElement('small'),button=document.createElement('button');
    label.textContent=`${row.label||'未备注'} · 尾号 ${row.suffix}`;
    expiry.textContent=`${date.format(row.until)} 到期`;label.append(expiry);
    button.type='button';button.textContent='撤销';button.setAttribute('aria-label',`撤销尾号 ${row.suffix}`);
    button.onclick=()=>{if(confirm(`确定撤销尾号 ${row.suffix} 的访问码？`))manage('revoke',{id:row.id});};
    li.append(label,button);$('rows').append(li);
  }
  setBusy(!!request);
}
function logout(){
  clearTimeout(timeout);request?.abort();request=null;password='';issued=null;items=[];
  $('manage').reset();syncHours();$('password').value='';$('password').disabled=false;$('password-field').hidden=false;
  $('active').hidden=$('logout').hidden=true;$('list').textContent='查看有效码';render();notice('');
}
async function manage(action,body={}){
  if(request)return;
  const key=password||$('password').value;
  if(!key){$('password').reportValidity();return;}
  const controller=request=new AbortController();setBusy(true);notice('正在处理…');
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch('/api/tools/friend-codes/'+action,{method:'POST',headers:{Authorization:'Bearer '+encodeURIComponent(key),'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',signal:controller.signal});
    const data=await response.json();if(request!==controller)return;
    if(!response.ok){if(response.status===401)logout();notice(data.message||'请求失败。',true);return;}
    password=key;$('password').value='';$('password').disabled=true;$('password-field').hidden=true;
    $('logout').hidden=$('active').hidden=false;$('list').textContent='刷新列表';
    clearTimeout(timeout);timeout=setTimeout(()=>{logout();notice('已自动退出，请重新输入管理密码。');},600000);
    items=data.items;offset=data.now-Date.now();
    if(data.issued){issued=data.issued;$('label').value='';}
    render();notice(action==='create'?'已生成，复制后即可发给朋友。':action==='revoke'?'已撤销。':'列表已更新。');
    if(data.issued)$('issued').scrollIntoView({block:'nearest'});
  }catch{if(request===controller)notice('未收到服务器确认，请先刷新列表核对。',true);}
  finally{clearTimeout(timer);if(request===controller){request=null;setBusy(false);}}
}
async function copy(share){
  if(!issued||issued.until<=Date.now()+offset){render();notice('访问码已过期。',true);return;}
  const text=share?`打开 ${location.origin}/tools/ ，点击「朋友入口」。\n访问码：${issued.code}\n北京时间 ${date.format(issued.until)} 前有效，请勿转发。`:issued.code;
  try{await navigator.clipboard.writeText(text);notice(share?'分享文案已复制。':'访问码已复制。');}
  catch{notice('浏览器未允许复制，请选中访问码手动复制。',true);}
}
for(const option of $('duration').options){
  const button=document.createElement('button');button.type='button';button.value=option.value;
  button.textContent=option.value==='custom'?'自定义':option.text;
  button.onclick=()=>{$('duration').value=option.value;syncHours();if(option.value==='custom')$('hours').focus();};
  $('presets').append(button);
}
$('duration').parentElement.hidden=true;
$('presets').insertAdjacentText('beforebegin','有效时长');
$('duration').onchange=syncHours;
$('manage').onsubmit=event=>{event.preventDefault();manage('create',{hours:Number($('duration').value==='custom'?$('hours').value:$('duration').value),label:$('label').value.trim()});};
$('list').onclick=()=>manage('list');$('logout').onclick=logout;
$('copy').onclick=()=>copy(false);$('share').onclick=()=>copy(true);
window.addEventListener('pagehide',logout);
setInterval(()=>{if(items.some(row=>row.until<=Date.now()+offset))render();},1000);
syncHours();
