export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
};

export const formatNumber = (num: number | undefined) => {
  if (!num) return "-";
  return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
};

export const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

export const truncateText = (text: string, length: number = 10) => {
  return text.length > length ? text.substring(0, length) + "..." : text;
};
