/** What each report number means. Shown next to the figure, so nobody has to guess what "revenue" includes. */
export const REPORT_METRIC_DEF: Record<string, string> = {
  Revenue: "Gross order value of paid, shipped and delivered orders. Refunds are not subtracted.",
  Orders: "Paid, shipped and delivered orders in the period.",
  "Avg. order value": "Revenue ÷ orders.",
  Refunds: "Refunded orders: count and amount.",
  "Return rate": "Returned units ÷ units sold.",
};
