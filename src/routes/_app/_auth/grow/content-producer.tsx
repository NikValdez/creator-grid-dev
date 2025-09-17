import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";

import { ContentHooks } from "@/components/Grow/ContentHooks";
import { Id } from "~/convex/_generated/dataModel";
import { api } from "~/convex/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { useGrowStore } from "@/state/useGrowStore";
import { useToast } from "@/components/ui/use-toast";

interface Hook {
  id: string;
  text: string;
  category: string;
  reasoning: string;
  potentialPaths?: string[];
  isLiked?: boolean;
  sources?: Array<{
    id: number;
    title: string;
    url: string;
    snippet: string;
  }>;
}

export const Route = createFileRoute("/_app/_auth/grow/content-producer")({
  component: ContentProducerPage,
});

function ContentProducerPage() {
  const { toast } = useToast();

  // Get state from Zustand store
  const {
    getSelectedAccountData,
    getCachedHooks,
    setCachedHooks,
    clearCachedHooks,
    getCachedProfile,
    setCachedProfile,
  } = useGrowStore();

  // Get selected account data
  const selectedAccountData = getSelectedAccountData();

  const [customPrompt, setCustomPrompt] = useState("");
  const [isGeneratingHooks, setIsGeneratingHooks] = useState(false);
  const [displayedHooks, setDisplayedHooks] = useState<Hook[]>([]);
  const [remainingHooks, setRemainingHooks] = useState<Hook[]>([]);
  const [creatorProfile, setCreatorProfile] = useState<{
    _id: Id<"exp__creatorProfile">;
    handle: string;
    platform: string;
    name: string;
    bio: string;
    followers: number;
    videos: number;
    image?: string;
    contentNiche?: string[];
    topContentTopics?: string[];
    contentStyle?: string;
    audienceAnalysis?: string;
  } | null>(null);
  const [profileHandle, setProfileHandle] = useState<string>("");
  const [profilePlatform, setProfilePlatform] = useState<string>("");
  const [likedHooks, setLikedHooks] = useState<Set<string>>(new Set());
  const [isGeneratingWithSearch, setIsGeneratingWithSearch] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    queries: string[];
    summary: string;
    sources: Array<{
      id: number;
      title: string;
      url: string;
      snippet: string;
    }>;
  } | null>(null);
  const [isSearchEnabled, setIsSearchEnabled] = useState(false);

  // Actions for backend processing
  const generateHooksAction = useAction(
    api.exp__creatorInsights.exp__generateHooks,
  );
  const generateHooksWithSearchAction = useAction(
    api.exp__creatorInsights.exp__generateHooksWithSearch,
  );

  // Mutations for liking/unliking hooks
  const likeHookMutation = useMutation(api.exp__creatorInsights.exp__likeHook);
  const unlikeHookMutation = useMutation(
    api.exp__creatorInsights.exp__unlikeHook,
  );
  const markAsFilmedMutation = useMutation(
    api.exp__creatorInsights.exp__markHookAsFilmed,
  );
  const unmarkAsFilmedMutation = useMutation(
    api.exp__creatorInsights.exp__unmarkHookAsFilmed,
  );
  const markAsPostedMutation = useMutation(
    api.exp__creatorInsights.exp__markHookAsPosted,
  );
  const unmarkAsPostedMutation = useMutation(
    api.exp__creatorInsights.exp__unmarkHookAsPosted,
  );

  // Query the creator profile if we have a handle and platform
  const existingProfile = useQuery(
    api.exp__creatorInsights.exp__getCreatorProfile,
    profileHandle && profilePlatform
      ? { handle: profileHandle, platform: profilePlatform }
      : "skip",
  );

  // Query previously liked hooks to initialize the liked state
  const previouslyLikedHooks = useQuery(
    api.exp__creatorInsights.exp__getLikedHooks,
    creatorProfile?._id
      ? { creatorId: creatorProfile._id, limit: 100 }
      : "skip",
  );

  // State for tracking filmed and posted hooks
  const [filmedHooks, setFilmedHooks] = useState<Set<string>>(new Set());
  const [postedHooks, setPostedHooks] = useState<Set<string>>(new Set());

  // Update profile handle when account selection changes - THIS IS KEY FOR FIXING THE ISSUE
  useEffect(() => {
    if (selectedAccountData) {
      const handle = selectedAccountData.handle.replace("@", "");
      setProfileHandle(handle);
      setProfilePlatform(selectedAccountData.platform);

      // Check for cached profile data first
      const cachedProfile = getCachedProfile(selectedAccountData.id);
      if (cachedProfile) {
        setCreatorProfile(cachedProfile);
      } else {
        // Clear existing profile data when switching accounts and no cache exists
        setCreatorProfile(null);
      }
    } else {
      setProfileHandle("");
      setProfilePlatform("");
      setCreatorProfile(null);
    }
    // Always reset hooks when switching accounts
    setDisplayedHooks([]);
    setRemainingHooks([]);
  }, [selectedAccountData, getCachedProfile]);

  // Update creator profile when existing profile data is loaded or reset when none found
  useEffect(() => {
    if (existingProfile && selectedAccountData) {
      setCreatorProfile(existingProfile);
      // Cache the profile data
      setCachedProfile(selectedAccountData.id, existingProfile);
    } else if (profileHandle && profilePlatform) {
      // If we have handle and platform but no existing profile, reset the state
      setCreatorProfile(null);
    }
  }, [
    existingProfile,
    profileHandle,
    profilePlatform,
    selectedAccountData,
    setCachedProfile,
  ]);

  // Initialize liked hooks when previously liked hooks are loaded
  useEffect(() => {
    if (previouslyLikedHooks) {
      const likedHookTexts = new Set(
        previouslyLikedHooks.map((hook) => hook.hookText),
      );
      setLikedHooks(likedHookTexts);

      // Initialize filmed hooks
      const filmedHookTexts = new Set(
        previouslyLikedHooks
          .filter((hook) => hook.isFilmed && !hook.isPosted)
          .map((hook) => hook.hookText),
      );
      setFilmedHooks(filmedHookTexts);

      // Initialize posted hooks
      const postedHookTexts = new Set(
        previouslyLikedHooks
          .filter((hook) => hook.isPosted)
          .map((hook) => hook.hookText),
      );
      setPostedHooks(postedHookTexts);
    }
  }, [previouslyLikedHooks]);

  // Auto-generate hooks when creator profile is ready and no hooks are displayed
  useEffect(() => {
    if (
      creatorProfile?.contentNiche &&
      creatorProfile?.topContentTopics &&
      creatorProfile?.contentStyle &&
      creatorProfile?.audienceAnalysis &&
      displayedHooks.length === 0 &&
      remainingHooks.length === 0 &&
      !isGeneratingHooks &&
      !isGeneratingWithSearch &&
      selectedAccountData
    ) {
      // Check for cached hooks first
      const cached = getCachedHooks(selectedAccountData.id);
      if (cached && cached.length > 0) {
        // Use cached hooks
        const hooksWithIds = cached.slice(0, 5); // Take first 5
        setDisplayedHooks(hooksWithIds);
        setRemainingHooks(cached.slice(5)); // Store rest for later

        // Generate more aggressively to reach 20 total cached hooks
        if (
          cached.length < 20 &&
          !isGeneratingHooks &&
          !isGeneratingWithSearch
        ) {
          setTimeout(() => {
            // Double-check we still need more hooks and aren't generating
            if (!isGeneratingHooks && !isGeneratingWithSearch) {
              const currentCached = getCachedHooks(selectedAccountData.id);
              if (currentCached && currentCached.length < 20) {
                generateMoreHooks();
              }
            }
          }, 1000); // Reduced delay to 1 second for faster generation
        }
        return;
      }

      // Generate new hooks if no cache available
      handleGenerateHooks();
    }
  }, [
    creatorProfile,
    displayedHooks.length,
    remainingHooks.length,
    isGeneratingHooks,
    isGeneratingWithSearch,
    selectedAccountData,
    getCachedHooks,
  ]);

  // Auto-generate more hooks when running low (infinite scroll behavior)
  useEffect(() => {
    if (
      creatorProfile &&
      remainingHooks.length <= 10 && // Generate when we have 10 or fewer remaining (increased threshold)
      !isGeneratingHooks &&
      !isGeneratingWithSearch &&
      displayedHooks.length > 0 && // Only generate if we already have displayed hooks (not on initial load)
      selectedAccountData
    ) {
      // Check total cached hooks to avoid over-generation
      const totalCached = getCachedHooks(selectedAccountData.id)?.length || 0;
      const totalCurrentHooks = displayedHooks.length + remainingHooks.length;

      // Only generate if we have fewer than 20 total hooks (cached + current)
      if (totalCached + totalCurrentHooks < 20) {
        generateMoreHooks();
      }
    }
  }, [
    remainingHooks.length,
    isGeneratingHooks,
    isGeneratingWithSearch,
    creatorProfile,
    displayedHooks.length,
    selectedAccountData,
    getCachedHooks,
  ]);

  // Auto-refill displayed hooks from remaining hooks when displayedHooks has less than 5
  useEffect(() => {
    if (
      displayedHooks.length < 5 &&
      remainingHooks.length > 0 &&
      !isGeneratingHooks &&
      !isGeneratingWithSearch
    ) {
      // Take enough hooks from remaining to reach 5 total
      const neededHooks = 5 - displayedHooks.length;
      const hooksToAdd = remainingHooks.slice(0, neededHooks);
      setDisplayedHooks((prev) => [...prev, ...hooksToAdd]);
      setRemainingHooks((prev) => prev.slice(neededHooks));
    }
  }, [
    displayedHooks.length,
    remainingHooks.length,
    isGeneratingHooks,
    isGeneratingWithSearch,
  ]);

  const handleGenerateHooks = async (direction?: string) => {
    if (!creatorProfile) {
      toast({
        title: "Profile Analysis Required",
        description:
          "Please analyze the profile first before generating hooks.",
        variant: "destructive",
      });
      return;
    }

    const promptToUse = direction || customPrompt;

    // Check if search is enabled and custom prompt is required
    if (isSearchEnabled && !promptToUse.trim()) {
      toast({
        title: "Topic Required for Search",
        description:
          "Please enter a specific topic when using search-powered generation.",
        variant: "destructive",
      });
      return;
    }

    const isUsingSearch = isSearchEnabled && promptToUse.trim();

    if (isUsingSearch) {
      setIsGeneratingWithSearch(true);
    } else {
      setIsGeneratingHooks(true);
    }
    setSearchResults(null); // Clear previous search results

    try {
      let result;

      if (isUsingSearch) {
        result = await generateHooksWithSearchAction({
          creatorId: creatorProfile._id,
          direction: promptToUse,
        });
      } else {
        result = await generateHooksAction({
          creatorId: creatorProfile._id,
          direction: promptToUse || undefined,
        });
      }

      const hooksWithIds = result.hooks.map(
        (
          hook: {
            text: string;
            category: string;
            reasoning: string;
            potentialPaths?: string[];
            sources?: Array<{
              id: number;
              title: string;
              url: string;
              snippet: string;
            }>;
          },
          index: number,
        ) => ({
          ...hook,
          id: `hook_${isUsingSearch ? "search_" : ""}${Date.now()}_${index}`,
        }),
      );

      // Display first 5, keep remaining in reserve
      setDisplayedHooks(hooksWithIds.slice(0, 5));
      setRemainingHooks(hooksWithIds.slice(5));

      // Continue generating until we reach 20 total hooks (not using search)
      if (!isUsingSearch && selectedAccountData) {
        const currentCached = getCachedHooks(selectedAccountData.id);
        const totalHooks = (currentCached?.length || 0) + hooksWithIds.length;

        // Keep generating until we have 20 total hooks
        if (totalHooks < 20) {
          setTimeout(() => {
            generateMoreHooks();
          }, 500); // Short delay to allow UI to update, then continue generating
        }
      }

      // Cache hooks in localStorage if we have a selected account
      if (selectedAccountData && !isUsingSearch) {
        // For the first generation, cache all hooks
        setCachedHooks(selectedAccountData.id, hooksWithIds);
      }

      // Store search results if using search
      if (isUsingSearch && "searchQueries" in result) {
        const searchResult = result as {
          hooks: Array<{
            text: string;
            category: string;
            reasoning: string;
            potentialPaths: string[];
            sources?: Array<{
              id: number;
              title: string;
              url: string;
              snippet: string;
            }>;
          }>;
          searchQueries: string[];
          searchResults: string;
          sources: Array<{
            id: number;
            title: string;
            url: string;
            snippet: string;
          }>;
        };

        // If no sources are returned but we have search queries, create placeholder sources
        let finalSources = searchResult.sources || [];
        if (
          finalSources.length === 0 &&
          searchResult.searchQueries.length > 0
        ) {
          finalSources = [
            {
              id: 1,
              title: "Web Search Results",
              url: "#",
              snippet: "AI used real-time web search to generate factual hooks",
            },
          ];
        }

        setSearchResults({
          queries: searchResult.searchQueries,
          summary: searchResult.searchResults,
          sources: finalSources,
        });
      }

      toast({
        title: isUsingSearch
          ? "Search-Powered Hooks Generated! 🔍"
          : "Hooks Generated!",
        description: isUsingSearch
          ? `Generated ${hooksWithIds.length} fact-based hooks using real-time search data.`
          : `Generated ${hooksWithIds.length} unique content hooks.`,
      });
    } catch (error) {
      console.error("Error generating hooks:", error);
      toast({
        title: isUsingSearch
          ? "Search-Powered Generation Failed"
          : "Hook Generation Failed",
        description: "Failed to generate hooks. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (isUsingSearch) {
        setIsGeneratingWithSearch(false);
      } else {
        setIsGeneratingHooks(false);
      }
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: "Copied to clipboard!",
        description: "Hook has been copied to your clipboard.",
      });
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Please try selecting and copying the text manually.",
        variant: "destructive",
      });
    }
  };

  const handleLikeHook = async (hook: Hook) => {
    if (!creatorProfile) return;

    try {
      const isCurrentlyLiked = likedHooks.has(hook.text);

      if (isCurrentlyLiked) {
        // Unlike the hook
        await unlikeHookMutation({
          creatorId: creatorProfile._id,
          hookText: hook.text,
        });
        setLikedHooks((prev) => {
          const newSet = new Set(prev);
          newSet.delete(hook.text);
          return newSet;
        });
        toast({
          title: "Hook unliked",
          description: "Removed from your liked hooks.",
        });
      } else {
        // Like the hook
        await likeHookMutation({
          creatorId: creatorProfile._id,
          hookText: hook.text,
          hookCategory: hook.category,
          hookReasoning: hook.reasoning,
          potentialPaths: hook.potentialPaths,
          originalDirection: customPrompt || undefined,
        });
        setLikedHooks((prev) => new Set(prev).add(hook.text));

        // Remove the hook from displayed hooks and add a new one from the queue
        setDisplayedHooks((prev) => prev.filter((h) => h.id !== hook.id));

        // Add a new hook from the queue with a slight delay for better visual flow
        setTimeout(() => {
          if (remainingHooks.length > 0) {
            const nextHook = remainingHooks[0];
            setRemainingHooks((prev) => prev.slice(1));
            setDisplayedHooks((prev) => [...prev, nextHook]);
          }
          // Note: No need to manually check for generating more hooks - the useEffect will handle it automatically
        }, 200); // Small delay for better visual timing

        toast({
          title: "Hook liked! 👍",
          description:
            "Added to your liked hooks. This will help improve your future suggestions.",
        });
      }
    } catch (error) {
      console.error("Error liking/unliking hook:", error);
      toast({
        title: "Error",
        description: "Failed to update hook preference. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMarkAsFilmed = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      await markAsFilmedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });
      setFilmedHooks((prev) => new Set(prev).add(hookText));
      toast({
        title: "Hook marked as filmed! 🎬",
        description: "Moved to your filmed hooks.",
      });
    } catch (error) {
      console.error("Error marking hook as filmed:", error);
      toast({
        title: "Error",
        description: "Failed to mark hook as filmed. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleUnmarkAsFilmed = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      await unmarkAsFilmedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });
      setFilmedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });
      toast({
        title: "Hook unmarked as filmed",
        description: "Moved back to liked hooks.",
      });
    } catch (error) {
      console.error("Error unmarking hook as filmed:", error);
      toast({
        title: "Error",
        description: "Failed to unmark hook as filmed. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleUnlikeFromLikedList = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      await unlikeHookMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });
      setLikedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });
      toast({
        title: "Hook removed",
        description: "Removed from your liked hooks.",
      });
    } catch (error) {
      console.error("Error removing liked hook:", error);
      toast({
        title: "Error",
        description: "Failed to remove hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleRemoveHook = async (hookId: string) => {
    // Remove the hook immediately without animation delays
    setDisplayedHooks((prev) => prev.filter((hook) => hook.id !== hookId));

    // Clear the cache so deleted hooks don't reappear on refresh
    if (selectedAccountData) {
      clearCachedHooks(selectedAccountData.id);
    }

    // Immediately add a new hook from the queue if available
    if (remainingHooks.length > 0) {
      const nextHook = remainingHooks[0];
      setRemainingHooks((prev) => prev.slice(1));
      setDisplayedHooks((prev) => [...prev, nextHook]);
    }
    // Note: The useEffect will handle auto-refilling if displayedHooks becomes empty
    // and will also trigger more generation when remainingHooks gets low
  };

  // Drag and drop handlers
  const handleMoveHookToLiked = async (hook: Hook) => {
    if (!creatorProfile) return;

    try {
      // Like the hook (same as clicking the like button)
      await likeHookMutation({
        creatorId: creatorProfile._id,
        hookText: hook.text,
        hookCategory: hook.category,
        hookReasoning: hook.reasoning,
        potentialPaths: hook.potentialPaths,
        originalDirection: customPrompt || undefined,
      });

      setLikedHooks((prev) => new Set(prev).add(hook.text));

      // Remove the hook from displayed hooks and add a new one from the queue
      setDisplayedHooks((prev) => prev.filter((h) => h.id !== hook.id));

      // Add a new hook from the queue
      setTimeout(() => {
        if (remainingHooks.length > 0) {
          const nextHook = remainingHooks[0];
          setRemainingHooks((prev) => prev.slice(1));
          setDisplayedHooks((prev) => [...prev, nextHook]);
        }
      }, 200);

      toast({
        title: "Hook moved to liked! 👍",
        description: "Hook has been moved to your liked column.",
      });
    } catch (error) {
      console.error("Error moving hook to liked:", error);
      toast({
        title: "Error",
        description: "Failed to move hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMoveHookToFilmed = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      // Mark as filmed (same as clicking the film button)
      await markAsFilmedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });

      setFilmedHooks((prev) => new Set(prev).add(hookText));

      toast({
        title: "Hook moved to filmed! 🎬",
        description: "Hook has been moved to your filmed column.",
      });
    } catch (error) {
      console.error("Error moving hook to filmed:", error);
      toast({
        title: "Error",
        description: "Failed to move hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMoveFilmedToLiked = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      // Unmark as filmed (same as clicking the unmark button)
      await unmarkAsFilmedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });

      setFilmedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });

      toast({
        title: "Hook moved back to liked! 👍",
        description: "Hook has been moved back to your liked column.",
      });
    } catch (error) {
      console.error("Error moving filmed hook to liked:", error);
      toast({
        title: "Error",
        description: "Failed to move hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMoveHookToPosted = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      // Mark as posted
      await markAsPostedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });

      setPostedHooks((prev) => new Set(prev).add(hookText));
      // Remove from filmed hooks if it was there
      setFilmedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });

      toast({
        title: "Hook moved to posted! 📱",
        description: "Hook has been moved to your posted column.",
      });
    } catch (error) {
      console.error("Error moving hook to posted:", error);
      toast({
        title: "Error",
        description: "Failed to move hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMovePostedToFilmed = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      // Unmark as posted (this will also delete analytics)
      await unmarkAsPostedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });

      setPostedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });
      // Add back to filmed hooks
      setFilmedHooks((prev) => new Set(prev).add(hookText));

      toast({
        title: "Hook moved back to filmed! 🎬",
        description:
          "Hook has been moved back to your filmed column and analytics have been removed.",
      });
    } catch (error) {
      console.error("Error moving posted hook to filmed:", error);
      toast({
        title: "Error",
        description: "Failed to move hook. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleMarkAsPosted = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      await markAsPostedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });
      setPostedHooks((prev) => new Set(prev).add(hookText));
      // Remove from filmed hooks if it was there
      setFilmedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });
      toast({
        title: "Hook marked as posted! 📱",
        description: "Moved to your posted hooks.",
      });
    } catch (error) {
      console.error("Error marking hook as posted:", error);
      toast({
        title: "Error",
        description: "Failed to mark hook as posted. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleUnmarkAsPosted = async (hookText: string) => {
    if (!creatorProfile) return;

    try {
      await unmarkAsPostedMutation({
        creatorId: creatorProfile._id,
        hookText: hookText,
      });
      setPostedHooks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(hookText);
        return newSet;
      });
      // Add back to filmed hooks
      setFilmedHooks((prev) => new Set(prev).add(hookText));
      toast({
        title: "Hook unmarked as posted",
        description: "Moved back to filmed hooks and analytics removed.",
      });
    } catch (error) {
      console.error("Error unmarking hook as posted:", error);
      toast({
        title: "Error",
        description: "Failed to unmark hook as posted. Please try again.",
        variant: "destructive",
      });
    }
  };

  const generateMoreHooks = async () => {
    if (!creatorProfile || isGeneratingHooks || isGeneratingWithSearch) return;

    // Check if we already have enough cached hooks to avoid over-generation
    if (selectedAccountData) {
      const totalCached = getCachedHooks(selectedAccountData.id)?.length || 0;
      const totalCurrentHooks = displayedHooks.length + remainingHooks.length;

      // Don't generate if we already have 20+ total hooks
      if (totalCached + totalCurrentHooks >= 20) {
        return;
      }
    }

    const isUsingSearch = isSearchEnabled && customPrompt.trim();

    try {
      if (isUsingSearch) {
        setIsGeneratingWithSearch(true);
      } else {
        setIsGeneratingHooks(true);
      }

      let result;

      if (isUsingSearch) {
        result = await generateHooksWithSearchAction({
          creatorId: creatorProfile._id,
          direction: customPrompt,
        });
      } else {
        result = await generateHooksAction({
          creatorId: creatorProfile._id,
          direction: customPrompt || undefined,
        });
      }

      const hooksWithIds = result.hooks.map(
        (
          hook: {
            text: string;
            category: string;
            reasoning: string;
            potentialPaths?: string[];
            sources?: Array<{
              id: number;
              title: string;
              url: string;
              snippet: string;
            }>;
          },
          index: number,
        ) => ({
          ...hook,
          id: `hook_${isUsingSearch ? "search_" : ""}${Date.now()}_${index}`,
        }),
      );

      // Add all new hooks to remaining hooks
      setRemainingHooks((prev) => [...prev, ...hooksWithIds]);

      // If displayedHooks is empty OR less than 5, populate it to reach 5 hooks
      // This fixes the bug where UI stays at less than 5 after generation finishes
      if (displayedHooks.length < 5) {
        const neededHooks = 5 - displayedHooks.length;
        const hooksToAdd = hooksWithIds.slice(0, neededHooks);
        const hooksToKeep = hooksWithIds.slice(neededHooks);

        setDisplayedHooks((prev) => [...prev, ...hooksToAdd]);
        setRemainingHooks((prev) => [...hooksToKeep, ...prev]);
      }

      // Update search results if using search
      if (isUsingSearch && "searchQueries" in result) {
        const searchResult = result as {
          hooks: Array<{
            text: string;
            category: string;
            reasoning: string;
            potentialPaths: string[];
            sources?: Array<{
              id: number;
              title: string;
              url: string;
              snippet: string;
            }>;
          }>;
          searchQueries: string[];
          searchResults: string;
          sources: Array<{
            id: number;
            title: string;
            url: string;
            snippet: string;
          }>;
        };
        // If no sources are returned but we have search queries, create placeholder sources
        let finalSources = searchResult.sources || [];
        if (
          finalSources.length === 0 &&
          searchResult.searchQueries.length > 0
        ) {
          finalSources = [
            {
              id: 1,
              title: "Web Search Results",
              url: "#",
              snippet: "AI used real-time web search to generate factual hooks",
            },
          ];
        }

        setSearchResults({
          queries: searchResult.searchQueries,
          summary: searchResult.searchResults,
          sources: finalSources,
        });
      } else if (!isUsingSearch) {
        // Clear search results if not using search
        setSearchResults(null);

        // Update cache with the new hooks appended to existing ones
        if (selectedAccountData) {
          const existingCache = getCachedHooks(selectedAccountData.id) || [];
          // Only add hooks that aren't already in the cache (dedupe by text)
          const existingTexts = new Set(existingCache.map((h) => h.text));
          const newUniqueHooks = hooksWithIds.filter(
            (h) => !existingTexts.has(h.text),
          );
          const allHooks = [...existingCache, ...newUniqueHooks];
          // Keep only the most recent 50 hooks to prevent cache from growing too large
          const trimmedHooks = allHooks.slice(-50);
          setCachedHooks(selectedAccountData.id, trimmedHooks);

          // Continue generating until we have 20 total hooks
          const totalCurrentHooks =
            displayedHooks.length + remainingHooks.length + hooksWithIds.length;
          if (
            trimmedHooks.length + totalCurrentHooks < 20 &&
            !isGeneratingHooks &&
            !isGeneratingWithSearch
          ) {
            setTimeout(() => {
              // Double-check we're not generating and still need hooks
              if (!isGeneratingHooks && !isGeneratingWithSearch) {
                const currentCached =
                  getCachedHooks(selectedAccountData.id)?.length || 0;
                const currentTotal =
                  displayedHooks.length + remainingHooks.length;
                if (currentCached + currentTotal < 20) {
                  generateMoreHooks();
                }
              }
            }, 500); // Continue generating after a short delay
          }
        }
      }
    } catch (error) {
      console.error("Error generating more hooks:", error);
      // Silently fail - user can still use existing hooks
    } finally {
      if (isUsingSearch) {
        setIsGeneratingWithSearch(false);
      } else {
        setIsGeneratingHooks(false);
      }
    }
  };

  // Show message if no profile is ready
  if (
    !creatorProfile ||
    !creatorProfile.contentNiche ||
    !creatorProfile.topContentTopics ||
    !creatorProfile.contentStyle ||
    !creatorProfile.audienceAnalysis
  ) {
    return (
      <div className="w-full">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-gray-100 mb-2">
            Content Producer
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-400">
            Personalised content hooks for your social media
          </p>
        </div>

        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-8 text-center">
          <h3 className="text-xl font-semibold text-blue-900 dark:text-blue-100 mb-2">
            Profile Analysis Required
          </h3>
          <p className="text-blue-700 dark:text-blue-300 mb-4">
            You need to complete your profile analysis before generating content
            hooks.
          </p>
          <p className="text-sm text-blue-600 dark:text-blue-400">
            Click "My Profile" in the sidebar to analyze your social media
            account first.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Header */}
      <div className="text-center mb-6">
        <h1 className="text-4xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Content Producer
        </h1>
        <p className="text-lg text-gray-600 dark:text-gray-400">
          Personalised content hooks for your social media
        </p>
      </div>

      <ContentHooks
        displayedHooks={displayedHooks}
        likedHooks={likedHooks}
        filmedHooks={filmedHooks}
        postedHooks={postedHooks}
        previouslyLikedHooks={previouslyLikedHooks}
        customPrompt={customPrompt}
        isGeneratingHooks={isGeneratingHooks}
        isGeneratingWithSearch={isGeneratingWithSearch}
        isSearchEnabled={isSearchEnabled}
        searchResults={searchResults}
        creatorProfile={creatorProfile}
        onCustomPromptChange={setCustomPrompt}
        onSearchEnabledChange={setIsSearchEnabled}
        onGenerateHooks={handleGenerateHooks}
        onLikeHook={handleLikeHook}
        onUnlikeFromLikedList={handleUnlikeFromLikedList}
        onMarkAsFilmed={handleMarkAsFilmed}
        onMarkAsPosted={handleMarkAsPosted}
        onUnmarkAsFilmed={handleUnmarkAsFilmed}
        onUnmarkAsPosted={handleUnmarkAsPosted}
        onCopyToClipboard={copyToClipboard}
        onRemoveHook={handleRemoveHook}
        onUpdateDisplayedHook={(hookId, _originalText, newText) => {
          setDisplayedHooks((prev) =>
            prev.map((hook) =>
              hook.id === hookId ? { ...hook, text: newText } : hook,
            ),
          );
        }}
        onMoveHookToLiked={handleMoveHookToLiked}
        onMoveHookToFilmed={handleMoveHookToFilmed}
        onMoveHookToPosted={handleMoveHookToPosted}
        onMoveFilmedToLiked={handleMoveFilmedToLiked}
        onMovePostedToFilmed={handleMovePostedToFilmed}
      />
    </div>
  );
}
