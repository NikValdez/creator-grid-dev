import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Doc } from "@cvx/_generated/dataModel";
import { Textarea } from "@/components/ui/textarea";
import { VIDEO_EVENTS } from "@/constants/analyticsEvents";
import { api } from "@cvx/_generated/api";
import { useMixpanel } from "@/hooks/useMixpanel";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

type Video = Doc<"contractVideos">;

export const ManualReviewDialog = ({
  video,
  onReviewCompleted,
}: {
  video: Video;
  onReviewCompleted?: () => void;
}) => {
  const { toast } = useToast();
  const { track } = useMixpanel();
  const [isOpen, setIsOpen] = useState(false);
  const [decision, setDecision] = useState<"approved" | "rejected" | "">("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));

  const manualReviewMutation = useConvexMutation(
    api.videos.manualReviewVideoDecision,
  );

  // Auto-set decision to "rejected" for already approved videos since that's the only option
  useEffect(() => {
    if (video.status === "approved" && decision === "") {
      setDecision("rejected");
    }
  }, [video.status, decision]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decision) {
      toast({
        title: "Decision required",
        description: "Please select approve or reject",
        variant: "destructive",
      });
      return;
    }

    if (decision === "rejected" && !reason.trim()) {
      toast({
        title: "Rejection reason required",
        description: "Please provide a reason for rejection",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await manualReviewMutation({
        videoId: video._id,
        decision: decision as "approved" | "rejected",
        reason: reason.trim() || undefined,
      });

      // Track video approval/rejection by brand/team
      if (decision === "approved") {
        track(VIDEO_EVENTS.VIDEO_APPROVED, {
          user_id: user?._id,
          video_id: video._id,
          contract_id: video.contractId,
          app_id: video.appId,
          creator_id: video.creatorId,
          approval_type:
            video.status === "ai_reviewing" ? "brand_override_ai" : "brand",
          previous_status: video.status,
          video_url: video.url,
          timestamp: new Date().toISOString(),
        });
      } else if (decision === "rejected") {
        track(VIDEO_EVENTS.VIDEO_REJECTED, {
          user_id: user?._id,
          video_id: video._id,
          contract_id: video.contractId,
          app_id: video.appId,
          creator_id: video.creatorId,
          rejection_type:
            video.status === "ai_reviewing" ? "brand_override_ai" : "brand",
          previous_status: video.status,
          rejection_reason: reason.trim(),
          video_url: video.url,
          timestamp: new Date().toISOString(),
        });
      }

      toast({
        title: `Video ${decision}`,
        description:
          video.status === "ai_reviewing"
            ? `AI review overridden - video has been ${decision}`
            : `The video has been ${decision}`,
      });

      setIsOpen(false);
      setDecision("");
      setReason("");
      onReviewCompleted?.();
    } catch (error) {
      console.error("Error making manual review decision:", error);
      toast({
        title: "Error submitting decision",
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
          {video.status === "ai_reviewing"
            ? "Override AI"
            : video.status === "approved"
              ? "Override Approval"
              : "Review"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {video.status === "ai_reviewing"
              ? "Override AI Review"
              : video.status === "approved"
                ? "Override Video Approval"
                : "Manual Video Review"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4">
          {/* Show different content based on video status */}
          {video.status === "ai_reviewing" && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 dark:bg-blue-900/20 dark:border-blue-800">
              <h4 className="font-medium text-primary mb-2">
                AI Review in Progress
              </h4>
              <p className="text-sm text-primary/80">
                This video is currently being reviewed by AI. You can override
                the AI review and make a decision now.
              </p>
            </div>
          )}

          {video.status === "approved" && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 dark:bg-green-900/20 dark:border-green-800">
              <h4 className="font-medium text-primary mb-2">
                Video Currently Approved
              </h4>
              <p className="text-sm text-primary/80">
                This video was approved by AI. You can reject it if you disagree
                with the approval.
              </p>
            </div>
          )}

          {/* Show contest reason and original rejection for contested videos */}
          {video.contestReason && (
            <div className="bg-secondary border border-border rounded-lg p-4">
              <h4 className="font-medium text-primary mb-2">
                Creator's Contest Reason:
              </h4>
              <p className="text-sm text-primary/80">{video.contestReason}</p>
            </div>
          )}

          {video.rejectionReason && (
            <div className="bg-secondary border border-border rounded-lg p-4">
              <h4 className="font-medium text-primary mb-2">
                {video.status === "team_reviewing"
                  ? "AI Decision"
                  : "Original AI Rejection"}
              </h4>
              <p className="text-sm text-primary/80">{video.rejectionReason}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-primary">
                Decision
              </label>
              <div className="flex gap-2 mt-2">
                {video.status !== "approved" && (
                  <Button
                    type="button"
                    variant={decision === "approved" ? "default" : "outline"}
                    onClick={() => setDecision("approved")}
                    className="flex-1"
                  >
                    Approve
                  </Button>
                )}
                <Button
                  type="button"
                  variant={decision === "rejected" ? "destructive" : "outline"}
                  onClick={() => setDecision("rejected")}
                  className={video.status === "approved" ? "w-full" : "flex-1"}
                >
                  Reject
                </Button>
              </div>
            </div>

            {decision === "rejected" && (
              <div>
                <label
                  htmlFor="reason"
                  className="text-sm font-medium text-primary"
                >
                  Rejection Reason
                </label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why this video doesn't meet the requirements..."
                  className="mt-1"
                  rows={4}
                />
              </div>
            )}

            {decision === "approved" && (
              <div>
                <label
                  htmlFor="approvalNote"
                  className="text-sm font-medium text-primary"
                >
                  Approval Note (Optional)
                </label>
                <Textarea
                  id="approvalNote"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Add any additional comments..."
                  className="mt-1"
                  rows={3}
                />
              </div>
            )}

            <DialogFooter className="pt-4">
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
                disabled={
                  !decision ||
                  (decision === "rejected" && !reason.trim()) ||
                  isSubmitting
                }
              >
                {isSubmitting
                  ? "Submitting..."
                  : video.status === "ai_reviewing"
                    ? `Override AI & ${decision === "approved" ? "Approve" : "Reject"}`
                    : video.status === "approved"
                      ? `Override Approval & ${decision === "approved" ? "Keep Approved" : "Reject"}`
                      : `${decision === "approved" ? "Approve" : "Reject"} Video`}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};
