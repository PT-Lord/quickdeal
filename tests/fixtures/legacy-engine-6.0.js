/* QuickDeal engine: pure functions, no UI dependencies. EUR base currency. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.QD=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const number=v=>typeof v==='number'?v:Number(String(v??'').trim().replace(',','.'));
const valid=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(number(v))&&number(v)>=0;
const n=v=>valid(v)?number(v):0;
const positive=v=>valid(v)&&n(v)>0;
const percent=v=>valid(v)&&n(v)<100;
const roundUp=v=>Math.ceil(v*100-1e-8)/100;
const roundDown=v=>Math.floor(v*100+1e-8)/100;
const terms=['EXW','FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP'];
const currencies=['EUR','USD','BRL','GBP','ZAR','CLP','PEN','MXN','COP','DOP','MAD','EGP','XOF','ARS','INR','CAD','AUD','CHF','CNY'];
const clone=x=>JSON.parse(JSON.stringify(x));
const id=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const format=(kg='',b='',p=22)=>({id:id(),kg,b,p,mode:'pallet',direct:'',avg:''});
const preset=(b,kg)=>({id:id(),name:`${b} × 22P · ${kg} kg`,formats:[format(kg,b)]});
const costs=(demo=false)=>[['Origin charges','origin',demo?500:0],['Ocean freight','freight',demo?5700:''],['Insurance','insurance',demo?100:0],['Container release','clearance',demo?1500:''],['Handling','local',demo?450:''],['Quality control','local',demo?150:''],['Inland transport','transport',demo?650:''],['Storage','local',demo?250:0]].map(([name,role,value])=>({id:id(),name,role,value,unit:'FCL',mode:'auto'}));
function product(name,emoji='📦'){return {id:id(),name,emoji,variety:name==='Mango'?'Kent':name==='Limes'?'Tahiti':name==='Avocado'?'Hass':'',loads:name==='Mango'?[preset(252,4),preset(240,4),preset(260,4)]:name==='Limes'?[preset(252,4.5),preset(240,4.5)]:[],defaults:{origin:['Mango','Limes'].includes(name)?'Brazil':'',term:'EXW',place:'',currency:'EUR',margin:10,duty:name==='Mango'?0:'',specific:0,dutyNote:'',dutyDate:'',loss:0,discount:0,deduction:0,post:0,costs:costs(name==='Mango')}}}
const line=(f,buy='')=>({id:id(),format:f,size:'Mix',buy,sell:0,bu:'box',su:'box',margin:''});
function quote(p,demo=false){const formats=clone(p.loads[0]?.formats||[format()]);return {...clone(p.defaults),pid:p.id,variety:p.variety,supplier:'',fx:p.defaults.currency==='EUR'?1:'',formats,rows:formats.map(f=>line(f.id,demo?3.5:'')),loadId:p.loads[0]?.id||'',pack:'',etd:'',eta:'',daysMin:15,daysMax:20,clearDays:2}}
function seed(){const products=[['Limes','🍋‍🟩'],['Mango','🥭'],['Avocado','🥑'],['Grapes','🍇'],['Mandarins','🍊'],['Ginger','🫚'],['Lemons','🍋'],['Oranges','🍊'],['Sweet Potato','🍠']].map(x=>product(...x));return {version:6.1,products,quote:quote(products[1],true),lang:'es'}}
function active(c,q){if(c.mode==='yes')return true;if(c.mode==='no')return false;switch(c.role){case 'origin':return ['EXW','FCA','FAS'].includes(q.term);case 'freight':return ['EXW','FCA','FAS','FOB'].includes(q.term);case 'insurance':return !['CIF','CIP'].includes(q.term);case 'clearance':return q.term!=='DDP';case 'transport':return !['DAP','DPU','DDP'].includes(q.term);case 'pre':return q.term!=='DDP';default:return true}}
const before=c=>['origin','freight','insurance','pre'].includes(c.role);
function compute(q){const fs=q.formats.map(f=>({...f,boxes:f.mode==='direct'?n(f.direct):n(f.b)*n(f.p),pallets:n(f.p)})).map(f=>({...f,weight:f.boxes*n(f.kg)}));const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0),boxes=sum(fs,'boxes'),kg=sum(fs,'weight'),pallets=sum(fs,'pallets');const fx=q.currency==='EUR'?1:n(q.fx),loss=n(q.loss)/100,discount=n(q.discount)/100,deduction=n(q.deduction)/100,margin=n(q.margin)/100,ddp=q.term==='DDP';
const errors=[];if(!fs.length||!fs.every(f=>positive(f.kg)&&Number.isInteger(f.boxes)&&f.boxes>0&&valid(f.p)&&Number.isInteger(f.pallets)&&(f.mode==='direct'||positive(f.b)&&Number.isInteger(n(f.b))&&positive(f.p))))errors.push(['load','load']);
if(!q.costs.filter(c=>active(c,q)).every(c=>valid(c.value))||q.costs.some(c=>active(c,q)&&c.unit==='Pallet'&&n(c.value)>0)&&fs.some(f=>!f.pallets))errors.push(['costs','cost']);
if(!positive(fx)||!q.currency||q.currency==='CUSTOM')errors.push(['fx','deal']);if(!ddp&&(!valid(q.duty)||!valid(q.specific)))errors.push(['duty','cost']);if(![q.loss,q.discount,q.deduction,q.margin].every(percent)||(['CPT','CIP','DAP','DPU'].includes(q.term)&&!valid(q.post)))errors.push(['percent','deal']);
const share=(c,f)=>!active(c,q)?0:n(c.value)*(c.unit==='Caja'?f.boxes:c.unit==='Kg'?f.weight:c.unit==='Pallet'?f.pallets:kg?f.weight/kg:0);
const pre=f=>q.costs.filter(before).reduce((s,c)=>s+share(c,f),0),local=f=>q.costs.filter(c=>!before(c)).reduce((s,c)=>s+share(c,f),0);
const costRows=q.costs.map(c=>({...c,active:active(c,q),total:fs.reduce((s,f)=>s+share(c,f),0)}));const expenses=sum(costRows,'total');
function parts(f,buy,unit){const goods=n(buy)*(unit==='kg'?n(f.kg):1)*fx*(1-discount),freight=pre(f)/f.boxes,destination=local(f)/f.boxes,post=['CPT','CIP','DAP','DPU'].includes(q.term)?n(q.post)*f.weight/kg/f.boxes:0,duty=ddp?0:Math.max(0,goods+freight-post)*n(q.duty)/100+n(q.specific)*f.weight/kg/f.boxes;return {goods:goods/(1-loss),freight:freight/(1-loss),destination:destination/(1-loss),duty:duty/(1-loss),total:(goods+freight+destination+duty)/(1-loss)}}
function reverse(f,target,net,unit){const allowed=net*(1-target);if(parts(f,0,unit).total>allowed)return null;let lo=0,hi=allowed/(fx*(1-discount)*(unit==='kg'?n(f.kg):1))+1;for(let i=0;i<60;i++){let mid=(lo+hi)/2;if(parts(f,mid,unit).total<=allowed)lo=mid;else hi=mid}return roundDown(lo)}
const rows=q.rows.map(r=>{const f=fs.find(x=>x.id===r.format),target=r.margin===''?margin:n(r.margin)/100,baseOK=!errors.length&&!!f&&(r.margin===''||percent(r.margin))&&(r.sell===''||valid(r.sell)),ready=baseOK&&positive(r.buy),c=ready?parts(f,r.buy,r.bu):null,unit=r.su==='kg'?n(f?.kg):1,ref=ready?roundUp(c.total/unit/(1-target)/(1-deduction)):null,auto=n(r.sell)===0,sale=auto?ref:n(r.sell),net=(sale??0)*unit*(1-deduction),max=baseOK&&!auto?reverse(f,target,net,r.bu):null;return {...r,f,target,baseOK,ready,c,ref,auto,sale,net,max,profit:ready?net-c.total:null,actual:ready&&net>0?(net-c.total)/net*100:null}});
const totals=fs.map(f=>{const rr=q.rows.filter(r=>r.format===f.id),avg=positive(f.avg),ready=!errors.length&&(avg||rr.length===1&&positive(rr[0].buy));return {ready,total:ready?parts(f,avg?f.avg:rr[0].buy,avg?'box':rr[0].bu).total*f.boxes*(1-loss):null}});const total=totals.every(t=>t.ready)?sum(totals,'total'):null;const single=rows.length===1&&fs.length===1&&!positive(fs[0].avg)&&rows[0].ready;
return {fs,boxes,kg,pallets,fx,errors,costRows,expenses,rows,total,profit:total===null?null:single?rows[0].profit*boxes*(1-loss):total/(1-margin)-total,profitKind:single?'selected':'target',margin,loss,deduction};}
function addDays(date,days){if(!date||!valid(days))return '';const d=new Date(`${date}T00:00:00Z`);if(!Number.isFinite(+d))return '';d.setUTCDate(d.getUTCDate()+n(days));return d.toISOString().slice(0,10)}
function week(date){if(!date)return '—';const d=new Date(`${date}T00:00:00Z`);if(!Number.isFinite(+d))return '—';d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));const y=d.getUTCFullYear(),w=Math.ceil(((d-new Date(Date.UTC(y,0,1)))/86400000+1)/7);return `W${String(w).padStart(2,'0')} / ${y}`}
return {n,valid,positive,percent,roundUp,roundDown,terms,currencies,clone,id,format,preset,costs,product,line,quote,seed,active,compute,addDays,week};});
