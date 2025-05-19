import { Button } from "./ui/button";
import { CreatorChat } from "./CreatorChat";
import { Id } from "@cvx/_generated/dataModel";
import { MessageCircle } from "lucide-react";
import { cn } from "@/utils/misc";

export default function FloatingChat({
  creator,
  appId,
  isChatOpen,
  setIsChatOpen,
}: {
  creator: {
    id: Id<"creators">;
    name: string | undefined;
    email: string | undefined;
    bio: string | undefined;
    profileImage: string | undefined;
    phone: string | undefined;
    tiktokHandle: string | undefined;
    instagramHandle: string | undefined;
    youtubeHandle: string | undefined;
  };
  appId: Id<"apps">;
  isChatOpen: boolean;
  setIsChatOpen: (isOpen: boolean) => void;
}) {
  return (
    <div className="fixed bottom-8 right-8 z-50">
      <div
        className={cn(
          "transition-all duration-300 ease-in-out",
          isChatOpen
            ? "opacity-100 translate-y-0"
            : "opacity-0 translate-y-4 pointer-events-none",
        )}
      >
        <CreatorChat
          creator={creator}
          appId={appId}
          className="w-96 h-[400px] rounded-lg border shadow-lg bg-background"
          onClose={() => setIsChatOpen(false)}
        />
      </div>
      <Button
        size="icon"
        className={cn(
          "absolute bottom-0 right-0 h-12 w-12 rounded-full shadow-lg transition-all duration-300 ease-in-out",
          isChatOpen
            ? "opacity-0 scale-90 pointer-events-none"
            : "opacity-100 scale-100 hover:scale-105",
        )}
        onClick={() => setIsChatOpen(true)}
      >
        <MessageCircle className="h-5 w-5" />
      </Button>
    </div>
  );
}
