/** Donne le focus à la carte voisine : la précédente (-1) ou la suivante (1). */
export function focusSibling(element: HTMLElement, delta: -1 | 1) {
  const sibling = delta === -1 ? element.previousElementSibling : element.nextElementSibling
  if (sibling instanceof HTMLElement) sibling.focus()
}
