// Waits between retries of a failed aggregate poll; one entry per retry.
export const POLL_RETRY_DELAYS = [800, 1600, 3200]
// A poll failure with a message meant for the user as is.
export class PollFailed extends Error {}
