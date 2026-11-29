package com.zhanibekakhmetov.temelo.server.share;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

/**
 * Settings for shared timetables, under {@code temelo.share.*}.
 *
 * @param ttl how long a link works after it is created
 * @param maxSize the largest upload accepted, in bytes of the request body. A
 * real {@code .temelo} file is a few kilobytes and the largest the app can
 * produce is a few tens of kilobytes, so the default leaves ample room while
 * keeping one request from taking a meaningful share of a small database.
 * @param rateLimit how many uploads are accepted, under
 * {@code temelo.share.rate-limit.*}
 */
@ConfigurationProperties("temelo.share")
public record ShareProperties(@DefaultValue("14d") Duration ttl, @DefaultValue("1MB") DataSize maxSize,
		@DefaultValue RateLimit rateLimit) {

	public ShareProperties {
		if (ttl.isNegative() || ttl.isZero()) {
			throw new IllegalArgumentException("temelo.share.ttl must be positive, was " + ttl);
		}
		if (maxSize.toBytes() <= 0 || maxSize.toBytes() >= Integer.MAX_VALUE) {
			throw new IllegalArgumentException("temelo.share.max-size must be between 1 byte and 2 GB, was " + maxSize);
		}
	}

	/**
	 * Uploads accepted per window. There are no accounts, so a client is its
	 * network address; the total caps everyone together, which is what bounds
	 * how fast the database can fill whatever the addresses are.
	 *
	 * @param window how long a count lasts before it starts again from zero
	 * @param perClient uploads accepted from one address per window
	 * @param total uploads accepted from all addresses together per window
	 */
	public record RateLimit(@DefaultValue("PT1H") Duration window, @DefaultValue("20") int perClient,
			@DefaultValue("200") int total) {

		public RateLimit {
			if (window.isNegative() || window.isZero()) {
				throw new IllegalArgumentException("temelo.share.rate-limit.window must be positive, was " + window);
			}
			if (perClient < 1 || total < 1) {
				throw new IllegalArgumentException(
						"temelo.share.rate-limit.per-client and .total must be at least 1, were " + perClient + " and "
								+ total);
			}
		}

	}

}
