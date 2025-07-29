import { ArrowLeft, FileText, Loader2 } from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";
import { useAction, useMutation } from "convex/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import CreatorScriptGeneration from "./CreatorScriptGeneration";
import PreviousScriptsModal from "./PreviousScriptsModal";
import { api } from "@cvx/_generated/api";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { useToast } from "@/components/ui/use-toast";

interface Campaign {
  _id: Id<"campaigns">;
  name: string;
  type: string;
  creatorBrief?: string;
  validationRequirements?: string;
}

interface App {
  _id: Id<"apps">;
  name: string;
  description: string;
  logo?: string;
}

type CreatorContract = Doc<"creatorContracts"> & {
  campaign: Doc<"campaigns">;
  app: Doc<"apps">;
};

interface DashboardData {
  videos: Doc<"contractVideos">[];
  campaign: Doc<"campaigns"> | null;
  // Add other dashboard data fields as needed
}

interface CreatorGetStartedProps {
  campaign?: Campaign;
  app?: App;
  selectedContract?: CreatorContract;
  dashboardData?: DashboardData;
  showCreate?: boolean;
}

interface SavedHook {
  _id: Id<"creatorHooks">;
  creatorId: Id<"creators">;
  campaignId?: Id<"campaigns">;
  scriptContent: string;
}

export default function CreatorGetStarted({
  campaign,
  app,
  selectedContract,
  dashboardData,
  showCreate,
}: CreatorGetStartedProps) {
  const [hooks, setHooks] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedHook, setSelectedHook] = useState<SavedHook | null>(null);
  const [showScriptGeneration, setShowScriptGeneration] = useState(false);
  const [showPreviousScripts, setShowPreviousScripts] = useState(false);
  const [generatingScriptForHook, setGeneratingScriptForHook] = useState<
    string | null
  >(null);

  const { creatorId } = useAccount();
  const navigate = useNavigate();
  const generateHooks = useAction(api.hooks.generateHooksForCampaign);
  const saveHook = useMutation(api.hooks.saveCreatorHook);
  const generateScript = useAction(api.hooks.generateCompleteScript);
  const updateHookScript = useMutation(api.hooks.updateHookWithScript);
  const { toast } = useToast();

  // Handler to navigate back to dashboard
  const handleBackToDashboard = () => {
    navigate({
      to: "/dashboard",
    });
  };

  // Validation: Check if we should show error states instead of the normal UI
  const shouldShowErrorState = () => {
    // If contract is not active
    if (selectedContract?.status !== "active") {
      return {
        hasError: true,
        title: "Partnership Not Active",
        message:
          "Your partnership needs to be active to access AI content creation.",
        showRetry: false,
      };
    }

    // If no campaign or app data
    if (!campaign?._id || !app?._id) {
      return {
        hasError: true,
        title: "Missing Campaign Information",
        message:
          "Campaign or app information is not available. Please try refreshing the page.",
        showRetry: true,
      };
    }

    // If creator ID is missing
    if (!creatorId) {
      return {
        hasError: true,
        title: "Creator Profile Not Found",
        message:
          "Your creator profile couldn't be found. Please try refreshing the page.",
        showRetry: true,
      };
    }

    return { hasError: false };
  };

  // Create a unique cache key based on campaign and app IDs
  const getCacheKey = (campaignId: string, appId: string) => {
    const key = `hooks_${campaignId}_${appId}`;
    return key;
  };

  // Load hooks from localStorage
  const loadCachedHooks = (
    campaignId: string,
    appId: string,
  ): string[] | null => {
    try {
      const cacheKey = getCacheKey(campaignId, appId);
      const cached = localStorage.getItem(cacheKey);

      if (cached) {
        const parsedHooks = JSON.parse(cached);

        // Handle both old format (objects) and new format (strings)
        if (Array.isArray(parsedHooks)) {
          if (parsedHooks.length > 0) {
            // Check if it's the old format (objects with title property)
            if (typeof parsedHooks[0] === "object" && parsedHooks[0].title) {
              return parsedHooks.map((hook) => hook.title);
            }
            // New format (array of strings)
            if (typeof parsedHooks[0] === "string") {
              return parsedHooks;
            }
          }
        }
      }
    } catch (error) {
      // Silent error handling
    }
    return null;
  };

  // Save hooks to localStorage
  const saveCachedHooks = (
    campaignId: string,
    appId: string,
    hooksToCache: string[],
  ) => {
    try {
      const cacheKey = getCacheKey(campaignId, appId);
      const stringified = JSON.stringify(hooksToCache);
      localStorage.setItem(cacheKey, stringified);
    } catch (error) {
      // Silent error handling
    }
  };

  // Generate new hooks (always bypasses cache and makes API call)
  const handleGenerateNewHooks = async () => {
    if (!campaign?._id || !app?._id) {
      return;
    }

    const campaignId = campaign._id;
    const appId = app._id;

    setIsLoading(true);

    try {
      const newHooks = await generateHooks({
        campaignId: campaignId,
        appId: appId,
      });

      setHooks(newHooks);

      // Save to cache
      saveCachedHooks(campaignId, appId, newHooks);

      toast({
        title: "Success",
        description: "Generated new hooks successfully!",
      });
    } catch (error: unknown) {
      console.error("Error generating hooks:", error);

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
          title: "Error",
          description: "Failed to generate new hooks. Please try again.",
          variant: "destructive",
        });
      }

      // Don't clear existing hooks on error - keep showing what we have
    } finally {
      setIsLoading(false);
    }
  };

  const handleGetStarted = async (hookText: string) => {
    if (!campaign || !app) {
      console.error("Missing required data for saving hook");
      return;
    }

    if (!creatorId) {
      console.error("Creator ID not found");
      toast({
        title: "Error",
        description:
          "Creator profile not found. Please try refreshing the page.",
        variant: "destructive",
      });
      return;
    }

    setGeneratingScriptForHook(hookText);

    try {
      // First, save the hook to get an ID
      const savedHookId = await saveHook({
        campaignId: campaign._id,
        scriptContent: hookText,
      });

      // Generate the complete script
      const generatedScript = await generateScript({
        hookId: savedHookId,
      });

      // Update the hook with the complete script using the correct mutation
      await updateHookScript({
        hookId: savedHookId,
        scriptContent: generatedScript,
      });

      // Create the hook object for script generation
      const savedHook: SavedHook = {
        _id: savedHookId,
        creatorId: creatorId,
        campaignId: campaign._id,
        scriptContent: generatedScript,
      };

      setSelectedHook(savedHook);
      setShowScriptGeneration(true);
    } catch (error) {
      console.error("Error generating script:", error);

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
          title: "Error",
          description: "Failed to generate script. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setGeneratingScriptForHook(null);
    }
  };

  const handleBackToHooks = () => {
    setShowScriptGeneration(false);
    setSelectedHook(null);
  };

  const handleSelectPreviousScript = (script: SavedHook) => {
    setSelectedHook(script);
    setShowScriptGeneration(true);
    setShowPreviousScripts(false);
  };

  // Check cache first, only generate if no cached hooks
  useEffect(() => {
    const errorState = shouldShowErrorState();
    if (errorState.hasError) {
      return; // Don't try to load hooks if there's an error
    }

    if (campaign?._id && app?._id) {
      // Try to load from cache first
      const cachedHooks = loadCachedHooks(campaign._id, app._id);

      if (cachedHooks && cachedHooks.length > 0) {
        // Use cached hooks - no API call needed
        setHooks(cachedHooks);
      } else {
        // No cached hooks - generate new ones
        handleGenerateNewHooks();
      }
    }
  }, [campaign?._id, app?._id]);

  // Show script generation if a hook is selected
  if (showScriptGeneration && selectedHook) {
    return (
      <CreatorScriptGeneration hook={selectedHook} onBack={handleBackToHooks} />
    );
  }

  // Check for error states and show appropriate messages
  const errorState = shouldShowErrorState();
  if (errorState.hasError) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-2xl text-center space-y-6">
          <div className="space-y-4">
            <h1 className="text-3xl font-bold text-primary">
              {errorState.title}
            </h1>
            <p className="text-lg text-primary/70">{errorState.message}</p>
            {errorState.showRetry && (
              <Button
                onClick={() => window.location.reload()}
                variant="outline"
                className="mt-4"
              >
                Refresh Page
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-6xl text-center space-y-8">
        {/* Header */}
        <div className="space-y-4">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-primary">
              Create your{" "}
              {showCreate && (dashboardData?.videos?.length ?? 0) > 0
                ? "next"
                : "first"}{" "}
              post{" "}
              <span className="underline decoration-orange-400">
                in minutes
              </span>
            </h1>
            <p className="text-lg text-primary/70 max-w-2xl mx-auto mt-4">
              Choose from AI-generated opening lines that grab attention and
              drive engagement
            </p>

            {/* Action Buttons - Under subtitle */}
            {!isLoading && hooks.length > 0 && (
              <div className="flex justify-center gap-3 mt-6">
                <Button
                  onClick={handleBackToDashboard}
                  variant="outline"
                  className="flex items-center gap-2"
                  disabled={generatingScriptForHook !== null}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Dashboard
                </Button>

                <Button
                  onClick={() => setShowPreviousScripts(true)}
                  variant="outline"
                  className="flex items-center gap-2"
                  disabled={!creatorId || generatingScriptForHook !== null}
                >
                  <FileText className="w-4 h-4" />
                  Previous Scripts
                </Button>

                <Button
                  onClick={handleGenerateNewHooks}
                  disabled={
                    isLoading ||
                    !campaign?._id ||
                    !app?._id ||
                    generatingScriptForHook !== null
                  }
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>🔄 Generate New</>
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Hook Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12">
          {isLoading
            ? // Loading skeleton for 20 cards
              Array.from({ length: 20 }).map((_, index) => (
                <Card key={index} className="p-6">
                  <div className="space-y-4 text-center">
                    <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"></div>
                    <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"></div>
                  </div>
                </Card>
              ))
            : hooks.map((hook, index) => (
                <Card
                  key={index}
                  className="p-6 hover:shadow-md transition-shadow"
                >
                  <div className="space-y-4 text-center">
                    <h3 className="text-lg font-semibold text-primary leading-tight min-h-[60px] flex items-center justify-center">
                      "{hook}"
                    </h3>

                    <Button
                      onClick={() => handleGetStarted(hook)}
                      className="w-full font-medium py-2 px-4 rounded-lg text-sm"
                      disabled={generatingScriptForHook !== null}
                    >
                      {generatingScriptForHook === hook ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          Generating script...
                        </>
                      ) : (
                        "✨ Use this opening"
                      )}
                    </Button>
                  </div>
                </Card>
              ))}
        </div>

        {!isLoading && hooks.length === 0 && (
          <div className="text-center py-8">
            <p className="text-primary/60 mb-4">
              Failed to generate opening lines. Please try again.
            </p>
            <div className="flex justify-center gap-4">
              <Button
                onClick={handleBackToDashboard}
                variant="outline"
                className="flex items-center gap-2"
                disabled={generatingScriptForHook !== null}
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Dashboard
              </Button>

              {creatorId && (
                <Button
                  onClick={() => setShowPreviousScripts(true)}
                  variant="outline"
                  className="flex items-center gap-2"
                  disabled={generatingScriptForHook !== null}
                >
                  <FileText className="w-4 h-4" />
                  View Previous Scripts
                </Button>
              )}

              <Button
                onClick={handleGenerateNewHooks}
                disabled={
                  !campaign?._id ||
                  !app?._id ||
                  generatingScriptForHook !== null
                }
              >
                Try generating again
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Previous Scripts Modal */}
      {creatorId && (
        <PreviousScriptsModal
          isOpen={showPreviousScripts}
          onClose={() => setShowPreviousScripts(false)}
          campaignId={campaign?._id}
          onSelectScript={handleSelectPreviousScript}
        />
      )}
    </div>
  );
}
