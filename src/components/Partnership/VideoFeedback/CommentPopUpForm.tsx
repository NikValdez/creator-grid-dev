import {
  Clock,
  FileText,
  Image,
  Loader2,
  Paperclip,
  Video,
  X,
} from "lucide-react";
import { formatDuration, formatTime } from "@/utils/format";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "@cvx/_generated/dataModel";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { useConvexMutation } from "@convex-dev/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

export const PopupCommentForm = ({
  position,
  timestamp,
  selectedRange,
  onSubmit,
  onCancel,
}: {
  position: { x: number; y: number };
  timestamp: number;
  selectedRange?: { start: number; end: number };
  onSubmit: (
    content: string,
    attachments?: Array<{
      storageId: Id<"_storage">;
      name: string;
      type: string;
      size: number;
    }>,
  ) => void;
  onCancel: () => void;
}) => {
  const [content, setContent] = useState("");
  const [attachments, setAttachments] = useState<
    Array<{ file: File; storageId?: Id<"_storage">; uploading?: boolean }>
  >([]);
  const [isUploading, setIsUploading] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [formPosition, setFormPosition] = useState(position);
  const { toast } = useToast();

  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      const uploadedFiles = uploaded.map((upload, index) => ({
        storageId: (upload.response as { storageId: Id<"_storage"> }).storageId,
        name: upload.name,
        type: upload.type || "application/octet-stream",
        size: attachments[index]?.file.size || 0,
      }));

      // Update attachments with storage IDs
      setAttachments((prev) =>
        prev.map((att, index) => ({
          ...att,
          storageId: uploadedFiles[index]?.storageId,
          uploading: false,
        })),
      );
      setIsUploading(false);
    },
    onUploadError: () => {
      toast({
        title: "Error uploading files",
        description: "There was an error uploading your files",
        variant: "destructive",
      });
      setIsUploading(false);
      setAttachments((prev) =>
        prev.map((att) => ({ ...att, uploading: false })),
      );
    },
  });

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

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;

    const newFiles = Array.from(files).map((file) => ({
      file,
      uploading: true,
    }));

    setAttachments((prev) => [...prev, ...newFiles]);
    setIsUploading(true);
    startUpload(Array.from(files));
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith("image/")) return <Image className="h-4 w-4" />;
    if (type.startsWith("video/")) return <Video className="h-4 w-4" />;
    return <FileText className="h-4 w-4" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleSubmit = () => {
    if (content.trim() || attachments.length > 0) {
      const finalAttachments = attachments
        .filter((att) => att.storageId)
        .map((att) => ({
          storageId: att.storageId as Id<"_storage">,
          name: att.file.name,
          type: att.file.type,
          size: att.file.size,
        }));

      onSubmit(
        content,
        finalAttachments.length > 0 ? finalAttachments : undefined,
      );
    }
  };

  const canSubmit =
    (content.trim() || attachments.length > 0) &&
    !isUploading &&
    attachments.every((att) => !att.uploading);

  return (
    <div
      ref={formRef}
      className="fixed z-50 bg-white dark:bg-gray-800 border border-border rounded-lg shadow-xl resize overflow-auto min-w-[320px] min-h-[200px] max-w-[500px] max-h-[600px]"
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

        {/* File attachments */}
        {attachments.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-primary/60">
              Attachments
            </div>
            {attachments.map((attachment, index) => (
              <div
                key={index}
                className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-700 rounded border"
              >
                {getFileIcon(attachment.file.type)}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    {attachment.file.name}
                  </div>
                  <div className="text-xs text-primary/60">
                    {formatFileSize(attachment.file.size)}
                  </div>
                </div>
                {attachment.uploading ? (
                  <div className="flex items-center gap-1 text-xs text-primary/60">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Uploading...
                  </div>
                ) : (
                  <button
                    onClick={() => removeAttachment(index)}
                    className="text-gray-400 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            <Paperclip className="h-4 w-4 mr-2" />
            Attach
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.pdf,.doc,.docx,.txt"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files)}
          />
          <Button size="sm" onClick={handleSubmit} disabled={!canSubmit}>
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
