import Stripe from 'stripe';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import AppError from '../utils/AppError.js';
import { CHECKOUT_MINUTES, HOLD_MINUTES } from '../utils/holds.js';

let stripe;
const getStripe = () => (stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY));

function formatSlot(h) {
  const f = (x) => `${((x + 11) % 12) + 1}:00 ${x < 12 || x === 24 ? 'AM' : 'PM'}`;
  return `${f(h)} - ${f(h + 1)}`;
}

// POST /api/payments/checkout  (player) start a Stripe Checkout for a pending booking
export async function createCheckout(req, res) {
  const booking = await Booking.findById(req.valid.bookingId).populate('turf', 'name');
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
export async function verifyPayment(req, res) {
  const session = await getStripe()
    .checkout.sessions.retrieve(req.valid.sessionId)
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
    currency: session.currency,
    stripeSessionId: session.id,
    paymentIntentId: session.payment_intent,
  }).catch(async (err) => {
    // Two verify calls raced and the other one saved first: return that one.
    if (err.code === 11000) return Payment.findOne({ stripeSessionId: session.id });
    throw err;
  });

  res.json({ booking, payment });
}

async function listPayments(filter, { page, limit }) {
  const [items, total, sum] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('player', 'name email')
      .populate('turf', 'name')
      .populate('booking', 'date slot status'),
    Payment.countDocuments(filter),
    Payment.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), totalAmount: sum[0]?.total || 0 };
}

export async function myPayments(req, res) {
  res.json(await listPayments({ player: req.user._id }, req.valid));
}

export async function allPayments(req, res) {
  res.json(await listPayments({}, req.valid));
}
