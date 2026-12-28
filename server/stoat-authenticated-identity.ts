import type { Request, RequestHandler, Response } from 'express';

export interface StoatAuthenticatedIdentity {
  userId: string;
  serverId: string;
}

/**
 * Provider adapter contract: verify the actual Stoat-authenticated interaction
 * (for example, a server-side bot/API request) and return its verified actor
 * and server. Never derive this result from req.body, query parameters, or
 * unsigned headers. This module enforces the configured server boundary.
 */
export type StoatRequestVerifier = (
  request: Request,
) => Promise<StoatAuthenticatedIdentity | null>;

const stoatIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

export function createStoatIdentityMiddleware(
  configuredServerId: string,
  verifyRequest: StoatRequestVerifier,
): RequestHandler {
  if (!stoatIdPattern.test(configuredServerId)) {
    throw new Error('A valid configured Stoat server ID is required.');
  }

  return async (request, response, next) => {
    let identity: StoatAuthenticatedIdentity | null;
    try {
      identity = await verifyRequest(request);
    } catch {
      response.status(401).json({ error: 'Stoat authentication failed.' });
      return;
    }

    if (!identity
      || !stoatIdPattern.test(identity.userId)
      || !stoatIdPattern.test(identity.serverId)) {
      response.status(401).json({ error: 'Stoat authentication failed.' });
      return;
    }
    if (identity.serverId !== configuredServerId) {
      response.status(403).json({ error: 'Stoat server is not authorized.' });
      return;
    }

    // Trusted identity is placed in response locals, never copied from request data.
    response.locals.stoatIdentity = Object.freeze({
      userId: identity.userId,
      serverId: identity.serverId,
    } satisfies StoatAuthenticatedIdentity);
    next();
  };
}

/** Read only the principal established by createStoatIdentityMiddleware. */
export function getStoatAuthenticatedIdentity(
  response: Pick<Response, 'locals'>,
): StoatAuthenticatedIdentity | null {
  const identity = response.locals.stoatIdentity as StoatAuthenticatedIdentity | undefined;
  return identity ?? null;
}
