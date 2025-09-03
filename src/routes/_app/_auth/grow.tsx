import { GrowPage } from "@/components/Grow/GrowPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_auth/grow")({
  component: GrowPage,
});
