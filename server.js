"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),sharp=require("sharp");
const PORT=Number(process.env.PORT)||3000,HOST="0.0.0.0",INDEX_FILE=path.join(__dirname,"index.html");
const BOT=(process.env.TELEGRAM_BOT_TOKEN||"").trim(),HOOK_SECRET=(process.env.TELEGRAM_WEBHOOK_SECRET||"").trim();
const SB=(process.env.SUPABASE_URL||"").replace(/\/+$/,""),SERVICE=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
const MAX_AUDIO=20*1024*1024,MAX_COVER=5*1024*1024,MAX_AUDIO_FILES=30,sessions=new Map(),telegramQueues=new Map();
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
const signedStorageUrlCache=new Map();
async function storageSignedUrls(objectPaths,expiresIn=3600){
 const paths=[...new Set((objectPaths||[]).filter(Boolean).map(String))],result=new Map(),missing=[];
 const now=Date.now();
 for(const objectPath of paths){const cached=signedStorageUrlCache.get(objectPath);if(cached&&cached.expiresAt>now+60000)result.set(objectPath,cached.url);else missing.push(objectPath);}
 for(let offset=0;offset<missing.length;offset+=100){
  const batch=missing.slice(offset,offset+100);
  const response=await netFetch("Supabase batch signed URLs",SB+"/storage/v1/object/sign/track-files",{method:"POST",headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json"},body:JSON.stringify({expiresIn,paths:batch})});
  const rows=await response.json().catch(()=>null);
  if(!response.ok||!Array.isArray(rows))throw new Error("Could not create signed storage URLs");
  for(const row of rows){
   const objectPath=String(row.path||"");const signedPath=row.signedURL||row.signedUrl;
   if(!objectPath||!signedPath||row.error)continue;
   const url=String(signedPath).startsWith("http")?signedPath:SB+"/storage/v1"+signedPath;
   const expiresAt=Date.now()+Math.max(60,expiresIn-120)*1000;
   signedStorageUrlCache.set(objectPath,{url,expiresAt});result.set(objectPath,url);
  }
 }
 if(signedStorageUrlCache.size>5000){for(const [key,value] of signedStorageUrlCache){if(value.expiresAt<=Date.now())signedStorageUrlCache.delete(key);if(signedStorageUrlCache.size<=3500)break;}}
 return result;
}
async function storageSignedUrl(objectPath){const urls=await storageSignedUrls([objectPath]);const url=urls.get(String(objectPath));if(!url)throw new Error("Could not create signed storage URL");return url;}
async function publishAlbumSubmission(s){
 const audios=Array.isArray(s.audios)?s.audios:[];
 if(audios.length<1||audios.length>MAX_AUDIO_FILES)throw new Error("Количество треков должно быть от 1 до "+MAX_AUDIO_FILES+".");
 const count=audios.length,releaseType=releaseTypeFromCount(count);
 const p=await profile(s.userId),artist=clean(s.artistName||p.username||p.handle||"UNHEARD artist",80);
 const releaseTitle=clean(s.title,100);
 if(!releaseTitle)throw new Error("Название релиза обязательно.");
 const paths=[],trackIds=[];let albumId=null;
 try{
  for(let i=0;i<audios.length;i++){
   const a=audios[i],id=crypto.randomUUID();
   const sourceTitle=clean(path.basename(a.fileName,path.extname(a.fileName)).replace(/[_-]+/g," "),100);
   const title=count===1?releaseTitle:(sourceTitle||("Трек "+(i+1)));
   await db("/rest/v1/tracks",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({id,artist_id:s.userId,title,artist_name:artist,genre:clean(s.genre,40)||null,description:clean(s.description,1000)||null,file_name:clean(a.fileName,255),file_size:a.fileSize,mime_type:TYPES[a.ext],status:"pending"})});
   trackIds.push(id);
   const ap=id+"/audio."+a.ext;
   await storagePut(ap,await getFile(a.fileId,MAX_AUDIO),TYPES[a.ext]);paths.push(ap);
   let cp=null;
   if(i===0&&s.coverFileId){
    cp=id+"/cover.webp";
    const rawCover=await getFile(s.coverFileId,MAX_COVER);
    const normalizedCover=await sharp(rawCover).rotate().resize(2000,2000,{fit:"cover",position:"centre"}).webp({quality:90,effort:5}).toBuffer();
    await storagePut(cp,normalizedCover,"image/webp");paths.push(cp);
   }
   await db("/rest/v1/tracks?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({audio_path:ap,cover_path:cp})});
  }
  const created=await db("/rest/v1/albums?select=id",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({artist_id:s.userId,title:releaseTitle,artist_name:artist,description:clean(s.description,1000)||null,release_type:releaseType,status:"pending",cover_path:trackIds.length&&s.coverFileId?trackIds[0]+"/cover.webp":null})});
  albumId=created?.[0]?.id;if(!albumId)throw new Error("Не удалось создать релиз.");
  await db("/rest/v1/album_tracks",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(trackIds.map((track_id,i)=>({album_id:albumId,track_id,position:i+1})))});
  return {albumId,count,releaseType};
 }catch(e){
  if(albumId)await db("/rest/v1/albums?id=eq."+encodeURIComponent(albumId),{method:"DELETE"}).catch(()=>{});
  if(trackIds.length)await db("/rest/v1/tracks?id=in.("+trackIds.join(",")+")",{method:"DELETE"}).catch(()=>{});
  await storageRemove(paths);throw e;
 }
}
function releaseTypeFromCount(count){
 if(count===1)return "single";
 if(count===2)return "multi_single";
 if(count<=4)return "ep";
 return "album";
}
function releaseTypeLabel(type){
 return ({single:"Сингл",multi_single:"Двойной сингл",ep:"EP",album:"Альбом"})[type]||"Релиз";
}
async function updateBot(u){
 const m=u.message;if(!m?.chat)return;
 // Group channel auto-forwards may have sender_chat and no `from` field.
 // Route group updates before applying the private-chat sender requirement.
 if(m.chat.type!=="private"){await handleStreamerGroupMessage(m);return;}
 if(!m.from)return;
 const chat=m.chat.id,tid=m.from.id,text=clean(m.text||m.caption||"",1200);
 if(text.startsWith("/start")){
  const code=text.split(/\s+/)[1];
  if(code){
   const v=await db("/rest/v1/rpc/redeem_telegram_link_code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_code:code.toUpperCase(),p_telegram_user_id:tid,p_telegram_chat_id:chat})});
   if(!v)throw new Error("Код неверный или истёк. Создай новый на сайте.");
   sessions.delete(chat);
   await say(chat,"Аккаунт UNHEARD привязан!\n\nОтправь от 1 до 30 аудиофайлов по одному, затем напиши /done.");
   return;
  }
  const a=await linked(tid);
  await say(chat,a?"Ты уже привязан. Отправляй от 1 до 30 аудиофайлов по одному, затем /done. Команды: /done, /cancel.":"Привет! На сайте UNHEARD открой профиль → «Привязать Telegram», создай код и отправь сюда /start КОД.");
  return;
 }
 if(text==="/cancel"){sessions.delete(chat);await say(chat,"Загрузка отменена.");return;}
 const account=await linked(tid);if(!account){await say(chat,"Сначала привяжи аккаунт на сайте UNHEARD.");return;}
 let s=sessions.get(chat);
 const audio=m.audio||(m.document&&((m.document.mime_type||"").startsWith("audio/")||!!ext(m.document.file_name,["mp3","wav","flac"]))?m.document:null);
 if(audio){
  const e=ext(audio.file_name||"",Object.keys(TYPES))||Object.entries(TYPES).find(([,v])=>v===audio.mime_type)?.[0];
  if(!e){await say(chat,"Поддерживаются MP3, FLAC, WAV, M4A, AAC, OGG, OPUS.");return;}
  const fileSize=Number(audio.file_size||0);
  if(!Number.isFinite(fileSize)||fileSize<=0){await say(chat,"Telegram не передал размер файла. Попробуй отправить его как аудиофайл.");return;}
  if(fileSize>MAX_AUDIO){await say(chat,"Файл больше 20 МБ.");return;}
  if(!s||s.userId!==account.user_id)s={userId:account.user_id,step:"collect",audios:[]};
  if(s.step==="sending"){await say(chat,"Текущий релиз уже загружается. Дождись ответа или напиши /cancel.");return;}
  if(s.step!=="collect"){await say(chat,"Ты уже оформляешь релиз. Закончи оформление или напиши /cancel, чтобы начать заново.");return;}
  if(s.audios.length>=MAX_AUDIO_FILES){await say(chat,"Максимум "+MAX_AUDIO_FILES+" треков в одном релизе. Напиши /done, чтобы продолжить.");return;}
  s.audios.push({fileId:audio.file_id,fileName:audio.file_name||("track-"+(s.audios.length+1)+"."+e),fileSize,ext:e,performer:clean(audio.performer||"",80)});
  sessions.set(chat,s);
  await say(chat,"Трек добавлен ("+s.audios.length+"/"+MAX_AUDIO_FILES+"). Отправь следующий файл или /done, чтобы закончить.");
  return;
 }
 if(text==="/done"){
  if(!s||s.userId!==account.user_id||s.step!=="collect"||s.audios.length<1){await say(chat,"Сначала отправь хотя бы один аудиофайл. Для завершения — /done.");return;}
  s.releaseType=releaseTypeFromCount(s.audios.length);s.step="album_title";
  await say(chat,s.audios.length===1?"Оформляем сингл. Напиши его название.":"Получено "+s.audios.length+" треков. Напиши название релиза.");
  return;
 }
 if(!s||s.userId!==account.user_id){await say(chat,"Отправь от 1 до 30 аудиофайлов по одному, затем /done.");return;}
 if(s.step==="collect"){await say(chat,"Отправляй следующие треки или /done, чтобы закончить.");}
 else if(s.step==="album_title"){
  const title=clean(text,100);
  if(!title){await say(chat,"Напиши название релиза.");return;}
  s.title=title;s.step="description";await say(chat,"Описание релиза или /skip.");
 }
 else if(s.step==="description"){s.description=text==="/skip"?"":text;s.step="genre";await say(chat,"Жанр релиза или /skip.");}
 else if(s.step==="genre"){s.genre=text==="/skip"?"":text;s.step="cover";await say(chat,"Пришли обложку релиза фото или /skip.");}
 else if(s.step==="cover"){
  if(m.photo?.length){s.coverFileId=m.photo[m.photo.length-1].file_id;s.coverExt="jpg";}
  else if(text!=="/skip"){await say(chat,"Пришли фото обложки или /skip.");return;}
  s.embeddedArtist=s.audios.find(a=>a.performer)?.performer||"";
  s.step="artist_choice";
  await say(chat,"Как указать исполнителя?\n\n1. Ник из профиля UNHEARD\n2. Имя из аудиофайла"+(s.embeddedArtist?" («"+s.embeddedArtist+"»)":" (если есть)")+"\n3. Указать своё имя\n\nОтправь номер варианта.");
 }
 else if(s.step==="artist_choice"){
  if(text==="1"){const p=await profile(s.userId);s.artistName=clean(p.username||p.handle||"UNHEARD artist",80);}
  else if(text==="2"){if(!s.embeddedArtist){await say(chat,"В аудиофайлах не найдено имя исполнителя. Выбери 1 или 3.");return;}s.artistName=s.embeddedArtist;}
  else if(text==="3"){s.step="artist_custom";await say(chat,"Напиши ник исполнителя.");return;}
  else {await say(chat,"Ответь цифрой 1, 2 или 3.");return;}
  s.step="sending";await say(chat,"Загружаю релиз и отправляю его на модерацию…");
  try{
   const result=await publishAlbumSubmission(s);sessions.delete(chat);
   await say(chat,"Готово! "+releaseTypeLabel(result.releaseType)+" «"+clean(s.title,100)+"», исполнитель «"+s.artistName+"», отправлен на модерацию. Треков: "+result.count+".");
  }catch(e){s.step="artist_choice";await say(chat,"Не удалось загрузить релиз: "+e.message+". Выбери исполнителя снова или /cancel.");}
 }
 else if(s.step==="artist_custom"){
  const artistName=clean(text,80);
  if(!artistName){await say(chat,"Напиши ник исполнителя.");return;}
  s.artistName=artistName;s.step="sending";
  try{
   const result=await publishAlbumSubmission(s);sessions.delete(chat);
   await say(chat,"Готово! "+releaseTypeLabel(result.releaseType)+" «"+clean(s.title,100)+"», исполнитель «"+s.artistName+"», отправлен на модерацию. Треков: "+result.count+".");
  }catch(e){s.step="artist_custom";await say(chat,"Не удалось загрузить релиз: "+e.message+". Попробуй снова или /cancel.");}
 }
 else if(s.step==="sending"){await say(chat,"Релиз уже загружается. Дождись ответа или напиши /cancel.");}
}

async function parseBody(req,max=64*1024){let raw="";req.setEncoding("utf8");for await(const chunk of req){raw+=chunk;if(raw.length>max)throw Object.assign(new Error("Payload too large"),{status:413});}try{return JSON.parse(raw||"{}");}catch{throw Object.assign(new Error("Invalid JSON"),{status:400});}}
async function streamerAuth(req){
 const auth=String(req.headers.authorization||"");const access=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!access||!SB)throw Object.assign(new Error("Authentication required"),{status:401});
 const key=process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||"";
 const r=await netFetch("Supabase auth",SB+"/auth/v1/user",{headers:{apikey:key,Authorization:"Bearer "+access}});
 const user=await r.json().catch(()=>null);if(!r.ok||!user?.id)throw Object.assign(new Error("Session expired. Sign in again."),{status:401});
 const rows=await db("/rest/v1/profiles?id=eq."+encodeURIComponent(user.id)+"&select=id,username,handle,roles");const p=rows?.[0];
 if(!p)throw Object.assign(new Error("UNHEARD profile not found"),{status:403});
 if(!Array.isArray(p.roles)||!p.roles.some(x=>["artist","streamer","moderator","ceo"].includes(x)))throw Object.assign(new Error("Streamer Mode is available to verified artists, streamers and moderators."),{status:403});
 return {user,profile:p};
}
async function ownedSession(id,owner){const rows=await db("/rest/v1/streamer_sessions?id=eq."+encodeURIComponent(id)+"&owner_id=eq."+encodeURIComponent(owner)+"&select=*");if(!rows?.[0])throw Object.assign(new Error("Stream session not found"),{status:404});return rows[0];}
async function handleStreamerGroupMessage(m){
 if(!m?.chat||(m.from?.is_bot&&!m.sender_chat))return;
 const root=m.reply_to_message||null;
 const automaticRoot=m.is_automatic_forward?m:(root?.is_automatic_forward?root:null);
 const directOrigin=root?.forward_origin||m.forward_origin||null;
 const legacyOrigin=root?.forward_from_chat||m.forward_from_chat||null;
 const externalReply=root?.external_reply||m.external_reply||null;
 const originType=directOrigin?.type||(legacyOrigin?"legacy_channel":null)||(externalReply?.origin?.type||null)||(automaticRoot?.sender_chat?.type==="channel"?"automatic_forward":null);
 const channelId=directOrigin?.type==="channel"?directOrigin.chat?.id:(legacyOrigin?.type==="channel"?legacyOrigin.id:(externalReply?.chat?.type==="channel"?externalReply.chat.id:(automaticRoot?.sender_chat?.type==="channel"?automaticRoot.sender_chat.id:null)));
 const postId=directOrigin?.type==="channel"?directOrigin.message_id:(legacyOrigin?.type==="channel"?(root?.forward_from_message_id||m.forward_from_message_id):(externalReply?.chat?.type==="channel"?externalReply.message_id:(automaticRoot?.forward_origin?.type==="channel"?automaticRoot.forward_origin.message_id:null)));
 const audio=m.audio||(m.document&&((m.document.mime_type||"").startsWith("audio/")||!!ext(m.document.file_name,["mp3","wav","flac"]))?m.document:null);
 console.info("[streamer] group update",JSON.stringify({chatId:m.chat.id,chatType:m.chat.type,messageId:m.message_id,threadId:m.message_thread_id||null,replyToId:root?.message_id||null,isAutomaticForward:!!m.is_automatic_forward,originType,channelId:channelId||null,postId:postId||null,hasAudio:!!m.audio,hasDocument:!!m.document,hasSender:!!m.from}));
 // Telegram emits the channel post as an automatic forward into its linked discussion group.
 // Persist the group-side root message ID so replies can still be matched when Telegram
 // omits forward_origin from reply_to_message or sends nested replies in the thread.
 if(m.is_automatic_forward&&channelId){
  let roots=[];
  if(postId){roots=await db("/rest/v1/streamer_sessions?telegram_channel_id=eq."+encodeURIComponent(String(channelId))+"&telegram_post_id=eq."+encodeURIComponent(String(postId))+"&status=eq.live&accepting=eq.true&select=id");}
  else {roots=await db("/rest/v1/streamer_sessions?telegram_channel_id=eq."+encodeURIComponent(String(channelId))+"&telegram_discussion_chat_id=eq."+encodeURIComponent(String(m.chat.id))+"&status=eq.live&accepting=eq.true&select=id&limit=2");}
  if(roots?.length===1){
   await db("/rest/v1/streamer_sessions?id=eq."+encodeURIComponent(roots[0].id),{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({telegram_discussion_chat_id:m.chat.id,telegram_discussion_message_id:m.message_id})});
   console.info("[streamer] linked discussion root",JSON.stringify({sessionId:roots[0].id,chatId:m.chat.id,threadId:m.message_id,matchedBy:postId?"channel_post":"unique_active_channel_session"}));
  }else console.warn("[streamer] automatic forward could not be matched unambiguously",JSON.stringify({channelId,postId:postId||null,chatId:m.chat.id,candidates:roots.length}));
  return;
 }
 const senderId=m.sender_chat?.id??m.from?.id;
 if(senderId===undefined||senderId===null)return;
 let session=null;
 if(channelId&&postId){
  const matched=await db("/rest/v1/streamer_sessions?telegram_channel_id=eq."+encodeURIComponent(String(channelId))+"&telegram_post_id=eq."+encodeURIComponent(String(postId))+"&status=eq.live&accepting=eq.true&select=id,owner_id,max_per_sender,public_code,telegram_discussion_chat_id,telegram_discussion_message_id");
  session=matched?.[0]||null;
 }
 if(!session&&root?.is_automatic_forward&&channelId){
  const matched=await db("/rest/v1/streamer_sessions?telegram_channel_id=eq."+encodeURIComponent(String(channelId))+"&telegram_discussion_chat_id=eq."+encodeURIComponent(String(m.chat.id))+"&status=eq.live&accepting=eq.true&select=id,owner_id,max_per_sender,public_code,telegram_discussion_chat_id,telegram_discussion_message_id&limit=2");
  if(matched?.length===1)session=matched[0];
 }
 if(session&&root?.message_id&&!session.telegram_discussion_message_id){
  await db("/rest/v1/streamer_sessions?id=eq."+encodeURIComponent(session.id),{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({telegram_discussion_chat_id:m.chat.id,telegram_discussion_message_id:root.message_id})});
 }
 // Fallback for replies/nested thread messages where Telegram doesn't include channel forward metadata.
 if(!session){
  const threadRoot=m.message_thread_id||root?.message_id||null;
  if(threadRoot){
   const matched=await db("/rest/v1/streamer_sessions?telegram_discussion_chat_id=eq."+encodeURIComponent(String(m.chat.id))+"&telegram_discussion_message_id=eq."+encodeURIComponent(String(threadRoot))+"&status=eq.live&accepting=eq.true&select=id,owner_id,max_per_sender,public_code,telegram_discussion_chat_id,telegram_discussion_message_id");
   session=matched?.[0]||null;
  }
 }
 // In a discussion group with exactly one accepting stream, route audio sent directly
 // into that linked group too. Multiple active sessions remain isolated and require
 // the exact post/thread metadata above.
 const hasSubmissionPayload=!!audio||/https?:\/\/[^\s<>]+/i.test(String(m.text||m.caption||""));
 if(!session&&hasSubmissionPayload){
  const groupSessions=await db("/rest/v1/streamer_sessions?telegram_discussion_chat_id=eq."+encodeURIComponent(String(m.chat.id))+"&status=eq.live&accepting=eq.true&select=id,owner_id,max_per_sender,public_code,telegram_discussion_chat_id,telegram_discussion_message_id&limit=2");
  if(groupSessions?.length===1){session=groupSessions[0];console.info("[streamer] matched unique active session by discussion group",JSON.stringify({sessionId:session.id,chatId:m.chat.id}));}
  else if((groupSessions||[]).length>1)console.warn("[streamer] multiple active sessions in discussion group; exact post reply required",JSON.stringify({chatId:m.chat.id,count:groupSessions.length}));
 }
 if(!session){
  if(audio)console.info("[streamer] audio ignored: message is not attached to a registered stream post",JSON.stringify({chatId:m.chat.id,messageId:m.message_id,threadId:m.message_thread_id||null,replyToId:root?.message_id||null,originType}));
  return;
 }
 console.info("[streamer] submission matched",JSON.stringify({sessionId:session.id,messageId:m.message_id,threadId:m.message_thread_id||null}));
 const senderUsername=m.sender_chat?.username||m.from?.username||null;
 const senderName=clean(m.sender_chat?.title||m.from?.first_name||m.from?.username||"Telegram sender",80);
 const linkedAccount=m.sender_chat?null:await linked(senderId).catch(()=>null);
 let suggestedProfile=null;if(!linkedAccount&&!m.sender_chat&&m.from?.username){const matches=await db("/rest/v1/profiles?handle=ilike."+encodeURIComponent(m.from.username)+"&select=id,username&limit=1").catch(()=>[]);suggestedProfile=matches?.[0]||null;}
 const id=crypto.randomUUID();
 const sourceLink="https://t.me/c/"+String(m.chat.id).replace(/^-100/,"")+"/"+m.message_id;
 // Anonymous Telegram senders expose the shared chat ID, not a person ID.
 // Enforcing a per-person limit against that shared ID would block the whole group.
 if(!m.sender_chat){
  const count=await db("/rest/v1/streamer_submissions?session_id=eq."+session.id+"&telegram_user_id=eq."+senderId+"&status=neq.removed&select=id");
  if((count||[]).length>=session.max_per_sender){await say(m.chat.id,"Лимит заявок для этого стрима достигнут.");return;}
 }
 let extension=null,bytes=null,digest=null,audioPath=null,sourceUrl=null,fileName="",mimeType="",size=0,title="",artist=senderName;
 if(audio){
  extension=ext(audio.file_name||"",["mp3","wav","flac"])||({"audio/mpeg":"mp3","audio/mp3":"mp3","audio/wav":"wav","audio/x-wav":"wav","audio/flac":"flac","audio/x-flac":"flac"})[audio.mime_type];if(!extension){await say(m.chat.id,"Поддерживаются только MP3, WAV и FLAC.");return;}
  size=Number(audio.file_size||0);if(!size||size>MAX_AUDIO){await say(m.chat.id,"Файл должен быть не больше 20 МБ.");return;}
  bytes=await getFile(audio.file_id,MAX_AUDIO);
  const validAudio=extension==="mp3"?(bytes.subarray(0,3).toString()==="ID3"||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0)):extension==="wav"?(bytes.subarray(0,4).toString()==="RIFF"&&bytes.subarray(8,12).toString()==="WAVE"):bytes.subarray(0,4).toString()==="fLaC";
  if(!validAudio){await say(m.chat.id,"Содержимое файла не соответствует заявленному аудиоформату.");return;}
  digest=crypto.createHash("sha256").update(bytes).digest("hex");fileName=clean(audio.file_name||("track."+extension),255);mimeType=TYPES[extension];title=clean(audio.title||path.basename(fileName,path.extname(fileName)),100)||"Untitled track";artist=clean(audio.performer||senderName,80);audioPath="streamer/"+session.id+"/"+id+"."+extension;
 }else{
  const match=String(m.text||m.caption||"").match(/https?:\/\/[^\s<>]+/i);if(!match){await say(m.chat.id,"Пришли MP3, WAV, FLAC или ссылку на SoundCloud, Spotify, YouTube, Bandcamp или Apple Music.");return;}
  try{const parsed=new URL(match[0]);const allowed=["soundcloud.com","spotify.com","youtube.com","youtu.be","bandcamp.com","music.apple.com"];if(!allowed.some(host=>parsed.hostname===host||parsed.hostname.endsWith("."+host)))throw new Error();sourceUrl=parsed.toString();}catch{await say(m.chat.id,"Ссылка должна вести на SoundCloud, Spotify, YouTube, Bandcamp или Apple Music.");return;}
  digest=crypto.createHash("sha256").update(sourceUrl.toLowerCase()).digest("hex");fileName=new URL(sourceUrl).hostname;mimeType="text/uri-list";title=clean(m.text||m.caption||"External track",100).slice(0,100);
 }
 const dup=await db("/rest/v1/streamer_submissions?session_id=eq."+session.id+"&sha256=eq."+digest+"&select=id");if(dup?.length){await say(m.chat.id,"Этот файл или ссылка уже отправлялись в очередь.");return;}
 if(audio)await storagePut(audioPath,bytes,mimeType);
 let coverPath=null;const thumb=audio?.thumbnail||m.document?.thumbnail;
 if(thumb?.file_id){try{const raw=await getFile(thumb.file_id,MAX_COVER);const cover=await sharp(raw).rotate().resize(800,800,{fit:"cover"}).webp({quality:82}).toBuffer();coverPath="streamer-covers/"+session.id+"/"+id+".webp";await storagePut(coverPath,cover,"image/webp");}catch(e){console.warn("Streamer thumbnail:",e.message);coverPath=null;}}
 try{
  const rows=await db("/rest/v1/streamer_submissions",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({id,session_id:session.id,telegram_user_id:senderId,telegram_username:clean(senderUsername,64)||null,telegram_first_name:senderName,source_chat_id:m.chat.id,source_message_id:m.message_id,source_link:sourceLink,file_name:fileName,mime_type:mimeType,file_size:size,sha256:digest,audio_path:audioPath,source_url:sourceUrl,cover_path:coverPath,title,artist_name:artist,profile_id:linkedAccount?.user_id||null,suggested_profile_id:suggestedProfile?.id||null,suggested_profile_username:suggestedProfile?.username||null,queue_position:Date.now()})});
  if(!rows?.[0])throw new Error("Could not save submission");await say(m.chat.id,"Трек «"+title+"» добавлен в очередь UNHEARD.");
 }catch(e){await storageRemove([audioPath,coverPath].filter(Boolean));if(String(e.message||"").includes("duplicate key"))return;throw e;}
}
function parseTelegramPostLink(input){
 let url;try{url=new URL(String(input||""));}catch{throw Object.assign(new Error("Enter a valid Telegram post link (https://t.me/channel/123 or https://t.me/c/12345/678)."),{status:400});}
 if(!["t.me","www.t.me","telegram.me","www.telegram.me"].includes(url.hostname.toLowerCase()))throw Object.assign(new Error("The link must point to a Telegram post."),{status:400});
 const parts=url.pathname.split("/").filter(Boolean);let chatRef,messageId;
 if(parts[0]==="c"&&parts.length>=3){chatRef="-100"+parts[1];messageId=parts[2];}
 else {const offset=parts[0]==="s"?1:0;if(parts.length<offset+2)throw Object.assign(new Error("The Telegram link must include a channel and post number."),{status:400});chatRef="@"+parts[offset];messageId=parts[offset+1];}
 if(!/^\d+$/.test(messageId)||Number(messageId)<1)throw Object.assign(new Error("The Telegram post link has an invalid message number."),{status:400});
 return {chatRef,messageId:Number(messageId),url:url.toString()};
}
async function verifyStreamerPost(link,owner){
 if(!BOT)throw Object.assign(new Error("Telegram bot is not configured on the server."),{status:503});
 const telegramAccount=await db("/rest/v1/telegram_accounts?user_id=eq."+encodeURIComponent(owner)+"&select=telegram_user_id");
 if(!telegramAccount?.[0])throw Object.assign(new Error("Link your Telegram account in Artist Studio before creating a stream."),{status:403});
 const parsed=parseTelegramPostLink(link);
 // getChat resolves the channel and exposes its linked discussion group without
 // granting the bot administrator rights in the channel.
 let chat;try{chat=await tg("getChat",{chat_id:parsed.chatRef});}catch(e){throw Object.assign(new Error("Telegram could not read this channel from the supplied post link. Use a valid channel post link and make sure its discussion group is linked."),{status:400,cause:e});}
 if(chat.type!=="channel")throw Object.assign(new Error("The link must point to a Telegram channel post."),{status:400});
 if(!chat.linked_chat_id)throw Object.assign(new Error("Link a discussion group to this Telegram channel before creating a stream."),{status:400});
 return {channelId:chat.id,discussionChatId:chat.linked_chat_id,postId:parsed.messageId,postUrl:parsed.url,channelTitle:chat.title||chat.username||parsed.chatRef};
}

async function handleStreamerApi(req,res,u,p){
 if(!p.startsWith("/api/streamer/"))return false;
 const publicMatch=p.match(/^\/api\/streamer\/public\/([a-f0-9]+)$/i);
 if(publicMatch&&req.method==="GET"){
  try{const rows=await db("/rest/v1/streamer_sessions?public_code=eq."+encodeURIComponent(publicMatch[1])+"&status=eq.live&is_private=eq.false&select=id,title,description,accepting,status,public_code,telegram_channel_id,telegram_post_id,telegram_post_url");if(!rows?.[0]){reply(res,404,{error:"This stream is unavailable"});return true;}reply(res,200,{session:rows[0]});}catch(e){reply(res,500,{error:e.message});}return true;
 }
 let auth;try{auth=await streamerAuth(req);}catch(e){reply(res,e.status||401,{error:e.message});return true;}
 const owner=auth.user.id;
 try{
  if(p==="/api/streamer/sessions"&&req.method==="GET"){
   const rows=await db("/rest/v1/streamer_sessions?owner_id=eq."+owner+"&select=*&order=created_at.desc&limit=50");reply(res,200,{sessions:rows||[]});return true;
  }
  if(p==="/api/streamer/sessions"&&req.method==="POST"){
   const b=await parseBody(req);const title=clean(b.title,100);if(!title)throw Object.assign(new Error("Stream title is required"),{status:400});
   const telegramPost=await verifyStreamerPost(b.telegram_post_url,owner);
   const created=await db("/rest/v1/streamer_sessions",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({owner_id:owner,title,description:clean(b.description,500),is_private:!!b.is_private,max_per_sender:Math.max(1,Math.min(30,Number(b.max_per_sender)||3)),telegram_channel_id:telegramPost.channelId,telegram_post_id:telegramPost.postId,telegram_post_url:telegramPost.postUrl,telegram_discussion_chat_id:telegramPost.discussionChatId})});
   const session=created?.[0];if(!session)throw new Error("Could not create session");reply(res,201,{session,telegram_posted:true});return true;
  }
  let m=p.match(/^\/api\/streamer\/sessions\/([0-9a-f-]+)\/submissions$/);if(m&&req.method==="GET"){
   const s=await ownedSession(m[1],owner);const rows=await db("/rest/v1/streamer_submissions?session_id=eq."+s.id+"&select=*&order=queue_position.asc,created_at.asc&limit=300");const coverUrls=await storageSignedUrls((rows||[]).map(row=>row.cover_path).filter(Boolean)).catch(error=>{console.warn("[streamer] cover URL batch failed:",error.message);return new Map();});for(const row of rows||[])row.cover_url=row.cover_path?(coverUrls.get(row.cover_path)||null):null;reply(res,200,{submissions:rows||[]});return true;
  }
  m=p.match(/^\/api\/streamer\/sessions\/([0-9a-f-]+)$/);if(m&&req.method==="PATCH"){
   const s=await ownedSession(m[1],owner),b=await parseBody(req),patch={};if(typeof b.accepting==="boolean")patch.accepting=b.accepting;if(b.status==="finished"){patch.status="finished";patch.accepting=false;patch.finished_at=new Date().toISOString();}if(!Object.keys(patch).length)throw Object.assign(new Error("No valid changes"),{status:400});
   const rows=await db("/rest/v1/streamer_sessions?id=eq."+s.id,{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(patch)});reply(res,200,{session:rows?.[0]||{...s,...patch}});return true;
  }
  m=p.match(/^\/api\/streamer\/sessions\/([0-9a-f-]+)\/reorder$/);if(m&&req.method==="POST"){
   const s=await ownedSession(m[1],owner),b=await parseBody(req);if(!Array.isArray(b.ids)||b.ids.length>500)throw Object.assign(new Error("Invalid queue order"),{status:400});
   for(let i=0;i<b.ids.length;i++)await db("/rest/v1/streamer_submissions?id=eq."+encodeURIComponent(b.ids[i])+"&session_id=eq."+s.id+"&status=eq.queued",{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({queue_position:i+1})});reply(res,200,{ok:true});return true;
  }
  m=p.match(/^\/api\/streamer\/sessions\/([0-9a-f-]+)\/playlist$/);if(m&&req.method==="GET"){
   const s=await ownedSession(m[1],owner);
   const selectedId=new URL(req.url,"http://localhost").searchParams.get("selected");
   if(!selectedId)throw Object.assign(new Error("Select a track before loading the player queue."),{status:400});
   const rows=await db("/rest/v1/streamer_submissions?session_id=eq."+s.id+"&select=id,title,artist_name,audio_path,source_url,cover_path,status,queue_position,created_at&order=queue_position.asc,created_at.asc&limit=300");
   const selected=(rows||[]).find(row=>String(row.id)===String(selectedId));
   if(!selected)throw Object.assign(new Error("Track not found in this stream."),{status:404});
   if(selected.source_url){reply(res,200,{external:true,url:selected.source_url,tracks:[],initialIndex:0});return true;}
   if(!selected.audio_path)throw Object.assign(new Error("This submission has no playable audio file."),{status:404});
   const active=(rows||[]).filter(row=>["queued","playing"].includes(row.status)&&row.audio_path);
   let lineup=active;let selectedIndex=lineup.findIndex(row=>String(row.id)===String(selected.id));
   if(selectedIndex<0){lineup=[selected,...active.filter(row=>String(row.id)!==String(selected.id))];selectedIndex=0;}
   const start=Math.max(0,selectedIndex-5),visible=lineup.slice(start,start+30);
   const paths=visible.flatMap(row=>[row.audio_path,row.cover_path].filter(Boolean));
   const signedUrls=await storageSignedUrls(paths);
   const tracks=visible.map(row=>({
    id:String(row.id),title:row.title||"Untitled track",artist:row.artist_name||"Telegram sender",
    cover:row.cover_path?(signedUrls.get(row.cover_path)||""):"",
    src:signedUrls.get(row.audio_path)||"",
   }));
   const missingAudio=tracks.find(row=>!row.src);if(missingAudio)throw Object.assign(new Error("An audio file is not available in storage."),{status:404});
   const initialIndex=visible.findIndex(row=>String(row.id)===String(selected.id));
   console.info("[streamer] playlist ready",JSON.stringify({sessionId:s.id,trackCount:tracks.length,selectedIndex:initialIndex}));
   reply(res,200,{external:false,tracks,initialIndex:Math.max(0,initialIndex)});return true;
  }
  m=p.match(/^\/api\/streamer\/submissions\/([0-9a-f-]+)\/audio$/);if(m&&req.method==="GET"){
   const rows=await db("/rest/v1/streamer_submissions?id=eq."+m[1]+"&select=id,session_id,audio_path,source_url");if(!rows?.[0])throw Object.assign(new Error("Track not found"),{status:404});await ownedSession(rows[0].session_id,owner);if(rows[0].source_url){reply(res,200,{url:rows[0].source_url,external:true});return true;}if(!rows[0].audio_path)throw Object.assign(new Error("Audio file is unavailable"),{status:404});reply(res,200,{url:await storageSignedUrl(rows[0].audio_path),external:false});return true;
  }
  m=p.match(/^\/api\/streamer\/submissions\/([0-9a-f-]+)\/(status|review)$/);if(m){
   const rows=await db("/rest/v1/streamer_submissions?id=eq."+m[1]+"&select=id,session_id,status,reviewed_at");if(!rows?.[0])throw Object.assign(new Error("Submission not found"),{status:404});await ownedSession(rows[0].session_id,owner);const b=await parseBody(req);
   if(m[2]==="status"&&req.method==="PATCH"){
    if(!["queued","playing","removed"].includes(b.status))throw Object.assign(new Error("Invalid status"),{status:400});const patch={status:b.status};if(b.status==="queued"&&b.clear_review===true){patch.rating=null;patch.review=null;patch.reviewed_at=null;patch.reviewed_by=null;patch.is_favorite=false;}const changed=await db("/rest/v1/streamer_submissions?id=eq."+m[1],{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(patch)});reply(res,200,{submission:changed?.[0]});return true;
   }
   if(m[2]==="review"&&req.method==="POST"){
    if(rows[0].reviewed_at)throw Object.assign(new Error("This track has already been reviewed. Re-open it and explicitly request a rating change in a future revision."),{status:409});if(!["accepted","skipped","rejected","favorite"].includes(b.decision))throw Object.assign(new Error("Invalid review decision"),{status:400});
    const patch={status:b.decision==="favorite"?"accepted":b.decision,reviewed_by:owner,reviewed_at:new Date().toISOString(),review:clean(b.review,1500)||null,is_favorite:b.decision==="favorite"};if(["accepted","favorite"].includes(b.decision)){const rating=Number(b.rating);if(!Number.isFinite(rating)||rating<0||rating>10)throw Object.assign(new Error("Rating must be between 0 and 10"),{status:400});patch.rating=rating;}
    const changed=await db("/rest/v1/streamer_submissions?id=eq."+m[1]+"&reviewed_at=is.null",{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(patch)});if(!changed?.length)throw Object.assign(new Error("This track was already reviewed"),{status:409});reply(res,200,{submission:changed[0]});return true;
   }
  }
  reply(res,404,{error:"Streamer endpoint not found"});return true;
 }catch(e){console.error("Streamer API:",e);reply(res,e.status||500,{error:e.message||"Streamer request failed"});return true;}
}

function queueTelegramUpdate(update){
 const chat=update?.message?.chat?.id;
 const previous=chat===undefined||chat===null?Promise.resolve():(telegramQueues.get(chat)||Promise.resolve());
 const task=previous.catch(()=>{}).then(async()=>{
  try{await updateBot(update);}
  catch(e){
   console.error("Telegram update:",e);
   if(chat!==undefined&&chat!==null)await say(chat,"Ошибка обработки: "+String(e.message||e).slice(0,300)).catch(err=>console.error("Telegram error reply:",err));
  }
 });
 if(chat!==undefined&&chat!==null){
  telegramQueues.set(chat,task);
  task.then(()=>{if(telegramQueues.get(chat)===task)telegramQueues.delete(chat);});
 }
 return task;
}
const server=http.createServer(async(req,res)=>{const u=new URL(req.url||"/","http://"+(req.headers.host||"localhost")),p=u.pathname;res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");res.setHeader("X-Frame-Options","ALLOWALL");res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
if(await handleStreamerApi(req,res,u,p))return;
if(p==="/health"||p==="/healthz")return reply(res,200,{status:"ok",service:"unheard",telegramConfigured:!!(BOT&&HOOK_SECRET&&SERVICE)});
if(p==="/telegram/status"&&req.method==="GET"){if(!BOT)return reply(res,200,{configured:false});try{const [me,wh]=await Promise.all([tg("getMe",{}),tg("getWebhookInfo",{})]);let discussionGroupsResolved=0;const active=await db("/rest/v1/streamer_sessions?status=eq.live&telegram_discussion_chat_id=is.null&select=id,telegram_channel_id");for(const session of active||[]){if(!session.telegram_channel_id)continue;try{const channel=await tg("getChat",{chat_id:session.telegram_channel_id});if(channel?.linked_chat_id){await db("/rest/v1/streamer_sessions?id=eq."+encodeURIComponent(session.id),{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({telegram_discussion_chat_id:channel.linked_chat_id})});discussionGroupsResolved++;}}catch(e){console.warn("[telegram] could not resolve linked discussion for session",session.id,e.message);}}return reply(res,200,{configured:true,telegramOk:true,bot:me.username||null,discussionGroupsResolved,webhook:{configured:!!wh.url,url:wh.url||null,pendingUpdateCount:wh.pending_update_count||0,lastErrorDate:wh.last_error_date||null,lastErrorMessage:wh.last_error_message||null,lastSynchronizationErrorDate:wh.last_synchronization_error_date||null,allowedUpdates:wh.allowed_updates||null}});}catch(e){console.error("Telegram status:",e.message);return reply(res,502,{configured:true,error:"Telegram API status check failed"});}}
if(p==="/telegram/setup"&&req.method==="POST"){if(!BOT||!HOOK_SECRET)return reply(res,503,{ok:false,error:"Telegram bot is not configured"});if(req.headers["x-telegram-setup-secret"]!==HOOK_SECRET)return reply(res,401,{ok:false,error:"Unauthorized"});try{const result=await tg("setWebhook",{url:"https://unheard-wcgs.onrender.com/telegram/webhook",secret_token:HOOK_SECRET,allowed_updates:["message"]});return reply(res,200,{ok:true,result,webhook:"https://unheard-wcgs.onrender.com/telegram/webhook"});}catch(e){return reply(res,502,{ok:false,error:"Не удалось подключить Telegram webhook"});}}
if(p==="/api/config")return reply(res,200,{supabaseUrl:process.env.SUPABASE_URL||"",supabasePublishableKey:process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||""});
if(p==="/telegram/webhook"&&req.method==="POST"){if(!BOT||!HOOK_SECRET||!SERVICE)return reply(res,503,{error:"Telegram integration is not configured"});if(req.headers["x-telegram-bot-api-secret-token"]!==HOOK_SECRET)return reply(res,401,{error:"Unauthorized"});let raw="";req.setEncoding("utf8");for await(const chunk of req){raw+=chunk;if(raw.length>1024*1024)return reply(res,413,{error:"Payload too large"});}let update;try{update=JSON.parse(raw||"{}");}catch(e){return reply(res,400,{ok:false,error:"Invalid JSON"});}const incoming=update.message||update.edited_message||update.channel_post||update.edited_channel_post||null;console.info("[telegram] webhook received",JSON.stringify({updateId:update.update_id??null,updateType:update.message?"message":update.edited_message?"edited_message":update.channel_post?"channel_post":update.edited_channel_post?"edited_channel_post":"other",chatId:incoming?.chat?.id??null,chatType:incoming?.chat?.type??null,messageId:incoming?.message_id??null,threadId:incoming?.message_thread_id??null,replyToId:incoming?.reply_to_message?.message_id??null,from:!!incoming?.from,senderChat:!!incoming?.sender_chat,automaticForward:!!incoming?.is_automatic_forward,audio:!!incoming?.audio,document:!!incoming?.document}));reply(res,200,{ok:true});setImmediate(()=>{void (async()=>{try{if(Number.isFinite(Number(update.update_id))){const inserted=await db("/rest/v1/telegram_webhook_updates",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({update_id:Number(update.update_id)})});if(!inserted?.length){console.info("[telegram] duplicate update ignored",update.update_id);return;}}await queueTelegramUpdate(update);}catch(e){console.error("Telegram webhook processing:",e);}})();});return;}
if(p==="/app"){res.writeHead(302,{Location:"/","Cache-Control":"no-store"});return res.end();}
const isReleaseRoute=p==="/album"||p.startsWith("/album/")||p==="/track"||p.startsWith("/track/");
const isStreamerRoute=p==="/streamer"||p.startsWith("/streamer/");
const isAuthRoute=p==="/login"||p==="/sign-up"||p==="/reset-password";
if(p==="/"||p==="/index.html"||p.startsWith("/assets/")||p==="/app/"||p.startsWith("/app/assets/")||isReleaseRoute||isAuthRoute||isStreamerRoute){
 const dist=path.join(__dirname,"frontend","dist");
 const relative=(p==="/"||p==="/index.html"||p==="/app/"||isReleaseRoute||isAuthRoute||isStreamerRoute)?"index.html":p.startsWith("/app/")?p.slice("/app/".length):p.slice(1);
 const target=path.resolve(dist,relative);
 if(!target.startsWith(path.resolve(dist)+path.sep)){res.writeHead(400);return res.end("Bad path");}
 const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2"};
 fs.readFile(target,(e,data)=>{if(e){res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});return res.end("React build asset not found.");}res.writeHead(200,{"Content-Type":types[path.extname(target)]||"application/octet-stream","Cache-Control":target.endsWith(".html")?"no-cache, no-store, must-revalidate":"public, max-age=31536000, immutable"});res.end(data);});return;
}
if(p==="/favicon.ico"){res.writeHead(204);return res.end();}
if(p==="/legacy"||p==="/legacy/"){fs.readFile(INDEX_FILE,(e,html)=>{if(e){console.error(e);res.writeHead(500);return res.end("Legacy app is unavailable.");}res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate"});res.end(html);});return;}
res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});return res.end("Not found");});
server.listen(PORT,HOST,()=>console.log("UNHEARD listening on "+PORT));process.on("SIGTERM",()=>server.close(()=>process.exit(0)));
