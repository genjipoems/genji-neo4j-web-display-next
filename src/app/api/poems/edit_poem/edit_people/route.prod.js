import { getSession } from '../../../neo4j_driver/route.prod.js';
import { checkServerSideAdmin } from '../../../../../lib/auth-utils';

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
    `MATCH (p:People)-[:AUTHOR_OF]->() WHERE p.name IS NOT NULL
    RETURN DISTINCT p.name AS name ORDER BY name`
    );
    return Response.json(res.records.map(r => r.get('name')));
  } finally {
    await session.close();
  }
}