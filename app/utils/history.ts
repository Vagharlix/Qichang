/**
 * Ce qu'annuler et rétablir gardent d'une liste, en fonctions pures. La pile elle-même est dans
 * `useListHistory`.
 */
import type { TierList } from '#shared/types/tierlist'

/** Le contenu d'une liste à un moment donné, sans son identité ni ses dates. */
export type ListSnapshot = Pick<TierList, 'title' | 'tiers' | 'unrankedItemIds' | 'items' | 'settings'>

/**
 * Copie l'ordre, les tiers et les réglages. Les œuvres sont partagées, pas copiées : une étape reste
 * légère même avec 1 000 œuvres, et les identifiants appris après coup ne se perdent pas.
 */
export function takeSnapshot(list: ListSnapshot): ListSnapshot {
  return {
    title: list.title,
    tiers: list.tiers.map(tier => ({ ...tier, itemIds: [...tier.itemIds] })),
    unrankedItemIds: [...list.unrankedItemIds],
    items: { ...list.items },
    settings: { ...list.settings },
  }
}

export function restoreSnapshot(list: TierList, snapshot: ListSnapshot): TierList {
  return { ...list, ...takeSnapshot(snapshot) }
}

/**
 * Un texte égal pour deux contenus égaux. Chaque œuvre est dans un tier ou dans la réserve : les
 * identifiants placés suffisent.
 */
export function snapshotKey({ title, tiers, unrankedItemIds, settings }: ListSnapshot): string {
  return JSON.stringify([title, tiers, unrankedItemIds, settings])
}

export function sameSnapshot(a: ListSnapshot, b: ListSnapshot): boolean {
  return snapshotKey(a) === snapshotKey(b)
}

/**
 * Le texte ou la couleur qui change petit à petit (une lettre à la fois, un curseur de couleur),
 * si rien d'autre n'a changé : ces changements-là se regroupent en une étape.
 */
export function typedField(before: ListSnapshot, after: ListSnapshot): string | null {
  const structure = ({ tiers, unrankedItemIds, settings }: ListSnapshot) =>
    JSON.stringify([tiers.map(tier => [tier.id, tier.itemIds]), unrankedItemIds, settings])
  if (structure(before) !== structure(after)) return null
  const changed = after.tiers.flatMap((tier, index) => {
    const old = before.tiers[index]!
    return [...(tier.label === old.label ? [] : [`label:${tier.id}`]), ...(tier.color === old.color ? [] : [`color:${tier.id}`])]
  })
  if (before.title !== after.title) changed.push('title')
  return changed.length === 1 ? changed[0]! : null
}

/** Le contenu de chaque tier et de la réserve, par identifiant. */
function containers(snapshot: ListSnapshot): Map<string, string[]> {
  return new Map([...snapshot.tiers.map(tier => [tier.id, tier.itemIds] as const), ['unranked', snapshot.unrankedItemIds]])
}

/**
 * Les œuvres ajoutées, retirées ou déplacées entre deux états. Quand deux voisines ont échangé leur
 * place, rien ne dit laquelle a bougé : c'est `preferred` (celle qui a le focus) si c'est l'une des
 * deux.
 */
export function movedItems(before: ListSnapshot, after: ListSnapshot, preferred?: string): string[] {
  const from = containers(before)
  const to = containers(after)
  const places = (all: Map<string, string[]>) => new Map([...all].flatMap(([container, ids]) => ids.map(id => [id, container] as const)))
  const oldPlaces = places(from)
  const newPlaces = places(to)
  const moved = [...new Set([...oldPlaces.keys(), ...newPlaces.keys()])].filter(id => oldPlaces.get(id) !== newPlaces.get(id))
  if (moved.length) return moved

  // Déplacée dans son tier, une œuvre passe d'un bout à l'autre de la partie qui a changé.
  for (const [container, ids] of to) {
    const old = from.get(container) ?? []
    const start = ids.findIndex((id, index) => id !== old[index])
    if (start === -1) continue
    const end = ids.findLastIndex((id, index) => id !== old[index])
    const candidates = [ids[start]!, ids[end]!].filter((id, index) => id === old[index ? start : end])
    return candidates.filter(id => id === preferred).concat(candidates).slice(0, 1)
  }
  return []
}

export function withoutItem(snapshot: ListSnapshot, itemId: string): ListSnapshot {
  const others = (ids: string[]) => ids.filter(id => id !== itemId)
  return {
    ...snapshot,
    tiers: snapshot.tiers.map(tier => ({ ...tier, itemIds: others(tier.itemIds) })),
    unrankedItemIds: others(snapshot.unrankedItemIds),
    items: Object.fromEntries(Object.entries(snapshot.items).filter(([id]) => id !== itemId)),
  }
}
