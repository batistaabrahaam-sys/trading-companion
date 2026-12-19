"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import type { SocialProfile } from "./types";

/** Knowledge: concept graph, guides, resources and questions (migration 0011). */

export type KnowledgeKind = "guide" | "resource" | "question";
export type ConceptRelation = "leads_to" | "part_of" | "related";

export interface Concept {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string;
  topic: string;
  level: 1 | 2 | 3;
  entries_count: number;
}

export interface ConceptLink {
  from_id: string;
  to_id: string;
  relation: ConceptRelation;
}

export interface KnowledgeEntry {
  id: string;
  author_id: string;
  kind: KnowledgeKind;
  title: string;
  body: string;
  url: string | null;
  topics: string[];
  helpful_count: number;
  votes_count: number;
  answers_count: number;
  accepted_answer_id: string | null;
  flags: string[];
  hidden: boolean;
  created_at: string;
  updated_at: string;
  author: SocialProfile | null;
  concept_ids: string[];
  saved_by_me: boolean;
  /** true: useful, false: not useful, null: no vote */
  my_vote: boolean | null;
}

export interface Answer {
  id: string;
  entry_id: string;
  author_id: string;
  body: string;
  helpful_count: number;
  flags: string[];
  hidden: boolean;
  created_at: string;
  updated_at: string;
  author: SocialProfile | null;
  voted_by_me: boolean;
}

export const KIND_LABEL: Record<KnowledgeKind, string> = {
  guide: "Guía",
  resource: "Recurso",
  question: "Pregunta",
};

export const LEVEL_LABEL: Record<number, string> = {
  1: "Básico",
  2: "Intermedio",
  3: "Avanzado",
};

export const MAX_CONCEPTS = 6;

const COLUMNS =
  "id, author_id, kind, title, body, url, topics, helpful_count, votes_count, answers_count, accepted_answer_id, flags, hidden, created_at, updated_at";
// saves and votes only return the signed-in user's own rows (RLS), so they tell "mine"
const EMBED = `${COLUMNS}, author:social_profiles!social_knowledge_author_id_fkey(*), concepts:social_knowledge_concepts(concept_id), saves:social_knowledge_saves(user_id), votes:social_knowledge_votes(helpful)`;

type Row = Omit<KnowledgeEntry, "concept_ids" | "saved_by_me" | "my_vote"> & {
  concepts?: { concept_id: string }[];
  saves?: { user_id: string }[];
  votes?: { helpful: boolean }[];
};

function toEntry(r: Row): KnowledgeEntry {
  const { concepts, saves, votes, ...rest } = r;
  return {
    ...rest,
    concept_ids: (concepts ?? []).map((c) => c.concept_id),
    saved_by_me: !!saves?.length,
    my_vote: votes?.length ? votes[0].helpful : null,
  };
}

export const knowKeys = {
  all: ["social", "knowledge"] as const,
  graph: ["social", "knowledge", "graph"] as const,
  search: (f: KnowledgeFilter) => ["social", "knowledge", "search", f] as const,
  entry: (id: string) => ["social", "knowledge", "entry", id] as const,
  related: (id: string) => ["social", "knowledge", "related", id] as const,
  answers: (id: string) => ["social", "knowledge", "answers", id] as const,
};

/** The whole concept graph: a few dozen rows that change only with migrations. */
export function useConceptGraph() {
  return useQuery({
    queryKey: knowKeys.graph,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const [c, l] = await Promise.all([
        sb()
          .from("social_concepts")
          .select(
            "id, slug, name, aliases, summary, topic, level, entries_count",
          )
          .order("name"),
        sb().from("social_concept_links").select("from_id, to_id, relation"),
      ]);
      if (c.error) throw c.error;
      if (l.error) throw l.error;
      const concepts = (c.data ?? []) as Concept[];
      return {
        concepts,
        links: (l.data ?? []) as ConceptLink[],
        byId: new Map(concepts.map((x) => [x.id, x])),
        bySlug: new Map(concepts.map((x) => [x.slug, x])),
      };
    },
  });
}
export type ConceptGraph = NonNullable<
  ReturnType<typeof useConceptGraph>["data"]
>;

/** Concepts linked to one concept, grouped by how they relate to it. */
export function neighbours(g: ConceptGraph, id: string) {
  const before: Concept[] = [];
  const after: Concept[] = [];
  const parts: Concept[] = [];
  const partOf: Concept[] = [];
  const related: Concept[] = [];
  for (const l of g.links) {
    const other =
      l.from_id === id
        ? g.byId.get(l.to_id)
        : l.to_id === id
          ? g.byId.get(l.from_id)
          : undefined;
    if (!other) continue;
    if (l.relation === "leads_to")
      (l.from_id === id ? after : before).push(other);
    else if (l.relation === "part_of")
      (l.from_id === id ? partOf : parts).push(other);
    else related.push(other);
  }
  return { before, after, parts, partOf, related };
}

/** Concepts whose name, slug or alias contains the text (accents ignored). */
export function matchConcepts(g: ConceptGraph, text: string) {
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const t = fold(text.trim());
  if (t.length < 2) return [];
  return g.concepts.filter(
    (c) =>
      fold(c.name).includes(t) ||
      c.slug.includes(t) ||
      c.aliases.some((a) => fold(a).includes(t)),
  );
}

export interface KnowledgeFilter {
  q: string;
  kind: KnowledgeKind | null;
  concept: string | null;
  topic: string | null;
  sort: "recent" | "helpful";
  saved: boolean;
}

const PAGE = 20;

export function useKnowledgeSearch(f: KnowledgeFilter, enabled = true) {
  return useInfiniteQuery({
    queryKey: knowKeys.search(f),
    enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await sb()
        .rpc("social_knowledge_search", {
          p_q: f.q || null,
          p_kind: f.kind,
          p_concept: f.concept,
          p_topic: f.topic,
          p_sort: f.sort,
          p_saved: f.saved,
          p_offset: pageParam,
          p_lim: PAGE,
        })
        .select(EMBED);
      if (error) throw error;
      return ((data ?? []) as unknown as Row[]).map(toEntry);
    },
    getNextPageParam: (last, all) =>
      last.length === PAGE ? all.length * PAGE : undefined,
  });
}

export function useKnowledgeEntry(id: string) {
  return useQuery({
    queryKey: knowKeys.entry(id),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_knowledge")
        .select(EMBED)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data ? toEntry(data as unknown as Row) : null;
    },
  });
}

export function useRelatedKnowledge(id: string, enabled = true) {
  return useQuery({
    queryKey: knowKeys.related(id),
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb()
        .rpc("social_knowledge_related", { p_entry: id, p_lim: 6 })
        .select(EMBED);
      if (error) throw error;
      return ((data ?? []) as unknown as Row[]).map(toEntry);
    },
  });
}

export interface EntryInput {
  kind: KnowledgeKind;
  title: string;
  body: string;
  url: string;
  topics: string[];
  concepts: string[];
}

export function useKnowledgeActions() {
  const qc = useQueryClient();
  const refresh = (id?: string) => {
    void qc.invalidateQueries({ queryKey: [...knowKeys.all, "search"] });
    void qc.invalidateQueries({ queryKey: knowKeys.graph });
    if (id) void qc.invalidateQueries({ queryKey: knowKeys.entry(id) });
  };

  const create = useMutation({
    mutationFn: async (input: EntryInput) => {
      const { data, error } = await sb()
        .from("social_knowledge")
        .insert({
          kind: input.kind,
          title: input.title.trim(),
          body: input.body.trim(),
          url: input.url.trim() || null,
          topics: input.topics,
        })
        .select("id")
        .single();
      if (error) throw error;
      if (input.concepts.length) {
        const tags = await sb()
          .from("social_knowledge_concepts")
          .insert(
            input.concepts.map((c) => ({ entry_id: data.id, concept_id: c })),
          );
        if (tags.error) throw tags.error;
      }
      return data.id as string;
    },
    onSettled: () => refresh(),
  });

  const update = useMutation({
    mutationFn: async ({
      entry,
      input,
    }: {
      entry: KnowledgeEntry;
      input: EntryInput;
    }) => {
      const { error } = await sb()
        .from("social_knowledge")
        .update({
          title: input.title.trim(),
          body: input.body.trim(),
          url: input.url.trim() || null,
          topics: input.topics,
        })
        .eq("id", entry.id);
      if (error) throw error;
      const gone = entry.concept_ids.filter((c) => !input.concepts.includes(c));
      const added = input.concepts.filter(
        (c) => !entry.concept_ids.includes(c),
      );
      if (gone.length) {
        const r = await sb()
          .from("social_knowledge_concepts")
          .delete()
          .eq("entry_id", entry.id)
          .in("concept_id", gone);
        if (r.error) throw r.error;
      }
      if (added.length) {
        const r = await sb()
          .from("social_knowledge_concepts")
          .insert(added.map((c) => ({ entry_id: entry.id, concept_id: c })));
        if (r.error) throw r.error;
      }
    },
    onSettled: (_d, _e, v) => {
      refresh(v.entry.id);
      void qc.invalidateQueries({ queryKey: knowKeys.related(v.entry.id) });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_knowledge")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () => refresh(),
  });

  /** Useful (true), not useful (false) or no vote (null). */
  const vote = useMutation({
    mutationFn: async ({
      entry,
      helpful,
    }: {
      entry: KnowledgeEntry;
      helpful: boolean | null;
    }) => {
      const t = sb().from("social_knowledge_votes");
      if (helpful === null) {
        const { error } = await t.delete().eq("entry_id", entry.id);
        if (error) throw error;
      } else if (entry.my_vote === null) {
        const { error } = await t.insert({ entry_id: entry.id, helpful });
        if (error) throw error;
      } else {
        const { error } = await t.update({ helpful }).eq("entry_id", entry.id);
        if (error) throw error;
      }
    },
    onSettled: (_d, _e, v) => refresh(v.entry.id),
  });

  const save = useMutation({
    mutationFn: async (entry: KnowledgeEntry) => {
      const t = sb().from("social_knowledge_saves");
      const { error } = entry.saved_by_me
        ? await t.delete().eq("entry_id", entry.id)
        : await t.insert({ entry_id: entry.id });
      if (error) throw error;
    },
    onSettled: (_d, _e, entry) => refresh(entry.id),
  });

  return { create, update, remove, vote, save };
}

export function useAnswers(entryId: string, enabled = true) {
  return useQuery({
    queryKey: knowKeys.answers(entryId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_knowledge_answers")
        .select(
          "id, entry_id, author_id, body, helpful_count, flags, hidden, created_at, updated_at, author:social_profiles!social_knowledge_answers_author_id_fkey(*), votes:social_answer_votes(user_id)",
        )
        .eq("entry_id", entryId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      type A = Omit<Answer, "voted_by_me"> & { votes?: { user_id: string }[] };
      return ((data ?? []) as unknown as A[]).map(({ votes, ...a }) => ({
        ...a,
        voted_by_me: !!votes?.length,
      })) as Answer[];
    },
  });
}

export function useAnswerActions(entryId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: knowKeys.answers(entryId) });
    void qc.invalidateQueries({ queryKey: knowKeys.entry(entryId) });
  };
  const post = useMutation({
    mutationFn: async (body: string) => {
      const { error } = await sb()
        .from("social_knowledge_answers")
        .insert({ entry_id: entryId, body: body.trim() });
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const edit = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      const { error } = await sb()
        .from("social_knowledge_answers")
        .update({ body: body.trim() })
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_knowledge_answers")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const vote = useMutation({
    mutationFn: async (a: Answer) => {
      const t = sb().from("social_answer_votes");
      const { error } = a.voted_by_me
        ? await t.delete().eq("answer_id", a.id)
        : await t.insert({ answer_id: a.id });
      if (error) throw error;
    },
    onSettled: refresh,
  });
  /** Marks the answer that solved the question (null unmarks it). */
  const accept = useMutation({
    mutationFn: async (answerId: string | null) => {
      const { error } = await sb().rpc("social_accept_answer", {
        p_entry: entryId,
        p_answer: answerId,
      });
      if (error) throw error;
    },
    onSettled: refresh,
  });
  return { post, edit, remove, vote, accept };
}

/** Knowledge entries of a collection (posts are listed by the feed). */
export function useCollectionKnowledge(collectionId: string) {
  return useQuery({
    queryKey: ["social", "collection-items", "knowledge", collectionId],
    queryFn: async () => {
      const items = await sb()
        .from("social_collection_items")
        .select("item_id, created_at")
        .eq("collection_id", collectionId)
        .eq("item_type", "knowledge")
        .order("created_at", { ascending: false })
        .limit(100);
      if (items.error) throw items.error;
      const ids = (items.data ?? []).map((i) => i.item_id as string);
      if (!ids.length) return [];
      const { data, error } = await sb()
        .from("social_knowledge")
        .select(EMBED)
        .in("id", ids);
      if (error) throw error;
      const byId = new Map(
        ((data ?? []) as unknown as Row[]).map((r) => [r.id, toEntry(r)]),
      );
      // entries that were deleted or are no longer visible are left out
      return ids.map((id) => byId.get(id)).filter(Boolean) as KnowledgeEntry[];
    },
  });
}
