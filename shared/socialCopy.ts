/** Returns a meaningful social post, or an empty string when there is nothing to copy. */
export function copyableSocialPostText(value: string | null | undefined): string {
  return value?.trim() ?? "";
}
