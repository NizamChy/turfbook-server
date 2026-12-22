import type { QueryFilter } from 'mongoose';
import Booking, { type BookingData } from '../models/Booking.js';

// A new booking is 'pending' until it is paid. It holds the slot for
// HOLD_MINUTES; after that it is cancelled so others can book the slot.
// Stripe's checkout page expires after 30 minutes, a little before the hold
// ends, so a payment can never arrive for a booking that was already released.
export const HOLD_MINUTES = 35;
export const CHECKOUT_MINUTES = 30;

export async function releaseStalePending(filter: QueryFilter<BookingData> = {}) {
  const cutoff = new Date(Date.now() - HOLD_MINUTES * 60 * 1000);
  await Booking.updateMany(
    { ...filter, status: 'pending', createdAt: { $lt: cutoff } },
    { status: 'cancelled', cancelledBy: 'system' }
  );
}
