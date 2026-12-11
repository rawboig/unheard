export default function App() {
  return (
    <main className="migration-shell">
      <header className="migration-header">
        <a className="wordmark" href="/" aria-label="UNHEARD home">
          UN<span>HEARD</span>
        </a>
        <span className="migration-label">NEW FRONTEND</span>
      </header>

      <section className="migration-intro">
        <p className="eyebrow">INDEPENDENT MUSIC PLATFORM</p>
        <h1>UNHEARD</h1>
        <p className="intro-copy">
          Новая архитектура интерфейса. Сейчас мы переносим существующие
          возможности поэтапно, не затрагивая рабочую версию сайта.
        </p>
        <div className="migration-status">
          <span className="status-dot" />
          React workspace готов к переносу компонентов
        </div>
      </section>
    </main>
  );
}
