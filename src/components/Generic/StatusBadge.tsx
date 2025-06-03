import { Badge } from "@/components/ui/badge";

const StatusBadge = ({
  status,
}: {
  status:
    | "draft"
    | "review"
    | "approved"
    | "needs_revision"
    | "pendingApproval"
    | "active"
    | "completed"
    | "terminated";
}) => {
  const variants = {
    draft: "bg-gray-500 text-gray-900",

    review: "bg-yellow-500 text-yellow-900",

    pendingApproval: "bg-blue-500 text-blue-900",

    needs_revision: "bg-red-500 text-red-900",
    terminated: "bg-red-500 text-red-900",

    approved: "bg-green-500 text-green-900",
    active: "bg-green-500 text-green-900",
    completed: "bg-green-500 text-green-900",
  };

  const labels = {
    draft: "Draft",
    review: "In Review",
    pendingApproval: "Pending Approval",
    approved: "Approved",
    needs_revision: "Needs Revision",
    active: "Active",
    completed: "Completed",
    terminated: "Terminated",
  };

  return <Badge className={variants[status]}>{labels[status]}</Badge>;
};

export default StatusBadge;
