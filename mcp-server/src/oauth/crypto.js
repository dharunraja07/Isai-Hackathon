import crypto from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

// Every token type uses its own key derived from MCP_OAUTH_SIGNING_SECRET, so a
// refresh/code/approval token can never be replayed as an access token (or vice versa).
const keyCache = new Map();
export function deriveKey(secret, purpose) {
  const cacheKey = `${purpose}:${secret}`;
  if (!keyCache.has(cacheKey)) {
    keyCache.set(
      cacheKey,
      crypto.createHmac('sha256', secret).update(`artisanerp-mcp:${purpose}`).digest()
    );
  }
  return keyCache.get(cacheKey);
}

export async function signToken(secret, purpose, claims, { issuer, audience, expiresInSeconds, subject }) {
  let jwt = new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds);
  if (subject) jwt = jwt.setSubject(String(subject));
  return jwt.sign(deriveKey(secret, purpose));
}

export async function verifyToken(secret, purpose, token, { issuer, audience }) {
  const { payload } = await jwtVerify(token, deriveKey(secret, purpose), {
    algorithms: ['HS256'],
    issuer,
    audience,
    clockTolerance: 5,
  });
  return payload;
}

export function pkceChallengeFromVerifier(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
