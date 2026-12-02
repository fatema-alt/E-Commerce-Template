export async function shopRequest<T>(
  path: string,
  body?: unknown,
  idempotencyKey?: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/shop/" + path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Storefront-Request": "1",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      Array.isArray(result.message)
        ? result.message.join(", ")
        : result.message || "Request failed",
    );
  return result;
}
export const money = (value: number | string) =>
  new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT" }).format(
    Number(value),
  );
export type Quote = {
  plans?: PlanQuote[];
  couponDiscount?: string;
  prepaidDiscount?: string;
  discountMessage?: string;
  items: {
    productId: string;
    variantId?: string;
    name: string;
    variantName?: string;
    quantity: number;
    slug: string;
    unitPrice: string;
    compareAtPrice?: string | null;
    lineTotal: string;
  }[];
  subtotal: string;
  discount?: string;
  onlinePaymentDiscount?: string;
  coupon?: {
    code: string;
    discount: string;
    description?: string | null;
  };
  shipping: string;
  tax: string;
  total: string;
  payableNow?: string;
  amountDueOnDelivery?: string;
  paymentOption?: string;
  quoteToken: string;
  /** Shipping rate tiers returned by server for UI display. */
  shippingRates?: {
    insideDhaka: number;
    outsideDhaka: number;
    freeAbove: number;
  };
};
export type Shopper = {
  id: string;
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
};
export type Order = {
  tracking?: TrackingSnapshot;
  manualPayments?: ManualOrderPayment[];
  paymentPlan?: PaymentPlan | null;
  couponDiscount?: string;
  prepaidDiscount?: string;
  manualPayment?: {
    amountDue?: string;
    account: ManualTransfer;
    submissions: {
      id: string;
      reference: string;
      status: string;
      amount: string;
      createdAt: string;
      rejectionReason?: string;
    }[];
  } | null;
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentOption?: string | null;
  paidTotal?: string;
  refundedTotal?: string;
  amountDueOnDelivery?: string;
  createdAt: string;
  grandTotal: string;
  subtotal: string;
  discountTotal?: string;
  couponCode?: string;
  shippingTotal: string;
  taxTotal: string;
  customerName: string;
  customerPhone?: string;
  customerNote?: string | null;
  items: {
    nameSnapshot: string;
    skuSnapshot: string;
    variantSnapshot?: unknown;
    product?: { images: { url: string }[] } | null;
    quantity: number;
    unitPrice: string;
    compareAtPrice?: string | null;
    lineTotal: string;
  }[];
  addresses: {
    recipientName: string;
    phone?: string;
    line1: string;
    line2?: string;
    city: string;
    district?: string;
    postalCode?: string;
  }[];
  shipments: {
    provider?: string;
    trackingNumber?: string;
    status: string;
    shippedAt?: string | null;
    deliveredAt?: string | null;
  }[];
};
export type TrackingSnapshot = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  updatedAt: string;
  timeline: { id: string; label: string; status: string; at: string }[];
  shipments: {
    id: string;
    provider: string | null;
    trackingNumber: string | null;
    status: string;
    courierStatus: string | null;
    courierUpdatedAt: string | null;
    trackingCheckedAt: string | null;
    refreshDelayed: boolean;
  }[];
};
export type ManualTransfer = {
  id: "MANUAL_BKASH" | "MANUAL_NAGAD" | "BANK_TRANSFER";
  label: string;
  accountName: string;
  accountNumber: string;
  accountType: string;
  instructions: string;
  bankName?: string;
  branch?: string;
};
export type PaymentPlan = "FULL_PAYMENT" | "PARTIAL_ADVANCE" | "COD";
export type CheckoutMethod = {
  id: string;
  type: "mobile_banking" | "bank";
  name: string;
  logo?: string | null;
  details: Record<string, string>;
  instruction: string;
  isEnabled: boolean;
  sortOrder: number;
};
export type ManualOrderPayment = {
  id: string;
  plan: PaymentPlan;
  methodSnapshot: CheckoutMethod;
  amountDueNow: string;
  amountDueOnDelivery: string;
  senderInfo: string;
  reference: string;
  status: "awaiting_verification" | "confirmed" | "rejected";
  rejectReason?: string | null;
  verifiedAt?: string | null;
};
export type PlanQuote = {
  plan: PaymentPlan;
  available: boolean;
  total: string;
  payableNow: string;
  amountDueOnDelivery: string;
  prepaidDiscount: string;
  couponDiscount: string;
  discountMessage: string;
};
export type Payments = {
  gateways?: { id: "BKASH" | "SSLCOMMERZ"; name: string }[];
  methods: CheckoutMethod[];
  settings: { codEnabled: boolean };
};
