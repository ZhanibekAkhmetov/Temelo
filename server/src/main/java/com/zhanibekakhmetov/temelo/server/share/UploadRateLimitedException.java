package com.zhanibekakhmetov.temelo.server.share;

import java.time.Duration;

/**
 * An upload refused by {@link UploadRateLimiter}: too many timetables shared
 * from one address, or from everyone, in the current window.
 */
class UploadRateLimitedException extends RuntimeException {

	private final Duration retryAfter;

	UploadRateLimitedException(Duration retryAfter) {
		super("Too many timetables have been shared in a short time; try again later");
		this.retryAfter = retryAfter;
	}

	/** How long until the limit that refused the upload starts counting again. */
	Duration retryAfter() {
		return this.retryAfter;
	}

}
