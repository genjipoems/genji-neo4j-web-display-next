import { getSession } from '../../../neo4j_driver/route.prod.js';   // adjust depth
import { checkServerSideAdmin } from '../../../../../lib/auth-utils'; // adjust depth

export async function GET() {
  const { isAdmin } = await checkServerSideAdmin();
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const session = await getSession();
  try {
    const res = await session.run(
      `MATCH (s:Source) WHERE s.title IS NOT NULL
       RETURN DISTINCT s.title AS title ORDER BY title`
    );
    return Response.json(res.records.map(r => r.get('title')));
  } finally {
    await session.close();
  }
}