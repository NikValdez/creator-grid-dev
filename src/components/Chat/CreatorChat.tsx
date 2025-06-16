import { usePaginatedQuery, useQuery } from "convex/react";

import { Button } from "@/components/ui/button";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";
import { api } from "@cvx/_generated/api";
import { cn } from "@/utils/misc";
import { useAccount } from "@/state/useAccount";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

interface CreatorChatProps {
  creator: {
    id: Id<"creators">;
    name: string | undefined;
    email: string | undefined;
    bio: string | undefined;
    profileImage: string | undefined;
    phone: string | undefined;
  };
  campaignId: Id<"campaigns">;
  className?: string;
  onClose?: () => void;
}

export function CreatorChat({
  creator,
  campaignId,
  className,
  onClose,
}: CreatorChatProps) {
  const { creatorId } = useAccount();

  const campaign = useQuery(api.campaigns.getCampaign, {
    campaignId: campaignId,
  });

  const { results: messages } = usePaginatedQuery(
    api.chats.getChatMessages,
    {
      accountType: creatorId ? "creator" : "founder",
      creatorId: creator.id,
      campaignId: campaignId,
    },
    {
      initialNumItems: 10,
    },
  );

  const { mutateAsync: sendMessage } = useMutation({
    mutationFn: useConvexMutation(api.chats.sendMessage),
  });

  const [newMessage, setNewMessage] = useState("");

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    await sendMessage({
      message: newMessage,
      campaignId: campaignId,
      creatorId: creator.id,
      accountType: creatorId ? "creator" : "founder",
    });

    setNewMessage("");
  };

  return (
    <div
      className={cn("flex flex-col bg-background overflow-hidden", className)}
    >
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="text-sm font-medium">
          Chat with {creatorId ? campaign?.app.name : creator.name}
        </h2>
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 -mr-1 hover:bg-background/80"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => {
          const isCreatorMessage = message.senderId === creator.id;
          const isOwnMessage = creatorId ? isCreatorMessage : !isCreatorMessage;

          return (
            <div
              key={message._id}
              className={cn(
                "flex w-max max-w-[80%] flex-col rounded-lg p-3",
                isOwnMessage
                  ? "ml-auto bg-blue-400 text-primary-foreground"
                  : "bg-muted",
                isCreatorMessage && !creatorId && "ml-0",
              )}
            >
              <p className="text-sm">{message.message}</p>
              <span className="mt-1 text-xs opacity-70">
                {new Date(message._creationTime).toLocaleTimeString()}
              </span>
            </div>
          );
        })}
      </div>
      <form onSubmit={handleSendMessage} className="border-t p-3">
        <div className="flex gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1"
          />
          <Button type="submit">Send</Button>
        </div>
      </form>
    </div>
  );
}
