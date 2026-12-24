import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Radio } from "lucide-react";
import "./streamer-dashboard.css";
import { useRef } from "react";
import { useStreamerTranslations } from "./streamer-i18n";
export default function PublicStreamSession({code,onBack,language="en"}){
 const rootRef=useRef(null);useStreamerTranslations(rootRef,language);
 const [session,setSession]=useState(null),[error,setError]=useState("");
 useEffect(()=>{let active=true;fetch(`/api/streamer/public/${encodeURIComponent(code)}`).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Stream unavailable");return d.session;}).then(s=>{if(active)setSession(s);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[code]);
 const chat=session?.telegram_post_url||null;
 return <main ref={rootRef} className="streamer-page"><header className="streamer-top"><button className="streamer-back" onClick={onBack}><ArrowLeft size={16}/> UNHEARD</button><div><span className="streamer-eyebrow">UNHEARD · LIVE SESSION</span><h1>Streamer Mode<span>.</span></h1></div></header><section className="streamer-create glass3d"><div className="streamer-create-icon"><Radio/></div>{error?<><h2>Stream unavailable</h2><p>{error}</p></>:!session?<p>Loading stream…</p>:<><p className="streamer-eyebrow">{session.accepting?"LIVE · ACCEPTING TRACKS":"LIVE · SUBMISSIONS PAUSED"}</p><h2>{session.title}</h2><p>{session.description}</p><p className="streamer-public-instructions">To submit a track, open the Telegram post and reply to it with an MP3, WAV or FLAC file. Your submission will appear in the streamer’s UNHEARD queue.</p>{chat?<a className="streamer-primary streamer-telegram-link" href={chat} target="_blank" rel="noreferrer">Open Telegram comments <ExternalLink size={16}/></a>:<p>Telegram discussion link is not available yet.</p>}</>}</section></main>;
}
