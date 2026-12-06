import type { FinalDayPlan, SchoolMenuExtraction, WeekPlan } from '@/server/types'

// Borrador de la semana en curso de /planificador, en localStorage (solo ese navegador): sobrevive a cerrar la pestaña o el
// navegador, no a cambiar de equipo. Uno por familia y semana. Se guarda tras generar y tras cada cambio de plato, y se
// borra al confirmar la semana. Todo va con try/catch: localStorage puede fallar (ventana privada, cuota, datos bloqueados) y
// la app tiene que funcionar igual sin él.
export type Draft = {
  // La propuesta original de la IA (la que compara diffChanges) y los platos tal como están ahora, con los cambios.
  week: WeekPlan
  days: FinalDayPlan[]
  schoolMenu: SchoolMenuExtraction
  fridge: { ingredients: string[]; leftovers: string[] }
  savedAt: string
}

const PREFIX = 'mesamia:draft:'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const keyFor = (familyId: string, weekStart: string) => `${PREFIX}${familyId}:${weekStart}`

const isDraft = (value: unknown): value is Draft => {
  const draft = value as Draft | null
  return !!draft && Array.isArray(draft.week?.days) && draft.week.days.length === 7 && Array.isArray(draft.days) && draft.days.length === 7 && typeof draft.week.generatedAt === 'string' && Array.isArray(draft.schoolMenu?.children) && typeof draft.savedAt === 'string'
}

export function loadDraft(familyId: string, weekStart: string): Draft | null {
  try {
    const raw = localStorage.getItem(keyFor(familyId, weekStart))
    if (!raw) return null
    const draft: unknown = JSON.parse(raw)
    return isDraft(draft) ? { ...draft, fridge: { ingredients: draft.fridge?.ingredients ?? [], leftovers: draft.fridge?.leftovers ?? [] } } : null
  } catch { return null }
}

// Devuelve la hora a la que se guardó, o null si no se pudo.
export function saveDraft(familyId: string, weekStart: string, draft: Omit<Draft, 'savedAt'>): string | null {
  try {
    const savedAt = new Date().toISOString()
    localStorage.setItem(keyFor(familyId, weekStart), JSON.stringify({ ...draft, savedAt }))
    pruneOldDrafts()
    return savedAt
  } catch { return null }
}

export function clearDraft(familyId: string, weekStart: string) {
  try { localStorage.removeItem(keyFor(familyId, weekStart)) } catch {}
}

// Borra los borradores de más de 30 días (semanas que ya pasaron y nunca se confirmaron), para que no se acumulen.
function pruneOldDrafts() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue
      const savedAt = Date.parse(JSON.parse(localStorage.getItem(key) ?? 'null')?.savedAt ?? '')
      if (!Number.isFinite(savedAt) || Date.now() - savedAt > MAX_AGE_MS) localStorage.removeItem(key)
    }
  } catch {}
}
