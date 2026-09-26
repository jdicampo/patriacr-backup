import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { adminRouter } from "./routers/admin";
import { crearNoticiaRouter } from "./routers/crearNoticia";
import { editorRouter } from "./routers/editor";
import { publicRouter } from "./routers/public";
import { socialRouter } from "./routers/social";

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  /** Public newsroom surface: homepage, sections, articles, forms. */
  site: publicRouter,
  /** Editorial dashboard, restricted to users with the admin role. */
  admin: adminRouter,
  /** Restricted workbench: an editor can retrieve only their own assignments. */
  editor: editorRouter,
  /** The /crearnoticia desk: ingest a source, draft the note, publish it. */
  crearNoticia: crearNoticiaRouter,
  /** Social distribution control room: settings, counters, manual pushes. */
  social: socialRouter,
});

export type AppRouter = typeof appRouter;
