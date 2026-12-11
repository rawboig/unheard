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
    <main className="catalog-shell">
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="UNHEARD">UN<span>HEARD</span><sup>®</sup></a>
        <span className="header-caption">INDEPENDENT MUSIC PLATFORM</span>
      </header>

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
