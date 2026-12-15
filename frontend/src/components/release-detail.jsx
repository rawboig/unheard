import { useCallback, useEffect, useMemo, useState } from "react";
import "./release-detail.css";

const CRITERIA = [
  { key: "rhymes", label: "Рифмы / Образы" },
  { key: "structure", label: "Структура / Ритмика" },
  { key: "style", label: "Реализация стиля" },
  { key: "charisma", label: "Индивидуальность / Харизма" },
  { key: "atmosphere", label: "Атмосфера / Вайб" },
];

const EMPTY_SCORES = { rhymes: 10, structure: 10, style: 10, charisma: 10, atmosphere: 10 };

const VALUE_LEVELS = [
  { code: "skromny", label: "Скромный", color: "#8b8d94", range: "0–2.49" },
  { code: "serebryany", label: "Серебряный", color: "#c9ccd3", range: "2.5–3.99" },
  { code: "zolotoy", label: "Золотой", color: "#e7bf4f", range: "4–5.49" },
  { code: "izumrudny", label: "Изумрудный", color: "#35c48a", range: "5.5–6.99" },
  { code: "sapfirovy", label: "Сапфировый", color: "#4b8cff", range: "7–8.49" },
  { code: "rubinovy", label: "Рубиновый", color: "#e35070", range: "8.5–10" },
];

const VALUE_CRITERIA = [
  { key: "rarity", label: "Редкость", weight: "15%" },
  { key: "worth", label: "Ценность", weight: "20%" },
  { key: "depth", label: "Глубина", weight: "20%" },
  { key: "quality", label: "Качество", weight: "25%" },
  { key: "influence", label: "Влияние", weight: "20%" },
];
const EMPTY_VALUE_SCORES = { rarity: 5, worth: 5, depth: 5, quality: 5, influence: 5 };

const REVIEW_MIN = 300;
const REVIEW_MAX = 8500;

function getReleaseFormat(item, isAlbum, tracks) {
  if (!isAlbum) return "Трек";
  const count = tracks.length;
  if (count === 1) return "Сингл";
  if (count === 2) return "Двойной сингл";
  if (count >= 3 && count <= 4) return "EP";
  if (count >= 5) return "Альбом";
  const labels = {
    single: "Сингл",
    multi_single: "Двойной сингл",
    ep: "EP",
    album: "Альбом",
  };
  return labels[item?.release_type] || "Релиз";
}

function ReviewerBadge({ badgeCode, iq, badgeCatalog = [] }) {
  const purchased = badgeCode ? badgeCatalog.find(item => item.code === badgeCode) : null;
  const earnedRows = [
    { min: 100, label: "Signal", icon: "✦", color: "#bca2e8" },
    { min: 300, label: "Pulse", icon: "◈", color: "#91b9f4" },
    { min: 600, label: "Resonance", icon: "◆", color: "#e5c16e" },
    { min: 1000, label: "Orbit", icon: "✧", color: "#85d6c6" },
    { min: 2000, label: "Eclipse", icon: "◉", color: "#e89cb9" },
    { min: 4000, label: "Nova", icon: "✺", color: "#b6a5ff" },
    { min: 7000, label: "Icon", icon: "♛", color: "#f0ca7d" },
    { min: 12000, label: "Legend", icon: "⬡", color: "#8fd8ed" },
    { min: 20000, label: "UNHEARD", icon: "✹", color: "#e7d4ff" },
  ];
  const earned = [...earnedRows].reverse().find(item => Number(iq || 0) >= item.min);
  const badge = purchased || earned;
  return badge ? <span className="rd-author-badge" title={badge.label} style={{ color: badge.color }}>{badge.icon}</span> : null;
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return day + "." + month + "." + date.getFullYear();
}

function totalOf(scores) {
  const sum = CRITERIA.reduce((acc, criterion) => acc + Number(scores[criterion.key] || 0), 0);
  return Math.min(90, Math.round(sum * 1.8));
}

function scoreLabel(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" /></svg>
  );
}

function PlusPersonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10" cy="8" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.4 19c.5-3 2.8-4.6 5.6-4.6 1.4 0 2.6.4 3.6 1.1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17.5 13.4v6M14.5 16.4h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.6 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 10.8v5.4M12 7.8v.1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 16.2 9.8-9.8 3 3L8 19.2 4.4 20l.6-3.8Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6 21 19.4H3L12 3.6Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M12 9v4.4M12 16.4v.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
  );
}

function VerifiedIcon() {
  return (
    <svg className="rd-verified" viewBox="0 0 24 24" aria-label="Проверенный артист">
      <path d="m12 2.4 2.3 2.1 3.1-.2.9 3 2.6 1.7-1.2 2.9 1.2 2.9-2.6 1.7-.9 3-3.1-.2L12 21.6 9.7 19.5l-3.1.2-.9-3-2.6-1.7 1.2-2.9-1.2-2.9 2.6-1.7.9-3 3.1.2L12 2.4Z" fill="#3d8bfd" />
      <path d="m8.3 12.1 2.4 2.4 5-5.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Criterion({ label, value, onChange, disabled }) {
  return (
    <div className={"rd-criterion glass3d" + (Number(value) === 10 ? " is-max" : "")} data-disabled={disabled ? "true" : "false"}>
      <div className="rd-criterion-head">
        <span>{label}</span>
        <span className="rd-criterion-value">
          <b>{value}</b>
          {Number(value) === 10 && <i className="rd-criterion-check" aria-hidden="true"><CheckIcon /></i>}
        </span>
      </div>
      <div className="rd-criterion-track">
        <span className="rd-criterion-fill" style={{ width: Number(value) * 10 + "%" }} />
        <span className="rd-criterion-ticks" aria-hidden="true" />
        <span className="rd-criterion-thumb" style={{ left: Number(value) * 10 + "%" }} aria-hidden="true" />
        <input
          type="range"
          min="0"
          max="10"
          step="1"
          value={value}
          disabled={disabled}
          aria-label={label}
          aria-valuetext={label + ": " + value + " из 10"}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
      </div>
    </div>
  );
}

export default function ReleaseDetailPage({
  item,
  kind = "album",
  artworkColors = [],
  isPlayerOpen = false,
  supabase,
  currentUser,
  profile,
  badgeCatalog = [],
  playbackError = "",
  favoriteIds = [],
  listenUnlocked = true,
  onBack,
  onOpenTrack,
  onOpenArtist,
  onOpenReviewer,
  onPlayRelease,
  onToggleFavorite,
  isCeo = false,
  onDeleteAlbum,
  onDeleteTrack,
}) {
  const isAlbum = kind === "album";
  const targetKey = isAlbum ? "album_id" : "track_id";
  const ratingTable = isAlbum ? "album_ratings" : "track_ratings";

  const [tab, setTab] = useState("reviews");
  const [bottomTab, setBottomTab] = useState("reviews");
  const [scores, setScores] = useState(EMPTY_SCORES);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [stats, setStats] = useState({ reviewsAvg: 0, reviewsCount: 0, ratingsAvg: 0, ratingsCount: 0 });
  const [hasMyReview, setHasMyReview] = useState(false);
  const [valueVotes, setValueVotes] = useState([]);
  const [myValue, setMyValue] = useState("");
  const [valueScores, setValueScores] = useState(EMPTY_VALUE_SCORES);
  const [valueDiscussions, setValueDiscussions] = useState([]);
  const [discussionText, setDiscussionText] = useState("");
  const [discussionBusy, setDiscussionBusy] = useState(false);
  const [prefers, setPrefers] = useState(false);
  const [prefCount, setPrefCount] = useState(0);
  const [prefBusy, setPrefBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  const tracks = useMemo(() => (Array.isArray(item?.tracks) ? item.tracks : []), [item?.tracks]);
  const total = totalOf(scores);

  const draftKey = "unheard-review-draft:" + kind + ":" + (item?.id || "") + ":" + (currentUser?.id || "guest");

  useEffect(() => {
    setTab("reviews");
    setBottomTab("reviews");
    setTitle("");
    setBody("");
    setNotice("");
    setHasMyReview(false);
    setMyValue("");
    setFullscreen(false);
    try {
      const raw = localStorage.getItem(draftKey);
      const draft = raw ? JSON.parse(raw) : null;
      setTitle(typeof draft?.title === "string" ? draft.title : "");
      setBody(typeof draft?.body === "string" ? draft.body : "");
      setScores(draft?.scores && typeof draft.scores === "object" ? { ...EMPTY_SCORES, ...draft.scores } : EMPTY_SCORES);
    } catch {
      setScores(EMPTY_SCORES);
    }
  }, [draftKey]);

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ title, body, scores }));
    } catch {}
  }, [draftKey, title, body, scores]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!item?.id) return;
      setLoading(true);
      let reviewRows = [];
      let reviewStatsRows = [];
      let ratingRows = [];
      let myReview = null;
      let myRating = null;
      let votes = [];
      let myVote = null;
      let discussionRows = [];
      let prefMine = false;
      let prefTotal = 0;

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from("release_reviews")
            .select("id,reviewer_id,title,body,rhymes,structure,style,charisma,atmosphere,total_score,created_at,author:profiles!release_reviews_reviewer_id_fkey(id,username,avatar_url,handle,iq,badge_code)")
            .eq(targetKey, item.id)
            .eq("status", "published")
            .order("created_at", { ascending: false })
            .limit(50);
          if (error) throw error;
          reviewRows = data || [];
        } catch (error) {
          console.warn("UNHEARD release reviews failed:", error?.message || error);
        }

        try {
          const { data, error } = await supabase
            .from("release_reviews")
            .select("reviewer_id,total_score")
            .eq(targetKey, item.id)
            .eq("status", "published");
          if (error) throw error;
          reviewStatsRows = data || [];
        } catch (error) {
          console.warn("UNHEARD release review stats failed:", error?.message || error);
        }

        try {
          const { data, error } = await supabase
            .from(ratingTable)
            .select("user_id,rhymes,structure,style,charisma,atmosphere")
            .eq(targetKey, item.id);
          if (error) throw error;
          ratingRows = data || [];
        } catch (error) {
          console.warn("UNHEARD release ratings failed:", error?.message || error);
        }

        if (currentUser) {
          try {
            const { data } = await supabase.from("release_reviews")
              .select("title,body,rhymes,structure,style,charisma,atmosphere")
              .eq(targetKey, item.id).eq("reviewer_id", currentUser.id).maybeSingle();
            myReview = data || null;
          } catch {}
          try {
            const { data } = await supabase.from(ratingTable)
              .select("rhymes,structure,style,charisma,atmosphere")
              .eq(targetKey, item.id).eq("user_id", currentUser.id).maybeSingle();
            myRating = data || null;
          } catch {}
        }

        if (isAlbum) {
          try {
            const { data } = await supabase.from("album_value_summary").select("*").eq("album_id", item.id);
            votes = data || [];
          } catch {}
          if (currentUser) {
            try {
              const { data } = await supabase.from("album_value_votes")
                .select("rarity,worth,depth,quality,influence")
                .eq("album_id", item.id).eq("user_id", currentUser.id).maybeSingle();
              myVote = data || null;
            } catch {}
          }
          try {
            const { data } = await supabase.from("album_value_discussions")
              .select("id,body,user_id,created_at,author:profiles!album_value_discussions_user_id_fkey(id,username,handle,avatar_url,iq,badge_code)")
              .eq("album_id", item.id).order("created_at", { ascending: false }).limit(100);
            discussionRows = data || [];
          } catch (error) {
            console.warn("UNHEARD value discussions failed:", error?.message || error);
          }
          try {
            const { count } = await supabase.from("release_preferences").select("*", { count: "exact", head: true }).eq("album_id", item.id);
            prefTotal = count || 0;
          } catch {}
          if (currentUser) {
            try {
              const { data } = await supabase.from("release_preferences").select("album_id").eq("album_id", item.id).eq("user_id", currentUser.id).maybeSingle();
              prefMine = !!data;
            } catch {}
          }
        }
      }

      if (!active) return;

      const reviewerIds = new Set(reviewStatsRows.map((row) => row.reviewer_id));
      const ratingsOnly = ratingRows.filter((row) => !reviewerIds.has(row.user_id));
      const reviewsAvg = reviewStatsRows.length
        ? reviewStatsRows.reduce((sum, row) => sum + Number(row.total_score || 0), 0) / reviewStatsRows.length
        : 0;
      const ratingsAvg = ratingsOnly.length
        ? ratingsOnly.reduce((sum, row) => sum + Number(row.rhymes + row.structure + row.style + row.charisma + row.atmosphere) * 0.9, 0) / ratingsOnly.length
        : 0;

      setReviews(reviewRows);
      setStats({
        reviewsAvg,
        reviewsCount: reviewStatsRows.length,
        ratingsAvg,
        ratingsCount: ratingsOnly.length,
      });
      setValueVotes(votes);
      setMyValue(myVote ? "saved" : "");
      setValueScores(myVote ? {
        rarity: Number(myVote.rarity), worth: Number(myVote.worth), depth: Number(myVote.depth),
        quality: Number(myVote.quality), influence: Number(myVote.influence)
      } : EMPTY_VALUE_SCORES);
      setValueDiscussions(discussionRows);
      setPrefers(prefMine);
      setPrefCount(prefTotal);
      setHasMyReview(!!myReview);

      if (myReview) {
        setScores({
          rhymes: Number(myReview.rhymes),
          structure: Number(myReview.structure),
          style: Number(myReview.style),
          charisma: Number(myReview.charisma),
          atmosphere: Number(myReview.atmosphere),
        });
        if (myReview.title) setTitle(myReview.title);
        if (myReview.body) setBody(myReview.body);
      } else if (myRating) {
        setScores({
          rhymes: Math.round(Number(myRating.rhymes) / 2),
          structure: Math.round(Number(myRating.structure) / 2),
          style: Math.round(Number(myRating.style) / 2),
          charisma: Math.round(Number(myRating.charisma) / 2),
          atmosphere: Math.round(Number(myRating.atmosphere) / 2),
        });
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [item?.id, item?.average_score, item?.rating_count, supabase, currentUser?.id, targetKey, ratingTable, isAlbum, refreshKey]);

  const valueSummary = valueVotes[0] || null;
  const winner = useMemo(() => {
    if (!valueSummary?.level) return null;
    return VALUE_LEVELS.find((level) => level.code === valueSummary.level) || null;
  }, [valueSummary]);

  const setCriterion = useCallback((key, value) => {
    setScores((current) => ({ ...current, [key]: value }));
  }, []);

  async function publishReview() {
    if (!currentUser) { setNotice("Войдите в аккаунт, чтобы отправить рецензию."); return; }
    if (!supabase) { setNotice("Подключение к базе пока не настроено."); return; }
    const text = body.trim();
    if (text.length < REVIEW_MIN) { setNotice("Текст рецензии должен содержать не менее " + REVIEW_MIN + " символов."); return; }
    if (text.length > REVIEW_MAX) { setNotice("Текст рецензии не должен превышать " + REVIEW_MAX + " символов."); return; }
    setBusy(true); setNotice("");
    try {
      const payload = {
        [targetKey]: item.id,
        reviewer_id: currentUser.id,
        title: title.trim(),
        body: text,
        rhymes: scores.rhymes,
        structure: scores.structure,
        style: scores.style,
        charisma: scores.charisma,
        atmosphere: scores.atmosphere,
        status: "published",
      };
      const { data: existing, error: findError } = await supabase.from("release_reviews")
        .select("id").eq(targetKey, item.id).eq("reviewer_id", currentUser.id).maybeSingle();
      if (findError) throw findError;
      if (existing?.id) {
        const { error } = await supabase.from("release_reviews").update(payload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("release_reviews").insert(payload);
        if (error) throw error;
      }
      setNotice("Рецензия опубликована.");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setNotice("Не удалось опубликовать рецензию: " + (error?.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function saveRating() {
    if (!currentUser) { setNotice("Войдите в аккаунт, чтобы сохранить оценку."); return; }
    if (!supabase) { setNotice("Подключение к базе пока не настроено."); return; }
    if (!isAlbum && !listenUnlocked) { setNotice("Оценка откроется после 30 секунд прослушивания."); return; }
    setBusy(true); setNotice("");
    try {
      const payload = {
        [targetKey]: item.id,
        user_id: currentUser.id,
        rhymes: scores.rhymes * 2,
        structure: scores.structure * 2,
        style: scores.style * 2,
        charisma: scores.charisma * 2,
        atmosphere: scores.atmosphere * 2,
      };
      const { error } = await supabase.from(ratingTable).upsert(payload, { onConflict: targetKey + ",user_id" });
      if (error) throw error;
      setNotice("Оценка сохранена: " + total + "/90.");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setNotice("Не удалось сохранить оценку: " + (error?.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function assignValue() {
    if (!currentUser) { setNotice("Войдите в аккаунт, чтобы оценить ценность."); return; }
    if (!supabase) { setNotice("Подключение к базе пока не настроено."); return; }
    setBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("album_value_votes").upsert({
        album_id: item.id, user_id: currentUser.id,
        rarity: valueScores.rarity, worth: valueScores.worth, depth: valueScores.depth,
        quality: valueScores.quality, influence: valueScores.influence
      }, { onConflict: "album_id,user_id" });
      if (error) throw error;
      setMyValue("saved");
      setNotice("Твоя оценка ценности учтена.");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setNotice("Не удалось сохранить оценку ценности: " + (error?.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function sendValueDiscussion(event) {
    event?.preventDefault?.();
    if (!isAlbum) { setNotice("Обсуждения ценности доступны только на страницах альбомов."); return; }
    if (!currentUser) { setNotice("Войдите в аккаунт, чтобы участвовать в обсуждении."); return; }
    const body = discussionText.trim();
    if (body.length < 2) { setNotice("Напишите хотя бы два символа."); return; }
    if (!supabase) { setNotice("Подключение к базе пока не настроено."); return; }
    setDiscussionBusy(true); setNotice("");
    try {
      const { error } = await supabase.from("album_value_discussions").insert({
        album_id: item.id, user_id: currentUser.id, body
      });
      if (error) throw error;
      setDiscussionText("");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setNotice("Не удалось отправить сообщение: " + (error?.message || "ошибка"));
    } finally { setDiscussionBusy(false); }
  }

  async function togglePreference() {
    if (!isAlbum) return;
    if (!currentUser) { setNotice("Войдите в аккаунт, чтобы добавить альбом в предпочтения."); return; }
    if (!supabase) { setNotice("Подключение к базе пока не настроено."); return; }
    setPrefBusy(true);
    try {
      if (prefers) {
        const { error } = await supabase.from("release_preferences").delete().eq("album_id", item.id).eq("user_id", currentUser.id);
        if (error) throw error;
        setPrefers(false);
        setPrefCount((count) => Math.max(0, count - 1));
      } else {
        const { error } = await supabase.from("release_preferences").insert({ album_id: item.id, user_id: currentUser.id });
        if (error?.code === "23505") {
          setPrefers(true);
        } else {
          if (error) throw error;
          setPrefers(true);
          setPrefCount((count) => count + 1);
        }
      }
    } catch (error) {
      setNotice("Не удалось обновить предпочтения: " + (error?.message || "ошибка"));
    } finally {
      setPrefBusy(false);
    }
  }

  function clearDraft() {
    setTitle("");
    setBody("");
    setScores(EMPTY_SCORES);
    setNotice("Черновик очищен.");
    try { localStorage.removeItem(draftKey); } catch {}
  }

  function playRelease(event) {
    if (onPlayRelease) { onPlayRelease(event?.currentTarget || null); return; }
    if (tracks[0] && onOpenTrack) onOpenTrack(tracks[0]);
  }

  async function authenticate(mode) {
    if (!supabase) { setAuthMessage("Подключение к базе пока не настроено."); return; }
    if (!authEmail.trim() || !authPassword) { setAuthMessage("Укажите почту и пароль."); return; }
    if (mode === "signup" && authPassword.length < 8) { setAuthMessage("Пароль должен содержать не менее 8 символов."); return; }
    setAuthBusy(true); setAuthMessage("");
    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        setAuthMessage("Аккаунт создан. Подтвердите почту, затем войдите.");
      } else {
        setAuthOpen(false);
        setAuthPassword("");
      }
    } catch (error) {
      setAuthMessage(error?.message || "Не удалось выполнить вход.");
    } finally {
      setAuthBusy(false);
    }
  }

  const artist = item?.artist_name || item?.artist || "UNHEARD artist";
  const cover = item?.cover_url || "";
  const myRatingValue = Number(item?.average_score || 0);
  const shownReviewsAvg = stats.reviewsCount ? Math.round(stats.reviewsAvg) : 0;
  const shownRatingsAvg = Math.round(stats.ratingsAvg || (myRatingValue ? myRatingValue * 0.9 : 0));
  const isFavorite = favoriteIds.includes(String(item?.id));
  const dateValue = formatDate(item?.created_at);
  const releaseFormat = getReleaseFormat(item, isAlbum, tracks);
  const palette = Array.isArray(artworkColors) && artworkColors.length >= 4 ? artworkColors : ["#12000A", "#E63976", "#FF9770", "#FFECD1"];
  const paletteStyle = { "--rd-art-dark": palette[0], "--rd-art-mid": palette[1], "--rd-art-accent": palette[2], "--rd-art-light": palette[3] };

  return (
    <section className="release-detail-page rd-page" style={paletteStyle} aria-label={isAlbum ? "Страница альбома" : "Страница трека"}>
      <nav className="rd-crumbs glass3d" aria-label="Хлебные крошки">
        <button type="button" onClick={onBack}>Главная</button>
        <span>·</span>
        <span className="rd-crumbs-artist">{artist}</span>
        <span>·</span>
        <b>{item?.title}</b>
      </nav>

      <div className="rd-hero glass3d">
        <div className="rd-hero-art">
          {cover ? <img src={cover} alt={"Обложка: " + (item?.title || "")} /> : <span>{(item?.title || "UH").slice(0, 2).toUpperCase()}</span>}
          {item?.genre && <em className="rd-art-tag">{item.genre}</em>}
        </div>

        <div className="rd-hero-body">
          <div className="rd-hero-meta">
            <span className="rd-format-pill">{releaseFormat}</span>
            {item?.genre && <span className="rd-meta-chip">{item.genre}</span>}
            <span className="rd-meta-date">{dateValue}</span>
            {isAlbum && tracks.length > 0 && (
              <span className="rd-meta-count">{tracks.length} {scoreLabel(tracks.length, "трек", "трека", "треков")}</span>
            )}
          </div>

          <h1>{item?.title}</h1>

          <div className="rd-artist-row">
            <span className="rd-avatar">{(artist || "U").slice(0, 1).toUpperCase()}</span>
            <button
              type="button"
              className="rd-artist-link"
              onClick={() => item?.artist_id && onOpenArtist?.(item.artist_id)}
              disabled={!item?.artist_id || !onOpenArtist}
              aria-label={"Открыть профиль артиста " + artist}
            >
              <b>{artist}</b>
              <span>Профиль артиста <i aria-hidden="true">↗</i></span>
            </button>
          </div>

          {item?.description && <p className="rd-description">{item.description}</p>}
          {isAlbum && <p className="rd-prefs">{prefCount} в предпочтениях</p>}

          <div className="rd-hero-actions">
            {isAlbum ? (
              <button type="button" className="rd-btn rd-btn-ghost" disabled={prefBusy} onClick={togglePreference}>
                <PlusPersonIcon />
                {prefers ? "В предпочтениях" : "Добавить в предпочтения"}
              </button>
            ) : (
              <button type="button" className="rd-btn rd-btn-ghost" onClick={() => onToggleFavorite?.(item)}>
                {isFavorite ? "♥ В избранном" : "♡ В избранное"}
              </button>
            )}
            <button type="button" className={"rd-btn rd-btn-light" + (isPlayerOpen ? " is-open" : "")} onClick={playRelease} aria-expanded={isPlayerOpen} aria-controls="unheard-player-dock">
              <PlayIcon />
              Слушать
            </button>
          </div>
          {playbackError && <p className="rd-playback-error" role="status">{playbackError}</p>}

          <div className="rd-hero-stats">
            <span className="rd-stats-caption">Средний балл релиза</span>
            <div className="rd-stats-row">
              <div className="rd-stat">
                <span className="rd-stat-ring">{stats.reviewsCount ? shownReviewsAvg : "—"}</span>
                <div>
                  <b>С рецензиями</b>
                  <small>{stats.reviewsCount} {scoreLabel(stats.reviewsCount, "рецензия", "рецензии", "рецензий")}</small>
                </div>
              </div>
              <div className="rd-stat rd-stat-plain">
                <strong>{stats.ratingsCount || myRatingValue ? shownRatingsAvg : "—"}</strong>
                <div>
                  <b>Без рецензий</b>
                  <small>{stats.ratingsCount} {scoreLabel(stats.ratingsCount, "оценка", "оценки", "оценок")}</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isAlbum && (
        <div className="rd-value-strip glass3d">
          <span className="rd-value-icon" aria-hidden="true">◎</span>
          <div className="rd-value-copy">
            <b>{winner ? "Ценность альбома: " + winner.label : "Ценность альбому ещё не присвоена"}</b>
            <p>Ценность присваивается исходя из пяти критериев альбома: редкость, ценность, глубина, качество и влияние.</p>
            <div className="rd-levels">
              <span className="rd-levels-caption">Уровни ценности:</span>
              {VALUE_LEVELS.map((level) => (
                <span className={"rd-level" + (winner?.code === level.code ? " is-active" : "")} key={level.code}>
                  <i style={{ background: level.color }} />
                  {level.label}
                </span>
              ))}
            </div>
          </div>
          <div className="rd-value-actions">
            <button type="button" onClick={() => setTab("value")}>Что такое ценность</button>
            <button type="button" onClick={() => setBottomTab("value")}>Каталог ценности</button>
          </div>
        </div>
      )}

      <div className="rd-section-heading">
        <div>
          <p className="rd-section-eyebrow">COMMUNITY SCORE</p>
          <h2 className="rd-workspace-title">Оценка и рецензии</h2>
        </div>
        <span className="rd-scale-badge">90 POINT SCALE</span>
      </div>

      <div className="rd-workspace">
        <aside className="rd-aside">
          <div className="rd-rules glass3d">
            <div className="rd-rules-head"><WarningIcon /><b>Правила написания рецензий</b></div>
            <ul>
              <li>без мата</li>
              <li>без оскорблений</li>
              <li>без рекламы и ссылок</li>
              <li>без нейросетей, пишите самостоятельно</li>
              <li>содержательные</li>
            </ul>
          </div>

          {isAlbum && (
            <div className="rd-tracklist-card glass3d">
              <div className="rd-tracklist-head">
                <div>
                  <p>RELEASE TRACKLIST</p>
                  <h3>Треклист</h3>
                </div>
                <span>{String(tracks.length).padStart(2, "0")} TRACKS</span>
              </div>
              {tracks.length ? (
                <ol className="rd-tracklist">
                  {tracks.map((track, index) => (
                    <li key={track.id || index}>
                      <button type="button" className="rd-track-row" onClick={() => onOpenTrack?.(track)}>
                        <span className="rd-track-index">{String(index + 1).padStart(2, "0")}</span>
                        <b>{track.title || "Без названия"}</b>
                        <span className="rd-track-arrow" aria-hidden="true">↗</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rd-tracklist-empty">В этом релизе пока нет опубликованных треков.</p>
              )}
            </div>
          )}
        </aside>

        <div className="rd-main glass3d">
          <div className="rd-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "reviews"} className={tab === "reviews" ? "active" : ""} onClick={() => setTab("reviews")}>Рецензии</button>
            <button type="button" role="tab" aria-selected={tab === "score"} className={tab === "score" ? "active" : ""} onClick={() => setTab("score")}>Оценка без рецензии</button>
            {isAlbum && <button type="button" role="tab" aria-selected={tab === "value"} className={tab === "value" ? "active" : ""} onClick={() => setTab("value")}>Присвоение ценности</button>}
          </div>

          {!currentUser && (
            <div className="rd-login glass3d">
              <span className="rd-login-icon"><PencilIcon /></span>
              <div className="rd-login-copy">
                <b>Оценивать и рецензировать могут участники UNHEARD</b>
                <p>Войдите в аккаунт, чтобы оставить оценку, опубликовать рецензию и участвовать в жизни релиза.</p>
              </div>
              <button type="button" className="rd-login-btn" onClick={() => { setAuthMessage(""); setAuthOpen(true); }}>Войти</button>
            </div>
          )}

          {tab === "reviews" && (
            <div className="rd-editor glass3d">
              <div className="rd-criteria">
                {CRITERIA.map((criterion) => (
                  <Criterion
                    key={criterion.key}
                    label={criterion.label}
                    value={scores[criterion.key]}
                    onChange={(value) => setCriterion(criterion.key, value)}
                  />
                ))}
              </div>

              <input
                className="rd-input"
                maxLength={160}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Заголовок рецензии"
                aria-label="Заголовок рецензии"
              />

              <div className="rd-textarea-wrap">
                <textarea
                  value={body}
                  maxLength={REVIEW_MAX}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder={"Текст рецензии (от " + REVIEW_MIN + " до " + REVIEW_MAX + " символов)"}
                  aria-label="Текст рецензии"
                  rows={8}
                />
                <button type="button" className="rd-expand" onClick={() => setFullscreen(true)}>
                  <span aria-hidden="true">⤢</span> Во весь экран
                </button>
              </div>

              <div className="rd-editor-foot">
                <button type="button" className="rd-clear" onClick={clearDraft}>
                  <span aria-hidden="true">▤</span> Очистить черновик
                </button>
                <span className="rd-scale-hint"><i aria-hidden="true"><InfoIcon /></i> Критерии 90-балльной системы оценивания</span>
                <span className="rd-counter">{body.length}/{REVIEW_MAX}</span>
              </div>

              <div className="rd-publish-row">
                <div className="rd-total"><strong>{total}</strong><span>/90</span></div>
                <button type="button" className="rd-publish" onClick={publishReview} disabled={busy} aria-label="Опубликовать рецензию">
                  <CheckIcon />
                </button>
              </div>

              {hasMyReview && <p className="rd-notice">У вас уже есть рецензия на этот релиз — повторная публикация обновит её.</p>}
              {notice && <p className="rd-notice" role="status">{notice}</p>}
            </div>
          )}

          {tab === "score" && (
            <div className="rd-editor">
              <p className="rd-mode-hint">Оценка без текста. Учитывается в среднем балле релиза.</p>
              <div className="rd-criteria">
                {CRITERIA.map((criterion) => (
                  <Criterion
                    key={criterion.key}
                    label={criterion.label}
                    value={scores[criterion.key]}
                    onChange={(value) => setCriterion(criterion.key, value)}
                  />
                ))}
              </div>
              <div className="rd-publish-row">
                <div className="rd-total"><strong>{total}</strong><span>/90</span></div>
                <button type="button" className="rd-save" onClick={saveRating} disabled={busy}>
                  {busy ? "Сохраняем…" : "Сохранить оценку"}
                </button>
              </div>
              {notice && <p className="rd-notice" role="status">{notice}</p>}
            </div>
          )}

          {tab === "value" && isAlbum && (
            <div className="rd-editor rd-value-picker">
              <p className="rd-mode-hint">Оцени альбом по пяти критериям. Итоговый уровень рассчитывается автоматически по средневзвешенной оценке сообщества.</p>
              <div className="rd-value-criteria">
                {VALUE_CRITERIA.map(criterion => (
                  <div className="rd-value-criterion" key={criterion.key}>
                    <div className="rd-value-criterion-head"><b>{criterion.label}</b><span>Вес {criterion.weight}</span></div>
                    <Criterion label={criterion.label} value={valueScores[criterion.key]} onChange={value => setValueScores(current => ({ ...current, [criterion.key]: value }))} disabled={busy} />
                  </div>
                ))}
              </div>
              <div className="rd-value-formula">
                <b>Формула UNHEARD</b>
                <span>Редкость 15% · Ценность 20% · Глубина 20% · Качество 25% · Влияние 20%</span>
              </div>
              <div className="rd-value-foot">
                <span>{valueSummary ? valueSummary.votes + " голосов сообщества" : "Пока нет голосов"}{myValue ? " · твоя оценка сохранена" : ""}</span>
                <button type="button" className="rd-save" onClick={assignValue} disabled={busy}>
                  {busy ? "Сохраняем…" : myValue ? "Обновить оценку" : "Оценить ценность"}
                </button>
              </div>
              {notice && <p className="rd-notice" role="status">{notice}</p>}
            </div>
          )}

          <div className="rd-bottom-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={bottomTab === "reviews"} className={bottomTab === "reviews" ? "active" : ""} onClick={() => setBottomTab("reviews")}>Рецензии</button>
            {isAlbum && <button type="button" role="tab" aria-selected={bottomTab === "value"} className={bottomTab === "value" ? "active" : ""} onClick={() => setBottomTab("value")}>Расчёты и обсуждения ценности</button>}
          </div>

          {!isAlbum || bottomTab === "reviews" ? (
            <div className="rd-review-list">
              {loading && <p className="rd-empty">Загружаем рецензии…</p>}
              {!loading && !reviews.length && <p className="rd-empty">Пока нет рецензий. Станьте первым, кто оценит этот релиз.</p>}
              {reviews.map((review) => (
                <article className="rd-review glass3d" key={review.id}>
                  <header>
                    <button type="button" className="rd-review-profile" onClick={() => review.author?.id && onOpenReviewer?.(review.author)} disabled={!review.author?.id} aria-label={"Открыть профиль " + (review.author?.username || "UNHEARD user")}>
                      <span className="rd-review-ava">
                        {review.author?.avatar_url ? <img src={review.author.avatar_url} alt="" /> : (review.author?.username || "U").slice(0, 1).toUpperCase()}
                      </span>
                      <span className="rd-review-author">
                        <b>{review.author?.username || "UNHEARD user"}<ReviewerBadge badgeCode={review.author?.badge_code} iq={review.author?.iq} badgeCatalog={badgeCatalog}/></b>
                        <small>{review.author?.handle ? "@" + review.author.handle : formatDate(review.created_at)}</small>
                      </span>
                    </button>
                    <span className="rd-review-score">{review.total_score}/90</span>
                  </header>
                  {review.title && <h3>{review.title}</h3>}
                  <p>{review.body}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rd-review-list">
              <div className="rd-discussion">
                <h3>Расчёты и обсуждения ценности</h3>
                <p>Итог складывается из средних оценок сообщества: редкость 15%, ценность 20%, глубина 20%, качество 25% и влияние 20%. Каждый участник может изменить свой голос; повторные голоса не увеличивают количество участников.</p>
                <div className="rd-value-result">
                  <div><small>СРЕДНЯЯ ЦЕННОСТЬ СООБЩЕСТВА</small><strong>{valueSummary ? Number(valueSummary.score).toFixed(2) + "/10" : "—"}</strong></div>
                  <span>{valueSummary ? valueSummary.votes + " голосов" : "Ожидает первых оценок"}</span>
                  {winner && <b style={{ color: winner.color }}>{winner.label}</b>}
                </div>
                <div className="rd-value-breakdown">
                  {VALUE_CRITERIA.map(criterion => (
                    <div className="rd-value-breakdown-row" key={criterion.key}>
                      <span>{criterion.label} <small>{criterion.weight}</small></span>
                      <b>{valueSummary ? Number(valueSummary[criterion.key]).toFixed(1) : "—"}</b>
                    </div>
                  ))}
                </div>
                <div className="rd-value-summary">
                  {VALUE_LEVELS.map(level => (
                    <div className={"rd-value-summary-row" + (winner?.code === level.code ? " is-current" : "")} key={level.code}>
                      <i style={{ background: level.color }} />
                      <span>{level.label}</span>
                      <b>{level.range}</b>
                    </div>
                  ))}
                </div>
                <form className="rd-value-discussion-form" onSubmit={sendValueDiscussion}>
                  <textarea value={discussionText} maxLength={1500} onChange={event => setDiscussionText(event.target.value)} placeholder="Поделись аргументами: почему альбом заслуживает такой оценки?" />
                  <button type="submit" disabled={discussionBusy || discussionText.trim().length < 2}>{discussionBusy ? "Отправляем…" : "Отправить мнение"}</button>
                </form>
                <div className="rd-value-discussion-list">
                  {!valueDiscussions.length && <p className="rd-empty">Пока нет обсуждений. Начни разговор о ценности релиза.</p>}
                  {valueDiscussions.map(comment => (
                    <article className="rd-value-comment" key={comment.id}>
                      <button type="button" className="rd-value-comment-author" onClick={() => comment.author?.id && onOpenReviewer?.(comment.author)} disabled={!comment.author?.id}>
                        {comment.author?.avatar_url ? <img src={comment.author.avatar_url} alt="" /> : (comment.author?.username || "U").slice(0,1).toUpperCase()}
                        <span><b>{comment.author?.username || "UNHEARD user"}<ReviewerBadge badgeCode={comment.author?.badge_code} iq={comment.author?.iq} badgeCatalog={badgeCatalog}/></b><small>{comment.author?.handle ? "@" + comment.author.handle : formatDate(comment.created_at)}</small></span>
                      </button>
                      <p>{comment.body}</p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {isCeo && (
        <div className="rd-admin">
          {isAlbum ? (
            <button type="button" className="rd-admin-btn" onClick={onDeleteAlbum}>Удалить альбом</button>
          ) : (
            <button type="button" className="rd-admin-btn" onClick={onDeleteTrack}>Удалить трек</button>
          )}
        </div>
      )}

      {authOpen && (
        <div className="rd-auth-backdrop" role="dialog" aria-modal="true" aria-label="Вход в аккаунт" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <form className="rd-auth" onSubmit={(event) => { event.preventDefault(); authenticate("signin"); }}>
            <button type="button" className="rd-auth-close" onClick={() => setAuthOpen(false)} aria-label="Закрыть">×</button>
            <p className="rd-auth-eyebrow">UNHEARD ACCOUNT</p>
            <h2>Вход в аккаунт</h2>
            <p className="rd-auth-hint">Чтобы оценивать релизы и публиковать рецензии.</p>
            <label>Почта<input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label>Пароль<input type="password" autoComplete="current-password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="Не менее 8 символов" /></label>
            {authMessage && <p className="rd-auth-message" role="status">{authMessage}</p>}
            <div className="rd-auth-actions">
              <button type="submit" className="rd-auth-primary" disabled={authBusy}>{authBusy ? "Подождите…" : "Войти"}</button>
              <button type="button" className="rd-auth-secondary" disabled={authBusy} onClick={() => authenticate("signup")}>Регистрация</button>
            </div>
          </form>
        </div>
      )}

      {fullscreen && (
        <div className="rd-fullscreen" role="dialog" aria-modal="true" aria-label="Полноэкранный редактор рецензии">
          <div className="rd-fullscreen-head">
            <b>Рецензия · {item?.title}</b>
            <button type="button" onClick={() => setFullscreen(false)} aria-label="Закрыть">×</button>
          </div>
          <textarea
            autoFocus
            value={body}
            maxLength={REVIEW_MAX}
            onChange={(event) => setBody(event.target.value)}
            placeholder={"Текст рецензии (от " + REVIEW_MIN + " до " + REVIEW_MAX + " символов)"}
          />
          <div className="rd-fullscreen-foot">
            <span>{body.length}/{REVIEW_MAX}</span>
            <button type="button" className="rd-save" onClick={() => setFullscreen(false)}>Готово</button>
          </div>
        </div>
      )}
    </section>
  );
}
