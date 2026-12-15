import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AuthError,
  CarrierError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from "./errors.ts";
import { HttpClient } from "./http.ts";
import type { FetchLike } from "./types.ts";

describe("HttpClient", () => {
  it("preserves exact HTTP status codes (401/403/400/422/404/429/500) and Retry-After", async () => {
    const makeClient = (status: number, headers?: Record<string, string>) =>
      new HttpClient({
        carrier: "yalidine",
        baseUrl: "https://example.test/",
        fetch: (() =>
          Promise.resolve(
            new Response(JSON.stringify({ message: "err" }), {
              status,
              headers,
            })
          )) as unknown as FetchLike,
      });

    await assert.rejects(
      () => makeClient(401).request({ path: "/x" }),
      (err: unknown) => err instanceof AuthError && err.statusCode === 401
    );
    await assert.rejects(
      () => makeClient(403).request({ path: "/x" }),
      (err: unknown) => err instanceof AuthError && err.statusCode === 403
    );
    await assert.rejects(
      () => makeClient(400).request({ path: "/x" }),
      (err: unknown) => err instanceof ValidationError && err.statusCode === 400
    );
    await assert.rejects(
      () => makeClient(422).request({ path: "/x" }),
      (err: unknown) => err instanceof ValidationError && err.statusCode === 422
    );
    await assert.rejects(
      () => makeClient(404).request({ path: "/x" }),
      NotFoundError
    );
    await assert.rejects(
      () => makeClient(429, { "Retry-After": "12" }).request({ path: "/x" }),
      (err: unknown) =>
        err instanceof RateLimitError && err.retryAfterSeconds === 12
    );
    await assert.rejects(
      () => makeClient(503).request({ path: "/x" }),
      (err: unknown) => err instanceof CarrierError && err.statusCode === 503
    );
  });

  it("handles timeouts, network errors with cause, empty bodies, and case-insensitive Content-Type", async () => {
    const timeoutClient = new HttpClient({
      carrier: "yalidine",
      baseUrl: "https://example.test",
      timeoutMs: 15,
      fetch: ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })) as unknown as FetchLike,
    });
    await assert.rejects(
      () => timeoutClient.request({ path: "/slow" }),
      (err: unknown) =>
        err instanceof CarrierError && err.message.includes("timed out")
    );

    const netErr = new TypeError("socket hang up");
    const netClient = new HttpClient({
      carrier: "yalidine",
      baseUrl: "https://example.test",
      fetch: (() => Promise.reject(netErr)) as unknown as FetchLike,
    });
    await assert.rejects(
      () => netClient.request({ path: "/down" }),
      (err: unknown) => err instanceof CarrierError && err.cause === netErr
    );

    let seenHeaders: Record<string, string> = {};
    const emptyClient = new HttpClient({
      carrier: "yalidine",
      baseUrl: "https://example.test",
      fetch: ((_url: string, init?: RequestInit) => {
        seenHeaders = (init?.headers ?? {}) as Record<string, string>;
        return Promise.resolve(new Response(null, { status: 204 }));
      }) as unknown as FetchLike,
    });
    const res = await emptyClient.request({
      method: "POST",
      path: "/empty",
      headers: { "content-type": "application/merge-patch+json" },
      body: { a: 1 },
    });
    assert.equal(res, null);
    assert.equal(seenHeaders["content-type"], "application/merge-patch+json");
    assert.equal(seenHeaders["Content-Type"], undefined);
  });
});
