import { Badge } from "@/components/ui/badge";

const StatusBadge = ({
  status,
}: {
  status:
    | "draft"
    | "review"
    | "ended"
    | "approved"
    | "needs_revision"
    | "pending"
    | "pendingApproval"
    | "active"
    | "completed"
    | "terminated"
    | "rejected"
    | "public"
    | "private";
}) => {
  const variants = {
    draft: "bg-gray-500 text-gray-900",
    private: "bg-gray-500 text-gray-900",

    review: "bg-yellow-500 text-yellow-900",

    pending: "bg-blue-500 text-blue-900",
    pendingApproval: "bg-blue-500 text-blue-900",

    needs_revision: "bg-red-500 text-red-900",
    terminated: "bg-red-500 text-red-900",
    ended: "bg-red-500 text-red-900",
    rejected: "bg-red-500 text-red-900",

    approved: "bg-green-500 text-green-900",
    active: "bg-green-500 text-green-900",
    completed: "bg-green-500 text-green-900",
    public: "bg-green-500 text-green-900",
  };

  const labels = {
    draft: "Draft",
    review: "In Review",
    pending: "Pending",
    pendingApproval: "Pending Approval",
    approved: "Approved",
    needs_revision: "Needs Revision",
    active: "Active",
    completed: "Completed",
    terminated: "Terminated",
    ended: "Ended",
    rejected: "Rejected",
    public: "Public",
    private: "Private",
  };

  return <Badge className={variants[status]}>{labels[status]}</Badge>;
};

export default StatusBadge;
