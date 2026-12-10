import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { loadConfig } from '../src/config/env.js';
import { createMcpApp } from '../src/app.js';

export async function createTestOAuthAuthority() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test-key-1';
  publicJwk.use = 'sig';
  publicJwk.alg = 'RS256';

  const jwkSet = createLocalJWKSet({ keys: [publicJwk] });

  async function signAccessToken({
    sub = '670000000000000000000001',
    userId = '670000000000000000000001',
    email = 'manager@kottravai.in',
    role = 'Manager',
    clusterId = 'cluster-madurai',
    artisanId,
    scope = 'mcp erp:read orders:read orders:write inventory:read inventory:write production:read production:write artisans:read procurement:read procurement:write attendance:read payments:read quality:read analytics:read',
    jti = `jti-${Math.random().toString(36).slice(2)}`,
    expiresIn = '10m',
    issuer = 'https://auth.artisanerp.test',
    audience = 'http://127.0.0.1/mcp',
    omitRole = false,
  } = {}) {
    const claims = {
      email,
      scope,
      ...(userId ? { 'https://artisanerp.in/userId': userId } : {}),
      ...(!omitRole && role ? { 'https://artisanerp.in/role': role } : {}),
      ...(clusterId ? { 'https://artisanerp.in/clusterId': clusterId } : {}),
      ...(artisanId ? { 'https://artisanerp.in/artisanId': artisanId } : {}),
    };

    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(sub)
      .setJti(jti)
      .setIssuedAt()
      .setExpirationTime(expiresIn)
      .sign(privateKey);
  }

  return { jwkSet, signAccessToken };
}

export async function startTestMcpServer({
  authority,
  backendClientOverride,
  configOverrides = {},
} = {}) {
  const oauthAuthority = authority || (await createTestOAuthAuthority());

  const config = loadConfig({
    approvalMode: 'browser',
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 0,
    mcpServerUrl: 'http://127.0.0.1/mcp',
    oauthIssuerUrl: 'https://auth.artisanerp.test',
    oauthAudience: 'http://127.0.0.1/mcp',
    internalAssertionSecret: 'test_super_secret_assertion_key_32_bytes_minimum',
    allowInsecureIssuer: true,
    rateLimitMaxRequests: 500,
    ...configOverrides,
  });

  const { app, services, close } = createMcpApp(config, {
    jwkSet: oauthAuthority.jwkSet,
    backendClientOverride,
  });

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const mcpUrl = `${baseUrl}/mcp`;

  return {
    baseUrl,
    mcpUrl,
    config,
    services,
    authority: oauthAuthority,
    async stop() {
      await close();
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    },
  };
}

export async function connectTestMcpClient(mcpUrl, bearerToken) {
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  });
  await client.connect(transport);
  return {
    client,
    transport,
    async disconnect() {
      await transport.close();
    },
  };
}
