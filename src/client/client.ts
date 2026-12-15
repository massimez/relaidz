import type {
  CarrierConfig,
  KnownCarrierConfigMap,
} from "../adapters/index.ts";
import { createAdapter } from "../adapters/index.ts";
import { NotFoundError } from "../core/errors.ts";
import type {
  AdapterRuntimeOptions,
  BatchParcelResult,
  BatchTrackingResult,
  CarrierAdapter,
  CarrierId,
  CreateParcelInput,
  HealthCheckResult,
  Parcel,
  RateQuery,
  RateQuote,
  TrackingResult,
} from "../core/types.ts";

export type RelaiDzCarriersConfig = Partial<KnownCarrierConfigMap> & {
  [customId: string]: CarrierConfig | CarrierAdapter | undefined;
};

export interface RelaiDzConfig extends AdapterRuntimeOptions {
  carriers?: RelaiDzCarriersConfig;
}

export interface MultiCarrierRatesResult {
  errors: Array<{ carrier: CarrierId; error: unknown }>;
  quotes: RateQuote[];
}

function isAdapter(
  value: CarrierConfig | CarrierAdapter
): value is CarrierAdapter {
  return (
    typeof value === "object" &&
    value !== null &&
    "createParcel" in value &&
    typeof value.createParcel === "function"
  );
}

function bestQuotePrice(quote: RateQuote): number {
  return Math.min(
    quote.homePrice ?? Number.POSITIVE_INFINITY,
    quote.stopdeskPrice ?? Number.POSITIVE_INFINITY
  );
}

/**
 * Facade + Registry: single KISS entry point for all configured carriers.
 */
export class RelaiDz {
  private readonly adapters = new Map<CarrierId, CarrierAdapter>();

  constructor(config: RelaiDzConfig = {}) {
    const runtime: AdapterRuntimeOptions = {
      fetch: config.fetch,
      timeoutMs: config.timeoutMs,
    };

    for (const [id, entry] of Object.entries(config.carriers ?? {})) {
      if (!entry) {
        continue;
      }
      const adapter = isAdapter(entry)
        ? entry
        : createAdapter(id, entry, runtime);
      this.adapters.set(id, adapter);
    }
  }

  /** Register or override any carrier adapter (built-in, Ecotrack white-label, or custom). */
  register(id: CarrierId, adapter: CarrierAdapter): this {
    this.adapters.set(id, adapter);
    return this;
  }

  /** List all registered carrier IDs. */
  listCarriers(): CarrierId[] {
    return Array.from(this.adapters.keys());
  }

  /** Retrieve a specific configured carrier adapter. */
  carrier(id: CarrierId): CarrierAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new NotFoundError(
        `Carrier "${id}" is not registered in this RelaiDz instance`,
        id
      );
    }
    return adapter;
  }

  /**
   * Query rates across all registered carriers in parallel.
   * Uses Promise.allSettled so one failing carrier never breaks the comparison.
   */
  async getRates(
    query: RateQuery,
    carrierIds?: CarrierId[]
  ): Promise<MultiCarrierRatesResult> {
    const targets = carrierIds
      ? carrierIds.map((id) => this.carrier(id))
      : Array.from(this.adapters.values());

    const settled = await Promise.allSettled(
      targets.map((a) => a.getRates(query))
    );

    const quotes: RateQuote[] = [];
    const errors: Array<{ carrier: CarrierId; error: unknown }> = [];

    settled.forEach((result, i) => {
      const adapter = targets[i];
      if (!adapter) {
        return;
      }
      if (result.status === "fulfilled") {
        quotes.push(...result.value);
      } else {
        errors.push({ carrier: adapter.id, error: result.reason });
      }
    });

    quotes.sort((a, b) => bestQuotePrice(a) - bestQuotePrice(b));

    return { quotes, errors };
  }

  /**
   * Create multiple parcels on a carrier safely.
   * Uses the adapter's native batch method if available, otherwise falls back to Promise.allSettled.
   */
  async createParcels(
    carrierId: CarrierId,
    inputs: CreateParcelInput[]
  ): Promise<BatchParcelResult> {
    const adapter = this.carrier(carrierId);
    if (adapter.createParcels) {
      return adapter.createParcels(inputs);
    }

    const settled = await Promise.allSettled(
      inputs.map((input) => adapter.createParcel(input))
    );
    const created: Parcel[] = [];
    const errors: Array<{ orderId: string; error: unknown }> = [];

    settled.forEach((result, i) => {
      const orderId = inputs[i]?.orderId ?? `index-${i}`;
      if (result.status === "fulfilled") {
        created.push(result.value);
      } else {
        errors.push({ orderId, error: result.reason });
      }
    });

    return { created, errors };
  }

  /**
   * Track multiple parcels on a carrier safely.
   * Uses the adapter's native batch method if available, otherwise falls back to Promise.allSettled.
   */
  async trackParcels(
    carrierId: CarrierId,
    trackings: string[]
  ): Promise<BatchTrackingResult> {
    const adapter = this.carrier(carrierId);
    if (adapter.trackParcels) {
      return adapter.trackParcels(trackings);
    }

    const settled = await Promise.allSettled(
      trackings.map((tracking) => adapter.trackParcel(tracking))
    );
    const results: TrackingResult[] = [];
    const errors: Array<{ tracking: string; error: unknown }> = [];

    settled.forEach((result, i) => {
      const tracking = trackings[i] ?? `index-${i}`;
      if (result.status === "fulfilled") {
        results.push(result.value);
      } else {
        errors.push({ tracking, error: result.reason });
      }
    });

    return { results, errors };
  }

  /**
   * Probe one carrier or all registered carriers to verify credentials and connectivity.
   * Never throws even if a custom adapter's healthCheck rejects.
   */
  async healthCheck(carrierIds?: CarrierId[]): Promise<HealthCheckResult[]> {
    const targets = carrierIds
      ? carrierIds.map((id) => this.carrier(id))
      : Array.from(this.adapters.values());

    const settled = await Promise.allSettled(
      targets.map((adapter) => {
        if (adapter.healthCheck) {
          return adapter.healthCheck();
        }
        return Promise.resolve({
          carrier: adapter.id,
          ok: false,
          latencyMs: 0,
          error: "healthCheck not supported by this adapter",
        });
      })
    );

    return settled.map((result, i) => {
      const carrier = targets[i]?.id ?? "unknown";
      if (result.status === "fulfilled") {
        return result.value;
      }
      return {
        carrier,
        ok: false,
        latencyMs: 0,
        error:
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason),
      };
    });
  }
}
