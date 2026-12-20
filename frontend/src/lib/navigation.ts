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
    phase: "Active",
    description: "Daily smoke-free streak, savings, and steady check-ins.",
  },
  {
    href: "/quit-plan",
    label: "Quit Plan",
    shortLabel: "Plan",
    icon: Compass,
    group: "core",
    phase: "Active",
    description: "Your quit timeline, triggers, and personalized coping rules.",
  },
  {
    href: "/craving-rescue",
    label: "Craving Rescue",
    shortLabel: "Rescue",
    icon: LifeBuoy,
    group: "core",
    phase: "Active",
    description: "Calm breathing, delay timers, and coping activities right now.",
  },
  {
    href: "/wearable",
    label: "Wearable Sync",
    shortLabel: "Wearable",
    icon: Watch,
    group: "signals",
    phase: "Optional",
    description: "Optional health signals, manual entries, and live stream simulation.",
  },
  {
    href: "/insights",
    label: "Explainable Insights",
    shortLabel: "Insights",
    icon: Activity,
    group: "signals",
    phase: "Active",
    description: "Clear look at triggers, stress cues, and when cravings peak.",
  },
  {
    href: "/festive-shield",
    label: "Festive Shield",
    shortLabel: "Festive",
    icon: CalendarHeart,
    group: "signals",
    phase: "Active",
    description: "Plan ahead for celebrations, weddings, and social nights.",
  },
  {
    href: "/support-circle",
    label: "Support Circle",
    shortLabel: "Circle",
    icon: Users,
    group: "support",
    phase: "Active",
    description: "Invite people you trust and stay connected on your terms.",
  },
  {
    href: "/resources",
    label: "Cessation Resources",
    shortLabel: "Resources",
    icon: BookOpen,
    group: "support",
    phase: "Active",
    description: "Verified quitlines, medical guides, and coaching support.",
  },
  {
    href: "/onboarding",
    label: "Onboarding",
    shortLabel: "Setup",
    icon: Sparkles,
    group: "account",
    phase: "Active",
    description: "Smoking history reflection and personal goals.",
  },
  {
    href: "/settings",
    label: "Privacy & Settings",
    shortLabel: "Settings",
    icon: Settings,
    group: "account",
    phase: "Active",
    description: "Consent controls, contact access, and recovery data management.",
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
