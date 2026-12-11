"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),sharp=require("sharp");
const PORT=Number(process.env.PORT)||3000,HOST="0.0.0.0",INDEX_FILE=path.join(__dirname,"index.html");
const BOT=(process.env.TELEGRAM_BOT_TOKEN||"").trim(),HOOK_SECRET=(process.env.TELEGRAM_WEBHOOK_SECRET||"").trim();
const SB=(process.env.SUPABASE_URL||"").replace(/\/+$/,""),SERVICE=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
const MAX_AUDIO=20*1024*1024,MAX_COVER=5*1024*1024,sessions=new Map();
async function netFetch(stage,url,options){
 try{return await fetch(url,options);}
 catch(error){
  const code=error?.cause?.code||error?.cause?.errno||"";
  throw new Error(stage+": "+String(error?.message||"network error")+(code?" ("+code+")":""));
 }
}
function reply(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(data));}
function clean(v,n=500){return String(v||"").replace(/[<>]/g,"").trim().slice(0,n);}
async function tg(method,body){const r=await netFetch("Telegram API "+method,"https://api.telegram.org/bot"+BOT+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.description||"Telegram API error");return d.result;}
async function say(chat_id,text){return tg("sendMessage",{chat_id,text});}
async function db(endpoint,options={}){if(!SB||!SERVICE)throw new Error("На сервере не настроен Supabase service role.");const r=await netFetch("Supabase REST",SB+endpoint,{...options,headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,...(options.headers||{})}});const raw=await r.text();let d;try{d=raw?JSON.parse(raw):null;}catch{d=raw;}if(!r.ok)throw new Error(d?.message||d?.hint||"Supabase HTTP "+r.status);return d;}
async function linked(tid){const a=await db("/rest/v1/telegram_accounts?telegram_user_id=eq."+encodeURIComponent(String(tid))+"&select=user_id");return a?.[0]||null;}
async function profile(uid){const a=await db("/rest/v1/profiles?id=eq."+encodeURIComponent(uid)+"&select=username,handle");if(!a?.[0])throw new Error("Профиль UNHEARD не найден.");return a[0];}
async function getFile(fid,max){const m=await tg("getFile",{file_id:fid});if(!m.file_path)throw new Error("Telegram не вернул путь к файлу.");const r=await netFetch("Скачивание файла из Telegram","https://api.telegram.org/file/bot"+BOT+"/"+m.file_path);if(!r.ok)throw new Error("Не удалось скачать файл из Telegram.");if(Number(r.headers.get("content-length")||m.file_size||0)>max)throw new Error("Файл превышает лимит.");const b=Buffer.from(await r.arrayBuffer());if(!b.length||b.length>max)throw new Error("Файл пустой или превышает лимит.");return b;}
const TYPES={mp3:"audio/mpeg",flac:"audio/flac",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",opus:"audio/opus"};
function ext(name,allowed){const e=path.extname(String(name||"")).toLowerCase().slice(1);return allowed.includes(e)?e:null;}
async function storagePut(objectPath,buffer,type){const r=await netFetch("Загрузка в Supabase Storage",SB+"/storage/v1/object/track-files/"+objectPath.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":type,"x-upsert":"false","Cache-Control":"3600"},body:buffer});if(!r.ok)throw new Error("Storage: "+(await r.text()).slice(0,400));}
async function storageRemove(paths){if(paths.length)await fetch(SB+"/storage/v1/object/track-files",{method:"DELETE",headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json"},body:JSON.stringify({prefixes:paths})}).catch(()=>{});}
async function publishAlbumSubmission(s){
  const p=await profile(s.userId),artist=clean(s.artistName||p.username||p.handle||"UNHEARD artist",80);
 const paths=[],trackIds=[];let albumId=null;
 try{
  for(let i=0;i<s.audios.length;i++){
   const a=s.audios[i],id=crypto.randomUUID();
   const title=clean(path.basename(a.fileName,path.extname(a.fileName)).replace(/[_-]+/g," "),100)||("Трек "+(i+1));
   await db("/rest/v1/tracks",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({id,artist_id:s.userId,title,artist_name:artist,genre:clean(s.genre,40)||null,description:clean(s.description,1000)||null,file_name:clean(a.fileName,255),file_size:a.fileSize,mime_type:TYPES[a.ext],status:"pending"})});
   trackIds.push(id);
   const ap=id+"/audio."+a.ext;
   await storagePut(ap,await getFile(a.fileId,MAX_AUDIO),TYPES[a.ext]);paths.push(ap);
   let cp=null;
   if(i===0&&s.coverFileId){cp=id+"/cover.webp";const rawCover=await getFile(s.coverFileId,MAX_COVER);const normalizedCover=await sharp(rawCover).rotate().resize(2000,2000,{fit:"cover",position:"centre"}).webp({quality:90,effort:5}).toBuffer();await storagePut(cp,normalizedCover,"image/webp");paths.push(cp);}
   await db("/rest/v1/tracks?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({audio_path:ap,cover_path:cp})});
  }
  const created=await db("/rest/v1/albums?select=id",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({artist_id:s.userId,title:clean(s.title,100),artist_name:artist,description:clean(s.description,1000)||null,status:"pending",cover_path:trackIds.length&&s.coverFileId?trackIds[0]+"/cover.webp":null})});
  albumId=created?.[0]?.id;if(!albumId)throw new Error("Не удалось создать альбом.");
  await db("/rest/v1/album_tracks",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(trackIds.map((track_id,i)=>({album_id:albumId,track_id,position:i+1})))});
  return {albumId,count:trackIds.length,releaseType:"single"};
 }catch(e){
  if(albumId)await db("/rest/v1/albums?id=eq."+encodeURIComponent(albumId),{method:"DELETE"}).catch(()=>{});
  if(trackIds.length)await db("/rest/v1/tracks?id=in.("+trackIds.join(",")+")",{method:"DELETE"}).catch(()=>{});
  await storageRemove(paths);throw e;
 }
}
async function updateBot(u){
 const m=u.message;if(!m?.chat||!m.from)return;
 const chat=m.chat.id,tid=m.from.id,text=clean(m.text||m.caption||"",1200);
 if(m.chat.type!=="private"){await say(chat,"Используй бота в личных сообщениях.");return;}
 if(text.startsWith("/start")){
  const code=text.split(/\\s+/)[1];
  if(code){const v=await db("/rest/v1/rpc/redeem_telegram_link_code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_code:code.toUpperCase(),p_telegram_user_id:tid,p_telegram_chat_id:chat})});if(!v)throw new Error("Код неверный или истёк. Создай новый на сайте.");sessions.delete(chat);await say(chat,"Аккаунт UNHEARD привязан!\n\nЧтобы загрузить сингл, отправь один аудиофайл, затем напиши /done.");return;}
  const a=await linked(tid);await say(chat,a?"Ты уже привязан. Отправь один аудиофайл, затем /done. Команды: /done, /cancel.":"Привет! На сайте UNHEARD открой профиль → «Привязать Telegram», создай код и отправь сюда /start КОД.");return;
 }
 if(text==="/cancel"){sessions.delete(chat);await say(chat,"Загрузка отменена.");return;}
 const account=await linked(tid);if(!account){await say(chat,"Сначала привяжи аккаунт на сайте UNHEARD.");return;}
 let s=sessions.get(chat);
 const audio=m.audio||(m.document&&(m.document.mime_type||"").startsWith("audio/")?m.document:null);
 if(audio){
  const e=ext(audio.file_name||"",Object.keys(TYPES))||Object.entries(TYPES).find(([,v])=>v===audio.mime_type)?.[0];
  if(!e){await say(chat,"Поддерживаются MP3, FLAC, WAV, M4A, AAC, OGG, OPUS.");return;}
  if(Number(audio.file_size||0)>MAX_AUDIO){await say(chat,"Файл больше 20 МБ.");return;}
  if(!s||s.userId!==account.user_id||s.step!=="collect")s={userId:account.user_id,step:"collect",audios:[]};
  if(s.audios.length>=1){await say(chat,"Для сингла нужен только один трек. Напиши /done, чтобы продолжить, или /cancel для отмены.");return;}
  s.audios.push({fileId:audio.file_id,fileName:audio.file_name||("track-"+(s.audios.length+1)+"."+e),fileSize:Number(audio.file_size||0),ext:e,performer:clean(audio.performer||"",80)});
  sessions.set(chat,s);await say(chat,"Трек принят. Напиши /done, чтобы продолжить оформление сингла.");return;
 }
 if(text==="/done"){
  if(!s||s.userId!==account.user_id||s.step!=="collect"||s.audios.length<1){await say(chat,"Сначала отправь хотя бы 1 аудиофайл. Для завершения — /done.");return;}
  s.releaseType="single";s.step="album_title";await say(chat,"Загружаем сингл. Напиши название трека.");return;
 }
 if(!s||s.userId!==account.user_id){await say(chat,"Отправь один аудиофайл, затем /done.");return;}
 if(s.step==="collect"){await say(chat,"Трек уже принят. Напиши /done, чтобы продолжить оформление сингла.");}
 else if(s.step==="album_title"){if(!text){await say(chat,"Напиши название трека.");return;}s.title=text;s.step="description";await say(chat,"Описание трека или /skip.");}
 else if(s.step==="description"){s.description=text==="/skip"?"":text;s.step="genre";await say(chat,"Жанр трека или /skip.");}
 else if(s.step==="genre"){s.genre=text==="/skip"?"":text;s.step="cover";await say(chat,"Пришли обложку сингла фото или /skip.");}
 else if(s.step==="cover"){
  if(m.photo?.length){s.coverFileId=m.photo[m.photo.length-1].file_id;s.coverExt="jpg";}
  else if(text!=="/skip"){await say(chat,"Пришли фото обложки или /skip.");return;}
  s.embeddedArtist=s.audios.find(a=>a.performer)?.performer||"";
  s.step="artist_choice";
  await say(chat,"Как указать исполнителя?\\n\\n1. Ник из профиля UNHEARD\\n2. Имя из аудиофайла"+(s.embeddedArtist?" («"+s.embeddedArtist+"»)":" (если есть)")+"\\n3. Указать своё имя\\n\\nОтправь номер варианта.");
 }
 else if(s.step==="artist_choice"){
  if(text==="1"){const p=await profile(s.userId);s.artistName=clean(p.username||p.handle||"UNHEARD artist",80);}
  else if(text==="2"){if(!s.embeddedArtist){await say(chat,"В аудиофайлах не найдено имя исполнителя. Выбери 1 или 3.");return;}s.artistName=s.embeddedArtist;}
  else if(text==="3"){s.step="artist_custom";await say(chat,"Напиши ник исполнителя.");return;}
  else {await say(chat,"Ответь цифрой 1, 2 или 3.");return;}
  s.step="sending";await say(chat,"Загружаю сингл и отправляю его на модерацию…");
  try{const result=await publishAlbumSubmission(s);sessions.delete(chat);await say(chat,"Готово! "+"Сингл «"+clean(s.title,100)+"», исполнитель «"+s.artistName+"», отправлен одной заявкой на модерацию.");}
  catch(e){s.step="artist_choice";await say(chat,"Не удалось загрузить релиз: "+e.message+". Выбери исполнителя снова или /cancel.");}
 }
 else if(s.step==="artist_custom"){
  if(!text){await say(chat,"Напиши ник исполнителя.");return;}
  s.artistName=clean(text,80);s.step="sending";
  try{const result=await publishAlbumSubmission(s);sessions.delete(chat);await say(chat,"Готово! "+"Сингл «"+clean(s.title,100)+"», исполнитель «"+s.artistName+"», отправлен одной заявкой на модерацию.");}
  catch(e){s.step="artist_custom";await say(chat,"Не удалось загрузить релиз: "+e.message+". Попробуй снова или /cancel.");}
 }
}
const server=http.createServer(async(req,res)=>{const u=new URL(req.url||"/","http://"+(req.headers.host||"localhost")),p=u.pathname;res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");res.setHeader("X-Frame-Options","SAMEORIGIN");res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
if(p==="/health"||p==="/healthz")return reply(res,200,{status:"ok",service:"unheard",telegramConfigured:!!(BOT&&HOOK_SECRET&&SERVICE)});
if(p==="/telegram/status"&&req.method==="GET"){if(!BOT)return reply(res,200,{configured:false,error:"TELEGRAM_BOT_TOKEN is empty"});try{const tr=await netFetch("Проверка Telegram getMe","https://api.telegram.org/bot"+BOT+"/getMe");const td=await tr.json().catch(()=>({}));return reply(res,200,{configured:true,httpStatus:tr.status,telegramOk:td.ok===true,description:td.description||null,bot:td.result?.username||null,tokenLength:BOT.length,hasWhitespace:/\s/.test(BOT),hasBotPrefix:/^bot/i.test(BOT)});}catch(e){return reply(res,502,{configured:true,error:"Telegram API request failed",detail:String(e.message||e)});}}
if(p==="/telegram/setup"&&req.method==="GET"){if(!BOT||!HOOK_SECRET)return reply(res,503,{ok:false,error:"Telegram bot is not configured"});try{const result=await tg("setWebhook",{url:"https://unheard-wcgs.onrender.com/telegram/webhook",secret_token:HOOK_SECRET,allowed_updates:["message"]});return reply(res,200,{ok:true,result,webhook:"https://unheard-wcgs.onrender.com/telegram/webhook"});}catch(e){return reply(res,502,{ok:false,error:"Не удалось подключить Telegram webhook",detail:e.message});}}
if(p==="/api/config")return reply(res,200,{supabaseUrl:process.env.SUPABASE_URL||"",supabasePublishableKey:process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||""});
if(p==="/telegram/webhook"&&req.method==="POST"){if(!BOT||!HOOK_SECRET||!SERVICE)return reply(res,503,{error:"Telegram integration is not configured"});if(req.headers["x-telegram-bot-api-secret-token"]!==HOOK_SECRET)return reply(res,401,{error:"Unauthorized"});let raw="";req.setEncoding("utf8");for await(const chunk of req){raw+=chunk;if(raw.length>1024*1024)return reply(res,413,{error:"Payload too large"});}let update;try{update=JSON.parse(raw||"{}");}catch(e){return reply(res,400,{ok:false,error:"Invalid JSON"});}reply(res,200,{ok:true});setImmediate(()=>{updateBot(update).catch(async e=>{console.error("Telegram update:",e);const chat=update?.message?.chat?.id;if(chat)await say(chat,"Ошибка обработки: "+String(e.message||e).slice(0,300)).catch(err=>console.error("Telegram error reply:",err));});});return;}
if(p==="/app") {res.writeHead(302,{Location:"/","Cache-Control":"no-store"});return res.end();}
if(p==="/"||p==="/app/"||p.startsWith("/app/assets/")){
 const dist=path.join(__dirname,"frontend","dist");
 const relative=(p==="/"||p==="/app/")?"index.html":p.slice("/app/".length);
 const target=path.resolve(dist,relative);
 if(!target.startsWith(path.resolve(dist)+path.sep)){res.writeHead(400);return res.end("Bad path");}
 const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff2":"font/woff2"};
 fs.readFile(target,(e,data)=>{if(e){res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});return res.end("React build not found. Run npm run build.");}res.writeHead(200,{"Content-Type":types[path.extname(target)]||"application/octet-stream","Cache-Control":target.endsWith(".html")?"no-cache":"public, max-age=31536000, immutable"});res.end(data);});return;
}
if(p==="/favicon.ico"){res.writeHead(204);return res.end();}
if(p==="/legacy"||p==="/legacy/"){fs.readFile(INDEX_FILE,(e,html)=>{if(e){console.error(e);res.writeHead(500);return res.end("Legacy app is unavailable.");}res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate"});res.end(html);});return;}
if(p!=="/index.html"){res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});return res.end("Not found");}
fs.readFile(path.join(__dirname,"frontend","dist","index.html"),(e,html)=>{if(e){console.error(e);res.writeHead(500);return res.end("React build not found. Run npm run build.");}res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate"});res.end(html);});});
server.listen(PORT,HOST,()=>console.log("UNHEARD listening on "+PORT));process.on("SIGTERM",()=>server.close(()=>process.exit(0)));
