import { createRemoteJWKSet, jwtVerify } from 'jose';
import { OAuthError, OAuthErrorCode } from '@modelcontextprotocol/server';
import { VALID_ROLES } from './identity-constants.js';
import { deriveKey } from '../oauth/crypto.js';

const ALLOWED_OAUTH_ALGS = ['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256', 'EdDSA'];

function parseScopes(payload) {
  if (typeof payload.scope === 'string') {
    return payload.scope
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(payload.scp)) {
    return payload.scp.map((s) => String(s).trim()).filter(Boolean);
  }
  if (Array.isArray(payload.permissions)) {
    return payload.permissions.map((s) => String(s).trim()).filter(Boolean);
  }
  return [];
}

function readClaim(payload, keys) {
  for (const key of keys) {
    if (key && payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
      return payload[key];
    }
  }
  return undefined;
}

export function createOAuthTokenVerifier(config, { tokenService, jwkSet } = {}) {
  let remoteJwks = jwkSet || null;

  function getJwks() {
    if (!remoteJwks) {
      remoteJwks = createRemoteJWKSet(new URL(config.oauth.jwksUri), {
        cooldownDuration: 30000,
        cacheMaxAge: 600000,
        timeoutDuration: 5000,
      });
    }
    return remoteJwks;
  }

  return {
    async verifyAccessToken(token) {
      if (!token || typeof token !== 'string') {
        throw new OAuthError(OAuthErrorCode.InvalidToken, 'Missing bearer access token.');
      }

      let verified;
      try {
        // Built-in mode: tokens are HS256, signed by this server with a purpose-bound key.
        // External mode: asymmetric algorithms only (HS256/none are rejected: alg-confusion guard).
        verified = config.oauth.builtin
          ? await jwtVerify(token, deriveKey(config.oauth.signingSecret, 'access'), {
              algorithms: ['HS256'],
              issuer: config.oauth.issuerUrl,
              audience: config.oauth.audience,
              clockTolerance: 5,
            })
          : await jwtVerify(token, getJwks(), {
              algorithms: ALLOWED_OAUTH_ALGS,
              issuer: config.oauth.issuerUrl,
              audience: config.oauth.audience,
              clockTolerance: 5,
            });
      } catch (err) {
        const reason =
          err?.code === 'ERR_JWT_EXPIRED'
            ? 'Access token has expired.'
            : 'Invalid or untrusted access token.';
        throw new OAuthError(OAuthErrorCode.InvalidToken, reason);
      }

      const { payload } = verified;

      if (payload.jti && tokenService?.isTokenRevoked(String(payload.jti))) {
        throw new OAuthError(OAuthErrorCode.InvalidToken, 'Access token has been revoked.');
      }

      const role = readClaim(payload, [config.oauth.roleClaim, 'role']);
      if (!role || !VALID_ROLES.has(role)) {
        throw new OAuthError(
          OAuthErrorCode.InvalidToken,
          'Access token does not carry a valid ArtisanERP role claim.'
        );
      }

      const userId = readClaim(payload, [config.oauth.userIdClaim, 'userId']);
      const email = readClaim(payload, [config.oauth.emailClaim, 'email']);
      const clusterId = readClaim(payload, [config.oauth.clusterClaim, 'clusterId']);
      const artisanId = readClaim(payload, [config.oauth.artisanIdClaim, 'artisanId']);

      if (!userId && !email) {
        throw new OAuthError(
          OAuthErrorCode.InvalidToken,
          'Access token must identify an ArtisanERP user (userId or email).'
        );
      }

      const scopes = parseScopes(payload);
      const clientId = String(payload.azp || payload.client_id || payload.sub || 'mcp-client');
      const expiresAt = typeof payload.exp === 'number' ? payload.exp : Math.floor(Date.now() / 1000) + 300;

      const identity = {
        sub: String(payload.sub || userId || email),
        userId: userId ? String(userId) : undefined,
        email: email ? String(email).toLowerCase() : undefined,
        role,
        clusterId: clusterId ? String(clusterId) : undefined,
        artisanId: artisanId ? String(artisanId) : undefined,
        scopes,
        clientId,
        jti: payload.jti ? String(payload.jti) : undefined,
        authMethod: 'oauth2',
      };

      return {
        token,
        clientId,
        scopes,
        expiresAt,
        extra: {
          identity,
        },
      };
    },
  };
}
