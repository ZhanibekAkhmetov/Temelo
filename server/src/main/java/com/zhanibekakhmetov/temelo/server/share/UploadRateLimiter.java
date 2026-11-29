package com.zhanibekakhmetov.temelo.server.share;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

/**
 * Decides whether one more timetable may be shared right now: at most
 * {@code perClient} uploads from one address, and {@code total} from everyone,
 * per window ({@link ShareProperties.RateLimit}).
 *
 * <p>Fixed windows, counted in memory. That is deliberately simple: the server
 * runs as one instance, a restart forgetting the counts costs nothing worse
 * than a fresh window, and the limit exists to stop a script from filling the
 * database, not to meter anyone precisely. The total is checked first, so a
 * flood from many addresses is refused without growing the per-address table;
 * that table only ever holds addresses that were let through in the current
 * window, and windows that have ended are dropped as it grows.
 */
@Component
class UploadRateLimiter {

	/** Past this many addresses, ended windows are swept out before adding another. */
	private static final int SWEEP_THRESHOLD = 1_000;

	private final Clock clock;

	private final ShareProperties.RateLimit limits;

	private final Map<String, Window> perClient = new HashMap<>();

	private Window total;

	UploadRateLimiter(Clock clock, ShareProperties properties) {
		this.clock = clock;
		this.limits = properties.rateLimit();
	}

	/**
	 * Counts an upload from {@code client} if both limits allow it.
	 * @param client the address the upload came from
	 * @return empty when the upload may go ahead (and has been counted), or how
	 * long until the limit that refused it starts counting again
	 */
	synchronized Optional<Duration> tryAcquire(String client) {
		Instant now = this.clock.instant();
		if (this.total == null || this.total.hasEnded(now)) {
			this.total = new Window(now);
		}
		if (this.total.count >= this.limits.total()) {
			return Optional.of(this.total.remaining(now));
		}
		Window window = this.perClient.get(client);
		if (window == null || window.hasEnded(now)) {
			if (window == null && this.perClient.size() >= SWEEP_THRESHOLD) {
				this.perClient.values().removeIf((existing) -> existing.hasEnded(now));
			}
			window = new Window(now);
			this.perClient.put(client, window);
		}
		if (window.count >= this.limits.perClient()) {
			return Optional.of(window.remaining(now));
		}
		window.count++;
		this.total.count++;
		return Optional.empty();
	}

	/** How many addresses are being counted — for tests of the sweep. */
	synchronized int trackedClients() {
		return this.perClient.size();
	}

	private final class Window {

		private final Instant end;

		private int count;

		Window(Instant start) {
			this.end = start.plus(UploadRateLimiter.this.limits.window());
		}

		boolean hasEnded(Instant now) {
			return !now.isBefore(this.end);
		}

		Duration remaining(Instant now) {
			return Duration.between(now, this.end);
		}

	}

}
