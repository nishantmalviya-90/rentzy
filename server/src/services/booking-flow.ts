import type { BookingStatus } from '../types.ts';

export type Party = 'renter' | 'owner' | 'admin';
export const ACTIONS = ['accept', 'reject', 'cancel', 'handover', 'return', 'report-damage', 'accept-claim', 'resolve'] as const;
export type Action = (typeof ACTIONS)[number];

interface Rule {
  by: Party[];
  from: BookingStatus[];
  to: BookingStatus;
}

/** The whole life of a booking in one table: who may do what, and from which status. */
export const RULES: Record<Action, Rule> = {
  accept: { by: ['owner'], from: ['requested'], to: 'accepted' },
  reject: { by: ['owner'], from: ['requested'], to: 'rejected' },
  cancel: { by: ['renter', 'owner'], from: ['requested', 'accepted'], to: 'cancelled' },
  handover: { by: ['owner'], from: ['accepted'], to: 'active' },
  return: { by: ['owner'], from: ['active'], to: 'completed' },
  'report-damage': { by: ['owner'], from: ['active'], to: 'disputed' },
  'accept-claim': { by: ['renter'], from: ['disputed'], to: 'completed' },
  resolve: { by: ['admin'], from: ['disputed'], to: 'completed' },
};

export const canDo = (action: Action, party: Party, status: BookingStatus) =>
  RULES[action].by.includes(party) && RULES[action].from.includes(status);

export const allowedActions = (party: Party, status: BookingStatus) => ACTIONS.filter((action) => canDo(action, party, status));
