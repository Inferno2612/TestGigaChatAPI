const get=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
const quantities=new Map();
let products=[],history=[],busy=false;
function element(tag,text,cls){
  const node=document.createElement(tag);node.textContent=text;
  if(cls)node.className=cls;return node;
}
function button(label,action,name){
  const node=element('button',label);node.onclick=action;
  if(name)node.setAttribute('aria-label',name);return node;
}
function bubble(text,cls=''){
  get('log').append(element('p',text,'bubble '+cls));
  get('log').scrollTop=get('log').scrollHeight;
}
function change(id,by){
  quantities.set(id,Math.max(0,(quantities.get(id)||0)+by));renderCart();
}
function renderCart(){
  const cart=get('cart');cart.replaceChildren();let total=0;
  for(const p of products){
    const qty=quantities.get(p.id)||0;if(!qty)continue;
    total+=p.price*qty;
    const row=element('div','','row');
    row.append(element('span',p.name,'details'),button('−',()=>change(p.id,-1),'Убрать одну пачку '+p.name),element('span',String(qty)),button('+',()=>change(p.id,1),'Ещё одна пачка '+p.name),element('b',money(qty*p.price)));
    cart.append(row);
  }
  if(!total){cart.append(element('small','Пока пусто. Добавьте кофе кнопкой «+».'));return;}
  const footer=element('div','','total'),checkout=button('Выставить демо-счёт',()=>{
    const lines=products.filter(p=>quantities.get(p.id)).map(p=>p.name+' × '+quantities.get(p.id));
    bubble('Демо-счёт · '+lines.join(', ')+'\nИтого '+money(total)+'. Оплата имитируется, деньги не списываются.');
  });
  checkout.className='checkout';footer.append(element('b','Итого '+money(total)),checkout);cart.append(footer);
}
async function send(text){
  if(busy||!text.trim())return;
  busy=true;get('send').disabled=true;get('send').textContent='Ждём…';
  get('msg').value='';bubble(text,'user');
  const messages=[...history,{role:'user',content:text}].slice(-11);
  try{
    const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages})});
    const data=await r.json();if(!r.ok)throw Error(data.error);
    const demo=data.mode==='demo';
    get('mode').textContent=data.billingLimited?'Демо-режим · Cloud.ru требует оплаты':demo?'Демо-режим · без API':'GigaChat · Cloud.ru';
    bubble(demo?'Демо-подбор по каталогу\n'+data.reply:data.reply);
    history=[...messages,{role:'assistant',content:data.reply}];
  }catch(e){bubble(e.message||'Ошибка соединения.');get('msg').value=text;}
  finally{busy=false;get('send').disabled=false;get('send').textContent='Отправить';get('msg').focus();}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();send(get('msg').value.trim());};
get('chips').querySelectorAll('button').forEach(b=>b.onclick=()=>send(b.textContent));
async function init(){
  const r=await fetch('/api/catalog');if(!r.ok)throw Error();
  const data=await r.json();products=data.catalog;
  get('mode').textContent=data.live?'GigaChat · тестовая витрина':'Демо-режим · без API';
  for(const p of products){
    const row=element('div','','row'),details=element('div','','details');
    details.append(element('b',p.name),element('small',p.notes));
    row.append(details,element('b',money(p.price)),button('+',()=>change(p.id,1),'Добавить '+p.name));get('catalog').append(row);
  }renderCart();
}
init().catch(()=>get('mode').textContent='Не удалось загрузить каталог. Обновите страницу.');
