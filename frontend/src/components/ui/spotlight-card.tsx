import React, { useEffect, useRef, type ReactNode } from "react";

interface GlowCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: "blue" | "purple" | "green" | "red" | "orange";
  size?: "sm" | "md" | "lg";
  width?: string | number;
  height?: string | number;
  customSize?: boolean;
}

const glowColorMap = {
  blue: { base: 220, spread: 200 },
  purple: { base: 280, spread: 300 },
  green: { base: 120, spread: 200 },
  red: { base: 0, spread: 200 },
  orange: { base: 30, spread: 200 },
} as const;

const sizeMap = {
  sm: "w-48 h-64",
  md: "w-64 h-80",
  lg: "w-80 h-96",
} as const;

// One shared pointer listener updates every mounted card, rather than installing
// a document listener for each card in a release grid.
const spotlightCards = new Set<HTMLDivElement>();
let pointerListenerAttached = false;

function syncSpotlightPointer(event: PointerEvent) {
  const x = event.clientX;
  const y = event.clientY;
  const xp = window.innerWidth > 0 ? x / window.innerWidth : 0;
  const yp = window.innerHeight > 0 ? y / window.innerHeight : 0;

  spotlightCards.forEach((card) => {
    card.style.setProperty("--x", x.toFixed(2));
    card.style.setProperty("--xp", xp.toFixed(4));
    card.style.setProperty("--y", y.toFixed(2));
    card.style.setProperty("--yp", yp.toFixed(4));
  });
}

const GlowCard: React.FC<GlowCardProps> = ({
  children,
  className = "",
  glowColor = "blue",
  size = "md",
  width,
  height,
  customSize = false,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    spotlightCards.add(card);
    if (!pointerListenerAttached) {
      document.addEventListener("pointermove", syncSpotlightPointer, { passive: true });
      pointerListenerAttached = true;
    }

    return () => {
      spotlightCards.delete(card);
      if (spotlightCards.size === 0 && pointerListenerAttached) {
        document.removeEventListener("pointermove", syncSpotlightPointer);
        pointerListenerAttached = false;
      }
    };
  }, []);

  const { base, spread } = glowColorMap[glowColor];

  const inlineStyles = {
    "--base": base,
    "--spread": spread,
    "--radius": "14",
    "--border": "3",
    "--backdrop": "hsl(0 0% 60% / 0.12)",
    "--backup-border": "var(--backdrop)",
    "--size": "200",
    "--outer": "1",
    "--border-size": "calc(var(--border, 2) * 1px)",
    "--spotlight-size": "calc(var(--size, 150) * 1px)",
    "--hue": "calc(var(--base) + (var(--xp, 0) * var(--spread, 0)))",
    "--bg-spot-opacity": "0.12",
    "--border-spot-opacity": "0.9",
    "--border-light-opacity": "0.55",
    backgroundImage: `radial-gradient(
      var(--spotlight-size) var(--spotlight-size) at
      calc(var(--x, 0) * 1px)
      calc(var(--y, 0) * 1px),
      hsl(var(--hue, 210) calc(var(--saturation, 100) * 1%) calc(var(--lightness, 70) * 1%) / var(--bg-spot-opacity, 0.1)), transparent
    )`,
    backgroundColor: "var(--backdrop, transparent)",
    backgroundSize: "calc(100% + (2 * var(--border-size))) calc(100% + (2 * var(--border-size)))",
    backgroundPosition: "50% 50%",
    backgroundAttachment: "fixed",
    border: "var(--border-size) solid var(--backup-border)",
    position: "relative" as const,
    touchAction: "pan-y" as const,
  } as React.CSSProperties;

  return (
    <div
      ref={cardRef}
      data-glow
      style={{
        ...inlineStyles,
        ...(width !== undefined ? { width: typeof width === "number" ? `${width}px` : width } : {}),
        ...(height !== undefined ? { height: typeof height === "number" ? `${height}px` : height } : {}),
      }}
      className={`
        ${customSize ? "" : sizeMap[size]}
        ${!customSize ? "aspect-[3/4]" : ""}
        rounded-2xl relative grid grid-rows-[1fr_auto]
        shadow-[0_1rem_2rem_-1rem_black] p-4 gap-4 backdrop-blur-[5px]
        ${className}
      `}
    >
      <div ref={innerRef} data-glow aria-hidden="true" />
      {children}
    </div>
  );
};

export { GlowCard };
