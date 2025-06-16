import {
  ContractTermsData,
  ContractTermsForm,
} from "../Partnership/ContractTermsForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface InviteCreatorData {
  campaignId: Id<"campaigns">;
  emails: string[];
  startDate: number;
  endDate: number;
  currency: "usd" | "eur" | "gbp";
  requiredVideos: {
    count: number;
    duration: number;
  };
  customMessage?: string;
  flatFee?: {
    perVideo?: number;
    timePeriod?: {
      amount: number;
      days: number;
    };
  };
  cpmRate?: {
    type: "totalViews" | "perVideo";
    threshold: number;
    rate: number;
    maxPayout?: number;
    cutoffPeriod: number;
  };
}

interface InviteCreatorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaignId: Id<"campaigns">;
  maxEndDate?: number; // Maximum allowed end date (e.g., campaign end date)
}

export const InviteCreatorDialog = ({
  open,
  onOpenChange,
  campaignId,
  maxEndDate,
}: InviteCreatorDialogProps) => {
  const [emails, setEmails] = useState<string[]>([""]);
  const [customMessage, setCustomMessage] = useState("");
  const [contractData, setContractData] = useState<ContractTermsData>({
    startDate: Date.now(),
    endDate: new Date(
      new Date().getFullYear(),
      new Date().getMonth() + 1,
      0,
    ).getTime(), // End of current month
    currency: "usd",
    requiredVideos: {
      count: 1,
      duration: 30,
    },
  });
  const { toast } = useToast();

  const { mutateAsync: inviteCreator, isPending } = useMutation({
    mutationFn: useConvexMutation(api.invites.inviteCreator),
  });

  const resetForm = () => {
    setEmails([""]);
    setCustomMessage("");
    setContractData({
      startDate: Date.now(),
      endDate: Date.now() + 90 * 24 * 60 * 60 * 1000,
      currency: "usd",
      requiredVideos: {
        count: 1,
        duration: 30,
      },
    });
  };

  const addEmailField = () => {
    setEmails([...emails, ""]);
  };

  const removeEmailField = (index: number) => {
    if (emails.length > 1) {
      setEmails(emails.filter((_, i) => i !== index));
    }
  };

  const updateEmail = (index: number, value: string) => {
    const updatedEmails = [...emails];
    updatedEmails[index] = value;
    setEmails(updatedEmails);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Filter out empty emails and validate
    const validEmails = emails.filter((email) => email.trim() !== "");

    if (
      validEmails.length === 0 ||
      !contractData.startDate ||
      !contractData.endDate ||
      !contractData.requiredVideos.count
    ) {
      toast({
        title: "Error",
        description:
          "Please fill in all required fields and at least one email.",
        variant: "destructive",
      });
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = validEmails.filter(
      (email) => !emailRegex.test(email.trim()),
    );

    if (invalidEmails.length > 0) {
      toast({
        title: "Error",
        description: "Please enter valid email addresses for all fields.",
        variant: "destructive",
      });
      return;
    }

    // Validate that end date is not before start date
    if (new Date(contractData.endDate) <= new Date(contractData.startDate)) {
      toast({
        title: "Error",
        description: "End date must be after the start date.",
        variant: "destructive",
      });
      return;
    }

    // Validate that end date is not after campaign end date
    if (maxEndDate && contractData.endDate > maxEndDate) {
      toast({
        title: "Error",
        description: `End date cannot be after campaign end date (${new Date(maxEndDate).toLocaleDateString()}).`,
        variant: "destructive",
      });
      return;
    }

    // Build the invitation data
    const inviteData: InviteCreatorData = {
      campaignId,
      emails: validEmails.map((email) => email.trim()),
      ...contractData,
      customMessage: customMessage || undefined,
      cpmRate: contractData.cpmRate
        ? {
            ...contractData.cpmRate,
            cutoffPeriod: contractData.cpmRate.cutoffPeriod || 10,
          }
        : undefined,
    };

    try {
      await inviteCreator(inviteData);

      toast({
        title: "Invites sent!",
        description: `${validEmails.length} creator invitation${validEmails.length > 1 ? "s have" : " has"} been sent successfully. You can review your creator invitations in the settings page.`,
      });

      resetForm();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof ConvexError
            ? error.data
            : "Failed to send invitation. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Invite Creator{emails.filter((e) => e.trim()).length > 1 ? "s" : ""}
          </DialogTitle>
          <DialogDescription>
            Send partnership invitation
            {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} to creator
            {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} with
            pre-defined contract terms.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label htmlFor="emails">
                  Creator Email{emails.length > 1 ? "s" : ""} *
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEmailField}
                  className="text-xs"
                >
                  <Plus className="h-3 w-3 mr-1" />
                  Add Email
                </Button>
              </div>
              <div className="space-y-2">
                {emails.map((email, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => updateEmail(index, e.target.value)}
                      placeholder={`creator${index > 0 ? index + 1 : ""}@example.com`}
                      required={index === 0}
                      className="flex-1"
                    />
                    {emails.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeEmailField(index)}
                        className="px-2"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {emails.filter((e) => e.trim()).length > 1 && (
                <p className="text-xs text-muted-foreground mt-1">
                  {emails.filter((e) => e.trim()).length} creator
                  {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} will
                  receive the same invitation
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="message">Custom Message</Label>
              <Textarea
                id="message"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Add a personal message to the creator..."
                rows={3}
              />
            </div>
          </div>

          {/* Contract Terms */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Contract Terms</h3>
            <ContractTermsForm
              contractData={contractData}
              onContractDataChange={setContractData}
              showDateFields={true}
              maxEndDate={maxEndDate}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Sending..."
                : `Send Invitation${emails.filter((e) => e.trim()).length > 1 ? "s" : ""}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
