import Booking from '../models/Booking.js';
import Turf from '../models/Turf.js';
import AppError from '../utils/AppError.js';
import { isPastSlot, todayBD } from '../utils/time.js';
import { releaseStalePending } from '../utils/holds.js';

const MAX_DAYS_AHEAD = 30;

// POST /api/bookings  (player) hold a slot; it becomes 'paid' after payment.
export async function createBooking(req, res) {
  const { turfId, date, slot } = req.valid;

  const turf = await Turf.findById(turfId);
  if (!turf || !turf.isActive) throw new AppError(404, 'Turf not available');

  // Business rules, checked on the server:
  if (slot < turf.openHour || slot >= turf.closeHour) {
    throw new AppError(400, 'The turf is closed at that hour');
  }
  if (isPastSlot(date, slot)) throw new AppError(400, 'That time has already passed');
  const lastDay = new Date(`${todayBD()}T00:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() + MAX_DAYS_AHEAD);
  if (date > lastDay.toISOString().slice(0, 10)) {
    throw new AppError(400, `You can book up to ${MAX_DAYS_AHEAD} days ahead`);
  }

  // Free the slot if someone held it but never paid.
  await releaseStalePending({ turf: turf._id, date, slot });

  // No double booking: if this slot already has an active booking, the unique
  // index makes create() fail with code 11000 and the error handler sends 409.
  const booking = await Booking.create({
    turf: turf._id,
    player: req.user._id,
    owner: turf.owner,
    date,
    slot,
    amount: turf.pricePerHour,
  });

  res.status(201).json({ booking });
}

function listFilter(query) {
  const filter = {};
  if (query.status) filter.status = query.status;
  return filter;
}

async function paginate(filter, { page, limit }, populate) {
  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort({ date: -1, slot: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(populate),
    Booking.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

// GET /api/bookings/my  (player) own booking history with payment status
export async function myBookings(req, res) {
  await releaseStalePending({ player: req.user._id });
  const filter = { ...listFilter(req.valid), player: req.user._id };
  res.json(await paginate(filter, req.valid, [{ path: 'turf', select: 'name area city image' }]));
}

// GET /api/bookings/owner  (owner) bookings on the owner's turfs
export async function ownerBookings(req, res) {
  await releaseStalePending({ owner: req.user._id });
  const filter = { ...listFilter(req.valid), owner: req.user._id };
  res.json(
    await paginate(filter, req.valid, [
      { path: 'turf', select: 'name area' },
      { path: 'player', select: 'name email phone' },
    ])
  );
}

// GET /api/bookings  (admin) every booking
export async function allBookings(req, res) {
  await releaseStalePending();
  res.json(
    await paginate(listFilter(req.valid), req.valid, [
      { path: 'turf', select: 'name area' },
      { path: 'player', select: 'name email' },
    ])
  );
}

// Who may move a booking from which status to which.
//   owner:  paid -> approved, approved -> completed, paid/approved -> cancelled
//   player: pending -> cancelled (an unpaid hold)
//   admin:  everything the owner can do
const TRANSITIONS = {
  owner: { paid: ['approved', 'cancelled'], approved: ['completed', 'cancelled'] },
  player: { pending: ['cancelled'] },
};
TRANSITIONS.admin = TRANSITIONS.owner;

// PATCH /api/bookings/:id/status
export async function updateBookingStatus(req, res) {
  const { status } = req.valid;
  const { role, _id } = req.user;

  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'Booking not found');

  // Ownership: a player only touches their own bookings, an owner only the
  // bookings of their own turfs.
  if (role === 'player' && !booking.player.equals(_id)) throw new AppError(403, 'Not your booking');
  if (role === 'owner' && !booking.owner.equals(_id)) throw new AppError(403, 'Not your turf');

  const allowed = TRANSITIONS[role]?.[booking.status] || [];
  if (!allowed.includes(status)) {
    throw new AppError(400, `A ${role} cannot change a ${booking.status} booking to ${status}`);
  }
  if (status === 'completed' && !isPastSlot(booking.date, booking.slot)) {
    throw new AppError(400, 'A booking can be completed only after its time slot');
  }

  booking.status = status;
  if (status === 'cancelled') booking.cancelledBy = role;
  await booking.save();
  res.json({ booking });
}

// DELETE /api/bookings/:id  (player) remove a cancelled booking from history
export async function deleteBooking(req, res) {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'Booking not found');
  if (req.user.role !== 'admin' && !booking.player.equals(req.user._id)) {
    throw new AppError(403, 'Not your booking');
  }
  if (booking.status !== 'cancelled') {
    throw new AppError(400, 'Only cancelled bookings can be deleted');
  }
  await booking.deleteOne();
  res.json({ message: 'Booking deleted' });
}
