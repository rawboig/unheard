import React, { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";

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
  blue: "210 100% 70%",
  purple: "278 100% 76%",
  green: "145 90% 68%",
  red: "4 100% 72%",
  orange: "28 100% 70%",
} as const;

const sizeMap = {
  sm: "w-48 h-64",
  md: "w-64 h-80",
  lg: "w-80 h-96",
} as const;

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

  const updateSpotlight = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    card.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
    card.style.setProperty("--spot-opacity", "1");
  };

  const clearSpotlight = () => {
    cardRef.current?.style.setProperty("--spot-opacity", "0");
  };

  const styles = {
    "--spot-color": glowColorMap[glowColor],
    "--spot-x": "50%",
    "--spot-y": "50%",
    "--spot-opacity": "0",
    ...(width !== undefined ? { width: typeof width === "number" ? `${width}px` : width } : {}),
    ...(height !== undefined ? { height: typeof height === "number" ? `${height}px` : height } : {}),
  } as CSSProperties;

  return (
    <div
      ref={cardRef}
      onPointerEnter={updateSpotlight}
      onPointerMove={updateSpotlight}
      onPointerLeave={clearSpotlight}
      style={styles}
      className={`spotlight-card-glass ${customSize ? "" : sizeMap[size]} ${!customSize ? "aspect-[3/4]" : ""} ${className}`}
    >
      {children}
    </div>
  );
};

export { GlowCard };
