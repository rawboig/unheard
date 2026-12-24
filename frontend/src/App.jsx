import { cloneElement, isValidElement, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
const MusicPlayerCard = lazy(() => import("@/components/ui/music-player-card").then((module) => ({ default: module.MusicPlayerCard })));
import { GlowCard } from "@/components/ui/spotlight-card";
import EffortSlider from "@/components/ui/effort-slider";
import MeshDriftBackground from "@/components/ui/mesh-drift-background";
import ReleaseDetailPage from "@/components/release-detail";
import { CometCard } from "@/components/ui/comet-card";
import PixelSwarmDropdown from "@/components/ui/pixel-swarm-dropdown";
import NotificationList from "@/components/ui/components-community-notification-list";
import SignIn from "@/components/ui/sign-in-3";
import StreamerDashboard from "@/components/streamer-dashboard";
import PublicStreamSession from "@/components/public-stream-session";


const DOM_TRANSLATION_STATE = {
  textOriginal: new WeakMap(),
  textApplied: new WeakMap(),
  attributeOriginal: new WeakMap(),
  attributeApplied: new WeakMap()
};

const DEFAULT_MESH_COLORS = ["#12000A", "#E63976", "#FF9770", "#FFECD1"];
const CATALOG_CACHE_KEY = "unheard-catalog-cache-v2";

function readCatalogCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY) || "null");
    if (!cached || !Array.isArray(cached.tracks) || !Array.isArray(cached.albums)) return null;
    const decorateTrack = (track) => ({
      ...track, cover_url: null, audio_signed_url: null, audio_signed_expires_at: 0,
      artist: (track.artist_name || "UNHEARD artist") + (track.feat ? " feat. " + track.feat : "")
    });
    return {
      tracks: cached.tracks.map(decorateTrack),
      albums: cached.albums.map((album) => ({
        ...album, tracks: (album.tracks || []).map(decorateTrack), cover_url: null
      }))
    };
  } catch { return null; }
}

function persistCatalogCache(tracks, albums) {
  try {
    const stripMedia = (track) => {
      const { cover_url, audio_signed_url, audio_signed_expires_at, ...stored } = track;
      return stored;
    };
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      tracks: tracks.slice(0, 300).map(stripMedia),
      albums: albums.slice(0, 100).map((album) => {
        const { album_tracks, ...storedAlbum } = album;
        return { ...stripMedia(storedAlbum), tracks: (album.tracks || []).map(stripMedia) };
      })
    }));
  } catch (error) { console.warn("UNHEARD catalog cache could not be saved:", error); }
}

const EN_UI = {
  "Профиль":"Profile","Выйти":"Sign out","Фон включён":"Background on","Фон выключен":"Background off",
  "Настройки фона":"Background settings","Сменить язык":"Switch language","Показывать фон":"Show background","Цвета фона":"Background colors",
  "Глубокая тьма":"Deep base","Розовый":"Rose","Коралловый":"Coral","Светлый":"Light",
  "Сбросить цвета":"Reset colors","Слушать":"Discover","Избранное":"Favorites","Топ":"Top",
  "подписчиков":"followers","подписок":"following","Профиль UNHEARD":"UNHEARD profile",
  "Почта":"Email","Пароль (от 8 символов)":"Password (8+ characters)","Войти":"Sign in",
  "Регистрация":"Create account","Подписчики":"Followers","Подписки":"Following",
  "Загружаем список…":"Loading list…","Участник UNHEARD":"UNHEARD member","Пока здесь никого нет.":"No one here yet.",
  "Студия артиста":"Artist studio","Загрузка":"Upload","Мои заявки":"My submissions","Модерация":"Moderation",
  "Аудиофайл · до 20 МБ":"Audio file · up to 20 MB","Название трека":"Track title","Исполнитель":"Artist",
  "Имя артиста":"Artist name","Feat. · совместный исполнитель":"Feat. · featured artist","Жанр":"Genre",
  "Например, Hip-hop":"For example, Hip-hop","Описание":"Description","Обложка · до 5 МБ":"Artwork · up to 5 MB",
  "Загружаем…":"Uploading…","Отправить на модерацию":"Submit for moderation",
  "Загрузка через Telegram":"Upload via Telegram","Привяжи Telegram и отправляй альбомы боту. Код действует 10 минут.":"Link Telegram and send albums to the bot. The code is valid for 10 minutes.",
  "Создаём код…":"Generating code…","Создать код привязки":"Create link code","Открыть бота →":"Open bot →",
  "Жанр не указан":"Genre not specified","На проверке":"Pending","Отклонён":"Rejected","Причина:":"Reason:",
  "Пока нет заявок на проверке или отклонённых заявок.":"No pending or rejected submissions yet.",
  "Причина отклонения":"Reason for rejection","Одобрить альбом":"Approve album","Отклонить альбом":"Reject album",
  "Без жанра":"No genre","Одобрить":"Approve","Отклонить":"Reject","Очередь модерации пуста.":"Moderation queue is empty.",
  "Назад к каталогу":"Back to catalog","Пока здесь ничего не написано.":"Nothing here yet.",
  "Редактировать профиль":"Edit profile","Подписаться":"Follow","Вы подписаны ✓":"Following ✓","релизов":"releases",
  "Максимальный уровень":"Maximum level","Портфолио":"Portfolio","Имя":"Name","Уникальный ID":"Unique ID",
  "О себе":"About","Аватар":"Avatar","Шапка":"Banner","Сохраняем…":"Saving…","Сохранить изменения":"Save changes",
  "Релизы с лучшими оценками сообщества.":"Community's highest-rated releases.",
  "Сохранённые тобой треки.":"Tracks you've saved.","Новые релизы независимых артистов.":"New releases from independent artists.",
  "РЕЛИЗОВ":"RELEASES","Треки":"Tracks","Альбомы":"Albums","Неделя":"Week","Месяц":"Month","Всё время":"All time",
  "Поиск треков, альбомов и артистов…":"Search tracks, albums and artists…","Фильтр по жанру":"Filter by genre",
  "Лучшие релизы":"Top releases","Твои треки":"Your tracks","Последние релизы":"Latest releases","РЕЗУЛЬТАТОВ":"RESULTS",
  "Загружаем музыку сообщества…":"Loading community music…","Ты ещё не добавил треки в избранное.":"You haven't added any tracks to favorites yet.",
  "Рейтинг появится после первых оценок сообщества.":"The ranking will appear after the community's first ratings.",
  "По этому запросу ничего не найдено.":"No results found for this search.","Пока нет опубликованных релизов.":"No published releases yet.",
  "АЛЬБОМ":"ALBUM","ТРЕК":"TRACK","В избранном":"In favorites","В избранное":"Add to favorites",
  "Удалить альбом":"Delete album","Удалить трек":"Delete track",
  "Прослушивание подтверждено — оценка открыта.":"Listening verified — rating unlocked.",
  "Аудиофайл пока недоступен.":"Audio file is not available yet.","МОЯ ОЦЕНКА":"MY RATING",
  "Оценить альбом целиком":"Rate the full album","Оценить трек":"Rate track",
  "Пять критериев · до 20 баллов за каждый.":"Five criteria · up to 20 points each.",
  "Текст":"Lyrics","Ритм":"Rhythm","Подача":"Delivery","Харизма":"Charisma","Атмосфера":"Atmosphere",
  "Твоя оценка":"Your score","Оценка откроется после 30 секунд реального прослушивания.":"Ratings unlock after 30 seconds of actual playback.",
  "Сохранить оценку":"Save rating","Сохраняем оценку…":"Saving rating…",
  "Оценка сохранена. Повторная отправка обновит её.":"Rating saved. Submitting again will update it.",
  "Войди в аккаунт, чтобы сохранить оценку.":"Sign in to save your rating.",
  "Сначала прослушай не менее 30 секунд трека.":"Listen to at least 30 seconds of the track first.",
  "Не удалось сохранить оценку: ":"Could not save rating: ","Войди в аккаунт, чтобы сохранять избранное.":"Sign in to save favorites.",
  "Не удалось обновить избранное: ":"Could not update favorites: ",
  "Укажи почту и пароль.":"Enter your email and password.",
  "Для регистрации пароль должен содержать не менее 8 символов.":"Your password must be at least 8 characters long.",
  "Аккаунт создан. Подтверди почту, затем войди.":"Account created. Confirm your email, then sign in.",
  "Вход выполнен.":"Signed in.","Ошибка авторизации.":"Authentication error.","Ты вышел из аккаунта.":"You have signed out.",
  "Профиль сохранён.":"Profile saved.","Выбери файл изображения.":"Choose an image file.",
  "Изображение должно быть не больше 8 МБ.":"Image must be no larger than 8 MB.",
  "Не удалось обработать изображение.":"Could not process the image.","Изображение профиля обновлено.":"Profile image updated.",
  "Не удалось загрузить изображение.":"Could not upload the image.","Сессия не подтверждена. Войди снова.":"Session not verified. Please sign in again.",
  "Сначала войди в аккаунт.":"Sign in first.",
  "Выбери аудиофайл.":"Choose an audio file.","Поддерживаются MP3, FLAC, WAV, M4A, AAC, OGG и OPUS.":"Supported formats: MP3, FLAC, WAV, M4A, AAC, OGG and OPUS.",
  "Аудиофайл больше 20 МБ.":"Audio file exceeds 20 MB.","Обложка должна быть изображением до 5 МБ.":"Artwork must be an image up to 5 MB.",
  "Заполни название и исполнителя.":"Enter a track title and artist.","Проверяем сессию…":"Verifying session…",
  "Загружаем аудио…":"Uploading audio…","Обрабатываем обложку…":"Processing artwork…",
  "Отправляем на модерацию…":"Submitting for moderation…",
  "Заявка отправлена. После одобрения трек появится в каталоге.":"Submission sent. The track will appear in the catalog after approval.",
  "Трек опубликован.":"Track published.","Трек отклонён.":"Track rejected.",
  "Альбом опубликован.":"Album published.","Альбом отклонён.":"Album rejected.",
  "Не удалось сохранить профиль.":"Could not save profile.","Загружаем портфолио…":"Loading portfolio…",
  "оценок":"ratings","Пока без оценок":"Not rated yet","Оценки":"Ratings",
  "Музыка, которую ещё не услышали.":"Music that hasn't been heard yet."
};


Object.assign(EN_UI, {
  "ПОДПИСКИ":"FOLLOWING","ПОДПИСЧИКИ":"FOLLOWERS","ПОДПИСАТЬСЯ":"FOLLOW",
  "ПОДПИСКА":"FOLLOWING","ПОДПИСЧИК":"FOLLOWER","ПОДПИСЧИКОВ":"FOLLOWERS",
  "ПОДПИСОК":"FOLLOWING","РЕЛИЗЫ":"RELEASES","РЕЙТИНГ":"RATING","ТОП":"TOP",
  "Подписка":"Following","Подписок":"Following",
  "Подписчиков":"Followers","Топ.":"Top.",
  "Все":"All","Артист":"Artist","Закрыть":"Close","Период рейтинга":"Rating period","Тип рейтинга":"Rating type",
  "Очистить поиск":"Clear search","♡ В избранное":"♡ Add to favorites","♥ В избранном":"♥ In favorites",
  "Неизвестная ошибка":"Unknown error","Трек удалён.":"Track deleted.","Альбом удалён.":"Album deleted.",
  "Уровень":"Level","УРОВЕНЬ ":"LEVEL ","треков":"tracks",
  "Войди в аккаунт, чтобы открыть студию.":"Sign in to open the artist studio.",
  
  
  "Имя профиля не может быть пустым.":"Profile name cannot be empty.",
  "Пользователь не найден.":"User not found.","Не удалось загрузить каталог.":"Could not load the catalog.",
  "Не удалось загрузить профиль.":"Could not load the profile.","Не удалось загрузить список.":"Could not load the list.",
  "Не удалось изменить подписку.":"Could not update the follow state.",
  "Не удалось обработать обложку.":"Could not process the artwork.",
  "База не подтвердила привязку аудио.":"The database did not confirm the audio attachment.",
  "База не подтвердила удаление. Проверь CEO-права и SQL-миграцию.":"The database did not confirm deletion. Check CEO permissions and the SQL migration.",
  "Не соответствует правилам публикации.":"Does not meet the publishing guidelines.",
  "Трек отправлен, но список заявок не обновился: ":"The track was submitted, but the submissions list did not refresh: ",
  "Не удалось изменить статус альбома: ":"Could not update album status: ",
  "Не удалось изменить статус: ":"Could not update status: ",
  "Не удалось загрузить профиль: ":"Could not load profile: ",
  "Не удалось загрузить список: ":"Could not load list: ",
  "Не удалось загрузить каталог: ":"Could not load catalog: ",
  "Не удалось удалить альбом: ":"Could not delete album: ",
  "Не удалось удалить трек: ":"Could not delete track: ",
  "Не удалось создать код Telegram: ":"Could not create Telegram code: ",
  "Не удалось отправить трек: ":"Could not submit the track: ",
  "Не удалось изменить подписку: ":"Could not update follow status: ",
  
  "Сервер не передал публичные настройки Supabase.":"The server did not provide public Supabase settings.",
  "Не удалось получить настройки сервера (HTTP ":"Could not get server settings (HTTP ",
  "удалено из базы, но файлы не удалены: ":"was deleted from the database, but the files were not removed: ",
  "Файлы в хранилище не удалены: ":"Storage files were not removed: ",
  "Подтверди почту, затем войди.":"Confirm your email, then sign in.",
  "До уровня ":"To level ",
  "Автоподбор из обложки":"Auto colors from artwork",
  "Цвета из текущей обложки":"Colors from current artwork",
  "Ручная палитра":"Manual palette",
  "Тёмный":"Dark","Тон 2":"Midtone 1","Тон 3":"Midtone 2",
  "Сбросить ручную палитру":"Reset manual palette"
});

Object.assign(EN_UI, {
  "Свернуть плеер":"Collapse player",
  "Не удалось подготовить следующий трек.":"Could not prepare the next track.",
  "Не удалось подготовить аудиофайл.":"Could not prepare the audio file.",
  "ТРЕКОВ":"TRACKS",
  "Рифмы / Образы":"Rhymes / Imagery",
  "Структура / Ритмика":"Structure / Rhythm",
  "Реализация стиля":"Style execution",
  "Индивидуальность / Харизма":"Originality / Charisma",
  "Атмосфера / Вайб":"Atmosphere / Vibe",
  "Скромный":"Modest",
  "Серебряный":"Silver",
  "Золотой":"Gold",
  "Изумрудный":"Emerald",
  "Сапфировый":"Sapphire",
  "Рубиновый":"Ruby",
  "Трек":"Track",
  "Сингл":"Single",
  "Двойной сингл":"Double single",
  "Альбом":"Album",
  "Релиз":"Release",
  "Проверенный артист":"Verified artist",
  "из 10":"out of 10",
  "Войдите в аккаунт, чтобы отправить рецензию.":"Sign in to submit a review.",
  "Подключение к базе пока не настроено.":"The database connection is not configured yet.",
  "Текст рецензии должен содержать не менее":"The review must contain at least",
  "символов.":"characters.",
  "Текст рецензии не должен превышать":"The review cannot exceed",
  "Рецензия опубликована.":"Review published.",
  "Не удалось опубликовать рецензию: ":"Could not publish the review: ",
  "ошибка":"error",
  "Войдите в аккаунт, чтобы сохранить оценку.":"Sign in to save your rating.",
  "Оценка откроется после 30 секунд прослушивания.":"Ratings unlock after 30 seconds of listening.",
  "Оценка сохранена:":"Rating saved:",
  
  "Войдите в аккаунт, чтобы присвоить ценность.":"Sign in to assign album value.",
  "Выберите уровень ценности.":"Choose a value tier.",
  "Ценность учтена.":"Album value recorded.",
  "Не удалось присвоить ценность: ":"Could not assign album value: ",
  "Войдите в аккаунт, чтобы добавить альбом в предпочтения.":"Sign in to add this album to your preferences.",
  "Не удалось обновить предпочтения: ":"Could not update preferences: ",
  "Черновик очищен.":"Draft cleared.",
  "Укажите почту и пароль.":"Enter your email and password.",
  "Пароль должен содержать не менее 8 символов.":"Your password must be at least 8 characters long.",
  "Аккаунт создан. Подтвердите почту, затем войдите.":"Account created. Confirm your email, then sign in.",
  "Не удалось выполнить вход.":"Could not sign in.",
  "Страница альбома":"Album page",
  "Страница трека":"Track page",
  "Хлебные крошки":"Breadcrumb navigation",
  "Главная":"Home",
  "Открыть профиль артиста":"Open artist profile",
  "в предпочтениях":"in preferences",
  "В предпочтениях":"In preferences",
  "Добавить в предпочтения":"Add to preferences",
  "Средний балл релиза":"Release average score",
  "С рецензиями":"With reviews",
  "Без рецензий":"Ratings only",
  "рецензия":"review",
  "рецензии":"reviews",
  "рецензий":"reviews",
  "оценка":"rating",
  "оценки":"ratings",
  "Ценность альбома: ":"Album value: ",
  "Ценность альбому ещё не присвоена":"No value has been assigned to this album yet",
  "Ценность присваивается исходя из пяти критериев альбома: редкость, ценность, глубина, качество и влияние.":"Album value is based on five criteria: rarity, worth, depth, quality, and influence.",
  "Уровни ценности:":"Value tiers:",
  "Что такое ценность":"About album value",
  "Каталог ценности":"Value catalog",
  "Оценка и рецензии":"Ratings & reviews",
  "Правила написания рецензий":"Review guidelines",
  "без мата":"No profanity",
  "без оскорблений":"No insults",
  "без рекламы и ссылок":"No advertising or links",
  "без нейросетей, пишите самостоятельно":"No AI-generated text; write it yourself",
  "содержательные":"Keep reviews substantive",
  "Треклист":"Tracklist",
  "Без названия":"Untitled",
  "В этом релизе пока нет опубликованных треков.":"This release has no published tracks yet.",
  "Рецензии":"Reviews",
  "Оценка без рецензии":"Rating without a review",
  "Присвоение ценности":"Assign album value",
  "Оценивать и рецензировать могут участники UNHEARD":"UNHEARD members can rate releases and write reviews",
  "Войдите в аккаунт, чтобы оставить оценку, опубликовать рецензию и участвовать в жизни релиза.":"Sign in to rate, publish a review, and take part in the release community.",
  
  "Заголовок рецензии":"Review title",
  "Текст рецензии":"Review text",
  "Во весь экран":"Fullscreen",
  "Очистить черновик":"Clear draft",
  "Критерии 90-балльной системы оценивания":"Criteria in the 90-point rating system",
  "Опубликовать рецензию":"Publish review",
  "У вас уже есть рецензия на этот релиз — повторная публикация обновит её.":"You already have a review for this release. Publishing again will update it.",
  "Оценка без текста. Учитывается в среднем балле релиза.":"A rating without a written review. It contributes to the release average.",
  "Присвойте альбому уровень ценности. Учитывается голос каждого участника.":"Assign a value tier to the album. Every member's vote counts.",
  "Присвоить ценность":"Assign value",
  "Расчёты и обсуждения ценности":"Value calculations and discussions",
  "Загружаем рецензии…":"Loading reviews…",
  "Вход в аккаунт":"Sign in to your account",
  
  "Чтобы оценивать релизы и публиковать рецензии.":"To rate releases and publish reviews.",
  
  "Пароль":"Password",
  "Не менее 8 символов":"At least 8 characters",
  "Подождите…":"Please wait…",
  "Полноэкранный редактор рецензии":"Full-screen review editor",
  "Код:":"Code:",
  "Модератор":"Moderator",
  "Куратор":"Curator",
  "Рецензент":"Reviewer",
  "Критик":"Critic",
  "Слушатель":"Listener",
  
  
  
  
  "Альбом удалён из базы, но файлы не удалены: ":"Album was removed from the database, but these files could not be deleted: ",
  
  
  "Не удалось загрузить рецензии: ":"Could not load reviews: ",
  "Войдите в аккаунт, чтобы реагировать.":"Sign in to react.",
  "Не удалось сохранить реакцию: ":"Could not save reaction: ",
  "Сначала войдите в аккаунт, чтобы открыть свой профиль.":"Sign in to open your profile.",
  
  
  
  "Назад":"Back",
  
  
  
  
  
  
  "трек":"track",
  "трека":"tracks",
  
  
  
  
  });

Object.assign(EN_UI, {
  "Удалить альбом «":"Delete album “",
  "» и все его треки? Это действие нельзя отменить.":"” and all its tracks? This action cannot be undone.",
  "Удалить трек «":"Delete track “",
  "» без возможности восстановления?":"” permanently? This action cannot be undone.",
  "Рецензия · ":"Review · ",
  "Профиль артиста ":"Artist profile ",
  "Открыть профиль артиста ":"Open artist profile ",
  "Удалить альбом ":"Delete album ",
  "Удалить трек ":"Delete track "
});
Object.assign(EN_UI, {
  "Включить звук":"Unmute",
  "Выключить звук":"Mute",
  "Громкость":"Volume",
  "из":"of"
});
Object.assign(EN_UI, {
  "← Назад к каталогу":"← Back to catalog",
  "@username или любой текст":"@username or any text",
  "Разделы UNHEARD":"UNHEARD sections",
  "Профиль артиста":"Artist profile",
  "мой голос":"my vote",
  "Пока нет рецензий. Станьте первым, кто оценит этот релиз.":"No reviews yet. Be the first to rate this release.",
  "Готово":"Done",
  "Всего голосов:":"Total votes:",
  "Ценность альбома складывается из пяти критериев: редкость, ценность, глубина, качество и влияние. Участники РЗТ присваивают уровень, а итоговый статус определяется голосами сообщества.":"Album value is based on five criteria: rarity, worth, depth, quality, and influence. UNHEARD members assign a tier, and the final status is determined by community votes."
});
Object.assign(EN_UI, {
  "Люди":"People","Поиск…":"Searching…","Пользователи не найдены.":"No users found.",
  "Поиск треков, альбомов, артистов и людей…":"Search tracks, albums, artists and people…",
  "Кадрирование аватара":"Crop avatar","Кадрирование шапки":"Crop banner","Масштаб":"Zoom",
  "По горизонтали":"Horizontal position","По вертикали":"Vertical position","Применить":"Apply",
  "Отмена":"Cancel","Общие тексты сайта":"Shared site copy","Редактор текстов":"Text editor",
  "Изменения сохраняются в базе и применяются у всех посетителей. Редактируй русскую и английскую версии отдельно.":"Changes are saved to the database and applied to all visitors. Edit Russian and English versions separately.",
  "Найти фразу или подпись…":"Find a phrase or label…","Русский":"Russian","Сохранить":"Save",
  "Текст не может быть пустым.":"Text cannot be empty.",
  "Доступно ":"Available "," системных фраз. Пользовательские названия треков, рецензии и биографии не изменяются.":" system phrases. User-generated track titles, reviews and bios are not changed.",
  "Редкость":"Rarity","Ценность":"Worth","Глубина":"Depth","Качество":"Quality","Влияние":"Influence",
  "Оценить ценность":"Rate value","Обновить оценку":"Update rating","Отправить мнение":"Post opinion",
  "Пока нет обсуждений. Начни разговор о ценности релиза.":"No discussion yet. Start the conversation about this release.",
  "Ожидает первых оценок":"Waiting for first ratings","голосов":"votes",
  "Оценка ценности учтена.":"Your value rating has been recorded.",
  "Поделись аргументами: почему альбом заслуживает такой оценки?":"Share your reasoning: why does this album deserve this score?",
  "Итоговый уровень рассчитывается автоматически по средневзвешенной оценке сообщества.":"The final tier is calculated automatically from the community's weighted average.",
  "Итог складывается из средних оценок сообщества: редкость 15%, ценность 20%, глубина 20%, качество 25% и влияние 20%. Каждый участник может изменить свой голос; повторные голоса не увеличивают количество участников.":"The final value is based on community averages: rarity 15%, worth 20%, depth 20%, quality 25%, and influence 20%. Each member can update their vote; repeat votes do not increase the member count.",
  "Значки профиля":"Profile badges","Твой баланс":"Your balance","Значок отображается рядом с ником в профиле и рецензиях. Часть значков открывается за накопленный IQ, остальные можно купить за IQ.":"A badge appears beside your name on your profile and reviews. Some badges unlock as you earn IQ; others can be purchased with IQ.",
  "Значок за уровень IQ отображается автоматически, если не выбран купленный.":"An IQ-level badge appears automatically unless you equip a purchased one.",
  "Купить":"Buy","Надеть":"Equip","Установлен":"Equipped","Снять значок":"Remove badge",
  "Значок куплен. Остаток: ":"Badge purchased. Remaining balance: ","Недостаточно IQ.":"Not enough IQ.",
  "Сначала получи этот значок.":"Unlock this badge first.",
  "Сигнал":"Signal","Орбита":"Orbit","Призма":"Prism","Комета":"Comet","Ореол":"Halo","Корона":"Crown","Пустота":"Void",
  "Первый знак присутствия в UNHEARD.":"Your first sign of presence in UNHEARD.",
  "Знак постоянного движения.":"A sign of steady momentum.",
  "Для тех, кто видит музыку под разными углами.":"For those who see music from different angles.",
  "Яркий след в сообществе.":"A bright trace in the community.",
  "Редкое оформление профиля.":"A rare profile style.",
  "Премиальный символ профиля.":"A premium profile symbol.",
  "Минималистичный знак для коллекционеров.":"A minimal mark for collectors.",
  "Как получать IQ":"How to earn IQ",
  "Заполненный профиль — +10 IQ один раз.":"Complete your profile — +10 IQ once.",
  "Первый одобренный релиз — +10 IQ один раз.":"Your first approved release — +10 IQ once.",
  "Опубликованная рецензия от 300 символов — +5 IQ на релиз.":"A published review of 300+ characters — +5 IQ per release.",
  "Одобренная экспертная рецензия — +15 IQ.":"An approved expert review — +15 IQ.",
  "Полезная реакция на экспертную рецензию — +5 IQ автору, один раз на рецензию.":"A helpful reaction to an expert review — +5 IQ to its author, once per review.",
  "Решение модерации — +5 IQ модератору.":"A moderation decision — +5 IQ to the moderator.",
  "Прослушивания и обычные оценки IQ не дают — так нельзя накручивать баланс.":"Listening and regular ratings do not earn IQ, preventing balance farming.",
  "У этого трека пока нет загруженного аудиофайла.":"This track does not have an uploaded audio file yet.",
  "В этом релизе пока нет доступных аудиофайлов.":"There are no playable audio files in this release yet.",
  "Загружаем релиз…":"Loading release…",
  "Не удалось найти этот релиз":"This release could not be found",
  "Подгружаем информацию о треке и его странице.":"Loading track information and its page.",
  "Возможно, релиз был удалён или ссылка устарела.":"The release may have been deleted or the link may be outdated.",
  "Вернуться в каталог":"Back to catalog",

});
const EN_UI_NORMALIZED = new Map(
  Object.entries(EN_UI).map(([source, translated]) => [source.toLocaleLowerCase("ru-RU"), translated])
);

function translateUiText(value, language, overrides = {}) {
  if (typeof value !== "string") return value;
  const trimmedValue = value.trim();
  const customCopy = overrides[value] || overrides[trimmedValue];
  if (customCopy) {
    const customText = language === "en" ? customCopy.en_text : customCopy.ru_text;
    if (typeof customText === "string" && customText.trim()) {
      const start = value.indexOf(trimmedValue);
      return value.slice(0, start) + customText + value.slice(start + trimmedValue.length);
    }
  }
  if (language !== "en") return value;
  if (Object.prototype.hasOwnProperty.call(EN_UI, value)) return EN_UI[value];
  let match = value.match(/^(\d+) оценок$/);
  if (match) return `${match[1]} ${Number(match[1]) === 1 ? "rating" : "ratings"}`;
  match = value.match(/^(\d+) РЕЗУЛЬТАТОВ$/);
  if (match) return `${match[1]} RESULTS`;
  match = value.match(/^(\d+) РЕЛИЗОВ$/);
  if (match) return `${match[1]} RELEASES`;
  match = value.match(/^Прослушано (\d+) из 30 секунд\.$/);
  if (match) return `Listened: ${match[1]} of 30 seconds.`;
  match = value.match(/^До уровня (\d+) · ([\d,]+) IQ$/);
  if (match) return `To level ${match[1]} · ${match[2]} IQ`;
  match = value.match(/^Обложка: (.+)$/);
  if (match) return `Cover: ${match[1]}`;
  if (value.startsWith("Не удалось сохранить оценку: ")) return "Could not save rating: " + value.slice("Не удалось сохранить оценку: ".length);
  const prefixes = [
    ["Не удалось опубликовать рецензию: ", "Could not publish the review: "],
    ["Не удалось присвоить ценность: ", "Could not assign album value: "],
    ["Не удалось обновить предпочтения: ", "Could not update preferences: "],
    ["Не удалось загрузить рецензии: ", "Could not load reviews: "],
    ["Не удалось сохранить реакцию: ", "Could not save reaction: "],
    ["Не удалось удалить альбом: ", "Could not delete album: "],
    ["Не удалось удалить трек: ", "Could not delete track: "],
    ["Не удалось изменить статус альбома: ", "Could not update album status: "],
    ["Не удалось изменить статус: ", "Could not update status: "],
    ["Не удалось создать код Telegram: ", "Could not create Telegram code: "],
    ["Не удалось отправить трек: ", "Could not submit track: "],
    ["Не удалось загрузить профиль: ", "Could not load profile: "],
    ["Не удалось загрузить список: ", "Could not load list: "],
    ["Не удалось загрузить каталог: ", "Could not load catalog: "],
    ["Не удалось изменить подписку: ", "Could not update follow status: "],
    ["Трек отправлен, но список заявок не обновился: ", "Track submitted, but the submissions list did not refresh: "],
    ["Не удалось получить настройки сервера (HTTP ", "Could not get server settings (HTTP "]
  ];
  for (const [prefix, translated] of prefixes) {
    if (value.startsWith(prefix)) return translated + value.slice(prefix.length);
  }
  if (value.startsWith("Не удалось обновить избранное: ")) return "Could not update favorites: " + value.slice("Не удалось обновить избранное: ".length);
  const trimmed = value.trim();
  if (trimmed) {
    const normalized = trimmed.toLocaleLowerCase("ru-RU");
    const translated = EN_UI_NORMALIZED.get(normalized);
    if (translated) {
      const start = value.indexOf(trimmed);
      return value.slice(0, start) + translated + value.slice(start + trimmed.length);
    }
  }
  if (value.startsWith("Удалить альбом «")) return value.replace(/^Удалить альбом «/, "Delete album “").replace(/» и все его треки\? Это действие нельзя отменить\.$/, "” and all its tracks? This action cannot be undone.");
  if (value.startsWith("Удалить трек «")) return value.replace(/^Удалить трек «/, "Delete track “").replace(/» без возможности восстановления\?$/, "” permanently? This action cannot be undone.");
  if (value.startsWith("Открыть профиль артиста ")) return "Open artist profile " + value.slice("Открыть профиль артиста ".length);
  if (value.startsWith("Удалить альбом ")) return "Delete album " + value.slice("Удалить альбом ".length);
  if (value.startsWith("Удалить трек ")) return "Delete track " + value.slice("Удалить трек ".length);
  if (value.startsWith("Рецензия · ")) return "Review · " + value.slice("Рецензия · ".length);
  match = value.match(/^Текст рецензии \(от (\d+) до (\d+) символов\)$/);
  if (match) return `Review text (from ${match[1]} to ${match[2]} characters)`;
  return value;
}

function localizeTree(node, language) {
  if (language !== "en") return node;
  if (typeof node === "string") return translateUiText(node, language);
  if (Array.isArray(node)) return node.map((child) => localizeTree(child, language));
  if (isValidElement(node)) {
    const nextProps = { ...node.props };
    ["placeholder", "aria-label", "title", "alt", "label"].forEach((key) => {
      if (typeof nextProps[key] === "string") nextProps[key] = translateUiText(nextProps[key], language);
    });
    return cloneElement(node, nextProps, localizeTree(node.props.children, language));
  }
  return node;
}


function extractArtworkPalette(image) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D context is unavailable");

  context.drawImage(image, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  const samples = [];
  for (let offset = 0; offset < pixels.length; offset += 16) {
    if (pixels[offset + 3] < 220) continue;
    samples.push([pixels[offset], pixels[offset + 1], pixels[offset + 2]]);
  }
  if (samples.length < 4) throw new Error("Not enough artwork pixels to build a palette");

  const luminance = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;
  const sorted = [...samples].sort((a, b) => luminance(a) - luminance(b));
  const quantiles = [0.06, 0.36, 0.68, 0.94];
  let centers = quantiles.map((quantile) => [...sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * quantile))]]);

  for (let iteration = 0; iteration < 9; iteration += 1) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const sample of samples) {
      let nearest = 0;
      let nearestDistance = Infinity;
      centers.forEach((center, index) => {
        const dr = sample[0] - center[0];
        const dg = sample[1] - center[1];
        const db = sample[2] - center[2];
        const distance = dr * dr * 0.9 + dg * dg * 1.15 + db * db;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = index;
        }
      });
      sums[nearest][0] += sample[0];
      sums[nearest][1] += sample[1];
      sums[nearest][2] += sample[2];
      sums[nearest][3] += 1;
    }
    centers = centers.map((center, index) => {
      const [r, g, b, count] = sums[index];
      return count ? [r / count, g / count, b / count] : center;
    });
  }

  const toHex = (value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
  return centers
    .sort((a, b) => luminance(a) - luminance(b))
    .map(([r, g, b]) => "#" + toHex(r) + toHex(g) + toHex(b).toUpperCase());
}

async function createSignedMediaMap(client, paths, label) {
  const uniquePaths = [...new Set((paths || []).filter(Boolean))];
  const signedByPath = new Map();
  for (let index = 0; index < uniquePaths.length; index += 40) {
    const batch = uniquePaths.slice(index, index + 40);
    let rows = [];
    try {
      const { data, error } = await client.storage.from("track-files").createSignedUrls(batch, 3600);
      if (error) console.warn("UNHEARD " + label + " signed URL batch:", error.message);
      rows = data || [];
    } catch (error) {
      console.warn("UNHEARD " + label + " signed URL batch failed:", error?.message || error);
    }
    for (const row of rows) {
      if (row?.path && row?.signedUrl) signedByPath.set(row.path, row.signedUrl);
      else if (row?.path && row?.error) console.warn("UNHEARD " + label + " URL unavailable:", row.path, row.error);
    }
    const missing = batch.filter((path) => !signedByPath.has(path));
    if (missing.length) {
      const fallbackRows = await Promise.all(missing.map(async (path) => {
        try {
          const { data, error } = await client.storage.from("track-files").createSignedUrl(path, 3600);
          if (error || !data?.signedUrl) {
            console.warn("UNHEARD " + label + " URL fallback failed:", path, error?.message || "No signed URL");
            return null;
          }
          return [path, data.signedUrl];
        } catch (error) {
          console.warn("UNHEARD " + label + " URL fallback failed:", path, error?.message || error);
          return null;
        }
      }));
      for (const entry of fallbackRows) if (entry) signedByPath.set(entry[0], entry[1]);
    }
  }
  return signedByPath;
}

const EARNED_IQ_BADGES = [
  { min: 100, label: "Signal", icon: "✦", color: "#bca2e8" },
  { min: 300, label: "Pulse", icon: "◈", color: "#91b9f4" },
  { min: 600, label: "Resonance", icon: "◆", color: "#e5c16e" },
  { min: 1000, label: "Orbit", icon: "✧", color: "#85d6c6" },
  { min: 2000, label: "Eclipse", icon: "◉", color: "#e89cb9" },
  { min: 4000, label: "Nova", icon: "✺", color: "#b6a5ff" },
  { min: 7000, label: "Icon", icon: "♛", color: "#f0ca7d" },
  { min: 12000, label: "Legend", icon: "⬡", color: "#8fd8ed" },
  { min: 20000, label: "UNHEARD", icon: "✹", color: "#e7d4ff" }
];

function ProfileBadge({ badgeCode, iq, badgeCatalog = [] }) {
  const purchased = badgeCode ? badgeCatalog.find(item => item.code === badgeCode) : null;
  const earned = [...EARNED_IQ_BADGES].reverse().find(item => Number(iq || 0) >= item.min);
  const badge = purchased || earned;
  if (!badge) return null;
  return <span className="unheard-profile-badge" title={badge.label} aria-label={badge.label} style={{ "--profile-badge-color": badge.color }}>{badge.icon}</span>;
}

function getProfileCropLayout(sourceWidth, sourceHeight, targetWidth, targetHeight, crop = {}) {
  const width = Number(sourceWidth);
  const height = Number(sourceHeight);
  if (!width || !height || !targetWidth || !targetHeight) return null;

  const zoom = Math.max(1, Math.min(3, Number(crop.zoom) || 1));
  const x = Math.max(0, Math.min(100, Number(crop.x ?? 50)));
  const y = Math.max(0, Math.min(100, Number(crop.y ?? 50)));
  const scale = Math.max(targetWidth / width, targetHeight / height) * zoom;
  const drawWidth = width * scale;
  const drawHeight = height * scale;

  return {
    drawWidth,
    drawHeight,
    dx: (targetWidth - drawWidth) * (x / 100),
    dy: (targetHeight - drawHeight) * (y / 100),
    x,
    y
  };
}

function getCropPreviewStyle(cropImage, zoom, x, y) {
  const targetWidth = cropImage?.kind === "avatar" ? 1000 : 2000;
  const targetHeight = cropImage?.kind === "avatar" ? 1000 : 500;
  const layout = getProfileCropLayout(
    cropImage?.naturalWidth,
    cropImage?.naturalHeight,
    targetWidth,
    targetHeight,
    { zoom, x: x * 100, y: y * 100 }
  );
  if (!layout || !cropImage?.url) return { backgroundImage: "none" };

  return {
    backgroundImage: `url("${cropImage.url}")`,
    backgroundSize: `${(layout.drawWidth / targetWidth) * 100}% ${(layout.drawHeight / targetHeight) * 100}%`,
    backgroundPosition: `${layout.x}% ${layout.y}%`,
    backgroundRepeat: "no-repeat"
  };
}

function Cover({ src, title, className = "", priority = false }) {
  return (
    <div className={`artwork ${className}`}>
      {src ? <img src={src} alt={`Обложка: ${title}`} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding={priority ? "sync" : "async"} /> : <span>{(title || "UH").slice(0, 2).toUpperCase()}</span>}
    </div>
  );
}

function slugifyRelease(value) {
  const transliteration = {
    а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"yo",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",
    н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sch",
    ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"
  };
  return Array.from(String(value || "release").toLowerCase())
    .map((char) => transliteration[char] ?? char)
    .join("")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "release";
}

function getReleasePath(item, kind, collection = []) {
  const slug = slugifyRelease(item?.title);
  const duplicates = collection.filter((release) => slugifyRelease(release.title) === slug);
  const suffix = duplicates.length > 1 ? "--" + String(item?.id || "").slice(0, 8).toLowerCase() : "";
  return "/" + kind + "/" + slug + suffix;
}

function OwnerCrown() {
  return (
    <svg className="owner-crown" viewBox="0 0 20 16" aria-hidden="true" focusable="false">
      <path d="M2 4.2 5.6 7.1 9.9 1.5l4.4 5.6L18 4.2l-1.6 9.3H3.6L2 4.2Z" fill="currentColor" />
      <path d="M4.2 15h11.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ReleaseCard({ item, album, onOpen, isCeo = false, onDelete, language = "ru" }) {
  const score = Number(item._periodAverage ?? item.average_score ?? 0);
  const count = Number(item._periodCount ?? item.rating_count ?? 0);
  return (
    <div className="release-card-shell">
      <GlowCard
        customSize
        width="100%"
        glowColor={album ? "purple" : "blue"}
        className="spotlight-release-card"
      >
        <button className={`release-card glass3d ${album ? "album-card" : ""}`} onClick={() => onOpen(item)} type="button">
          <div className="card-art-wrap">
            {album && <><span className="album-back album-back-one" /><span className="album-back album-back-two" /></>}
            <Cover src={item.cover_url} title={item.title} />
            {album && <span className="album-stamp">{language === "en" ? "ALBUM" : "АЛЬБОМ"} · {item.tracks?.length || 0} {language === "en" ? "TRACKS" : "ТРЕКОВ"}</span>}
          </div>
          <div className="card-copy">
            <div className="card-info-row">
              <div className="card-text-stack">
                <h2>{item.title}</h2>
                <p className="card-artist">{item.artist_name || item.artist || "UNHEARD artist"}{item.feat ? ` feat. ${item.feat}` : ""}</p>
              </div>
              <div className="card-score-column">
                <span className={`card-score ${count ? "has-score" : ""}`}>{count ? score.toFixed(1) : "—"}</span>
              </div>
            </div>
            <div className="card-meta">
              <span>{album ? (language === "en" ? "ALBUM" : "АЛЬБОМ") : item.genre || (language === "en" ? "TRACK" : "ТРЕК")}</span>
              <span>{count ? `${count} ${language === "en" ? (count === 1 ? "rating" : "ratings") : "оценок"}` : (language === "en" ? "Not rated yet" : "Пока без оценок")}</span>
            </div>
          </div>
        </button>
      </GlowCard>
    {album && isCeo && <button type="button" className="release-card-delete" title="Удалить альбом" aria-label={`Удалить альбом ${item.title}`} onClick={(event) => { event.preventDefault(); event.stopPropagation(); onDelete?.(item); }}>×</button>}
    </div>
  );
}

export default function App() {
  const [supabase, setSupabase] = useState(null);
  const [siteCopyOverrides, setSiteCopyOverrides] = useState({});
  const [siteCopyDrafts, setSiteCopyDrafts] = useState({});
  const [siteCopyEditorOpen, setSiteCopyEditorOpen] = useState(false);
  const [siteCopySearch, setSiteCopySearch] = useState("");
  const [siteCopySaving, setSiteCopySaving] = useState("");
  const [badgeCatalog, setBadgeCatalog] = useState([]);
  const [ownedBadges, setOwnedBadges] = useState([]);
  const [badgeStoreOpen, setBadgeStoreOpen] = useState(false);
  const [badgeBusy, setBadgeBusy] = useState("");
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem("unheard-language") === "en" ? "en" : "ru"; }
    catch { return "ru"; }
  });
  const [backgroundEnabled, setBackgroundEnabled] = useState(() => {
    try { return localStorage.getItem("unheard-mesh-enabled") !== "false"; }
    catch { return true; }
  });
  const [backgroundColors, setBackgroundColors] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("unheard-mesh-colors") || "null");
      return Array.isArray(saved) && saved.length === 4 && saved.every((color) => /^#[0-9a-f]{6}$/i.test(color))
        ? saved : DEFAULT_MESH_COLORS;
    } catch { return DEFAULT_MESH_COLORS; }
  });
  const [backgroundAutoColors, setBackgroundAutoColors] = useState(() => {
    try { return localStorage.getItem("unheard-mesh-auto-colors") !== "false"; }
    catch { return true; }
  });
  const [artworkColors, setArtworkColors] = useState(DEFAULT_MESH_COLORS);
  const [backgroundSettingsOpen, setBackgroundSettingsOpen] = useState(false);

  useEffect(() => {
    const syncPath = () => {
      const path = window.location.pathname;
      setRoutePath(path);
      const isAuthPath = ["/login", "/sign-up", "/reset-password"].includes(path);
      setAuthPageOpen(isAuthPath);
      if (path === "/sign-up") setAuthMode("signup");
      else if (path === "/reset-password") setAuthMode("recovery");
      else if (path === "/login") setAuthMode("signin");
    };
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);

  function navigateRelease(item, kind) {
    if (!item?.id) return;
    const collection = kind === "album" ? albums : tracks;
    const nextPath = getReleasePath(item, kind, collection);
    setReleaseRouteStatus("idle");
    setSelected({ ...item, kind });
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ unheardRelease: true }, "", nextPath);
    }
    setRoutePath(window.location.pathname);
  }

  function returnToCatalog() {
    window.history.pushState(null, "", "/");
    setRoutePath("/");
    setSelected(null);
    setPlayerDockAnchorElement(null);
    setPlayerDockPosition(null);
  }

  useEffect(() => {
    void import("@/components/ui/music-player-card").catch((error) => {
      console.warn("UNHEARD player chunk preload failed:", error);
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem("unheard-language", language); } catch {}

    const root = document.body;
    if (!root) return undefined;
    const translatableAttributes = ["aria-label", "aria-description", "title", "placeholder", "alt", "data-tooltip"];

    const translateTextNode = (node) => {
      if (!node || node.nodeType !== Node.TEXT_NODE) return;
      const parent = node.parentElement;
      if (!parent || parent.closest('.streamer-page,script,style,textarea,input,[contenteditable="true"],.rd-crumbs-artist,.rd-crumbs > b,.rd-hero h1,.rd-artist-link b,.rd-track-row b,.rd-description,.rd-review-body,.rd-review-author,.rd-review p,.rd-review h3,.social-user strong,.studio-submission > strong,.studio-track-line,.card-text-stack h2,.card-artist,.artist-main h1,.artist-main p,.artist-bio,.rd-meta-chip,.rd-art-tag')) return;

      const current = node.nodeValue || "";
      let source = DOM_TRANSLATION_STATE.textOriginal.get(node);
      if (source === undefined || DOM_TRANSLATION_STATE.textApplied.get(node) !== current) {
        source = current;
        DOM_TRANSLATION_STATE.textOriginal.set(node, source);
      }
      const translated = translateUiText(source, language, siteCopyOverrides);
      if (translated !== current) {
        DOM_TRANSLATION_STATE.textApplied.set(node, translated);
        node.nodeValue = translated;
      } else {
        DOM_TRANSLATION_STATE.textApplied.set(node, current);
      }
    };

    const translateElement = (element) => {
      if (!element || element.nodeType !== Node.ELEMENT_NODE || element.closest(".streamer-page")) return;
      let originals = DOM_TRANSLATION_STATE.attributeOriginal.get(element);
      let applied = DOM_TRANSLATION_STATE.attributeApplied.get(element);
      if (!originals) {
        originals = new Map();
        DOM_TRANSLATION_STATE.attributeOriginal.set(element, originals);
      }
      if (!applied) {
        applied = new Map();
        DOM_TRANSLATION_STATE.attributeApplied.set(element, applied);
      }
      translatableAttributes.forEach((attribute) => {
        if (!element.hasAttribute(attribute)) return;
        const current = element.getAttribute(attribute) || "";
        let source = originals.get(attribute);
        if (source === undefined || applied.get(attribute) !== current) {
          source = current;
          originals.set(attribute, source);
        }
        const translated = translateUiText(source, language, siteCopyOverrides);
        if (translated !== current) element.setAttribute(attribute, translated);
        applied.set(attribute, translated);
      });
    };

    const translateSubtree = (node) => {
      if (!node) return;
      if (node.nodeType === Node.TEXT_NODE) {
        translateTextNode(node);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
      if (node.nodeType === Node.ELEMENT_NODE) translateElement(node);
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_ALL);
      let current;
      while ((current = walker.nextNode())) {
        if (current.nodeType === Node.TEXT_NODE) translateTextNode(current);
        else if (current.nodeType === Node.ELEMENT_NODE) translateElement(current);
      }
    };

    translateSubtree(root);
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === "characterData") translateTextNode(mutation.target);
        else if (mutation.type === "attributes") translateElement(mutation.target);
        else mutation.addedNodes.forEach(translateSubtree);
      });
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: translatableAttributes
    });
    return () => observer.disconnect();
  }, [language, siteCopyOverrides]);
  useEffect(() => {
    try {
      localStorage.setItem("unheard-mesh-enabled", String(backgroundEnabled));
      localStorage.setItem("unheard-mesh-colors", JSON.stringify(backgroundColors));
      localStorage.setItem("unheard-mesh-auto-colors", String(backgroundAutoColors));
    } catch {}
  }, [backgroundEnabled, backgroundColors, backgroundAutoColors]);

  const [cachedCatalog] = useState(readCatalogCache);
  const [tracks, setTracks] = useState(() => cachedCatalog?.tracks || []);
  const [albums, setAlbums] = useState(() => cachedCatalog?.albums || []);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("Все");
  const [activeView, setActiveView] = useState("discover");
  const [topType, setTopType] = useState("tracks");
  const [topPeriod, setTopPeriod] = useState("week");
  const [topRatingStats, setTopRatingStats] = useState({ tracks: {}, albums: {} });
  const [topStatsRefresh, setTopStatsRefresh] = useState(0);
  const [loading, setLoading] = useState(() => !cachedCatalog);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [routePath, setRoutePath] = useState(() => window.location.pathname);
  const [releaseRouteStatus, setReleaseRouteStatus] = useState("idle");

  useEffect(() => {
    const match = routePath.match(/^\/(album|track)\/([^/]+)\/?$/i);
    if (!match) {
      setReleaseRouteStatus("idle");
      setSelected(null);
      return;
    }
    const kind = match[1].toLowerCase();
    const source = kind === "album" ? albums : tracks;
    const idSuffix = match[2].match(/--([a-f0-9]{8})$/i)?.[1];
    const routeSlug = match[2].replace(/--[a-f0-9]{8}$/i, "").toLowerCase();
    const matchesRoute = (release) => {
      if (!release) return false;
      if (idSuffix && String(release.id || "").toLowerCase().startsWith(idSuffix.toLowerCase())) return true;
      return slugifyRelease(release.title) === routeSlug;
    };
    const item = source.find(matchesRoute) || (kind === "track"
      ? albums.flatMap((album) => Array.isArray(album.tracks) ? album.tracks : []).find(matchesRoute)
      : null);
    if (!item) {
      setReleaseRouteStatus(loading ? "loading" : "missing");
      return;
    }
    setReleaseRouteStatus("idle");
    setSelected((current) => {
      if (!current || current.kind !== kind || String(current.id) !== String(item.id)) {
        return { ...item, kind };
      }
      return { ...current, ...item, kind, audioUrl: current.audioUrl || item.audio_signed_url || "" };
    });
  }, [routePath, albums, tracks, loading]);
  const [playerTrack, setPlayerTrack] = useState(null);
  const [playerQueue, setPlayerQueue] = useState([]);
  const [playerIndex, setPlayerIndex] = useState(0);
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [playerMountKey, setPlayerMountKey] = useState(0);
  const [playerDockOpen, setPlayerDockOpen] = useState(false);
  const [playerDockAnchorElement, setPlayerDockAnchorElement] = useState(null);
  const [playerDockPosition, setPlayerDockPosition] = useState(null);
  const lastPlaybackPosition = useRef(null);
  const listenedMilliseconds = useRef(0);
  const queuePrefetchEpoch = useRef(0);
  const queuePrefetchInFlight = useRef(new Set());
  const [listenedSeconds, setListenedSeconds] = useState(0);
  const [listenUnlocked, setListenUnlocked] = useState(false);
  const [ratingValues, setRatingValues] = useState([10, 10, 10, 10, 10]);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState("");
  const [releaseReviews, setReleaseReviews] = useState([]);
  const [reviewReactions, setReviewReactions] = useState({});
  const [reviewType, setReviewType] = useState("ordinary");
  const [ordinaryReviewTitle, setOrdinaryReviewTitle] = useState("");
  const [ordinaryReviewBody, setOrdinaryReviewBody] = useState("");
  const [expertReviewFields, setExpertReviewFields] = useState({ first_impression:"", sound_instrumental:"", vocals_performance:"", strengths:"", improvements:"", overall_opinion:"" });
  const [expertReviewPermission, setExpertReviewPermission] = useState(false);
  const [reviewsBusy, setReviewsBusy] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authPageOpen, setAuthPageOpen] = useState(() => ["/login", "/sign-up", "/reset-password"].includes(window.location.pathname));
  const authReturnPath = useRef("/");
  const [authMode, setAuthMode] = useState(() => window.location.pathname === "/sign-up" ? "signup" : window.location.pathname === "/reset-password" ? "recovery" : "signin");
  const [peopleResults, setPeopleResults] = useState([]);
  const [peopleBusy, setPeopleBusy] = useState(false);
  const [cropImage, setCropImage] = useState(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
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
  const canWriteExpertReview = !!expertReviewPermission && !!profile?.roles?.includes("reviewer");

  useEffect(() => {
    let active = true;
    async function loadExpertPermission() {
      if (!supabase || !currentUser || !profile?.roles?.includes("reviewer")) {
        setExpertReviewPermission(false);
        return;
      }
      const { data, error } = await supabase.from("expert_review_permissions").select("active").eq("user_id", currentUser.id).maybeSingle();
      if (active) setExpertReviewPermission(!error && data?.active === true);
    }
    void loadExpertPermission();
    return () => { active = false; };
  }, [supabase, currentUser?.id, profile?.roles?.join("|")]);

  useEffect(() => {
    let active = true;
    async function loadReleaseReviews() {
      if (!supabase || !selected?.id) { setReleaseReviews([]); setReviewReactions({}); return; }
      const targetColumn = selected.kind === "album" ? "album_id" : "track_id";
      const { data, error } = await supabase.from("reviews")
        .select("*, author:profiles!reviews_reviewer_id_fkey(username,avatar_url)")
        .eq(targetColumn, selected.id).eq("status", "published")
        .order("created_at", { ascending: false }).limit(50);
      if (!active) return;
      if (error) { setReviewMessage("Не удалось загрузить рецензии: " + error.message); return; }
      const rows = data || [];
      setReleaseReviews(rows);
      const expertIds = rows.filter((row) => row.review_type === "expert").map((row) => row.id);
      if (!expertIds.length) { setReviewReactions({}); return; }
      const { data: reactions, error: reactionError } = await supabase.from("review_reactions")
        .select("review_id,user_id,reaction_type").in("review_id", expertIds);
      if (!active) return;
      if (reactionError) { setReviewReactions({}); return; }
      const grouped = {};
      (reactions || []).forEach((reaction) => {
        if (!grouped[reaction.review_id]) grouped[reaction.review_id] = { counts:{}, mine:null };
        grouped[reaction.review_id].counts[reaction.reaction_type] = (grouped[reaction.review_id].counts[reaction.reaction_type] || 0) + 1;
        if (reaction.user_id === currentUser?.id) grouped[reaction.review_id].mine = reaction.reaction_type;
      });
      setReviewReactions(grouped);
    }
    void loadReleaseReviews();
    return () => { active = false; };
  }, [supabase, selected?.id, selected?.kind, currentUser?.id]);

  const musicPlayerTracks = useMemo(() => playerQueue.map((track) => ({
    id: String(track.id),
    title: track.title || "Untitled",
    artist: track.artist_name || track.artist || "UNHEARD artist",
    cover: track.cover_url || "",
    src: track.audio_signed_url || "",
    duration: Number(track.duration || 0)
  })), [playerQueue]);

  useEffect(() => {
    const source = playerDockOpen && playerTrack?.cover_url ? playerTrack.cover_url : (selected?.cover_url || playerTrack?.cover_url);
    let active = true;
    if (!source) {
      setArtworkColors(DEFAULT_MESH_COLORS);
      return undefined;
    }

    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      if (!active) return;
      try {
        setArtworkColors(extractArtworkPalette(image));
      } catch (error) {
        console.warn("UNHEARD: artwork palette extraction failed", error);
        setArtworkColors(DEFAULT_MESH_COLORS);
      }
    };
    image.onerror = () => {
      if (active) {
        console.warn("UNHEARD: artwork could not be loaded for palette extraction");
        setArtworkColors(DEFAULT_MESH_COLORS);
      }
    };
    image.src = source;

    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [selected?.cover_url, playerTrack?.cover_url, playerDockOpen]);

  useEffect(() => {
    if (!playerDockOpen || !playerDockAnchorElement) {
      setPlayerDockPosition(null);
      return undefined;
    }

    let frame = 0;
    const updatePosition = () => {
      const anchor = playerDockAnchorElement;
      if (!anchor?.isConnected) {
        setPlayerDockOpen(false);
        setPlayerDockAnchorElement(null);
        setPlayerDockPosition(null);
        return;
      }

      if (window.innerWidth <= 760) {
        setPlayerDockPosition({ top: 0, left: 0, side: "mobile" });
        return;
      }

      const margin = 14;
      const gap = 18;
      const width = Math.min(380, window.innerWidth - margin * 2);
      const height = Math.min(390, window.innerHeight - margin * 2);
      const rect = anchor.getBoundingClientRect();
      let left = rect.right + gap;
      let side = "right";

      if (left + width > window.innerWidth - margin) {
        left = rect.left - width - gap;
        side = "left";
      }
      if (left < margin) {
        left = Math.max(margin, Math.min(window.innerWidth - width - margin, rect.right + gap));
        side = "right";
      }

      const top = Math.max(
        margin,
        Math.min(window.innerHeight - height - margin, rect.top + rect.height / 2 - height / 2)
      );
      const next = { top: Math.round(top), left: Math.round(left), side };
      setPlayerDockPosition((current) => (
        current && current.top === next.top && current.left === next.left && current.side === next.side
          ? current
          : next
      ));
    };

    const schedulePosition = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePosition();
      });
    };

    updatePosition();
    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", schedulePosition, true);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
    };
  }, [playerDockOpen, playerDockAnchorElement]);




  useEffect(() => {
    let alive = true;
    let authSubscription = null;

    async function boot() {
      try {
        const [supabaseModule, response] = await Promise.all([
          import("@supabase/supabase-js"),
          fetch("/api/config", { cache: "force-cache" })
        ]);
        if (!response.ok) throw new Error("Не удалось получить настройки сервера (HTTP " + response.status + ").");
        const config = await response.json();
        if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error("Сервер не передал публичные настройки Supabase.");

        const client = supabaseModule.createClient(config.supabaseUrl, config.supabasePublishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage },
          realtime: { params: { eventsPerSecond: 10 } }
        });
        if (!alive) return;
        setSupabase(client);
        client.from("site_content").select("copy_key,ru_text,en_text").then(({ data, error }) => {
          if (!alive) return;
          if (error) {
            console.warn("UNHEARD shared site copy is unavailable:", error.message);
            return;
          }
          const next = Object.fromEntries((data || []).map(row => [row.copy_key, { ru_text: row.ru_text, en_text: row.en_text }]));
          setSiteCopyOverrides(next);
          setSiteCopyDrafts(next);
        }).catch(error => console.warn("UNHEARD shared site copy:", error));

        let profileRequestVersion = 0;
        const loadOwnProfile = (user) => {
          if (!user?.id) {
            profileRequestVersion += 1;
            setProfile(null);
            return;
          }
          const requestVersion = ++profileRequestVersion;
          // Profile data is secondary: never hold the catalogue behind it.
          queueMicrotask(() => {
            client.from("profiles")
              .select("id,username,handle,bio,avatar_url,banner_url,iq,roles,badge_code")
              .eq("id", user.id)
              .maybeSingle()
              .then(({ data, error }) => {
                if (!alive || requestVersion !== profileRequestVersion) return;
                if (error) {
                  console.warn("UNHEARD profile refresh:", error.message);
                  return;
                }
                setProfile(data || null);
              })
              .catch((error) => {
                if (alive && requestVersion === profileRequestVersion) {
                  console.warn("UNHEARD profile refresh:", error);
                }
              });
          });
        };

        const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
          const user = session?.user || null;
          if (!alive) return;
          if (_event === "PASSWORD_RECOVERY") {
            authReturnPath.current = "/";
            setAuthMode("recovery");
            setAuthPageOpen(true);
            if (window.location.pathname !== "/reset-password") {
              window.history.replaceState({ unheardAuth: true }, "", "/reset-password");
            }
            setRoutePath("/reset-password");
          }
          setCurrentUser(user);
          if (!user) {
            loadOwnProfile(null);
          } else {
            setProfile((current) => current?.id === user.id ? current : null);
            loadOwnProfile(user);
          }
        });
        authSubscription = authListener?.subscription || null;

        const [trackResult, albumResult] = await Promise.all([
          client.from("tracks")
            .select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
            .eq("status", "approved").not("audio_path", "is", null)
            .order("created_at", { ascending: false }),
          client.from("albums")
            .select("id,artist_id,title,artist_name,description,release_type,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))")
            .eq("status", "approved").order("created_at", { ascending: false })
        ]);

        if (trackResult.error) throw trackResult.error;
        if (albumResult.error) throw albumResult.error;
        const rawTracks = trackResult.data || [];
        const rawAlbums = (albumResult.data || []).map((album) => ({
          ...album,
          tracks: (album.album_tracks || []).sort((a, b) => a.position - b.position).map((row) => row.tracks).filter(Boolean)
        }));
        const decorateTrack = (row) => ({
          ...row,
          cover_url: null,
          audio_signed_url: null,
          audio_signed_expires_at: 0,
          artist: (row.artist_name || "UNHEARD artist") + (row.feat ? " feat. " + row.feat : "")
        });
        const cookedTracks = rawTracks.map(decorateTrack);
        const cookedAlbums = rawAlbums.map((album) => ({
          ...album,
          tracks: album.tracks.map(decorateTrack),
          cover_url: null
        }));

        if (!alive) return;
        setTracks(cookedTracks);
        setAlbums(cookedAlbums);
        setError("");
        setLoading(false);
        persistCatalogCache(cookedTracks, cookedAlbums);

        // Fetch artwork and audio signatures after cards have already rendered.
        const coverPaths = [...new Set([
          ...rawTracks.map((row) => row.cover_path),
          ...rawAlbums.flatMap((album) => album.tracks.map((track) => track.cover_path))
        ].filter(Boolean))];
        const audioPaths = [...new Set([
          ...rawTracks.map((row) => row.audio_path),
          ...rawAlbums.flatMap((album) => album.tracks.map((track) => track.audio_path))
        ].filter(Boolean))];

        if (coverPaths.length || audioPaths.length) {
          void (async () => {
            // Artwork and audio are signed independently: one inaccessible audio file
            // must never prevent every release cover from appearing.
            const [coverMap, audioMap] = await Promise.all([
              createSignedMediaMap(client, coverPaths, "cover"),
              createSignedMediaMap(client, audioPaths, "audio")
            ]);
            if (!alive) return;
            const expiresAt = Date.now() + 55 * 60 * 1000;
            const addMedia = (row) => ({
              ...row,
              cover_url: row.cover_path ? coverMap.get(row.cover_path) || null : null,
              audio_signed_url: row.audio_path ? audioMap.get(row.audio_path) || null : null,
              audio_signed_expires_at: expiresAt
            });
            setTracks((rows) => rows.map(addMedia));
            setAlbums((rows) => rows.map((album) => ({
              ...album,
              tracks: (album.tracks || []).map(addMedia),
              cover_url: album.tracks?.[0]?.cover_path ? coverMap.get(album.tracks[0].cover_path) || null : null
            })));
            setSelected((current) => current?.kind === "album" ? ({
              ...current,
              tracks: (current.tracks || []).map(addMedia),
              cover_url: current.cover_path ? coverMap.get(current.cover_path) || current.cover_url || null : current.cover_url
            }) : current);
          })().catch((error) => console.warn("UNHEARD media prefetch failed:", error));
        }
      } catch (error) {
        if (alive) {
          if (!cachedCatalog) setError(error?.message || "Не удалось загрузить каталог.");
          else console.warn("UNHEARD catalogue refresh failed; showing cached data:", error);
        }
      } finally {
        if (alive && !cachedCatalog) setLoading(false);
      }
    }

    boot();
    return () => {
      alive = false;
      authSubscription?.unsubscribe();
    };
  }, []);

  // Keep the catalogue and an already-open artist portfolio in sync with moderation.
  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let refreshTimer = null;

    const refreshPublishedCatalog = async () => {
      try {
        const [trackResult, albumResult] = await Promise.all([
          supabase.from("tracks")
            .select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
            .eq("status", "approved").not("audio_path", "is", null)
            .order("created_at", { ascending: false }),
          supabase.from("albums")
            .select("id,artist_id,title,artist_name,description,release_type,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))")
            .eq("status", "approved").order("created_at", { ascending: false })
        ]);
        if (trackResult.error) throw trackResult.error;
        if (albumResult.error) throw albumResult.error;

        const rawTracks = trackResult.data || [];
        const rawAlbums = (albumResult.data || []).map((album) => ({
          ...album,
          tracks: (album.album_tracks || [])
            .slice()
            .sort((a, b) => a.position - b.position)
            .map((row) => row.tracks)
            .filter(Boolean)
        }));
        const allTracks = [...rawTracks, ...rawAlbums.flatMap((album) => album.tracks)];
        const coverPaths = [...new Set(allTracks.map((track) => track.cover_path).filter(Boolean))];
        const audioPaths = [...new Set(allTracks.map((track) => track.audio_path).filter(Boolean))];
        const [coverMap, audioMap] = await Promise.all([
          createSignedMediaMap(supabase, coverPaths, "catalog refresh cover"),
          createSignedMediaMap(supabase, audioPaths, "catalog refresh audio")
        ]);
        if (!active) return;

        const expiresAt = Date.now() + 55 * 60 * 1000;
        const decorateTrack = (track) => ({
          ...track,
          cover_url: track.cover_path ? coverMap.get(track.cover_path) || null : null,
          audio_signed_url: track.audio_path ? audioMap.get(track.audio_path) || null : null,
          audio_signed_expires_at: expiresAt,
          artist: (track.artist_name || "UNHEARD artist") + (track.feat ? " feat. " + track.feat : "")
        });
        const nextTracks = rawTracks.map(decorateTrack);
        const nextAlbums = rawAlbums.map((album) => ({
          ...album,
          tracks: album.tracks.map(decorateTrack),
          cover_url: album.tracks[0]?.cover_path ? coverMap.get(album.tracks[0].cover_path) || null : null
        }));

        setTracks(nextTracks);
        setAlbums(nextAlbums);
        setLoading(false);
        setError("");
        persistCatalogCache(nextTracks, nextAlbums);

        if (viewedProfile?.id) {
          const [profileTrackResult, profileAlbumResult] = await Promise.all([
            supabase.from("tracks")
              .select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count")
              .eq("artist_id", viewedProfile.id).eq("status", "approved").not("audio_path", "is", null)
              .order("created_at", { ascending: false }),
            supabase.from("albums")
              .select("id,artist_id,title,artist_name,description,release_type,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))")
              .eq("artist_id", viewedProfile.id).eq("status", "approved")
              .order("created_at", { ascending: false })
          ]);
          if (profileTrackResult.error) throw profileTrackResult.error;
          if (profileAlbumResult.error) throw profileAlbumResult.error;
          const rawProfileAlbums = (profileAlbumResult.data || []).map((album) => ({
            ...album,
            tracks: (album.album_tracks || []).slice().sort((a, b) => a.position - b.position).map((row) => row.tracks).filter(Boolean)
          }));
          const profileMediaTracks = [...(profileTrackResult.data || []), ...rawProfileAlbums.flatMap((album) => album.tracks)];
          const [profileCoverMap, profileAudioMap] = await Promise.all([
            createSignedMediaMap(supabase, [...new Set(profileMediaTracks.map((track) => track.cover_path).filter(Boolean))], "profile refresh cover"),
            createSignedMediaMap(supabase, [...new Set(profileMediaTracks.map((track) => track.audio_path).filter(Boolean))], "profile refresh audio")
          ]);
          if (!active) return;
          const decorateProfileTrack = (track) => ({
            ...track,
            cover_url: track.cover_path ? profileCoverMap.get(track.cover_path) || null : null,
            audio_signed_url: track.audio_path ? profileAudioMap.get(track.audio_path) || null : null,
            audio_signed_expires_at: Date.now() + 55 * 60 * 1000,
            artist: track.artist_name || viewedProfile.username
          });
          const cookedProfileAlbums = rawProfileAlbums.map((album) => ({
            ...album,
            tracks: album.tracks.map(decorateProfileTrack),
            cover_url: album.tracks[0]?.cover_path ? profileCoverMap.get(album.tracks[0].cover_path) || null : null
          }));
          const albumTrackIds = new Set(cookedProfileAlbums.flatMap((album) => album.tracks.map((track) => String(track.id))));
          setProfileAlbums(cookedProfileAlbums);
          setProfileTracks((profileTrackResult.data || []).filter((track) => !albumTrackIds.has(String(track.id))).map(decorateProfileTrack));
        }
      } catch (error) {
        if (active) console.warn("UNHEARD published catalogue refresh:", error?.message || error);
      }
    };

    const scheduleRefresh = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void refreshPublishedCatalog();
      }, 350);
    };

    const channel = supabase.channel("unheard-published-releases")
      .on("postgres_changes", { event: "*", schema: "public", table: "tracks" }, (payload) => {
        if (payload.eventType === "DELETE" || payload.new?.status === "approved" || payload.old?.status === "approved") {
          scheduleRefresh();
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "albums" }, (payload) => {
        if (payload.eventType === "DELETE" || payload.new?.status === "approved" || payload.old?.status === "approved") {
          scheduleRefresh();
        }
      })
      .subscribe();

    return () => {
      active = false;
      if (refreshTimer) window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, viewedProfile?.id]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    const reloadSharedCopy = async () => {
      const { data, error } = await supabase.from("site_content").select("copy_key,ru_text,en_text");
      if (error) {
        console.warn("UNHEARD shared site copy refresh:", error.message);
        return;
      }
      if (!active) return;
      const next = Object.fromEntries((data || []).map(row => [row.copy_key, { ru_text: row.ru_text, en_text: row.en_text }]));
      setSiteCopyOverrides(next);
      setSiteCopyDrafts(current => {
        const merged = { ...current };
        Object.entries(next).forEach(([key, value]) => { if (!merged[key]) merged[key] = value; });
        return merged;
      });
    };
    void reloadSharedCopy();
    const channel = supabase.channel("unheard-shared-site-copy")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_content" }, () => { void reloadSharedCopy(); })
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function loadBadgeData() {
      if (!supabase) return;
      const { data: catalog, error: catalogError } = await supabase.from("badge_catalog").select("code,label,icon,color,description,cost_iq").eq("active", true).order("cost_iq");
      if (catalogError) console.warn("UNHEARD badge catalog:", catalogError.message);
      if (!active) return;
      setBadgeCatalog(catalog || []);
      if (currentUser?.id) {
        const { data: owned, error: ownedError } = await supabase.from("user_badges").select("badge_code").eq("user_id", currentUser.id);
        if (ownedError) console.warn("UNHEARD owned badges:", ownedError.message);
        if (active) setOwnedBadges((owned || []).map(row => row.badge_code));
      } else setOwnedBadges([]);
    }
    void loadBadgeData();
    return () => { active = false; };
  }, [supabase, currentUser?.id]);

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

  function openAuthPage(mode = "signin", message = "") {
    const currentPath = window.location.pathname;
    if (!["/login", "/sign-up", "/reset-password"].includes(currentPath)) {
      authReturnPath.current = currentPath || "/";
    }
    const nextPath = mode === "signup" ? "/sign-up" : mode === "recovery" ? "/reset-password" : "/login";
    setAuthMode(mode);
    setAuthMessage(message);
    setAuthOpen(false);
    setAuthPageOpen(true);
    if (window.location.pathname !== nextPath) window.history.pushState({ unheardAuth: true }, "", nextPath);
    setRoutePath(nextPath);
  }

  function closeAuthPage() {
    const nextPath = authReturnPath.current || "/";
    setAuthPageOpen(false);
    setAuthMessage("");
    if (window.location.pathname !== nextPath) window.history.pushState(null, "", nextPath);
    setRoutePath(nextPath);
  }

  function switchView(nextView) {
    setActiveView(nextView);
    setSelected(null);
    setRoutePath("/");
    if (window.location.pathname !== "/" || window.location.hash) {
      window.history.pushState(null, "", "/");
    }
    setPlayerDockAnchorElement(null);
    setPlayerDockPosition(null);
    if (nextView === "favorites" && !currentUser) {
      openAuthPage("signin", language === "en" ? "Sign in to open your favorites." : "Войди, чтобы открыть избранное.");
    }
  }

  async function toggleFavorite(track) {
    if (!supabase || !currentUser) {
      openAuthPage("signin", language === "en" ? "Sign in to save favorites." : "Войди в аккаунт, чтобы сохранять избранное.");
      return;
    }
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
    if (!window.confirm(language === "en" ? "Delete album “" + target.title + "” and tracks used only by it? Tracks shared with other releases will remain." : "Удалить альбом «" + target.title + "» и только его отдельные треки? Треки, входящие в другие релизы, сохранятся.")) return;
    try {
      const { data: deletedTrackIds, error } = await supabase.rpc("delete_album_as_ceo", { p_album_id: target.id });
      if (error) throw error;
      if (!Array.isArray(deletedTrackIds)) throw new Error("База не вернула список удалённых треков.");
      const removed = new Set(deletedTrackIds.map(String));
      const deletedTracks = (target.tracks || []).filter((track) => removed.has(String(track.id)));
      const paths = [...new Set(deletedTracks.flatMap((track) => [track.audio_path, track.cover_path]).filter(Boolean))];
      let warning = "";
      if (paths.length) {
        const { error: storageError } = await supabase.storage.from("track-files").remove(paths);
        if (storageError) warning = " Альбом удалён из базы, но файлы не удалены: " + storageError.message;
      }
      if (removed.has(String(playerTrack?.id))) {
        setPlayerTrack(null); setPlayerPlaying(false);
      }
      setPlayerQueue((rows) => rows.filter((row) => !removed.has(String(row.id))));
      setAlbums((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      setTracks((rows) => rows.filter((row) => !removed.has(String(row.id))));
      setProfileTracks((rows) => rows.filter((row) => !removed.has(String(row.id))));
      setFavoriteIds((rows) => rows.filter((id) => !removed.has(String(id))));
      setProfileAlbums((rows) => rows.filter((row) => String(row.id) !== String(target.id)));
      if ((selected?.kind === "album" && String(selected.id) === String(target.id)) ||
          (selected?.kind === "track" && removed.has(String(selected.id)))) setSelected(null);
      setAuthMessage("Альбом удалён." + warning);
    } catch (e) { setAuthMessage("Не удалось удалить альбом: " + e.message); }
  }

  async function deleteAlbum() { return deleteAlbumById(selected); }

  async function deleteTrack() {
    if (!supabase || !currentUser || !profile?.roles?.includes("ceo") || selected?.kind !== "track") return;
    const target = selected;
    if (!window.confirm(language === "en" ? "Delete track “" + target.title + "”? This cannot be undone." : "Удалить трек «" + target.title + "» без возможности восстановления?")) return;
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
        setPlayerTrack(null); setPlayerPlaying(false);
      }
      const deletedId = String(target.id);
      const keepTrack = (track) => String(track.id) !== deletedId;
      setTracks((rows) => rows.filter(keepTrack));
      setProfileTracks((rows) => rows.filter(keepTrack));
      setAlbums((rows) => rows.map((album) => ({
        ...album,
        tracks: (album.tracks || []).filter(keepTrack)
      })));
      setProfileAlbums((rows) => rows.map((album) => ({
        ...album,
        tracks: (album.tracks || []).filter(keepTrack)
      })));
      setPlayerQueue((rows) => rows.filter(keepTrack));
      setFavoriteIds((rows) => rows.filter((id) => id !== deletedId));
      setSelected(null);
      setAuthMessage("Трек удалён." + warning);
    } catch (e) { setAuthMessage("Не удалось удалить трек: " + e.message); }
  }

  async function submitReleaseReview() {
    if (!supabase || !currentUser || !selected) { setReviewMessage("Войди в аккаунт, чтобы написать рецензию."); return; }
    setReviewsBusy(true); setReviewMessage("");
    try {
      const target = selected.kind === "album" ? { album_id:selected.id, track_id:null } : { track_id:selected.id, album_id:null };
      const payload = reviewType === "expert"
        ? { ...target, reviewer_id:currentUser.id, title:ordinaryReviewTitle.trim(), review_type:"expert", ...expertReviewFields, body:"", status:"published" }
        : { ...target, reviewer_id:currentUser.id, title:ordinaryReviewTitle.trim(), body:ordinaryReviewBody.trim(), review_type:"ordinary", status:"published" };
      if (reviewType === "expert" && !canWriteExpertReview) throw new Error("Нет роли рецензента или отдельного разрешения.");
      const { error } = await supabase.from("reviews").insert(payload);
      if (error) throw error;
      setOrdinaryReviewTitle(""); setOrdinaryReviewBody("");
      setExpertReviewFields({ first_impression:"", sound_instrumental:"", vocals_performance:"", strengths:"", improvements:"", overall_opinion:"" });
      setReviewMessage("Рецензия опубликована.");
      const targetColumn = selected.kind === "album" ? "album_id" : "track_id";
      const { data, error: refreshError } = await supabase.from("reviews")
        .select("*, author:profiles!reviews_reviewer_id_fkey(username,avatar_url)")
        .eq(targetColumn, selected.id).eq("status","published").order("created_at",{ascending:false}).limit(50);
      if (refreshError) throw refreshError;
      setReleaseReviews(data || []);
      setReviewType("ordinary");
    } catch (error) { setReviewMessage("Не удалось опубликовать рецензию: " + (error.message || "ошибка")); }
    finally { setReviewsBusy(false); }
  }

  async function reactToExpertReview(review, reactionType) {
    if (!supabase || !currentUser) { setReviewMessage("Войди в аккаунт, чтобы реагировать."); return; }
    const current = reviewReactions[review.id]?.mine;
    try {
      if (current === reactionType) {
        const { error } = await supabase.from("review_reactions").delete().eq("review_id",review.id).eq("user_id",currentUser.id);
        if (error) throw error;
      } else if (current) {
        const { error } = await supabase.from("review_reactions").update({ reaction_type:reactionType }).eq("review_id",review.id).eq("user_id",currentUser.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("review_reactions").insert({ review_id:review.id,user_id:currentUser.id,reaction_type:reactionType });
        if (error) throw error;
      }
      const { data, error } = await supabase.from("review_reactions").select("review_id,user_id,reaction_type").eq("review_id",review.id);
      if (error) throw error;
      const next = { counts:{}, mine:null };
      (data || []).forEach((row) => {
        next.counts[row.reaction_type] = (next.counts[row.reaction_type] || 0) + 1;
        if (row.user_id === currentUser.id) next.mine = row.reaction_type;
      });
      setReviewReactions((value) => ({ ...value, [review.id]:next }));
    } catch (error) { setReviewMessage("Не удалось сохранить реакцию: " + error.message); }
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
      setTopStatsRefresh(value => value + 1);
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
      else {
        setAuthMessage("Вход выполнен.");
        if (mode === "signin" && result.data.session) {
          setAuthOpen(false);
          setAuthPassword("");
        }
      }
    } catch (e) { setAuthMessage(e.message || "Ошибка авторизации."); }
    finally { setAuthBusy(false); }
  }

  async function purchaseBadge(code) {
    if (!supabase || !currentUser || !profile) { openAuthPage("signin"); return; }
    setBadgeBusy(code);
    try {
      const { data, error } = await supabase.rpc("purchase_profile_badge", { p_badge_code: code });
      if (error) throw error;
      const { data: refreshed, error: profileError } = await supabase.from("profiles")
        .select("id,username,handle,bio,avatar_url,banner_url,iq,roles,badge_code").eq("id", currentUser.id).single();
      if (profileError) throw profileError;
      setProfile(refreshed);
      if (viewedProfile?.id === currentUser.id) setViewedProfile(refreshed);
      setOwnedBadges(rows => rows.includes(code) ? rows : [...rows, code]);
      setAuthMessage("Значок куплен. Остаток: " + Number(data || 0).toLocaleString("ru-RU") + " IQ.");
    } catch (error) {
      setAuthMessage(error.message || "Не удалось купить значок.");
    } finally { setBadgeBusy(""); }
  }

  async function equipBadge(code) {
    if (!supabase || !currentUser) return;
    setBadgeBusy(code || "none");
    try {
      const { error } = await supabase.rpc("equip_profile_badge", { p_badge_code: code || null });
      if (error) throw error;
      setProfile(current => current ? { ...current, badge_code: code || null } : current);
      setViewedProfile(current => current?.id === currentUser.id ? { ...current, badge_code: code || null } : current);
    } catch (error) {
      setAuthMessage(error.message || "Не удалось установить значок.");
    } finally { setBadgeBusy(""); }
  }

  async function saveSiteCopyEntry(copyKey) {
    if (!supabase || !currentUser || !profile?.roles?.includes("ceo")) return;
    const draft = siteCopyDrafts[copyKey] || { ru_text: copyKey, en_text: EN_UI[copyKey] || copyKey };
    const payload = {
      copy_key: copyKey,
      ru_text: String(draft.ru_text ?? copyKey).trim(),
      en_text: String(draft.en_text ?? EN_UI[copyKey] ?? copyKey).trim(),
      updated_by: currentUser.id
    };
    if (!payload.ru_text || !payload.en_text) {
      setAuthMessage("Текст не может быть пустым.");
      return;
    }
    setSiteCopySaving(copyKey);
    try {
      const { error } = await supabase.from("site_content").upsert(payload, { onConflict: "copy_key" });
      if (error) throw error;
      const next = { ...siteCopyOverrides, [copyKey]: { ru_text: payload.ru_text, en_text: payload.en_text } };
      setSiteCopyOverrides(next);
      setSiteCopyDrafts((rows) => ({ ...rows, [copyKey]: next[copyKey] }));
    } catch (error) {
      setAuthMessage("Не удалось сохранить общий текст: " + (error.message || "ошибка"));
    } finally { setSiteCopySaving(""); }
  }

  async function signOut() {
    if (!supabase) return;
    setAuthBusy(true);
    const { error } = await supabase.auth.signOut();
    setAuthBusy(false);
    if (error) setAuthMessage(error.message);
    else { setCurrentUser(null); setProfile(null); setAuthMessage("Ты вышел из аккаунта."); }
  }

  useEffect(() => {
    let active = true;
    const term = query.trim().replace(/^@/, "").replace(/[%,()]/g, " ").trim();
    if (!supabase || term.length < 2) {
      setPeopleResults([]);
      setPeopleBusy(false);
      return undefined;
    }
    const timer = window.setTimeout(async () => {
      setPeopleBusy(true);
      try {
        const pattern = "%" + term + "%";
        const [byName, byHandle] = await Promise.all([
          supabase.from("profiles").select("id,username,handle,avatar_url,bio,iq,badge_code").ilike("username", pattern).limit(6),
          supabase.from("profiles").select("id,username,handle,avatar_url,bio,iq,badge_code").ilike("handle", pattern).limit(6)
        ]);
        if (byName.error) throw byName.error;
        if (byHandle.error) throw byHandle.error;
        const unique = new Map();
        [...(byName.data || []), ...(byHandle.data || [])].forEach((person) => unique.set(person.id, person));
        if (active) setPeopleResults([...unique.values()].slice(0, 8));
      } catch (error) {
        console.warn("UNHEARD people search:", error?.message || error);
        if (active) setPeopleResults([]);
      } finally {
        if (active) setPeopleBusy(false);
      }
    }, 240);
    return () => { active = false; window.clearTimeout(timer); };
  }, [supabase, query]);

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
        .select("id,username,handle,avatar_url,bio,iq,badge_code").in("id", ids);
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
        .select("id,username,handle,bio,avatar_url,banner_url,iq,roles,badge_code").eq("id", targetProfile.id).maybeSingle();
      if (updated) { if(profile?.id===updated.id)setProfile(updated); setViewedProfile(updated); }
    } catch (e) { setAuthMessage(e.message || "Не удалось изменить подписку."); }
    finally { setFollowBusy(false); }
  }

  function openNotification(notification) {
    const entityId = notification?.entity_id;
    if (notification?.entity_type === "track" && entityId) {
      const item = tracks.find((row) => String(row.id) === String(entityId))
        || albums.flatMap((album) => album.tracks || []).find((row) => String(row.id) === String(entityId));
      if (item) navigateRelease(item, "track");
      return;
    }
    if (notification?.entity_type === "album" && entityId) {
      const item = albums.find((row) => String(row.id) === String(entityId));
      if (item) navigateRelease(item, "album");
      return;
    }
    if (notification?.entity_type === "profile" && notification.actor_id) {
      const handle = notification.actor?.handle;
      void loadArtistProfile(handle || notification.actor_id, !handle);
      return;
    }
    if (notification?.entity_type === "review" && entityId && supabase) {
      void supabase.from("reviews").select("track_id,album_id").eq("id", entityId).maybeSingle()
        .then(({ data, error }) => {
          if (error || !data) return;
          if (data.track_id) {
            const item = tracks.find((row) => String(row.id) === String(data.track_id));
            if (item) navigateRelease(item, "track");
          } else if (data.album_id) {
            const item = albums.find((row) => String(row.id) === String(data.album_id));
            if (item) navigateRelease(item, "album");
          }
        });
    }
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
        currentUser && currentUser.id !== targetProfile.id
          ? supabase.from("follows").select("follower_id").eq("follower_id",currentUser.id).eq("followed_id",targetProfile.id).maybeSingle()
          : Promise.resolve({data:null,error:null})
      ]);
      if(active) setSocialCounts({followers:followers.count||0,following:following.count||0,isFollowing:!!mine.data});
    }
    refreshSocial();
    return () => { active=false; };
  }, [supabase, profile?.id, viewedProfile?.id, currentUser?.id]);


  async function loadArtistProfile(handle, byId = false) {
    if (!supabase || !handle) return;
    setProfileLoading(true); setViewedProfile(null); setProfileTracks([]); setProfileAlbums([]);
    try {
      const lookup = supabase.from("profiles").select("id,username,handle,bio,avatar_url,banner_url,iq,roles,badge_code");
      const {data:artist,error:pe}=await (byId
        ? lookup.eq("id",String(handle)).maybeSingle()
        : lookup.eq("handle",String(handle).replace(/^@/,"").toLowerCase()).maybeSingle());
      if(pe) throw pe; if(!artist) throw new Error("Пользователь не найден.");
      setViewedProfile(artist);
      const [tr,ar]=await Promise.all([
        supabase.from("tracks").select("id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count").eq("artist_id",artist.id).eq("status","approved").not("audio_path","is",null).order("created_at",{ascending:false}),
        supabase.from("albums").select("id,artist_id,title,artist_name,description,release_type,created_at,average_score,rating_count,album_tracks(position,tracks(id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count))").eq("artist_id",artist.id).eq("status","approved").order("created_at",{ascending:false})
      ]);
      if(tr.error) throw tr.error; if(ar.error) throw ar.error;
      const rawA=(ar.data||[]).map(a=>({...a,tracks:(a.album_tracks||[]).sort((x,y)=>x.position-y.position).map(x=>x.tracks).filter(Boolean)}));
      const all=[...(tr.data||[]),...rawA.flatMap(a=>a.tracks)];
      const paths=[...new Set(all.map(t=>t.cover_path).filter(Boolean))];
      const coverMap=await createSignedMediaMap(supabase,paths,"profile cover");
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
      const {data,error:e}=await supabase.from("profiles").select("id,username,handle,bio,avatar_url,banner_url,iq,roles,badge_code").eq("id",currentUser.id).single();if(e)throw e;
      setProfile(data);setViewedProfile(data);setEditOpen(false);if(data.handle)history.replaceState(null,"","#/u/"+data.handle);setAuthMessage("Профиль сохранён.");
    }catch(e){setAuthMessage(e.message||"Не удалось сохранить профиль.");}finally{setProfileSaving(false);}
  }

  function startProfileImageCrop(file, kind) {
    if (!file) return;
    if (!supabase || !currentUser) { setAuthMessage("Сначала войди в аккаунт."); return; }
    if (!file.type.startsWith("image/")) { setAuthMessage("Выбери файл изображения."); return; }
    if (file.size > 8 * 1024 * 1024) { setAuthMessage("Изображение должно быть не больше 8 МБ."); return; }

    if (cropImage?.url) URL.revokeObjectURL(cropImage.url);
    const url = URL.createObjectURL(file);
    setCropImage({ file, kind, url, naturalWidth: 0, naturalHeight: 0 });
    setCropZoom(1);
    setCropX(50);
    setCropY(50);

    const probe = new Image();
    probe.onload = () => {
      setCropImage(current => current?.url === url
        ? { ...current, naturalWidth: probe.naturalWidth, naturalHeight: probe.naturalHeight }
        : current);
    };
    probe.onerror = () => {
      setCropImage(current => current?.url === url ? null : current);
      URL.revokeObjectURL(url);
      setAuthMessage("Не удалось открыть изображение. Используй JPG, PNG или WebP.");
    };
    probe.src = url;
  }

  function closeProfileCrop() {
    if (cropImage?.url) URL.revokeObjectURL(cropImage.url);
    setCropImage(null);
  }

  async function uploadProfileImage(file, kind, crop = {}) {
    if (!file || !supabase || !currentUser) return false;
    setImageBusy(true);
    setAuthMessage("");
    const imageUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = imageUrl;
      if (typeof image.decode === "function") {
        await image.decode();
      } else {
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("Не удалось обработать изображение."));
        });
      }

      const canvas = document.createElement("canvas");
      const width = kind === "avatar" ? 1000 : 2000;
      const height = kind === "avatar" ? 1000 : 500;
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Не удалось обработать изображение.");

      const layout = getProfileCropLayout(image.naturalWidth, image.naturalHeight, width, height, crop);
      if (!layout) throw new Error("Не удалось определить размеры изображения.");
      context.drawImage(image, layout.dx, layout.dy, layout.drawWidth, layout.drawHeight);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(result => result ? resolve(result) : reject(new Error("Не удалось обработать изображение.")), "image/webp", .9);
      });
      const objectPath = currentUser.id + "/" + kind + ".webp";
      const { error } = await supabase.storage.from("profile-media").upload(objectPath, blob, {
        upsert: true,
        contentType: "image/webp",
        cacheControl: "31536000"
      });
      if (error) throw error;

      const { data } = supabase.storage.from("profile-media").getPublicUrl(objectPath);
      const column = kind === "avatar" ? "avatar_url" : "banner_url";
      const url = data.publicUrl + "?v=" + Date.now();
      const { error: updateError } = await supabase.from("profiles").update({ [column]: url }).eq("id", currentUser.id);
      if (updateError) throw updateError;

      const next = { ...profile, [column]: url };
      setProfile(next);
      setViewedProfile(next);
      setAuthMessage("Изображение профиля обновлено.");
      return true;
    } catch (error) {
      setAuthMessage(error.message || "Не удалось загрузить изображение.");
      return false;
    } finally {
      URL.revokeObjectURL(imageUrl);
      setImageBusy(false);
    }
  }

  async function confirmProfileCrop() {
    if (!cropImage || imageBusy) return;
    const saved = await uploadProfileImage(cropImage.file, cropImage.kind, { zoom: cropZoom, x: cropX, y: cropY });
    if (saved) closeProfileCrop();
  }

  function navigateProfile(handle, profileId){
    const h=String(handle||"").replace(/^@/,"").toLowerCase();
    const byId=!h;
    const key=h || String(profileId||"");
    if(!key)return;
    history.pushState(null,"",byId?"#/id/"+key:"#/u/"+key);
    loadArtistProfile(key,byId);
  }

  function openOwnProfile(){
    if(!currentUser?.id){setAuthMessage("Сначала войди в аккаунт, чтобы открыть свой профиль.");return;}
    navigateProfile(profile?.handle,currentUser.id);
  }

  useEffect(() => {
    const route=()=>{
      const m=location.hash.match(/^#\/(u|id)\/([a-z0-9_-]{3,64})$/i);
      if(m)loadArtistProfile(m[2],m[1].toLowerCase()==="id");
      else if(location.hash!=="#profile")setViewedProfile(null);
    };
    window.addEventListener("hashchange",route);window.addEventListener("popstate",route);
    if(location.hash)route();
    return()=>{window.removeEventListener("hashchange",route);window.removeEventListener("popstate",route);};
  },[supabase]);


  const AUDIO_TYPES={mp3:"audio/mpeg",flac:"audio/flac",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",opus:"audio/opus"};
  async function loadStudioSubmissions(){
    if(!supabase||!currentUser)return;
    const {data,error}=await supabase.from("tracks")
      .select("id,title,artist_name,feat,genre,status,moderation_note,audio_path,created_at")
      .eq("artist_id",currentUser.id)
      .or("status.in.(pending,rejected),and(status.eq.approved,audio_path.is.null)")
      .order("created_at",{ascending:false});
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
    const target = moderationItems.tracks.find(track => String(track.id) === String(id));
    if (decision === "approve") {
      if (!target?.audio_path || !target?.audio_url) {
        setAuthMessage("Нельзя опубликовать трек: аудиофайл отсутствует в хранилище. Попроси артиста загрузить его заново.");
        return;
      }
    }
    const note=(moderationNotes[id]||"").trim();
    const {error}=await supabase.from("tracks").update({status:decision==="approve"?"approved":"rejected",moderation_note:decision==="approve"?null:(note||"Не соответствует правилам публикации."),reviewed_at:new Date().toISOString(),reviewed_by:currentUser.id}).eq("id",id).eq("status","pending");
    if(error){setAuthMessage("Не удалось изменить статус: "+error.message);return;}
    await Promise.all([loadStudioModeration(),loadStudioSubmissions()]);
    setAuthMessage(decision==="approve"?"Трек опубликован.":"Трек отклонён.");
  }
  async function reviewStudioAlbum(id,decision){
    const target = moderationItems.albums.find(album => String(album.id) === String(id));
    if (decision === "approve") {
      const missingAudio = !target?.tracks?.length || target.tracks.some(track => !track.audio_path || !track.audio_url);
      if (missingAudio) {
        setAuthMessage("Нельзя опубликовать релиз: у одного или нескольких треков отсутствует аудиофайл.");
        return;
      }
    }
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
  useEffect(() => {
    let active = true;
    if (!supabase) { setTopRatingStats({ tracks: {}, albums: {} }); return undefined; }
    const since = topPeriod === "week" ? Date.now() - 7 * 86400000 : topPeriod === "month" ? Date.now() - 30 * 86400000 : 0;
    const sinceIso = since ? new Date(since).toISOString() : null;
    const loadRows = async (table, key) => {
      let rows = [], offset = 0, pageSize = 1000;
      while (offset < 10000) {
        let request = supabase.from(table).select(key + ",rhymes,structure,style,charisma,atmosphere,created_at").order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);
        if (sinceIso) request = request.gte("created_at", sinceIso);
        const { data, error } = await request;
        if (error) throw error;
        rows = rows.concat(data || []);
        if (!data || data.length < pageSize) break;
        offset += pageSize;
      }
      return rows;
    };
    (async () => {
      try {
        const [trackRows, albumRows] = await Promise.all([loadRows("track_ratings", "track_id"), loadRows("album_ratings", "album_id")]);
        const summarize = (rows, key) => {
          const grouped = {};
          rows.forEach(row => {
            const id = String(row[key]);
            if (!id) return;
            if (!grouped[id]) grouped[id] = { sum: 0, count: 0 };
            grouped[id].sum += Number(row.rhymes || 0) + Number(row.structure || 0) + Number(row.style || 0) + Number(row.charisma || 0) + Number(row.atmosphere || 0);
            grouped[id].count += 1;
          });
          Object.keys(grouped).forEach(id => { grouped[id].average = grouped[id].count ? grouped[id].sum / grouped[id].count : 0; });
          return grouped;
        };
        if (active) setTopRatingStats({ tracks: summarize(trackRows, "track_id"), albums: summarize(albumRows, "album_id") });
      } catch (error) {
        console.warn("UNHEARD ranking stats failed:", error?.message || error);
        if (active) setTopRatingStats({ tracks: {}, albums: {} });
      }
    })();
    return () => { active = false; };
  }, [supabase, topPeriod, topStatsRefresh]);

  const rankedTracks = useMemo(() => [...tracks].map(track => {
    const stat = topRatingStats.tracks[String(track.id)];
    return { ...track, _periodAverage: stat?.average ?? 0, _periodCount: stat?.count ?? 0 };
  }).filter(track => track._periodCount > 0).sort((a, b) => b._periodAverage - a._periodAverage || b._periodCount - a._periodCount), [tracks, topRatingStats.tracks]);
  const rankedAlbums = useMemo(() => [...albums].map(album => {
    const stat = topRatingStats.albums[String(album.id)];
    return { ...album, _periodAverage: stat?.average ?? 0, _periodCount: stat?.count ?? 0 };
  }).filter(album => album._periodCount > 0).sort((a, b) => b._periodAverage - a._periodAverage || b._periodCount - a._periodCount), [albums, topRatingStats.albums]);
  const viewTracks = activeView === "favorites" ? tracks.filter((track) => favoriteIds.includes(String(track.id))) : activeView === "top" ? (topType === "tracks" ? rankedTracks : []) : visibleTracks;
  const viewAlbums = activeView === "top" ? (topType === "albums" ? rankedAlbums : []) : activeView === "favorites" ? [] : visibleAlbums;
  const iqValue = Math.max(0, Number(viewedProfile?.iq || 0));
  const iqThresholds = [0, 100, 300, 600, 1000, 2000, 4000, 7000, 12000, 20000];
  const iqLevel = iqThresholds.reduce((level, threshold, index) => iqValue >= threshold ? index + 1 : level, 1);
  const iqFloor = iqThresholds[iqLevel - 1];
  const iqCeiling = iqThresholds[iqLevel] || iqFloor;
  const iqProgress = iqLevel >= 10 ? 100 : Math.max(0, Math.min(100, (iqValue - iqFloor) / (iqCeiling - iqFloor) * 100));
  const roleLabels = language === "en" ? { ceo: "CEO", moderator: "Moderator", artist: "Artist", curator: "Curator", reviewer: "Reviewer", critic: "Critic", listener: "Listener" } : { ceo: "CEO", moderator: "Модератор", artist: "Артист", curator: "Куратор", reviewer: "Рецензент", critic: "Критик", listener: "Слушатель" };

  async function prefetchNextQueueTracks(queue, fromIndex, epoch) {
    if (!supabase || !Array.isArray(queue) || epoch !== queuePrefetchEpoch.current) return;
    const expiresSoon = Date.now() + 30_000;
    const candidates = queue.slice(fromIndex + 1, fromIndex + 5).filter((track) =>
      track?.audio_path &&
      (!track.audio_signed_url || Number(track.audio_signed_expires_at || 0) <= expiresSoon)
    );
    const paths = [...new Set(candidates.map((track) => track.audio_path))];
    if (!paths.length) return;
    const requestKey = epoch + ":" + paths.join("|");
    if (queuePrefetchInFlight.current.has(requestKey)) return;
    queuePrefetchInFlight.current.add(requestKey);

    try {
      // Only sign the next few songs; never wait for the full catalogue.
      const { data, error } = await supabase.storage.from("track-files").createSignedUrls(paths, 3600);
      if (error) throw error;
      if (epoch !== queuePrefetchEpoch.current) return;

      const signedByPath = new Map((data || []).filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl]));
      if (!signedByPath.size) return;
      const expiresAt = Date.now() + 55 * 60 * 1000;
      const addAudio = (track) => {
        const signedUrl = signedByPath.get(track.audio_path);
        return signedUrl ? {
          ...track,
          audio_signed_url: signedUrl,
          audio_signed_expires_at: expiresAt
        } : track;
      };

      setPlayerQueue((rows) => rows.map(addAudio));
      setTracks((rows) => rows.map(addAudio));
      setAlbums((rows) => rows.map((album) => ({
        ...album,
        tracks: (album.tracks || []).map(addAudio)
      })));
      setSelected((current) => current?.kind === "album" ? ({
        ...current,
        tracks: (current.tracks || []).map(addAudio)
      }) : current);
    } catch (error) {
      console.warn("UNHEARD next-track prefetch failed:", error);
    } finally {
      queuePrefetchInFlight.current.delete(requestKey);
    }
  }

  async function openItem(item, isAlbum = false) {
    if (!item) return;
    setPlaybackError("");
    navigateRelease(item, isAlbum ? "album" : "track");
    setRatingMessage("");
    setRatingValues([10, 10, 10, 10, 10]);
    setListenUnlocked(false);
    setListenedSeconds(0);
    lastPlaybackPosition.current = null;
    listenedMilliseconds.current = 0;

    if (!isAlbum && supabase && currentUser) {
      void supabase.from("track_ratings")
        .select("rhymes,structure,style,charisma,atmosphere")
        .eq("track_id", item.id).eq("user_id", currentUser.id).maybeSingle()
        .then(({ data, error }) => {
          if (!error && data) setRatingValues([data.rhymes, data.structure, data.style, data.charisma, data.atmosphere]);
        });
    } else if (isAlbum && supabase && currentUser) {
      void supabase.from("album_ratings")
        .select("rhymes,structure,style,charisma,atmosphere")
        .eq("album_id", item.id).eq("user_id", currentUser.id).maybeSingle()
        .then(({ data, error }) => {
          if (!error && data) setRatingValues([data.rhymes, data.structure, data.style, data.charisma, data.atmosphere]);
        });
    }
  }

  async function startPlayback(item) {
    if (!item) return;
    const queueSource = selected?.kind === "album" && selected.tracks?.length
      ? selected.tracks
      : tracks;
    const isPlayable = (track) => !!track?.audio_path ||
      (!!track?.audio_signed_url && Number(track.audio_signed_expires_at || 0) > Date.now() + 30_000);
    const nextQueue = (queueSource || []).filter(isPlayable);
    if (!nextQueue.some((track) => String(track.id) === String(item.id))) {
      if (isPlayable(item)) nextQueue.unshift(item);
      else {
        setPlaybackError(language === "en"
          ? "This track does not have an available audio file yet."
          : "У этого трека пока нет доступного аудиофайла.");
        return;
      }
    }

    const index = Math.max(0, nextQueue.findIndex((track) => String(track.id) === String(item.id)));
    const activeTrack = nextQueue[index] || item;
    const hasFreshAudio = !!activeTrack.audio_signed_url &&
      Number(activeTrack.audio_signed_expires_at || 0) > Date.now() + 30_000;
    const preparedQueue = nextQueue.map((track) => ({ ...track }));
    const audioUrl = hasFreshAudio ? activeTrack.audio_signed_url : "";
    const prefetchEpoch = ++queuePrefetchEpoch.current;

    setPlaybackError("");
    setPlayerQueue(preparedQueue);
    setPlayerIndex(index);
    setPlayerMountKey((key) => key + 1);
    setPlayerDockAnchorElement(null);
    setPlayerDockOpen(true);
    lastPlaybackPosition.current = null;
    listenedMilliseconds.current = 0;
    setListenedSeconds(0);
    setListenUnlocked(false);
    setPlayerTrack({ ...activeTrack, audioUrl });
    setPlayerPlaying(true);

    // Prepare the rest of the queue after the user explicitly presses Listen.
    void prefetchNextQueueTracks(preparedQueue, index, prefetchEpoch);

    if (!hasFreshAudio && supabase && activeTrack.audio_path) {
      void supabase.storage.from("track-files").createSignedUrl(activeTrack.audio_path, 3600)
        .then(({ data, error }) => {
          if (error || !data?.signedUrl) throw error || new Error("Не удалось подготовить аудиофайл.");
          const signedUrl = data.signedUrl;
          const expiresAt = Date.now() + 55 * 60 * 1000;
          const isTarget = (row) => String(row.id) === String(activeTrack.id);
          setPlayerQueue((rows) => rows.map((row) => isTarget(row) ? {
            ...row, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt
          } : row));
          setTracks((rows) => rows.map((row) => isTarget(row) ? {
            ...row, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt
          } : row));
          setAlbums((rows) => rows.map((album) => ({
            ...album,
            tracks: (album.tracks || []).map((row) => isTarget(row) ? {
              ...row, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt
            } : row)
          })));
          setSelected((current) => current && current.kind === "track" && isTarget(current) ? {
            ...current, audio_signed_url: signedUrl, audioUrl: signedUrl, audio_signed_expires_at: expiresAt
          } : current);
          setPlayerTrack((current) => current && isTarget(current) ? {
            ...current, audioUrl: signedUrl, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt
          } : current);
        })
        .catch((error) => {
          setPlaybackError(error?.message || "Не удалось подготовить аудиофайл.");
          setPlayerDockOpen(false);
          setPlayerTrack(null);
        });
    }
  }

  function closePlayer() {
    setPlayerDockOpen(false);
    setPlayerPlaying(false);
    setPlayerTrack(null);
    setPlayerQueue([]);
    setPlayerIndex(0);
    setPlayerDockAnchorElement(null);
    setPlayerDockPosition(null);
    lastPlaybackPosition.current = null;
    listenedMilliseconds.current = 0;
    setListenedSeconds(0);
    setListenUnlocked(false);
  }


  const page = (
    <main lang={language} className={`catalog-shell ${viewedProfile ? "profile-open" : ""} ${playerTrack ? "has-player" : ""} ${selected ? "release-page-open" : ""}`}>
      {playerTrack?.cover_url && <div className="ambient-light" aria-hidden="true" style={{ backgroundImage: `linear-gradient(90deg, #070709 0%, transparent 45%, #070709 100%), url("${playerTrack.cover_url}")` }} />}
      <header className="site-header site-header-brand-only">
        <a className="wordmark" href="/" aria-label="UNHEARD">UN<span>HEARD</span><sup>®</sup></a>
        <nav className="catalog-nav pixel-swarm-nav pixel-swarm-header-nav" aria-label={language === "en" ? "UNHEARD menu" : "Меню UNHEARD"}>
          <PixelSwarmDropdown
            background="transparent"
            label="UNHEARD"
            size={421}
            cellSize={3}
            speed={20}
            autoplay={false}
            openSpeed={50}
            closeSpeed={50}
            selectedIndex={Math.max(0, ["discover", "favorites", "top"].indexOf(activeView))}
            font={{ fontSize: 25, fontFamily: "Inter", fontWeight: 400, letterSpacing: "0em" }}
            advanced={{
              pillHeight: 74,
              labelInset: 26,
              menuGap: 8,
              rowPitch: 40,
              pillRadius: 38,
              menuRadius: 20,
              openMs: 480,
              closeMs: 380,
              stagger: 30,
              jitter: 8,
              spread: 44,
              arc: 125,
              density: 58,
              hover: 42
            }}
            options={[
              { label: language === "en" ? "Discover" : "Слушать", color: "#8B6FE0" },
              { label: language === "en" ? `Favorites · ${favoriteIds.length}` : `Избранное · ${favoriteIds.length}`, color: "#E8622C" },
              { label: language === "en" ? "Top" : "Топ", color: "#2F7AD3" },
              ...(currentUser ? [{ label: language === "en" ? "Artist studio" : "Студия артиста", color: "#65C542" }] : []),
              { label: language === "en" ? "Background settings" : "Настройки фона", color: "#8B6FE0" },
              ...(profile?.roles?.includes("ceo") ? [{ label: language === "en" ? "Edit site texts" : "Редактор текстов", color: "#2F7AD3" }] : []),
              ...(currentUser ? [{ label: language === "en" ? "Sign out" : "Выйти из аккаунта", color: "#CFCAC4" }] : [])
            ]}
            onChange={(index) => {
              const actions = [
                () => switchView("discover"),
                () => switchView("favorites"),
                () => switchView("top"),
                ...(currentUser ? [() => openStudio("upload")] : []),
                () => setBackgroundSettingsOpen((open) => !open),
                ...(profile?.roles?.includes("ceo") ? [() => setSiteCopyEditorOpen(true)] : []),
                ...(currentUser ? [() => signOut()] : [])
              ];
              actions[index]?.();
            }}
            style={{ width: "100%", height: "250px", minHeight: "250px", maxWidth: "350px", margin: 0, overflow: "visible" }}
          />
        </nav>
        <div className="header-top-actions">
          <button className="header-tool-button language-toggle" type="button" onClick={() => setLanguage((current) => current === "ru" ? "en" : "ru")} aria-label={language === "en" ? "Switch language" : "Сменить язык"}>
            {language === "ru" ? "EN" : "RU"}
          </button>
          {currentUser && <button className="header-tool-button streamer-mode-link" type="button" onClick={() => { window.history.pushState(null, "", "/streamer"); setRoutePath("/streamer"); }} title="Streamer Mode">STREAMER MODE</button>}
          <NotificationList
            supabase={supabase}
            userId={currentUser?.id}
            language={language}
            onSelect={openNotification}
          />
          <button className="header-profile-link header-profile-control" type="button" onClick={() => {
            if (currentUser) openOwnProfile();
            else {
              openAuthPage("signin", language === "en" ? "Sign in to open your profile." : "Войди в аккаунт, чтобы открыть профиль.");
            }
          }}>
            {currentUser ? (profile?.handle ? "@" + profile.handle : profile?.username || (language === "en" ? "Profile" : "Профиль")) : (language === "en" ? "Profile" : "Профиль")}
            {currentUser && <ProfileBadge badgeCode={profile?.badge_code} iq={profile?.iq} badgeCatalog={badgeCatalog}/>}
            {currentUser && profile?.roles?.includes("ceo") && <OwnerCrown />}
          </button>
        </div>
      </header>
      {backgroundSettingsOpen && <aside className="background-settings glass3d" aria-label="Настройки фона">
        <div className="background-settings-head">
          <div><p className="eyebrow">UNHEARD VISUALS</p><h2>Настройки фона</h2></div>
          <button type="button" className="background-settings-close" onClick={() => setBackgroundSettingsOpen(false)} aria-label="Закрыть">×</button>
        </div>
        <label className="background-toggle">
          <input type="checkbox" checked={backgroundEnabled} onChange={(event) => setBackgroundEnabled(event.target.checked)} />
          <span>Показывать фон</span>
          <strong>{backgroundEnabled ? "ON" : "OFF"}</strong>
        </label>
        <label className="background-toggle background-auto-toggle">
          <input type="checkbox" checked={backgroundAutoColors} onChange={(event) => setBackgroundAutoColors(event.target.checked)} />
          <span>Автоподбор из обложки</span>
          <strong>{backgroundAutoColors ? "AUTO" : "MANUAL"}</strong>
        </label>
        <p className="background-colors-title">{backgroundAutoColors ? "Цвета из текущей обложки" : "Ручная палитра"}</p>
        {backgroundAutoColors ? (
          <div className="background-color-list background-palette-preview">
            {artworkColors.map((color, index) => (
              <div className="background-color-row" key={color + index}>
                <span>{["Тёмный", "Тон 2", "Тон 3", "Светлый"][index]}</span>
                <span className="background-color-swatch" style={{ backgroundColor: color }} />
                <code>{color.toUpperCase()}</code>
              </div>
            ))}
          </div>
        ) : (
          <div className="background-color-list">
            {["Глубокая тьма", "Розовый", "Коралловый", "Светлый"].map((label, index) => (
              <label className="background-color-row" key={label}>
                <span>{label}</span>
                <input type="color" value={backgroundColors[index]} onChange={(event) => setBackgroundColors((current) => current.map((color, colorIndex) => colorIndex === index ? event.target.value : color))} />
                <code>{backgroundColors[index].toUpperCase()}</code>
              </label>
            ))}
          </div>
        )}
        <button type="button" className="background-reset" onClick={() => setBackgroundColors(DEFAULT_MESH_COLORS)}>Сбросить ручную палитру</button>
      </aside>}
      {badgeStoreOpen && <div className="social-backdrop badge-store-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !badgeBusy) setBadgeStoreOpen(false); }}>
        <section className="social-dialog badge-store-dialog glass3d" role="dialog" aria-modal="true" aria-label="Магазин значков">
          <button className="social-close" type="button" onClick={() => setBadgeStoreOpen(false)} disabled={!!badgeBusy} aria-label="Закрыть">×</button>
          <p className="eyebrow">UNHEARD · PROFILE COSMETICS</p><h2>Значки профиля</h2>
          <div className="badge-store-balance"><span>Твой баланс</span><strong>{Number(profile?.iq || 0).toLocaleString("ru-RU")} IQ</strong></div>
          <p className="badge-store-note">Значок отображается рядом с ником в профиле и рецензиях. Часть значков открывается за накопленный IQ, остальные можно купить за IQ.</p>
          <div className="badge-iq-rules">
            <b>Как получать IQ</b>
            <span>Заполненный профиль — +10 IQ один раз.</span>
            <span>Первый одобренный релиз — +10 IQ один раз.</span>
            <span>Опубликованная рецензия от 300 символов — +5 IQ на релиз.</span>
            <span>Одобренная экспертная рецензия — +15 IQ.</span>
            <span>Полезная реакция на экспертную рецензию — +5 IQ автору, один раз на рецензию.</span>
            <span>Решение модерации — +5 IQ модератору.</span>
            <small>Прослушивания и обычные оценки IQ не дают — так нельзя накручивать баланс.</small>
          </div>
          {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
          <div className="badge-store-list">
            {badgeCatalog.map(badge => {
              const owned = ownedBadges.includes(badge.code);
              const equipped = profile?.badge_code === badge.code;
              return <article className="badge-store-item" key={badge.code}>
                <span className="badge-store-icon" style={{ "--profile-badge-color": badge.color }}>{badge.icon}</span>
                <div><strong>{badge.label}</strong><small>{badge.description}</small><b>{Number(badge.cost_iq).toLocaleString("ru-RU")} IQ</b></div>
                <button type="button" disabled={!!badgeBusy || (owned && equipped)} onClick={() => owned ? equipBadge(badge.code) : purchaseBadge(badge.code)}>
                  {badgeBusy === badge.code ? "…" : equipped ? "Установлен" : owned ? "Надеть" : "Купить"}
                </button>
              </article>;
            })}
          </div>
          <div className="badge-store-footer">
            <span>Значок за уровень IQ отображается автоматически, если не выбран купленный.</span>
            {profile?.badge_code && <button type="button" onClick={() => equipBadge(null)} disabled={!!badgeBusy}>Снять значок</button>}
          </div>
        </section>
      </div>}
      {siteCopyEditorOpen && <div className="social-backdrop site-copy-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !siteCopySaving) setSiteCopyEditorOpen(false); }}>
        <section className="social-dialog site-copy-dialog glass3d" role="dialog" aria-modal="true" aria-label="Глобальный редактор текстов">
          <button className="social-close" type="button" onClick={() => setSiteCopyEditorOpen(false)} disabled={!!siteCopySaving} aria-label="Закрыть">×</button>
          <p className="eyebrow">UNHEARD · CEO TOOLS</p><h2>Общие тексты сайта</h2>
          <p className="site-copy-note">Изменения сохраняются в базе и применяются у всех посетителей. Редактируй русскую и английскую версии отдельно.</p>
          <input className="site-copy-search" value={siteCopySearch} onChange={event => setSiteCopySearch(event.target.value)} placeholder="Найти фразу или подпись…" />
          <div className="site-copy-list">
            {Object.entries(EN_UI).filter(([source]) => !siteCopySearch || source.toLocaleLowerCase().includes(siteCopySearch.toLocaleLowerCase())).map(([source, english]) => {
              const draft = siteCopyDrafts[source] || siteCopyOverrides[source] || {};
              return <article className="site-copy-row" key={source}>
                <div className="site-copy-source">{source}</div>
                <label>Русский<input value={draft.ru_text ?? source} onChange={event => setSiteCopyDrafts(rows => ({ ...rows, [source]: { ...rows[source], ru_text: event.target.value, en_text: rows[source]?.en_text ?? english } }))} /></label>
                <label>English<input value={draft.en_text ?? english} onChange={event => setSiteCopyDrafts(rows => ({ ...rows, [source]: { ...rows[source], ru_text: rows[source]?.ru_text ?? source, en_text: event.target.value } }))} /></label>
                <button type="button" onClick={() => saveSiteCopyEntry(source)} disabled={siteCopySaving === source}>{siteCopySaving === source ? "Сохраняем…" : "Сохранить"}</button>
              </article>;
            })}
          </div>
          <p className="site-copy-foot">Доступно {Object.keys(EN_UI).length} системных фраз. Пользовательские названия треков, рецензии и биографии не изменяются.</p>
        </section>
      </div>}
      {authOpen && <div className="social-backdrop auth-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !authBusy) setAuthOpen(false); }}>
        <form className="social-dialog auth-dialog glass3d" role="dialog" aria-modal="true" aria-label={authMode === "signin" ? "Вход в UNHEARD" : "Регистрация в UNHEARD"} onSubmit={event => { event.preventDefault(); submitAuth(authMode); }}>
          <button className="social-close" type="button" onClick={() => setAuthOpen(false)} aria-label="Закрыть">×</button>
          <p className="eyebrow">WELCOME TO UNHEARD</p>
          <h2>{authMode === "signin" ? "С возвращением" : "Создать аккаунт"}</h2>
          <p className="auth-dialog-note">{authMode === "signin" ? "Войди, чтобы сохранять музыку и общаться с артистами." : "Присоединяйся к сообществу независимой музыки."}</p>
          <label>Email<input type="email" autoComplete="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} placeholder="name@example.com" required /></label>
          <label>Пароль<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} value={authPassword} onChange={event => setAuthPassword(event.target.value)} placeholder={authMode === "signin" ? "Пароль" : "Не менее 8 символов"} minLength={authMode === "signup" ? 8 : undefined} required /></label>
          {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
          <button className="auth-dialog-submit" type="submit" disabled={authBusy}>{authBusy ? "Подождите…" : authMode === "signin" ? "Войти" : "Зарегистрироваться"}</button>
          <button className="auth-dialog-switch" type="button" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthMessage(""); }}>{authMode === "signin" ? "Нет аккаунта? Создать" : "Уже есть аккаунт? Войти"}</button>
        </form>
      </div>}
      {cropImage && <div className="social-backdrop crop-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !imageBusy) closeProfileCrop(); }}>
        <section className="social-dialog crop-dialog glass3d" role="dialog" aria-modal="true" aria-label="Кадрирование изображения">
          <button className="social-close" type="button" onClick={closeProfileCrop} disabled={imageBusy} aria-label="Закрыть">×</button>
          <p className="eyebrow">PROFILE IMAGE</p><h2>{cropImage.kind === "avatar" ? "Кадрирование аватара" : "Кадрирование шапки"}</h2>
          <div
            className={"crop-preview " + (cropImage.kind === "banner" ? "is-banner" : "is-avatar")}
            style={getCropPreviewStyle(cropImage, cropZoom, cropX / 100, cropY / 100)}
            role="img"
            aria-label="Предпросмотр кадрирования"
          >
            {!cropImage.naturalWidth && <span className="crop-preview-loading">Загружаем изображение…</span>}
          </div>
          <label className="crop-control">Масштаб <input type="range" min="1" max="3" step=".01" value={cropZoom} onChange={event => setCropZoom(Number(event.target.value))} /></label>
          <label className="crop-control">По горизонтали <input type="range" min="0" max="100" value={cropX} onChange={event => setCropX(Number(event.target.value))} /></label>
          <label className="crop-control">По вертикали <input type="range" min="0" max="100" value={cropY} onChange={event => setCropY(Number(event.target.value))} /></label>
          <div className="crop-actions"><button type="button" onClick={closeProfileCrop} disabled={imageBusy}>Отмена</button><button type="button" onClick={confirmProfileCrop} disabled={imageBusy}>{imageBusy ? "Сохраняем…" : "Применить"}</button></div>
        </section>
      </div>}
      {socialList && <div className="social-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSocialList(null);}}>
        <section className="social-dialog glass3d" role="dialog" aria-modal="true" aria-label={socialList.kind==="followers"?"Подписчики":"Подписки"}>
          <button className="social-close" type="button" onClick={()=>setSocialList(null)} aria-label="Закрыть">×</button>
          <p className="eyebrow">UNHEARD COMMUNITY</p><h2>{socialList.kind==="followers"?"Подписчики":"Подписки"}</h2>
          {socialBusy ? <p className="state-message">Загружаем список…</p> : socialList.error ? <p className="state-message error-state">{socialList.error}</p> : socialList.users.length ? <div className="social-user-list">{socialList.users.map(user=><button type="button" className="social-user" key={user.id} onClick={()=>{setSocialList(null);navigateProfile(user.handle,user.id);}}>
            <div className="social-user-avatar">{user.avatar_url?<img src={user.avatar_url} alt=""/>:(user.username||"U").slice(0,1).toUpperCase()}</div>
            <div><strong>{user.username||"UNHEARD user"}<ProfileBadge badgeCode={user.badge_code} iq={user.iq} badgeCatalog={badgeCatalog}/></strong><span>{user.handle?"@"+user.handle:"Участник UNHEARD"}</span></div>
          </button>)}</div> : <p className="state-message">Пока здесь никого нет.</p>}
        </section>
      </div>}




      {studioOpen && <div className="social-backdrop studio-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setStudioOpen(false);}}>
        <section className="social-dialog studio-dialog glass3d" role="dialog" aria-modal="true" aria-label="Студия артиста">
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
          {studioTab==="submissions" && <div className="studio-list">{mySubmissions.length?mySubmissions.map(t=>{const missingApprovedAudio=t.status==="approved"&&!t.audio_path;return <article className="studio-submission" key={t.id}><strong>{t.title}</strong><p>{t.artist_name}{t.feat?" feat. "+t.feat:""} · {t.genre||"Жанр не указан"}</p><span className={"studio-status-pill "+(missingApprovedAudio?"missing-audio":t.status)}>{t.status==="pending"?"На проверке":missingApprovedAudio?"Не отображается · нет аудио":"Отклонён"}</span>{missingApprovedAudio&&<small className="studio-media-warning">Запись одобрена, но аудиофайл не найден в хранилище. Загрузи этот трек повторно через вкладку «Загрузка».</small>}{t.moderation_note&&<small>Причина: {t.moderation_note}</small>}{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}</article>;}):<p className="state-message">Пока нет заявок на проверке или отклонённых заявок.</p>}</div>}
          {studioTab==="moderation" && canModerate && <div className="studio-list">
            {moderationItems.albums.map(a=><article className="studio-submission" key={"a"+a.id}><strong>АЛЬБОМ · {a.title}</strong><p>{a.artist_name} · {a.tracks.length} треков</p>{a.tracks.map((t,i)=><div className="studio-track-line" key={t.id}>{i+1}. {t.title}{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}</div>)}{a.tracks.some(t=>!t.audio_path||!t.audio_url)&&<small className="studio-media-warning">Нельзя опубликовать: у одного или нескольких треков нет аудиофайла в хранилище.</small>}<textarea placeholder="Причина отклонения" value={moderationNotes[a.id]||""} onChange={e=>setModerationNotes(v=>({...v,[a.id]:e.target.value}))}/><div className="studio-review-actions"><button disabled={!a.tracks.length||a.tracks.some(t=>!t.audio_path||!t.audio_url)} onClick={()=>reviewStudioAlbum(a.id,"approve")}>Одобрить альбом</button><button onClick={()=>reviewStudioAlbum(a.id,"reject")}>Отклонить альбом</button></div></article>)}
            {moderationItems.tracks.map(t=><article className="studio-submission" key={t.id}><strong>{t.title}</strong><p>{t.artist_name} · {t.genre||"Без жанра"} · {((t.file_size||0)/1048576).toFixed(1)} МБ</p>{t.audio_url&&<audio controls preload="none" src={t.audio_url}/>}<textarea placeholder="Причина отклонения" value={moderationNotes[t.id]||""} onChange={e=>setModerationNotes(v=>({...v,[t.id]:e.target.value}))}/>{(!t.audio_path||!t.audio_url)&&<small className="studio-media-warning">Нельзя опубликовать: аудиофайл не загружен или отсутствует.</small>}<div className="studio-review-actions"><button disabled={!t.audio_path||!t.audio_url} onClick={()=>reviewStudioTrack(t.id,"approve")}>Одобрить</button><button onClick={()=>reviewStudioTrack(t.id,"reject")}>Отклонить</button></div></article>)}
            {!moderationItems.albums.length&&!moderationItems.tracks.length&&<p className="state-message">Очередь модерации пуста.</p>}
          </div>}
        </section>
      </div>}

      {viewedProfile && <section className="artist-profile-view">
        <button className="profile-back" type="button" onClick={()=>{history.pushState(null,"",location.pathname);setViewedProfile(null);}}>← Назад к каталогу</button>
        <div className="artist-banner" style={viewedProfile.banner_url?{backgroundImage:"linear-gradient(180deg,transparent,#09090c),url("+JSON.stringify(viewedProfile.banner_url)+")"}:{}} />
        <div className="artist-identity"><div className="artist-avatar">{viewedProfile.avatar_url?<img src={viewedProfile.avatar_url} alt=""/>:(viewedProfile.username||"U").slice(0,1).toUpperCase()}</div>
          <div className="artist-main"><h1>{viewedProfile.username}<ProfileBadge badgeCode={viewedProfile.badge_code} iq={viewedProfile.iq} badgeCatalog={badgeCatalog}/>{viewedProfile.roles?.includes("ceo") && <OwnerCrown />}</h1><p>@{viewedProfile.handle}</p><div className="artist-bio">{viewedProfile.bio||"Пока здесь ничего не написано."}</div></div>
          {currentUser?.id===viewedProfile.id?<div className="profile-actions"><button className="profile-edit-button badge-store-open" onClick={()=>setBadgeStoreOpen(true)}>Значки</button><button className="profile-edit-button" onClick={()=>{setEditName(profile?.username||"");setEditHandle(profile?.handle||"");setEditBio(profile?.bio||"");setEditOpen(true);}}>Редактировать профиль</button><button className="profile-dashboard-button" type="button" onClick={()=>openStudio("upload")}>Студия артиста</button></div>:<button className="profile-edit-button" disabled={!currentUser||followBusy} onClick={toggleFollow}>{socialCounts.isFollowing?"Вы подписаны ✓":"Подписаться"}</button>}
        </div>
        <div className="artist-stats"><div className="artist-stat-static"><strong>{profileTracks.length+profileAlbums.length}</strong><span>релизов</span></div><button onClick={()=>showSocialList("followers")}><strong>{socialCounts.followers}</strong> подписчиков</button><button onClick={()=>showSocialList("following")}><strong>{socialCounts.following}</strong> подписок</button></div>
        {(viewedProfile.roles?.some((role) => role !== "ceo") || iqValue > 0) && <div className="artist-status-panel">
          {viewedProfile.roles?.some((role) => role !== "ceo") && <div className="artist-role-list">{viewedProfile.roles.filter((role) => role !== "ceo").map(role => <span className="artist-role" key={role}>{roleLabels[role] || role}</span>)}</div>}
          {iqValue > 0 && <div className="artist-iq"><div className="artist-iq-head"><span>UNHEARD IQ · УРОВЕНЬ {iqLevel}</span><strong>{iqValue.toLocaleString(language === "en" ? "en-US" : "ru-RU")} IQ</strong></div><div className="artist-iq-track"><span style={{width: iqProgress + "%"}} /></div><small>{iqLevel >= 10 ? "Максимальный уровень" : "До уровня " + (iqLevel + 1) + " · " + Math.max(0, iqCeiling - iqValue).toLocaleString(language === "en" ? "en-US" : "ru-RU") + " IQ"}</small></div>}
        </div>}
        <div className="section-title"><div><p className="eyebrow">ARTIST PORTFOLIO</p><h2>{language === "en" ? "Portfolio" : "Портфолио"}</h2></div><span>{profileTracks.length+profileAlbums.length} {language === "en" ? "RELEASES" : "РЕЛИЗОВ"}</span></div>
        {profileLoading?<div className="state-message">{language === "en" ? "Loading portfolio…" : "Загружаем портфолио…"}</div>:<div className="release-grid">
          {profileAlbums.map(a=><CometCard key={"pa"+a.id} className="w-full"><ReleaseCard item={a} album isCeo={profile?.roles?.includes("ceo")} onDelete={deleteAlbumById} onOpen={x=>openItem(x,true)} language={language}/></CometCard>)}
          {profileTracks.map(t=><CometCard key={"pt"+t.id} className="w-full"><ReleaseCard item={t} onOpen={x=>openItem(x).catch(e=>setError(e.message))} language={language}/></CometCard>)}
        </div>}
      </section>}
      {editOpen && <div className="social-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditOpen(false);}}><section className="social-dialog profile-edit-dialog glass3d" role="dialog" aria-modal="true">
        <button className="social-close" onClick={()=>setEditOpen(false)}>×</button><p className="eyebrow">YOUR IDENTITY</p><h2>Редактировать профиль</h2>
        <label>Имя<input value={editName} maxLength={40} onChange={e=>setEditName(e.target.value)}/></label>
        <label>Уникальный ID<input value={editHandle} maxLength={21} onChange={e=>setEditHandle(e.target.value)}/></label>
        <label>О себе<textarea value={editBio} maxLength={500} rows={4} onChange={e=>setEditBio(e.target.value)}/></label>
        <div className="profile-image-actions"><label className="file-pick">Аватар<input type="file" accept="image/*" disabled={imageBusy} onChange={e=>{startProfileImageCrop(e.target.files?.[0],"avatar");e.target.value="";}}/></label><label className="file-pick">Шапка<input type="file" accept="image/*" disabled={imageBusy} onChange={e=>{startProfileImageCrop(e.target.files?.[0],"banner");e.target.value="";}}/></label></div>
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
      {activeView === "discover" && <div className="catalog-search-area">
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск треков, альбомов, артистов и людей…" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Очистить поиск">×</button>}
        </label>
        {query.trim().length >= 2 && <div className="people-search-results">
          <div className="people-search-heading">Люди <span>{peopleBusy ? "Поиск…" : peopleResults.length}</span></div>
          {peopleResults.map(person => <button type="button" className="people-search-result" key={person.id} onClick={() => { setQuery(""); navigateProfile(person.handle, person.id); }}>
            <span className="people-search-avatar">{person.avatar_url ? <img src={person.avatar_url} alt="" /> : (person.username || "U").slice(0,1).toUpperCase()}</span>
            <span><strong>{person.username || "UNHEARD user"}<ProfileBadge badgeCode={person.badge_code} iq={person.iq} badgeCatalog={badgeCatalog}/></strong><small>{person.handle ? "@" + person.handle : "Участник UNHEARD"}</small></span>
            <i>↗</i>
          </button>)}
          {!peopleBusy && !peopleResults.length && <p className="people-search-empty">Пользователи не найдены.</p>}
        </div>}
      </div>}

      {activeView === "discover" && <nav className="genre-list" aria-label="Фильтр по жанру">
        {genres.map((item) => <button key={item} type="button" className={genre === item ? "active" : ""} onClick={() => setGenre(item)}>{item}</button>)}
      </nav>}

      <section className="releases-section">
        <div className="section-title"><div><p className="eyebrow">{activeView === "top" ? "HIGHEST RATED" : activeView === "favorites" ? "SAVED TRACKS" : "LATEST FROM THE COMMUNITY"}</p><h2>{activeView === "top" ? "Лучшие релизы" : activeView === "favorites" ? "Твои треки" : "Последние релизы"}</h2></div><span>{viewAlbums.length + viewTracks.length} РЕЗУЛЬТАТОВ</span></div>
        {loading && <div className="state-message">Загружаем музыку сообщества…</div>}
        {!loading && error && <div className="state-message error-state">{error}</div>}
        {!loading && !error && viewAlbums.length + viewTracks.length === 0 && <div className="state-message">{activeView === "favorites" ? "Ты ещё не добавил треки в избранное." : activeView === "top" ? "Рейтинг появится после первых оценок сообщества." : query ? "По этому запросу ничего не найдено." : "Пока нет опубликованных релизов."}</div>}
        <div className="release-grid">
          {viewAlbums.map((album) => <ReleaseCard key={`album-${album.id}`} item={album} album isCeo={profile?.roles?.includes("ceo")} onDelete={deleteAlbumById} onOpen={(item) => openItem(item, true)} language={language} />)}
          {viewTracks.map((track) => <ReleaseCard key={`track-${track.id}`} item={track} onOpen={(item) => openItem(item).catch((e) => setError(e.message))} language={language} />)}
        </div>
      </section>

      {!selected && releaseRouteStatus !== "idle" && <section className="release-route-state" role="status">
        <div className="release-route-state-card">
          <span className="eyebrow">UNHEARD RELEASE</span>
          <h1>{releaseRouteStatus === "loading" ? "Загружаем релиз…" : "Не удалось найти этот релиз"}</h1>
          <p>{releaseRouteStatus === "loading" ? "Подгружаем информацию о треке и его странице." : "Возможно, релиз был удалён или ссылка устарела."}</p>
          {releaseRouteStatus === "missing" && <button type="button" onClick={returnToCatalog}>Вернуться в каталог</button>}
        </div>
      </section>}
      {selected && <ReleaseDetailPage
        item={selected}
        kind={selected.kind}
        artworkColors={artworkColors}
        isPlayerOpen={playerDockOpen}
        supabase={supabase}
        currentUser={currentUser}
        profile={profile}
        badgeCatalog={badgeCatalog}
        playbackError={playbackError}
        favoriteIds={favoriteIds}
        listenUnlocked={listenUnlocked}
        onBack={returnToCatalog}
        onOpenTrack={(track) => {
          openItem(track).catch((e) => setError(e.message));
        }}
        onOpenArtist={(artistId) => navigateProfile("", artistId)}
        onOpenReviewer={(author) => navigateProfile(author.handle, author.id)}
        onPlayRelease={(anchorElement) => {
          if (!selected) return;
          const isPlayable = (track) => !!track?.audio_path || (!!track?.audio_signed_url && Number(track.audio_signed_expires_at || 0) > Date.now() + 30_000);
          const first = selected.kind === "album" ? selected.tracks?.find(isPlayable) : selected;
          if (!first) {
            setPlaybackError(language === "en"
              ? "There are no playable audio files in this release yet."
              : "В этом релизе пока нет доступных аудиофайлов.");
            return;
          }
          void startPlayback(first).catch((e) => setPlaybackError(e.message));
        }}
        onToggleFavorite={(target) => toggleFavorite(target)}
        isCeo={profile?.roles?.includes("ceo")}
        onDeleteAlbum={deleteAlbum}
        onDeleteTrack={deleteTrack}
      />}
      {playerTrack && playerQueue.length > 0 && playerDockOpen && <div
        id="unheard-player-dock"
        className="unheard-player-dock is-open"
        data-side="right"
      >
        {playerQueue[playerIndex]?.audio_signed_url ? (
          <Suspense fallback={<div className="player-loading-fallback" role="status">{language === "en" ? "UNHEARD · loading player…" : "UNHEARD · загружаем плеер…"}</div>}>
            <MusicPlayerCard
              key={playerMountKey}
              tracks={musicPlayerTracks}
              initialIndex={playerIndex}
              autoPlay
              language={language}
              favoriteIds={favoriteIds}
              onToggleFavorite={(track) => {
                const source = playerQueue.find((row) => String(row.id) === String(track.id));
                if (source) void toggleFavorite(source);
              }}
              onClose={closePlayer}
              onTrackChange={(index) => {
                const active = playerQueue[index];
                if (!active) return;
                setPlayerIndex(index);
                setPlayerTrack({ ...active, audioUrl: active.audio_signed_url || "" });
                lastPlaybackPosition.current = null;
                listenedMilliseconds.current = 0;
                setListenedSeconds(0);
                setListenUnlocked(false);
                void prefetchNextQueueTracks(playerQueue, index, queuePrefetchEpoch.current);
                if (!active.audio_signed_url && active.audio_path && supabase) {
                  void supabase.storage.from("track-files").createSignedUrl(active.audio_path, 3600)
                    .then(({ data, error }) => {
                      if (error || !data?.signedUrl) throw error || new Error("Audio URL unavailable");
                      const signedUrl = data.signedUrl;
                      const expiresAt = Date.now() + 55 * 60 * 1000;
                      setPlayerQueue((rows) => rows.map((row) => String(row.id) === String(active.id)
                        ? { ...row, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt } : row));
                      setPlayerTrack((current) => current && String(current.id) === String(active.id)
                        ? { ...current, audioUrl: signedUrl, audio_signed_url: signedUrl, audio_signed_expires_at: expiresAt } : current);
                    })
                    .catch((error) => setPlaybackError(error?.message || "Не удалось подготовить следующий трек."));
                }
              }}
              onPlaybackStateChange={(isPlaying) => setPlayerPlaying(isPlaying)}
              onProgress={(seconds) => {
                const activeTrackId = String(playerQueue[playerIndex]?.id || "");
                const belongsToSelectedRelease = selected?.kind === "track"
                  ? String(selected.id) === activeTrackId
                  : selected?.kind === "album"
                    ? (selected.tracks || []).some((row) => String(row.id) === activeTrackId)
                    : false;
                const previous = lastPlaybackPosition.current;
                if (belongsToSelectedRelease && previous !== null) {
                  const delta = seconds - previous;
                  if (delta > 0 && delta <= 2.5) {
                    listenedMilliseconds.current += delta * 1000;
                    const listened = Math.floor(listenedMilliseconds.current / 1000);
                    setListenedSeconds(listened);
                    if (listened >= 30) setListenUnlocked(true);
                  }
                }
                lastPlaybackPosition.current = seconds;
              }}
            />
          </Suspense>
        ) : (
          <div className="player-loading-fallback" role="status">{language === "en" ? "Preparing audio…" : "Подготавливаем аудио…"}</div>
        )}
      </div>}
      <footer className="site-footer"><span>UNHEARD®</span><span>Музыка, которую ещё не услышали.</span></footer>
    </main>
  );
  if (authPageOpen) {
    return (
      <SignIn
        supabase={supabase}
        language={language}
        initialMode={authMode}
        notice={authMessage}
        onBack={closeAuthPage}
        onAuthenticated={closeAuthPage}
      />
    );
  }

  if (routePath === "/streamer" || routePath.startsWith("/streamer/")) {
    const code = routePath.split("/")[2] || "";
    const back = () => { window.history.pushState(null, "", "/"); setRoutePath("/"); };
    return <><MeshDriftBackground enabled={backgroundEnabled} colors={backgroundColors} />{code ? <PublicStreamSession code={code} onBack={back} language={language}/> : currentUser ? <StreamerDashboard supabase={supabase} currentUser={currentUser} profile={profile} onBack={back} language={language}/> : <SignIn supabase={supabase} language={language} initialMode="signin" notice="Sign in to open Streamer Mode." onBack={back} onAuthenticated={back}/>}</>;
  }

  return (
    <>
      <MeshDriftBackground enabled={backgroundEnabled} colors={backgroundAutoColors && (selected?.cover_url || playerTrack?.cover_url) ? artworkColors : backgroundColors} />
      {page}
    </>
  );
}
