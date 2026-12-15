import { assertWilayaCode } from "../../geo/wilayas.ts";
import { ValidationError } from "../errors.ts";
import type { CarrierId, CreateParcelInput } from "../types.ts";
import { assertDzPhone } from "./phone.ts";

function validateProducts(products: CreateParcelInput["products"]): void {
  if (!Array.isArray(products) || products.length === 0) {
    throw new ValidationError("products must contain at least one item");
  }
  for (const [index, product] of products.entries()) {
    if (!product.name.trim()) {
      throw new ValidationError(`products[${index}].name is required`);
    }
    if (!Number.isInteger(product.quantity) || product.quantity <= 0) {
      throw new ValidationError(
        `products[${index}].quantity must be a positive integer`
      );
    }
    if (
      product.price !== undefined &&
      (!Number.isFinite(product.price) || product.price < 0)
    ) {
      throw new ValidationError(
        `products[${index}].price must be a non-negative number`
      );
    }
  }
}

/**
 * Pure, carrier-agnostic input validation. Fails fast before hitting any network API.
 */
export function validateParcelInput(input: CreateParcelInput): void {
  if (!input.orderId.trim()) {
    throw new ValidationError("orderId is required");
  }
  if (!(input.recipient.firstName.trim() && input.recipient.lastName.trim())) {
    throw new ValidationError(
      "recipient.firstName and recipient.lastName are required"
    );
  }
  if (!input.recipient.phone.trim()) {
    throw new ValidationError("recipient.phone is required");
  }
  assertDzPhone(input.recipient.phone, "recipient.phone");
  if (input.recipient.phone2?.trim()) {
    assertDzPhone(input.recipient.phone2, "recipient.phone2");
  }
  assertWilayaCode(input.destination.wilayaCode, "destination.wilayaCode");
  if (input.fromWilayaCode !== undefined) {
    assertWilayaCode(input.fromWilayaCode, "fromWilayaCode");
  }
  if (!input.destination.commune.trim()) {
    throw new ValidationError("destination.commune is required");
  }
  if (input.deliveryType !== "home" && input.deliveryType !== "stopdesk") {
    throw new ValidationError(
      `Invalid deliveryType: "${String(input.deliveryType)}" (expected "home" or "stopdesk")`
    );
  }
  if (input.codAmount < 0 || !Number.isFinite(input.codAmount)) {
    throw new ValidationError("codAmount must be a non-negative number");
  }
  if (
    input.weightKg !== undefined &&
    (!Number.isFinite(input.weightKg) || input.weightKg <= 0)
  ) {
    throw new ValidationError("weightKg must be a positive number");
  }
  validateProducts(input.products);
}

export function assertTracking(tracking: string, carrier?: CarrierId): string {
  const trimmed = tracking.trim();
  if (!trimmed) {
    throw new ValidationError("tracking number is required", carrier);
  }
  return trimmed;
}

export function assertRequiredCredential(
  value: string | undefined,
  field: string,
  carrier: CarrierId
): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new ValidationError(
      `[${carrier}] "${field}" is required in carrier configuration`,
      carrier
    );
  }
  return trimmed;
}
