import type { AdminPaymentSummary } from "@dr-pargal/contracts";
import type { MessageKey } from "@dr-pargal/i18n";

/** How a payment was captured, in words: the list and the detail say it the same way. */
export function providerKey(provider: AdminPaymentSummary["provider"]): MessageKey {
  return provider === "manual" ? "payments.provider.manual" : "payments.provider.paymob";
}
