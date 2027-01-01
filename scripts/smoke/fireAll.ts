// 全効果エントリの火入れ（part190 と scripts/audit-immunity.ts の共通部）
//
// `npm run coverage:effects` が「**カードデータに書いてあるのに一度も発火していない**」と
// 報告する効果エントリを、まとめて潰すためのドライバ。
//
// **1枚ずつ挙動を検証するテストではない**（それは他のパートの仕事）。
// ここが見るのは「どのカードの、どの効果エントリも、**現実的な盤面で例外を出さずに解決しきる**」こと:
//   - 例外が出ない
//   - 選択待ち（pendingChoice）が残らない
//   - カードの総数が変わらない（保存則）
// カバレッジの穴を埋めるついでに、めったに触られないカードのクラッシュを拾う網になる。
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { nexusInstances } from "../../shared/rules/grandwalker"
import {
    autoPickTarget,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    fireStepTriggers,
    effectiveBp,
    effectSources,
    spiritHasKeyword,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { fireTrigger, fireSummonTrigger, fireFieldEventTriggers, fireBattleWonTriggers, resolveMagic, resolveAction } from "../../server/src/logic/EffectModules"
import { matchesPick } from "../../shared/rules/cardPick"
import { grantedTargetKinds } from "../../shared/rules/targetKindsGrant"
import { continueExtraStepAfterAttack } from "../../server/src/logic/PhaseManager"
import { tegamotoLifeDamageGuardDecision } from "../../server/src/logic/tegamotoLifeGuard"
import { keywordActivatedHandItems } from "../../server/src/logic/handFreeSummon"
import { collectNormalBattleOpponentLeftTriggers } from "../../server/src/logic/battleOutcomeTriggers"
import { resolveFunsai } from "../../server/src/logic/keywords/funsai"
import { activateBurstCard, fireEventBursts } from "../../server/src/logic/keywords/burst"
import { resolveBattle, resolveLifeDamage } from "../../server/src/logic/battleResolve"
import { attachBrave } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { millDeck } from "../../server/src/logic/zones/mill"
import { summonConditionMet, summonDenial } from "../../server/src/logic/summonGate"
import { accelNeedsCostDenial } from "../../shared/rules/accelUse"
import { trashCardCostAs, zoneCardCostAs } from "../../shared/cost"
import { activeConstraints, battleLockedByConstraint, opponentCantReturnFromTrashToHand, battlers, hasBounceImmunity, hasDestroyImmunity, hasGlobalConstraint, hasMagicImmunity, hostsOf, instHasColor, lifeDamageLimit, lifeLossAllowed, matchesBraveCondition, matchesFamilyFilter, matchesTarget, spiritHasFamily } from "../../shared/rules"
import { deckCopyLimit } from "../../shared/deckLimit"
import { canBlock } from "../../shared/block"
import { cardMatchesSummonPick } from "../../shared/rules/level"
import { effectiveCost } from "../../server/src/logic/RuleValidator"
import { countCards } from "./countCards"
import { matchDateFor } from "./matchDateFor"
import { BUNSHIN_CARD_ID } from "../../server/src/logic/keywords/bunshin"
import { ULTIMATE_SUBJECT_EVENTS } from "../../server/src/logic/fieldEventTriggers"
import { loadAllCards } from "../../data/loadCards"
import { KEYWORDS } from "../../shared/rules"
import type { CardData, DestroyContext, EffectDef, FieldEvent, Phase, ResolvedTargetFilter, SelfRelativeBpFilter, TargetFilter, TriggerEvent } from "../../server/src/type"

export const CARDS = loadAllCards() as unknown as CardData[]
const PHASES: Phase[] = ["start", "core", "draw", "refresh", "main", "attack", "end"]

// 盤面を作るときの脇役。**実データから決定的に選ぶ**（cardIdの直書きは過去にIDズレ事故があるため）。
function hasSelfSoulCoreCond(cond: unknown): boolean {
    return typeof cond === "object" && cond !== null && "selfHasSoulCore" in cond
}

function actionUsesSelfSoulCore(action: unknown): boolean {
    const json = JSON.stringify(action ?? {})
    return json.includes('"type":"moveSoulCore"') && json.includes('"from":"self"')
}

function withSoulCoreOn<T>(s: GameState, inst: ReturnType<typeof createInstance>, fn: () => T): T {
    const p1 = s.players.p1
    const prevSoulCore = p1.soulCore
    const prevCores = inst.cores
    if (inst.cores < 1) inst.cores = 1
    p1.soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    try {
        return fn()
    } finally {
        for (const u of [...p1.field.spirits, ...p1.field.ultimates, ...nexusInstances(p1)]) delete u.soulCoreOn
        p1.soulCore = prevSoulCore
        if (prevSoulCore?.zone === "instance") {
            const orig = [...p1.field.spirits, ...p1.field.ultimates, ...nexusInstances(p1)].find((u) => u.instanceId === prevSoulCore.instanceId)
            if (orig) orig.soulCoreOn = true
        }
        inst.cores = prevCores
    }
}

// エントリの levels に現在Lvが入っていないとき、そのLvのコア数に合わせる（戻り値は元の値）
// 盤面は最高Lvで置くので、Lv1限定などのエントリは合わせないと一度も有効にならない
function coresForLevels(card: CardData, inst: ReturnType<typeof createInstance>, levels: number[] | null | undefined): number {
    const prev = inst.cores
    if (Array.isArray(levels) && levels.length > 0 && !levels.includes(currentLevel(inst).level)) {
        const row = card.levels.find((lv) => levels.includes(lv.level))
        if (row) inst.cores = row.cores
    }
    return prev
}

// 色ごとに「効果の記述を持たないスピリット」を1枚ずつ拾う
const VANILLA_BY_COLOR = new Map<string, CardData>()
for (const c of CARDS) {
    if (c.type !== "spirit") continue
    if ((c.effects ?? []).length > 0) continue
    for (const col of c.colors) if (!VANILLA_BY_COLOR.has(col)) VANILLA_BY_COLOR.set(col, c)
}
const HELPERS = [...VANILLA_BY_COLOR.values()]
// コスト2以下の駒（「コスト2以下のスピリットがアタックしても〜」のようなコスト条件のため。
// 色ごとのバニラだけではコストが偏り、maxCost 指定の効果が一度も通らないことがある）
const LOW_COST = CARDS.find(
    (c) => c.type === "spirit" && (c.effects ?? []).length === 0 && (c.cost ?? 99) <= 2,
)
// Uトリガーのヒット用の駒：印刷コスト最小の効果なしカード。
// 相手のデッキの上に置けば、コスト2以上のどのアルティメットでもヒットする（判定は印刷コストの比較）
const CHEAPEST_VANILLA = CARDS.filter((c) => (c.effects ?? []).length === 0).reduce<CardData | null>(
    (best, c) => (best === null || (c.cost ?? 99) < (best.cost ?? 99) ? c : best),
    null,
)
// 効果の中に書かれた Uトリガーの最大の置く枚数（ヒット効果まで通すには、置く札すべてがヒットする必要がある）
function maxUTriggerCount(node: unknown): number {
    if (Array.isArray(node)) return node.reduce((m, v) => Math.max(m, maxUTriggerCount(v)), 0)
    if (node === null || typeof node !== "object") return 0
    const obj = node as Record<string, unknown>
    let m = obj["type"] === "uTrigger" && typeof obj["count"] === "number" ? obj["count"] : 0
    for (const v of Object.values(obj)) m = Math.max(m, maxUTriggerCount(v))
    return m
}
// uTriggerGuard を実手順（相手のアルティメットがアタック時Uトリガーを撃ち、このカードが置かれる場面）で通すための駒
const U_TRIGGER_ULTIMATES = CARDS.filter(
    (c) =>
        c.type === "ultimate" &&
        (c.effects ?? []).some((e) => e.kind === "triggered" && e.trigger === "onAttack" && maxUTriggerCount(e.action) > 0),
)
// superArmor を実手順（相手の色付きマジックがこのスピリット／アルティメットを対象にする場面）で通すための色別マジック
type TargetMagic = { card: CardData; timing: "main" | "flash" }
function pickOpponentTargetMagics(targetKind: "spirit" | "ultimate"): Map<string, TargetMagic> {
    const out = new Map<string, TargetMagic>()
    const score = (e: EffectDef): number => {
        if (e.kind !== "magic" || (e.timing !== "main" && e.timing !== "flash")) return -1
        if (e.condition !== undefined) return -1
        const a = e.action
        if (
            a.type !== "destroy" &&
            a.type !== "return" &&
            a.type !== "exhaust" &&
            a.type !== "removeCores" &&
            a.type !== "bpMinus"
        ) {
            return -1
        }
        if ("side" in a && a.side === "own") return -1
        if ("nexus" in a && a.nexus === "only") return -1
        if ("nexusOnly" in a && a.nexusOnly === true) return -1
        if ("target" in a && a.target !== undefined && a.target !== "one" && a.target !== "all" && a.target !== "spread") return -1
        if (a.type === "removeCores" && a.from !== undefined && !a.from.includes("spirit") && !a.from.includes("field")) return -1
        const f = "filter" in a ? a.filter : undefined
        const kinds = f?.kinds
        if (targetKind === "ultimate") {
            if (!kinds || !kinds.includes("ultimate")) return -1
        } else {
            if (kinds && !kinds.includes("spirit")) return -1
        }
        const extraKeys = f ? Object.keys(f).filter((k) => k !== "kinds") : []
        if (extraKeys.some((k) => k !== "maxBp" && k !== "costMax")) return -1
        if (extraKeys.length > 0) return 1
        return 2
    }
    for (const minScore of [2, 1]) {
        for (const c of CARDS) {
            if (c.type !== "magic") continue
            if (c.colors.every((col) => out.has(col))) continue
            const m = (c.effects ?? []).find((e) => score(e) >= minScore)
            if (!m || m.kind !== "magic" || (m.timing !== "main" && m.timing !== "flash")) continue
            for (const col of c.colors) {
                if (!out.has(col)) out.set(col, { card: c, timing: m.timing })
            }
        }
    }
    return out
}
const OPPONENT_SPIRIT_MAGIC_BY_COLOR = pickOpponentTargetMagics("spirit")
const OPPONENT_ULTIMATE_MAGIC_BY_COLOR = pickOpponentTargetMagics("ultimate")
// bunsan を実手順（バトル中に相手1体を対象とするマジックカードを使用する場面）で通すための1体対象フラッシュマジック
const BUNSAN_TARGET_MAGIC = CARDS.find(
    (c) =>
        c.type === "magic" &&
        (c.effects ?? []).some((e) => {
            if (e.kind !== "magic" || e.timing !== "flash" || e.condition !== undefined) return false
            const a = e.action
            if (a.type !== "destroy" && a.type !== "return" && a.type !== "exhaust") return false
            if ("all" in a && a.all === true) return false
            if ("side" in a && a.side !== undefined) return false
            if ("anySide" in a && a.anySide === true) return false
            if ("nexus" in a && a.nexus !== undefined) return false
            if ("nexusOnly" in a && a.nexusOnly === true) return false
            if ("target" in a && a.target !== undefined) return false
            if ("countCounter" in a && a.countCounter !== undefined) return false
            if ("filter" in a && a.filter !== undefined) return false
            return a.count === 1
        }),
)
// kyoka を実手順（対応する種別のマジックを解決する場面）で通すための種別別マジック
const KYOKA_MAGIC_BY_KIND = new Map<string, TargetMagic>()
for (const c of CARDS) {
    if (c.type !== "magic") continue
    for (const e of c.effects ?? []) {
        if (e.kind !== "magic" || (e.timing !== "main" && e.timing !== "flash") || e.condition !== undefined) continue
        const a = e.action
        let k: string | null = null
        if (a.type === "destroy" && a.filter?.maxBp !== undefined && !("side" in a && a.side === "own")) k = "bpDestroy"
        else if (a.type === "bpMinus") k = "bpMinus"
        else if (a.type === "discard" && a.from === "deck" && a.side === "opponent") k = "deckMill"
        else if (a.type === "refresh" && !("target" in a && a.target === "self")) k = "refresh"
        else if (a.type === "removeCores" && a.side !== "own") k = "coreRemove"
        else if (a.type === "exhaust" && !("side" in a && a.side === "own")) k = "exhaust"
        if (k && !KYOKA_MAGIC_BY_KIND.has(k)) KYOKA_MAGIC_BY_KIND.set(k, { card: c, timing: e.timing })
    }
}
// uHand を実手順（手札のバーストがライフ減少等で発動する場面）で通すための色別バースト
const BURST_LIFE_DAMAGED_BY_COLOR = new Map<string, CardData>()
for (const c of CARDS) {
    if (!(c.effects ?? []).some((e) => e.kind === "burst" && e.event === "ownLifeDamaged")) continue
    for (const col of c.colors) {
        if (!BURST_LIFE_DAMAGED_BY_COLOR.has(col)) BURST_LIFE_DAMAGED_BY_COLOR.set(col, c)
    }
}
// フィールド全体の制約（globalConstraint）は種類ごとに読み出し関数が違うので、
// **カードデータに実在する type をすべて集めて**汎用判定 hasGlobalConstraint に通す。
// 読まなければ「盤面にあるのに一度も適用されていない」ままになる
const GLOBAL_CONSTRAINT_TYPES = new Set<string>()
for (const c of CARDS) {
    for (const e of (c.effects ?? []) as EffectDef[]) {
        if (e.kind === "globalConstraint") GLOBAL_CONSTRAINT_TYPES.add(e.constraint.type)
    }
}
// 手札・トラッシュに入れる種別ごとの1枚（効果を持たないものを優先し、無ければ先頭）
// 創界神ネクサスは「ネクサス」を対象にする効果を受けないので、脇役にすると効果が空振りする
const pickByType = (type: string): CardData => {
    const pool = CARDS.filter((c) => c.type === type && c.nexusKind !== "grandwalker")
    return pool.find((c) => (c.effects ?? []).length === 0) ?? pool[0]!
}
const FILLER = { spirit: pickByType("spirit"), nexus: pickByType("nexus"), magic: pickByType("magic") }

// 召喚の手続きでしか読まれない効果の読み出し用の候補（実データから決定的に選ぶ）。
// symbolWhenSummoning は「召喚するカード」がエントリの pick・minCost・team に合うときにだけ
// 軽減計算（shared/cost.ts の activeSummoningSymbolEffects）で読まれるので、
// エントリごとに合うカードを1枚ずつ拾って候補の集合にする
const SUMMON_COST_CANDIDATES: CardData[] = []
{
    const seen = new Set<string>()
    const add = (c: CardData | undefined): void => {
        if (c && !seen.has(c.cardId)) {
            seen.add(c.cardId)
            SUMMON_COST_CANDIDATES.push(c)
        }
    }
    for (const src of CARDS) {
        for (const e of (src.effects ?? []) as EffectDef[]) {
            if (e.kind !== "symbolWhenSummoning") continue
            add(
                CARDS.find(
                    (c) =>
                        (c.type === "spirit" || c.type === "brave" || c.type === "ultimate") &&
                        (e.minCost === undefined || c.cost >= e.minCost) &&
                        (e.team === undefined || (c.team ?? []).includes(e.team)) &&
                        // pick.cardType を書かないエントリはスピリットにしか効かない（cost.ts の読み出しと同じ）
                        (c.type === "spirit" || e.pick?.cardType !== undefined) &&
                        // 極軽減のみのカードは summoningSymbolBonus を呼ばない（shared/cost.ts）ため、色軽減を持つ候補を選ぶ
                        (c.reduction ?? []).some((r) => r !== "ultimate") &&
                        (e.pick === undefined || cardMatchesSummonPick(c, e.pick)),
                ),
            )
        }
    }
    // 保険：種別ごとの最高コストのカードも入れる
    for (const t of ["spirit", "brave", "ultimate"] as const) {
        add(CARDS.filter((c) => c.type === t).reduce<CardData | null>((best, c) => (best === null || c.cost > best.cost ? c : best), null) ?? undefined)
    }
}
// summonConditionIgnore の読み出し（summonConditionMet）は、召喚条件を持つカードを渡したときにだけ走る
const SUMMON_CONDITION_CARDS = CARDS.filter((c) => c.summonCondition !== undefined)
// summonNeedsCost は、そのカード自身を効果で召喚する可否判定（summonDenial）で読まれる
const SUMMON_NEEDS_COST_CARDS = CARDS.filter((c) => ((c.effects ?? []) as EffectDef[]).some((e) => e.kind === "summonNeedsCost"))
// accelNeedsCost は、そのカード自身の【アクセル】使用時の0コスト可否判定（accelNeedsCostDenial）で読まれる
const ACCEL_NEEDS_COST_CARDS = CARDS.filter((c) => ((c.effects ?? []) as EffectDef[]).some((e) => e.kind === "accelNeedsCost"))

// 効果の中に書かれた**系統名**をすべて集める（familyFilter / ownFamily / family …）。
// 「系統：殻虫のスピリット1体につき」のような条件は、盤面にその系統がいないと**一度も発火しない**。
// EffectDef は判別共用体で系統の書き場所が型ごとに散らばっているため、値として再帰的に拾う
function familiesIn(node: unknown, acc: Set<string>): void {
    if (Array.isArray(node)) {
        for (const v of node) familiesIn(v, acc)
        return
    }
    if (node === null || typeof node !== "object") return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (/family/i.test(k)) {
            if (typeof v === "string") acc.add(v)
            else if (Array.isArray(v)) for (const x of v) if (typeof x === "string") acc.add(x)
        }
        familiesIn(v, acc)
    }
}

// 効果の中に書かれた**キーワード条件**を集める（keywordFilter / winnerKeywordFilter）。
// familiesIn と同じ理由で値として拾う
function keywordsIn(node: unknown, acc: Set<string>): void {
    if (Array.isArray(node)) {
        for (const v of node) keywordsIn(v, acc)
        return
    }
    if (node === null || typeof node !== "object") return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        const kv = /keywordfilter$/i.test(k) ? v : /^(subject|partner)?[fF]ilter$/.test(k) ? (v as Record<string, unknown> | null)?.["keyword"] : undefined
        if (typeof kv === "string") acc.add(kv)
        else if (Array.isArray(kv)) for (const x of kv) if (typeof x === "string") acc.add(x)
        keywordsIn(v, acc)
    }
}

// 効果の中に書かれた**カード名の条件**を集める（winnerNameContains 等）
function namesIn(node: unknown, acc: Set<string>): void {
    if (Array.isArray(node)) {
        for (const v of node) namesIn(v, acc)
        return
    }
    if (node === null || typeof node !== "object") return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (/namecontains$|^winnername$/i.test(k)) {
            if (typeof v === "string") acc.add(v)
            else if (Array.isArray(v)) for (const x of v) if (typeof x === "string") acc.add(x)
        }
        namesIn(v, acc)
    }
}

function put(s: GameState, pid: PlayerId, card: CardData, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    // 分身スピリットには必ず裏向きの元のカードがある（場を離れるとトラッシュへ行くのは元のカード）
    if (card.cardId === BUNSHIN_CARD_ID) inst.bunshinOf = FILLER.spirit.cardId
    s.players[pid].field.spirits.push(inst)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, card: CardData, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    placeNexusOnField(s.players[pid], inst)
    return inst
}
function putUltimate(s: GameState, pid: PlayerId, card: CardData, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}
// 【合体時】の前提を組む：ブレイヴを1枚合体させ、後始末の関数を返す（既に合体していれば何もしない）
function combineWithBrave(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): () => void {
    if (inst.braveRefs?.length) return () => {}
    const br = CARDS.find((c) => c.type === "brave")
    if (!br) return () => {}
    const brInst = createInstance(br.cardId, s.turn, 0)
    brInst.braveCombined = true
    s.players[pid].field.combinedBraves.push(brInst)
    const savedBraveRefs = inst.braveRefs
    inst.braveRefs = [{ slot: "single", instanceId: brInst.instanceId }]
    return () => {
        if (savedBraveRefs === undefined) delete inst.braveRefs
        else inst.braveRefs = savedBraveRefs
        const zone = s.players[pid].field.combinedBraves
        const idx = zone.findIndex((x) => x.instanceId === brInst.instanceId)
        if (idx >= 0) zone.splice(idx, 1)
    }
}
// 条件の中の ownSpiritMatches（allOf の中も含む）をすべて拾う
function ownSpiritMatchFilters(cond: unknown, acc: Record<string, unknown>[] = []): Record<string, unknown>[] {
    if (Array.isArray(cond)) {
        for (const v of cond) ownSpiritMatchFilters(v, acc)
        return acc
    }
    if (cond === null || typeof cond !== "object") return acc
    for (const [k, v] of Object.entries(cond as Record<string, unknown>)) {
        if (k === "ownSpiritMatches" && v !== null && typeof v === "object") acc.push(v as Record<string, unknown>)
        else ownSpiritMatchFilters(v, acc)
    }
    return acc
}
// ownSpiritMatches の前提を組む：合う自分のスピリットがいなければ実データから置き、
// combined 指定があれば合体させる。後始末の関数を返す
function satisfyOwnSpiritMatches(s: GameState, cond: unknown): () => void {
    const p1 = s.players.p1
    const cleanups: (() => void)[] = []
    for (const f of ownSpiritMatchFilters(cond)) {
        const kinds = (f["kinds"] as string[] | undefined) ?? ["spirit"]
        const pool = [...p1.field.spirits, ...p1.field.ultimates]
        if (pool.some((inst) => matchesTarget(s, "p1", inst, f as never))) continue
        const cand = CARDS.find((c) => {
            if (!kinds.includes(c.type)) return false
            if (typeof f["nameIs"] === "string" && c.name !== f["nameIs"]) return false
            if (typeof f["nameContains"] === "string" && !c.name.includes(f["nameContains"])) return false
            if (f["family"] !== undefined && ![f["family"]].flat().some((fam) => (c.family ?? []).includes(fam as never))) return false
            if (f["color"] !== undefined && ![f["color"]].flat().some((col) => c.colors.includes(col as never))) return false
            return true
        })
        if (!cand) continue
        const inst = cand.type === "ultimate" ? putUltimate(s, "p1", cand, maxCores(cand)) : put(s, "p1", cand, maxCores(cand))
        const zone = cand.type === "ultimate" ? p1.field.ultimates : p1.field.spirits
        cleanups.push(() => {
            const idx = zone.findIndex((x) => x.instanceId === inst.instanceId)
            if (idx >= 0) zone.splice(idx, 1)
        })
        if (f["combined"] === true) cleanups.push(combineWithBrave(s, "p1", inst))
    }
    return () => {
        for (const fn of cleanups.reverse()) fn()
    }
}
// そのカードの最高レベルに必要なコア数
// 盤面の p1 のスピリット／アルティメットから合体条件を満たすものを選ぶ（合体先は盤面を作るときに ensureBraveHost が置く）
function braveHostFor(s: GameState, braveInstanceId: string, braveCardId: string): ReturnType<typeof createInstance> | undefined {
    const pool = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates]
    return pool.find((sp) => sp.instanceId !== braveInstanceId && matchesBraveCondition(s, "p1", sp, braveCardId))
}
// テスト対象がブレイヴなら、合体条件を満たすスピリット／アルティメットを p1 に1体置く（盤面を作るとき＝カードの総数を数える前）。
// まず効果なしのバニラから探し、無ければ効果ありのスピリット、さらにアルティメットへフォールバックする
function ensureBraveHost(s: GameState, braveCardId: string): void {
    const pool = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates]
    if (pool.some((sp) => matchesBraveCondition(s, "p1", sp, braveCardId))) return
    for (const vanillaOnly of [true, false]) {
        for (const c of CARDS) {
            if (c.type !== "spirit" || c.levels.length === 0) continue
            if (vanillaOnly && (c.effects ?? []).length > 0) continue
            const inst = put(s, "p1", c, maxCores(c))
            if (matchesBraveCondition(s, "p1", inst, braveCardId)) return
            s.players.p1.field.spirits.pop()
        }
    }
    for (const c of CARDS) {
        if (c.type !== "ultimate" || c.levels.length === 0) continue
        const inst = putUltimate(s, "p1", c, maxCores(c))
        if (matchesBraveCondition(s, "p1", inst, braveCardId)) return
        s.players.p1.field.ultimates.pop()
    }
}
const maxCores = (card: CardData): number =>
    (card.levels ?? []).reduce((max, lv) => Math.max(max, lv.cores), 1)

// カードの総数（保存則の検査用）。数え方は countCards（fuzz と共通）に揃える
const totalCards = countCards

// 立っている選択待ちを候補の先頭で解消する（非対話モードでも一部の効果は選択を立てる）
export function drain(s: GameState, onPending?: (s: GameState) => void): boolean {
    for (let i = 0; i < 40; i++) {
        if (!s.pendingChoice || s.winner) return true
        const pending = s.pendingChoice
        onPending?.(s)
        const response: Record<string, unknown> = { type: "resolveChoice" }
        if (pending.orderPick) response["order"] = [...pending.orderPick.keys]
        else if (pending.kind === "target") response["instanceId"] = autoPickTarget(pending)
        else if (pending.kind === "option") response["option"] = pending.options?.[0]
        else response["cardIndex"] = pending.cardIndices?.[0]
        const before = pending
        handleAction(s, pending.pid, response as never)
        if (s.pendingChoice === before) return false
    }
    return false
}

// 「現実的で、条件が通りやすい」盤面を作る。テスト対象のカードは p1 のフィールド（またはネクサス帯）に置く
export function buildBoard(testCard: CardData): {
    s: GameState
    selfInst: ReturnType<typeof createInstance> | null
} {
    const s: GameState = createGame(
        `cov-${testCard.cardId}`,
        { p1: "アキラ", p2: "ユウキ" },
        { p1: "red", p2: "blue" },
    )
    runTurnStart(s)
    s.matchDate = matchDateFor(testCard.effects) ?? s.matchDate
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.trashCores = 6
        p.life = 5
        // 手札・トラッシュに種別ひととおり（回収・破棄・召喚系が空振りしないように）
        p.hand.push(FILLER.spirit.cardId, FILLER.nexus.cardId, FILLER.magic.cardId)
        p.trashCards.push(FILLER.spirit.cardId, FILLER.nexus.cardId, FILLER.magic.cardId)
        // 脇役スピリットを色違いで並べる（色・系統・コストの条件が通りやすくなる）
        for (const h of HELPERS) put(s, pid, h, maxCores(h))
        putNexus(s, pid, FILLER.nexus, 3)
    }
    // テスト対象が Uトリガーを持つなら、相手のデッキの上にヒットする駒を置く
    // （デッキの並びは createGame の初期デッキ任せだと、ヒットするかどうかがカードごとに運になる）
    const uTriggerCount = maxUTriggerCount(testCard.effects ?? [])
    if (uTriggerCount > 0 && CHEAPEST_VANILLA) {
        for (let i = 0; i < uTriggerCount; i++) s.players.p2.deck.unshift(CHEAPEST_VANILLA.cardId)
    }
    if (testCard.type === "brave") ensureBraveHost(s, testCard.cardId)
    // トリガーカウンターのマジックは相手アルティメットのアタックに対して使うので、p2 にアルティメットを1体置いておく
    if (testCard.type === "magic" && (testCard.effects ?? []).some((e) => e.kind === "magic" && e.timing === "triggerCounter")) {
        const ult = CARDS.find((c) => c.type === "ultimate")
        if (ult && s.players.p2.field.ultimates.length === 0) putUltimate(s, "p2", ult, maxCores(ult))
    }
    // テスト対象が**系統を条件にしている**なら、その系統を持つスピリットを両陣営に置く。
    // これが無いと「系統：〇〇のスピリット」を見る効果は永久に発火しない（殻虫・剣獣・天霊…）
    const families = new Set<string>()
    familiesIn(testCard.effects ?? [], families)
    for (const fam of families) {
        const helper = CARDS.find(
            (c) => c.type === "spirit" && (c.family ?? []).includes(fam) && c.cardId !== testCard.cardId,
        )
        if (!helper) continue
        for (const pid of ["p1", "p2"] as PlayerId[]) put(s, pid, helper, maxCores(helper))
    }
    // テスト対象が**キーワードを条件にしている**なら、そのキーワードを持つスピリットも置く
    // （【粉砕】【暴風】【不死】…。主体がそのキーワードを持たないと誘発条件が通らない）
    const keywords = new Set<string>()
    keywordsIn(testCard.effects ?? [], keywords)
    for (const kw of keywords) {
        const helper = CARDS.find(
            (c) =>
                c.type === "spirit" &&
                c.cardId !== testCard.cardId &&
                (c.effects ?? []).some((e) => e.kind === "keyword" && e.keyword === kw),
        )
        if (!helper) continue
        for (const pid of ["p1", "p2"] as PlayerId[]) put(s, pid, helper, maxCores(helper))
    }
    // 「**〇〇がバトルに勝ったとき**」のような**名前条件**があれば、その名前のカードも置く
    // （神機レーヴァテインは「巨神機トール」が勝たないと発揮しない。自分を勝者にしても通らない）
    const names = new Set<string>()
    namesIn(testCard.effects ?? [], names)
    for (const nm of names) {
        // ネクサスをスピリット化して効果を止めるカード（BS13-048）を脇役にすると盤面全体が止まるので避ける
        const helper =
            CARDS.find(
                (c) => c.type === "spirit" && c.name.includes(nm) && !(c.effects ?? []).some((e) => e.kind === "nexusAsSpiritDuringAttackStep"),
            )
        if (!helper) continue
        for (const pid of ["p1", "p2"] as PlayerId[]) put(s, pid, helper, maxCores(helper))
    }
    // コスト2以下の個体も置く（maxCost 指定の効果のため）
    if (LOW_COST) for (const pid of ["p1", "p2"] as PlayerId[]) put(s, pid, LOW_COST, maxCores(LOW_COST))
    // **Lv1 の個体も**1体ずつ置く（「Lv1のスピリットは〜」のようなレベル条件のため。
    // 他の脇役は最高Lvで置いているので、Lv1 を見る効果はそれだけでは通らない）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const low = HELPERS[0]
        if (low) put(s, pid, low, 1)
    }
    // 疲労状態のものも1体ずつ作る（「疲労状態の〜」「回復させる」が空振りしないように）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const first = s.players[pid].field.spirits[0]
        if (first) first.isRested = true
    }
    let selfInst: ReturnType<typeof createInstance> | null = null
    // ブレイヴはスピリット状態で置く（『このブレイヴの召喚時』など）。【合体時】は fireAll が合体させてから撃つ
    if (testCard.type === "spirit" || testCard.type === "brave") selfInst = put(s, "p1", testCard, maxCores(testCard))
    else if (testCard.type === "nexus") selfInst = putNexus(s, "p1", testCard, maxCores(testCard))
    else if (testCard.type === "ultimate") selfInst = putUltimate(s, "p1", testCard, maxCores(testCard))
    ensureFieldEventHelpers(s, testCard, selfInst)
    ensureTriggeredHelpers(s, testCard, selfInst)
    // 【封印】系：condition.soulCoreIn（自分のライフ）を持つカードは、ソウルコアをライフに置いた盤面にする。
    // 置かないと封印中の継続効果・誘発がどれも発火しない
    const effectsJson = JSON.stringify(testCard.effects ?? [])
    if (effectsJson.includes('"soulCoreIn":{"whose":"own","zone":"life"}')) {
        s.players.p1.soulCore = { zone: "life" }
    }
    // 手元を参照する効果（手元にある間・手元の枚数カウンタ・手元のシンボル等）は、手元に駒を仕込む。
    // 自分自身が手元で効く形はテスト対象のコピーを、枚数カウンタは条件に合うカードを置く
    if (effectsJson.includes("whileInTegamoto") || effectsJson.includes("tegamotoLifeDamageGuard") || effectsJson.includes("tegamotoSymbolAsField")) {
        s.players.p1.tegamoto.push(testCard.cardId)
    }
    if (effectsJson.includes("ownTegamotoCards")) {
        // 色指定のカウンタもあるので、色ごとにアクセル持ちを2枚ずつ仕込む
        for (const col of ["red", "purple", "green", "white", "yellow", "blue"] as const) {
            const accel = CARDS.find(
                (c) =>
                    c.type === "spirit" &&
                    c.cardId !== testCard.cardId &&
                    c.colors.includes(col) &&
                    (c.effects ?? []).some((e) => e.kind === "handActivated" && "pay" in e.cost),
            )
            if (accel) s.players.p1.tegamoto.push(accel.cardId, accel.cardId)
        }
    }
    refreshLevelAsOverrides(s)
    return { s, selfInst }
}

// 指定スピリットに合体できるブレイヴを盤面（スピリット状態）に1体用意する（attach なら即合体）
function ensureBraveForSpirit(
    s: GameState,
    pid: PlayerId,
    host: ReturnType<typeof createInstance>,
    attach: boolean,
): ReturnType<typeof createInstance> | null {
    for (const c of CARDS) {
        if (c.type !== "brave" || !matchesBraveCondition(s, pid, host, c.cardId)) continue
        const b = put(s, pid, c, maxCores(c))
        if (attach) attachBrave(s, pid, host, b)
        return b
    }
    return null
}

// 合体していないブレイヴで host の合体条件を満たすもの（無ければ null）
function spareBraveFor(s: GameState, host: ReturnType<typeof createInstance>): ReturnType<typeof createInstance> | null {
    return s.players.p1.field.spirits.find((sp) => sp.instanceId !== host.instanceId && getCard(sp.cardId).type === "brave" && matchesBraveCondition(s, "p1", host, sp.cardId)) ?? null
}

// whileCombined の効果を撃てるよう、host に合体できるブレイヴを場に1枚置いておく（既にあれば置かない）
function ensureSpareBrave(s: GameState, host: ReturnType<typeof createInstance>): void {
    if (spareBraveFor(s, host) === null) ensureBraveForSpirit(s, "p1", host, false)
}

// TargetFilter を満たすスピリット／アルティメットを pid 側に1体用意する（既にあれば何もしない）
function ensureMatchingUnit(
    s: GameState,
    pid: PlayerId,
    filter: ResolvedTargetFilter | SelfRelativeBpFilter,
    defaultKinds: ("spirit" | "ultimate")[],
    selfId: string | undefined,
): void {
    // bunshin は発火時に一時フラグで満たせるため新規配置は不要
    if (filter.bunshin) return
    const allUnits = () => [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates]
    if (allUnits().some((u) => matchesTarget(s, pid, u, filter, selfId))) return
    const kinds = (filter.kinds ?? defaultKinds).filter((k): k is "spirit" | "ultimate" => k === "spirit" || k === "ultimate")
    const wantKinds = kinds.length > 0 ? kinds : defaultKinds
    const preferLowCore = filter.maxBp !== undefined || (Array.isArray(filter.level) && filter.level.includes(1))
    for (const c of CARDS) {
        if (!wantKinds.includes(c.type as "spirit" | "ultimate")) continue
        if (filter.color !== undefined) {
            const wantCols = Array.isArray(filter.color) ? filter.color : [filter.color]
            if (!wantCols.some((col) => c.colors.includes(col))) continue
        }
        if (filter.nameContains !== undefined) {
            const wantNames = Array.isArray(filter.nameContains) ? filter.nameContains : [filter.nameContains]
            if (!wantNames.some((nm) => c.name.includes(nm))) continue
        }
        if (filter.family !== undefined) {
            const wantFams = Array.isArray(filter.family) ? filter.family : [filter.family]
            if (!wantFams.some((f) => (c.family ?? []).includes(f))) continue
        }
        if (filter.hasBurst !== undefined) {
            const has = (c.effects ?? []).some((e) => e.kind === "burst")
            if (has !== filter.hasBurst) continue
        }
        if (filter.cost !== undefined) {
            if (typeof filter.cost === "number" && c.cost !== filter.cost) continue
            if (typeof filter.cost === "object") {
                if (filter.cost.min !== undefined && (c.cost ?? -1) < filter.cost.min) continue
                if (filter.cost.max !== undefined && (c.cost ?? 999) > filter.cost.max) continue
            }
        }
        const coreTrials = preferLowCore ? [1, maxCores(c)] : [maxCores(c), 1]
        for (const cores of coreTrials) {
            const inst = c.type === "ultimate" ? putUltimate(s, pid, c, cores) : put(s, pid, c, cores)
            let attachedBrave: ReturnType<typeof createInstance> | null = null
            if (filter.combined === true && c.type === "spirit") {
                attachedBrave = ensureBraveForSpirit(s, pid, inst, true)
            }
            if (matchesTarget(s, pid, inst, filter, selfId)) return
            // 不一致なら巻き戻す（合体させたブレイヴも外して盤面から除く）
            if (attachedBrave) {
                const bi = s.players[pid].field.combinedBraves.findIndex((x) => x.instanceId === attachedBrave!.instanceId)
                if (bi >= 0) s.players[pid].field.combinedBraves.splice(bi, 1)
            }
            if (c.type === "ultimate") s.players[pid].field.ultimates.pop()
            else s.players[pid].field.spirits.pop()
        }
    }
}

// fieldEvent エントリの subjectFilter / partnerFilter / whileCombined を満たす駒を盤面作成時に並べておく
function ensureFieldEventHelpers(s: GameState, testCard: CardData, selfInst: ReturnType<typeof createInstance> | null): void {
    const feEntries = (testCard.effects ?? []).filter((e): e is Extract<EffectDef, { kind: "fieldEvent" }> => e.kind === "fieldEvent")
    if (feEntries.length === 0) return
    if ((testCard.type === "spirit" || testCard.type === "ultimate") && selfInst && feEntries.some((e) => e.whileCombined)) ensureSpareBrave(s, selfInst)
    for (const e of feEntries) {
        const subjectPid: PlayerId = e.subjectSide === "opponent" || e.event.startsWith("opponent") ? "p2" : "p1"
        const defaultKinds: ("spirit" | "ultimate")[] = ULTIMATE_SUBJECT_EVENTS.has(e.event) ? ["ultimate"] : ["spirit"]
        if (e.subjectFilter) {
            ensureMatchingUnit(s, subjectPid, e.subjectFilter, defaultKinds, selfInst?.instanceId)
        } else if (ULTIMATE_SUBJECT_EVENTS.has(e.event) && s.players[subjectPid].field.ultimates.length === 0) {
            const ult = CARDS.find((c) => c.type === "ultimate")
            if (ult) putUltimate(s, subjectPid, ult, maxCores(ult))
        }
        if (e.partnerFilter) {
            const { maxBp, ...rest } = e.partnerFilter
            const pf: ResolvedTargetFilter = maxBp === "subjectBp" ? rest : e.partnerFilter
            ensureMatchingUnit(s, "p2", pf, ["spirit"], selfInst?.instanceId)
        }
    }
}

// triggered エントリの whileCombined / ownSpiritMatches / battleOpponentMatches を満たす駒を盤面作成時に並べておく
function ensureTriggeredHelpers(s: GameState, testCard: CardData, selfInst: ReturnType<typeof createInstance> | null): void {
    const trigEntries = (testCard.effects ?? []).filter((e): e is Extract<EffectDef, { kind: "triggered" }> => e.kind === "triggered")
    if (trigEntries.length === 0) return
    if ((testCard.type === "spirit" || testCard.type === "ultimate") && selfInst && trigEntries.some((e) => e.whileCombined)) ensureSpareBrave(s, selfInst)
    for (const e of trigEntries) {
        const cond = e.condition
        if (!cond || typeof cond !== "object") continue
        if ("ownSpiritMatches" in cond) ensureMatchingUnit(s, "p1", cond.ownSpiritMatches, ["spirit"], selfInst?.instanceId)
        if ("battleOpponentMatches" in cond) ensureMatchingUnit(s, "p2", cond.battleOpponentMatches, ["spirit"], selfInst?.instanceId)
    }
}

// フィールド誘発の**主体**（「自分のスピリットが召喚されたとき」の、その召喚されたスピリット）を選ぶ。
// エントリの subjectFilter（fieldEvent）か、直下の familyFilter / keywordFilter を満たす駒を盤面から探す（無ければ null）
export function pickSubject(s: GameState, cond: Record<string, unknown>): ReturnType<typeof createInstance> | null {
    const sf = (cond["subjectFilter"] ?? {}) as Record<string, unknown>
    const fam = sf["family"] ?? cond["familyFilter"]
    const kw = sf["keyword"] ?? cond["keywordFilter"]
    if (fam === undefined && kw === undefined) return null
    const wantFams = typeof fam === "string" ? [fam] : Array.isArray(fam) ? (fam as string[]) : []
    const wantKws = typeof kw === "string" ? [kw] : Array.isArray(kw) ? (kw as string[]) : []
    for (const inst of s.players.p1.field.spirits) {
        const card = getCard(inst.cardId)
        const famOk = wantFams.length === 0 || wantFams.some((f) => (card.family ?? []).includes(f))
        const kwOk =
            wantKws.length === 0 ||
            wantKws.some((k) => spiritHasKeyword(s, "p1", inst, k as never))
        if (famOk && kwOk) return inst
    }
    return null
}

// バトル勝利誘発の**勝者**を選ぶ（winnerNameContains / winnerFamilyFilter / winnerKeywordFilter）
function pickWinner(s: GameState, cond: Record<string, unknown>): ReturnType<typeof createInstance> | null {
    const nm = cond["winnerNameContains"] ?? cond["winnerName"]
    const fam = cond["winnerFamilyFilter"]
    const kw = cond["winnerKeywordFilter"]
    if (nm === undefined && fam === undefined && kw === undefined) return null
    const wantFams = typeof fam === "string" ? [fam] : Array.isArray(fam) ? (fam as string[]) : []
    const wantKws = typeof kw === "string" ? [kw] : Array.isArray(kw) ? (kw as string[]) : []
    for (const inst of s.players.p1.field.spirits) {
        const card = getCard(inst.cardId)
        if (typeof nm === "string" && !card.name.includes(nm)) continue
        if (wantFams.length > 0 && !wantFams.some((f) => (card.family ?? []).includes(f))) continue
        if (wantKws.length > 0 && !wantKws.some((k) => spiritHasKeyword(s, "p1", inst, k as never))) continue
        return inst
    }
    return null
}

// バトルを成立させる（バトル関連の誘発・継続効果のため）。
// メイン効果で自分のスピリットが全滅するマジック（BS32-074：好きなだけ破壊）では、
// 続くフラッシュでアタッカーにできる個体が残っていないので、バトルを立てずに撃つ
function setBattle(s: GameState, attacker: string | null, blocker: string | null): void {
    s.battle = attacker === null ? null : { attackerInstanceId: attacker, blockerInstanceId: blocker, directed: false }
}

// 継続効果は「読まれた時点」で計測されるので、盤面を一通り読む
function readContinuousEffects(s: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        // アルティメットも個体として読む（【超装甲】などのキーワードや、アルティメットを対象に取る継続効果のため）
        for (const inst of [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates]) {
            effectiveBp(s, pid, inst)
            activeConstraints(s, pid, inst)
            const defender: PlayerId = pid === "p1" ? "p2" : "p1"
            lifeDamageLimit(s, defender, inst)
            lifeLossAllowed(s, { pid: defender, amount: 1, cause: "effect", actorPid: pid, sourceType: "spirit", sourceInstance: inst })
            for (const kw of Object.keys(KEYWORDS)) spiritHasKeyword(s, pid, inst, kw as never)
            for (const col of ["red", "purple", "green", "white", "yellow", "blue"] as const) instHasColor(inst, col)
        }
        effectSources(s, pid)
        for (const cardId of s.players[pid].hand) effectiveCost(s, pid, getCard(cardId))
    }
    // フィールド全体の制約（globalConstraint）を種類ごとに読む
    for (const t of GLOBAL_CONSTRAINT_TYPES) hasGlobalConstraint(s, t as never)
    opponentCantReturnFromTrashToHand(s, "p1")
    opponentCantReturnFromTrashToHand(s, "p2")
    // ブロック可否（constraint 系の読み出し）。**全組み合わせ**で読む：
    // 「Lv1のスピリットにブロックされない」のような条件は、攻撃側・ブロック側の
    // 組み合わせ次第でしか通らない（先頭同士だけでは一度も適用されない）
    for (const a of battlers(s.players.p1)) {
        for (const b of battlers(s.players.p2)) canBlock(s, "p2", b, "p1", a)
    }
    for (const a of battlers(s.players.p2)) {
        for (const b of battlers(s.players.p1)) canBlock(s, "p1", b, "p2", a)
    }
}

// 召喚の手続きでしか読まれない効果の読み出し。テスト対象は召喚を通さず場に置かれているので、
// 召喚の判定・軽減計算をここで明示的に読む（呼び出し側で自分のターン・メインステップに合わせる）
function readSummonPathEffects(s: GameState): void {
    // symbolWhenSummoning：候補を「召喚するカード」として軽減計算を読む
    for (const cand of SUMMON_COST_CANDIDATES) effectiveCost(s, "p1", cand)
    // summonConditionIgnore：召喚条件を持つカードの条件判定を読む（通常の召喚とバースト経由の両方）
    for (const c of SUMMON_CONDITION_CARDS) {
        summonConditionMet(s, "p1", c, "hand")
        summonConditionMet(s, "p1", c, "burst")
    }
    // summonNeedsCost：そのカードを効果で召喚する可否判定を読む
    for (const c of SUMMON_NEEDS_COST_CARDS) {
        summonDenial(s, { pid: "p1", cardId: c.cardId, from: "hand", cause: "effect" })
    }
    // accelNeedsCost：そのカードの【アクセル】を0コストで使う可否判定を読む
    for (const c of ACCEL_NEEDS_COST_CARDS) {
        accelNeedsCostDenial(c, 0)
    }
}

// constraint / constraintGrant の読み出し：バーストセット・アルティメット存在・合体・仮想発生源・対象アルティメットを組む
function readConstraintEffects(s: GameState, card: CardData, selfInst: ReturnType<typeof createInstance> | null, effects: EffectDef[]): void {
    const p1 = s.players.p1
    for (const e of effects) {
        if (e.kind === "constraint") {
            if (!selfInst) continue
            const savedBurstSet = p1.burstSet
            let addedUlt = 0
            if (e.whileOwnBurstSet === true) p1.burstSet = true
            if (typeof e.condition === "object" && e.condition !== null && "ownSpiritMatches" in e.condition && e.condition.ownSpiritMatches.kinds?.includes("ultimate") && p1.field.ultimates.length === 0) {
                const ult = CARDS.find((c) => c.type === "ultimate")
                if (ult) {
                    putUltimate(s, "p1", ult, maxCores(ult))
                    addedUlt++
                }
            }
            const prevCores = coresForLevels(card, selfInst, e.levels)
            const undoCombine = e.whileCombined && card.type !== "brave" ? combineWithBrave(s, "p1", selfInst) : () => {}
            try {
                if (hasSelfSoulCoreCond(e.condition)) {
                    withSoulCoreOn(s, selfInst, () => activeConstraints(s, "p1", selfInst))
                } else {
                    activeConstraints(s, "p1", selfInst)
                }
            } finally {
                undoCombine()
                selfInst.cores = prevCores
                p1.burstSet = savedBurstSet
                for (let i = 0; i < addedUlt; i++) p1.field.ultimates.pop()
            }
            continue
        }
        if (e.kind !== "constraintGrant") continue
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedBurstSet = p1.burstSet
        const savedBraveRefs = selfInst?.braveRefs
        let addedOwnUlt = 0
        let addedOppUlt = 0
        let addedVirtual = false
        let addedCombinedBrave = false
        if (e.phaseTurn) {
            s.turnPlayer = e.phaseTurn.turn === "opponent" ? "p2" : "p1"
            s.phase = e.phaseTurn.phase
        }
        if (e.turn !== undefined) s.turnPlayer = e.turn === "opponent" ? "p2" : "p1"
        if (e.lentOnly === true) {
            const v = createInstance(card.cardId, s.turn, 0)
            v.instanceId = `virtual-${v.instanceId}`
            p1.turnVirtualInstances.push(v)
            addedVirtual = true
        }
        if (typeof e.condition === "object" && e.condition !== null) {
            if ("ownBurstSet" in e.condition && typeof e.condition.ownBurstSet === "boolean") p1.burstSet = e.condition.ownBurstSet
            if ("ownSpiritMatches" in e.condition && e.condition.ownSpiritMatches.kinds?.includes("ultimate") && p1.field.ultimates.length === 0) {
                const ult = CARDS.find((c) => c.type === "ultimate")
                if (ult) {
                    putUltimate(s, "p1", ult, maxCores(ult))
                    addedOwnUlt++
                }
            }
        }
        if (e.whileCombined && selfInst && card.type !== "brave" && !(selfInst.braveRefs?.length)) {
            const wantBrFam = e.filter?.braveFamily !== undefined ? [e.filter.braveFamily].flat() : null
            const br =
                CARDS.find((c) => c.type === "brave" && (!wantBrFam || wantBrFam.some((f) => (c.family ?? []).includes(f)))) ??
                CARDS.find((c) => c.type === "brave")
            if (br) {
                const brInst = createInstance(br.cardId, s.turn, 0)
                brInst.braveCombined = true
                p1.field.combinedBraves.push(brInst)
                selfInst.braveRefs = [{ slot: "single", instanceId: brInst.instanceId }]
                addedCombinedBrave = true
            }
        }
        const targetPid: PlayerId = e.target === "opponentAll" ? "p2" : "p1"
        if (e.filter?.kinds?.includes("ultimate")) {
            const wantCols = e.filter.color !== undefined ? [e.filter.color].flat() : null
            const wantFams = e.filter.family !== undefined ? [e.filter.family].flat() : null
            const costIn = e.filter.cost?.in
            const ult = CARDS.find(
                (c) =>
                    c.type === "ultimate" &&
                    (!wantCols || wantCols.some((col) => c.colors.includes(col))) &&
                    (!wantFams || wantFams.some((f) => (c.family ?? []).includes(f))) &&
                    (!costIn || costIn.includes(c.cost)),
            )
            if (ult) {
                putUltimate(s, targetPid, ult, maxCores(ult))
                if (targetPid === "p1") addedOwnUlt++
                else addedOppUlt++
            }
        }
        // filter.nameIs：その名前の対象を用意する
        let addedNameIs = false
        if (e.filter?.nameIs !== undefined && !s.players[targetPid].field.spirits.some((u) => getCard(u.cardId).name === e.filter!.nameIs)) {
            const named = CARDS.find((c) => c.type === "spirit" && c.name === e.filter!.nameIs)
            if (named) {
                put(s, targetPid, named, maxCores(named))
                addedNameIs = true
            }
        }
        // filter.braveFamily：その系統のブレイヴと合体した対象を用意する
        let addedBraveFamily = false
        let braveFamilyHost: ReturnType<typeof createInstance> | undefined
        if (e.filter?.braveFamily !== undefined) {
            const wantBrFam = [e.filter.braveFamily].flat()
            const br = CARDS.find((c) => c.type === "brave" && wantBrFam.some((f) => (c.family ?? []).includes(f)))
            braveFamilyHost = s.players[targetPid].field.spirits[0]
            if (br && braveFamilyHost && !(braveFamilyHost.braveRefs?.length)) {
                const brInst = createInstance(br.cardId, s.turn, 0)
                brInst.braveCombined = true
                s.players[targetPid].field.combinedBraves.push(brInst)
                braveFamilyHost.braveRefs = [{ slot: "single", instanceId: brInst.instanceId }]
                addedBraveFamily = true
            }
        }
        // condition.ownSpiritMatches.attackingOnly：条件に合う自分のスピリットをアタッカーにする
        let addedAttacker = false
        const savedBattle = s.battle
        if (typeof e.condition === "object" && e.condition !== null && "ownSpiritMatches" in e.condition && e.condition.ownSpiritMatches.attackingOnly) {
            const fam = e.condition.ownSpiritMatches.family
            const fams = fam !== undefined ? [fam].flat() : null
            let attacker = p1.field.spirits.find((u) => !fams || fams.some((f) => (getCard(u.cardId).family ?? []).includes(f)))
            if (!attacker && fams) {
                const cand = CARDS.find((c) => c.type === "spirit" && fams.some((f) => (c.family ?? []).includes(f)))
                if (cand) {
                    attacker = put(s, "p1", cand, maxCores(cand))
                    addedAttacker = true
                }
            }
            if (attacker) {
                s.phase = "attack"
                setBattle(s, attacker.instanceId, s.players.p2.field.spirits[0]?.instanceId ?? null)
            }
        }
        const prevCores = selfInst ? coresForLevels(card, selfInst, e.levels) : undefined
        try {
            const targets = [...s.players[targetPid].field.spirits, ...s.players[targetPid].field.ultimates]
            const readTargets = () => { for (const inst of targets) activeConstraints(s, targetPid, inst) }
            // filter.hasSoulCore は対象側にソウルコアが載っていないと誰にも付かない
            if (e.filter?.hasSoulCore === true && targets[0]) withSoulCoreOn(s, targets[0], readTargets)
            else readTargets()
        } finally {
            if (selfInst && prevCores !== undefined) selfInst.cores = prevCores
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            p1.burstSet = savedBurstSet
            if (addedVirtual) p1.turnVirtualInstances.pop()
            if (addedCombinedBrave) p1.field.combinedBraves.pop()
            if (addedBraveFamily) {
                s.players[targetPid].field.combinedBraves.pop()
                if (braveFamilyHost) delete braveFamilyHost.braveRefs
            }
            if (addedAttacker) p1.field.spirits.pop()
            if (addedNameIs) s.players[targetPid].field.spirits.pop()
            s.battle = savedBattle
            if (selfInst) {
                if (savedBraveRefs === undefined) delete selfInst.braveRefs
                else selfInst.braveRefs = savedBraveRefs
            }
            for (let i = 0; i < addedOwnUlt; i++) p1.field.ultimates.pop()
            for (let i = 0; i < addedOppUlt; i++) s.players.p2.field.ultimates.pop()
        }
    }
}

// levelAs / costDelta / symbolAddGrant の読み出し：refreshLevelAsOverrides に必要な前提を組む
function readRefreshEffects(s: GameState, card: CardData, selfInst: ReturnType<typeof createInstance> | null, effects: EffectDef[]): void {
    const p1 = s.players.p1
    for (const e of effects) {
        if (e.kind !== "levelAs" && e.kind !== "costDelta" && e.kind !== "symbolAddGrant") continue
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedBurstSet = p1.burstSet
        const savedSpirits = p1.field.spirits
        const savedBraveRefs = selfInst?.braveRefs
        let addedOwnUlt = 0
        let addedSpirits = 0
        if (e.kind === "levelAs") {
            if (e.turn) s.turnPlayer = e.turn === "opponent" ? "p2" : "p1"
            if (e.phase) s.phase = e.phase
            if (e.condition && "maxOwnSpirits" in e.condition && selfInst) p1.field.spirits = [selfInst]
            if (e.kinds?.includes("ultimate")) {
                const wantFams = e.familyFilter !== undefined ? [e.familyFilter].flat() : null
                const ult = CARDS.find((c) => c.type === "ultimate" && (!wantFams || wantFams.some((f) => (c.family ?? []).includes(f))))
                if (ult) {
                    putUltimate(s, "p1", ult, maxCores(ult))
                    addedOwnUlt++
                }
            }
        } else if (e.kind === "costDelta") {
            if (e.phaseTurn) {
                s.turnPlayer = e.phaseTurn.turn === "opponent" ? "p2" : "p1"
                s.phase = e.phaseTurn.phase
            }
            if (e.kinds?.includes("ultimate")) {
                const wantFams = e.familyFilter !== undefined ? [e.familyFilter].flat() : null
                const wantCols = e.colorFilter !== undefined ? [e.colorFilter].flat() : null
                const ult = CARDS.find(
                    (c) =>
                        c.type === "ultimate" &&
                        (!wantFams || wantFams.some((f) => (c.family ?? []).includes(f))) &&
                        (!wantCols || wantCols.some((col) => c.colors.includes(col))),
                )
                if (ult) {
                    putUltimate(s, "p1", ult, maxCores(ult))
                    addedOwnUlt++
                }
            }
        } else {
            if (e.phaseTurn) {
                s.turnPlayer = e.phaseTurn.turn === "opponent" ? "p2" : "p1"
                if (e.phaseTurn.phase) s.phase = e.phaseTurn.phase
            }
            if (e.whileCombined && selfInst && card.type !== "brave" && !(selfInst.braveRefs?.length)) {
                const br = CARDS.find((c) => c.type === "brave")
                if (br) {
                    const tmp = createInstance(br.cardId, s.turn, 0)
                    selfInst.braveRefs = [{ slot: "single", instanceId: tmp.instanceId }]
                }
            }
            if (e.condition && "ownBurstSet" in e.condition) p1.burstSet = e.condition.ownBurstSet
            // condition.count（系統N体以上）は、その系統の個体を足さないと届かない
            const countCond = e.condition && "count" in e.condition ? (e.condition as { count?: unknown; atLeast?: number }) : undefined
            if (countCond?.count && typeof countCond.count === "object" && "ownFamily" in countCond.count) {
                const fams = [(countCond.count as { ownFamily: string | string[] }).ownFamily].flat()
                const helper = CARDS.find((c) => c.type === "spirit" && fams.some((f) => (c.family ?? []).includes(f)))
                const have = [...p1.field.spirits, ...p1.field.ultimates].filter((u) => fams.some((f) => (getCard(u.cardId).family ?? []).includes(f))).length
                if (helper) for (let i = have; i < (countCond.atLeast ?? 0); i++) { put(s, "p1", helper, maxCores(helper)); addedSpirits++ }
            }
        }
        const prevCores = selfInst ? coresForLevels(card, selfInst, e.levels) : undefined
        try {
            if (selfInst && hasSelfSoulCoreCond(e.condition)) withSoulCoreOn(s, selfInst, () => refreshLevelAsOverrides(s))
            else refreshLevelAsOverrides(s)
        } finally {
            if (selfInst && prevCores !== undefined) selfInst.cores = prevCores
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            p1.burstSet = savedBurstSet
            p1.field.spirits = savedSpirits
            if (selfInst) {
                if (savedBraveRefs === undefined) delete selfInst.braveRefs
                else selfInst.braveRefs = savedBraveRefs
            }
            for (let i = 0; i < addedOwnUlt; i++) p1.field.ultimates.pop()
            for (let i = 0; i < addedSpirits; i++) p1.field.spirits.pop()
            refreshLevelAsOverrides(s)
        }
    }
}

// globalConstraint の読み出し：battleLockWhileBattling は合体・シンボル数・バトルを組み、
// それ以外は条件（ownSpiritMatches 等）の前提を組んで hasGlobalConstraint を通す
function readGlobalConstraintEffects(s: GameState, card: CardData, selfInst: ReturnType<typeof createInstance> | null, effects: EffectDef[]): void {
    const p1 = s.players.p1
    const p2 = s.players.p2
    const combinedHost = card.type === "brave" && selfInst
        ? p1.field.spirits.find((sp) => sp.braveRefs?.some((r) => r.instanceId === selfInst.instanceId)) ?? null
        : null
    for (const e of effects) {
        if (e.kind !== "globalConstraint") continue
        if (e.constraint.type !== "battleLockWhileBattling") {
            if (!selfInst) continue
            const prevCores = coresForLevels(card, selfInst, e.levels)
            const savedTurn = s.turnPlayer
            const savedPhase = s.phase
            const undoMatches = satisfyOwnSpiritMatches(s, e.condition)
            const undoCombine = e.whileCombined && card.type !== "brave" ? combineWithBrave(s, "p1", selfInst) : () => {}
            s.phase = e.phase ?? s.phase
            s.turnPlayer = e.turn === "opponent" ? "p2" : "p1"
            try {
                hasGlobalConstraint(s, e.constraint.type)
            } finally {
                undoCombine()
                undoMatches()
                s.turnPlayer = savedTurn
                s.phase = savedPhase
                selfInst.cores = prevCores
            }
            continue
        }
        let battler = card.type === "brave" ? (combinedHost ?? selfInst) : selfInst
        if (!battler) continue
        let addedBattler = false
        if (e.constraint.ownBattler !== undefined && e.constraint.ownBattler.combined !== true) {
            const fams = e.constraint.ownBattler.family !== undefined ? [e.constraint.ownBattler.family].flat() : null
            const matched = p1.field.spirits.find((u) => !fams || fams.some((f) => (getCard(u.cardId).family ?? []).includes(f)))
            if (matched) {
                battler = matched
            } else if (fams) {
                const cand = CARDS.find((c) => c.type === "spirit" && fams.some((f) => (c.family ?? []).includes(f)))
                if (cand) {
                    battler = put(s, "p1", cand, maxCores(cand))
                    addedBattler = true
                }
            }
        }
        const prevSelfCores = selfInst ? coresForLevels(card, selfInst, e.levels) : undefined
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedBattle = s.battle
        const savedBraveRefs = selfInst?.braveRefs
        let addedSpirits = 0
        if (e.whileCombined && selfInst && card.type !== "brave" && !(selfInst.braveRefs?.length)) {
            const br = CARDS.find((c) => c.type === "brave")
            if (br) {
                const tmp = createInstance(br.cardId, s.turn, 0)
                selfInst.braveRefs = [{ slot: "single", instanceId: tmp.instanceId }]
            }
        }
        if (typeof e.condition === "object" && e.condition !== null && "ownColorSymbolsAtLeast" in e.condition) {
            const { color, count } = e.condition.ownColorSymbolsAtLeast
            const sp = color !== "ultimate" && color !== "god" ? VANILLA_BY_COLOR.get(color) : undefined
            if (sp) {
                for (let i = 0; i < count; i++) {
                    put(s, "p1", sp, 1)
                    addedSpirits++
                }
            }
        }
        s.phase = e.phase ?? "attack"
        s.turnPlayer = e.turn === "opponent" ? "p2" : e.turn === "own" ? "p1" : e.constraint.role === "blocker" ? "p2" : "p1"
        const opp = p2.field.spirits[0]
        if (e.constraint.role === "blocker") setBattle(s, opp?.instanceId ?? battler.instanceId, battler.instanceId)
        else setBattle(s, battler.instanceId, opp?.instanceId ?? null)
        const lock = e.constraint.lock
        const fromHand = e.constraint.fromHandOnly === true
        try {
            if (hasSelfSoulCoreCond(e.condition)) {
                withSoulCoreOn(s, battler, () => battleLockedByConstraint(s, "p2", lock, undefined, fromHand))
            } else {
                battleLockedByConstraint(s, "p2", lock, undefined, fromHand)
            }
        } finally {
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            s.battle = savedBattle
            if (selfInst) {
                if (savedBraveRefs === undefined) delete selfInst.braveRefs
                else selfInst.braveRefs = savedBraveRefs
            }
            for (let i = 0; i < addedSpirits; i++) p1.field.spirits.pop()
            if (addedBattler) p1.field.spirits.pop()
            if (selfInst && prevSelfCores !== undefined) selfInst.cores = prevSelfCores
        }
    }
}

// reviveOnDestroy の filter / keywordFilter に合う「破壊される側」のカードを実データから選ぶ
function pickReviveVictimCard(self: CardData, e: Extract<EffectDef, { kind: "reviveOnDestroy" }>): CardData | undefined {
    const f = e.filter
    const kinds = f?.kinds ?? ["spirit"]
    const wantFams = f?.family !== undefined ? [f.family].flat() : null
    const wantCols = f?.color !== undefined ? [f.color].flat() : null
    const wantKws = e.keywordFilter !== undefined ? [e.keywordFilter].flat() : f?.keyword !== undefined ? [f.keyword].flat() : null
    const cands = CARDS.filter((c) => {
        if (c.cardId === self.cardId) return false
        if (!kinds.includes(c.type as "spirit" | "ultimate")) return false
        if (f?.nameContains !== undefined && ![f.nameContains].flat().some((n) => c.name.includes(n))) return false
        if (wantFams && !wantFams.some((fam) => (c.family ?? []).includes(fam))) return false
        if (wantCols && !wantCols.some((col) => c.colors.includes(col))) return false
        if (wantKws && !wantKws.some((kw) => (c.effects ?? []).some((x) => x.kind === "keyword" && x.keyword === kw))) return false
        return true
    })
    cands.sort((a, b) => (a.effects ?? []).length - (b.effects ?? []).length || a.cardId.localeCompare(b.cardId))
    return cands[0]
}

// reviveOnDestroy の火入れ：発生源ごとに新しい盤面を作り、条件・合体・破壊の文脈を揃えて破壊する
function fireReviveOnDestroy(
    card: CardData,
    effects: EffectDef[],
    hooks: FireHooks,
    shoot: (label: string, run: () => void, s: GameState) => void,
): number {
    let count = 0
    for (const e of effects) {
        if (e.kind !== "reviveOnDestroy") continue
        if (e.scope !== "self" && e.scope !== "ownAll") continue
        if (e.lentOnly && e.scope !== "ownAll") continue
        const rb = buildBoard(card)
        hooks.setup?.(rb.s, card)
        const p1 = rb.s.players.p1
        if (e.lentOnly === true) {
            const v = createInstance(card.cardId, rb.s.turn, 0)
            v.instanceId = `virtual-${v.instanceId}`
            p1.turnVirtualInstances.push(v)
        }
        rb.s.turnPlayer = e.phaseTurn?.turn === "opponent" ? "p2" : "p1"
        rb.s.phase = e.phaseTurn?.phase ?? "attack"
        let combinedHost: ReturnType<typeof createInstance> | null = null
        if (e.whileCombined && rb.selfInst) {
            if (card.type === "brave") {
                const host = braveHostFor(rb.s, rb.selfInst.instanceId, card.cardId)
                if (host) {
                    attachBrave(rb.s, "p1", host, rb.selfInst)
                    combinedHost = host
                }
            } else {
                const br = CARDS.find((c) => c.type === "brave" && matchesBraveCondition(rb.s, "p1", rb.selfInst!, c.cardId))
                if (br) {
                    const brInst = put(rb.s, "p1", br, maxCores(br))
                    attachBrave(rb.s, "p1", rb.selfInst, brInst)
                }
            }
            refreshLevelAsOverrides(rb.s)
        }
        if (e.condition && typeof e.condition === "object") {
            if ("ownBurstSet" in e.condition) p1.burstSet = e.condition.ownBurstSet
            if ("ownSpiritMatches" in e.condition && e.condition.ownSpiritMatches.kinds?.includes("ultimate") && p1.field.ultimates.length === 0) {
                const ult = CARDS.find((c) => c.type === "ultimate")
                if (ult) putUltimate(rb.s, "p1", ult, maxCores(ult))
            }
        }
        let victim: ReturnType<typeof createInstance> | null = null
        if (e.scope === "self") {
            victim = card.type === "brave" ? combinedHost : rb.selfInst
        } else {
            const victimCard = pickReviveVictimCard(card, e)
            if (victimCard) {
                const wantKws = e.keywordFilter !== undefined ? [e.keywordFilter].flat() : e.filter?.keyword !== undefined ? [e.filter.keyword].flat() : null
                const kwEntry = wantKws ? (victimCard.effects ?? []).find((x) => x.kind === "keyword" && wantKws.includes(x.keyword)) : undefined
                const kwLv = kwEntry?.kind === "keyword" ? kwEntry.levels?.[0] : undefined
                const cores = kwLv !== undefined ? (victimCard.levels.find((l) => l.level === kwLv)?.cores ?? maxCores(victimCard)) : maxCores(victimCard)
                victim = victimCard.type === "ultimate" ? putUltimate(rb.s, "p1", victimCard, cores) : put(rb.s, "p1", victimCard, cores)
            }
        }
        if (!victim) continue
        victim.isRested = e.filter?.rested === true
        if (e.filter?.hasSoulCore === true || hasSelfSoulCoreCond(e.condition)) {
            const soulTarget = e.filter?.hasSoulCore === true ? victim : (combinedHost ?? rb.selfInst ?? victim)
            if (soulTarget.cores < 1) soulTarget.cores = 1
            p1.soulCore = { zone: "instance", instanceId: soulTarget.instanceId }
            soulTarget.soulCoreOn = true
        }
        const byBattle =
            e.when.byBattle === true ||
            e.when.byBattleKillerLevel !== undefined ||
            e.when.byBattleKillerMaxBp !== undefined ||
            e.when.byBattleKillerMinBp !== undefined ||
            e.when.byBattleKillerKinds !== undefined
        const ctx: DestroyContext = byBattle
            ? {
                  battle: {
                      attackerColors: ["red"],
                      attackerLevel: e.when.byBattleKillerLevel ?? 1,
                      attackerBp: e.when.byBattleKillerMinBp ?? e.when.byBattleKillerMaxBp ?? 10000,
                      ...(e.when.byBattleKillerKinds?.includes("ultimate") ? { byUltimate: true as const } : {}),
                  },
              }
            : { sourcePid: "p2", sourceType: e.when.opponentEffectSourceTypes?.[0] ?? "spirit" }
        const reviveBefore = totalCards(rb.s)
        shoot(`${e.id} reviveOnDestroy`, () => void destroySpirit(rb.s, "p1", victim.instanceId, "destroy", ctx), rb.s)
        count++
        const reviveAfter = totalCards(rb.s)
        if (reviveAfter !== reviveBefore) {
            throw new Error(`カードの総数が変わった（復活盤面 ${reviveBefore} → ${reviveAfter}）`)
        }
    }
    return count
}

// aura（常時BP修正）の読み出し。合体・バーストセット・バトル中・アルティメット対象など
// 通常の readContinuousEffects で満たされない前提を種類ごとに組んで effectiveBp を通す
function readAuraEffects(s: GameState, card: CardData, selfInst: ReturnType<typeof createInstance> | null, effects: EffectDef[]): void {
    const p1 = s.players.p1
    const p2 = s.players.p2
    const combinedHost = card.type === "brave" && selfInst
        ? p1.field.spirits.find((sp) => sp.braveRefs?.some((r) => r.instanceId === selfInst.instanceId)) ?? null
        : null
    for (const e of effects) {
        if (e.kind !== "aura" || e.aura.type !== "bp") continue
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedBattle = s.battle
        const savedBurstSet = p1.burstSet
        const savedBraveRefs = selfInst?.braveRefs
        let addedOwnUlt = 0
        let addedOppUlt = 0
        let addedVirtual = false
        let addedCombinedBrave = false
        if (e.aura.lentOnly) {
            const v = createInstance(card.cardId, s.turn, 0)
            v.instanceId = `virtual-${v.instanceId}`
            p1.turnVirtualInstances.push(v)
            addedVirtual = true
        }
        const turnCond = e.aura.phaseTurn?.turn ?? e.aura.turn
        if (turnCond) s.turnPlayer = turnCond === "opponent" ? "p2" : "p1"
        else s.turnPlayer = "p1"
        const needsBattle =
            e.aura.heading !== undefined || e.aura.filter?.inBattle === true || e.aura.filter?.attackingOnly === true || e.aura.filter?.blocking === true
        s.phase = e.aura.phaseTurn?.phase ?? (needsBattle ? "attack" : "main")
        if (e.whileOwnBurstSet === true || e.aura.condition === "hasOwnBurstSet") p1.burstSet = true
        if (selfInst && card.type !== "brave" && e.whileCombined === true && !(selfInst.braveRefs?.length)) {
            const br = CARDS.find((c) => c.type === "brave")
            if (br) {
                const tmp = createInstance(br.cardId, s.turn, 0)
                selfInst.braveRefs = [{ slot: "single", instanceId: tmp.instanceId }]
            }
        }
        if (e.aura.target === "ownAll" && e.aura.filter?.kinds?.includes("ultimate")) {
            const wantFams = e.aura.filter.family !== undefined ? [e.aura.filter.family].flat() : null
            const wantCols = e.aura.filter.color !== undefined ? [e.aura.filter.color].flat() : null
            const ult = CARDS.find(
                (c) =>
                    c.type === "ultimate" &&
                    (!wantFams || wantFams.some((f) => (c.family ?? []).includes(f))) &&
                    (!wantCols || wantCols.some((col) => c.colors.includes(col))),
            )
            if (ult) {
                putUltimate(s, "p1", ult, maxCores(ult))
                addedOwnUlt++
            }
        }
        if (
            typeof e.aura.condition === "object" &&
            e.aura.condition !== null &&
            "battleOpponentMatches" in e.aura.condition &&
            e.aura.condition.battleOpponentMatches.kinds?.includes("ultimate")
        ) {
            const oppUlt = CARDS.find((c) => c.type === "ultimate")
            if (oppUlt) {
                putUltimate(s, "p2", oppUlt, maxCores(oppUlt))
                addedOppUlt++
            }
        }
        const oppInst = addedOppUlt > 0 ? p2.field.ultimates[p2.field.ultimates.length - 1] : p2.field.spirits[0]
        if (e.aura.filter?.combined === true && p1.field.spirits[0] && !(p1.field.spirits[0].braveRefs?.length)) {
            const br = CARDS.find((c) => c.type === "brave")
            if (br) {
                const tmp = createInstance(br.cardId, s.turn, 0)
                p1.field.combinedBraves.push(tmp)
                p1.field.spirits[0].braveRefs = [{ slot: "single", instanceId: tmp.instanceId }]
                addedCombinedBrave = true
            }
        }
        // 異魔神ブレイヴの枠限定 aura（whileCombined: "right" 等）は、合体済みの枠が
        // 左のままだと適用されないので、読み出しの間だけ枠を合わせる
        const hostRef = combinedHost?.braveRefs?.find((r) => r.instanceId === selfInst?.instanceId)
        const savedSlot = hostRef?.slot
        if (hostRef && (e.whileCombined === "left" || e.whileCombined === "right")) hostRef.slot = e.whileCombined
        const selfTarget = card.type === "brave" ? (combinedHost ?? selfInst) : selfInst
        const targets = e.aura.target === "self" ? (selfTarget ? [selfTarget] : []) : [...p1.field.spirits, ...p1.field.ultimates]
        const prevCores = selfTarget ? coresForLevels(card, selfTarget, e.levels) : undefined
        const needsSelfSoul = hasSelfSoulCoreCond(e.aura.condition) || hasSelfSoulCoreCond((e as { condition?: unknown }).condition)
        const needsFilterSoul = e.aura.filter?.hasSoulCore === true
        try {
            const runTargets = () => {
                for (const inst of targets) {
                    if (e.aura.heading === "block" || e.aura.filter?.blocking === true) {
                        setBattle(s, oppInst?.instanceId ?? inst.instanceId, inst.instanceId)
                    } else if (needsBattle) {
                        setBattle(s, inst.instanceId, oppInst?.instanceId ?? null)
                    }
                    if (needsFilterSoul) withSoulCoreOn(s, inst, () => effectiveBp(s, "p1", inst))
                    else effectiveBp(s, "p1", inst)
                }
            }
            if (needsSelfSoul && selfTarget) withSoulCoreOn(s, selfTarget, runTargets)
            else runTargets()
        } finally {
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            s.battle = savedBattle
            p1.burstSet = savedBurstSet
            if (selfInst) {
                if (savedBraveRefs === undefined) delete selfInst.braveRefs
                else selfInst.braveRefs = savedBraveRefs
            }
            if (selfTarget && prevCores !== undefined) selfTarget.cores = prevCores
            if (hostRef && savedSlot !== undefined) hostRef.slot = savedSlot
            if (addedVirtual) p1.turnVirtualInstances.pop()
            if (addedCombinedBrave) {
                p1.field.combinedBraves.pop()
                if (p1.field.spirits[0]) delete p1.field.spirits[0].braveRefs
            }
            for (let i = 0; i < addedOwnUlt; i++) p1.field.ultimates.pop()
            for (let i = 0; i < addedOppUlt; i++) p2.field.ultimates.pop()
        }
    }
}

// immunityGrant の読み出し（耐性判定は readContinuousEffects では呼ばれないため、種類に合わせて明示的に通す）
function readImmunityGrantEffects(s: GameState, card: CardData, selfInst: ReturnType<typeof createInstance> | null, effects: EffectDef[]): void {
    const p1 = s.players.p1
    for (const e of effects) {
        if (e.kind !== "immunityGrant") continue
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedRested = selfInst?.isRested
        let addedUltimate = false
        if (e.phaseTurn) {
            s.turnPlayer = e.phaseTurn.turn === "opponent" ? "p2" : "p1"
            s.phase = e.phaseTurn.phase
        } else if (e.turn) {
            s.turnPlayer = e.turn === "opponent" ? "p2" : "p1"
        }
        if (selfInst && e.condition && "selfRested" in e.condition) selfInst.isRested = e.condition.selfRested
        if (e.target === "ownAll" && e.kinds?.includes("ultimate") && !e.kinds.includes("spirit") && p1.field.ultimates.length === 0) {
            const wantCols = e.colorFilter ? [e.colorFilter].flat() : null
            const ult = CARDS.find((c) => c.type === "ultimate" && (!wantCols || wantCols.some((col) => c.colors.includes(col))))
            if (ult) {
                putUltimate(s, "p1", ult, maxCores(ult))
                addedUltimate = true
            }
        }
        let addedNamed = false
        if (e.nameIncludes !== undefined && e.target === "ownAll") {
            const names = [e.nameIncludes].flat()
            if (!p1.field.spirits.some((u) => names.some((n) => getCard(u.cardId).name.includes(n)))) {
                const cand = CARDS.find((c) => c.type === "spirit" && names.some((n) => c.name.includes(n)))
                if (cand) {
                    put(s, "p1", cand, maxCores(cand))
                    addedNamed = true
                }
            }
        }
        const sourceType = e.sourceTypes?.[0]
        const to = e.toDeck ? "deck" : "hand"
        const targets = e.target === "self" ? (selfInst ? [selfInst] : []) : [...p1.field.spirits, ...p1.field.ultimates]
        const prevCores = selfInst ? coresForLevels(card, selfInst, e.levels) : undefined
        try {
            const readTargets = () => {
                for (const inst of targets) {
                    if (e.against === "magic") hasMagicImmunity(s, "p1", inst)
                    else if (e.against === "bounce") hasBounceImmunity(s, "p1", inst, sourceType, to)
                    else hasDestroyImmunity(s, "p1", inst, sourceType, "p2")
                }
            }
            if (selfInst && hasSelfSoulCoreCond(e.condition)) withSoulCoreOn(s, selfInst, readTargets)
            else readTargets()
        } finally {
            if (selfInst && prevCores !== undefined) selfInst.cores = prevCores
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            if (selfInst && savedRested !== undefined) selfInst.isRested = savedRested
            if (addedUltimate) p1.field.ultimates.pop()
            if (addedNamed) p1.field.spirits.pop()
        }
    }
}

// costMod の対象になるカードを実データから選ぶ。selfSummonCost を持つカードは costSetOverride より先に短絡されるため避ける
function pickCostModTarget(e: Extract<EffectDef, { kind: "costMod" }>): CardData | undefined {
    if (e.mode === "replace") {
        const cands = CARDS.filter((c) => e.cardTypeFilter === undefined || c.type === e.cardTypeFilter)
        return cands[0]
    }
    const wantTypes =
        e.mode === "set"
            ? e.cardTypeFilter ? [e.cardTypeFilter] : null
            : e.cardTypes ?? (e.cardType ? [e.cardType] : null)
    const wantFams = e.familyFilter !== undefined ? [e.familyFilter].flat() : null
    const cands = CARDS.filter((c) => {
        if (wantTypes && !wantTypes.includes(c.type)) return false
        if (e.mode !== "set" && e.magicAsSpiritOnly === true && !(c.type === "spirit" && (c.effects ?? []).some((x) => x.kind === "magicAs"))) return false
        if (e.colorFilter !== undefined) {
            const colors = Array.isArray(e.colorFilter) ? e.colorFilter : [e.colorFilter]
            if (!colors.some((col) => c.colors.includes(col))) return false
        }
        if (wantFams && !wantFams.some((f) => (c.family ?? []).includes(f))) return false
        if (e.keywordFilter !== undefined && !(c.effects ?? []).some((x) => x.kind === "keyword" && x.keyword === e.keywordFilter)) return false
        if (e.cardName !== undefined && c.name !== e.cardName) return false
        if (e.mode === "set") {
            if (e.nameContains !== undefined && !c.name.includes(e.nameContains)) return false
            if (e.costFilter?.min !== undefined && c.cost < e.costFilter.min) return false
            if (e.costFilter?.max !== undefined && c.cost > e.costFilter.max) return false
        } else {
            if (e.costIn !== undefined && !e.costIn.includes(c.cost)) return false
        }
        return true
    })
    cands.sort(
        (a, b) =>
            Number((a.effects ?? []).some((x) => x.kind === "selfSummonCost")) -
                Number((b.effects ?? []).some((x) => x.kind === "selfSummonCost")) ||
            (a.effects ?? []).length - (b.effects ?? []).length ||
            a.cardId.localeCompare(b.cardId),
    )
    return cands[0]
}

// costMod の読み出し（手札自身の置換・場の発生源による置換/加算を、条件と対象カードに合わせて通す）
function readCostModEffects(s: GameState, card: CardData, effects: EffectDef[]): void {
    const p1 = s.players.p1
    for (const e of effects) {
        if (e.kind !== "costMod") continue
        if (e.mode === "set" && e.scope === "self") {
            const savedLife = p1.life
            const savedBurstSet = p1.burstSet
            const savedSpirits = p1.field.spirits
            let addedUltimates = 0
            let addedNexuses = 0
            let addedTrash = 0
            if (e.condition && "ownUltimateAtLeast" in e.condition) {
                const { ownUltimateAtLeast, color } = e.condition
                const need = ownUltimateAtLeast - p1.field.ultimates.filter((u) => color === undefined || instHasColor(u, color)).length
                const ult = need > 0 ? CARDS.find((c) => c.type === "ultimate" && (color === undefined || c.colors.includes(color))) : undefined
                if (ult) {
                    for (let i = 0; i < need; i++) putUltimate(s, "p1", ult, maxCores(ult))
                    addedUltimates = need
                }
            }
            if (e.condition && "ownNexusAtLeast" in e.condition) {
                const need = e.condition.ownNexusAtLeast - p1.field.nexuses.length
                if (need > 0) {
                    for (let i = 0; i < need; i++) putNexus(s, "p1", FILLER.nexus, 1)
                    addedNexuses = need
                }
            }
            if (e.condition && "ownTrashFamilyCountAtLeast" in e.condition) {
                const wanted = [e.condition.ownTrashFamilyCountAtLeast.family].flat()
                const have = p1.trashCards.filter((id) => {
                    const c = getCard(id)
                    return c.type === "spirit" && wanted.some((f) => (c.family ?? []).includes(f))
                }).length
                const need = e.condition.ownTrashFamilyCountAtLeast.count - have
                const sp = need > 0 ? CARDS.find((c) => c.type === "spirit" && wanted.some((f) => (c.family ?? []).includes(f))) : undefined
                if (sp) {
                    for (let i = 0; i < need; i++) p1.trashCards.push(sp.cardId)
                    addedTrash = need
                }
            }
            if (e.condition && "ownLifeAtMost" in e.condition) p1.life = Math.min(p1.life, e.condition.ownLifeAtMost)
            if (e.condition && "ownBurstSet" in e.condition) p1.burstSet = e.condition.ownBurstSet
            if (e.condition && "ownNoSpirit" in e.condition) p1.field.spirits = []
            let addedNamed = 0
            if (e.condition && "ownFieldHasNames" in e.condition && !("ownNoSpirit" in e.condition)) {
                for (const name of e.condition.ownFieldHasNames) {
                    if (p1.field.spirits.some((inst) => getCard(inst.cardId).name === name)) continue
                    const named = CARDS.find((c) => c.type === "spirit" && c.name === name)
                    if (!named) continue
                    put(s, "p1", named, maxCores(named))
                    addedNamed++
                }
            }
            try {
                // cardDb 側のオブジェクトでないと __eid が刻まれておらず計測点が "?" になる
                const cardObj = getCard(card.cardId)
                if (e.zones?.includes("trash")) trashCardCostAs(s, "p1", cardObj)
                if (e.zones?.includes("hand")) zoneCardCostAs(s, "p1", cardObj, "hand")
                effectiveCost(s, "p1", cardObj)
            } finally {
                p1.life = savedLife
                p1.burstSet = savedBurstSet
                p1.field.spirits = savedSpirits
                for (let i = 0; i < addedUltimates; i++) p1.field.ultimates.pop()
                for (let i = 0; i < addedNexuses; i++) p1.field.nexuses.pop()
                for (let i = 0; i < addedTrash; i++) p1.trashCards.pop()
                for (let i = 0; i < addedNamed; i++) p1.field.spirits.pop()
            }
            continue
        }
        const savedTurn = s.turnPlayer
        const savedPhase = s.phase
        const savedBurstSet = p1.burstSet
        const turnCond = e.mode === "replace" ? undefined : e.phaseTurn?.turn ?? (e.mode === "set" ? undefined : e.turn)
        s.turnPlayer = turnCond === "opponent" ? "p2" : "p1"
        s.phase = e.mode === "replace" ? "main" : e.phaseTurn?.phase ?? "main"
        if (e.mode === "set" && e.condition && "ownBurstSet" in e.condition) p1.burstSet = e.condition.ownBurstSet
        const usingPid: PlayerId = e.mode !== "set" && e.mode !== "replace" && e.side === "opponent" ? "p2" : "p1"
        const target = e.mode !== "replace" && e.scope === "self" ? card : pickCostModTarget(e)
        try {
            if (target) {
                const targetObj = getCard(target.cardId)
                if (e.mode === "set" && e.zones?.includes("trash")) trashCardCostAs(s, usingPid, targetObj)
                effectiveCost(s, usingPid, targetObj)
            }
        } finally {
            s.turnPlayer = savedTurn
            s.phase = savedPhase
            p1.burstSet = savedBurstSet
        }
    }
}

// freeSummonFromHand の filter（種別・名前・色・コスト）に合う「破壊される側」のカードを実データから選ぶ。
// 効果の少ないものを優先する（破壊時誘発が盤面を荒らさないように）
function freeSummonVictim(self: CardData, entry: Record<string, unknown>): CardData | null {
    const f = (entry["filter"] ?? {}) as Record<string, unknown>
    const kinds = (f["kinds"] as string[] | undefined) ?? ["spirit"]
    const colors = f["color"] === undefined ? [] : [f["color"]].flat() as string[]
    const fams = f["family"] === undefined ? [] : [f["family"]].flat() as string[]
    const cost = (f["cost"] ?? {}) as { min?: number; max?: number }
    const cands = CARDS.filter((c) => {
        if (c.cardId === self.cardId) return false
        if (!kinds.includes(c.type)) return false
        if (typeof f["nameContains"] === "string" && !c.name.includes(f["nameContains"])) return false
        if (colors.length > 0 && !colors.some((col) => c.colors.includes(col as never))) return false
        if (fams.length > 0 && !fams.some((fam) => (c.family ?? []).includes(fam))) return false
        if (cost.min !== undefined && c.cost < cost.min) return false
        if (cost.max !== undefined && c.cost > cost.max) return false
        return true
    })
    cands.sort((a, b) => (a.effects ?? []).length - (b.effects ?? []).length || a.cardId.localeCompare(b.cardId))
    return cands[0] ?? null
}

// 継続効果を読み直すステップ。継続効果が無ければ読まない。ステップを書いていなければ1つで足りる
const TRIGGERED_KINDS = new Set(["triggered", "magic", "burst", "fieldEvent", "step", "activated", "battleWon", "handActivated"])
function continuousPhases(effects: EffectDef[]): Phase[] {
    const continuous = effects.filter((e) => !TRIGGERED_KINDS.has(e.kind))
    if (continuous.length === 0) return []
    const phases = new Set<Phase>()
    const collect = (node: unknown): void => {
        if (Array.isArray(node)) {
            for (const v of node) collect(v)
            return
        }
        if (node === null || typeof node !== "object") return
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
            if ((k === "phase" || k === "step") && typeof v === "string" && (PHASES as string[]).includes(v)) phases.add(v as Phase)
            else collect(v)
        }
    }
    collect(continuous)
    return phases.size > 0 ? [...phases] : ["main"]
}

// 誘発イベントごとの前準備（バトル関連はバトルを成立させ、対象を渡す）
const BATTLE_EVENTS: TriggerEvent[] = [
    "onBlock",
    "onBlocked",
    "onBattleWin",
    "onBattleDestroy",
    "onBattleLose",
    "onBattleStart",
    "onBattleEnd",
]

// 監査用の口。setup＝盤面作りの直後（p1 の対象カードを置いた後）に手を入れる。
// onFire＝発火1回ごとに直前（"before"）と、選択待ちを解消した直後（"after"）に呼ぶ。
// onPending＝drain が選択待ちを1件解消する直前に呼ぶ
export interface FireHooks {
    setup?: (s: GameState, card: CardData) => void
    onFire?: (ctx: { card: CardData; label: string }, s: GameState, when: "before" | "after") => void
    onPending?: (ctx: { card: CardData; label: string }, s: GameState) => void
}

// (4) フィールド誘発：エントリの条件（subjectSide / subjectFilter / partnerFilter / eventInfo / whileCombined / lentOnly）に
// 合わせて主体・相手役・イベント文脈を組み立てて撃つ
function fireFieldEvents(
    s: GameState,
    card: CardData,
    selfInst: ReturnType<typeof createInstance> | null,
    effects: EffectDef[],
    shoot: (label: string, run: () => void, s: GameState) => void,
): number {
    const feEntries = effects.filter((e): e is Extract<EffectDef, { kind: "fieldEvent" }> => e.kind === "fieldEvent")
    if (feEntries.length === 0) return 0
    // マジックの lentOnly は (1) で作られた仮想発生源から拾う
    const sourceInst = selfInst ?? effectSources(s, "p1").find((x) => x.cardId === card.cardId) ?? null
    if (!sourceInst) return 0
    // スピリット／アルティメットの whileCombined：盤面に用意したブレイヴをここで合体させる（総カード数は不変）
    if ((card.type === "spirit" || card.type === "ultimate") && selfInst && !selfInst.braveCombined && (selfInst.braveRefs?.length ?? 0) === 0 && feEntries.some((e) => e.whileCombined)) {
        const braveInst = s.players.p1.field.spirits.find(
            (sp) => sp.instanceId !== selfInst.instanceId && getCard(sp.cardId).type === "brave" && matchesBraveCondition(s, "p1", selfInst, sp.cardId),
        )
        if (braveInst) {
            attachBrave(s, "p1", selfInst, braveInst)
            refreshLevelAsOverrides(s)
        }
    }
    let fired = 0
    for (const e of feEntries) {
        const cond = e as unknown as Record<string, unknown>
        const isSelfSubject = e.selfOnly === true || e.eventTargetIsSelf === true
        const subjectPid: PlayerId = isSelfSubject
            ? "p1"
            : e.subjectSide === "opponent" || e.event.startsWith("opponent")
              ? "p2"
              : "p1"
        const subjectPool = [...s.players[subjectPid].field.spirits, ...s.players[subjectPid].field.ultimates]
        let tempBunshinInst: ReturnType<typeof createInstance> | null = null
        let subject: ReturnType<typeof createInstance> | undefined
        if (isSelfSubject) {
            subject = sourceInst.braveCombined ? (hostsOf(s.players.p1, sourceInst)[0] ?? sourceInst) : sourceInst
        } else if (e.subjectFilter) {
            if (e.subjectFilter.bunshin) {
                subject = subjectPool.find((u) => u.bunshinOf !== undefined && matchesTarget(s, subjectPid, u, e.subjectFilter!, sourceInst.instanceId))
                if (!subject) {
                    const cand = s.players[subjectPid].field.spirits[0]
                    if (cand) {
                        cand.bunshinOf = sourceInst.instanceId
                        tempBunshinInst = cand
                        subject = cand
                    }
                }
            } else {
                subject = subjectPool.find((u) => matchesTarget(s, subjectPid, u, e.subjectFilter!, sourceInst.instanceId))
            }
        } else if (ULTIMATE_SUBJECT_EVENTS.has(e.event)) {
            subject = s.players[subjectPid].field.ultimates[0] ?? s.players[subjectPid].field.spirits[0]
        }
        subject = subject ?? (subjectPid === "p1" ? pickSubject(s, cond) : null) ?? subjectPool[0]
        if (!subject) {
            if (tempBunshinInst) delete tempBunshinInst.bunshinOf
            continue
        }
        // 相手役（partnerFilter があれば p2 から一致する個体を選ぶ）
        let targetId = s.players.p2.field.spirits[0]?.instanceId
        if (e.partnerFilter) {
            const pf: ResolvedTargetFilter = e.partnerFilter.maxBp === "subjectBp"
                ? { ...e.partnerFilter, maxBp: effectiveBp(s, subjectPid, subject) }
                : e.partnerFilter
            const p2Pool = [...s.players.p2.field.spirits, ...s.players.p2.field.ultimates]
            targetId = p2Pool.find((u) => matchesTarget(s, "p2", u, pf, sourceInst.instanceId))?.instanceId ?? targetId
        }
        // イベント文脈（eventInfo）をエントリの条件から組み立てる
        const eventInfo: Parameters<typeof fireFieldEventTriggers>[7] = {}
        if (e.byOpponentOnly || e.byOpponentEffectOnly || e.destroyedByOwn) eventInfo.byOpponentEffect = true
        if (e.destroyedByOwnEffect) {
            const want = e.destroyedByOwnEffect
            const t = want.sourceType ?? want.sourceTypes?.find((x) => x !== "accel")
            if (t && t !== "accel") {
                eventInfo.causeType = t
                eventInfo.ownEffectSourceType = t
            }
            eventInfo.byOwnEffect = true
            if (want.sourceFamily !== undefined) eventInfo.ownEffectSourceFamilies = [want.sourceFamily].flat()
            if (want.sourceTypes?.includes("accel")) {
                eventInfo.causeUsedVia = "accel"
                eventInfo.ownEffectUsedVia = "accel"
            }
        }
        if (e.byBattleOnly && !e.byOpponentEffectOnly) eventInfo.byBattle = true
        if (e.byAttackOnly) {
            eventInfo.byAttack = true
            eventInfo.lifeLossCause = { pid: "p1", kind: "attack", sourceType: "spirit" }
        }
        if (e.bySelfEffectOnly) eventInfo.sourceInstanceId = sourceInst.instanceId
        if (e.firstZeroOfSpiritThisTurn || e.event === "opponentSpiritBpReachedZero") {
            eventInfo.eventTargetIds = [subject.instanceId]
            eventInfo.firstZeroIds = [subject.instanceId]
        }
        if (e.event === "ownLifeDamaged" && e.sourceTypes && e.sourceTypes.length > 0) {
            eventInfo.causeType = e.sourceTypes[0]!
        }
        if (e.magicCostEquals !== undefined) eventInfo.magicCost = e.magicCostEquals
        if (e.magicTiming !== undefined) eventInfo.magicTiming = e.magicTiming
        if (e.event === "anyChangeResolved") eventInfo.changeUserPid = subjectPid
        if (e.event === "coresGainedFromVoid" || e.event === "lifeCorePlaced") {
            eventInfo.gainerPid = subjectPid
            if (e.causedByOwnEffect) eventInfo.causePid = "p1"
            if (e.alsoOracle) eventInfo.byOracle = true
        }
        let tempGwInst: ReturnType<typeof createInstance> | undefined
        if (e.event === "ownNexusDeployed" && e.nexusKind === "grandwalker") {
            let gw = s.players.p1.field.grandwalkers[0]
            if (!gw) {
                gw = createInstance("BS44-X07", 1, 1)
                s.players.p1.field.grandwalkers.push(gw)
                tempGwInst = gw
            }
            eventInfo.nexusKind = "grandwalker"
            eventInfo.eventTargetIds = [gw.instanceId]
        }
        const needsVanishWaiting = e.event === "opponentSpiritVanished" || e.event === "anySpiritVanished"
        if (needsVanishWaiting) eventInfo.vanishEvent = "fireall-vanish"
        // 状態側の前提（バトル中・直前の【粉砕】結果）
        const selfHost = sourceInst.braveCombined ? (hostsOf(s.players.p1, sourceInst)[0] ?? sourceInst) : sourceInst
        if (e.duringSelfAttack || e.condition === "selfIsAttacking" || e.condition === "selfInBattle") {
            setBattle(s, selfHost.instanceId, targetId ?? null)
        }
        if (e.condition && typeof e.condition === "object" && ("lastFunsaiHasBurst" in e.condition || "lastFunsaiHasSpirit" in e.condition || "lastFunsaiHasCostAtLeast4" in e.condition)) {
            s.lastFunsai = { total: 1, spirits: 1, nexuses: 0, magics: 0, costAtLeast4: 1, bursts: 1 }
        }
        const turns: PlayerId[] = e.turn === "own" ? ["p1"] : e.turn === "opponent" ? ["p2"] : ["p1", "p2"]
        const rawPhases = typeof cond["phase"] === "string" ? [cond["phase"] as Phase] : (["attack", "main"] as Phase[])
        const phases = rawPhases.filter((ph) => ph !== e.excludePhase)
        const hasInfo = Object.keys(eventInfo).length > 0
        const runTrigger = () => {
            for (const tp of turns) {
                for (const ph of phases) {
                    s.turnPlayer = tp
                    s.phase = ph
                    if (needsVanishWaiting) {
                        subject.waiting = { kind: "vanish", event: "fireall-vanish", levelAtVanish: currentLevel(subject).level }
                    }
                    shoot(
                        `${e.id} fieldEvent:${e.event} turn:${tp} phase:${ph}`,
                        () => fireFieldEventTriggers(s, "p1", e.event, { pid: subjectPid, inst: subject! }, undefined, targetId, undefined, hasInfo ? eventInfo : undefined),
                        s,
                    )
                    if (needsVanishWaiting) delete subject.waiting
                    fired++
                }
            }
        }
        try {
            if (hasSelfSoulCoreCond(e.condition) || actionUsesSelfSoulCore(e.action)) {
                withSoulCoreOn(s, selfHost, runTrigger)
            } else {
                runTrigger()
            }
        } finally {
            if (needsVanishWaiting) delete subject.waiting
            if (tempBunshinInst) delete tempBunshinInst.bunshinOf
            if (tempGwInst) {
                const idx = s.players.p1.field.grandwalkers.indexOf(tempGwInst)
                if (idx >= 0) s.players.p1.field.grandwalkers.splice(idx, 1)
            }
        }
        s.turnPlayer = "p1"
        s.phase = "attack"
    }
    return fired
}

// triggered 誘発を1つのトリガー名について条件（byOpponent / ownBurstSet / ownLifeAtMost / bunshin / battleOpponentMatches / heading:"block"）に合わせて撃つ
function fireTriggeredEvent(
    s: GameState,
    card: CardData,
    host: ReturnType<typeof createInstance>,
    ev: TriggerEvent,
    entries: Extract<EffectDef, { kind: "triggered" }>[],
    labelPrefix: string,
    shoot: (label: string, run: () => void, s: GameState) => void,
): number {
    let fired = 0
    const phases = new Set<Phase>(["attack"])
    let needsByOpponent = false
    let needsBurstSet = false
    let minLife: number | undefined
    let needsBunshin = false
    let needsBlockerRole = false
    let needsSoulCore = false
    let needsFirstAttack = false
    let needsSelfRested = false
    let oppFilter: ResolvedTargetFilter | SelfRelativeBpFilter | undefined
    for (const e of entries) {
        if (e.phaseTurn) phases.add(e.phaseTurn.phase)
        if (e.heading === "block" && ev !== "onBlock") needsBlockerRole = true
        if (actionUsesSelfSoulCore(e.action)) needsSoulCore = true
        if (e.action.type === "pay" && e.action.then?.type === "refresh" && "target" in e.action.then && e.action.then.target === "self") {
            needsSelfRested = true
        }
        const cond = e.condition
        if (cond && typeof cond === "object") {
            if ("selfDestroyedByOpponent" in cond || "selfVanishedByOpponent" in cond) needsByOpponent = true
            if ("ownBurstSet" in cond && cond.ownBurstSet === true) needsBurstSet = true
            if ("ownLifeAtMost" in cond) minLife = minLife === undefined ? cond.ownLifeAtMost : Math.min(minLife, cond.ownLifeAtMost)
            if ("ownSpiritMatches" in cond && cond.ownSpiritMatches.bunshin) needsBunshin = true
            if ("battleOpponentMatches" in cond && oppFilter === undefined) oppFilter = cond.battleOpponentMatches
            if ("selfHasSoulCore" in cond) needsSoulCore = true
            if ("firstAttackOfTurn" in cond) needsFirstAttack = true
        }
    }
    const prevBurstSet = s.players.p1.burstSet
    const prevLife = s.players.p1.life
    const prevAttacks = s.attacksThisTurn
    const prevRested = host.isRested
    let tempBunshinInst: ReturnType<typeof createInstance> | null = null
    if (needsBurstSet) s.players.p1.burstSet = true
    if (minLife !== undefined && s.players.p1.life > minLife) s.players.p1.life = minLife
    if (needsFirstAttack) s.attacksThisTurn = 1
    if (needsSelfRested) host.isRested = true
    if (needsBunshin && !s.players.p1.field.spirits.some((u) => u.bunshinOf !== undefined)) {
        const cand = s.players.p1.field.spirits.find((u) => u.instanceId !== host.instanceId) ?? s.players.p1.field.spirits[0]
        if (cand) {
            cand.bunshinOf = host.instanceId
            tempBunshinInst = cand
        }
    }
    const pickOpp = () => {
        if (oppFilter) {
            const p2Pool = [...s.players.p2.field.spirits, ...s.players.p2.field.ultimates]
            const matched = p2Pool.find((u) => matchesTarget(s, "p2", u, oppFilter!, host.instanceId))
            if (matched) return matched
        }
        return s.players.p2.field.spirits[0]
    }
    const roles: ("attacker" | "blocker")[] = needsBlockerRole ? ["attacker", "blocker"] : ["attacker"]
    // condition.soulCoreIn（ソウルコアの場所）と condition.summonedBy（召喚経路）は、
    // その状態を作ってからも撃つ（封印系・フレンド／オンステージ召喚時）
    const variants: { soul?: { whose: string; zone: string }; summonedBy?: string }[] = [{}]
    for (const e of entries) {
        const cond = e.condition as Record<string, unknown> | undefined
        if (!cond) continue
        const soul = cond["soulCoreIn"] as { whose: string; zone: string } | undefined
        const summonedBy = cond["summonedBy"] as string | undefined
        if (soul || summonedBy) variants.push({ ...(soul ? { soul } : {}), ...(summonedBy ? { summonedBy } : {}) })
    }
    try {
        for (const variant of variants) {
            const holder = variant.soul ? s.players[variant.soul.whose === "own" ? "p1" : "p2"] : undefined
            const prevSoul = holder?.soulCore
            const fieldInst = holder && variant.soul?.zone === "field" ? host : undefined
            if (holder && variant.soul) {
                if (variant.soul.zone !== "field") holder.soulCore = { zone: variant.soul.zone as never }
                else if (fieldInst) {
                    holder.soulCore = { zone: "instance", instanceId: fieldInst.instanceId }
                    fieldInst.soulCoreOn = true
                }
            }
            const prevSummonedBy = host.summonedBy
            if (variant.summonedBy) host.summonedBy = variant.summonedBy
            try {
                for (const ph of phases) {
                    for (const tp of ["p1", "p2"] as PlayerId[]) {
                        for (const role of roles) {
                            s.turnPlayer = tp
                            s.phase = ph
                            const opp = pickOpp()
                            if (BATTLE_EVENTS.includes(ev)) {
                                if (role === "blocker" && opp) setBattle(s, opp.instanceId, host.instanceId)
                                else setBattle(s, host.instanceId, opp?.instanceId ?? null)
                            }
                            const suffix = role === "blocker" ? " role:blocker" : ""
                            const runFire = () =>
                                shoot(
                                    `${card.cardId} ${labelPrefix}:${ev} turn:${tp}${suffix}`,
                                    () => fireTrigger(s, "p1", host, ev, role, opp?.instanceId, undefined, needsByOpponent ? true : undefined),
                                    s,
                                )
                            if (needsSoulCore && !variant.soul) withSoulCoreOn(s, host, runFire)
                            else runFire()
                            fired++
                        }
                    }
                }
            } finally {
                if (fieldInst && fieldInst.instanceId !== (prevSoul?.zone === "instance" ? prevSoul.instanceId : undefined)) delete fieldInst.soulCoreOn
                if (holder) holder.soulCore = prevSoul ?? null
                if (prevSummonedBy === undefined) delete host.summonedBy
                else host.summonedBy = prevSummonedBy
            }
        }
    } finally {
        s.players.p1.burstSet = prevBurstSet
        s.players.p1.life = prevLife
        s.attacksThisTurn = prevAttacks
        host.isRested = prevRested
        if (tempBunshinInst) delete tempBunshinInst.bunshinOf
        s.turnPlayer = "p1"
        s.phase = "attack"
    }
    return fired
}

// SMOKE_SHARD=i/n が指定されたときは、全カード総当たりも i 番目の組だけ回す（part190 が単独で最長になるのを防ぐ）
export function parseShard(raw: string | undefined): { index: number; total: number } | undefined {
    if (raw === undefined || raw.trim() === "") return undefined
    const m = /^(\d+)\/(\d+)$/.exec(raw.trim())
    if (!m) throw new Error(`SMOKE_SHARD の形式が不正です（"i/n" の形で指定してください）: ${raw}`)
    const index = Number(m[1])
    const total = Number(m[2])
    if (total < 1 || index < 1 || index > total) {
        throw new Error(`SMOKE_SHARD の範囲が不正です（1 <= i <= n にしてください）: ${raw}`)
    }
    return { index, total }
}

export function fireAll(
    hooks: FireHooks = {},
    shard?: { index: number; total: number },
): { fired: number; crashed: number; crashes: string[] } {
let fired = 0
let crashed = 0
const crashes: string[] = []
console.log("=== 全効果エントリの火入れ（例外なし・選択待ちが残らない・保存則を維持） ===")
// FIRE_ONLY（cardId の | 区切り）：自分が足したカードだけを発火させる（scripts/check-own-coverage.sh。全カードは記録つきで15分以上かかる）
const only = process.env.FIRE_ONLY ? new Set(process.env.FIRE_ONLY.split("|")) : undefined
const targets = (shard ? CARDS.filter((_, idx) => idx % shard.total === shard.index - 1) : CARDS).filter((c) => only === undefined || only.has(c.cardId))
for (const card of targets) {
    const effects = (card.effects ?? []) as EffectDef[]
    if (effects.length === 0) continue
    // 発火1回ぶん：直前→実行→選択待ちの解消→直後。label はエントリ・誘発名・ターンなどの識別
    const shoot = (label: string, run: () => void, s: GameState): void => {
        hooks.onFire?.({ card, label }, s, "before")
        run()
        const onPending = hooks.onPending ? (st: GameState) => hooks.onPending!({ card, label }, st) : undefined
        if (!drain(s, onPending)) throw new Error(`選択待ちが解消しない（${label}）`)
        hooks.onFire?.({ card, label }, s, "after")
    }
    try {
        const { s, selfInst } = buildBoard(card)
        hooks.setup?.(s, card)
        // バーストを持つマジックはバーストエリアに伏せておく（保存則の数に入れるため、数える前に置く）
        const hasBurst = effects.some((e) => e.kind === "burst")
        if (card.type === "magic" && hasBurst) {
            s.players.p1.burst = card.cardId
            s.players.p1.burstSet = true
        }
        const before = totalCards(s)
        // (1) マジックは両タイミングで使用する（triggerCounter を持つものはそれも撃つ）
        if (card.type === "magic") {
            const prevBurstSet = s.players.p1.burstSet
            // 使用中にしないまま撃つので、placeSelfOnField が伏せたバーストの1枚を「このマジック」と取り違えて場へ移す（BSC23-052）。撃つ間だけバーストを外す
            const prevBurst = s.players.p1.burst
            s.players.p1.burst = null
            try {
                for (const timing of ["main", "flash"] as const) {
                    const needsBurstSet = effects.some(
                        (e) => e.kind === "magic" && e.timing === timing && e.condition !== undefined && "ownBurstSet" in e.condition && e.condition.ownBurstSet === true,
                    )
                    if (needsBurstSet) s.players.p1.burstSet = true
                    const target = s.players.p2.field.spirits[0]
                    setBattle(s, s.players.p1.field.spirits[0]?.instanceId ?? null, target?.instanceId ?? null)
                    shoot(`${card.cardId} magic:${timing}`, () => resolveMagic(s, "p1", card.cardId, timing, target?.instanceId), s)
                }
            } finally {
                s.players.p1.burstSet = prevBurstSet
                s.players.p1.burst = prevBurst
            }
            const tcEntries = effects.filter((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === "triggerCounter")
            if (tcEntries.length > 0) {
                const p2Ult = s.players.p2.field.ultimates[0]
                const guardPick = tcEntries.find((e) => e.guardIfHitCard !== undefined)?.guardIfHitCard
                const guardColors = guardPick?.color ? (Array.isArray(guardPick.color) ? guardPick.color : [guardPick.color]) : undefined
                const hitCard = guardColors
                    ? CARDS.find((c) => guardColors.some((col) => c.colors.includes(col)))
                    : FILLER.spirit
                if (p2Ult) setBattle(s, p2Ult.instanceId, null)
                shoot(
                    `${card.cardId} magic:triggerCounter`,
                    () => resolveMagic(s, "p1", card.cardId, "triggerCounter", undefined, true, undefined, hitCard?.cardId, false, p2Ult?.instanceId),
                    s,
                )
                fired++
            }
            const zeroEntries = effects.filter((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && (e.timing === "zeroCounter" || e.timing === "paidZeroCounter"))
            if (zeroEntries.length > 0) {
                const zb = buildBoard(card)
                hooks.setup?.(zb.s, card)
                const target = zb.s.players.p2.field.spirits[0]
                const zt = zeroEntries[0]!.timing
                shoot(
                    `${card.cardId} magic:${zt}`,
                    () => resolveMagic(zb.s, "p1", card.cardId, zt, target?.instanceId),
                    zb.s,
                )
                fired++
            }
            // バーストとして発動（条件の出来事は起こさず、条件を無視する発動の口を使う）
            if (hasBurst) {
                const target = s.players.p2.field.spirits[0]
                setBattle(s, s.players.p1.field.spirits[0]?.instanceId ?? null, target?.instanceId ?? null)
                shoot(`${card.cardId} burst`, () => void activateBurstCard(s, "p1", card.cardId, "set", true), s)
                fired++
            }
        }
        // (1b) マジック以外のバースト：**別の盤面を作り直して**撃つ。
        // テスト対象は buildBoard で場に置かれているので、同じ盤面でバーストエリアにも置くと
        // 同じカードが2枚になり、「このカードを召喚する」が場の分とは別にもう1体を出してしまう。
        // バースト専用の盤面では場に置かず、バーストエリアの1枚だけをそのカードにする
        // （実際の対戦でバーストのカードが場に無い状態に合わせる）。保存則はこの盤面の中で閉じて確かめる
        if (card.type !== "magic" && hasBurst) {
            const bb = buildBoard(card)
            hooks.setup?.(bb.s, card)
            if (bb.selfInst) {
                for (const zone of [bb.s.players.p1.field.spirits, bb.s.players.p1.field.ultimates, bb.s.players.p1.field.nexuses, bb.s.players.p1.field.grandwalkers]) {
                    const i = zone.findIndex((x) => x.instanceId === bb.selfInst!.instanceId)
                    if (i >= 0) zone.splice(i, 1)
                }
            }
            bb.s.players.p1.burst = card.cardId
            bb.s.players.p1.burstSet = true
            const burstBefore = totalCards(bb.s)
            const target = bb.s.players.p2.field.spirits[0]
            setBattle(bb.s, bb.s.players.p1.field.spirits[0]?.instanceId ?? null, target?.instanceId ?? null)
            shoot(`${card.cardId} burst`, () => void activateBurstCard(bb.s, "p1", card.cardId, "set", true), bb.s)
            fired++
            if (process.env["COV_OUT"] && effects.some((e) => e.kind === "aura" && e.aura.lentOnly)) {
                for (const inst of [...bb.s.players.p1.field.spirits, ...bb.s.players.p1.field.ultimates]) effectiveBp(bb.s, "p1", inst)
            }
            const burstAfter = totalCards(bb.s)
            if (burstAfter !== burstBefore) {
                throw new Error(`カードの総数が変わった（バースト盤面 ${burstBefore} → ${burstAfter}）`)
            }
        }
        // (1c) 手札の freeSummonFromHand（「自分のスピリットが破壊されたとき、コストを支払わずに召喚できる」）：
        // テスト対象が**手札にある**ときにだけ破壊の列へ収集されるので、**別の盤面**で手札に置き、
        // filter に合う自分のスピリットを相手の効果で破壊して列に載せる。保存則はこの盤面の中で閉じて確かめる
        const freeSummonEntries = effects.filter((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritDestroyed")
        if (freeSummonEntries.length > 0) {
            const fb = buildBoard(card)
            hooks.setup?.(fb.s, card)
            if (fb.selfInst) {
                for (const zone of [fb.s.players.p1.field.spirits, fb.s.players.p1.field.ultimates, fb.s.players.p1.field.nexuses, fb.s.players.p1.field.grandwalkers]) {
                    const i = zone.findIndex((x) => x.instanceId === fb.selfInst!.instanceId)
                    if (i >= 0) zone.splice(i, 1)
                }
            }
            const hasTegamotoOnly = freeSummonEntries.every((e) => e.zones !== undefined && e.zones.includes("tegamoto") && !e.zones.includes("hand"))
            if (hasTegamotoOnly) fb.s.players.p1.tegamoto.push(card.cardId)
            else fb.s.players.p1.hand.push(card.cardId)
            fb.s.turnPlayer = "p1"
            fb.s.phase = "main"
            // 破壊される側の駒を先に全部置いてから数える（保存則の基準）
            const victims: { id: string; victim: ReturnType<typeof createInstance> }[] = []
            for (const e of freeSummonEntries) {
                const victimCard = freeSummonVictim(card, e as unknown as Record<string, unknown>)
                if (!victimCard || (victimCard.type !== "spirit" && victimCard.type !== "ultimate")) continue
                const victim = victimCard.type === "ultimate" ? putUltimate(fb.s, "p1", victimCard, maxCores(victimCard)) : put(fb.s, "p1", victimCard, maxCores(victimCard))
                victims.push({ id: e.id, victim })
            }
            const freeBefore = totalCards(fb.s)
            for (const { id, victim } of victims) {
                shoot(
                    `${id} freeSummonFromHand`,
                    () => void destroySpirit(fb.s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" }),
                    fb.s,
                )
                fired++
            }
            const freeAfter = totalCards(fb.s)
            if (freeAfter !== freeBefore) {
                throw new Error(`カードの総数が変わった（手札召喚盤面 ${freeBefore} → ${freeAfter}）`)
            }
        }
        if (selfInst) {
            // (2) 誘発効果：カードが持つトリガーをすべて撃つ
            const trigEffects = effects.filter((e): e is Extract<EffectDef, { kind: "triggered" }> => e.kind === "triggered")
            const triggers = new Set<TriggerEvent>()
            for (const e of trigEffects) triggers.add(e.trigger)
            // **自分のターン／相手のターンの両方**で撃つ。『相手のターン』条件の効果は
            // turnPlayer を固定したままだと一度も発火しない（BS09-021 武士インパラー等）
            for (const ev of triggers) {
                fired += fireTriggeredEvent(s, card, selfInst, ev, trigEffects.filter((e) => e.trigger === ev), "trigger", shoot)
            }
            // (2b) の合体前にブレイヴ単体状態の symbolWhenSummoning を読む（合体後はスピリット状態限定の効果が止まるため）
            if (
                process.env["COV_OUT"] &&
                card.type === "brave" &&
                effects.some((e) => e.kind === "symbolWhenSummoning")
            ) {
                s.turnPlayer = "p1"
                s.phase = "main"
                shoot(`${card.cardId} summon-path:brave`, () => readSummonPathEffects(s), s)
                s.phase = "attack"
            }
            // (2b) ブレイヴの【合体時】：p1 の別のスピリットに合体させ、合体先の誘発として撃つ
            if (card.type === "brave") {
                // 合体条件を満たす合体先にする。満たさない合体は効果の途中で分離される（#713）ので【合体時】が撃てない
                const host = braveHostFor(s, selfInst.instanceId, card.cardId)
                if (host) {
                    attachBrave(s, "p1", host, selfInst)
                    refreshLevelAsOverrides(s)
                    for (const ev of triggers) {
                        fired += fireTriggeredEvent(s, card, host, ev, trigEffects.filter((e) => e.trigger === ev), "combined trigger", shoot)
                    }
                    s.turnPlayer = "p1"
                }
            }
            // (2c) スピリット／アルティメットの【合体時】誘発：盤面に用意したブレイヴを合体させて whileCombined エントリを撃つ
            if ((card.type === "spirit" || card.type === "ultimate") && trigEffects.some((e) => e.whileCombined)) {
                const braveInst = spareBraveFor(s, selfInst)
                if (braveInst) {
                    attachBrave(s, "p1", selfInst, braveInst)
                    refreshLevelAsOverrides(s)
                    const combinedTriggers = new Set<TriggerEvent>()
                    for (const e of trigEffects) if (e.whileCombined) combinedTriggers.add(e.trigger)
                    for (const ev of combinedTriggers) {
                        fired += fireTriggeredEvent(s, card, selfInst, ev, trigEffects.filter((e) => e.trigger === ev && e.whileCombined), "combined trigger", shoot)
                    }
                }
            }
            // (2d) 異魔神ブレイヴの【左合体時】／【右合体時】：枠を指定して合体させてから撃つ。
            // (2b) の合体は条件に合う最初の枠（左）に入るので、右限定のエントリは永久に発火しない
            if (process.env["COV_OUT"] && card.type === "brave") {
                for (const slot of ["left", "right", "single"] as const) {
                    const slotEntries = trigEffects.filter((e) => e.whileCombined === slot)
                    if (!effects.some((e) => "whileCombined" in e && (slot === "single" ? e.whileCombined === true : e.whileCombined === slot))) continue
                    const sb = buildBoard(card)
                    hooks.setup?.(sb.s, card)
                    if (!sb.selfInst) continue
                    const host = braveHostFor(sb.s, sb.selfInst.instanceId, card.cardId)
                    if (!host) continue
                    attachBrave(sb.s, "p1", host, sb.selfInst, { slot })
                    refreshLevelAsOverrides(sb.s)
                    const sbBefore = totalCards(sb.s)
                    for (const ev of new Set(slotEntries.map((e) => e.trigger))) {
                        fired += fireTriggeredEvent(sb.s, card, host, ev, slotEntries.filter((e) => e.trigger === ev), `combined-${slot} trigger`, shoot)
                    }
                    // 枠限定の継続効果・battleWon もこの盤面で読む／撃つ
                    sb.s.turnPlayer = "p1"
                    sb.s.phase = "attack"
                    // バトルを立てると selfBpAtLeast 条件の constraint で BP 計算が再帰する既存不具合（BS34-059）を踏むので立てない
                    shoot(`${card.cardId} combined-${slot} continuous`, () => readContinuousEffects(sb.s), sb.s)
                    if (effects.some((e) => e.kind === "keyword" && e.keyword === "funsai")) {
                        shoot(`${card.cardId} combined-${slot} funsai`, () => resolveFunsai(sb.s, "p1", host), sb.s)
                    }
                    let addedLosers = 0
                    for (const e of effects) {
                        if (e.kind !== "battleWon" || e.whileCombined !== slot) continue
                        const loserCard = e.loserKinds?.includes("ultimate") ? CARDS.find((c) => c.type === "ultimate") : undefined
                        const loser = loserCard ? putUltimate(sb.s, "p2", loserCard, maxCores(loserCard)) : sb.s.players.p2.field.spirits[0]
                        if (loserCard) addedLosers++
                        shoot(`${e.id} combined-${slot} battleWon`, () => fireBattleWonTriggers(sb.s, "p1", host, e.role === "blocker" ? "blocker" : "attacker", loser), sb.s)
                        fired++
                    }
                    if (totalCards(sb.s) !== sbBefore + addedLosers) throw new Error(`カードの総数が変わった（${slot}合体盤面 ${sbBefore + addedLosers} → ${totalCards(sb.s)}）`)
                }
            }
            // (3) バトル勝利誘発：**勝者に条件がある**（「〇〇が勝ったとき」）ので、
            //     エントリごとに条件（名前・系統・キーワード）を満たす勝者を盤面から選んで渡す
            for (const e of effects) {
                if (e.kind !== "battleWon") continue
                const cond = e as unknown as Record<string, unknown>
                const winner = pickWinner(s, cond) ?? selfInst
                for (const role of ["attacker", "blocker"] as const) {
                    for (const tp of ["p1", "p2"] as PlayerId[]) {
                        s.turnPlayer = tp
                        shoot(`${e.id} battleWon:${role} turn:${tp}`, () => fireBattleWonTriggers(s, "p1", winner, role), s)
                        fired++
                    }
                }
                s.turnPlayer = "p1"
            }
        }
        // (4) フィールド誘発：マジックの lentOnly（selfInst === null）も含めてエントリ条件ごとに撃つ
        fired += fireFieldEvents(s, card, selfInst, effects, shoot)
        // (5) ステップ誘発：カードが持つステップを、自分ターン／相手ターンの両方で撃つ
        const steps = new Set<Phase>()
        for (const e of effects) if (e.kind === "step") {
            if (e.step === "each") for (const p of PHASES) steps.add(p)
            else steps.add(e.step)
        }
        for (const st of steps.size > 0 ? [...steps] : []) {
            // condition.soulCoreIn（ソウルコアがトラッシュ／フィールドにあるとき）は、その場所にソウルコアを置いてからも撃つ
            const soulSpecs = effects.flatMap((e) =>
                e.kind === "step" && (e.step === st || e.step === "each") && e.condition && typeof e.condition === "object" && "soulCoreIn" in e.condition ? [e.condition.soulCoreIn] : [],
            )
            for (const spec of [undefined, ...soulSpecs]) {
                const holder = spec === undefined ? undefined : s.players[spec.whose === "own" ? "p1" : "p2"]
                const prevSoul = holder?.soulCore
                const fieldInst = holder && spec?.zone === "field" ? (holder === s.players.p1 && selfInst ? selfInst : [...holder.field.spirits, ...holder.field.nexuses][0]) : undefined
                if (holder && spec) {
                    if (spec.zone !== "field") holder.soulCore = { zone: spec.zone }
                    else if (fieldInst) {
                        holder.soulCore = { zone: "instance", instanceId: fieldInst.instanceId }
                        fieldInst.soulCoreOn = true
                    }
                }
                const stepEntries = effects.filter((e): e is Extract<EffectDef, { kind: "step" }> => e.kind === "step" && (e.step === st || e.step === "each"))
                // levels がエントリごとに違う（Lv1とLv2で別エントリ）ので、エントリごとにLvを合わせて撃つ
                const prevCores = selfInst?.cores
                try {
                    for (const entry of stepEntries.length > 0 ? stepEntries : [undefined]) {
                        if (selfInst && entry) coresForLevels(card, selfInst, entry.levels)
                        for (const tp of ["p1", "p2"] as PlayerId[]) {
                            s.turnPlayer = tp
                            s.phase = st
                            const runStep = () => shoot(`${card.cardId} step:${st} turn:${tp}${spec ? ` soulCoreIn:${spec.whose}/${spec.zone}` : ""}`, () => fireStepTriggers(s, st), s)
                            if (selfInst && entry && hasSelfSoulCoreCond(entry.condition)) withSoulCoreOn(s, selfInst, runStep)
                            else runStep()
                            fired++
                        }
                    }
                } finally {
                    if (selfInst && prevCores !== undefined) selfInst.cores = prevCores
                    if (fieldInst && fieldInst.instanceId !== (prevSoul?.zone === "instance" ? prevSoul.instanceId : undefined)) delete fieldInst.soulCoreOn
                    if (holder) holder.soulCore = prevSoul ?? null
                }
            }
        }
        // (6) 継続効果は「読まれた時点」で計測されるので、そのカードの継続効果が効くステップで読み直す。
        // 全カード×7ステップ×両ターンで読むと smoke 全体の9割超の時間を使っていた（2026-09-28 計測）。
        // 絞った後も smoke 全体の7割を使っていた（2026-11-07）ので、計測する実行（COV_OUT あり）でだけ読む
        const contPhases = process.env["COV_OUT"] ? continuousPhases(effects) : []
        const contNeedsSoul = selfInst !== null && effects.some((e) => !TRIGGERED_KINDS.has(e.kind) && hasSelfSoulCoreCond((e as { condition?: unknown }).condition))
        const contSoulTarget = selfInst && selfInst.braveCombined ? (hostsOf(s.players.p1, selfInst)[0] ?? selfInst) : selfInst
        const runContinuous = () => {
            for (const ph of contPhases) {
                for (const tp of ["p1", "p2"] as PlayerId[]) {
                    s.turnPlayer = tp
                    s.phase = ph
                    shoot(
                        `${card.cardId} continuous turn:${tp} phase:${ph}`,
                        () => {
                            refreshLevelAsOverrides(s)
                            readContinuousEffects(s)
                        },
                        s,
                    )
                }
            }
        }
        if (contPhases.length > 0) {
            // Lv限定の継続効果（Lv2だけ等）は最高Lv盤面では無効なので、エントリの levels ごとに合わせて読む
            const levelSpecs = [...new Set(effects.flatMap((e) => ("levels" in e && Array.isArray(e.levels) ? [e.levels.join(",")] : [])))]
            const runAtLevels = () => {
                if (!selfInst || levelSpecs.length === 0) {
                    runContinuous()
                    return
                }
                const prevCores = selfInst.cores
                try {
                    for (const spec of levelSpecs) {
                        coresForLevels(card, selfInst, spec.split(",").map(Number))
                        runContinuous()
                    }
                } finally {
                    selfInst.cores = prevCores
                    refreshLevelAsOverrides(s)
                }
            }
            runAtLevels()
            if (contNeedsSoul && contSoulTarget) withSoulCoreOn(s, contSoulTarget, runAtLevels)
        }
        // (6b) 召喚の手続きでしか読まれない効果（symbolWhenSummoning／summonConditionIgnore／summonNeedsCost）も、
        // 計測する実行でだけ読む。召喚は自分のメインステップの手続きなので、ターンとフェーズをそれに合わせる
        if (
            process.env["COV_OUT"] &&
            effects.some((e) => e.kind === "symbolWhenSummoning" || e.kind === "summonConditionIgnore" || e.kind === "summonNeedsCost" || e.kind === "accelNeedsCost")
        ) {
            s.turnPlayer = "p1"
            s.phase = "main"
            shoot(`${card.cardId} summon-path`, () => readSummonPathEffects(s), s)
        }
        // (6c) 少数の継続効果（constraint/constraintGrant/levelAs/costDelta/symbolAddGrant/globalConstraint）の前提を組んで読む
        if (process.env["COV_OUT"]) {
            if (effects.some((e) => e.kind === "constraint" || e.kind === "constraintGrant")) {
                shoot(`${card.cardId} constraint`, () => readConstraintEffects(s, card, selfInst, effects), s)
            }
            if (effects.some((e) => e.kind === "levelAs" || e.kind === "costDelta" || e.kind === "symbolAddGrant")) {
                shoot(`${card.cardId} refresh-continuous`, () => readRefreshEffects(s, card, selfInst, effects), s)
            }
            if (effects.some((e) => e.kind === "globalConstraint")) {
                shoot(`${card.cardId} battleLock`, () => readGlobalConstraintEffects(s, card, selfInst, effects), s)
            }
        }
        // (6c) reviveOnDestroy：破壊を伴う復活効果は、計測する実行で専用盤面を作って破壊を通す
        if (process.env["COV_OUT"] && effects.some((e) => e.kind === "reviveOnDestroy")) {
            fired += fireReviveOnDestroy(card, effects, hooks, shoot)
        }
        // (6c) aura：合体・バーストセット・バトル中・アルティメット対象などの前提を組んで effectiveBp を読む
        if (process.env["COV_OUT"] && effects.some((e) => e.kind === "aura")) {
            shoot(`${card.cardId} aura`, () => readAuraEffects(s, card, selfInst, effects), s)
        }
        // (6c) immunityGrant：破壊・バウンス・マジック耐性の判定は readContinuousEffects では呼ばれないため明示的に読む
        if (process.env["COV_OUT"] && effects.some((e) => e.kind === "immunityGrant")) {
            shoot(`${card.cardId} immunityGrant`, () => readImmunityGrantEffects(s, card, selfInst, effects), s)
        }
        // (6c) costMod：手札自身の置換・場の発生源による置換/加算を条件と対象カードに合わせて読む
        if (process.env["COV_OUT"] && effects.some((e) => e.kind === "costMod")) {
            shoot(`${card.cardId} costMod`, () => readCostModEffects(s, card, effects), s)
        }
        // (6c) uTriggerGuard（相手のUトリガーで置かれる場面）/ colorAs（最高Lv以外限定）/ superArmor（相手の色付きマジックの対象になる場面）
        if (process.env["COV_OUT"]) {
            for (const e of effects) {
                if (e.kind !== "uTriggerGuard") continue
                const ultCard =
                    e.ultimateMaxCost !== undefined
                        ? U_TRIGGER_ULTIMATES.find((c) => (c.cost ?? 99) <= e.ultimateMaxCost!)
                        : U_TRIGGER_ULTIMATES[0]
                if (!ultCard) continue
                const ub = buildBoard(card)
                hooks.setup?.(ub.s, card)
                const p2Ult = putUltimate(ub.s, "p2", ultCard, maxCores(ultCard))
                ub.s.players.p1.deck.unshift(card.cardId)
                ub.s.turnPlayer = "p2"
                ub.s.phase = "attack"
                const ubBefore = totalCards(ub.s)
                shoot(`${card.cardId} uTriggerGuard`, () => fireTrigger(ub.s, "p2", p2Ult, "onAttack"), ub.s)
                const ubAfter = totalCards(ub.s)
                if (ubAfter !== ubBefore) {
                    throw new Error(`カードの総数が変わった（Uトリガーガード盤面 ${ubBefore} → ${ubAfter}）`)
                }
            }
            if (selfInst && effects.some((e) => e.kind === "colorAs" && Array.isArray(e.levels) && !e.levels.includes(currentLevel(selfInst).level))) {
                const prevCores = selfInst.cores
                try {
                    for (const e of effects) {
                        if (e.kind !== "colorAs" || !Array.isArray(e.levels)) continue
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (!lvRow || lvRow.cores === selfInst.cores) continue
                        selfInst.cores = lvRow.cores
                        shoot(`${card.cardId} colorAs:lv${lvRow.level}`, () => refreshLevelAsOverrides(s), s)
                    }
                } finally {
                    selfInst.cores = prevCores
                    refreshLevelAsOverrides(s)
                }
            }
            if (selfInst && effects.some((e) => e.kind === "keyword" && (e.keyword === "superArmor" || e.keyword === "heavyArmor" || e.keyword === "superHeavyArmor"))) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || (e.keyword !== "superArmor" && e.keyword !== "heavyArmor" && e.keyword !== "superHeavyArmor")) continue
                    const cols = e.colors ?? ["red", "purple", "green", "white", "yellow", "blue"]
                    const sb = buildBoard(card)
                    hooks.setup?.(sb.s, card)
                    if (!sb.selfInst) continue
                    let targetInst = sb.selfInst
                    let targetKind: "spirit" | "ultimate" = card.type === "ultimate" ? "ultimate" : "spirit"
                    if (card.type === "brave") {
                        const host = braveHostFor(sb.s, sb.selfInst.instanceId, card.cardId)
                        if (!host) continue
                        attachBrave(sb.s, "p1", host, sb.selfInst, e.whileCombined === "left" || e.whileCombined === "right" ? { slot: e.whileCombined } : undefined)
                        targetInst = host
                        targetKind = getCard(host.cardId).type === "ultimate" ? "ultimate" : "spirit"
                    }
                    const magicMap = targetKind === "ultimate" ? OPPONENT_ULTIMATE_MAGIC_BY_COLOR : OPPONENT_SPIRIT_MAGIC_BY_COLOR
                    const chosen = cols.map((col) => magicMap.get(col)).find((x) => x !== undefined)
                    if (!chosen) continue
                    if (targetKind === "ultimate") {
                        sb.s.players.p1.field.spirits = []
                        sb.s.players.p1.field.ultimates = [targetInst]
                    } else {
                        sb.s.players.p1.field.spirits = [targetInst]
                        sb.s.players.p1.field.ultimates = []
                    }
                    targetInst.isRested = false
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(sb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) sb.selfInst.cores = lvRow.cores
                    }
                    refreshLevelAsOverrides(sb.s)
                    sb.s.turnPlayer = "p2"
                    sb.s.phase = chosen.timing === "main" ? "main" : "attack"
                    const sbBefore = totalCards(sb.s)
                    shoot(
                        `${card.cardId} ${e.keyword}`,
                        () => resolveMagic(sb.s, "p2", chosen.card.cardId, chosen.timing, targetInst.instanceId),
                        sb.s,
                    )
                    const sbAfter = totalCards(sb.s)
                    if (sbAfter !== sbBefore) {
                        throw new Error(`カードの総数が変わった（装甲盤面 ${sbBefore} → ${sbAfter}）`)
                    }
                }
            }
            if (selfInst && BUNSAN_TARGET_MAGIC && effects.some((e) => e.kind === "keyword" && e.keyword === "bunsan")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "bunsan") continue
                    const bb = buildBoard(card)
                    hooks.setup?.(bb.s, card)
                    if (!bb.selfInst) continue
                    let battler = bb.selfInst
                    if (card.type === "brave" && e.whileCombined) {
                        const host = braveHostFor(bb.s, bb.selfInst.instanceId, card.cardId)
                        if (!host) continue
                        attachBrave(bb.s, "p1", host, bb.selfInst)
                        battler = host
                    } else if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(bb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) bb.selfInst.cores = lvRow.cores
                    }
                    bb.s.turnPlayer = "p1"
                    bb.s.phase = "attack"
                    bb.s.battle = { attackerInstanceId: battler.instanceId, blockerInstanceId: null, directed: false }
                    const bbBefore = totalCards(bb.s)
                    shoot(
                        `${card.cardId} bunsan`,
                        () => resolveMagic(bb.s, "p1", BUNSAN_TARGET_MAGIC.cardId, "flash", undefined, true, undefined, undefined, true),
                        bb.s,
                    )
                    const bbAfter = totalCards(bb.s)
                    if (bbAfter !== bbBefore) {
                        throw new Error(`カードの総数が変わった（分散盤面 ${bbBefore} → ${bbAfter}）`)
                    }
                }
            }
            // (6c) activated（起動効果）：別盤面で条件・コストの補助を整えて起動する
            if (selfInst && effects.some((e) => e.kind === "activated")) {
                for (const e of effects) {
                    if (e.kind !== "activated") continue
                    const ab = buildBoard(card)
                    hooks.setup?.(ab.s, card)
                    if (!ab.selfInst) continue
                    ab.s.players.p1.reserve = Math.max(ab.s.players.p1.reserve, 20)
                    if (Array.isArray(e.levels) && e.levels.length > 0) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) ab.selfInst.cores = lvRow.cores
                    } else {
                        ab.selfInst.cores = Math.max(ab.selfInst.cores, 4)
                    }
                    const isSelfRefresh =
                        e.action.type === "pay" && e.action.then?.type === "refresh" && "target" in e.action.then && e.action.then.target === "self"
                    ab.selfInst.isRested = isSelfRefresh
                    ab.s.players.p1.burst = FILLER.magic.cardId
                    ab.s.players.p1.burstSet = true
                    ab.s.turnPlayer = e.phaseTurn?.turn === "opponent" ? "p2" : "p1"
                    ab.s.priorityPlayer = "p1"
                    ab.s.phase = e.phaseTurn?.phase ?? (e.timing === "main" ? "main" : "attack")
                    ab.s.isFlashTiming = e.timing === "flash" || e.timing === "flashBattle"
                    if (e.timing === "attackInstead") {
                        ab.s.turn = Math.max(ab.s.turn, 2)
                    } else if (ab.s.phase === "attack") {
                        const attacker = card.type === "nexus" ? ab.s.players.p1.field.spirits[0] : ab.selfInst
                        if (attacker) setBattle(ab.s, attacker.instanceId, ab.s.players.p2.field.spirits[0]?.instanceId ?? null)
                    }
                    const findAction = (node: unknown, t: string): Record<string, unknown> | null => {
                        if (Array.isArray(node)) {
                            for (const x of node) {
                                const hit = findAction(x, t)
                                if (hit) return hit
                            }
                            return null
                        }
                        if (node === null || typeof node !== "object") return null
                        const rec = node as Record<string, unknown>
                        if (rec["type"] === t) return rec
                        for (const v of Object.values(rec)) {
                            const hit = findAction(v, t)
                            if (hit) return hit
                        }
                        return null
                    }
                    const sumAct = findAction(e.action, "summon")
                    if (sumAct) {
                        const inc = typeof sumAct["nameIncludes"] === "string" ? sumAct["nameIncludes"] : undefined
                        const fam = sumAct["familyFilter"]
                        const cand = CARDS.find(
                            (c) =>
                                c.type === "spirit" &&
                                (!inc || c.name.includes(inc)) &&
                                (!fam || (typeof fam === "string" ? c.family.includes(fam) : Array.isArray(fam) && fam.some((f) => c.family.includes(f)))),
                        )
                        if (cand) ab.s.players.p1.hand.push(cand.cardId)
                    }
                    const refAct = findAction(e.action, "refresh")
                    if (refAct && refAct["target"] !== "self") {
                        const f = refAct["filter"] as { nameContains?: string; kinds?: string[] } | undefined
                        const cand = CARDS.find(
                            (c) =>
                                (!f?.kinds || f.kinds.includes(c.type)) &&
                                (!f?.nameContains || c.name.includes(f.nameContains)),
                        )
                        if (cand) {
                            const inst = cand.type === "ultimate" ? putUltimate(ab.s, "p1", cand, maxCores(cand)) : put(ab.s, "p1", cand, maxCores(cand))
                            inst.isRested = true
                        }
                    }
                    const moveAct = findAction(e.action, "moveCards")
                    if (moveAct && moveAct["from"] === "trash") {
                        const pick = (moveAct["pick"] ?? {}) as { cardType?: string | string[]; family?: string | string[]; color?: string | string[]; team?: string | string[] }
                        const types = pick.cardType === undefined ? null : [pick.cardType].flat()
                        const fams = pick.family === undefined ? null : [pick.family].flat()
                        const cols = pick.color === undefined ? null : [pick.color].flat()
                        const teams = pick.team === undefined ? null : [pick.team].flat()
                        const cand = CARDS.find(
                            (c) =>
                                (!types || types.includes(c.type)) &&
                                (!fams || fams.some((f) => (c.family ?? []).includes(f))) &&
                                (!cols || cols.some((col) => c.colors.includes(col as never))) &&
                                (!teams || teams.some((tm) => (c.team ?? []).includes(tm))),
                        )
                        if (cand) ab.s.players.p1.trashCards.push(cand.cardId)
                    }
                    if (hasSelfSoulCoreCond(e.condition) || actionUsesSelfSoulCore(e.action)) {
                        ab.s.players.p1.soulCore = { zone: "instance", instanceId: ab.selfInst.instanceId }
                        ab.selfInst.soulCoreOn = true
                    } else if (JSON.stringify(e.action).includes('"type":"moveSoulCore"')) {
                        ab.s.players.p1.soulCore = { zone: "reserve" }
                    }
                    const abBefore = totalCards(ab.s)
                    shoot(
                        `${card.cardId} activated:${e.id}`,
                        () => void handleAction(ab.s, "p1", { type: "activateAbility", instanceId: ab.selfInst!.instanceId, effectId: e.id }),
                        ab.s,
                    )
                    const abAfter = totalCards(ab.s)
                    if (abAfter !== abBefore) {
                        throw new Error(`カードの総数が変わった（起動盤面 ${abBefore} → ${abAfter}）`)
                    }
                }
            }
            // (6c) handActivated（手札から使う効果・【アクセル】等）：別盤面で手札に置き、タイミングに合わせて使う。
            // 回収・破棄の pick に合う駒は、moveCards の from ごとに候補を探してそのゾーンへ足す
            if (effects.some((e) => e.kind === "handActivated")) {
                for (const e of effects) {
                    if (e.kind !== "handActivated" || e.timing === "onOpponentMagicUse") continue
                    const hb = buildBoard(card)
                    hooks.setup?.(hb.s, card)
                    if (hb.selfInst) {
                        for (const zone of [hb.s.players.p1.field.spirits, hb.s.players.p1.field.ultimates, hb.s.players.p1.field.nexuses, hb.s.players.p1.field.grandwalkers]) {
                            const i = zone.findIndex((x) => x.instanceId === hb.selfInst!.instanceId)
                            if (i >= 0) zone.splice(i, 1)
                        }
                    }
                    const seedPicks = (node: unknown): void => {
                        if (Array.isArray(node)) {
                            for (const x of node) seedPicks(x)
                            return
                        }
                        if (node === null || typeof node !== "object") return
                        const rec = node as Record<string, unknown>
                        if (rec["type"] === "moveCards" && (rec["from"] === "trash" || rec["from"] === "hand" || rec["from"] === "tegamoto")) {
                            const pick = (rec["pick"] ?? {}) as {
                                cardType?: string | string[]
                                family?: string | string[]
                                color?: string | string[]
                                team?: string | string[]
                                typeTag?: string
                                hasAccel?: boolean
                            }
                            const types = pick.cardType === undefined ? null : [pick.cardType].flat()
                            const fams = pick.family === undefined ? null : [pick.family].flat()
                            const cols = pick.color === undefined ? null : [pick.color].flat()
                            const teams = pick.team === undefined ? null : [pick.team].flat()
                            const cand = CARDS.find(
                                (c) =>
                                    c.cardId !== card.cardId &&
                                    (!types || types.includes(c.type)) &&
                                    (!fams || fams.some((f) => (c.family ?? []).includes(f))) &&
                                    (!cols || cols.some((col) => c.colors.includes(col as never))) &&
                                    (!teams || teams.some((tm) => (c.team ?? []).includes(tm))) &&
                                    (!pick.typeTag || (c.typeTags ?? []).includes(pick.typeTag)) &&
                                    (!pick.hasAccel || (c.effects ?? []).some((x) => x.kind === "handActivated" && "pay" in x.cost)),
                            )
                            if (cand) {
                                if (rec["from"] === "trash") hb.s.players.p1.trashCards.push(cand.cardId)
                                else if (rec["from"] === "hand") hb.s.players.p1.hand.push(cand.cardId)
                                else hb.s.players.p1.tegamoto.push(cand.cardId)
                            }
                        }
                        for (const v of Object.values(rec)) seedPicks(v)
                    }
                    seedPicks(e.action)
                    hb.s.players.p1.reserve = Math.max(hb.s.players.p1.reserve, 20)
                    hb.s.players.p1.hand.push(card.cardId)
                    hb.s.turnPlayer = e.turn === "opponent" ? "p2" : "p1"
                    hb.s.priorityPlayer = "p1"
                    hb.s.phase = e.phase ?? (e.timing === "main" ? "main" : "attack")
                    hb.s.isFlashTiming = e.timing === "flash"
                    if (hb.s.phase === "attack") {
                        setBattle(hb.s, hb.s.players.p1.field.spirits[0]?.instanceId ?? null, hb.s.players.p2.field.spirits[0]?.instanceId ?? null)
                    }
                    const hbBefore = totalCards(hb.s)
                    shoot(
                        `${card.cardId} handActivated:${e.id}`,
                        () => void handleAction(hb.s, "p1", { type: "useHandAbility", handIndex: hb.s.players.p1.hand.length - 1, effectId: e.id }),
                        hb.s,
                    )
                    const hbAfter = totalCards(hb.s)
                    if (hbAfter !== hbBefore) {
                        throw new Error(`カードの総数が変わった（手札起動盤面 ${hbBefore} → ${hbAfter}）`)
                    }
                    fired++
                }
            }
            // (6d) accelUseWhenRevealed：デッキからオープンされたときの【アクセル】宣言でしか読まれない（F47-27）。
            // デッキ上に置いてオープンし、残り破棄の効果で宣言→発揮まで進める（対話ありで宣言に答える）
            if (effects.some((e) => e.kind === "accelUseWhenRevealed")) {
                for (const e of effects) {
                    if (e.kind !== "accelUseWhenRevealed") continue
                    const rb = buildBoard(card)
                    hooks.setup?.(rb.s, card)
                    if (rb.selfInst) {
                        for (const zone of [rb.s.players.p1.field.spirits, rb.s.players.p1.field.ultimates, rb.s.players.p1.field.nexuses, rb.s.players.p1.field.grandwalkers]) {
                            const i = zone.findIndex((x) => x.instanceId === rb.selfInst!.instanceId)
                            if (i >= 0) zone.splice(i, 1)
                        }
                    }
                    for (const inst of [...rb.s.players.p2.field.spirits, ...rb.s.players.p2.field.ultimates]) inst.isRested = true
                    rb.s.players.p1.reserve = Math.max(rb.s.players.p1.reserve, 20)
                    rb.s.players.p1.deck.unshift(card.cardId)
                    rb.s.turnPlayer = "p1"
                    rb.s.phase = "main"
                    rb.s.interactiveTargets = true
                    const rbBefore = totalCards(rb.s)
                    shoot(
                        `${card.cardId} accelUseWhenRevealed:${e.id}`,
                        () =>
                            resolveAction(rb.s, "p1", null, {
                                type: "sequence",
                                keepScope: true,
                                actions: [
                                    { type: "revealOpen", count: 1 },
                                    { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
                                ],
                            }),
                        rb.s,
                    )
                    if (totalCards(rb.s) !== rbBefore) {
                        throw new Error(`カードの総数が変わった（オープンアクセル盤面 ${rbBefore} → ${totalCards(rb.s)}）`)
                    }
                    fired++
                }
            }
            // (6c) openedBy／keywordRevealCostAs：デッキ上からキーワードでオープンされる場面でしか読まれない。
            // 開く側は同じキーワードの revealOpen＋moveCards{summonedBy} を持つ誘発から欄だけで選ぶ。
            // 非対話だと開く側の条件召喚が option より優先されて計測されない形があるので対話ありで撃つ
            if (effects.some((e) => e.kind === "openedBy" || e.kind === "keywordRevealCostAs" || e.kind === "keywordRevealCostMod")) {
                const findOpener = (keyword: string, sameTeam: boolean) => {
                    const cands: { card: CardData; entry: Extract<EffectDef, { kind: "triggered" }>; pickMismatch: boolean }[] = []
                    for (const c of CARDS) {
                        if (c.cardId === card.cardId) continue
                        if (sameTeam && !(c.team ?? []).some((t) => (card.team ?? []).includes(t))) continue
                        for (const e of c.effects ?? []) {
                            if (e.kind !== "triggered" || e.keyword !== keyword) continue
                            const json = JSON.stringify(e.action)
                            if (!json.includes(`"type":"revealOpen"`) || !json.includes(`"summonedBy":"${keyword}"`)) continue
                            const move = ((): Record<string, unknown> | null => {
                                const walk = (node: unknown): Record<string, unknown> | null => {
                                    if (Array.isArray(node)) {
                                        for (const x of node) {
                                            const hit = walk(x)
                                            if (hit) return hit
                                        }
                                        return null
                                    }
                                    if (node === null || typeof node !== "object") return null
                                    const rec = node as Record<string, unknown>
                                    if (rec["type"] === "moveCards" && rec["summonedBy"] === keyword) return rec
                                    for (const v of Object.values(rec)) {
                                        const hit = walk(v)
                                        if (hit) return hit
                                    }
                                    return null
                                }
                                return walk(e.action)
                            })()
                            const pick = move?.["pick"] as Parameters<typeof matchesPick>[1]
                            cands.push({ card: c, entry: e, pickMismatch: pick !== undefined && !matchesPick(card.cardId, pick) })
                        }
                    }
                    const rank = (t: string) => (t === "onAttack" ? 0 : t === "onSummon" ? 1 : t === "onBlock" ? 2 : 3)
                    cands.sort((a, b) => rank(a.entry.trigger) - rank(b.entry.trigger) || Number(b.pickMismatch) - Number(a.pickMismatch))
                    return cands[0]
                }
                const fireOpener = (s: GameState, inst: ReturnType<typeof createInstance>, entry: Extract<EffectDef, { kind: "triggered" }>) => {
                    if (entry.trigger === "onSummon") fireSummonTrigger(s, "p1", inst, false, [entry.id])
                    else fireTrigger(s, "p1", inst, entry.trigger, entry.trigger === "onBlock" ? "blocker" : "attacker", undefined, undefined, undefined, undefined, [entry.id])
                }
                for (const e of effects) {
                    if (e.kind === "openedBy") {
                        const opener =
                            "keyword" in e
                                ? findOpener(e.keyword, e.sameTeam === true)
                                : "keywordLabelContains" in e || "by" in e
                                  ? findOpener("hogeki", false)
                                  : "sourceName" in e
                                    ? (() => {
                                          const c = CARDS.find((x) => x.name === e.sourceName)
                                          const entry = c?.effects.find((x): x is Extract<EffectDef, { kind: "triggered" }> => x.kind === "triggered" && JSON.stringify(x.action).includes('"revealOpen"'))
                                          return c && entry ? { card: c, entry } : undefined
                                      })()
                                    : undefined
                        if (!opener) continue
                        const ob = buildBoard(card)
                        hooks.setup?.(ob.s, card)
                        if ("sourceName" in e) ob.s.players.p1.soulCore = { zone: "life" }
                        if (ob.selfInst) {
                            for (const zone of [ob.s.players.p1.field.spirits, ob.s.players.p1.field.ultimates, ob.s.players.p1.field.nexuses, ob.s.players.p1.field.grandwalkers]) {
                                const i = zone.findIndex((x) => x.instanceId === ob.selfInst!.instanceId)
                                if (i >= 0) zone.splice(i, 1)
                            }
                        }
                        const openerInst =
                            opener.card.type === "ultimate"
                                ? putUltimate(ob.s, "p1", opener.card, maxCores(opener.card))
                                : opener.card.type === "nexus"
                                  ? putNexus(ob.s, "p1", opener.card, maxCores(opener.card))
                                  : put(ob.s, "p1", opener.card, maxCores(opener.card))
                        coresForLevels(opener.card, openerInst, opener.entry.levels)
                        ob.s.players.p1.deck.unshift(FILLER.spirit.cardId)
                        ob.s.players.p1.deck.unshift(card.cardId)
                        ob.s.turnPlayer = "p1"
                        ob.s.phase = "attack"
                        ob.s.interactiveTargets = true
                        setBattle(ob.s, openerInst.instanceId, ob.s.players.p2.field.spirits[0]?.instanceId ?? null)
                        const obBefore = totalCards(ob.s)
                        shoot(`${card.cardId} openedBy:${e.id}`, () => fireOpener(ob.s, openerInst, opener.entry), ob.s)
                        if (totalCards(ob.s) !== obBefore) throw new Error(`カードの総数が変わった（openedBy盤面 ${obBefore} → ${totalCards(ob.s)}）`)
                        fired++
                    } else if ((e.kind === "keywordRevealCostAs" || e.kind === "keywordRevealCostMod") && selfInst) {
                        const revealed = CARDS.find((c) => c.cardId !== card.cardId && matchesPick(c.cardId, e.pick))
                        if (!revealed) continue
                        const kb = buildBoard(card)
                        hooks.setup?.(kb.s, card)
                        if (!kb.selfInst) continue
                        coresForLevels(card, kb.selfInst, e.levels)
                        if (e.kind === "keywordRevealCostMod") {
                            kb.s.players.p1.soulCore = { zone: "instance", instanceId: kb.selfInst.instanceId }
                            kb.selfInst.soulCoreOn = true
                        }
                        kb.s.players.p1.deck.unshift(FILLER.spirit.cardId)
                        kb.s.players.p1.deck.unshift(revealed.cardId)
                        kb.s.turnPlayer = e.phaseTurn?.turn === "opponent" ? "p2" : "p1"
                        kb.s.phase = e.phaseTurn?.phase ?? "attack"
                        kb.s.interactiveTargets = true
                        setBattle(kb.s, kb.selfInst.instanceId, kb.s.players.p2.field.spirits[0]?.instanceId ?? null)
                        const ownEntry = effects.find(
                            (x): x is Extract<EffectDef, { kind: "triggered" }> => x.kind === "triggered" && x.keyword === e.keyword,
                        )
                        if (e.kind === "keywordRevealCostAs" && e.sourceOnly && ownEntry) {
                            const kbBefore = totalCards(kb.s)
                            shoot(`${card.cardId} ${e.kind}:${e.id}`, () => fireOpener(kb.s, kb.selfInst!, ownEntry), kb.s)
                            if (totalCards(kb.s) !== kbBefore) throw new Error(`カードの総数が変わった（${e.kind}盤面 ${kbBefore} → ${totalCards(kb.s)}）`)
                        } else {
                            const opener = findOpener(e.keyword, false)
                            if (!opener) continue
                            const openerInst = put(kb.s, "p1", opener.card, maxCores(opener.card))
                            coresForLevels(opener.card, openerInst, opener.entry.levels)
                            const kbBefore = totalCards(kb.s)
                            shoot(`${card.cardId} ${e.kind}:${e.id}`, () => fireOpener(kb.s, openerInst, opener.entry), kb.s)
                            if (totalCards(kb.s) !== kbBefore) throw new Error(`カードの総数が変わった（${e.kind}盤面 ${kbBefore} → ${totalCards(kb.s)}）`)
                        }
                        fired++
                    }
                }
            }
            // (6c) kyoka（【強化】）：対応種別のマジックを1回撃って kyokaBonus を通す
            if (selfInst && effects.some((e) => e.kind === "keyword" && e.keyword === "kyoka")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "kyoka" || !e.kyoka) continue
                    const chosen = KYOKA_MAGIC_BY_KIND.get(e.kyoka)
                    if (!chosen) continue
                    const kb = buildBoard(card)
                    hooks.setup?.(kb.s, card)
                    if (!kb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(kb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) kb.selfInst.cores = lvRow.cores
                    }
                    refreshLevelAsOverrides(kb.s)
                    kb.s.turnPlayer = "p1"
                    kb.s.phase = chosen.timing === "main" ? "main" : "attack"
                    const p2Target = kb.s.players.p2.field.spirits[0]
                    if (p2Target && e.kyoka === "refresh") kb.s.players.p1.field.spirits[0]!.isRested = true
                    const kbBefore = totalCards(kb.s)
                    shoot(
                        `${card.cardId} kyoka:${e.kyoka}`,
                        () => resolveMagic(kb.s, "p1", chosen.card.cardId, chosen.timing, p2Target?.instanceId),
                        kb.s,
                    )
                    const kbAfter = totalCards(kb.s)
                    if (kbAfter !== kbBefore) {
                        throw new Error(`カードの総数が変わった（強化盤面 ${kbBefore} → ${kbAfter}）`)
                    }
                }
            }
            // (6c) soku（【神速】）：手札からフラッシュタイミングで召喚する（アルティメット以外も）
            if (effects.some((e) => e.kind === "keyword" && e.keyword === "soku")) {
                const sb = buildBoard(card)
                hooks.setup?.(sb.s, card)
                if (sb.selfInst) {
                    for (const zone of [sb.s.players.p1.field.spirits, sb.s.players.p1.field.ultimates, sb.s.players.p1.field.combinedBraves]) {
                        const idx = zone.findIndex((x) => x.instanceId === sb.selfInst!.instanceId)
                        if (idx >= 0) zone.splice(idx, 1)
                    }
                }
                sb.s.players.p1.hand.push(card.cardId)
                sb.s.players.p1.reserve = Math.max(sb.s.players.p1.reserve, 20)
                sb.s.turnPlayer = "p2"
                sb.s.phase = "attack"
                sb.s.isFlashTiming = true
                const handIndex = sb.s.players.p1.hand.length - 1
                const sbBefore = totalCards(sb.s)
                shoot(
                    `${card.cardId} soku`,
                    () => void handleAction(sb.s, "p1", { type: "summon", handIndex, mode: { kind: "soku" } } as never),
                    sb.s,
                )
                const sbAfter = totalCards(sb.s)
                if (sbAfter !== sbBefore) {
                    throw new Error(`カードの総数が変わった（神速盤面 ${sbBefore} → ${sbAfter}）`)
                }
            }
            // (6c) payAssistByExhaust：条件に合うスピリットを、発生源を疲労させて肩代わりで召喚する
            if (selfInst && effects.some((e) => e.kind === "payAssistByExhaust" && e.via !== "magic")) {
                for (const e of effects) {
                    if (e.kind !== "payAssistByExhaust" || e.via === "magic") continue
                    const flash = e.exhaustTarget === undefined && (e.via ?? "shinsoku") === "shinsoku"
                    const cand = CARDS.find((c) => {
                        if (c.cardId === card.cardId) return false
                        if (e.exhaustTarget === "ownSpiritOrUltimate") {
                            if (e.pick.cardType !== undefined) {
                                const types = Array.isArray(e.pick.cardType) ? e.pick.cardType : [e.pick.cardType]
                                if (!types.includes(c.type)) return false
                            }
                            if (e.pick.nameIncludes !== undefined) {
                                const names = Array.isArray(e.pick.nameIncludes) ? e.pick.nameIncludes : [e.pick.nameIncludes]
                                if (!names.some((n) => c.name.includes(n))) return false
                            }
                            if (e.pick.cost !== undefined) {
                                const min = typeof e.pick.cost === "number" ? e.pick.cost : e.pick.cost.min
                                const max = typeof e.pick.cost === "number" ? e.pick.cost : e.pick.cost.max
                                if (min !== undefined && c.cost < min) return false
                                if (max !== undefined && c.cost > max) return false
                            }
                            return true
                        }
                        if (c.type !== "spirit") return false
                        if (e.summonedFamily !== undefined && !(c.family ?? []).includes(e.summonedFamily)) return false
                        if (e.summonedNameIncludes !== undefined && ![e.summonedNameIncludes].flat().some((n) => c.name.includes(n))) return false
                        if (e.minBaseCost !== undefined && c.cost < e.minBaseCost) return false
                        if (flash && !(c.effects ?? []).some((x) => x.kind === "keyword" && x.keyword === "soku")) return false
                        return true
                    })
                    if (!cand) continue
                    const pb = buildBoard(card)
                    hooks.setup?.(pb.s, card)
                    if (!pb.selfInst) continue
                    coresForLevels(card, pb.selfInst, e.levels)
                    pb.selfInst.isRested = false
                    pb.s.players.p1.hand.push(cand.cardId)
                    pb.s.players.p1.reserve = Math.max(pb.s.players.p1.reserve, 20)
                    pb.s.turnPlayer = flash ? "p2" : "p1"
                    pb.s.phase = e.phase ?? (flash ? "attack" : "main")
                    if (flash) pb.s.isFlashTiming = true
                    const handIndex = pb.s.players.p1.hand.length - 1
                    const pbBefore = totalCards(pb.s)
                    shoot(
                        `${card.cardId} payAssistByExhaust:${e.id}`,
                        () => void handleAction(pb.s, "p1", { type: "summon", handIndex, ...(flash ? { mode: { kind: "soku" } } : {}), shinsokuAssistInstanceIds: [pb.selfInst!.instanceId] } as never),
                        pb.s,
                    )
                    if (totalCards(pb.s) !== pbBefore) {
                        throw new Error(`カードの総数が変わった（payAssist盤面 ${pbBefore} → ${totalCards(pb.s)}）`)
                    }
                }
            }
            // (6c) triggerCounterSummon：相手アルティメットのUトリガーヒット時に手札から召喚する
            if (effects.some((e) => e.kind === "triggerCounterSummon")) {
                const ultCard = U_TRIGGER_ULTIMATES[0]
                if (ultCard) {
                    const tb = buildBoard(card)
                    hooks.setup?.(tb.s, card)
                    if (tb.selfInst) {
                        for (const zone of [tb.s.players.p1.field.spirits, tb.s.players.p1.field.ultimates, tb.s.players.p1.field.combinedBraves]) {
                            const i = zone.findIndex((x) => x.instanceId === tb.selfInst!.instanceId)
                            if (i >= 0) zone.splice(i, 1)
                        }
                    }
                    tb.s.players.p1.hand.push(card.cardId)
                    tb.s.players.p1.reserve = Math.max(tb.s.players.p1.reserve, 20)
                    for (const sp of tb.s.players.p1.field.spirits) sp.isRested = true
                    const p2Ult = putUltimate(tb.s, "p2", ultCard, maxCores(ultCard))
                    if (CHEAPEST_VANILLA) tb.s.players.p1.deck.unshift(CHEAPEST_VANILLA.cardId)
                    tb.s.turnPlayer = "p2"
                    tb.s.phase = "attack"
                    tb.s.interactiveTargets = true
                    const tbBefore = totalCards(tb.s)
                    shoot(`${card.cardId} triggerCounterSummon`, () => fireTrigger(tb.s, "p2", p2Ult, "onAttack"), tb.s)
                    const tbAfter = totalCards(tb.s)
                    if (tbAfter !== tbBefore) {
                        throw new Error(`カードの総数が変わった（トリガーカウンター盤面 ${tbBefore} → ${tbAfter}）`)
                    }
                }
            }
            // (6c) shorai（【招雷】）：バトル終了時に手札の指定コスト同系統スピリットを召喚する
            if (selfInst && effects.some((e) => e.kind === "keyword" && e.keyword === "shorai")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "shorai") continue
                    const costs = e.shoraiCosts ?? []
                    if (costs.length === 0) continue
                    const cand = CARDS.find(
                        (c) =>
                            c.type === "spirit" &&
                            costs.includes(c.cost) &&
                            c.family.some((f) => card.family.includes(f)),
                    )
                    if (!cand) continue
                    const sb = buildBoard(card)
                    hooks.setup?.(sb.s, card)
                    if (!sb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(sb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) sb.selfInst.cores = lvRow.cores
                    }
                    sb.s.players.p1.hand.push(cand.cardId)
                    sb.s.players.p2.life = 5
                    sb.s.turnPlayer = "p1"
                    sb.s.phase = "attack"
                    setBattle(sb.s, sb.selfInst.instanceId, null)
                    const sbBefore = totalCards(sb.s)
                    shoot(`${card.cardId} shorai`, () => resolveLifeDamage(sb.s), sb.s)
                    const sbAfter = totalCards(sb.s)
                    if (sbAfter !== sbBefore) {
                        throw new Error(`カードの総数が変わった（招雷盤面 ${sbBefore} → ${sbAfter}）`)
                    }
                }
            }
            // (6c) uHand（【Uハンド】）：ライフ減少で手札の一致色バーストを発動する
            if (selfInst && card.type === "ultimate" && effects.some((e) => e.kind === "keyword" && e.keyword === "uHand")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "uHand" || !e.color) continue
                    const burstCard = BURST_LIFE_DAMAGED_BY_COLOR.get(e.color)
                    if (!burstCard) continue
                    const ub = buildBoard(card)
                    hooks.setup?.(ub.s, card)
                    if (!ub.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(ub.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) ub.selfInst.cores = lvRow.cores
                    }
                    ub.s.players.p1.hand.push(burstCard.cardId)
                    ub.s.players.p1.reserve = Math.max(ub.s.players.p1.reserve, 20)
                    ub.s.turnPlayer = "p2"
                    ub.s.phase = "attack"
                    const ubBefore = totalCards(ub.s)
                    shoot(
                        `${card.cardId} uHand`,
                        () => fireEventBursts(ub.s, [{ pid: "p1", event: "ownLifeDamaged" }]),
                        ub.s,
                    )
                    const ubAfter = totalCards(ub.s)
                    if (ubAfter !== ubBefore) {
                        throw new Error(`カードの総数が変わった（Uハンド盤面 ${ubBefore} → ${ubAfter}）`)
                    }
                }
            }
            // (6c) jugeki（ブレイヴ【合体中】【呪撃】）：ブロックされたバトルの解決を通す
            if (selfInst && card.type === "brave" && effects.some((e) => e.kind === "keyword" && e.keyword === "jugeki")) {
                const jb = buildBoard(card)
                hooks.setup?.(jb.s, card)
                if (jb.selfInst) {
                    const host = braveHostFor(jb.s, jb.selfInst.instanceId, card.cardId)
                    const bigSpirit = CARDS.filter((c) => c.type === "spirit" && c.levels.length > 0).sort(
                        (a, b) => Math.max(...b.levels.map((l) => l.bp)) - Math.max(...a.levels.map((l) => l.bp)),
                    )[0]
                    const blocker = bigSpirit ? put(jb.s, "p2", bigSpirit, maxCores(bigSpirit)) : jb.s.players.p2.field.spirits[0]
                    if (host && blocker) {
                        attachBrave(jb.s, "p1", host, jb.selfInst)
                        refreshLevelAsOverrides(jb.s)
                        jb.s.turnPlayer = "p1"
                        jb.s.phase = "attack"
                        setBattle(jb.s, host.instanceId, blocker.instanceId)
                        const jbBefore = totalCards(jb.s)
                        shoot(`${card.cardId} jugeki`, () => resolveBattle(jb.s), jb.s)
                        const jbAfter = totalCards(jb.s)
                        if (jbAfter !== jbBefore) {
                            throw new Error(`カードの総数が変わった（呪撃盤面 ${jbBefore} → ${jbAfter}）`)
                        }
                    }
                }
            }
            // (6c) kobo（アルティメット【光芒】）：マジック使用済みでバトル終了を通す
            if (selfInst && card.type === "ultimate" && effects.some((e) => e.kind === "keyword" && e.keyword === "kobo")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "kobo") continue
                    const kb = buildBoard(card)
                    hooks.setup?.(kb.s, card)
                    if (!kb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(kb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) kb.selfInst.cores = lvRow.cores
                    }
                    kb.s.players.p1.trashCards.push(FILLER.magic.cardId)
                    kb.s.players.p2.life = 5
                    kb.s.turnPlayer = "p1"
                    kb.s.phase = "attack"
                    setBattle(kb.s, kb.selfInst.instanceId, null)
                    kb.s.battle!.usedMagicCardIds = { p1: [FILLER.magic.cardId], p2: [] }
                    const kbBefore = totalCards(kb.s)
                    shoot(`${card.cardId} kobo`, () => resolveLifeDamage(kb.s), kb.s)
                    const kbAfter = totalCards(kb.s)
                    if (kbAfter !== kbBefore) {
                        throw new Error(`カードの総数が変わった（光芒盤面 ${kbBefore} → ${kbAfter}）`)
                    }
                }
            }
            // (6c) superAwaken（【超覚醒】）：別スピリットからコアを移して回復させる
            if (selfInst && effects.some((e) => e.kind === "keyword" && e.keyword === "superAwaken")) {
                const ab = buildBoard(card)
                hooks.setup?.(ab.s, card)
                if (ab.selfInst && HELPERS[0]) {
                    const helper = put(ab.s, "p1", HELPERS[0], 3)
                    ab.selfInst.isRested = true
                    ab.s.turnPlayer = "p1"
                    ab.s.phase = "attack"
                    ab.s.isFlashTiming = true
                    const abBefore = totalCards(ab.s)
                    shoot(
                        `${card.cardId} superAwaken`,
                        () => void handleAction(ab.s, "p1", { type: "awaken", instanceId: ab.selfInst!.instanceId, fromInstanceId: helper.instanceId, count: 1 } as never),
                        ab.s,
                    )
                    const abAfter = totalCards(ab.s)
                    if (abAfter !== abBefore) {
                        throw new Error(`カードの総数が変わった（超覚醒盤面 ${abBefore} → ${abAfter}）`)
                    }
                }
            }
            // (6c) trashReturnAtStep：トラッシュにある状態で自分の指定ステップを通す
            const trashReturnEff = effects.find((e) => e.kind === "trashReturnAtStep")
            if (trashReturnEff && trashReturnEff.kind === "trashReturnAtStep") {
                const tb = buildBoard(card)
                hooks.setup?.(tb.s, card)
                const spec = trashReturnEff.condition !== undefined && "soulCoreIn" in trashReturnEff.condition ? trashReturnEff.condition.soulCoreIn : undefined
                if (spec) {
                    const holder = tb.s.players[spec.whose === "own" ? "p1" : "p2"]
                    if (spec.zone !== "field") holder.soulCore = { zone: spec.zone }
                    else {
                        const inst = [...holder.field.spirits, ...holder.field.nexuses][0]
                        if (inst) {
                            holder.soulCore = { zone: "instance", instanceId: inst.instanceId }
                            inst.soulCoreOn = true
                        }
                    }
                }
                tb.s.players.p1.trashCards.push(card.cardId)
                tb.s.turnPlayer = "p1"
                tb.s.phase = trashReturnEff.step
                const tbBefore = totalCards(tb.s)
                shoot(`${card.cardId} trashReturnAtStep`, () => fireStepTriggers(tb.s, trashReturnEff.step), tb.s)
                const tbAfter = totalCards(tb.s)
                if (tbAfter !== tbBefore) {
                    throw new Error(`カードの総数が変わった（トラッシュ回収盤面 ${tbBefore} → ${tbAfter}）`)
                }
            }
            // (6c) cardSelfImmunity（trash）：トラッシュにある状態で【光芒】の回収対象にして isTrashCardProtected を通す
            if (effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("trash") && e.from === "any")) {
                const koboCard = CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).some((x) => x.kind === "keyword" && x.keyword === "kobo"))
                if (koboCard) {
                    const tb = buildBoard(card)
                    hooks.setup?.(tb.s, card)
                    const koboInst = put(tb.s, "p1", koboCard, maxCores(koboCard))
                    tb.s.players.p1.trashCards.push(card.cardId)
                    tb.s.players.p2.life = 5
                    tb.s.turnPlayer = "p1"
                    tb.s.phase = "attack"
                    setBattle(tb.s, koboInst.instanceId, null)
                    tb.s.battle!.usedMagicCardIds = { p1: [card.cardId], p2: [] }
                    const tbBefore = totalCards(tb.s)
                    shoot(`${card.cardId} trashImmunity`, () => resolveLifeDamage(tb.s), tb.s)
                    const tbAfter = totalCards(tb.s)
                    if (tbAfter !== tbBefore) {
                        throw new Error(`カードの総数が変わった（トラッシュ耐性盤面 ${tbBefore} → ${tbAfter}）`)
                    }
                }
            }
            // (6c) magicRestriction：相手がマジックを使用しようとする場面を通す
            if (selfInst && effects.some((e) => e.kind === "magicRestriction")) {
                const mb = buildBoard(card)
                hooks.setup?.(mb.s, card)
                mb.s.players.p2.hand.push(FILLER.magic.cardId)
                mb.s.players.p2.reserve = Math.max(mb.s.players.p2.reserve, 20)
                mb.s.turnPlayer = "p2"
                mb.s.phase = "main"
                const handIndex = mb.s.players.p2.hand.length - 1
                const mbBefore = totalCards(mb.s)
                shoot(
                    `${card.cardId} magicRestriction`,
                    () => void handleAction(mb.s, "p2", { type: "castMagic", handIndex } as never),
                    mb.s,
                )
                const mbAfter = totalCards(mb.s)
                if (mbAfter !== mbBefore) {
                    throw new Error(`カードの総数が変わった（マジック制限盤面 ${mbBefore} → ${mbAfter}）`)
                }
            }
            // (6c) magicFreeGrant：バトル中のマジック無償化コスト判定・使用を通す
            if (selfInst && effects.some((e) => e.kind === "magicFreeGrant")) {
                for (const e of effects) {
                    if (e.kind !== "magicFreeGrant") continue
                    const mb = buildBoard(card)
                    hooks.setup?.(mb.s, card)
                    if (!mb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(mb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) mb.selfInst.cores = lvRow.cores
                    }
                    mb.s.players.p1.hand.push(FILLER.magic.cardId)
                    mb.s.players.p1.reserve = Math.max(mb.s.players.p1.reserve, 20)
                    mb.s.turnPlayer = "p1"
                    mb.s.phase = e.phaseTurn?.phase ?? "attack"
                    mb.s.isFlashTiming = true
                    setBattle(mb.s, mb.selfInst.instanceId, mb.s.players.p2.field.spirits[0]?.instanceId ?? null)
                    const handIndex = mb.s.players.p1.hand.length - 1
                    const mbBefore = totalCards(mb.s)
                    shoot(
                        `${card.cardId} magicFreeGrant`,
                        () => void handleAction(mb.s, "p1", { type: "castMagic", handIndex, targetInstanceId: mb.s.players.p2.field.spirits[0]?.instanceId } as never),
                        mb.s,
                    )
                    const mbAfter = totalCards(mb.s)
                    if (mbAfter !== mbBefore) {
                        throw new Error(`カードの総数が変わった（マジック無償化盤面 ${mbBefore} → ${mbAfter}）`)
                    }
                }
            }
            // (6c) uTriggerPlacedCostBonus：相手のUトリガーで対象カードがデッキから置かれる場面を通す
            if (selfInst && effects.some((e) => e.kind === "uTriggerPlacedCostBonus")) {
                const ultCard = U_TRIGGER_ULTIMATES[0]
                if (ultCard) {
                    for (const e of effects) {
                        if (e.kind !== "uTriggerPlacedCostBonus") continue
                        const fams = e.familyFilter === undefined ? undefined : Array.isArray(e.familyFilter) ? e.familyFilter : [e.familyFilter]
                        const types = e.cardTypeFilter
                        const placedCard = CARDS.find(
                            (c) =>
                                (!types || types.includes(c.type)) &&
                                (!fams || fams.some((f) => c.family.includes(f))),
                        )
                        if (!placedCard) continue
                        const ub = buildBoard(card)
                        hooks.setup?.(ub.s, card)
                        if (!ub.selfInst) continue
                        if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(ub.selfInst).level)) {
                            const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                            if (lvRow) ub.selfInst.cores = lvRow.cores
                        }
                        const p2Ult = putUltimate(ub.s, "p2", ultCard, maxCores(ultCard))
                        ub.s.players.p1.deck.unshift(placedCard.cardId)
                        ub.s.turnPlayer = "p2"
                        ub.s.phase = "attack"
                        const ubBefore = totalCards(ub.s)
                        shoot(`${card.cardId} uTriggerPlacedCostBonus`, () => fireTrigger(ub.s, "p2", p2Ult, "onAttack"), ub.s)
                        const ubAfter = totalCards(ub.s)
                        if (ubAfter !== ubBefore) {
                            throw new Error(`カードの総数が変わった（Uトリガーコスト加算盤面 ${ubBefore} → ${ubAfter}）`)
                        }
                    }
                }
            }
            // (6c) familyGrant：付与された系統を参照する効果（BP加算オーラ等）を通す
            if (selfInst && effects.some((e) => e.kind === "familyGrant")) {
                for (const e of effects) {
                    if (e.kind !== "familyGrant") continue
                    const fams = Array.isArray(e.family) ? e.family : [e.family]
                    const auraCard = CARDS.find((c) =>
                        (c.effects ?? []).some(
                            (x) => x.kind === "aura" && x.aura.type === "bp" && x.aura.filter?.family !== undefined && fams.some((f) => x.aura.filter!.family === f),
                        ),
                    )
                    if (!auraCard) continue
                    const fb = buildBoard(card)
                    hooks.setup?.(fb.s, card)
                    if (!fb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(fb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) fb.selfInst.cores = lvRow.cores
                    }
                    put(fb.s, "p1", auraCard, maxCores(auraCard))
                    shoot(`${card.cardId} familyGrant`, () => void effectiveBp(fb.s, "p1", fb.selfInst!), fb.s)
                }
            }
            // (6c) mustBlockGrant：アタック宣言→ライフ受け試行で強制ブロック判定を通す
            if (selfInst && effects.some((e) => e.kind === "mustBlockGrant")) {
                for (const e of effects) {
                    if (e.kind !== "mustBlockGrant") continue
                    const mb = buildBoard(card)
                    hooks.setup?.(mb.s, card)
                    if (!mb.selfInst) continue
                    coresForLevels(card, mb.selfInst, e.levels)
                    const attacker = e.selfOnly || card.type === "spirit" || card.type === "ultimate"
                        ? mb.selfInst
                        : mb.s.players.p1.field.spirits.find((u) =>
                            (!e.familyFilter || matchesFamilyFilter(mb.s, "p1", u, e.familyFilter)) &&
                            (!e.colorFilter || e.colorFilter.some((col) => getCard(u.cardId).colors.includes(col))))
                    if (!attacker) continue
                    attacker.isRested = false
                    mb.s.turn = Math.max(mb.s.turn, 3)
                    mb.s.turnPlayer = "p1"
                    mb.s.phase = "attack"
                    const mbBefore = totalCards(mb.s)
                    const onPending = hooks.onPending ? (st: GameState) => hooks.onPending!({ card, label: `${card.cardId} mustBlockGrant` }, st) : undefined
                    const runMustBlock = () => {
                        handleAction(mb.s, "p1", { type: "attack", instanceId: attacker.instanceId } as never)
                        drain(mb.s, onPending)
                        handleAction(mb.s, "p2", { type: "pass" } as never)
                        handleAction(mb.s, "p1", { type: "pass" } as never)
                        drain(mb.s, onPending)
                        handleAction(mb.s, "p2", { type: "takeLife" } as never)
                    }
                    shoot(`${card.cardId} mustBlockGrant`, () => {
                        if (hasSelfSoulCoreCond(e.condition)) withSoulCoreOn(mb.s, mb.selfInst!, runMustBlock)
                        else runMustBlock()
                    }, mb.s)
                    if (totalCards(mb.s) !== mbBefore) throw new Error(`カードの総数が変わった（強制ブロック盤面 ${mbBefore} → ${totalCards(mb.s)}）`)
                }
            }
            // (6c) exhaustOnManualCoreAdd：色の合うスピリットへ手動でコアを置く場面を通す
            if (selfInst && effects.some((e) => e.kind === "exhaustOnManualCoreAdd")) {
                for (const e of effects) {
                    if (e.kind !== "exhaustOnManualCoreAdd") continue
                    const eb = buildBoard(card)
                    hooks.setup?.(eb.s, card)
                    if (!eb.selfInst) continue
                    coresForLevels(card, eb.selfInst, e.levels)
                    const affectedPid: PlayerId = e.scope === "any" ? "p1" : "p2"
                    const affected = eb.s.players[affectedPid].field.spirits.find((u) =>
                        u.instanceId !== eb.selfInst!.instanceId && (!e.colorFilter || getCard(u.cardId).colors.includes(e.colorFilter)))
                    if (!affected) continue
                    affected.isRested = false
                    eb.s.players[affectedPid].reserve = Math.max(eb.s.players[affectedPid].reserve, 5)
                    eb.s.turnPlayer = affectedPid
                    eb.s.phase = "main"
                    const ebBefore = totalCards(eb.s)
                    shoot(`${card.cardId} exhaustOnManualCoreAdd:${e.id}`, () => {
                        handleAction(eb.s, affectedPid, { type: "moveCore", instanceId: affected.instanceId, direction: "add" } as never)
                    }, eb.s)
                    if (totalCards(eb.s) !== ebBefore) throw new Error(`カードの総数が変わった（手動コア盤面 ${ebBefore} → ${totalCards(eb.s)}）`)
                }
            }
            // (6c) renjin（【連刃】）：ソウルコアを払ってアタックし、ブロック宣言で義務判定を通す
            if (selfInst && effects.some((e) => e.kind === "keyword" && e.keyword === "renjin")) {
                for (const e of effects) {
                    if (e.kind !== "keyword" || e.keyword !== "renjin") continue
                    const rb = buildBoard(card)
                    hooks.setup?.(rb.s, card)
                    if (!rb.selfInst) continue
                    coresForLevels(card, rb.selfInst, e.levels)
                    rb.selfInst.isRested = false
                    rb.s.turn = Math.max(rb.s.turn, 3)
                    rb.s.turnPlayer = "p1"
                    rb.s.phase = "attack"
                    const blocker = rb.s.players.p2.field.spirits.find((u) => !u.isRested) ?? rb.s.players.p2.field.spirits[0]
                    if (!blocker) continue
                    blocker.isRested = false
                    const rbBefore = totalCards(rb.s)
                    const onPending = hooks.onPending ? (st: GameState) => hooks.onPending!({ card, label: `${card.cardId} renjin` }, st) : undefined
                    shoot(`${card.cardId} renjin`, () => withSoulCoreOn(rb.s, rb.selfInst!, () => {
                        handleAction(rb.s, "p1", { type: "attack", instanceId: rb.selfInst!.instanceId } as never)
                        drain(rb.s, onPending)
                        handleAction(rb.s, "p2", { type: "pass" } as never)
                        handleAction(rb.s, "p1", { type: "pass" } as never)
                        drain(rb.s, onPending)
                        handleAction(rb.s, "p2", { type: "block", instanceId: blocker.instanceId } as never)
                        drain(rb.s, onPending)
                    }), rb.s)
                    if (totalCards(rb.s) !== rbBefore) throw new Error(`カードの総数が変わった（連刃盤面 ${rbBefore} → ${totalCards(rb.s)}）`)
                }
            }
            // (6c) targetNegateByHandDiscard：相手スピリットの対象効果を受ける場面を通す
            if (selfInst && effects.some((e) => e.kind === "targetNegateByHandDiscard")) {
                for (const e of effects) {
                    if (e.kind !== "targetNegateByHandDiscard") continue
                    const nb = buildBoard(card)
                    hooks.setup?.(nb.s, card)
                    if (!nb.selfInst) continue
                    coresForLevels(card, nb.selfInst, e.levels)
                    const source = nb.s.players.p2.field.spirits[0]
                    if (!source) continue
                    nb.s.turnPlayer = "p2"
                    nb.s.phase = "main"
                    const nbBefore = totalCards(nb.s)
                    shoot(`${card.cardId} targetNegateByHandDiscard`, () => {
                        resolveAction(nb.s, "p2", source, { type: "exhaust", count: 1 } as never, nb.selfInst!.instanceId, getCard(source.cardId).colors, "spirit", undefined, undefined, source.cardId)
                    }, nb.s)
                    if (totalCards(nb.s) !== nbBefore) throw new Error(`カードの総数が変わった（手札破棄耐性盤面 ${nbBefore} → ${totalCards(nb.s)}）`)
                }
            }
            // (6c) targetNegateByExhaust：相手スピリットの対象効果を受ける場面を通す
            if (selfInst && effects.some((e) => e.kind === "targetNegateByExhaust")) {
                for (const e of effects) {
                    if (e.kind !== "targetNegateByExhaust") continue
                    const nb = buildBoard(card)
                    hooks.setup?.(nb.s, card)
                    if (!nb.selfInst) continue
                    coresForLevels(card, nb.selfInst, e.levels)
                    nb.selfInst.isRested = false
                    const source = nb.s.players.p2.field.spirits[0]
                    if (!source) continue
                    nb.s.turnPlayer = "p2"
                    nb.s.phase = "main"
                    const nbBefore = totalCards(nb.s)
                    shoot(`${card.cardId} targetNegateByExhaust`, () => {
                        resolveAction(nb.s, "p2", source, { type: "destroy", count: 1 } as never, nb.selfInst!.instanceId, getCard(source.cardId).colors, "spirit", undefined, undefined, source.cardId)
                    }, nb.s)
                    if (totalCards(nb.s) !== nbBefore) throw new Error(`カードの総数が変わった（疲労耐性盤面 ${nbBefore} → ${totalCards(nb.s)}）`)
                }
            }
            // (6c) deckRule：デッキ構築時の枚数上限チェックを通す
            if (effects.some((e) => e.kind === "deckRule")) {
                shoot(`${card.cardId} deckRule`, () => void deckCopyLimit(getCard(card.cardId)), s)
            }
            // (6c) onMilledFromDeck：相手の効果でデッキから破棄される場面を通す
            if (effects.some((e) => e.kind === "onMilledFromDeck" && e.by !== "opponentUTriggerOnly")) {
                const mb = buildBoard(card)
                hooks.setup?.(mb.s, card)
                // 自身が場にいると noDeckMill 等で破棄自体が止まるカードがあるので場から外す
                if (mb.selfInst) {
                    mb.s.players.p1.field.spirits = mb.s.players.p1.field.spirits.filter((u) => u.instanceId !== mb.selfInst!.instanceId)
                    mb.s.players.p1.field.nexuses = mb.s.players.p1.field.nexuses.filter((u) => u.instanceId !== mb.selfInst!.instanceId)
                    mb.s.players.p1.field.ultimates = mb.s.players.p1.field.ultimates.filter((u) => u.instanceId !== mb.selfInst!.instanceId)
                }
                mb.s.players.p1.deck.unshift(card.cardId)
                mb.s.turnPlayer = "p2"
                mb.s.phase = "attack"
                const mbBefore = totalCards(mb.s)
                shoot(`${card.cardId} onMilledFromDeck`, () => void millDeck(mb.s, "p1", 1, "p2", { sourceType: "spirit" }), mb.s)
                const mbAfter = totalCards(mb.s)
                if (mbAfter !== mbBefore) {
                    throw new Error(`カードの総数が変わった（デッキ破棄盤面 ${mbBefore} → ${mbAfter}）`)
                }
            }
            // (6c) 専用の読み出し口でしか計測されない kind 群：extraStepAfterAttackStep／triggerSuppression／
            // targetKindsGrant／tegamotoLifeDamageGuard／freeSummonFromHand(ownKeywordActivated)／effectGrant
            if (process.env["COV_OUT"]) {
                for (const e of effects) {
                    if (e.kind === "extraStepAfterAttackStep") {
                        const xb = buildBoard(card)
                        hooks.setup?.(xb.s, card)
                        if (!xb.selfInst) continue
                        coresForLevels(card, xb.selfInst, e.levels)
                        xb.s.turnPlayer = "p1"
                        xb.s.phase = "attack"
                        const xbBefore = totalCards(xb.s)
                        shoot(`${e.id} extraStep`, () => continueExtraStepAfterAttack(xb.s, []), xb.s)
                        if (totalCards(xb.s) !== xbBefore) throw new Error(`カードの総数が変わった（extraStep盤面 ${xbBefore} → ${totalCards(xb.s)}）`)
                        fired++
                    } else if (e.kind === "triggerSuppression") {
                        const tb2 = buildBoard(card)
                        hooks.setup?.(tb2.s, card)
                        if (!tb2.selfInst) continue
                        coresForLevels(card, tb2.selfInst, e.levels)
                        const victimCard = CARDS.find(
                            (c) => c.type === "spirit" && (c.effects ?? []).some((x) => x.kind === "triggered" && x.trigger === e.trigger),
                        )
                        if (!victimCard) continue
                        const victim = put(tb2.s, "p1", victimCard, maxCores(victimCard))
                        tb2.s.turnPlayer = "p1"
                        tb2.s.phase = "attack"
                        const tbBefore = totalCards(tb2.s)
                        shoot(`${e.id} triggerSuppression`, () => fireTrigger(tb2.s, "p1", victim, e.trigger), tb2.s)
                        if (totalCards(tb2.s) !== tbBefore) throw new Error(`カードの総数が変わった（triggerSuppression盤面 ${tbBefore} → ${totalCards(tb2.s)}）`)
                        fired++
                    } else if (e.kind === "targetKindsGrant") {
                        const gb = buildBoard(card)
                        hooks.setup?.(gb.s, card)
                        if (!gb.selfInst) continue
                        coresForLevels(card, gb.selfInst, e.levels)
                        gb.s.turnPlayer = "p1"
                        if (e.kidoBurstOnly === true) {
                            shoot(`${e.id} targetKindsGrant`, () => void grantedTargetKinds(gb.s, "p1", null, false, false, true), gb.s)
                            fired++
                            continue
                        }
                        const fams = e.sourceFilter?.family !== undefined ? [e.sourceFilter.family].flat() : null
                        const cols = e.sourceFilter?.color !== undefined ? [e.sourceFilter.color].flat() : null
                        const srcCard = CARDS.find(
                            (c) =>
                                c.type === "spirit" &&
                                c.cardId !== card.cardId &&
                                (!fams || fams.some((f) => (c.family ?? []).includes(f))) &&
                                (!cols || cols.some((col) => c.colors.includes(col as never))),
                        )
                        if (!srcCard) continue
                        const src = put(gb.s, "p1", srcCard, maxCores(srcCard))
                        gb.s.turnPlayer = "p1"
                        shoot(`${e.id} targetKindsGrant`, () => void grantedTargetKinds(gb.s, "p1", src), gb.s)
                        fired++
                    } else if (e.kind === "tegamotoLifeDamageGuard") {
                        const gb = buildBoard(card)
                        hooks.setup?.(gb.s, card)
                        if (!gb.s.players.p1.tegamoto.includes(card.cardId)) gb.s.players.p1.tegamoto.push(card.cardId)
                        const gbBefore = totalCards(gb.s)
                        shoot(
                            `${e.id} tegamotoLifeDamageGuard`,
                            () => void tegamotoLifeDamageGuardDecision(gb.s, "p2", "p1", { type: "lifeCrush", dest: "reserve", count: 1 } as never, null, "火入れ", undefined, 1),
                            gb.s,
                        )
                        if (totalCards(gb.s) !== gbBefore) throw new Error(`カードの総数が変わった（tegamotoGuard盤面 ${gbBefore} → ${totalCards(gb.s)}）`)
                        fired++
                    } else if (e.kind === "freeSummonFromHand" && e.event === "ownKeywordActivated") {
                        const fb2 = buildBoard(card)
                        hooks.setup?.(fb2.s, card)
                        if (fb2.selfInst) {
                            for (const zone of [fb2.s.players.p1.field.spirits, fb2.s.players.p1.field.ultimates, fb2.s.players.p1.field.nexuses, fb2.s.players.p1.field.grandwalkers]) {
                                const i = zone.findIndex((x) => x.instanceId === fb2.selfInst!.instanceId)
                                if (i >= 0) zone.splice(i, 1)
                            }
                        }
                        fb2.s.players.p1.hand.push(card.cardId)
                        shoot(`${e.id} freeSummonFromHand`, () => void keywordActivatedHandItems(fb2.s, "p1", e.keywordActivatedFilter ?? "fuuin"), fb2.s)
                        fired++
                    } else if (e.kind === "familyGrant" || e.kind === "keywordGrant") {
                        const gb = buildBoard(card)
                        hooks.setup?.(gb.s, card)
                        if (!gb.selfInst) continue
                        coresForLevels(card, gb.selfInst, e.levels)
                        gb.s.turnPlayer = "p1"
                        gb.s.phase = "attack"
                        // filter に合う対象（コスト指定・合体中）を用意してから読む
                        let target = gb.s.players.p1.field.spirits[0]!
                        const costIn = e.kind === "familyGrant" ? e.filter?.cost?.in : undefined
                        if (costIn && !costIn.includes(getCard(target.cardId).cost)) {
                            const cand = CARDS.find((c) => c.type === "spirit" && costIn.includes(c.cost))
                            if (cand) target = put(gb.s, "p1", cand, maxCores(cand))
                        }
                        if (e.kind === "keywordGrant" && e.combinedFilter === true) {
                            const br = CARDS.find((c) => c.type === "brave")
                            if (br && !(target.braveRefs?.length)) {
                                const brInst = createInstance(br.cardId, gb.s.turn, 0)
                                brInst.braveCombined = true
                                gb.s.players.p1.field.combinedBraves.push(brInst)
                                target.braveRefs = [{ slot: "single", instanceId: brInst.instanceId }]
                            }
                        }
                        refreshLevelAsOverrides(gb.s)
                        shoot(
                            `${e.id} ${e.kind}`,
                            () => {
                                effectiveBp(gb.s, "p1", target)
                                if (e.kind === "familyGrant") spiritHasFamily(gb.s, "p1", target, [e.family].flat()[0]!)
                                else spiritHasKeyword(gb.s, "p1", target, e.keyword as never)
                            },
                            gb.s,
                        )
                        fired++
                    } else if (e.kind === "battleWon" && e.onBattleOpponentLeft === true) {
                        const gb = buildBoard(card)
                        hooks.setup?.(gb.s, card)
                        if (!gb.selfInst) continue
                        coresForLevels(card, gb.selfInst, e.levels)
                        if (JSON.stringify(e.action).includes('"from":"self"')) {
                            gb.s.players.p1.soulCore = { zone: "instance", instanceId: gb.selfInst.instanceId }
                            gb.selfInst.soulCoreOn = true
                        }
                        const opp = gb.s.players.p2.field.spirits[0]!
                        gb.s.turnPlayer = "p1"
                        gb.s.phase = "attack"
                        setBattle(gb.s, gb.selfInst.instanceId, opp.instanceId)
                        opp.waiting = { kind: "destroy", event: "fireall-left" }
                        const collect: Parameters<typeof collectNormalBattleOpponentLeftTriggers>[3] = []
                        const gbBefore = totalCards(gb.s)
                        shoot(
                            `${e.id} battleWonOpponentLeft`,
                            () => {
                                collectNormalBattleOpponentLeftTriggers(gb.s, "p2", opp, collect)
                                for (const item of collect) item.run()
                            },
                            gb.s,
                        )
                        delete opp.waiting
                        if (totalCards(gb.s) !== gbBefore) throw new Error(`カードの総数が変わった（battleWonLeft盤面 ${gbBefore} → ${totalCards(gb.s)}）`)
                        fired++
                    } else if (e.kind === "effectGrant" && e.keywordFilter !== undefined) {
                        const gb = buildBoard(card)
                        hooks.setup?.(gb.s, card)
                        if (!gb.selfInst) continue
                        coresForLevels(card, gb.selfInst, e.levels)
                        const kw = e.keywordFilter
                        const holderCard = CARDS.find(
                            (c) => c.type === "spirit" && c.cardId !== card.cardId && (c.effects ?? []).some((x) => x.kind === "triggered" && x.keyword === kw),
                        )
                        if (!holderCard) continue
                        const holder = put(gb.s, "p1", holderCard, maxCores(holderCard))
                        gb.s.turnPlayer = "p1"
                        gb.s.phase = "attack"
                        const gbBefore = totalCards(gb.s)
                        shoot(
                            `${e.id} effectGrant`,
                            () => void destroySpirit(gb.s, "p1", holder.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" }),
                            gb.s,
                        )
                        if (totalCards(gb.s) !== gbBefore) throw new Error(`カードの総数が変わった（effectGrant盤面 ${gbBefore} → ${totalCards(gb.s)}）`)
                        fired++
                    }
                }
            }
            // (6c) colorlessGrant：アタック中の無色化を refreshLevelAsOverrides で通す
            if (selfInst && effects.some((e) => e.kind === "colorlessGrant")) {
                for (const e of effects) {
                    if (e.kind !== "colorlessGrant") continue
                    const cb = buildBoard(card)
                    hooks.setup?.(cb.s, card)
                    if (!cb.selfInst) continue
                    if (Array.isArray(e.levels) && !e.levels.includes(currentLevel(cb.selfInst).level)) {
                        const lvRow = card.levels.find((lv) => e.levels!.includes(lv.level))
                        if (lvRow) cb.selfInst.cores = lvRow.cores
                    }
                    cb.s.turnPlayer = "p1"
                    cb.s.phase = "attack"
                    setBattle(cb.s, cb.selfInst.instanceId, null)
                    shoot(`${card.cardId} colorlessGrant`, () => refreshLevelAsOverrides(cb.s), cb.s)
                }
            }
        }
        const after = totalCards(s)
        if (after !== before) {
            throw new Error(`カードの総数が変わった（${before} → ${after}）`)
        }
    } catch (e) {
        crashed++
        if (crashes.length < 25) crashes.push(`${card.cardId} ${card.name}: ${(e as Error).message}`)
    }
}
return { fired, crashed, crashes }
}
