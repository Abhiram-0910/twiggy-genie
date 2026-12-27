import { ourFault } from '@/server/fault';
import { reply } from '@/server/http';
import { kitchenRecord } from '@/server/kitchen-record';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return Response.json({ ok: true, record: await kitchenRecord(id) });
  } catch (error) {
    return reply(ourFault('GET /api/restaurants/[id]/kitchen-record', error));
  }
}
