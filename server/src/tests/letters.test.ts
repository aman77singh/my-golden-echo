import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import { User } from "../models/User.js";
import { Couple } from "../models/Couple.js";
import { generateAccessToken } from "../services/authService.js";
import { ensureApologyLetterForCouple } from "../services/letterSeedService.js";

describe("Heartfelt Letters API", () => {
  let mongoServer: MongoMemoryServer;
  let app: any;
  let coupleId: mongoose.Types.ObjectId;
  let userHer: any;
  let userHim: any;
  let herToken: string;
  let himToken: string;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();

    const couple = await Couple.create({ startDate: new Date("2025-04-16") });
    coupleId = couple._id as mongoose.Types.ObjectId;

    userHer = await User.create({
      coupleId,
      name: "Aditi",
      email: "aditi@test.local",
      passwordHash: "hash123",
      role: "her",
      shareCycle: true,
    });

    userHim = await User.create({
      coupleId,
      name: "Aman",
      email: "aman@test.local",
      passwordHash: "hash123",
      role: "him",
      shareCycle: false,
    });

    herToken = generateAccessToken(userHer);
    himToken = generateAccessToken(userHim);
  });

  it("keeps drafts private to author until sealed, then allows partner to open and respond", async () => {
    // 1. Aman saves a draft
    const draftRes = await request(app)
      .post("/letters")
      .set("Authorization", `Bearer ${himToken}`)
      .send({
        title: "Please read this when you have a quiet minute",
        salutation: "My dearest Aditi,",
        body: "I hate that I made you upset. You mean everything to me.",
        promises: ["Listen first without getting defensive"],
        closing: "Always yours, Aman",
        mood: "apology",
        status: "draft",
      });

    expect(draftRes.status).toBe(201);
    expect(draftRes.body.status).toBe("draft");
    const letterId = draftRes.body._id;

    // 2. Aditi cannot see Aman's draft yet
    const herListDraft = await request(app)
      .get("/letters")
      .set("Authorization", `Bearer ${herToken}`);
    expect(herListDraft.status).toBe(200);
    expect(herListDraft.body).toHaveLength(0);

    // 3. Aman seals and sends the draft
    const sealRes = await request(app)
      .patch(`/letters/${letterId}`)
      .set("Authorization", `Bearer ${himToken}`)
      .send({ status: "sealed" });
    expect(sealRes.status).toBe(200);
    expect(sealRes.body.status).toBe("sealed");

    // 4. Aditi now sees the sealed letter
    const herListSealed = await request(app)
      .get("/letters")
      .set("Authorization", `Bearer ${herToken}`);
    expect(herListSealed.status).toBe(200);
    expect(herListSealed.body).toHaveLength(1);
    expect(herListSealed.body[0].status).toBe("sealed");

    // 5. Aditi breaks the wax seal
    const openRes = await request(app)
      .post(`/letters/${letterId}/open`)
      .set("Authorization", `Bearer ${herToken}`);
    expect(openRes.status).toBe(200);
    expect(openRes.body.status).toBe("opened");
    expect(openRes.body.openedAt).toBeDefined();

    // 6. Aman cannot respond to his own letter
    const himRespondRes = await request(app)
      .post(`/letters/${letterId}/respond`)
      .set("Authorization", `Bearer ${himToken}`)
      .send({ responseStatus: "forgiven" });
    expect(himRespondRes.status).toBe(403);

    // 7. Aditi responds gently
    const herRespondRes = await request(app)
      .post(`/letters/${letterId}/respond`)
      .set("Authorization", `Bearer ${herToken}`)
      .send({
        responseStatus: "hug_needed",
        responseNote: "Come give me a hug first 🫂",
      });
    expect(herRespondRes.status).toBe(200);
    expect(herRespondRes.body.responseStatus).toBe("hug_needed");
    expect(herRespondRes.body.responseNote).toBe("Come give me a hug first 🫂");
  });

  it("prevents partner from editing or deleting author's letter", async () => {
    const createRes = await request(app)
      .post("/letters")
      .set("Authorization", `Bearer ${himToken}`)
      .send({
        title: "For you",
        body: "I love you so much.",
        mood: "love",
        status: "sealed",
      });

    const letterId = createRes.body._id;

    const patchRes = await request(app)
      .patch(`/letters/${letterId}`)
      .set("Authorization", `Bearer ${herToken}`)
      .send({ title: "Tampered" });
    expect(patchRes.status).toBe(403);

    const deleteRes = await request(app)
      .delete(`/letters/${letterId}`)
      .set("Authorization", `Bearer ${herToken}`);
    expect(deleteRes.status).toBe(403);

    const authorDeleteRes = await request(app)
      .delete(`/letters/${letterId}`)
      .set("Authorization", `Bearer ${himToken}`);
    expect(authorDeleteRes.status).toBe(200);
    expect(authorDeleteRes.body.deleted).toBe(true);
  });

  it("seeds Aman's apology letter once idempotently and does not resurrect after deletion", async () => {
    const first = await ensureApologyLetterForCouple(coupleId);
    const second = await ensureApologyLetterForCouple(coupleId);
    expect(first).toBe(true);
    expect(second).toBe(false);

    const listRes = await request(app)
      .get("/letters")
      .set("Authorization", `Bearer ${herToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].title).toBe("For my Dream Girl ❤️");
    expect(listRes.body[0].status).toBe("sealed");
    expect(listRes.body[0].closing).toBe("From your Tamatar ka chillka ☺");
    expect(listRes.body[0].attachmentUrl).toBe("/letters/aman-letter-for-aditi.pdf");

    // If Aman deletes it, ensureApologyLetterForCouple won't resurrect it
    await request(app)
      .delete(`/letters/${listRes.body[0]._id}`)
      .set("Authorization", `Bearer ${himToken}`);
    const third = await ensureApologyLetterForCouple(coupleId);
    expect(third).toBe(false);

    const afterDeleteRes = await request(app)
      .get("/letters")
      .set("Authorization", `Bearer ${herToken}`);
    expect(afterDeleteRes.body).toHaveLength(0);
  });
});

