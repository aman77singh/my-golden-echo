import { Types } from "mongoose";
import { Couple } from "../models/Couple.js";
import { User } from "../models/User.js";
import { Letter } from "../models/Letter.js";

export const AMAN_APOLOGY_LETTER = {
  title: "For my Dream Girl ❤️",
  salutation:
    "Hellooo my Dream Girl ❤️,\nTo my sherlock holmes,\nTo my goluuu moluuu,",
  body: [
    "I know babyy i was not able to give you time from past 2-3 days and was also not able to give you the attention my keshuuu ❤️ deserves. Babyy i know aap naraz ho orrr aapka naraz hona bhi banta hai yrrr aakhir aap meri malkin jo ho 🥰, aree ghar pe sab the plus dhruv ko kaam sikha raha tha not trying to justify babyy i want to say ki i realise my mistake and my actions and want to say ki it wont happen again, ya it was new for me and trying to learn how to handle things, dont worry madam ji no one can handle you better then me, i am made for you my love.",
    "Darling look we have come so far 🥹it been 608 day 🧿 we are laughing together, supporting each other, and enjoying our beautiful relationship, on the way hamne kaafi nok jhok dekhi, choti choti ladai, areee badi badi bhi thi, but look it all strengthened our relationship like a super glue.",
    "I thank god, ki merko aap jaisi ladki mili, kabhi kabhi toh yrr merko khud pe hi viswas nahi hoti ki merko etni achi ladki mili yrr, pata hai you are my everything 🌍aap khus hote ho na toh mera mood bhi automatically badiya ho jaata hai aap udas hote ho toh mera bhi mood off off sad sad ho jaata hai, you know what my first thought in the morning is you, mai subha uth ke sabse pahale phone utha ke aapka hi message hi dekhta hu 😭.",
    "Oooo another special thing jo mai kabhi ni bhul sakta is ki you were my first dream babyyy, merko zindagi me pahali baar sapna aaya vo bhi aapka, Babyyy aap mere sapno me aate ho, Now i can say - ki you are my dream girl babyy🥰.",
    "Hn yrrr i am immature some time, i make mistake, i mess up, i accept it ki hn i am not perfect but trying to improve day by day and believe me i will be your perfect man. Hn yrr mai kabhi kabhi aapko time ni de pata i get myself into so many things but you know what still i keep thinking about you in my sub conscious mind.",
    "Keshuuu my lovee we have come soo far and we will go on forever, hn ladai hongi, nok zhok honge kabhi aap naraz hoge kabhi mai par at the end ham sath honge 🪬.",
    "Pata hai Aditi when you are there i can fight the whole world, you are my everything merko kisi se farak ni padta bas aapse padta hai. Babyyy never think ki i would even flirt with anyone yrrrr i am living my dream with my dream girl 🥰.",
    "There is no one more smart, beautiful, intellectual, sexy, intelligent and mature then my babyyy girl ❤️",
    "I loveeeeeeeeeeeeeeeee youuuuuuuuuuuuuuuuuuuuu Aditiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii 🥰😍",
  ].join("\n\n"),
  promises: [] as string[],
  closing: "From your Tamatar ka chillka ☺",
  attachmentUrl: "/letters/aman-letter-for-aditi.pdf",
  attachmentLabel: "Original Letter PDF",
  mood: "apology" as const,
  status: "sealed" as const,
};

/**
 * Ensures Aman's heartfelt letter is seeded once per couple without
 * resurrecting it if the author later edits or deletes it.
 */
export async function ensureApologyLetterForCouple(
  coupleId: string | Types.ObjectId
): Promise<boolean> {
  const normalizedCoupleId =
    typeof coupleId === "string" ? new Types.ObjectId(coupleId) : coupleId;

  const claimedCouple = await Couple.findOneAndUpdate(
    { _id: normalizedCoupleId, apologyLetterSeeded: { $ne: true } },
    { $set: { apologyLetterSeeded: true } },
    { new: true }
  );

  if (!claimedCouple) {
    await Letter.updateOne(
      {
        coupleId: normalizedCoupleId,
        title: AMAN_APOLOGY_LETTER.title,
        $or: [
          { attachmentUrl: { $exists: false } },
          { attachmentUrl: null },
          { attachmentUrl: "" },
        ],
      },
      {
        $set: {
          attachmentUrl: AMAN_APOLOGY_LETTER.attachmentUrl,
          attachmentLabel: AMAN_APOLOGY_LETTER.attachmentLabel,
        },
      }
    );
    return false;
  }

  const himUser = await User.findOne({
    coupleId: normalizedCoupleId,
    role: "him",
  });

  if (!himUser) {
    return false;
  }

  const existing = await Letter.exists({
    coupleId: normalizedCoupleId,
    authorId: himUser._id,
    title: AMAN_APOLOGY_LETTER.title,
  });

  if (existing) {
    return false;
  }

  await Letter.create({
    coupleId: normalizedCoupleId,
    authorId: himUser._id,
    ...AMAN_APOLOGY_LETTER,
  });

  return true;
}

