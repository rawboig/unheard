import { useMemo, useState } from "react";

export function CoverflowCarousel({ slides = [], showCaption = true, language = "ru", onSlideClick, canDelete = false, onDelete, emptyLabel }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const items = useMemo(() => slides.filter(Boolean), [slides]);
  const count = items.length;
  const active = count ? items[((activeIndex % count) + count) % count] : null;
  const move = (delta) => setActiveIndex((index) => (index + delta + count) % count);
  const getOffset = (index) => {
    let offset = index - (activeIndex % count);
    if (offset > count / 2) offset -= count;
    if (offset < -count / 2) offset += count;
    return offset;
  };

  if (!count) return <div className="portfolio-coverflow-empty">{emptyLabel || (language === "en" ? "No releases yet" : "Пока нет релизов")}</div>;

  return (
    <section className="portfolio-coverflow" aria-label={language === "en" ? "Artist portfolio" : "Портфолио артиста"}>
      <div className="portfolio-coverflow-stage">
        {items.map((slide, index) => {
          const offset = getOffset(index);
          if (Math.abs(offset) > 2) return null;
          const isActive = offset === 0;
          return (
            <button
              type="button"
              key={slide.id || index}
              className={`portfolio-coverflow-card ${isActive ? "is-active" : ""} ${offset < 0 ? "is-left" : offset > 0 ? "is-right" : ""}`}
              style={{ "--coverflow-offset": offset, "--coverflow-depth": Math.abs(offset), transform: `translate(calc(-50% + ${offset * 55}%), -50%) rotateY(${offset * -28}deg) scale(${1 - Math.abs(offset) * 0.13})`, opacity: Math.max(0.42, 1 - Math.abs(offset) * 0.19), zIndex: 10 - Math.abs(offset) }}
              onClick={() => isActive ? onSlideClick?.(slide) : setActiveIndex(index)}
              aria-label={isActive ? (language === "en" ? `Open ${slide.title}` : `Открыть ${slide.title}`) : slide.title}
              aria-current={isActive ? "true" : undefined}
            >
              {slide.src ? <img src={slide.src} alt={slide.alt || ""} draggable="false" /> : <span className="portfolio-coverflow-placeholder"><i>UNHEARD</i></span>}
              {!isActive && <span className="portfolio-coverflow-shade" />}
            </button>
          );
        })}
      </div>
      {showCaption && active && <div className="portfolio-coverflow-caption" key={active.id || activeIndex}>
        <div className="portfolio-coverflow-copy">
          <span className="portfolio-coverflow-kicker">{active.subtitle}</span>
          <h3>{active.title}</h3>
          <div className="portfolio-coverflow-meta">
            {(active.meta || []).map((entry) => <span key={entry.label}><small>{entry.label}</small><strong>{entry.value}</strong></span>)}
          </div>
        </div>
        <div className="portfolio-coverflow-actions">
          {canDelete && active.kind === "album" && <button type="button" className="portfolio-coverflow-delete" onClick={() => onDelete?.(active)} aria-label={language === "en" ? "Delete album" : "Удалить альбом"}>×</button>}
          <button type="button" className="portfolio-coverflow-open" onClick={() => onSlideClick?.(active)}>{language === "en" ? "Open release" : "Открыть релиз"} <span>↗</span></button>
        </div>
      </div>}
      <div className="portfolio-coverflow-controls">
        <button type="button" onClick={() => move(-1)} aria-label={language === "en" ? "Previous release" : "Предыдущий релиз"}>←</button>
        <div className="portfolio-coverflow-dots" aria-label={language === "en" ? "Choose release" : "Выбрать релиз"}>
          {items.map((slide, index) => <button key={slide.id || index} type="button" className={index === activeIndex % count ? "active" : ""} onClick={() => setActiveIndex(index)} aria-label={slide.title} />)}
        </div>
        <span className="portfolio-coverflow-count">{String((activeIndex % count) + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
        <button type="button" onClick={() => move(1)} aria-label={language === "en" ? "Next release" : "Следующий релиз"}>→</button>
      </div>
    </section>
  );
}

export default CoverflowCarousel;
