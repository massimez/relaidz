import {
  AuthError,
  CarrierError,
  NotFoundError,
  RateLimitError,
  RelaiDzError,
  ValidationError,
} from "./errors.ts";
import type { CarrierId, FetchLike } from "./types.ts";

const TRAILING_SLASHES_RE = /\/+$/u;

export interface HttpClientOptions {
  baseUrl: string;
  carrier: CarrierId;
  fetch?: FetchLike;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
}

async function parsePayload(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

function parseRetryAfterSeconds(res: Response): number | undefined {
  const raw = res.headers.get("retry-after");
  if (!raw) {
    return undefined;
  }
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds;
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return undefined;
}

/**
 * Tiny Fetch-based HTTP client (zero dependencies, injected by composition).
 */
export class HttpClient {
  private readonly carrier: CarrierId;
  private readonly baseUrl: string;
  private readonly defaultHeaders: Record<string, string>;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(options: HttpClientOptions) {
    this.carrier = options.carrier;
    this.baseUrl = options.baseUrl.replace(TRAILING_SLASHES_RE, "");
    this.defaultHeaders = options.headers ?? {};
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchFn = options.fetch ?? globalThis.fetch;
  }

  async request<T = unknown>(opts: RequestOptions): Promise<T> {
    const res = await this.execute(opts, "application/json");
    const payload = await parsePayload(res);

    if (!res.ok) {
      this.throwForStatus(res, payload);
    }

    return payload as T;
  }

  /**
   * Fetch raw binary bytes (e.g. PDF shipping labels) with the same timeout & error handling.
   */
  async requestBytes(opts: RequestOptions): Promise<Uint8Array> {
    const res = await this.execute(opts, "application/pdf, */*");

    if (!res.ok) {
      const payload = await parsePayload(res);
      this.throwForStatus(res, payload);
    }

    return new Uint8Array(await res.arrayBuffer());
  }

  private async execute(
    opts: RequestOptions,
    defaultAccept: string
  ): Promise<Response> {
    const url = this.buildUrl(opts.path, opts.query);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: defaultAccept,
        ...this.defaultHeaders,
        ...opts.headers,
      };

      let body: string | undefined;
      if (opts.body !== undefined) {
        if (!hasHeader(headers, "content-type")) {
          headers["Content-Type"] = "application/json";
        }
        body = JSON.stringify(opts.body);
      }

      return await this.fetchFn(url, {
        method: opts.method ?? "GET",
        headers,
        body,
        signal: controller.signal,
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        throw new CarrierError(`Request timed out after ${this.timeoutMs}ms`, {
          carrier: this.carrier,
          cause: err,
        });
      }
      if (err instanceof RelaiDzError) {
        throw err;
      }
      throw new CarrierError(
        `Network error calling ${this.carrier}: ${err instanceof Error ? err.message : String(err)}`,
        { carrier: this.carrier, cause: err }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private buildUrl(path: string, query?: RequestOptions["query"]): string {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${cleanPath}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined) {
          url.searchParams.set(k, String(v));
        }
      }
    }
    return url.toString();
  }

  private throwForStatus(res: Response, payload: unknown): never {
    const { status } = res;
    const msg = `[${this.carrier}] HTTP ${status}`;
    if (status === 401 || status === 403) {
      throw new AuthError(msg, this.carrier, payload, status);
    }
    if (status === 404) {
      throw new NotFoundError(msg, this.carrier, payload);
    }
    if (status === 429) {
      throw new RateLimitError(
        msg,
        this.carrier,
        payload,
        parseRetryAfterSeconds(res)
      );
    }
    if (status === 400 || status === 422) {
      throw new ValidationError(msg, this.carrier, payload, status);
    }
    throw new CarrierError(msg, {
      carrier: this.carrier,
      statusCode: status,
      details: payload,
    });
  }
}
