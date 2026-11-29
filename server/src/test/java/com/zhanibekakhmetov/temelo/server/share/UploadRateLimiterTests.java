package com.zhanibekakhmetov.temelo.server.share;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.util.unit.DataSize;

import com.zhanibekakhmetov.temelo.server.MutableClock;

/**
 * The upload limits on their own, with a clock the tests move: per address,
 * for everyone together, and what a window ending does.
 */
class UploadRateLimiterTests {

	private static final Instant START = Instant.parse("2026-11-29T10:00:00Z");

	private final MutableClock clock = new MutableClock(START);

	private UploadRateLimiter limiter(int perClient, int total) {
		ShareProperties properties = new ShareProperties(Duration.ofDays(14), DataSize.ofMegabytes(1),
				new ShareProperties.RateLimit(Duration.ofHours(1), perClient, total));
		return new UploadRateLimiter(this.clock, properties);
	}

	@Test
	void anAddressMayUploadUpToItsLimitAndIsThenToldHowLongToWait() {
		UploadRateLimiter limiter = limiter(3, 100);
		for (int i = 0; i < 3; i++) {
			assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();
		}
		this.clock.advance(Duration.ofMinutes(20));

		assertThat(limiter.tryAcquire("203.0.113.7")).contains(Duration.ofMinutes(40));
	}

	@Test
	void oneAddressUsingItsLimitDoesNotAffectAnother() {
		UploadRateLimiter limiter = limiter(1, 100);
		assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();
		assertThat(limiter.tryAcquire("203.0.113.7")).isPresent();

		assertThat(limiter.tryAcquire("198.51.100.4")).isEmpty();
	}

	@Test
	void anAddressMayUploadAgainOnceItsWindowHasEnded() {
		UploadRateLimiter limiter = limiter(1, 100);
		assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();
		assertThat(limiter.tryAcquire("203.0.113.7")).isPresent();

		this.clock.advance(Duration.ofHours(1));

		assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();
	}

	@Test
	void theTotalCapsEveryoneTogetherWhateverTheirAddresses() {
		UploadRateLimiter limiter = limiter(10, 3);
		assertThat(limiter.tryAcquire("203.0.113.1")).isEmpty();
		assertThat(limiter.tryAcquire("203.0.113.2")).isEmpty();
		assertThat(limiter.tryAcquire("203.0.113.3")).isEmpty();
		this.clock.advance(Duration.ofMinutes(45));

		assertThat(limiter.tryAcquire("203.0.113.4")).contains(Duration.ofMinutes(15));
		// Refused by the total before an address is looked at, so a flood from
		// fresh addresses does not grow the table.
		assertThat(limiter.trackedClients()).isEqualTo(3);
	}

	@Test
	void anUploadRefusedForItsAddressDoesNotUseUpTheTotal() {
		UploadRateLimiter limiter = limiter(1, 2);
		assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();
		assertThat(limiter.tryAcquire("203.0.113.7")).isPresent();
		assertThat(limiter.tryAcquire("203.0.113.7")).isPresent();

		assertThat(limiter.tryAcquire("198.51.100.4")).isEmpty();
	}

	@Test
	void addressesWhoseWindowHasEndedAreForgottenAsTheTableGrows() {
		UploadRateLimiter limiter = limiter(1, 5_000);
		for (int i = 0; i < 1_000; i++) {
			assertThat(limiter.tryAcquire("10.0." + (i / 256) + "." + (i % 256))).isEmpty();
		}
		assertThat(limiter.trackedClients()).isEqualTo(1_000);

		this.clock.advance(Duration.ofHours(1));
		assertThat(limiter.tryAcquire("203.0.113.7")).isEmpty();

		assertThat(limiter.trackedClients()).isEqualTo(1);
	}

}
