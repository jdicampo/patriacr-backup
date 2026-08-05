export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  /**
   * Meta (Facebook / Instagram) publishing credentials.
   *
   * `metaPageToken` must be a long-lived *Page* access token, not a user token:
   * posting a comment as the Page with a user token fails with error 1705.
   * `metaIgId` stays empty until @patriacr is converted to a professional
   * account and linked to the Page — Instagram publishing is skipped while it is
   * missing instead of failing the whole run.
   *
   * `metaAppSecret` is what makes a *permanent* Page token possible: Meta only
   * exchanges a short-lived token for a long-lived one when the caller proves it
   * owns the app. Without it, every token the owner pastes expires within hours.
   */
  metaPageId: process.env.META_PAGE_ID ?? "",
  metaPageToken: process.env.META_PAGE_TOKEN ?? "",
  metaIgId: process.env.META_IG_ID ?? "",
  metaAppId: process.env.META_APP_ID ?? "",
  metaAppSecret: process.env.META_APP_SECRET ?? "",
};
