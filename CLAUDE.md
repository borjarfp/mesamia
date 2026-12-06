# MesaMía — Contexto del proyecto

Prototipo web de **planificador de menús semanales familiares**. Una familia sube los PDF/imágenes
del menú del cole o guardería de sus hijos e hijas (cada familia define los suyos) y la app propone comidas y cenas para los
7 días de la semana, equilibradas y sin repetir lo que ya comen en el colegio.

Estado actual: **la app funciona de verdad, de punta a punta**. El frontend (`app/planificador`,
`app/guardados`, `app/semana/[slug]`) llama al backend real (`server/` + `app/api/**`, ver sección
"Backend"), que llama de verdad a Gemini y Tavily. No hay ya ningún `setTimeout` simulando una
generación ni datos mock de una semana fija — se probó el circuito completo con claves reales:
subir/generar → sustituir un plato → confirmar y guardar → verlo en Guardados → abrir esa semana
guardada de solo lectura. Hay inicio de sesión con Google (ver "Autenticación"), pero sigue siendo un
prototipo: los datos son por **familia** (no por usuario) — ver "Familias" y "Qué falta si esto pasa a producción" al final.

## Stack

| Pieza | Elección |
|---|---|
| Framework | Next.js 16.3.3, App Router |
| React | 19 |
| Lenguaje | TypeScript 5.7 (`strict: true`) |
| Estilos | Tailwind CSS v4 (vía `@tailwindcss/postcss`, sin `tailwind.config`) |
| Componentes | shadcn estilo `base-nova`, sobre **`@base-ui/react`** (no Radix) |
| Iconos | `lucide-react` |
| Analítica | `@vercel/analytics` (solo en producción) |
| Backend / IA | `@google/genai` (Gemini) + `@tavily/core` (búsqueda de recetas) + `zod` (esquemas/validación) — ver sección "Backend" |
| Gestor de paquetes | **pnpm** (`packageManager: pnpm@12.3.4`) |
| Origen | Generado con **v0.app** (ver `.gitignore` y `metadata.generator`) |

Scripts: `pnpm dev`, `pnpm build`, `pnpm start`. No hay tests, ni linter, ni CI configurados.

**El proyecto no es un repositorio git.** No hay `.git`, así que no hay historial ni ramas.

## Estructura

```
app/
  layout.tsx           Root layout. lang="es", metadata, favicon, Analytics en prod.
  planificador/
    page.tsx           Semana actual: subir menús por hijo/a, generar (POST /api/menus/plan o
                       /generate), editar platos. Client component.
  guardados/
    page.tsx           Historial real (GET /api/history), cada uno con su "Ver". Client component.
  semana/[slug]/
    page.tsx           Vista de solo lectura de UNA semana guardada. Server component que lee
                       server/history/store.ts DIRECTAMENTE (mismo proceso, sin auto-llamarse por
                       HTTP) — slug es el id real del HistoryEntry, ya no hay
                       generateStaticParams (las semanas se crean en tiempo de ejecución).
  globals.css          Tokens shadcn (oklch) y un bloque @media print importante. Sin modo
                       oscuro — ver "Sin modo oscuro" más abajo antes de tocar esto.
components/ui/         10 primitivas: alert, badge, button, card, collapsible, dialog (escrita a mano
                       sobre base-ui, ver "Modales" abajo), drawer,
                       input, separator, tabs (tabs.tsx ya no se usa, ver "Rutas" abajo).
components/menu/       UI compartida entre las tres rutas anteriores:
  page-shell.tsx        El fondo gris + "tarjeta" blanca + layout en columna de cada página.
  app-header.tsx         Logo + título (ya sin botón "+", se quitó a petición).
  tab-nav.tsx            Los dos enlaces Planificador/Guardados (ver "Rutas" abajo).
  week-view.tsx          Tarjetas de día + exportar + Drawer de sustitución (real,
                        POST /api/menus/substitute) + confirmar y guardar (real, POST /api/history).
  day-card.tsx           DayCard + Meal — consumen FinalDayPlan/FinalDish de @/server/types
                        directamente (import type, sin coste en runtime), no un tipo propio.
  print-menu.tsx         Versión para @media print.
  rules-panel.tsx        Todas las reglas del menú, abiertas por defecto y ocultables.
lib/api.ts             Cliente HTTP del frontend hacia app/api/**: una función por endpoint,
                       maneja el parseo de errores ({error:{code,message}} → ApiError) en un sitio.
lib/menu-data.ts       Ya NO es mock data de una semana: solo sourceStyles/hasExternalLink (estilo
                       de los badges de fuente) + `ruleGroupsFor(rules)` (texto de RulesPanel, generado desde las reglas de la familia).
lib/week-dates.ts      dayLabel() (mostrar los DayName del backend, en minúsculas y
                       sin acentos) + getWeek(offset) (Lunes-Domingo a `offset` semanas de la de
                       hoy, con fechas de verdad) + relativeWeekLabel(offset) ("La semana que viene"…).
lib/utils.ts           cn() = twMerge(clsx(...))
public/                iconos e imágenes placeholder
app/api/**/route.ts    Endpoints del backend real — ver sección "Backend". El frontend SÍ los usa.
app/perfil/page.tsx    Perfil de solo lectura (nombre/correo de Google). Menú: components/menu/profile-menu.tsx.
app/login/page.tsx     Pantalla de inicio de sesión (botón "Continuar con Google"). Ver "Autenticación".
app/familias/seleccionar/  Selector de familia. Lógica y reglas: sección "Familias" (server/families/, app/api/families/**).
app/api/auth/**        Login/callback de Google y logout. proxy.ts (raíz) es la puerta de todas las rutas.
server/auth/           session.ts (JWT en cookie, jose) y google.ts (OAuth code + PKCE).
docs/arquitectura.md   4 diagramas Mermaid (arquitectura, pipeline, recorrido del usuario, modelo de
                       datos). Actualizarlos si cambian el pipeline, las rutas o las tablas.
server/db/             Modelo relacional del historial: schema.sql (DDL Postgres) + tables.ts (filas zod).
server/                Lógica del backend: pipeline de IA, motor de reglas, clientes de Gemini y
                       Tavily, historial. Ver server/README.md y la sección "Backend" más abajo.
```

Varios componentes de `components/menu/` y de `app/*/page.tsx` hacen `import type {...} from
'@/server/types'` — son imports de solo tipo (`import type`), TypeScript los borra por completo al
compilar (el propio `tsconfig.json` tiene `isolatedModules: true`, que obliga a esta distinción),
así que no meten código de servidor ni zod en el bundle del cliente. Es la fuente única de verdad
del shape de una semana/plato: no hay un tipo `Dish`/`DayPlan` propio del frontend que mantener en
paralelo y sincronizado a mano con el backend.

Cada pieza de `components/menu/` sigue el mismo estilo denso de una línea por componente; se
extrajeron a ficheros propios porque las comparten varias rutas, no por cambiar de convención.

## Rutas

`/` no es una página: `next.config.mjs` tiene un `redirects()` que manda `/` → `/planificador`
(307, redirección "no permanente" — es un mock, no hace falta cachearla para siempre). Planificador
y Guardados **eran pestañas de una sola página** (estado de React con `Tabs`); a petición explícita
pasaron a ser dos páginas de verdad con URL propia, así que ya no comparten componente ni estado:

- **`/planificador`** — la semana a planificar. **Por defecto es la semana que viene, no la
  actual** (`weekOffset` empieza en 1), a petición del usuario: siempre se planifica la siguiente.
  Las flechas ‹ › del header (`WeekPicker`, que se pasa como `title` de `AppHeader`) mueven a
  cualquier otra semana, el eyebrow muestra el texto relativo, y aparece "Volver a la semana que
  viene" si se ha movido. La semana elegida da `weekLabel`/`dateLabels` a `WeekView`, así que es
  la etiqueta con la que se guarda en el historial. **Los menús escolares se suben por hijo o hija**
  (`components/menu/school-menu-uploads.tsx`): los hijos e hijas son **los de la familia activa** (campo
  `children` de `Family`; **se añaden, cambian y quitan SOLO en Perfil → Familias → "Hijos e hijas"**, nunca
  desde el planificador: pedido explícito, el planificador solo los lee). Hay **una fila por
  hijo/a con su propio botón "Subir menú" y su propia zona de arrastre**, así cada archivo queda asociado a quien
  es sin corregirlo después; sin hijos aparece "Añade a tus hijos e hijas en la configuración de la familia para subir sus menús" con un enlace a `/perfil`. `uploaded: { id,
  file, child }[]` (el `File` real; `child` es el nombre): cada archivo se envía bajo un campo de formulario con
  el nombre del hijo/a (el backend agrupa por ese nombre de campo, ver `parseSchoolMenuUploads` en
  `server/http.ts`), **en el orden de los hijos e hijas de la familia**: el primero de la lista es la referencia
  para la comida de los adultos (ver "Menú escolar: comida parecida y propuesta de cena"). **No hay nombres fijos
  en ningún sitio** (ni "Aina", ni "Iria", ni "niñas"): la app es de cualquier familia. Los nombres se validan (1-30
  caracteres, sin caracteres de control, sin duplicados ignorando mayúsculas y tildes, máx. 10), también el nombre
  del campo en el servidor, porque acaba dentro del prompt de Gemini. "Generar menú
  semanal inteligente" llama a `planFullWeek()` (`lib/api.ts` → `POST /api/menus/plan`, multipart);
  es la única forma de generar: **el botón "Probar con un menú de ejemplo" y su
  `EXAMPLE_SCHOOL_MENU` se quitaron a petición del usuario** (el estado vacío ya no ofrece ningún
  atajo; `generateFromSchoolMenu()` sigue en `lib/api.ts` como cliente de
  `POST /api/menus/generate`, pero ninguna pantalla lo usa). **El menú escolar es OPCIONAL** (pedido: una familia puede no tener hijos o no querer usarlo y generar solo con las reglas): el botón "Generar" está habilitado sin subir nada, y debajo una nota gris dice "Sin menú escolar, la semana se genera solo con las reglas de tu familia" (antes era un aviso ámbar y el botón estaba deshabilitado); la tarjeta de subida lleva "(opcional)". Tarda **~1,9 min de media** con PDF reales (medido por el
  usuario; sin el Paso 1, `/api/menus/generate` ronda 45-60s) y puede fallar (cuota, red, etc.),
  así que hay un `Alert` de error real. Mientras genera se muestra `GenerationProgress`
  (`components/menu/generation-progress.tsx`): una barra que avanza en lineal hasta
  `EXPECTED_GENERATION_MS` (114 s) pero **se para en el 99%** mientras la petición siga en vuelo, y
  solo llega al 100% cuando responde (`generationDone`). Si termina antes, salta al 100% y se ve así
  600 ms antes de pintar la semana. Muestra también el tiempo restante estimado. Si se cambia
  mucho el tiempo real del pipeline, actualizar esa constante.
  **`DayCard` ya no lleva el badge "Cole"/"Fin de semana"** (a petición: "no aporta nada"), así que
  `isWeekendDay()` se eliminó.
- **`/guardados`** — `useEffect` en el montaje llama a `listHistory()` (`GET /api/history`) y pinta
  las semanas **de la familia activa** (ver "Familias"); hay estados de carga/vacío/error explícitos. Cada fila enlaza a `/semana/{id real}` con `next/link`
  (`<Button render={<Link .../>} nativeButton={false}>` — ver el gotcha de `nativeButton` más
  abajo) — siempre, ya no hay un caso "Ver deshabilitado". **Cada fila tiene además una papelera**
  (`DeleteWeekButton compact`, `components/menu/delete-week-button.tsx`). Pide confirmación con
  `ResponsiveModal` ("No se puede deshacer"), llama a `deleteHistoryEntry()` (`DELETE
  /api/history/[id]`) y quita la fila de la lista sin recargar. `/semana/[slug]` tiene el mismo
  botón ("Borrar semana", junto a "Volver"), con `redirectTo="/guardados"` porque desde un Server
  Component no se puede pasar un `onDeleted`.
- **`/semana/[slug]`** — ver más abajo.

`TabNav` (`components/menu/tab-nav.tsx`) es la navegación Planificador/Guardados: **ya no** es el
componente `Tabs` de base-ui con estado compartido, son dos `<Link>` normales con la clase activa
calculada por una prop `active` que cada página pasa a mano (`'planner'` / `'history'`) — por eso
`components/ui/tabs.tsx` sigue en el repo pero no lo usa nada. `AppHeader` (logo + título) y
`PageShell` (fondo + tarjeta + layout en columna) son el resto de piezas compartidas entre
`/planificador` y `/guardados`; `/semana/[slug]` usa `PageShell` pero no `AppHeader`/`TabNav`
(tiene su propio `<header>` con un enlace "Volver").

**El header ya no tiene botón "+"**: se quitó a petición del usuario ("no aporta nada, ya que se
suben los menús desde el cuadrado verde") — la subida de archivos se hace solo desde la tarjeta
verde de `/planificador` (botón "Subir" o arrastrar). No volver a añadirlo.

### `WeekView` (`components/menu/week-view.tsx`)

Recibe `week: WeekPlan` (el tipo real del backend, `@/server/types`) + `weekLabel: string` +
`schoolMenu?: SchoolMenuExtraction` (para que la sustitución pueda comprobar "no repetir la comida
escolar" de ese día) + `dateLabels?` (fechas de verdad por día, ver `lib/week-dates.ts`) +
`title`/`subtitle`/`badgeLabel` opcionales, y es **autocontenido**: guarda su propia copia editable
de `days` (`FinalDayPlan[]`), gestiona el `selected`/`replace` y el `Drawer` de sustitución (real,
`substituteDish()` de `lib/api.ts`), pinta el grid de `DayCard` + el botón "Exportar
PDF / imprimir" + `PrintMenu`. La usan tanto `/planificador` (la semana recién generada) como
`/semana/[slug]` (una guardada) — es el único sitio con la lógica de "cambiar un plato", así que un
cambio ahí afecta a ambas vistas.

**`editable` (por defecto `true`) es lo que distingue las dos vistas — los guardados son histórico
de solo consulta, a petición explícita ("no se pueden modificar, solo verlos").** Con
`editable={false}` (así lo usa `/semana/[slug]`): `DayCard`/`Meal` reciben `onChange={undefined}`,
y `Meal` **no pinta el botón "Cambiar" en absoluto** si no hay `onChange` — no es un botón
deshabilitado, directamente no existe la posibilidad de tocar nada; el `Drawer` de sustitución
entero tampoco se monta (`{editable && <Drawer>...}`). El badge que antes siempre decía "Listo para
ti" ahora es configurable (`badgeLabel`); `/semana/[slug]` pasa `badgeLabel="Histórico"`.

**Los 14 huecos de la semana (comida+cena de los 7 días) son siempre sustituibles** — no hay ya
ninguna excepción por `sourceKind` ni por día: ver "Reglas dietéticas y la comida de lunes a
viernes" más abajo para por qué esto cambió respecto a una versión anterior de este documento.

**Abrir "Cambiar" ya NO busca nada** (a petición: "que no vaya a buscar inmediatamente a las
webs"). `openMeal()` solo abre el modal, que ofrece a la vez las dos formas de cambiar el plato:
- Un botón **"Buscar alternativas"** (`searchAlternatives()` → `substituteDish()`). Cuando hay
  resultados, aparece "Buscar otras alternativas" para repetir. Mientras busca se muestra **la
  misma barra de progreso que al generar la semana** (`GenerationProgress`, ahora con
  `expectedMs`/`title`/`description` configurables), calibrada a `EXPECTED_SUBSTITUTION_MS` = 60 s
  (a petición: "en principio pon 1 min"; ajustarlo si el tiempo real se aleja). No pasa del 99%
  hasta que responde, salta al 100% y se ve así 500 ms antes de pintar las alternativas.
- Debajo de un `Separator`, el formulario libre "O escribe tu propio plato": título (obligatorio),
  descripción/receta (textarea, opcional; se muestra en "Ver receta" respetando saltos de línea) y
  URL de origen (opcional: redes sociales, blogs…; se valida y se le pone `https://` si falta). Es
  puramente del cliente (`sourceName: 'Manual'`) y no pasa por el backend ni por las reglas. Con URL
  es `sourceKind: 'web'` + `sourceUrl`, así el badge "Manual" enlaza al original y "Ver receta" ofrece
  "Ver la receta original"; sin URL, `sourceKind: 'ia'`. Se guarda en `recipes.description`/`source_url`.

`searchId` (un `useRef` contador) descarta la respuesta de una búsqueda si mientras tanto se cerró
el modal o se abrió otro plato. Sin él, una búsqueda lenta pintaría alternativas del plato
anterior. `customTitle`/`alternatives`/errores se limpian tanto en `openMeal` como en
`closeDrawer`. Comprobado en Chrome (CDP): 0 llamadas a `/api/menus/substitute` al abrir, 1 al
pulsar el botón.

### Modales: centrados en escritorio, Drawer en móvil

Los dos modales de `WeekView` (cambiar plato y confirmar) usan `ResponsiveModal`
(`components/menu/responsive-modal.tsx`). A partir de `md` (768px, `matchMedia` vía
`useSyncExternalStore`) es un **Dialog centrado** (`components/ui/dialog.tsx`, escrito a mano sobre
`@base-ui/react/dialog`, con los `data-slot` `dialog-overlay`/`dialog-popup`). Por debajo es el
**Drawer** de siempre, que sube desde abajo. Los botones de cerrar van en `footer` con
`onClick → onOpenChange(false)`, no con `DrawerClose`/`DialogClose`, para que el mismo contenido
sirva en los dos. El `@media print` de `globals.css` oculta también `dialog-overlay`/`dialog-popup`,
por el mismo motivo que los del Drawer. Comprobado en Chrome headless a 1280×900 (Dialog centrado,
512px) y 390×844 (Drawer pegado abajo, sin overflow horizontal).

### "Ver receta" en cada plato

Cada `Meal` (`day-card.tsx`) tiene un "Ver receta" / "Ocultar receta", **cerrado por defecto** (a
petición: "que se muestre cuando el usuario quiera"), con la descripción, los ingredientes y
"Cómo se hace" (`FinalDish.steps`: 3-6 pasos breves). Los pasos los genera el Paso 4
(`RecipeSelectionSchema`): si la receta elegida es web, resume los pasos de la página; si es de
Gemini, los de su receta. `steps` es opcional: los platos manuales, los antiguos o los que se
quedaron como los planificó el Paso 2 no los tienen. Se muestra lo que haya y, si no hay nada, el
botón no aparece. En BD es la tabla `recipe_steps` (como `recipe_ingredients`).

### Confirmar planificación → Guardados

Solo cuando `editable`: botón "Confirmar planificación" (junto a "Exportar PDF / imprimir") que
abre un **segundo** modal (`ResponsiveModal`, independiente del de sustitución) con "¿Confirmar esta
planificación?", un botón "Imprimir menú semanal" (reutiliza `handlePrint` = `window.print()`) y
"Confirmar y guardar", que ahora llama de verdad a `saveHistoryEntry(weekLabel, { days,
generatedAt })` (`POST /api/history`) y, solo si eso responde bien, navega a `/guardados` con
`router.push` — con estado de guardando (`saving`, botón deshabilitado + spinner mientras la
petición está en vuelo) y de error (`saveError`, un `Alert` dentro del propio Drawer si falla, sin
cerrar el modal ni perder lo que se iba a guardar).

**Lo anterior era un puente 100% mock entre `/planificador` y `/guardados`** (un query param
`?confirmado=1` que `GuardadosContent` leía con `useSearchParams()` en un `useEffect`, con un
`useRef` para evitar que React Strict Mode lo disparara dos veces) — ya no existe: al llamar de
verdad a `POST /api/history` antes de navegar, `/guardados` simplemente vuelve a pedir la lista real
(`GET /api/history`) en su propio montaje y ahí aparece. Si se encuentra código o comentarios
mencionando ese query param en un diff antiguo, es rastro de la versión mock, ya no aplica.

**Lo que se imprime tiene que ser el menú semanal, nada más — ni el modal encima, ni el resto de la
pantalla.** Esto exigió dos arreglos en `@media print` (`globals.css`) más allá de lo que ya había:
- `[data-slot='drawer-overlay']` y `[data-slot='drawer-viewport']` a `display: none !important`.
  Sin esto, imprimir con el Drawer de confirmación abierto (el caso nuevo: "Imprimir menú semanal"
  se pulsa DESDE dentro del modal) mezclaba el modal superpuesto con el `<PrintMenu>` real —
  comprobado forzando `Emulation.setEmulatedMedia({ media: 'print' })` por CDP con el Drawer
  todavía abierto y leyendo `getComputedStyle` de esos `data-slot`.
- Ya de paso se limpió ruido que colaba en la impresión desde antes de este cambio y que también
  contradecía "que solo se imprima el menú": la tarjeta de subida de `/planificador`
  (`print:hidden` en el `<Card>`), el `<h2>{title}</h2>`/subtítulo de `WeekView` duplicando el
  título que `PrintMenu` ya pone por su cuenta (`print:hidden` en todo ese `<div>`, no solo en el
  subtítulo), y `RulesPanel` (que sin `print:hidden` dejaba una caja vacía — su único contenido
  visible es un `<button>`, ya oculto por la regla global `button { display: none !important; }`,
  pero el borde de la caja seguía imprimiéndose).

## `app/semana/[slug]/page.tsx` (una semana guardada)

Server component que ya **no** usa `generateStaticParams`: las semanas guardadas se crean en
tiempo de ejecución (al "Confirmar planificación"), no se conocen en el momento del build. `slug`
es el `id` real de un `HistoryEntry` (un UUID de `crypto.randomUUID()`, ver `server/history/store.ts`);
como este componente corre en el servidor, lee `getHistoryStore().get(slug)` **directamente en el mismo
proceso** — no hace un `fetch` a su propia API por HTTP, sería una vuelta innecesaria. Un `slug` que
no exista llama a `notFound()` (404). A propósito **no** lleva ni la tarjeta de subida ni el botón
"Generar" — pedido explícito: una semana guardada se ve tal cual, sin la opción de añadir menús del
cole (eso es solo de `/planificador`). Solo un enlace "Volver" a `/guardados` + el
`<WeekView editable={false} badgeLabel="Histórico">` de esa semana.

### Lista de la compra y pestañas del detalle (`components/menu/saved-week-tabs.tsx`)

`/semana/[slug]` tiene dos pestañas (estado local, mismo aspecto que `TabNav`): **"Menú semanal"**
(`RulesPanel` + `WeekView` de solo lectura) y **"Lista de la compra"** (`ShoppingListView`). La lista
cubre comida **y** cena de los 7 días con `PEOPLE_BY_DAY` (`server/prompts/shoppingList.ts`): 1
persona de lunes a jueves, 2 el viernes, 4 sábado y domingo (a petición; se aplica a las dos comidas).
- Una llamada a Gemini Flash (`server/pipeline/shopping-list.ts`) suma los ingredientes (que no
  llevan cantidades) y devuelve `ShoppingList` (`items` con `name`, `quantity`, `category`).
- **Se genera la primera vez que se abre la pestaña** (`POST /api/history/[id]/shopping-list`, con
  `GenerationProgress`) y se guarda (`HistoryStore.setShoppingList`, columna `saved_weeks.shopping_list
  jsonb`, `HistoryEntry.shoppingList`); las siguientes veces llega ya en la entrada. No se genera al
  confirmar para no alargar el guardado ni perderlo si Gemini falla.
- **BD**: `postgres-store.ts` hace `ALTER TABLE ... ADD COLUMN IF NOT EXISTS shopping_list` una vez
  por proceso (el `db:migrate` solo vale para una BD vacía). `schema.sql` ya la incluye.
- **Cantidades en las recetas de la IA**: `PEOPLE_BY_DAY` vive en `server/rules/constants.ts` (pura, la
  importa también el cliente). El Paso 4 (`recipeConsolidation.ts`) recibe "Personas que comen: N" y,
  si elige `'ia'`, escribe cada ingrediente con cantidad para esas personas ("200 g de lentejas",
  "1 cebolla"); las recetas web siguen sin cantidades. `DayCard` las pinta como lista con "Cantidades
  para N personas". La lista de la compra suma las que ya traen cantidad sin reescalarlas.
  Las semanas guardadas antes no las tienen. Los platos escritos a mano tampoco (solo descripción).
- Modo pruebas: `fake-gemini.ts` devuelve una lista falsa (lee el formato del prompt).

### Fuentes de un plato y estilos (`lib/menu-data.ts`)

Ya no hay tipos ni datos de una semana propios del frontend — `FinalDish`/`FinalDayPlan`/`WeekPlan`
vienen de `@/server/types` (`import type`, ver "Estructura" arriba). `lib/menu-data.ts` se quedó
solo con lo puramente de presentación:

- **`sourceStyles`**: color de badge por `sourceName` — el mismo vocabulario que usa
  `FinalDish.sourceName` de verdad: `Generado por IA` (verde), `Cookidoo` (naranja), `El Comidista`
  (azul), `Cookpad` (rosa), `Directo al Paladar` (ámbar), `Petitchef` (violeta), `Manual` (gris,
  para el plato escrito a mano en el Drawer — eso sigue siendo puramente del cliente). Ya no existe
  un source `Colegio`: el menú escolar nunca se muestra como un plato, ver más abajo.
- **`hasExternalLink(source)`**: lista de exclusión (`Generado por IA`, `Manual` no llevan el
  icono de enlace externo, el resto sí). En `Meal` (`day-card.tsx`) esto solo decide el
  icono dentro del badge — el badge en sí solo se envuelve en un `<a href>` de verdad cuando
  `data.sourceKind === 'web' && data.sourceUrl`, así que aunque se olvide añadir una fuente nueva
  aquí, nunca se generaría un enlace falso, solo faltaría el icono decorativo.

### Reglas dietéticas y la comida de lunes a viernes

**Las reglas son POR FAMILIA** (ver "Reglas del menú por familia" más abajo). `ruleGroupsFor(rules)`
(`lib/menu-data.ts`) solo pinta texto: genera los grupos desde el mismo objeto `FamilyRules` que usan el
motor de reglas y los prompts, así que lo que se ve es lo que se aplica; las reglas de verdad las aplica
el motor del backend (`server/rules/`). `RulesPanel` pide `GET /api/rules` (reglas de la familia ACTIVA) y
enlaza a Perfil para editarlas. **`RulesPanel` está abierto por
defecto, a petición ("poder verlas y tenerlas en cuenta"), y se puede ocultar** con
"Ocultar"/"Mostrar". La preferencia se guarda en `localStorage` (`mesamia:rules-panel-open`) y es
la misma para las dos páginas. Se muestra agrupado (Equilibrio semanal / Ingredientes / Lunes a
viernes) en dos sitios: en `/planificador`, encima del botón Generar y antes de generar nada, y en
`/semana/[slug]` con una `note` que avisa de que son las reglas actuales (una semana guardada puede
ser de antes de alguna). No está dentro de `WeekView`: cada página lo pone por su cuenta.

Debajo de las reglas, el mismo panel lista las **"Fuentes de recetas"** (a petición): los 5 sitios
en los que se busca con Tavily, con su enlace y el mismo color de badge que en los platos. Salen de
`server/clients/recipe-sources.ts` (`RECIPE_SOURCES`), un **módulo puro** (sin `@tavily/core`,
env ni zod) que importan tanto `server/clients/tavily.ts`, para filtrar resultados, como
`lib/menu-data.ts` (`recipeSources`), para pintarlos. Así lo que se ve es siempre lo que se
consulta. Si se añade o quita un sitio, se hace solo ahí; `homeUrl`/`note` son solo de
presentación.

**La "Comida" de lunes a viernes es para los adultos de la casa** (decisión explícita del usuario, tras
dos versiones contradictorias): *"no me interesa saber lo que comen mis hijos en el cole, solo quiero que
genere comidas para nosotros; su menú solo sirve para no repetir la comida en la cena"*. En una versión
intermedia (descartada) ese hueco llegó a mostrar el menú escolar real (con badge "Colegio"), porque el
pipeline solo planificaba 9 huecos. **Ahora es un plato real generado por IA para los adultos, el menú
escolar nunca ocupa un hueco ni se muestra en ningún sitio**: solo entra como contexto en el Paso 2 para que
la cena de ese día no repita categoría de proteína ni ingredientes con lo que los niños ya comieron en el
cole. Ver "El pipeline, en una frase por paso" más abajo.

**Cómo se usa el menú escolar (también a petición explícita)**, para cualquier número de hijos e hijas:
- **La comida de los adultos de lunes a viernes se PARECE a lo que comen los niños** en el cole ese día
  (mismo tipo de plato o proteína principal, en versión adulta). Si hay varios menús distintos, la referencia
  es el del **primero de la lista** de hijos e hijas de la familia.
- **La cena se INSPIRA en la propuesta de cena** ("proposta de sopar" en catalán) que traiga el menú escolar de
  ese día, venga del menú que venga. Es solo una sugerencia, no una obligación.
- La regla de que **la cena no repite lo del cole** (de ninguno de ellos) se mantiene y va por encima de la
  propuesta. El menú escolar sigue sin ocupar un hueco ni mostrarse.
Ver "Menú escolar: comida parecida y propuesta de cena" más abajo.

## Backend (`server/` + `app/api/**`)

Pipeline de IA real para generar/sustituir menús, con endpoints de Next.js (App Router Route
Handlers) encima. **Contratos completos de cada endpoint, con ejemplos de `curl`, están en
`server/README.md`** — aquí solo lo que hace falta para no tener que releer todo el código.

**El frontend ya llama a estos endpoints de verdad** (ver "Rutas" arriba): `lib/api.ts` es el
cliente HTTP del lado del cliente para los 6; `app/semana/[slug]/page.tsx` es la única excepción —
como corre en el servidor, lee `server/history/store.ts` directamente en vez de hacer un `fetch` a
su propia API.

### Autenticación (login con Google)

Pedido: solo pantalla de login con Google + que no se pueda entrar a ninguna página sin sesión. Los
datos **no** son por usuario: el login decide quién entra y las semanas son de la familia (ver "Familias").

- **Sin librería de auth** (ni Auth.js): flujo "authorization code" + PKCE escrito a mano en
  `server/auth/google.ts`; `jose` firma la sesión y valida el `id_token` de Google (JWKS remoto:
  firma, emisor, audiencia, caducidad, `email_verified`).
- **Rutas**: `GET /api/auth/google` (guarda `state`, verifier PKCE y `next` en cookies de 10 min y
  redirige a Google), `GET /api/auth/google/callback` (comprueba `state`, intercambia el code, aplica
  la lista de correos y crea la sesión) y `POST /api/auth/logout` (303 a `/login`). Errores →
  `/login?error=cancelled|state|google|forbidden|config`; `/login` los traduce a texto.
- **Sesión**: JWT HS256 en la cookie httpOnly `mesamia_session` (SameSite=lax, `secure` en
  producción, 30 días), firmado con `AUTH_SECRET`. Sin tabla de sesiones.
- **`proxy.ts`** (Next 16: `middleware` se llama `proxy`; **un solo fichero, en la raíz**) verifica la
  firma de la cookie en cada petición. Sin sesión: las páginas redirigen a
  `/login?next=<ruta>`; `/api/**` responde `401 {error:{code:'unauthorized'}}`. Se exceptúan `/login`
  y `/api/auth/*`. El matcher excluye `_next/static`, `_next/image` y cualquier ruta con extensión
  (los ficheros de `public/`). Con sesión, `/login` redirige a `/planificador`. **El modo pruebas
  (`?pruebas=1`) NO se salta el login.**
- **Frontend**: `parseOrThrow` (`lib/api.ts`) manda a `/login` ante un 401 (sesión caducada).
- **Menú de perfil** (`components/menu/profile-menu.tsx`, base-ui `Menu`): píldora "Perfil" **arriba a
  la derecha** de `AppHeader` (el logo queda a la izquierda), de `/semana/[slug]` y de `/perfil` (ahí con "Volver" a la izquierda). Dos
  opciones: "Configurar perfil" (`Menu.LinkItem` con `render={<Link href="/perfil" />}` y
  `closeOnClick`, porque en LinkItem por defecto es `false`) y "Cerrar sesión" (crea un `<form
  method=post>` al vuelo hacia `/api/auth/logout`; no puede ser un `<form>` envolvente porque el popup
  va en un portal). No pide datos al servidor. Sustituyó al enlace "Cerrar sesión" suelto de la cabecera.
- **`/perfil`** (`app/perfil/page.tsx`, Server Component): lee la sesión de la cookie
  (`verifySessionToken`) y muestra foto de Google (o inicial), nombre y correo en `Input readOnly`,
  con la nota de que no se pueden modificar. **No hay tabla de usuarios ni cambios de BD**: al ser
  de solo lectura, nombre/correo/foto salen del JWT de sesión (los de cuando se inició sesión; si
  cambian en Google, se ven al volver a entrar). Si algún día hay datos por usuario o perfil editable,
  ahí sí hará falta una tabla `users`.
  **Layout de `/perfil`** (pedido: *"en desktop que se vea todo en la misma pantalla; en responsive las
  familias bajan"*, y luego *"la parte verde de las familias que ocupe todo el espacio restante"*): a partir
  de `lg` (1024px) es una rejilla de dos columnas: tus datos a la izquierda (`<aside>`, 300px, `sticky`) y las
  familias a la derecha; por debajo, una columna con las familias debajo. En `FamiliesManager` **la familia
  activa (la verde) va siempre la primera y es el panel principal**: ocupa todo el ancho y el alto restante
  (`flex-1` en una cadena de columnas flex desde `PageShell`), con sus reglas **desplegadas de entrada**
  (`defaultOpen`, se cargan al montar) **DEBAJO de los datos de la familia, a todo el ancho de la tarjeta**
  (pedido explícito: *"las reglas del menú quiero que estén abajo, la habías puesto a la derecha"*; no
  volver a ponerlas en una columna lateral). Orden: nombre y personas (**a todo el ancho**, igual que
  las reglas: *"que ocupe el 100% del hueco"*; no limitarles el ancho), reglas y, al final, "Guardar cambios"/"Borrar familia". A partir de `xl` (1280px) el editor se
  reparte en dos columnas (límites y notas / ingredientes). Las demás familias son tarjetas compactas debajo
  (de dos en dos a partir de `xl`; una con las reglas desplegadas ocupa las dos columnas) y al final el
  formulario de nueva familia.
  Sin familia activa (varias y ninguna elegida) todas son compactas. Los números usan
  `grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]` (no `sm:grid-cols-3`: los breakpoints miran la ventana,
  no el contenedor, y desbordaban). Comprobado en Chrome (CDP) a 1440×900, 1920×1080, 1100×800, 820×1100 y
  390×844: sin desbordamiento horizontal; el panel verde mide ~1050-1120px (datos + reglas apilados), así que
  hay que bajar un poco en pantallas de 900-1080px de alto. Gotcha de los tests: los títulos de sección van en
  mayúsculas por CSS, así que `innerText` los devuelve en mayúsculas.
- **`next`** pasa por `safeNextPath`: solo rutas internas que empiecen por `/`, nunca `//` ni
  `/api/` (evita open redirect).
- **Variables** (`server/env.ts`, plantilla en `.env.local.example`): `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET` (≥32 caracteres) y `ADMIN_EMAIL` (opcional, por defecto
  `borja.rfp@gmail.com`; ver "Administración y lista de acceso"). **`AUTH_ALLOWED_EMAILS` ya no existe.**
  La URI de redirección que hay que
  registrar en Google Cloud es `<origen>/api/auth/google/callback`, y se calcula del origen de la
  petición (hay que registrar la de localhost y la de producción).
- **Gotcha**: si falta `GOOGLE_CLIENT_ID`, `/api/auth/google` redirige a `/login?error=config` y se
  traga la causa; el síntoma es "El inicio de sesión no está configurado en el servidor". Next solo
  lee `.env.local` al arrancar: reiniciar `pnpm dev` tras cambiarlo.
- **Probado** con curl y un token firmado (páginas, API, cookie falsa, `/login` con sesión, logout,
  `state` incorrecto). **El login completo contra Google real no se probó en esa sesión.**

### Administración y lista de acceso (`/admin`, `server/access/`, `server/auth/access.ts`)

Pedido: *"una pantalla de administración que solo pueda acceder borja.rfp@gmail.com, en la que dar acceso a los
emails que quiera. Solo los emails que salen ahí podrán entrar; si hace login con Google uno que no esté, no podrá
entrar."* Sustituye a la variable `AUTH_ALLOWED_EMAILS` (que con la lista vacía dejaba entrar a cualquiera).
- **Quién entra**: SOLO los correos de la tabla `allowed_emails` **más el administrador** (`ADMIN_EMAIL`, por defecto
  `borja.rfp@gmail.com`, siempre puede, aunque no esté en la lista y aunque la BD esté caída: se comprueba antes de
  tocarla, para que nadie se quede fuera de su propia app). Los correos van siempre en minúsculas.
- **Dónde se comprueba**: (1) en el callback del login (`/api/auth/google/callback`): sin acceso →
  `/login?error=forbidden` y se borran las cookies de sesión/familia que hubiera; si no se puede leer la lista, se
  **deniega** (`error=access_check`); (2) **en cada petición**: `requireSession` (API) y `requireSessionForPage`
  (páginas) vuelven a comprobar que el correo sigue en la lista, así que **quitar a alguien le cierra la sesión que
  tuviera abierta**. API → `403 access_revoked` (el cliente, en `parseOrThrow`, navega a `/api/auth/revoked`);
  páginas → `redirect('/api/auth/revoked')`. Esa ruta `GET` solo borra las cookies de sesión y familia y manda a
  `/login?error=revoked` (una página de servidor no puede borrar cookies). El proxy ya no redirige `/login` a
  `/planificador` cuando trae `?error=`, para poder enseñar el aviso con una cookie vieja.
- **Caché**: `isEmailAllowed` guarda la lista 30 s en memoria (cada consulta a Supabase cuesta ~30 ms y se haría en
  cada petición). Dar acceso nunca espera (un "no" se vuelve a comprobar antes de denegar, cada 2 s como mucho) y
  `invalidateAccessCache()` se llama al editar; quitar a alguien tarda hasta 30 s en otras instancias (en
  desarrollo, páginas y rutas de API tienen cada una su copia de la caché).
- **`/admin`** (`app/admin/page.tsx` + `AdminAccess`): para cualquiera que no sea el administrador es un **404** (no se
  revela que existe); sin sesión, al login. Pantalla "Acceso a la app": formulario para dar acceso a un correo
  (validación sin la nativa del navegador, `noValidate`, para ver el mensaje en español) y lista de quienes pueden
  entrar, con el administrador arriba (sin botón de quitar) y "Quitar acceso" con confirmación en cada fila. El
  enlace **"Administración"** del menú Perfil solo sale al administrador (`GET /api/families` devuelve `isAdmin`).
- **API** (`requireAdmin`; cualquier otra sesión recibe `403 forbidden`): `GET /api/admin/access` → `{ admin,
  emails }`; `POST` `{ email }` → 201 (200 si ya estaba; no deja añadir al administrador; máx. 500);
  `DELETE ?email=` → 204 (404 si no estaba; no deja quitar al administrador).
- **Datos**: tabla `allowed_emails(email PK, added_by, created_at)` (`schema.sql`, `tables.ts`, JSON local con
  `allowed_emails` + `access_seeded`), creada por `ensureSchema()`. **Sembrado único**: la primera vez que se crea
  se rellena con los correos que ya estaban en alguna familia (`added_by = 'migración'`, para que quien ya usaba la
  app no se quede fuera de golpe), **sin el administrador**; después no se vuelve a sembrar, o se reañadirían los
  que el administrador quite (en el JSON local lo marca `access_seeded`). En la BD real se sembró con
  `maria.ripoll.marco@gmail.com`.
- **Probado** (14-oct-2026): con el callback real y un simulacro SOLO del intercambio con Google (en una copia
  temporal): correo en la lista entra, correo sin acceso → `forbidden` sin sesión (y borra una sesión previa),
  administrador entra, `state` malo y cancelado siguen funcionando, dar y quitar acceso se nota al instante;
  sembrado y no resembrado; 403/404 para quien no es administrador; sesión abierta cerrada al quitar el acceso
  (API, página y recarga en Chrome, con las cookies borradas); la pantalla en Chrome (añadir, inválido, quitar con
  confirmación, móvil sin desbordes, menú solo para el administrador); y el mismo flujo contra **Postgres real** con
  un administrador de prueba (`ADMIN_EMAIL` por entorno, para no suplantar al real), con limpieza posterior. **No
  probado**: el login con una cuenta de Google real (el simulacro sustituye solo el intercambio del código).

### Familias (`server/families/`, `app/api/families/**`)

Pedido: una persona puede tener una o más familias y **las semanas guardadas van dentro de la familia**.
Al entrar se elige familia (o, con una sola, se usa esa). Todo lo de semanas es de la familia activa.

- **Modelo**: `families` (id, name, **`children`**: los nombres de sus hijos e hijas, jsonb; ver "Rutas" → planificador) + `family_members` (family_id, email; PK ambos) y
  `saved_weeks.family_id` (FK, `ON DELETE CASCADE`). **No hay tabla de usuarios**: la identidad es el
  correo de la sesión (en minúsculas). `recipes` sigue siendo un catálogo global compartido y
  direccionado por contenido; al borrar una familia se limpian las recetas huérfanas igual que al borrar
  una semana. Está en `schema.sql`, `tables.ts` (`families`, `family_members`) y `docs/arquitectura.md`.
- **Hijos e hijas**: columna `families.children` (jsonb, `[]` por defecto), añadida por `ensureSchema()` con
  `ADD COLUMN IF NOT EXISTS`. Las familias que ya existían empiezan sin hijos; **a la familia real del autor se le
  cargaron "Aina" e "Iria" con SQL** para que no perdiera lo que ya tenía (una familia nueva empieza sin ninguno).
- **Migración automática**: como con `shopping_list`, `pnpm db:migrate` solo vale para BD vacía; en
  Postgres `ensureSchema()` (`server/history/postgres-store.ts`, una vez por proceso, con
  `pg_advisory_xact_lock`, todo `IF NOT EXISTS`) crea las tablas y la columna. **La primera petición con
  una BD existente aplica el DDL** (aditivo, no borra nada). **Semanas antiguas** (`family_id` NULL): las
  adopta la primera familia que se crea en toda la BD (`ensureForUser`, dentro de un lock global). Si una
  BD tuviera semanas con `family_id` NULL y ya familias, quedarían invisibles.
- **`FamilyStore`** (`server/families/store.ts`, JSON local + `postgres-store.ts`): `listForUser`,
  `ensureForUser` (crea "Mi familia" si no tiene ninguna: siempre hay ≥1), `create`, `update` (nombre +
  lista completa de miembros), `remove`. **Las familias son siempre las reales, también en modo
  pruebas**; solo las semanas se separan (`mesamia-db.pruebas.json`, con el `family_id` real).
- **Familia activa** (`server/auth/family.ts`): cookie `mesamia_family` (httpOnly, id de familia) o, si
  solo hay una, esa. **La cookie no es de confianza**: `resolveFamilies` la contrasta con la BD en cada
  petición. `requireFamily(request)` (rutas API: 401 `unauthorized` / 409 `family_required`) y
  `requireFamilyForPage()` (Server Components: redirige a `/familias/seleccionar`). Todos los métodos de
  `HistoryStore` reciben `familyId` (una semana de otra familia es un 404, no un 403), y
  `getTasteContext(familyId, weekStart)` solo ve las semanas de esa familia: **los gustos no se mezclan**.
  `parseOrThrow` (`lib/api.ts`) manda al selector ante un 409 `family_required`. El logout borra también
  esa cookie: al volver a entrar con varias familias hay que elegir otra vez.
- **Puertas** (y por qué NO hay un layout que lo compruebe): la comprobación de verdad, contra la BD,
  está en cada endpoint de `/api/**` (`requireFamily`) y en `/semana/[slug]` (`requireFamilyForPage`).
  **El "elegir familia" se decide una sola vez, al terminar el login** (`/api/auth/google/callback`:
  con varias familias y ninguna elegida redirige a `/familias/seleccionar`). Si luego la cookie deja de
  valer, el primer endpoint da 409 `family_required` y `parseOrThrow` manda al selector.
  **No volver a poner un `layout.tsx` con `cookies()` + consulta a BD en `/planificador` o `/guardados`**:
  los hacía dinámicos, y cada cambio de pantalla esperaba a la BD (~80 ms+) sin `loading`, con lo que
  dejó de ser instantánea (antes eran páginas estáticas, precargadas por `next/link`).
- **Rendimiento**: cada ida y vuelta a Supabase cuesta ~30 ms (~230 ms la primera de cada instancia), y
  `requireFamily` se ejecuta en cada petición a la API, así que `listFor` (Postgres) trae familias +
  miembros en UNA consulta (`json_agg`). Antes de añadir consultas a esa ruta, contarlas.
- **UI**: `/familias/seleccionar` (`FamilyPicker`; con una sola familia redirige directo a
  `/planificador`, salvo `?cambiar=1`), y en `/perfil` la sección "Familias" (`FamiliesManager`): por
  familia editar nombre y correos con acceso (se guarda con "Guardar cambios"), "Usar esta familia",
  "Borrar familia" (confirmación; deshabilitado si es la única) y "Nueva familia". `ProfileMenu` muestra la
  familia activa y "Cambiar de familia" (solo con ≥2). Selección con navegación completa
  (`location.assign`), no soft, para no arrastrar datos de otra familia.
- **Reglas**: solo se edita nombre y miembros; no puedes quitarte a ti mismo (evita quedarte sin acceso);
  **borrar una familia la borra para todos sus miembros** y sus semanas; siempre hay que conservar ≥1
  propia (si a otra persona le dejas sin ninguna, se le crea "Mi familia" vacía al entrar).
  Añadir a alguien a una familia **no le da acceso a la app**: tiene que estar en la lista de acceso del
  administrador (ver "Administración y lista de acceso").
- **Probado** (store JSON local, BD temporal, API con curl y tokens firmados): auto-creación, adopción de
  semanas antiguas, aislamiento entre familias y personas, 404 a semanas/familias ajenas, 409 con varias
  sin elegir, cookie falsa, validaciones (correo, nombre, quitarse a uno mismo), borrado con limpieza de
  semanas y recetas, redirecciones de páginas y logout. **No probado**: la implementación Postgres (no hay
  Postgres local) ni la UI en un navegador (desplegable, tarjetas de familia).

### Variables de entorno — nunca hardcodear claves

`GEMINI_API_KEY` y `TAVILY_API_KEY` se leen solo en `server/env.ts` (`requireEnv()`), que lanza un
`ConfigError` con mensaje explícito si faltan — comprobado de verdad pegándole a los endpoints sin
esas variables puestas: responden `500 config_error` limpio, no un stack trace. Plantilla en
`.env.local.example` (copiar a `.env.local`, que ya está en `.gitignore` vía el patrón
`.env*.local` que ya traía el proyecto). Modelos configurables por env (`GEMINI_MODEL_FLASH`,
`GEMINI_MODEL_PRO`), con default si no se fijan — nunca una versión de modelo hardcodeada a pelo
sin forma de cambiarla.

**`.env.local` ya tiene claves reales puestas** (el usuario las dio en el chat; se guardaron solo
ahí, nunca en el código ni en un mensaje/commit). Es una clave de Gemini de nivel gratuito — ver
"Credenciales reales configuradas" más abajo para las limitaciones de modelo que eso implica.

### El pipeline, en una frase por paso

1. **Extracción** (`server/pipeline/step1-extract-school-menu.ts`, Gemini Flash) — una llamada
   **por hijo o hija** (no una mezclando todos los documentos): el cliente ya dice de forma fiable a
   quién pertenece cada archivo (el nombre del campo del formulario), así que Gemini no tiene que
   adivinar esa atribución, solo extraer.
2. **Planificación** (`step2-plan-week.ts`, Gemini Pro) — pide los 14 "huecos" (comida y cena de
   los 7 días, **todos**, incluida la comida de lunes a viernes: ese hueco es para los adultos de
   la casa, ver "Reglas dietéticas y la comida de lunes a viernes" más arriba) y valida el
   resultado con `server/rules/engine.ts`, que es código determinista, no el LLM marcando su
   propia tarea. Si incumple algo, reintenta pasándole el detalle exacto de qué falló (hasta 3
   veces) — es lo que convierte esto en un pipeline con verificación, no una llamada a ciegas. El
   menú escolar de los niños se le da como contexto para tres cosas: que la comida de los adultos
   se parezca a la del primer hijo o hija, que la cena se inspire en la propuesta de cena del menú, y que la
   cena no repita lo del cole (ver "Menú escolar: comida parecida y propuesta de cena" más abajo).
3. **Candidatas** (`step3-fetch-recipes.ts`, Tavily) — una búsqueda por plato, todas en
   `Promise.all` (concurrentes, como pide el enunciado). Restringida a `cookidoo.es`,
   `elpais.com/gastronomia/el-comidista`, `directoalpaladar.com`, `cookpad.com`, `petitchef.es`
   (`server/clients/recipe-sources.ts`, `RECIPE_SOURCES`). `searchRecipeCandidates` devuelve **hasta 3
   candidatas**, de sitios distintos siempre que puede. Solo acepta páginas de UNA receta
   (`recipePath` por sitio: sin `cookpad.com/es/buscar/...` ni páginas de categoría) con al menos
   `MIN_CANDIDATE_CHARS` (800) de contenido. **Además, una búsqueda aparte solo en Cookidoo**
   (ver "Cookidoo" abajo), que añade una 4ª candidata. Aquí no se elige ninguna.
4. **Elección** (`step4-consolidate.ts` → `selectRecipes`, Gemini Flash; es una llamada por plato,
   como antes) — Gemini compara las candidatas con **su propia receta** del plato y se queda con la
   mejor (`RecipeSelectionSchema`: `choice` `'ia' | '1'…'4'` + `reason` + la receta
   estandarizada). Una candidata solo vale si es de verdad el plato planificado y cumple las
   restricciones. Si elige `'ia'`, escribe una receta completa con todos sus ingredientes, tiempo
   y dificultad. Sin candidatas elige `'ia'`; nunca se inventa una fuente web (un `choice` que no
   corresponde a ninguna candidata se trata como `'ia'`).
   **Por qué existe**: antes el Paso 3 cogía el PRIMER resultado de Tavily y el Paso 4 solo lo
   limpiaba. Tavily casi siempre devuelve algo, así que casi el 100% de los platos acababan siendo
   web, aunque la página fuera otro plato o un listado de búsqueda (detectado por el usuario). En
   la primera prueba real con la elección, el reparto fue 3 IA / 7 Cookpad / 3 Directo al Paladar /
   1 Cookidoo, y los motivos tenían sentido: "la candidata tarda 60 min un martes", "las tres
   candidatas son variantes (al horno, guisada, con queso), no la tortilla clásica".
5. **Ensamblado** (`assemble.ts`) — construye el JSON final de 7 días, todo a partir del Paso 2
   (enriquecido por el Paso 4 si hubo receta). El menú escolar no interviene aquí en absoluto: solo
   fue contexto para el Paso 2, nunca se convierte en un `FinalDish`.

`server/pipeline/orchestrator.ts` expone `generateFromSchoolMenu()` (pasos 2-4, usado por
`POST /api/menus/generate`) y `planFullWeek()` (1-4 de una
vez, usado por `POST /api/menus/plan` y por el botón "Generar" real de `/planificador`);
`server/pipeline/substitute.ts` es la versión de un solo hueco con N alternativas — es exactamente
lo que dispara el botón "Cambiar" real del Drawer de `WeekView`, ver "Rutas" arriba.

### Por qué el menú escolar nunca ocupa un hueco

A petición explícita del usuario, el menú del cole/guardería de los hijos e hijas **no es información que
la app tenga que mostrar** — a nadie le interesa ver ahí lo que comen los niños. Su único propósito
es servir de contexto en el Paso 2 (y en la sustitución) para que la cena de cada día de cole no
repita categoría de proteína ni ingredientes con lo que ellas ya comieron. Por eso `PLANNED_SLOTS`
cubre los 14 huecos reales (comida+cena de los 7 días) y `assembleWeek`/`dishFromPlannedSlot`
(`server/pipeline/assemble.ts`) no tienen ninguna rama que construya un `FinalDish` a partir del
menú escolar — `DishSourceKindSchema` ni siquiera admite un valor `'escolar'` (solo `'ia' | 'web'`),
y `FinalDish` no lleva ya un campo `child`. Una versión anterior de este documento describía lo
contrario (el pipeline solo planificaba 9 huecos y colocaba el menú escolar real en la comida
L-V) — quedó descartado por completo, ver "Reglas dietéticas y la comida de lunes a viernes" arriba.

### Aviso si el menú del cole no es de la semana planificada (`lib/school-dates.ts`)

A petición: *"si el menú que estoy adjuntando no coincide con las fechas, cuando termine de
generarlo, me saque un aviso"*. Funciona así:
- **El Paso 1 lee las fechas**: `ChildSchoolMenu.menuStartDate`/`menuEndDate` (YYYY-MM-DD,
  opcionales, solo si el documento las indica; nunca se deducen). Recibe además la semana que se
  planifica (`weekStart`, que `/api/menus/plan` y `/extract` aceptan como campo de texto,
  `parseWeekStartField` en `server/http.ts`). Con ella elige la semana correcta de un **menú
  mensual** y pone el año a fechas que no lo traen ("12 d'octubre"). Las fechas mal formadas se
  descartan en `extractSchoolMenu`.
- **La comparación es código, no la IA**: `checkSchoolMenuDates(schoolMenu, weekStart)` es una
  función pura del frontend. Un menú coincide si su rango se solapa con el lunes-viernes
  planificado (si solo hay inicio, se asumen 5 días). Devuelve `mismatched` (con el rango para
  mostrarlo) y `unknown` (menús sin fechas).
- **En pantalla**: `SchoolDatesNotice` en `/planificador`, entre el botón Generar y la semana.
  - Si alguna fecha no coincide: `Alert` ámbar con "Los menús escolares que has subido no coinciden
    con la semana que estás planificando (…)" y el rango de cada menú.
  - Si un documento no trae fechas: una línea gris, "No hemos podido comprobar las fechas…".

  Se calcula en cada render con la semana elegida, así que **cambiar de semana con las flechas
  después de generar actualiza el aviso** sin regenerar. El menú se genera igualmente, porque el
  aviso no bloquea.
- **Probado** con 3 PDF sintéticos en catalán y Gemini real: "Setmana del 12 al 16 d'octubre" sin
  año planificando el 5-11 dio `2026-10-12 → 2026-10-16`; uno sin fechas no dio ninguna; y uno
  mensual de 2 semanas planificando el 12-18 extrajo la segunda semana. En Chrome, el aviso aparece
  tras generar y desaparece al pasar a la semana que coincide. No se ha probado con los PDF reales.

### Menú escolar: comida parecida y propuesta de cena (`server/prompts/schoolContext.ts`)

- **El menú escolar es opcional** (sin hijos, o sin ganas de usarlo): `POST /api/menus/plan` acepta CERO archivos
  (`parseSchoolMenuUploads(formData, { allowEmpty: true })`; `/api/menus/extract`, que solo extrae, sigue exigiéndolos)
  y el Paso 1 no llama a Gemini (`children: []`). Los prompts se adaptan con `hasSchoolMenu = schoolMenu.children.length
  > 0` (por defecto `true`): **con menú escolar son idénticos a antes** (comprobado byte a byte con una foto previa de
  los prompts de planificación y sustitución); **sin él** se omiten `SCHOOL_CONTEXT_LINES` (comida parecida, propuesta de
  cena y no repetir), la línea de la comida de L-V dice solo "es para los adultos de la casa", y el prompt de usuario
  pasa a "Esta semana no hay menú escolar que tener en cuenta: planifica los 14 huecos solo con las reglas indicadas"
  (`buildWeekPlanningSystemInstruction(rules, hasSchoolMenu)`, `buildSubstitutionSystemInstruction(count, rules,
  hasSchoolMenu)`). La sustitución también omite esas líneas si no llega `schoolMenu` o viene sin hijos (antes, sin
  `schoolMenu`, las líneas se enviaban igualmente). El motor de reglas no necesita cambios: sin menú no hay
  violaciones "repite lo del cole", y los límites y restricciones de la familia se siguen aplicando. En el panel de
  reglas, las 3 líneas del cole empiezan por "Si subes menús escolares:".

- **Extracción (Paso 1)**: `SchoolMealEntry` tiene un campo opcional `dinnerSuggestion`, la propuesta de
  cena del menú ("proposta de sopar", "propuesta de cena", "per sopar"…) copiada tal cual, sin traducir (el prompt
  de extracción lista esas variantes para que Gemini la reconozca en cualquier idioma). Si el menú no la trae se
  omite y nunca se inventa. Cada menú se extrae por separado, con el nombre del hijo/a que el cliente indica.
- **Contexto para el LLM**: `formatSchoolDay`/`formatSchoolWeek` pasan el menú escolar a texto, un día por
  bloque, con lo que come cada hijo/a (proteína e ingredientes) y su "Propuesta de cena del cole" si la hay.
  `SCHOOL_CONTEXT_LINES` son las instrucciones y **valen para cualquier número de hijos e hijas** (ya no existe
  `REFERENCE_CHILD`): comida de adultos parecida a la del primero de la lista, cena inspirada en la propuesta de
  cena que traiga cualquier menú, y regla de no repetir obligatoria sobre todos. Lo comparten la planificación y
  la sustitución. El orden de la lista es el de los hijos e hijas de la familia (el planificador sube los menús
  en ese orden).
- **Es orientación para el LLM, no una regla del motor**: el "parecido" no se valida con código. Lo que sí sigue
  siendo determinista es el no repetir en la cena (contra TODOS los menús escolares del día) y los límites
  semanales. Ojo: como la comida de los adultos copia la proteína del cole, si el primer hijo come carne roja ese
  día, esa comida se lleva el único cupo semanal de carne roja (si la familia lo ha limitado).
- **De paso se arregló** que el prompt de "Buscar alternativas" decía "(se te da como contexto)" refiriéndose a
  la comida escolar, pero nunca la incluía. Ahora recibe `formatSchoolDay` de ese día.
- **Probado sin ningún menú** (14-oct-2026, Gemini y Tavily reales): semana completa en ~69 s con las reglas de la familia
  (máx. huevo/ave/pescado 2, carne roja 1, ≥4 legumbres, ≤40 min, sin tofu ni champiñones, solo merluza y salmón):
  0 violaciones y todas las reglas cumplidas; en Chrome, "Generar" habilitado, 14 platos y "Cambiar" con alternativas.
- **Probado** (14-oct-2026, Gemini y Tavily reales, Postgres real): con dos hijos llamados "Lucía" y "Mateo" (PDF
  sintéticos), la extracción leyó los dos nombres tal cual, las 5 propuestas de cena del primero y ninguna del
  segundo; la comida de los adultos de lunes a viernes siguió el tipo de plato del primero los 5 días, 0
  violaciones. Antes de generalizar, el mismo recorrido con los nombres fijos daba el mismo resultado. **No se ha
  probado con menús escolares reales.**

### Nevera y sobrantes (`server/prompts/fridge.ts`, `server/pipeline/leftovers.ts`)

Pedido: poder decir qué hay en casa al planificar. **Todo opcional y solo de esa generación** (estado de `/planificador`, no se guarda en la familia ni en la semana). `components/menu/fridge-ingredients.tsx` tiene dos listas de chips: **ingredientes de la nevera o la despensa** (máx. 30) y **sobrantes** (platos ya cocinados, máx. 10); ambos ≤40 caracteres, sin caracteres de control y sin duplicados. Viajan en el campo multipart `fridge` (JSON `{ ingredients, leftovers }`) de `POST /api/menus/plan` y se validan con `FridgeContextSchema` porque acaban en el prompt de Gemini.
- **Ingredientes**: línea en el prompt de usuario del Paso 2 ("ya tiene en casa (nevera o despensa)"; "aprovéchalos, perecederos antes, sin forzar; las reglas mandan"). Es orientación, nada comprueba que se usen. `/generate` y "Cambiar" no la reciben.
- **Sobrantes**: se piden como plato entero, con el texto EXACTO como `title`, en los primeros días. **Sí se verifican**: `checkLeftovers` añade una violación `sobrante_no_usado` (con reintento, como el resto de reglas). Los huecos cuyo título coincide (`leftoverSlotKeys`, sin tildes ni mayúsculas) **no pasan por Tavily ni por el Paso 4**: `assembleWeek` los monta con `leftoverDish` (`sourceName: 'Sobrante'`, sin ingredientes ni receta). Cuentan para los límites semanales de proteína. La lista de la compra los ignora por la descripción "Sobrante ya cocinado".
- Modo pruebas: `fake-gemini.ts` coloca los sobrantes en los primeros huecos (lee el formato de la línea `(sobrantes): "…"`).
- **Probado** en modo pruebas (0 violaciones, sobrantes sin receta, validación 400). **No probado con Gemini real**, ni la UI en navegador.

### Borrador automático de la semana (`lib/draft.ts`)

Pedido: *"se me salió el navegador y lo perdí todo"*. Elegido: **en el navegador (localStorage), automático con aviso**. Se guarda un borrador por familia y semana (`mesamia:draft:<familyId>:<weekStart>`): la propuesta original de la IA (`week`, la que compara `diffChanges`), los platos actuales con los cambios (`days`), el menú escolar extraído y lo de la nevera. Se escribe **tras generar** y **tras cada cambio de plato** (`WeekView` avisa con `onDaysChange`) y se borra **al confirmar y guardar** (`onSaved`). Al volver a `/planificador` a una semana sin nada generado, `DraftNotice` ofrece "Recuperar borrador" o "Descartar" (`WeekView` recibe `initialDays`); bajo la semana se ve "Borrador guardado automáticamente en este navegador · hora".
- Todo con `try/catch` (ventana privada, cuota): sin localStorage la app funciona igual. Los borradores de más de 30 días se borran solos.
- **No se guardan** los archivos subidos (el menú escolar ya extraído sí) ni una generación en curso (si se cierra a mitad, la petición se pierde). Solo ese navegador y equipo; no es BD.
- **Probado** la lógica de `lib/draft.ts` con un localStorage simulado (guardar, cargar, aislar por familia y semana, podar, corrupto, borrar). **Probado en Chrome real (CDP, modo pruebas, sin LLM)**: generar → borrador creado → cambio manual → cerrar Chrome del todo y reabrir con el mismo perfil → aviso → recuperar (14 platos, cambio intacto) → confirmar y guardar (borrador borrado; la semana guardada trae el plato manual) → generar otra vez → Descartar (borrado, sin aviso al recargar).

### Cookidoo: búsqueda aparte (opción B, elegida por el usuario por coste de Tavily)

Antes casi nunca salía Cookidoo, y no era un fallo. Se investigó con 5 platos típicos:
- En la búsqueda general (los 5 sitios a la vez), Cookidoo no entró ni una vez entre los 8
  primeros resultados.
- Cuando entra, más de la mitad de sus resultados vienen con ~160 caracteres, así que el filtro
  de 800 las descarta.
- Sus páginas públicas traen ingredientes, tiempo y dificultad, pero **no los pasos**: son solo
  para suscriptores. Todas son recetas de Thermomix.

**La familia tiene Thermomix y suscripción**, así que ahora, por cada plato y en paralelo con la
búsqueda general, se hace esto:
1. `searchCookidooRecipeUrl`: una búsqueda `basic` solo en `cookidoo.es`, 1 crédito, solo para
   sacar la URL de la primera receta.
2. `extractPages`: UNA llamada a `extract` (`basic`, `format: 'text'`) con todas esas URLs de la
   semana a la vez (1 crédito por cada 5 páginas; hasta 20 URLs por llamada).

La receta se añade como candidata extra, salvo que la general ya trajera una de Cookidoo. El
prompt del Paso 4 dice que hay Thermomix + suscripción y que no se penalice que falten los pasos.
Si elige Cookidoo, `selectRecipes` **vacía `steps`** (serían inventados), y "Ver receta" muestra
"Ver los pasos en Cookidoo (con tu suscripción)" enlazando a la receta. Ese enlace aparece en
cualquier receta web sin pasos, no solo en Cookidoo.

**Coste**: ~28 → ~45 créditos de Tavily por semana generada (+14 búsquedas `basic` + ~3 de
extract), y ~6 → ~10 por "Buscar alternativas". Las opciones descartadas fueron: A, búsqueda de
Cookidoo en `advanced` (~59 créditos); y C, pasar también la búsqueda general a `basic` (~31
créditos, pero con riesgo de empeorar las recetas de las otras webs, sin probar).

**Resultado real**: con 6 platos clásicos (crema de calabaza, merluza en salsa verde, tortilla,
curry, lentejas, salmón), Cookidoo llegó como candidata en los 6 y ganó en 5. En una semana
completa ganó solo en 1 de 14, porque Gemini planifica platos más elaborados ("Crema de calabacín
con picatostes", "Hummus con crudités") y la búsqueda de Cookidoo encuentra otro plato o ninguno.
Es lo esperado, no un fallo.

### Modo pruebas: sin Gemini ni Tavily (`?pruebas=1`)

Sirve para seguir desarrollando sin gastar tokens ni créditos. Está oculto: se activa con
`?pruebas=1` en la URL, se recuerda en `sessionStorage` para el resto de la pestaña y se desactiva
con `?pruebas=0`. Mientras está activo se ve la pastilla "Modo pruebas · sin IA" abajo a la derecha
(`TestModeBadge`, dentro de `PageShell`).

- **Cómo llega al servidor**: `lib/api.ts` (`apiFetch`) añade la cabecera `x-mesamia-pruebas: 1`.
  Cada ruta de `app/api/**` envuelve su handler en `withTestMode(request, …)`
  (`server/test-mode.ts`, con `AsyncLocalStorage`), y dentro `isTestMode()` es `true` sin pasar un
  flag por todo el pipeline. `/semana/[slug]` es un Server Component y no recibe esa cabecera: lee
  `?pruebas=1` de `searchParams`, que `/guardados` añade a sus enlaces en ese modo.
- **Qué se sustituye, y solo eso**: `generateStructured` (`server/clients/gemini.ts`) y las tres
  funciones de `server/clients/tavily.ts` devuelven datos de `server/testing/fake-gemini.ts` y
  `fake-tavily.ts`. **Todo lo demás corre igual**: motor de reglas con reintentos, restricciones
  sobre la receta elegida, ensamblado, historial de gustos, aviso de fechas y guardado. La salida
  del Gemini falso se valida con el mismo esquema zod.
- **El Gemini falso no es aleatorio**: elige qué devolver según el esquema pedido (extracción,
  planificación, alternativas o elección de receta). Lo que necesita (día, menú escolar, semana
  actual…) lo lee del propio prompt con regex, así que **si se cambia el formato de
  `server/prompts/*`, revisar `fake-gemini.ts`**.
  - El planificador falso arma semanas que cumplen las reglas: probado, 0 violaciones.
  - Las alternativas avanzan en cada "Buscar otras alternativas".
  - La elección de receta reparte entre IA, Cookpad y Cookidoo, para probar también el enlace "Ver
    los pasos en Cookidoo".
  - Las URLs de Tavily falso son las **páginas de búsqueda** del plato en Cookpad/Cookidoo, que
    existen; no son recetas inventadas.
- **Historial aparte**: en modo pruebas, `getHistoryStore()` usa **siempre**
  `.data/mesamia-db.pruebas.json`, aunque haya Postgres configurado. Las semanas de prueba nunca
  llegan a Supabase ni al histórico real, ni la IA aprende gustos de ellas. Por eso ya no existe el
  singleton `historyStore`: siempre se pide `getHistoryStore()`, porque el modo se decide por
  petición.
- **Probado**: la semana se genera en ~1,5-2,5 s (frente a ~1,9 min) con 0 violaciones. Se
  comprobó que guardar en modo pruebas deja la BD real idéntica byte a byte (md5), que Guardados y
  el historial de gustos no se mezclan entre modos, y el recorrido completo en Chrome (activar,
  generar, confirmar, Guardados, abrir la semana, desactivar).

### Historial de gustos: la IA aprende de las 3 semanas anteriores (`server/history/taste-context.ts`)

A petición: *"cuando el LLM analice la semana que tiene que crear, vea las 3 semanas anteriores
para que aprenda de los gustos y modificaciones"*. **Antes esto no existía de verdad**:
`planWeek` ya tenía un parámetro `history` (`HistorySummary`, que se eliminó), pero el frontend
nunca lo rellenaba, y al guardar una semana no quedaba rastro de lo que se había cambiado.

- **Qué se guarda**: al "Confirmar y guardar", `WeekView` compara la propuesta original (`week.days`,
  la prop, que no se modifica) con el estado final (`diffChanges`, comparando título + URL). Cada
  hueco distinto es un `MealChange { day, meal, proposedTitle, kind }`, con `kind` `'manual'` si
  el plato final es `sourceName: 'Manual'` y `'alternativa'` si no. Va en `POST /api/history`
  (`changes`) y en BD son las columnas `week_meals.proposed_title` + `change_kind` (ambas NULL =
  aceptado tal cual). Las semanas guardadas antes de esto no tienen cambios y cuentan como "todo
  aceptado".
- **Qué ve el LLM**: `getTasteContext(familyId, weekStart)` elige, **solo entre las semanas de la familia
  activa** (nunca se mezcla contexto entre familias, ni hacia Gemini ni hacia Tavily), las 3 semanas guardadas **estrictamente
  anteriores** a la que se planifica (si una semana se guardó varias veces, cuenta la última) y
  las formatea en texto, una línea por plato: "aceptado tal cual" / "CAMBIADO: la IA había
  propuesto X" / "ESCRITO A MANO …". `TASTE_CONTEXT_INSTRUCTIONS` le dice cómo interpretarlo: lo
  escrito a mano es la señal más fuerte, lo aceptado es débil, que busque patrones, que no repita
  platos de la semana anterior y que las reglas mandan siempre. Se calcula en el momento desde el
  `HistoryStore` (no hay un fichero aparte que mantener).
- **Dónde se usa**: el servidor lo añade solo en `/api/menus/plan`, `/generate` y `/substitute`,
  a partir de `weekStart`, que ahora manda el frontend. `GET /api/history/context?weekStart=` devuelve
  exactamente ese texto (para depurar), y el planificador lo usa para decir debajo del botón
  Generar qué semanas tendrá en cuenta la IA.
- **Probado**: la selección de semanas por la API; el guardado de un cambio "escrito a mano" desde
  Chrome; y solo el Paso 2 con Gemini, con y sin historial, sobre semanas de prueba que pedían
  curry, pasta y pizza y rechazaban hummus, cremas y salmón con boniato. Con historial salieron 2
  platos de pasta (uno "boloñesa", como el escrito a mano) y una pizza, y desaparecieron el hummus
  y las cremas, con 0 violaciones en ambos casos. El curry no apareció.
- **De paso se arregló** que `/planificador` no pasaba `key` a `WeekView`: al generar una segunda
  semana en la misma sesión, `WeekView` conservaba los `days` de la primera en su estado interno.
  Ahora lleva `key={week.generatedAt}`.

### Reglas del menú por familia (`server/rules/family-rules.ts`)

Pedido: *"no tiene sentido que todos tengan las mismas reglas"*. Cada familia tiene las suyas y las edita
en **Perfil → Familias → "Reglas del menú de esta familia"** (`FamilyRulesEditor`, dentro de cada tarjeta).
- **Una sola fuente de verdad**: el objeto `FamilyRules` (`family-rules.ts`, módulo puro sin zod para poder
  importarlo desde el cliente). De él salen (1) las comprobaciones deterministas (`engine.ts`,
  `restrictions.ts`, que reciben `rules` como parámetro), (2) las líneas de los prompts
  (`server/prompts/familyRules.ts`: `buildWeeklyLimitLines`, `buildRestrictionLines`, `buildNotesLines`) y
  (3) el texto del panel (`ruleGroupsFor`). **Ya no hay constantes `MAX_*`/`MIN_*`**: `constants.ts` solo
  conserva `PEOPLE_BY_DAY`. Antes de tocar una regla, cambiarla ahí y solo ahí.
- **Qué es editable**: límites semanales (máx. huevo/ave/pescado/carne roja, mín. legumbre); lunes a viernes
  (minutos objetivo y máximo, solo recetas fáciles sí/no); ingredientes, **en exactamente tres bloques**
  (pedido): (1) "Limitar el pescado a unas especies" (`restrictFish` + `allowedFish`, de `FISH_CATALOG`),
  (2) "Limitar la carne a algunos tipos" (`restrictMeat` + `allowedMeat`, de `MEAT_CATALOG`: pollo, pavo, otras
  aves, ternera, cerdo, jamón y fiambres, embutidos, cordero, conejo, otras) y (3) "Otros ingredientes que no
  quieres" (`custom`, chips); y `notes`, texto libre para la IA que va al prompt pero **no se comprueba**.
  Los tipos de pescado/carne se detectan por una lista de términos (palabra completa, plural opcional): un
  tipo que no esté en el catálogo no se detecta (`buey` no está a propósito: chocaría con "buey de mar";
  `lomo` tampoco, por "lomo de merluza").
- **`custom` y los alias**: cada palabra se busca tal cual, salvo `marisco`, `atún`, `aceitunas`,
  `champiñones` y `tofu`, que se expanden a su lista de términos (`INGREDIENT_ALIASES` /
  `classifyCustomWords`, `family-rules.ts`): "marisco" prohíbe gambas, mejillones…, "aceitunas" no bloquea el
  aceite de oliva. Los chips "+ marisco", "+ atún"… del editor los vuelven a añadir. **Los 5 interruptores de
  la primera versión (`noMarisco`…`noTofu`) ya no existen: son palabras precargadas en `custom`**, y un
  documento guardado con ellos se migra al leerlo (`migrateLegacyRules`).
- **Con las reglas por defecto, lo que reciben Gemini y Tavily es EXACTAMENTE lo de antes de parametrizar**
  (a petición; verificado byte a byte contra el commit `dc19ed7` con un arnés temporal: 129 comparaciones de
  system prompts de planificación/sustitución/elección de receta, user prompts, esquemas JSON de respuesta,
  los 14 huecos, lista de la compra y violaciones —mensaje, código y orden— de 108 platos y 4 semanas; Tavily
  no se ha tocado). Para lograrlo, `prompts/familyRules.ts` y `rules/restrictions.ts` conservan **los textos,
  códigos y el orden de siempre**: una línea de prompt y un mensaje propios por grupo (marisco, atún, aceitunas,
  champiñones/tofu), el texto de siempre para el pescado "de siempre" (`isDefaultFishSelection`) y el orden
  de siempre en los pescados prohibidos (`FISH_TERM_ORDER`). **Los mensajes de violación se reenvían a Gemini
  al reintentar, así que cambiar una redacción cambia lo que ve el LLM.** Con reglas distintas a las de por
  defecto el texto es generado. Antes de tocar esos textos, repetir la comparación con `git show HEAD:…`.
- **Una familia NUEVA empieza SIN reglas** (pedido: *"al crear una familia nueva todo tiene que estar vacío"*).
  Se guarda explícitamente `EMPTY_FAMILY_RULES` al crearla (`addFamily` en el store local e `insertFamily` en
  Postgres, también para la "Mi familia" autocreada): ningún límite, ninguna restricción, sin notas. **"Vacío"
  en los números es `null` = sin límite** (`weekly.*` y `weekday.targetMinutes/maxMinutes` son `number | null`;
  el editor los muestra vacíos con "Sin límite"; el motor, los prompts y el panel se saltan los `null`). Un
  campo AUSENTE en un documento guardado toma el valor "de siempre"; uno `null` explícito, no.
  **Gotcha**: antes, una familia sin fila caía en `DEFAULT_FAMILY_RULES` y por eso una familia nueva salía
  rellena. Ese fallback se conserva SOLO para familias que ya existían sin fila (`getRules` sin fila →
  `DEFAULT_FAMILY_RULES`), y por eso toda creación debe guardar su fila vacía. `DEFAULT_FAMILY_RULES` son las
  reglas "de siempre" (4/3/3/1 y mín. 4, 40/50 min y solo fácil, `custom` = marisco/atún/aceitunas/
  champiñones/tofu, pescado solo merluza/salmón/cefalópodos, carne sin limitar) y el editor las ofrece con
  "Usar reglas recomendadas"; "Vaciar reglas" deja todo vacío. Con las reglas por defecto, lo que reciben
  Gemini y Tavily sigue siendo idéntico a antes de parametrizar (se repitió la comparación al introducir los
  `null`: 129/129).
- **Almacenamiento**: tabla `family_rules(family_id PK → families ON DELETE CASCADE, rules jsonb)`, una
  fila por familia, creada sola por `ensureSchema()` (ver "Familias"). `FamilyStore.getRules/setRules`;
  `parseStoredRules` (`family-rules-schema.ts`) rellena con los valores por defecto lo que falte (todos los
  campos llevan `.default`) y devuelve los defaults si el documento está corrupto: **un documento mal
  formado nunca debe romper una generación**.
- **API**: `GET /api/rules` (reglas de la familia activa), `GET|PUT /api/families/[id]/rules` (solo
  miembros, 404 si no; `PUT` valida con `FamilyRulesSchema`: rangos 0-14 raciones, 5-240 min, objetivo ≤
  máximo, ≤30 palabras propias de ≤40 caracteres, notas ≤500). Cualquier miembro puede editarlas.
- **Flujo**: `/api/menus/plan|generate|substitute` cargan `getRules(family.id)` y lo pasan por el pipeline
  (`planWeek`, `selectRecipes` y `substituteDish` reciben `rules`). El Paso 4 también filtra la receta
  elegida con las reglas de la familia.
- **Seguridad de las palabras propias**: las escribe un usuario y acaban en una `RegExp`
  (`containsTerm`), así que se escapan los caracteres especiales (probado con `a(b`).
- **Modo pruebas**: `generateStructured` acepta `testRules` y el Gemini falso (`fake-gemini.ts`) filtra su
  catálogo con el mismo `checkDishRestrictions`; con reglas muy estrictas el catálogo (~25 platos) puede no
  alcanzar y el motor devuelve violaciones (es lo esperado: las muestra, no las oculta).
- **Fuera de las reglas por familia, a propósito**: `PEOPLE_BY_DAY` (personas por día) y todo lo del menú
  escolar ("no repetir en la cena" y compañía). Las personas por día afectan a las cantidades de las
  recetas ya guardadas: para hacerlas editables habría que guardar las personas en cada semana, o
  las semanas viejas mostrarían cantidades que no cuadran. Las semanas ya guardadas no cambian si se
  editan las reglas (se validaron con las de su momento).
- **Probado de verdad** (14-oct-2026, Gemini + Tavily + Postgres/Supabase reales, con dos PDF sintéticos en
  catalán/castellano y una identidad y dos familias desechables, borradas después con SQL):
  - Familia con reglas por defecto: semana completa en ~69 s, 0 violaciones, ninguna prohibición rota.
  - Otra familia con reglas estrictas (0 carne roja, solo pollo/pavo, 1 huevo, 2 pescado, ≥5 legumbre, ≤30 min,
    sin calabacín ni coliflor, solo merluza/salmón): ~138 s; **todas** las reglas se cumplen (el motor devolvió
    3 violaciones, todas de la regla del menú escolar —la cena repite el cole—, no de las de la familia: con
    reglas tan apretadas Gemini no las evitó en 3 intentos; se muestran, no se ocultan).
  - Sustitución real con esas reglas (3 alternativas válidas, ~37 s), guardado en Postgres, lista de la compra
    real (~51 s; la segunda llamada usa la guardada), historial y contexto de gustos **aislados por familia**
    (el texto de una no contiene platos de la otra), 404 al pedir/borrar la semana de otra familia, `/semana`
    con la otra familia activa = 404, 409 sin familia elegida, `GET /api/rules` distinto por familia.
  - Editor de reglas en Chrome real por CDP (18 comprobaciones): los 3 bloques, valores precargados, sugerencias
    "+ tofu", guardar/recargar, "Usar reglas recomendadas"/"Vaciar reglas", aviso de minutos imposibles. **Encontró y se corrigió**
    que quitar una etiqueta y volver a añadirla (queda al final) contaba como cambio: `same()` ya no depende del
    orden de las listas.
  - **BD**: el documento de reglas guardado en el formato antiguo (`noMarisco`…) se reescribió al nuevo en la
    BD real (simulación primero, luego transacción); se leía bien igualmente por `migrateLegacyRules`.
  - Familia nueva (14-oct, real): se guarda con reglas vacías en Postgres; una semana real con Gemini/Tavily
    sin ninguna regla sale sin restricciones (champiñones, atún, marisco, chorizo, 4 pescados, 60 min entre
    semana), y en Chrome el editor la muestra con los 7 números en "Sin límite", nada marcado y las 5
    sugerencias "+ marisco…". La familia que ya existía sin reglas guardadas conserva las de siempre. La
    familia de prueba "OtraFamilia" de la BD real se dejó vacía con SQL.
  - **No probado**: el login completo con Google (necesita una cuenta real; sí la lógica de familias y
    sesiones que usa) y los menús escolares reales (los de las pruebas son sintéticos).
- **Visto en la prueba real, sin tocar a propósito** (cambiarlo altera el prompt, y se pidió que fuera idéntico
  al de antes): el Paso 4 a veces deja como título el de la página web ("Cómo hacer hamburguesas caseras
  perfectas", "Pollo al horno de Karlos Arguiñano…") en vez de un nombre corto de plato.

#### Restricciones de ingredientes y tiempo (`server/rules/restrictions.ts`)

Los valores de abajo son los **por defecto**; cada familia los cambia (arriba). Eran los pedidos por el
usuario, además de los límites semanales de proteína:
- Sin marisco (crustáceos y bivalvos). **Pota, calamar, pulpo y sepia sí están permitidos**, y se
  clasifican como `pescado`, así que cuentan para el máximo semanal de pescado.
- Sin champiñones y sin tofu (`OTHER_BANNED`; solo champiñones, no todas las setas).
- Sin atún (ni bonito del norte) y sin aceitunas. El aceite de oliva sí está permitido: por eso la
  lista usa "olivas" en plural y nunca "oliva".
- El único pescado es merluza (o pescadilla) o salmón, además de los cefalópodos. Cualquier otro
  pescado está prohibido **también como ingrediente secundario** (anchoas en una pizza, por
  ejemplo). Un plato `pescado` tiene que nombrar la especie; "pescado blanco" no vale.
- De lunes a viernes (comida y cena), la receta tiene que ser `difficulty: 'facil'` y durar
  `totalTimeMinutes ≤ 50`. A Gemini se le pide apuntar a 40 (`weekday.targetMinutes` /
  `weekday.maxMinutes` de las reglas de la familia). El fin de semana no tiene límite.

Para esto `PlannedDish`, `ConsolidatedRecipe` y `FinalDish` llevan `totalTimeMinutes` y
`difficulty`: Gemini los estima al planificar y los extrae de la página web al consolidar. En
`FinalDish` son opcionales porque las semanas antiguas y los platos manuales no los tienen.
`DayCard` los muestra ("30 min · Fácil"), y en BD son las columnas
`recipes.total_time_minutes`/`difficulty`.

Estas reglas se comprueban **dos veces**, siempre con código determinista:
1. En `validateWeekDraft` (Paso 2 y sustitución), sobre título + `mainIngredients`, con reintento
   como el resto de reglas.
2. En `selectRecipes` (Paso 4), sobre la **receta elegida**, web o propia de Gemini, porque una
   paella de Cookidoo puede traer gambas aunque el plato planificado no las mencionara. Si incumple
   algo, se descarta y el hueco se queda con el plato tal cual lo planificó el Paso 2, que ya pasó
   la validación.

La detección es por palabra completa con plural opcional; no es NLP. Un ingrediente que no esté en
las listas no se detecta: ampliar las listas si aparece alguno. Se probó con 21 casos (calamares,
chipirones, "aceite de oliva", anchoas, zamburiñas, cocido un miércoles frente a un domingo...) y
con una generación real contra Gemini y Tavily, que dio 0 violaciones.

### "Tipología del plato" y el motor de reglas

El enunciado no define qué es "tipología del plato" más allá de las 4 categorías que sí acota
(huevo/ave/pescado/carne roja) + legumbres. Se interpretó como la categoría de proteína
(`ProteinCategory`: `huevo | ave | pescado | carne_roja | legumbre | otro`), la lectura más
concreta y comprobable — es la que usa `validateWeekDraft()` tanto para el límite de "no repetir
respecto al cole" como para los máximos/mínimos semanales. El solape de ingredientes es una
heurística de texto (normaliza acentos/mayúsculas, compara por igualdad o contención — "pollo"
casa con "pechuga de pollo"), no NLP real; ver los comentarios de `server/rules/engine.ts` antes de
tocarla.

### Historial (`server/history/store.ts`)

Interfaz `HistoryStore` pequeña a propósito, para poder cambiar la implementación sin tocar rutas
ni pipeline. **Todos sus métodos reciben `familyId`** (`list(familyId)`, `get(familyId, id)`,
`save(familyId, …)`, `remove`, `setShoppingList`): una semana solo existe dentro de su familia, y pedir
una de otra da `null`/404. Ver "Familias". Modelo relacional en `server/db/schema.sql` (DDL de PostgreSQL, hoy no se ejecuta en ningún
sitio) y su espejo zod en `server/db/tables.ts`, con los mismos nombres de tabla y columna:

```
families 1 ──< family_members
families 1 ──< saved_weeks 1 ──< week_meals >── 1 recipes 1 ──< recipe_ingredients
                                                            1 ──< recipe_steps
```

- `families` / `family_members`: quién accede a cada familia (por correo). Detalle en "Familias".

- `saved_weeks`: una fila por semana confirmada de una familia (`family_id`, `label`, `week_start` = lunes de la semana
  elegida en el planificador, `generated_at`, `created_at`).
- `week_meals`: los 14 huecos de cada semana (PK `week_id, day, meal`) → `recipe_id`.
- `recipes`: catálogo de recetas compartido entre semanas, **inmutable y direccionado por
  contenido**: `fingerprint` (UNIQUE) es un sha256 de todo el plato. Un plato idéntico reutiliza la
  fila y cualquier diferencia crea otra, así que guardar una semana nueva nunca altera una antigua.
- `recipe_ingredients`: ingredientes en orden (PK `recipe_id, position`), texto libre.
- `recipe_steps`: pasos de "cómo se hace" en orden (PK `recipe_id, position`).

Borrar una semana borra sus `week_meals` (CASCADE) **y las recetas que se quedan sin usar** (con
sus ingredientes y pasos). Las que comparte con otra semana guardada se quedan. Antes las recetas
se conservaban siempre en el catálogo; cambió a petición ("no quiero tener ese histórico").

**Almacenamiento actual: Supabase (Postgres).** Si hay `DATABASE_URL` (o `POSTGRES_URL`, la que inyecta la integración Supabase↔Vercel), `server/history/store.ts`
exporta `createPostgresHistoryStore()` (`server/history/postgres-store.ts`, driver `pg`, pool de 3,
SSL sin verificar cadena porque el pooler de Supabase no encadena). `DATABASE_URL` es el pooler
transaccional (6543) y `DATABASE_URL_DIRECT` el de sesión (5432), ambos en `.env.local`. El esquema
se aplicó con `pnpm db:migrate` (`scripts/db-migrate.mjs`, una sola vez: falla si ya existe). Las 5
tablas tienen RLS activado **sin políticas**, para que la clave anon de Supabase (pública) no pueda
leer ni escribir; la app solo entra por la conexión Postgres del servidor. El guardado es una
transacción, y borrar una semana borra en la misma transacción las recetas huérfanas. Solo se
usan esas dos variables: las claves `SUPABASE_*` y `NEXT_PUBLIC_SUPABASE_*` no se usan (no hay
cliente supabase-js). **Sin `DATABASE_URL`** vuelve al JSON local (`.data/mesamia-db.json`, o
`os.tmpdir()` en Vercel, efímero): útil en local, pero en Vercel en Vercel sin ninguna de las dos URL el store
falla con `ConfigError` (`500 config_error`) en vez de caer al JSON en silencio. Probado con
la BD real: guardar → listar → abrir `/semana/<id>` → reiniciar el servidor (sigue ahí) → borrar.

### Credenciales reales configuradas — el pipeline SÍ se ha probado contra Gemini y Tavily de verdad

`.env.local` tiene `GEMINI_API_KEY`/`TAVILY_API_KEY` reales (nunca en el código, siempre por env —
ver "Variables de entorno" arriba). Con ellas puestas, se ejecutó de verdad (no solo `tsc` ni
errores simulados) `POST /api/menus/generate` completo y `POST /api/menus/substitute`, además de
llamadas sueltas a `generateStructured` y `searchRecipe`. Antes de eso también se verificó sin
claves (los 6 endpoints devuelven el código/forma de error correctos ante config ausente, body
inválido, archivo no soportado, id de historial inexistente) y el motor de reglas + ensamblado con
datos sintéticos — ambas rondas usando una ruta de diagnóstico temporal, creada y borrada en la
propia sesión (**nota**: una carpeta de ruta que empieza por `_`, p. ej. `app/api/_debug/...`, es
"privada" en el App Router y Next la excluye del enrutado sin avisar — 404 silencioso, no un error;
si se crea otra ruta de diagnóstico temporal, no usar ese prefijo).

Tres cosas que solo se descubrieron probando con la API real (ninguna la detectaba `tsc` ni los
tests con datos sintéticos):

1. **`GEMINI_MODEL_PRO` no podía ser un modelo Pro de verdad con esta clave (nivel gratuito)**:
   `gemini-2.5-pro` da 404 ("no longer available to new users"), y `gemini-3.1-pro-preview` —el
   que el propio error de Google sugiere como sustituto— da 429 (cuota 0 en ese nivel). El default
   quedó en `gemini-2.5-flash` (el mismo modelo que `GEMINI_MODEL_FLASH`), documentado como tal en
   `server/env.ts` — no es una limitación de esta app, es de la cuenta/clave; con una clave de pago
   se puede fijar un Pro real por variable de entorno sin tocar código.
2. **Las 3 alternativas de `/api/menus/substitute` salían con el mismo título y la misma receta**,
   solo cambiaba `proteinCategory`. Causa: `server/pipeline/step3-fetch-recipes.ts` y
   `step4-consolidate.ts` indexaban por `slotKey(day, meal)` — funciona para una semana completa
   (cada combinación día+comida es única entre los 14 huecos), pero las N alternativas de un mismo
   hueco de sustitución comparten día y comida, así que las 3 colisionaban en la misma clave del
   `Map` y se sobrescribían. Arreglado pasando la clave explícitamente desde quien llama (`{ key,
   dish }` en vez de derivarla dentro de `fetchRecipes`/`dishFromPlannedSlot`): la generación de
   semana completa sigue usando `slotKey(day, meal)`; la sustitución usa el índice de la
   alternativa (`alt:0`, `alt:1`, `alt:2`). Si se añade otro sitio con "varios candidatos para el
   mismo hueco", aplicar el mismo patrón (clave explícita, nunca derivada de day/meal).
3. **El bucle de reintento de la sustitución gastaba una llamada de más intentando arreglar algo
   que no podía**: `validateWeekDraft` revalida la semana entera (los otros 13 huecos + el
   candidato), así que puede devolver una violación de un día distinto al que se está sustituyendo
   — cambiar la cena del lunes no arregla que la del viernes ya repitiera algo del cole antes de
   esta llamada. `server/pipeline/substitute.ts` ahora filtra con `isRelevantViolation()`: solo
   cuentan las violaciones de máximos/mínimos semanales (esas sí las afecta el candidato, se cuentan
   sobre las 14 raciones) o las del propio día/comida sustituido — el resto ni dispara reintento ni
   contamina la respuesta.

Además, `server/clients/{gemini,tavily}.ts` reintentan automáticamente (hasta 3 veces, con backoff)
solo 429/5xx — el nivel gratuito de Gemini tiene un límite de peticiones por minuto bastante bajo,
comprobado de verdad: una llamada aislada puede fallar con 429 sin que haya nada mal en ella. Un
400/401/403 no se arregla reintentando, así que esos se siguen propagando al momento.

**Conectado el frontend, se repitió la misma disciplina — probado con clics reales en un navegador
(CDP), no solo `curl`, con las claves reales puestas**: generar con "Probar con un menú de ejemplo"
→ contar que salen exactamente 14 botones "Cambiar" (uno por hueco: comida+cena de los 7 días) →
abrir uno, esperar las alternativas reales, elegir una → "Confirmar planificación" → aparece de
verdad en `/guardados` con una URL real (`/semana/<uuid>`) → abrirla y comprobar que es de solo
lectura (0 "Cambiar") y que el plato sustituido antes de confirmar es el que quedó guardado.

## Convenciones y detalles que importan

- **Estilo de código muy comprimido**: cada `page.tsx` y cada componente de `components/menu/`
  meten un componente entero en una línea. Al editar, mantener ese estilo o el diff se vuelve
  ilegible. Sin punto y coma, comillas simples.
- **Idioma**: toda la UI está en español. `<html lang="es">`.
- **Color de marca**: `emerald-600` para acentos, fondo `#f5f8f6`. Los tokens shadcn de
  `globals.css` son los neutros por defecto y casi no se usan — el diseño va con clases Tailwind
  directas (`emerald-*`, `slate-*`).
- **Sin modo oscuro, a petición explícita ("siempre quiero que se muestre igual").** La app nunca
  cambia con `prefers-color-scheme`, aunque el sistema esté en oscuro (comprobado forzando
  `prefers-color-scheme: dark` por CDP con `Emulation.setEmulatedMedia`). Cómo queda montado:
  - `globals.css` ya **no tiene** ni la clase `.dark { ... }` ni el bloque
    `@media (prefers-color-scheme: dark) { :root:not(.light) {...} }` que hacía que las variables
    (`--background`, `--foreground`, etc.) cambiaran solas con el sistema. Solo queda el `:root`
    claro.
  - **Pero `@custom-variant dark (&:is(.dark *));` se mantiene a propósito** — no es un descuido.
    Varios primitivos de `components/ui/` (`button.tsx`, `badge.tsx`, `tabs.tsx`) ya traen clases
    `dark:...` de fábrica (de cuando se generaron con shadcn). Esa línea redefine `dark:` para que
    dependa de una clase `.dark` que esta app nunca añade a ningún elemento; sin ella, Tailwind v4
    usa su propio `dark:` por defecto (`@media (prefers-color-scheme: dark)`), y esas clases
    `dark:...` que ya existen en los primitivos volverían a reaccionar al sistema. **Si algún día
    se "limpia" esa línea creyendo que ya no hace falta, el modo oscuro vuelve por la puerta de
    atrás.**
  - `app/layout.tsx`: `viewport.colorScheme` es `'light'` (no `'light dark'`) y `themeColor` es un
    único `'white'` (no un array por media query). El icono también es uno solo
    (`icon-light-32x32.png` + el SVG); `public/icon-dark-32x32.png` se quedó sin usar en el repo,
    no hace falta borrarlo pero tampoco referenciarlo desde ningún sitio nuevo. **El favicon es el
    logo de la cabecera** (a petición): `public/icon.svg` reproduce `AppHeader` con los paths de
    `Utensils` de lucide, cuadrado de 36 con `rx=12` y `#009966` (= `emerald-600` de Tailwind v4,
    que se define en oklch). `icon-light-32x32.png` y `apple-icon.png` (180, cuadrado entero
    sin esquinas porque iOS pone su máscara) se renderizaron desde ese SVG con Chrome headless. Si
    cambia el logo de la cabecera, regenerar los tres.
- **Impresión**: `globals.css` tiene un `@media print` cuidado (A4, oculta tabs y botones, evita
  cortes con `break-inside: avoid`). `PrintMenu` es `hidden print:block` — es la versión que se
  imprime, distinta de las tarjetas de pantalla. Si cambias una, cambia la otra.
- **Inconsistencia conocida**: las primitivas importan `cn` desde el paquete npm `"cn"`, excepto
  `button.tsx` que lo importa de `'@/lib/utils'`. Ambas funcionan; `@/lib/utils` es lo correcto.
- **`@base-ui/react` no usa las convenciones de Radix.** Dos casos ya pillados en este proyecto:
  - No existe `asChild`: para fundir un componente hijo con un trigger/close hay que pasar
    `render={<Componente />}`, p. ej. `<DrawerClose render={<Button variant="outline">Cancelar</Button>} />`.
    `asChild` no siempre da error de tipos, pero la prop se ignora en runtime y queda un `<button>`
    anidado dentro de otro.
  - El estado "activo" de un `Tab` no se marca con `data-state="active"` (Radix) sino con la
    presencia del atributo `data-active` (sin valor). Un selector `data-[state=active]:...` en
    Tailwind **no falla, simplemente no coincide nunca**. El selector correcto es `data-active:...`.
    Revisar `grep -rn "data-\[state" app/ components/` si se copia código de ejemplos shadcn/Radix.
    (Esto salió al usar el `Tabs` de base-ui para Planificador/Guardados; ahora esa navegación son
    dos `<Link>` en `TabNav`, sin `Tabs`, así que ya no aplica ahí — pero sigue siendo válido si se
    usa `Tabs`/`Collapsible`/cualquier primitiva de base-ui con estado "activo" en el futuro.)
  - Cuando `render` sustituye el `<button>` por algo que **no** es un botón nativo (p. ej.
    `<Button render={<Link href="...">Ver</Link>} />` para que un botón navegue de verdad), hay que
    añadir `nativeButton={false}`. Si no, Base UI avisa por consola ("expected a native `<button>`
    because the `nativeButton` prop is true...") y trata el elemento con semántica/accesibilidad de
    botón nativo aunque sea un `<a>`. Por defecto `nativeButton` es `true`.
- **`next.config.mjs` tiene `typescript.ignoreBuildErrors: true`** e `images.unoptimized`. El build
  no falla por errores de tipos, así que conviene comprobarlos aparte (`pnpm exec tsc --noEmit`);
  así se detectó el bug de `asChild` de arriba.
- Layout pensado mobile-first, pero el contenido escala a 2–3 columnas en `xl`/`2xl`.
- **`TabNav`**: va **arriba**, justo debajo del `<header>` de cada página (no abajo como una barra
  de app nativa — así era en un diseño anterior; se cambió a petición, y luego Planificador/Guardados
  pasaron de pestañas a páginas de verdad, ver "Rutas"). Visualmente sigue siendo un segmented
  control: pista gris (`bg-slate-100`) con una píldora blanca (`bg-white` + `shadow-sm`) en el enlace
  activo — el estado activo rellena toda la celda para que sea inequívoco, no un simple cambio de
  color de texto. `sticky top-0` para que siga visible al hacer scroll por el menú semanal.
- **El botón "Generar menú semanal inteligente" desbordaba toda la página en móvil estrecho
  (< ~480px, p. ej. iPhone SE a 320–375px)**: `Button` fuerza `whitespace-nowrap` y una altura fija
  (`h-8` de su variante por defecto); ese texto largo en una sola línea no cabía, y como el botón es
  un item dentro del contenedor `flex-col` de `PageShell`, forzaba a TODO el ancho de página
  (cabecera, `TabNav`, tarjetas) a crecer más que el viewport — no era un problema solo del botón.
  Se corrigió pasándole `h-auto min-h-12 whitespace-normal` (deja que el texto envuelva a 2 líneas si
  hace falta) — hay que anular explícitamente `h-8` con `h-auto`, ya que `min-h-12` es una propiedad
  CSS distinta y `twMerge` no las considera en conflicto. Si se añade otro botón/CTA con texto largo
  y `w-full`, revisar lo mismo. **Para comprobar overflow horizontal en móvil, no basta con
  `--headless=new --window-size=W,H --screenshot`** (ese modo no fija el viewport de forma fiable,
  puede dar falsos positivos/negativos); hay que forzar el viewport por CDP
  (`Emulation.setDeviceMetricsOverride`) o revisar `document.documentElement.scrollWidth` en un
  navegador real.
- **Nunca leer un `FileList` (ni `dataTransfer.files`) dentro del updater de un `setState`.** Es un
  objeto vivo: `input.value = ''` lo vacía en el acto, y el `DataTransfer` de un drop se bloquea al
  acabar el evento. React puede ejecutar el updater más tarde (depende de si hay otras
  actualizaciones pendientes), y entonces encuentra la lista vacía. No da ningún error: el archivo
  simplemente no aparece. Pasó de verdad en `/planificador`: el primer PDF entraba y **a partir del
  segundo no salía nada en el cuadrado verde**, reproducido subiendo 3 archivos seguidos por CDP. Por
  eso `addFiles` hace `Array.from(files)` síncrono antes de `setUploaded`, y además ignora un
  archivo que ya está en la lista (mismo `id` = nombre + tamaño + fecha). Un test que solo sube
  UN archivo no lo detecta.
- **Headless Chrome recién arrancado: la pestaña está `visibilityState: 'hidden'` y
  `requestAnimationFrame` no se ejecuta.** Los modales de base-ui (Dialog/Drawer) se quedan para
  siempre en `data-starting-style` (opacidad 0) y parecen rotos, pero no lo están: con la pestaña
  visible (en un navegador real, o tras usarla un rato en el mismo headless) se abren bien.
  Comprobarlo con `requestAnimationFrame` antes de dar un modal por roto. Tampoco hay que hacer
  clic justo al cargar una página: el botón ya está en el HTML del servidor pero no responde hasta
  que React hidrata.
- **Al probar por CDP la subida de archivos (el `<input type="file">` oculto dentro del
  `<label>` "Subir")**: un clic simulado con `Runtime.evaluate` (JS `.click()`) no
  cuenta como gesto de usuario real, así que Chrome no abre el selector de archivos nativo ni emite
  `Page.fileChooserOpened` — parece "roto" pero no lo está. Hay que simular el clic con
  `Input.dispatchMouseEvent` (mousePressed + mouseReleased) sobre las coordenadas reales del botón.

## Qué falta si esto pasa a producción

El circuito completo **funciona de verdad**, probado con claves reales de principio a fin: subir
menús → generar → sustituir un plato → confirmar y guardar →
verlo en Guardados → abrir esa semana guardada de solo lectura. Lo que sigue faltando para un uso
real, no ya de prototipo:

- **Persistencia**: ya resuelta con Supabase (ver "Historial"). Falta solo configurar `DATABASE_URL` en Vercel.
- Roles/invitaciones en las familias (los hijos e hijas ya son de cada familia). Ya hay
  login con Google (ver "Autenticación") y familias (ver "Familias"), pero cualquier miembro puede editar
  o borrar la familia, y añadir a alguien es solo escribir su correo (sin invitación ni aceptación).
  El acceso a la app lo decide el administrador (ver "Administración y lista de acceso").
- **Supuestos del hogar original que aún quedan** (la app ya no tiene nombres fijos, pero estas decisiones siguen
  siendo del hogar del autor y habría que hacerlas configurables por familia para otra gente): (1) **cuántas
  personas comen cada día** (`PEOPLE_BY_DAY`: 1 de lunes a jueves, 2 el viernes, 4 el fin de semana; afecta a las
  cantidades de las recetas y a la lista de la compra; hacerlo editable exigiría guardar las personas en cada
  semana para que las ya guardadas no muestren cantidades que no cuadran); (2) **Thermomix y suscripción a
  Cookidoo** (el Paso 4 favorece Cookidoo y hay una búsqueda aparte solo en `cookidoo.es`, y el RulesPanel lo
  menciona); (3) **la lista de sitios de recetas** (`RECIPE_SOURCES`, en castellano) y el idioma/formato de los
  menús escolares (pensado para menús de comedor escolar en castellano o catalán).
- **Cuota del nivel gratuito de Gemini.** Con la clave real puesta en este proyecto, probar varias
  veces seguidas (varias generaciones/sustituciones en poco tiempo) puede toparse con el límite de
  peticiones por minuto — los clientes reintentan automáticamente (`server/clients/{gemini,tavily}.ts`),
  pero una sesión de pruebas intensiva igualmente puede tardar más o fallar tras agotar los
  reintentos. No es un bug de la app, es el nivel gratuito de la cuenta (ver "Backend").

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
