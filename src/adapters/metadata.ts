import type { CarrierId, CarrierMetadata } from "../core/types.ts";
import { ECOTRACK_PRESETS } from "./ecotrack/ecotrack.ts";

const CORE_CARRIER_METADATA: Record<string, CarrierMetadata> = {
  sandbox: {
    id: "sandbox",
    name: "Sandbox (Offline)",
  },
  yalidine: {
    id: "yalidine",
    name: "Yalidine",
    website: "https://yalidine.com",
    apiDocs: "https://yalidine.app/app/dev/docs/api/index.php",
    trackingUrl: "https://yalidine.com/suivre-un-colis/",
  },
  guepex: {
    id: "guepex",
    name: "GuepEx Express",
    website: "https://guepex.app",
    apiDocs: "https://guepex.app",
  },
  yalitec: {
    id: "yalitec",
    name: "Yalitec",
    website: "https://www.yalitec.com",
    apiDocs: "https://yalitec.me/app/dev/docs/api/index.php",
  },
  "easy-and-speed": {
    id: "easy-and-speed",
    name: "Easy and Speed",
    website: "https://easyandspeed.app",
  },
  economiqua: {
    id: "economiqua",
    name: "Economiqua",
    website: "https://economiqua.app",
  },
  "we-can": {
    id: "we-can",
    name: "We Can Services",
    website: "https://wecanservices.me",
  },
  zrexpress: {
    id: "zrexpress",
    name: "ZR Express",
    website: "https://zrexpress.app",
    apiDocs: "https://docs.zrexpress.app/reference",
  },
  procolis: {
    id: "procolis",
    name: "Procolis",
    website: "https://procolis.com",
  },
  abex: {
    id: "abex",
    name: "ABEX Express",
    website: "https://abex.dz",
  },
  colilog: {
    id: "colilog",
    name: "Colilog Express",
    website: "https://colilog.dz",
  },
  "flash-delivery": {
    id: "flash-delivery",
    name: "Flash Delivery",
    website: "https://flashdelivery.dz",
  },
  leopard: {
    id: "leopard",
    name: "Leopard Express",
    website: "https://leopardexpress.dz",
  },
  maystro: {
    id: "maystro",
    name: "Maystro Delivery",
    website: "https://maystro-delivery.com",
    apiDocs: "https://maystro.gitbook.io/maystro-delivery-documentation",
    trackingUrl: "https://maystro-delivery.com/trackingSD.html",
  },
  ecotrack: {
    id: "ecotrack",
    name: "Ecotrack",
    website: "https://ecotrack.dz",
    trackingUrl: "https://suivi.ecotrack.dz/suivi/",
  },
  noest: {
    id: "noest",
    name: "NoEST Express",
    website: "https://noest-dz.com",
    apiDocs: "https://app.noest-dz.com",
  },
  ecom: {
    id: "ecom",
    name: "E-com Delivery",
    website: "https://ecom-dz.com",
  },
  mdm: {
    id: "mdm",
    name: "MDM Express",
    website: "https://mdmexpress-dz.com",
  },
  elogistia: {
    id: "elogistia",
    name: "Elogistia",
    website: "https://elogistia.com",
  },
  zimou: {
    id: "zimou",
    name: "Zimou Express",
    website: "https://zimou.express",
    apiDocs: "https://zimou.express/api/docs",
    trackingUrl: "https://zimou.express",
  },
};

const ECOTRACK_CARRIER_METADATA: Record<string, CarrierMetadata> =
  Object.fromEntries(
    Object.entries(ECOTRACK_PRESETS).map(([id, info]) => [
      id,
      {
        id,
        name: info.name,
        website: info.baseUrl,
        trackingUrl: "https://suivi.ecotrack.dz/suivi/",
      },
    ])
  );

/**
 * Static offline metadata registry for all built-in carriers and white-label presets.
 */
export const CARRIER_METADATA: Readonly<Record<string, CarrierMetadata>> = {
  ...ECOTRACK_CARRIER_METADATA,
  ...CORE_CARRIER_METADATA,
};

/**
 * Look up static carrier metadata by carrier ID without instantiating an adapter.
 */
export function getCarrierMetadata(id: CarrierId): CarrierMetadata | undefined {
  return Object.hasOwn(CARRIER_METADATA, id) ? CARRIER_METADATA[id] : undefined;
}
