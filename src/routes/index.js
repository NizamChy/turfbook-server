import { Router } from 'express';
import verifyToken from '../middleware/verifyToken.js';
import verifyRole, { verifyAdmin, verifyOwner, verifyPlayer } from '../middleware/verifyRole.js';
import validate from '../middleware/validate.js';
import * as s from '../validators/schemas.js';
import * as auth from '../controllers/auth.controller.js';
import * as turf from '../controllers/turf.controller.js';
import * as booking from '../controllers/booking.controller.js';
import * as payment from '../controllers/payment.controller.js';
import * as admin from '../controllers/admin.controller.js';
import { getStats } from '../controllers/stats.controller.js';

// Every route reads left to right:  path -> who is calling -> allowed? -> valid input? -> handler
const r = Router();

// ---------- auth ----------
r.post('/auth/register', validate(s.registerSchema), auth.register);
r.post('/auth/login', validate(s.loginSchema), auth.login);
r.post('/auth/google', validate(s.googleSchema), auth.googleLogin);
r.post('/auth/logout', auth.logout);
r.get('/auth/me', verifyToken, auth.me);
r.patch('/auth/me', verifyToken, validate(s.profileSchema), auth.updateProfile);

// ---------- turfs (public reads) ----------
r.get('/turfs', validate(s.turfQuerySchema, 'query'), turf.listTurfs);
r.get('/turfs/cities', turf.listCities);
r.get('/turfs/mine', verifyToken, verifyOwner, turf.myTurfs);
r.get('/turfs/:id', turf.getTurf);
r.get('/turfs/:id/slots', validate(s.slotsQuerySchema, 'query'), turf.getSlots);

// ---------- turfs (owner writes; admin may edit or delete any) ----------
r.post('/turfs', verifyToken, verifyOwner, validate(s.turfCreateSchema), turf.createTurf);
r.patch('/turfs/:id', verifyToken, verifyRole('owner', 'admin'), validate(s.turfUpdateSchema), turf.updateTurf);
r.delete('/turfs/:id', verifyToken, verifyRole('owner', 'admin'), turf.deleteTurf);

// ---------- bookings ----------
r.post('/bookings', verifyToken, verifyPlayer, validate(s.bookingCreateSchema), booking.createBooking);
r.get('/bookings/my', verifyToken, verifyPlayer, validate(s.listQuerySchema, 'query'), booking.myBookings);
r.get('/bookings/owner', verifyToken, verifyOwner, validate(s.listQuerySchema, 'query'), booking.ownerBookings);
r.get('/bookings', verifyToken, verifyAdmin, validate(s.listQuerySchema, 'query'), booking.allBookings);
r.patch('/bookings/:id/status', verifyToken, validate(s.bookingStatusSchema), booking.updateBookingStatus);
r.delete('/bookings/:id', verifyToken, verifyRole('player', 'admin'), booking.deleteBooking);

// ---------- payments ----------
r.post('/payments/checkout', verifyToken, verifyPlayer, validate(s.checkoutSchema), payment.createCheckout);
r.post('/payments/verify', verifyToken, verifyPlayer, validate(s.verifyPaymentSchema), payment.verifyPayment);
r.get('/payments/my', verifyToken, verifyPlayer, validate(s.listQuerySchema, 'query'), payment.myPayments);
r.get('/payments', verifyToken, verifyAdmin, validate(s.listQuerySchema, 'query'), payment.allPayments);

// ---------- admin ----------
r.get('/admin/users', verifyToken, verifyAdmin, validate(s.listQuerySchema, 'query'), admin.listUsers);
r.patch('/admin/users/:id/role', verifyToken, verifyAdmin, validate(s.roleSchema), admin.changeRole);
r.patch('/admin/users/:id/block', verifyToken, verifyAdmin, validate(s.blockSchema), admin.setBlocked);

// ---------- dashboard stats ----------
r.get('/stats', verifyToken, getStats);

export default r;
