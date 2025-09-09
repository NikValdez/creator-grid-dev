import { AnimatePresence, motion } from "framer-motion";
import {
  Copy,
  Loader2,
  RefreshCw,
  Shuffle,
  ThumbsUp,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { Textarea } from "@/components/ui/textarea";
import { api } from "~/convex/_generated/api";
import { useAction } from "convex/react";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface Hook {
  id: string;
  text: string;
  category: string;
  reasoning: string;
  potentialPaths?: string[];
  isLiked?: boolean;
}

interface HookDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hook: Hook | null;
  creatorProfileId: Id<"exp__creatorProfile"> | null;
  onLikeHook: (hook: Hook) => Promise<void>;
  onCopyHook: (text: string) => Promise<void>;
  likedHooks: Set<string>;
}

export const HookDetailDialog = ({
  open,
  onOpenChange,
  hook,
  creatorProfileId,
  onLikeHook,
  onCopyHook,
  likedHooks,
}: HookDetailDialogProps) => {
  const { toast } = useToast();
  const [guidance, setGuidance] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedHooks, setGeneratedHooks] = useState<Hook[]>([]);
  const [currentVariationType, setCurrentVariationType] = useState<
    "variations" | "same_topic" | "same_structure" | null
  >(null);

  const generateHookVariations = useAction(
    api.exp__creatorInsights.exp__generateHookVariations,
  );

  const handleGenerateVariations = async (
    variationType: "variations" | "same_topic" | "same_structure",
  ) => {
    if (!hook || !creatorProfileId) return;

    setIsGenerating(true);
    setCurrentVariationType(variationType);

    try {
      const result = await generateHookVariations({
        creatorId: creatorProfileId,
        originalHook: {
          text: hook.text,
          category: hook.category,
          reasoning: hook.reasoning,
          potentialPaths: hook.potentialPaths,
        },
        variationType,
        guidance: guidance || undefined,
      });

      const hooksWithIds = result.hooks.map(
        (
          generatedHook: {
            text: string;
            category: string;
            reasoning: string;
            potentialPaths?: string[];
          },
          index: number,
        ) => ({
          ...generatedHook,
          id: `variation_${Date.now()}_${index}`,
        }),
      );

      setGeneratedHooks(hooksWithIds);

      const variationTypeLabels = {
        variations: "variations",
        same_topic: "topic variations",
        same_structure: "structure variations",
      };

      toast({
        title: "Variations Generated!",
        description: `Generated 10 ${variationTypeLabels[variationType]} for your hook.`,
      });
    } catch (error) {
      console.error("Error generating hook variations:", error);
      toast({
        title: "Generation Failed",
        description: "Failed to generate variations. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRemoveVariation = (hookId: string) => {
    setGeneratedHooks((prev) => prev.filter((h) => h.id !== hookId));
  };

  const resetDialog = () => {
    setGuidance("");
    setGeneratedHooks([]);
    setCurrentVariationType(null);
    setIsGenerating(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(newOpen) => {
        onOpenChange(newOpen);
        if (!newOpen) {
          // Reset state when dialog closes
          setTimeout(resetDialog, 150); // Small delay to allow close animation
        }
      }}
    >
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="w-5 h-5" />
            Hook Variations & Alternatives
          </DialogTitle>
          <DialogDescription>
            Generate different variations, explore the same topic with different
            structures, or apply the same pattern to other topics.
          </DialogDescription>
        </DialogHeader>

        {hook && (
          <div className="overflow-y-auto max-h-[calc(90vh-8rem)] pr-2 scrollbar-hide">
            <div className="space-y-4">
              {/* Original Hook */}
              <div className="border rounded-lg p-4 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    Original Hook
                  </span>
                  <Badge variant="secondary" className="text-xs">
                    {hook.category}
                  </Badge>
                </div>
                <p className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                  {hook.text}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {hook.reasoning}
                </p>
              </div>

              {/* Guidance Input */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Custom Guidance (Optional)
                </label>
                <Textarea
                  placeholder="e.g., 'Make them more casual' or 'Focus on actionable tips' or 'Add more urgency'"
                  value={guidance}
                  onChange={(e) => setGuidance(e.target.value)}
                  className="resize-none"
                  rows={2}
                />
              </div>

              {/* Generation Buttons */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Button
                    onClick={() => handleGenerateVariations("variations")}
                    disabled={isGenerating}
                    variant="outline"
                    className="w-full h-auto p-4 flex flex-col items-center gap-2"
                  >
                    <RefreshCw
                      className={`w-5 h-5 ${
                        isGenerating && currentVariationType === "variations"
                          ? "animate-spin"
                          : ""
                      }`}
                    />
                    <div className="text-center">
                      <div className="font-medium">More Variations</div>
                      <div className="text-xs text-gray-500">
                        Same message, different wording
                      </div>
                    </div>
                  </Button>
                </motion.div>

                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Button
                    onClick={() => handleGenerateVariations("same_topic")}
                    disabled={isGenerating}
                    variant="outline"
                    className="w-full h-auto p-4 flex flex-col items-center gap-2"
                  >
                    <Shuffle
                      className={`w-5 h-5 ${
                        isGenerating && currentVariationType === "same_topic"
                          ? "animate-spin"
                          : ""
                      }`}
                    />
                    <div className="text-center">
                      <div className="font-medium">Different Structures</div>
                      <div className="text-xs text-gray-500">
                        Same topic, different approaches
                      </div>
                    </div>
                  </Button>
                </motion.div>

                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Button
                    onClick={() => handleGenerateVariations("same_structure")}
                    disabled={isGenerating}
                    variant="outline"
                    className="w-full h-auto p-4 flex flex-col items-center gap-2"
                  >
                    <Wand2
                      className={`w-5 h-5 ${
                        isGenerating &&
                        currentVariationType === "same_structure"
                          ? "animate-spin"
                          : ""
                      }`}
                    />
                    <div className="text-center">
                      <div className="font-medium">Same Pattern</div>
                      <div className="text-xs text-gray-500">
                        Same structure, different topics
                      </div>
                    </div>
                  </Button>
                </motion.div>
              </div>

              {/* Generated Hooks */}
              {(generatedHooks.length > 0 || isGenerating) && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-semibold">
                      {isGenerating ? "Generating..." : "Generated Variations"}
                    </h3>
                    {generatedHooks.length > 0 && (
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        {generatedHooks.length} hooks
                      </span>
                    )}
                  </div>

                  <div className="space-y-3">
                    {isGenerating && generatedHooks.length === 0 && (
                      <div className="text-center py-8">
                        <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-blue-500" />
                        <p className="text-lg font-semibold">
                          Generating Variations
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Creating 10 new hooks tailored to your style...
                        </p>
                      </div>
                    )}

                    <AnimatePresence mode="popLayout">
                      {generatedHooks.map((generatedHook, index) => (
                        <motion.div
                          key={generatedHook.id}
                          layout
                          initial={{
                            opacity: 0,
                            y: 20,
                            scale: 0.95,
                          }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                          }}
                          exit={{
                            opacity: 0,
                            y: -20,
                            scale: 0.95,
                          }}
                          transition={{
                            duration: 0.3,
                            delay: index * 0.05,
                          }}
                          whileHover={{
                            scale: 1.01,
                            boxShadow:
                              "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                          }}
                          className={`border rounded-lg p-4 ${
                            likedHooks.has(generatedHook.text)
                              ? "border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/20"
                              : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                                  #{index + 1}
                                </span>
                                <Badge variant="secondary" className="text-xs">
                                  {generatedHook.category}
                                </Badge>
                              </div>
                              <p className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                                {generatedHook.text}
                              </p>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {generatedHook.reasoning}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <motion.div
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <Button
                                  variant={
                                    likedHooks.has(generatedHook.text)
                                      ? "default"
                                      : "outline"
                                  }
                                  size="sm"
                                  onClick={() => onLikeHook(generatedHook)}
                                  className={`transition-all duration-200 ${
                                    likedHooks.has(generatedHook.text)
                                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                                      : "hover:border-blue-400 hover:text-blue-600"
                                  }`}
                                >
                                  <ThumbsUp
                                    className={`w-3 h-3 mr-1 ${
                                      likedHooks.has(generatedHook.text)
                                        ? "fill-current"
                                        : ""
                                    }`}
                                  />
                                  {likedHooks.has(generatedHook.text)
                                    ? "Liked"
                                    : "Like"}
                                </Button>
                              </motion.div>
                              <motion.div
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => onCopyHook(generatedHook.text)}
                                >
                                  <Copy className="w-3 h-3 mr-1" />
                                  Copy
                                </Button>
                              </motion.div>
                              <motion.div
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handleRemoveVariation(generatedHook.id)
                                  }
                                  className="text-red-600 hover:text-red-700 hover:border-red-300"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </motion.div>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
