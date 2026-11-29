package com.zhanibekakhmetov.temelo.server.health;

/**
 * The body of {@code GET /api/health/live}.
 *
 * @param status always {@code UP}: an answer at all means the process is running
 */
record LivenessResponse(HealthResponse.Status status) {

}
