import { Schema, model, Document } from "mongoose";

export interface ICoupleDoc extends Document {
  startDate: Date;
  apologyLetterSeeded?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const coupleSchema = new Schema<ICoupleDoc>(
  {
    startDate: { type: Date, default: Date.now },
    apologyLetterSeeded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Couple = model<ICoupleDoc>("Couple", coupleSchema);
