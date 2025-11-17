# Contract Signing Workflow

## Overview

The contract signing system enables multi-party PDF contract signing with configurable signature fields. Founders can upload a contract PDF, place signature fields at specific positions, and both parties sign sequentially. The system generates a final signed PDF with all signatures embedded.

## Signature Field Configuration

Signature fields are defined with percentage-based positioning relative to page dimensions:

```typescript
// From convex/schema.ts
signatureFields: v.array(
  v.object({
    fieldId: v.string(), // Unique identifier
    signerType: v.union(v.literal("company"), v.literal("creator")),
    fieldType: v.union(
      v.literal("signature"), // Image signature
      v.literal("date"), // Date field
      v.literal("text"), // Text input
    ),
    label: v.string(), // Display label
    position: v.object({
      x: v.number(), // X position (0-1, percentage)
      y: v.number(), // Y position (0-1, percentage)
      pageNumber: v.number(), // Page number (1-indexed)
    }),
    size: v.object({
      width: v.number(), // Width (0-1, percentage)
      height: v.number(), // Height (0-1, percentage)
    }),
    required: v.boolean(),
    placeholder: v.optional(v.string()),
  }),
);
```

**Position System**:

- `x`, `y`, `width`, `height` are percentages (0.0 to 1.0)
- `x: 0.5, y: 0.8` = 50% from left, 80% from top
- `pageNumber: 1` = First page (1-indexed)

## Database Schema

```typescript
// From convex/schema.ts
contractFormalAgreements: defineTable({
  contractId: v.id("creatorContracts"),
  document: v.id("_storage"),              // Original PDF

  signatureFields: v.array(...),           // Field configuration

  status: v.union(
    v.literal("pendingCompanySignature"),
    v.literal("pendingCreatorSignature"),
    v.literal("signed"),
    v.literal("cancelled"),
  ),

  createdBy: v.id("users"),                // Founder who created

  signatureProgress: v.array(v.object({
    fieldId: v.string(),                    // Matches signatureFields.id
    signerType: v.union(
      v.literal("company"),
      v.literal("creator")
    ),
    signerUserId: v.optional(v.id("users")),
    status: v.union(
      v.literal("pending"),
      v.literal("completed")
    ),
    signedAt: v.optional(v.number()),
    value: v.optional(v.string()),          // Base64 for signatures, text for others
  })),

  currentSignerType: v.optional(v.union(
    v.literal("company"),
    v.literal("creator")
  )),
})
```

## Creating a Formal Agreement

Founders create formal agreements by uploading a PDF and placing signature fields:

```typescript
// From convex/contractFormalAgreements.ts
export const createFormalAgreement = mutation({
  handler: async (ctx, args) => {
    // Verify user is app founder
    const isAppFounder = await verifyAppFounder(userId, contract.appId);

    // Initialize signature progress for all fields
    const signatureProgress = args.signatureFields.map((field) => ({
      fieldId: field.fieldId,
      signerType: field.signerType,
      signerUserId: undefined,
      status: "pending" as const,
      signedAt: undefined,
      value: undefined,
    }));

    // Determine initial status based on who needs to sign first
    const needsFounderSignature = signatureProgress.some(
      (field) => field.signerType === "company",
    );

    const agreementId = await ctx.db.insert("contractFormalAgreements", {
      contractId: args.contractId,
      document: args.document,
      signatureFields: args.signatureFields,
      status: needsFounderSignature
        ? "pendingCompanySignature"
        : "pendingCreatorSignature",
      createdBy: userId,
      signatureProgress,
      currentSignerType: needsFounderSignature ? "company" : "creator",
    });

    return agreementId;
  },
});
```

**Initial Status Logic**:

- If any field requires company signature → `pendingCompanySignature`
- Otherwise → `pendingCreatorSignature`

## Signing Process

### Signing a Document

```typescript
// From convex/contractFormalAgreements.ts
export const signDocument = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    signatures: v.array(
      v.object({
        fieldId: v.string(),
        value: v.string(), // Base64 image or text
      }),
    ),
  },
  handler: async (ctx, args) => {
    // 1. Verify it's the user's turn to sign
    if (formalAgreement.currentSignerType !== userType) {
      throw new Error("Not your turn to sign");
    }

    // 2. Validate all required fields are provided
    const userFields = formalAgreement.signatureFields.filter(
      (field) => field.signerType === userType,
    );

    for (const pendingField of pendingUserFields) {
      const hasSignature = args.signatures.some(
        (sig) => sig.fieldId === pendingField.fieldId,
      );
      if (!hasSignature) {
        throw new Error(`Missing signature for required field: ${field.label}`);
      }
    }

    // 3. Update signature progress
    const updatedSignatureProgress = formalAgreement.signatureProgress.map(
      (progress) => {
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
      },
    );

    // 4. Determine next status
    const remainingSignatures = updatedSignatureProgress.filter(
      (progress) => progress.status === "pending",
    );

    let newStatus:
      | "pendingCompanySignature"
      | "pendingCreatorSignature"
      | "signed";
    let nextSignerType: "company" | "creator" | undefined;

    if (remainingSignatures.length === 0) {
      newStatus = "signed";
      nextSignerType = undefined;
    } else {
      const needsFounderSignature = remainingSignatures.some(
        (p) => p.signerType === "company",
      );
      const needsCreatorSignature = remainingSignatures.some(
        (p) => p.signerType === "creator",
      );

      if (needsFounderSignature) {
        newStatus = "pendingCompanySignature";
        nextSignerType = "company";
      } else if (needsCreatorSignature) {
        newStatus = "pendingCreatorSignature";
        nextSignerType = "creator";
      } else {
        newStatus = "signed";
        nextSignerType = undefined;
      }
    }

    // 5. Update agreement
    await ctx.db.patch(formalAgreement._id, {
      signatureProgress: updatedSignatureProgress,
      status: newStatus,
      currentSignerType: nextSignerType,
    });

    // 6. If all signatures complete, generate signed PDF
    if (newStatus === "signed") {
      await ctx.scheduler.runAfter(
        0,
        internal.contractFormalAgreements.generateSignedPDF,
        { agreementId: formalAgreement._id },
      );
    }

    return { success: true, status: newStatus, nextSignerType };
  },
});
```

**Signing Flow**:

1. User provides signatures for all their required fields
2. System validates all required fields are present
3. Updates `signatureProgress` with completed signatures
4. Determines next signer (or "signed" if complete)
5. Updates `currentSignerType` to next signer
6. If complete, schedules PDF generation

## PDF Generation

The signed PDF is generated by embedding signatures into the original PDF:

```typescript
// From convex/contractFormalAgreements.ts
export const generateSignedPDF = internalAction({
  handler: async (ctx, args) => {
    // 1. Load original PDF
    const originalPdfUrl = await ctx.storage.getUrl(agreement.document);
    const pdfResponse = await fetch(originalPdfUrl);
    const pdfBytes = await pdfResponse.arrayBuffer();
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pages = pdfDoc.getPages();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // 2. Add signatures to PDF
    for (const field of agreement.signatureFields) {
      const progress = agreement.signatureProgress.find(
        (p) => p.fieldId === field.fieldId,
      );

      if (progress?.status === "completed" && progress.value) {
        const pageIndex = field.position.pageNumber - 1; // 0-based
        const page = pages[pageIndex];

        const { width: pageWidth, height: pageHeight } = page.getSize();

        // Convert percentage positions to coordinates
        const x = field.position.x * pageWidth;
        // PDF coordinates start from bottom-left, invert Y
        const y =
          pageHeight -
          field.position.y * pageHeight -
          field.size.height * pageHeight;
        const fieldWidth = field.size.width * pageWidth;
        const fieldHeight = field.size.height * pageHeight;

        // 3. Handle signature images
        if (
          field.fieldType === "signature" &&
          progress.value.startsWith("data:image/")
        ) {
          // Extract base64 data
          const base64Data = progress.value.split(",")[1];
          const imageBytes = Uint8Array.from(atob(base64Data), (c) =>
            c.charCodeAt(0),
          );

          // Embed image (PNG or JPG)
          let image;
          if (progress.value.includes("data:image/png")) {
            image = await pdfDoc.embedPng(imageBytes);
          } else {
            image = await pdfDoc.embedJpg(imageBytes);
          }

          // Calculate dimensions maintaining aspect ratio
          const imageAspectRatio = image.width / image.height;
          const fieldAspectRatio = fieldWidth / fieldHeight;

          let drawWidth = fieldWidth;
          let drawHeight = fieldHeight;

          if (imageAspectRatio > fieldAspectRatio) {
            drawHeight = fieldWidth / imageAspectRatio;
          } else {
            drawWidth = fieldHeight * imageAspectRatio;
          }

          // Center image in field
          const centerX = x + (fieldWidth - drawWidth) / 2;
          const centerY = y + (fieldHeight - drawHeight) / 2;

          page.drawImage(image, {
            x: centerX,
            y: centerY,
            width: drawWidth,
            height: drawHeight,
          });
        } else {
          // 4. Handle text fields (dates, names)
          let fontSize = 12;
          const textWidth = font.widthOfTextAtSize(progress.value, fontSize);
          if (textWidth > fieldWidth) {
            fontSize = (fieldWidth / textWidth) * fontSize;
            fontSize = Math.max(fontSize, 8); // Minimum size
          }

          page.drawText(progress.value, {
            x: x,
            y: y + fieldHeight * 0.3, // Center vertically
            size: fontSize,
            font: font,
            color: rgb(0, 0, 0),
          });
        }
      }
    }

    // 5. Save and upload signed PDF
    const signedPdfBytes = await pdfDoc.save();
    const uploadUrl = await ctx.storage.generateUploadUrl();
    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: signedPdfBytes,
    });

    const { storageId } = await uploadResponse.json();

    // 6. Replace original document with signed version
    await updateSignedDocument({
      agreementId: args.agreementId,
      signedDocument: storageId,
    });

    return { success: true, signedDocumentId: storageId };
  },
});
```

**PDF Coordinate System**:

- PDF coordinates start from **bottom-left** (0,0)
- Frontend uses **top-left** (0,0)
- Y coordinate must be inverted: `y = pageHeight - (yPercent * pageHeight) - fieldHeight`

## Frontend Signature Field Placement

The frontend allows founders to place signature fields by clicking on the PDF:

```typescript
// From src/components/Partnership/FormalContract/DocumentViewer.tsx
const addSignatureField = (e: React.MouseEvent, pageNumber: number) => {
  const pageRef = pageRefs.current[pageNumber];
  const pageRect = pageRef.getBoundingClientRect();
  const clickX = e.clientX - pageRect.left;
  const clickY = e.clientY - pageRect.top;

  // Convert to percentage of page dimensions
  const fieldWidth = 0.2; // 20% of page width
  const fieldHeight = 0.08; // 8% of page height

  const x = Math.max(0, Math.min(1.0 - fieldWidth, clickX / pageRect.width));
  const y = Math.max(0, Math.min(1.0 - fieldHeight, clickY / pageRect.height));

  const newField: SignatureField = {
    fieldId: `field_${Date.now()}`,
    signerType: selectedSignerType,
    fieldType: selectedFieldType,
    label: `${selectedSignerType} ${selectedFieldType}`,
    position: { x, y, pageNumber },
    size: { width: fieldWidth, height: fieldHeight },
    required: true,
  };

  onSignatureFieldsChange([...signatureFields, newField]);
};
```

**Field Rendering**:

```typescript
// Render signature field overlays on PDF
{existingAgreement.signatureFields
  .filter((field) => field.position.pageNumber === pageNumber)
  .map((field) => {
    const progress = existingAgreement.signatureProgress.find(
      (p) => p.fieldId === field.fieldId
    );
    const isCompleted = progress?.status === "completed";

    return (
      <div
        className={`absolute border-2 ${
          isCompleted
            ? "border-green-300 bg-green-100/80"
            : field.signerType === "company"
              ? "border-blue-300 bg-blue-100/80"
              : "border-purple-300 bg-purple-100/80"
        }`}
        style={{
          left: `${field.position.x * 100}%`,
          top: `${field.position.y * 100}%`,
          width: `${field.size.width * 100}%`,
          height: `${field.size.height * 100}%`,
        }}
      >
        {/* Field label and status */}
      </div>
    );
  })}
```

## Status Transitions

```
pendingCompanySignature
    ↓ (founder signs)
pendingCreatorSignature
    ↓ (creator signs)
signed
    ↓ (PDF generated)
Document replaced with signed version
```

**Notes**:

- Status depends on `currentSignerType`, not just who has remaining fields
- If founder signs first but creator has no fields, status goes directly to `signed`
- Status is determined by checking remaining pending signatures

## Email Notifications

### Contract Ready for Signing

When founder signs and it's creator's turn:

```typescript
if (userType === "company" && newStatus === "pendingCreatorSignature") {
  await ctx.scheduler.runAfter(
    0,
    internal.contractFormalAgreements.sendContractReadyForSigningEmail,
    { contractId: contract._id },
  );
}
```

### Contract Fully Signed

When all signatures are complete:

```typescript
await ctx.scheduler.runAfter(
  0,
  internal.contractFormalAgreements.sendContractFullySignedEmails,
  {
    agreementId: args.agreementId,
    signedDocumentStorageId: storageId,
  },
);
```

Emails are sent to both creator and all app founders with the signed PDF attached.

## Key Files

- `convex/contractFormalAgreements.ts` - Signing logic, PDF generation
- `src/components/Partnership/FormalContract/DocumentViewer.tsx` - Frontend field placement
- `src/components/Partnership/FormalContract/ContractTab.tsx` - Signing UI
- `convex/schema.ts` - `contractFormalAgreements` table schema

## Common Patterns

### Checking Signing Status

```typescript
const canSign =
  formalAgreement.currentSignerType === userType &&
  formalAgreement.status !== "signed" &&
  formalAgreement.status !== "cancelled";
```

### Getting User's Fields

```typescript
const userFields = formalAgreement.signatureFields.filter(
  (field) => field.signerType === userType,
);

const pendingFields = formalAgreement.signatureProgress.filter(
  (progress) =>
    progress.signerType === userType && progress.status === "pending",
);
```

### Validating Signatures

```typescript
// Check all required fields are provided
const requiredFields = userFields.filter((f) => f.required);
const providedFieldIds = signatures.map((s) => s.fieldId);

for (const field of requiredFields) {
  if (!providedFieldIds.includes(field.fieldId)) {
    throw new Error(`Missing required field: ${field.label}`);
  }
}
```

## Edge Cases

1. **No Fields for One Party**: If one party has no signature fields, they skip signing
2. **Multiple Fields Same Type**: One party can have multiple signature/date/text fields
3. **PDF Coordinate System**: Y coordinates must be inverted (PDF uses bottom-left origin)
4. **Image Format**: Signatures can be PNG or JPG (auto-detected from data URL)
5. **Text Overflow**: Text fields auto-scale font size to fit within field bounds
6. **Missing Pages**: If `pageNumber` exceeds PDF pages, field is ignored
7. **Concurrent Signing**: `currentSignerType` prevents concurrent signing attempts

## Important Notes

1. **Document Replacement**: The original PDF is replaced with the signed version in storage
2. **Signature Value Format**:
   - Signatures: `data:image/png;base64,...` or `data:image/jpeg;base64,...`
   - Text/Date: Plain string
3. **Field Positioning**: All positions are percentages (0.0-1.0) for PDF size independence
4. **Aspect Ratio**: Signature images maintain aspect ratio and are centered in fields
5. **Font Sizing**: Text fields auto-scale to fit, with minimum font size of 8pt
