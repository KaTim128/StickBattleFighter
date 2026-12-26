/**
 * The Public Save service, bundled in by `scripts/build.mjs` (it aliases this module name to `src/config/publish-service.ts`). Declared by hand for the
 * same reason as `game-sim`: it validates configs against the whole fighter library, which cannot be type-checked against the Workers types. The game's
 * own typecheck and `tests/unit/config/publish-service.test.ts` cover it.
 */
declare module 'config-service' {
  export interface PublishEnv {
    readonly ADMIN_TOKEN?: string;
    readonly GITHUB_TOKEN?: string;
    readonly GITHUB_REPO?: string;
    readonly CONFIG_BRANCH?: string;
    readonly GITHUB_API?: string;
  }
  /** Whether a path is served by the publish service (the Worker forwards exactly these). */
  export function isPublishPath(pathname: string): boolean;
  /** The page that switches the game online or offline, and where it is served. */
  export const SITE_PAGE_PATH: string;
  export function sitePage(nonce: string): Response;
  export function handleConfigRequest(
    request: Request,
    env: PublishEnv,
    gh?: typeof fetch,
    info?: { readonly client?: string; readonly now?: number },
  ): Promise<Response>;
}
