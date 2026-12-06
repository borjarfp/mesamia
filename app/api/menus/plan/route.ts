import { NextResponse } from 'next/server'
import { requireFamily } from '@/server/auth/family'
import { withTestMode } from '@/server/test-mode'
import { getFamilyStore } from '@/server/families/store'
import { ValidationError } from '@/server/errors'
import { getTasteContext } from '@/server/history/taste-context'
import { FridgeContextSchema } from '@/server/prompts/fridge'
import { parseOptionalJsonField, parseSchoolMenuUploads, parseWeekStartField, toErrorResponse } from '@/server/http'
import { planFullWeek } from '@/server/pipeline/orchestrator'

export const runtime = 'nodejs'


// POST /api/menus/plan
// Pipeline completo, Pasos 1 a 4 en una sola llamada: sube los PDF/imágenes del menú escolar y
// devuelve la semana ya generada. Es el equivalente directo del botón único "Generar menú semanal
// inteligente" del frontend — si se prefiere más control (revisar la extracción antes de
// planificar, o volver a planificar sin repetir el OCR), usar /api/menus/extract +
// /api/menus/generate por separado.
//
// Body: multipart/form-data. Un campo por hijo o hija con su nombre como clave (p. ej. "Lucía", "Mateo") y
// sus archivos adjuntos, más un campo de texto opcional "weekStart" (YYYY-MM-DD, lunes de la semana
// a planificar) y otro opcional "fridge" (JSON { ingredients: máx. 30, leftovers: máx. 10 }: lo que hay en la nevera y los sobrantes). El historial de gustos (las 3 semanas guardadas anteriores a esa, ver
// server/history/taste-context.ts) lo añade el servidor solo; sin weekStart, las 3 más recientes.
export async function POST(request: Request) {
  return withTestMode(request, async () => {
    try {
      const formData = await request.formData()
      // Los menús escolares son opcionales: sin ninguno, la semana se genera solo con las reglas de la familia.
      const uploads = await parseSchoolMenuUploads(formData, { allowEmpty: true })
      const weekStart = parseWeekStartField(formData)
      // Campo opcional "fridge": JSON { ingredients, leftovers }: ingredientes de la nevera o la despensa y platos ya cocinados.
      const fridge = parseOptionalJsonField(formData.get('fridge'), value => {
        const parsed = FridgeContextSchema.safeParse(value)
        if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Lo que hay en la nevera no es válido.')
        return parsed.data
      })

      const { family } = await requireFamily(request)
      const taste = await getTasteContext(family.id, weekStart)
      const rules = await getFamilyStore().getRules(family.id)
      const { schoolMenu, week, violations } = await planFullWeek(uploads, rules, taste.text, weekStart, fridge)
      return NextResponse.json({ schoolMenu, week, violations })
    } catch (error) {
      return toErrorResponse(error)
    }
  })
}
