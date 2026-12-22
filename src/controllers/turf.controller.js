import Turf from '../models/Turf.js';
import Booking, { ACTIVE_STATUS } from '../models/Booking.js';
import AppError from '../utils/AppError.js';
import { isPastSlot } from '../utils/time.js';
import { releaseStalePending } from '../utils/holds.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { pricePerHour: 1 },
  price_desc: { pricePerHour: -1 },
  name: { name: 1 },
};

// GET /api/turfs  public listing with server-side search, filter, sort, pagination.
// The database does the work, so the browser only ever downloads one page.
export async function listTurfs(req, res) {
  const { search, sport, city, minPrice, maxPrice, sort, page, limit } = req.valid;

  const filter = { isActive: true };
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { area: rx }, { city: rx }];
  }
  if (sport) filter.sport = sport;
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (minPrice != null || maxPrice != null) {
    filter.pricePerHour = {};
    if (minPrice != null) filter.pricePerHour.$gte = minPrice;
    if (maxPrice != null) filter.pricePerHour.$lte = maxPrice;
  }

  // Run the page query and the count at the same time.
  const [items, total] = await Promise.all([
    Turf.find(filter)
      .sort({ ...SORTS[sort], _id: 1 }) // _id breaks ties so pages never overlap
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('owner', 'name'),
    Turf.countDocuments(filter),
  ]);

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}

// GET /api/turfs/cities  for the city filter dropdown
export async function listCities(req, res) {
  const cities = await Turf.distinct('city', { isActive: true });
  res.json({ cities: cities.sort() });
}

export async function getTurf(req, res) {
  const turf = await Turf.findById(req.params.id).populate('owner', 'name photo');
  if (!turf) throw new AppError(404, 'Turf not found');
  res.json({ turf });
}

// GET /api/turfs/:id/slots?date=YYYY-MM-DD  which hours are free that day
export async function getSlots(req, res) {
  const { date } = req.valid;
  const turf = await Turf.findById(req.params.id);
  if (!turf) throw new AppError(404, 'Turf not found');

  await releaseStalePending({ turf: turf._id, date });
  const booked = await Booking.find(
    { turf: turf._id, date, status: { $in: ACTIVE_STATUS } },
    'slot'
  );
  const bookedSet = new Set(booked.map((b) => b.slot));

  const slots = [];
  for (let h = turf.openHour; h < turf.closeHour; h++) {
    slots.push({ hour: h, booked: bookedSet.has(h), past: isPastSlot(date, h) });
  }
  res.json({ date, slots });
}

// ----- owner -----

export async function myTurfs(req, res) {
  const turfs = await Turf.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json({ items: turfs });
}

export async function createTurf(req, res) {
  // The owner always comes from the token, never from the request body,
  // so nobody can create a turf in someone else's name.
  const turf = await Turf.create({ ...req.valid, owner: req.user._id });
  res.status(201).json({ turf });
}

// Ownership check: an owner may change only their own turf. Admin may change any.
async function findOwnTurf(req) {
  const turf = await Turf.findById(req.params.id);
  if (!turf) throw new AppError(404, 'Turf not found');
  const isOwner = turf.owner.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new AppError(403, 'You can only manage your own turfs');
  }
  return turf;
}

export async function updateTurf(req, res) {
  const turf = await findOwnTurf(req);
  Object.assign(turf, req.valid);
  if (turf.closeHour <= turf.openHour) {
    throw new AppError(400, 'closeHour: Closing hour must be after opening hour');
  }
  await turf.save();
  res.json({ turf });
}

export async function deleteTurf(req, res) {
  const turf = await findOwnTurf(req);
  const upcoming = await Booking.exists({
    turf: turf._id,
    status: { $in: ['paid', 'approved'] },
  });
  if (upcoming) {
    throw new AppError(409, 'This turf has paid bookings. Complete or cancel them first.');
  }
  await turf.deleteOne();
  res.json({ message: 'Turf deleted' });
}
