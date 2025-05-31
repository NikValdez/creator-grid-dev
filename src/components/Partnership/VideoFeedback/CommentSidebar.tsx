import { Clock, Edit3, Reply, Trash2 } from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Comment } from "@/types/types";
import { ConvexError } from "convex/values";
import { Textarea } from "@/components/ui/textarea";
import { formatDistance } from "date-fns";
import { formatTime } from "@/utils/format";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface CommentSidebarProps {
  comments: Comment[];
  appFounders: Id<"users">[];
  onReply: (commentId: Id<"creatorVideoComments">, content: string) => void;
  onSeekToComment: (time: number) => void;
  onDeleteComment: (commentId: Id<"creatorVideoComments">) => Promise<void>;
  onEditComment: (
    commentId: Id<"creatorVideoComments">,
    content: string,
  ) => Promise<void>;
  currentUser: Doc<"users"> | undefined;
}

export const CommentSidebar = ({
  comments,
  appFounders,
  onReply,
  onSeekToComment,
  onDeleteComment,
  onEditComment,
  currentUser,
}: CommentSidebarProps) => {
  const { toast } = useToast();
  const [replyContent, setReplyContent] = useState<{ [key: string]: string }>(
    {},
  );
  const [showReplyForm, setShowReplyForm] = useState<{
    [key: string]: boolean;
  }>({});
  const [editContent, setEditContent] = useState<{ [key: string]: string }>({});
  const [showEditForm, setShowEditForm] = useState<{
    [key: string]: boolean;
  }>({});

  const handleReply = (commentId: Id<"creatorVideoComments">) => {
    if (replyContent[commentId]?.trim()) {
      onReply(commentId, replyContent[commentId]);
      setReplyContent((prev) => ({ ...prev, [commentId]: "" }));
      setShowReplyForm((prev) => ({ ...prev, [commentId]: false }));
    }
  };

  const handleEdit = (commentId: Id<"creatorVideoComments">) => {
    if (editContent[commentId]?.trim()) {
      onEditComment(commentId, editContent[commentId]);
      setEditContent((prev) => ({ ...prev, [commentId]: "" }));
      setShowEditForm((prev) => ({ ...prev, [commentId]: false }));
    }
  };

  const handleDelete = async (commentId: Id<"creatorVideoComments">) => {
    try {
      await onDeleteComment(commentId);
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
  };

  const startEdit = (
    commentId: Id<"creatorVideoComments">,
    currentMessage: string,
  ) => {
    setEditContent((prev) => ({ ...prev, [commentId]: currentMessage }));
    setShowEditForm((prev) => ({ ...prev, [commentId]: true }));
  };

  // Recursive component to render replies
  const RenderReplies = ({
    replies,
    depth = 0,
  }: {
    replies: Comment[];
    depth?: number;
  }) => (
    <div
      className={`mt-3 ${depth === 0 ? "ml-4 border-l border-border pl-4" : "ml-6"} space-y-2`}
    >
      {replies.map((reply) => (
        <div key={reply._id} className="space-y-2">
          <div className="flex gap-2">
            <div className="h-6 w-6 rounded-full bg-secondary flex items-center justify-center text-xs">
              {(reply.author as Doc<"users">).name?.charAt(0)}
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium">
                    {(reply.author as Doc<"users">).name?.split(" ")[0]}
                  </span>
                  <Badge
                    variant={
                      appFounders.includes((reply.author as Doc<"users">)._id)
                        ? "default"
                        : "secondary"
                    }
                    className="text-xs py-0"
                  >
                    {appFounders.includes((reply.author as Doc<"users">)._id)
                      ? "Founder"
                      : "Creator"}
                  </Badge>
                </div>
                <span className="text-xs text-primary/60 ml-2">
                  {formatDistance(reply._creationTime, new Date(), {
                    addSuffix: true,
                  })}
                </span>
              </div>

              {showEditForm[reply._id] ? (
                <div className="space-y-2">
                  <Textarea
                    value={editContent[reply._id] || ""}
                    onChange={(e) =>
                      setEditContent((prev) => ({
                        ...prev,
                        [reply._id]: e.target.value,
                      }))
                    }
                    className="min-h-[50px] text-xs"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleEdit(reply._id)}
                      className="h-6 text-xs"
                    >
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setShowEditForm((prev) => ({
                          ...prev,
                          [reply._id]: false,
                        }))
                      }
                      className="h-6 text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p
                    className={`text-xs text-primary mb-1 ${reply.message === "This comment has been deleted" ? "italic text-gray-500" : ""}`}
                  >
                    {reply.message}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setShowReplyForm((prev) => ({
                          ...prev,
                          [reply._id]: !prev[reply._id],
                        }))
                      }
                      className="h-5 px-2 text-xs"
                    >
                      <Reply className="h-2 w-2 mr-1" />
                      Reply
                    </Button>
                    {currentUser &&
                      (reply.author as Doc<"users">)._id === currentUser._id &&
                      reply.message !== "This comment has been deleted" && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => startEdit(reply._id, reply.message)}
                            className="h-5 px-2 text-xs"
                          >
                            <Edit3 className="h-2 w-2 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(reply._id)}
                            className="h-5 px-2 text-xs text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-2 w-2 mr-1" />
                            Delete
                          </Button>
                        </>
                      )}
                  </div>
                </>
              )}
            </div>
          </div>

          {showReplyForm[reply._id] && (
            <div className="ml-8 space-y-2">
              <Textarea
                placeholder="Write a reply..."
                value={replyContent[reply._id] || ""}
                onChange={(e) =>
                  setReplyContent((prev) => ({
                    ...prev,
                    [reply._id]: e.target.value,
                  }))
                }
                className="min-h-[50px] text-xs"
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => handleReply(reply._id)}
                  className="h-6 text-xs"
                >
                  Reply
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setShowReplyForm((prev) => ({
                      ...prev,
                      [reply._id]: false,
                    }))
                  }
                  className="h-6 text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Recursively render nested replies */}
          {reply.replies && reply.replies.length > 0 && (
            <RenderReplies replies={reply.replies} depth={depth + 1} />
          )}
        </div>
      ))}
    </div>
  );

  const sortedComments = [...comments].sort(
    (a, b) => b._creationTime - a._creationTime,
  );

  return (
    <div className="flex flex-col h-full">
      <h3 className="font-medium text-primary mb-4 flex-shrink-0">
        Comments ({comments.length})
      </h3>

      <div className="flex-1 overflow-y-auto space-y-4 pr-2 scrollbar-hide [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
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

                  {showEditForm[comment._id] ? (
                    <div className="space-y-2 mb-2">
                      <Textarea
                        value={editContent[comment._id] || ""}
                        onChange={(e) =>
                          setEditContent((prev) => ({
                            ...prev,
                            [comment._id]: e.target.value,
                          }))
                        }
                        className="min-h-[60px]"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleEdit(comment._id)}
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setShowEditForm((prev) => ({
                              ...prev,
                              [comment._id]: false,
                            }))
                          }
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p
                      className={`text-sm text-primary mb-2 ${comment.message === "This comment has been deleted" ? "italic text-gray-500" : ""}`}
                    >
                      {comment.message}
                    </p>
                  )}

                  <div className="flex items-center gap-1">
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
                    {currentUser &&
                      (comment.author as Doc<"users">)._id ===
                        currentUser._id &&
                      comment.message !== "This comment has been deleted" && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              startEdit(comment._id, comment.message)
                            }
                            className="h-6 px-2 text-xs"
                          >
                            <Edit3 className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(comment._id)}
                            className="h-6 px-2 text-xs text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            Delete
                          </Button>
                        </>
                      )}
                  </div>
                </div>
              </div>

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
                    <Button size="sm" onClick={() => handleReply(comment._id)}>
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
                <RenderReplies replies={comment.replies} />
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
