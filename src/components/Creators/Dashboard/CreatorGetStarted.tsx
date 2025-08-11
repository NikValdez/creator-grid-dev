import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Eye,
  FileText,
  Loader2,
  Play,
} from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import CreatorScriptGeneration from "./CreatorScriptGeneration";
import { DEMO_IDS } from "@/mock/demo";
import { NewPostDialog } from "./NewPostDialog";
import PreviousScriptsModal from "./PreviousScriptsModal";
import { RichTextDisplay } from "@/components/ui/rich-text-editor";
import { User } from "~/types";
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
  videos?: string[];
  urls?: Array<{
    url: string;
    title: string;
  }>;
  additionalInfo?: Array<{
    title: string;
    description: string;
    type: "usps" | "testimonial";
  }>;
  creatorCriteria?: Array<{
    title: string;
    description: string;
    weight?: number;
  }>;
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
  user?: User | null | undefined;
  refetchDashboardData?: () => void;
}

interface SavedHook {
  _id: Id<"creatorHooks">;
  creatorId: Id<"creators">;
  campaignId?: Id<"campaigns">;
  scriptContent: string;
}

interface OnboardingState {
  learnCampaign: boolean;
  watchContent: boolean;
}

export default function CreatorGetStarted({
  campaign,
  app,
  selectedContract,
  dashboardData,
  showCreate,
  user,
  refetchDashboardData,
}: CreatorGetStartedProps) {
  const [hooks, setHooks] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedHook, setSelectedHook] = useState<SavedHook | null>(null);
  const [showScriptGeneration, setShowScriptGeneration] = useState(false);
  const [showPreviousScripts, setShowPreviousScripts] = useState(false);
  const [generatingScriptForHook, setGeneratingScriptForHook] = useState<
    string | null
  >(null);
  const [onboardingState, setOnboardingState] = useState<OnboardingState>({
    learnCampaign: false,
    watchContent: false,
  });
  const [showOnboarding, setShowOnboarding] = useState(true);

  const { creatorId } = useAccount();
  const navigate = useNavigate();

  // Check if we're in demo mode
  const isDemo =
    app?._id &&
    (app._id as unknown as string) === (DEMO_IDS.appId as unknown as string);

  // Query app's additionalInfo instead of using campaign's
  const appAdditionalInfo = useQuery(
    api.campaigns.getAppAdditionalInfo,
    app?._id && !isDemo ? { appId: app._id } : "skip",
  );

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

  // Onboarding local storage management
  const getOnboardingCacheKey = (campaignId: string, creatorId: string) => {
    return `onboarding_${campaignId}_${creatorId}`;
  };

  const loadOnboardingState = (
    campaignId: string,
    creatorId: string,
  ): OnboardingState | null => {
    try {
      const cacheKey = getOnboardingCacheKey(campaignId, creatorId);
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (error) {
      console.error("Error loading onboarding state:", error);
    }
    return null;
  };

  const saveOnboardingState = (
    campaignId: string,
    creatorId: string,
    state: OnboardingState,
  ) => {
    try {
      const cacheKey = getOnboardingCacheKey(campaignId, creatorId);
      localStorage.setItem(cacheKey, JSON.stringify(state));
    } catch (error) {
      console.error("Error saving onboarding state:", error);
    }
  };

  const isOnboardingComplete = (
    state: OnboardingState,
    hasVideos: boolean,
  ): boolean => {
    return state.learnCampaign && state.watchContent && hasVideos;
  };

  // Mark an onboarding step as complete
  const markStepComplete = (stepId: keyof OnboardingState) => {
    if (!campaign?._id || !creatorId) return;

    const newState = { ...onboardingState, [stepId]: true };
    setOnboardingState(newState);
    saveOnboardingState(campaign._id, creatorId, newState);
  };

  // Handle navigation to Get Inspired page
  const handleWatchContent = () => {
    navigate({
      to: "/dashboard/getInspired",
    });
    markStepComplete("watchContent");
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

  // Load onboarding state from localStorage and check if onboarding should be shown
  useEffect(() => {
    if (campaign?._id && creatorId) {
      const savedState = loadOnboardingState(campaign._id, creatorId);
      if (savedState) {
        setOnboardingState(savedState);
      }

      // Check if onboarding is complete based on saved state and video count
      const hasVideos = (dashboardData?.videos?.length ?? 0) > 0;
      const currentState = savedState || onboardingState;
      setShowOnboarding(!isOnboardingComplete(currentState, hasVideos));
    }
  }, [campaign?._id, creatorId, dashboardData?.videos?.length]);

  // Check cache first, only generate if no cached hooks
  useEffect(() => {
    const errorState = shouldShowErrorState();
    if (errorState.hasError) {
      return; // Don't try to load hooks if there's an error
    }

    // Only load hooks if onboarding is complete or showCreate is true
    if (campaign?._id && app?._id && (!showOnboarding || showCreate)) {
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
  }, [campaign?._id, app?._id, showOnboarding, showCreate]);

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

  // Show onboarding checklist if not completed and not forced to show create
  if (showOnboarding && !showCreate) {
    return (
      <div className="flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-4xl space-y-8">
          {/* Header */}
          <div className="text-center space-y-4">
            <h1 className="text-4xl font-bold text-primary">
              Welcome to {campaign?.name}!
            </h1>
            <p className="text-lg text-primary/70 max-w-2xl mx-auto">
              Let's get you set up for success. Complete these steps to start
              creating amazing content.
            </p>
          </div>

          {/* Onboarding Accordion */}
          <Card className="p-6">
            <Accordion type="single" collapsible className="w-full">
              {/* Step 1: Learn about the campaign */}
              <AccordionItem value="learn-campaign">
                <AccordionTrigger className="text-left">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        onboardingState.learnCampaign
                          ? "bg-green-500 text-white"
                          : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {onboardingState.learnCampaign ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <BookOpen className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold">
                        Learn about the campaign & product
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Understand what you'll be promoting and how to do it
                        effectively
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="pl-11 space-y-4">
                    {/* Campaign Brief */}
                    {campaign?.creatorBrief && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          Campaign Brief
                        </h4>
                        <div
                          className="text-sm text-primary/80 prose prose-sm max-w-none"
                          dangerouslySetInnerHTML={{
                            __html: campaign.creatorBrief,
                          }}
                        />
                      </div>
                    )}

                    {/* App Info */}
                    {app && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          About {app.name}
                        </h4>
                        <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                          {app.logo && (
                            <img
                              src={app.logo}
                              alt={app.name}
                              className="w-12 h-12 rounded-lg object-cover"
                            />
                          )}
                          <div>
                            <h5 className="font-medium">{app.name}</h5>
                            <p className="text-sm text-muted-foreground">
                              {app.description}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Campaign Videos */}
                    {campaign?.videos && campaign.videos.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          Campaign Videos
                        </h4>
                        <div className="grid gap-4">
                          {campaign.videos.map(
                            (video: string, index: number) => (
                              <div
                                key={index}
                                className="aspect-video rounded-lg overflow-hidden"
                              >
                                <iframe
                                  src={video}
                                  frameBorder="0"
                                  allowFullScreen
                                  className="w-full h-full"
                                />
                              </div>
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {/* Additional Info (USPs & Testimonials) */}
                    {appAdditionalInfo && appAdditionalInfo.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          Key Information
                        </h4>
                        <div className="space-y-3">
                          {appAdditionalInfo.map((info, index) => (
                            <div
                              key={index}
                              className={`p-3 rounded-lg ${
                                info.type === "usps"
                                  ? "bg-green-50 dark:bg-green-950/20"
                                  : "bg-yellow-50 dark:bg-yellow-950/20"
                              }`}
                            >
                              <h5
                                className={`font-medium ${
                                  info.type === "usps"
                                    ? "text-green-900 dark:text-green-100"
                                    : "text-yellow-900 dark:text-yellow-100"
                                }`}
                              >
                                {info.type === "usps" ? "✨ " : "💬 "}
                                {info.title}
                              </h5>
                              <RichTextDisplay
                                content={info.description}
                                className={`text-sm mt-1 ${
                                  info.type === "usps"
                                    ? "text-green-800 dark:text-green-300"
                                    : "text-yellow-800 dark:text-yellow-300"
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Marketing URLs */}
                    {campaign?.urls && campaign.urls.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          Additional Resources
                        </h4>
                        <div className="space-y-2">
                          {campaign.urls.map((urlItem, index) => (
                            <a
                              key={index}
                              href={urlItem.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 p-3 bg-muted rounded-lg hover:bg-muted/80 transition-colors"
                            >
                              <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                                <ArrowLeft className="w-4 h-4 text-primary rotate-45" />
                              </div>
                              <div>
                                <h5 className="font-medium text-primary">
                                  {urlItem.title}
                                </h5>
                                <p className="text-xs text-muted-foreground">
                                  {urlItem.url}
                                </p>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Validation Requirements */}
                    {campaign?.validationRequirements && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-primary">
                          Content Requirements
                        </h4>
                        <div className="p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                          <p className="text-sm text-blue-800 dark:text-blue-300">
                            {campaign.validationRequirements}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="pt-4">
                      <Button
                        onClick={() => markStepComplete("learnCampaign")}
                        disabled={onboardingState.learnCampaign}
                        className="w-full"
                      >
                        {onboardingState.learnCampaign ? (
                          <>
                            <Check className="w-4 h-4 mr-2" />
                            Completed
                          </>
                        ) : (
                          "Mark as Complete"
                        )}
                      </Button>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Step 2: Watch recommended content */}
              <AccordionItem value="watch-content">
                <AccordionTrigger className="text-left">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        onboardingState.watchContent
                          ? "bg-green-500 text-white"
                          : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {onboardingState.watchContent ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold">
                        Watch recommended content
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Get inspired by content from other creators and founder
                        picks
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="pl-11 space-y-4">
                    <p className="text-sm text-primary/80">
                      Check out videos from other creators working on this
                      campaign and handpicked content from the founder. This
                      will give you ideas and inspiration for your own content.
                    </p>

                    <Button
                      onClick={handleWatchContent}
                      className="w-full"
                      variant={
                        onboardingState.watchContent ? "secondary" : "default"
                      }
                    >
                      {onboardingState.watchContent ? (
                        <>
                          <Check className="w-4 h-4 mr-2" />
                          Completed
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 mr-2" />
                          Watch Content & Mark Complete
                        </>
                      )}
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Step 3: Post your first video */}
              <AccordionItem value="post-video">
                <AccordionTrigger className="text-left">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        (dashboardData?.videos?.length ?? 0) > 0
                          ? "bg-green-500 text-white"
                          : onboardingState.learnCampaign &&
                              onboardingState.watchContent
                            ? "bg-orange-500 text-white"
                            : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {(dashboardData?.videos?.length ?? 0) > 0 ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        "📹"
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold">Post your first video</h3>
                      <p className="text-sm text-muted-foreground">
                        Create and post your first video to complete onboarding
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="pl-11 space-y-4">
                    <p className="text-sm text-primary/80">
                      Now that you understand the campaign and have seen
                      examples, it's time to create and post your first video!
                      Use our AI tools to generate engaging content.
                    </p>

                    <div className="space-y-3 w-full justify-center items-center flex flex-col">
                      <Button
                        onClick={() => {
                          navigate({
                            to: "/dashboard",
                            search: (prev: Record<string, unknown>) => ({
                              ...prev,
                              create: true,
                            }),
                          });
                        }}
                        disabled={
                          !onboardingState.learnCampaign ||
                          !onboardingState.watchContent
                        }
                        className=" bg-orange-500 hover:bg-orange-600"
                      >
                        ✨ Find a viral hook
                      </Button>

                      <NewPostDialog
                        campaign={selectedContract?.campaign}
                        contract={selectedContract}
                        refetchDashboardData={
                          refetchDashboardData || (() => {})
                        }
                        user={user}
                      />
                    </div>

                    {(!onboardingState.learnCampaign ||
                      !onboardingState.watchContent) && (
                      <p className="text-xs text-muted-foreground">
                        Complete the previous steps first to unlock video
                        creation
                      </p>
                    )}

                    {(dashboardData?.videos?.length ?? 0) > 0 && (
                      <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                        <p className="text-sm text-green-800 dark:text-green-300 font-medium">
                          🎉 Great job! You've posted your first video. You can
                          now access all creator tools and features.
                        </p>
                      </div>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Card>

          {/* Progress indicator */}
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 mb-2">
              {[
                onboardingState.learnCampaign,
                onboardingState.watchContent,
                (dashboardData?.videos?.length ?? 0) > 0,
              ].map((completed, index) => (
                <div
                  key={index}
                  className={`w-2 h-2 rounded-full ${
                    completed ? "bg-green-500" : "bg-gray-300"
                  }`}
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {
                [
                  onboardingState.learnCampaign,
                  onboardingState.watchContent,
                  (dashboardData?.videos?.length ?? 0) > 0,
                ].filter(Boolean).length
              }{" "}
              of 3 steps completed
            </p>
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
