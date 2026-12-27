import { listAssistantConnections } from '@/server/auth-assistant-connections';
import { sessionRoute } from '@/server/http';

export const GET = sessionRoute(listAssistantConnections);
