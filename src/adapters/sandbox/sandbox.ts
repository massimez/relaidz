import { NotFoundError } from "../../core/errors.ts";
import type {
  CarrierAdapter,
  CarrierId,
  CreateParcelInput,
  HealthCheckResult,
  LabelResult,
  Parcel,
  RateQuery,
  RateQuote,
  Stopdesk,
  TrackingResult,
} from "../../core/types.ts";
import { validateParcelInput } from "../../core/validation/validation.ts";
import { assertWilayaCode } from "../../geo/wilayas.ts";

export interface SandboxConfig {
  id?: CarrierId;
  /** Optional prefix for generated tracking codes (defaults to 'RDZ-SBX'). */
  trackingPrefix?: string;
}

const SOUTH_WILAYAS = new Set([
  1, 8, 11, 30, 32, 33, 37, 47, 49, 50, 52, 53, 54, 55, 56, 57, 58,
]);

function computeZonePrices(
  fromWilaya: number,
  toWilaya: number
): { homePrice: number; stopdeskPrice: number } {
  if (fromWilaya === toWilaya) {
    return { homePrice: 400, stopdeskPrice: 250 };
  }
  if (SOUTH_WILAYAS.has(toWilaya)) {
    return { homePrice: 900, stopdeskPrice: 600 };
  }
  return { homePrice: 650, stopdeskPrice: 400 };
}

/**
 * Built-in local SandboxAdapter: validates inputs identically to live carriers
 * and simulates parcels, tracking, labels, and DZD rates with zero network calls.
 */
export class SandboxAdapter implements CarrierAdapter {
  readonly id: CarrierId;
  private readonly prefix: string;
  private readonly store = new Map<
    string,
    { parcel: Parcel; createdAt: string }
  >();
  private seq = 1;

  constructor(config: SandboxConfig = {}) {
    this.id = config.id ?? "sandbox";
    this.prefix = config.trackingPrefix ?? "RDZ-SBX";
  }

  createParcel(input: CreateParcelInput): Promise<Parcel> {
    try {
      validateParcelInput(input);
    } catch (err) {
      return Promise.reject(err);
    }

    const tracking = `${this.prefix}-${String(this.seq).padStart(6, "0")}`;
    this.seq += 1;
    const createdAt = new Date().toISOString();
    const parcel: Parcel = {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: "CREATED",
      rawStatus: "sandbox_created",
      labelUrl: `https://sandbox.relaidz.local/labels/${tracking}.pdf`,
      raw: { sandbox: true, input, createdAt },
    };

    this.store.set(tracking, { parcel, createdAt });
    return Promise.resolve(parcel);
  }

  trackParcel(tracking: string): Promise<TrackingResult> {
    const entry = this.store.get(tracking);
    if (!entry) {
      return Promise.reject(
        new NotFoundError(`Sandbox parcel "${tracking}" not found`, this.id)
      );
    }

    return Promise.resolve({
      carrier: this.id,
      tracking,
      status: entry.parcel.status,
      rawStatus: entry.parcel.rawStatus ?? "sandbox_created",
      events: [
        {
          status: entry.parcel.status,
          rawStatus: entry.parcel.rawStatus ?? "sandbox_created",
          timestamp: entry.createdAt,
          location: "RelaiDz Sandbox Hub",
        },
      ],
      raw: entry.parcel.raw,
    });
  }

  getRates(query: RateQuery): Promise<RateQuote[]> {
    try {
      assertWilayaCode(query.fromWilaya, "fromWilaya");
      assertWilayaCode(query.toWilaya, "toWilaya");
    } catch (err) {
      return Promise.reject(err);
    }

    const { homePrice, stopdeskPrice } = computeZonePrices(
      query.fromWilaya,
      query.toWilaya
    );

    return Promise.resolve([
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice,
        stopdeskPrice,
        returnFee: 0,
        currency: "DZD",
      },
    ]);
  }

  cancelParcel(tracking: string): Promise<boolean> {
    const entry = this.store.get(tracking);
    if (!entry) {
      return Promise.reject(
        new NotFoundError(`Sandbox parcel "${tracking}" not found`, this.id)
      );
    }

    entry.parcel = {
      ...entry.parcel,
      status: "CANCELLED",
      rawStatus: "sandbox_cancelled",
    };
    return Promise.resolve(true);
  }

  getLabel(tracking: string): Promise<LabelResult> {
    const entry = this.store.get(tracking);
    if (!entry) {
      return Promise.reject(
        new NotFoundError(`Sandbox parcel "${tracking}" not found`, this.id)
      );
    }

    return Promise.resolve({
      carrier: this.id,
      tracking,
      url: entry.parcel.labelUrl,
    });
  }

  getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    const codes = wilayaCode === undefined ? [16, 31] : [wilayaCode];
    try {
      const stopdesks = codes.map((code) => {
        const wilaya = assertWilayaCode(code, "wilayaCode");
        return {
          id: `${this.prefix}-SD-${code}`,
          name: `RelaiDz Sandbox Stopdesk ${wilaya.name}`,
          wilayaCode: code,
          commune: wilaya.name,
        };
      });
      return Promise.resolve(stopdesks);
    } catch (err) {
      return Promise.reject(err);
    }
  }

  healthCheck(): Promise<HealthCheckResult> {
    return Promise.resolve({ carrier: this.id, ok: true, latencyMs: 0 });
  }
}
