/**
 * Search across a whole campaign: "who has the sword?" should be answered by the result row itself.
 * Build the index once when the search opens, then call `searchCampaign` on every keystroke.
 */

export type EntityType = 'item' | 'npc' | 'player' | 'scene';
export type HitType = EntityType | 'session';

export type CampaignData = {
  items: any[];
  npcs: any[];
  players: any[];
  scenes: any[];
  sessions: any[];
  /** The DM's notes on entities: { entityId, title, text } */
  notes?: any[];
};

export type Link = { type: EntityType; id: string; name: string };
export type LinkGroup = { label: string; links: Link[] };
export type Hit = {
  type: HitType;
  id: string;
  name: string;
  entity: any;
  /** Short facts such as role or item type */
  meta: string;
  links: LinkGroup[];
  /** Where the text was found, when it wasn't in the name or facts */
  snippet: string;
};

type LongText = { label: string; text: string; folded: string };
type Entry = Omit<Hit, 'snippet'> & { foldedName: string; facts: string; related: string; long: LongText[] };

const FACTS: Record<EntityType, string[]> = {
  item: ['itemType'],
  npc: ['role', 'status'],
  player: ['class', 'level'],
  scene: ['location', 'dangerLevel']
};
const SESSION_TEXT: [string, string][] = [
  ['summary', 'Summary'], ['plotDevelopments', 'Plot'], ['custom', 'Quick notes'], ['additional', 'Notes'],
  ['quests', 'Quests'], ['loot', 'Loot'], ['secrets', 'Secrets'], ['factions', 'Factions'], ['mysteries', 'Mysteries'],
  ['goals', 'Goals'], ['downtime', 'Downtime'], ['nextPlans', 'Next session']
];
const TYPE_ORDER: HitType[] = ['item', 'npc', 'player', 'scene', 'session'];

/** Lower case without accents ("Éowyn" → "eowyn"). Keeps the length, so positions match the original text. */
export function fold(text: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(text)) return text.toLowerCase();
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const f = text[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    out += f.length === 1 ? f : text[i];
  }
  return out;
}

const asText = (v: unknown): string => (Array.isArray(v) ? v.join('\n') : v === null || v === undefined ? '' : String(v));
const byId = (list: any[]) => new Map<string, any>(list.map((e) => [String(e._id), e]));

export function buildIndex(data: CampaignData): Entry[] {
  const maps = { item: byId(data.items), npc: byId(data.npcs), player: byId(data.players), scene: byId(data.scenes) };
  const link = (type: EntityType, id: unknown): Link[] => {
    const e = id ? maps[type].get(String(id)) : null;
    return e ? [{ type, id: String(e._id), name: e.name ?? '' }] : [];
  };
  const inScene = (type: 'npc' | 'item', list: any[]) => {
    const m = new Map<string, Link[]>();
    for (const e of list) {
      if (!e.sceneId) continue;
      const key = String(e.sceneId);
      m.set(key, [...(m.get(key) ?? []), { type, id: String(e._id), name: e.name ?? '' }]);
    }
    return m;
  };
  const npcsIn = inScene('npc', data.npcs);
  const itemsIn = inScene('item', data.items);
  const notes = new Map<string, any[]>();
  for (const n of data.notes ?? []) notes.set(String(n.entityId), [...(notes.get(String(n.entityId)) ?? []), n]);

  function linksOf(type: EntityType, e: any): LinkGroup[] {
    const carries = () => ({ label: 'Carries', links: (e.itemIds ?? []).flatMap((i: unknown) => link('item', i)) });
    let groups: LinkGroup[];
    if (type === 'item') {
      const npc = e.ownerPlayerId ? null : maps.npc.get(String(e.ownerNpcId));
      const holder = e.ownerPlayerId ? link('player', e.ownerPlayerId) : link('npc', e.ownerNpcId);
      groups = holder.length
        ? [{ label: 'Held by', links: holder }, { label: 'in', links: npc ? link('scene', npc.sceneId) : [] }]
        : [{ label: 'Lies in', links: link('scene', e.sceneId) }];
    } else if (type === 'npc') groups = [{ label: 'In', links: link('scene', e.sceneId) }, carries()];
    else if (type === 'player') groups = [carries()];
    else groups = [{ label: 'NPCs here', links: npcsIn.get(String(e._id)) ?? [] }, { label: 'Items here', links: itemsIn.get(String(e._id)) ?? [] }];
    return groups.filter((g) => g.links.length);
  }

  const long = (pairs: [string, unknown][]): LongText[] =>
    pairs.map(([label, v]) => ({ label, text: asText(v) })).filter((l) => l.text.trim()).map((l) => ({ ...l, folded: fold(l.text) }));

  const entity = (type: EntityType) => (e: any): Entry => {
    const links = linksOf(type, e);
    const facts = FACTS[type].map((k) => (e[k] ? (k === 'level' ? `Level ${e[k]}` : k === 'dangerLevel' ? `Danger ${e[k]}` : String(e[k])) : '')).filter(Boolean);
    return {
      type, id: String(e._id), name: e.name ?? '', entity: e, links,
      meta: facts.join(' · '),
      foldedName: fold(e.name ?? ''),
      facts: fold([...facts, e.group ?? ''].join(' ')),
      related: fold(links.flatMap((g) => g.links.map((l) => l.name)).join(' ')),
      long: long([
        ['', e.description], ['Benefits', e.benefits],
        ...(notes.get(String(e._id)) ?? []).map((n): [string, unknown] => ['Note', `${n.title}: ${n.text}`])
      ])
    };
  };
  const session = (s: any): Entry => ({
    type: 'session', id: String(s._id), name: s.title ?? '', entity: s, links: [], meta: '',
    foldedName: fold(s.title ?? ''), facts: '', related: '',
    long: long(SESSION_TEXT.map(([k, label]): [string, unknown] => [label, s.notes?.[k]]))
  });

  return [
    ...data.items.map(entity('item')), ...data.npcs.map(entity('npc')), ...data.players.map(entity('player')),
    ...data.scenes.map(entity('scene')), ...data.sessions.map(session)
  ];
}

const isWordStart = (hay: string, at: number) => at === 0 || !/[\p{L}\p{N}]/u.test(hay[at - 1]);
function hasWordStart(hay: string, term: string) {
  for (let i = hay.indexOf(term); i >= 0; i = hay.indexOf(term, i + 1)) if (isWordStart(hay, i)) return true;
  return false;
}

function makeSnippet(l: LongText, term: string): string {
  const at = l.folded.indexOf(term);
  const from = Math.max(0, at - 40);
  const to = Math.min(l.text.length, at + term.length + 80);
  const cut = l.text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `${l.label ? `${l.label}: ` : ''}${from > 0 ? '…' : ''}${cut}${to < l.text.length ? '…' : ''}`;
}

/** Every word must match something; at least one must match the entry itself, not only a linked name ("sword kara") */
function score(e: Entry, query: string, terms: string[]): { points: number; snippet: string } | null {
  let points = e.foldedName === query ? 100 : e.foldedName.startsWith(query) ? 60 : 0;
  let own = false;
  let snippet = '';
  for (const t of terms) {
    if (e.foldedName.includes(t)) { points += hasWordStart(e.foldedName, t) ? 20 : 12; own = true; }
    else if (e.facts.includes(t)) { points += 6; own = true; }
    else if (e.related.includes(t)) points += 4;
    else {
      const found = e.long.find((l) => l.folded.includes(t));
      if (!found) return null;
      points += 2;
      own = true;
      snippet ||= makeSnippet(found, t);
    }
  }
  return own ? { points, snippet } : null;
}

const sessionTime = (s: any) => new Date(s.date ?? s.createdAt ?? 0).getTime() || 0;

export function searchCampaign(index: Entry[], query: string, limit = 30): { hits: Hit[]; total: number } {
  const q = fold(query.normalize('NFC')).trim().replace(/\s+/g, ' ');
  if (!q) return { hits: [], total: 0 };
  const terms = q.split(' ');
  const found = index.flatMap((e) => {
    const s = score(e, q, terms);
    return s ? [{ e, ...s }] : [];
  });
  found.sort((a, b) =>
    b.points - a.points ||
    TYPE_ORDER.indexOf(a.e.type) - TYPE_ORDER.indexOf(b.e.type) ||
    (a.e.type === 'session' ? sessionTime(b.e.entity) - sessionTime(a.e.entity) : 0) ||
    a.e.name.localeCompare(b.e.name, undefined, { numeric: true })
  );
  return {
    total: found.length,
    hits: found.slice(0, limit).map(({ e, snippet }) => ({ type: e.type, id: e.id, name: e.name, entity: e.entity, meta: e.meta, links: e.links, snippet }))
  };
}
