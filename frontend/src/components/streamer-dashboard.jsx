import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Clock3, ExternalLink, Heart, ListMusic, LoaderCircle, Pause, Play, Plus, Radio, RefreshCw, SkipForward, Trash2, X } from "lucide-react";
import "./streamer-dashboard.css";
import { useStreamerTranslations } from "./streamer-i18n";

const preloadMusicPlayerCard = () => import("./ui/music-player-card");
const MusicPlayerCard = lazy(() => preloadMusicPlayerCard().then((module) => ({ default: module.MusicPlayerCard })));

const fmt = (value) => new Date(value).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
const api = async (path, token, options={}) => {
  const response = await fetch(path,{...options,headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`,...(options.headers||{})}});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||`Request failed (${response.status})`);
  return data;
};

export default function StreamerDashboard({supabase,currentUser,profile,onBack,language="en"}) {
  const rootRef=useRef(null);useStreamerTranslations(rootRef,language);
  const [sessions,setSessions]=useState([]),[session,setSession]=useState(null),[items,setItems]=useState([]),[currentId,setCurrentId]=useState(null);
  const [title,setTitle]=useState("UNHEARD LIVE"),[description,setDescription]=useState("Send your track in the comments below."),[telegramPostUrl,setTelegramPostUrl]=useState(""),[privateMode,setPrivateMode]=useState(false),[limit,setLimit]=useState(3);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[score,setScore]=useState(8),[review,setReview]=useState(""),[audioUrl,setAudioUrl]=useState(""),[externalUrl,setExternalUrl]=useState(""),[playing,setPlaying]=useState(false),[playerTracks,setPlayerTracks]=useState([]),[playerInitialIndex,setPlayerInitialIndex]=useState(0),[playerGeneration,setPlayerGeneration]=useState(0);
  const dragId=useRef(null); const selectionRequest=useRef(0); const returnStatusById=useRef(new Map());
  useEffect(()=>{void preloadMusicPlayerCard().catch(()=>{});},[]);
  useEffect(()=>{setDescription(value=>value==="Send your track in the comments below."||value==="Отправьте трек в комментариях под постом."?(language==="ru"?"Отправьте трек в комментариях под постом.":"Send your track in the comments below."):value);},[language]);
  const token=useCallback(async()=>{const {data}=await supabase.auth.getSession();if(!data.session?.access_token)throw new Error("Sign in again to continue.");return data.session.access_token;},[supabase]);
  const refresh=useCallback(async(id)=>{const t=await token();const [s,q]=await Promise.all([api(`/api/streamer/sessions`,t),api(`/api/streamer/sessions/${id}/submissions`,t)]);setSessions(s.sessions||[]);setSession((s.sessions||[]).find(x=>x.id===id)||null);setItems(q.submissions||[]);},[token]);
  useEffect(()=>{let active=true;(async()=>{try{const t=await token();const r=await api("/api/streamer/sessions",t);if(!active)return;setSessions(r.sessions||[]);if(r.sessions?.[0]){const q=await api(`/api/streamer/sessions/${r.sessions[0].id}/submissions`,t);if(!active)return;setSession(r.sessions[0]);setItems(q.submissions||[]);}}catch(e){if(active)setMessage(e.message);}})();return()=>{active=false;};},[token]);
  useEffect(()=>{if(!session||!supabase)return;const channel=supabase.channel(`streamer-${session.id}`).on("postgres_changes",{event:"*",schema:"public",table:"streamer_submissions",filter:`session_id=eq.${session.id}`},()=>refresh(session.id).catch(e=>setMessage(e.message))).subscribe();const timer=setInterval(()=>refresh(session.id).catch(()=>{}),15000);return()=>{clearInterval(timer);supabase.removeChannel(channel);};},[session?.id,supabase,refresh]);
  const current=items.find(x=>x.id===currentId)||items.find(x=>x.status==="playing")||null;
  const queued=items.filter(x=>x.status==="queued");
  const stats=useMemo(()=>{const rated=items.filter(x=>x.rating!==null&&x.rating!==undefined);return {total:items.length,played:items.filter(x=>["playing","accepted","skipped","rejected"].includes(x.status)).length,rated:rated.length,skipped:items.filter(x=>x.status==="skipped").length,average:rated.length?(rated.reduce((a,x)=>a+Number(x.rating),0)/rated.length).toFixed(1):"—",senders:new Set(items.map(x=>x.telegram_user_id)).size};},[items]);
  const bestTrack=items.filter(x=>x.rating!==null&&x.rating!==undefined).sort((a,b)=>Number(b.rating)-Number(a.rating))[0]||null;
  const exportResults=()=>{const cols=["title","artist_name","telegram_username","telegram_user_id","status","rating","review","created_at","source_link"];const csv=[cols.join(","),...items.map(row=>cols.map(key=>'"'+String(row[key]??"").replace(/"/g,'""')+'"').join(","))].join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`unheard-stream-${session?.public_code||"archive"}.csv`;a.click();URL.revokeObjectURL(url);};
  const selectTrack=async(track)=>{
    const requestId=++selectionRequest.current;
    setCurrentId(track.id);setPlaying(false);setScore(8);setReview("");setAudioUrl("");setExternalUrl("");setPlayerTracks([]);setPlayerInitialIndex(0);setPlayerGeneration(value=>value+1);setMessage("");
    try{
      const t=await token();
      const result=await api(`/api/streamer/sessions/${session.id}/playlist?selected=${encodeURIComponent(track.id)}`,t);
      if(requestId!==selectionRequest.current)return;
      if(result.external){setExternalUrl(result.url);}
      else{
        const list=Array.isArray(result.tracks)?result.tracks:[];
        if(!list.length)throw new Error("No playable audio was found for this stream submission.");
        const initialIndex=Math.max(0,Math.min(list.length-1,Number(result.initialIndex)||0));
        setPlayerTracks(list);setPlayerInitialIndex(initialIndex);setAudioUrl(list[initialIndex]?.src||"");
      }
      const previous=items.find((row)=>row.status==="playing"&&row.id!==track.id);
      if(previous){
        const previousStatus=returnStatusById.current.get(previous.id)||"queued";
        await api(`/api/streamer/submissions/${previous.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:previousStatus})});
      }
      if(requestId!==selectionRequest.current)return;
      if(!returnStatusById.current.has(track.id))returnStatusById.current.set(track.id,track.status==="playing"?"queued":track.status);
      await api(`/api/streamer/submissions/${track.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:"playing"})});
      if(requestId===selectionRequest.current)await refresh(session.id);
    }catch(e){if(requestId===selectionRequest.current){setAudioUrl("");setExternalUrl("");setPlayerTracks([]);setCurrentId(null);setMessage(e.message);}}
  };
  const handlePlayerTrackChange=useCallback((index,playerTrack)=>{
    const next=items.find((row)=>String(row.id)===String(playerTrack.id));
    if(!next||String(next.id)===String(currentId))return;
    const previous=items.find((row)=>row.status==="playing"&&String(row.id)!==String(next.id));
    if(!returnStatusById.current.has(next.id))returnStatusById.current.set(next.id,next.status==="playing"?"queued":next.status);
    setCurrentId(next.id);setScore(8);setReview("");
    void (async()=>{
      const t=await token();
      if(previous){const previousStatus=returnStatusById.current.get(previous.id)||"queued";await api(`/api/streamer/submissions/${previous.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:previousStatus})});}
      await api(`/api/streamer/submissions/${next.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:"playing"})});
      await refresh(session.id);
    })().catch(error=>setMessage(error.message));
  },[items,currentId,token,refresh,session?.id]);
  const action=async(track,decision)=>{selectionRequest.current++;setAudioUrl("");setExternalUrl("");setPlayerTracks([]);setPlayerInitialIndex(0);setPlaying(false);try{const t=await token();await api(`/api/streamer/submissions/${track.id}/review`,t,{method:"POST",body:JSON.stringify({decision,rating:score,review})});returnStatusById.current.set(track.id,decision==="favorite"?"accepted":decision);setReview("");setScore(8);setCurrentId(null);setAudioUrl("");setExternalUrl("");setPlayerTracks([]);setPlayerInitialIndex(0);setPlaying(false);await refresh(session.id);const next=queued.find(x=>x.id!==track.id);if(next)await selectTrack(next);}catch(e){setMessage(e.message);}};
  const create=async(e)=>{e.preventDefault();setBusy(true);setMessage("");try{const t=await token();const r=await api("/api/streamer/sessions",t,{method:"POST",body:JSON.stringify({title,description,telegram_post_url:telegramPostUrl,is_private:privateMode,max_per_sender:Number(limit)})});setSessions(v=>[r.session,...v]);setSession(r.session);setItems([]);setMessage("Stream session created and linked to your Telegram post.");}catch(e){setMessage(e.message);}finally{setBusy(false);}};
  const control=async(payload)=>{try{const t=await token();const r=await api(`/api/streamer/sessions/${session.id}`,t,{method:"PATCH",body:JSON.stringify(payload)});setSession(r.session);await refresh(session.id);}catch(e){setMessage(e.message);}};
  const move=async(track,delta)=>{const next=[...queued],i=next.findIndex(x=>x.id===track.id),j=i+delta;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];setItems(v=>[...v.filter(x=>x.status!=="queued"),...next]);try{const t=await token();await api(`/api/streamer/sessions/${session.id}/reorder`,t,{method:"POST",body:JSON.stringify({ids:next.map(x=>x.id)})});}catch(e){setMessage(e.message);}};
  const activeTrack=current||items.find(x=>x.id===currentId);
  return <MotionConfig reducedMotion="user"><motion.section ref={rootRef} className="streamer-page" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.3,ease:[.22,1,.36,1]}}>
    <header className="streamer-top"><button className="streamer-back" onClick={onBack}><ArrowLeft size={16}/> UNHEARD</button><div><span className="streamer-eyebrow">UNHEARD · LIVE TOOLS</span><h1>Streamer Mode<span>.</span></h1></div><div className="streamer-user">{profile?.username||currentUser?.email||"Streamer"}</div></header>
    {!session?<div className="streamer-create glass3d"><div className="streamer-create-icon"><Radio/></div><p className="streamer-eyebrow">START A SESSION</p><h2>Create your stream queue</h2><form onSubmit={create}><label>Stream title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} required/></label><label>Telegram post description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500}/></label><label>Telegram post URL<input type="url" value={telegramPostUrl} onChange={e=>setTelegramPostUrl(e.target.value)} placeholder="https://t.me/yourchannel/123" required/></label><p className="streamer-post-help">Paste a link to your own published Telegram channel post. The bot will connect to its linked discussion thread. Only replies to that exact post enter this stream queue.</p><p className="streamer-post-help">Connect Telegram to your UNHEARD account first. Add the UNHEARD bot to the linked discussion group and allow it to read messages. The bot does not need channel administrator rights.</p><div className="streamer-form-row"><label>Tracks per sender<input type="number" min="1" max="30" value={limit} onChange={e=>setLimit(e.target.value)}/></label><label className="streamer-check"><input type="checkbox" checked={privateMode} onChange={e=>setPrivateMode(e.target.checked)}/> Private session</label></div><button className="streamer-primary" disabled={busy}>{busy?<LoaderCircle className="spin"/>:<Plus size={16}/>} Create stream session</button></form>{sessions.length>0&&<div className="streamer-previous"><p>Previous sessions</p>{sessions.map(s=><button key={s.id} onClick={()=>refresh(s.id)}>{s.title}<span>{s.status}</span></button>)}</div>}</div>:<>
      <div className="streamer-session-bar glass3d"><div><span className="streamer-live-dot"/><div><b>{session.title}</b><small>{session.status==="finished"?"Finished":session.accepting?"Accepting submissions":"Submissions paused"} · {queued.length} waiting</small>{session.telegram_post_url&&<div className="streamer-post-share"><a className="streamer-session-share" href={session.telegram_post_url} target="_blank" rel="noreferrer">Open your Telegram post <ExternalLink size={12}/></a><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(session.telegram_post_url);setMessage("Telegram post link copied.");}catch{setMessage("Could not copy the Telegram link. Open the post and copy its URL.");}}}>Copy link</button></div>}</div></div><div className="streamer-session-actions"><button onClick={()=>control({accepting:!session.accepting})}>{session.accepting?"Pause submissions":"Resume submissions"}</button><button onClick={()=>control({status:"finished",accepting:false})} disabled={session.status==="finished"}>End stream</button><button onClick={exportResults}>Export CSV</button><button onClick={()=>{selectionRequest.current++;setAudioUrl("");setExternalUrl("");setPlayerTracks([]);setPlayerInitialIndex(0);setSession(null);setItems([]);setCurrentId(null);}}>New session</button></div></div>
      <div className="streamer-stats">{[["Received",stats.total],["Processed",stats.played],["Rated",stats.rated],["Skipped",stats.skipped],["Average",stats.average],["Senders",stats.senders],["Top score",bestTrack?`${bestTrack.rating}/10`:"—"]].map(([k,v])=><div key={k} className="glass3d"><small>{k}</small><strong>{v}</strong></div>)}</div>
      <div className="streamer-workspace"><aside className="streamer-queue glass3d"><div className="streamer-panel-head"><div><span className="streamer-eyebrow">INCOMING</span><h2>Queue <small>{queued.length}</small></h2></div><button onClick={()=>refresh(session.id)} title="Refresh"><RefreshCw size={16}/></button></div><div className="streamer-queue-list"><AnimatePresence initial={false}>{queued.map((track,index)=><motion.article layout key={track.id} initial={{opacity:0,y:10,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-8,scale:.98}} transition={{layout:{type:"spring",stiffness:420,damping:34},opacity:{duration:.18},y:{duration:.2}}} draggable onDragStart={()=>{dragId.current=track.id;}} onDragOver={e=>e.preventDefault()} onDrop={async()=>{const from=queued.findIndex(x=>x.id===dragId.current),to=index;if(from<0||from===to)return;const ids=queued.map(x=>x.id);ids.splice(to,0,ids.splice(from,1)[0]);try{const t=await token();await api(`/api/streamer/sessions/${session.id}/reorder`,t,{method:"POST",body:JSON.stringify({ids})});await refresh(session.id);}catch(e){setMessage(e.message);}}} className={current?.id===track.id?"selected":""}><button className="streamer-queue-main" onClick={()=>selectTrack(track)}><span className="streamer-track-index">{String(index+1).padStart(2,"0")}</span>{track.cover_url?<img className="streamer-queue-cover" src={track.cover_url} alt=""/>:<span className="streamer-queue-cover streamer-queue-cover-empty"><ListMusic size={14}/></span>}<span><b>{track.title}</b><small>{track.artist_name} · @{track.telegram_username||"telegram user"}</small><small>{fmt(track.created_at)}</small></span></button><div className="streamer-queue-tools"><button onClick={()=>move(track,-1)} aria-label="Move up"><ChevronUp size={14}/></button><button onClick={()=>move(track,1)} aria-label="Move down"><ChevronDown size={14}/></button><button onClick={async()=>{try{const t=await token();await api(`/api/streamer/submissions/${track.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:"removed"})});await refresh(session.id);}catch(e){setMessage(e.message);}}} aria-label="Remove"><Trash2 size={14}/></button></div></motion.article>)}{!queued.length&&<motion.p key="queue-empty" className="streamer-empty" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>New Telegram submissions will appear here automatically.</motion.p>}</AnimatePresence></div></aside>
      <section className="streamer-player glass3d">
        <div className="streamer-panel-head streamer-player-head"><div><span className="streamer-eyebrow">NOW PLAYING</span><h2>{activeTrack ? "UNHEARD PLAYER" : "Ready when you are"}</h2></div>{activeTrack&&<span className="streamer-player-live"><i/>{playing?"PLAYING":"SELECTED"}</span>}</div>
        <AnimatePresence mode="wait" initial={false}>
          {activeTrack ? (
            <motion.div key={playerGeneration} className="streamer-player-current" initial={{opacity:0,y:14,filter:"blur(8px)"}} animate={{opacity:1,y:0,filter:"blur(0px)"}} exit={{opacity:0,y:-10,filter:"blur(6px)"}} transition={{duration:.28,ease:[.22,1,.36,1]}}>
              <AnimatePresence mode="wait" initial={false}><motion.div key={activeTrack.id} className="streamer-player-sender-line" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}} transition={{duration:.18}}>Submitted by <b>{activeTrack.telegram_first_name||activeTrack.telegram_username||"Telegram sender"}</b></motion.div></AnimatePresence>
              {audioUrl ? (
                <Suspense fallback={<div className="streamer-player-loading"><LoaderCircle className="spin"/><span>Loading UNHEARD player…</span></div>}>
                  <MusicPlayerCard
                    key={`${session?.id}:${playerGeneration}`}
                    className="streamer-music-player"
                    tracks={playerTracks}
                    initialIndex={playerInitialIndex}
                    autoPlay
                    language={language}
                    onPlaybackStateChange={(isPlaying)=>setPlaying(isPlaying)}
                    onTrackChange={handlePlayerTrackChange}
                  />
                </Suspense>
              ) : externalUrl ? (
                <a className="streamer-external-play" href={externalUrl} target="_blank" rel="noreferrer">Open track on music platform <ExternalLink size={14}/></a>
              ) : (
                <div className="streamer-player-loading"><LoaderCircle className="spin"/><span>Preparing audio…</span></div>
              )}
              <div className="streamer-rating">
                <label>Rating <strong>{score.toFixed(1)}/10</strong><input type="range" min="0" max="10" step="0.5" value={score} onChange={e=>setScore(Number(e.target.value))}/></label>
                <textarea value={review} onChange={e=>setReview(e.target.value)} placeholder="Private stream note (optional)"/>
                <div><button onClick={()=>action(activeTrack,"accepted")}><Check size={15}/> Accept & rate</button><button onClick={()=>action(activeTrack,"skipped")}><SkipForward size={15}/> Skip</button><button onClick={()=>action(activeTrack,"rejected")}><X size={15}/> Reject</button><button onClick={()=>action(activeTrack,"favorite")}><Heart size={15}/> Favorite</button></div>
              </div>
            </motion.div>
          ) : (
            <motion.div className="streamer-empty streamer-no-track" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.22}}>
              <ListMusic size={42}/><h2>Ready when you are</h2><p>Select a track from the queue to start listening.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
      <aside className="streamer-sender glass3d"><span className="streamer-eyebrow">SUBMISSION INFO</span>{activeTrack?<><div className="streamer-sender-avatar">{(activeTrack.telegram_first_name||activeTrack.telegram_username||"T").slice(0,1).toUpperCase()}</div><h2>{activeTrack.telegram_first_name||activeTrack.telegram_username||"Telegram sender"}</h2><p>@{activeTrack.telegram_username||"username unavailable"}</p>{activeTrack.profile_id&&<span className="streamer-linked-profile">Verified linked UNHEARD account</span>}{!activeTrack.profile_id&&activeTrack.suggested_profile_username&&<span className="streamer-linked-profile">Possible UNHEARD match: {activeTrack.suggested_profile_username} · not verified</span>}<div className="streamer-sender-meta"><span>Telegram ID</span><b>{activeTrack.telegram_user_id}</b><span>Submitted</span><b>{fmt(activeTrack.created_at)}</b><span>Source</span><a href={activeTrack.source_link||"#"} target="_blank" rel="noreferrer">Open message <ExternalLink size={12}/></a></div><h3>Previous submissions</h3>{items.filter(x=>x.telegram_user_id===activeTrack.telegram_user_id&&x.id!==activeTrack.id).slice(0,6).map(x=><div className="streamer-history" key={x.id}><span>{x.title}</span><b>{x.rating??"—"}</b></div>)}</>:<p className="streamer-empty">Sender details appear when a track is selected.</p>}</aside></div>
      <div className="streamer-history-table glass3d"><div className="streamer-panel-head"><div><span className="streamer-eyebrow">SESSION ARCHIVE</span><h2>Processed tracks</h2></div></div><AnimatePresence initial={false}>{items.filter(x=>x.status!=="queued"&&x.status!=="playing").map(x=><motion.div layout className="streamer-processed" key={x.id} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:.2}}><span><b>{x.title}</b><small>{x.artist_name} · @{x.telegram_username||"user"}</small></span><strong>{x.rating??"—"}/10</strong><span>{x.status}</span><button onClick={()=>selectTrack(x)}><Play size={14}/> Replay</button><button onClick={async()=>{try{const t=await token();await api(`/api/streamer/submissions/${x.id}/status`,t,{method:"PATCH",body:JSON.stringify({status:"queued",clear_review:true})});await refresh(session.id);}catch(e){setMessage(e.message);}}}>Return to queue</button></motion.div>)}</AnimatePresence></div>
    </>}
    {message&&<div className="streamer-toast" role="status">{message}<button onClick={()=>setMessage("")}>×</button></div>}
  </motion.section></MotionConfig>;
}
