import { z } from 'zod'

// Lo que la familia ya tiene en casa esta semana (todo opcional): ingredientes sueltos de la nevera o la despensa y platos ya cocinados
// (sobrantes). Lo escribe una persona y acaba dentro del prompt de Gemini, así que se limita su forma y su longitud (mismo
// criterio que los nombres de hijos e hijas).
export const MAX_FRIDGE_ITEMS = 30
export const MAX_LEFTOVERS = 10
export const FridgeItemSchema = z.string().trim().min(1, 'Un ingrediente no puede estar vacío.').max(40, 'Cada ingrediente o sobrante admite como máximo 40 caracteres.').refine(item => !/[\u0000-\u001f\u007f]/.test(item), 'Un ingrediente o sobrante contiene caracteres no válidos.')
const unique = (items: string[]) => [...new Map(items.map(item => [normalizeText(item), item])).values()]

export const FridgeContextSchema = z.object({
  ingredients: z.array(FridgeItemSchema).max(MAX_FRIDGE_ITEMS, `Admite como máximo ${MAX_FRIDGE_ITEMS} ingredientes.`).default([]).transform(unique),
  leftovers: z.array(FridgeItemSchema).max(MAX_LEFTOVERS, `Admite como máximo ${MAX_LEFTOVERS} sobrantes.`).default([]).transform(unique),
})
export type FridgeContext = z.infer<typeof FridgeContextSchema>

// Sin tildes, en minúsculas y con espacios colapsados: así se comparan los sobrantes con los títulos que devuelve Gemini.
export const normalizeText = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// Líneas para el prompt de usuario de la planificación. Son preferencias, no reglas: las reglas de la familia mandan siempre.
export function buildFridgeLines(fridge: FridgeContext | undefined): string[] {
  if (!fridge) return []
  const quote = (items: string[]) => items.map(item => `"${item}"`).join(', ')
  return [
    ...(fridge.ingredients.length > 0 ? [
      `Ingredientes que la familia ya tiene en casa (nevera o despensa): ${quote(fridge.ingredients)}.`,
      'Aprovéchalos: intenta usarlos como ingrediente principal en varios platos, poniendo antes los perecederos (los de la nevera) en los primeros días, sin forzar combinaciones raras ni repetir el mismo plato. No hace falta usarlos todos. Las reglas estrictas y las restricciones mandan siempre sobre esto: si un ingrediente las incumple, no lo uses.',
    ] : []),
    ...(fridge.leftovers.length > 0 ? [
      `Platos ya cocinados que la familia tiene de sobra (sobrantes): ${quote(fridge.leftovers)}.`,
      'Cada sobrante es un plato ENTERO que ya está hecho: colócalo tal cual, una sola vez, como la comida o la cena de uno de los primeros días de la semana (no lo cocines de nuevo ni lo uses como ingrediente de otro plato). En ese hueco pon como "title" EXACTAMENTE el texto indicado, sin cambiarlo, con totalTimeMinutes 5 y difficulty facil; rellena mainIngredients y proteinCategory como siempre, porque cuentan para los límites semanales. Los demás huecos se planifican con normalidad.',
    ] : []),
  ]
}
