import { getSession } from '../../../neo4j_driver/route.prod.js';
import { checkServerSideAdmin } from '../../../../../lib/auth-utils';

// Frontend field name -> actual Neo4j property name.
// Only plain SET-able properties belong here. Fields that are really
// relationships (age, season, speaker, places, etc.) get their own
// dedicated handler below and must NOT be added to this map.
const SCALAR_FIELD_MAP = {
  paperMediumType: 'paper_or_medium_type',
  deliveryStyle: 'delivery_style',
  handwritingDescription: 'handwriting_description',
  narrativeContext: 'narrative_context',
  spokenwrittenevidence: 'evidence_for_spoken_or_written',
  paraphrase: 'paraphrase',
  notes: 'notes',
};
const VALID_SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

const CHARACTER_RELATION_MAP = {
  messenger: 'MESSENGER_OF',
  proxy: 'PROXY_POET_OF',
  speaker: 'SPEAKER_OF',
};

const VALID_POETIC_TECHNIQUES = [
  'kakekotoba',
  'engo',
  'utamakura',
  'makurakotoba',
];

const VALID_SPOKEN_WRITTEN = [
  'Spoken',
  'Written'
];

const VALID_POEM_TYPES = [
    'Proffered Poem',
    'Reply Poem',
    'Soliloquy',
    'Group Poem'
];

const ALL_POEM_TYPES = [
    "Character Name Poem",
    "Soliloquy",
    "Proxy Poem",
    "Group Poem",
    "Reply Poem",
    "Proffered Poem",
    "Morning After Poem",
    "Inset on the page by Waley",
    "Omitted by Seidensticker",
    "Bad Poems",
    "Mourning Poem",
    "Omitted By Waley",
    "Contain_a_Pronoun",
    "Contain_a_Pronoun",
    "Contain_a_Person_Noun",
    "Contain_a_Person_Noun",
    "no reply",
    "unmatched",
    "Spirit Posession Poem"
];

const EDITABLE_PW_FIELDS = ['kanji_hiragana', 'name', 'english_equiv', 'gloss'];

async function updateScalarProperty(pnum, field, value ) {
  const propName = SCALAR_FIELD_MAP[field];
  if (!propName) {
    throw new Error(`Field "${field}" is not editable via updateScalarProperty`);
  }

  const session = await getSession();
  try {
    // propName comes only from our fixed map above, never from raw
    // user input, so it's safe to interpolate into the SET clause.
    const result = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})
       SET g.${propName} = $value, g.last_updated = datetime()
       RETURN g`,
      { pnum: pnum.toString(), value: value || null }
    );

    if (result.records.length === 0) {
      throw new Error(`No poem found with pnum ${pnum}`);
    }
    return result.records[0].get('g').properties;
  } finally {
    await session.close();
  }
}
async function updatecompevidence(pnum, value ) {

  const session = await getSession();
  try {
    // propName comes only from our fixed map above, never from raw
    // user input, so it's safe to interpolate into the SET clause.
    const result = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:PLACE_OF_COMPOSITION]->(p:Place)
       SET r.evidence = $value, g.last_updated = datetime()
       RETURN g`,
      { pnum: pnum.toString(), value: value || null }
    );

    if (result.records.length === 0) {
      throw new Error(`No poem found with pnum ${pnum}`);
    }
    return result.records[0].get('g').properties;
  } finally {
    await session.close();
  }
}

async function updaterecevidence(pnum, value ) {

  const session = await getSession();
  try {
    // propName comes only from our fixed map above, never from raw
    // user input, so it's safe to interpolate into the SET clause.
    const result = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:PLACE_OF_RECEIPT]->(p:Place)
       SET r.evidence = $value, g.last_updated = datetime()
       RETURN g`,
      { pnum: pnum.toString(), value: value || null }
    );

    if (result.records.length === 0) {
      throw new Error(`No poem found with pnum ${pnum}`);
    }
    return result.records[0].get('g').properties;
  } finally {
    await session.close();
  }
}
async function updateSpokenWritten(pnum, { spoken, written }) {
  if (typeof spoken !== 'boolean' || typeof written !== 'boolean') {
    throw new Error('spoken and written must be booleans');
  }
  const session = await getSession();
  try {
    const result = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})
       SET g.spoken = $spoken,
           g.written = $written,
           g.last_updated = datetime()
       RETURN g`,
      {
        pnum: pnum.toString(),
        spoken: String(spoken),    // 'true' / 'false'
        written: String(written),
      }
    );
    if (result.records.length === 0) {
      throw new Error(`No poem found with pnum ${pnum}`);
    }
    return result.records[0].get('g').properties;
  } finally {
    await session.close();
  }
}

async function updateSeason(pnum, value) {
  const session = await getSession();
  try {
    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:IN_SEASON_OF]->(:Season) DELETE r`,
      { pnum: pnum.toString() }
    );

    const trimmed = (value ?? '').toString().trim();
    if (!trimmed) return { pnum, season: null };

    if (!VALID_SEASONS.includes(trimmed)) {
      throw new Error(`Invalid season: ${trimmed}`);
    }

    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})
       MATCH (s:Season {name: $season})
       CREATE (g)-[r:IN_SEASON_OF]->(s)`,
      { pnum: pnum.toString(), season: trimmed }
    );

    return { pnum, season: trimmed };
  } finally {
    await session.close();
  }
}

async function updateCharacterRelation(pnum, relType, value) {
  const session = await getSession();
  try {
    await session.run(
      `MATCH (c:Character)-[r:${relType}]->(g:Genji_Poem {pnum: $pnum}) DELETE r`,
      { pnum: pnum.toString() }
    );

    const name = (value ?? '').toString().trim();
    if (!name) return { pnum, [relType]: null };

    await session.run(`MERGE (c:Character {name: $name})`, { name });
    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})
       MATCH (c:Character {name: $name})
       CREATE (c)-[r:${relType}]->(g)`,
      { pnum: pnum.toString(), name }
    );

    return { pnum, value: name };
  } finally {
    await session.close();
  }
}

async function upsertPoemTranslation(pnum, translator, value) {
  if (!htmlToPlain(value)) throw new Error('Please enter a translation');
  const text = String(value).trim();

  const session = await getSession();
  try {
    const tx = session.beginTransaction();
    try {
      const existing = await tx.run(
        `MATCH (:Translator {name: $translator})-[:TRANSLATOR_OF]->(t:Translation)
               -[:TRANSLATION_OF]->(:Genji_Poem {pnum: $pnum})
         SET t.translation = $text
         RETURN count(t) AS n`,
        { pnum: pnum.toString(), translator, text }
      );

      if (existing.records[0].get('n').toNumber() === 0) {
        const created = await tx.run(
          `MATCH (g:Genji_Poem {pnum: $pnum})
           MATCH (tr:Translator {name: $translator})
           CREATE (t:Translation {translation: $text})
           CREATE (t)-[:TRANSLATION_OF {translator: $translator}]->(g)
           CREATE (tr)-[:TRANSLATOR_OF]->(t)
           RETURN count(t) AS n`,
          { pnum: pnum.toString(), translator, text }
        );
        if (created.records.length === 0) {
          throw new Error(`Poem ${pnum} or translator "${translator}" not found`);
        }
      }

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum}) SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );
      await tx.commit();
      return { pnum, translator, value: text };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  } finally {
    await session.close();
  }
}

async function deletePoemTranslation(pnum, translator) {
  if (!translator) throw new Error('translator is required');

  const session = await getSession();
  try {
    const tx = session.beginTransaction();
    try {
      // 1. Delete the translation. DETACH is required: it removes the node's edges too.
      const res = await tx.run(
        `MATCH (:Translator {name: $translator})-[:TRANSLATOR_OF]->(t:Translation)
               -[:TRANSLATION_OF]->(:Genji_Poem {pnum: $pnum})
         WITH collect(t) AS ts
         FOREACH (x IN ts | DETACH DELETE x)
         RETURN size(ts) AS n`,
        { pnum: pnum.toString(), translator }
      );
      if (res.records[0].get('n').toNumber() === 0) {
        throw new Error(`No translation by ${translator} found for this poem`);
      }

      // 2. Does the translator have anything else attached?
      const links = await tx.run(
        `MATCH (tr:Translator {name: $translator})
         OPTIONAL MATCH (tr)-[r]-()
         RETURN count(r) AS n`,
        { translator }
      );
      const hasMore = links.records[0].get('n').toNumber() > 0;

      // 3. Only if nothing is left, delete the translator. Plain DELETE is the safety check.
      let translatorDeleted = false;
      if (!hasMore) {
        await tx.run(
          `MATCH (tr:Translator {name: $translator}) DELETE tr`,
          { translator }
        );
        translatorDeleted = true;
      }

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum}) SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );
      await tx.commit();
      return { pnum, translator, deleted: true, translatorDeleted };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  } finally {
    await session.close();
  }
}

async function addInternalAllusion(pnum, target) {
  const t = htmlToPlain(target);
  if (!t) throw new Error('Choose a poem');
  if (t === pnum.toString()) throw new Error('A poem cannot allude to itself');

  const session = await getSession();
  try {
    const check = await session.run(
      `OPTIONAL MATCH (s:Genji_Poem {pnum: $target})
       OPTIONAL MATCH (:Genji_Poem {pnum: $pnum})-[r:INTERNAL_ALLUSION_TO]->(s)
       RETURN count(DISTINCT s) AS found, count(r) AS existing`,
      { pnum: pnum.toString(), target: t }
    );
    if (check.records[0].get('found').toNumber() === 0) throw new Error(`Poem "${t}" not found`);
    if (check.records[0].get('existing').toNumber() > 0) throw new Error('That internal allusion already exists');

    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum}), (s:Genji_Poem {pnum: $target})
       CREATE (g)-[:INTERNAL_ALLUSION_TO]->(s)
       SET g.last_updated = datetime()`,
      { pnum: pnum.toString(), target: t }
    );
    return { pnum, target: t };
  } finally {
    await session.close();
  }
}

async function updateInternalAllusionEvidence(pnum, targetPnum, value) {
  const target = htmlToPlain(targetPnum);
  if (!target) throw new Error('targetPnum is required');

  const session = await getSession();
  try {
    const result = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:INTERNAL_ALLUSION_TO]->(:Genji_Poem {pnum: $target})
       SET r.evidence = $value, g.last_updated = datetime()
       RETURN count(r) AS n`,
      {
        pnum: pnum.toString(),
        target: target.toString(),
        value: value || null,
      }
    );

    if (result.records[0].get('n').toNumber() === 0) {
      throw new Error('Internal allusion not found');
    }
    return { pnum, targetPnum: target, field: 'internalAllusionEvidence', value };
  } finally {
    await session.close();
  }
}

async function deleteInternalAllusion(pnum, target) {
  if (!target) throw new Error('targetPnum is required');
  const session = await getSession();
  try {
    const res = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:INTERNAL_ALLUSION_TO]->(:Genji_Poem {pnum: $target})
       WITH g, collect(r) AS rs
       FOREACH (x IN rs | DELETE x)
       SET g.last_updated = datetime()
       RETURN size(rs) AS n`,
      { pnum: pnum.toString(), target }
    );
    if (res.records[0].get('n').toNumber() === 0) throw new Error('Internal allusion not found');
    return { pnum, target, deleted: true };
  } finally {
    await session.close();
  }
}

async function updateAge(pnum, value) {
  const session = await getSession();
  try {
    // Mirrors the relationship-based age logic from the bulk edit route:
    // age lives on a separate Genji_Age node, not as a plain property.
    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:AT_GENJI_AGE_OF]->(:Genji_Age)
       DELETE r`,
      { pnum: pnum.toString() }
    );

    const trimmed = (value ?? '').toString().trim();
    if (!trimmed) {
      // Clearing the age: relationship removed above, nothing more to do.
      return { pnum, age: null };
    }

    const ageValue = parseInt(trimmed, 10);
    if (isNaN(ageValue) || ageValue <= 0) {
      throw new Error('Age must be a positive integer');
    }

    await session.run(`MERGE (a:Genji_Age {age: $ageValue})`, { ageValue });

    await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})
       MATCH (a:Genji_Age {age: $ageValue})
       CREATE (g)-[r:AT_GENJI_AGE_OF]->(a)`,
      { pnum: pnum.toString(), ageValue }
    );

    return { pnum, age: ageValue };
  } finally {
    await session.close();
  }
}

async function updatePoemType(pnum, value) {
  const selected = Array.isArray(value)
    ? value
        .flatMap(item => {
          if (Array.isArray(item)) {
            return item[1] ? [item[0]] : [];
          }
          return [item];
        })
        .map(item => String(item).trim())
        .filter(Boolean)
    : [];

  const normalized = [...new Set(selected)];

  const invalid = normalized.filter(
    type => !VALID_POEM_TYPES.includes(type)
  );

  if (invalid.length > 0) {
    throw new Error(`Invalid poem type(s): ${invalid.join(', ')}`);
  }

  const session = await getSession();

  try {
    const tx = session.beginTransaction();

    try {
      // Only delete TAGGED_AS edges pointing at poem-type tags — leaves other tags (e.g. "bad poem") untouched
      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})-[r:TAGGED_AS]->(pt:Tag)
         WHERE pt.Type IN $allPoemTypes
         DELETE r`,
        {
          pnum: pnum.toString(),
          allPoemTypes: VALID_POEM_TYPES,
        }
      );

      if (normalized.length > 0) {
        await tx.run(
          `MATCH (g:Genji_Poem {pnum: $pnum})
           MATCH (pt:Tag)
           WHERE pt.Type IN $types
           MERGE (g)-[:TAGGED_AS]->(pt)`,
          {
            pnum: pnum.toString(),
            types: normalized,
          }
        );
      }

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})
         SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );

      await tx.commit();

      return { pnum, poemType: normalized };
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  } finally {
    await session.close();
  }
}
// Delete these nodes if nothing else points at them (never user accounts)
const dropIfOrphan = (tx, ids) =>
  ids.length
    ? tx.run(
        `MATCH (n) WHERE elementId(n) IN $ids AND NOT (n)--() AND coalesce(n.is_user,'false') <> 'true'
         DELETE n`,
        { ids }
      )
    : null;

// Kanji first: creates the Honka (or reuses one with identical text) and links it to the poem.
async function addAllusion(pnum, value) {
  const text = htmlToPlain(value);
  if (!text) throw new Error('Original text cannot be empty');

  const session = await getSession();
  try {
    const tx = session.beginTransaction();
    try {
      const mine = await tx.run(
        `MATCH (:Genji_Poem {pnum: $pnum})-[:ALLUDES_TO]->(h:Honka) RETURN h.Honka AS text`,
        { pnum: pnum.toString() }
      );
      if (mine.records.some(r => normalizeWs(r.get('text')) === normalizeWs(text))) {
        throw new Error('This poem already has that allusion');
      }

      const found = await tx.run(`MATCH (h:Honka {Honka: $text}) RETURN elementId(h) AS id LIMIT 1`, { text });
      const res = found.records.length
        ? await tx.run(
            `MATCH (g:Genji_Poem {pnum: $pnum})
             MATCH (h:Honka) WHERE elementId(h) = $id
             MERGE (g)-[:ALLUDES_TO]->(h)
             SET g.last_updated = datetime()
             RETURN count(g) AS n`,
            { pnum: pnum.toString(), id: found.records[0].get('id') }
          )
        : await tx.run(
            `MATCH (g:Genji_Poem {pnum: $pnum})
             OPTIONAL MATCH (x:Honka) WHERE x.id =~ 'H[0-9]+'
             WITH g, coalesce(max(toInteger(substring(x.id, 1))), -1) + 1 AS next
             CREATE (h:Honka {Honka: $text, id: 'H' + toString(next)})
             CREATE (g)-[:ALLUDES_TO]->(h)
             SET g.last_updated = datetime()
             RETURN count(h) AS n`,
            { pnum: pnum.toString(), text }
          );
      if (res.records[0].get('n').toNumber() === 0) throw new Error(`No poem found with pnum ${pnum}`);

      await tx.commit();
      return { pnum, field: 'allusionAdd', value: text };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  } finally {
    await session.close();
  }
}

const deleteAllusionTranslation = (pnum, honka, translator) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    if (!translator) throw new Error('translator is required');

    const res = await tx.run(
      `MATCH (h:Honka)<-[:TRANSLATION_OF]-(t:Translation)<-[:TRANSLATOR_OF]-(p:People {name: $translator})
       WHERE elementId(h) = $id
       WITH collect(t) AS ts, collect(DISTINCT elementId(p)) AS pids
       FOREACH (x IN ts | DETACH DELETE x)
       RETURN size(ts) AS n, pids`,
      { id, translator }
    );
    if (res.records[0].get('n').toNumber() === 0) {
      throw new Error(`No translation by ${translator} found`);
    }
    await dropIfOrphan(tx, res.records[0].get('pids'));
    return { pnum, field: 'allusionTranslationDelete', deleted: true };
  });
// Unlink from this poem. If no other poem uses the Honka, delete it, its translation
// nodes, and any poet/source left with no relationships.
const deleteAllusion = (pnum, honka) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    await tx.run(
      `MATCH (:Genji_Poem {pnum: $pnum})-[r:ALLUDES_TO]->(h:Honka) WHERE elementId(h) = $id DELETE r`,
      { pnum: pnum.toString(), id }
    );
    const left = await tx.run(
      `MATCH (h:Honka) WHERE elementId(h) = $id
       OPTIONAL MATCH (:Genji_Poem)-[r:ALLUDES_TO]->(h)
       RETURN count(r) AS n`,
      { id }
    );
    let honkaDeleted = false;
    if (left.records[0].get('n').toNumber() === 0) {
      const nb = await tx.run(
        `MATCH (h:Honka) WHERE elementId(h) = $id
         OPTIONAL MATCH (p:People)-[:AUTHOR_OF]->(h)
         OPTIONAL MATCH (h)-[:ANTHOLOGIZED_IN]->(s:Source)
         RETURN collect(DISTINCT elementId(p)) + collect(DISTINCT elementId(s)) AS ids`,
        { id }
      );
      await tx.run(
        `MATCH (h:Honka) WHERE elementId(h) = $id
         OPTIONAL MATCH (h)<-[:TRANSLATION_OF]-(t:Translation)
         DETACH DELETE t, h`,
        { id }
      );
      await dropIfOrphan(tx, nb.records[0].get('ids'));
      honkaDeleted = true;
    }
    return { pnum, field: 'allusionDelete', deleted: true, honkaDeleted };
  });
const addAllusionTranslation = (pnum, honka, translator, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const name = htmlToPlain(translator);
    const text = htmlToPlain(value);
    if (!name) throw new Error('Translator is required');
    if (!text) throw new Error('Please enter a translation');

    const dup = await tx.run(
      `MATCH (h:Honka)<-[:TRANSLATION_OF]-(:Translation)<-[:TRANSLATOR_OF]-(:People {name: $name})
       WHERE elementId(h) = $id
       RETURN count(h) AS n`,
      { id, name }
    );
    if (dup.records[0].get('n').toNumber() > 0) {
      throw new Error(`${name} already has a translation for this allusion`);
    }

    await tx.run(
      `MATCH (h:Honka) WHERE elementId(h) = $id
       MERGE (p:People {name: $name}) ON CREATE SET p.is_user = 'false'
       CREATE (t:Translation {translation: $text})
       CREATE (t)-[:TRANSLATION_OF]->(h)
       CREATE (p)-[:TRANSLATOR_OF]->(t)`,
      { id, name, text: String(value).trim() }
    );
    return { pnum, field: 'allusionTranslationAdd', value: text };
  });
// Poet: set, replace, or clear (empty value). Old poet is removed if it has no other links.
const updateAllusionPoet = (pnum, honka, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const name = htmlToPlain(value);
    const old = await tx.run(
      `MATCH (p:People)-[:AUTHOR_OF]->(h:Honka) WHERE elementId(h) = $id RETURN elementId(p) AS pid`,
      { id }
    );
    await tx.run(`MATCH (:People)-[r:AUTHOR_OF]->(h:Honka) WHERE elementId(h) = $id DELETE r`, { id });
    if (name) {
      await tx.run(
        `MATCH (h:Honka) WHERE elementId(h) = $id
         MERGE (p:People {name: $name}) ON CREATE SET p.is_user = 'false'
         CREATE (p)-[:AUTHOR_OF]->(h)`,
        { id, name }
      );
    }
    await dropIfOrphan(tx, old.records.map(r => r.get('pid')));
    return { pnum, field: 'allusionPoet', value: name };
  });

// Source: pick an existing one or type a new one. Order is set afterwards with allusionOrder.
const addAllusionSource = (pnum, honka, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const title = htmlToPlain(value);
    if (!title) throw new Error('Choose or type a source');
    await tx.run(
      `MATCH (h:Honka) WHERE elementId(h) = $id
       MERGE (s:Source {title: $title})
       MERGE (h)-[:ANTHOLOGIZED_IN]->(s)`,
      { id, title }
    );
    return { pnum, field: 'allusionSourceAdd', value: title };
  });

const deleteAllusionSource = (pnum, honka, sourceTitle) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    if (!sourceTitle) throw new Error('sourceTitle is required');
    const res = await tx.run(
      `MATCH (h:Honka)-[r:ANTHOLOGIZED_IN]->(s:Source {title: $title})
       WHERE elementId(h) = $id
       WITH r, elementId(s) AS sid
       DELETE r
       RETURN sid`,
      { id, title: sourceTitle }
    );
    if (res.records.length === 0) throw new Error('Source entry not found');
    await dropIfOrphan(tx, res.records.map(r => r.get('sid')));
    return { pnum, field: 'allusionSourceDelete', deleted: true };
  });

const updateAllusionRomaji = (pnum, honka, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const text = htmlToPlain(value);
    await tx.run(`MATCH (h:Honka) WHERE elementId(h) = $id SET h.Romaji = $text`, { id, text: text || null });
    return { pnum, field: 'allusionRomaji', value: text };
  });

// Notes sit on the ALLUDES_TO edge (that's what the page reads)
const updateAllusionNotes = (pnum, honka, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const text = htmlToPlain(value) ? String(value).trim() : null;
    await tx.run(
      `MATCH (:Genji_Poem {pnum: $pnum})-[n:ALLUDES_TO]->(h:Honka) WHERE elementId(h) = $id SET n.notes = $text`,
      { pnum: pnum.toString(), id, text }
    );
    return { pnum, field: 'allusionNotes', value: text };
  });
  
async function updatePoeticWordField(pnum, pwId, field, value) {
  if (!EDITABLE_PW_FIELDS.includes(field)) {
    throw new Error(`Invalid poetic word field: ${field}`);
  }

  const session = await getSession();

  try {
    const tx = session.beginTransaction();

    try {
      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})-[:HAS_POETIC_WORD_OF]->(pw:Poetic_Word {name: $pwId})
         SET pw[$field] = $value`,
        {
          pnum: pnum.toString(),
          pwId: pwId,
          field: field,
          value: value,
        }
      );

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})
         SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );

      await tx.commit();

      return { pnum, field, value };
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  } finally {
    await session.close();
  }
}

async function updateAllPoemType(pnum, value) {
  const selected = Array.isArray(value)
    ? value
        .flatMap(item => {
          if (Array.isArray(item)) {
            return item[1] ? [item[0]] : [];
          }
          return [item];
        })
        .map(item => String(item).trim())
        .filter(Boolean)
    : [];

  const normalized = [...new Set(selected)];

  const invalid = normalized.filter(
    type => !ALL_POEM_TYPES.includes(type)
  );

  if (invalid.length > 0) {
    throw new Error(`Invalid poem type(s): ${invalid.join(', ')}`);
  }

  const session = await getSession();

  try {
    const tx = session.beginTransaction();

    try {
      // Only delete TAGGED_AS edges pointing at poem-type tags — leaves other tags (e.g. "bad poem") untouched
      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})-[r:TAGGED_AS]->(pt:Tag)
         WHERE pt.Type IN $allPoemTypes
         DELETE r`,
        {
          pnum: pnum.toString(),
          allPoemTypes: ALL_POEM_TYPES,
        }
      );

      if (normalized.length > 0) {
        await tx.run(
          `MATCH (g:Genji_Poem {pnum: $pnum})
           MATCH (pt:Tag)
           WHERE pt.Type IN $types
           MERGE (g)-[:TAGGED_AS]->(pt)`,
          {
            pnum: pnum.toString(),
            types: normalized,
          }
        );
      }

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})
         SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );

      await tx.commit();

      return { pnum, poemType: normalized };
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  } finally {
    await session.close();
  }
}

async function updatePoeticTechnique(pnum, value) {
  const selected = Array.isArray(value)
    ? value
        .flatMap(item => {
          // Also accept your existing [name, boolean] format
          if (Array.isArray(item)) {
            return item[1] ? [item[0]] : [];
          }

          return [item];
        })
        .map(item => String(item).trim())
        .filter(Boolean)
    : [];

  const normalized = [...new Set(selected)];

  const invalid = normalized.filter(
    technique => !VALID_POETIC_TECHNIQUES.includes(technique)
  );

  if (invalid.length > 0) {
    throw new Error(
      `Invalid poetic technique(s): ${invalid.join(', ')}`
    );
  }

  const session = await getSession();

  try {
    const tx = session.beginTransaction();

    try {
      // Remove all existing poetic-technique relationships
      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})
         OPTIONAL MATCH (g)-[r:EMPLOYS_POETIC_TECHNIQUE]->(:Poetic_Technique)
         DELETE r`,
        {
          pnum: pnum.toString(),
        }
      );

      // Recreate relationships for the selected techniques
      if (normalized.length > 0) {
        await tx.run(
          `MATCH (g:Genji_Poem {pnum: $pnum})
           MATCH (pt:Poetic_Technique)
           WHERE pt.name IN $techniques
           MERGE (g)-[:EMPLOYS_POETIC_TECHNIQUE]->(pt)`,
          {
            pnum: pnum.toString(),
            techniques: normalized,
          }
        );
      }

      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum})
         SET g.last_updated = datetime()`,
        {
          pnum: pnum.toString(),
        }
      );

      await tx.commit();

      return {
        pnum,
        poeticTechnique: normalized,
      };
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  } finally {
    await session.close();
  }
}
const normalizeWs = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Tiptap sends HTML; plain fields (poet, honka text, order) should be stored as text.
const htmlToPlain = (s) => String(s ?? '')
  .replace(/<\/p>\s*<p>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .trim();

// Frontend sends honka whitespace-normalized, so match in JS rather than in Cypher.
async function findHonkaId(tx, pnum, honka) {
  const res = await tx.run(
    `MATCH (:Genji_Poem {pnum: $pnum})-[:ALLUDES_TO]->(h:Honka)
     RETURN elementId(h) AS id, h.Honka AS text`,
    { pnum: pnum.toString() }
  );
  const target = normalizeWs(honka);
  const hit = res.records.find(r => normalizeWs(r.get('text')) === target);
  if (!hit) throw new Error('Allusion not found for this poem');
  return hit.get('id');
}

async function updateKigoEvidence(pnum, english, japanese, value) {
  if (!english && !japanese) throw new Error('english or japanese is required');
  const session = await getSession();
  try {
    const res = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[r:HAS_SEASONAL_WORD_OF]->(sw:Seasonal_Word)
       WHERE ($english <> '' AND sw.english = $english)
          OR ($english = '' AND sw.japanese = $japanese)
       SET r.evidence = $value, g.last_updated = datetime()
       RETURN count(r) AS n`,
      { pnum: pnum.toString(), english: english || '', japanese: japanese || '', value: value || null }
    );
    if (res.records[0].get('n').toNumber() === 0) throw new Error('Seasonal word not found');
    return { pnum, field: 'kigoEvidence', value };
  } finally {
    await session.close();
  }
}

async function updateKigoWord(pnum, english, japanese, field, value) {
  if (!english && !japanese) throw new Error('english or japanese is required');

  const property = field === 'kigoEnglish'
    ? 'english'
    : field === 'kigoJapanese'
      ? 'japanese'
      : null;
  if (!property) throw new Error('Invalid seasonal word field');

  const text = htmlToPlain(value);
  if (property === 'english' && !text) {
    throw new Error('English seasonal word is required');
  }

  const session = await getSession();
  try {
    const res = await session.run(
      `MATCH (g:Genji_Poem {pnum: $pnum})-[:HAS_SEASONAL_WORD_OF]->(sw:Seasonal_Word)
       WHERE ($english <> '' AND sw.english = $english)
          OR ($english = '' AND sw.japanese = $japanese)
       SET sw.${property} = $value, g.last_updated = datetime()
       RETURN count(sw) AS n`,
      {
        pnum: pnum.toString(),
        english: english || '',
        japanese: japanese || '',
        value: text || null,
      }
    );
    if (res.records[0].get('n').toNumber() === 0) {
      throw new Error('Seasonal word not found');
    }
    return { pnum, field, value: text };
  } finally {
    await session.close();
  }
}

async function createTranslator(name, fullName) {
  const clean = htmlToPlain(name);
  if (!clean) throw new Error('Translator name is required');

  const session = await getSession();
  try {
    const exists = await session.run(
      `MATCH (t:Translator) WHERE toLower(t.name) = toLower($name) RETURN t.name AS name`,
      { name: clean }
    );
    if (exists.records.length > 0) {
      throw new Error(`Translator "${exists.records[0].get('name')}" already exists`);
    }
    await session.run(
      `CREATE (:Translator {name: $name, FullName: $fullName})`,
      { name: clean, fullName: htmlToPlain(fullName) || clean }
    );
    return { name: clean, fullName: htmlToPlain(fullName) || clean };
  } finally {
    await session.close();
  }
}

// Shared wrapper: find the honka, run the edit, bump last_updated, commit/rollback.
async function runAllusionEdit(pnum, honka, work) {
  if (!honka) throw new Error('honka is required');
  const session = await getSession();
  try {
    const tx = session.beginTransaction();
    try {
      const id = await findHonkaId(tx, pnum, honka);
      const result = await work(tx, id);
      await tx.run(
        `MATCH (g:Genji_Poem {pnum: $pnum}) SET g.last_updated = datetime()`,
        { pnum: pnum.toString() }
      );
      await tx.commit();
      return result;
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  } finally {
    await session.close();
  }
}

const updateAllusionHonka = (pnum, honka, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    const text = htmlToPlain(value);
    if (!text) throw new Error('Original text cannot be empty');
    await tx.run(`MATCH (h:Honka) WHERE elementId(h) = $id SET h.Honka = $text`, { id, text });
    return { pnum, field: 'allusionHonka', value: text };
  });


const updateAllusionTranslation = (pnum, honka, translator, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    if (!translator) throw new Error('translator is required');
    const res = await tx.run(
      `MATCH (h:Honka)<-[:TRANSLATION_OF]-(t:Translation)<-[:TRANSLATOR_OF]-(:People {name: $translator})
       WHERE elementId(h) = $id
       SET t.translation = $value
       RETURN count(t) AS n`,
      { id, translator, value: value || null }
    );
    if (res.records[0].get('n').toNumber() === 0) {
      throw new Error(`No translation by ${translator} found`);
    }
    return { pnum, field: 'allusionTranslation', value };
  });

const updateAllusionOrder = (pnum, honka, sourceTitle, oldOrder, value) =>
  runAllusionEdit(pnum, honka, async (tx, id) => {
    if (!sourceTitle) throw new Error('sourceTitle is required');
    const res = await tx.run(
      `MATCH (h:Honka)-[r:ANTHOLOGIZED_IN]->(s:Source {title: $title})
       WHERE elementId(h) = $id AND toString(coalesce(r.order, '')) = $oldOrder
       SET r.order = $value
       RETURN count(r) AS n`,
      { id, title: sourceTitle, oldOrder: String(oldOrder ?? ''), value: htmlToPlain(value) || null }
    );
    if (res.records[0].get('n').toNumber() === 0) {
      throw new Error('Source entry not found');
    }
    return { pnum, field: 'allusionOrder', value: htmlToPlain(value) };
  });

export async function PUT(request) {
  const { isAdmin } = await checkServerSideAdmin();
  if (!isAdmin) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized. Admin access required to edit poems.' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const { pnum, field, value, pwId, honka, targetPnum, translator, fullName, sourceTitle, oldOrder, english, japanese } = await request.json();
    if (!pnum || !field) {
    return new Response(
      JSON.stringify({ error: 'pnum and field are required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    let updated;
    if (field === 'age') {
      updated = await updateAge(pnum, value);
    } else if (field === 'poeticTechnique') {
      updated = await updatePoeticTechnique(pnum, value);
    } else if (field === 'spokenwritten') {
      const selected = Array.isArray(value) ? value : [];
      const spoken = selected.includes('Spoken');
      const written = selected.includes('Written');
      updated = await updateSpokenWritten(pnum, { spoken, written });
    } else if (field === 'poemType') {
      updated = await updatePoemType(pnum, value);
    } else if (field === 'poemTypeAll') {
      updated = await updateAllPoemType(pnum, value);
    } else if (field === 'compevidence') {
      updated = await updatecompevidence(pnum, value);
    } else if (field === 'recevidence') {
      updated = await updaterecevidence(pnum, value);
    } else if (SCALAR_FIELD_MAP[field]) {
      updated = await updateScalarProperty(pnum, field, value);
    } else if (field === 'newTranslator') {
      updated = await createTranslator(value, fullName);
    } else if (EDITABLE_PW_FIELDS.includes(field)) {
      updated = await updatePoeticWordField(pnum, pwId, field, value);
    } else if (field === 'internalAllusionAdd') {
      updated = await addInternalAllusion(pnum, value);
    } else if (field === 'internalAllusionDelete') {
      updated = await deleteInternalAllusion(pnum, targetPnum);
    } else if (field === 'allusionHonka') {
      updated = await updateAllusionHonka(pnum, honka, value);
    } else if (field === 'allusionPoet') {
      updated = await updateAllusionPoet(pnum, honka, value);
    } else if (field === 'kigoEvidence') {
      updated = await updateKigoEvidence(pnum, english, japanese, value);
    } else if (field === 'kigoEnglish' || field === 'kigoJapanese') {
      updated = await updateKigoWord(pnum, english, japanese, field, value);
    } else if (field === 'allusionAdd') {
      updated = await addAllusion(pnum, value);
    } else if (field === 'allusionDelete') {
      updated = await deleteAllusion(pnum, honka);
    } else if (field === 'allusionSourceAdd') {
      updated = await addAllusionSource(pnum, honka, value);
    } else if (field === 'internalAllusionEvidence') {
      updated = await updateInternalAllusionEvidence(pnum, targetPnum, value);
    } else if (field === 'allusionSourceDelete') {
      updated = await deleteAllusionSource(pnum, honka, sourceTitle);
    } else if (field === 'allusionRomaji') {
      updated = await updateAllusionRomaji(pnum, honka, value);
    } else if (field === 'allusionTranslationAdd') {
      updated = await addAllusionTranslation(pnum, honka, translator, value);
    } else if (field === 'allusionNotes') {
      updated = await updateAllusionNotes(pnum, honka, value);
    } else if (field === 'deleteTranslation') {
      updated = await deletePoemTranslation(pnum, translator);
    } else if (field === 'allusionSourceChange') {
      updated = await changeAllusionSource(pnum, honka, sourceTitle, value);
    } else if (field === 'allusionTranslationDelete') {
      updated = await deleteAllusionTranslation(pnum, honka, translator);
    } else if (field === 'poemTranslation') {
      updated = await upsertPoemTranslation(pnum, translator, value);
    } else if (field === 'allusionTranslation') {
      updated = await updateAllusionTranslation(pnum, honka, translator, value);
    } else if (field === 'allusionOrder') {
      updated = await updateAllusionOrder(pnum, honka, sourceTitle, oldOrder, value);
    } else if (field === 'season') {
      updated = await updateSeason(pnum, value);
    }else if (CHARACTER_RELATION_MAP[field]) {
      updated = await updateCharacterRelation(pnum, CHARACTER_RELATION_MAP[field], value);
    } else {
      return new Response(
        JSON.stringify({ error: `Field "${field}" is not editable via this endpoint` }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('poem_field_queries PUT error:', e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}