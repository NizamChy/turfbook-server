import User from '../models/User.js';
import AppError from '../utils/AppError.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/admin/users  search by name or email, filter by role, paginated
export async function listUsers(req, res) {
  const { search, role, page, limit } = req.valid;
  const filter = {};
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

async function findOtherUser(req) {
  // An admin cannot demote or block themselves and lock everyone out.
  if (req.params.id === req.user._id.toString()) {
    throw new AppError(400, 'You cannot change your own account here');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError(404, 'User not found');
  return user;
}

export async function changeRole(req, res) {
  const user = await findOtherUser(req);
  user.role = req.valid.role;
  await user.save();
  res.json({ user });
}

export async function setBlocked(req, res) {
  const user = await findOtherUser(req);
  user.isBlocked = req.valid.isBlocked;
  await user.save();
  res.json({ user });
}
