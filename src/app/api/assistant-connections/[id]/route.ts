import { endAssistantConnection } from '@/server/auth-assistant-connections';
import { sessionRoute } from '@/server/http';

export const DELETE = sessionRoute((userId, _request, { id }) => endAssistantConnection(userId, id));
