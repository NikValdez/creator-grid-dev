import { Badge } from "@/components/ui/badge";

const StatusBadge = ({
  status,
}: {
  status: "draft" | "review" | "approved" | "needs_revision";
}) => {
  const variants = {
    draft: "bg-gray-500/10 text-gray-500",
    review: "bg-yellow-500/10 text-yellow-500",
    approved: "bg-green-500/10 text-green-500",
    needs_revision: "bg-red-500/10 text-red-500",
  };

  const labels = {
    draft: "Draft",
    review: "In Review",
    approved: "Approved",
    needs_revision: "Needs Revision",
  };

  return <Badge className={variants[status]}>{labels[status]}</Badge>;
};

export default StatusBadge;
