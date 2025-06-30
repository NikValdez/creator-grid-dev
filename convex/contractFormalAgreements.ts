import { ConvexError, v } from "convex/values";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export const getFormalContractAgreement = query({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const creator = await ctx.db.get(contract.creatorId);

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder && creator?.userId !== userId) {
      throw new ConvexError("Unauthorized");
    }

    const formalAgreement = await ctx.db
      .query("contractFormalAgreements")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .first();

    return formalAgreement || null;
  },
});

export const getDocumentUrl = query({
  args: {
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.storage.getUrl(args.storageId);
  },
});

export const createFormalAgreement = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    document: v.id("_storage"),
    signatureFields: v.array(
      v.object({
        fieldId: v.string(),
        signerType: v.union(v.literal("founder"), v.literal("creator")),
        fieldType: v.union(
          v.literal("signature"),
          v.literal("date"),
          v.literal("text"),
        ),
        label: v.string(),
        position: v.object({
          x: v.number(),
          y: v.number(),
          pageNumber: v.number(),
        }),
        size: v.object({
          width: v.number(),
          height: v.number(),
        }),
        required: v.boolean(),
        placeholder: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Verify user is an app founder
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "Unauthorized: Only app founders can create formal agreements",
      );
    }

    // Check if formal agreement already exists
    const existingAgreement = await ctx.db
      .query("contractFormalAgreements")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .first();

    if (existingAgreement) {
      throw new ConvexError(
        "Formal agreement already exists for this contract",
      );
    }

    // Initialize signature progress for all fields
    const signatureProgress = args.signatureFields.map((field) => ({
      fieldId: field.fieldId,
      signerType: field.signerType,
      signerUserId: undefined,
      status: "pending" as const,
      signedAt: undefined,
      value: undefined,
    }));

    const needsFounderSignature = signatureProgress.some(
      (field) => field.signerType === "founder",
    );

    // Create the formal agreement
    const agreementId = await ctx.db.insert("contractFormalAgreements", {
      contractId: args.contractId,
      document: args.document,
      signatureFields: args.signatureFields,
      status: needsFounderSignature
        ? "pendingFounderSignature"
        : "pendingCreatorSignature",
      createdBy: userId,
      signatureProgress,
      currentSignerType: needsFounderSignature ? "founder" : "creator", // Start with founder signing
    });

    return agreementId;
  },
});

export const signDocument = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    signatures: v.array(
      v.object({
        fieldId: v.string(),
        value: v.string(), // The signature value (typed text or base64 image)
      }),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the contract and formal agreement
    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const formalAgreement = await ctx.db
      .query("contractFormalAgreements")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .first();

    if (!formalAgreement) {
      throw new ConvexError("Formal agreement not found");
    }

    // Determine user type (creator or founder)
    const creator = await ctx.db.get(contract.creatorId);
    const isCreator = creator?.userId === userId;

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isCreator && !isAppFounder) {
      throw new ConvexError("Unauthorized: User is not part of this contract");
    }

    const userType = isCreator ? "creator" : "founder";

    // Check if it's this user's turn to sign
    if (formalAgreement.currentSignerType !== userType) {
      throw new ConvexError(
        `Not your turn to sign. Waiting for ${formalAgreement.currentSignerType} signature.`,
      );
    }

    // Check if the contract is in a signable state
    if (
      !["pendingFounderSignature", "pendingCreatorSignature"].includes(
        formalAgreement.status,
      )
    ) {
      throw new ConvexError("Contract is not in a signable state");
    }

    // Validate that all provided signatures belong to the current user type
    const userFields = formalAgreement.signatureFields.filter(
      (field) => field.signerType === userType,
    );

    const userFieldIds = userFields.map((field) => field.fieldId);
    const providedFieldIds = args.signatures.map((sig) => sig.fieldId);

    // Check that all provided signatures are for fields assigned to this user
    for (const fieldId of providedFieldIds) {
      if (!userFieldIds.includes(fieldId)) {
        throw new ConvexError(
          `Field ${fieldId} is not assigned to ${userType}`,
        );
      }
    }

    // Check that all required user fields have signatures
    const pendingUserFields =
      formalAgreement.signatureProgress?.filter(
        (progress) =>
          progress.signerType === userType && progress.status === "pending",
      ) || [];

    for (const pendingField of pendingUserFields) {
      const hasSignature = args.signatures.some(
        (sig) => sig.fieldId === pendingField.fieldId,
      );
      if (!hasSignature) {
        const field = formalAgreement.signatureFields.find(
          (f) => f.fieldId === pendingField.fieldId,
        );
        throw new ConvexError(
          `Missing signature for required field: ${field?.label || pendingField.fieldId}`,
        );
      }
    }

    // Update signature progress
    const updatedSignatureProgress =
      formalAgreement.signatureProgress?.map((progress) => {
        const signature = args.signatures.find(
          (sig) => sig.fieldId === progress.fieldId,
        );

        if (signature && progress.signerType === userType) {
          return {
            ...progress,
            signerUserId: userId,
            status: "completed" as const,
            signedAt: Date.now(),
            value: signature.value,
          };
        }

        return progress;
      }) || [];

    // Determine next status and signer
    const remainingSignatures = updatedSignatureProgress.filter(
      (progress) => progress.status === "pending",
    );

    let newStatus:
      | "pendingFounderSignature"
      | "pendingCreatorSignature"
      | "signed";
    let nextSignerType: "founder" | "creator" | undefined;

    if (remainingSignatures.length === 0) {
      // All signatures complete
      newStatus = "signed";
      nextSignerType = undefined;
    } else {
      // Check what type of signatures are still needed
      const needsFounderSignature = remainingSignatures.some(
        (progress) => progress.signerType === "founder",
      );
      const needsCreatorSignature = remainingSignatures.some(
        (progress) => progress.signerType === "creator",
      );

      if (needsFounderSignature) {
        newStatus = "pendingFounderSignature";
        nextSignerType = "founder";
      } else if (needsCreatorSignature) {
        newStatus = "pendingCreatorSignature";
        nextSignerType = "creator";
      } else {
        // This shouldn't happen, but fallback to signed
        newStatus = "signed";
        nextSignerType = undefined;
      }
    }

    // Update the formal agreement
    await ctx.db.patch(formalAgreement._id, {
      signatureProgress: updatedSignatureProgress,
      status: newStatus,
      currentSignerType: nextSignerType,
    });

    // Send email notification when founder signs and it's now creator's turn
    if (userType === "founder" && newStatus === "pendingCreatorSignature") {
      await ctx.scheduler.runAfter(
        0,
        internal.contractFormalAgreements.sendContractReadyForSigningEmail,
        {
          contractId: contract._id,
        },
      );
    }

    // If all signatures are complete, generate the final signed PDF
    if (newStatus === "signed") {
      // Schedule the PDF generation as an internal action
      await ctx.scheduler.runAfter(
        0,
        internal.contractFormalAgreements.generateSignedPDF,
        {
          agreementId: formalAgreement._id,
        },
      );
    }

    return {
      success: true,
      status: newStatus,
      nextSignerType,
      completedSignatures: updatedSignatureProgress.filter(
        (p) => p.status === "completed",
      ).length,
      totalSignatures: updatedSignatureProgress.length,
    };
  },
});

export const generateSignedPDF = internalAction({
  args: {
    agreementId: v.id("contractFormalAgreements"),
  },
  handler: async (ctx, args) => {
    // Get the formal agreement using the existing query
    const agreement = await ctx.runQuery(
      internal.contractFormalAgreements.getFormalContractAgreementById,
      {
        agreementId: args.agreementId,
      },
    );

    if (!agreement) {
      throw new ConvexError("Formal agreement not found");
    }

    // Get the original PDF document URL
    const originalPdfUrl = await ctx.storage.getUrl(agreement.document);
    if (!originalPdfUrl) {
      throw new ConvexError("Could not get PDF URL");
    }

    // Fetch the original PDF
    const pdfResponse = await fetch(originalPdfUrl);
    if (!pdfResponse.ok) {
      throw new ConvexError("Failed to fetch original PDF");
    }

    const pdfBytes = await pdfResponse.arrayBuffer();
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pages = pdfDoc.getPages();

    // Get the Helvetica font
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // Add signatures to the PDF
    for (const field of agreement.signatureFields) {
      const progress = agreement.signatureProgress?.find(
        (p: { fieldId: string; status: string; value?: string }) =>
          p.fieldId === field.fieldId,
      );

      if (progress?.status === "completed" && progress.value) {
        const pageIndex = field.position.pageNumber - 1; // Convert to 0-based index
        const page = pages[pageIndex];

        if (page) {
          const { width: pageWidth, height: pageHeight } = page.getSize();

          // Convert percentage positions to actual coordinates
          const x = field.position.x * pageWidth;
          // PDF coordinates start from bottom-left, so we need to invert Y
          const y =
            pageHeight -
            field.position.y * pageHeight -
            field.size.height * pageHeight;
          const fieldWidth = field.size.width * pageWidth;
          const fieldHeight = field.size.height * pageHeight;

          // Check if this is a base64 image signature
          if (
            field.fieldType === "signature" &&
            progress.value.startsWith("data:image/")
          ) {
            try {
              // Extract the base64 data from the data URL
              const base64Data = progress.value.split(",")[1];
              const imageBytes = Uint8Array.from(atob(base64Data), (c) =>
                c.charCodeAt(0),
              );

              // Embed the image into the PDF
              let image;
              if (progress.value.includes("data:image/png")) {
                image = await pdfDoc.embedPng(imageBytes);
              } else if (
                progress.value.includes("data:image/jpeg") ||
                progress.value.includes("data:image/jpg")
              ) {
                image = await pdfDoc.embedJpg(imageBytes);
              } else {
                // Fallback: try PNG first, then JPG
                try {
                  image = await pdfDoc.embedPng(imageBytes);
                } catch {
                  image = await pdfDoc.embedJpg(imageBytes);
                }
              }

              // Calculate image dimensions while maintaining aspect ratio
              const imageAspectRatio = image.width / image.height;
              const fieldAspectRatio = fieldWidth / fieldHeight;

              let drawWidth = fieldWidth;
              let drawHeight = fieldHeight;

              if (imageAspectRatio > fieldAspectRatio) {
                // Image is wider than field, fit to width
                drawHeight = fieldWidth / imageAspectRatio;
              } else {
                // Image is taller than field, fit to height
                drawWidth = fieldHeight * imageAspectRatio;
              }

              // Center the image in the field
              const centerX = x + (fieldWidth - drawWidth) / 2;
              const centerY = y + (fieldHeight - drawHeight) / 2;

              // Draw the signature image
              page.drawImage(image, {
                x: centerX,
                y: centerY,
                width: drawWidth,
                height: drawHeight,
              });
            } catch (error) {
              console.error(
                "Failed to embed signature image, falling back to text:",
                error,
              );
              // Fallback to text if image embedding fails
              const fallbackText = "[Signature]";
              let fontSize = 12;
              const textWidth = font.widthOfTextAtSize(fallbackText, fontSize);
              if (textWidth > fieldWidth) {
                fontSize = (fieldWidth / textWidth) * fontSize;
                fontSize = Math.max(fontSize, 8);
              }

              page.drawText(fallbackText, {
                x: x,
                y: y + fieldHeight * 0.3,
                size: fontSize,
                font: font,
                color: rgb(0, 0, 0),
              });
            }
          } else {
            // Handle text fields (dates, names, etc.)
            let fontSize = 12;
            const textWidth = font.widthOfTextAtSize(progress.value, fontSize);
            if (textWidth > fieldWidth) {
              fontSize = (fieldWidth / textWidth) * fontSize;
              fontSize = Math.max(fontSize, 8); // Minimum font size
            }

            // Add the text
            page.drawText(progress.value, {
              x: x,
              y: y + fieldHeight * 0.3, // Center vertically in the field
              size: fontSize,
              font: font,
              color: rgb(0, 0, 0), // Black color
            });
          }
        }
      }
    }

    // Generate the new PDF bytes
    const signedPdfBytes = await pdfDoc.save();

    // Upload the signed PDF
    const uploadUrl = await ctx.storage.generateUploadUrl();

    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: signedPdfBytes,
    });

    if (!uploadResponse.ok) {
      throw new ConvexError("Failed to upload signed PDF");
    }

    const { storageId } = await uploadResponse.json();

    // Update the formal agreement with the new signed document
    await ctx.runMutation(
      internal.contractFormalAgreements.updateSignedDocument,
      {
        agreementId: args.agreementId,
        signedDocument: storageId,
      },
    );

    // Send contract fully signed emails to both parties
    await ctx.scheduler.runAfter(
      0,
      internal.contractFormalAgreements.sendContractFullySignedEmails,
      {
        agreementId: args.agreementId,
        signedDocumentStorageId: storageId,
      },
    );

    return { success: true, signedDocumentId: storageId };
  },
});

// Helper query to get formal agreement by ID (for internal use)
export const getFormalContractAgreementById = internalQuery({
  args: {
    agreementId: v.id("contractFormalAgreements"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.agreementId);
  },
});

// Helper mutation to replace the document with signed version (for internal use)
export const updateSignedDocument = internalMutation({
  args: {
    agreementId: v.id("contractFormalAgreements"),
    signedDocument: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.agreementId, {
      document: args.signedDocument, // Replace the original document with signed version
    });
  },
});

// Helper query to get contract data for email sending (for internal use)
export const getContractDataForEmail = internalQuery({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      return null;
    }

    const app = await ctx.db.get(contract.appId);
    const creator = await ctx.db.get(contract.creatorId);

    if (!app || !creator) {
      return null;
    }

    const creatorUser = await ctx.db.get(creator.userId);

    // Get app founders
    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    const founderEmails = [];
    for (const founder of appFounders) {
      const founderUser = await ctx.db.get(founder.userId);
      if (founderUser?.email) {
        founderEmails.push(founderUser.email);
      }
    }

    return {
      contract,
      app,
      creatorUser,
      founderEmails,
    };
  },
});

// Internal action to send contract fully signed emails to both parties
export const sendContractFullySignedEmails = internalAction({
  args: {
    agreementId: v.id("contractFormalAgreements"),
    signedDocumentStorageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    // Get the formal agreement
    const agreement = await ctx.runQuery(
      internal.contractFormalAgreements.getFormalContractAgreementById,
      {
        agreementId: args.agreementId,
      },
    );

    if (!agreement) {
      throw new ConvexError("Formal agreement not found");
    }

    // Get contract data for email
    const contractData = await ctx.runQuery(
      internal.contractFormalAgreements.getContractDataForEmail,
      {
        contractId: agreement.contractId,
      },
    );

    if (!contractData || !contractData.creatorUser?.email) {
      throw new ConvexError("Contract data or creator email not found");
    }

    const { app, creatorUser, founderEmails } = contractData;

    // Get the signed document as base64 for attachment
    const signedDocumentUrl = await ctx.storage.getUrl(
      args.signedDocumentStorageId,
    );
    let signedDocumentBase64: string | undefined;

    if (signedDocumentUrl) {
      try {
        const response = await fetch(signedDocumentUrl);
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);
          signedDocumentBase64 = btoa(
            String.fromCharCode.apply(null, Array.from(uint8Array)),
          );
        }
      } catch (error) {
        console.error("Failed to fetch signed document for attachment:", error);
      }
    }

    // Send email to creator
    await ctx.runAction(
      internal.email.templates.creatorEmail.sendContractFullySignedEmail,
      {
        email: creatorUser.email as string,
        appName: app.name,
        contractId: agreement.contractId,
        creatorName: creatorUser.name ?? "Unnamed Creator",
        signedDocumentBase64,
      },
    );

    // Send emails to all app founders
    for (const founderEmail of founderEmails) {
      await ctx.runAction(
        internal.email.templates.creatorEmail.sendContractFullySignedEmail,
        {
          email: founderEmail,
          appName: app.name,
          contractId: agreement.contractId,
          creatorName: creatorUser.name ?? "Unnamed Creator",
          signedDocumentBase64,
        },
      );
    }

    return { success: true };
  },
});

// Internal action to send contract ready for signing email to creator
export const sendContractReadyForSigningEmail = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    // Get contract data for email
    const contractData = await ctx.runQuery(
      internal.contractFormalAgreements.getContractDataForEmail,
      {
        contractId: args.contractId,
      },
    );

    if (!contractData || !contractData.creatorUser?.email) {
      throw new ConvexError("Contract data or creator email not found");
    }

    const { app, creatorUser } = contractData;

    // Send email to creator
    await ctx.runAction(
      internal.email.templates.creatorEmail.sendContractReadyForSigningEmail,
      {
        email: creatorUser.email as string,
        appName: app.name,
        contractId: args.contractId,
      },
    );

    return { success: true };
  },
});
