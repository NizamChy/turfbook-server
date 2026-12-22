import type { Request, Response } from 'express';
import type { QueryFilter } from 'mongoose';
import Stripe from 'stripe';
import Booking from '../models/Booking.js';
import Payment, { type PaymentData } from '../models/Payment.js';
import type { TurfDoc } from '../models/Turf.js';
import AppError from '../utils/AppError.js';
import { CHECKOUT_MINUTES, HOLD_MINUTES } from '../utils/holds.js';
import type { CheckoutInput, VerifyPaymentInput, ListQuery } from '../validators/schemas.js';

// Created on first use, so the app still starts without a Stripe key.
let stripe: Stripe | undefined;
const getStripe = () => (stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY as string));

function formatSlot(h: number) {
  const f = (x: number) => `${((x + 11) % 12) + 1}:00 ${x < 12 || x === 24 ? 'AM' : 'PM'}`;
  return `${f(h)} - ${f(h + 1)}`;
}

// POST /api/payments/checkout  (player) start a Stripe Checkout for a pending booking
export async function createCheckout(req: Request, res: Response) {
  const { bookingId } = req.valid as CheckoutInput;
  // populate<{ turf: TurfDoc }> tells TypeScript that booking.turf is now a turf, not an id.
  const booking = await Booking.findById(bookingId).populate<{ turf: TurfDoc }>('turf', 'name');
  if (!booking) throw new AppError(404, 'Booking not found');
  if (!booking.player.equals(req.user._id)) throw new AppError(403, 'Not your booking');
  if (booking.status !== 'pending') throw new AppError(400, `This booking is already ${booking.status}`);

  const ageMin = (Date.now() - booking.createdAt.getTime()) / 60000;
  if (ageMin > HOLD_MINUTES - CHECKOUT_MINUTES) {
    // Too little hold time left for a full checkout: release it and start over.
    booking.status = 'cancelled';
    booking.cancelledBy = 'system';
    await booking.save();
    throw new AppError(410, 'This hold has expired. Please pick the slot again.');
  }

  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    customer_email: req.user.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'bdt',
          // The amount comes from the database, never from the browser.
          unit_amount: booking.amount * 100, // Stripe wants the smallest unit (poisha)
          product_data: {
            name: booking.turf.name,
            description: `${booking.date}, ${formatSlot(booking.slot)}`,
          },
        },
      },
    ],
    metadata: { bookingId: booking._id.toString() },
    expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
    success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.CLIENT_URL}/dashboard/player/bookings?payment=cancelled`,
  });

  res.json({ url: session.url });
}

// POST /api/payments/verify  (player) called by the success page.
// The redirect alone proves nothing (anyone can open the success URL), so we
// ask Stripe directly whether this session was really paid.
export async function verifyPayment(req: Request, res: Response) {
  const { sessionId } = req.valid as VerifyPaymentInput;
  const session = await getStripe()
    .checkout.sessions.retrieve(sessionId)
    .catch(() => {
      throw new AppError(400, 'Payment session not found');
    });

  const booking = await Booking.findById(session.metadata?.bookingId);
  if (!booking) throw new AppError(404, 'Booking not found');
  if (!booking.player.equals(req.user._id)) throw new AppError(403, 'Not your booking');
  if (session.payment_status !== 'paid') throw new AppError(402, 'Payment was not completed');

  // Idempotent: refreshing the success page must not pay twice.
  const existing = await Payment.findOne({ stripeSessionId: session.id });
  if (existing) return res.json({ booking, payment: existing });

  if (session.amount_total !== booking.amount * 100) {
    throw new AppError(400, 'Paid amount does not match the booking');
  }

  booking.status = 'paid';
  booking.paidAt = new Date();
  booking.cancelledBy = undefined;
  await booking.save();

  const payment = await Payment.create({
    booking: booking._id,
    player: booking.player,
    turf: booking.turf,
    amount: booking.amount,
    currency: session.currency ?? undefined, // undefined lets the schema default ('bdt') apply
    stripeSessionId: session.id,
    // A paid session has the payment intent's id here (we did not ask Stripe to expand it).
    paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
  }).catch(async (err: { code?: number }) => {
    // Two verify calls raced and the other one saved first: return that one.
    if (err.code === 11000) return Payment.findOne({ stripeSessionId: session.id });
    throw err;
  });

  res.json({ booking, payment });
}

async function listPayments(filter: QueryFilter<PaymentData>, { page, limit }: ListQuery) {
  const [items, total, sum] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('player', 'name email')
      .populate('turf', 'name')
      .populate('booking', 'date slot status'),
    Payment.countDocuments(filter),
    Payment.aggregate<{ total: number }>([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), totalAmount: sum[0]?.total || 0 };
}

export async function myPayments(req: Request, res: Response) {
  res.json(await listPayments({ player: req.user._id }, req.valid as ListQuery));
}

export async function allPayments(req: Request, res: Response) {
  res.json(await listPayments({}, req.valid as ListQuery));
}
