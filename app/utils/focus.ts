/** Donne le focus à une œuvre de la liste, une fois l'affichage à jour. */
export function focusItem(itemId: string) {
  nextTick(() => document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(itemId)}"]`)?.focus())
}

/** Donne le focus à la carte voisine : la précédente (-1) ou la suivante (1). */
export function focusSibling(element: HTMLElement, delta: -1 | 1) {
  const sibling = delta === -1 ? element.previousElementSibling : element.nextElementSibling
  if (sibling instanceof HTMLElement) sibling.focus()
}
