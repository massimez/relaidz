import type { CreateParcelInput, FetchLike } from "../core/types.ts";

export const SAMPLE_PARCEL_INPUT: CreateParcelInput = {
  orderId: "CMD-2026-1",
  recipient: {
    firstName: "Karim",
    lastName: "Benali",
    phone: "+213 550 12 34 56",
  },
  destination: {
    wilayaCode: 16,
    commune: "Hydra",
    address: "Rue des Frères Bouadou",
  },
  deliveryType: "home",
  codAmount: 4200,
  fragile: true,
  products: [{ name: "Montre", quantity: 1 }],
};

export function createMockFetch(
  handler: (
    url: string,
    init?: RequestInit
  ) => { status?: number; body: unknown; contentType?: string }
): FetchLike {
  return ((input: string | URL | Request, init?: RequestInit) => {
    let url: string;
    if (typeof input === "string") {
      url = input;
    } else if (input instanceof URL) {
      url = input.toString();
    } else {
      ({ url } = input);
    }

    const { status = 200, body, contentType } = handler(url, init);
    if (body instanceof Uint8Array) {
      return Promise.resolve(
        new Response(new Uint8Array(body), {
          status,
          headers: { "Content-Type": contentType ?? "application/pdf" },
        })
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": contentType ?? "application/json" },
      })
    );
  }) as FetchLike;
}
