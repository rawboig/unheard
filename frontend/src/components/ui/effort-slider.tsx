"use client";

import * as React from "react";

export interface EffortSliderProps
  extends Omit<React.ComponentProps<"div">, "onChange"> {
  /** Criterion displayed above the slider. */
  label: string;
  /** Current score. UNHEARD uses a 0–20 range for each criterion. */
  value: number;
  /** Called whenever the score changes. */
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  lang?: string;
}

/**
 * A numeric adaptation of the supplied EffortSlider interaction.
 * It keeps UNHEARD's existing 0–20 rating model while using the dotted,
 * spring-like slider surface and illuminated progress trail from the reference.
 */
export function EffortSlider({
  label,
  value,
  onValueChange,
  min = 0,
  max = 20,
  disabled = false,
  lang = "ru",
  className,
  ...props
}: EffortSliderProps) {
  const safeMax = Math.max(min + 1, max);
  const score = Math.min(safeMax, Math.max(min, Number.isFinite(value) ? value : min));
  const progress = ((score - min) / (safeMax - min)) * 100;
  const ticks = React.useMemo(
    () => Array.from({ length: safeMax - min + 1 }, (_, index) => min + index),
    [min, safeMax],
  );

  return (
    <div
      data-slot="effort-slider"
      data-max={score === safeMax ? "true" : "false"}
      data-disabled={disabled ? "true" : "false"}
      className={["effort-slider", className].filter(Boolean).join(" ")}
      {...props}
    >
      <div className="effort-slider-heading">
        <span className="effort-slider-label">{label}</span>
        <output className="effort-slider-value" aria-live="polite">
          {score}<span>/{safeMax}</span>
        </output>
      </div>

      <div className="effort-slider-control">
        <div
          className="effort-slider-track"
          aria-hidden="true"
        >
          <div
            className="effort-slider-fill"
            style={{ width: `${progress}%` }}
          />
          <div className="effort-slider-dots" />
          <div className="effort-slider-major-stops">
            {ticks.filter((tick) => tick === min || tick === safeMax || tick % 5 === 0).map((tick) => (
              <span
                key={tick}
                style={{ left: `${((tick - min) / (safeMax - min)) * 100}%` }}
              />
            ))}
          </div>
          <div
            className="effort-slider-thumb"
            style={{ left: `${progress}%` }}
          >
            <span className="effort-slider-thumb-core" />
          </div>
        </div>

        <input
          className="effort-slider-input"
          type="range"
          min={min}
          max={safeMax}
          step={1}
          value={score}
          disabled={disabled}
          aria-label={label}
          aria-valuetext={`${label}: ${score} ${lang === "en" ? "out of" : "из"} ${safeMax}`}
          onChange={(event) => onValueChange(Number(event.currentTarget.value))}
        />
      </div>

      <div className="effort-slider-scale" aria-hidden="true">
        <span>{min}</span>
        <span>{safeMax}</span>
      </div>
    </div>
  );
}

export default EffortSlider;
