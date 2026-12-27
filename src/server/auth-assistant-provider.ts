import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { getOAuthProviderState } from '@better-auth/oauth-provider';
import { APIError } from 'better-auth/api';
import { activeAssistantConsent, assistantGeneration } from './auth-assistant-connections';
import {
  ASSISTANT_ACCESS_PREFIX, ASSISTANT_CONSENT, ASSISTANT_LOGIN, ASSISTANT_REFRESH_PREFIX, ASSISTANT_SCOPE,
  assistantResource, digestOAuthToken, matchesAssistantRedirect,
} from './auth-assistant-config';

export const assistantPlugins = [
  mcp({
    loginPage: ASSISTANT_LOGIN,
    consentPage: ASSISTANT_CONSENT,
    resource: assistantResource,
    scopes: [ASSISTANT_SCOPE, 'offline_access'],
    grantTypes: ['authorization_code', 'refresh_token'],
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    advertisedMetadata: { token_endpoint_auth_methods_supported: ['none', 'client_secret_basic', 'client_secret_post'] },
    clientRegistrationDefaultApplicationType: 'infer',
    clientRegistrationRequirePKCE: true,
    validateRedirectUri: matchesAssistantRedirect,
    codeExpiresIn: 120,
    accessTokenExpiresIn: 3600,
    refreshTokenReuseInterval: 0,
    rateLimit: { register: { window: 60, max: 8 } },
    // Opaque tokens let the resource server check the live connection on every call.
    disableJwtPlugin: true,
    prefix: { opaqueAccessToken: ASSISTANT_ACCESS_PREFIX, refreshToken: ASSISTANT_REFRESH_PREFIX },
    storeTokens: { hash: digestOAuthToken },
    postLogin: {
      page: ASSISTANT_CONSENT,
      shouldRedirect: () => false,
      consentReferenceId: async ({ user }) => {
        const state = await getOAuthProviderState();
        const clientId = new URLSearchParams(state?.query).get('client_id');
        return clientId ? assistantGeneration(user.id, clientId) : undefined;
      },
    },
    customTokenResponseFields: async ({ verificationValue, user }) => {
      if (verificationValue) {
        const clientId = verificationValue.query.client_id;
        if (!user || !clientId || !await activeAssistantConsent(user.id, clientId, verificationValue.referenceId)) {
          throw new APIError('BAD_REQUEST', { error: 'invalid_grant' });
        }
      }
      return {};
    },
  }),
  cimd({ metadataProfile: 'mcp-2026-07-28', fetchClientMetadataResource }),
];
