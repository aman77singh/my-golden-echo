import { Schema, model, Document, Types } from "mongoose";

export type LetterMood = "apology" | "love" | "missing" | "gratitude";
export type LetterStatus = "draft" | "sealed" | "opened";
export type LetterResponseStatus = "none" | "listening" | "hug_needed" | "forgiven";

export interface ILetterDoc extends Document {
  coupleId: Types.ObjectId;
  authorId: Types.ObjectId;
  title: string;
  salutation: string;
  body: string;
  promises: string[];
  closing: string;
  attachmentUrl?: string;
  attachmentLabel?: string;
  mood: LetterMood;
  status: LetterStatus;
  openedAt?: Date;
  responseStatus: LetterResponseStatus;
  responseNote?: string;
  respondedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const letterSchema = new Schema<ILetterDoc>(
  {
    coupleId: { type: Schema.Types.ObjectId, ref: "Couple", required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    salutation: { type: String, default: "", trim: true, maxlength: 240 },
    body: { type: String, required: true, trim: true, maxlength: 10000 },
    promises: { type: [String], default: [] },
    closing: { type: String, default: "", trim: true, maxlength: 160 },
    attachmentUrl: { type: String, trim: true, maxlength: 500 },
    attachmentLabel: { type: String, trim: true, maxlength: 120 },
    mood: {
      type: String,
      enum: ["apology", "love", "missing", "gratitude"],
      default: "apology",
    },
    status: {
      type: String,
      enum: ["draft", "sealed", "opened"],
      default: "sealed",
    },
    openedAt: { type: Date },
    responseStatus: {
      type: String,
      enum: ["none", "listening", "hug_needed", "forgiven"],
      default: "none",
    },
    responseNote: { type: String, trim: true, maxlength: 1000 },
    respondedAt: { type: Date },
  },
  { timestamps: true }
);

letterSchema.index({ coupleId: 1, createdAt: -1 });

export const Letter = model<ILetterDoc>("Letter", letterSchema);

