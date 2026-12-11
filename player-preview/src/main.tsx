import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function PlayerWorkspace() {
  return (
    <main className="min-h-screen bg-[#09090b] px-6 py-10 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs uppercase tracking-[0.28em] text-white/40">UNHEARD / PLAYER LAB</p>
        <h1 className="mt-4 font-serif text-4xl">React player workspace</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-white/55">
          Изолированная среда для сборки нового плеера. Рабочая версия сайта и ветка main
          не затрагиваются.
        </p>
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.035] p-6">
          <div className="text-sm text-white/75">Основа React готова.</div>
          <div className="mt-2 text-sm leading-6 text-white/45">
            Сам интерфейс плеера подключим после восстановления недостающих исходных
            фрагментов — без подмены твоих анимаций упрощённой версией.
          </div>
        </div>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PlayerWorkspace />
  </React.StrictMode>,
);
