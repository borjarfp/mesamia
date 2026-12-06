'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CalendarX2, ChevronLeft, ChevronRight, History, Info, LoaderCircle, Save, Sparkles } from 'lucide-react'
import type { FinalDayPlan, SchoolMenuExtraction, WeekPlan } from '@/server/types'
import { clearDraft, loadDraft, saveDraft, type Draft } from '@/lib/draft'
import { ApiError, getTasteContext, listFamilies, planFullWeek } from '@/lib/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { AppHeader } from '@/components/menu/app-header'
import { FridgeIngredients, type FridgeState } from '@/components/menu/fridge-ingredients'
import { GenerationProgress } from '@/components/menu/generation-progress'
import { PageShell } from '@/components/menu/page-shell'
import { RulesPanel } from '@/components/menu/rules-panel'
import { SchoolMenuUploads, type UploadedFile } from '@/components/menu/school-menu-uploads'
import { TabNav } from '@/components/menu/tab-nav'
import { WeekView } from '@/components/menu/week-view'
import { checkSchoolMenuDates } from '@/lib/school-dates'
import { getWeek, relativeWeekLabel } from '@/lib/week-dates'

export default function PlanificadorPage() {
  const [uploaded, setUploaded] = useState<UploadedFile[]>([])
  // Hijos e hijas de la familia activa (null mientras carga). Solo se leen: se gestionan en Perfil → Familias.
  // Familia activa y borrador de la semana en curso (ver lib/draft.ts: localStorage, uno por familia y semana).
  const [familyId, setFamilyId] = useState<string | null>(null)
  const [draftStart, setDraftStart] = useState<string | null>(null)
  const [pendingDraft, setPendingDraft] = useState<Draft | null>(null)
  const [restoredDays, setRestoredDays] = useState<FinalDayPlan[] | undefined>(undefined)
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null)
  const [kids, setKids] = useState<string[] | null>(null)
  useEffect(() => { let alive = true; listFamilies().then(({ families, activeId }) => { if (!alive) return; setFamilyId(activeId); setKids(families.find(item => item.id === activeId)?.children ?? []) }).catch(() => { if (alive) setKids([]) }); return () => { alive = false } }, [])
  // Ingredientes de la nevera o la despensa para esta generación (solo de esta pantalla, no se guardan).
  const [fridge, setFridge] = useState<FridgeState>({ ingredients: [], leftovers: [] })
  const [generating, setGenerating] = useState(false)
  const [generationDone, setGenerationDone] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [week, setWeek] = useState<WeekPlan | null>(null)
  const [schoolMenu, setSchoolMenu] = useState<SchoolMenuExtraction | undefined>(undefined)
  // Por defecto se planifica la semana que viene (offset 1): lo normal es preparar la siguiente, no
  // la que ya está en curso. Con las flechas del header se puede elegir cualquier otra.
  const [weekOffset, setWeekOffset] = useState(1)
  const weekInfo = getWeek(weekOffset)
  // Al llegar a una semana sin nada generado, se ofrece su borrador si lo hay (cerrar el navegador no pierde el trabajo).
  useEffect(() => { setPendingDraft(familyId && !week ? loadDraft(familyId, weekInfo.start) : null) }, [familyId, weekInfo.start, week])
  const restoreDraft = () => { if (!pendingDraft) return; setSchoolMenu(pendingDraft.schoolMenu); setFridge(pendingDraft.fridge); setRestoredDays(pendingDraft.days); setWeek(pendingDraft.week); setDraftStart(weekInfo.start); setDraftSavedAt(pendingDraft.savedAt); setPendingDraft(null) }
  const discardDraft = () => { if (familyId) clearDraft(familyId, weekInfo.start); setPendingDraft(null) }
  // Qué semanas guardadas verá la IA como historial de gustos al planificar la semana elegida (las 3
  // anteriores, ver server/history/taste-context.ts). Solo informativo: el servidor lo calcula solo.
  const [tasteWeeks, setTasteWeeks] = useState<string[] | null>(null)
  useEffect(() => { let active = true; getTasteContext(weekInfo.start).then(result => { if (active) setTasteWeeks(result.weeks.map(week => week.label)) }).catch(() => { if (active) setTasteWeeks(null) }); return () => { active = false } }, [weekInfo.start])

  // Los archivos se copian a un array AQUÍ, de forma síncrona, y no dentro del updater de
  // setUploaded: React puede ejecutar ese updater más tarde, y para entonces el FileList ya está
  // vacío — es un objeto "vivo" que se vacía al hacer `input.value = ''` justo después (y el
  // DataTransfer de un drop se bloquea al acabar el evento). Así fallaba sin ningún error: el primer
  // archivo entraba, pero a partir del segundo no aparecía nada.
  const addFiles = (child: string, files: FileList | File[] | null) => {
    const added = Array.from(files ?? []).map(file => ({ id: `${child}|${file.name}-${file.size}-${file.lastModified}`, file, child }))
    if (added.length > 0) setUploaded(current => [...current, ...added.filter(item => !current.some(existing => existing.id === item.id))])
  }
  const removeFile = (id: string) => setUploaded(current => current.filter(item => item.id !== id))
  const runGenerate = async (task: () => Promise<{ schoolMenu: SchoolMenuExtraction; week: WeekPlan }>) => {
    setGenerating(true)
    setGenerationDone(false)
    setGenerateError(null)
    try {
      const result = await task()
      // Deja ver la barra al 100% un instante antes de pintar la semana (si terminó antes de los
      // ~1,9 min esperados, salta de donde estuviera al 100%).
      setGenerationDone(true)
      await new Promise(resolve => setTimeout(resolve, 600))
      setSchoolMenu(result.schoolMenu)
      setWeek(result.week)
      // Borrador automático: la semana recién generada (tarda ~2 min, no hay que perderla).
      setDraftStart(weekInfo.start)
      setRestoredDays(undefined)
      setDraftSavedAt(familyId ? saveDraft(familyId, weekInfo.start, { week: result.week, days: result.week.days, schoolMenu: result.schoolMenu, fridge }) : null)
    } catch (error) {
      setGenerateError(error instanceof ApiError ? error.message : 'No se ha podido generar el menú. Inténtalo de nuevo.')
    } finally {
      setGenerating(false)
    }
  }

  const handleGenerate = () => {
    const byChild = new Map<string, File[]>()
    for (const item of uploaded) byChild.set(item.child, [...(byChild.get(item.child) ?? []), item.file])
    // En el orden de los hijos e hijas de la familia: el primero es la referencia para la comida de los adultos.
    const order = [...(kids ?? []), ...byChild.keys()]
    const uploads = [...new Set(order)].filter(child => byChild.has(child)).map(child => ({ child, files: byChild.get(child)! }))
    runGenerate(() => planFullWeek(uploads, weekInfo.start, fridge))
  }

  return <PageShell>
    <AppHeader eyebrow={relativeWeekLabel(weekOffset)} title={<WeekPicker label={weekInfo.label} onPrev={() => setWeekOffset(offset => offset - 1)} onNext={() => setWeekOffset(offset => offset + 1)} onReset={weekOffset !== 1 ? () => setWeekOffset(1) : undefined} />} subtitle="Menú familiar inteligente" />
    <TabNav active="planner" />
    <div className="flex-1 px-5 pb-10 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
      <SchoolMenuUploads kids={kids} uploaded={uploaded} onAddFiles={addFiles} onRemoveFile={removeFile} />
      <FridgeIngredients value={fridge} onChange={setFridge} />
      <RulesPanel />
      <Button onClick={handleGenerate} disabled={generating} className="mb-6 h-auto min-h-12 w-full whitespace-normal rounded-xl bg-emerald-600 py-3 text-base font-semibold leading-snug shadow-lg shadow-emerald-600/15 hover:bg-emerald-700">{generating ? <><LoaderCircle className="animate-spin" data-icon="inline-start" />Analizando menús y buscando recetas...</> : <><Sparkles data-icon="inline-start" />Generar menú semanal inteligente</>}</Button>
      {/* El menú escolar es OPCIONAL: sin ninguno se genera solo con las reglas de la familia (se dice aquí para que no extrañe). */}
      {uploaded.length === 0 && !generating && kids !== null && <p className="-mt-4 mb-6 flex items-start gap-1.5 text-xs text-slate-500 print:hidden"><Info className="mt-0.5 size-3.5 shrink-0" />Sin menú escolar, la semana se genera solo con las reglas de tu familia.</p>}
      {tasteWeeks && <p className="-mt-4 mb-6 flex items-start gap-1.5 text-xs text-slate-500 print:hidden"><History className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />{tasteWeeks.length > 0 ? <>La IA tendrá en cuenta lo que aceptasteis y cambiasteis en: {tasteWeeks.join(' · ')}.</> : <>Aún no hay semanas guardadas anteriores a esta: cuando confirméis semanas, la IA aprenderá de lo que cambiéis.</>}</p>}
      {generating && <GenerationProgress done={generationDone} />}
      {generateError && <Alert className="mb-6 border-red-100 bg-red-50 text-red-800"><AlertCircle className="size-4" /><AlertDescription>{generateError}</AlertDescription></Alert>}
      {pendingDraft && !generating && <DraftNotice savedAt={pendingDraft.savedAt} onRestore={restoreDraft} onDiscard={discardDraft} />}
      {!generating && !week && <EmptyState />}
      {week && schoolMenu && <SchoolDatesNotice check={checkSchoolMenuDates(schoolMenu, weekInfo.start)} weekLabel={weekInfo.label} />}
      {week && draftSavedAt && <p className="mb-3 flex items-center gap-1.5 text-xs text-slate-500 print:hidden"><Save className="size-3.5 text-emerald-600" />Borrador guardado automáticamente en este navegador · {formatDraftTime(draftSavedAt)}</p>}
      {week && <WeekView key={week.generatedAt} week={week} initialDays={restoredDays} onDaysChange={days => { if (familyId && draftStart && schoolMenu) setDraftSavedAt(saveDraft(familyId, draftStart, { week, days, schoolMenu, fridge })) }} onSaved={() => { if (familyId && draftStart) clearDraft(familyId, draftStart) }} schoolMenu={schoolMenu} weekLabel={weekInfo.label} weekStart={weekInfo.start} dateLabels={weekInfo.dateLabels} />}
    </div>
  </PageShell>
}

// Aviso tras generar si algún menú escolar subido no es de la semana planificada (o no trae fechas).
// Se recalcula con la semana elegida en cada render, así que cambiar de semana con las flechas lo
// actualiza al momento.
function SchoolDatesNotice({ check, weekLabel }: { check: ReturnType<typeof checkSchoolMenuDates>; weekLabel: string }) { return <>{check.mismatched.length > 0 && <Alert className="mb-4 border-amber-200 bg-amber-50 text-amber-900 print:hidden"><CalendarX2 className="size-4" /><AlertDescription className="text-amber-900"><p className="font-semibold">Los menús escolares que has subido no coinciden con la semana que estás planificando ({weekLabel}).</p><ul className="mt-1 list-disc pl-4">{check.mismatched.map(item => <li key={item.child}>Menú de {item.child}: {item.range}</li>)}</ul><p className="mt-1">Revisa los archivos o cambia de semana con las flechas de arriba. El menú se ha generado igualmente con esos menús escolares.</p></AlertDescription></Alert>}{check.unknown.length > 0 && <p className="mb-4 flex items-start gap-1.5 text-xs text-slate-500 print:hidden"><Info className="mt-0.5 size-3.5 shrink-0" />No hemos podido comprobar las fechas del menú de {check.unknown.join(' y ')}: el documento no las indica.</p>}</> }

function WeekPicker({ label, onPrev, onNext, onReset }: { label: string; onPrev: () => void; onNext: () => void; onReset?: () => void }) { return <div><div className="flex items-center gap-1"><Button variant="ghost" size="icon" onClick={onPrev} className="-ml-2 shrink-0 rounded-full text-slate-500" aria-label="Semana anterior"><ChevronLeft /></Button><h1 className="min-w-0 text-center text-2xl font-semibold tracking-tight sm:text-3xl">{label}</h1><Button variant="ghost" size="icon" onClick={onNext} className="shrink-0 rounded-full text-slate-500" aria-label="Semana siguiente"><ChevronRight /></Button></div>{onReset && <button type="button" onClick={onReset} className="mt-1 text-xs font-medium text-emerald-700 hover:underline">Volver a la semana que viene</button>}</div> }

const formatDraftTime = (iso: string) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Aviso al volver a una semana con borrador (la propuesta generada y los cambios de platos, guardados en este navegador).
function DraftNotice({ savedAt, onRestore, onDiscard }: { savedAt: string; onRestore: () => void; onDiscard: () => void }) { return <Alert className="mb-6 border-emerald-200 bg-emerald-50 text-emerald-900 print:hidden"><Save className="size-4" /><AlertDescription className="text-emerald-900"><p className="font-semibold">Tienes un borrador de esta semana</p><p className="mt-0.5">Guardado el {formatDraftTime(savedAt)} en este navegador, con la propuesta y los cambios que hiciste.</p><div className="mt-3 flex flex-wrap gap-2"><Button onClick={onRestore} className="bg-emerald-600 hover:bg-emerald-700">Recuperar borrador</Button><Button variant="outline" onClick={onDiscard}>Descartar</Button></div></AlertDescription></Alert> }

function EmptyState() { return <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-14 text-center"><div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><Sparkles className="size-6" /></div><h2 className="font-semibold">Tu semana empieza aquí</h2><p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-500">Sube los menús escolares de tus hijos e hijas y deja que preparemos una propuesta variada para toda la familia.</p></div> }
