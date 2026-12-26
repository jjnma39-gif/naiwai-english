import { useEffect, useState } from "react";
import { useCompanion } from "../context/CompanionContext";
import { CompanionMood } from "../types";

interface CompanionAvatarProps {
  size?: "xs" | "sm" | "md" | "lg" | "stage";
  mood?: CompanionMood;
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<CompanionAvatarProps["size"]>,
  string
> = {
  xs: "w-6 h-6 text-[9px]",
  sm: "w-9 h-9 text-[11px]",
  md: "w-14 h-14 text-xs",
  lg: "w-28 h-28 text-base",
  stage: "w-full max-w-[300px]",
};

export function CompanionAvatar({
  size = "md",
  mood = "idle",
  className = "",
}: CompanionAvatarProps) {
  const { companion: profile } = useCompanion();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profile.imageUrl]);

  const shapeClass =
    size === "xs" || size === "sm" ? "rounded-md" : "rounded-xl";
  const hasImage = !imgFailed && Boolean(profile.imageUrl);

  return (
    <div
      className={`relative inline-flex flex-col items-center ${size === "stage" ? "w-full" : ""} ${className}`}
    >
      {/* Subtle ring for speaking or listening states */}
      {size === "stage" &&
        (mood === "speaking" || mood === "listening" || mood === "thinking") && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1.5 ${shapeClass} border border-accent/45 companion-ring-pulse`}
          />
        )}

      <div
        className={`relative overflow-hidden select-none flex items-center justify-center ${SIZE_CLASSES[size]} ${shapeClass} ${
          hasImage && (size === "xs" || size === "sm" || size === "stage")
            ? ""
            : "border border-line bg-surface-muted"
        }`}
      >
        {hasImage ? (
          <img
            src={profile.imageUrl}
            alt="奶蛙老师 official portrait"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={
              size === "stage"
                ? "block w-full h-auto max-h-[340px] object-contain"
                : "block w-full h-full object-contain"
            }
          />
        ) : size === "stage" ? (
          <div className="w-full aspect-square flex flex-col items-center justify-center gap-2 px-6 text-center bg-canvas text-ink-secondary">
            <span className="font-display text-3xl font-semibold text-ink tracking-tight">
              奶蛙老师
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              Official portrait not uploaded yet
            </span>
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-canvas text-ink font-semibold">
            {size === "xs" ? "蛙" : "奶蛙"}
          </div>
        )}
      </div>
    </div>
  );
}
