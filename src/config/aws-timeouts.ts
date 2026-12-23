/**
 * Time limits for AWS SDK calls, passed as a client's `requestHandler`.
 *
 * The SDK sets no limit by default, so one stalled connection would use up the
 * whole Lambda run and the configured retries would never start. AWS calls in
 * the same Region normally answer in milliseconds. These limits leave room for
 * a cold connection, and for every attempt to fail within the 15-second
 * webhook run.
 *
 * `throwOnRequestTimeout` is required: without it the SDK only logs a warning
 * when `requestTimeout` passes, and keeps waiting.
 */
export const AWS_REQUEST_TIMEOUTS = {
  connectionTimeout: 1000,
  requestTimeout: 2000,
  throwOnRequestTimeout: true,
} as const;
