import { ExternalLink, MessageCircle, Send } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Id } from "@cvx/_generated/dataModel";
import StatusBadge from "@/components/Generic/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { VIDEO_EVENTS } from "@/constants/analyticsEvents";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMixpanel } from "@/hooks/useMixpanel";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface VideoProject {
  creatorName: string;
  projectTitle: string;
  status: "draft" | "review" | "approved" | "needs_revision";
  contractStatus: string;
  projectId: Id<"creatorVideoProjects">;
  creatorId: Id<"creators">;
  contractId: Id<"creatorContracts">;
  createdAt?: number;
  linkedVideoTitle?: string;
}

interface VideoProjectSidebarProps {
  project: VideoProject | null;
  isOpen: boolean;
  onClose: () => void;
  onRefetch: () => void;
}

export function VideoProjectSidebar({
  project,
  isOpen,
  onClose,
  onRefetch,
}: VideoProjectSidebarProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { track } = useMixpanel();
  const [commentText, setCommentText] = useState("");
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [showCommentForm, setShowCommentForm] = useState(false);

  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));

  // Fetch project details including versions
  const {
    data: projectDetails,
    isLoading: projectLoading,
    refetch: refetchProjectDetails,
  } = useQuery({
    ...convexQuery(
      api.creator_internal_videos.getPaginatedCreatorVideoProjects,
      {
        contractId: project?.contractId as Id<"creatorContracts">,
        accountType: "founder",
      },
    ),
    enabled: !!project?.contractId,
  });

  // Find the current project in the detailed data
  const currentProjectDetails = projectDetails?.find(
    (p) => p.projectId === project?.projectId,
  );

  // Get the latest version (last in array)
  const latestVersion =
    currentProjectDetails?.versions[currentProjectDetails.versions.length - 1];

  const { mutateAsync: updateVersionStatus } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.updateVersionStatus,
    ),
  });

  const { mutateAsync: addComment } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.addVersionComment,
    ),
  });

  const handleStatusChange = async (
    newStatus: "draft" | "review" | "approved" | "needs_revision",
  ) => {
    if (!project || !latestVersion) return;

    try {
      await updateVersionStatus({
        projectId: project.projectId,
        versionId: latestVersion.id,
        status: newStatus,
        accountType: "founder",
      });

      // Track video approval by brand/founder
      if (newStatus === "approved") {
        track(VIDEO_EVENTS.VIDEO_APPROVED, {
          user_id: user?._id,
          project_id: project.projectId,
          version_id: latestVersion.id,
          contract_id: project.contractId,
          creator_id: project.creatorId,
          project_title: project.projectTitle,
          approval_type: "brand",
          previous_status: project.status,
          timestamp: new Date().toISOString(),
        });
      }

      toast({
        title: "Status updated",
        description: `Video status has been changed to ${newStatus}`,
      });

      // Force refetch of both dashboard data and project details
      onRefetch();
      refetchProjectDetails();
    } catch (error) {
      console.error("Error updating status:", error);
      toast({
        title: "Error updating status",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error updating the video status",
        variant: "destructive",
      });
    }
  };

  const handleAddComment = async () => {
    if (!project || !latestVersion || !commentText.trim()) return;

    setIsAddingComment(true);
    try {
      await addComment({
        versionId: latestVersion.id,
        accountType: "founder",
        message: commentText.trim(),
        timestampRange: {
          start: 0, // General comment, not timestamp-specific
          end: undefined,
        },
      });

      toast({
        title: "Comment added",
        description: "Your comment has been added successfully",
      });

      setCommentText("");
      setShowCommentForm(false);
    } catch (error) {
      console.error("Error adding comment:", error);
      toast({
        title: "Error adding comment",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error adding your comment",
        variant: "destructive",
      });
    } finally {
      setIsAddingComment(false);
    }
  };

  const handleViewFullDetails = () => {
    if (!project) return;

    navigate({
      to: `/partnerships/${project.contractId}`,
      search: {
        tab: "videos",
        projectId: project.projectId,
      },
    });
    onClose();
  };

  if (!project) return null;

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent className="w-[500px] sm:w-[600px] p-0">
        <SheetHeader className="p-6 border-b border-border">
          <SheetTitle className="text-xl font-semibold text-primary">
            {project.projectTitle}
          </SheetTitle>
          <div className="flex items-center gap-4 mt-2 text-sm text-primary/60">
            <span>Creator: {project.creatorName}</span>
            <StatusBadge status={latestVersion?.status || project.status} />
          </div>
        </SheetHeader>

        <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(100vh-120px)]">
          {projectLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : (
            <>
              {/* Video Preview */}
              {latestVersion?.videoUrl && (
                <div className="space-y-3">
                  <h3 className="font-medium text-primary">Latest Version</h3>
                  <div className="aspect-video bg-black rounded-lg overflow-hidden">
                    <video
                      src={latestVersion.videoUrl}
                      controls
                      className="w-full h-full object-contain"
                      preload="metadata"
                    />
                  </div>
                </div>
              )}

              {/* Project Information */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Current Status
                    </label>
                    <div className="mt-1">
                      <StatusBadge
                        status={latestVersion?.status || project.status}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Contract Status
                    </label>
                    <div className="mt-1">
                      <StatusBadge status={project.contractStatus} />
                    </div>
                  </div>
                </div>

                {project.createdAt && (
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Created
                    </label>
                    <p className="mt-1 text-sm text-primary">
                      {format(
                        new Date(project.createdAt),
                        "MMM dd, yyyy 'at' HH:mm",
                      )}
                    </p>
                  </div>
                )}

                {project.linkedVideoTitle && (
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Linked Published Video
                    </label>
                    <p className="mt-1 text-sm text-primary">
                      {project.linkedVideoTitle}
                    </p>
                  </div>
                )}

                {/* Version Information */}
                {currentProjectDetails && (
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Versions
                    </label>
                    <p className="mt-1 text-sm text-primary">
                      {currentProjectDetails.versions.length} version
                      {currentProjectDetails.versions.length !== 1
                        ? "s"
                        : ""}{" "}
                      uploaded
                    </p>
                  </div>
                )}
              </div>

              {/* Status Management */}
              <div className="space-y-4 pt-4 border-t border-border">
                <h3 className="font-medium text-primary">Quick Actions</h3>

                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-primary/60">
                      Change Status
                    </label>
                    <Select
                      value={latestVersion?.status || project.status}
                      onValueChange={(value) =>
                        handleStatusChange(
                          value as
                            | "draft"
                            | "review"
                            | "approved"
                            | "needs_revision",
                        )
                      }
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="review">In Review</SelectItem>
                        <SelectItem value="needs_revision">
                          Needs Revision
                        </SelectItem>
                        {/* Only allow approved if no other version is already approved */}
                        {!currentProjectDetails?.versions.some(
                          (v) =>
                            v.status === "approved" &&
                            v.id !== latestVersion?.id,
                        ) && <SelectItem value="approved">Approved</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    onClick={handleViewFullDetails}
                    className="w-full"
                    variant="outline"
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    View Full Details & Comments
                  </Button>
                </div>
              </div>

              {/* Quick Status Buttons */}
              <div className="flex gap-2 pt-4 border-t border-border">
                {(latestVersion?.status || project.status) !== "approved" && (
                  <Button
                    onClick={() => handleStatusChange("approved")}
                    className="flex-1"
                    disabled={currentProjectDetails?.versions.some(
                      (v) =>
                        v.status === "approved" && v.id !== latestVersion?.id,
                    )}
                  >
                    Approve
                  </Button>
                )}
                {(latestVersion?.status || project.status) !==
                  "needs_revision" && (
                  <Button
                    onClick={() => handleStatusChange("needs_revision")}
                    variant="outline"
                    className="flex-1"
                  >
                    Request Revision
                  </Button>
                )}
              </div>

              {/* Comment Section */}
              <div className="space-y-4 pt-4 border-t border-border">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium text-primary">Add Feedback</h3>
                  {!showCommentForm && (
                    <Button
                      onClick={() => setShowCommentForm(true)}
                      variant="outline"
                      size="sm"
                    >
                      <MessageCircle className="h-4 w-4 mr-2" />
                      Add Comment
                    </Button>
                  )}
                </div>

                {showCommentForm && (
                  <div className="space-y-3">
                    <Textarea
                      placeholder="Add your feedback about this video..."
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      className="resize-none min-h-[80px]"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={handleAddComment}
                        disabled={!commentText.trim() || isAddingComment}
                        size="sm"
                      >
                        {isAddingComment ? (
                          <>
                            <div className="h-4 w-4 mr-2 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                            Adding...
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4 mr-2" />
                            Add Comment
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={() => {
                          setShowCommentForm(false);
                          setCommentText("");
                        }}
                        variant="outline"
                        size="sm"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
