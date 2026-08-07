/**
 * YouTube link parsing shared by the server side of the video feature.
 *
 * Lives apart from `videoUpload.ts` so the sitemap can use it without pulling in
 * the upload validation, and apart from the client component so both sides agree
 * on what counts as a YouTube video.
 */
export const youTubeIdFor = (value: string | null | undefined): string | null => {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const match =
    /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/.exec(
      raw
    );
  return match ? match[1] : null;
};

