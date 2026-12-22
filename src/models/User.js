import mongoose from 'mongoose';

export const ROLES = ['player', 'owner', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Google users have no password. select:false keeps the hash out of every
    // query unless we ask for it with .select('+password').
    password: { type: String, select: false },
    photo: { type: String, default: '' },
    phone: { type: String, default: '' },
    role: { type: String, enum: ROLES, default: 'player' },
    provider: { type: String, enum: ['password', 'google'], default: 'password' },
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
