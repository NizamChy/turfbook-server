import type { Request, Response } from 'express';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Turf from '../models/Turf.js';
import User, { type UserDoc } from '../models/User.js';
import { todayBD } from '../utils/time.js';

const TZ = '+06:00'; // group payments by Bangladesh day/month

// Shapes of the rows our $group stages return.
type CountRow = { _id: string; count: number };
type TotalRow = { _id: string | null; total: number };

// Turn [{_id:'paid', count:3}] into { paid: 3 }
const toMap = (rows: CountRow[]): Record<string, number> => Object.fromEntries(rows.map((r) => [r._id, r.count]));

// Fill missing days with 0 so the chart has one point per day.
function lastDays(n: number) {
  const days: string[] = [];
  const d = new Date(`${todayBD()}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() - i);
    days.push(x.toISOString().slice(0, 10));
  }
  return days;
}

async function playerStats(user: UserDoc) {
  const [byStatus, spent, upcoming] = await Promise.all([
    Booking.aggregate<CountRow>([
      { $match: { player: user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Payment.aggregate<TotalRow>([
      { $match: { player: user._id } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Booking.countDocuments({
      player: user._id,
      status: { $in: ['paid', 'approved'] },
      date: { $gte: todayBD() },
    }),
  ]);
  const statusMap = toMap(byStatus);
  return {
    cards: {
      totalBookings: byStatus.reduce((s, r) => s + r.count, 0),
      upcoming,
      completed: statusMap.completed || 0,
      totalSpent: spent[0]?.total || 0,
    },
    chart: { type: 'status', data: statusMap },
  };
}

async function ownerStats(user: UserDoc) {
  const days = lastDays(7);
  const [turfs, byStatus, revenue, daily] = await Promise.all([
    Turf.countDocuments({ owner: user._id }),
    Booking.aggregate<CountRow>([
      { $match: { owner: user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Booking.aggregate<TotalRow>([
      { $match: { owner: user._id, status: { $in: ['paid', 'approved', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Booking.aggregate<TotalRow>([
      { $match: { owner: user._id, paidAt: { $gte: new Date(`${days[0]}T00:00:00${TZ}`) } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: TZ } },
          total: { $sum: '$amount' },
        },
      },
    ]),
  ]);
  const statusMap = toMap(byStatus);
  const dailyMap: Record<string, number> = Object.fromEntries(daily.map((d) => [d._id, d.total]));
  return {
    cards: {
      turfs,
      totalBookings: byStatus.reduce((s, r) => s + r.count, 0),
      awaitingApproval: statusMap.paid || 0,
      revenue: revenue[0]?.total || 0,
    },
    chart: { type: 'daily', data: days.map((day) => ({ label: day, value: dailyMap[day] || 0 })) },
  };
}

async function adminStats() {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 5, 1);
  since.setUTCHours(0, 0, 0, 0);

  const [roles, turfs, bookings, revenue, monthly] = await Promise.all([
    User.aggregate<CountRow>([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Turf.countDocuments(),
    Booking.countDocuments(),
    Payment.aggregate<TotalRow>([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
    Payment.aggregate<TotalRow>([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } },
          total: { $sum: '$amount' },
        },
      },
    ]),
  ]);

  const months: string[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(since);
    d.setUTCMonth(since.getUTCMonth() + i);
    months.push(d.toISOString().slice(0, 7));
  }
  const monthlyMap: Record<string, number> = Object.fromEntries(monthly.map((m) => [m._id, m.total]));
  const roleMap = toMap(roles);

  return {
    cards: {
      users: roles.reduce((s, r) => s + r.count, 0),
      owners: roleMap.owner || 0,
      turfs,
      bookings,
      revenue: revenue[0]?.total || 0,
    },
    chart: { type: 'monthly', data: months.map((m) => ({ label: m, value: monthlyMap[m] || 0 })) },
  };
}

// GET /api/stats  one endpoint, different numbers for each role
export async function getStats(req: Request, res: Response) {
  const { role } = req.user;
  const stats =
    role === 'admin' ? await adminStats() : role === 'owner' ? await ownerStats(req.user) : await playerStats(req.user);
  res.json({ role, ...stats });
}
