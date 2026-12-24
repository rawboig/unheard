import { useEffect, useRef } from "react";

const RU = {
  "UNHEARD · LIVE TOOLS":"UNHEARD · ИНСТРУМЕНТЫ СТРИМЕРА", "Streamer Mode":"Режим стримера", "START A SESSION":"СОЗДАТЬ СТРИМ", "Create your stream queue":"Создайте очередь своего стрима", "Stream title":"Название стрима", "Telegram post description":"Описание Telegram-поста", "Tracks per sender":"Треков от одного зрителя", "Private session":"Приватная сессия", "Create stream session":"Создать сессию стрима", "Previous sessions":"Предыдущие сессии", "Accepting submissions":"Приём заявок открыт", "Submissions paused":"Приём заявок приостановлен", "Finished":"Завершён", "waiting":"в очереди", "Pause submissions":"Приостановить приём", "Resume submissions":"Возобновить приём", "End stream":"Завершить стрим", "Export CSV":"Экспорт CSV", "New session":"Новая сессия", "Received":"Получено", "Processed":"Обработано", "Rated":"Оценено", "Skipped":"Пропущено", "Average":"Средняя оценка", "Senders":"Отправители", "Top score":"Лучшая оценка", "INCOMING":"НОВЫЕ ЗАЯВКИ", "Queue":"Очередь", "Refresh":"Обновить", "New Telegram submissions will appear here automatically.":"Новые заявки из Telegram будут появляться здесь автоматически.", "NOW PLAYING":"СЕЙЧАС ИГРАЕТ", "Sent by":"Отправил", "Open track on music platform":"Открыть трек на музыкальной площадке", "Rating":"Оценка", "Private stream note (optional)":"Комментарий стримера (необязательно)", "Accept & rate":"Принять и оценить", "Skip":"Пропустить", "Reject":"Отклонить", "Favorite":"В избранное", "Ready when you are":"Готово к прослушиванию", "Select a track from the queue to start listening.":"Выберите трек из очереди, чтобы начать прослушивание.", "SUBMISSION INFO":"ИНФОРМАЦИЯ О ЗАЯВКЕ", "Verified linked UNHEARD account":"Подтверждённый аккаунт UNHEARD", "Possible UNHEARD match:":"Возможное совпадение UNHEARD:", "not verified":"не подтверждено", "Telegram ID":"ID Telegram", "Submitted":"Отправлено", "Source":"Источник", "Open message":"Открыть сообщение", "Previous submissions":"Предыдущие заявки", "Sender details appear when a track is selected.":"Информация об отправителе появится после выбора трека.", "SESSION ARCHIVE":"АРХИВ СТРИМА", "Processed tracks":"Обработанные треки", "Replay":"Повторить", "Return to queue":"Вернуть в очередь", "Stream session created and Telegram post published.":"Сессия создана и привязана к вашему посту в Telegram.", "Session created. Telegram channel is not configured on the server yet.":"Сессия создана, но Telegram пока не подключён.", "Sign in again to continue.":"Войдите в аккаунт повторно.", "Stream unavailable":"Стрим недоступен", "Loading stream…":"Загрузка стрима…", "LIVE · ACCEPTING TRACKS":"ЭФИР · ПРИЁМ ТРЕКОВ ОТКРЫТ", "LIVE · SUBMISSIONS PAUSED":"ЭФИР · ПРИЁМ ТРЕКОВ ПРИОСТАНОВЛЕН", "To submit a track, open the Telegram post and reply to it with an MP3, WAV or FLAC file. Your submission will appear in the streamer’s UNHEARD queue.":"Чтобы отправить трек, откройте пост в Telegram и ответьте на него файлом MP3, WAV или FLAC. Заявка появится в очереди стримера UNHEARD.", "Open Telegram comments":"Открыть комментарии Telegram", "Telegram discussion link is not available yet.":"Ссылка на обсуждение Telegram пока недоступна.", "UNHEARD · LIVE SESSION":"UNHEARD · СЕССИЯ В ЭФИРЕ", "Reply to your Telegram post":"Ответьте на свой пост в Telegram", "Paste a link to your own Telegram channel post":"Вставьте ссылку на собственный пост в Telegram", "The bot must be an admin in your channel and its linked discussion group.":"Бот должен быть добавлен в привязанную группу обсуждений и иметь доступ к сообщениям. Права администратора канала ему не нужны.", "Connect Telegram first using the UNHEARD bot, then paste your post link.":"Сначала привяжите Telegram через бота UNHEARD, затем вставьте ссылку на свой пост.", "Telegram post URL":"Ссылка на пост в Telegram", "Use your own channel post link":"Используйте ссылку на собственный пост в канале", "Only replies in the linked discussion thread will enter this stream queue.":"В очередь этого стрима попадут только ответы в ветке обсуждения привязанного поста.", "This Telegram account is not linked to your UNHEARD profile. Open Artist Studio and link Telegram first.":"Этот Telegram не привязан к профилю UNHEARD. Сначала привяжите Telegram в Artist Studio.", "You must be an administrator of the Telegram channel linked to this post.":"Вы должны быть администратором Telegram-канала, в котором опубликован этот пост.", "The bot must be an administrator in the channel and its linked discussion group.":"Бот должен быть добавлен в привязанную группу обсуждений и иметь доступ к сообщениям. Права администратора канала ему не нужны.",
  "Open your Telegram post":"Открыть свой пост в Telegram", "Copy link":"Скопировать ссылку", "Submitted by":"Отправил", "Loading UNHEARD player…":"Загрузка плеера UNHEARD…", "Preparing audio…":"Подготавливаем аудио…", "UNHEARD PLAYER":"ПЛЕЕР UNHEARD", "PLAYING":"ИГРАЕТ", "SELECTED":"ВЫБРАН", "Telegram post link copied.":"Ссылка на пост Telegram скопирована.", "Could not copy the Telegram link. Open the post and copy its URL.":"Не удалось скопировать ссылку Telegram. Откройте пост и скопируйте его адрес.", "Sent by @":"Отправитель: @", "telegram user":"пользователь Telegram", "telegram user":"пользователь Telegram", "Stream session created and Telegram post published.":"Сессия создана и привязана к вашему посту в Telegram.", "Stream session created and linked to your Telegram post.":"Сессия создана и привязана к вашему посту в Telegram.", "Reply to your Telegram post":"Ответьте на свой пост в Telegram", "Paste a link to your own Telegram channel post":"Вставьте ссылку на собственный пост в Telegram", "The bot must be an admin in your channel and its linked discussion group.":"Бот должен быть добавлен в привязанную группу обсуждений и иметь доступ к сообщениям. Права администратора канала ему не нужны.", "Add a link to a post in your Telegram channel":"Добавьте ссылку на пост в вашем Telegram-канале", "queued":"в очереди", "playing":"играет", "accepted":"принят", "skipped":"пропущен", "rejected":"отклонён", "removed":"удалён", "live":"в эфире", "Sign in again to continue.":"Войдите в аккаунт повторно.", "Enter a valid Telegram post link (https://t.me/channel/123 or https://t.me/c/12345/678).":"Введите корректную ссылку на пост Telegram.", "The link must point to a Telegram post.":"Ссылка должна вести на пост Telegram.", "The Telegram link must include a channel and post number.":"Ссылка Telegram должна содержать канал и номер поста.", "The Telegram post link has an invalid message number.":"В ссылке Telegram указан неверный номер сообщения.", "Telegram bot is not configured on the server.":"Telegram-бот не настроен на сервере.", "This Telegram account is not linked to your UNHEARD profile. Open Artist Studio and link Telegram first.":"Этот Telegram не привязан к профилю UNHEARD. Сначала привяжите Telegram в Artist Studio.", "The link must point to a post in a Telegram channel.":"Ссылка должна вести на пост в Telegram-канале.", "You must be an administrator of the Telegram channel linked to this post.":"Вы должны быть администратором Telegram-канала, в котором опубликован этот пост.", "Add the UNHEARD bot as an administrator of your channel with permission to post messages.":"Добавьте бота UNHEARD администратором канала с правом публикации сообщений.", "Link a discussion group to your Telegram channel before creating a stream.":"Привяжите группу обсуждений к Telegram-каналу перед созданием стрима.", "Add the UNHEARD bot as an administrator of the channel’s linked discussion group.":"Добавьте бота UNHEARD администратором привязанной группы обсуждений.", "The bot cannot access this post. Check the post link and bot permissions.":"Бот не может получить доступ к этому посту. Проверьте ссылку и права бота.", "Request failed":"Ошибка запроса", "Session expired. Sign in again.":"Сессия истекла. Войдите снова.", "Streamer Mode is available to verified artists, streamers and moderators.":"Режим стримера доступен подтверждённым артистам, стримерам и модераторам.", "UNHEARD profile not found":"Профиль UNHEARD не найден", "Stream title is required":"Необходимо указать название стрима", "Could not create session":"Не удалось создать сессию"
};

export function useStreamerTranslations(rootRef, language) {
  const originalsRef = useRef(new WeakMap());
  const appliedRef = useRef(new WeakMap());
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const originals = originalsRef.current;
    const applied = appliedRef.current;
    const translate = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const current = node.nodeValue || "";
        let original = originals.get(node);
        if (original === undefined || applied.get(node) !== current) { original = current; originals.set(node, original); }
        const trimmed = original.trim();
        let translated = RU[trimmed];
        if (!translated) {
          let match = trimmed.match(/^(Accepting submissions|Submissions paused|Finished) · (\d+) waiting$/);
          if (match) translated = `${({"Accepting submissions":"Приём заявок открыт","Submissions paused":"Приём заявок приостановлен","Finished":"Завершён"})[match[1]]} · ${match[2]} в очереди`;
          match = trimmed.match(/^Possible UNHEARD match: (.+) · not verified$/);
          if (match) translated = `Возможное совпадение UNHEARD: ${match[1]} · не подтверждено`;
          match = trimmed.match(/^Sent by @(.+)$/);
          if (match) translated = `Отправитель: @${match[1]}`;
        }
        const next = language === "ru" && translated ? original.replace(trimmed, translated) : original;
        if (next !== current) node.nodeValue = next;
        applied.set(node, next);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        for (const attr of ["placeholder", "title", "aria-label"]) {
          if (!node.hasAttribute(attr)) continue;
          const key = `attr:${attr}`;
          let map = originals.get(node); if (!map) { map = {}; originals.set(node, map); }
          let done = applied.get(node); if (!done) { done = {}; applied.set(node, done); }
          const current = node.getAttribute(attr);
          if (map[key] === undefined || done[key] !== current) map[key] = current;
          const value = language === "ru" ? (RU[map[key]] || map[key]) : map[key];
          if (value !== current) node.setAttribute(attr, value);
          done[key] = value;
        }
      }
    };
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) { translate(node); return; }
      if (node.nodeType === Node.ELEMENT_NODE) translate(node);
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      let text; while ((text = walker.nextNode())) translate(text);
    };
    walk(root);
    const observer = new MutationObserver((mutations) => mutations.forEach((m) => {
      if (m.type === "characterData") translate(m.target);
      else if (m.type === "attributes") translate(m.target);
      else m.addedNodes.forEach(walk);
    }));
    observer.observe(root, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["placeholder","title","aria-label"]});
    return () => observer.disconnect();
  }, [rootRef, language]);
}
