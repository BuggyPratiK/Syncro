/**
 * The columns of the Activity list, shared by its heading, rows and skeleton.
 * Branch has a column from xl up; narrower screens show it in the open row.
 */
export const DELIVERY_COLUMNS = [
  "md:grid-cols-[80px_minmax(0,1.2fr)_minmax(0,1fr)_80px_76px] md:gap-x-5",
  "xl:grid-cols-[96px_minmax(0,1.5fr)_minmax(0,1fr)_104px_120px_104px]",
].join(" ");

/** A row. On phones: event and time, then repository and status. */
export const DELIVERY_ROW = [
  "grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1",
  "py-2.75 pl-2.5 pr-3 text-left",
  "[grid-template-areas:'event_time'_'repo_status']",
  "md:[grid-template-areas:'time_event_repo_ref_status']",
  "xl:[grid-template-areas:'time_event_repo_ref_branch_status']",
  DELIVERY_COLUMNS,
].join(" ");

/** Starts an open row's details in line with the Event column. */
export const DELIVERY_DETAIL_INSET = "pl-2.5 pr-3 md:pl-27.5 xl:pl-31.5";
