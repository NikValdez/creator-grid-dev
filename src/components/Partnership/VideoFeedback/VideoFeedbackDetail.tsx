import { ChevronDown, Clock, Trash, Upload } from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VideoProject, VideoVersion } from "@/types/types";
import { formatDuration, formatTime } from "@/utils/format";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CommentSidebar } from "./CommentSidebar";
import { ConvexError } from "convex/values";
import StatusBadge from "@/components/Generic/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { VideoPlayer } from "./VideoPlayer";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

// Add PopupCommentForm component before the main component
const PopupCommentForm = ({
  position,
  timestamp,
  selectedRange,
  onSubmit,
  onCancel,
}: {
  position: { x: number; y: number };
  timestamp: number;
  selectedRange?: { start: number; end: number };
  onSubmit: (content: string) => void;
  onCancel: () => void;
}) => {
  const [content, setContent] = useState("");
  const formRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [formPosition, setFormPosition] = useState(position);

  useEffect(() => {
    // Initial positioning based on timestamp, not mouse
    if (formRef.current) {
      const rect = formRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let adjustedX = position.x;
      let adjustedY = position.y;

      // Adjust horizontal position to stay in viewport
      if (position.x + rect.width > viewportWidth) {
        adjustedX = viewportWidth - rect.width - 20;
      }
      if (adjustedX < 20) {
        adjustedX = 20;
      }

      // Adjust vertical position to stay in viewport
      if (position.y < rect.height + 20) {
        adjustedY = position.y + 80; // Position below instead
      }
      if (adjustedY + rect.height > viewportHeight) {
        adjustedY = viewportHeight - rect.height - 20;
      }

      setFormPosition({ x: adjustedX, y: adjustedY });
    }
  }, [position]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest(".drag-handle")) {
      setIsDragging(true);
      const rect = formRef.current?.getBoundingClientRect();
      if (rect) {
        setDragOffset({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setFormPosition({
        x: e.clientX - dragOffset.x,
        y: e.clientY - dragOffset.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      const handleGlobalMouseMove = (e: MouseEvent) => {
        setFormPosition({
          x: e.clientX - dragOffset.x,
          y: e.clientY - dragOffset.y,
        });
      };

      const handleGlobalMouseUp = () => {
        setIsDragging(false);
      };

      document.addEventListener("mousemove", handleGlobalMouseMove);
      document.addEventListener("mouseup", handleGlobalMouseUp);

      return () => {
        document.removeEventListener("mousemove", handleGlobalMouseMove);
        document.removeEventListener("mouseup", handleGlobalMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  const handleSubmit = () => {
    if (content.trim()) {
      onSubmit(content);
    }
  };

  return (
    <div
      ref={formRef}
      className="fixed z-50 bg-white dark:bg-gray-800 border border-border rounded-lg shadow-xl resize overflow-auto min-w-[320px] min-h-[200px] max-w-[500px] max-h-[400px]"
      style={{
        left: formPosition.x,
        top: formPosition.y,
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Draggable header */}
      <div className="drag-handle cursor-move bg-gray-50 dark:bg-gray-700 px-4 py-2 rounded-t-lg border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary/60" />
          <span className="text-sm font-medium">
            {selectedRange
              ? `Comment at ${formatTime(selectedRange.start)} - ${formatTime(selectedRange.end)}`
              : `Comment at ${formatTime(timestamp)}`}
          </span>
          {selectedRange && (
            <Badge variant="outline" className="text-xs">
              Range: {formatDuration(selectedRange.end - selectedRange.start)}
            </Badge>
          )}
        </div>
        <button
          onClick={onCancel}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
        >
          ✕
        </button>
      </div>

      {/* Content area */}
      <div className="p-4 space-y-3">
        <Textarea
          placeholder="Add your feedback for this part of the video..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="min-h-[80px] resize-none"
          autoFocus
        />

        <div className="flex gap-2">
          <Button size="sm" onClick={handleSubmit}>
            Add Comment
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>

      {/* Resize handle */}
      <div className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize bg-gray-300 dark:bg-gray-600 opacity-50 hover:opacity-75">
        <div className="absolute bottom-1 right-1 w-2 h-2 border-r-2 border-b-2 border-gray-500"></div>
      </div>
    </div>
  );
};

export const VideoFeedbackDetail = ({
  project,
  onBack,
  refetch,
  initialVersionId,
  onNavigate,
}: {
  project: VideoProject;
  onBack: () => void;
  refetch: () => void;
  initialVersionId?: string;
  onNavigate?: (projectId?: string, versionId?: string) => void;
}) => {
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [selectedRange, setSelectedRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const { creatorId } = useAccount();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showCommentForm, setShowCommentForm] = useState(false);
  const [commentFormData, setCommentFormData] = useState<{
    time: number;
    position: { x: number; y: number };
    range?: { start: number; end: number };
  } | null>(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadFormData, setUploadFormData] = useState({
    videoFile: null as File | null,
  });
  const [isUploadingVersion, setIsUploadingVersion] = useState(false);
  const videoPlayerSeekRef = useRef<(time: number) => void>();

  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  console.log("project", project);

  // Determine user role based on creatorId
  const isCreator = !!creatorId;
  const isFounder = !isCreator;

  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);

  const { mutateAsync: uploadNewVersionMutation } = useMutation({
    mutationFn: useConvexMutation(api.creator_internal_videos.uploadNewVersion),
  });

  const { mutateAsync: addComment } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.addVersionComment,
    ),
  });

  const { mutateAsync: updateVersionStatus } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.updateVersionStatus,
    ),
  });

  const { mutateAsync: deleteComment } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.deleteVersionComment,
    ),
  });

  const { mutateAsync: editComment } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.editVersionComment,
    ),
  });

  const { mutateAsync: deleteProject } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.deleteCreatorVideoProject,
    ),
  });

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      try {
        const uploadResponse = uploaded[0].response as {
          storageId: Id<"_storage">;
        };

        toast({
          title: "Uploading new version...",
          description:
            "You will be redirected to the projects page after the upload is complete...",
        });

        await uploadNewVersionMutation({
          projectId: project.projectId,
          accountType: isCreator ? "creator" : "founder",
          videoStorageId: uploadResponse.storageId,
        });

        toast({
          title: "New version uploaded",
          description: "Your new video version has been uploaded successfully",
        });

        setShowUploadForm(false);
        setUploadFormData({ videoFile: null });

        refetch();
      } catch (error) {
        console.error("Error uploading new version:", error);
        toast({
          title: "Error uploading version",
          description: "There was an error uploading your new version",
          variant: "destructive",
        });
      } finally {
        setIsUploadingVersion(false);
      }
    },
    onUploadError: () => {
      toast({
        title: "Error uploading video",
        description: "There was an error uploading your video",
        variant: "destructive",
      });
      setIsUploadingVersion(false);
    },
  });

  const { data: appFounders } = useQuery(
    convexQuery(api.creator_internal_videos.getAppFoundersByProjectId, {
      projectId: project.projectId,
    }),
  );

  // Initialize activeVersion - check for initialVersionId first, then default to latest
  const [activeVersion, setActiveVersion] = useState<VideoVersion>(() => {
    if (initialVersionId) {
      const foundVersion = project.versions.find(
        (v) => v.id === initialVersionId,
      );
      if (foundVersion) {
        return foundVersion;
      }
    }
    return project.versions[project.versions.length - 1];
  });

  // Update activeVersion when initialVersionId changes
  useEffect(() => {
    if (initialVersionId) {
      const foundVersion = project.versions.find(
        (v) => v.id === initialVersionId,
      );
      if (foundVersion && foundVersion.id !== activeVersion.id) {
        setActiveVersion(foundVersion);
      }
    }
  }, [initialVersionId, project.versions, activeVersion.id]);

  // Update activeVersion when project changes (after refetch)
  useEffect(() => {
    // Find the corresponding version in the updated project data
    const updatedVersion = project.versions.find(
      (v) => v.id === activeVersion.id,
    );
    if (updatedVersion) {
      setActiveVersion(updatedVersion);
    } else {
      // If the current version no longer exists, default to the latest
      setActiveVersion(project.versions[project.versions.length - 1]);
    }
  }, [project, activeVersion.id]);

  // Reset video duration when version changes
  useEffect(() => {
    setVideoDuration(null);
    setCurrentTime(0);
  }, [activeVersion.id]);

  // Handle version selection and URL update
  const handleVersionSelect = (version: VideoVersion) => {
    setActiveVersion(version);
    // Update URL with new version
    onNavigate?.(project.projectId, version.id);
  };

  const { mutateAsync: submitVersionForReview } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.submitVersionForReview,
    ),
  });

  const { data: commentsResults } = useQuery(
    convexQuery(api.creator_internal_videos.getVersionComments, {
      projectId: project.projectId,
      accountType: isCreator ? "creator" : "founder",
      versionId: activeVersion.id,
    }),
  );

  const handleShowCommentForm = (
    time: number,
    position: { x: number; y: number },
    range?: { start: number; end: number },
  ) => {
    setCommentFormData({ time, position, range });
    setShowCommentForm(true);
  };

  const handleAddComment = async (content: string) => {
    if (!commentFormData) return;

    try {
      await addComment({
        versionId: activeVersion.id,
        accountType: isCreator ? "creator" : "founder",
        message: content,
        timestampRange: {
          start: commentFormData.time ?? commentFormData.range?.start,
          end: commentFormData.range?.end,
        },
      });

      toast({
        title: "Comment added",
        description: "Your comment has been added",
      });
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
    }
    setShowCommentForm(false);
    setSelectedRange(null);
    setCommentFormData(null);
  };

  const handleCancelComment = () => {
    setShowCommentForm(false);
    setSelectedRange(null);
    setCommentFormData(null);
  };

  const handleReply = async (
    commentId: Id<"creatorVideoComments">,
    content: string,
  ) => {
    try {
      await addComment({
        versionId: activeVersion.id,
        accountType: isCreator ? "creator" : "founder",
        message: content,
        replyTo: commentId,
        timestampRange: {
          start: 0,
          end: 0,
        },
      });
      toast({
        title: "Reply added",
        description: "Your reply has been added",
      });
    } catch (error) {
      console.error("Error adding reply:", error);
      toast({
        title: "Error adding reply",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error adding your reply",
        variant: "destructive",
      });
    }
  };

  const handleSeekToComment = (time: number) => {
    setCurrentTime(time);
    // Use the exposed seekTo function from VideoPlayer
    if (videoPlayerSeekRef.current) {
      videoPlayerSeekRef.current(time);
    }
  };

  const handleStatusChange = async (status: VideoVersion["status"]) => {
    if (!activeVersion) return;
    try {
      await updateVersionStatus({
        projectId: project.projectId,
        versionId: activeVersion.id,
        status: status,
        accountType: isCreator ? "creator" : "founder",
      });
      refetch();
      toast({
        title: "Version status updated",
        description: "Your version status has been updated",
      });
    } catch (error) {
      console.error("Error updating version status:", error);
      toast({
        title: "Error updating version status",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error updating your version status",
        variant: "destructive",
      });
    }
  };

  const handleSubmitForReview = async () => {
    if (!activeVersion) return;

    try {
      await submitVersionForReview({
        projectId: project.projectId,
        versionId: activeVersion.id,
        accountType: isCreator ? "creator" : "founder",
      });
      refetch();
      toast({
        title: "Version submitted for review",
        description: "Your version has been submitted for review",
      });
    } catch (error) {
      console.error("Error submitting version for review:", error);
      toast({
        title: "Error submitting version for review",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error submitting your version for review",
        variant: "destructive",
      });
    }
  };

  const handleVideoDurationLoaded = (duration: number) => {
    setVideoDuration(duration);
  };

  const handleDeleteComment = async (commentId: Id<"creatorVideoComments">) => {
    if (window.confirm("Are you sure you want to delete this comment?")) {
      try {
        await deleteComment({
          commentId,
          accountType: isCreator ? "creator" : "founder",
        });
        toast({
          title: "Comment deleted",
          description: "Your comment has been deleted",
        });
      } catch (error) {
        console.error("Error deleting comment:", error);
        toast({
          title: "Error deleting comment",
          description:
            error instanceof ConvexError
              ? error.data
              : "There was an error deleting your comment",
          variant: "destructive",
        });
      }
    }
  };

  const handleEditComment = async (
    commentId: Id<"creatorVideoComments">,
    content: string,
  ) => {
    try {
      await editComment({
        commentId,
        message: content,
        accountType: isCreator ? "creator" : "founder",
      });
      toast({
        title: "Comment updated",
        description: "Your comment has been updated",
      });
    } catch (error) {
      console.error("Error editing comment:", error);
      toast({
        title: "Error editing comment",
        description:
          error instanceof ConvexError
            ? error.data
            : "There was an error editing your comment",
        variant: "destructive",
      });
    }
  };

  const handleDeleteProject = async () => {
    if (
      window.confirm(
        `Are you sure you want to delete the project "${project.title}"? This action cannot be undone and will delete all versions and comments.`,
      )
    ) {
      try {
        await deleteProject({
          projectId: project.projectId,
          accountType: isCreator ? "creator" : "founder",
        });

        toast({
          title: "Project deleted",
          description: "The project has been deleted successfully",
        });

        // Navigate back to projects list
        onBack();
      } catch (error) {
        console.error("Error deleting project:", error);
        toast({
          title: "Error deleting project",
          description:
            error instanceof ConvexError
              ? error.data
              : "There was an error deleting the project",
          variant: "destructive",
        });
      }
    }
  };

  return (
    <div className="space-y-6 mb-48">
      {/* Popup Comment Form */}
      {showCommentForm && commentFormData && (
        <PopupCommentForm
          position={commentFormData.position}
          timestamp={commentFormData.time}
          selectedRange={commentFormData.range}
          onSubmit={handleAddComment}
          onCancel={handleCancelComment}
        />
      )}

      {/* Header with back button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ChevronDown className="h-4 w-4 mr-2 rotate-90" />
            Back to Projects
          </Button>
          <h2 className="text-2xl font-semibold text-primary">
            {project.title}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {isCreator && (
            <Button onClick={() => setShowUploadForm(true)}>
              <Upload className="h-4 w-4 mr-2" />
              Upload New Version
            </Button>
          )}
          {isFounder && (
            <Button variant="destructive" onClick={handleDeleteProject}>
              <Trash className="h-4 w-4 mr-2" />
              Delete Project
            </Button>
          )}
        </div>
      </div>

      {/* Upload Form Modal */}
      {showUploadForm && isCreator && (
        <Card className="p-4">
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-primary">
              Upload New Version
            </h3>

            <div>
              <label className="text-sm font-medium text-primary">
                Video File
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setUploadFormData((prev) => ({ ...prev, videoFile: file }));
                }}
                className="w-full mt-1 px-3 py-2 border border-border rounded-lg"
              />
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() => {
                  if (uploadFormData.videoFile) {
                    setIsUploadingVersion(true);
                    startUpload([uploadFormData.videoFile]);
                  }
                }}
                disabled={!uploadFormData.videoFile || isUploadingVersion}
              >
                {isUploadingVersion ? "Uploading..." : "Upload Version"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowUploadForm(false);
                  setUploadFormData({ videoFile: null });
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Project controls */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Version selector */}
            <div className="flex gap-2">
              {project.versions.map((version, index) => (
                <Button
                  key={version.id}
                  size="sm"
                  variant={
                    version.id === activeVersion.id ? "default" : "outline"
                  }
                  onClick={() => {
                    handleVersionSelect(version);
                  }}
                >
                  v{index + 1}
                </Button>
              ))}
            </div>
          </div>

          {/* Status Management */}
          {activeVersion && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-primary/60">Status:</span>

              {isFounder ? (
                // Founder sees full status dropdown
                <Select
                  value={activeVersion.status}
                  onValueChange={(value) =>
                    handleStatusChange(value as VideoVersion["status"])
                  }
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="review">In Review</SelectItem>
                    <SelectItem value="needs_revision">
                      Needs Revision
                    </SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                // Creator sees status badge and submit button
                <div className="flex items-center gap-3">
                  <StatusBadge status={activeVersion.status} />
                  {(activeVersion.status === "draft" ||
                    activeVersion.status === "needs_revision") && (
                    <Button size="sm" onClick={handleSubmitForReview}>
                      Submit for Review
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Main video interface - 2-column layout with equal heights */}
      {activeVersion && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[500px] pb-48">
          {/* Video Section - Fixed height container */}
          <div className="flex flex-col space-y-4 h-full">
            <VideoPlayer
              version={activeVersion}
              videoDuration={videoDuration}
              comments={commentsResults?.comments ?? []}
              onTimeUpdate={setCurrentTime}
              currentTime={currentTime}
              selectedRange={selectedRange}
              onRangeSelect={setSelectedRange}
              onShowCommentForm={handleShowCommentForm}
              onDurationLoaded={handleVideoDurationLoaded}
              onExposeSeekFunction={(seekFn) => {
                videoPlayerSeekRef.current = seekFn;
              }}
            />
          </div>

          {/* Comments Section - Fixed height with scrollable content */}
          <div className="h-full overflow-hidden">
            <CommentSidebar
              comments={commentsResults?.comments ?? []}
              appFounders={appFounders ?? []}
              onReply={handleReply}
              onSeekToComment={handleSeekToComment}
              onDeleteComment={handleDeleteComment}
              onEditComment={handleEditComment}
              currentUser={user as Doc<"users"> | undefined}
            />
          </div>
        </div>
      )}
    </div>
  );
};
