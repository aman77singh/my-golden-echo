import { createFileRoute } from "@tanstack/react-router";
import { LettersScreen } from "@/components/app/screens/LettersScreen";

export const Route = createFileRoute("/app/letters")({
  head: () => ({
    meta: [
      { title: "Heartfelt Letters — Our Space" },
      { name: "description", content: "Sealed letters and heartfelt words for Aditi & Aman." },
    ],
  }),
  component: () => <LettersScreen />,
});
