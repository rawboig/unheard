
(() => {
  const $ = (selector) => document.querySelector(selector);

  const commentIcon = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4h16v12H9l-5 4z"/>
      <path d="M8 8h8M8 12h5"/>
    </svg>`;

  const heartIcon = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>
    </svg>`;

  let tracks = [];
  let albums = [];
  let currentAlbum = null;
  let topType = "tracks";
  const favoriteTrackIds = new Set();
  const criteria = ["Рифмы / образы", "Структура / ритмика", "Реализация стиля", "Харизма", "Атмосфера / вайб"];
  let reviews = [];
  let currentTrack = null;
  let activeAudio = null;
  let lastPlaybackPosition = null;
  let listenedMilliseconds = 0;
  const listenUnlocks = new Set();
  let activeGenre = "Все";
  let homeSearchQuery = "";
  let topPeriod = "week";
  let currentPage = "listen";
  let returnPage = "listen";
  let toastTimer;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function cover(track, extraClass = "", withMeta = false) {
    const art = track.cover_url
      ? `<img src="${escapeHtml(track.cover_url)}" alt="" loading="lazy" decoding="async">`
      : `<span>${escapeHtml((track.title || "U").slice(0, 2).toUpperCase())}</span>`;
    return `<div class="cover ${extraClass}">${art}</div>`;
  }

  function setTrackAmbientBackground(url, rootId = "uh-track-live-bg") {
    const root = document.getElementById(rootId);
    const active = root?.querySelector(".uh-track-bg-image.is-active");
    const incoming = root?.querySelector(".uh-track-bg-image:not(.is-active)");
    if (!root || !active || !incoming) return;
    if (!url) { root.classList.remove("has-artwork"); return; }
    if (active.getAttribute("src") === url) { root.classList.add("has-artwork"); return; }
    incoming.onload = () => {
      incoming.classList.add("is-active");
      active.classList.remove("is-active");
      root.classList.add("has-artwork");
      incoming.onload = null;
    };
    incoming.onerror = () => { root.classList.remove("has-artwork"); incoming.onload = null; };
    incoming.src = url;
  }

  function showPage(id) {
    if (currentPage === "track") saveDraft();
    currentPage = id;
    document.querySelectorAll(".page").forEach((page) => page.classList.toggle("active", page.id === id));
    document.querySelectorAll("nav button").forEach((button) => {
      const active = button.dataset.page === id || ((id === "track" || id === "album") && button.dataset.page === returnPage) || (id === "album" && button.dataset.page === "profile");
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    window.scrollTo(0, 0);
  }

  function toast(message) {
    clearTimeout(toastTimer);
    const node = $("#toast");
    node.textContent = message;
    node.hidden = false;
    node.classList.remove("toast-visible");
    requestAnimationFrame(() => node.classList.add("toast-visible"));
    toastTimer = setTimeout(() => {
      node.classList.remove("toast-visible");
      setTimeout(() => { node.hidden = true; }, 220);
    }, 3200);
  }

  function renderReleases(genre = activeGenre) {
    activeGenre = genre;
    const filtered = tracks.filter((track) => (genre === "Все" || track.genre === genre) && (!homeSearchQuery || [track.title, track.artist, track.genre].join(" ").toLocaleLowerCase().includes(homeSearchQuery)));
    const albumCards=albums.filter(album=>!homeSearchQuery||(album.title+" "+album.artist_name).toLocaleLowerCase().includes(homeSearchQuery)).map(album=>'<article class="release album-release" data-album="'+album.id+'" role="button" tabindex="0" aria-label="Открыть релиз '+escapeHtml(album.title)+'"><div class="album-stack">'+(album.cover_url?'<img src="'+escapeHtml(album.cover_url)+'" alt="" loading="lazy">':'<b>UH</b>')+'</div><div class="release-body"><span class="album-kicker">'+"СИНГЛ"+' · '+1+' ТРЕК(А/ОВ)</span><div class="release-title">'+escapeHtml(album.title)+'</div><p class="artist">'+escapeHtml(album.artist_name)+'</p><div class="scores"><span class="score '+(Number(album.rating_count)?"filled":"")+'">'+(Number(album.rating_count)?Number(album.average_score).toFixed(0):"—")+'</span><span class="score-caption">'+Number(album.rating_count||0)+' оценок сингла</span></div></div></article>').join("");
    $("#releases").innerHTML = albumCards + filtered.map((track) => `
      <article class="release" data-track="${track.id}" role="button" tabindex="0" aria-label="Открыть трек ${escapeHtml(track.title)}">
        ${cover(track)}
        <div class="release-body">
          <div class="release-title" title="${escapeHtml(track.title)}">${escapeHtml(track.title)}</div>
          <p class="artist">${escapeHtml(track.artist || "Неизвестный артист")}</p>
          <div class="scores"><span class="score ${Number(track.rating_count) ? "filled" : ""}">${Number(track.rating_count) ? Number(track.average_score || 0).toFixed(0) : "—"}</span><span class="score-caption">${Number(track.rating_count || 0) ? Number(track.rating_count || 0) + " оценок" : "Пока без оценок"}</span></div>
        </div>
      </article>`).join("");
    $("#listen-empty").hidden = filtered.length > 0 || albums.length > 0;
    $("#listen-empty").textContent = homeSearchQuery ? "Ничего не найдено." : (tracks.length ? "В этом жанре пока нет опубликованных треков." : "Пока нет опубликованных треков. Добавь первый трек в своём профиле.");
  }

  async function loadMyFavorites() {
    favoriteTrackIds.clear();
    if (!unheardSupabase || !unheardCurrentUser) return;
    const { data, error } = await unheardSupabase.from("track_favorites").select("track_id").eq("user_id", unheardCurrentUser.id);
    if (error) throw error;
    (data || []).forEach((row) => favoriteTrackIds.add(String(row.track_id)));
  }

  async function toggleFavorite(trackId) {
    if (!unheardSupabase || !unheardCurrentUser) {
      toast("Войди в аккаунт, чтобы сохранять избранное.");
      return;
    }
    const key = String(trackId);
    const exists = favoriteTrackIds.has(key);
    const result = exists
      ? await unheardSupabase.from("track_favorites").delete().eq("track_id", trackId).eq("user_id", unheardCurrentUser.id)
      : await unheardSupabase.from("track_favorites").insert({ track_id: trackId, user_id: unheardCurrentUser.id });
    if (result.error) {
      toast("Не удалось обновить избранное: " + result.error.message);
      return;
    }
    if (exists) favoriteTrackIds.delete(key); else favoriteTrackIds.add(key);
    renderReleases();
    renderPortfolio();
    if (currentTrack && String(currentTrack.id) === key) {
      $("#track-favorite").textContent = exists ? "♡ В избранное" : "♥ В избранном";
    }
  }

  function renderGenreFilters() {
    const genres = ["Все", ...new Set(tracks.map((track) => track.genre).filter(Boolean))];
    $("#genre-filters").innerHTML = genres.map((genre) => `<button class="filter ${genre === activeGenre ? "active" : ""}" data-genre="${escapeHtml(genre)}">${escapeHtml(genre)}</button>`).join("");
  }

  const signedCoverCache = new Map();
  const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

  async function signedTrackRows(rows, options = {}) {
    const list = rows || [];
    const includeAudio = options.includeAudio !== false;
    const storage = unheardSupabase.storage.from("track-files");
    const audioPaths = includeAudio ? [...new Set(list.map(row => row.audio_path).filter(Boolean))] : [];
    const coverPaths = [...new Set(list.map(row => row.cover_path).filter(Boolean))];
    const now = Date.now();
    const missingCoverPaths = coverPaths.filter(path => {
      const cached = signedCoverCache.get(path);
      if (cached && cached.expiresAt > now) return false;
      signedCoverCache.delete(path);
      return true;
    });
    const [audioBatch, coverBatch] = await Promise.all([
      audioPaths.length ? storage.createSignedUrls(audioPaths, 3600) : Promise.resolve({ data: [], error: null }),
      missingCoverPaths.length ? storage.createSignedUrls(missingCoverPaths, 3600) : Promise.resolve({ data: [], error: null })
    ]);
    const audioMap = new Map((audioBatch.data || []).map(item => [item.path, item.signedUrl]));
    for (const item of coverBatch.data || []) {
      if (item.path && item.signedUrl) signedCoverCache.set(item.path, { url: item.signedUrl, expiresAt: now + SIGNED_URL_CACHE_MS });
    }
    const coverMap = new Map(coverPaths.map(path => [path, signedCoverCache.get(path)?.url || null]));
    if (audioBatch.error) console.error("UNHEARD audio signed URLs failed:", audioBatch.error);
    if (coverBatch.error) console.error("UNHEARD cover signed URLs failed:", coverBatch.error);
    return list.map(row => ({
      ...row,
      audio_signed_url: row.audio_path ? audioMap.get(row.audio_path) || null : null,
      audio_error: includeAudio && row.audio_path && !audioMap.get(row.audio_path) ? (audioBatch.error?.message || "Signed URL missing") : null,
      cover_url: row.cover_path ? coverMap.get(row.cover_path) || null : null,
      cover_error: row.cover_path && !coverMap.get(row.cover_path) ? (coverBatch.error?.message || "Signed URL missing") : null,
      artist: (row.artist_name || row.profiles?.username || "UNHEARD artist") + (row.feat ? " feat. " + row.feat : ""),
      score: Number(row.average_score || 0)
    }));
  }

  async function loadPublicTracks() {
    if (!unheardSupabase) return;
    const { data, error } = await unheardSupabase.from("tracks")
      .select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
      .eq("status", "approved").not("audio_path", "is", null)
      .order("created_at", { ascending: false });
    if (error) throw error;
    tracks = await signedTrackRows(data || [], { includeAudio: false });
    renderGenreFilters(); renderReleases(); renderRankings(); renderPortfolio();
    await loadPublicAlbums(); 
  }

  async function loadPublicAlbums() {
    if (!unheardSupabase) return;
    let {data,error}=await unheardSupabase.from("albums").select("id,artist_id,title,artist_name,description,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))").eq("status","approved").order("created_at",{ascending:false});
    if(error && (error.code==="42703" || /release_type|schema cache/i.test(error.message||""))){
      const fallback=await unheardSupabase.from("albums").select("id,artist_id,title,artist_name,description,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))").eq("status","approved").order("created_at",{ascending:false});
      if(!fallback.error){data=(fallback.data||[]).map(album=>({...album,release_type:"single"}));error=null;}
    }
    if(error){console.warn("UNHEARD albums:",error.message);return;}
    const raw=(data||[]).map(album=>({...album,tracks:(album.album_tracks||[]).sort((a,b)=>a.position-b.position).map(row=>row.tracks).filter(Boolean)}));
    const signed=await signedTrackRows(raw.flatMap(album=>album.tracks),{includeAudio:false});
    const byId=new Map(signed.map(track=>[String(track.id),track]));
    albums=raw.map(album=>({...album,tracks:album.tracks.map(track=>byId.get(String(track.id))||track),cover_url:byId.get(String(album.tracks[0]?.id))?.cover_url||null}));
    renderReleases();renderRankings();renderPortfolio();
  }


  async function openAlbum(id) {
    let album=albums.find(item=>String(item.id)===String(id));if(!album)return;
    album={...album,tracks:await signedTrackRows(album.tracks||[],{includeAudio:true})};
    currentAlbum=album;returnPage=currentPage==="album"?returnPage:currentPage;
    setTrackAmbientBackground(album.cover_url || "", "uh-album-live-bg");
    $("#album-detail-art").innerHTML=album.cover_url?'<img src="'+escapeHtml(album.cover_url)+'" alt="">':'<div class="album-fallback">UNHEARD</div>';
    $("#album-detail-title").textContent=album.title;$("#album-detail-artist").textContent=album.artist_name;$("#album-detail-description").textContent=album.description||"";
    $("#album-detail-score").textContent=Number(album.rating_count)?Number(album.average_score).toFixed(1):"—";$("#album-detail-rating-count").textContent=Number(album.rating_count||0)+" оценок";
    const singleTrack=album.tracks[0];
    $("#album-detail-tracks").innerHTML=singleTrack?'<div class="single-player-row" data-single-player="'+escapeHtml(singleTrack.id)+'"><div class="single-player-main"><button class="single-player-play" type="button" aria-label="Воспроизвести" '+(!singleTrack.audio_signed_url?'disabled':'')+'><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button><div class="single-player-timeline"><input class="single-player-seek" type="range" min="0" max="1000" value="0" disabled aria-label="Позиция воспроизведения"><div class="single-player-times"><span class="single-player-current">0:00</span><span class="single-player-duration">0:00</span></div></div></div><div class="single-player-rating"><strong>'+(Number(singleTrack.rating_count)?Number(singleTrack.average_score).toFixed(1):"—")+'</strong><small>'+Number(singleTrack.rating_count||0)+' оценок</small></div><audio class="single-player-audio" preload="metadata" src="'+escapeHtml(singleTrack.audio_signed_url||"")+'"></audio></div>':'';
    if(singleTrack){
      const row=$("#album-detail-tracks .single-player-row"),audio=row.querySelector("audio"),play=row.querySelector(".single-player-play"),seek=row.querySelector(".single-player-seek"),current=row.querySelector(".single-player-current"),duration=row.querySelector(".single-player-duration"),icon=play.querySelector("svg");
      const time=v=>{if(!Number.isFinite(v)||v<0)return"0:00";return Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0");};
      play.addEventListener("click",()=>audio.paused?audio.play().catch(()=>toast("Не удалось воспроизвести аудио.")):audio.pause());
      audio.addEventListener("play",()=>{play.setAttribute("aria-label","Пауза");icon.innerHTML='<path d="M7 5h4v14H7zM14 5h4v14h-4z"/>';});
      audio.addEventListener("pause",()=>{play.setAttribute("aria-label","Воспроизвести");icon.innerHTML='<path d="M8 5v14l11-7z"/>';});
      audio.addEventListener("loadedmetadata",()=>{seek.disabled=!(audio.duration>0);duration.textContent=time(audio.duration);});
      seek.addEventListener("input",()=>{if(audio.duration>0)audio.currentTime=Number(seek.value)/1000*audio.duration;});
      audio.addEventListener("timeupdate",()=>{if(audio.duration>0){seek.value=String(Math.round(audio.currentTime/audio.duration*1000));seek.style.setProperty("--progress",(audio.currentTime/audio.duration*100)+"%");current.textContent=time(audio.currentTime);}});
      if(activeAudio){activeAudio.pause();activeAudio.removeAttribute("src");activeAudio.load();}
      activeAudio=audio;
    }
    renderAlbumCriteria([10,10,10,10,10]);$("#album-form-message").textContent="";showPage("album");
    if(unheardCurrentUser)unheardSupabase.from("album_ratings").select("rhymes,structure,style,charisma,atmosphere").eq("album_id",album.id).eq("user_id",unheardCurrentUser.id).maybeSingle().then(({data,error})=>{if(!error&&data&&currentAlbum?.id===album.id)renderAlbumCriteria([data.rhymes,data.structure,data.style,data.charisma,data.atmosphere]);});
  }

  function renderAlbumCriteria(values) {
    $("#album-criteria").innerHTML=criteria.map((name,index)=>'<div class="criterion"><div class="criterion-head"><label for="album-criterion-'+index+'">'+name+'</label><output id="album-value-'+index+'">'+values[index]+'</output></div><input id="album-criterion-'+index+'" data-album-criterion="'+index+'" type="range" min="0" max="20" step="1" value="'+values[index]+'"></div>').join("");
    updateAlbumTotal();
  }
  function updateAlbumTotal() {
    let total=0;document.querySelectorAll("[data-album-criterion]").forEach(input=>{const value=Number(input.value);total+=value;input.style.setProperty("--fill",value/20*100+"%");$("#album-value-"+input.dataset.albumCriterion).textContent=value;});
    $("#album-total-score").textContent=total;$("#album-ten-score").textContent=(total/10).toLocaleString("ru-RU",{minimumFractionDigits:1,maximumFractionDigits:1});
  }

function renderReviews() {
    $("#reviews").innerHTML = `<p class="small-note">Пока нет опубликованных рецензий.</p>`;
    $("#track-reviews").innerHTML = `<p class="small-note">У этого трека пока нет рецензий.</p>`;
  }

  function renderRankings() {
    if(topType==="albums"){
      const now=Date.now(),periodMs=topPeriod==="week"?7*86400000:topPeriod==="month"?30*86400000:null;
      const ranked=albums.filter(album=>Number(album.rating_count)>0&&(periodMs===null||new Date(album.created_at).getTime()>=now-periodMs)).sort((a,b)=>Number(b.average_score)-Number(a.average_score));
      $("#rankings").innerHTML=ranked.length?ranked.map((album,index)=>'<button class="ranking" data-album="'+album.id+'"><span class="rank-number">'+(index+1)+'</span><span class="rank-cover album-rank-cover">'+(album.cover_url?'<img src="'+escapeHtml(album.cover_url)+'" alt="">':"UH")+'</span><span class="rank-text"><strong>'+escapeHtml(album.title)+'</strong><small>'+escapeHtml(album.artist_name)+' · '+"сингл"+'</small></span><span class="rank-score">'+Number(album.average_score).toFixed(0)+'</span></button>').join(""):'<p class="small-note">Топ синглов появится после первых оценок.</p>';
      return;
    }
    const now = Date.now();
    const periodMs = topPeriod === "week" ? 7 * 86400000 : topPeriod === "month" ? 30 * 86400000 : null;
    const ranked = [...tracks].filter((track) => {
      if (Number(track.rating_count) <= 0) return false;
      if (periodMs === null) return true;
      const createdAt = new Date(track.created_at).getTime();
      return Number.isFinite(createdAt) && createdAt >= now - periodMs;
    }).sort((a, b) => Number(b.average_score || 0) - Number(a.average_score || 0));
    $("#rankings").innerHTML = ranked.length ? ranked.map((track, index) => `
      <button class="ranking" data-track="${track.id}">
        <span class="rank-number">${index + 1}</span>
        ${cover(track, "rank-cover")}
        <span class="rank-text"><strong>${escapeHtml(track.title)}</strong><small>${escapeHtml(track.artist)}</small></span>
        <span class="rank-score">${Number(track.average_score).toFixed(0)}</span>
      </button>`).join("") : `<p class="small-note">Рейтинг появится после первых оценок сообщества.</p>`;
  }

  function renderCriteria(values) {
    $("#criteria").innerHTML = criteria.map((name, index) => `
      <div class="criterion">
        <div class="criterion-head"><label for="criterion-${index}">${name}</label><output id="value-${index}" for="criterion-${index}">${values[index]}</output></div>
        <input id="criterion-${index}" data-criterion="${index}" type="range" min="0" max="20" step="1" value="${values[index]}">
      </div>`).join("");
    updateTotal();
  }

  function getValues() {
    return [...document.querySelectorAll("[data-criterion]")].map((input) => Number(input.value));
  }

  function updateTotal() {
    let total = 0;
    document.querySelectorAll("[data-criterion]").forEach((input) => {
      const value = Number(input.value);
      total += value;
      input.style.setProperty("--fill", `${value / 20 * 100}%`);
      $(`#value-${input.dataset.criterion}`).textContent = value;
    });
    $("#total-score").textContent = total;
    $("#ten-score").textContent = (total / 10).toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function saveDraft() {}

  async function openTrack(id) {
    const track = tracks.find((item) => String(item.id) === String(id));
    if (!track) return;
    if (!track.audio_signed_url && track.audio_path && unheardSupabase) {
      $("#track-playback-status").textContent = "Подготавливаем аудио…";
      try {
        const { data, error } = await unheardSupabase.storage.from("track-files").createSignedUrl(track.audio_path, 3600);
        if (error) throw error;
        track.audio_signed_url = data?.signedUrl || null;
        track.audio_error = track.audio_signed_url ? null : "Не удалось создать ссылку на аудио.";
      } catch (error) {
        track.audio_error = error.message || "Не удалось получить аудио.";
      }
    }
    if (currentPage !== "track") returnPage = currentPage;
    currentTrack = track;
    setTrackAmbientBackground(track.cover_url || "");
    listenedMilliseconds = 0;
    lastPlaybackPosition = null;
    trackDuration = 0;
    listenUnlocks.delete(String(track.id));
    $("#form-message").textContent = "";
    $("#track-playback-status").textContent = track.audio_signed_url
      ? "Прослушай не менее 30 секунд, чтобы открыть оценку."
      : "Аудио не загружено в плеер: " + (track.audio_error || "ссылка на файл не создана. Обнови страницу или сообщи модератору.");
    $("#submit-rating").disabled = true;
    $("#track-favorite").textContent = favoriteTrackIds.has(String(track.id)) ? "♥ В избранном" : "♡ В избранное";
    if (activeAudio) { activeAudio.pause(); activeAudio.removeAttribute("src"); activeAudio.load(); }
    const playerRoot = $("#track-player");
    playerRoot.innerHTML = `
      <div class="uh-player" aria-label="Плеер UNHEARD">
        <div class="uh-player-top">
          <div class="uh-player-copy">
            <div class="uh-player-title" id="track-title">${escapeHtml(track.title)}</div>
            <div class="uh-player-artist" id="track-artist">${escapeHtml(track.artist || "Неизвестный артист")}</div>
          </div>
          <div class="uh-player-rating" aria-label="Средняя оценка трека">
            <strong id="track-score">${Number(track.rating_count) ? Number(track.average_score).toFixed(1) : "—"}</strong>
            <span>/ 100<br><small id="track-rating-count">${Number(track.rating_count || 0)} оценок</small></span>
          </div>
        </div>
        <div class="uh-player-main">
          <button class="uh-player-play" id="uh-player-play" type="button" aria-label="Воспроизвести"><svg viewBox="0 0 24 24" id="uh-player-play-icon"><path d="M8 5v14l11-7z"/></svg></button>
          <div class="uh-player-timeline">
            <input class="uh-player-seek" id="uh-player-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Позиция воспроизведения" disabled>
            <div class="uh-player-times"><span id="uh-player-current-time">0:00</span><span id="uh-player-duration">0:00</span></div>
          </div>
        </div>
      </div>`;
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.className = "uh-player-native";
    audio.src = track.audio_signed_url || "";
    audio.setAttribute("aria-label", "Аудио: " + track.title);
    playerRoot.appendChild(audio);
    const playButton = $("#uh-player-play");
    const playIcon = $("#uh-player-play-icon");
    playButton.disabled = !track.audio_signed_url;
    playButton.addEventListener("click", () => {
      if (audio.paused) audio.play().catch(() => toast("Не удалось воспроизвести аудио."));
      else audio.pause();
    });
    audio.addEventListener("play", () => {
      playButton.setAttribute("aria-label", "Пауза");
      playIcon.innerHTML = '<path d="M7 5h4v14H7zM14 5h4v14h-4z"/>';
      $("#track-toggle-play").textContent = "Пауза";
    });
    audio.addEventListener("pause", () => {
      playButton.setAttribute("aria-label", "Продолжить");
      playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
      $("#track-toggle-play").textContent = "Продолжить";
    });
    const seek = $("#uh-player-seek");
    const currentTimeLabel = $("#uh-player-current-time");
    const durationLabel = $("#uh-player-duration");
    const formatPlayerTime = (seconds) => {
      if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return mins + ":" + String(secs).padStart(2, "0");
    };
    audio.addEventListener("loadedmetadata", () => {
      seek.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
      durationLabel.textContent = formatPlayerTime(audio.duration);
    });
    seek.addEventListener("input", () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    });
    audio.addEventListener("timeupdate", () => {
      const position = Number(audio.currentTime) || 0;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        seek.value = String(Math.round(position / audio.duration * 1000));
        seek.style.setProperty("--player-progress", (position / audio.duration * 100) + "%");
        currentTimeLabel.textContent = formatPlayerTime(position);
        durationLabel.textContent = formatPlayerTime(audio.duration);
      }
      if (lastPlaybackPosition !== null) {
        const delta = position - lastPlaybackPosition;
        if (delta > 0 && delta <= 2.5) listenedMilliseconds += delta * 1000;
      }
      lastPlaybackPosition = position;
      if (listenedMilliseconds >= 30000) {
        listenUnlocks.add(String(track.id));
        $("#submit-rating").disabled = !unheardCurrentUser;
        $("#track-playback-status").textContent = unheardCurrentUser ? "Оценка открыта. Можно выставить баллы по пяти критериям." : "Для сохранения оценки войди в аккаунт.";
      }
    });
    audio.addEventListener("ended", () => { lastPlaybackPosition = null; });
    activeAudio = audio;
    $("#track-delete").hidden = !isCEOAccount();
    $("#track-delete").disabled = false;
    $("#track-delete").textContent = "Удалить трек";
    showPage("track");
    renderCriteria([10,10,10,10,10]);
    renderReviews();
    if (unheardSupabase && unheardCurrentUser) {
      const { data, error } = await unheardSupabase.from("track_ratings")
        .select("rhymes,structure,style,charisma,atmosphere")
        .eq("track_id", track.id).eq("user_id", unheardCurrentUser.id).maybeSingle();
      if (!error && data) renderCriteria([data.rhymes,data.structure,data.style,data.charisma,data.atmosphere]);
    }
    $("#track-toggle-play").textContent = "Воспроизвести";
  }

  document.querySelectorAll("nav button").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
  $("#home-button").addEventListener("click", () => showPage("listen"));
  $("#home-search").addEventListener("input", () => { homeSearchQuery = $("#home-search").value.trim().toLocaleLowerCase(); renderReleases(); });
  $("#profile-button").addEventListener("click", () => showPage("profile"));
  $("#back-button").addEventListener("click", () => showPage(returnPage));

  $("#genre-filters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-genre]");
    if (!button) return;
    document.querySelectorAll("[data-genre]").forEach((item) => item.classList.toggle("active", item === button));
    renderReleases(button.dataset.genre);
  });
  $("#top-periods").addEventListener("click", (event) => {
    const button = event.target.closest("[data-period]");
    if (!button) return;
    topPeriod = button.dataset.period;
    document.querySelectorAll("[data-period]").forEach((item) => item.classList.toggle("active", item === button));
    renderRankings();
  });
  $("#track-toggle-play").addEventListener("click", () => {
    if (!activeAudio) return;
    if (activeAudio.paused) activeAudio.play().catch(() => toast("Не удалось воспроизвести аудио."));
    else activeAudio.pause();
  });
  $("#track-delete").addEventListener("click", async () => {
    if (!isCEOAccount() || !currentTrack || !unheardSupabase) { toast("Удаление доступно только CEO."); return; }
    if (!window.confirm("Удалить трек «" + currentTrack.title + "» без возможности восстановления?")) return;
    const button = $("#track-delete");
    button.disabled = true; button.textContent = "Удаляем…";
    try {
      const target = currentTrack;
      const { data, error } = await unheardSupabase.from("tracks").delete().eq("id", target.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("База не подтвердила удаление. Проверь CEO-права и SQL-миграцию.");
      const paths = [target.audio_path, target.cover_path].filter(Boolean);
      let storageWarning = "";
      if (paths.length) {
        const { error: storageError } = await unheardSupabase.storage.from("track-files").remove(paths);
        if (storageError) storageWarning = " Файлы в хранилище не удалены: " + storageError.message;
      }
      if (activeAudio) { activeAudio.pause(); activeAudio.removeAttribute("src"); activeAudio.load(); activeAudio = null; }
      tracks = tracks.filter(item => String(item.id) !== String(target.id));
      favoriteTrackIds.delete(String(target.id)); currentTrack = null;
      await loadPublicTracks(); showPage(returnPage);
      toast("Трек удалён." + storageWarning);
    } catch (error) {
      toast("Не удалось удалить трек: " + error.message);
      button.disabled = false; button.textContent = "Удалить трек";
    }
  });
  $("#track-favorite").addEventListener("click", () => {
    if (currentTrack) toggleFavorite(currentTrack.id);
  });
  $("#track-next").addEventListener("click", () => {
    if (!tracks.length || !currentTrack) return;
    const index = tracks.findIndex((item) => String(item.id) === String(currentTrack.id));
    openTrack(tracks[(index + 1) % tracks.length].id);
  });

  document.addEventListener("click", (event) => {
    const deleteAlbumButton = event.target.closest("[data-delete-album]");
    if (deleteAlbumButton) {
      event.preventDefault();
      event.stopPropagation();
      deleteAlbumFromCard(deleteAlbumButton.dataset.deleteAlbum, deleteAlbumButton);
      return;
    }
    const albumButton=event.target.closest("[data-album]");
    if(albumButton){openAlbum(albumButton.dataset.album);return;}
    const favoriteButton = event.target.closest("[data-favorite]");
    if (favoriteButton) { toggleFavorite(favoriteButton.dataset.favorite); return; }
    const trackButton = event.target.closest("[data-track]");
    if (trackButton) { openTrack(trackButton.dataset.track); return; }
  });


  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const albumCard = event.target.closest('[data-album][role="button"]');
    if (albumCard && event.target === albumCard) {
      event.preventDefault();
      openAlbum(albumCard.dataset.album);
      return;
    }
    const card = event.target.closest('[data-track][role="button"]');
    if (!card || event.target !== card) return;
    event.preventDefault();
    openTrack(card.dataset.track);
  });

  $("#criteria").addEventListener("input", updateTotal);

  $("#criteria").addEventListener("input", updateTotal);
  $("#album-criteria").addEventListener("input",updateAlbumTotal);
  $("#album-back-button").addEventListener("click",()=>showPage(returnPage));
  $("#top-types").addEventListener("click",event=>{const button=event.target.closest("[data-top-type]");if(!button)return;topType=button.dataset.topType;$("#top-types").querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));renderRankings();});
  $("#top-types").addEventListener("click",event=>{const button=event.target.closest("[data-top-type]");if(!button)return;topType=button.dataset.topType;$("#top-types").querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));renderRankings();});
  $("#album-review-form").addEventListener("submit",async event=>{
    event.preventDefault();if(!currentAlbum||!unheardCurrentUser||!unheardSupabase){$("#album-form-message").textContent="Войди в аккаунт, чтобы оценить сингл.";return;}
    const values=[...document.querySelectorAll("[data-album-criterion]")].map(input=>Number(input.value));$("#album-submit-rating").disabled=true;$("#album-form-message").textContent="Сохраняем оценку…";
    const {error}=await unheardSupabase.from("album_ratings").upsert({album_id:currentAlbum.id,user_id:unheardCurrentUser.id,rhymes:values[0],structure:values[1],style:values[2],charisma:values[3],atmosphere:values[4]},{onConflict:"album_id,user_id"});
    $("#album-submit-rating").disabled=false;if(error){$("#album-form-message").textContent="Не удалось сохранить: "+error.message;return;}
    $("#album-form-message").textContent="Оценка сингла сохранена.";await loadPublicAlbums();currentAlbum=albums.find(album=>String(album.id)===String(currentAlbum.id))||currentAlbum;
    $("#album-detail-score").textContent=Number(currentAlbum.average_score).toFixed(1);$("#album-detail-rating-count").textContent=currentAlbum.rating_count+" оценок";
  });

  $("#review-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!unheardSupabase || !unheardCurrentUser) {
      $("#form-message").textContent = "Войди в аккаунт, чтобы оценка сохранилась.";
      return;
    }
    if (!currentTrack || !listenUnlocks.has(String(currentTrack.id))) {
      $("#form-message").textContent = "Сначала прослушай не менее 30 секунд трека.";
      return;
    }
    const values = getValues();
    const payload = {
      track_id: currentTrack.id,
      user_id: unheardCurrentUser.id,
      rhymes: values[0], structure: values[1], style: values[2],
      charisma: values[3], atmosphere: values[4]
    };
    const button = $("#submit-rating");
    button.disabled = true;
    $("#form-message").textContent = "Сохраняем оценку…";
    const { error } = await unheardSupabase.from("track_ratings").upsert(payload, { onConflict: "track_id,user_id" });
    button.disabled = false;
    if (error) {
      $("#form-message").textContent = "Не удалось сохранить: " + error.message;
      return;
    }
    $("#form-message").textContent = "Оценка сохранена. Повторная отправка изменит твою оценку, а не создаст вторую.";
    await loadPublicTracks();
    const refreshed = tracks.find((item) => String(item.id) === String(currentTrack.id));
    if (refreshed) {
      currentTrack = refreshed;
      $("#track-score").textContent = Number(refreshed.average_score || 0).toFixed(1);
      $("#track-rating-count").textContent = Number(refreshed.rating_count || 0) + " оценок";
    }
  });


  // Профиль, локальный IQ и динамические роли (прототип)
  const defaultProfile = {
    name: "unheard_user", handle: "", handleChangedAt: null, bio: "Пока здесь ничего не написано.", avatar: "U",
    avatarImage: "", bannerImage: "", followers: 0, following: 0,
    iq: 0, iqAwards: [], violations: 0, approvedExpertReviews: 0,
    publishedTracks: 0, playlistsCreated: 0, isModerator: false
  };
  let profileData = { ...defaultProfile };
  try {
    profileData = { ...defaultProfile, ...JSON.parse(localStorage.getItem("unheard_profile") || "{}") };
  } catch (_) {}

  const iqLevels = [
    { level: 1, min: 0 }, { level: 2, min: 100 }, { level: 3, min: 300 },
    { level: 4, min: 600 }, { level: 5, min: 1000 }, { level: 6, min: 2000 },
    { level: 7, min: 4000 }, { level: 8, min: 7000 }, { level: 9, min: 12000 },
    { level: 10, min: 20000 }
  ];

  let verifiedCloudRoles = [];
  let unheardRealtimeChannel = null;
  let realtimeRefreshTimer = null;
  const CEO_USER_ID = "d40ea622-937b-4dc5-87de-21cb92811bb7";

  function isCEOAccount() {
    return !!unheardCurrentUser && unheardCurrentUser.id === CEO_USER_ID && verifiedCloudRoles.includes("ceo");
  }

  function getProfileRoles() {
    const labels = {
      listener: "Слушатель", ceo: "CEO", reviewer: "Рецензент",
      critic: "Критик", artist: "Артист", curator: "Куратор", moderator: "Модератор"
    };
    const granted = new Set(verifiedCloudRoles);
    const roles = [{ key: "listener", label: labels.listener }];
    for (const key of ["ceo", "reviewer", "critic", "artist", "curator", "moderator"]) {
      if (!granted.has(key)) continue;
      if (key === "ceo" && (!unheardCurrentUser || unheardCurrentUser.id !== CEO_USER_ID)) continue;
      roles.push({ key, label: labels[key] });
    }
    // До выдачи серверных ролей сохраняем прежнее отображение заработанных достижений.
    const addEarned = (key, earned) => {
      if (!granted.has(key) && earned && !roles.some(role => role.key === key)) roles.push({ key, label: labels[key] });
    };
    const ownReviews = reviews.filter(review => review.mine);
    addEarned("reviewer", ownReviews.length >= 3 && Number(profileData.violations || 0) === 0);
    addEarned("critic", Number(profileData.approvedExpertReviews || 0) > 0);
    addEarned("artist", Number(profileData.publishedTracks || 0) > 0);
    addEarned("curator", Number(profileData.playlistsCreated || 0) > 0);
    addEarned("moderator", profileData.isModerator === true);
    return roles;
  }

  function getIqLevel(iq) {
    let current = iqLevels[0];
    for (const item of iqLevels) if (iq >= item.min) current = item;
    const next = iqLevels.find((item) => item.min > iq);
    return { current, next };
  }

  function persistProfile() {
    try { localStorage.setItem("unheard_profile", JSON.stringify(profileData)); return true; }
    catch (_) { return false; }
  }

  function awardIqOnce(key, points) {
    if (!Array.isArray(profileData.iqAwards)) profileData.iqAwards = [];
    if (profileData.iqAwards.includes(key)) return false;
    profileData.iqAwards.push(key);
    profileData.iq = Math.max(0, Number(profileData.iq || 0) + points);
    return true;
  }

  const iqRewards = {
    profile_created: 10,
    first_collection: 10,
    helpful_comment: 1,
    approved_expert_review: 15,
    community_useful_review: 5,
    quality_collection: 10,
    moderation_help: 5
  };

  // Начисление только за конкретное подтверждённое действие; повторный event key не оплатится дважды.
  function awardIqAction(action, reference = "") {
    const points = iqRewards[action];
    if (!points) return false;
    const onceKey = action === "profile_created" || action === "first_collection"
      ? action
      : action + ":" + String(reference || "");
    if (onceKey.endsWith(":")) return false;
    const awarded = awardIqOnce(onceKey, points);
    if (awarded) persistProfile();
    return awarded;
  }

  // Списывать IQ разрешено только после подтверждения нарушения модерацией.
  function applyConfirmedViolationPenalty(points) {
    const penalty = Math.max(0, Math.floor(Number(points) || 0));
    if (!penalty) return false;
    profileData.violations = Number(profileData.violations || 0) + 1;
    profileData.iq = Math.max(0, Number(profileData.iq || 0) - penalty);
    persistProfile();
    renderProfile();
    return true;
  }

  function portfolioAlbumCard(album) {
    const backTracks = (album.tracks || []).slice(1, 3);
    const backCards = backTracks.map((track, index) =>
      '<div class="portfolio-album-back portfolio-album-back-' + (index + 1) + '">' +
      (track.cover_url ? '<img src="' + escapeHtml(track.cover_url) + '" alt="">' : '<span>UH</span>') +
      '</div>'
    ).join("");
    return `
      <article class="portfolio-card portfolio-album-card" data-album="${escapeHtml(album.id)}" role="button" tabindex="0" aria-label="Открыть релиз ${escapeHtml(album.title)}">
        <div class="portfolio-album-stack">
          ${backCards}
          <div class="portfolio-album-front">${album.cover_url ? '<img src="' + escapeHtml(album.cover_url) + '" alt="">' : '<span>UNHEARD</span>'}</div>
        </div>
        ${isCEOAccount() ? '<button class="portfolio-delete-album" type="button" data-delete-album="' + escapeHtml(album.id) + '" aria-label="Удалить релиз" title="Удалить релиз">✕</button>' : ''}
        <div class="portfolio-card-overlay">
          <div class="portfolio-card-title">${escapeHtml(album.title)}</div>
          <div class="portfolio-card-artist">${escapeHtml(album.artist_name || "UNHEARD artist")}</div>
          <div class="portfolio-card-rating"><strong>${Number(album.rating_count) ? Number(album.average_score || 0).toFixed(1) : "—"}</strong><span>${"СИНГЛ"} · 1 ТРЕК</span></div>
        </div>
      </article>`;
  }

  async function deleteAlbumFromCard(id, button) {
    if (!isCEOAccount() || !unheardSupabase) { toast("Удаление доступно только CEO."); return; }
    const target = albums.find(item => String(item.id) === String(id));
    if (!target) { toast("Релиз не найден."); return; }
    if (!window.confirm("Удалить релиз «" + target.title + "» вместе со всеми его треками? Это действие нельзя отменить.")) return;
    if (button) { button.disabled = true; button.textContent = "…"; }
    try {
      const paths = [...new Set((target.tracks || []).flatMap(track => [track.audio_path, track.cover_path]).filter(Boolean))];
      const { error } = await unheardSupabase.rpc("delete_album_as_ceo", { p_album_id: target.id });
      if (error) throw error;
      let storageWarning = "";
      if (paths.length) {
        const { error: storageError } = await unheardSupabase.storage.from("track-files").remove(paths);
        if (storageError) storageWarning = " Файлы в хранилище не удалены: " + storageError.message;
      }
      albums = albums.filter(item => String(item.id) !== String(target.id));
      const removedTrackIds = new Set((target.tracks || []).map(track => String(track.id)));
      tracks = tracks.filter(track => !removedTrackIds.has(String(track.id)));
      await Promise.all([loadPublicTracks(), loadPublicAlbums()]);
      toast("Релиз и его треки удалены." + storageWarning);
    } catch (error) {
      toast("Не удалось удалить релиз: " + error.message);
      if (button) { button.disabled = false; button.textContent = "✕"; }
    }
  }

  function renderPortfolio() {
    const artistId = unheardCurrentUser?.id;
    const artistAlbums = artistId ? albums.filter(album => String(album.artist_id) === String(artistId)) : [];
    const albumTrackIds = new Set(artistAlbums.flatMap(album => (album.tracks || []).map(track => String(track.id))));
    const soloTracks = artistId ? tracks.filter(track => String(track.artist_id) === String(artistId) && !albumTrackIds.has(String(track.id))) : [];
    const entries = [
      ...artistAlbums.map(album => ({ type: "album", date: album.created_at, html: portfolioAlbumCard(album) })),
      ...soloTracks.map(track => ({ type: "track", date: track.created_at, html: `
        <article class="portfolio-card" data-track="${escapeHtml(track.id)}" role="button" tabindex="0" aria-label="Открыть трек ${escapeHtml(track.title)}">
          ${cover(track, "portfolio-art")}
          <div class="portfolio-card-overlay">
            <div class="portfolio-card-title">${escapeHtml(track.title)}</div>
            <div class="portfolio-card-artist">${escapeHtml(track.artist)}</div>
            <div class="portfolio-card-rating"><strong>${Number(track.rating_count) ? Number(track.average_score || 0).toFixed(1) : "—"}</strong><span>${Number(track.rating_count || 0) ? Number(track.rating_count) + " оценок" : "Пока без оценок"}</span></div>
          </div>
        </article>` }))
    ].sort((a,b) => new Date(b.date || 0) - new Date(a.date || 0));
    $("#portfolio-count").textContent = entries.length + " работ";
    $("#profile-portfolio").innerHTML = entries.length ? entries.map(entry => entry.html).join("") : `<p class="small-note">У этого пользователя пока нет опубликованных треков.</p>`;
  }

  function renderProfile() {
    $("#profile-name-view").textContent = profileData.name;
    $("#profile-handle-view").textContent = "@" + (profileData.handle || "назначается");
    $("#profile-bio-view").textContent = profileData.bio || "Пока здесь ничего не написано.";
    $("#profile-avatar-view").innerHTML = profileData.avatarImage
      ? `<img src="${profileData.avatarImage}" alt="Аватар профиля">`
      : escapeHtml(profileData.avatar || "U");
    setProfileBannerMedia($("#profile-banner"), profileData.bannerImage);
    $("#profile-name-input").value = profileData.name;
    $("#profile-handle-input").value = profileData.handle || "";
    $("#profile-bio-input").value = profileData.bio;
    const handleNextChange = profileData.handleChangedAt ? new Date(profileData.handleChangedAt).getTime() + 7 * 86400000 : 0;
    const handleWait = handleNextChange - Date.now();
    $("#change-profile-handle").disabled = handleWait > 0;
    $("#profile-handle-help").textContent = handleWait > 0
      ? "Следующая смена ID доступна " + new Date(handleNextChange).toLocaleString("ru-RU") + "."
      : "3–20 символов: латиница, цифры и _. Менять можно раз в 7 дней.";
    $("#profile-avatar-input").value = profileData.avatar || "U";
    $("#profile-followers").textContent = Number(profileData.followers || 0).toLocaleString("ru-RU");
    $("#profile-following").textContent = Number(profileData.following || 0).toLocaleString("ru-RU");

    const roles = getProfileRoles();
    $("#profile-roles").innerHTML = roles.map((role, index) =>
      `<span class="profile-role ${index === 0 ? "primary-role" : ""} ${role.key === "ceo" ? "ceo-role" : ""}">${escapeHtml(role.label)}</span>`
    ).join("");

    const iq = Math.max(0, Number(profileData.iq || 0));
    const { current, next } = getIqLevel(iq);
    $("#profile-iq").textContent = iq.toLocaleString("ru-RU") + " IQ";
    $("#profile-level").textContent = "Уровень " + current.level;
    const progress = next ? Math.max(0, Math.min(100, (iq - current.min) / (next.min - current.min) * 100)) : 100;
    $("#profile-iq-fill").style.width = progress + "%";
    $("#profile-iq-progress").textContent = Math.floor(progress) + "%";
    $("#profile-iq-next").textContent = next
      ? "До уровня " + next.level + ": " + (next.min - iq).toLocaleString("ru-RU") + " IQ"
      : "Максимальный уровень";

    const mine = reviews.filter((review) => review.mine);
    $("#profile-reviews").innerHTML = mine.length
      ? mine.map((review) => {
          const track = tracks.find((item) => item.id === review.trackId);
          return `<div class="profile-row"><span>${escapeHtml(review.title)}</span><span>${escapeHtml(track ? track.title : "Трек")}</span></div>`;
        }).join("")
      : `<p class="small-note">Ты пока не написал ни одной рецензии.</p>`;
    renderPortfolio();
  }

  async function prepareProfileImage(file, target) {
    const bitmap = await createImageBitmap(file);
    const isAvatar = target === "avatarImage";
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (isAvatar) {
      const side = Math.min(bitmap.width, bitmap.height);
      const outputSide = Math.min(900, side);
      canvas.width = outputSide; canvas.height = outputSide;
      const sx = (bitmap.width - side) / 2, sy = (bitmap.height - side) / 2;
      ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, outputSide, outputSide);
    } else {
      // Profile banners use a fixed 4:1 crop to match the visible profile header.
      const ratio = 4;
      const cropWidth = Math.min(bitmap.width, bitmap.height * ratio);
      const cropHeight = cropWidth / ratio;
      const sx = (bitmap.width - cropWidth) / 2;
      const sy = (bitmap.height - cropHeight) / 2;
      const scale = Math.min(1800 / cropWidth, 450 / cropHeight, 1);
      canvas.width = Math.max(1, Math.round(cropWidth * scale));
      canvas.height = Math.max(1, Math.round(cropHeight * scale));
      ctx.drawImage(bitmap, sx, sy, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    }
    bitmap.close?.();
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Не удалось обработать изображение.")), "image/webp", 0.84));
  }

  let pendingProfileImageBlob = null;
  let pendingProfileImageTarget = null;
  let pendingProfilePreviewUrl = null;

  function isProfileVideoUrl(url){return /\.(mp4|mov|webm)(?:[?#]|$)/i.test(String(url||""));}
  function setProfileBannerMedia(container,url){
    if(!container)return;
    const old=container.querySelector(".profile-banner-video");
    if(isProfileVideoUrl(url)){
      container.style.backgroundImage="";
      const video=old||document.createElement("video");
      video.className="profile-banner-video";video.autoplay=true;video.loop=true;video.muted=true;video.playsInline=true;video.setAttribute("playsinline","");
      if(video.src!==url)video.src=url;
      if(!old)container.insertBefore(video,container.firstChild);
      video.play().catch(()=>{});
    }else{
      old?.remove();
      container.style.backgroundImage=url?'linear-gradient(180deg,transparent,#09090b66),url("'+url+'")':"";
    }
  }
  async function uploadProfileBannerVideo(file){
    if(file.size>30*1024*1024)throw new Error("Видео должно быть не больше 30 МБ.");
    const ext=file.type==="video/quicktime"?"mov":file.type==="video/webm"?"webm":"mp4";
    const objectPath=unheardCurrentUser.id+"/banner."+ext;
    const {error:uploadError}=await unheardSupabase.storage.from("profile-media").upload(objectPath,file,{upsert:true,contentType:file.type||"video/mp4",cacheControl:"31536000"});
    if(uploadError)throw uploadError;
    const {data}=unheardSupabase.storage.from("profile-media").getPublicUrl(objectPath);
    const url=data?.publicUrl?data.publicUrl+"?v="+Date.now():"";
    if(!url)throw new Error("Не удалось получить ссылку на видео.");
    const {error}=await unheardSupabase.from("profiles").update({banner_url:url}).eq("id",unheardCurrentUser.id);
    if(error)throw error;
    profileData.bannerImage=url;persistProfile();renderProfile();
  }
  async function readProfileImage(file, target) {
    if (!file) return;
    if (!unheardSupabase || !unheardCurrentUser) { $("#profile-message").textContent = "Войди в аккаунт, чтобы загрузить изображение."; return; }
    if(target==="bannerImage" && file.type.startsWith("video/")){
      const input=$("#profile-banner-input");input.disabled=true;$("#profile-message").textContent="Загружаем Live Photo / видеообои…";
      try{await uploadProfileBannerVideo(file);$("#profile-message").textContent="Живые обои сохранены в профиле.";}
      catch(error){$("#profile-message").textContent="Не удалось загрузить видеообои: "+error.message;}
      finally{input.disabled=false;input.value="";}
      return;
    }
    if (!file.type.startsWith("image/")) { $("#profile-message").textContent = "Выбери изображение или видео для обложки профиля."; return; }
    if (file.size > 8 * 1024 * 1024) { $("#profile-message").textContent = "Исходное изображение должно быть не больше 8 МБ."; return; }
    const input = target === "avatarImage" ? $("#profile-avatar-file") : $("#profile-banner-input");
    input.disabled = true;
    $("#profile-message").textContent = "Подготавливаем предпросмотр…";
    try {
      pendingProfileImageBlob = await prepareProfileImage(file, target);
      pendingProfileImageTarget = target;
      if (pendingProfilePreviewUrl) URL.revokeObjectURL(pendingProfilePreviewUrl);
      pendingProfilePreviewUrl = URL.createObjectURL(pendingProfileImageBlob);
      $("#profile-image-preview-img").src = pendingProfilePreviewUrl;
      $("#profile-image-editor-title").textContent = target === "avatarImage" ? "Предпросмотр аватара" : "Предпросмотр шапки";
      $("#profile-image-preview-frame").style.height = target === "avatarImage" ? "220px" : "150px";
      $("#profile-image-preview-frame").style.maxWidth = target === "avatarImage" ? "220px" : "100%";
      $("#profile-image-preview-frame").style.aspectRatio = target === "avatarImage" ? "1 / 1" : "4 / 1";
      $("#profile-image-editor").hidden = false;
      openProfileSettings();
      $("#profile-message").textContent = "Проверь изображение перед сохранением.";
    } catch (error) {
      $("#profile-message").textContent = "Не удалось обработать изображение: " + error.message;
    } finally {
      input.disabled = false;
      input.value = "";
    }
  }

  async function uploadPendingProfileImage() {
    if (!pendingProfileImageBlob || !pendingProfileImageTarget || !unheardCurrentUser) return;
    const target = pendingProfileImageTarget;
    const button = $("#profile-image-confirm");
    button.disabled = true;
    $("#profile-message").textContent = "Загружаем изображение…";
    try {
      const objectPath = unheardCurrentUser.id + "/" + (target === "avatarImage" ? "avatar" : "banner") + ".webp";
      const { error: uploadError } = await unheardSupabase.storage.from("profile-media").upload(objectPath, pendingProfileImageBlob, {
        upsert: true, contentType: "image/webp", cacheControl: "31536000"
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = unheardSupabase.storage.from("profile-media").getPublicUrl(objectPath);
      const publicUrl = publicData?.publicUrl ? publicData.publicUrl + "?v=" + Date.now() : "";
      if (!publicUrl) throw new Error("Не удалось получить ссылку на изображение.");
      const column = target === "avatarImage" ? "avatar_url" : "banner_url";
      const { error: profileError } = await unheardSupabase.from("profiles").update({ [column]: publicUrl }).eq("id", unheardCurrentUser.id);
      if (profileError) throw profileError;
      profileData[target] = publicUrl;
      persistProfile();
      renderProfile();
      $("#profile-image-editor").hidden = true;
      closeProfileSettings();
      $("#profile-message").textContent = "Изображение загружено и сохранено в профиле.";
      pendingProfileImageBlob = null;
      pendingProfileImageTarget = null;
      if (pendingProfilePreviewUrl) URL.revokeObjectURL(pendingProfilePreviewUrl);
      pendingProfilePreviewUrl = null;
    } catch (error) {
      $("#profile-message").textContent = "Не удалось загрузить изображение: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  $("#profile-image-confirm").addEventListener("click", uploadPendingProfileImage);
  $("#profile-image-cancel").addEventListener("click", () => {
    pendingProfileImageBlob = null;
    pendingProfileImageTarget = null;
    if (pendingProfilePreviewUrl) URL.revokeObjectURL(pendingProfilePreviewUrl);
    pendingProfilePreviewUrl = null;
    $("#profile-image-editor").hidden = true;
    closeProfileSettings();
    $("#profile-message").textContent = "Загрузка изображения отменена.";
  });

  $("#profile-avatar-file").addEventListener("change", (event) => readProfileImage(event.target.files[0], "avatarImage"));
  $("#profile-banner-input").addEventListener("change", (event) => readProfileImage(event.target.files[0], "bannerImage"));

  $("#change-profile-handle").addEventListener("click", async () => {
    if (!unheardSupabase || !unheardCurrentUser) return;
    const button = $("#change-profile-handle");
    const nextHandle = $("#profile-handle-input").value.trim().replace(/^@/, "").toLowerCase();
    if (nextHandle === String(profileData.handle || "").toLowerCase()) {
      $("#profile-handle-help").textContent = "Этот ID уже установлен.";
      return;
    }
    button.disabled = true;
    $("#profile-handle-help").textContent = "Проверяем ID…";
    const { data, error } = await unheardSupabase.rpc("set_profile_handle", { p_handle: nextHandle });
    if (error) {
      $("#profile-handle-help").textContent = error.message;
      button.disabled = false;
      return;
    }
    profileData.handle = data || nextHandle;
    profileData.handleChangedAt = new Date().toISOString();
    persistProfile();
    renderProfile();
    $("#profile-message").textContent = "Уникальный ID обновлён.";
  });

  $("#profile-search-button").addEventListener("click", async () => {
    const handle = $("#profile-search-handle").value.trim().replace(/^@/, "").toLowerCase();
    const result = $("#profile-search-result");
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) { result.textContent = "Введи ID: 3–20 символов, латиница, цифры и _."; return; }
    result.textContent = "Ищем пользователя…";
    const { data, error } = await unheardSupabase.from("profiles")
      .select("id,username,handle,bio,avatar_url,banner_url")
      .eq("handle", handle).maybeSingle();
    if (error) { result.textContent = "Ошибка поиска: " + error.message; return; }
    if (!data) { result.textContent = "Пользователь @" + handle + " не найден."; return; }
    const avatar = data.avatar_url && /^https?:\/\//i.test(data.avatar_url)
      ? '<img src="' + escapeHtml(data.avatar_url) + '" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:50%">'
      : '<span class="profile-avatar-large" style="width:42px;height:42px;font-size:16px">U</span>';
    result.innerHTML = '<button type="button" id="open-found-profile" class="workspace-action" style="width:100%;display:flex;align-items:center;gap:12px;text-align:left;margin-top:10px">' + avatar +
      '<span><strong>' + escapeHtml(data.username) + '</strong><small class="profile-handle">@' + escapeHtml(data.handle) + '</small><small class="muted">' + escapeHtml(data.bio || "") + '</small></span><span style="margin-left:auto">Открыть →</span></button>';
    $("#open-found-profile").addEventListener("click", () => openPublicProfile(data));
  });

  async function openPublicProfile(profile) {
    workspaceModalTitle.textContent = profile.username || "Профиль";
    Object.values(workspacePanels).forEach(node => { node.hidden = true; });
    const publicBanner = profile.banner_url && isProfileVideoUrl(profile.banner_url) ? '<video class="profile-banner-video" autoplay muted loop playsinline src="' + escapeHtml(profile.banner_url) + '"></video>' : '';
    const publicBannerStyle = profile.banner_url && !isProfileVideoUrl(profile.banner_url) ? 'background-image:url(&quot;' + escapeHtml(profile.banner_url) + '&quot;)' : '';
    workspaceModalContent.innerHTML = '<div class="profile-shell"><div class="profile-banner" style="' + publicBannerStyle + '">' + publicBanner + '</div><div class="profile-identity"><div class="profile-identity-row"><div class="profile-avatar-wrap"><div class="profile-avatar-large">' +
      (profile.avatar_url ? '<img src="' + escapeHtml(profile.avatar_url) + '" alt="">' : 'U') +
      '</div></div><div class="profile-name-block"><h2>' + escapeHtml(profile.username || "Artist") +
      '</h2><div class="profile-handle">@' + escapeHtml(profile.handle || "") +
      '</div></div></div><p class="profile-bio">' + escapeHtml(profile.bio || "Пока здесь ничего не написано.") +
      '</p></div><div class="profile-follow-action"><button type="button" id="profile-follow-button" class="primary">Подписаться</button></div></div><div class="portfolio-head" style="margin-top:18px"><h2>Портфолио</h2></div><div id="public-profile-tracks" class="portfolio-grid"><p class="small-note">Загружаем треки…</p></div>';
    const followButton = $("#profile-follow-button");
    const ownProfile = !!unheardCurrentUser && unheardCurrentUser.id === profile.id;
    followButton.hidden = ownProfile;
    followButton.disabled = !unheardCurrentUser || ownProfile;
    followButton.textContent = unheardCurrentUser ? "Подписаться" : "Войди, чтобы подписаться";
    if (unheardCurrentUser && !ownProfile) {
      const check = await unheardSupabase.from("follows").select("follower_id").eq("follower_id", unheardCurrentUser.id).eq("followed_id", profile.id).maybeSingle();
      if (check.error) toast("Не удалось проверить подписку: " + check.error.message);
      else followButton.textContent = check.data ? "Вы подписаны ✓" : "Подписаться";
      followButton.disabled = !!check.error;
    }
    followButton.addEventListener("click", async () => {
      if (!unheardCurrentUser) { toast("Войди в аккаунт, чтобы подписываться."); return; }
      followButton.disabled = true;
      const following = followButton.textContent.startsWith("Вы подписаны");
      const result = following ? await unheardSupabase.from("follows").delete().eq("follower_id",unheardCurrentUser.id).eq("followed_id",profile.id) : await unheardSupabase.from("follows").insert({follower_id:unheardCurrentUser.id,followed_id:profile.id});
      if (result.error) { toast("Не удалось обновить подписку: " + result.error.message); followButton.disabled = false; return; }
      followButton.textContent = following ? "Подписаться" : "Вы подписаны ✓";
      followButton.disabled = false;
    });
    workspaceModal.hidden = false;
    document.body.style.overflow = "hidden";
    try {
      const { data, error } = await unheardSupabase.from("tracks")
        .select("id,artist_id,title,artist_name,feat,genre,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
        .eq("artist_id", profile.id).eq("status", "approved").not("audio_path", "is", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const publicTracks = await signedTrackRows(data || [], { includeAudio: false });
      const {data:albumRows,error:albumError}=await unheardSupabase.from("albums")
        .select("id,artist_id,title,artist_name,description,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))")
        .eq("artist_id",profile.id).eq("status","approved").order("created_at",{ascending:false});
      if(albumError) throw albumError;
      const rawAlbums=(albumRows||[]).map(album=>({...album,tracks:(album.album_tracks||[]).sort((a,b)=>a.position-b.position).map(row=>row.tracks).filter(Boolean)}));
      const signedAlbumTracks=await signedTrackRows(rawAlbums.flatMap(album=>album.tracks),{includeAudio:false});
      const signedById=new Map(signedAlbumTracks.map(track=>[String(track.id),track]));
      const publicAlbums=rawAlbums.map(album=>({...album,tracks:album.tracks.map(track=>signedById.get(String(track.id))||track),cover_url:signedById.get(String(album.tracks[0]?.id))?.cover_url||null}));
      const albumTrackIds=new Set(publicAlbums.flatMap(album=>album.tracks.map(track=>String(track.id))));
      const soloTracks=publicTracks.filter(track=>!albumTrackIds.has(String(track.id)));
      const portfolioEntries=[
        ...publicAlbums.map(album=>({date:album.created_at,html:portfolioAlbumCard(album)})),
        ...soloTracks.map(track=>({date:track.created_at,html:
          '<article class="portfolio-card" data-track="' + escapeHtml(track.id) + '" role="button" tabindex="0" aria-label="Открыть трек ' + escapeHtml(track.title) + '">' + cover(track, "portfolio-art") +
          '<div class="portfolio-card-overlay"><div class="portfolio-card-title">' + escapeHtml(track.title) +
          '</div><div class="portfolio-card-artist">' + escapeHtml(track.artist || profile.username) +
          '</div><div class="portfolio-card-rating"><strong>' +
          (Number(track.rating_count) ? Number(track.average_score || 0).toFixed(1) : "—") +
          '</strong><span>' + Number(track.rating_count || 0) + ' оценок</span></div></div></article>'}))
      ].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
      const target = $("#public-profile-tracks");
      if (target) target.innerHTML = portfolioEntries.length ? portfolioEntries.map(entry=>entry.html).join("") : '<p class="small-note">У этого пользователя пока нет опубликованных треков.</p>';
    } catch (error) {
      const target = $("#public-profile-tracks");
      if (target) target.textContent = "Не удалось загрузить портфолио: " + error.message;
    }
  }

  $("#save-profile").addEventListener("click", () => {
    profileData.name = $("#profile-name-input").value.trim() || "unheard_user";
    profileData.bio = $("#profile-bio-input").value.trim();
    profileData.avatar = $("#profile-avatar-input").value.trim().slice(0, 2) || "U";
    if (persistProfile()) {
      $("#profile-message").textContent = "Профиль сохранён.";
      renderProfile();
    } else {
      $("#profile-message").textContent = "Не удалось сохранить профиль в браузере.";
    }
  });

  $("#reset-profile").addEventListener("click", () => {
    profileData = { ...defaultProfile };
    localStorage.removeItem("unheard_profile");
    $("#profile-message").textContent = "Локальный профиль сброшен.";
    renderProfile();
  });

  // UNHEARD Studio: применяем настройки к CSS-переменным
  const originalShowPage = showPage;
  // Профиль обновляется при каждом открытии раздела
  document.querySelectorAll('nav button[data-page="profile"]').forEach((button) => {
    button.addEventListener("click", renderProfile);
  });

  document.getElementById("save-profile").addEventListener("click", () => {
    setTimeout(saveCloudProfile, 0);
  });

  // Облачный аккаунт UNHEARD: Supabase Auth + синхронизация безопасных полей профиля.
  let unheardSupabase = null;
  let unheardCurrentUser = null;
  let moderationPollTimer = null;
  let moderationLatestSeen = null;
  let uploadAudioPreviewUrl = null;
  let uploadCoverPreviewUrl = null;
  const AUDIO_MAX_BYTES = 20 * 1024 * 1024;
  const COVER_MAX_BYTES = 5 * 1024 * 1024;
  const AUDIO_EXTENSIONS = new Set(["mp3","flac","wav","m4a","aac","ogg","opus"]);
  const AUDIO_MIME = {mp3:"audio/mpeg",flac:"audio/flac",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",opus:"audio/opus"};
  const fileExtension = (file) => String(file?.name || "").split(".").pop().toLowerCase();

  const workspaceModal = $("#workspace-modal");
  const profileSettingsModal = $("#profile-settings-modal");
  const profileSettingsContent = $("#profile-settings-content");
  const profileSettingsPanel = $("#save-profile").closest(".panel");
  const profileImageEditor = $("#profile-image-editor");
  profileSettingsContent.appendChild(profileSettingsPanel);
  profileSettingsContent.appendChild(profileImageEditor);
  function openProfileSettings() {
    profileSettingsModal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeProfileSettings() {
    profileSettingsModal.hidden = true;
    document.body.style.overflow = "";
  }
  $("#open-profile-settings").addEventListener("click", openProfileSettings);

  // Profile credits export: 3 visual variants, Story/Post, Light/Dark and high-resolution PNG.
  const creditsModal=$("#credits-modal"), creditsCanvas=$("#credits-canvas"), creditsCtx=creditsCanvas.getContext("2d");
  let creditsFormat="story",creditsTheme="dark",creditsDesign=0;
  const creditsProfileUrl=()=>window.location.href.split("#")[0]+"#profile";
  if(window.location.hash==="#profile") showPage("profile");
  const creditsText=(value)=>String(value??"").trim();
  function creditsRoundedRect(ctx,x,y,w,h,r){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
  }
  function creditsDrawText(ctx,text,x,y,maxWidth,font,color,align="left"){
    ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="alphabetic";
    const value=creditsText(text)||"UNHEARD";
    let out=value;
    while(ctx.measureText(out).width>maxWidth&&out.length>3)out=out.slice(0,-2)+"…";
    ctx.fillText(out,x,y);
  }
  function renderCreditsCanvas(){
    const story=creditsFormat==="story",w=1080,h=story?1920:1350;
    creditsCanvas.width=w;creditsCanvas.height=h;
    const c=creditsCtx,light=creditsTheme==="light";
    const bg=light?"#f0f0f2":"#09090c",fg=light?"#141418":"#f5f5f7",muted=light?"#686872":"#a1a1aa";
    const accent=["#b7a0ff","#ee7589","#bfc0c8"][creditsDesign];
    const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,light?"#ffffff":"#202027");grad.addColorStop(.52,bg);grad.addColorStop(1,light?"#d9d9df":"#101014");
    c.fillStyle=grad;c.fillRect(0,0,w,h);
    const glow=c.createRadialGradient(w*.78,h*.24,20,w*.78,h*.24,w*.72);glow.addColorStop(0,accent+(light?"28":"35"));glow.addColorStop(1,accent+"00");c.fillStyle=glow;c.fillRect(0,0,w,h);
    const pad=story?88:76;
    creditsDrawText(c,"UNHEARD",pad,story?126:105,600,"800 38px Arial",fg);
    creditsDrawText(c,"ARTIST PROFILE",w-pad,story?126:105,420,"600 21px Arial",muted,"right");
    const avatarSize=story?330:250,avatarX=pad,avatarY=story?270:205;
    c.save();creditsRoundedRect(c,avatarX,avatarY,avatarSize,avatarSize,story?52:42);c.clip();
    c.fillStyle=light?"#d7d7dd":"#24242a";c.fillRect(avatarX,avatarY,avatarSize,avatarSize);
    if(profileData.avatarImage){
      const avatar=new Image();avatar.crossOrigin="anonymous";
      avatar.onload=()=>{try{c.save();creditsRoundedRect(c,avatarX,avatarY,avatarSize,avatarSize,story?52:42);c.clip();c.drawImage(avatar,avatarX,avatarY,avatarSize,avatarSize);c.restore();}catch(_){}};
      avatar.src=profileData.avatarImage;
    }else creditsDrawText(c,creditsText(profileData.avatar||"U").slice(0,2).toUpperCase(),avatarX+avatarSize/2,avatarY+avatarSize*.63,avatarSize-30,"800 130px Arial",fg,"center");
    c.restore();
    const nameY=avatarY+avatarSize+(story?100:75);
    creditsDrawText(c,profileData.name||"UNHEARD ARTIST",pad,nameY,w-pad*2,"800 "+(story?94:78)+"px Arial",fg);
    creditsDrawText(c,"@"+(profileData.handle||"artist"),pad,nameY+(story?58:48),w-pad*2,"400 34px Arial",muted);
    if(creditsDesign===1){
      creditsDrawText(c,"MADE TO BE HEARD",pad,nameY+(story?150:120),w-pad*2,"700 24px Arial",accent);
    }else if(creditsDesign===2){
      creditsDrawText(c,"INDEPENDENT SOUND. DISTINCT IDENTITY.",pad,nameY+(story?150:120),w-pad*2,"600 22px Arial",accent);
    }
    const statsY=story?1160:900,boxH=story?360:260,gap=20,boxW=(w-pad*2-gap*2)/3;
    const stats=[
      [String(tracks.filter(t=>String(t.artist_id)===String(unheardCurrentUser?.id)).length),"TRACKS"],
      [String(albums.filter(a=>String(a.artist_id)===String(unheardCurrentUser?.id)).length),"ALBUMS"],
      [String(profileData.followers||0),"FOLLOWERS"]
    ];
    stats.forEach((item,i)=>{
      const x=pad+i*(boxW+gap);c.fillStyle=light?"#ffffffb8":"#ffffff0c";c.strokeStyle=light?"#00000018":"#ffffff20";c.lineWidth=2;
      creditsRoundedRect(c,x,statsY,boxW,boxH,28);c.fill();c.stroke();
      creditsDrawText(c,item[0],x+boxW/2,statsY+(story?155:118),boxW-25,"800 "+(story?72:62)+"px Arial",accent,"center");
      creditsDrawText(c,item[1],x+boxW/2,statsY+(story?225:176),boxW-20,"700 22px Arial",muted,"center");
    });
    const footerY=story?h-140:h-95;
    c.strokeStyle=light?"#00000020":"#ffffff24";c.beginPath();c.moveTo(pad,footerY-42);c.lineTo(w-pad,footerY-42);c.stroke();
    creditsDrawText(c,"UNHEARD · MUSIC COMMUNITY",pad,footerY,w-pad*2,"700 23px Arial",muted);
    creditsDrawText(c,"unheard",w-pad,footerY,w-pad*2,"800 28px Arial",fg,"right");
  }
  function updateCreditsUI(){
    creditsModal.querySelectorAll("[data-format]").forEach(b=>b.classList.toggle("active",b.dataset.format===creditsFormat));
    creditsModal.querySelectorAll("[data-theme]").forEach(b=>b.classList.toggle("active",b.dataset.theme===creditsTheme));
    creditsModal.querySelectorAll(".credits-dots span").forEach((b,i)=>b.classList.toggle("active",i===creditsDesign));
    $("#credits-slide-label").textContent="Profile "+(creditsDesign+1)+" / 3";
    renderCreditsCanvas();
  }
  function openCreditsModal(){creditsModal.hidden=false;document.body.style.overflow="hidden";updateCreditsUI();}
  function closeCreditsModal(){creditsModal.hidden=true;document.body.style.overflow="";}
  $("#profile-share-button").addEventListener("click",openCreditsModal);
  $("#credits-close").addEventListener("click",closeCreditsModal);
  creditsModal.addEventListener("click",e=>{if(e.target===creditsModal)closeCreditsModal();});
  $("#credits-format").addEventListener("click",e=>{const b=e.target.closest("[data-format]");if(!b)return;creditsFormat=b.dataset.format;updateCreditsUI();});
  $("#credits-theme").addEventListener("click",e=>{const b=e.target.closest("[data-theme]");if(!b)return;creditsTheme=b.dataset.theme;updateCreditsUI();});
  function changeCreditsDesign(delta){creditsDesign=(creditsDesign+delta+3)%3;updateCreditsUI();}
  $("#credits-prev").addEventListener("click",()=>changeCreditsDesign(-1));
  $("#credits-next").addEventListener("click",()=>changeCreditsDesign(1));
  let creditsTouchX=null;
  $("#credits-canvas").addEventListener("touchstart",e=>{creditsTouchX=e.touches[0]?.clientX??null;},{passive:true});
  $("#credits-canvas").addEventListener("touchend",e=>{if(creditsTouchX===null)return;const dx=e.changedTouches[0].clientX-creditsTouchX;if(Math.abs(dx)>35)changeCreditsDesign(dx<0?1:-1);creditsTouchX=null;},{passive:true});
  function creditsBlob(){return new Promise(resolve=>creditsCanvas.toBlob(resolve,"image/png",1));}
  $("#credits-save").addEventListener("click",async()=>{
    renderCreditsCanvas();const blob=await creditsBlob();if(!blob){showToast("Не удалось создать изображение.");return;}
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="unheard-profile.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  $("#credits-copy").addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(creditsProfileUrl());showToast("Ссылка на профиль скопирована.");}
    catch(_){showToast("Не удалось скопировать ссылку. Скопируй её из адресной строки.");}
  });
  $("#credits-share").addEventListener("click",async()=>{
    renderCreditsCanvas();const blob=await creditsBlob();if(!blob){showToast("Не удалось создать изображение.");return;}
    const file=new File([blob],"unheard-profile.png",{type:"image/png"});
    try{
      if(navigator.canShare?.({files:[file]})&&navigator.share)await navigator.share({files:[file],title:"UNHEARD · "+(profileData.name||"Profile"),text:"Мой профиль на UNHEARD"});
      else if(navigator.share)await navigator.share({title:"UNHEARD · "+(profileData.name||"Profile"),text:"Мой профиль на UNHEARD",url:creditsProfileUrl()});
      else{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="unheard-profile.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);showToast("Изображение сохранено. Его можно добавить в Instagram.");}
    }catch(error){if(error?.name!=="AbortError")showToast("Не удалось открыть меню отправки.");}
  });
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!creditsModal.hidden)closeCreditsModal();});


  $("#profile-settings-close").addEventListener("click", closeProfileSettings);
  profileSettingsModal.addEventListener("click", event => { if (event.target === profileSettingsModal) closeProfileSettings(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !profileSettingsModal.hidden) closeProfileSettings(); });

  const workspaceModalContent = $("#workspace-modal-content");
  const workspaceModalTitle = $("#workspace-modal-title");
  const workspacePanels = {upload:$("#track-upload-panel"),submissions:$("#my-submissions-panel"),moderation:$("#moderation-panel")};
  Object.values(workspacePanels).forEach((panel)=>workspaceModalContent.appendChild(panel));
  function openWorkspacePanel(name) {
    const titles = {upload:"Загрузить трек",submissions:"Мои заявки",moderation:"Модерация"};
    const panel = workspacePanels[name];
    if (!panel || (name === "moderation" && !verifiedCloudRoles.some((role)=>["moderator","ceo"].includes(role)))) return;
    // Public-profile view replaces modal HTML; reattach workspace panels before opening them.
    workspaceModalContent.replaceChildren();
    Object.entries(workspacePanels).forEach(([key,node])=>{
      node.hidden=key!==name;
      workspaceModalContent.appendChild(node);
    });
    workspaceModalTitle.textContent=titles[name];
    workspaceModal.hidden=false;
    document.body.style.overflow="hidden";
    if(name==="submissions") loadMySubmissions().catch((error)=>toast("Не удалось загрузить заявки: "+error.message));
    if(name==="moderation") loadModerationQueue().catch((error)=>toast("Не удалось загрузить очередь: "+error.message));
  }
  function closeWorkspacePanel(){workspaceModal.hidden=true;document.body.style.overflow="";}
  $("#open-upload").addEventListener("click",()=>openWorkspacePanel("upload"));
  $("#open-submissions").addEventListener("click",()=>openWorkspacePanel("submissions"));
  $("#open-moderation").addEventListener("click",()=>openWorkspacePanel("moderation"));
  $("#workspace-modal-close").addEventListener("click",closeWorkspacePanel);
  workspaceModal.addEventListener("click",(event)=>{if(event.target===workspaceModal)closeWorkspacePanel();});
  document.addEventListener("keydown",(event)=>{if(event.key==="Escape"&&!workspaceModal.hidden)closeWorkspacePanel();});

  function renderMySubmissions(rows) {
    $("#my-submissions").innerHTML = rows.length ? rows.map((track) => `<article class="submission-item">
      <strong>${escapeHtml(track.title)}</strong>
      <div class="submission-meta">${escapeHtml(track.artist_name || "")}${track.feat ? " feat. " + escapeHtml(track.feat) : ""} · ${escapeHtml(track.genre || "Жанр не указан")}</div>
      <span class="submission-status">${track.status === "pending" ? "На проверке" : "Отклонён"}</span>
      ${track.moderation_note ? `<div class="submission-meta">Причина: ${escapeHtml(track.moderation_note)}</div>` : ""}
      ${track.audio_signed_url ? `<audio controls preload="none" style="width:100%;margin-top:10px" src="${escapeHtml(track.audio_signed_url)}"></audio>` : ""}
    </article>`).join("") : `<p class="small-note">Пока нет треков, ожидающих решения модератора.</p>`;
  }

  async function loadMySubmissions() {
    if (!unheardSupabase || !unheardCurrentUser) return;
    const {data,error}=await unheardSupabase.from("tracks").select("id,title,artist_name,feat,genre,status,moderation_note,audio_path,created_at")
      .eq("artist_id",unheardCurrentUser.id).in("status",["pending","rejected"]).order("created_at",{ascending:false});
    if(error) throw error;
    renderMySubmissions(await signedTrackRows(data||[]));
  }

  function renderModerationQueue(payload) {
    const canModerate=verifiedCloudRoles.some((role)=>["moderator","ceo"].includes(role));
    $("#open-moderation").hidden=!canModerate;
    const albumRows=payload.albums||[],trackRows=payload.tracks||[],total=albumRows.length+trackRows.length;
    $("#moderation-count").textContent=String(total);
    $("#moderation-latest").textContent=total?"Последняя заявка: "+(albumRows[albumRows.length-1]?.title||trackRows[trackRows.length-1]?.title||"Без названия"):"Новых заявок нет";
    const albumHtml=albumRows.map(album=>{const list=(album.album_tracks||[]).slice().sort((x,y)=>x.position-y.position).map(x=>x.tracks).filter(Boolean);
      const releaseLabel="СИНГЛ";
      return `<article class="moderation-item"><strong>${releaseLabel} · ${escapeHtml(album.title)}</strong><div class="submission-meta">${escapeHtml(album.artist_name||"")} · 1 трек</div>
       ${album.description?`<p class="small-note">${escapeHtml(album.description)}</p>`:""}
       ${list.map((track,i)=>`<div class="submission-meta">${i+1}. ${escapeHtml(track.title)} · ${escapeHtml(track.file_name||"")}</div>${track.audio_signed_url?`<audio controls preload="none" style="width:100%;margin-top:7px" src="${escapeHtml(track.audio_signed_url)}"></audio>`:""}`).join("")}
       <textarea class="field moderation-note" rows="2" maxlength="500" placeholder="Причина отклонения" data-album-note="${album.id}"></textarea>
       <div class="moderation-actions"><button class="primary" type="button" data-moderate-album="approve" data-album-id="${album.id}">Одобрить релиз</button><button class="studio-secondary" type="button" data-moderate-album="reject" data-album-id="${album.id}">Отклонить релиз</button></div></article>`;
    }).join("");
    const trackHtml=trackRows.map(track=>`<article class="moderation-item"><strong>${escapeHtml(track.title)}</strong><div class="submission-meta">${escapeHtml(track.artist_name||"")} · ${escapeHtml(track.genre||"Без жанра")} · ${(Number(track.file_size||0)/1048576).toFixed(1)} МБ</div><div class="submission-meta">${escapeHtml(track.file_name||"")}</div>
      ${track.audio_signed_url?`<audio controls preload="none" style="width:100%;margin-top:10px" src="${escapeHtml(track.audio_signed_url)}"></audio>`:""}
      <textarea class="field moderation-note" rows="2" maxlength="500" placeholder="Причина отклонения" data-moderation-note="${track.id}"></textarea>
      <div class="moderation-actions"><button class="primary" type="button" data-moderate="approve" data-track-id="${track.id}">Одобрить</button><button class="studio-secondary" type="button" data-moderate="reject" data-track-id="${track.id}">Отклонить</button></div></article>`).join("");
    $("#moderation-queue").innerHTML=total?albumHtml+trackHtml:`<p class="small-note">Очередь модерации пуста.</p>`;
  }

  async function loadModerationQueue() {
    if(!unheardSupabase||!unheardCurrentUser||!verifiedCloudRoles.some((role)=>["moderator","ceo"].includes(role))) return;
    const [{data:albumsData,error:albumsError},{data:tracksData,error:tracksError}]=await Promise.all([
      unheardSupabase.from("albums").select("id,title,artist_name,description,created_at,album_tracks(position,tracks(id,title,file_name,file_size,audio_path,cover_path,mime_type))").eq("status","pending").order("created_at",{ascending:true}),
      unheardSupabase.from("tracks").select("id,title,artist_name,feat,genre,file_name,file_size,audio_path,created_at").eq("status","pending").order("created_at",{ascending:true})
    ]);
    if(albumsError)throw albumsError;if(tracksError)throw tracksError;
    const albumTrackIds=new Set((albumsData||[]).flatMap(album=>(album.album_tracks||[]).map(row=>String(row.tracks?.id||""))));
    const standalone=(tracksData||[]).filter(track=>!albumTrackIds.has(String(track.id)));
    const signedAlbums=await Promise.all((albumsData||[]).map(async album=>{
      const ordered=(album.album_tracks||[]).slice().sort((x,y)=>x.position-y.position).map(row=>row.tracks).filter(Boolean);
      const signed=await signedTrackRows(ordered);
      return {...album,album_tracks:ordered.map((track,i)=>({position:i+1,tracks:signed[i]}))};
    }));
    moderationLatestSeen=standalone.length?standalone[standalone.length-1].id:(albumsData||[]).at(-1)?.id||null;
    renderModerationQueue({albums:signedAlbums,tracks:await signedTrackRows(standalone)});
  }

  async function moderateAlbum(id,decision) {
    const noteNode=document.querySelector('[data-album-note="'+id+'"]');
    const {error}=await unheardSupabase.rpc("review_album_submission",{p_album_id:id,p_decision:decision,p_note:(noteNode?.value||"").trim()||null});
    if(error){toast("Не удалось изменить статус сингла: "+error.message);return;}
    await Promise.all([loadPublicTracks(),loadPublicAlbums(),loadMySubmissions(),loadModerationQueue()]);
    toast(decision==="approve"?"Релиз и все его треки опубликованы.":"Релиз и все его треки отклонены.");
  }

  async function moderateTrack(id,decision) {
    const noteNode=document.querySelector('[data-moderation-note="'+id+'"]');
    const {error}=await unheardSupabase.from("tracks").update({status:decision==="approve"?"approved":"rejected",moderation_note:decision==="approve"?null:((noteNode?.value||"").trim()||"Не соответствует правилам публикации."),reviewed_at:new Date().toISOString(),reviewed_by:unheardCurrentUser.id}).eq("id",id).eq("status","pending");
    if(error){toast("Не удалось изменить статус: "+error.message);return;}
    await Promise.all([loadPublicTracks(),loadMySubmissions(),loadModerationQueue()]);
    toast(decision==="approve"?"Трек опубликован.":"Трек отклонён.");
  }

  function startModerationFallback() {
    if(moderationPollTimer) clearInterval(moderationPollTimer);
    moderationPollTimer=setInterval(async()=>{
      if(document.hidden||!unheardSupabase||!unheardCurrentUser||!verifiedCloudRoles.some((role)=>["moderator","ceo"].includes(role))) return;
      try {
        const {data,error}=await unheardSupabase.from("tracks").select("id,title,artist_name,feat,created_at")
          .eq("status","pending").order("created_at",{ascending:false}).limit(1).maybeSingle();
        if(error) throw error;
        if(data?.id && data.id!==moderationLatestSeen) {
          const previous=moderationLatestSeen;
          await loadModerationQueue();
          if(previous) toast("Новая заявка на модерацию: "+(data.title||"Без названия"));
        }
      } catch(error) { console.warn("UNHEARD moderation fallback:",error); }
    },2500);
  }

  async function moderateTrack(id,decision) {
    const noteNode=document.querySelector('[data-moderation-note="'+id+'"]');
    const {error}=await unheardSupabase.from("tracks").update({
      status:decision==="approve"?"approved":"rejected",
      moderation_note:decision==="approve"?null:((noteNode?.value||"").trim()||"Не соответствует правилам публикации."),
      reviewed_at:new Date().toISOString(), reviewed_by:unheardCurrentUser.id
    }).eq("id",id).eq("status","pending");
    if(error){toast("Не удалось изменить статус: "+error.message);return;}
    await Promise.all([loadPublicTracks(),loadMySubmissions(),loadModerationQueue()]);
    toast(decision==="approve"?"Трек опубликован.":"Трек отклонён.");
  }

  async function optimizeCoverImage(file) {
    if (!file || !("createImageBitmap" in window)) throw new Error("Браузер не поддерживает обработку обложек.");
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const side = Math.min(bitmap.width, bitmap.height);
      const sx = Math.floor((bitmap.width - side) / 2);
      const sy = Math.floor((bitmap.height - side) / 2);
      const canvas = document.createElement("canvas");
      canvas.width = 2000;
      canvas.height = 2000;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Не удалось подготовить холст изображения.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, sx, sy, side, side, 0, 0, 2000, 2000);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.9));
      if (!blob) throw new Error("Не удалось преобразовать обложку.");
      return new File([blob], "cover.webp", { type: "image/webp", lastModified: Date.now() });
    } finally {
      bitmap?.close?.();
    }
  }

  async function uploadTrack(event) {
    event.preventDefault();
    const status=$("#track-upload-status"), button=$("#track-upload-submit");
    const audioFile=$("#track-audio-file").files[0], coverFile=$("#track-cover-file").files[0]||null;
    const title=$("#track-upload-title").value.trim(), artistName=$("#track-upload-artist").value.trim();
    const feat=$("#track-upload-feat").value.trim();
    const genre=$("#track-upload-genre").value.trim(), description=$("#track-upload-description").value.trim();
    if(!unheardSupabase||!unheardCurrentUser){status.textContent="Сначала войди в аккаунт.";return;}
    const {data:verifiedAuth,error:verifiedAuthError}=await unheardSupabase.auth.getUser();
    if(verifiedAuthError||!verifiedAuth?.user){status.textContent="Сессия Supabase не подтверждена. Выйди из аккаунта и войди снова.";return;}
    unheardCurrentUser=verifiedAuth.user;
    if(!audioFile){status.textContent="Выбери аудиофайл.";return;}
    const ext=fileExtension(audioFile);
    if(!AUDIO_EXTENSIONS.has(ext)){status.textContent="Поддерживаются MP3, FLAC, WAV, M4A, AAC, OGG и OPUS.";return;}
    if(audioFile.size>AUDIO_MAX_BYTES){status.textContent="Аудиофайл больше 20 МБ.";return;}
    if(!title||!artistName){status.textContent="Заполни название и исполнителя.";return;}
    if(coverFile&&(!["jpg","jpeg","png","webp","avif"].includes(fileExtension(coverFile))||!coverFile.type.startsWith("image/")||coverFile.size>COVER_MAX_BYTES)){
      status.textContent="Обложка должна быть JPG, PNG, WebP или AVIF и не больше 5 МБ.";return;
    }
    button.disabled=true; let trackId=null; let uploadFinalized=false; const uploaded=[];
    status.textContent="Создаём заявку…";
    try{
      const {data:created,error:createError}=await unheardSupabase.from("tracks").insert({
        artist_id:unheardCurrentUser.id,title,artist_name:artistName,feat:feat||null,genre:genre||null,description:description||null,
        file_name:audioFile.name,file_size:audioFile.size,mime_type:AUDIO_MIME[ext],status:"pending"
      }).select("id").single();
      if(createError) throw new Error(createError.message+" (проверенный user.id: "+unheardCurrentUser.id+"; artist_id отправлен тот же; status: pending)");
      trackId=created.id;
      const audioPath=trackId+"/audio."+ext;
      status.textContent="Загружаем аудио…";
      const {error:audioError}=await unheardSupabase.storage.from("track-files").upload(audioPath,audioFile,{cacheControl:"3600",upsert:false,contentType:AUDIO_MIME[ext]});
      if(audioError) throw audioError;
      uploaded.push(audioPath);
      let coverPath=null;
      if(coverFile){
        status.textContent="Оптимизируем обложку…";
        const optimizedCover=await optimizeCoverImage(coverFile);
        const coverExt=fileExtension(optimizedCover); coverPath=trackId+"/cover."+coverExt;
        status.textContent="Загружаем обложку…";
        const {error:coverError}=await unheardSupabase.storage.from("track-files").upload(coverPath,optimizedCover,{cacheControl:"31536000",upsert:false,contentType:optimizedCover.type||coverFile.type});
        if(coverError) throw coverError;
        uploaded.push(coverPath);
      }
      status.textContent="Завершаем публикацию заявки…";
      const {data:linkedTrack,error:updateError}=await unheardSupabase.from("tracks")
        .update({audio_path:audioPath,cover_path:coverPath})
        .eq("id",trackId).eq("artist_id",unheardCurrentUser.id)
        .select("id,audio_path").maybeSingle();
      if(updateError) throw new Error("Файл загрузился, но не удалось привязать его к заявке: "+updateError.message);
      if(!linkedTrack || linkedTrack.audio_path!==audioPath) throw new Error("Файл загрузился в хранилище, но база не подтвердила audio_path. Заявка не будет показана как успешно отправленная.");
      uploadFinalized=true;
      $("#track-upload-form").reset();
      status.textContent="Заявка отправлена. Трек появится в профиле и каталоге после одобрения.";
      try {
        await loadMySubmissions();
      } catch(refreshError) {
        status.textContent="Трек загружен и отправлен на модерацию, но список заявок не обновился: "+refreshError.message+". Обнови страницу.";
      }
    }catch(error){
      if(uploadFinalized) {
        status.textContent="Трек уже загружен, но не удалось обновить интерфейс: "+error.message+". Обнови страницу.";
      } else {
        let cleanupMessage="";
        if(uploaded.length) {
          const {error:removeError}=await unheardSupabase.storage.from("track-files").remove(uploaded);
          if(removeError) cleanupMessage=" Не удалось удалить загруженные файлы: "+removeError.message;
        }
        if(trackId && !cleanupMessage) {
          const {error:cleanupError}=await unheardSupabase.rpc("cleanup_failed_track_upload",{p_track_id:trackId});
          if(cleanupError) cleanupMessage=" Не удалось очистить заявку: "+cleanupError.message;
        }
        status.textContent="Не удалось отправить трек: "+error.message+cleanupMessage;
      }
    }finally{button.disabled=false;}
  }

  function setAccountMessage(message, status) {
    const messageNode = $("#account-message");
    const statusNode = $("#account-status");
    if (messageNode) messageNode.textContent = message;
    if (statusNode && status) statusNode.textContent = status;
  }

  async function loadCloudProfile(user) {
    let { data, error } = await unheardSupabase
      .from("profiles")
      .select("username,handle,handle_changed_at,bio,avatar_url,banner_url,iq,roles")
      .eq("id", user.id)
      .maybeSingle();

    // Keep existing profiles usable until the accompanying SQL migration is run.
    if (error && (error.code === "42703" || /handle|schema cache/i.test(error.message || ""))) {
      const fallback = await unheardSupabase.from("profiles")
        .select("username,bio,avatar_url,banner_url,iq,roles")
        .eq("id", user.id).maybeSingle();
      data = fallback.data;
      error = fallback.error;
      if (!error) $("#profile-handle-help").textContent = "Для уникальных ID сначала выполни SQL-миграцию profile-media-and-handles.sql в Supabase.";
    }
    if (error) throw error;
    if (!data) {
      setAccountMessage("Аккаунт создан. Профиль ещё создаётся — обнови страницу через несколько секунд.", "АККАУНТ СОЗДАН");
      return;
    }

    profileData.name = data.username || profileData.name;
    const [followersResult, followingResult] = await Promise.all([
      unheardSupabase.from("follows").select("*", { count: "exact", head: true }).eq("followed_id", user.id),
      unheardSupabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", user.id)
    ]);
    profileData.followers = followersResult.error ? 0 : (followersResult.count || 0);
    profileData.following = followingResult.error ? 0 : (followingResult.count || 0);
    profileData.handle = data.handle || profileData.handle || "";
    profileData.handleChangedAt = data.handle_changed_at || null;
    profileData.bio = data.bio || "";
    profileData.iq = Number(data.iq || 0);
    verifiedCloudRoles = Array.isArray(data.roles) ? data.roles.filter((role) => typeof role === "string") : [];
    if (data.avatar_url && (data.avatar_url.startsWith("https://") || data.avatar_url.startsWith("http://"))) profileData.avatarImage = data.avatar_url;
    if (data.banner_url && (data.banner_url.startsWith("https://") || data.banner_url.startsWith("http://"))) profileData.bannerImage = data.banner_url;
    persistProfile();
    renderProfile();
  }

  async function saveCloudProfile() {
    if (!unheardSupabase || !unheardCurrentUser) return;
    const payload = {
      username: String(profileData.name || "unheard_user").trim().slice(0, 24),
      bio: String(profileData.bio || "").slice(0, 180),
      avatar_url: profileData.avatarImage || null,
      banner_url: profileData.bannerImage || null,
      updated_at: new Date().toISOString()
    };
    const { error } = await unheardSupabase
      .from("profiles")
      .update(payload)
      .eq("id", unheardCurrentUser.id);
    if (error) {
      $("#profile-message").textContent = "Не удалось сохранить профиль в облаке: " + error.message;
      return;
    }
    $("#profile-message").textContent = "Профиль сохранён в общей базе UNHEARD.";
  }

  async function applyCloudSession(session) {
    unheardCurrentUser = session && session.user ? session.user : null;
    const authFields = $("#account-auth-fields");
    const signout = $("#account-signout");
    const uploadPanel = $("#track-upload-panel");
    const accountPanel = $("#account-panel");
    const profileContent = $("#profile-content");
    if (!unheardCurrentUser) {
      closeWorkspacePanel();
      $("#open-upload").hidden = true;
      $("#open-submissions").hidden = true;
      $("#open-moderation").hidden = true;
      favoriteTrackIds.clear();
      $("#my-submissions-panel").hidden=true;
      $("#moderation-panel").hidden=true;
      renderReleases();
      renderPortfolio();
      verifiedCloudRoles = [];
      if (accountPanel) accountPanel.hidden = false;
      const telegramPanel = $("#telegram-link-panel");
      if (telegramPanel) telegramPanel.hidden = true;
      if (profileContent) profileContent.hidden = true;
      if (uploadPanel) uploadPanel.hidden = true;
      if (authFields) authFields.hidden = false;
      if (signout) signout.hidden = true;
      setAccountMessage("Создай аккаунт или войди, чтобы сохранять профиль в общей базе.", "НЕ ВОЙДЕН");
      return;
    }
    if (accountPanel) accountPanel.hidden = true;
    const telegramPanel = $("#telegram-link-panel");
    if (telegramPanel) telegramPanel.hidden = false;
    $("#open-upload").hidden = false;
    $("#open-submissions").hidden = false;
    if (profileContent) profileContent.hidden = false;
    if (authFields) authFields.hidden = true;
    if (signout) signout.hidden = false;
    // Upload form is shown only inside the workspace modal after an explicit button press.
    if (uploadPanel) uploadPanel.hidden = true;
    setAccountMessage("Выполнен вход: " + unheardCurrentUser.email, "ВЫ ВОШЛИ");
    try {
      await loadCloudProfile(unheardCurrentUser);
      await loadMyFavorites();
      await loadMySubmissions();
      await loadModerationQueue();
      renderReleases();
      renderPortfolio();
      setAccountMessage("Профиль синхронизирован: " + unheardCurrentUser.email, "ВЫ ВОШЛИ");
    } catch (error) {
      setAccountMessage("Вход выполнен, но профиль не загрузился: " + error.message, "ОШИБКА ПРОФИЛЯ");
    }
  }

  function formatUploadBytes(bytes) {
    if(bytes<1024*1024) return (bytes/1024).toFixed(0)+" КБ";
    return (bytes/1024/1024).toFixed(1)+" МБ";
  }
  function updateUploadPreviewText() {
    $("#upload-preview-title").textContent=$("#track-upload-title").value.trim()||"Название трека";
    $("#upload-preview-artist").textContent=$("#track-upload-artist").value.trim()||"Имя исполнителя";
    $("#upload-preview-genre").textContent=$("#track-upload-genre").value.trim()||"Жанр";
  }
  function updateUploadPreviewFiles() {
    const audio=$("#track-audio-file").files[0]||null;
    const cover=$("#track-cover-file").files[0]||null;
    $("#upload-audio-name").textContent=audio?audio.name+" · "+formatUploadBytes(audio.size):"Файл ещё не выбран";
    $("#upload-cover-name").textContent=cover?cover.name+" · "+formatUploadBytes(cover.size):"Можно оставить без обложки";
    const art=$("#upload-preview-art");
    if(uploadCoverPreviewUrl){URL.revokeObjectURL(uploadCoverPreviewUrl);uploadCoverPreviewUrl=null;}
    if(cover && cover.type.startsWith("image/")) {
      uploadCoverPreviewUrl=URL.createObjectURL(cover);
      art.innerHTML="";
      const image=document.createElement("img"); image.alt="Предпросмотр обложки"; image.src=uploadCoverPreviewUrl; art.appendChild(image);
    } else {art.textContent="UH";}
    if(uploadAudioPreviewUrl){URL.revokeObjectURL(uploadAudioPreviewUrl);uploadAudioPreviewUrl=null;}
    const player=$("#upload-preview-player");
    player.innerHTML="";
    if(audio) {
      uploadAudioPreviewUrl=URL.createObjectURL(audio);
      const audioElement=document.createElement("audio");
      audioElement.controls=true; audioElement.preload="metadata"; audioElement.src=uploadAudioPreviewUrl;
      player.appendChild(audioElement);
    } else {
      const note=document.createElement("div"); note.className="upload-preview-placeholder";
      note.textContent="Выбери аудиофайл — здесь появится плеер, чтобы проверить звук до отправки.";
      player.appendChild(note);
    }
  }
  ["track-audio-file","track-cover-file"].forEach((id)=>$("#"+id).addEventListener("change",updateUploadPreviewFiles));
  ["track-upload-title","track-upload-artist","track-upload-genre"].forEach((id)=>$("#"+id).addEventListener("input",updateUploadPreviewText));
  updateUploadPreviewText();
  updateUploadPreviewFiles();

  $("#track-upload-form").addEventListener("submit", uploadTrack);
  const telegramLinkButton = $("#telegram-link-generate");
  if (telegramLinkButton) telegramLinkButton.addEventListener("click", async () => {
    const output = $("#telegram-link-result");
    telegramLinkButton.disabled = true;
    output.textContent = "Создаём одноразовый код…";
    try {
      const { data, error } = await unheardSupabase.rpc("create_telegram_link_code");
      if (error) throw error;
      const code = String(data || "").trim();
      output.textContent = "Код привязки: " + code + " · действует 10 минут. ";
      output.style.fontWeight = "600";
      output.style.fontSize = "15px";
      output.style.letterSpacing = ".4px";
      const openBot = document.createElement("a");
      openBot.href = "https://t.me/unheard_upload_bot?start=" + encodeURIComponent(code);
      openBot.target = "_blank";
      openBot.rel = "noopener noreferrer";
      openBot.textContent = "Открыть Telegram и привязать аккаунт →";
      openBot.style.display = "inline-block";
      openBot.style.marginTop = "10px";
      openBot.style.color = "var(--accent)";
      output.appendChild(document.createElement("br"));
      output.appendChild(openBot);
    } catch (error) {
      output.textContent = "Не удалось создать код: " + error.message;
    } finally { telegramLinkButton.disabled = false; }
  });
  $("#moderation-queue").addEventListener("click",(event)=>{
    const albumButton=event.target.closest("[data-moderate-album]");
    if(albumButton){moderateAlbum(albumButton.dataset.albumId,albumButton.dataset.moderateAlbum);return;}
    const button=event.target.closest("[data-moderate]");
    if(button) moderateTrack(button.dataset.trackId,button.dataset.moderate);
  });

  function startUnheardRealtime() {
    if (!unheardSupabase || unheardRealtimeChannel) return;
    unheardRealtimeChannel = unheardSupabase.channel("unheard-live-tracks")
      .on("postgres_changes", { event: "*", schema: "public", table: "tracks" }, (payload) => {
        if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);
        realtimeRefreshTimer = setTimeout(async () => {
          try {
            const row = payload.new || payload.old || {};
            const wasNewPending = payload.eventType === "INSERT" && row.status === "pending";
            await loadPublicTracks();
            if (unheardCurrentUser) {
              await loadMySubmissions();
              if (verifiedCloudRoles.some((role) => ["moderator", "ceo"].includes(role))) {
                await loadModerationQueue();
                if (wasNewPending && row.artist_id !== unheardCurrentUser.id) {
                  toast("Новый трек поступил на модерацию: " + (row.title || "Без названия"));
                }
              }
            }
          } catch (error) {
            console.error("UNHEARD realtime refresh:", error);
          }
        }, 120);
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("UNHEARD realtime connection:", status);
        }
        if(status==="SUBSCRIBED" && verifiedCloudRoles.some((role)=>["moderator","ceo"].includes(role))) {
          loadModerationQueue().catch((error)=>console.warn("Initial moderation sync:",error));
        }
      });
    startModerationFallback();
  }

  async function startCloudAccount() {
    const signup = $("#account-signup");
    const signin = $("#account-signin");
    const signout = $("#account-signout");
    let finishCloudReady;
    const cloudReady = new Promise(resolve => { finishCloudReady = resolve; });
    let cloudInitError = null;
    const waitForCloud = async () => {
      await cloudReady;
      if (cloudInitError) throw cloudInitError;
      if (!unheardSupabase) throw new Error("Сервис аккаунта не инициализирован.");
    };

    // Bind auth controls immediately: a slow /api/config response must not leave
    // the buttons without click handlers.
    if (signup) signup.addEventListener("click", async () => {
      const email = $("#account-email").value.trim();
      const password = $("#account-password").value;
      if (!email || password.length < 8) {
        setAccountMessage("Введи почту и пароль длиной не менее 8 символов.", "НУЖНЫ ДАННЫЕ");
        return;
      }
      signup.disabled = true;
      setAccountMessage("Подключаем аккаунт и создаём профиль…", "ЗАГРУЗКА");
      try {
        await waitForCloud();
        const { data, error } = await unheardSupabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) await applyCloudSession(data.session);
        else setAccountMessage("Аккаунт создан. Проверь почту и подтверди адрес, затем вернись сюда и нажми «Войти».", "ПОДТВЕРДИ ПОЧТУ");
      } catch (error) {
        setAccountMessage("Регистрация не удалась: " + error.message, "ОШИБКА");
      } finally {
        signup.disabled = false;
      }
    });

    if (signin) signin.addEventListener("click", async () => {
      const email = $("#account-email").value.trim();
      const password = $("#account-password").value;
      if (!email || !password) {
        setAccountMessage("Введи почту и пароль.", "НУЖНЫ ДАННЫЕ");
        return;
      }
      signin.disabled = true;
      setAccountMessage("Подключаем аккаунт…", "ЗАГРУЗКА");
      try {
        await waitForCloud();
        setAccountMessage("Входим в аккаунт…", "ЗАГРУЗКА");
        const { data, error } = await unheardSupabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await applyCloudSession(data.session);
      } catch (error) {
        setAccountMessage("Не удалось войти: " + error.message, "ОШИБКА");
      } finally {
        signin.disabled = false;
      }
    });

    if (signout) signout.addEventListener("click", async () => {
      signout.disabled = true;
      try {
        await waitForCloud();
        const { error } = await unheardSupabase.auth.signOut();
        if (error) throw error;
        await applyCloudSession(null);
      } catch (error) {
        setAccountMessage("Ошибка выхода: " + error.message, "ОШИБКА");
      } finally {
        signout.disabled = false;
      }
    });

    try {
      const configResponse = await fetch("/api/config", { cache: "no-store" });
      if (!configResponse.ok) throw new Error("Сервер не отдаёт настройки аккаунта (HTTP " + configResponse.status + ").");
      const config = await configResponse.json();
      if (!config.supabaseUrl || !config.supabasePublishableKey) {
        throw new Error("На Render не заданы SUPABASE_URL и SUPABASE_ANON_KEY (или SUPABASE_PUBLISHABLE_KEY).");
      }
      if (!window.supabase || !window.supabase.createClient) throw new Error("Не загрузилась библиотека Supabase. Обнови страницу.");
      unheardSupabase = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage },
        realtime: { params: { eventsPerSecond: 10 } }
      });
      finishCloudReady();

      unheardSupabase.auth.onAuthStateChange((_event, session) => {
        setTimeout(() => {
          applyCloudSession(session).catch((error) => {
            console.error("UNHEARD auth state:", error);
            setAccountMessage("Не удалось восстановить сессию: " + error.message, "ОШИБКА СЕССИИ");
          });
        }, 0);
      });
      await loadPublicTracks();
      startUnheardRealtime();
    } catch (error) {
      cloudInitError = error;
      finishCloudReady();
      setAccountMessage("Аккаунт временно недоступен: " + error.message, "НЕТ ПОДКЛЮЧЕНИЯ");
      console.error("UNHEARD account initialization:", error);
    }
  }
  startCloudAccount();
})();
