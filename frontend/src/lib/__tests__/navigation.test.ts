import { describe, expect, it } from "vitest";
import {
  APP_NAV_ITEMS,
  MOBILE_PRIMARY_NAV_HREFS,
  PARTNER_PORTAL_ROUTE,
} from "../navigation";

describe("BreakLoop navigation configuration", () => {
  it("defines unique authenticated workspace routes", () => {
    const hrefs = APP_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("/festive-shield");
    expect(hrefs).toContain("/support-circle");
  });

  it("maps every mobile primary nav href to a defined app route", () => {
    const definedHrefs = new Set(APP_NAV_ITEMS.map((item) => item.href));
    for (const href of MOBILE_PRIMARY_NAV_HREFS) {
      expect(definedHrefs.has(href)).toBe(true);
    }
  });

  it("keeps support partner portal distinct", () => {
    expect(PARTNER_PORTAL_ROUTE.href).toBe("/support-partner");
  });
});
