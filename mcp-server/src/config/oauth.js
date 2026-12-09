export function buildOAuthMetadataOptions(config) {
  const oauthMetadata = {
    issuer: config.oauth.issuerUrl,
    authorization_endpoint: config.oauth.authorizationEndpoint,
    token_endpoint: config.oauth.tokenEndpoint,
    ...(config.oauth.jwksUri ? { jwks_uri: config.oauth.jwksUri } : {}),
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: config.oauth.scopesSupported,
  };

  if (config.oauth.registrationEndpoint) {
    oauthMetadata.registration_endpoint = config.oauth.registrationEndpoint;
  }

  return {
    oauthMetadata,
    resourceServerUrl: new URL(config.mcpServerUrl),
    scopesSupported: config.oauth.scopesSupported,
    resourceName: 'ArtisanERP MCP Server (Kottravai)',
    dangerouslyAllowInsecureIssuerUrl: config.oauth.allowInsecureIssuer,
  };
}
