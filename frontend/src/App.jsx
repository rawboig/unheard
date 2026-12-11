import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

function Cover({ src, title, className = "" }) {
  return (
    <div className={`artwork ${className}`}>
      {src ? <img src={src} alt={`Обложка: ${title}`} loading="lazy" decoding="async" /> : <span>{(title || "UH").slice(0, 2).toUpperCase()}</span>}
    </div>
  );
}

function ReleaseCard({ item, album, onOpen }) {
  const score = Number(item.average_score || 0);
  const count = Number(item.rating_count || 0);
  return (
    <button className={`release-card ${album ? "album-card" : ""}`} onClick={() => onOpen(item)} type="button">
      <div className="card-art-wrap">
        {album && <><span className="album-back album-back-one" /><span className="album-back album-back-two" /></>}
        <Cover src={item.cover_url} title={item.title} />
        {album && <span className="album-stamp">ALBUM · {item.tracks?.length || 0} TRACKS</span>}
      </div>
      <div className="card-copy">
        <div className="card-title-row">
          <h2>{item.title}</h2>
          <span className={`card-score ${count ? "has-score" : ""}`}>{count ? score.toFixed(1) : "—"}</span>
        </div>
        <p className="card-artist">{item.artist_name || item.artist || "UNHEARD artist"}{item.feat ? ` feat. ${item.feat}` : ""}</p>
        <div className="card-meta">
          <span>{album ? "АЛЬБОМ" : item.genre || "ТРЕК"}</span>
          <span>{count ? `${count} оценок` : "Пока без оценок"}</span>
        </div>
      </div>
    </button>
  );
}

export default function App() {
  const [supabase, setSupabase] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("Все");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [socialList, setSocialList] = useState(null);
  const [socialBusy, setSocialBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [viewedProfile, setViewedProfile] = useState(null);
  const [profileTracks, setProfileTracks] = useState([]);
  const [profileAlbums, setProfileAlbums] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHandle, setEditHandle] = useState("");
  const [editBio, setEditBio] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    async function boot() {
      try {
        const response = await fetch("/api/config", { cache: "no-store" });
        if (!response.ok) throw new Error(`Не удалось получить настройки сервера (HTTP ${response.status}).`);
        const config = await response.json();
        if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error("Сервер не передал публичные настройки Supabase.");
        const client = createClient(config.supabaseUrl, config.supabasePublishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage },
          realtime: { params: { eventsPerSecond: 10 } }
        });
        if (!alive) return;
        setSupabase(client);
        const { data: sessionData } = await client.auth.getSession();
        if (sessionData?.session?.user) {
          setCurrentUser(sessionData.session.user);
          const { data: ownProfile } = await client.from("profiles")
            .select("id,username,handle,bio,avatar_url,banner_url,iq,roles")
            .eq("id", sessionData.session.user.id).maybeSingle();
          if (ownProfile) setProfile(ownProfile);
        }
        const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
          const user = session?.user || null;
          setCurrentUser(user);
          if (!user) setProfile(null);
          else client.from("profiles").select("id,username,handle,bio,avatar_url,banner_url,iq,roles")
            .eq("id", user.id).maybeSingle().then(({data}) => { if(data) setProfile(data); });
        });
        if (!alive) { authListener.subscription.unsubscribe(); return; }

        const [trackResult, albumResult] = await Promise.all([
          client.from("tracks")
            .select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
            .eq("status", "approved").not("audio_path", "is", null)
            .order("created_at", { ascending: false }),
          client.from("albums")
            .select("id,artist_id,title,artist_name,description,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))")
            .eq("status", "approved").order("created_at", { ascending: false })
        ]);
        if (trackResult.error) throw trackResult.error;
        const rawTracks = trackResult.data || [];
        const rawAlbums = albumResult.error ? [] : (albumResult.data || []).map((album) => ({
          ...album,
          tracks: (album.album_tracks || []).sort((a, b) => a.position - b.position).map((row) => row.tracks).filter(Boolean)
        }));
        const coverPaths = [...new Set([
          ...rawTracks.map((row) => row.cover_path),
          ...rawAlbums.flatMap((album) => album.tracks.map((track) => track.cover_path))
        ].filter(Boolean))];
        const coverResult = coverPaths.length
          ? await client.storage.from("track-files").createSignedUrls(coverPaths, 3600)
          : { data: [], error: null };
        if (coverResult.error) console.warn("UNHEARD cover URLs:", coverResult.error.message);
        const coverMap = new Map((coverResult.data || []).map((item) => [item.path, item.signedUrl]));
        const withCover = (row) => ({
          ...row,
          cover_url: row.cover_path ? coverMap.get(row.cover_path) || null : null,
          artist: (row.artist_name || "UNHEARD artist") + (row.feat ? " feat. " + row.feat : "")
        });
        const cookedTracks = rawTracks.map(withCover);
        const cookedAlbums = rawAlbums.map((album) => {
          const albumTracks = album.tracks.map(withCover);
          return { ...album, tracks: albumTracks, cover_url: albumTracks[0]?.cover_url || null };
        });
        if (!alive) return;
        setTracks(cookedTracks);
        setAlbums(cookedAlbums);
      } catch (e) {
        if (alive) setError(e?.message || "Не удалось загрузить каталог.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    boot();
    return () => { alive = false; };
  }, []);

  async function submitAuth(mode) {
    if (!supabase) return;
    if (!authEmail.trim() || authPassword.length < 8) { setAuthMessage("Укажи почту и пароль не короче 8 символов."); return; }
    setAuthBusy(true); setAuthMessage("");
    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) setAuthMessage("Аккаунт создан. Подтверди почту, затем войди.");
      else setAuthMessage("Вход выполнен.");
    } catch (e) { setAuthMessage(e.message || "Ошибка авторизации."); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    if (!supabase) return;
    setAuthBusy(true);
    const { error } = await supabase.auth.signOut();
    setAuthBusy(false);
    if (error) setAuthMessage(error.message);
    else { setCurrentUser(null); setProfile(null); setAuthMessage("Ты вышел из аккаунта."); }
  }

  async function showSocialList(kind) {
    const targetProfile = viewedProfile || profile;
    if (!supabase || !targetProfile?.id) return;
    setSocialBusy(true); setSocialList({ kind, users: [], error: "" });
    try {
      const field = kind === "followers" ? "follower_id" : "followed_id";
      const targetField = kind === "followers" ? "followed_id" : "follower_id";
      const { data: links, error } = await supabase.from("follows").select(field).eq(targetField, targetProfile.id).limit(500);
      if (error) throw error;
      const ids = [...new Set((links || []).map(row => row[field]).filter(Boolean))];
      if (!ids.length) { setSocialList({ kind, users: [], error: "" }); return; }
      const { data: users, error: usersError } = await supabase.from("profiles")
        .select("id,username,handle,avatar_url,bio").in("id", ids);
      if (usersError) throw usersError;
      const order = new Map(ids.map((id, index) => [id, index]));
      setSocialList({ kind, users: (users || []).sort((a,b) => order.get(a.id)-order.get(b.id)), error: "" });
    } catch (e) { setSocialList({ kind, users: [], error: e.message || "Не удалось загрузить список." }); }
    finally { setSocialBusy(false); }
  }

  async function toggleFollow() {
    const targetProfile = viewedProfile || profile;
    if (!supabase || !currentUser || !targetProfile || currentUser.id === targetProfile.id) return;
    setFollowBusy(true);
    try {
      const { data: existing, error: checkError } = await supabase.from("follows").select("follower_id")
        .eq("follower_id", currentUser.id).eq("followed_id", targetProfile.id).maybeSingle();
      if (checkError) throw checkError;
      const result = existing
        ? await supabase.from("follows").delete().eq("follower_id", currentUser.id).eq("followed_id", targetProfile.id)
        : await supabase.from("follows").insert({ follower_id: currentUser.id, followed_id: targetProfile.id });
      if (result.error) throw result.error;
      const { data: updated } = await supabase.from("profiles")
        .select("id,username,handle,bio,avatar_url,banner_url,iq,roles").eq("id", targetProfile.id).maybeSingle();
      if (updated) { if(profile?.id===updated.id)setProfile(updated); setViewedProfile(updated); }
    } catch (e) { setAuthMessage(e.message || "Не удалось изменить подписку."); }
    finally { setFollowBusy(false); }
  }

  const [socialCounts, setSocialCounts] = useState({ followers: 0, following: 0, isFollowing: false });
  useEffect(() => {
    let active = true;
    async function refreshSocial() {
      const targetProfile = viewedProfile || profile;
      if (!supabase || !targetProfile?.id) { setSocialCounts({followers:0,following:0,isFollowing:false}); return; }
      const [followers, following, mine] = await Promise.all([
        supabase.from("follows").select("follower_id", {count:"exact",head:true}).eq("followed_id",targetProfile.id),
        supabase.from("follows").select("followed_id", {count:"exact",head:true}).eq("follower_id",targetProfile.id),
        currentUser && currentUser.id !== profile.id
          ? supabase.from("follows").select("follower_id").eq("follower_id",currentUser.id).eq("followed_id",targetProfile.id).maybeSingle()
          : Promise.resolve({data:null,error:null})
      ]);
      if(active) setSocialCounts({followers:followers.count||0,following:following.count||0,isFollowing:!!mine.data});
    }
    refreshSocial();
    return () => { active=false; };
  }, [supabase, profile?.id, viewedProfile?.id, currentUser?.id]);


  async function loadArtistProfile(handle) {
    if (!supabase || !handle) return;
    setProfileLoading(true); setViewedProfile(null); setProfileTracks([]); setProfileAlbums([]);
    try {
      const {data:artist,error:pe}=await supabase.from("profiles").select("id,username,handle,bio,avatar_url,banner_url,iq,roles").eq("handle",String(handle).replace(/^@/,"").toLowerCase()).maybeSingle();
      if(pe) throw pe; if(!artist) throw new Error("Пользователь не найден.");
      setViewedProfile(artist);
      const [tr,ar]=await Promise.all([
        supabase.from("tracks").select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count").eq("artist_id",artist.id).eq("status","approved").not("audio_path","is",null).order("created_at",{ascending:false}),
        supabase.from("albums").select("id,artist_id,title,artist_name,description,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))").eq("artist_id",artist.id).eq("status","approved").order("created_at",{ascending:false})
      ]);
      if(tr.error) throw tr.error; if(ar.error) throw ar.error;
      const rawA=(ar.data||[]).map(a=>({...a,tracks:(a.album_tracks||[]).sort((x,y)=>x.position-y.position).map(x=>x.tracks).filter(Boolean)}));
      const all=[...(tr.data||[]),...rawA.flatMap(a=>a.tracks)];
      const paths=[...new Set(all.map(t=>t.cover_path).filter(Boolean))];
      const signed=paths.length?await supabase.storage.from("track-files").createSignedUrls(paths,3600):{data:[]};
      const coverMap=new Map((signed.data||[]).map(x=>[x.path,x.signedUrl]));
      const cook=t=>({...t,cover_url:t.cover_path?coverMap.get(t.cover_path)||null:null,artist:t.artist_name||artist.username});
      const cookedA=rawA.map(a=>({...a,tracks:a.tracks.map(cook),cover_url:a.tracks[0]?.cover_path?coverMap.get(a.tracks[0].cover_path)||null:null}));
      const ids=new Set(cookedA.flatMap(a=>a.tracks.map(t=>String(t.id))));
      setProfileAlbums(cookedA);setProfileTracks((tr.data||[]).filter(t=>!ids.has(String(t.id))).map(cook));
    } catch(e){setAuthMessage(e.message||"Не удалось загрузить профиль.");}
    finally{setProfileLoading(false);}
  }

  async function saveProfileChanges() {
    if(!supabase||!currentUser||!profile)return;
    const username=editName.trim().slice(0,40),bio=editBio.trim().slice(0,500),handle=editHandle.trim().replace(/^@/,"").toLowerCase();
    if(!username){setAuthMessage("Имя профиля не может быть пустым.");return;}
    setProfileSaving(true);setAuthMessage("");
    try{
      const {error}=await supabase.from("profiles").update({username,bio}).eq("id",currentUser.id);if(error)throw error;
      if(handle!==String(profile.handle||"").toLowerCase()){const {error:e}=await supabase.rpc("set_profile_handle",{p_handle:handle});if(e)throw e;}
      const {data,error:e}=await supabase.from("profiles").select("id,username,handle,bio,avatar_url,banner_url,iq,roles").eq("id",currentUser.id).single();if(e)throw e;
      setProfile(data);setViewedProfile(data);setEditOpen(false);if(data.handle)history.replaceState(null,"","#/u/"+data.handle);setAuthMessage("Профиль сохранён.");
    }catch(e){setAuthMessage(e.message||"Не удалось сохранить профиль.");}finally{setProfileSaving(false);}
  }

  async function uploadProfileImage(file,kind) {
    if(!file||!supabase||!currentUser)return;
    if(!file.type.startsWith("image/")){setAuthMessage("Выбери файл изображения.");return;}
    if(file.size>8*1024*1024){setAuthMessage("Изображение должно быть не больше 8 МБ.");return;}
    setImageBusy(true);setAuthMessage("");
    try{
      const bitmap=await createImageBitmap(file),canvas=document.createElement("canvas"),w=kind==="avatar"?1000:2000,h=kind==="avatar"?1000:500;
      canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d"),scale=Math.max(w/bitmap.width,h/bitmap.height),sw=w/scale,sh=h/scale;
      ctx.drawImage(bitmap,(bitmap.width-sw)/2,(bitmap.height-sh)/2,sw,sh,0,0,w,h);bitmap.close();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",.9));if(!blob)throw new Error("Не удалось обработать изображение.");
      const objectPath=currentUser.id+"/"+kind+".webp";
      const {error}=await supabase.storage.from("profile-media").upload(objectPath,blob,{upsert:true,contentType:"image/webp",cacheControl:"31536000"});if(error)throw error;
      const {data}=supabase.storage.from("profile-media").getPublicUrl(objectPath),column=kind==="avatar"?"avatar_url":"banner_url",url=data.publicUrl+"?v="+Date.now();
      const {error:e}=await supabase.from("profiles").update({[column]:url}).eq("id",currentUser.id);if(e)throw e;
      const next={...profile,[column]:url};setProfile(next);setViewedProfile(next);setAuthMessage("Изображение профиля обновлено.");
    }catch(e){setAuthMessage(e.message||"Не удалось загрузить изображение.");}finally{setImageBusy(false);}
  }

  function navigateProfile(handle){const h=String(handle||"").replace(/^@/,"").toLowerCase();if(!h)return;history.pushState(null,"","#/u/"+h);loadArtistProfile(h);}


  useEffect(() => {
    const route=()=>{const m=location.hash.match(/^#\/u\/([a-z0-9_]{3,20})$/i);if(m)loadArtistProfile(m[1]);else if(location.hash!=="#profile")setViewedProfile(null);};
    window.addEventListener("hashchange",route);window.addEventListener("popstate",route);
    if(location.hash)route();
    return()=>{window.removeEventListener("hashchange",route);window.removeEventListener("popstate",route);};
  },[supabase]);

  const genres = useMemo(() => ["Все", ...new Set(tracks.map((track) => track.genre).filter(Boolean))], [tracks]);
  const visibleTracks = useMemo(() => tracks.filter((track) =>
    (genre === "Все" || track.genre === genre) &&
    (!query || [track.title, track.artist_name, track.feat, track.genre].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  ), [tracks, genre, query]);
  const visibleAlbums = useMemo(() => albums.filter((album) =>
    !query || [album.title, album.artist_name, album.description].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase())
  ), [albums, query]);

  async function openItem(item, isAlbum = false) {
    setPlaying(false);
    if (!isAlbum) {
      let audioUrl = item.audio_signed_url;
      if (!audioUrl && item.audio_path && supabase) {
        const { data, error: signedError } = await supabase.storage.from("track-files").createSignedUrl(item.audio_path, 3600);
        if (signedError) throw signedError;
        audioUrl = data?.signedUrl;
      }
      setSelected({ ...item, kind: "track", audioUrl });
    } else {
      setSelected({ ...item, kind: "album" });
    }
  }

  return (
    <main className={`catalog-shell ${viewedProfile ? "profile-open" : ""}`}>
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="UNHEARD">UN<span>HEARD</span><sup>®</sup></a>
        <button className="header-profile-link" type="button" onClick={()=>profile?.handle&&navigateProfile(profile.handle)}>Профиль</button>
        <div className="header-account">
          {currentUser ? <><span className="header-user">{profile?.handle ? "@"+profile.handle : profile?.username || currentUser.email}</span><button type="button" className="header-auth-button" onClick={signOut} disabled={authBusy}>Выйти</button></> : <span className="header-caption">INDEPENDENT MUSIC PLATFORM</span>}
        </div>
      </header>
      <section className="account-strip">
        {currentUser && profile ? <div className="mini-profile">
          <div className="mini-avatar">{profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : (profile.username || "U").slice(0,1).toUpperCase()}</div>
          <div className="mini-profile-copy"><strong>{profile.username || "UNHEARD user"}</strong><span>{profile.handle ? "@"+profile.handle : "Профиль UNHEARD"}</span></div>
          <div className="mini-social-counts">
            <button type="button" onClick={() => showSocialList("followers")}><strong>{socialCounts.followers}</strong><span>подписчиков</span></button>
            <button type="button" onClick={() => showSocialList("following")}><strong>{socialCounts.following}</strong><span>подписок</span></button>
          </div>
        </div> : <div className="auth-inline">
          <input type="email" autoComplete="email" placeholder="Почта" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} />
          <input type="password" autoComplete="current-password" placeholder="Пароль (от 8 символов)" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} />
          <button type="button" onClick={()=>submitAuth("signin")} disabled={authBusy}>Войти</button>
          <button type="button" className="auth-secondary" onClick={()=>submitAuth("signup")} disabled={authBusy}>Регистрация</button>
        </div>}
        {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
      </section>
      {socialList && <div className="social-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSocialList(null);}}>
        <section className="social-dialog" role="dialog" aria-modal="true" aria-label={socialList.kind==="followers"?"Подписчики":"Подписки"}>
          <button className="social-close" type="button" onClick={()=>setSocialList(null)} aria-label="Закрыть">×</button>
          <p className="eyebrow">UNHEARD COMMUNITY</p><h2>{socialList.kind==="followers"?"Подписчики":"Подписки"}</h2>
          {socialBusy ? <p className="state-message">Загружаем список…</p> : socialList.error ? <p className="state-message error-state">{socialList.error}</p> : socialList.users.length ? <div className="social-user-list">{socialList.users.map(user=><button type="button" className="social-user" key={user.id} onClick={()=>{setSocialList(null);navigateProfile(user.handle);}}>
            <div className="social-user-avatar">{user.avatar_url?<img src={user.avatar_url} alt=""/>:(user.username||"U").slice(0,1).toUpperCase()}</div>
            <div><strong>{user.username||"UNHEARD user"}</strong><span>{user.handle?"@"+user.handle:"Участник UNHEARD"}</span></div>
          </button>)}</div> : <p className="state-message">Пока здесь никого нет.</p>}
        </section>
      </div>}


      {viewedProfile && <section className="artist-profile-view">
        <button className="profile-back" type="button" onClick={()=>{history.pushState(null,"",location.pathname);setViewedProfile(null);}}>← Назад к каталогу</button>
        <div className="artist-banner" style={viewedProfile.banner_url?{backgroundImage:"linear-gradient(180deg,transparent,#09090c),url("+JSON.stringify(viewedProfile.banner_url)+")"}:{}} />
        <div className="artist-identity"><div className="artist-avatar">{viewedProfile.avatar_url?<img src={viewedProfile.avatar_url} alt=""/>:(viewedProfile.username||"U").slice(0,1).toUpperCase()}</div>
          <div className="artist-main"><h1>{viewedProfile.username}</h1><p>@{viewedProfile.handle}</p><div className="artist-bio">{viewedProfile.bio||"Пока здесь ничего не написано."}</div></div>
          {currentUser?.id===viewedProfile.id?<button className="profile-edit-button" onClick={()=>{setEditName(profile?.username||"");setEditHandle(profile?.handle||"");setEditBio(profile?.bio||"");setEditOpen(true);}}>Редактировать</button>:<button className="profile-edit-button" disabled={!currentUser||followBusy} onClick={toggleFollow}>{socialCounts.isFollowing?"Вы подписаны ✓":"Подписаться"}</button>}
        </div>
        <div className="artist-stats"><button onClick={()=>showSocialList("followers")}><strong>{socialCounts.followers}</strong> подписчиков</button><button onClick={()=>showSocialList("following")}><strong>{socialCounts.following}</strong> подписок</button></div>
        <div className="section-title"><div><p className="eyebrow">ARTIST PORTFOLIO</p><h2>Портфолио</h2></div><span>{profileTracks.length+profileAlbums.length} РЕЛИЗОВ</span></div>
        {profileLoading?<div className="state-message">Загружаем портфолио…</div>:<div className="release-grid">{profileAlbums.map(a=><ReleaseCard key={"pa"+a.id} item={a} album onOpen={x=>openItem(x,true)}/>)}{profileTracks.map(t=><ReleaseCard key={"pt"+t.id} item={t} onOpen={x=>openItem(x).catch(e=>setError(e.message))}/>)}</div>}
      </section>}
      {editOpen && <div className="social-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditOpen(false);}}><section className="social-dialog profile-edit-dialog" role="dialog" aria-modal="true">
        <button className="social-close" onClick={()=>setEditOpen(false)}>×</button><p className="eyebrow">YOUR IDENTITY</p><h2>Редактировать профиль</h2>
        <label>Имя<input value={editName} maxLength={40} onChange={e=>setEditName(e.target.value)}/></label>
        <label>Уникальный ID<input value={editHandle} maxLength={21} onChange={e=>setEditHandle(e.target.value)}/></label>
        <label>О себе<textarea value={editBio} maxLength={500} rows={4} onChange={e=>setEditBio(e.target.value)}/></label>
        <div className="profile-image-actions"><label className="file-pick">Аватар<input type="file" accept="image/*" disabled={imageBusy} onChange={e=>uploadProfileImage(e.target.files?.[0],"avatar")}/></label><label className="file-pick">Шапка<input type="file" accept="image/*" disabled={imageBusy} onChange={e=>uploadProfileImage(e.target.files?.[0],"banner")}/></label></div>
        <button className="profile-save-button" disabled={profileSaving||imageBusy} onClick={saveProfileChanges}>{profileSaving?"Сохраняем…":"Сохранить изменения"}</button>
      </section></div>}

      <section className="catalog-heading">
        <div>
          <p className="eyebrow">DISCOVER THE UNDERGROUND</p>
          <h1>Слушать<span>.</span></h1>
          <p className="heading-note">Новые релизы независимых артистов.</p>
        </div>
        <div className="release-total"><strong>{tracks.length + albums.length}</strong><span>РЕЛИЗОВ</span></div>
      </section>

      <label className="search-box">
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск треков, альбомов и артистов…" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Очистить поиск">×</button>}
      </label>

      <nav className="genre-list" aria-label="Фильтр по жанру">
        {genres.map((item) => <button key={item} type="button" className={genre === item ? "active" : ""} onClick={() => setGenre(item)}>{item}</button>)}
      </nav>

      <section className="releases-section">
        <div className="section-title"><div><p className="eyebrow">LATEST FROM THE COMMUNITY</p><h2>Последние релизы</h2></div><span>{visibleAlbums.length + visibleTracks.length} РЕЗУЛЬТАТОВ</span></div>
        {loading && <div className="state-message">Загружаем музыку сообщества…</div>}
        {!loading && error && <div className="state-message error-state">{error}</div>}
        {!loading && !error && visibleAlbums.length + visibleTracks.length === 0 && <div className="state-message">{query ? "По этому запросу ничего не найдено." : "Пока нет опубликованных релизов."}</div>}
        <div className="release-grid">
          {visibleAlbums.map((album) => <ReleaseCard key={`album-${album.id}`} item={album} album onOpen={(item) => openItem(item, true)} />)}
          {visibleTracks.map((track) => <ReleaseCard key={`track-${track.id}`} item={track} onOpen={(item) => openItem(item).catch((e) => setError(e.message))} />)}
        </div>
      </section>

      {selected && <div className="detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className="detail-panel" role="dialog" aria-modal="true" aria-label={selected.kind === "album" ? "Альбом" : "Трек"}>
          <button className="detail-close" type="button" onClick={() => setSelected(null)} aria-label="Закрыть">×</button>
          <Cover src={selected.cover_url} title={selected.title} className="detail-art" />
          <p className="eyebrow">{selected.kind === "album" ? "ALBUM" : "TRACK"} · UNHEARD</p>
          <h2>{selected.title}</h2>
          <p className="detail-artist">{selected.artist_name || selected.artist}</p>
          {selected.description && <p className="detail-description">{selected.description}</p>}
          {selected.kind === "track" ? (
            selected.audioUrl ? <audio controls autoPlay={false} preload="none" src={selected.audioUrl} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} /> : <p className="state-message">Аудиофайл пока недоступен.</p>
          ) : (
            <div className="album-track-list">
              {(selected.tracks || []).map((track, index) => <button type="button" key={track.id} onClick={() => openItem(track).catch((e) => setError(e.message))}><span>{String(index + 1).padStart(2, "0")}</span><span><b>{track.title}</b><small>{track.artist || selected.artist_name}</small></span><span>{Number(track.rating_count) ? Number(track.average_score).toFixed(1) : "—"}</span></button>)}
            </div>
          )}
          <div className="detail-rating"><strong>{Number(selected.rating_count) ? Number(selected.average_score).toFixed(1) : "—"}</strong><span>{Number(selected.rating_count || 0)} оценок</span></div>
        </section>
      </div>}
      <footer className="site-footer"><span>UNHEARD®</span><span>Музыка, которую ещё не услышали.</span></footer>
    </main>
  );
}
