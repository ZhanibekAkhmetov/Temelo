package com.zhanibekakhmetov.temelo.server.share;

import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Turns refusals into RFC 9457 problem details.
 *
 * <p>Each carries a {@code reason} — a short, stable code the app maps to its
 * own localized message — beside the human-readable {@code detail}, which is
 * for logs and for someone reading the API, not for the app's users.
 */
@RestControllerAdvice(assignableTypes = ShareController.class)
class ShareExceptionHandler {

	static final String REASON = "reason";

	@ExceptionHandler(EnvelopeRejectedException.class)
	ProblemDetail rejected(EnvelopeRejectedException ex) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(ex.reason().status(), ex.getMessage());
		problem.setTitle(ex.reason().title());
		problem.setProperty(REASON, ex.reason().code());
		return problem;
	}

	/**
	 * {@code 429} with {@code Retry-After} in whole seconds, rounded up so a
	 * client that waits exactly that long is never refused again by the same
	 * window.
	 */
	@ExceptionHandler(UploadRateLimitedException.class)
	ResponseEntity<ProblemDetail> rateLimited(UploadRateLimitedException ex) {
		Duration retryAfter = ex.retryAfter();
		long seconds = Math.max(1, retryAfter.toSeconds() + ((retryAfter.toNanosPart() > 0) ? 1 : 0));
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
		problem.setTitle("Too many shared timetables");
		problem.setProperty(REASON, "rate-limited");
		return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
			.header(HttpHeaders.RETRY_AFTER, Long.toString(seconds))
			.body(problem);
	}

	@ExceptionHandler(ShareNotFoundException.class)
	ProblemDetail notFound(ShareNotFoundException ex) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
		problem.setTitle("Shared timetable not found");
		problem.setProperty(REASON, "not-found");
		return problem;
	}

}
