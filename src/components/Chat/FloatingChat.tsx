import { Button } from "@/components/ui/button";
import { CreatorChat } from "@/components/Chat/CreatorChat";
import { Id } from "@cvx/_generated/dataModel";
import { MessageCircle } from "lucide-react";
import { cn } from "@/utils/misc";

export default function FloatingChat({
  creator,
  campaignId,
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
  };
  campaignId: Id<"campaigns">;
  isChatOpen: boolean;
  setIsChatOpen: (isOpen: boolean) => void;
}) {
  return (
    <div className="fixed bottom-8 right-8 z-50">
      {/* Chat Window - positioned above the button */}
      <div
        className={cn(
          "absolute bottom-14 right-0 transition-all duration-300 ease-in-out",
          isChatOpen
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-4 scale-95 pointer-events-none",
        )}
      >
        <CreatorChat
          creator={creator}
          campaignId={campaignId}
          className="w-96 h-[400px] rounded-lg border shadow-lg bg-background"
          onClose={() => setIsChatOpen(false)}
        />
      </div>

      {/* Chat Toggle Button */}
      <Button
        size="icon"
        className="h-12 w-12 rounded-full shadow-lg transition-all duration-300 ease-in-out hover:scale-105"
        onClick={() => setIsChatOpen(!isChatOpen)}
      >
        <MessageCircle className="h-5 w-5" />
      </Button>
    </div>
  );
}
