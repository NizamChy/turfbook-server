import { z } from 'zod';
import { SPORTS } from '../models/Turf.js';
import { ROLES } from '../models/User.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

// ---------- auth ----------
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
  email: z.email('Enter a valid email').toLowerCase(),
  password: z
    .string()
    .min(6, 'At least 6 characters')
    .regex(/[A-Z]/, 'Add an uppercase letter')
    .regex(/[0-9]/, 'Add a number'),
  // Admin cannot be chosen at sign-up; only an admin can make someone admin.
  role: z.enum(['player', 'owner']).default('player'),
});

export const loginSchema = z.object({
  email: z.email('Enter a valid email').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const googleSchema = z.object({
  idToken: z.string().min(10),
  role: z.enum(['player', 'owner']).default('player'),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  phone: z.string().trim().max(20).optional(),
  photo: z.url().or(z.literal('')).optional(),
});

// ---------- turfs ----------
const turfBase = z.object({
  name: z.string().trim().min(3, 'At least 3 characters').max(80),
  sport: z.enum(SPORTS),
  city: z.string().trim().min(2).max(40),
  area: z.string().trim().min(2).max(60),
  address: z.string().trim().max(200).optional().default(''),
  pricePerHour: z.coerce.number().int().min(100, 'Minimum 100 BDT').max(50000),
  openHour: z.coerce.number().int().min(0).max(23),
  closeHour: z.coerce.number().int().min(1).max(24),
  image: z.url('Image must be a URL').or(z.literal('')).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
  facilities: z.array(z.string().trim().min(1).max(30)).max(10).optional().default([]),
  isActive: z.boolean().optional(),
});

export const turfCreateSchema = turfBase.refine((t) => t.closeHour > t.openHour, {
  message: 'Closing hour must be after opening hour',
  path: ['closeHour'],
});

export const turfUpdateSchema = turfBase.partial();

export const turfQuerySchema = z.object({
  search: z.string().trim().max(60).optional(),
  sport: z.enum(SPORTS).optional(),
  city: z.string().trim().max(40).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(9),
});

export const slotsQuerySchema = z.object({ date });

// ---------- bookings ----------
export const bookingCreateSchema = z.object({
  turfId: objectId,
  date,
  slot: z.coerce.number().int().min(0).max(23),
});

export const bookingStatusSchema = z.object({
  status: z.enum(['approved', 'completed', 'cancelled']),
});

export const listQuerySchema = z.object({
  status: z.string().optional(),
  search: z.string().trim().max(60).optional(),
  role: z.enum(ROLES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

// ---------- payments / admin ----------
export const checkoutSchema = z.object({ bookingId: objectId });
export const verifyPaymentSchema = z.object({ sessionId: z.string().startsWith('cs_') });
export const roleSchema = z.object({ role: z.enum(ROLES) });
export const blockSchema = z.object({ isBlocked: z.boolean() });

// ---------- types ----------
// z.infer turns a schema into the TypeScript type of its parsed output, so
// controllers get the same shape that validate() put on req.valid.
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleInput = z.infer<typeof googleSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type TurfCreateInput = z.infer<typeof turfCreateSchema>;
export type TurfUpdateInput = z.infer<typeof turfUpdateSchema>;
export type TurfQuery = z.infer<typeof turfQuerySchema>;
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;
export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;
export type BookingStatusInput = z.infer<typeof bookingStatusSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type RoleInput = z.infer<typeof roleSchema>;
export type BlockInput = z.infer<typeof blockSchema>;
