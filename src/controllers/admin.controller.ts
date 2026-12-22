import type { Request, Response } from 'express';
import type { QueryFilter } from 'mongoose';
import User, { type UserData } from '../models/User.js';
import AppError from '../utils/AppError.js';
import type { ListQuery, RoleInput, BlockInput } from '../validators/schemas.js';

// Shared demo logins shown on the login page. Anyone can sign in as the demo
// admin, so these accounts are protected from being blocked or re-roled.
const DEMO_EMAILS = new Set([
  'admin@turfbook.com',
  'owner@turfbook.com',
  'owner2@turfbook.com',
  'player@turfbook.com',
  'player2@turfbook.com',
]);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/admin/users  search by name or email, filter by role, paginated
export async function listUsers(req: Request, res: Response) {
  const { search, role, page, limit } = req.valid as ListQuery;
  const filter: QueryFilter<UserData> = {};
  if (role) filter.role = role;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}

async function findOtherUser(req: Request) {
  // An admin cannot demote or block themselves and lock everyone out.
  if (req.params.id === req.user._id.toString()) {
    throw new AppError(400, 'You cannot change your own account here');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError(404, 'User not found');
  if (DEMO_EMAILS.has(user.email)) {
    throw new AppError(403, 'Demo accounts are protected. Try this on a user you registered yourself.');
  }
  return user;
}

export async function changeRole(req: Request, res: Response) {
  const user = await findOtherUser(req);
  user.role = (req.valid as RoleInput).role;
  await user.save();
  res.json({ user });
}

export async function setBlocked(req: Request, res: Response) {
  const user = await findOtherUser(req);
  user.isBlocked = (req.valid as BlockInput).isBlocked;
  await user.save();
  res.json({ user });
}
