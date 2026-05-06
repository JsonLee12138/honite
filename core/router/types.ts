import type { Context, Hono, Next } from 'hono';

export type HTTP_METHODS
  = | 'GET'
    | 'POST'
    | 'PUT'
    | 'DELETE'
    | 'PATCH'
    | 'OPTIONS'
    | 'HEAD';

export type Handler = (
  c: Context,
) => Response | Promise<Response> | void | Promise<void>;
export type Middleware = (c: Context, next: Next) => Promise<void> | void;
export type HandlerChain = Handler | Middleware[];

export interface RouteModule {
  GET?: HandlerChain;
  POST?: HandlerChain;
  PUT?: HandlerChain;
  DELETE?: HandlerChain;
  PATCH?: HandlerChain;
  OPTIONS?: HandlerChain;
  HEAD?: HandlerChain;
  default?: Hono | Middleware;
}

export interface RouteEntry {
  file: string; // absolute path
  pattern: string; // route pattern (e.g. /api/users/:id)
  mod: RouteModule;
  middlewares: Middleware[];
}

export interface ScanOptions {
  apiDir: string; // absolute path to api directory
  apiPrefix: string; // e.g. /api
}

export interface ModuleLoader {
  (absPath: string): Promise<RouteModule>;
}
