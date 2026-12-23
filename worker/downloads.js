import {grantAllows} from './file-manifests.js';
// Metadata-only bridge. This service must never fetch or relay file contents.
import {xpayPush,reconcileXpay,paidSelection,webVersion} from './mini-xpay.js';
import {miniRequest} from './mini-tools.js';
import {ToolPayments} from './tool-payments.js';
import {issueDownloadTask,readDownloadTask} from './download-tasks.js';
import {ToolFeedback} from './tool-feedback.js';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
const IMPORT_ERRORS={
  SHARE_INVALID:'请使用百度网盘 /s/ 分享链接或 share/init 链接。',
  SHARE_CODE_INVALID:'分享提取码不正确，请检查后重试。',SHARE_CODE_REQUIRED:'该分享需要四位提取码。',
  SHARE_UNAVAILABLE:'无法读取分享，链接可能已失效或不可访问。',SHARE_VERIFICATION_REQUIRED:'百度要求额外验证，请在百度网盘检查分享后再试。',
  SHARE_RATE_LIMITED:'百度暂时限制了请求，请稍后再试。',SHARE_TOO_MANY_FILES:'分享根目录超过 100 项，请使用范围更小的分享。',SHARE_SCAN_LIMIT:'暂时无法完整统计此链接，请缩小分享范围或稍后再试，未创建收费订单。',
  IMPORT_NOT_CONFIGURED:'站长尚未配置分享文件服务。',IMPORT_AUTH_EXPIRED:'网盘授权已失效或缺少权限，请联系站长更新授权。',
  IMPORT_DIRECTORY_FAILED:'无法准备文件目录，请联系站长检查授权和网盘空间。',IMPORT_QUOTA_EXCEEDED:'百度网盘空间或文件处理额度不足。',
  IMPORT_BUSY:'另一个文件任务正在处理，请稍后再试。',IMPORT_PENDING:'上一次文件准备结果尚待确认，请稍后重试；无需重复提交。',
  IMPORT_STATE_UNAVAILABLE:'文件处理记录暂时不可用，请联系站长检查服务。',IMPORT_FAILED:'百度未能准备好文件，请稍后重试或检查分享。'
};
export async function equalSecret(a,b){
  if(!a||!b)return false;
  const hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  const [x,y]=await Promise.all([hash(a),hash(b)]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
const codePrefix='friend-code:';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function digestKey(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function createCode(){
  const raw=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>alphabet[n%32]).join('');
  return raw.match(/.{4}/g).join('-');
}
export function safePath(value){
  if(typeof value!=='string'||value.length>1024||!value.startsWith('/')||/[\\\x00-\x1f\x7f%]/.test(value)||value.split('/').some(x=>x==='.'||x==='..')||value.includes('//'))throw Error('文件路径无效。');
  return value.length>1?value.replace(/\/$/,''):value;
}
export function safeDownload(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!['baidupcs.com','baidu.com'].some(h=>u.hostname.endsWith('.'+h))||[...u.searchParams.keys()].some(k=>/^(access_token|refresh_token|bduss|sessdata)$/i.test(k)))throw Error('下载地址未通过校验。');
  return u.href;
}
export async function downloadRequest(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/_backend/'))return new Response('Not found',{status:404});
  if(url.pathname==='/api/tools/agent-release'){
    if(request.method!=='GET'||!await equalSecret(request.headers.get('Authorization'),env.DOWNLOAD_BRIDGE_KEY?`Bearer ${env.DOWNLOAD_BRIDGE_KEY}`:''))return reply({message:'无权访问。'},403);
    const manifest=await env.ASSETS.fetch(new Request(new URL('/_backend/manifest.json',url)));
    const code=await env.ASSETS.fetch(new Request(new URL('/_backend/download-agent.mjs',url)));
    if(!manifest.ok||!code.ok)return reply({message:'服务版本未就绪。'},503);
    return reply({...await manifest.json(),source:await code.text()});
  }
  return env.DOWNLOADS.get(env.DOWNLOADS.idFromName('share-library'),{locationHint:'apac'}).fetch(request);
}
export class DownloadBridge{
  constructor(ctx,env){this.ctx=ctx;this.env=env;this.pending=new Map();
    if(typeof WebSocketRequestResponsePair!=='undefined')ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
  }
  payments(){return new ToolPayments({storage:this.ctx.storage,env:this.env,callAgent:message=>message.action==='bundle-files'?this.inventoryPage(message):this.agent(message),safePath,safeDownload});}
  importFailure(error){
    if(error.message==='Agent offline')return {status:503,message:'下载服务暂未连接，请稍后再试。'};
    if(error.message==='Agent timeout')return {status:504,message:'网盘服务响应超时，请稍后重试。'};
    if(Object.hasOwn(IMPORT_ERRORS,error.code))return {status:['IMPORT_PENDING','IMPORT_BUSY'].includes(error.code)?409:502,code:error.code,message:IMPORT_ERRORS[error.code]};
  }
  agentOnline(){return this.ctx.getWebSockets().some(w=>w.readyState===1);}
  // The agent accepts three simultaneous operations. Reserve a slot for links/imports.
  inventoryActive=0;
  inventoryWaiting=[];
  async inventoryPage(message){
    if(this.inventoryActive<2)this.inventoryActive++;
    else{
      if(this.inventoryWaiting.length>=48)throw Error('Agent timeout');
      await new Promise(resolve=>this.inventoryWaiting.push(resolve));
    }
    try{return await this.agent(message);}
    finally{
      const next=this.inventoryWaiting.shift();
      if(next)next();else this.inventoryActive--;
    }
  }
  agent(message){
    const ws=this.ctx.getWebSockets().find(w=>w.readyState===1);
    if(!ws)return Promise.reject(Error('Agent offline'));
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('Agent timeout'));},['import','inventory'].includes(message.action)?90000:20000);
      this.pending.set(id,{resolve,reject,timer});
      try{ws.send(JSON.stringify({id,...message}));}catch(error){clearTimeout(timer);this.pending.delete(id);reject(error);}
    });
  }
  async activeCode(id){
    const row=await this.ctx.storage.get(codePrefix+id);
    return row?.until>Date.now()?row:null;
  }
  async manageCodes(request){
    if(request.method!=='POST')return reply({message:'请使用 POST。'},405);
    const url=new URL(request.url);
    if(request.headers.get('Origin')!==url.origin||(this.env.GAME_SITE_ORIGIN&&url.origin!==this.env.GAME_SITE_ORIGIN))return reply({message:'来源验证失败。'},403);
    const secret=this.env.TOOLS_FRIEND_ADMIN_PASSWORD;
    if(!secret||[this.env.DOWNLOAD_ACCESS_CODE,this.env.DOWNLOAD_BRIDGE_KEY,this.env.TOOLS_FEEDBACK_ADMIN_KEY,this.env.TOOLS_PAYMENT_ADMIN_KEY].includes(secret))return reply({message:'尚未配置独立的访问码管理密码。'},503);
    const ip=await digestKey(request.headers.get('CF-Connecting-IP')||'local');
    const denied=await this.ctx.storage.get('friend-denied:'+ip);
    if(denied?.count>=8&&denied.until>Date.now())return reply({message:'尝试次数过多，请稍后再试。'},429);
    if(!await this.allow('friend-admin:'+ip,120))return reply({message:'请求频繁，请稍后再试。'},429);
    if(!await equalSecret(request.headers.get('Authorization'),'Bearer '+encodeURIComponent(secret))){
      await this.allow('friend-denied:'+ip,8);
      return reply({message:'管理密码不正确。'},401);
    }
    const storage=this.ctx.storage;
    if(denied)await storage.delete('friend-denied:'+ip);
    const action=url.pathname.split('/').at(-1);
    let body;
    try{
      if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||'')||Number(request.headers.get('Content-Length'))>1024)throw Error();
      const text=await request.text();if(text.length>1024)throw Error();body=JSON.parse(text);
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
    }catch{return reply({message:'请求格式有误。'},400);}
    let issued;
    if(action==='create'){
      const {hours,label=''}=body;
      if(!Number.isInteger(hours)||hours<1||hours>168||typeof label!=='string'||label.length>32)return reply({message:'请输入 1–168 的整数小时，备注最多 32 字。'},400);
      const code=createCode(),id=await digestKey(code),created=Date.now(),until=created+hours*3600000;
      await storage.put(codePrefix+id,{created,until,label:label.trim(),suffix:code.slice(-4)});
      issued={id,code,until};
    }else if(action==='revoke'){
      if(typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id))return reply({message:'访问码编号无效。'},400);
      await storage.delete(codePrefix+body.id);
    }else if(action!=='list')return reply({message:'Not found'},404);
    const rows=await storage.list({prefix:codePrefix});
    const now=Date.now(),items=[];
    for(const [key,row] of rows)if(row.until>now)items.push({id:key.slice(codePrefix.length),label:row.label,suffix:row.suffix,until:row.until,created:row.created});
    return reply({issued,items:items.sort((a,b)=>b.created-a.created),now});
  }
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(path==='/api/tools/mini/xpay-notify')return xpayPush(this,request);
    if(path.startsWith('/api/tools/mini/'))return miniRequest(this,request);
    if(path.startsWith('/api/tools/friend-codes/'))return this.manageCodes(request);
    if(path.startsWith('/api/tools/feedback/'))return new ToolFeedback({storage:this.ctx.storage,env:this.env}).handle(request);
    if(path==='/api/tools/bridge'){
      const protocols=(request.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(x=>x.trim());
      if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||protocols[0]!=='website-download-agent'||!await equalSecret(protocols[1],this.env.DOWNLOAD_BRIDGE_KEY))return reply({message:'无权访问。'},403);
      for(const old of this.ctx.getWebSockets())try{old.close(1012,'Agent replaced');}catch{}
      const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);
      return new Response(null,{status:101,webSocket:pair[0],headers:{'Sec-WebSocket-Protocol':'website-download-agent'}});
    }
    if(path==='/api/tools/downloads/file'){
      try{
        if(!['GET','HEAD'].includes(request.method))return reply({message:'下载任务无效。'},405);
        const url=new URL(request.url),grant=await readDownloadTask(this.ctx.storage,url.searchParams.get('task'));
        if(grant?.kind==='xpay'){
          const file=safePath(url.searchParams.get('path'));
          if(!grant.ref||!await grantAllows(this.ctx.storage,grant,file,url.searchParams.get('page')))return reply({message:'文件不在本次同步范围内。'},403);
          const checkPaid=async()=>{
            const paid=await paidSelection(this.ctx.storage,grant.owner,grant.order).catch(()=>null);
            return paid&&grant.until>Date.now()&&file.startsWith(paid.path+'/')?paid:null;
          };
          const paid=await checkPaid();
          if(!paid)return reply({message:'微信订单已退款或过期。'},410);
          const data=await this.agent({action:'bundle-link',path:paid.path,snapshot:paid.snapshot,filePath:file});
          if(!await checkPaid())return reply({message:'微信订单已退款或过期。'},410);
          return new Response(null,{status:302,headers:{Location:safeDownload(data.url),'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
        }
        if(!grant||grant.kind!=='friend'||(grant.permanent&&grant.permanent!==await digestKey(this.env.DOWNLOAD_ACCESS_CODE||''))||(grant.codeId&&!await this.activeCode(grant.codeId)))return reply({message:'下载任务已过期，请重新生成。'},410);
        const file=safePath(url.searchParams.get('path'));
        if(!await grantAllows(this.ctx.storage,grant,file,url.searchParams.get('page')))return reply({message:'文件不在本次同步范围内。'},403);
        if(grant.file?file!==grant.root:(file===grant.root||(grant.root!=='/'&&!file.startsWith(grant.root+'/'))))return reply({message:'文件不属于此下载任务。'},403);
        const data=await this.agent({action:'link',path:file});
        if(grant.codeId&&!await this.activeCode(grant.codeId))return reply({message:'朋友访问码已失效。'},410);
        return new Response(null,{status:302,headers:{Location:safeDownload(data.url),'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
      }catch{return reply({message:'暂时无法取得文件地址，请重新生成下载任务。'},502);}
    }
    if(path.startsWith('/api/tools/payments/')){
      // Provider callbacks have their own RSA verification and do not depend on
      // a browser Origin or visitor cookie. Other writes remain same-origin.
      if(!path.endsWith('/notify')&&!path.endsWith('/config')&&!path.endsWith('/file')){
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(request.headers.get('CF-Connecting-IP')||'local'));
        if(!await this.allow('payment-rate:'+Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join(''),360))return reply({message:'订单请求较多，请稍后重试。'},429);
      }
      return this.payments().handle(request);
    }
    if(!['/api/tools/downloads/status','/api/tools/downloads/list','/api/tools/downloads/link','/api/tools/downloads/import','/api/tools/downloads/task'].includes(path))return reply({message:'Not found'},404);
    if(request.method!=='POST')return reply({message:'请使用 POST。'},405);
    if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({message:'来源验证失败。'},403);
    const ip=request.headers.get('CF-Connecting-IP')||'local';
    const bucket='rate:'+await digestKey(ip);
    if(!await this.allow(bucket,180))return reply({message:'请求较多，请稍后再试。'},429);
    const supplied=request.headers.get('X-Download-Code')||'';
    const permanent=await equalSecret(supplied,this.env.DOWNLOAD_ACCESS_CODE);
    const code=supplied.toUpperCase();
    const codeId=!permanent&&/^[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/.test(code)?await digestKey(code):null;
    const temporary=codeId?await this.activeCode(codeId):null;
    const friend=permanent||!!temporary,payments=this.payments();
    if(supplied&&!friend)return reply({message:'访问码不正确、已过期或已撤销。'},401);
    if(!friend){
      if(!payments.cfg.configured&&!webVersion(this.env))return reply({message:'访问码不正确。'},401);
      try{await payments.buyer(request);}catch{return reply({message:'请先输入访问码或开启按次下载。'},401);}
    }
    if(path.endsWith('/status'))return reply({online:this.agentOnline()});
    if(!await this.allow('global',2000))return reply({message:'今日服务额度已用完。'},429);
    let body;
    try{
      const reader=request.body?.getReader();let text='',bytes=0;
      if(reader){const decoder=new TextDecoder();for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2048){await reader.cancel();return reply({message:'内容过长。'},413);}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
      body=JSON.parse(text);
      if(path.endsWith('/import')){
        const u=new URL(body.link);
        if(!['https:','http:'].includes(u.protocol)||!['pan.baidu.com','yun.baidu.com'].includes(u.hostname)||u.port||u.username||u.password||typeof body.code!=='string'||(body.code&&!/^[a-zA-Z0-9]{4}$/.test(body.code)))throw Error('Invalid share');
      }else body.path=safePath(body.path);
      if(body.page!==undefined&&(!Number.isInteger(body.page)||body.page<1||body.page>1000))throw Error('页码无效。');
    }catch{return reply({message:'文件路径或页码无效。'},400);}
    if(!this.agentOnline())return reply({message:'下载服务暂未连接，请稍后再试。'},503);
    if(path.endsWith('/task')){
      if(!friend)return reply({message:'请使用已购订单生成下载任务。'},403);
      const until=Math.min(Date.now()+3600000,temporary?.until??Infinity);
      const task=await issueDownloadTask(this.ctx.storage,{kind:'friend',root:body.path,file:body.kind==='file',...(temporary?{codeId}:{})},until);
      return reply({...task,path:body.path,kind:body.kind==='file'?'file':'share',endpoint:'/api/tools/downloads/file'});
    }
    const action=path.endsWith('/import')?'import':path.endsWith('/list')?'list':'link';
    if(!friend){
      if(action==='import'&&!payments.cfg.enabled&&!webVersion(this.env))return reply({message:'暂不接受新的链接请求，已购订单仍可使用。'},503);
      if(action==='link')return reply({message:'此文件需要先购买下载授权。'},402);
      if(action==='list'&&!await payments.allowed(request,body.path))return reply({message:'仅可查看当前浏览器解析过的分享文件。'},403);
    }
    try{
      const data=await this.agent(action==='import'?{action,link:body.link,code:body.code}:{action,path:body.path,page:body.page||1});
      if(temporary&&!await this.activeCode(codeId))return reply({message:'朋友访问码已失效。'},401);
      if(action==='link')data.url=safeDownload(data.url);
      if(action==='import'&&(!safePath(data.path).startsWith('/链接导入/share-')||!/^\/链接导入\/share-[a-f0-9]{12}$/.test(data.path)))throw Error('Invalid import result');
      if(action==='import'&&!friend)await payments.rememberImport(request,data.path);
      return reply(data);
    }catch(error){const {status,...body}=this.importFailure(error)||{status:502,message:'网盘服务暂时无法完成请求，请稍后重试。'};return reply(body,status);}
  }
  async allow(key,limit){
    const now=Date.now(),window=key==='global'?86400000:3600000;
    return this.ctx.storage.transaction(async txn=>{
      let row=await txn.get(key);if(!row||now>=row.until)row={count:0,until:now+window};
      if(row.count>=limit)return false;
      row.count++;await txn.put(key,row);const alarm=await txn.getAlarm?.();if(!alarm||alarm>now+3600000)await txn.setAlarm(now+3600000);return true;
    });
  }
  async alarm(){
    // Keep payment recovery running when the buyer closes the browser.
    try{try{await this.payments().reconcile();}finally{await reconcileXpay(this);}}finally{
      // Never materialize every purchased file in one alarm invocation.
      let cursor=(await this.ctx.storage.get('cleanup:cursor'))?.cursor;
      for(let batch=0;batch<32;batch++){
        const rows=await this.ctx.storage.list({limit:32,...(cursor?{startAfter:cursor}:{})});
        const expired=[];
        for(const [key,row] of rows){cursor=key;if(row.until<Date.now())expired.push(key);}
        if(expired.length)await this.ctx.storage.transaction(async tx=>{
          for(const key of expired)if((await tx.get(key))?.until<Date.now())await tx.delete(key);
        });
        if(rows.size<32){cursor=null;break;}
      }
      if(cursor){
        await this.ctx.storage.put('cleanup:cursor',{cursor});
        const next=Date.now()+60000,alarm=await this.ctx.storage.getAlarm?.();
        if(!alarm||alarm>next)await this.ctx.storage.setAlarm(next);
      }else await this.ctx.storage.delete('cleanup:cursor');
      if((await this.ctx.storage.list({limit:1})).size){const alarm=await this.ctx.storage.getAlarm?.();if(!alarm||alarm>Date.now()+3600000)await this.ctx.storage.setAlarm(Date.now()+3600000);}
    }
  }
  webSocketMessage(ws,message){
    if(typeof message!=='string'||message.length>262144)return;
    try{const data=JSON.parse(message),pending=this.pending.get(data.id);if(!pending)return;
      clearTimeout(pending.timer);this.pending.delete(data.id);data.ok?pending.resolve(data.data):pending.reject(Object.assign(Error('Upstream failed'),{code:IMPORT_ERRORS[data.error?.code]?data.error.code:undefined}));
    }catch{}
  }
  webSocketClose(ws){for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('Agent disconnected'));}this.pending.clear();try{ws.close();}catch{}}
  webSocketError(ws){this.webSocketClose(ws);}
}
