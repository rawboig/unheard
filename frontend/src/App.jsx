import { useEffect, useMemo, useRef, useState } from "react";

function formatPlayerTime(value) {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Cover({ src, title, className = "" }) {
  return (
    <div className={`artwork ${className}`}>
      {src ? <img src={src} alt={`Обложка: ${title}`} loading="lazy" decoding="async" /> : <span>{(title || "UH").slice(0, 2).toUpperCase()}</span>}
    </div>
  );
}

function ReleaseCard({ item, album, onOpen, isCeo = false, onDelete }) {
  const score = Number(item.average_score || 0);
  const count = Number(item.rating_count || 0);
  return (
    <div className="release-card-shell">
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
    {album && isCeo && <button type="button" className="release-card-delete" title="Удалить альбом" aria-label={`Удалить альбом ${item.title}`} onClick={(event) => { event.preventDefault(); event.stopPropagation(); onDelete?.(item); }}>×</button>}
    </div>
  );
}

export default function App() {
  const [supabase, setSupabase] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("Все");
  const [activeView, setActiveView] = useState("discover");
  const [topType, setTopType] = useState("tracks");
  const [topPeriod, setTopPeriod] = useState("week");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const audioRef = useRef(null);
  const [playerTrack, setPlayerTrack] = useState(null);
  const [playerQueue, setPlayerQueue] = useState([]);
  const [playerIndex, setPlayerIndex] = useState(0);
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playerTime, setPlayerTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);
  const lastPlaybackPosition = useRef(null);
  const listenedMilliseconds = useRef(0);
  const [listenedSeconds, setListenedSeconds] = useState(0);
  const [listenUnlocked, setListenUnlocked] = useState(false);
  const [ratingValues, setRatingValues] = useState([10, 10, 10, 10, 10]);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState("");
  const [favoriteIds, setFavoriteIds] = useState([]);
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

  const [studioOpen,setStudioOpen]=useState(false);
  const [studioTab,setStudioTab]=useState("upload");
  const [uploadAudio,setUploadAudio]=useState(null);
  const [uploadCover,setUploadCover]=useState(null);
  const [uploadTitle,setUploadTitle]=useState("");
  const [uploadArtist,setUploadArtist]=useState("");
  const [uploadFeat,setUploadFeat]=useState("");
  const [uploadGenre,setUploadGenre]=useState("");
  const [uploadDescription,setUploadDescription]=useState("");
  const [uploadBusy,setUploadBusy]=useState(false);
  const [uploadStatus,setUploadStatus]=useState("");
  const [mySubmissions,setMySubmissions]=useState([]);
  const [moderationItems,setModerationItems]=useState({tracks:[],albums:[]});
  const [moderationNotes,setModerationNotes]=useState({});
  const [telegramCode,setTelegramCode]=useState("");
  const [telegramBusy,setTelegramBusy]=useState(false);
  const canModerate=!!profile?.roles?.some(role=>["moderator","ceo"].includes(role));

  useEffect(() => {
    let alive = true;
    async function boot() {
      try {
        const { createClient } = await import("@supabase/supabase-js");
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

  useEffect(() => {
    let active = true;
    async function loadFavorites() {
      if (!supabase || !currentUser?.id) { setFavoriteIds([]); return; }
      const { data, error } = await supabase.from("track_favorites").select("track_id").eq("user_id", currentUser.id);
      if (error) { setAuthMessage(error.message); return; }
      if (active) setFavoriteIds((data || []).map((row) => String(row.track_id)));
    }
    loadFavorites();
    return () => { active = false; };
  }, [supabase, currentUser?.id]);

  async function toggleFavorite(track) {
    if (!supabase || !currentUser) { setAuthMessage("Войди в аккаунт, чтобы сохранять избранное."); return; }
    const id = String(track.id), exists = favoriteIds.includes(id);
    const result = exists
      ? await supabase.from("track_favorites").delete().eq("track_id", track.id).eq("user_id", currentUser.id)
      : await supabase.from("track_favorites").insert({ track_id: track.id, user_id: currentUser.id });
    if (result.error) { setAuthMessage("Не удалось обновить избранное: " + result.error.message); return; }
    setFavoriteIds((ids) => exists ? ids.filter((value) => value !== id) : [...ids, id]);
  }

  async function deleteAlbumById(album) {
    if (!supabase || !currentUser || !profile?.roles?.includes("ceo") || !album) return;
    const target = albums.find((row) => String(row.id) === String(album.id)) || album;
    if (!window.confirm("Удалить альбом «" + target.title + "» и все его треки? Это действие нельзя отменить.")) return;
    const paths = [...new Set((target.tracks || []).flatMap((track) => [track.audio_path, track.cover_path]).filter(Boolean))];
    try {
      const { error } = await supabase.rpc("delete_album_as_ceo", { p_album_id: target.id });
      if (error) throw error;
      let warning = "";
      if (paths.length) {
        const { error: storageError } = await supabase.storage.from("track-files").remove(paths);
        if (storageError) warning = " Альбом удалён из базы, но файлы не удалены: " + storageError.message;
      }
      const removed = new Set((target.tracks || []).map((track) => String(track.id)));
      if (removed.has(String(playerTrack?.id))) {
        if (audioRef.current) { audioRef.current.pause(); audioRef.current.removeAttribute("src"); audioRef.current.load(); }
        setPlayerTrack(null); setPlayerPlaying(false);
      }
      setPlayerQueue((rows) => rows.filter((row) => !removed.has(String(row.id))));
      setAlbums((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      setTracks((rows) => rows.filter((row) => !removed.has(String(row.id))));
      setProfileAlbums((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      if (selected?.kind === "album" && String(selected.id) === String(target.id)) setSelected(null);
      setAuthMessage("Альбом удалён." + warning);
    } catch (e) { setAuthMessage("Не удалось удалить альбом: " + e.message); }
  }

  async function deleteAlbum() { return deleteAlbumById(selected); }

  async function deleteTrack() {
    if (!supabase || !currentUser || !profile?.roles?.includes("ceo") || selected?.kind !== "track") return;
    const target = selected;
    if (!window.confirm("Удалить трек «" + target.title + "» без возможности восстановления?")) return;
    try {
      const { data, error } = await supabase.from("tracks").delete().eq("id", target.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("База не подтвердила удаление. Проверь CEO-права и SQL-миграцию.");
      const paths = [target.audio_path, target.cover_path].filter(Boolean);
      let warning = "";
      if (paths.length) {
        const { error: storageError } = await supabase.storage.from("track-files").remove(paths);
        if (storageError) warning = " Файлы в хранилище не удалены: " + storageError.message;
      }
      if (String(playerTrack?.id) === String(target.id)) {
        if (audioRef.current) { audioRef.current.pause(); audioRef.current.removeAttribute("src"); audioRef.current.load(); }
        setPlayerTrack(null); setPlayerPlaying(false);
      }
      setTracks((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      setProfileTracks((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      setPlayerQueue((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      setFavoriteIds((rows) => rows.filter((id) => id !== String(target.id)));
      setSelected(null);
      setAuthMessage("Трек удалён." + warning);
    } catch (e) { setAuthMessage("Не удалось удалить трек: " + e.message); }
  }

  async function submitRating() {
    if (!supabase || !currentUser || !selected) { setRatingMessage("Войди в аккаунт, чтобы сохранить оценку."); return; }
    if (selected.kind === "track" && !listenUnlocked) { setRatingMessage("Сначала прослушай не менее 30 секунд трека."); return; }
    setRatingBusy(true); setRatingMessage("Сохраняем оценку…");
    const table = selected.kind === "album" ? "album_ratings" : "track_ratings";
    const key = selected.kind === "album" ? "album_id" : "track_id";
    const payload = { [key]: selected.id, user_id: currentUser.id, rhymes: ratingValues[0], structure: ratingValues[1], style: ratingValues[2], charisma: ratingValues[3], atmosphere: ratingValues[4] };
    try {
      const { error } = await supabase.from(table).upsert(payload, { onConflict: key + ",user_id" });
      if (error) throw error;
      const source = selected.kind === "album" ? "albums" : "tracks";
      const { data, error: refreshError } = await supabase.from(source).select("average_score,rating_count").eq("id", selected.id).maybeSingle();
      if (refreshError) throw refreshError;
      const updated = { ...selected, ...(data || {}) };
      setSelected(updated);
      if (selected.kind === "album") setAlbums((rows) => rows.map((row) => String(row.id) === String(selected.id) ? { ...row, ...(data || {}) } : row));
      else setTracks((rows) => rows.map((row) => String(row.id) === String(selected.id) ? { ...row, ...(data || {}) } : row));
      setRatingMessage("Оценка сохранена. Повторная отправка обновит её.");
    } catch (e) { setRatingMessage("Не удалось сохранить оценку: " + (e.message || "ошибка")); }
    finally { setRatingBusy(false); }
  }

  async function submitAuth(mode) {
    if (!supabase) return;
    if (!authEmail.trim() || !authPassword) { setAuthMessage("Укажи почту и пароль."); return; }
    if (mode === "signup" && authPassword.length < 8) { setAuthMessage("Для регистрации пароль должен содержать не менее 8 символов."); return; }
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


  const AUDIO_TYPES={mp3:"audio/mpeg",flac:"audio/flac",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",opus:"audio/opus"};
  async function loadStudioSubmissions(){
    if(!supabase||!currentUser)return;
    const {data,error}=await supabase.from("tracks").select("id,title,artist_name,feat,genre,status,moderation_note,audio_path,created_at").eq("artist_id",currentUser.id).in("status",["pending","rejected"]).order("created_at",{ascending:false});
    if(error)throw error;
    const rows=data||[],paths=rows.map(x=>x.audio_path).filter(Boolean);
    const signed=paths.length?await supabase.storage.from("track-files").createSignedUrls(paths,3600):{data:[]};
    const map=new Map((signed.data||[]).map(x=>[x.path,x.signedUrl]));
    setMySubmissions(rows.map(x=>({...x,audio_url:map.get(x.audio_path)||null})));
  }
  async function loadStudioModeration(){
    if(!supabase||!currentUser||!canModerate)return;
    const [{data:albumsData,error:ae},{data:tracksData,error:te}]=await Promise.all([
      supabase.from("albums").select("id,title,artist_name,description,created_at,album_tracks(position,tracks(id,title,file_name,file_size,audio_path,cover_path,mime_type))").eq("status","pending").order("created_at",{ascending:true}),
      supabase.from("tracks").select("id,title,artist_name,feat,genre,file_name,file_size,audio_path,created_at").eq("status","pending").order("created_at",{ascending:true})
    ]);
    if(ae)throw ae;if(te)throw te;
    const albumIds=new Set((albumsData||[]).flatMap(a=>(a.album_tracks||[]).map(x=>String(x.tracks?.id||""))));
    const tracks=(tracksData||[]).filter(t=>!albumIds.has(String(t.id)));
    const all=[...tracks,...(albumsData||[]).flatMap(a=>(a.album_tracks||[]).map(x=>x.tracks).filter(Boolean))];
    const paths=[...new Set(all.map(x=>x.audio_path).filter(Boolean))];
    const signed=paths.length?await supabase.storage.from("track-files").createSignedUrls(paths,3600):{data:[]};
    const map=new Map((signed.data||[]).map(x=>[x.path,x.signedUrl]));
    setModerationItems({tracks:tracks.map(x=>({...x,audio_url:map.get(x.audio_path)})),albums:(albumsData||[]).map(a=>({...a,tracks:(a.album_tracks||[]).slice().sort((x,y)=>x.position-y.position).map(x=>({...x.tracks,audio_url:map.get(x.tracks?.audio_path)})).filter(x=>x.id)}))});
  }
  async function uploadStudioTrack(e){
    e.preventDefault();
    if(!supabase||!currentUser){setUploadStatus("Сначала войди в аккаунт.");return;}
    if(!uploadAudio){setUploadStatus("Выбери аудиофайл.");return;}
    const ext=(uploadAudio.name.split(".").pop()||"").toLowerCase();
    if(!AUDIO_TYPES[ext]){setUploadStatus("Поддерживаются MP3, FLAC, WAV, M4A, AAC, OGG и OPUS.");return;}
    if(uploadAudio.size>20*1024*1024){setUploadStatus("Аудиофайл больше 20 МБ.");return;}
    if(uploadCover&&(!uploadCover.type.startsWith("image/")||uploadCover.size>5*1024*1024)){setUploadStatus("Обложка должна быть изображением до 5 МБ.");return;}
    if(!uploadTitle.trim()||!uploadArtist.trim()){setUploadStatus("Заполни название и исполнителя.");return;}
    setUploadBusy(true);setUploadStatus("Проверяем сессию…");let trackId=null;let uid=null;const uploaded=[];let finalized=false;
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser();if(authError||!auth?.user)throw new Error("Сессия не подтверждена. Войди снова.");
      uid=auth.user.id;
      const {data:created,error:createError}=await supabase.from("tracks").insert({artist_id:uid,title:uploadTitle.trim().slice(0,100),artist_name:uploadArtist.trim().slice(0,80),feat:uploadFeat.trim()||null,genre:uploadGenre.trim()||null,description:uploadDescription.trim()||null,file_name:uploadAudio.name,file_size:uploadAudio.size,mime_type:AUDIO_TYPES[ext],status:"pending"}).select("id").single();
      if(createError)throw createError;trackId=created.id;
      const audioPath=trackId+"/audio."+ext;setUploadStatus("Загружаем аудио…");
      const {error:audioError}=await supabase.storage.from("track-files").upload(audioPath,uploadAudio,{cacheControl:"3600",upsert:false,contentType:AUDIO_TYPES[ext]});if(audioError)throw audioError;uploaded.push(audioPath);
      let coverPath=null;
      if(uploadCover){
        setUploadStatus("Обрабатываем обложку…");
        const bitmap=await createImageBitmap(uploadCover),canvas=document.createElement("canvas");canvas.width=2000;canvas.height=2000;
        const ctx=canvas.getContext("2d"),scale=Math.max(2000/bitmap.width,2000/bitmap.height),w=2000/scale,h=2000/scale;
        ctx.drawImage(bitmap,(bitmap.width-w)/2,(bitmap.height-h)/2,w,h,0,0,2000,2000);bitmap.close();
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",.9));if(!blob)throw new Error("Не удалось обработать обложку.");
        coverPath=trackId+"/cover.webp";const {error:coverError}=await supabase.storage.from("track-files").upload(coverPath,blob,{cacheControl:"31536000",upsert:false,contentType:"image/webp"});if(coverError)throw coverError;uploaded.push(coverPath);
      }
      setUploadStatus("Отправляем на модерацию…");
      const {data:linked,error:linkError}=await supabase.from("tracks").update({audio_path:audioPath,cover_path:coverPath}).eq("id",trackId).eq("artist_id",uid).select("id,audio_path").maybeSingle();
      if(linkError)throw linkError;if(!linked||linked.audio_path!==audioPath)throw new Error("База не подтвердила привязку аудио.");
      finalized=true;setUploadAudio(null);setUploadCover(null);setUploadTitle("");setUploadFeat("");setUploadGenre("");setUploadDescription("");setUploadStatus("Заявка отправлена. После одобрения трек появится в каталоге.");
      await loadStudioSubmissions();
    }catch(err){
      if(!finalized){if(uploaded.length)await supabase.storage.from("track-files").remove(uploaded).catch(()=>{});if(trackId&&uid)await supabase.from("tracks").delete().eq("id",trackId).eq("artist_id",uid).eq("status","pending").then(({error})=>{if(error)throw error;}).catch(()=>{});}
      setUploadStatus((finalized?"Трек отправлен, но список заявок не обновился: ":"Не удалось отправить трек: ")+(err.message||"Неизвестная ошибка"));
    }finally{setUploadBusy(false);}
  }
  async function reviewStudioTrack(id,decision){
    const note=(moderationNotes[id]||"").trim();
    const {error}=await supabase.from("tracks").update({status:decision==="approve"?"approved":"rejected",moderation_note:decision==="approve"?null:(note||"Не соответствует правилам публикации."),reviewed_at:new Date().toISOString(),reviewed_by:currentUser.id}).eq("id",id).eq("status","pending");
    if(error){setAuthMessage("Не удалось изменить статус: "+error.message);return;}
    await Promise.all([loadStudioModeration(),loadStudioSubmissions()]);
    setAuthMessage(decision==="approve"?"Трек опубликован.":"Трек отклонён.");
  }
  async function reviewStudioAlbum(id,decision){
    const {error}=await supabase.rpc("review_album_submission",{p_album_id:id,p_decision:decision,p_note:(moderationNotes[id]||"").trim()||null});
    if(error){setAuthMessage("Не удалось изменить статус альбома: "+error.message);return;}
    await Promise.all([loadStudioModeration(),loadStudioSubmissions()]);
    setAuthMessage(decision==="approve"?"Альбом опубликован.":"Альбом отклонён.");
  }
  async function createTelegramCode(){
    if(!supabase)return;setTelegramBusy(true);setTelegramCode("");
    try{const {data,error}=await supabase.rpc("create_telegram_link_code");if(error)throw error;setTelegramCode(String(data||"").trim());}
    catch(e){setAuthMessage("Не удалось создать код Telegram: "+e.message);}
    finally{setTelegramBusy(false);}
  }
  function openStudio(tab="upload"){
    if(!currentUser){setAuthMessage("Войди в аккаунт, чтобы открыть студию.");return;}
    setStudioTab(tab);setStudioOpen(true);
    if(tab==="submissions")loadStudioSubmissions().catch(e=>setAuthMessage(e.message));
    if(tab==="moderation")loadStudioModeration().catch(e=>setAuthMessage(e.message));
  }

  const genres = useMemo(() => ["Все", ...new Set(tracks.map((track) => track.genre).filter(Boolean))], [tracks]);
  const visibleTracks = useMemo(() => tracks.filter((track) =>
    (genre === "Все" || track.genre === genre) &&
    (!query || [track.title, track.artist_name, track.feat, track.genre].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  ), [tracks, genre, query]);
  const visibleAlbums = useMemo(() => albums.filter((album) =>
    !query || [album.title, album.artist_name, album.description].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase())
  ), [albums, query]);
  const topCutoff = topPeriod === "week" ? Date.now() - 7 * 86400000 : topPeriod === "month" ? Date.now() - 30 * 86400000 : 0;
  const rankedTracks = useMemo(() => [...tracks].filter((track) => Number(track.rating_count) > 0 && (!topCutoff || new Date(track.created_at).getTime() >= topCutoff)).sort((a, b) => Number(b.average_score) - Number(a.average_score) || Number(b.rating_count) - Number(a.rating_count)), [tracks, topCutoff]);
  const rankedAlbums = useMemo(() => [...albums].filter((album) => Number(album.rating_count) > 0 && (!topCutoff || new Date(album.created_at).getTime() >= topCutoff)).sort((a, b) => Number(b.average_score) - Number(a.average_score) || Number(b.rating_count) - Number(a.rating_count)), [albums, topCutoff]);
  const viewTracks = activeView === "favorites" ? tracks.filter((track) => favoriteIds.includes(String(track.id))) : activeView === "top" ? (topType === "tracks" ? rankedTracks : []) : visibleTracks;
  const viewAlbums = activeView === "top" ? (topType === "albums" ? rankedAlbums : []) : activeView === "favorites" ? [] : visibleAlbums;
  const iqValue = Math.max(0, Number(viewedProfile?.iq || 0));
  const iqThresholds = [0, 100, 300, 600, 1000, 2000, 4000, 7000, 12000, 20000];
  const iqLevel = iqThresholds.reduce((level, threshold, index) => iqValue >= threshold ? index + 1 : level, 1);
  const iqFloor = iqThresholds[iqLevel - 1];
  const iqCeiling = iqThresholds[iqLevel] || iqFloor;
  const iqProgress = iqLevel >= 10 ? 100 : Math.max(0, Math.min(100, (iqValue - iqFloor) / (iqCeiling - iqFloor) * 100));
  const roleLabels = { ceo: "CEO", moderator: "Модератор", artist: "Артист", curator: "Куратор", reviewer: "Рецензент", critic: "Критик", listener: "Слушатель" };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !playerTrack?.audioUrl) return;
    if (playerPlaying) audio.play().catch(() => setPlayerPlaying(false));
    else audio.pause();
  }, [playerTrack?.audioUrl, playerPlaying]);

  async function playQueueIndex(index) {
    const item = playerQueue[index];
    if (!item) return;
    let audioUrl = item.audio_signed_url;
    if (!audioUrl && item.audio_path && supabase) {
      const { data, error: signedError } = await supabase.storage.from("track-files").createSignedUrl(item.audio_path, 3600);
      if (signedError) throw signedError;
      audioUrl = data?.signedUrl;
    }
    setPlayerIndex(index);
    setPlayerTime(0);
    setPlayerTrack({ ...item, audioUrl });
    setPlayerPlaying(true);
  }

  async function openItem(item, isAlbum = false) {
    setPlaying(false);
    if (!isAlbum) {
      let audioUrl = item.audio_signed_url;
      if (!audioUrl && item.audio_path && supabase) {
        const { data, error: signedError } = await supabase.storage.from("track-files").createSignedUrl(item.audio_path, 3600);
        if (signedError) throw signedError;
        audioUrl = data?.signedUrl;
      }
      const queue = selected?.kind === "album" && selected.tracks?.length ? selected.tracks : tracks;
      const nextQueue = queue.length ? queue : [item];
      const index = Math.max(0, nextQueue.findIndex((track) => String(track.id) === String(item.id)));
      setPlayerQueue(nextQueue);
      setPlayerIndex(index);
      setPlayerTime(0);
      lastPlaybackPosition.current = null;
      listenedMilliseconds.current = 0;
      setListenedSeconds(0);
      setListenUnlocked(false);
      setRatingMessage("");
      setPlayerTrack({ ...item, audioUrl });
      setPlayerPlaying(true);
      setSelected({ ...item, kind: "track", audioUrl });
      if (supabase && currentUser) {
        const { data } = await supabase.from("track_ratings").select("rhymes,structure,style,charisma,atmosphere").eq("track_id", item.id).eq("user_id", currentUser.id).maybeSingle();
        setRatingValues(data ? [data.rhymes, data.structure, data.style, data.charisma, data.atmosphere] : [10, 10, 10, 10, 10]);
      } else setRatingValues([10, 10, 10, 10, 10]);
    } else {
      setSelected({ ...item, kind: "album" });
      setRatingMessage("");
      if (supabase && currentUser) {
        const { data } = await supabase.from("album_ratings").select("rhymes,structure,style,charisma,atmosphere").eq("album_id", item.id).eq("user_id", currentUser.id).maybeSingle();
        setRatingValues(data ? [data.rhymes, data.structure, data.style, data.charisma, data.atmosphere] : [10, 10, 10, 10, 10]);
      } else setRatingValues([10, 10, 10, 10, 10]);
    }
  }

  return (
    <main className={`catalog-shell ${viewedProfile ? "profile-open" : ""}`}>
      {playerTrack?.cover_url && <div className="ambient-light" aria-hidden="true" style={{ backgroundImage: `linear-gradient(90deg, #070709 0%, transparent 45%, #070709 100%), url("${playerTrack.cover_url}")` }} />}
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="UNHEARD">UN<span>HEARD</span><sup>®</sup></a>
        <button className="header-profile-link" type="button" onClick={()=>profile?.handle&&navigateProfile(profile.handle)}>Профиль</button>
        <div className="header-account">
          {currentUser ? <><span className="header-user">{profile?.handle ? "@"+profile.handle : profile?.username || currentUser.email}</span><button type="button" className="header-auth-button" onClick={signOut} disabled={authBusy}>Выйти</button></> : <span className="header-caption">INDEPENDENT MUSIC PLATFORM</span>}
        </div>
      </header>
      <nav className="catalog-nav" aria-label="Разделы UNHEARD">
        <button type="button" className={activeView === "discover" ? "active" : ""} onClick={() => setActiveView("discover")}>Слушать</button>
        <button type="button" className={activeView === "favorites" ? "active" : ""} onClick={() => setActiveView("favorites")}>Избранное <span>{favoriteIds.length}</span></button>
        <button type="button" className={activeView === "top" ? "active" : ""} onClick={() => setActiveView("top")}>Топ</button>
      </nav>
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



      {currentUser && !viewedProfile && <button className="header-studio-button" type="button" onClick={()=>openStudio("upload")}>Студия артиста</button>}
      {studioOpen && <div className="social-backdrop studio-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setStudioOpen(false);}}>
        <section className="social-dialog studio-dialog" role="dialog" aria-modal="true" aria-label="Студия артиста">
          <button className="social-close" type="button" onClick={()=>setStudioOpen(false)}>×</button>
          <p className="eyebrow">UNHEARD CREATOR SPACE</p><h2>Студия артиста</h2>
          <div className="studio-tabs"><button className={studioTab==="upload"?"active":""} onClick={()=>setStudioTab("upload")}>Загрузка</button><button className={studioTab==="submissions"?"active":""} onClick={()=>{setStudioTab("submissions");loadStudioSubmissions().catch(e=>setAuthMessage(e.message));}}>Мои заявки</button>{canModerate&&<button className={studioTab==="moderation"?"active":""} onClick={()=>{setStudioTab("moderation");loadStudioModeration().catch(e=>setAuthMessage(e.message));}}>Модерация</button>}</div>
          {studioTab==="upload" && <><form className="studio-upload-form" onSubmit={uploadStudioTrack}>
            <label className="studio-field">Аудиофайл · до 20 МБ<input type="file" accept=".mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,audio/*" required onChange={e=>setUploadAudio(e.target.files?.[0]||null)}/>{uploadAudio&&<small>{uploadAudio.name} · {(uploadAudio.size/1048576).toFixed(1)} МБ</small>}</label>
            <div className="studio-field-grid"><label className="studio-field">Название трека<input value={uploadTitle} maxLength={100} onChange={e=>setUploadTitle(e.target.value)} required/></label><label className="studio-field">Исполнитель<input value={uploadArtist} maxLength={80} onChange={e=>setUploadArtist(e.target.value)} required placeholder={profile?.username||"Имя артиста"}/></label></div>
            <label className="studio-field">Feat. · совместный исполнитель<input value={uploadFeat} maxLength={120} onChange={e=>setUploadFeat(e.target.value)} placeholder="@username или любой текст"/></label>
            <label className="studio-field">Жанр<input value={uploadGenre} maxLength={40} onChange={e=>setUploadGenre(e.target.value)} placeholder="Например, Hip-hop"/></label>
            <label className="studio-field">Описание<textarea value={uploadDescription} maxLength={1000} rows={3} onChange={e=>setUploadDescription(e.target.value)}/></label>
            <label className="studio-field">Обложка · до 5 МБ<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setUploadCover(e.target.files?.[0]||null)}/>{uploadCover&&<small>{uploadCover.name} · будет приведена к квадрату 2000×2000 WebP</small>}</label>
            <button className="profile-save-button" type="submit" disabled={uploadBusy}>{uploadBusy?"Загружаем…":"Отправить на модерацию"}</button>
          </form><p className="studio-status">{uploadStatus}</p>
          <div className="telegram-studio"><h3>Загрузка через Telegram</h3><p>Привяжи Telegram и отправляй альбомы боту. Код действует 10 минут.</p><button type="button" className="profile-edit-button" disabled={telegramBusy} onClick={createTelegramCode}>{telegramBusy?"Создаём код…":"Создать код привязки"}</button>{telegramCode&&<p className="telegram-code">Код: <strong>{telegramCode}</strong> · <a href={"https://t.me/unheard_upload_bot?start="+encodeURIComponent(telegramCode)} target="_blank" rel="noreferrer">Открыть бота →</a></p>}</div></>}
          {studioTab==="submissions" && <div className="studio-list">{mySubmissions.length?mySubmissions.map(t=><article className="studio-submission" key={t.id}><strong>{t.title}</strong><p>{t.artist_name}{t.feat?" feat. "+t.feat:""} · {t.genre||"Жанр не указан"}</p><span className={"studio-status-pill "+t.status}>{t.status==="pending"?"На проверке":"Отклонён"}</span>{t.moderation_note&&<small>Причина: {t.moderation_note}</small>}{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}</article>):<p className="state-message">Пока нет заявок на проверке или отклонённых заявок.</p>}</div>}
          {studioTab==="moderation" && canModerate && <div className="studio-list">
            {moderationItems.albums.map(a=><article className="studio-submission" key={"a"+a.id}><strong>АЛЬБОМ · {a.title}</strong><p>{a.artist_name} · {a.tracks.length} треков</p>{a.tracks.map((t,i)=><div className="studio-track-line" key={t.id}>{i+1}. {t.title}{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}</div>)}<textarea placeholder="Причина отклонения" value={moderationNotes[a.id]||""} onChange={e=>setModerationNotes(v=>({...v,[a.id]:e.target.value}))}/><div className="studio-review-actions"><button onClick={()=>reviewStudioAlbum(a.id,"approve")}>Одобрить альбом</button><button onClick={()=>reviewStudioAlbum(a.id,"reject")}>Отклонить альбом</button></div></article>)}
            {moderationItems.tracks.map(t=><article className="studio-submission" key={t.id}><strong>{t.title}</strong><p>{t.artist_name} · {t.genre||"Без жанра"} · {((t.file_size||0)/1048576).toFixed(1)} МБ</p>{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}<textarea placeholder="Причина отклонения" value={moderationNotes[t.id]||""} onChange={e=>setModerationNotes(v=>({...v,[t.id]:e.target.value}))}/><div className="studio-review-actions"><button onClick={()=>reviewStudioTrack(t.id,"approve")}>Одобрить</button><button onClick={()=>reviewStudioTrack(t.id,"reject")}>Отклонить</button></div></article>)}
            {!moderationItems.albums.length&&!moderationItems.tracks.length&&<p className="state-message">Очередь модерации пуста.</p>}
          </div>}
        </section>
      </div>}

      {viewedProfile && <section className="artist-profile-view">
        <button className="profile-back" type="button" onClick={()=>{history.pushState(null,"",location.pathname);setViewedProfile(null);}}>← Назад к каталогу</button>
        <div className="artist-banner" style={viewedProfile.banner_url?{backgroundImage:"linear-gradient(180deg,transparent,#09090c),url("+JSON.stringify(viewedProfile.banner_url)+")"}:{}} />
        <div className="artist-identity"><div className="artist-avatar">{viewedProfile.avatar_url?<img src={viewedProfile.avatar_url} alt=""/>:(viewedProfile.username||"U").slice(0,1).toUpperCase()}</div>
          <div className="artist-main"><h1>{viewedProfile.username}</h1><p>@{viewedProfile.handle}</p><div className="artist-bio">{viewedProfile.bio||"Пока здесь ничего не написано."}</div></div>
          {currentUser?.id===viewedProfile.id?<div className="profile-actions"><button className="profile-edit-button" onClick={()=>{setEditName(profile?.username||"");setEditHandle(profile?.handle||"");setEditBio(profile?.bio||"");setEditOpen(true);}}>Редактировать профиль</button><button className="profile-dashboard-button" type="button" onClick={()=>openStudio("upload")}>Студия артиста</button></div>:<button className="profile-edit-button" disabled={!currentUser||followBusy} onClick={toggleFollow}>{socialCounts.isFollowing?"Вы подписаны ✓":"Подписаться"}</button>}
        </div>
        <div className="artist-stats"><div className="artist-stat-static"><strong>{profileTracks.length+profileAlbums.length}</strong><span>релизов</span></div><button onClick={()=>showSocialList("followers")}><strong>{socialCounts.followers}</strong> подписчиков</button><button onClick={()=>showSocialList("following")}><strong>{socialCounts.following}</strong> подписок</button></div>
        {(viewedProfile.roles?.length > 0 || iqValue > 0) && <div className="artist-status-panel">
          {viewedProfile.roles?.length > 0 && <div className="artist-role-list">{viewedProfile.roles.map(role => <span className={role === "ceo" ? "artist-role ceo" : "artist-role"} key={role}>{roleLabels[role] || role}</span>)}</div>}
          {iqValue > 0 && <div className="artist-iq"><div className="artist-iq-head"><span>UNHEARD IQ · УРОВЕНЬ {iqLevel}</span><strong>{iqValue.toLocaleString("ru-RU")} IQ</strong></div><div className="artist-iq-track"><span style={{width: iqProgress + "%"}} /></div><small>{iqLevel >= 10 ? "Максимальный уровень" : "До уровня " + (iqLevel + 1) + " · " + Math.max(0, iqCeiling - iqValue).toLocaleString("ru-RU") + " IQ"}</small></div>}
        </div>}
        <div className="section-title"><div><p className="eyebrow">ARTIST PORTFOLIO</p><h2>Портфолио</h2></div><span>{profileTracks.length+profileAlbums.length} РЕЛИЗОВ</span></div>
        {profileLoading?<div className="state-message">Загружаем портфолио…</div>:<div className="release-grid">{profileAlbums.map(a=><ReleaseCard key={"pa"+a.id} item={a} album isCeo={profile?.roles?.includes("ceo")} onDelete={deleteAlbumById} onOpen={x=>openItem(x,true)}/>)}{profileTracks.map(t=><ReleaseCard key={"pt"+t.id} item={t} onOpen={x=>openItem(x).catch(e=>setError(e.message))}/>)}</div>}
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
          <p className="eyebrow">{activeView === "top" ? "COMMUNITY RANKINGS" : activeView === "favorites" ? "YOUR COLLECTION" : "DISCOVER THE UNDERGROUND"}</p>
          <h1>{activeView === "top" ? <>Топ<span>.</span></> : activeView === "favorites" ? <>Избранное<span>.</span></> : <>Слушать<span>.</span></>}</h1>
          <p className="heading-note">{activeView === "top" ? "Релизы с лучшими оценками сообщества." : activeView === "favorites" ? "Сохранённые тобой треки." : "Новые релизы независимых артистов."}</p>
        </div>
        <div className="release-total"><strong>{tracks.length + albums.length}</strong><span>РЕЛИЗОВ</span></div>
      </section>

      {activeView === "top" && <div className="top-controls">
        <div className="top-filter-group" aria-label="Тип рейтинга">
          <button type="button" className={topType === "tracks" ? "active" : ""} onClick={() => setTopType("tracks")}>Треки</button>
          <button type="button" className={topType === "albums" ? "active" : ""} onClick={() => setTopType("albums")}>Альбомы</button>
        </div>
        <div className="top-filter-group top-period-group" aria-label="Период рейтинга">
          <button type="button" className={topPeriod === "week" ? "active" : ""} onClick={() => setTopPeriod("week")}>Неделя</button>
          <button type="button" className={topPeriod === "month" ? "active" : ""} onClick={() => setTopPeriod("month")}>Месяц</button>
          <button type="button" className={topPeriod === "all" ? "active" : ""} onClick={() => setTopPeriod("all")}>Всё время</button>
        </div>
      </div>}
      {activeView === "discover" && <label className="search-box">
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск треков, альбомов и артистов…" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Очистить поиск">×</button>}
      </label>}

      {activeView === "discover" && <nav className="genre-list" aria-label="Фильтр по жанру">
        {genres.map((item) => <button key={item} type="button" className={genre === item ? "active" : ""} onClick={() => setGenre(item)}>{item}</button>)}
      </nav>}

      <section className="releases-section">
        <div className="section-title"><div><p className="eyebrow">{activeView === "top" ? "HIGHEST RATED" : activeView === "favorites" ? "SAVED TRACKS" : "LATEST FROM THE COMMUNITY"}</p><h2>{activeView === "top" ? "Лучшие релизы" : activeView === "favorites" ? "Твои треки" : "Последние релизы"}</h2></div><span>{viewAlbums.length + viewTracks.length} РЕЗУЛЬТАТОВ</span></div>
        {loading && <div className="state-message">Загружаем музыку сообщества…</div>}
        {!loading && error && <div className="state-message error-state">{error}</div>}
        {!loading && !error && viewAlbums.length + viewTracks.length === 0 && <div className="state-message">{activeView === "favorites" ? "Ты ещё не добавил треки в избранное." : activeView === "top" ? "Рейтинг появится после первых оценок сообщества." : query ? "По этому запросу ничего не найдено." : "Пока нет опубликованных релизов."}</div>}
        <div className="release-grid">
          {viewAlbums.map((album) => <ReleaseCard key={`album-${album.id}`} item={album} album isCeo={profile?.roles?.includes("ceo")} onDelete={deleteAlbumById} onOpen={(item) => openItem(item, true)} />)}
          {viewTracks.map((track) => <ReleaseCard key={`track-${track.id}`} item={track} onOpen={(item) => openItem(item).catch((e) => setError(e.message))} />)}
        </div>
      </section>

      {selected && <div className="detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className="detail-panel" role="dialog" aria-modal="true" aria-label={selected.kind === "album" ? "Альбом" : "Трек"}>
          <button className="detail-close" type="button" onClick={() => setSelected(null)} aria-label="Закрыть">×</button>
          <Cover src={selected.cover_url} title={selected.title} className="detail-art" />
          <p className="eyebrow">{selected.kind === "album" ? "ALBUM" : "TRACK"} · UNHEARD</p>
          <h2>{selected.title}</h2>
          <p className="detail-artist">{selected.artist_name || selected.artist}</p>
          {selected.kind === "track" && <button type="button" className="favorite-action" onClick={() => toggleFavorite(selected)}>{favoriteIds.includes(String(selected.id)) ? "♥ В избранном" : "♡ В избранное"}</button>}
          {selected.kind === "album" && profile?.roles?.includes("ceo") && <button type="button" className="album-delete-action" onClick={deleteAlbum}>Удалить альбом</button>}
          {selected.kind === "track" && profile?.roles?.includes("ceo") && <button type="button" className="album-delete-action" onClick={deleteTrack}>Удалить трек</button>}
          {selected.description && <p className="detail-description">{selected.description}</p>}
          {selected.kind === "track" ? (
            <p className="player-hint">{selected.audioUrl ? (listenUnlocked ? "Прослушивание подтверждено — оценка открыта." : "Продолжай слушать: для оценки нужно 30 секунд. Прослушано " + listenedSeconds + " из 30 секунд.") : "Аудиофайл пока недоступен."}</p>
          ) : (
            <div className="album-track-list">
              {(selected.tracks || []).map((track, index) => <button type="button" key={track.id} onClick={() => openItem(track).catch((e) => setError(e.message))}><span>{String(index + 1).padStart(2, "0")}</span><span><b>{track.title}</b><small>{track.artist || selected.artist_name}</small></span><span>{Number(track.rating_count) ? Number(track.average_score).toFixed(1) : "—"}</span></button>)}
            </div>
          )}
          <div className="detail-rating"><strong>{Number(selected.rating_count) ? Number(selected.average_score).toFixed(1) : "—"}</strong><span>{Number(selected.rating_count || 0)} оценок</span></div>
          <section className="rating-editor">
            <p className="eyebrow">{selected.kind === "album" ? "ALBUM REVIEW" : "TRACK REVIEW"}</p>
            <h3>{selected.kind === "album" ? "Оценить альбом целиком" : "Оценить трек"}</h3>
            <p className="rating-explainer">Пять критериев, каждый от 0 до 20 баллов.</p>
            {["Рифмы / образы", "Структура / ритмика", "Реализация стиля", "Харизма", "Атмосфера / вайб"].map((name, index) => <label className="rating-criterion" key={name}>
              <span>{name}<strong>{ratingValues[index]}</strong></span>
              <input type="range" min="0" max="20" step="1" value={ratingValues[index]} onChange={(event) => setRatingValues((values) => values.map((value, i) => i === index ? Number(event.target.value) : value))} />
            </label>)}
            <div className="rating-total"><span>Твоя оценка</span><strong>{ratingValues.reduce((sum, value) => sum + value, 0)} <small>/ 100</small></strong></div>
            {selected.kind === "track" && !listenUnlocked && <p className="rating-lock">Оценка откроется после 30 секунд реального прослушивания.</p>}
            <button type="button" className="rating-submit" disabled={ratingBusy || !currentUser || (selected.kind === "track" && !listenUnlocked)} onClick={submitRating}>{ratingBusy ? "Сохраняем…" : "Сохранить оценку"}</button>
            {ratingMessage && <p className="rating-message" role="status">{ratingMessage}</p>}
          </section>
        </section>
      </div>}
      <section className={`persistent-player ${playerTrack ? "has-track" : "is-idle"}`} aria-label="Музыкальный плеер">
        {playerTrack ? <>
          <audio ref={audioRef} src={playerTrack.audioUrl || ""} preload="metadata"
            onTimeUpdate={(event) => {
              const current = event.currentTarget.currentTime || 0;
              setPlayerTime(current);
              const previous = lastPlaybackPosition.current;
              if (previous !== null) {
                const delta = current - previous;
                if (delta > 0 && delta <= 2.5) {
                  listenedMilliseconds.current += delta * 1000;
                  const seconds = Math.floor(listenedMilliseconds.current / 1000);
                  setListenedSeconds(seconds);
                  if (seconds >= 30) setListenUnlocked(true);
                }
              }
              lastPlaybackPosition.current = current;
            }}
            onLoadedMetadata={(event) => setPlayerDuration(event.currentTarget.duration || 0)}
            onEnded={() => { lastPlaybackPosition.current = null; if (playerIndex + 1 < playerQueue.length) playQueueIndex(playerIndex + 1).catch((e) => setError(e.message)); else setPlayerPlaying(false); }}
            onPause={() => setPlayerPlaying(false)} onPlay={() => setPlayerPlaying(true)} />
          <div className="persistent-player-main">
            <Cover src={playerTrack.cover_url} title={playerTrack.title} className="persistent-player-cover" />
            <div className="persistent-player-copy"><strong>{playerTrack.title}</strong><span>{playerTrack.artist_name || playerTrack.artist || "UNHEARD artist"}</span></div>
            <button type="button" className="player-control" aria-label={playerPlaying ? "Пауза" : "Воспроизвести"} onClick={() => setPlayerPlaying((value) => !value)}>{playerPlaying ? "Ⅱ" : "▶"}</button>
            <button type="button" className="player-control" aria-label="Следующий трек" disabled={playerIndex + 1 >= playerQueue.length} onClick={() => playQueueIndex(playerIndex + 1).catch((e) => setError(e.message))}>↠</button>
          </div>
          <div className="persistent-player-timeline">
            <span>{formatPlayerTime(playerTime)}</span>
            <input aria-label="Позиция воспроизведения" type="range" min="0" max={playerDuration || 0} step="0.1" value={Math.min(playerTime, playerDuration || 0)} onChange={(event) => { const value = Number(event.target.value); setPlayerTime(value); if (audioRef.current) audioRef.current.currentTime = value; }} />
            <span>{formatPlayerTime(playerDuration)}</span>
          </div>
        </> : <>
          <div className="persistent-player-main">
            <div className="persistent-player-cover player-empty-art" aria-hidden="true">♪</div>
            <div className="persistent-player-copy">
              <strong>Ничего не играет</strong>
              <span>Выбери трек в каталоге UNHEARD</span>
            </div>
            <button type="button" className="player-control" aria-label="Выбери трек в каталоге" disabled>▶</button>
          </div>
          <div className="persistent-player-timeline" aria-hidden="true">
            <span>0:00</span>
            <div className="player-idle-progress"><span /></div>
            <span>0:00</span>
          </div>
        </>}
      </section>
      <footer className="site-footer"><span>UNHEARD®</span><span>Музыка, которую ещё не услышали.</span></footer>
    </main>
  );
}
