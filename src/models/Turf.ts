import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

export const SPORTS = ['football', 'cricket', 'badminton', 'futsal'] as const;

const turfSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sport: { type: String, enum: SPORTS, required: true },
    city: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    pricePerHour: { type: Number, required: true, min: 100 },
    // Hours in 24h format. A turf open 8 to 23 has slots 8:00, 9:00 ... 22:00.
    openHour: { type: Number, required: true, min: 0, max: 23 },
    closeHour: { type: Number, required: true, min: 1, max: 24 },
    image: { type: String, default: '' },
    description: { type: String, default: '' },
    facilities: [{ type: String }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// The listing page always filters by isActive and often sorts by price.
turfSchema.index({ isActive: 1, pricePerHour: 1 });

// The types are read from the schema above, so they never drift from it.
export type TurfData = InferSchemaType<typeof turfSchema>; // the plain fields
export type TurfDoc = HydratedDocument<TurfData>; // a loaded document (_id, save() ...)

export default mongoose.model('Turf', turfSchema);
