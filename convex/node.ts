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
    }
  },
});
