import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import {
  Mail,
  Heart,
  PenLine,
  Sparkles,
  Check,
  Send,
  Lock,
  Eye,
  Trash2,
  Edit3,
  Plus,
  X,
  ArrowLeft,
  MessageSquareHeart,
  FileText,
  ExternalLink,
  Download,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { apiClient, getStoredUser } from "@/lib/api";
import { triggerHaptic } from "@/lib/haptics";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type LetterMood = "apology" | "love" | "missing" | "gratitude";
type LetterStatus = "draft" | "sealed" | "opened";
type LetterResponseStatus = "none" | "listening" | "hug_needed" | "forgiven";

interface LetterAuthor {
  _id: string;
  name: string;
  role: "her" | "him";
  avatarUrl?: string;
}

interface LetterItem {
  _id: string;
  coupleId: string;
  authorId: LetterAuthor | string;
  title: string;
  salutation: string;
  body: string;
  promises: string[];
  closing: string;
  attachmentUrl?: string;
  attachmentLabel?: string;
  mood: LetterMood;
  status: LetterStatus;
  openedAt?: string;
  responseStatus: LetterResponseStatus;
  responseNote?: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

const MOOD_META: Record<
  LetterMood,
  { label: string; badge: string; accent: string; pillClass: string }
> = {
  apology: {
    label: "I'm Sorry 🤍",
    badge: "Heartfelt Apology",
    accent: "from-[#E07A5F]/20 via-card to-[#E5A962]/15",
    pillClass: "border-rose-400/40 bg-rose-500/10 text-rose-700",
  },
  love: {
    label: "Love Letter 💕",
    badge: "Love Letter",
    accent: "from-[#E5A962]/20 via-card to-[#E07A5F]/15",
    pillClass: "border-amber-400/50 bg-amber-500/15 text-amber-800",
  },
  missing: {
    label: "Missing You 🌙",
    badge: "Missing You",
    accent: "from-indigo-400/15 via-card to-[#E5A962]/10",
    pillClass: "border-indigo-400/40 bg-indigo-500/10 text-indigo-700",
  },
  gratitude: {
    label: "Thank You ✨",
    badge: "Grateful For You",
    accent: "from-emerald-400/15 via-card to-[#E5A962]/15",
    pillClass: "border-emerald-400/40 bg-emerald-500/10 text-emerald-700",
  },
};

const RESPONSE_OPTIONS: {
  value: Exclude<LetterResponseStatus, "none">;
  label: string;
  toastText: string;
}[] = [
  { value: "listening", label: "I'm listening 🤍", toastText: "Let them know you're listening 🤍" },
  { value: "hug_needed", label: "Need a hug first 🫂", toastText: "Hug request sent 🫂" },
  { value: "forgiven", label: "Okay, forgiven 💕", toastText: "Sent with warmth 💕" },
];

function getAuthorInfo(authorId: LetterItem["authorId"]): {
  id: string;
  name: string;
  role?: "her" | "him";
} {
  if (typeof authorId === "string") {
    return { id: authorId, name: "Partner" };
  }
  return {
    id: authorId?._id || "",
    name: authorId?.name || "Partner",
    role: authorId?.role,
  };
}

function formatLetterDate(dateString: string): string {
  try {
    return new Date(dateString).toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function LettersScreen() {
  const queryClient = useQueryClient();
  const currentUser = getStoredUser();
  const myId = currentUser?.id || "";
  const myName = currentUser?.name || (currentUser?.role === "her" ? "Aditi" : "Aman");
  const partnerName = currentUser?.role === "her" ? "Aman" : "Aditi";

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [editingLetter, setEditingLetter] = useState<LetterItem | null>(null);

  // Composer fields
  const [mood, setMood] = useState<LetterMood>("apology");
  const [title, setTitle] = useState("");
  const [salutation, setSalutation] = useState(`My dearest ${partnerName},`);
  const [body, setBody] = useState("");
  const [closing, setClosing] = useState(`Always yours, ${myName}`);
  const [promises, setPromises] = useState<string[]>([]);
  const [promiseInput, setPromiseInput] = useState("");

  // Recipient response fields
  const [selectedResponse, setSelectedResponse] = useState<Exclude<
    LetterResponseStatus,
    "none"
  > | null>(null);
  const [responseNote, setResponseNote] = useState("");

  const { data: letters = [], isLoading } = useQuery<LetterItem[]>({
    queryKey: ["letters"],
    queryFn: async () => {
      const res = await apiClient.get<LetterItem[]>("/letters");
      return res.data;
    },
  });

  const activeLetter = useMemo(() => {
    if (letters.length === 0) return null;
    if (selectedId) {
      const match = letters.find((l) => l._id === selectedId);
      if (match) return match;
    }
    return letters[0];
  }, [letters, selectedId]);

  const activeAuthor = activeLetter ? getAuthorInfo(activeLetter.authorId) : null;
  const isAuthor = Boolean(activeAuthor && activeAuthor.id === myId);
  const isSealedForMe = Boolean(activeLetter && !isAuthor && activeLetter.status === "sealed");

  // Sync response inputs when active letter changes
  const activeLetterId = activeLetter?._id;
  const activeLetterResponseStatus = activeLetter?.responseStatus;
  const activeLetterResponseNote = activeLetter?.responseNote;

  React.useEffect(() => {
    if (!activeLetterId) return;
    setSelectedResponse(
      activeLetterResponseStatus && activeLetterResponseStatus !== "none"
        ? activeLetterResponseStatus
        : null,
    );
    setResponseNote(activeLetterResponseNote || "");
  }, [activeLetterId, activeLetterResponseStatus, activeLetterResponseNote]);

  const openComposerForNew = () => {
    triggerHaptic("selection");
    setEditingLetter(null);
    setMood("apology");
    setTitle("");
    setSalutation(`My dearest ${partnerName},`);
    setBody("");
    setClosing(`Always yours, ${myName}`);
    setPromises([]);
    setPromiseInput("");
    setComposerOpen(true);
  };

  const openComposerForEdit = (letter: LetterItem) => {
    triggerHaptic("selection");
    setEditingLetter(letter);
    setMood(letter.mood);
    setTitle(letter.title);
    setSalutation(letter.salutation || `My dearest ${partnerName},`);
    setBody(letter.body);
    setClosing(letter.closing || `Always yours, ${myName}`);
    setPromises(letter.promises || []);
    setPromiseInput("");
    setComposerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (targetStatus: "draft" | "sealed") => {
      const payload = {
        title: title.trim(),
        salutation: salutation.trim(),
        body: body.trim(),
        promises: promises.map((p) => p.trim()).filter(Boolean),
        closing: closing.trim(),
        mood,
        status: targetStatus,
      };

      if (editingLetter) {
        const res = await apiClient.patch<LetterItem>(`/letters/${editingLetter._id}`, payload);
        return res.data;
      }
      const res = await apiClient.post<LetterItem>("/letters", payload);
      return res.data;
    },
    onSuccess: (saved, targetStatus) => {
      queryClient.invalidateQueries({ queryKey: ["letters"] });
      setSelectedId(saved._id);
      setComposerOpen(false);
      triggerHaptic("success");
      if (targetStatus === "draft") {
        toast.success("Draft saved privately 📝");
      } else {
        toast.success(`Letter sealed & sent to ${partnerName} 💌`);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not save your letter.");
    },
  });

  const sealDraftMutation = useMutation({
    mutationFn: async (letterId: string) => {
      const res = await apiClient.patch<LetterItem>(`/letters/${letterId}`, {
        status: "sealed",
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["letters"] });
      triggerHaptic("success");
      toast.success(`Letter sealed & sent to ${partnerName} 💌`);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not seal letter.");
    },
  });

  const openLetterMutation = useMutation({
    mutationFn: async (letterId: string) => {
      const res = await apiClient.post<LetterItem>(`/letters/${letterId}/open`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["letters"] });
      setOpeningId(null);
      triggerHaptic("success");
    },
    onError: (err: Error) => {
      setOpeningId(null);
      toast.error(err.message || "Could not open letter.");
    },
  });

  const respondMutation = useMutation({
    mutationFn: async ({
      letterId,
      status,
      note,
    }: {
      letterId: string;
      status: Exclude<LetterResponseStatus, "none">;
      note: string;
    }) => {
      const res = await apiClient.post<LetterItem>(`/letters/${letterId}/respond`, {
        responseStatus: status,
        responseNote: note.trim() || undefined,
      });
      return res.data;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["letters"] });
      triggerHaptic("success");
      const meta = RESPONSE_OPTIONS.find((r) => r.value === vars.status);
      toast.success(meta?.toastText || "Response sent 💕");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not send response.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (letterId: string) => {
      await apiClient.delete(`/letters/${letterId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["letters"] });
      setSelectedId(null);
      triggerHaptic("light");
      toast.success("Letter deleted.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not delete letter.");
    },
  });

  const handleBreakSeal = (letterId: string) => {
    triggerHaptic("medium");
    setOpeningId(letterId);
    window.setTimeout(() => {
      openLetterMutation.mutate(letterId);
    }, 520);
  };

  const handleAddPromise = () => {
    const cleaned = promiseInput.trim();
    if (!cleaned) return;
    if (promises.length >= 10) {
      toast.error("You can include up to 10 promises.");
      return;
    }
    setPromises((prev) => [...prev, cleaned]);
    setPromiseInput("");
  };

  const handleComposerSubmit = (targetStatus: "draft" | "sealed") => {
    if (!title.trim()) {
      toast.error("Please add a short title for the envelope.");
      return;
    }
    if (!body.trim()) {
      toast.error("Write what's on your heart before saving.");
      return;
    }
    saveMutation.mutate(targetStatus);
  };

  const unopenedCount = letters.filter(
    (l) => getAuthorInfo(l.authorId).id !== myId && l.status === "sealed",
  ).length;

  return (
    <div className="space-y-4 pb-24 text-foreground">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/app"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border/70 bg-card/80 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Back to Home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="font-display text-base font-bold text-foreground">Heartfelt Letters</h2>
            <p className="text-[11px] text-muted-foreground">
              {unopenedCount > 0
                ? `${unopenedCount} sealed letter waiting to be opened`
                : "Sealed envelopes & words from the heart"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openComposerForNew}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] px-3 py-1.5 text-xs font-semibold text-[#351f17] shadow-sm shadow-accent/20 transition-transform active:scale-95"
        >
          <PenLine className="h-3.5 w-3.5" />
          <span>Write Letter</span>
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-64 rounded-3xl border border-border/60 bg-muted/30 animate-pulse" />
          <div className="h-20 rounded-2xl border border-border/60 bg-muted/30 animate-pulse" />
        </div>
      ) : !activeLetter ? (
        /* Empty State */
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-dashed border-accent/50 bg-gradient-to-b from-card via-card to-secondary/30 p-8 text-center shadow-panel"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#E5A962]/20 to-[#E07A5F]/20 text-accent shadow-inner">
            <Mail className="h-8 w-8" />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-foreground">
            Write a letter from the heart
          </h3>
          <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground font-serif italic">
            When words feel too big for a text message, seal them in an envelope for {partnerName}{" "}
            to unwrap slowly.
          </p>
          <button
            type="button"
            onClick={openComposerForNew}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] px-5 py-2.5 text-xs font-bold text-[#351f17] shadow-md shadow-accent/20 transition-transform active:scale-95"
          >
            <PenLine className="h-4 w-4" />
            <span>Write Your First Letter</span>
          </button>
        </motion.div>
      ) : (
        <>
          {/* Active Letter View (Sealed Envelope OR Unfolded Letter) */}
          <AnimatePresence mode="wait">
            {isSealedForMe ? (
              /* Interactive Sealed Envelope Card */
              <motion.div
                key={`sealed-${activeLetter._id}`}
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={
                  openingId === activeLetter._id
                    ? { opacity: 0, scale: 1.04, y: -12 }
                    : { opacity: 1, scale: 1, y: 0 }
                }
                exit={{ opacity: 0, scale: 1.04, y: -12 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="relative overflow-hidden rounded-3xl border border-[#E5A962]/50 bg-gradient-to-b from-[#FFF8EE] via-[#FDF0E0] to-[#F7E3CC] p-6 text-center text-[#34241E] shadow-panel"
              >
                {/* Decorative top envelope flap fold */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-60"
                  style={{
                    background:
                      "linear-gradient(165deg, rgba(229,169,98,0.22) 0%, rgba(229,169,98,0.22) 50%, transparent 50.5%), linear-gradient(195deg, rgba(224,122,95,0.18) 0%, rgba(224,122,95,0.18) 50%, transparent 50.5%)",
                  }}
                />

                <div className="relative z-10 flex flex-col items-center pt-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D69A4B]/40 bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9B5C24]">
                    <Sparkles className="h-3 w-3" />
                    <span>{MOOD_META[activeLetter.mood]?.badge || "Sealed Letter"}</span>
                  </span>

                  <p className="mt-4 font-script text-2xl text-[#A94731]">
                    For {myName}, from {activeAuthor?.name}
                  </p>

                  <h3 className="mt-2 font-display text-xl font-bold leading-snug text-[#2D1E18]">
                    “{activeLetter.title}”
                  </h3>

                  <p className="mt-2 text-xs text-[#72594E]">
                    Sent {formatLetterDate(activeLetter.createdAt)}
                  </p>

                  {/* Interactive Wax Seal Button */}
                  <motion.button
                    type="button"
                    disabled={openingId === activeLetter._id || openLetterMutation.isPending}
                    onClick={() => handleBreakSeal(activeLetter._id)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.93 }}
                    animate={
                      openingId === activeLetter._id
                        ? { rotate: [0, -8, 8, 0], scale: 1.15 }
                        : { scale: [1, 1.04, 1] }
                    }
                    transition={
                      openingId === activeLetter._id
                        ? { duration: 0.4 }
                        : { repeat: Infinity, duration: 2.2, ease: "easeInOut" }
                    }
                    className="mt-7 flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-[#F2C695]/80 bg-gradient-to-br from-[#C9563E] via-[#B4412B] to-[#8E2D1B] text-white shadow-[0_12px_28px_rgba(180,65,43,0.4)] transition-shadow hover:shadow-[0_14px_34px_rgba(180,65,43,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Break wax seal and open letter"
                  >
                    <Heart className="h-8 w-8 fill-white/90 text-white" />
                    <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-white/90">
                      {openingId === activeLetter._id ? "Opening" : "Tap Seal"}
                    </span>
                  </motion.button>

                  <p className="mt-4 font-serif text-xs italic text-[#72594E]">
                    Take a breath and tap the wax seal whenever you’re ready.
                  </p>
                </div>
              </motion.div>
            ) : (
              /* Unfolded Stationery Letter View */
              <motion.article
                key={`open-${activeLetter._id}`}
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className={`relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-b ${
                  MOOD_META[activeLetter.mood]?.accent || "from-card via-card to-secondary/30"
                } p-5 shadow-panel sm:p-6`}
              >
                {/* Top Status & Meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      MOOD_META[activeLetter.mood]?.pillClass ||
                      "border-accent/40 bg-accent/10 text-accent"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{MOOD_META[activeLetter.mood]?.label || "Letter"}</span>
                  </span>

                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {isAuthor && activeLetter.status === "draft" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                        <Lock className="h-3 w-3" />
                        Draft (only you see this)
                      </span>
                    )}
                    {isAuthor && activeLetter.status === "sealed" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        <Mail className="h-3 w-3" />
                        Sealed · Waiting for {partnerName}
                      </span>
                    )}
                    {isAuthor && activeLetter.status === "opened" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <Eye className="h-3 w-3" />
                        Opened by {partnerName}
                      </span>
                    )}
                    <span>{formatLetterDate(activeLetter.createdAt)}</span>
                  </div>
                </div>

                {/* Title */}
                <h3 className="mt-4 font-display text-xl font-bold leading-snug text-foreground">
                  {activeLetter.title}
                </h3>

                {/* Salutation */}
                {activeLetter.salutation && (
                  <p className="mt-4 whitespace-pre-line font-script text-2xl font-semibold text-accent">
                    {activeLetter.salutation}
                  </p>
                )}

                {/* Body Paragraphs */}
                <div className="mt-4 space-y-3.5 font-serif text-[15px] leading-relaxed text-foreground/95">
                  {activeLetter.body
                    .split(/\n+/)
                    .map((para) => para.trim())
                    .filter(Boolean)
                    .map((paragraph, idx) => (
                      <motion.p
                        key={idx}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(idx * 0.08, 0.5), duration: 0.45 }}
                      >
                        {paragraph}
                      </motion.p>
                    ))}
                </div>

                {/* Promises Checklist */}
                {activeLetter.promises && activeLetter.promises.length > 0 && (
                  <div className="mt-5 rounded-2xl border border-accent/30 bg-background/60 p-4 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                      What I Promise Going Forward
                    </p>
                    <ul className="space-y-2">
                      {activeLetter.promises.map((promise, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent/20 text-accent">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                          <span>{promise}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Closing Signature */}
                <div className="mt-6 border-t border-border/60 pt-4">
                  <p className="font-script text-2xl font-semibold text-accent">
                    {activeLetter.closing || `Always yours, ${activeAuthor?.name}`}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Written by {activeAuthor?.name}
                  </p>
                </div>

                {/* Original PDF Attachment */}
                {activeLetter.attachmentUrl && (
                  <div className="mt-4 rounded-2xl border border-[#E5A962]/40 bg-background/70 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground">
                          {activeLetter.attachmentLabel || "Original Letter PDF"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          View or download the original handwritten-style PDF copy
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={activeLetter.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] px-3.5 py-2 text-xs font-bold text-[#351f17] shadow-xs transition-transform hover:brightness-95 active:scale-95"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Original PDF</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic("selection");
                          setPdfPreviewOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-accent/40 active:scale-95"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                      <a
                        href={activeLetter.attachmentUrl}
                        download="Letter-For-Aditi.pdf"
                        className="inline-flex items-center justify-center rounded-xl border border-border bg-card p-2 text-muted-foreground hover:border-accent/40 hover:text-foreground active:scale-95"
                        aria-label="Download original PDF"
                        title="Download PDF"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Author Controls */}
                {isAuthor && (
                  <div className="mt-4 space-y-3 border-t border-border/60 pt-4">
                    {activeLetter.responseStatus !== "none" && (
                      <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3.5 text-xs space-y-1">
                        <p className="font-bold text-rose-700 flex items-center gap-1.5">
                          <MessageSquareHeart className="h-4 w-4" />
                          <span>
                            {partnerName} responded:{" "}
                            {RESPONSE_OPTIONS.find((r) => r.value === activeLetter.responseStatus)
                              ?.label || activeLetter.responseStatus}
                          </span>
                        </p>
                        {activeLetter.responseNote && (
                          <p className="font-serif italic text-foreground/90 pt-0.5">
                            “{activeLetter.responseNote}”
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {activeLetter.status === "draft" && (
                        <button
                          type="button"
                          disabled={sealDraftMutation.isPending}
                          onClick={() => sealDraftMutation.mutate(activeLetter._id)}
                          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] px-3.5 py-2 text-xs font-bold text-[#351f17] shadow-sm active:scale-95 disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Seal & Send to {partnerName}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openComposerForEdit(activeLetter)}
                        className="flex items-center gap-1.5 rounded-xl border border-border bg-background/80 px-3 py-2 text-xs font-semibold text-foreground hover:border-accent/40 active:scale-95"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(activeLetter._id)}
                        className="ml-auto flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/15 active:scale-95 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Recipient Gentle Response Section */}
                {!isAuthor && (
                  <div className="mt-5 rounded-2xl border border-border/70 bg-background/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500/30" />
                        <span>How are you feeling after reading this?</span>
                      </p>
                      {activeLetter.responseStatus !== "none" && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Replied ✓
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {RESPONSE_OPTIONS.map((option) => {
                        const active = selectedResponse === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => {
                              triggerHaptic("selection");
                              setSelectedResponse(option.value);
                            }}
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                              active
                                ? "border-[#E07A5F] bg-[#E07A5F]/15 text-foreground shadow-xs ring-2 ring-[#E07A5F]/20"
                                : "border-border/70 bg-card text-muted-foreground hover:border-accent/40 hover:text-foreground"
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={responseNote}
                        onChange={(e) => setResponseNote(e.target.value)}
                        placeholder={`Optional note back to ${activeAuthor?.name}...`}
                        className="w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                      <button
                        type="button"
                        disabled={!selectedResponse || respondMutation.isPending}
                        onClick={() => {
                          if (!selectedResponse) {
                            toast.error("Choose a quick reaction above first.");
                            return;
                          }
                          respondMutation.mutate({
                            letterId: activeLetter._id,
                            status: selectedResponse,
                            note: responseNote,
                          });
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] py-2.5 text-xs font-bold text-[#351f17] shadow-sm transition-all hover:brightness-95 active:scale-[0.99] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {respondMutation.isPending
                            ? "Sending..."
                            : activeLetter.responseStatus !== "none"
                              ? `Update Reply to ${activeAuthor?.name}`
                              : `Send Reply to ${activeAuthor?.name}`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </motion.article>
            )}
          </AnimatePresence>

          {/* Letter Archive / List */}
          {letters.length > 1 && (
            <section className="rounded-2xl border border-border/70 bg-card/90 p-4 shadow-panel space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                All Letters ({letters.length})
              </h3>
              <div className="space-y-2">
                {letters.map((item) => {
                  const author = getAuthorInfo(item.authorId);
                  const mine = author.id === myId;
                  const sealedForViewer = !mine && item.status === "sealed";
                  const isCurrent = activeLetter?._id === item._id;

                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("selection");
                        setSelectedId(item._id);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                        isCurrent
                          ? "border-accent/60 bg-accent/10 shadow-xs"
                          : "border-border/60 bg-background/60 hover:border-accent/30"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            sealedForViewer
                              ? "bg-[#C9563E]/15 text-[#C9563E]"
                              : "bg-accent/15 text-accent"
                          }`}
                        >
                          {sealedForViewer ? (
                            <Heart className="h-4 w-4 fill-current" />
                          ) : (
                            <Mail className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground">{item.title}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {mine ? "From you" : `From ${author.name}`} ·{" "}
                            {formatLetterDate(item.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-border/60 bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {item.status === "draft"
                          ? "Draft"
                          : sealedForViewer
                            ? "Sealed 💌"
                            : item.responseStatus !== "none"
                              ? "Replied 💕"
                              : "Opened"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Write / Edit Letter Dialog */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="bottom-0 left-1/2 top-auto w-[calc(100%-1rem)] max-w-md translate-x-[-50%] translate-y-0 rounded-t-3xl rounded-b-none border-border/70 bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-foreground shadow-panel max-h-[90dvh] overflow-y-auto sm:top-1/2 sm:bottom-auto sm:translate-y-[-50%] sm:rounded-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-lg font-bold flex items-center gap-2">
              <PenLine className="h-4 w-4 text-accent" />
              <span>
                {editingLetter ? "Edit Your Letter" : `Write a Letter for ${partnerName}`}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs font-serif italic text-muted-foreground">
              Save as a private draft while you write, or seal & send it when your heart is ready.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-3.5">
            {/* Mood */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Tone of this letter
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(MOOD_META) as LetterMood[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      mood === m
                        ? "border-accent bg-accent/15 text-foreground ring-2 ring-accent/20"
                        : "border-border/70 bg-background/60 text-muted-foreground"
                    }`}
                  >
                    {MOOD_META[m].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div>
              <label
                htmlFor="letter-title"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                Envelope Title
              </label>
              <input
                id="letter-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Please read this when you have a quiet minute"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {/* Salutation */}
            <div>
              <label
                htmlFor="letter-salutation"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                Opening Line
              </label>
              <input
                id="letter-salutation"
                type="text"
                value={salutation}
                onChange={(e) => setSalutation(e.target.value)}
                placeholder={`My dearest ${partnerName},`}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {/* Body */}
            <div>
              <label
                htmlFor="letter-body"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                Your Letter
              </label>
              <textarea
                id="letter-body"
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={`Tell ${partnerName} everything you're feeling...`}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-serif text-sm leading-relaxed text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {/* Optional Promises */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Promises / Things to make right (optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promiseInput}
                  onChange={(e) => setPromiseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddPromise();
                    }
                  }}
                  placeholder="e.g. I'll listen first without getting defensive"
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={handleAddPromise}
                  className="flex items-center justify-center rounded-xl border border-accent/40 bg-accent/15 px-3 py-2 text-xs font-semibold text-accent hover:bg-accent/25"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              {promises.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {promises.map((p, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate">{p}</span>
                      <button
                        type="button"
                        onClick={() => setPromises((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-muted-foreground hover:text-red-500"
                        aria-label="Remove promise"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Closing */}
            <div>
              <label
                htmlFor="letter-closing"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                Closing Signature
              </label>
              <input
                id="letter-closing"
                type="text"
                value={closing}
                onChange={(e) => setClosing(e.target.value)}
                placeholder={`Always yours, ${myName}`}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2.5 pt-2">
              {(!editingLetter || editingLetter.status === "draft") && (
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => handleComposerSubmit("draft")}
                  className="flex-1 rounded-xl border border-border bg-background py-2.5 text-xs font-semibold text-foreground hover:bg-muted/40 active:scale-95 disabled:opacity-50"
                >
                  Save Draft
                </button>
              )}
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => handleComposerSubmit("sealed")}
                className="flex flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] py-2.5 text-xs font-bold text-[#351f17] shadow-sm hover:brightness-95 active:scale-95 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {saveMutation.isPending
                    ? "Saving..."
                    : editingLetter && editingLetter.status !== "draft"
                      ? "Save Changes"
                      : `Seal & Send 💌`}
                </span>
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Original PDF Preview Dialog */}
      {activeLetter?.attachmentUrl && (
        <Dialog open={pdfPreviewOpen} onOpenChange={setPdfPreviewOpen}>
          <DialogContent className="w-[calc(100%-1rem)] max-w-2xl rounded-2xl border-border/70 bg-card p-4 text-foreground shadow-panel sm:p-5">
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-base font-bold flex items-center gap-2">
                <FileText className="h-4 w-4 text-accent" />
                <span>{activeLetter.attachmentLabel || "Original Letter PDF"}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                If the preview doesn’t render on your mobile browser, tap “Open in New Tab” below.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-2 overflow-hidden rounded-xl border border-border bg-background">
              <iframe
                src={activeLetter.attachmentUrl}
                title={activeLetter.attachmentLabel || "Original Letter PDF"}
                className="h-[62dvh] w-full"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <a
                href={activeLetter.attachmentUrl}
                download="Letter-For-Aditi.pdf"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:border-accent/40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </a>
              <a
                href={activeLetter.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5A962] to-[#E07A5F] px-4 py-2 text-xs font-bold text-[#351f17] shadow-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in New Tab</span>
              </a>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
