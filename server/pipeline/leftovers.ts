import { normalizeText } from '../prompts/fridge'
import type { PlannedDish, RuleViolation } from '../types'
import { slotKey } from './step3-fetch-recipes'

const same = (title: string, leftover: string) => normalizeText(title) === normalizeText(leftover)

// Huecos que son un sobrante (el título coincide con el que escribió la familia, sin tildes ni mayúsculas). Esos platos ya
// están cocinados: no se buscan recetas para ellos (Pasos 3 y 4) y se muestran tal cual.
export function leftoverSlotKeys(slots: PlannedDish[], leftovers: string[] | undefined): Set<string> {
  return new Set((leftovers ?? []).length === 0 ? [] : slots.filter(slot => leftovers!.some(item => same(slot.title, item))).map(slot => slotKey(slot.day, slot.meal)))
}

// Comprobación determinista, como el resto de reglas: cada sobrante tiene que aparecer como plato de algún hueco. Si Gemini
// se lo salta o lo reescribe, se le devuelve este mensaje en el reintento.
export function checkLeftovers(slots: PlannedDish[], leftovers: string[] | undefined): RuleViolation[] {
  return (leftovers ?? []).filter(item => !slots.some(slot => same(slot.title, item))).map(item => ({
    rule: 'sobrante_no_usado',
    message: `El sobrante "${item}" no aparece como plato de ningún hueco: colócalo, con ese texto exacto como título, en la comida o la cena de uno de los primeros días.`,
  }))
}
