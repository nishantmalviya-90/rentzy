/** All money rules live here as plain functions, so tests can check every case. Amounts are whole rupees. */

export const DELIVERY_FEE = 99;
export const PLATFORM_FEE_PERCENT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in India, as YYYY-MM-DD. The server itself may run in another time zone. */
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Both ends count: renting from Friday to Sunday is 3 days. */
export const daysBetween = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;

export const longStayPercent = (days: number) => (days >= 30 ? 25 : days >= 7 ? 10 : 0);

export function rentFor(pricePerDay: number, days: number) {
  const full = pricePerDay * days;
  const saved = Math.round((full * longStayPercent(days)) / 100);
  return { full, saved, rent: full - saved };
}

export interface Coupon {
  code: string;
  percent: number;
  max_discount: number;
  min_rent: number;
}
export const couponDiscount = (coupon: Coupon, rent: number) =>
  rent < coupon.min_rent ? 0 : Math.min(Math.floor((rent * coupon.percent) / 100), coupon.max_discount);

/** Splits a discount over the items by their rent. The last item takes the rounding, so the parts always add up. */
export function splitDiscount(discount: number, rents: number[]) {
  const total = rents.reduce((sum, rent) => sum + rent, 0);
  let left = discount;
  return rents.map((rent, i) => {
    const part = i === rents.length - 1 ? left : Math.floor((discount * rent) / (total || 1));
    left -= part;
    return part;
  });
}

interface Paid {
  rent: number;
  discount: number;
  delivery_fee: number;
  deposit: number;
}

/**
 * What the renter gets back when a booking stops before the handover.
 * Everything comes back, except when the renter cancels an accepted booking less than 2 days before it starts:
 * then half of the rent stays with the owner.
 */
export function cancelRefund(paid: Paid, late: boolean) {
  const rentPaid = paid.rent - paid.discount;
  const kept = late ? Math.floor(rentPaid / 2) : 0;
  return { refund: rentPaid - kept + paid.delivery_fee + paid.deposit, ownerPayout: ownerShare(kept) };
}
export const isLateCancel = (start: string, now = today()) => daysBetween(now, start) - 1 < 2;

/** The owner earns the rent minus the platform fee. The platform, not the owner, pays for coupons. */
export const ownerShare = (rent: number) => rent - Math.round((rent * PLATFORM_FEE_PERCENT) / 100);

/** After the return: the deposit goes back, minus an agreed damage amount that goes to the owner. */
export function settle(paid: Paid, damage: number) {
  const charged = Math.min(Math.max(damage, 0), paid.deposit);
  return { refund: paid.deposit - charged, ownerPayout: ownerShare(paid.rent) + charged, damage: charged };
}
