/** Flat shipping, without tax, charged for each order with at least one line and goods below the threshold. */
export const SHIPPING_CENTS = 750;

/** Goods of this net amount (100.00) or more ship free, unless they are heavy. */
export const FREE_SHIPPING_FROM_CENTS = 10000;

/** Shipping for an order whose goods weigh more than HEAVY_WEIGHT_GRAMS together, without tax. */
export const HEAVY_SHIPPING_CENTS = 1500;
export const HEAVY_WEIGHT_GRAMS = 30000;
