import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";

export type ContractDetails = {
  startDate: number;
  endDate: number;
  currency: "usd" | "eur" | "gbp";
  requiredVideoCount: number;
  flatFeePerVideo?: number;
  cpm?: number;
  minimumViewsRequiredPerVideo?: number;
  maximumPaymentCapPerVideo?: number;
};

interface PartnershipTermsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractDetails: ContractDetails;
  onContractDetailsChange: (details: ContractDetails) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  title?: string;
  description?: string;
  submitButtonText?: string;
}

export function PartnershipTermsDialog({
  open,
  onOpenChange,
  contractDetails,
  onContractDetailsChange,
  onSubmit,
  isSubmitting = false,
  title = "Set Contract Terms",
  description = "Set the terms for the partnership contract. The creator will need to approve these terms.",
  submitButtonText = "Send Proposal",
}: PartnershipTermsDialogProps) {
  const handleChange = (
    field: keyof ContractDetails,
    value: string | number | undefined,
  ) => {
    onContractDetailsChange({
      ...contractDetails,
      [field]:
        typeof value === "string" && field !== "currency"
          ? value === ""
            ? undefined
            : Number(value)
          : value,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-4">
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Start Date
            </label>
            <input
              type="date"
              value={
                new Date(contractDetails.startDate).toISOString().split("T")[0]
              }
              onChange={(e) =>
                handleChange("startDate", new Date(e.target.value).getTime())
              }
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              End Date
            </label>
            <input
              type="date"
              value={
                new Date(contractDetails.endDate).toISOString().split("T")[0]
              }
              onChange={(e) =>
                handleChange("endDate", new Date(e.target.value).getTime())
              }
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Currency
            </label>
            <select
              value={contractDetails.currency}
              onChange={(e) =>
                handleChange(
                  "currency",
                  e.target.value as "usd" | "eur" | "gbp",
                )
              }
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            >
              <option value="usd">USD</option>
              <option value="eur">EUR</option>
              <option value="gbp">GBP</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Required Video Count (Monthly)
            </label>
            <input
              type="number"
              value={contractDetails.requiredVideoCount}
              onChange={(e) =>
                handleChange("requiredVideoCount", e.target.value)
              }
              min="1"
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Flat Fee Per Video
            </label>
            <input
              type="number"
              value={contractDetails.flatFeePerVideo ?? ""}
              onChange={(e) => handleChange("flatFeePerVideo", e.target.value)}
              min="0"
              step="1"
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              CPM (Cost Per Thousand Views)
            </label>
            <input
              type="number"
              value={contractDetails.cpm ?? ""}
              onChange={(e) => handleChange("cpm", e.target.value)}
              min="0"
              step="0.001"
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Minimum Views Required Per Video
            </label>
            <input
              type="number"
              value={contractDetails.minimumViewsRequiredPerVideo ?? ""}
              onChange={(e) =>
                handleChange("minimumViewsRequiredPerVideo", e.target.value)
              }
              min="0"
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary/60">
              Maximum Payment Cap Per Video
            </label>
            <input
              type="number"
              value={contractDetails.maximumPaymentCapPerVideo ?? ""}
              onChange={(e) =>
                handleChange("maximumPaymentCapPerVideo", e.target.value)
              }
              min="0"
              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            type="button"
          >
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={isSubmitting} type="button">
            {isSubmitting ? "Sending..." : submitButtonText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
