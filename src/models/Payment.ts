import mongoose, { type InferSchemaType } from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'bdt' },
    // unique: the same Stripe session can never be saved twice, so refreshing
    // the success page does not create a second payment.
    stripeSessionId: { type: String, required: true, unique: true },
    paymentIntentId: String,
    status: { type: String, enum: ['paid', 'refunded'], default: 'paid' },
  },
  { timestamps: true }
);

export type PaymentData = InferSchemaType<typeof paymentSchema>;

export default mongoose.model('Payment', paymentSchema);
