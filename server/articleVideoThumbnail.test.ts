import { describe, expect, it } from "vitest";
import { videoThumbnailUrl } from "../client/src/components/ArticleVideo";

describe("miniatura de video", () => {
  it("usa solo la miniatura propia de YouTube cuando corresponde", () => {
    expect(videoThumbnailUrl("https://youtu.be/abcDEF12345")).toBe(
      "https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg"
    );
  });

  it("no asigna una imagen externa a un video propio", () => {
    expect(videoThumbnailUrl("https://media.patriacr.com/video.mp4")).toBeNull();
  });
});
