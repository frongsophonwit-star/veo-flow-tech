import { describe, it, expect } from "vitest";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { translations } from "@/lib/i18n/translations";

describe("Navigation & Thai-First Language Standard", () => {
  it("defines all 8 routes in the expected order", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(hrefs).toEqual([
      "/",
      "/studio",
      "/motion",
      "/library",
      "/models",
      "/settings",
      "/audio",
      "/editor",
    ]);
  });

  it("uses pure Thai labels for all 8 navigation items", () => {
    const thaiOnlyRegex = /^[\u0E00-\u0E7F\s]+$/;
    for (const item of NAV_ITEMS) {
      const label = translations.th.nav[item.key];
      expect(label.length).toBeGreaterThan(0);
      expect(thaiOnlyRegex.test(label)).toBe(true);
    }
  });
});
