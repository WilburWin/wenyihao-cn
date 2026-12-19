// Local service tiers. Names are for operator reconciliation, never proof of purchase.
export const filePackage=Object.freeze({priceCents:50,name:'五毛cmd服务包'});
const sharePackages=[
  {maxBytes:50e9,priceCents:100,name:'1元cmd服务包'},
  {maxBytes:500e9,priceCents:200,name:'2元cmd服务包'},
  {maxBytes:1000e9,priceCents:300,name:'3元cmd服务包'},
  {maxBytes:null,priceCents:500,name:'5元cmd服务包'}
].map(Object.freeze);
export const sharePricing=sharePackages.map(({maxBytes,priceCents})=>({maxBytes,priceCents}));

function sharePackage(size){
  if(!Number.isSafeInteger(size)||size<0)throw Object.assign(Error('链接文件总大小无效。'),{status:502});
  return sharePackages.find(item=>item.maxBytes===null||size<=item.maxBytes);
}

export function sharePrice(size){return sharePackage(size).priceCents;}

// Only accept a server-priced order, never a browser-supplied product or amount.
export function orderPackage({kind,size,fileCount,amountCents}){
  if(!['file','share','selection'].includes(kind)||
    (kind!=='file'&&(!Number.isSafeInteger(fileCount)||fileCount<1)))throw Error('订单文件范围无效。');
  const single=kind==='file'||(kind==='selection'&&fileCount===1);
  const item=single?filePackage:sharePackage(size);
  if(item.priceCents!==amountCents)throw Object.assign(Error('订单金额与服务包不符，请重新核价。'),{status:409});
  return item;
}
