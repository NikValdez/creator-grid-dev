import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChevronLeft, Copy, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useAction, useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import DOMPurify from "dompurify";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { api } from "@cvx/_generated/api";
import { useToast } from "@/components/ui/use-toast";

interface Hook {
  _id: Id<"creatorHooks">;
  creatorId: Id<"creators">;
  campaignId?: Id<"campaigns">;
  scriptContent: string;
}

interface FloatingButtonPosition {
  x: number;
  y: number;
  visible: boolean;
}

interface CreatorScriptGenerationProps {
  hook: Hook;
  onBack: () => void;
}

export default function CreatorScriptGeneration({
  hook,
  onBack,
}: CreatorScriptGenerationProps) {
  const [scriptContent, setScriptContent] = useState("");
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [selectedRange, setSelectedRange] = useState<Range | null>(null);
  const [generationGuidance, setGenerationGuidance] = useState("");
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [lastSavedContent, setLastSavedContent] = useState("");
  const [buttonPosition, setButtonPosition] = useState<FloatingButtonPosition>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Ref for the floating popup
  const popupRef = useRef<HTMLDivElement>(null);

  const generateCompleteScript = useAction(api.hooks.generateCompleteScript);
  const rewriteText = useAction(api.hooks.rewriteScriptText);
  const saveScript = useMutation(api.hooks.updateHookWithScript);
  const deleteHookMutation = useMutation(api.hooks.deleteHook);
  const { toast } = useToast();

  // Debug: Track scriptContent state changes
  useEffect(() => {
    console.log("🔄 Script content state changed:", {
      length: scriptContent.length,
      preview: scriptContent.substring(0, 100) + "...",
      timestamp: new Date().toISOString(),
    });
  }, [scriptContent]);

  // Check if we're editing an existing script or creating a new one
  const isEditingExisting = hook.scriptContent;

  // Sanitize HTML content to prevent XSS attacks
  const sanitizeHTML = (html: string): string => {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [
        "strong",
        "em",
        "br",
        "p",
        "ul",
        "ol",
        "li",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
      ],
      ALLOWED_ATTR: [],
      ALLOW_DATA_ATTR: false,
    });
  };

  // Load existing script or generate new one on mount
  useEffect(() => {
    if (isEditingExisting && hook.scriptContent) {
      // Load existing script content and sanitize it
      const sanitizedContent = sanitizeHTML(hook.scriptContent);
      setScriptContent(sanitizedContent);
      setLastSavedContent(sanitizedContent);
    } else {
      // Set placeholder text initially
      setScriptContent("Your script will appear here...");
      // Generate new script
      handleGenerateScript();
    }
  }, []);

  // Add document-level event listener for text selection
  useEffect(() => {
    const handleSelection = (event?: Event) => {
      // Check if the event target is within the popup
      if (event && popupRef.current && event.target instanceof Node) {
        if (popupRef.current.contains(event.target)) {
          return; // Don't hide popup if clicking within it
        }
      }

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        // Only hide if we're not interacting with the popup
        if (
          !popupRef.current ||
          !document.activeElement ||
          !popupRef.current.contains(document.activeElement)
        ) {
          console.log("🚫 Clearing selection - no text selected or collapsed");
          setButtonPosition((prev) => ({ ...prev, visible: false }));
          setSelectedText("");
          setSelectedRange(null);
          setGenerationGuidance("");
        }
        return;
      }

      const text = selection.toString().trim();
      console.log("🎯 Text selection detected:", {
        selectedText: text,
        length: text.length,
        isValid: text.length > 5,
      });

      if (text && text.length > 5) {
        // Check if the selection is within our editor area
        const range = selection.getRangeAt(0);
        const editorElement = document.querySelector("[data-editor-container]");

        console.log("🔍 Checking if selection is within editor:", {
          editorFound: !!editorElement,
          rangeCommonAncestor: range.commonAncestorContainer,
          isWithinEditor:
            editorElement &&
            editorElement.contains(range.commonAncestorContainer),
        });

        // Only show popup if selection is within the editor
        if (
          editorElement &&
          editorElement.contains(range.commonAncestorContainer)
        ) {
          const rect = range.getBoundingClientRect();
          console.log("✅ Showing popup for valid selection:", {
            text: text,
            position: { x: rect.left + rect.width / 2, y: rect.top - 80 },
          });

          setSelectedText(text);
          setSelectedRange(range.cloneRange()); // Store a copy of the range
          setButtonPosition({
            x: rect.left + rect.width / 2,
            y: rect.top - 80,
            visible: true,
          });
        } else {
          console.log("❌ Selection not within editor, hiding popup");
          setButtonPosition((prev) => ({ ...prev, visible: false }));
          setSelectedText("");
          setSelectedRange(null);
          setGenerationGuidance("");
        }
      } else {
        // Only hide if we're not interacting with the popup
        if (
          !popupRef.current ||
          !document.activeElement ||
          !popupRef.current.contains(document.activeElement)
        ) {
          console.log("🚫 Text too short or empty, hiding popup");
          setButtonPosition((prev) => ({ ...prev, visible: false }));
          setSelectedText("");
          setSelectedRange(null);
          setGenerationGuidance("");
        }
      }
    };

    // Add event listener to document
    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("selectionchange", handleSelection);

    // Cleanup event listener
    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("selectionchange", handleSelection);
    };
  }, []);

  const handleGenerateScript = async () => {
    setIsGeneratingScript(true);
    try {
      const generatedScript = await generateCompleteScript({
        hookId: hook._id,
        previousScript:
          scriptContent && scriptContent !== "Your script will appear here..."
            ? scriptContent
            : undefined,
      });

      // Sanitize AI-generated content before setting it
      const sanitizedScript = sanitizeHTML(generatedScript);
      setScriptContent(sanitizedScript);

      toast({
        title: "Script Generated!",
        description:
          "Your script is ready. Select any text to edit it with AI assistance.",
      });
    } catch (error) {
      console.error("Error generating script:", error);

      // Check if it's a rate limiting error
      const errorMessage =
        error instanceof ConvexError ? error.data : String(error);
      if (errorMessage.includes("You've reached your limit")) {
        setScriptContent(
          "Rate limit reached. Please wait before generating again.",
        );
        toast({
          title: "Rate Limit Reached",
          description: errorMessage,
          variant: "destructive",
        });
      } else {
        const errorMsg = "Failed to generate script. Please try again.";
        setScriptContent(errorMsg);
        toast({
          title: "Generation Failed",
          description: "Failed to generate script. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleContentChange = (content: string) => {
    console.log("📝 Content change detected:", {
      newContentLength: content.length,
      newContentPreview: content.substring(0, 100) + "...",
      isGenerating: isGeneratingScript,
      isPlaceholder: content === "Your script will appear here...",
    });

    // Don't update state if we're currently generating a script
    if (isGeneratingScript) {
      console.log("⏸️ Ignoring content change - currently generating script");
      return;
    }

    // Handle placeholder text
    if (content === "Your script will appear here...") {
      console.log("⏸️ Ignoring placeholder text");
      return;
    }

    // Sanitize user input
    const sanitizedContent = sanitizeHTML(content);
    console.log("🧹 Content sanitized:", {
      originalLength: content.length,
      sanitizedLength: sanitizedContent.length,
      changed: content !== sanitizedContent,
    });

    console.log("💾 Updating script content state");
    setScriptContent(sanitizedContent);
  };

  const regenerateSelection = async () => {
    console.log("🔄 Starting regenerateSelection with Range-based approach");
    console.log("📝 Selected text:", selectedText);
    console.log("💡 Generation guidance:", generationGuidance);
    console.log("📍 Selected range:", selectedRange);
    console.log("📄 Current script content length:", scriptContent.length);

    if (!selectedText || !selectedRange) {
      console.log("❌ No selected text or range, aborting");
      return;
    }

    setIsRegenerating(true);
    try {
      console.log("🚀 Calling rewriteText API...");
      const newText = await rewriteText({
        originalText: selectedText,
        guidance: generationGuidance || undefined,
        fullScriptContent: scriptContent,
      });

      console.log("✅ API response received");
      console.log("📝 Original text:", selectedText);
      console.log("🆕 New text:", newText);
      console.log("📏 New text length:", newText.length);

      // Sanitize AI-generated replacement text
      const sanitizedNewText = sanitizeHTML(newText);
      console.log("🧹 Sanitized new text:", sanitizedNewText);
      console.log(
        "🧹 Sanitization changed content:",
        newText !== sanitizedNewText,
      );

      // Use Range-based replacement - much more reliable!
      console.log("🎯 Using Range-based replacement approach");

      try {
        // Check if the range is still valid
        if (selectedRange.collapsed || !selectedRange.commonAncestorContainer) {
          throw new Error("Range is no longer valid");
        }

        console.log("📍 Range details:", {
          startContainer: selectedRange.startContainer,
          endContainer: selectedRange.endContainer,
          startOffset: selectedRange.startOffset,
          endOffset: selectedRange.endOffset,
          collapsed: selectedRange.collapsed,
        });

        // Create a temporary container with the new content
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = sanitizedNewText;

        // Create a document fragment with the new content
        const fragment = document.createDocumentFragment();
        while (tempDiv.firstChild) {
          fragment.appendChild(tempDiv.firstChild);
        }

        console.log("🔄 Deleting selected content from range");
        selectedRange.deleteContents();

        console.log("✨ Inserting new content into range");
        selectedRange.insertNode(fragment);

        // Get the updated HTML from the editor
        const editorElement = document.querySelector(
          "[data-editor-container] .ql-editor",
        );
        if (editorElement) {
          const updatedHTML = editorElement.innerHTML;
          console.log("📊 Range replacement results:");
          console.log("- Original content length:", scriptContent.length);
          console.log("- Updated content length:", updatedHTML.length);
          console.log(
            "- Content actually changed:",
            scriptContent !== updatedHTML,
          );
          console.log(
            "- Updated content preview:",
            updatedHTML.substring(0, 200) + "...",
          );

          console.log("💾 Setting new script content from editor");
          setScriptContent(updatedHTML);

          console.log("✅ Successfully replaced using Range API");
        } else {
          throw new Error("Could not find editor element");
        }
      } catch (rangeError) {
        console.log("⚠️ Range-based replacement failed:", rangeError);
        console.log("🔄 Falling back to string replacement");

        // Fallback to the old approach
        const updatedContent = scriptContent.replace(
          selectedText,
          sanitizedNewText,
        );
        console.log("📊 Fallback replacement results:");
        console.log(
          "- Content actually changed:",
          scriptContent !== updatedContent,
        );
        setScriptContent(updatedContent);
      }

      console.log("✅ Script content state updated");

      toast({
        title: "Text Regenerated",
        description: "The selected text has been rewritten successfully.",
      });
    } catch (error) {
      console.error("❌ Error regenerating text:", error);
      console.log("📊 Error details:");
      console.log("- Selected text:", selectedText);
      console.log("- Guidance:", generationGuidance);
      console.log("- Script content length:", scriptContent.length);

      // Check if it's a rate limiting error
      const errorMessage =
        error instanceof ConvexError ? error.data : String(error);
      if (errorMessage.includes("You've reached your limit")) {
        toast({
          title: "Rate Limit Reached",
          description: errorMessage,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Regeneration Failed",
          description:
            "Failed to regenerate the selected text. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      console.log("🏁 Regeneration process completed");
      setIsRegenerating(false);
      setButtonPosition((prev) => ({ ...prev, visible: false }));
      setSelectedText("");
      setSelectedRange(null);
      setGenerationGuidance("");
    }
  };

  const copyToClipboard = async () => {
    try {
      // Convert HTML to plain text for clipboard
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = scriptContent;
      const plainText = tempDiv.textContent || tempDiv.innerText || "";

      await navigator.clipboard.writeText(plainText);
      toast({
        title: "Copied!",
        description: "Script copied to clipboard.",
      });
    } catch (error) {
      toast({
        title: "Copy Failed",
        description: "Failed to copy script to clipboard.",
        variant: "destructive",
      });
    }
  };

  const regenerateEntireScript = async () => {
    await handleGenerateScript();
  };

  const handleDeleteScript = async () => {
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      return;
    }

    try {
      // Delete the entire hook object
      await deleteHookMutation({
        hookId: hook._id,
      });

      setShowDeleteConfirm(false);

      toast({
        title: "Script Deleted",
        description:
          "Your script has been deleted successfully. Redirecting to hook selection...",
      });

      // Go back to hook selection instead of reloading
      onBack();
    } catch (error) {
      console.error("Error deleting script:", error);
      toast({
        title: "Delete Failed",
        description: "Failed to delete script. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Silent auto-save function (no toast, no UI feedback)
  const handleAutoSave = async () => {
    if (!scriptContent.trim() || scriptContent === lastSavedContent) {
      return; // Nothing to save
    }

    try {
      // Save the sanitized HTML content to preserve formatting while ensuring security
      await saveScript({
        hookId: hook._id,
        scriptContent: scriptContent, // Already sanitized in handleContentChange
      });

      setLastSavedContent(scriptContent);
    } catch (error) {
      console.error("Auto-save failed:", error);
      // Silent failure for auto-save - user can manually save if needed
    }
  };

  // Auto-save when content changes (debounced)
  useEffect(() => {
    if (
      !scriptContent ||
      scriptContent === lastSavedContent ||
      isGeneratingScript ||
      isRegenerating
    ) {
      return;
    }

    const timeoutId = setTimeout(() => {
      handleAutoSave();
    }, 3000); // Auto-save after 3 seconds of no changes

    return () => {
      clearTimeout(timeoutId);
    };
  }, [scriptContent, lastSavedContent, isGeneratingScript, isRegenerating]);

  const hasUnsavedChanges =
    scriptContent !== lastSavedContent && scriptContent.trim();

  return (
    <div className="px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <Button variant="ghost" onClick={onBack} className="mb-4">
            <ChevronLeft className="w-4 h-4 mr-2" />
            Back to Hook Selection
          </Button>

          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold">
                {isEditingExisting ? "Edit Your Script" : "Your Script"}
              </h1>
              <p className="text-muted-foreground">
                Edit your script directly, or select text for AI assistance
                {hasUnsavedChanges && (
                  <span className="text-orange-500 ml-2">
                    • Unsaved changes
                  </span>
                )}
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={regenerateEntireScript}
                disabled={isGeneratingScript}
                className="flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Regenerate Script
              </Button>
              <Button
                variant="outline"
                onClick={copyToClipboard}
                disabled={isGeneratingScript || !scriptContent}
                className="flex items-center gap-2"
              >
                <Copy className="w-4 h-4" />
                Copy Script
              </Button>
              {scriptContent && (
                <Button
                  variant={showDeleteConfirm ? "destructive" : "outline"}
                  onClick={handleDeleteScript}
                  disabled={isGeneratingScript}
                  className="flex items-center gap-2"
                  onBlur={() => setShowDeleteConfirm(false)}
                >
                  <Trash2 className="w-4 h-4" />
                  {showDeleteConfirm ? "Confirm Delete" : "Delete Script"}
                </Button>
              )}
            </div>
          </div>
        </div>

        {isGeneratingScript ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin mx-auto" />
              <h3 className="text-lg font-semibold">Generating Your Script</h3>
              <p className="text-muted-foreground">
                Creating a complete short-form script based on your hook...
              </p>
            </div>
          </div>
        ) : (
          <Card className="min-h-[500px]">
            <CardHeader></CardHeader>
            <CardContent>
              <div data-editor-container className="min-h-[400px]">
                <RichTextEditor
                  value={scriptContent}
                  onChange={handleContentChange}
                  placeholder="Your script will appear here..."
                  className="min-h-[400px]"
                />
              </div>

              {scriptContent &&
                scriptContent !== "Your script will appear here..." && (
                  <div className="mt-4 p-4 bg-muted/50 rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      <strong>💡 Tip:</strong> Use the formatting toolbar to
                      style your script. Select any text to get AI assistance
                      with rewriting that specific section.
                      {hasUnsavedChanges && (
                        <span className="text-orange-500 ml-2">
                          Changes are auto-saved after 3 seconds of inactivity.
                        </span>
                      )}
                    </p>
                  </div>
                )}
            </CardContent>
          </Card>
        )}

        {/* Floating edit button */}
        {buttonPosition.visible && (
          <div
            ref={popupRef}
            className="fixed z-50 bg-background border rounded-lg shadow-lg p-4 space-y-3 w-80"
            style={{
              left: Math.max(10, buttonPosition.x - 160), // Keep within viewport
              top: Math.max(10, buttonPosition.y),
            }}
          >
            <div className="space-y-2">
              <p className="text-sm font-medium">Edit selected text:</p>
              <p className="text-xs text-muted-foreground bg-muted p-2 rounded max-h-20 overflow-y-auto">
                "{selectedText}"
              </p>
            </div>

            <Input
              placeholder="How should this be changed? (optional)"
              value={generationGuidance}
              onChange={(e) => setGenerationGuidance(e.target.value)}
              className="text-sm"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  regenerateSelection();
                }
              }}
            />

            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={regenerateSelection}
                disabled={isRegenerating}
                className="flex-1"
              >
                {isRegenerating ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : (
                  <Sparkles className="w-3 h-3 mr-1" />
                )}
                Rewrite
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setButtonPosition((prev) => ({ ...prev, visible: false }));
                  setSelectedText("");
                  setSelectedRange(null);
                  setGenerationGuidance("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
