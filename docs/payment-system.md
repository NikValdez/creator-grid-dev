# Payment System

## Overview

The payment system handles creator payouts through two methods: **Stripe Connect** (automatic) and **Manual Bank Transfer**. The system calculates earnings based on contract terms, generates invoices, and processes payments with a 20% platform fee.

## Payment Methods

### 1. Stripe Connect (Automatic)

When a creator has a Stripe Connect account set up and fully onboarded:

- Payment is processed automatically via Stripe
- Creator receives payment directly to their Stripe account
- Platform fee (20%) is charged to the founder
- Invoices are automatically generated as PDFs

### 2. Manual Bank Transfer

When a creator has bank details but no Stripe Connect account:

- Founder manually processes payment via bank transfer
- Platform fee (20%) is automatically charged to founder's card via Stripe
- Invoices are generated for both parties
- Creator uploads their own invoice before payment

## Payment Flow

### Stripe Connect Payment Flow

```typescript
// From convex/stripe.ts - makePayment action
export const makePayment = action({
  handler: async (ctx, args) => {
    // 1. Verify contract eligibility
    const contractEnded = new Date(contract.endDate) < new Date();
    const cutoffDate = new Date(contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000);

    if (cutoffDate > new Date()) {
      throw new Error("Payment cannot be processed until cutoff period ends");
    }

    // 2. Verify creator has Stripe Connect account
    const stripeConnectAccount = await getStripeConnectAccountByCreatorId(...);
    if (!accountData.charges_enabled || !accountData.details_submitted) {
      throw new Error("Stripe connect account onboarding not complete");
    }

    // 3. Verify founder has payment method
    const paymentMethods = await getCustomerPaymentMethods(...);
    if (!paymentMethods.hasPaymentMethod) {
      throw new Error("Founder has no payment method connected");
    }

    // 4. Calculate earnings
    const earnings = calculateEarningsForContract(contract, videos);
    const amountToChargeFounder = (earnings.total) * 1.2; // 20% platform fee
    const amountToSendCreator = earnings.total;

    // 5. Create payment intent with transfer
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(amountToChargeFounder * 100),
      currency: contract.currency,
      customer: user.customerId,
      payment_method: paymentMethods.paymentMethods[0].id,
      transfer_data: {
        amount: Math.round(amountToSendCreator * 100),
        destination: stripeConnectAccount.accountId,
      },
      on_behalf_of: stripeConnectAccount.accountId,
      off_session: true,
      confirm: true,
    });

    // 6. Generate invoices and update contract
    if (intent.status === "succeeded") {
      const invoices = await generatePaymentInvoices(...);
      await payCreatorContract({
        paidAmount: intent.amount / 100,
        paymentReceipt: invoices.creatorInvoiceId,
        founderPaymentReceipt: invoices.founderInvoiceId,
      });
    }
  }
});
```

### Manual Payment Flow

```typescript
// From convex/payouts.ts - payCreatorContract mutation
export const payCreatorContract = mutation({
  handler: async (ctx, args) => {
    // 1. Verify contract is completed/terminated
    if (contract.status !== "completed" && contract.status !== "terminated") {
      throw new Error("Contract is not completed or terminated");
    }

    // 2. Check creator has uploaded invoice
    if (!contract.creatorInvoice) {
      throw new Error("Creator must upload their invoice before payment");
    }

    // 3. Verify cutoff period has passed
    if (contract.cpmRate?.cutoffPeriod) {
      const cutoffDate = new Date(
        contract.endDate + contract.cpmRate.cutoffPeriod * 24 * 60 * 60 * 1000,
      );
      if (args.paymentDate < cutoffDate.getTime()) {
        throw new Error("Payment date is before the cutoff period");
      }
    }

    // 4. Calculate earnings
    const earnings = calculateEarningsForContract(contract, validVideos);
    const amountToSendCreator =
      earnings.earningsCPM +
      earnings.earningsPerVideoBonus +
      earnings.earningsFlatFee;

    // 5. Check if creator has bank details (manual payment)
    if (creatorUser.bankDetails) {
      // Charge platform fee to founder
      const platformFee = Math.max(amountToSendCreator, args.paidAmount) * 0.2;

      await ctx.scheduler.runAfter(
        1000,
        internal.stripe.chargeFounderPlatformFee,
        {
          contractId: args.contractId,
          founderUserId: userId,
          platformFeeAmount: platformFee,
          currency: contract.currency,
          paymentDate: args.paymentDate,
        },
      );
    }

    // 6. Update contract with payment info
    await ctx.db.patch(args.contractId, {
      paidAmount: args.paidAmount,
      paymentDate: args.paymentDate,
      paymentReceipt: args.paymentReceipt,
      founderPaymentReceipt: args.founderPaymentReceipt,
    });
  },
});
```

## Platform Fee Calculation

The platform fee is **20%** of the creator's earnings, charged to the founder:

```typescript
// For Stripe Connect payments
const amountToChargeFounder = earnings.total * 1.2; // 120% = 100% creator + 20% fee
const amountToSendCreator = earnings.total; // 100%

// For manual payments
const platformFee = Math.max(amountToSendCreator, args.paidAmount) * 0.2;
```

**Note**: For manual payments, the platform fee is calculated on the larger of the calculated earnings or the actual paid amount to prevent fee avoidance.

## Invoice Generation

Invoices are generated as PDFs using `pdf-lib`. Two invoices are created:

1. **Creator Invoice** - Shows amount received by creator
2. **Founder Receipt** - Shows total charged (creator payment + platform fee)

```typescript
// From convex/stripe.ts - generatePaymentInvoices
export const generatePaymentInvoices = internalAction({
  handler: async (ctx, args) => {
    // Create Creator Invoice PDF
    const creatorPdfDoc = await PDFDocument.create();
    // ... add invoice content ...
    const creatorPdfBytes = await creatorPdfDoc.save();

    // Create Founder Receipt PDF
    const founderPdfDoc = await PDFDocument.create();
    // ... add receipt content with platform fee breakdown ...
    const founderPdfBytes = await founderPdfDoc.save();

    // Upload both PDFs to storage
    const creatorInvoiceId = await uploadToStorage(creatorPdfBytes);
    const founderInvoiceId = await uploadToStorage(founderPdfBytes);

    return { creatorInvoiceId, founderInvoiceId };
  },
});
```

**Invoice Contents**:

- Invoice number (Unix timestamp)
- Payment date
- Contract details (campaign, dates)
- Amount breakdown
- Payment method (Stripe Connect or Manual Bank Transfer)

## Payment Eligibility Checks

Before payment can be processed, several checks must pass:

### 1. Contract Status

```typescript
if (contract.status !== "completed" && contract.status !== "terminated") {
  throw new Error("Contract must be completed or terminated");
}
```

### 2. Cutoff Period

For CPM-based contracts, a cutoff period allows views to accumulate after contract end:

```typescript
const cutoffPeriod = contract.cpmRate?.cutoffPeriod ?? 0;
const cutoffDate = new Date(
  contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
);

if (cutoffDate > new Date()) {
  throw new Error(
    `Payment cannot be processed until ${cutoffPeriod} days after contract end`,
  );
}
```

**Example**: If cutoff period is 7 days and contract ended on Jan 1, payment can't be processed until Jan 8.

### 3. Invoice Upload (Manual Payments Only)

For manual bank transfer payments, creators must upload their invoice first:

```typescript
if (!contract.creatorInvoice) {
  throw new Error("Creator must upload their invoice before payment");
}
```

### 4. Stripe Connect Account (Automatic Payments)

For Stripe Connect payments, the account must be fully onboarded:

```typescript
const accountData = await stripe.accounts.retrieve(
  stripeConnectAccount.accountId,
);
if (!accountData.charges_enabled || !accountData.details_submitted) {
  throw new Error("Stripe connect account onboarding not complete");
}
```

### 5. Founder Payment Method

Founder must have a payment method on file:

```typescript
const paymentMethods = await getCustomerPaymentMethods({ userId: founderId });
if (!paymentMethods.hasPaymentMethod) {
  throw new Error("Founder has no payment method connected");
}
```

## Stripe Connect Account Setup

Creators can set up Stripe Connect accounts to receive automatic payments:

```typescript
// From convex/stripe.ts - createStripeConnectAccount
export const createStripeConnectAccount = action({
  handler: async (ctx, args) => {
    // Create or get existing Stripe Connect account
    const account = await stripe.accounts.create({
      business_profile: { name: user.name },
      country: args.country,
      controller: {
        losses: { payments: "stripe" },
        stripe_dashboard: { type: "none" },
        fees: { payer: "application" },
        requirement_collection: "stripe",
      },
      capabilities: {
        transfers: { requested: true },
        card_payments: { requested: true },
      },
    });

    // Create account link for onboarding
    const accountLink = await stripe.accountLinks.create({
      account: account.id,
      refresh_url: "...",
      return_url: "...",
      type: "account_onboarding",
    });

    return accountLink.url;
  },
});
```

**Onboarding Flow**:

1. Creator initiates account creation
2. Stripe account is created with Express account type
3. Creator is redirected to Stripe onboarding
4. After onboarding, account is stored in `stripeConnectAccounts` table
5. Account must have `charges_enabled` and `details_submitted` to receive payments

## Manual Payment Platform Fee Charging

When a creator has bank details (manual payment), the platform fee is automatically charged to the founder's card:

```typescript
// From convex/stripe.ts - chargeFounderPlatformFee
export const chargeFounderPlatformFee = internalAction({
  handler: async (ctx, args) => {
    // Get founder's payment method
    const paymentMethods = await getCustomerPaymentMethods(...);

    // Charge the platform fee
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(args.platformFeeAmount * 100),
      currency: args.currency,
      customer: founderUser.customerId,
      payment_method: paymentMethods.paymentMethods[0].id,
      off_session: true,
      confirm: true,
      description: `Platform fee for manual payment - Contract ${args.contractId}`,
    });

    if (intent.status === "succeeded") {
      // Generate platform fee invoice
      const invoices = await generateManualPaymentInvoices(...);
      await updateContractFounderInvoice({
        contractId: args.contractId,
        founderPaymentReceipt: invoices.founderInvoiceId,
      });
    }
  }
});
```

**Important**: This charge happens automatically when `payCreatorContract` is called for a creator with bank details.

## Payment Status Tracking

Contract payment status is tracked in the `creatorContracts` table:

```typescript
// From convex/schema.ts
creatorContracts: defineTable({
  creatorInvoice: v.optional(v.union(v.string(), v.id("_storage"))),
  paidAmount: v.optional(v.number()),
  paymentDate: v.optional(v.number()),
  paymentReceipt: v.optional(v.union(v.string(), v.id("_storage"))),
  founderPaymentReceipt: v.optional(v.union(v.string(), v.id("_storage"))),
});
```

**Fields**:

- `creatorInvoice` - Invoice uploaded by creator (for manual payments)
- `paidAmount` - Amount actually paid (may differ from calculated earnings)
- `paymentDate` - Timestamp when payment was processed
- `paymentReceipt` - Receipt for creator (PDF storage ID or URL)
- `founderPaymentReceipt` - Receipt for founder (PDF storage ID or URL)

## Error Handling

The payment system includes comprehensive error handling for Stripe errors:

```typescript
// From convex/stripe.ts
catch (error: unknown) {
  if (error && typeof error === "object" && "type" in error) {
    const stripeError = error as StripeError;

    if (stripeError.type === "StripeCardError") {
      if (stripeError.code === "card_declined") {
        switch (stripeError.decline_code) {
          case "insufficient_funds":
            throw new ConvexError("Payment failed: Insufficient funds");
          case "try_again_later":
            throw new ConvexError("Payment failed: Please try again later");
          // ... more decline codes
        }
      }
    }
  }
}
```

## Key Files

- `convex/stripe.ts` - Stripe integration, payment processing, invoice generation
- `convex/payouts.ts` - Payment mutations, invoice upload/delete
- `convex/helpers.ts` - Earnings calculation (`calculateEarningsForContract`)

## Common Patterns

### Checking Payment Eligibility

```typescript
// Check if contract can be paid
const contractEnded = new Date(contract.endDate) < new Date();
const cutoffDate = new Date(
  contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
);
const canPay =
  contractEnded && cutoffDate <= new Date() && contract.creatorInvoice;
```

### Determining Payment Method

```typescript
const stripeConnectAccount =
  await getStripeConnectAccountByCreatorId(creatorId);
const hasBankDetails = !!creatorUser.bankDetails;

const paymentMethod = stripeConnectAccount
  ? "stripe"
  : hasBankDetails
    ? "manual"
    : null;
```

### Calculating Platform Fee

```typescript
const creatorEarnings =
  earnings.earningsCPM +
  earnings.earningsPerVideoBonus +
  earnings.earningsFlatFee;
const platformFee = creatorEarnings * 0.2;
const totalCharged = creatorEarnings + platformFee;
```

## Edge Cases

1. **Partial Payments**: The system allows `paidAmount` to differ from calculated earnings (for manual adjustments)
2. **Multiple Payment Attempts**: Once `paymentDate` is set, payment cannot be processed again
3. **Invoice Deletion**: Creators can delete invoices before payment, but not after
4. **Cutoff Period Edge Cases**: If cutoff period is 0, payment can be processed immediately after contract ends
5. **Currency Handling**: All amounts are stored in the contract's currency (USD, EUR, GBP)
