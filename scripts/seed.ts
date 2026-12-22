// Fills the database with demo data: one admin, two owners, two players,
// turfs, and some past bookings + payments so the dashboards have numbers.
//   npm run seed           (adds demo data if the users do not exist yet)
//   npm run seed -- --reset (wipes everything first)
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../src/config/db.js';
import User, { type Role, type UserDoc } from '../src/models/User.js';
import Turf, { SPORTS } from '../src/models/Turf.js';
import Booking, { type BookingStatus } from '../src/models/Booking.js';
import Payment from '../src/models/Payment.js';
import { todayBD } from '../src/utils/time.js';

const reset = process.argv.includes('--reset');

type SeedUser = { name: string; email: string; password: string; role: Role; phone?: string };

const USERS: SeedUser[] = [
  { name: 'Site Admin', email: 'admin@turfbook.com', password: 'Admin@123', role: 'admin' },
  { name: 'Rakib Hasan', email: 'owner@turfbook.com', password: 'Owner@123', role: 'owner', phone: '01711000001' },
  { name: 'Tanvir Ahmed', email: 'owner2@turfbook.com', password: 'Owner@123', role: 'owner', phone: '01711000002' },
  { name: 'Sakib Rahman', email: 'player@turfbook.com', password: 'Player@123', role: 'player', phone: '01811000001' },
  { name: 'Nusrat Jahan', email: 'player2@turfbook.com', password: 'Player@123', role: 'player', phone: '01811000002' },
];

// [name, sport, city, area, pricePerHour, openHour, closeHour, owner index]
type SeedTurf = [string, (typeof SPORTS)[number], string, string, number, number, number, number];

const TURFS: SeedTurf[] = [
  ['Green Field Arena', 'football', 'Dhaka', 'Mirpur', 2500, 7, 24, 0],
  ['Kick Off Turf', 'football', 'Dhaka', 'Dhanmondi', 3000, 8, 24, 0],
  ['Shuttle Point', 'badminton', 'Dhaka', 'Uttara', 800, 6, 23, 0],
  ['Boundary Cricket Hub', 'cricket', 'Dhaka', 'Bashundhara', 3500, 8, 22, 0],
  ['Futsal Factory', 'futsal', 'Dhaka', 'Banani', 2000, 9, 24, 1],
  ['Port City Turf', 'football', 'Chattogram', 'GEC Circle', 2200, 8, 23, 1],
  ['Hill View Sports', 'cricket', 'Chattogram', 'Khulshi', 2800, 7, 22, 1],
  ['Smash Court', 'badminton', 'Sylhet', 'Zindabazar', 600, 6, 22, 1],
  ['Tea Valley Turf', 'football', 'Sylhet', 'Amberkhana', 1800, 8, 23, 1],
  ['Night Owl Futsal', 'futsal', 'Dhaka', 'Mohammadpur', 1700, 16, 24, 0],
  ['Riverside Arena', 'football', 'Khulna', 'Sonadanga', 1500, 8, 22, 1],
  ['Champions Cricket Ground', 'cricket', 'Rajshahi', 'Shaheb Bazar', 2400, 7, 21, 0],
];

const FACILITIES = ['Floodlights', 'Changing room', 'Parking', 'Drinking water', 'Washroom', 'Equipment rental'];

function shiftDate(days: number) {
  const d = new Date(`${todayBD()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

await connectDB();

if (reset) {
  await Promise.all([User.deleteMany(), Turf.deleteMany(), Booking.deleteMany(), Payment.deleteMany()]);
  console.log('Database cleared');
}

if (await User.exists({ email: USERS[0].email })) {
  console.log('Demo data already there. Use --reset to start over.');
  process.exit(0);
}

const users: Record<string, UserDoc> = {};
for (const u of USERS) {
  users[u.email] = await User.create({ ...u, password: await bcrypt.hash(u.password, 10) });
}
const owners = [users['owner@turfbook.com'], users['owner2@turfbook.com']];
const players = [users['player@turfbook.com'], users['player2@turfbook.com']];

// Turf photos live in the client app (client/public/img/turfs), numbered per
// sport: football-1.jpg, football-2.jpg ... cricket-1.jpg ...
const IMAGE_BASE = process.env.IMAGE_BASE || 'https://turfbook-client-snowy.vercel.app';

const photoCount: Record<string, number> = {}; // how many turfs of each sport so far

const turfs = await Turf.insertMany(
  TURFS.map(([name, sport, city, area, pricePerHour, openHour, closeHour, ownerIdx], i) => {
    photoCount[sport] = (photoCount[sport] || 0) + 1;
    return {
      name,
      sport,
      city,
      area,
      address: `${area}, ${city}`,
      pricePerHour,
      openHour,
      closeHour,
      owner: owners[ownerIdx]._id,
      description: `${name} is a well kept ${sport} venue in ${area}. Book an hour, bring your team and play.`,
      image: `${IMAGE_BASE}/img/turfs/${sport}-${photoCount[sport]}.jpg`,
      facilities: FACILITIES.filter((_, j) => (i + j) % 2 === 0 || j === 0),
    };
  })
);

// Past bookings over the last ~5 months, plus a few upcoming ones.
let n = 0;
for (let day = -150; day <= 3; day += 4) {
  const turf = turfs[n % turfs.length];
  const player = players[n % 2];
  const date = shiftDate(day);
  const slot = turf.openHour + (n % (turf.closeHour - turf.openHour));
  const past = day < 0;
  const status: BookingStatus = past ? (n % 7 === 0 ? 'cancelled' : 'completed') : n % 2 ? 'paid' : 'approved';
  const paidAt = new Date(`${date}T08:00:00+06:00`);
  if (!past) paidAt.setTime(Date.now() - n * 3600_000);

  const booking = await Booking.create({
    turf: turf._id,
    player: player._id,
    owner: turf.owner,
    date,
    slot,
    amount: turf.pricePerHour,
    status,
    paidAt: status === 'cancelled' ? undefined : paidAt,
    cancelledBy: status === 'cancelled' ? 'player' : undefined,
  });
  if (status !== 'cancelled') {
    await Payment.create({
      booking: booking._id,
      player: player._id,
      turf: turf._id,
      amount: turf.pricePerHour,
      stripeSessionId: `cs_seed_${n}`,
      createdAt: paidAt,
    });
  }
  n++;
}

console.log(`Seeded ${USERS.length} users, ${turfs.length} turfs, ${n} bookings`);
await mongoose.disconnect();
