/** The columns of a delivery row, and the stacked arrangement on phones. */
export const DELIVERY_GRID = [
  "grid w-full grid-cols-[auto_1fr_auto] gap-x-2 gap-y-1 py-2.75 text-left",
  "[grid-template-areas:'event_event_time'_'id_repo_repo'_'status_status_status']",
  "md:grid-cols-[96px_80px_190px_1fr_130px] md:gap-x-4",
  "md:[grid-template-areas:'time_id_repo_event_status']",
].join(" ");
