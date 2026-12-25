import {
  LayoutDashboard,
  Sparkles,
  Move3d,
  AudioLines,
  Film,
  FolderKanban,
  Cpu,
  Settings,
  type LucideIcon,
} from "lucide-react";
import type { TranslationDictionary } from "@/lib/i18n/translations";

export type NavKey = keyof Omit<
  TranslationDictionary["nav"],
  | "more"
  | "collapseSidebar"
  | "expandSidebar"
  | "closeMenu"
  | "primaryNavigation"
  | "mobileNavigation"
>;

export interface NavItemConfig {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  primaryMobile?: boolean;
  upcoming?: boolean;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { key: "dashboard", href: "/", icon: LayoutDashboard, primaryMobile: true },
  { key: "studio", href: "/studio", icon: Sparkles, primaryMobile: true },
  { key: "motion", href: "/motion", icon: Move3d, primaryMobile: true },
  { key: "library", href: "/library", icon: FolderKanban, primaryMobile: true },
  { key: "models", href: "/models", icon: Cpu },
  { key: "settings", href: "/settings", icon: Settings },
  { key: "audio", href: "/audio", icon: AudioLines, upcoming: true },
  { key: "editor", href: "/editor", icon: Film, upcoming: true },
];
