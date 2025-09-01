import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EditCampaignData, EditCampaignDialogProps } from "./types";
import {
  ExternalLink,
  Info,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConvexMutation, useConvexQuery } from "@convex-dev/react-query";

import { Button } from "@/components/ui/button";
import { DEMO_IDS } from "@/mock/demo";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { getTemplateBrief } from "./constants";
import { useAccount } from "@/state/useAccount";
import { useConvex } from "convex/react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

export default function EditCampaignDialog({
  open,
  onOpenChange,
  campaign,
}: EditCampaignDialogProps) {
  const { demoModeEnabled } = useAccount();

  // Check if we're in demo mode
  const isDemo =
    demoModeEnabled &&
    (campaign.appId as unknown as string) ===
      (DEMO_IDS.appId as unknown as string);

  const [formData, setFormData] = useState<EditCampaignData>({
    campaignId: campaign._id,
    name: campaign.name,
    type: campaign.type,
    isPublic: campaign.isPublic,
    applicationNotRequired: campaign.applicationNotRequired,
    allowedChannels: campaign.allowedChannels as (
      | "tiktok"
      | "youtube"
      | "instagram"
    )[],
    validationRequirements: campaign.validationRequirements || "",
    creatorBrief: campaign.creatorBrief || "",
    budgetCpmMin: campaign.budgetCpmMin,
    budgetCpmMax: campaign.budgetCpmMax,
    budgetFlatFeeMin: campaign.budgetFlatFeeMin,
    budgetFlatFeeMax: campaign.budgetFlatFeeMax,
    predefinedCpm: campaign.predefinedCpm,
    videos: campaign.videos || [], // Add existing videos
    urls: campaign.urls || [], // Add existing URLs
    problemsSolved: "", // Will be populated by useEffect when appAdditionalInfo loads
    customerTestimonials: [], // Will be populated by useEffect when appAdditionalInfo loads
  });
  const [endDateInput, setEndDateInput] = useState(
    campaign.endDate
      ? new Date(campaign.endDate).toISOString().split("T")[0]
      : "",
  );
  const [showEndCampaignDialog, setShowEndCampaignDialog] = useState(false);

  // Video management state
  const [uploadedVideos, setUploadedVideos] = useState<
    Array<{
      id: string;
      name: string;
      url?: string;
      isExisting?: boolean;
    }>
  >(() => {
    // Initialize with existing videos
    const existingVideos = campaign.videos || [];
    return existingVideos.map((video: string, index: number) => ({
      id: video,
      name: video.startsWith("http")
        ? video.includes("youtube.com") || video.includes("youtu.be")
          ? "YouTube Video"
          : video.includes("vimeo.com")
            ? "Vimeo Video"
            : "External Video"
        : `Campaign Video ${index + 1}`,
      url: video.startsWith("http") ? video : undefined,
      isExisting: true,
    }));
  });
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const videoUploadRef = useRef<HTMLInputElement>(null);

  // Campaign URL management state
  const [campaignUrls, setCampaignUrls] = useState<
    Array<{
      id: string;
      url: string;
      title: string;
      isExisting?: boolean;
    }>
  >(() => {
    // Initialize with existing URLs
    const existingUrls = campaign.urls || [];
    return existingUrls.map((url, index) => ({
      id: `existing-${index}`,
      title: url.title,
      url: url.url,
      isExisting: true,
    }));
  });

  // Reset form data when dialog opens OR campaign changes
  useEffect(() => {
    setFormData({
      campaignId: campaign._id,
      name: campaign.name,
      type: campaign.type,
      isPublic: campaign.isPublic,
      applicationNotRequired: campaign.applicationNotRequired,
      allowedChannels: campaign.allowedChannels as (
        | "tiktok"
        | "youtube"
        | "instagram"
      )[],
      validationRequirements: campaign.validationRequirements || "",
      creatorBrief: campaign.creatorBrief || "",
      budgetCpmMin: campaign.budgetCpmMin,
      budgetCpmMax: campaign.budgetCpmMax,
      budgetFlatFeeMin: campaign.budgetFlatFeeMin,
      budgetFlatFeeMax: campaign.budgetFlatFeeMax,
      predefinedCpm: campaign.predefinedCpm,
      videos: campaign.videos || [],
      urls: campaign.urls || [],
      problemsSolved: "", // Will be populated by useEffect when appAdditionalInfo loads
      customerTestimonials: [], // Will be populated by useEffect when appAdditionalInfo loads
    });

    setEndDateInput(
      campaign.endDate
        ? new Date(campaign.endDate).toISOString().split("T")[0]
        : "",
    );

    // Reset uploaded videos
    const existingVideos = campaign.videos || [];
    setUploadedVideos(
      existingVideos.map((video: string, index: number) => ({
        id: video,
        name: video.startsWith("http")
          ? video.includes("youtube.com") || video.includes("youtu.be")
            ? "YouTube Video"
            : video.includes("vimeo.com")
              ? "Vimeo Video"
              : "External Video"
          : `Campaign Video ${index + 1}`,
        url: video.startsWith("http") ? video : undefined,
        isExisting: true,
      })),
    );

    // Reset campaign URLs
    const existingUrls = campaign.urls || [];
    setCampaignUrls(
      existingUrls.map((url, index) => ({
        id: `existing-${index}`,
        title: url.title,
        url: url.url,
        isExisting: true,
      })),
    );

    // Reset other dialog states
    setShowEndCampaignDialog(false);
    setIsUploadingVideo(false);
  }, [campaign, open]);

  const { toast } = useToast();

  const appAdditionalInfo = useConvexQuery(
    api.campaigns.getAppAdditionalInfo,
    isDemo ? "skip" : { appId: campaign.appId },
  );

  const updateAppAdditionalInfo = useConvexMutation(
    api.campaigns.updateAppAdditionalInfoFromForm,
  );

  // Separate debounced auto-save for USPs and testimonials
  const uspsDebounceTimeoutRef = useRef<NodeJS.Timeout>();
  const testimonialsDebounceTimeoutRef = useRef<NodeJS.Timeout>();
  const [isAutoSaving, setIsAutoSaving] = useState(false);

  const debouncedSaveUSPs = useCallback(
    async (problemsSolved: string | undefined) => {
      if (uspsDebounceTimeoutRef.current) {
        clearTimeout(uspsDebounceTimeoutRef.current);
      }

      const currentCampaignId = campaign._id; // Capture current campaign ID at the time of calling
      uspsDebounceTimeoutRef.current = setTimeout(async () => {
        try {
          // Safety check: only save if campaign hasn't changed
          if (currentCampaignId !== campaign._id) {
            console.warn(
              "USPs auto-save cancelled: campaign changed during debounce",
            );
            return;
          }

          setIsAutoSaving(true);
          await updateAppAdditionalInfo({
            appId: campaign.appId,
            problemsSolved: problemsSolved || undefined,
            // Don't include testimonials - only save USPs
          });
        } catch (error) {
          console.warn("USPs auto-save failed:", error);
        } finally {
          setIsAutoSaving(false);
        }
      }, 2000); // 2 second debounce
    },
    [updateAppAdditionalInfo, campaign.appId, campaign._id],
  );

  const debouncedSaveTestimonials = useCallback(
    async (testimonials: typeof formData.customerTestimonials) => {
      if (testimonialsDebounceTimeoutRef.current) {
        clearTimeout(testimonialsDebounceTimeoutRef.current);
      }

      const currentCampaignId = campaign._id; // Capture current campaign ID at the time of calling
      testimonialsDebounceTimeoutRef.current = setTimeout(async () => {
        try {
          // Safety check: only save if campaign hasn't changed
          if (currentCampaignId !== campaign._id) {
            console.warn(
              "Testimonials auto-save cancelled: campaign changed during debounce",
            );
            return;
          }

          setIsAutoSaving(true);
          await updateAppAdditionalInfo({
            appId: campaign.appId,
            // Don't include problemsSolved - only save testimonials
            customerTestimonials:
              testimonials && testimonials.length > 0
                ? testimonials
                : undefined,
          });
        } catch (error) {
          console.warn("Testimonials auto-save failed:", error);
        } finally {
          setIsAutoSaving(false);
        }
      }, 2000); // 2 second debounce
    },
    [updateAppAdditionalInfo, campaign.appId, campaign._id],
  );

  // Auto-save USPs when problemsSolved changes
  useEffect(() => {
    if (formData.problemsSolved !== "") {
      debouncedSaveUSPs(formData.problemsSolved);
    }
  }, [formData.problemsSolved, debouncedSaveUSPs]);

  // Auto-save testimonials when customerTestimonials change
  useEffect(() => {
    if (
      formData.customerTestimonials &&
      formData.customerTestimonials.length > 0
    ) {
      debouncedSaveTestimonials(formData.customerTestimonials);
    }
  }, [formData.customerTestimonials, debouncedSaveTestimonials]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (uspsDebounceTimeoutRef.current) {
        clearTimeout(uspsDebounceTimeoutRef.current);
      }
      if (testimonialsDebounceTimeoutRef.current) {
        clearTimeout(testimonialsDebounceTimeoutRef.current);
      }
    };
  }, []);

  // Track the last known appAdditionalInfo and campaign to detect changes
  const lastAdditionalInfoRef = useRef<Array<{
    title: string;
    description: string;
    type: "usps" | "testimonial";
  }> | null>(null);
  const lastCampaignIdRef = useRef<string | null>(null);

  // Reset form data when campaign changes (switching campaigns)
  useEffect(() => {
    const currentCampaignId = campaign._id as unknown as string;

    // If campaign has changed, clear the additional info fields
    if (
      lastCampaignIdRef.current !== null &&
      lastCampaignIdRef.current !== currentCampaignId
    ) {
      // CRITICAL: Clear any pending auto-save timeouts to prevent saving old data to new campaign
      if (uspsDebounceTimeoutRef.current) {
        clearTimeout(uspsDebounceTimeoutRef.current);
        uspsDebounceTimeoutRef.current = undefined;
      }
      if (testimonialsDebounceTimeoutRef.current) {
        clearTimeout(testimonialsDebounceTimeoutRef.current);
        testimonialsDebounceTimeoutRef.current = undefined;
      }

      setFormData((prev) => ({
        ...prev,
        problemsSolved: "",
        customerTestimonials: [],
      }));

      // Clear the refs to ensure fresh data loading
      lastAdditionalInfoRef.current = null;
    }

    // Update the ref to track current campaign
    lastCampaignIdRef.current = currentCampaignId;
  }, [campaign._id]);

  // Reset additional info fields when dialog opens to ensure clean state
  useEffect(() => {
    if (open) {
      // Clear the additional info fields when dialog opens
      setFormData((prev) => ({
        ...prev,
        problemsSolved: "",
        customerTestimonials: [],
      }));

      // Clear the refs to ensure fresh data loading
      lastAdditionalInfoRef.current = null;
    }
  }, [open]);

  // Auto-populate form fields with app additionalInfo
  useEffect(() => {
    if (appAdditionalInfo && appAdditionalInfo.length > 0) {
      // Check if appAdditionalInfo has actually changed (not just a re-render)
      const hasChanged =
        JSON.stringify(lastAdditionalInfoRef.current) !==
        JSON.stringify(appAdditionalInfo);

      // Find USPs and populate the problemsSolved field
      const uspsItems = appAdditionalInfo.filter(
        (item) => item.type === "usps",
      );

      // Update USPs if: no existing content OR appAdditionalInfo changed
      if (uspsItems.length > 0 && (!formData.problemsSolved || hasChanged)) {
        const uspsContent = uspsItems
          .map((item) => {
            // Check if description already contains HTML formatting
            if (
              item.description.includes("<") &&
              item.description.includes(">")
            ) {
              return item.description; // Already formatted as HTML
            } else {
              // Fallback to simple HTML formatting if not already formatted
              return `<h3>${item.title}</h3><p>${item.description}</p>`;
            }
          })
          .join("");

        // Only update if the content is actually different
        if (uspsContent !== formData.problemsSolved) {
          setFormData((prev) => ({ ...prev, problemsSolved: uspsContent }));
        }
      }

      // Find testimonials and populate the customerTestimonials field
      const testimonialItems = appAdditionalInfo.filter(
        (item) => item.type === "testimonial",
      );

      // Update testimonials if: no existing content OR appAdditionalInfo changed
      if (
        testimonialItems.length > 0 &&
        (!formData.customerTestimonials ||
          formData.customerTestimonials.length === 0 ||
          hasChanged)
      ) {
        const testimonials = testimonialItems.map((item) => ({
          testimonial: item.description,
          customerName: item.title,
        }));

        // Only update if the testimonials are actually different
        const testimonialsChanged =
          JSON.stringify(testimonials) !==
          JSON.stringify(formData.customerTestimonials);
        if (testimonialsChanged) {
          setFormData((prev) => ({
            ...prev,
            customerTestimonials: testimonials,
          }));
        }
      }

      // Update the ref to track current data
      lastAdditionalInfoRef.current = appAdditionalInfo;
    } else if (appAdditionalInfo && appAdditionalInfo.length === 0) {
      // If appAdditionalInfo is empty array, clear the form fields
      const hasChanged =
        JSON.stringify(lastAdditionalInfoRef.current) !==
        JSON.stringify(appAdditionalInfo);

      if (hasChanged) {
        setFormData((prev) => ({
          ...prev,
          problemsSolved: "",
          customerTestimonials: [],
        }));
        lastAdditionalInfoRef.current = appAdditionalInfo;
      }
    }
  }, [
    appAdditionalInfo,
    formData.problemsSolved,
    formData.customerTestimonials,
  ]);

  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      // Process all uploaded files
      const newVideos = uploaded.map((upload) => {
        const uploadResponse = upload.response as { storageId: string };
        return {
          id: uploadResponse.storageId,
          name: upload.name,
          url: undefined,
          isExisting: false,
        };
      });

      const updatedVideos = [...uploadedVideos, ...newVideos];
      setUploadedVideos(updatedVideos);

      // Auto-save videos to backend immediately (preserve other existing campaign values)
      try {
        await updateCampaign({
          campaignId: formData.campaignId,
          appId: campaign.appId,
          name: campaign.name, // Use existing value, not form value
          type: campaign.type,
          isPublic: campaign.isPublic,
          applicationNotRequired: campaign.applicationNotRequired,
          allowedChannels: campaign.allowedChannels as
            | ("tiktok" | "youtube" | "instagram")[]
            | undefined,
          validationRequirements: campaign.validationRequirements,
          creatorBrief: campaign.creatorBrief,
          endDate: campaign.endDate,
          budgetCpmMin: campaign.budgetCpmMin,
          budgetCpmMax: campaign.budgetCpmMax,
          budgetFlatFeeMin: campaign.budgetFlatFeeMin,
          budgetFlatFeeMax: campaign.budgetFlatFeeMax,
          predefinedCpm: campaign.predefinedCpm,
          videos: updatedVideos.map((video) => video.url || video.id),
        });

        setIsUploadingVideo(false);
        toast({
          title: `Video${uploaded.length > 1 ? "s" : ""} uploaded and saved`,
          description:
            uploaded.length > 1
              ? `${uploaded.length} videos have been uploaded and saved automatically`
              : `${uploaded[0].name} has been uploaded and saved automatically`,
        });
      } catch (error) {
        setIsUploadingVideo(false);
        toast({
          title: "Upload successful, but save failed",
          description:
            "Videos were uploaded but couldn't be saved to the campaign",
          variant: "destructive",
        });
      }
    },
    onUploadError: () => {
      setIsUploadingVideo(false);
      toast({
        title: "Upload failed",
        description: "There was an error uploading your video(s)",
        variant: "destructive",
      });
    },
  });

  const handleVideoUpload = (files: File[]) => {
    if (files.length === 0) return;

    setIsUploadingVideo(true);
    startUpload(files);
  };

  // Campaign URL management functions
  const addCampaignUrl = () => {
    const urlId = Date.now().toString();
    setCampaignUrls((prev) => [
      ...prev,
      {
        id: urlId,
        title: "",
        url: "",
        isExisting: false,
      },
    ]);
  };

  const removeCampaignUrl = (urlId: string) => {
    setCampaignUrls((prev) => prev.filter((url) => url.id !== urlId));
  };

  const updateCampaignUrl = (
    urlId: string,
    field: "title" | "url",
    value: string,
  ) => {
    setCampaignUrls((prev) =>
      prev.map((url) => (url.id === urlId ? { ...url, [field]: value } : url)),
    );
  };

  // Testimonial management functions
  const addTestimonial = () => {
    const updatedTestimonials = [
      ...(formData.customerTestimonials || []),
      { testimonial: "", customerName: "" },
    ];
    setFormData({
      ...formData,
      customerTestimonials: updatedTestimonials,
    });

    // Trigger immediate auto-save when testimonial is added
    debouncedSaveTestimonials(updatedTestimonials);
  };

  const removeTestimonial = (index: number) => {
    const updatedTestimonials = formData.customerTestimonials?.filter(
      (_, i) => i !== index,
    );
    const newFormData = {
      ...formData,
      customerTestimonials: updatedTestimonials,
    };
    setFormData(newFormData);

    // Trigger immediate auto-save when testimonial is removed
    debouncedSaveTestimonials(updatedTestimonials);
  };

  const updateTestimonial = (
    index: number,
    field: "testimonial" | "customerName",
    value: string,
  ) => {
    const updatedTestimonials = formData.customerTestimonials?.map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    );
    setFormData({
      ...formData,
      customerTestimonials: updatedTestimonials,
    });
  };

  const { mutateAsync: updateCampaign, isPending: isUpdating } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.createUpdateCampaign),
  });

  const { mutateAsync: endCampaign, isPending: isEnding } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.endCampaign),
  });

  const { mutateAsync: deleteCampaignVideo } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.deleteCampaignVideo),
  });

  const convex = useConvex();

  const viewVideo = async (videoId: string, videoUrl?: string) => {
    try {
      if (videoUrl) {
        // It's an external URL, open directly
        window.open(videoUrl, "_blank");
      } else {
        // It's a storage ID, get the URL from the backend
        const url = await convex.query(
          api.creator_internal_videos.getAttachmentUrl,
          {
            storageId: videoId as Id<"_storage">,
          },
        );

        if (url) {
          window.open(url, "_blank");
        } else {
          toast({
            title: "Unable to view video",
            description: "Could not get video URL",
            variant: "destructive",
          });
        }
      }
    } catch (error) {
      toast({
        title: "Error opening video",
        description: "There was an error trying to view the video",
        variant: "destructive",
      });
    }
  };

  const removeVideo = async (videoId: string) => {
    try {
      // Use the new mutation to properly delete from storage
      await deleteCampaignVideo({
        campaignId: formData.campaignId,
        videoId: videoId,
      });

      // Update local state
      const updatedVideos = uploadedVideos.filter(
        (video) => video.id !== videoId,
      );
      setUploadedVideos(updatedVideos);

      toast({
        title: "Video removed and deleted",
        description: "Video has been removed from the campaign.",
      });
    } catch (error) {
      toast({
        title: "Remove failed",
        description: "Couldn't remove video from the campaign",
        variant: "destructive",
      });
    }
  };

  const addVideoUrl = async () => {
    const url = prompt("Enter video URL:");
    if (url && url.trim()) {
      const videoId = Date.now().toString();
      const newVideo = {
        id: videoId,
        name:
          url.includes("youtube.com") || url.includes("youtu.be")
            ? "YouTube Video"
            : url.includes("vimeo.com")
              ? "Vimeo Video"
              : "External Video",
        url: url.trim(),
        isExisting: false,
      };

      const updatedVideos = [...uploadedVideos, newVideo];
      setUploadedVideos(updatedVideos);

      // Auto-save videos to backend immediately (preserve other existing campaign values)
      try {
        await updateCampaign({
          campaignId: formData.campaignId,
          appId: campaign.appId,
          name: campaign.name, // Use existing value, not form value
          type: campaign.type,
          isPublic: campaign.isPublic,
          applicationNotRequired: campaign.applicationNotRequired,
          allowedChannels: campaign.allowedChannels as
            | ("tiktok" | "youtube" | "instagram")[]
            | undefined,
          validationRequirements: campaign.validationRequirements,
          creatorBrief: campaign.creatorBrief,
          endDate: campaign.endDate,
          budgetCpmMin: campaign.budgetCpmMin,
          budgetCpmMax: campaign.budgetCpmMax,
          budgetFlatFeeMin: campaign.budgetFlatFeeMin,
          budgetFlatFeeMax: campaign.budgetFlatFeeMax,
          predefinedCpm: campaign.predefinedCpm,
          videos: updatedVideos.map((video) => video.url || video.id),
        });

        toast({
          title: "Video URL added and saved",
          description: "Video URL has been added to the campaign automatically",
        });
      } catch (error) {
        toast({
          title: "Add failed",
          description: "Couldn't add video URL to the campaign",
          variant: "destructive",
        });
        // Revert the state change on error
        setUploadedVideos(uploadedVideos);
      }
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast({
        title: "Error",
        description: "Campaign name is required.",
        variant: "destructive",
      });
      return;
    }

    // Challenge campaign specific validations
    if (formData.type === "challenge") {
      if (!formData.predefinedCpm || formData.predefinedCpm <= 0) {
        toast({
          title: "Error",
          description: "CPM reward is required for challenge campaigns.",
          variant: "destructive",
        });
        return;
      }

      if (!formData.validationRequirements?.trim()) {
        toast({
          title: "Error",
          description:
            "Post validation requirements are required for challenge campaigns.",
          variant: "destructive",
        });
        return;
      }
    }

    // Validate budget ranges if provided
    if (
      formData.budgetCpmMin !== undefined &&
      formData.budgetCpmMax !== undefined &&
      formData.budgetCpmMin > formData.budgetCpmMax
    ) {
      toast({
        title: "Error",
        description:
          "Minimum CPM budget cannot be higher than maximum CPM budget.",
        variant: "destructive",
      });
      return;
    }

    if (
      formData.budgetFlatFeeMin !== undefined &&
      formData.budgetFlatFeeMax !== undefined &&
      formData.budgetFlatFeeMin > formData.budgetFlatFeeMax
    ) {
      toast({
        title: "Error",
        description:
          "Minimum flat fee budget cannot be higher than maximum flat fee budget.",
        variant: "destructive",
      });
      return;
    }

    try {
      const campaignData = {
        campaignId: formData.campaignId,
        appId: campaign.appId,
        name: formData.name.trim(),
        type: formData.type,
        isPublic: formData.isPublic,
        applicationNotRequired: formData.applicationNotRequired,
        allowedChannels: formData.allowedChannels,
        validationRequirements: formData.validationRequirements,
        creatorBrief: formData.creatorBrief?.trim() || undefined,
        endDate: endDateInput ? new Date(endDateInput).getTime() : undefined,
        budgetCpmMin: formData.budgetCpmMin,
        budgetCpmMax: formData.budgetCpmMax,
        budgetFlatFeeMin: formData.budgetFlatFeeMin,
        budgetFlatFeeMax: formData.budgetFlatFeeMax,
        predefinedCpm: formData.predefinedCpm,
        // Videos are auto-saved, so we don't need to include them in manual updates
        // videos field will be preserved as-is from the last auto-save
        urls: campaignUrls.map((url) => ({
          url: url.url,
          title: url.title,
        })),
      };

      console.log(campaignData);

      await updateCampaign(campaignData);

      toast({
        title: "Campaign updated!",
        description: `${formData.name} has been updated successfully.`,
      });

      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update campaign. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleEndCampaign = async () => {
    try {
      await endCampaign({ campaignId: campaign._id });

      toast({
        title: "Campaign ended!",
        description: `${campaign.name} has been ended successfully.`,
      });

      setShowEndCampaignDialog(false);
      onOpenChange(false);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to end campaign. Please try again.";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Campaign</DialogTitle>
            <DialogDescription>
              Update your campaign details or end the campaign.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdate} className="space-y-6">
            {/* Campaign Name */}
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-medium">
                Campaign Name *
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="Enter campaign name"
                required
              />
            </div>

            {/* Marketing Videos Section */}
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Marketing Videos (Optional)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Manage videos that help creators understand your app - app
                  demos, founder introductions, explainer videos, etc.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-6">
                  {isUploadingVideo ? (
                    <>
                      <Loader2 className="mb-2 h-8 w-8 animate-spin text-primary/60" />
                      <p className="mb-1 text-sm font-medium">
                        Uploading video...
                      </p>
                      <p className="text-xs text-primary/60">
                        Please wait while we process your video
                      </p>
                    </>
                  ) : (
                    <>
                      <Upload className="mb-2 h-8 w-8 text-primary/60" />
                      <p className="mb-1 text-sm font-medium">
                        Add more marketing videos
                      </p>
                      <p className="mb-4 text-xs text-primary/60">
                        Drag and drop or click to select video files (multiple
                        files supported)
                      </p>
                      <div className="flex gap-2">
                        <input
                          ref={videoUploadRef}
                          type="file"
                          accept="video/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            handleVideoUpload(files);
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => videoUploadRef.current?.click()}
                          disabled={isUploadingVideo}
                        >
                          Upload Videos
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={addVideoUrl}
                          disabled={isUploadingVideo}
                        >
                          Add Video URL
                        </Button>
                      </div>
                    </>
                  )}
                </div>

                {/* Display uploaded videos */}
                {uploadedVideos.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-sm font-medium">Marketing Videos:</h5>
                    {uploadedVideos.map((video) => (
                      <div
                        key={video.id}
                        className="flex items-center justify-between p-3 bg-muted rounded-lg"
                      >
                        <div
                          className="flex items-center gap-2 cursor-pointer hover:bg-muted/80 rounded p-1 -m-1 flex-1"
                          onClick={() => viewVideo(video.id, video.url)}
                        >
                          <div className="h-8 w-8 bg-blue-100 dark:bg-blue-900/20 rounded flex items-center justify-center">
                            <span className="text-xs text-blue-600 dark:text-blue-400">
                              📹
                            </span>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">
                                {video.name}
                              </span>
                              <ExternalLink className="h-3 w-3 text-muted-foreground" />
                            </div>
                            {video.url && (
                              <p className="text-xs text-muted-foreground">
                                External URL
                              </p>
                            )}
                            {video.isExisting && (
                              <p className="text-xs text-green-600 dark:text-green-400">
                                Current video
                              </p>
                            )}
                            <p className="text-xs text-blue-600 dark:text-blue-400">
                              Click to view video
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeVideo(video.id)}
                          className="text-red-500 hover:text-red-700 ml-2"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-start space-x-2 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                <Info className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-blue-700 dark:text-blue-300">
                  <p className="font-medium mb-1">Video Management:</p>
                  <ul className="space-y-0.5">
                    <li>
                      • <strong>Videos auto-save</strong> - no need to click
                      "Update Campaign"
                    </li>
                    <li>• Add new videos or remove existing ones</li>
                    <li>• Changes will be visible to creators immediately</li>
                    <li>
                      • Removing videos won't affect existing partnerships
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Campaign URLs Section */}
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Useful Links (Optional)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Add helpful links that creators can access - TestFlight links,
                  demo pages, documentation, link to drive with b-roll footage,
                  etc.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addCampaignUrl}
                    className="flex items-center gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    Add Link
                  </Button>
                </div>

                {/* Display campaign URLs */}
                {campaignUrls.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-sm font-medium">Useful Links:</h5>
                    {campaignUrls.map((urlItem) => (
                      <div
                        key={urlItem.id}
                        className="flex items-center justify-between p-3 bg-muted rounded-lg"
                      >
                        <div className="flex items-center gap-2 flex-1">
                          <div className="h-8 w-8 bg-green-100 dark:bg-green-900/20 rounded flex items-center justify-center">
                            <span className="text-xs text-green-600 dark:text-green-400">
                              🔗
                            </span>
                          </div>
                          <div className="flex-1 space-y-1">
                            <Input
                              value={urlItem.title}
                              onChange={(e) =>
                                updateCampaignUrl(
                                  urlItem.id,
                                  "title",
                                  e.target.value,
                                )
                              }
                              placeholder="Link title"
                              className="text-sm font-medium"
                            />
                            <Input
                              value={urlItem.url}
                              onChange={(e) =>
                                updateCampaignUrl(
                                  urlItem.id,
                                  "url",
                                  e.target.value,
                                )
                              }
                              placeholder="https://..."
                              className="text-xs"
                            />
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeCampaignUrl(urlItem.id)}
                          className="text-red-500 hover:text-red-700 ml-2"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Campaign Type - Read only for existing campaigns */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Campaign Type</Label>
              <Input
                value={
                  campaign.type === "CiR"
                    ? "Creator in Residence (CiR)"
                    : campaign.type === "influencer"
                      ? "Influencer Campaign"
                      : "Challenge Campaign"
                }
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                Campaign type cannot be changed after creation.
              </p>
            </div>

            {/* Creator Brief */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="creatorBrief" className="text-sm font-medium">
                  Creator Brief (Optional)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      creatorBrief: getTemplateBrief(formData.type),
                    })
                  }
                  className="text-xs"
                >
                  Use Template
                </Button>
              </div>
              <RichTextEditor
                value={formData.creatorBrief || ""}
                onChange={(value) =>
                  setFormData({ ...formData, creatorBrief: value })
                }
                placeholder="Describe what you're looking for in creators and content..."
                className="min-h-[150px] font-mono text-sm"
              />
            </div>

            {/* What Problems Does Your Product Solve */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="problemsSolved" className="text-sm font-medium">
                  What Problems Does Your Product Solve (Optional)
                </Label>
                {isAutoSaving && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Auto-saving...
                  </div>
                )}
              </div>
              <RichTextEditor
                value={formData.problemsSolved || ""}
                onChange={(value) =>
                  setFormData({ ...formData, problemsSolved: value })
                }
                placeholder="Describe the key problems your product solves for users..."
                className="min-h-[100px]"
              />
              <p className="text-xs text-muted-foreground">
                Help creators understand the value proposition of your product
                and what pain points it addresses for users.
              </p>
            </div>

            {/* Customer Testimonials */}
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">
                    Customer Testimonials (Optional)
                  </Label>
                  {isAutoSaving && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Auto-saving...
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Add customer testimonials to provide social proof. Each
                  testimonial should include the customer's feedback and their
                  name.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addTestimonial}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Testimonial
                </Button>
              </div>

              {formData.customerTestimonials &&
                formData.customerTestimonials.length > 0 && (
                  <div className="space-y-3">
                    {formData.customerTestimonials.map((testimonial, index) => (
                      <div
                        key={index}
                        className="p-4 border rounded-lg space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-medium">
                            Testimonial {index + 1}
                          </Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeTestimonial(index)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-xs text-muted-foreground">
                            Customer Feedback *
                          </Label>
                          <RichTextEditor
                            value={testimonial.testimonial}
                            onChange={(value) =>
                              updateTestimonial(index, "testimonial", value)
                            }
                            placeholder="e.g., 'This app completely transformed how I manage my daily tasks. I can't imagine working without it!'"
                            className="w-full min-h-[80px]"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-xs text-muted-foreground">
                            Customer Name *
                          </Label>
                          <Input
                            type="text"
                            value={testimonial.customerName}
                            onChange={(e) =>
                              updateTestimonial(
                                index,
                                "customerName",
                                e.target.value,
                              )
                            }
                            placeholder="e.g., Sarah Johnson, Marketing Manager"
                            className="w-full"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              <div className="flex items-start space-x-2 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                <Info className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-green-700 dark:text-green-300">
                  <p className="font-medium mb-1">Testimonial Tips:</p>
                  <ul className="space-y-0.5">
                    <li>
                      • Include specific benefits or results customers
                      experienced
                    </li>
                    <li>• Use authentic, conversational language</li>
                    <li>
                      • Include customer's name and role/title if possible
                    </li>
                    <li>• Keep testimonials concise but impactful</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Post Validation Requirements - Only for challenge campaigns */}
            {formData.type === "challenge" && (
              <div className="space-y-2">
                <Label
                  htmlFor="validationRequirements"
                  className="text-sm font-medium"
                >
                  Post Validation Requirements *
                </Label>
                <Textarea
                  id="validationRequirements"
                  value={formData.validationRequirements || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      validationRequirements: e.target.value,
                    })
                  }
                  placeholder="Describe the requirements creators must meet when posting their content (e.g., hashtags, mentions, captions, etc.)..."
                  className="min-h-[100px] font-mono text-sm"
                  rows={5}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Specify what creators need to include in their posts to be
                  eligible for rewards.
                </p>
              </div>
            )}

            {/* Public/Private Toggle */}
            <div className="space-y-3">
              <Label className="text-sm font-medium">Campaign Visibility</Label>
              {formData.type === "challenge" ? (
                <Select
                  value={
                    formData.isPublic
                      ? formData.applicationNotRequired
                        ? "public"
                        : "application-only"
                      : "private"
                  }
                  onValueChange={(value: string) => {
                    if (value === "public") {
                      setFormData({
                        ...formData,
                        isPublic: true,
                        applicationNotRequired: true,
                      });
                    } else if (value === "application-only") {
                      setFormData({
                        ...formData,
                        isPublic: true,
                        applicationNotRequired: false,
                      });
                    } else {
                      setFormData({
                        ...formData,
                        isPublic: false,
                        applicationNotRequired: false,
                      });
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select visibility" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public (Open to All)</SelectItem>
                    <SelectItem value="application-only">
                      Application Only
                    </SelectItem>
                    <SelectItem value="private">Private</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <Select
                  value={formData.isPublic ? "public" : "private"}
                  onValueChange={(value: string) =>
                    setFormData({ ...formData, isPublic: value === "public" })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select visibility" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public</SelectItem>
                    <SelectItem value="private">Private</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <div className="space-y-1 text-xs text-muted-foreground">
                {formData.type === "challenge" ? (
                  <>
                    <p>
                      <strong>Public (Open to All):</strong> Anyone can
                      participate immediately without approval
                    </p>
                    <p>
                      <strong>Application Only:</strong> Visible to all, but
                      creators must apply and be approved
                    </p>
                    <p>
                      <strong>Private:</strong> Invitation-only and not visible
                      to creators
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong>Public:</strong> Can be discovered and applied to
                      by all creators
                    </p>
                    <p>
                      <strong>Private:</strong> Invitation-only and not visible
                      to creators
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* End Date */}
            <div className="space-y-2">
              <Label htmlFor="endDate" className="text-sm font-medium">
                End Date (Optional)
              </Label>
              <Input
                id="endDate"
                type="date"
                value={endDateInput}
                onChange={(e) => setEndDateInput(e.target.value)}
                min={new Date().toISOString().split("T")[0]}
              />
            </div>

            {/* Allowed Channels */}
            <div className="space-y-3">
              <Label className="text-sm font-medium">Allowed Platforms</Label>
              <p className="text-xs text-muted-foreground">
                Select which platforms creators can use for this campaign. All
                platforms are selected by default.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { key: "instagram", label: "Instagram" },
                    { key: "tiktok", label: "TikTok" },
                    { key: "youtube-shorts", label: "YouTube Shorts" },
                    { key: "youtube", label: "YouTube Long Form" },
                  ] as const
                ).map((platform) => (
                  <label
                    key={platform.key}
                    className="flex items-center space-x-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={
                        formData.allowedChannels?.includes(platform.key) ??
                        false
                      }
                      onChange={(e) => {
                        const currentChannels = formData.allowedChannels || [];
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            allowedChannels: [...currentChannels, platform.key],
                          });
                        } else {
                          setFormData({
                            ...formData,
                            allowedChannels: currentChannels.filter(
                              (channel) => channel !== platform.key,
                            ),
                          });
                        }
                      }}
                      className="rounded border-gray-300"
                    />
                    <span>{platform.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Budget Range - Only for non-challenge campaigns */}
            {formData.type !== "challenge" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Budget Range (Optional)
                  </Label>
                </div>

                {/* CPM Budget */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-blue-700 dark:text-blue-300">
                    CPM Budget (Cost Per 1,000 Views)
                  </Label>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="budgetCpmMin" className="text-sm">
                        Minimum CPM ($)
                      </Label>
                      <Input
                        id="budgetCpmMin"
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.budgetCpmMin || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            budgetCpmMin: e.target.value
                              ? parseFloat(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="budgetCpmMax" className="text-sm">
                        Maximum CPM ($)
                      </Label>
                      <Input
                        id="budgetCpmMax"
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.budgetCpmMax || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            budgetCpmMax: e.target.value
                              ? parseFloat(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </div>

                {/* Flat Fee Budget */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-green-700 dark:text-green-300">
                    Flat Fee Budget (Per Video/Content)
                  </Label>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="budgetFlatFeeMin" className="text-sm">
                        Minimum Flat Fee ($)
                      </Label>
                      <Input
                        id="budgetFlatFeeMin"
                        type="number"
                        step="1"
                        min="0"
                        value={formData.budgetFlatFeeMin || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            budgetFlatFeeMin: e.target.value
                              ? parseFloat(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="budgetFlatFeeMax" className="text-sm">
                        Maximum Flat Fee ($)
                      </Label>
                      <Input
                        id="budgetFlatFeeMax"
                        type="number"
                        step="1"
                        min="0"
                        value={formData.budgetFlatFeeMax || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            budgetFlatFeeMax: e.target.value
                              ? parseFloat(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="0"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-between pt-4">
              <Button
                type="button"
                variant="destructive"
                onClick={() => setShowEndCampaignDialog(true)}
                disabled={campaign.status === "ended"}
                className="flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                {campaign.status === "ended"
                  ? "Campaign Ended"
                  : "End Campaign"}
              </Button>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isUpdating}>
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update Campaign"
                  )}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showEndCampaignDialog}
        onOpenChange={setShowEndCampaignDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End Campaign</DialogTitle>
            <DialogDescription>
              Are you sure you want to end "{campaign.name}"? This action cannot
              be undone. All active contracts must be completed before ending a
              campaign.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => setShowEndCampaignDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleEndCampaign}
              disabled={isEnding}
            >
              {isEnding ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Ending...
                </>
              ) : (
                "End Campaign"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
