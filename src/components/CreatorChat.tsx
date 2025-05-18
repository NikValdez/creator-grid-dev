import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";
import { cn } from "@/utils/misc";
import { useState } from "react";

interface Message {
  id: string;
  content: string;
  sender: "brand" | "creator";
  timestamp: Date;
}

interface CreatorChatProps {
  creatorName?: string;
  className?: string;
  onClose?: () => void;
}

export function CreatorChat({
  creatorName,
  className,
  onClose,
}: CreatorChatProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      content: `👋 Start chatting with ${creatorName || "the creator"}!`,
      sender: "creator",
      timestamp: new Date(),
    },
  ]);
  const [newMessage, setNewMessage] = useState("");

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const message: Message = {
      id: Math.random().toString(36).substring(7),
      content: newMessage,
      sender: "brand",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, message]);
    setNewMessage("");

    // Simulate creator response after 1 second
    setTimeout(() => {
      const response: Message = {
        id: Math.random().toString(36).substring(7),
        content: "Thanks for your message! I'll get back to you soon.",
        sender: "creator",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, response]);
    }, 1000);
  };

  return (
    <div
      className={cn("flex flex-col bg-background overflow-hidden", className)}
    >
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="text-sm font-medium">Chat with {creatorName}</h2>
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
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "flex w-max max-w-[80%] flex-col rounded-lg p-3",
              message.sender === "brand"
                ? "ml-auto bg-primary text-primary-foreground"
                : "bg-muted",
            )}
          >
            <p className="text-sm">{message.content}</p>
            <span className="mt-1 text-xs opacity-70">
              {message.timestamp.toLocaleTimeString()}
            </span>
          </div>
        ))}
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
