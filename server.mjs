import http from 'node:http';
import {readFile} from 'node:fs/promises';


const catalog = [
  {id:'brazil',name:'Бразилия Серрадо',notes:'Молочный шоколад, фундук',price:790},
  {id:'colombia',name:'Колумбия Уила',notes:'Карамель, красное яблоко',price:950},
  {id:'ethiopia',name:'Эфиопия Гуджи',notes:'Жасмин, бергамот',price:1190}
];
const key = process.env.CLOUDRU_API_KEY?.trim();
const port = 4182;
const origin = 'http://127.0.0.1:'+port;
let billingRetryAt = 0;
async function ask(messages) {
  const r = await fetch('https://foundation-models.api.cloud.ru/v1/chat/completions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
    headers: {Authorization: 'Bearer '+key, 'Content-Type': 'application/json'},
    body: JSON.stringify({model: process.env.CLOUDRU_MODEL || 'ai-sage/GigaChat3-10B-A1.8B', messages, max_tokens: 350})
  });
  if (r.status === 402) {
    billingRetryAt = Date.now() + 60000;
    return null;
  }
  if (!r.ok) throw Error('Запрос к Cloud.ru: HTTP '+r.status+'.');
  const answer=(await r.json()).choices?.[0]?.message?.content;
  if (!answer?.trim()) throw Error('Пустой ответ GigaChat.');
  return answer;
}
const files = new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]]);
http.createServer(async(req,res)=>{
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  if(req.headers.host!==new URL(origin).host || (req.headers.origin && req.headers.origin!==origin)) return json(403,{error:'Доступ только из локального окна.'});
  try {
    if(req.method==='GET' && files.has(req.url)){
      const [file,type]=files.get(req.url);
      const body=await readFile(new URL(file,import.meta.url));
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});return res.end(body);
    }
    if(req.method==='GET' && req.url==='/api/catalog') return json(200,{catalog,live:Boolean(key)});
    if(req.method!=='POST' || req.url!=='/api/chat') return json(404,{error:'Страница не найдена.'});
    if(!req.headers['content-type']?.startsWith('application/json')) return json(415,{error:'Нужен JSON.'});
    let size=0; const chunks=[];
    for await(const part of req){size+=part.length;if(size>64000)return json(413,{error:'Слишком длинный запрос.'});chunks.push(part);}
    let history;
    try {history=JSON.parse(Buffer.concat(chunks).toString()).messages;} catch {}
    if(!Array.isArray(history)||!history.length||history.length>12||history.at(-1)?.role!=='user'||history.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>4000))return json(400,{error:'Проверьте текст сообщения.'});
    const q=history.at(-1).content.toLowerCase();
    const item=/цвет|жасмин|бергамот|эфиоп/.test(q)?catalog[2]:/карамел|яблок|колумб/.test(q)?catalog[1]:catalog[0];
    const demo=/корзин|оформ|счёт/.test(q)?'Нажмите «+» у нужного сорта, затем «Выставить демо-счёт» в корзине.':('Попробуйте '+item.name+' — '+item.notes.toLowerCase()+'. Пачка 250 г стоит '+item.price+' ₽. Добавьте её в корзину кнопкой «+».');
    const system='Ты консультант кофейного магазина Зерно. Помоги выбрать кофе по этому каталогу (250 г, цены в рублях): '+JSON.stringify(catalog)+'. Отвечай кратко по-русски. Покупатель добавляет товар кнопкой + и выставляет демо-счёт в корзине. У тебя нет инструментов платежей или изменения корзины. Не проси платёжные данные.';
    const liveReply = key && Date.now() >= billingRetryAt
      ? await ask([{role:'system',content:system},...history])
      : null;
    json(200,{
      reply:liveReply || demo,
      mode:liveReply ? 'live' : 'demo',
      billingLimited:!liveReply && Boolean(key)
    });
  } catch(e){json(502,{error:/^(Запрос к Cloud.ru|Пустой ответ)/.test(e.message)?e.message:'Сервис недоступен. Проверьте сеть и доверенные сертификаты для GigaChat.'});}
}).listen(port,'127.0.0.1',()=>console.log(origin));

