import { describe, expect, it } from 'vitest';
import { imageType } from '../src/routes/images.ts';
import { allowedActions, canDo } from '../src/services/booking-flow.ts';
import { addDays, cancelRefund, couponDiscount, daysBetween, isLateCancel, rentFor, settle, splitDiscount, today } from '../src/services/pricing.ts';
import { charge, isGenuine } from '../src/services/test-gateway.ts';

describe('dates', () => {
  it('counts both ends, also across a month', () => {
    expect(daysBetween('2026-05-01', '2026-05-01')).toBe(1);
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(3);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('uses the date in India', () => expect(today(new Date('2026-05-01T20:00:00Z'))).toBe('2026-05-02'));
});

describe('money', () => {
  const paid = { rent: 1000, discount: 100, delivery_fee: 99, deposit: 2000 };
  it('gives long rentals a lower price', () => {
    expect(rentFor(100, 6).rent).toBe(600);
    expect(rentFor(100, 7).rent).toBe(630);
    expect(rentFor(100, 30).rent).toBe(2250);
  });
  it('limits a coupon', () => {
    const coupon = { code: 'X', percent: 10, max_discount: 500, min_rent: 200 };
    expect(couponDiscount(coupon, 1000)).toBe(100);
    expect(couponDiscount(coupon, 90_000)).toBe(500);
    expect(couponDiscount(coupon, 199)).toBe(0);
  });
  it('splits a discount without losing a rupee', () => {
    const parts = splitDiscount(100, [333, 333, 334]);
    expect(parts.reduce((a, b) => a + b)).toBe(100);
  });
  it('refunds everything, or keeps half of the rent when it is late', () => {
    expect(cancelRefund(paid, false)).toEqual({ refund: 2999, ownerPayout: 0 });
    expect(cancelRefund(paid, true)).toEqual({ refund: 2549, ownerPayout: 405 });
    expect(isLateCancel('2026-05-10', '2026-05-08')).toBe(false);
    expect(isLateCancel('2026-05-10', '2026-05-09')).toBe(true);
  });
  it('never charges more damage than the deposit', () => {
    expect(settle(paid, 0)).toEqual({ refund: 2000, ownerPayout: 900, damage: 0 });
    expect(settle(paid, 9999)).toEqual({ refund: 0, ownerPayout: 2900, damage: 2000 });
  });
});

describe('booking flow', () => {
  it('lets each side do only its own steps', () => {
    expect(allowedActions('owner', 'requested')).toEqual(['accept', 'reject', 'cancel']);
    expect(allowedActions('renter', 'requested')).toEqual(['cancel']);
    expect(canDo('resolve', 'owner', 'disputed')).toBe(false);
    expect(allowedActions('renter', 'completed')).toEqual([]);
  });
});

describe('safety', () => {
  it('accepts only correctly signed payments', () => {
    const payment = charge('order_1', true)!;
    expect(isGenuine('order_1', payment.paymentId, payment.signature)).toBe(true);
    expect(isGenuine('order_2', payment.paymentId, payment.signature)).toBe(false);
    expect(isGenuine('order_1', payment.paymentId, 'x')).toBe(false);
  });
  it('checks the real file type', () => {
    expect(imageType(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  });
});
