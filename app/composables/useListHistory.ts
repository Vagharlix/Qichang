import type { TierList } from '#shared/types/tierlist'
import { type ListSnapshot, restoreSnapshot, sameSnapshot, takeSnapshot, typedField, withoutItem } from '~/utils/history'

interface Step {
  snapshot: ListSnapshot
  timestamp: number
}

/** Les étapes gardées : au-delà, les plus anciennes sont oubliées. */
const MAX_STEPS = 100
/** Sans pause plus longue, un texte tapé ou une couleur qu'on ajuste reste une seule étape. */
const TYPING_PAUSE_MS = 1000

/** L'historique de la liste ouverte, pour annuler et rétablir. Il vit en mémoire, le temps de la page. */
export function useListHistory(list: Ref<TierList>) {
  const { undoStack, redoStack, last, canUndo, canRedo, commit, clear, undo, redo } = useManualRefHistory(list, {
    capacity: MAX_STEPS,
    dump: value => takeSnapshot(toRaw(value)),
    parse: snapshot => restoreSnapshot(toRaw(list.value), snapshot),
  })
  let typing: string | null = null

  /** Retient l'état de la liste comme une nouvelle étape, s'il a changé. */
  function record() {
    const { snapshot, timestamp } = last.value
    const current = takeSnapshot(toRaw(list.value))
    if (sameSnapshot(snapshot, current)) return
    const field = typedField(snapshot, current)
    const now = Date.now()
    if (field && field === typing && now - timestamp < TYPING_PAUSE_MS) last.value = markRaw({ snapshot: current, timestamp: now })
    else commit()
    typing = field
  }

  /** Repart de l'état actuel, sans rien à annuler. */
  function restart() {
    commit()
    clear()
    typing = null
  }

  /** Annule ou rétablit une étape ; renvoie l'état d'avant et celui d'après, ou null s'il n'y en a pas. */
  function step(direction: 'undo' | 'redo') {
    record() // un changement tout juste fait, pas encore vu par la surveillance du store
    if (!(direction === 'undo' ? canUndo : canRedo).value) return null
    const before = last.value.snapshot
    if (direction === 'undo') undo()
    else redo()
    typing = null
    return { before, after: last.value.snapshot, left: (direction === 'undo' ? undoStack : redoStack).value.length }
  }

  /** Retire une œuvre de toutes les étapes, et les étapes qui ne changent plus rien sans elle. */
  function forget(itemId: string) {
    record()
    const clean = (record: Step): Step => markRaw({ ...record, snapshot: withoutItem(record.snapshot, itemId) })
    const current = clean(last.value)
    const cleanStack = (steps: Step[]) => steps.map(clean)
      .filter((record, index, all) => !sameSnapshot(record.snapshot, (all[index - 1] ?? current).snapshot))
    last.value = current
    undoStack.value = cleanStack(undoStack.value)
    redoStack.value = cleanStack(redoStack.value)
  }

  return { canUndo, canRedo, record, restart, step, forget }
}
