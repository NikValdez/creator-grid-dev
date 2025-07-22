"use node";

import {
  GoogleGenAI,
  createPartFromUri,
  createUserContent,
} from "@google/genai";
import { api, internal } from "./_generated/api";

import { ConvexError } from "convex/values";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";

export const rerun_ai_review_for_campaign_videos = internalAction({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const videos = await ctx.runQuery(internal.videos.getVideosByCampaignId, {
      campaignId: args.campaignId,
    });

    let delayMs = 0;
    for (const video of videos) {
      if (video.status === "ai_reviewing") {
        await ctx.scheduler.runAfter(delayMs, internal.node.ai_reviewVideo, {
          url: video.url,
          creatorId: video.creatorId,
        });
        delayMs += 180000; // Add 3 minutes delay for each subsequent video
      }
    }
  },
});

export const ai_reviewVideo = internalAction({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: args.url,
        creatorId: args.creatorId,
      },
    );

    if (!existingVideo) {
      throw new ConvexError("Video not found");
    }

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignByContractId,
      {
        contractId: existingVideo.contractId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    let videoFile = null;

    if (existingVideo.downloadUrl) {
      videoFile = existingVideo.downloadUrl;
    } else {
      const downloadUrl = await ctx.runAction(api.socials.getDownloadUrl, {
        contractVideoId: existingVideo._id,
        url: existingVideo.url,
      });
      videoFile = downloadUrl;
    }

    if (videoFile) {
      // Download the video from the URL first
      const response = await fetch(videoFile);
      if (!response.ok) {
        throw new ConvexError(`Failed to download video: ${response.status}`);
      }

      const videoBuffer = await response.arrayBuffer();
      const videoBlob = new Blob([videoBuffer], { type: "video/mp4" });

      const myfile = await ai.files.upload({
        file: videoBlob,
        config: { mimeType: "video/mp4" },
      });

      if (!myfile.uri || !myfile.mimeType) {
        throw new ConvexError("Failed to upload file");
      }

      // Wait for the file to be processed and become ACTIVE
      let fileStatus = myfile;
      let attempts = 0;
      const maxAttempts = 30; // Wait up to 30 seconds

      if (!myfile.name) {
        throw new ConvexError("File upload did not return a valid name");
      }

      while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
        fileStatus = await ai.files.get({ name: myfile.name });
        attempts++;

        if (fileStatus.state === "FAILED") {
          throw new ConvexError("File processing failed");
        }
      }

      if (fileStatus.state !== "ACTIVE") {
        throw new ConvexError("File processing timed out");
      }

      const genResponse = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: createUserContent([
          createPartFromUri(myfile.uri, myfile.mimeType),
          `This video has been submitted by a creator for ${campaign.app.name} marketing campaign. ${campaign.app.name} is an app which describes itself as ${campaign.app.description}
The creator was given these instructions for what they must include in the video in order to get paid: ${campaign.validationRequirements}\n
Based on these instructions, please review the video and determine if the creator has met the requirements.
If they have, please return "APPROVED". If they have not, please return "REJECTED" and provide a reason why AND what they need to do to fix it.`,
        ]),
      });

      if (!genResponse.text) {
        throw new ConvexError("Failed to generate content");
      }

      await ctx.runMutation(internal.videos.createUpdateVideoStats, {
        url: existingVideo.url,
        creatorId: existingVideo.creatorId,
        status: genResponse.text.includes("APPROVED") ? "approved" : "rejected",
        rejectionReason: genResponse.text.includes("REJECTED")
          ? genResponse.text
          : undefined,
      });
    } else {
      throw new ConvexError(`No video file found for video: ${args.url}`);
    }
  },
});

export const ai_evaluateCreatorApplication = internalAction({
  args: {
    applicationId: v.id("creatorApplications"),
  },
  handler: async (ctx, args) => {
    console.log("Starting AI evaluation for application:", args.applicationId);

    // Get the creator application
    const application = await ctx.runQuery(
      internal.applications.getCreatorApplicationInternal,
      {
        applicationId: args.applicationId,
      },
    );

    if (!application) {
      throw new ConvexError("Application not found");
    }

    console.log("Found application:", application._id);

    if (!application.campaignId) {
      throw new ConvexError("Application has no campaign ID");
    }

    // Get the campaign and its criteria
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: application.campaignId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    console.log("Found campaign:", campaign._id);

    if (!campaign.creatorCriteria || campaign.creatorCriteria.length === 0) {
      throw new ConvexError("No evaluation criteria found for this campaign");
    }

    // Get the app details
    const app = await ctx.runQuery(internal.apps.getAppInternal, {
      appId: application.appId,
    });

    if (!app) {
      throw new ConvexError("App not found");
    }

    console.log("Found app:", app._id);

    // Get the creator details
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByCreatorId,
      {
        creatorId: application.creatorId,
      },
    );

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    console.log("Found creator:", creator._id);

    if (!application.links || application.links.length === 0) {
      throw new ConvexError("No videos found in application");
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    console.log("Initialized Google AI client");

    // Download and upload all videos to Gemini
    const uploadedFiles = [];

    for (const linkId of application.links) {
      try {
        console.log("Processing video link:", linkId);

        // Get the file URL from storage
        const fileUrl = await ctx.runQuery(internal.helpers.getFileUrl, {
          storageId: linkId,
        });

        if (!fileUrl) {
          console.warn(`Could not get URL for file ${linkId}`);
          continue;
        }

        console.log("Got file URL for:", linkId);

        // Download the video
        const response = await fetch(fileUrl);
        if (!response.ok) {
          console.warn(
            `Failed to download video ${linkId}: ${response.status}`,
          );
          continue;
        }

        console.log("Downloaded video:", linkId);

        const videoBuffer = await response.arrayBuffer();
        const videoBlob = new Blob([videoBuffer], { type: "video/mp4" });

        // Upload to Gemini
        const uploadedFile = await ai.files.upload({
          file: videoBlob,
          config: { mimeType: "video/mp4" },
        });

        console.log("Uploaded video to Gemini:", linkId);

        if (!uploadedFile.uri || !uploadedFile.mimeType || !uploadedFile.name) {
          console.warn(`Failed to upload video ${linkId} to Gemini`);
          continue;
        }

        // Wait for file processing
        let fileStatus = uploadedFile;
        let attempts = 0;
        const maxAttempts = 30;

        while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          if (uploadedFile.name) {
            fileStatus = await ai.files.get({ name: uploadedFile.name });
          } else {
            break;
          }
          attempts++;

          if (fileStatus.state === "FAILED") {
            console.warn(`File processing failed for ${linkId}`);
            break;
          }
        }

        if (fileStatus.state === "ACTIVE") {
          uploadedFiles.push(uploadedFile);
          console.log("Successfully processed video:", linkId);
        }
      } catch (error) {
        console.warn(`Error processing video ${linkId}:`, error);
      }
    }

    if (uploadedFiles.length === 0) {
      throw new ConvexError("No videos could be processed");
    }

    console.log("Successfully processed", uploadedFiles.length, "videos");

    // Build the evaluation criteria text
    const criteriaText = campaign.creatorCriteria
      .map((criterion, index) => {
        const weight = criterion.weight
          ? ` (Weight: ${criterion.weight}%)`
          : "";
        return `${index + 1}. ${criterion.title}${weight}: ${criterion.description}`;
      })
      .join("\n");

    // Build the content parts for Gemini
    const contentParts = [];

    // Add all videos first
    uploadedFiles.forEach((file) => {
      if (file.uri && file.mimeType) {
        contentParts.push(createPartFromUri(file.uri, file.mimeType));
      }
    });

    // Add the evaluation prompt
    const evaluationPrompt = `You are evaluating a creator application for a marketing campaign. Please analyze the submitted videos and provide a comprehensive evaluation.

CAMPAIGN DETAILS:
- App Name: ${app.name}
- App Description: ${app.description}
- Campaign Type: ${campaign.type}
- Campaign Name: ${campaign.name}
${campaign.creatorBrief ? `- Creator Brief: ${campaign.creatorBrief}` : ""}

EVALUATION CRITERIA:
${criteriaText}

APPLICATION DETAILS:
- Creator Message: ${application.message || "No message provided"}
- Number of Videos Submitted: ${uploadedFiles.length}

INSTRUCTIONS:
1. Watch all ${uploadedFiles.length} submitted videos carefully
2. Evaluate the creator against each criterion listed above
3. Consider the overall quality, creativity, and fit for the campaign
4. Provide a score out of 100 (whole numbers only)
5. Give detailed notes explaining your evaluation

RESPONSE FORMAT:
Score: [Number between 0-100]
Notes: [Detailed explanation of your evaluation, covering each criterion and overall assessment. Be specific about what you observed in the videos and how it relates to each criterion.]

Please be thorough and constructive in your evaluation.`;

    contentParts.push(evaluationPrompt);

    console.log("Sending evaluation request to Gemini");

    // Generate the evaluation using Gemini 2.5
    const genResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent(contentParts),
    });

    if (!genResponse.text) {
      throw new ConvexError("Failed to generate evaluation");
    }

    console.log("Received evaluation response from Gemini");

    // Parse the response to extract score and notes
    const responseText = genResponse.text;
    const scoreMatch = responseText.match(/Score:\s*(\d+)/i);
    const notesMatch = responseText.match(/Notes:\s*([\s\S]*)/i);

    if (!scoreMatch || !notesMatch) {
      throw new ConvexError("Failed to parse evaluation response");
    }

    const score = parseInt(scoreMatch[1], 10);
    const notes = notesMatch[1].trim();

    console.log("Parsed evaluation score:", score);

    // Validate score is between 0 and 100
    if (isNaN(score) || score < 0 || score > 100) {
      throw new ConvexError("Invalid score received from AI evaluation");
    }

    // Update the application with the AI analysis
    await ctx.runMutation(
      internal.applications.updateCreatorApplicationAiAnalysis,
      {
        applicationId: args.applicationId,
        aiAnalysis: {
          score,
          notes,
        },
      },
    );

    console.log("Updated application with AI analysis");

    // Clean up uploaded files
    for (const file of uploadedFiles) {
      try {
        if (file.name) {
          await ai.files.delete({ name: file.name });
          console.log("Deleted file from Gemini:", file.name);
        }
      } catch (error) {
        const fileName = file.name ?? "unknown";
        console.warn(`Failed to delete file ${fileName}:`, error);
      }
    }

    console.log("Completed AI evaluation process");

    return { score, notes };
  },
});
