import Link from "next/link";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string;
  showTagline?: boolean;
  className?: string;
}

export function BrandLogo({
  href = "/",
  showTagline = false,
  className,
}: BrandLogoProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest text-cream shadow-xs dark:bg-teal dark:text-ink"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3a9 9 0 0 1 7.8 4.5" />
          <path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-8.5-6" />
          <path d="M3.5 9.5A9 9 0 0 1 9 3.5" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <span className="flex flex-col">
        <span className="text-base font-semibold tracking-tight text-foreground">
          BreakLoop
        </span>
        {showTagline ? (
          <span className="text-[11px] font-medium text-muted-foreground">
            Break the habit. Not the connection.
          </span>
        ) : null}
      </span>
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      prefetch={false}
      className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </Link>
  );
}
