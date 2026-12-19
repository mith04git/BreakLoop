import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BookOpen,
  CalendarHeart,
  Compass,
  HeartHandshake,
  LayoutDashboard,
  LifeBuoy,
  Settings,
  Sparkles,
  Users,
  Watch,
} from "lucide-react";

export type NavGroup = "core" | "signals" | "support" | "account";

export interface AppRouteItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  group: NavGroup;
  phase: string;
  description: string;
}

export const APP_NAV_ITEMS: AppRouteItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    shortLabel: "Home",
    icon: LayoutDashboard,
    group: "core",
    phase: "Phase 2",
    description: "Recovery streaks, smoke-free savings, and craving check-in trends.",
  },
  {
    href: "/quit-plan",
    label: "Quit Plan",
    shortLabel: "Plan",
    icon: Compass,
    group: "core",
    phase: "Phase 2",
    description: "Personalized quit timeline, dependence profile, and trigger map.",
  },
  {
    href: "/craving-rescue",
    label: "Craving Rescue",
    shortLabel: "Rescue",
    icon: LifeBuoy,
    group: "core",
    phase: "Phase 3",
    description: "Evidence-informed breathing, urge surfing, and 4Ds coping tools.",
  },
  {
    href: "/wearable",
    label: "Wearable Sync",
    shortLabel: "Wearable",
    icon: Watch,
    group: "signals",
    phase: "Optional",
    description:
      "Optional manual/Health Connect sync & simulation (boAt Storm unverified).",
  },
  {
    href: "/insights",
    label: "Explainable Insights",
    shortLabel: "Insights",
    icon: Activity,
    group: "signals",
    phase: "Active",
    description: "Transparent physiological baselines, signal guards, and vulnerability factors.",
  },
  {
    href: "/festive-shield",
    label: "Festive Shield",
    shortLabel: "Festive",
    icon: CalendarHeart,
    group: "signals",
    phase: "Phase 6",
    description: "Social event protection for Christmas, New Year, and winter weddings.",
  },
  {
    href: "/support-circle",
    label: "Support Circle",
    shortLabel: "Circle",
    icon: Users,
    group: "support",
    phase: "Phase 5",
    description: "Consent-based trusted contacts, invitations, and outreach controls.",
  },
  {
    href: "/resources",
    label: "Cessation Resources",
    shortLabel: "Resources",
    icon: BookOpen,
    group: "support",
    phase: "Phase 5",
    description: "Verified quitlines, educational guides, and professional cessation support.",
  },
  {
    href: "/onboarding",
    label: "Onboarding",
    shortLabel: "Setup",
    icon: Sparkles,
    group: "account",
    phase: "Phase 2",
    description: "Smoking history and non-diagnostic nicotine dependence reflection.",
  },
  {
    href: "/settings",
    label: "Privacy & Settings",
    shortLabel: "Settings",
    icon: Settings,
    group: "account",
    phase: "Phase 5",
    description: "Theme, notification consent, data provenance transparency, and export.",
  },
];

export const MOBILE_PRIMARY_NAV_HREFS = [
  "/dashboard",
  "/craving-rescue",
  "/wearable",
  "/festive-shield",
  "/support-circle",
] as const;

export const PARTNER_PORTAL_ROUTE = {
  href: "/support-partner",
  label: "Support Partner Portal",
  icon: HeartHandshake,
} as const;
