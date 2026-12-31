import { afterEach, describe, expect, it } from "vitest";

import {
  DIRECT_UPLOAD_THRESHOLD_BYTES,
  setDirectUploadOrigin,
  uploadTarget,
} from "./direct-upload";

const big = () => {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(DIRECT_UPLOAD_THRESHOLD_BYTES + 1)], "a.pdf"));
  return form;
};

describe("uploadTarget", () => {
  afterEach(() => setDirectUploadOrigin(undefined));

  it("keeps the proxy where the deployment did not opt in", () => {
    expect(uploadTarget("/api/kb/1/documents", big(), "t")).toEqual({
      url: "/api/kb/1/documents",
      headers: {},
    });
  });

  it("sends a large body to the API with the browser's own token", () => {
    setDirectUploadOrigin("https://api.example.com");
    expect(uploadTarget("/api/kb/1/documents?index=false", big(), "t")).toEqual({
      url: "https://api.example.com/api/v1/kb/1/documents?index=false",
      headers: { Authorization: "Bearer t" },
    });
    expect(
      uploadTarget("/api/x", new Blob([new Uint8Array(DIRECT_UPLOAD_THRESHOLD_BYTES + 1)]), "t")
        .url,
    ).toBe("https://api.example.com/api/v1/x");
  });

  it("keeps the proxy for small bodies, other origins and a signed-out browser", () => {
    setDirectUploadOrigin("https://api.example.com");
    const small = new FormData();
    small.set("name", "x");
    expect(uploadTarget("/api/x", small, "t").url).toBe("/api/x");
    expect(uploadTarget("/api/x", "{}", "t").url).toBe("/api/x");
    expect(uploadTarget("/api/x", big(), null).url).toBe("/api/x");
    expect(uploadTarget("https://elsewhere.example/x", big(), "t").headers).toEqual({});
  });
});
