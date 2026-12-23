/**
 * Options SortableJS communes à tous les tiers et à Unranked.
 *
 * Avec `forceFallback`, SortableJS imite le glisser-déposer avec des événements de pointeur au lieu
 * d'utiliser celui du HTML5 : souris, doigt et stylet se comportent alors pareil, la couverture
 * suit le pointeur au lieu d'une image fantôme du navigateur, et les tests automatiques peuvent le
 * piloter (ils ne pilotent pas bien le glisser-déposer natif).
 */
export const ITEM_DRAG_OPTIONS = {
  group: 'items',
  animation: 150,
  // Au doigt : appui bref avant de glisser, pour que la page défile encore d'un geste.
  delay: 150,
  delayOnTouchOnly: true,
  touchStartThreshold: 4,
  forceFallback: true,
  // La copie glissée est dans <body>, pour que le `overflow: hidden` du plateau ne la coupe pas.
  fallbackOnBody: true,
  // Quelques pixels avant qu'un glissement commence, pour qu'un clic sélectionne toujours la
  // couverture.
  fallbackTolerance: 3,
  ghostClass: 'tier-ghost',
  dragClass: 'tier-dragging',
} as const

/** Tiers entiers, glissés par leur poignée seulement : les couvertures gardent leur propre geste. */
export const TIER_DRAG_OPTIONS = {
  group: 'tiers',
  handle: '.tier-handle',
  animation: 150,
  forceFallback: true,
  fallbackOnBody: true,
  fallbackTolerance: 3,
  ghostClass: 'tier-ghost',
  dragClass: 'tier-dragging',
} as const
