import handler from "vinext/server/app-router-entry";

import { collect } from "../acquisition/collector";

interface Env {
  DB: {
    prepare(sql: string): { bind(...values: (string | number)[]): unknown };
    batch(statements: unknown[]): Promise<unknown>;
  };
  ASSETS: {
    fetch(input: Request): Promise<Response>;
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const worker = {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    if (new URL(request.url).pathname === "/api/acquisition") {
      return collect(request, async statements => {
        await env.DB.batch(statements.map(({ sql, values }) => env.DB.prepare(sql).bind(...values)));
      });
    }
    return handler.fetch(request, env, ctx);
  },
};

export default worker;
