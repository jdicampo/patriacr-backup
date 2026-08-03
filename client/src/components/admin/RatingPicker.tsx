import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Internal-only editorial score. Drives homepage ordering and is never shown
 * on the public site.
 */
export function RatingPicker({
  value,
  onChange,
  size = "md",
  disabled,
}: {
  value: number;
  onChange: (rating: number) => void;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const dimension = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Calificación interna">
      {[1, 2, 3, 4, 5].map(score => (
        <button
          key={score}
          type="button"
          disabled={disabled}
          aria-label={`Calificar con ${score}`}
          onClick={() => onChange(score)}
          className={cn(
            "rounded p-0.5 transition-transform active:scale-95 disabled:opacity-50",
            "hover:text-primary"
          )}>
          <Star
            className={cn(
              dimension,
              score <= value
                ? "fill-primary text-primary"
                : "text-muted-foreground/40"
            )} />
        </button>
      ))}
      <span className="ml-1.5 text-xs font-medium text-muted-foreground">
        {value}/5
      </span>
    </div>
  );
}

