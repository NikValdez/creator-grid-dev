import { Doc } from "@cvx/_generated/dataModel";
import { MessageSquarePlus, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Comment } from "@/types/types";
import { VideoVersion } from "@/types/types";
import { formatTime } from "@/utils/format";

interface VideoPlayerProps {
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
}

export const VideoPlayer = ({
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
}: VideoPlayerProps) => {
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
