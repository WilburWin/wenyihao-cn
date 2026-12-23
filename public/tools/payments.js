import {initWebCheckout,openWebCheckout} from './web-checkout.js?v=wxonly1';
import {showWorkspace,showTask,setBusy} from './workspace.js?v=wxonly1';
const $=id=>document.getElementById(id);
const mobileDevice=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const trialRequested=new URL(location.href).searchParams.get('wxpay')==='trial';
const miniHelp='请在微信搜索「异号工具箱」小程序，粘贴原链接、选择文件并付款。付款后在电脑点击「扫码同步」，用小程序「下载任务」里的「同步到电脑」扫码。';
const unavailable=()=>isTrial()&&mobileDevice()?'微信扫码联调请在电脑浏览器打开此链接。':'下载服务未连接，请点击“重新连接服务”后重试。';
let version='',callbacks={},file=null,guestRequest=null;
// A saved trial link follows the public checkout once the server switches to release.
const isTrial=()=>version==='trial'&&trialRequested;
const canPreview=()=>version==='release'||(version==='trial'&&(!trialRequested||!mobileDevice()));
const canScan=()=>!mobileDevice()&&(version==='release'||isTrial());
const money=value=>'¥'+(value/100).toFixed(2);
const rootFor=path=>/^\/链接导入\/share-[a-f0-9]{12}(?=\/|$)/.exec(path||'')?.[0];
const status=text=>{$('payment-status').textContent=text;};
async function api(action,body={}){
 const response=await fetch('/api/tools/payments/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(action==='quote'?195000:30000)});
 const data=await response.json();if(!response.ok)throw Object.assign(Error(data.message||'订单请求失败。'),{status:response.status});return data;
}
export async function copyOrderId(id,feedback='download-order-copy-status'){
 try{
  try{await navigator.clipboard.writeText(id);}catch{
   const field=document.createElement('textarea'),previous=document.activeElement;field.value=id;field.readOnly=true;field.style.cssText='position:fixed;left:-9999px;top:0';
   (previous?.closest('dialog')||document.body).append(field);field.select();
   try{if(!document.execCommand('copy'))throw Error();}finally{field.remove();previous?.focus({preventScroll:true});}
  }
  $(feedback).textContent='订单号已复制。';
 }catch{$(feedback).textContent='复制失败，请选中订单号手动复制。';}
}
export function clearPaymentSelection(){
 file=null;
 for(const id of ['payment-checkout','wx-order','paid-sync','retry-quote'])$(id).hidden=true;
}
export async function choosePaidSelection(path,rules){
 const root=rootFor(path);
 if(!root)throw Error('请先解析一条分享链接。');
 clearPaymentSelection();
 const chosen={path:root,rules:structuredClone(rules??[{path:root,selected:true}])};
 file=chosen;
 $('payment-file').textContent='正在统计链接内的文件…';
 $('checkout-price-label').textContent=canScan()?'勾选文件下载授权':'预计费用';
 $('checkout-amount').textContent='核价中…';
 status('正在核对所选文件和金额，此时不会收费。');
 showTask('payment');
 try{
  const {quote}=await api('quote',chosen);
  if(file!==chosen)return;
  if(!Number.isInteger(quote.fileCount)||quote.fileCount<1||quote.fileCount>50000)throw Error('请选择 1 至 50,000 个文件。');
  const size=(quote.size/1e9).toLocaleString('zh-CN',{maximumFractionDigits:3});
  $('payment-file').textContent=quote.name;
  $('checkout-amount').textContent=money(quote.priceCents);
  $('file-selection-summary').textContent='已选 '+quote.fileCount+' 个文件 · '+size+' GB';
  chosen.quote=quote;
  if(canScan()){
   $('wx-order').textContent='微信扫码支付 · '+money(quote.priceCents);
   $('wx-order').hidden=false;
   status((isTrial()?'体验版使用真实支付。':'')+'用微信扫一扫打开「异号工具箱」，核对电脑编号和金额。付款后本页自动显示下载任务。');
  }else{
   status('网页勾选仅用于估价，不会同步到小程序。'+miniHelp);
   $('paid-sync').hidden=mobileDevice();
  }
 }catch(error){if(file===chosen){$('checkout-amount').textContent='—';status(error.message+' 可重新核价，此时不会收费。');$('retry-quote').hidden=false;}}
}
export async function startPaidSession(){
 if(!canPreview())throw Error(unavailable());
 if(guestRequest)return guestRequest;
 setBusy('session',true);guestRequest=api('session').then(()=>callbacks.onGuest());
 try{return await guestRequest;}finally{guestRequest=null;setBusy('session',false);}
}
export async function initPayments(options){
 callbacks=options;
 $('guest-start').addEventListener('click',()=>{showWorkspace('import');$('share-input').focus();});
 initWebCheckout(data=>{
   callbacks.onTask(data);
   $('wx-order').hidden=true;
   status('微信已确认付款，请前往下载文件保存任务。');
 });
 $('wx-order').addEventListener('click',()=>{
  if(file?.quote&&canScan())openWebCheckout(file.quote,version);
 });
 $('retry-quote').addEventListener('click',()=>{if(file)choosePaidSelection(file.path,file.rules);});
 for(const id of ['paid-sync','orders-sync'])$(id).addEventListener('click',()=>$('mini-pair').click());
 $('orders-sync').hidden=mobileDevice();
 const loadSettings=async()=>{
  $('payment-config-retry').hidden=true;
  try{
   const response=await fetch('/api/tools/payments/config',{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error();
   version=(await response.json()).wechat;
  }catch{version='';}
  $('guest-start').disabled=!canPreview();
  $('guest-start').textContent=canPreview()?'粘贴链接开始 →':'等待重新连接';
  $('payment-config-retry').hidden=canPreview()||(isTrial()&&mobileDevice());
  $('payment-availability').textContent=!canPreview()?unavailable()+' 朋友访问码仍可使用。':
   canScan()?(isTrial()?'微信扫码联调 · 异号工具箱体验版使用真实支付':'使用微信扫码打开「异号工具箱」完成支付。'):
   '网页可预览文件和价格。'+miniHelp;
 };
 $('payment-config-retry').addEventListener('click',loadSettings);
 return loadSettings();
}
