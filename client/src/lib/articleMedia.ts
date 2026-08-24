export function shouldRenderArticleCover(
  imageUrl: string | null | undefined,
  videoUrl: string | null | undefined
): boolean {
  return Boolean(imageUrl?.trim()) && !Boolean(videoUrl?.trim());
}
