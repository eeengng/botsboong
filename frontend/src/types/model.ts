// The app's data, as types (docs/dev/TYPESCRIPT.md). This is the shape the profile document has
// on every path: the store, sync, backups, the watch bridge, the MCP server. It grows as files move
// to TypeScript: a field goes in when a converted file reads it, with the meaning the code gives it.
// Older profiles miss newer fields, so almost everything is optional; readers fall back as the
// JavaScript always did. The index signatures keep the parts not described yet usable as `unknown`.

/** A calendar day, 'YYYY-MM-DD', in the profile's own time zone. */
export type ISODate = string
/** Milliseconds since the epoch. */
export type Millis = number
export type WeightUnit = 'kg' | 'lb'

/** Prep or the real thing (lib/workout-model.js phaseForSet). Legacy rows say `warmup: true`. */
export type SetPhase = 'work' | 'warmup'
/** What shape a row is beyond warm-up/work (docs/dev/SET_TYPES.md). */
export type SetShape = 'straight' | 'dropset' | 'restpause'
/** How an exercise is measured: weight × reps, a timed hold, cardio, or a carry over metres. */
export type SetMode = 'reps' | 'time' | 'cardio' | 'distance'

/** A weight drop after a drop set's main set: extra work on top of the row's own w × r. */
export interface Drop { w?: number | null; r?: number | null }
/** A rest-pause burst: a breakdown of the row's own `r`, never extra on top of it. */
export interface Cluster { r?: number | null; restSec?: number | null }

/** One set row in a workout entry. */
export interface SetRow {
  /** Weight in the profile's unit; null for bodyweight or not entered. */
  w?: number | null
  /** Reps. For a rest-pause row the total across every burst. */
  r?: number | null
  /** Seconds, for timed holds (and cardio minutes are stored as seconds too). */
  sec?: number | null
  /** Metres, for carries and sleds. */
  m?: number | null
  done?: boolean
  phase?: SetPhase | string
  /** Legacy warm-up flag, read only when `phase` is missing. */
  warmup?: boolean
  type?: SetShape | string
  drops?: Drop[]
  clusters?: Cluster[]
  /** A cluster set rides on the rest-pause shape with this flag for its name. */
  cluster?: boolean
  rir?: number | null
  rpe?: number | null
  failure?: boolean
  /** A per-side (unilateral) row's two limbs (lib/workout-model.ts isSideSet). */
  sides?: { L?: SetRow | null; R?: SetRow | null } | null
  /** Cardio: minutes, and the speed in km/h (lib/speed.js). */
  min?: number | null
  speed?: number | null
  /** Cardio logged by its distance (lib/distance.js): kilometres. */
  km?: number | null
  /** Optional Health Connect / wearable cardio telemetry (lib/cardio-hc.ts). */
  hrAvg?: number | null
  hrMax?: number | null
  hrZones?: number[] | null
  speedMax?: number | null
  cadence?: number | null
  steps?: number | null
  kcal?: number | null
  /** Health Connect ExerciseSessionRecord id to prevent duplicate imports. */
  hcSessionId?: string | null
  /** A timed per-side hold is one plain row per limb, tagged 'L' or 'R' (lib/history/build-sets.ts). */
  side?: string
  /** A planned rest-pause row whose `r` includes its activation set in front of the bursts (#1252). */
  act?: boolean
  /** A pyramid's Max set: as many reps as you can (lib/pyramid.js). */
  max?: boolean
  /** A warm-up you set yourself, which a re-ramp leaves alone (workout-model.ts markWarmupEdited). */
  edited?: boolean
  /** 'manual' once the load was changed by hand, so a weight cascade leaves it (lib/history/row-edit.ts). */
  weightOrigin?: string
  [key: string]: unknown
}

/** One exercise in a workout, with its sets. `id` is the exercise's catalogue or custom id. */
export interface Entry {
  id: string
  sets: SetRow[]
  note?: string
  /** The plan and exercise settings the entry was started with (assisted, dbLoad, …). */
  target?: Record<string, unknown> | null
  /** What the routine asked for when the session was built (lib/progression.ts plannedOf). */
  planned?: Record<string, unknown> | null
  /** The routine this entry was planned by in a combined session (lib/history/lookups.ts entryRoutineId). */
  rid?: string | null
  /** Left out of progression: frozen from its routine's excludeFromProgression (lib/history/lookups.ts entryExcluded). */
  noProg?: boolean
  /** The note is pinned: shown again the next time the exercise comes up (pinnedNoteFor). */
  notePin?: unknown
  /** A superset's id, shared by adjacent entries (lib/history/supersets.ts). */
  sg?: string | number | null
  [key: string]: unknown
}

/** A logged (or running) session. */
export interface Workout {
  id: string
  /** The day it counts for. */
  d: ISODate
  start?: Millis
  end?: Millis
  name?: string
  /** Body weight that day, when known. */
  bw?: number | null
  /** The routines it was started from; empty for freestyle. */
  routineIds?: string[]
  /** Before routineIds (one routine per session). */
  routineId?: string | null
  note?: string
  /** The device's IANA time zone when it was finished. */
  tz?: string
  entries: Entry[]
  /** Volume as Finish stores it. */
  vol?: number
  /** The exercise ids this session set a weight record on (lib/workout-date.ts rebuildPrHistory). */
  prs?: string[]
  /** A whole session left out of progression (a legacy deload or rehab day, lib/history/lookups.ts entryExcluded). */
  excludeFromProgression?: boolean
  [key: string]: unknown
}

/** An exercise in a routine, with its plan. */
export interface RoutineSlot {
  id: string
  sets?: number
  reps?: number
  repsMin?: number
  setsMax?: number
  sec?: number
  m?: number
  note?: string
  [key: string]: unknown
}

export interface Routine {
  id: string
  name: string
  emoji?: string | null
  ex: RoutineSlot[]
  /** Plan's folder for it (a block, a goal, or Archive). */
  folder?: string | null
  /** The routine's default progression rule (lib/progression.ts policyFor). */
  prog?: string
  /** A note for the whole routine, shown at the top of its workouts (lib/routine-note.ts). */
  note?: string
  [key: string]: unknown
}

/** 0 (Sunday) to 6, as Date#getDay. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** Meal slot in the daily nutrition diary (lib/nutrition/diary.ts). Supports custom snack slots. */
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack' | (string & {})

export interface MealSlotConfig {
  id: string
  label?: string
  custom?: boolean
}

/** Provenance of a food item: Korean MFDS, Open Food Facts, USDA FDC, user-defined, or recipe. */
export type FoodSource = 'kr' | 'off' | 'fdc' | 'custom' | 'recipe'

/** Macronutrients and key micronutrients (kcal, g, mg). */
export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber?: number
  sugar?: number
  sodium?: number
}

/** A reusable food entry normalized to 100g values (lib/nutrition/food-client.ts). */
export interface FoodItem {
  id: string
  name?: string
  brand?: string
  barcode?: string
  servingG?: number
  per100g?: Macros
  source?: FoodSource
  /** Starred for instant 0ms access in FoodSearchSheet without searching. */
  favorite?: boolean
  /** Custom meal slots order & extra snacks (lib/nutrition/diary.ts). */
  mealSlots?: MealSlotConfig[]
  /** Custom quick gram preset chips when logging food (lib/nutrition/diary.ts). */
  amountPresets?: number[]
  _ts?: Millis
}

/** One logged food consumption entry inside a day's diary. */
export interface MealEntry {
  id: string
  slot: MealSlot
  foodId: string
  name: string
  brand?: string
  grams: number
  macros: Macros
  at: Millis
}

/** One calendar day's nutrition log, stored in `S.nutritionDays[iso]`. */
export interface NutritionDay {
  entries?: MealEntry[]
  waterMl?: number
  targetOverride?: { kcal?: number | null; protein?: number | null } | null
  _ts: Millis
}

/** A custom multi-ingredient recipe stored in `S.nutritionRecipes[id]`. */
export interface NutritionRecipe {
  id: string
  name?: string
  servings?: number
  ingredients?: { foodId: string; name: string; grams: number; per100g: Macros }[]
  /** Custom meal slots order & extra snacks (lib/nutrition/diary.ts). */
  mealSlots?: MealSlotConfig[]
  /** Custom quick gram preset chips when logging food (lib/nutrition/diary.ts). */
  amountPresets?: number[]
  _ts?: Millis
}

/** Primary protein source category for grouping stock & cost comparisons. */
export type ProteinType = 'whey' | 'soy' | 'other'

/** A protein supplement tub/bag in inventory, linked to nutritionDays consumption (lib/nutrition/protein.ts). */
export interface ProteinInventoryItem {
  id: string
  name?: string
  brand?: string
  flavor?: string
  /** Protein source category: whey (유청단백), soy (대두단백), or other/blend. */
  proteinType?: ProteinType
  /** Net weight of a single tub/bag in grams (e.g. 700 for 700g tub). */
  packGrams?: number
  /** Total number of tubs/bags purchased/accumulated (e.g. 2 for 2 tubs). */
  packCount?: number
  /** Total net weight purchased in grams (`packGrams * packCount`, e.g. 1400). */
  totalGrams?: number
  /** One scoop / serving size in grams (e.g. 30). */
  servingG?: number
  /** Protein grams per serving (e.g. 22). */
  proteinPerServingG?: number
  /** Optional macros per serving for direct diet logging. */
  kcalPerServing?: number
  carbsPerServingG?: number
  fatPerServingG?: number
  /** Purchase price in KRW (or profile currency). */
  price?: number
  currency?: string
  /** ISO date when opened/purchased; meal entries on or after this date count against stock. */
  purchasedDate?: ISODate
  purchasedAt?: Millis
  /** Manual adjustment in grams (positive adds stock, negative subtracts) to calibrate physical level. */
  manualAdjustG?: number
  /** Optional archived flag once finished. */
  archived?: boolean
  /** Custom meal slots order & extra snacks (lib/nutrition/diary.ts). */
  mealSlots?: MealSlotConfig[]
  /** Custom quick gram preset chips when logging food (lib/nutrition/diary.ts). */
  amountPresets?: number[]
  _ts?: Millis
}

/** A protein supplement candidate saved for cost-per-20g-protein ("단성비") comparison. */
export interface ProteinCompareItem {
  id: string
  name?: string
  brand?: string
  proteinType?: ProteinType
  totalGrams?: number
  servingG?: number
  proteinPerServingG?: number
  kcalPerServing?: number
  carbsPerServingG?: number
  fatPerServingG?: number
  price?: number
  currency?: string
  purchasedDate?: ISODate
  note?: string
  /** Custom meal slots order & extra snacks (lib/nutrition/diary.ts). */
  mealSlots?: MealSlotConfig[]
  /** Custom quick gram preset chips when logging food (lib/nutrition/diary.ts). */
  amountPresets?: number[]
  _ts?: Millis
}

/** Supplement category for active-ingredient cost comparison & organization. */
export type SupplementCategory =
  | 'omega3'
  | 'vitaminD'
  | 'magnesium'
  | 'multivitamin'
  | 'zinc'
  | 'vitaminC'
  | 'vitaminB'
  | 'probiotic'
  | 'creatine'
  | 'medicine'
  | 'other'

/** Time-of-day routine slot for supplement/meal scheduling. */
export type ScheduleSlot = 'wake' | 'breakfast' | 'lunch' | 'workout' | 'dinner' | 'bedtime'

export interface SupplementNutrient {
  /** Canonical nutrient key matching RDA_TABLE (e.g. 'vitaminD', 'epaDha', 'magnesium', 'zinc'). */
  key: string
  /** Amount per single serving in the canonical unit (IU, mg, mcg). */
  amount: number
  unit?: string
}

export interface SupplementInventoryItem {
  id: string
  name?: string
  brand?: string
  category?: SupplementCategory
  /** Number of capsules/tablets/softgels per bottle (e.g. 120). */
  countPerBottle?: number
  /** Number of bottles purchased/accumulated (e.g. 2). */
  bottleCount?: number
  /** Total units purchased (`countPerBottle * bottleCount`). */
  totalCount?: number
  /** Serving size printed on the Supplement Facts label (e.g. 2 tablets for Two-Per-Day). */
  labelServingCount?: number
  /** Units the user actually takes per dose (e.g. 1 tablet). Nutrients scale by servingCount / labelServingCount. */
  servingCount?: number
  /** Days between doses: 1 = daily, 2 = every other day, or fractional via weekly count. */
  daysPerWeek?: number
  /** Scheduled time-of-day slot(s). */
  scheduleSlot?: ScheduleSlot
  /** Optional absorption/timing hint (e.g. 'with meal', 'before bed'). */
  timingNote?: string
  /** Optional reminder time HH:MM (e.g. '08:30'). */
  reminderTime?: string
  /** Active ingredient amounts per serving (for RDA/UL tracking & unit-cost comparison). */
  nutrients?: SupplementNutrient[]
  /** Primary active amount per serving used for category cost comparison (e.g. EPA+DHA mg, Vit D IU). */
  primaryActiveAmount?: number
  /** Price paid for the purchase (KRW). */
  price?: number
  purchasedDate?: ISODate
  /** Manual remaining count calibration. */
  calibratedRemainingCount?: number
  calibratedAt?: Millis
  archived?: boolean
  _ts: Millis
}

export interface SupplementCompareItem {
  id: string
  name?: string
  brand?: string
  category?: SupplementCategory
  totalCount?: number
  labelServingCount?: number
  servingCount?: number
  primaryActiveAmount?: number
  price?: number
  purchasedDate?: ISODate
  url?: string
  _ts: Millis
}

export interface SupplementDayLog {
  /** Map of supplementId -> number of servings taken on this ISO date. */
  taken?: Record<string, number>
  _ts: Millis
}

export type InjectionSite = 'abdomen_l' | 'abdomen_r' | 'thigh_l' | 'thigh_r' | 'arm_l' | 'arm_r'

export interface MedicationItem {
  id: string
  name?: string
  /** Preset type: 'mounjaro' | 'wegovy' | 'custom'. */
  preset?: 'mounjaro' | 'wegovy' | 'custom'
  /** Current dose in mg (e.g. 2.5, 5.0, 0.25). */
  currentDoseMg?: number
  /** Interval in days (default 7 for weekly GLP-1). */
  intervalDays?: number
  /** Preferred reminder time HH:MM (e.g. '09:00'). */
  reminderTime?: string
  /** Remaining doses in current pen(s) / stock. */
  remainingDoses?: number
  /** Doses per pen (e.g. 4 for KwikPen / FlexTouch, 1 for single-dose pen). */
  dosesPerPen?: number
  /** Price per pen in KRW (optional cost tracking). */
  pricePerPen?: number
  archived?: boolean
  _ts: Millis
}

export interface MedicationDoseLog {
  id: string
  medId?: string
  d?: ISODate
  doseMg?: number
  site?: InjectionSite
  /** Optional condition/side-effect tags (e.g. 'good', 'nausea', 'fatigue', 'strong_suppression'). */
  tags?: string[]
  note?: string
  _ts: Millis
}

/** Daily body-composition snapshot (Xiaomi Mijia / InBody / manual, lib/body-comp.ts). */
export interface BodyCompRecord {
  d: ISODate
  weight?: number
  bmi?: number
  fatPct?: number
  muscle?: number
  fatMass?: number
  _ts: Millis
}

/** Profile settings for BMR/TDEE/macro target calculation (lib/nutrition/tdee.ts). */
export interface NutritionProfile {
  sex?: 'm' | 'f'
  birthYear?: number
  heightCm?: number
  pal?: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
  goal?: 'cut' | 'maintain' | 'bulk'
  kcalDelta?: number
  proteinPerKg?: number
  fatRatio?: number
  workoutBonus?: boolean
  manualTarget?: { kcal?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null } | null
  [key: string]: unknown
}

/** The profile document (store/useStore.js DEF overlaid with what was saved). */
export interface State {
  unit?: WeightUnit
  /** First day of the week: 1 (Monday, the default) or 0 (Sunday). */
  weekStart?: number
  workouts: Workout[]
  routines: Routine[]
  /** Daily nutrition diary keyed by ISO date (lib/nutrition/diary.ts). */
  nutritionDays?: Record<ISODate, NutritionDay>
  /** Custom or cached foods keyed by id (lib/nutrition/diary.ts). */
  customFoods?: Record<string, FoodItem>
  /** Custom recipes keyed by id (lib/nutrition/diary.ts). */
  nutritionRecipes?: Record<string, NutritionRecipe>
  /** Protein supplement inventory keyed by id (lib/nutrition/protein.ts). */
  proteinInventory?: Record<string, ProteinInventoryItem>
  /** Protein cost-per-20g comparison list keyed by id (lib/nutrition/protein.ts). */
  proteinCompare?: Record<string, ProteinCompareItem>
  /** Supplement inventory keyed by id (lib/nutrition/supplements.ts). */
  supplementInventory?: Record<string, SupplementInventoryItem>
  /** Supplement cost comparison list keyed by id (lib/nutrition/supplements.ts). */
  supplementCompare?: Record<string, SupplementCompareItem>
  /** Daily supplement check-offs keyed by ISO date (lib/nutrition/supplements.ts). */
  supplementDays?: Record<ISODate, SupplementDayLog>
  /** Weekly/interval medications (e.g. Mounjaro, Wegovy) keyed by id (lib/nutrition/medications.ts). */
  medications?: Record<string, MedicationItem>
  /** Medication injection/dose logs keyed by id (lib/nutrition/medications.ts). */
  medicationLogs?: Record<string, MedicationDoseLog>
  /** Daily body-composition snapshots keyed by ISO date (lib/body-comp.ts). */
  bodyComp?: Record<ISODate, BodyCompRecord>
  /** Nutrition goal & TDEE settings (lib/nutrition/tdee.ts). */
  nutritionProfile?: NutritionProfile
  /** Weekday plan: which routines each weekday holds. Keyed by the weekday as a string (a number
   *  indexes it too): with the numbers in the key union as well, TS 7 refused every index. */
  week?: Partial<Record<`${Weekday}`, string[]>>
  /** Per-date overrides: a routine id, 'rest', or a pinned queue session. */
  dayPlan?: Record<ISODate, string>
  /** A date's whole pick when it holds two or more routines; its first id is dayPlan's (lib/day-pick.ts). */
  dayPlanIds?: Record<ISODate, string[]>
  /** The running session, if any. */
  active?: Workout | null
  /** The week and month recap card (Settings → Look & Home); false switches it off. */
  recap?: boolean
  /** The recap its × put away, by its key ('w:YYYY-MM-DD' or 'm:YYYY-MM'). */
  recapSeen?: string | null
  /** The one-rep-max formula picked in Settings (lib/onerm.ts formulaOf); unknown reads as Epley. */
  oneRmFormula?: string
  /** The progression rule for a reps exercise whose routine names none (lib/progression.ts profileRule). */
  progDefault?: string
  /** The default rest between sets, in seconds. */
  restSec?: number | null
  /** Your bar weight per exercise id; 0 is "no bar" (lib/bar.ts barWeightFor). */
  barWeights?: Record<string, number>
  /** Your weight per bar type, kept per unit (lib/bar.ts ownBarDefault). */
  barDefaults?: Partial<Record<WeightUnit, Record<string, number>>>
  /** The floating coach week (lib/queue.ts queueOf): its sessions in order, from when it applies. */
  queue?: { ids: string[]; since?: Millis; startsOn?: ISODate; label?: string; strict?: boolean; rotationId?: string; [key: string]: unknown } | null
  /** The in-app rotation's saved loop (lib/rotation.js). */
  rotation?: { sequence?: string[]; [key: string]: unknown } | null
  /** The plates you own per unit: { [size]: pairs, _ts } (lib/plates.ts inventoryFor). */
  plates?: Partial<Record<WeightUnit, Record<string, unknown>>>
  /** An exercise's own loading, stamped: { kind, _ts }, or the bare kind of the first builds (lib/plates.ts loadKindOf). */
  loadKind?: Record<string, { kind?: string | null; _ts?: number } | string | null>
  /** What a dumbbell exercise's weight means by default, stamped: { mode, _ts } (lib/dumbbells.ts dbLoadOf). */
  dbLoad?: Record<string, { mode?: string | null; _ts?: number } | string | null>
  /** The dumbbells you own per unit, and the "none at all" switch (lib/dumbbells.ts dumbbellsOf). */
  dumbbells?: Partial<Record<WeightUnit, { weights?: unknown; _ts?: number }>> & { none?: { on?: boolean; _ts?: number } }
  /** A machine's own weight stack per exercise, in the unit it was typed in (lib/dumbbells.ts stackOf). */
  stackWeights?: Record<string, { unit?: string; weights?: unknown; _ts?: number }>
  /** Exercises merged into another (lib/exercise-merge.js): by id, where each went. */
  exMerged?: Record<string, { into?: string; [key: string]: unknown } | null>
  /** The streak celebration already shown (lib/streak.ts streakCelebration). */
  streakSeen?: { badge?: number; wk?: ISODate | null } | null
  /** The confirmed working weight per exercise id, the fallback with no session to read (lib/history/build-sets.ts). */
  exWeights?: Record<string, { w?: number | null; [key: string]: unknown } | undefined>
  /** Weigh-ins, oldest first (lib/history/volume.ts lastBW). */
  bodyweight?: { d?: ISODate; w?: number | null; [key: string]: unknown }[]
  /** "Last time means": 'any' reads the last session in any workout (lib/history/lookups.ts lastAcrossRoutines). */
  lastFrom?: string
  /** What a newly added exercise starts with (lib/history/new-exercise.ts newExDefaultsOf). */
  newExDefaults?: { sets?: unknown; reps?: unknown; sec?: unknown; [key: string]: unknown } | null
  /** The standing note per exercise id (exNoteFor). */
  exNotes?: Record<string, string | undefined>
  /** The effort scale logged: 'rir', 'rpe' or 'none' (lib/history/effort.ts effortOf). */
  effort?: string
  /** Before `effort`: the RIR column on or off. */
  showRir?: boolean
  /** Rate warm-ups too (#1374); on unless false. */
  warmupEffort?: boolean
  /** Count warm-ups in volume (#719). */
  volumeWarmups?: boolean
  [key: string]: unknown
}
