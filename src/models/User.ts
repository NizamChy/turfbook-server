import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

// `as const` keeps the exact strings, so TypeScript knows a role can only be
// one of these three (and Zod can reuse the same list).
export const ROLES = ['player', 'owner', 'admin'] as const;
export type Role = (typeof ROLES)[number];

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

// The types are read from the schema above, so they never drift from it.
export type UserData = InferSchemaType<typeof userSchema>; // the plain fields
export type UserDoc = HydratedDocument<UserData>; // a loaded document (_id, save() ...)

export default mongoose.model('User', userSchema);
