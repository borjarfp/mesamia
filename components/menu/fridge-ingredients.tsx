'use client'

import { useState } from 'react'
import { Plus, Refrigerator, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export const MAX_FRIDGE_ITEMS = 30
export const MAX_LEFTOVERS = 10
export type FridgeState = { ingredients: string[]; leftovers: string[] }

// Lo que ya hay en casa esta semana (todo opcional): ingredientes sueltos (de nevera o despensa) que la IA intenta aprovechar y platos ya cocinados
// (sobrantes) que coloca tal cual en los primeros días. Solo valen para la semana que se está planificando, no se guardan en la
// familia. Se añaden con Enter, coma o el botón "Añadir".
export function FridgeIngredients({ value, onChange }: { value: FridgeState; onChange: (value: FridgeState) => void }) {
  return <Card className="mb-5 overflow-hidden border-sky-100 bg-sky-50/60 shadow-none print:hidden"><CardContent className="p-4">
    <div className="flex items-start gap-3"><div className="mt-0.5 rounded-lg bg-white p-2 text-sky-600"><Refrigerator className="size-5" /></div><div className="min-w-0 flex-1"><p className="font-medium">Lo que tienes en casa <span className="font-normal text-slate-400">(opcional)</span></p><p className="mt-0.5 text-xs leading-relaxed text-slate-500">Dile a la IA qué quieres aprovechar esta semana, sin saltarse las reglas de tu familia.</p></div></div>
    <ChipField label="Ingredientes de la nevera o la despensa" help="La IA intentará usarlos en los platos, empezando por los más perecederos." placeholder="Ej.: calabacín, huevos, arroz, garbanzos…" max={MAX_FRIDGE_ITEMS} items={value.ingredients} onChange={ingredients => onChange({ ...value, ingredients })} />
    <ChipField label="Sobrantes ya cocinados" help="Platos que ya están hechos: se colocarán tal cual como comida o cena de los primeros días, sin receta ni compra." placeholder="Ej.: sopa de pollo, carne a la plancha…" max={MAX_LEFTOVERS} items={value.leftovers} onChange={leftovers => onChange({ ...value, leftovers })} />
  </CardContent></Card>
}

function ChipField({ label, help, placeholder, max, items, onChange }: { label: string; help: string; placeholder: string; max: number; items: string[]; onChange: (items: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = (raw: string) => {
    const added = raw.split(/[,;\n]/).map(part => part.trim().slice(0, 40)).filter((part, index, all) => part && !items.some(item => item.toLowerCase() === part.toLowerCase()) && all.findIndex(other => other.toLowerCase() === part.toLowerCase()) === index)
    if (added.length > 0) onChange([...items, ...added].slice(0, max))
    setDraft('')
  }
  const full = items.length >= max

  return <div className="mt-4">
    <p className="text-sm font-medium">{label}</p>
    <p className="text-xs leading-relaxed text-slate-500">{help}</p>
    <form className="mt-2 flex gap-2" onSubmit={event => { event.preventDefault(); add(draft) }}>
      <Input value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === ',') { event.preventDefault(); add(draft) } }} maxLength={40} placeholder={placeholder} aria-label={label} disabled={full} className="bg-white" />
      <Button type="submit" variant="outline" disabled={!draft.trim() || full} className="shrink-0 border-sky-200 bg-white text-sky-700"><Plus data-icon="inline-start" />Añadir</Button>
    </form>
    {items.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5">{items.map(item => <li key={item}><Badge variant="secondary" className="gap-1.5 bg-white text-xs">{item}<button type="button" onClick={() => onChange(items.filter(other => other !== item))} aria-label={`Quitar ${item}`}><X className="size-3" /></button></Badge></li>)}</ul>}
    {full && <p className="mt-2 text-xs text-slate-500">Has llegado al máximo de {max}.</p>}
  </div>
}
