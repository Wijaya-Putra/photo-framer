import { describe, expect, it } from "vitest";
import { framedFileName } from "./download-name";

describe("framedFileName", () => {
  it("replaces the extension with -framed.jpg", () => {
    expect(framedFileName("DSCF0412.JPG")).toBe("DSCF0412-framed.jpg");
  });

  it("removes only the last extension of a name with several dots", () => {
    expect(framedFileName("trip.2026.beach.jpeg")).toBe(
      "trip.2026.beach-framed.jpg",
    );
  });

  it("keeps a name with no extension", () => {
    expect(framedFileName("beach")).toBe("beach-framed.jpg");
  });

  it("keeps a name that starts with a dot", () => {
    expect(framedFileName(".beach")).toBe(".beach-framed.jpg");
  });
});
