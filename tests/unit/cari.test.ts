import { describe, expect, it } from "vitest";
import { polaLiteral } from "@/lib/cari";

describe("polaLiteral", () => {
  it("meng-escape wildcard LIKE dan garis miring terbalik", () => {
    expect(polaLiteral("50%")).toBe("50\\%");
    expect(polaLiteral("a_b")).toBe("a\\_b");
    expect(polaLiteral("c:\\x")).toBe("c:\\\\x");
    expect(polaLiteral("Siti Aminah")).toBe("Siti Aminah");
  });
});
