import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

export const BOOKING_STATUS = ['pending', 'paid', 'approved', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUS)[number];
// Statuses that still hold the slot. A cancelled booking frees it.
export const ACTIVE_STATUS: BookingStatus[] = ['pending', 'paid', 'approved', 'completed'];

const bookingSchema = new mongoose.Schema(
  {
    turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', required: true },
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Copied from the turf so an owner's bookings are one simple query.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true }, // 'YYYY-MM-DD' (Bangladesh time)
    slot: { type: Number, required: true, min: 0, max: 23 }, // start hour
    amount: { type: Number, required: true },
    status: { type: String, enum: BOOKING_STATUS, default: 'pending' },
    paidAt: Date,
    cancelledBy: { type: String, enum: ['player', 'owner', 'admin', 'system'] },
  },
  { timestamps: true }
);

// Business rule: no double booking.
// Only one ACTIVE booking may exist for the same turf + date + slot.
// The database itself refuses a second one (error code 11000), so even two
// requests arriving at the same millisecond cannot both win.
bookingSchema.index(
  { turf: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUS } } }
);

// The types are read from the schema above, so they never drift from it.
export type BookingData = InferSchemaType<typeof bookingSchema>; // the plain fields
export type BookingDoc = HydratedDocument<BookingData>; // a loaded document (_id, save() ...)

export default mongoose.model('Booking', bookingSchema);
