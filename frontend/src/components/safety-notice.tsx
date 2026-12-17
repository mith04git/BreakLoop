import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface SafetyNoticeProps {
  title?: string;
  message?: string;
  className?: string;
}

export function SafetyNotice({
  title = "Evidence-informed wellness support",
  message = "BreakLoop supports smoking cessation habits and personal reflection. It does not diagnose nicotine addiction, prescribe medication, treat smartwatch signals as proof of cravings, or clinically predict relapse.",
  className,
}: SafetyNoticeProps) {
  return (
    <aside
      aria-label={title}
      className={cn(
        "flex items-start gap-3 rounded-2xl border border-border bg-card/70 px-4 py-3.5 text-xs leading-relaxed text-muted-foreground",
        className
      )}
    >
      <ShieldCheck
        className="mt-0.5 h-4 w-4 shrink-0 text-teal dark:text-mint"
        aria-hidden="true"
      />
      <div>
        <span className="font-semibold text-foreground">{title}: </span>
        <span>{message}</span>
      </div>
    </aside>
  );
}
