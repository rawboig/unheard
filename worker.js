export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }

    return new Response(PAGE, {
      headers: {
        "content-type": "text/html; charset=UTF-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin"
      }
    });
  }
};

const PAGE = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#090a0d">
  <meta name="description" content="UNHEARD — музыка, которую ещё не услышали.">
  <title>UNHEARD — discover what’s next</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #090a0d;
      --panel: #111319;
      --panel-2: #171a22;
      --line: rgba(255,255,255,.09);
      --text: #f5f6fa;
      --muted: #9298a7;
      --accent: #b7ff5a;
      --radius: 18px;
      --button-radius: 999px;
      --content-width: 1120px;
      --font-scale: 1;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0; min-height: 100vh; background: var(--bg); color: var(--text);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: calc(15px * var(--font-scale));
    }
    button, input, select { font: inherit; }
    button { cursor: pointer; }
    .shell { width: min(var(--content-width), calc(100% - 40px)); margin: 0 auto; }
    .topbar {
      position: sticky; top: 0; z-index: 20; backdrop-filter: blur(18px);
      background: rgba(9,10,13,.82); border-bottom: 1px solid var(--line);
    }
    .nav { min-height: 76px; display:flex; align-items:center; justify-content:space-between; gap:20px; }
    .brand { display:flex; align-items:center; gap:11px; font-weight:900; letter-spacing:.16em; font-size:17px; }
    .brand-mark { width:30px; height:30px; border:2px solid var(--accent); border-radius:10px; display:grid; place-items:center; color:var(--accent); font-size:14px; letter-spacing:0; }
    .nav-links { display:flex; align-items:center; gap:26px; color:var(--muted); font-size:13px; }
    .nav-links a { color:inherit; text-decoration:none; }
    .nav-links a:hover { color:var(--text); }
    .nav-actions { display:flex; align-items:center; gap:10px; }
    .btn {
      border:1px solid var(--line); background:var(--panel-2); color:var(--text);
      border-radius:var(--button-radius); padding:11px 17px; font-weight:700; transition:.18s ease;
    }
    .btn:hover { transform:translateY(-1px); border-color:rgba(255,255,255,.22); }
    .btn-primary { background:var(--accent); color:#10130b; border-color:transparent; }
    .btn-quiet { background:transparent; }
    .hero { padding:76px 0 56px; display:grid; grid-template-columns:1.15fr .85fr; gap:44px; align-items:center; }
    .eyebrow { color:var(--accent); font-size:11px; font-weight:800; letter-spacing:.2em; text-transform:uppercase; }
    h1 { font-size:clamp(42px,7vw,78px); line-height:.98; letter-spacing:-.065em; margin:18px 0; max-width:720px; }
    .hero p { color:var(--muted); line-height:1.7; max-width:520px; font-size:16px; }
    .hero-actions { display:flex; flex-wrap:wrap; gap:11px; margin-top:28px; }
    .hero-art {
      min-height:330px; border:1px solid var(--line); border-radius:calc(var(--radius) + 10px);
      background: radial-gradient(circle at 72% 25%, rgba(183,255,90,.18), transparent 32%),
                  radial-gradient(circle at 25% 80%, rgba(110,93,255,.16), transparent 34%), var(--panel);
      display:flex; align-items:center; justify-content:center; position:relative; overflow:hidden;
    }
    .orb { width:190px; height:190px; border-radius:50%; border:1px solid rgba(183,255,90,.55); box-shadow:0 0 90px rgba(183,255,90,.15), inset 0 0 45px rgba(183,255,90,.1); position:relative; }
    .orb:before,.orb:after { content:""; position:absolute; inset:18px -28px; border:1px solid rgba(183,255,90,.3); border-radius:50%; transform:rotate(35deg); }
    .orb:after { transform:rotate(-35deg); }
    .art-label { position:absolute; bottom:22px; left:24px; color:var(--muted); font-size:11px; letter-spacing:.15em; }
    .section-head { display:flex; align-items:end; justify-content:space-between; gap:20px; margin:30px 0 18px; }
    h2 { margin:0; font-size:25px; letter-spacing:-.04em; }
    .section-head p { color:var(--muted); margin:7px 0 0; font-size:13px; }
    .track-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; }
    .track {
      background:var(--panel); border:1px solid var(--line); border-radius:var(--radius);
      padding:17px; min-width:0;
    }
    .cover { height:145px; border-radius:calc(var(--radius) - 5px); margin-bottom:15px; position:relative; overflow:hidden; background:linear-gradient(135deg,#252b36,#101218); }
    .cover.c2 { background:radial-gradient(circle at 70% 30%,#d1a5ff,transparent 30%),linear-gradient(135deg,#30233d,#12131a); }
    .cover.c3 { background:radial-gradient(circle at 35% 65%,#b7ff5a,transparent 27%),linear-gradient(135deg,#243329,#101218); }
    .cover:after { content:""; position:absolute; width:120px; height:120px; border:1px solid rgba(255,255,255,.35); border-radius:50%; top:12px; right:22px; }
    .track-title { font-weight:800; margin:0 0 5px; }
    .track-meta { color:var(--muted); font-size:12px; }
    .track-bottom { display:flex; align-items:center; justify-content:space-between; margin-top:16px; }
    .tag { color:var(--accent); font-size:10px; letter-spacing:.1em; text-transform:uppercase; font-weight:800; }
    .play { width:36px; height:36px; border-radius:50%; border:0; background:var(--accent); color:#10130b; font-weight:900; }
    .profile-section { margin:68px 0 80px; display:grid; grid-template-columns: .8fr 1.2fr; gap:18px; }
    .profile-card,.about-card { border:1px solid var(--line); border-radius:var(--radius); background:var(--panel); padding:24px; }
    .avatar { width:64px; height:64px; border-radius:22px; background:var(--accent); color:#10130b; display:grid; place-items:center; font-size:23px; font-weight:900; margin-bottom:16px; }
    .profile-name { font-size:22px; font-weight:900; }
    .muted { color:var(--muted); }
    .stats { display:flex; gap:25px; margin-top:20px; }
    .stat strong { display:block; font-size:19px; }
    .stat span { color:var(--muted); font-size:11px; }
    footer { border-top:1px solid var(--line); padding:25px 0 38px; color:var(--muted); font-size:12px; display:flex; justify-content:space-between; gap:20px; }
    .studio-launch { position:fixed; right:18px; bottom:18px; z-index:30; box-shadow:0 10px 40px rgba(0,0,0,.4); }
    .studio {
      position:fixed; inset:0; z-index:50; display:none; background:rgba(0,0,0,.65); backdrop-filter:blur(8px);
      padding:18px; overflow:auto;
    }
    .studio.open { display:grid; place-items:center; }
    .studio-window { width:min(980px,100%); max-height:min(850px,calc(100vh - 36px)); overflow:auto; background:#101218; border:1px solid rgba(255,255,255,.14); border-radius:24px; box-shadow:0 30px 100px rgba(0,0,0,.6); }
    .studio-header { display:flex; align-items:center; justify-content:space-between; padding:20px 22px; border-bottom:1px solid var(--line); position:sticky; top:0; background:#101218; z-index:2; }
    .studio-header strong { letter-spacing:.12em; }
    .studio-body { display:grid; grid-template-columns:1fr 1fr; gap:22px; padding:22px; }
    .control-group { border:1px solid var(--line); border-radius:16px; padding:16px; margin-bottom:12px; background:rgba(255,255,255,.02); }
    .control-group h3 { margin:0 0 14px; font-size:13px; }
    .control-row { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:12px 0; }
    .control-row label { color:#c6cad4; font-size:12px; }
    .control-row input[type="range"] { width:48%; accent-color:var(--accent); }
    .control-row input[type="color"] { width:48px; height:32px; border:0; background:transparent; }
    .control-row select { max-width:55%; padding:8px; border:1px solid var(--line); border-radius:10px; background:#191d26; color:var(--text); }
    .preview { border:1px dashed rgba(255,255,255,.2); border-radius:16px; padding:18px; min-height:300px; }
    .preview h3 { margin:0 0 8px; font-size:20px; }
    .preview-card { background:var(--panel-2); border:1px solid var(--line); border-radius:var(--radius); padding:16px; margin:15px 0; }
    .preview-actions { display:flex; flex-wrap:wrap; gap:9px; margin-top:14px; }
    .studio-footer { padding:16px 22px 22px; border-top:1px solid var(--line); display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .notice { color:var(--muted); font-size:11px; line-height:1.5; }
    .toast { position:fixed; left:50%; bottom:22px; transform:translateX(-50%); background:#e9ffd1; color:#15200b; border-radius:999px; padding:10px 16px; font-size:12px; font-weight:800; z-index:100; display:none; }
    .toast.show { display:block; }
    body[data-layout="vertical"] .nav { align-items:flex-start; flex-direction:column; padding:16px 0; }
    body[data-layout="vertical"] .nav-links { flex-wrap:wrap; }
    body[data-layout="wide"] .shell { width:min(1380px,calc(100% - 32px)); }
    @media (max-width:760px) {
      .shell { width:min(100% - 28px, var(--content-width)); }
      .nav { min-height:66px; }
      .nav-links { display:none; }
      .hero { padding:48px 0 35px; grid-template-columns:1fr; gap:25px; }
      .hero-art { min-height:230px; }
      .orb { width:145px; height:145px; }
      .track-grid { grid-template-columns:1fr; }
      .cover { height:165px; }
      .profile-section { grid-template-columns:1fr; margin:45px 0 60px; }
      .studio { padding:8px; }
      .studio-window { max-height:calc(100vh - 16px); border-radius:18px; }
      .studio-body { grid-template-columns:1fr; padding:14px; gap:8px; }
      .studio-header { padding:15px; }
      .studio-footer { padding:14px; align-items:flex-start; flex-direction:column; }
      footer { flex-direction:column; }
      .studio-launch { right:12px; bottom:12px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="shell nav">
      <div class="brand"><span class="brand-mark">U</span> UNHEARD</div>
      <nav class="nav-links">
        <a href="#discover">Открытия</a><a href="#artists">Артисты</a><a href="#profile">Профиль</a>
      </nav>
      <div class="nav-actions">
        <button class="btn btn-quiet" id="profileNav">Профиль</button>
        <button class="btn btn-primary" id="discoverNav">Исследовать</button>
      </div>
    </div>
  </header>

  <main class="shell">
    <section class="hero" id="discover">
      <div>
        <div class="eyebrow">Independent music • New voices</div>
        <h1>Музыка, которую ещё <span style="color:var(--accent)">не услышали.</span></h1>
        <p>UNHEARD — пространство для независимых артистов и слушателей. Находи новые имена, открывай необычное звучание и поддерживай тех, кто только начинает свой путь.</p>
        <div class="hero-actions">
          <button class="btn btn-primary" id="exploreBtn">Слушать открытия ↗</button>
          <button class="btn" id="profileBtn">Мой профиль</button>
        </div>
      </div>
      <div class="hero-art" aria-label="Абстрактная иллюстрация UNHEARD">
        <div class="orb"></div>
        <div class="art-label">SOUND WITHOUT BORDERS / 001</div>
      </div>
    </section>

    <section id="artists">
      <div class="section-head">
        <div><h2>Находки недели</h2><p>Тестовые карточки — скоро здесь будут реальные релизы.</p></div>
        <span class="eyebrow">CURATED FOR YOU</span>
      </div>
      <div class="track-grid">
        <article class="track">
          <div class="cover"></div><p class="track-title">Тихий сигнал</p><div class="track-meta">northside · alternative</div>
          <div class="track-bottom"><span class="tag">New voice</span><button class="play" aria-label="Демо воспроизведение">▶</button></div>
        </article>
        <article class="track">
          <div class="cover c2"></div><p class="track-title">После полуночи</p><div class="track-meta">mirae · electronic</div>
          <div class="track-bottom"><span class="tag">Rising</span><button class="play" aria-label="Демо воспроизведение">▶</button></div>
        </article>
        <article class="track">
          <div class="cover c3"></div><p class="track-title">Неон внутри</p><div class="track-meta">lowkey june · indie</div>
          <div class="track-bottom"><span class="tag">Fresh drop</span><button class="play" aria-label="Демо воспроизведение">▶</button></div>
        </article>
      </div>
    </section>

    <section class="profile-section" id="profile">
      <div class="profile-card">
        <div class="avatar">W</div>
        <div class="eyebrow">YOUR SPACE · TEST PROFILE</div>
        <div class="profile-name">Wordy</div>
        <p class="muted">Слушатель · участник UNHEARD</p>
        <div class="stats">
          <div class="stat"><strong>12</strong><span>Открытий</span></div>
          <div class="stat"><strong>04</strong><span>Рецензии</span></div>
          <div class="stat"><strong>—</strong><span>Подписчики</span></div>
        </div>
      </div>
      <div class="about-card">
        <div class="eyebrow">PROFILE NOTE</div>
        <h2 style="margin-top:12px">Твой музыкальный след.</h2>
        <p class="muted" style="line-height:1.7">Здесь будет твоя активность: любимые релизы, оценки, содержательные рецензии и артисты, за которыми ты следишь. Сейчас профиль работает в демонстрационном режиме — регистрация ещё не подключена.</p>
        <button class="btn" id="editProfile">Настроить профиль</button>
      </div>
    </section>
  </main>

  <footer class="shell"><span>© 2026 UNHEARD. Independent by nature.</span><span>Discover · Listen · Review · Support</span></footer>

  <button class="btn btn-primary studio-launch" id="openStudio">✦ UNHEARD Studio</button>

  <div class="studio" id="studio" role="dialog" aria-modal="true" aria-label="UNHEARD Studio">
    <div class="studio-window">
      <div class="studio-header">
        <div><div class="eyebrow">DESIGN CONTROL</div><strong>UNHEARD STUDIO</strong></div>
        <button class="btn btn-quiet" id="closeStudio" aria-label="Закрыть редактор">✕</button>
      </div>
      <div class="studio-body">
        <div>
          <div class="control-group">
            <h3>Визуальный стиль</h3>
            <div class="control-row"><label for="accent">Акцентный цвет</label><input id="accent" type="color" value="#b7ff5a"></div>
            <div class="control-row"><label for="radius">Скругление карточек</label><input id="radius" type="range" min="0" max="36" value="18"><output id="radiusOut">18 px</output></div>
            <div class="control-row"><label for="buttonRadius">Форма кнопок</label><select id="buttonRadius"><option value="999px">Капсула</option><option value="18px">Мягкая</option><option value="8px">Квадратная</option><option value="0px">Прямая</option></select></div>
            <div class="control-row"><label for="fontScale">Размер текста</label><input id="fontScale" type="range" min="0.9" max="1.15" step="0.05" value="1"><output id="fontOut">100%</output></div>
          </div>
          <div class="control-group">
            <h3>Расположение</h3>
            <div class="control-row"><label for="layout">Направление шапки</label><select id="layout"><option value="horizontal">Горизонтальное</option><option value="vertical">Вертикальное</option></select></div>
            <div class="control-row"><label for="width">Ширина контента</label><select id="width"><option value="1120px">Обычная</option><option value="1380px">Широкая</option></select></div>
          </div>
          <div class="control-group">
            <h3>Действия</h3>
            <div class="preview-actions">
              <button class="btn btn-primary" id="saveDesign">Сохранить дизайн</button>
              <button class="btn" id="resetDesign">Сбросить</button>
            </div>
            <p class="notice">Настройки сохраняются в этом браузере на этом устройстве. Это первая версия Studio: изменения пока локальные и не синхронизируются между посетителями.</p>
          </div>
        </div>
        <div>
          <div class="eyebrow">LIVE PREVIEW</div>
          <div class="preview" id="livePreview">
            <h3>Так будет выглядеть интерфейс</h3>
            <p class="muted">Изменяй настройки слева — предпросмотр обновится сразу.</p>
            <div class="preview-card">
              <div class="eyebrow">FEATURED ARTIST</div>
              <h3 style="margin-top:9px">Новый звук. Новое имя.</h3>
              <p class="muted">Карточка, кнопки и типографика подстраиваются под выбранный стиль.</p>
              <div class="preview-actions"><button class="btn btn-primary">Открыть профиль</button><button class="btn">Подробнее</button></div>
            </div>
            <div class="preview-actions"><span class="tag">UNHEARD / PREVIEW</span></div>
          </div>
        </div>
      </div>
      <div class="studio-footer">
        <span class="notice">UNHEARD Studio · версия 0.1 · тестовый режим</span>
        <button class="btn" id="doneStudio">Готово</button>
      </div>
    </div>
  </div>
  <div class="toast" id="toast">Настройки сохранены на этом устройстве</div>

  <script>
    const $ = (id) => document.getElementById(id);
    const defaults = { accent:"#b7ff5a", radius:18, buttonRadius:"999px", fontScale:1, layout:"horizontal", width:"1120px" };
    const controls = ["accent","radius","buttonRadius","fontScale","layout","width"];

    function applySettings(s) {
      document.documentElement.style.setProperty("--accent", s.accent);
      document.documentElement.style.setProperty("--radius", s.radius + "px");
      document.documentElement.style.setProperty("--button-radius", s.buttonRadius);
      document.documentElement.style.setProperty("--font-scale", s.fontScale);
      document.documentElement.style.setProperty("--content-width", s.width);
      document.body.dataset.layout = s.layout;
      $("radiusOut").textContent = s.radius + " px";
      $("fontOut").textContent = Math.round(s.fontScale * 100) + "%";
      $("accent").value = s.accent;
      $("radius").value = s.radius;
      $("buttonRadius").value = s.buttonRadius;
      $("fontScale").value = s.fontScale;
      $("layout").value = s.layout;
      $("width").value = s.width;
    }

    function readSettings() {
      return {
        accent:$("accent").value,
        radius:Number($("radius").value),
        buttonRadius:$("buttonRadius").value,
        fontScale:Number($("fontScale").value),
        layout:$("layout").value,
        width:$("width").value
      };
    }

    let current = {...defaults};
    try {
      const stored = localStorage.getItem("unheard-studio-settings");
      if (stored) current = {...defaults, ...JSON.parse(stored)};
    } catch (e) {}
    applySettings(current);

    controls.forEach(id => {
      $(id).addEventListener("input", () => {
        current = readSettings();
        applySettings(current);
      });
      $(id).addEventListener("change", () => {
        current = readSettings();
        applySettings(current);
      });
    });

    function openStudio() { $("studio").classList.add("open"); document.body.style.overflow="hidden"; }
    function closeStudio() { $("studio").classList.remove("open"); document.body.style.overflow=""; }
    $("openStudio").addEventListener("click", openStudio);
    $("closeStudio").addEventListener("click", closeStudio);
    $("doneStudio").addEventListener("click", closeStudio);
    $("studio").addEventListener("click", e => { if (e.target === $("studio")) closeStudio(); });

    $("saveDesign").addEventListener("click", () => {
      current = readSettings();
      try { localStorage.setItem("unheard-studio-settings", JSON.stringify(current)); } catch (e) {}
      $("toast").classList.add("show");
      setTimeout(() => $("toast").classList.remove("show"), 2200);
    });

    $("resetDesign").addEventListener("click", () => {
      current = {...defaults};
      applySettings(current);
      try { localStorage.removeItem("unheard-studio-settings"); } catch (e) {}
    });

    $("profileNav").addEventListener("click", () => $("profile").scrollIntoView({behavior:"smooth"}));
    $("profileBtn").addEventListener("click", () => $("profile").scrollIntoView({behavior:"smooth"}));
    $("profileNav").addEventListener("keydown", e => { if(e.key==="Enter") $("profile").scrollIntoView(); });
    $("discoverNav").addEventListener("click", () => $("discover").scrollIntoView({behavior:"smooth"}));
    $("exploreBtn").addEventListener("click", () => $("artists").scrollIntoView({behavior:"smooth"}));
    $("editProfile").addEventListener("click", () => {
      alert("Профиль пока демонстрационный. Редактирование и регистрация будут добавлены следующим этапом.");
    });
    document.querySelectorAll(".play").forEach(button => button.addEventListener("click", () => {
      alert("Это демонстрационная карточка. Подключение музыкального плеера добавим отдельно.");
    }));
    document.addEventListener("keydown", e => { if(e.key==="Escape") closeStudio(); });
  </script>
</body>
</html>`;