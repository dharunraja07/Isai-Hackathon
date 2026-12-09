import crypto from 'node:crypto';
import { SignJWT } from 'jose';
import { AuthenticationError } from '../utils/errors.js';

export function createTokenService(config) {
  const revokedTokens = new Map();

  function pruneExpiredRevocations() {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of revokedTokens.entries()) {
      if (exp <= nowSec) {
        revokedTokens.delete(jti);
      }
    }
  }

  function revokeToken(jti, expiresAtSec = Math.floor(Date.now() / 1000) + 3600) {
    if (!jti || typeof jti !== 'string') return;
    pruneExpiredRevocations();
    revokedTokens.set(jti, expiresAtSec);
  }

  function isTokenRevoked(jti) {
    if (!jti || typeof jti !== 'string') return false;
    pruneExpiredRevocations();
    return revokedTokens.has(jti);
  }

  async function issueBackendAssertion(identity) {
    const secret = config.internalAssertionSecret;
    if (!secret || secret.length < 16) {
      throw new AuthenticationError(
        'MCP backend assertion secret is not configured cleanly on the MCP server.'
      );
    }

    const key = new TextEncoder().encode(secret);
    const ttl = `${config.assertionTtlSeconds}s`;

    const claims = {
      ...(identity.userId ? { userId: identity.userId } : {}),
      ...(identity.email ? { email: identity.email } : {}),
      role: identity.role,
      ...(identity.clusterId ? { clusterId: identity.clusterId } : {}),
    };

    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('artisanerp-mcp')
      .setAudience('artisanerp-backend')
      .setSubject(String(identity.userId || identity.email))
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(ttl)
      .sign(key);
  }

  return {
    revokeToken,
    isTokenRevoked,
    issueBackendAssertion,
  };
}
