import { CreditCard, Link, Loader2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { convexQuery, useConvexAction } from "@convex-dev/react-query";
import {
  formatCurrency,
  getCurrencySymbol,
  parseCurrencyInput,
} from "@/utils/format";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link as RouterLink } from "@tanstack/react-router";
import { api } from "@cvx/_generated/api";
import { usePaymentMethods } from "@/hooks";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

export interface PaymentModalData {
  contractId: Id<"creatorContracts">;
  creatorName: string;
  campaignName: string;
  calculatedAmount: number;
  creatorAmount: number;
  platformFee: number;
  currency: "usd" | "eur" | "gbp";
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedContract: PaymentModalData | null;
  paymentDate: string;
  setPaymentDate: (date: string) => void;
  paymentAmount: string;
  setPaymentAmount: (amount: string) => void;
  receiptMode: "file" | "url";
  setReceiptMode: (mode: "file" | "url") => void;
  receiptFile: File | null;
  receiptUrl: string;
  setReceiptUrl: (url: string) => void;
  isUploading: boolean;
  onSubmitPayment: () => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  minDate?: string;
}

export function PaymentModal({
  isOpen,
  onClose,
  selectedContract,
  paymentDate,
  setPaymentDate,
  paymentAmount,
  setPaymentAmount,
  receiptMode,
  setReceiptMode,
  receiptFile,
  receiptUrl,
  setReceiptUrl,
  isUploading,
  onSubmitPayment,
  onFileChange,
  fileInputRef,
  minDate,
}: PaymentModalProps) {
  const [activeTab, setActiveTab] = useState<"manual" | "stripe">("stripe");
  const [isProcessingStripePayment, setIsProcessingStripePayment] =
    useState(false);
  const { toast } = useToast();

  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const {
    paymentMethods,
    hasPaymentMethod,
    isLoading: isLoadingPaymentMethods,
    checkPaymentMethods,
    formatCardBrand,
  } = usePaymentMethods();

  const makePaymentAction = useConvexAction(api.stripe.makePayment);

  useEffect(() => {
    if (user?._id && isOpen) {
      checkPaymentMethods(user._id);
    }
  }, [user?._id, isOpen, checkPaymentMethods]);

  const handleStripePayment = async () => {
    if (!selectedContract) return;

    setIsProcessingStripePayment(true);
    try {
      await makePaymentAction({ contractId: selectedContract.contractId });

      toast({
        title: "Payment processed successfully",
        description: `Payment for ${selectedContract.creatorName} has been completed.`,
      });

      onClose();
    } catch (error) {
      console.error("Error processing Stripe payment:", error);
      const errorMessage =
        error instanceof ConvexError ? error.data : "Unknown error occurred";

      toast({
        title: "Payment failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsProcessingStripePayment(false);
    }
  };

  // Validation for manual payments
  const isPaymentAmountValid = () => {
    if (!selectedContract) return false;
    const enteredAmount = parseCurrencyInput(paymentAmount || "0");
    return enteredAmount >= selectedContract.calculatedAmount;
  };

  const getPaymentValidationMessage = () => {
    if (!selectedContract) return "";
    const enteredAmount = parseCurrencyInput(paymentAmount || "0");
    if (enteredAmount < selectedContract.calculatedAmount) {
      return `Minimum payment amount is ${formatCurrency(selectedContract.calculatedAmount, 2, selectedContract.currency)} (including 20% platform fee)`;
    }
    return "";
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isProcessingStripePayment) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>Process Payment</DialogTitle>
          <DialogDescription>
            Choose how you want to process this payment.
          </DialogDescription>
        </DialogHeader>

        {selectedContract && (
          <div className="space-y-4 overflow-y-auto flex-1 px-1 scrollbar-hide">
            {/* Contract Info */}
            <div className="bg-muted/50 p-4 rounded-lg space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Creator:</span>
                <span className="text-sm font-medium">
                  {selectedContract.creatorName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Campaign:</span>
                <span className="text-sm font-medium">
                  {selectedContract.campaignName}
                </span>
              </div>
              <div className="border-t pt-2 mt-2">
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-primary">
                    Total Amount:
                  </span>
                  <span className="text-sm font-bold text-primary">
                    {formatCurrency(
                      selectedContract.calculatedAmount,
                      2,
                      selectedContract.currency,
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mt-1">
                  <span>Creator payment:</span>
                  <span className="text-green-600 font-medium">
                    {formatCurrency(
                      selectedContract.creatorAmount,
                      2,
                      selectedContract.currency,
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Platform fee (20%):</span>
                  <span className="text-blue-600 font-medium">
                    {formatCurrency(
                      selectedContract.platformFee,
                      2,
                      selectedContract.currency,
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <Tabs
              value={activeTab}
              onValueChange={(value) =>
                setActiveTab(value as "manual" | "stripe")
              }
            >
              <TabsList className="grid w-full grid-cols-1">
                <TabsTrigger value="stripe" className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4" />
                  Stripe Payment
                </TabsTrigger>
                {/* <TabsTrigger value="manual" className="flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  Manual Payment
                </TabsTrigger> */}
              </TabsList>

              {/* Stripe Payment Tab */}
              <TabsContent value="stripe" className="space-y-4 mt-4">
                {isLoadingPaymentMethods ? (
                  <div className="bg-muted/50 p-4 rounded-lg text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      Loading payment information...
                    </p>
                  </div>
                ) : hasPaymentMethod && paymentMethods.length > 0 ? (
                  <>
                    {/* Payment Method Display */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-medium text-primary">
                        Payment Method:
                      </h4>
                      <div className="bg-muted/50 p-4 rounded-lg">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-6 bg-gray-800 rounded text-white text-xs flex items-center justify-center font-bold">
                              {formatCardBrand(paymentMethods[0].brand)}
                            </div>
                            <div>
                              <p className="text-sm font-medium">
                                •••• •••• •••• {paymentMethods[0].last4}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Expires{" "}
                                {paymentMethods[0].expMonth
                                  ?.toString()
                                  .padStart(2, "0")}
                                /{paymentMethods[0].expYear}
                              </p>
                            </div>
                          </div>
                          <RouterLink
                            to="/dashboard/settings/billing"
                            className="text-xs text-blue-600 hover:text-blue-800 underline"
                          >
                            Change
                          </RouterLink>
                        </div>
                      </div>
                    </div>

                    {/* Payment Info */}
                    <div className="bg-blue-50 dark:bg-blue-950/20 p-4 rounded-lg space-y-2">
                      <h4 className="text-sm font-medium text-blue-900 dark:text-blue-100 flex items-center gap-2">
                        💳 Automatic Payment
                      </h4>
                      <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
                        <p>
                          • Payment will be charged to your card automatically
                        </p>
                        <p>
                          • Funds will be transferred directly to the creator
                        </p>
                        <p>
                          • A receipt will be automatically uploaded to the
                          contract
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="bg-amber-50 dark:bg-amber-950/20 p-6 rounded-lg text-center space-y-4">
                    <div className="text-amber-800 dark:text-amber-200">
                      <div className="text-2xl mb-2">💳</div>
                      <h4 className="text-lg font-medium mb-2">
                        Payment Method Required
                      </h4>
                      <p className="text-sm mb-4">
                        You need to add a payment method to your account before
                        you can process automatic payments.
                      </p>
                      <RouterLink
                        to="/dashboard/settings/billing"
                        className="inline-flex items-center justify-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-sm font-medium transition-colors"
                      >
                        Add Payment Method
                      </RouterLink>
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Manual Payment Tab */}
              <TabsContent value="manual" className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="payment-date">Payment Date</Label>
                  <Input
                    id="payment-date"
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    min={minDate}
                    max={new Date().toISOString().split("T")[0]}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Payment date must be between the contract start date and
                    today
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
                  <div className="text-xs space-y-1">
                    <p className="text-muted-foreground">
                      Minimum required:{" "}
                      {formatCurrency(
                        selectedContract.calculatedAmount,
                        2,
                        selectedContract.currency,
                      )}
                    </p>
                    {!isPaymentAmountValid() && paymentAmount && (
                      <p className="text-red-600 font-medium">
                        {getPaymentValidationMessage()}
                      </p>
                    )}
                  </div>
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
                        onChange={onFileChange}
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
              </TabsContent>
            </Tabs>
          </div>
        )}

        <DialogFooter className="flex gap-2 flex-shrink-0 mt-4">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isProcessingStripePayment}
          >
            Cancel
          </Button>

          {activeTab === "stripe" ? (
            hasPaymentMethod ? (
              <Button
                onClick={handleStripePayment}
                disabled={isLoadingPaymentMethods || isProcessingStripePayment}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                {isProcessingStripePayment ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4 mr-2" />
                    Process Payment
                  </>
                )}
              </Button>
            ) : (
              <RouterLink to="/dashboard/settings/billing">
                <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                  Add Payment Method
                </Button>
              </RouterLink>
            )
          ) : (
            <Button
              onClick={onSubmitPayment}
              disabled={
                !paymentDate ||
                !paymentAmount ||
                !isPaymentAmountValid() ||
                isUploading ||
                (receiptMode === "file" && !receiptFile) ||
                (receiptMode === "url" && !receiptUrl.trim()) ||
                isProcessingStripePayment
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
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
