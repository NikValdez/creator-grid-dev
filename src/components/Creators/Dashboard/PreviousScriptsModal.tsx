import { Card, CardContent } from "@/components/ui/card";
import { Clock, Edit, FileText, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { Id } from "@cvx/_generated/dataModel";
import { api } from "@cvx/_generated/api";
import { formatDistanceToNow } from "date-fns";
import { useQuery } from "convex/react";

interface PreviousScript {
  _id: Id<"creatorHooks">;
  _creationTime: number;
  creatorId: Id<"creators">;
  campaignId?: Id<"campaigns">;
  scriptContent: string;
}

interface PreviousScriptsModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaignId?: Id<"campaigns">;
  onSelectScript: (script: PreviousScript) => void;
}

export default function PreviousScriptsModal({
  isOpen,
  onClose,
  campaignId,
  onSelectScript,
}: PreviousScriptsModalProps) {
  const previousScripts = useQuery(api.hooks.getPreviousScripts, {
    campaignId,
  });

  const handleSelectScript = (script: PreviousScript) => {
    onSelectScript(script);
    onClose();
  };

  const getScriptPreview = (scriptContent: string) => {
    // Convert HTML to plain text by creating a temporary div element
    const tempDiv = document.createElement("div");

    // First, replace certain tags with spaces to prevent words from running together
    const processedContent = scriptContent
      .replace(/<br\s*\/?>/gi, " ") // Replace <br> tags with spaces
      .replace(/<\/?(em|strong|p|div|span|h[1-6])\b[^>]*>/gi, " ") // Replace common tags with spaces
      .replace(/\s+/g, " "); // Replace multiple spaces with single space

    tempDiv.innerHTML = processedContent;
    const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

    // Get first 100 characters and add ellipsis
    return plainText.length > 100
      ? plainText.substring(0, 100) + "..."
      : plainText;
  };

  const getScriptTitle = (scriptContent: string) => {
    // Convert HTML to plain text first
    const tempDiv = document.createElement("div");

    // First, replace certain tags with spaces to prevent words from running together
    const processedContent = scriptContent
      .replace(/<br\s*\/?>/gi, " ") // Replace <br> tags with spaces
      .replace(/<\/?(em|strong|p|div|span|h[1-6])\b[^>]*>/gi, " ") // Replace common tags with spaces
      .replace(/\s+/g, " "); // Replace multiple spaces with single space

    tempDiv.innerHTML = processedContent;
    const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

    // Get the first line or first 50 characters as a title
    const firstLine = plainText.split("\n")[0];
    if (firstLine.length > 50) {
      return firstLine.substring(0, 50) + "...";
    }
    return firstLine;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Your Previous Scripts
          </DialogTitle>
        </DialogHeader>

        <div className="h-[60vh] overflow-y-auto pr-4">
          {!previousScripts ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center space-y-3">
                <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                <p className="text-muted-foreground">Loading your scripts...</p>
              </div>
            </div>
          ) : previousScripts.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Scripts Yet</h3>
              <p className="text-muted-foreground">
                You haven't created any scripts yet. Start by selecting an
                opening line!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {previousScripts.map((script) => (
                <Card
                  key={script._id}
                  className="cursor-pointer hover:shadow-md transition-shadow border-2 hover:border-primary/50"
                  onClick={() => handleSelectScript(script)}
                >
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      {/* Header with script title and date */}
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h4 className="font-semibold text-sm text-primary leading-tight">
                            {getScriptTitle(script.scriptContent)}
                          </h4>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="w-3 h-3" />
                              {formatDistanceToNow(script._creationTime, {
                                addSuffix: true,
                              })}
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="flex items-center gap-1 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectScript(script);
                          }}
                        >
                          <Edit className="w-3 h-3" />
                          Edit
                        </Button>
                      </div>

                      {/* Script preview */}
                      <div className="bg-muted/50 p-3 rounded text-sm">
                        <p className="text-muted-foreground text-xs font-medium mb-1">
                          Script Preview:
                        </p>
                        <p className="text-sm leading-relaxed">
                          {getScriptPreview(script.scriptContent)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
