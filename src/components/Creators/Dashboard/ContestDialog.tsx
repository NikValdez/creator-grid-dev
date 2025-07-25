import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { Doc } from "@cvx/_generated/dataModel";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { useConvexMutation } from "@convex-dev/react-query";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface ContestDialogProps {
  video: Doc<"contractVideos">;
  onContestSubmitted: () => void;
}

export const ContestDialog = ({
  video,
  onContestSubmitted,
}: ContestDialogProps) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [contestReason, setContestReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const contestMutation = useConvexMutation(api.videos.contestVideoDecision);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contestReason.trim()) {
      toast({
        title: "Contest reason required",
        description: "Please provide a reason for contesting this decision",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await contestMutation({
        videoId: video._id,
        contestReason: contestReason.trim(),
      });

      toast({
        title: "Contest submitted",
        description: "Your contest has been submitted for manual review",
      });

      setIsOpen(false);
      setContestReason("");
      onContestSubmitted();
    } catch (error) {
      console.error("Error contesting decision:", error);
      toast({
        title: "Error submitting contest",
        description:
          error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Contest
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Contest Video Rejection</DialogTitle>
          <DialogDescription>
            Please explain why you believe this video should be approved. This
            will be sent to the app founders for manual review.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="contestReason"
              className="text-sm font-medium text-primary"
            >
              Reason for Contest
            </label>
            <Textarea
              id="contestReason"
              value={contestReason}
              onChange={(e) => setContestReason(e.target.value)}
              placeholder="Explain why you believe this video meets the requirements..."
              className="mt-1"
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!contestReason.trim() || isSubmitting}
            >
              {isSubmitting ? "Submitting..." : "Submit Contest"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
