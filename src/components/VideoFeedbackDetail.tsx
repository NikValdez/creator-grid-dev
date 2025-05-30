import {
  ChevronDown,
  Clock,
  MessageSquarePlus,
  Pause,
  Play,
  Reply,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import StatusBadge from "./StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { formatDistance } from "date-fns";
import { formatTime } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

interface UploadResponse {
  storageId: Id<"_storage">;
}

interface Comment {
  _id: Id<"creatorVideoComments">;
  author: Doc<"users"> | Id<"users">;
  message: string;
  timestampRange: {
    start: number;
    end?: number;
  };
  replyTo?: Id<"creatorVideoComments">;
  replies?: Comment[];
  _creationTime: number;
}

interface VideoVersion {
  id: Id<"creatorVideoVersion">;
  status: "draft" | "review" | "approved" | "needs_revision";
  videoUrl: string | Id<"_storage">;
  duration?: number;
}

interface VideoProject {
  projectId: Id<"creatorVideoProjects">;
  status: "draft" | "review" | "approved" | "needs_revision";
  title: string;
  versions: VideoVersion[];
  createdAt: number;
}

interface VideoFeedbackDetailProps {
  project: VideoProject;
  onBack: () => void;
}

const VideoPlayer = ({
  version,
  videoDuration,
  comments,
  onTimeUpdate,
  currentTime,
  selectedRange,
  onRangeSelect,
  onShowCommentForm,
  onDurationLoaded,
  onExposeSeekFunction,
}: {
  version: VideoVersion;
  videoDuration: number | null;
  comments: Comment[];
  onTimeUpdate: (time: number) => void;
  currentTime: number;
  selectedRange: { start: number; end: number } | null;
  onRangeSelect: (range: { start: number; end: number } | null) => void;
  onShowCommentForm: (
    time: number,
    position: { x: number; y: number },
    range?: { start: number; end: number },
  ) => void;
  onDurationLoaded?: (duration: number) => void;
  onExposeSeekFunction: (seekFn: (time: number) => void) => void;
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [commentMode, setCommentMode] = useState(false);
  const [isVideoLoading, setIsVideoLoading] = useState(true);

  // Helper function to calculate popup position based on timestamp
  const calculatePopupPosition = (
    time: number,
    range?: { start: number; end: number },
  ) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect || !videoDuration) {
      return { x: 100, y: 100 }; // Fallback position
    }

    // Use the end of range if available, otherwise use the single timestamp
    const targetTime = range ? range.end : time;
    const timelineProgress = targetTime / videoDuration;

    // Calculate x position on timeline
    const timelineX = rect.left + timelineProgress * rect.width;

    // Position popup above and slightly to the left of the timeline position
    return {
      x: Math.max(20, timelineX - 160), // 160px is roughly half the popup width
      y: rect.top - 220, // Position well above the timeline
    };
  };

  const seekTo = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  // Expose seekTo function to parent component
  useEffect(() => {
    // Expose the seekTo function to the parent component
    onExposeSeekFunction(seekTo);
  }, [onExposeSeekFunction]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      onTimeUpdate(video.currentTime);
    };

    const handleLoadStart = () => {
      setIsVideoLoading(true);
    };

    const handleLoadedMetadata = () => {
      setIsVideoLoading(false);
      onTimeUpdate(0);
      // Emit the actual video duration
      if (onDurationLoaded && video.duration) {
        onDurationLoaded(video.duration);
      }
    };

    const handleGlobalMouseUp = (_e: MouseEvent) => {
      if (isDragging && commentMode && dragStart !== null) {
        // If we're dragging in comment mode and mouse is released anywhere,
        // create comment with current range
        let finalTime = dragStart;
        const finalRange = selectedRange;

        // If we have a meaningful range, use it
        if (
          selectedRange &&
          Math.abs(selectedRange.end - selectedRange.start) > 0.5
        ) {
          finalTime = (selectedRange.start + selectedRange.end) / 2;
        }

        // Calculate popup position based on timestamp, not mouse position
        const popupPosition = calculatePopupPosition(
          finalTime,
          finalRange || undefined,
        );

        if (finalRange) {
          onShowCommentForm(finalTime, popupPosition, finalRange);
        } else {
          onShowCommentForm(finalTime, popupPosition);
        }

        setIsDragging(false);
        setDragStart(null);
      }
    };

    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("loadstart", handleLoadStart);
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    document.addEventListener("mouseup", handleGlobalMouseUp);

    return () => {
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("loadstart", handleLoadStart);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      document.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [
    onTimeUpdate,
    onDurationLoaded,
    isDragging,
    commentMode,
    dragStart,
    selectedRange,
    onShowCommentForm,
  ]);

  // Reset loading state when version changes
  useEffect(() => {
    setIsVideoLoading(true);
  }, [version.id]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
    } else {
      video.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleTimelineMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return;

    const clickX = e.clientX - rect.left;
    const timelineWidth = rect.width;
    const duration = videoDuration || 0;
    const clickTime = Math.max(
      0,
      Math.min(duration, (clickX / timelineWidth) * duration),
    );

    setDragStart(clickTime);
    onRangeSelect(null); // Clear any existing selection
  };

  const handleTimelineMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || dragStart === null) return;

    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return;

    const currentX = e.clientX - rect.left;
    const timelineWidth = rect.width;
    const duration = videoDuration || 0;
    const currentTime = Math.max(
      0,
      Math.min(duration, (currentX / timelineWidth) * duration),
    );

    if (commentMode) {
      const start = Math.min(dragStart, currentTime);
      const end = Math.max(dragStart, currentTime);

      // Only update range if there's a meaningful difference (more than 0.1 seconds)
      if (Math.abs(end - start) > 0.1) {
        onRangeSelect({
          start,
          end,
        });
      } else {
        // Clear range for very small selections
        onRangeSelect(null);
      }
    }
  };

  const handleTimelineMouseUp = (e: React.MouseEvent) => {
    if (!isDragging) return;

    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return;

    const clickX = e.clientX - rect.left;
    const timelineWidth = rect.width;
    const duration = videoDuration || 0;
    const clickTime = Math.max(
      0,
      Math.min(duration, (clickX / timelineWidth) * duration),
    );

    if (commentMode) {
      // Comment mode: Show comment form
      if (
        dragStart !== null &&
        selectedRange &&
        Math.abs(selectedRange.end - selectedRange.start) > 0.5
      ) {
        // If we have a meaningful range (more than 0.5 seconds), show comment form with range
        const rangeCenter = (selectedRange.start + selectedRange.end) / 2;
        const popupPosition = calculatePopupPosition(
          rangeCenter,
          selectedRange,
        );

        onShowCommentForm(rangeCenter, popupPosition, selectedRange);
      } else {
        // Single click - show comment form for specific time
        if (videoRef.current) {
          videoRef.current.currentTime = clickTime;
        }
        const popupPosition = calculatePopupPosition(clickTime);
        onShowCommentForm(clickTime, popupPosition);
      }
    } else {
      // Normal mode: Just seek to the clicked position
      if (videoRef.current) {
        videoRef.current.currentTime = clickTime;
      }
      // Clear any range selection when not in comment mode
      onRangeSelect(null);
    }

    setIsDragging(false);
    setDragStart(null);
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
    }
  };

  const progressPercentage = videoDuration
    ? (currentTime / videoDuration) * 100
    : 0;

  return (
    <div className="bg-black rounded-lg overflow-hidden h-full flex flex-col">
      <div className="relative flex-1 flex items-center justify-center min-h-0">
        <video
          ref={videoRef}
          src={version.videoUrl}
          className="max-h-[500px] max-w-full aspect-[9/16] object-cover"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />

        {/* Loading overlay */}
        {(isVideoLoading || videoDuration === null) && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="flex flex-col items-center gap-3">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
              <span className="text-white text-sm font-medium">
                Loading video...
              </span>
            </div>
          </div>
        )}

        {/* Play overlay for when video is paused */}
        {!isPlaying && !isVideoLoading && videoDuration !== null && (
          <div
            className="absolute inset-0 flex items-center justify-center bg-black/20 cursor-pointer"
            onClick={togglePlay}
          >
            <div className="bg-white/90 rounded-full p-4">
              <Play className="h-8 w-8 text-black" />
            </div>
          </div>
        )}
      </div>

      {/* Custom Controls - Fixed at bottom */}
      <div className="bg-gray-900 p-4 space-y-3 flex-shrink-0">
        {/* Timeline */}
        <div className="space-y-2">
          <div
            ref={timelineRef}
            className={`relative h-6 bg-gray-700 rounded ${commentMode ? "cursor-crosshair" : "cursor-pointer"}`}
            onMouseDown={handleTimelineMouseDown}
            onMouseMove={handleTimelineMouseMove}
            onMouseUp={handleTimelineMouseUp}
            onMouseLeave={() => {
              // Only cancel dragging if not in comment mode
              // In comment mode, let the global mouseup handler deal with it
              if (!commentMode) {
                setIsDragging(false);
                setDragStart(null);
              }
            }}
          >
            {/* Progress bar */}
            <div
              className="absolute top-0 left-0 h-full bg-blue-500 rounded"
              style={{ width: `${progressPercentage}%` }}
            />

            {/* Selected range */}
            {selectedRange && videoDuration && (
              <div
                className="absolute top-0 h-full bg-yellow-400/50 rounded border-2 border-yellow-400"
                style={{
                  left: `${(selectedRange.start / videoDuration) * 100}%`,
                  width: `${((selectedRange.end - selectedRange.start) / videoDuration) * 100}%`,
                }}
              />
            )}

            {/* Range selection preview during drag */}
            {isDragging && dragStart !== null && videoDuration && (
              <div
                className="absolute top-0 h-full bg-blue-400/30 rounded border-2 border-dashed border-blue-400"
                style={{
                  left: `${(Math.min(dragStart, currentTime) / videoDuration) * 100}%`,
                  width: `${(Math.abs(currentTime - dragStart) / videoDuration) * 100}%`,
                }}
              />
            )}

            {/* Comment markers */}
            {videoDuration &&
              comments.map((comment) => (
                <div
                  key={comment._id}
                  className="absolute top-0 w-1 h-full bg-red-500 cursor-pointer hover:bg-red-400 transition-colors"
                  style={{
                    left: `${(comment.timestampRange.start / (videoDuration || 0)) * 100}%`,
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    seekTo(comment.timestampRange.start);
                  }}
                  title={`${(comment.author as Doc<"users">).name?.split(" ")[0]}: ${comment.message.substring(0, 50)}${comment.message.length > 50 ? "..." : ""}`}
                />
              ))}

            {/* Current time indicator */}
            <div
              className="absolute top-0 w-1 h-full bg-white shadow-lg"
              style={{ left: `${progressPercentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>{formatTime(currentTime)}</span>
            {selectedRange && (
              <span className="text-yellow-400">
                Selected: {formatTime(selectedRange.start)} -{" "}
                {formatTime(selectedRange.end)}
              </span>
            )}
            <span>{videoDuration ? formatTime(videoDuration) : "--:--"}</span>
          </div>
        </div>

        {/* Control buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={togglePlay}
              className="text-white hover:bg-white/10"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCommentMode(!commentMode)}
              className={`text-white hover:bg-white/10 ${commentMode ? "bg-blue-500/20 text-blue-400" : ""}`}
              title={commentMode ? "Exit comment mode" : "Enter comment mode"}
            >
              <MessageSquarePlus className="h-4 w-4" />
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={toggleMute}
              className="text-white hover:bg-white/10"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </Button>

            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={volume}
              onChange={handleVolumeChange}
              className="w-16 h-1 bg-gray-700 rounded slider"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const CommentSidebar = ({
  comments,
  appFounders,
  onReply,
  onSeekToComment,
}: {
  comments: Comment[];
  appFounders: Id<"users">[];
  onReply: (commentId: Id<"creatorVideoComments">, content: string) => void;
  onSeekToComment: (time: number) => void;
}) => {
  const [replyContent, setReplyContent] = useState<{ [key: string]: string }>(
    {},
  );
  const [showReplyForm, setShowReplyForm] = useState<{
    [key: string]: boolean;
  }>({});

  const handleReply = (commentId: Id<"creatorVideoComments">) => {
    if (replyContent[commentId]?.trim()) {
      onReply(commentId, replyContent[commentId]);
      setReplyContent((prev) => ({ ...prev, [commentId]: "" }));
      setShowReplyForm((prev) => ({ ...prev, [commentId]: false }));
    }
  };

  const sortedComments = [...comments].sort(
    (a, b) => b._creationTime - a._creationTime,
  );

  return (
    <div className="flex flex-col h-full">
      <h3 className="font-medium text-primary mb-4 flex-shrink-0">
        Comments ({comments.length})
      </h3>

      <div className="flex-1 overflow-y-auto space-y-4 pr-2">
        {sortedComments.length === 0 ? (
          <Card className="p-6 text-center">
            <div className="text-primary/60">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-secondary flex items-center justify-center">
                <Reply className="h-6 w-6" />
              </div>
              <p className="text-sm">
                Comments will appear here once they are created
              </p>
              <p className="text-xs mt-1">
                Click on the timeline to add your first comment
              </p>
            </div>
          </Card>
        ) : (
          sortedComments.map((comment) => (
            <Card key={comment._id} className="p-4">
              <div className="flex gap-3">
                <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-sm font-medium">
                  {(comment.author as Doc<"users">).name?.charAt(0)}
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {(comment.author as Doc<"users">).name?.split(" ")[0]}
                      </span>
                      <Badge
                        variant={
                          appFounders.includes(
                            (comment.author as Doc<"users">)._id,
                          )
                            ? "default"
                            : "secondary"
                        }
                      >
                        {appFounders.includes(
                          (comment.author as Doc<"users">)._id,
                        )
                          ? "Founder"
                          : "Creator"}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          onSeekToComment(comment.timestampRange.start)
                        }
                        className="h-6 px-2 text-xs"
                      >
                        <Clock className="h-3 w-3 mr-1" />
                        {formatTime(comment.timestampRange.start)}
                        {comment.timestampRange.end &&
                          ` - ${formatTime(comment.timestampRange.end)}`}
                      </Button>
                    </div>
                    <span className="text-xs text-primary/60 ml-2">
                      {formatDistance(comment._creationTime, new Date(), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>

                  <p className="text-sm text-primary mb-2">{comment.message}</p>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setShowReplyForm((prev) => ({
                        ...prev,
                        [comment._id]: !prev[comment._id],
                      }))
                    }
                    className="h-6 px-2 text-xs"
                  >
                    <Reply className="h-3 w-3 mr-1" />
                    Reply
                  </Button>

                  {showReplyForm[comment._id] && (
                    <div className="mt-2 space-y-2">
                      <Textarea
                        placeholder="Write a reply..."
                        value={replyContent[comment._id] || ""}
                        onChange={(e) =>
                          setReplyContent((prev) => ({
                            ...prev,
                            [comment._id]: e.target.value,
                          }))
                        }
                        className="min-h-[60px]"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleReply(comment._id)}
                        >
                          Reply
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setShowReplyForm((prev) => ({
                              ...prev,
                              [comment._id]: false,
                            }))
                          }
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {comment.replies && comment.replies.length > 0 && (
                    <div className="mt-3 ml-4 border-l border-border pl-4 space-y-2">
                      {comment.replies.map((reply) => (
                        <div key={reply._id} className="flex gap-2">
                          <div className="h-6 w-6 rounded-full bg-secondary flex items-center justify-center text-xs">
                            {(reply.author as Doc<"users">).name?.charAt(0)}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium">
                                  {
                                    (reply.author as Doc<"users">).name?.split(
                                      " ",
                                    )[0]
                                  }
                                </span>
                                <Badge
                                  variant={
                                    appFounders.includes(
                                      (reply.author as Doc<"users">)._id,
                                    )
                                      ? "default"
                                      : "secondary"
                                  }
                                  className="text-xs py-0"
                                >
                                  {appFounders.includes(
                                    (reply.author as Doc<"users">)._id,
                                  )
                                    ? "Founder"
                                    : "Creator"}
                                </Badge>
                              </div>
                              <span className="text-xs text-primary/60 ml-2">
                                {formatDistance(
                                  reply._creationTime,
                                  new Date(),
                                  {
                                    addSuffix: true,
                                  },
                                )}
                              </span>
                            </div>
                            <p className="text-xs text-primary">
                              {reply.message}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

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

// Helper function to format duration (different from timestamp formatting)
const formatDuration = (seconds: number): string => {
  const totalSeconds = Math.round(seconds); // Round to nearest second for duration
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

export const VideoFeedbackDetail = ({
  project,
  onBack,
}: VideoFeedbackDetailProps) => {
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

  // Determine user role based on creatorId
  const isCreator = !!creatorId;
  const isFounder = !isCreator;

  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);

  const { mutateAsync: uploadNewVersionMutation } = useMutation({
    mutationFn: useConvexMutation(api.creator_internal_videos.uploadNewVersion),
  });

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      try {
        const uploadResponse = uploaded[0].response as UploadResponse;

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

        // Refresh the page to show the new version
        onBack();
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

  const [activeVersion, setActiveVersion] = useState<VideoVersion>(
    project.versions[project.versions.length - 1],
  );

  // Reset video duration when version changes
  useEffect(() => {
    setVideoDuration(null);
    setCurrentTime(0);
  }, [activeVersion.id]);

  const { mutateAsync: submitVersionForReview } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.submitVersionForReview,
    ),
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
        {isCreator && (
          <Button onClick={() => setShowUploadForm(true)}>
            <Upload className="h-4 w-4 mr-2" />
            Upload New Version
          </Button>
        )}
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
                    setActiveVersion(version);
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
            />
          </div>
        </div>
      )}
    </div>
  );
};
