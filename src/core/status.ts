import type { ParcelStatus } from "./types.ts";

export type StatusLocale = "en" | "fr" | "ar";

export interface StatusLabels {
  ar: string;
  en: string;
  fr: string;
}

export const STATUS_LABELS: Record<ParcelStatus, StatusLabels> = {
  DRAFT: { en: "Draft", fr: "Brouillon", ar: "مسودة" },
  CREATED: { en: "Created", fr: "Créé", ar: "تم الإنشاء" },
  READY_TO_SHIP: {
    en: "Ready to ship",
    fr: "Prêt à expédier",
    ar: "جاهز للشحن",
  },
  PICKED_UP: { en: "Picked up", fr: "Ramassé", ar: "تم الاستلام" },
  IN_TRANSIT: { en: "In transit", fr: "En transit", ar: "قيد النقل" },
  AT_HUB: { en: "At hub", fr: "Au centre", ar: "في المركز" },
  OUT_FOR_DELIVERY: {
    en: "Out for delivery",
    fr: "En cours de livraison",
    ar: "قيد التوصيل",
  },
  DELIVERY_ATTEMPTED: {
    en: "Delivery attempted",
    fr: "Tentative échouée",
    ar: "محاولة توصيل فاشلة",
  },
  DELIVERED: { en: "Delivered", fr: "Livré", ar: "تم التوصيل" },
  RETURN_REQUESTED: {
    en: "Return in progress",
    fr: "Retour en cours",
    ar: "قيد الإرجاع",
  },
  RETURNED: { en: "Returned", fr: "Retourné", ar: "تم الإرجاع" },
  CANCELLED: { en: "Cancelled", fr: "Annulé", ar: "ملغى" },
  UNKNOWN: { en: "Unknown", fr: "Inconnu", ar: "غير معروف" },
};

/**
 * Pure helper to map a carrier's raw status string to RelaiDz's unified ParcelStatus.
 */
export function normalizeStatus(
  rawStatus: string | undefined | null,
  statusMap: Record<string, ParcelStatus>
): ParcelStatus {
  if (!rawStatus) {
    return "UNKNOWN";
  }
  const key = rawStatus.trim().toLowerCase();
  return Object.hasOwn(statusMap, key)
    ? (statusMap[key] ?? "UNKNOWN")
    : "UNKNOWN";
}

/**
 * Returns a localized human-readable label (EN / FR / AR) for any unified ParcelStatus.
 */
export function getStatusLabel(
  status: ParcelStatus,
  locale: StatusLocale = "fr"
): string {
  return STATUS_LABELS[status][locale];
}

/**
 * Returns true if the parcel has reached a final state (stop polling).
 */
export function isTerminalStatus(status: ParcelStatus): boolean {
  return (
    status === "DELIVERED" || status === "RETURNED" || status === "CANCELLED"
  );
}

/**
 * Returns true if the parcel is currently moving through the carrier network.
 */
export function isActiveStatus(status: ParcelStatus): boolean {
  return (
    status === "PICKED_UP" ||
    status === "IN_TRANSIT" ||
    status === "AT_HUB" ||
    status === "OUT_FOR_DELIVERY" ||
    status === "RETURN_REQUESTED"
  );
}
