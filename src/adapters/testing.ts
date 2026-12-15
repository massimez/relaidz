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
  ) => { status?: number; body: unknown }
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

    const { status = 200, body } = handler(url, init);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      })
    );
  }) as FetchLike;
}
