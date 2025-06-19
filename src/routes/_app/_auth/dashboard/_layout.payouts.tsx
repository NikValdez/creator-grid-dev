import {
  CreditCard,
  Download,
  Filter,
  Link,
  Loader2,
  Upload,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Doc, Id } from "@cvx/_generated/dataModel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  formatCurrency,
  formatDate,
  getCurrencySymbol,
  parseCurrencyInput,
} from "@/utils/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@cvx/_generated/api";
import { calculateEarningsForContract } from "@cvx/helpers";
import { useAccount } from "@/state/useAccount";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/payouts")({
  component: PayoutsPage,
  beforeLoad: () => ({
    title: "Payouts",
    headerTitle: "Creator Payouts",
    headerDescription: "Manage payments for ended partnerships.",
  }),
});

interface PaymentModalData {
  contractId: Id<"creatorContracts">;
  creatorName: string;
  campaignName: string;
  calculatedAmount: number;
  currency: "usd" | "eur" | "gbp";
}

function PayoutsPage() {
  const { appId } = useAccount();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedContract, setSelectedContract] =
    useState<PaymentModalData | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptMode, setReceiptMode] = useState<"file" | "url">("file");
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  // Filter states
  const [amountFilter, setAmountFilter] = useState<"all" | "greater-than-zero">(
    "all",
  );
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    "all" | "paid" | "unpaid" | "awaiting-invoice" | "no-payment-needed"
  >("all");

  const { data: endedContracts, isLoading } = useQuery({
    ...convexQuery(api.payouts.getEndedContracts, {
      appId: appId as Id<"apps">,
    }),
    enabled: !!appId,
  });

  const { mutateAsync: payCreatorContract } = useMutation({
    mutationFn: useConvexMutation(api.payouts.payCreatorContract),
  });

  // File upload functionality
  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);
  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      try {
        const uploadResponse = uploaded[0].response as {
          storageId: Id<"_storage">;
        };

        if (!selectedContract || !paymentDate || !paymentAmount) {
          toast({
            title: "Error",
            description: "Missing payment details",
            variant: "destructive",
          });
          return;
        }

        await payCreatorContract({
          contractId: selectedContract.contractId,
          paymentDate: new Date(paymentDate).getTime(),
          paidAmount: parseCurrencyInput(paymentAmount),
          paymentReceipt: uploadResponse.storageId,
        });

        toast({
          title: "Payment recorded",
          description: "Payment has been successfully recorded with receipt",
        });

        // Reset form and close modal
        closeModal();
      } catch (error) {
        console.error("Error recording payment:", error);
        toast({
          title: "Error recording payment",
          description:
            error instanceof ConvexError
              ? error.data
              : "There was an error recording the payment",
          variant: "destructive",
        });
      } finally {
        setIsUploading(false);
      }
    },
    onUploadError: () => {
      toast({
        title: "Error uploading receipt",
        description: "There was an error uploading your receipt",
        variant: "destructive",
      });
      setIsUploading(false);
    },
  });

  if (!appId) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">
          Please select an app to view payouts.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const calculateTotalEarnings = (earnings?: {
    earningsFlatFee: number;
    earningsPerVideoBonus: number;
    earningsCPM: number;
  }) => {
    if (!earnings) return 0;
    return (
      earnings.earningsFlatFee +
      earnings.earningsPerVideoBonus +
      earnings.earningsCPM
    );
  };

  const getPaymentStatus = (
    contract:
      | (Doc<"creatorContracts"> & {
          earnings: ReturnType<typeof calculateEarningsForContract>;
        })
      | null,
  ) => {
    const totalAmount = calculateTotalEarnings(contract?.earnings);
    if (totalAmount === 0) return "no-payment-needed";
    if (contract?.paymentReceipt) return "paid";
    if (!contract?.creatorInvoice) return "awaiting-invoice";
    return "unpaid";
  };

  // Apply filters based on selected criteria
  const contracts = (endedContracts || []).filter((contract) => {
    if (!contract) return false;

    const totalAmount = calculateTotalEarnings(contract.earnings);
    const paymentStatus = getPaymentStatus(contract);

    // Apply amount filter
    if (amountFilter === "greater-than-zero" && totalAmount <= 0) {
      return false;
    }

    // Apply payment status filter
    if (paymentStatusFilter === "paid" && paymentStatus !== "paid") {
      return false;
    }
    if (paymentStatusFilter === "unpaid" && paymentStatus !== "unpaid") {
      return false;
    }
    if (
      paymentStatusFilter === "awaiting-invoice" &&
      paymentStatus !== "awaiting-invoice"
    ) {
      return false;
    }
    if (
      paymentStatusFilter === "no-payment-needed" &&
      paymentStatus !== "no-payment-needed"
    ) {
      return false;
    }

    return true;
  });

  const handlePayInvoice = (contract: (typeof contracts)[0]) => {
    if (!contract) return;
    const totalAmount = calculateTotalEarnings(contract.earnings);
    setSelectedContract({
      contractId: contract._id,
      creatorName: contract.creator?.name || "Unknown Creator",
      campaignName: contract.campaign?.name || "Unknown Campaign",
      calculatedAmount: totalAmount,
      currency: contract.currency || "usd",
    });
    setPaymentAmount(totalAmount.toFixed(2));
    setIsPaymentModalOpen(true);
  };

  const handleDownloadInvoice = (contract: (typeof contracts)[0]) => {
    if (!contract) return;
    if (!contract.creatorInvoice) return;
    window.open(contract.creatorInvoice, "_blank");
  };

  const handleDownloadReceipt = (contract: (typeof contracts)[0]) => {
    if (!contract) return;
    if (!contract.paymentReceipt) return;

    // Check if it's a storage ID (starts with convex storage pattern) or a URL
    if (
      typeof contract.paymentReceipt === "string" &&
      contract.paymentReceipt.startsWith("http")
    ) {
      // It's a URL
      window.open(contract.paymentReceipt, "_blank");
    } else {
      // It's a storage ID, we need to get the URL from Convex
      // For now, we'll assume it's a URL format. In a real app, you'd use the Convex file URL API
      window.open(contract.paymentReceipt, "_blank");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setReceiptFile(file);
    }
  };

  const handleFileUpload = (files: File[]) => {
    if (!selectedContract || !paymentDate || !paymentAmount) {
      toast({
        title: "Missing information",
        description: "Please provide a payment date and amount",
        variant: "destructive",
      });
      return;
    }

    if (parseCurrencyInput(paymentAmount) <= 0) {
      toast({
        title: "Invalid amount",
        description: "Payment amount must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    if (files.length === 0) {
      toast({
        title: "No file selected",
        description: "Please select a receipt file to upload",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    startUpload(files);
  };

  const handleSubmitPayment = async () => {
    if (!selectedContract || !paymentDate || !paymentAmount) {
      return;
    }

    const parsedAmount = parseCurrencyInput(paymentAmount);
    if (parsedAmount <= 0) {
      toast({
        title: "Invalid amount",
        description: "Payment amount must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    if (receiptMode === "file" && !receiptFile) {
      toast({
        title: "Missing receipt",
        description: "Please upload a receipt file",
        variant: "destructive",
      });
      return;
    }

    if (receiptMode === "url" && !receiptUrl.trim()) {
      toast({
        title: "Missing receipt URL",
        description: "Please provide a receipt URL",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    try {
      if (receiptMode === "file" && receiptFile) {
        // Handle fie upload through useUploadFiles
        handleFileUpload([receiptFile]);
      } else if (receiptMode === "url") {
        // Handle URL submission directly
        await payCreatorContract({
          contractId: selectedContract.contractId,
          paymentDate: new Date(paymentDate).getTime(),
          paidAmount: parsedAmount,
          paymentReceipt: receiptUrl,
        });

        toast({
          title: "Payment recorded",
          description:
            "Payment has been successfully recorded with receipt URL",
        });

        // Reset form and close modal
        closeModal();
        setIsUploading(false);
      }
    } catch (error) {
      console.error("Error submitting payment:", error);
      toast({
        title: "Error recording payment",
        description: "There was an error recording the payment",
        variant: "destructive",
      });
      setIsUploading(false);
    }
  };

  const closeModal = () => {
    setIsPaymentModalOpen(false);
    setSelectedContract(null);
    setReceiptFile(null);
    setReceiptUrl("");
    setReceiptMode("file");
    setPaymentDate("");
    setPaymentAmount("");
  };

  return (
    <div className="space-y-6 p-6">
      {/* Filter Controls */}
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium text-primary">Filters:</span>
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="amount-filter"
              className="text-sm text-muted-foreground"
            >
              Amount:
            </Label>
            <Select
              value={amountFilter}
              onValueChange={(value: "all" | "greater-than-zero") =>
                setAmountFilter(value)
              }
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by amount" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All amounts</SelectItem>
                <SelectItem value="greater-than-zero">
                  Greater than $0.00
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="payment-status-filter"
              className="text-sm text-muted-foreground"
            >
              Status:
            </Label>
            <Select
              value={paymentStatusFilter}
              onValueChange={(
                value:
                  | "all"
                  | "paid"
                  | "unpaid"
                  | "awaiting-invoice"
                  | "no-payment-needed",
              ) => setPaymentStatusFilter(value)}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Payment status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="unpaid">Ready to pay</SelectItem>
                <SelectItem value="awaiting-invoice">
                  Awaiting invoice
                </SelectItem>
                <SelectItem value="no-payment-needed">
                  No payment needed
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Showing {contracts.length} contracts</span>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-medium text-primary">
                  Creator
                </th>
                <th className="px-6 py-4 text-left text-sm font-medium text-primary">
                  Campaign
                </th>
                <th className="px-6 py-4 text-left text-sm font-medium text-primary">
                  Status
                </th>
                <th className="px-6 py-4 text-left text-sm font-medium text-primary">
                  Start Date
                </th>
                <th className="px-6 py-4 text-left text-sm font-medium text-primary">
                  End Date
                </th>
                <th className="px-6 py-4 text-right text-sm font-medium text-primary">
                  Amount Due
                </th>
                <th className="px-6 py-4 text-center text-sm font-medium text-primary">
                  Payment Status
                </th>
                <th className="px-6 py-4 text-center text-sm font-medium text-primary">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {contracts.length > 0 ? (
                contracts.map((contract) => {
                  const earnings = contract?.earnings;
                  const totalAmount = calculateTotalEarnings(earnings);
                  const paymentStatus = getPaymentStatus(contract);

                  return (
                    <tr
                      key={contract?._id}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => {
                        if (contract?._id) {
                          navigate({
                            to: `/partnerships/$partnershipId`,
                            params: { partnershipId: contract._id },
                          });
                        }
                      }}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-3">
                          <div>
                            <p className="text-sm font-medium text-primary">
                              {contract?.creator?.name || "Unknown Creator"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-primary">
                          {contract?.campaign?.name || "Unknown Campaign"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            contract?.status === "completed"
                              ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                              : "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400"
                          }`}
                        >
                          {contract?.status === "completed"
                            ? "Completed"
                            : "Terminated"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {contract?.startDate
                          ? formatDate(
                              new Date(contract.startDate).toISOString(),
                            )
                          : "-"}
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {contract?.endDate
                          ? formatDate(new Date(contract.endDate).toISOString())
                          : "-"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-col items-end">
                          <p className="text-sm font-semibold text-primary">
                            {formatCurrency(totalAmount, 2, contract?.currency)}
                          </p>
                          {earnings && totalAmount > 0 && (
                            <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                              {earnings.earningsFlatFee > 0 && (
                                <div>
                                  Base:{" "}
                                  {formatCurrency(
                                    earnings.earningsFlatFee,
                                    2,
                                    contract?.currency,
                                  )}
                                </div>
                              )}
                              {earnings.earningsPerVideoBonus > 0 && (
                                <div>
                                  Video bonus:{" "}
                                  {formatCurrency(
                                    earnings.earningsPerVideoBonus,
                                    2,
                                    contract?.currency,
                                  )}
                                </div>
                              )}
                              {earnings.earningsCPM > 0 && (
                                <div>
                                  CPM:{" "}
                                  {formatCurrency(
                                    earnings.earningsCPM,
                                    2,
                                    contract?.currency,
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            paymentStatus === "paid"
                              ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                              : paymentStatus === "unpaid"
                                ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400"
                                : paymentStatus === "awaiting-invoice"
                                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400"
                                  : "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400"
                          }`}
                        >
                          {paymentStatus === "paid"
                            ? "Paid"
                            : paymentStatus === "unpaid"
                              ? "Ready to pay"
                              : paymentStatus === "awaiting-invoice"
                                ? "Awaiting invoice"
                                : "No payment needed"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        {paymentStatus === "unpaid" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePayInvoice(contract);
                            }}
                            className="inline-flex items-center gap-2"
                          >
                            <CreditCard className="h-4 w-4" />
                            Pay
                          </Button>
                        ) : paymentStatus === "paid" ? (
                          <div className="flex flex-col gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadInvoice(contract);
                              }}
                              className="inline-flex items-center gap-2"
                            >
                              <Download className="h-4 w-4" />
                              Download Creator Invoice
                            </Button>
                            {contract?.paymentReceipt && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadReceipt(contract);
                                }}
                                className="inline-flex items-center gap-2"
                              >
                                <Download className="h-4 w-4" />
                                Download Payment Receipt
                              </Button>
                            )}
                          </div>
                        ) : paymentStatus === "awaiting-invoice" ? (
                          <span className="text-sm text-muted-foreground">
                            Waiting for creator invoice
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            No action needed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center space-y-2">
                      <p className="text-sm text-muted-foreground">
                        No contracts found matching the current filters.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Try adjusting your filter settings.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {contracts.length > 0 && (
        <div className="flex justify-end items-center text-sm text-muted-foreground">
          <p>
            Total amount due:{" "}
            {contracts.length > 0 && contracts[0]?.currency
              ? formatCurrency(
                  contracts.reduce(
                    (sum, contract) =>
                      sum + calculateTotalEarnings(contract?.earnings),
                    0,
                  ),
                  2,
                  contracts[0].currency,
                )
              : formatCurrency(
                  contracts.reduce(
                    (sum, contract) =>
                      sum + calculateTotalEarnings(contract?.earnings),
                    0,
                  ),
                  2,
                  "usd",
                )}
          </p>
        </div>
      )}

      {/* Payment Modal */}
      <Dialog open={isPaymentModalOpen} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-md max-h-[80vh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Upload payment receipt and record when the invoice was paid.
            </DialogDescription>
          </DialogHeader>

          {selectedContract && (
            <div className="space-y-4 overflow-y-auto flex-1 px-1 scrollbar-hide">
              <div className="bg-muted/50 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">
                    Creator:
                  </span>
                  <span className="text-sm font-medium">
                    {selectedContract.creatorName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">
                    Campaign:
                  </span>
                  <span className="text-sm font-medium">
                    {selectedContract.campaignName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">
                    Calculated Amount:
                  </span>
                  <span className="text-sm font-medium">
                    {formatCurrency(
                      selectedContract.calculatedAmount,
                      2,
                      selectedContract.currency,
                    )}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payment-date">Payment Date</Label>
                <Input
                  id="payment-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  min={
                    selectedContract
                      ? new Date(
                          endedContracts?.find(
                            (c) => c?._id === selectedContract.contractId,
                          )?.startDate || Date.now(),
                        )
                          .toISOString()
                          .split("T")[0]
                      : undefined
                  }
                  max={new Date().toISOString().split("T")[0]}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Payment date must be between the contract start date and today
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payment-amount">
                  Amount Paid ({selectedContract.currency.toUpperCase()})
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">
                    {getCurrencySymbol(selectedContract.currency)}
                  </span>
                  <Input
                    id="payment-amount"
                    type="text"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="0.00"
                    className="pl-8"
                    required
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter the actual amount you paid (can be different from
                  calculated amount)
                </p>
              </div>

              {/* Receipt Mode Toggle */}
              <div className="space-y-2">
                <Label>Receipt</Label>
                <div className="flex rounded-lg border border-input p-1">
                  <button
                    type="button"
                    className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      receiptMode === "file"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setReceiptMode("file")}
                  >
                    <Upload className="h-4 w-4 mr-2 inline" />
                    Upload File
                  </button>
                  <button
                    type="button"
                    className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      receiptMode === "url"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setReceiptMode("url")}
                  >
                    <Link className="h-4 w-4 mr-2 inline" />
                    Receipt URL
                  </button>
                </div>
              </div>

              {receiptMode === "file" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFileChange}
                      className="flex-1"
                    />
                    {receiptFile && (
                      <div className="flex items-center gap-1 text-sm text-green-600">
                        <Upload className="h-4 w-4" />
                        {receiptFile.name}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Upload an image or PDF of the payment receipt
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2">
                    <Link className="h-4 w-4 text-muted-foreground" />
                    <input
                      type="url"
                      value={receiptUrl}
                      onChange={(e) => setReceiptUrl(e.target.value)}
                      placeholder="https://example.com/receipt.pdf"
                      className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Provide a URL to the payment receipt
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex gap-2 flex-shrink-0 mt-4">
            <Button variant="outline" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitPayment}
              disabled={
                !paymentDate ||
                !paymentAmount ||
                parseCurrencyInput(paymentAmount || "0") <= 0 ||
                isUploading ||
                (receiptMode === "file" && !receiptFile) ||
                (receiptMode === "url" && !receiptUrl.trim())
              }
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  {receiptMode === "file" ? "Uploading..." : "Recording..."}
                </>
              ) : (
                "Record Payment"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
