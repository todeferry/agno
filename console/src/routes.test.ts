import { describe, expect, it } from "vitest";
import { CATALOG, FORBIDDEN_PATHS } from "./catalog";

describe("route table", () => {
  it("does not register hosted Agno account, billing, or upgrade pages", () => {
    const paths = CATALOG.map((section) => section.path);
    for (const forbidden of FORBIDDEN_PATHS) {
      expect(paths).not.toContain(forbidden);
    }
    const joined = paths.join(" ");
    for (const fragment of ["login", "register", "billing", "pricing", "subscription", "invite", "upgrade"]) {
      expect(joined).not.toContain(fragment);
    }
  });
});
