import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.ts';

/**
 * A stand-in for a payment company, so the project never touches real money or card details.
 * It follows the usual pattern of real gateways: the gateway signs "order|payment" with a secret,
 * and our server accepts a payment only when that signature is correct.
 */
const secret = createHmac('sha256', config.jwtSecret).update('test-gateway').digest();

const sign = (gatewayRef: string, paymentId: string) =>
  createHmac('sha256', secret).update(`${gatewayRef}|${paymentId}`).digest('hex');

export const newGatewayRef = () => `order_${randomBytes(9).toString('hex')}`;

export function charge(gatewayRef: string, succeed: boolean) {
  if (!succeed) return null;
  const paymentId = `pay_test_${randomBytes(8).toString('hex')}`;
  return { paymentId, signature: sign(gatewayRef, paymentId) };
}

export function isGenuine(gatewayRef: string, paymentId: string, signature: string) {
  const expected = Buffer.from(sign(gatewayRef, paymentId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
