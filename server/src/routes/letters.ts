import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Types } from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { Letter } from "../models/Letter.js";
import { emitToCouple } from "../socket.js";
import { sendToPartner } from "../services/pushService.js";
import { BadRequestError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { env } from "../config/env.js";
import { ensureApologyLetterForCouple } from "../services/letterSeedService.js";

export const lettersRouter = Router();

lettersRouter.use(requireAuth);

const safeAttachmentUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val.startsWith("/") || val.startsWith("https://"), {
    message: "Attachment URL must be a relative path or HTTPS URL",
  });

const createLetterSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  salutation: z.string().trim().max(240).optional().default(""),
  body: z.string().trim().min(1, "Letter message is required").max(10000),
  promises: z.array(z.string().trim().min(1).max(240)).max(10).optional().default([]),
  closing: z.string().trim().max(160).optional().default(""),
  attachmentUrl: safeAttachmentUrlSchema.optional(),
  attachmentLabel: z.string().trim().max(120).optional(),
  mood: z.enum(["apology", "love", "missing", "gratitude"]).optional().default("apology"),
  status: z.enum(["draft", "sealed"]).optional().default("sealed"),
});

const updateLetterSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  salutation: z.string().trim().max(240).optional(),
  body: z.string().trim().min(1).max(10000).optional(),
  promises: z.array(z.string().trim().min(1).max(240)).max(10).optional(),
  closing: z.string().trim().max(160).optional(),
  attachmentUrl: safeAttachmentUrlSchema.nullable().optional(),
  attachmentLabel: z.string().trim().max(120).nullable().optional(),
  mood: z.enum(["apology", "love", "missing", "gratitude"]).optional(),
  status: z.enum(["draft", "sealed"]).optional(),
});

const respondLetterSchema = z.object({
  responseStatus: z.enum(["listening", "hug_needed", "forgiven"]),
  responseNote: z.string().trim().max(1000).optional(),
});

function getObjectId(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new BadRequestError("Invalid letter ID");
  }
  return new Types.ObjectId(id);
}

/**
 * GET /letters
 * Lists all letters sent in the couple + drafts authored by current user.
 */
lettersRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const coupleId = new Types.ObjectId(req.user!.coupleId);
    const userId = new Types.ObjectId(req.user!.id);

    if (env.NODE_ENV !== "test") {
      await ensureApologyLetterForCouple(coupleId);
    }

    const letters = await Letter.find({
      coupleId,
      $or: [{ status: { $ne: "draft" } }, { authorId: userId }],
    })
      .sort({ createdAt: -1 })
      .populate("authorId", "name role avatarUrl");

    res.status(200).json(letters);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /letters
 * Create a new draft or sealed letter for partner.
 */
lettersRouter.post(
  "/",
  validateBody(createLetterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const letter = await Letter.create({
        coupleId: new Types.ObjectId(req.user!.coupleId),
        authorId: new Types.ObjectId(req.user!.id),
        title: req.body.title,
        salutation: req.body.salutation,
        body: req.body.body,
        promises: req.body.promises,
        closing: req.body.closing,
        attachmentUrl: req.body.attachmentUrl,
        attachmentLabel: req.body.attachmentLabel,
        mood: req.body.mood,
        status: req.body.status,
      });

      const populated = await letter.populate("authorId", "name role avatarUrl");

      if (req.body.status === "sealed") {
        emitToCouple(req.user!.coupleId, "letter:new", {
          letter: populated,
          actorId: req.user!.id,
          actorName: req.user!.name,
        });

        sendToPartner(req.user!.id, {
          title: `A Sealed Letter from ${req.user!.name} 💌`,
          body: req.body.title,
          category: "messages",
          url: "/app/letters",
        }).catch(() => {});
      }

      res.status(201).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PATCH /letters/:id
 * Author-only update (supports editing or sealing a draft).
 */
lettersRouter.patch(
  "/:id",
  validateBody(updateLetterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const letterId = getObjectId(req.params.id);
      const letter = await Letter.findOne({
        _id: letterId,
        coupleId: new Types.ObjectId(req.user!.coupleId),
      });

      if (!letter) {
        throw new NotFoundError("Letter not found");
      }

      if (letter.authorId.toString() !== req.user!.id) {
        throw new ForbiddenError("Only the author can edit this letter");
      }

      const wasDraft = letter.status === "draft";

      if (req.body.title !== undefined) letter.title = req.body.title;
      if (req.body.salutation !== undefined) letter.salutation = req.body.salutation;
      if (req.body.body !== undefined) letter.body = req.body.body;
      if (req.body.promises !== undefined) letter.promises = req.body.promises;
      if (req.body.closing !== undefined) letter.closing = req.body.closing;
      if (req.body.attachmentUrl !== undefined) {
        letter.attachmentUrl = req.body.attachmentUrl || undefined;
      }
      if (req.body.attachmentLabel !== undefined) {
        letter.attachmentLabel = req.body.attachmentLabel || undefined;
      }
      if (req.body.mood !== undefined) letter.mood = req.body.mood;
      if (req.body.status !== undefined && letter.status !== "opened") {
        letter.status = req.body.status;
      }

      await letter.save();
      const populated = await letter.populate("authorId", "name role avatarUrl");

      if (wasDraft && letter.status === "sealed") {
        emitToCouple(req.user!.coupleId, "letter:new", {
          letter: populated,
          actorId: req.user!.id,
          actorName: req.user!.name,
        });

        sendToPartner(req.user!.id, {
          title: `A Sealed Letter from ${req.user!.name} 💌`,
          body: letter.title,
          category: "messages",
          url: "/app/letters",
        }).catch(() => {});
      } else if (letter.status !== "draft") {
        emitToCouple(req.user!.coupleId, "letter:update", {
          letter: populated,
          actorId: req.user!.id,
          actorName: req.user!.name,
        });
      }

      res.status(200).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /letters/:id/open
 * Recipient breaks the wax seal to read the letter.
 */
lettersRouter.post("/:id/open", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const letterId = getObjectId(req.params.id);
    const letter = await Letter.findOne({
      _id: letterId,
      coupleId: new Types.ObjectId(req.user!.coupleId),
    });

    if (!letter || (letter.status === "draft" && letter.authorId.toString() !== req.user!.id)) {
      throw new NotFoundError("Letter not found");
    }

    const isPartnerOpening =
      letter.authorId.toString() !== req.user!.id && letter.status === "sealed";

    if (isPartnerOpening) {
      letter.status = "opened";
      letter.openedAt = new Date();
      await letter.save();
    }

    const populated = await letter.populate("authorId", "name role avatarUrl");

    if (isPartnerOpening) {
      emitToCouple(req.user!.coupleId, "letter:opened", {
        letter: populated,
        actorId: req.user!.id,
        actorName: req.user!.name,
      });

      sendToPartner(req.user!.id, {
        title: `${req.user!.name} opened your letter 🤍`,
        body: `"${letter.title}"`,
        category: "messages",
        url: "/app/letters",
      }).catch(() => {});
    }

    res.status(200).json(populated);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /letters/:id/respond
 * Recipient responds with how she feels + optional note.
 */
lettersRouter.post(
  "/:id/respond",
  validateBody(respondLetterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const letterId = getObjectId(req.params.id);
      const letter = await Letter.findOne({
        _id: letterId,
        coupleId: new Types.ObjectId(req.user!.coupleId),
      });

      if (!letter || letter.status === "draft") {
        throw new NotFoundError("Letter not found");
      }

      if (letter.authorId.toString() === req.user!.id) {
        throw new ForbiddenError("Only the recipient can respond to this letter");
      }

      if (letter.status === "sealed") {
        letter.status = "opened";
        letter.openedAt = new Date();
      }

      letter.responseStatus = req.body.responseStatus;
      letter.responseNote = req.body.responseNote || undefined;
      letter.respondedAt = new Date();
      await letter.save();

      const populated = await letter.populate("authorId", "name role avatarUrl");

      emitToCouple(req.user!.coupleId, "letter:responded", {
        letter: populated,
        actorId: req.user!.id,
        actorName: req.user!.name,
      });

      const statusTextMap: Record<string, string> = {
        listening: "is reading and listening 🤍",
        hug_needed: "needs a hug first 🫂",
        forgiven: "forgave you 💕",
      };

      sendToPartner(req.user!.id, {
        title: `${req.user!.name} ${statusTextMap[req.body.responseStatus] || "replied to your letter"}`,
        body: req.body.responseNote || `"${letter.title}"`,
        category: "messages",
        url: "/app/letters",
      }).catch(() => {});

      res.status(200).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /letters/:id
 * Author-only delete.
 */
lettersRouter.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const letterId = getObjectId(req.params.id);
    const letter = await Letter.findOne({
      _id: letterId,
      coupleId: new Types.ObjectId(req.user!.coupleId),
    });

    if (!letter) {
      throw new NotFoundError("Letter not found");
    }

    if (letter.authorId.toString() !== req.user!.id) {
      throw new ForbiddenError("Only the author can delete this letter");
    }

    await letter.deleteOne();

    if (letter.status !== "draft") {
      emitToCouple(req.user!.coupleId, "letter:delete", {
        letterId: letter._id.toString(),
        actorId: req.user!.id,
      });
    }

    res.status(200).json({ deleted: true, id: letter._id.toString() });
  } catch (error) {
    next(error);
  }
});

