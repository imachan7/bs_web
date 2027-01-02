// 継続効果を個体へ書き戻す再計算（refreshLevelAsOverrides）と、期間つき効果の記録
import { braveCompositeOf } from "./braveComposite"
import { applyEffectStopSymbolsZero, applyTimedNameContainsAs, levelAsConditionMet, symbolAddGrantConditionMet, symbolFixConditionMet } from "./continuousConditions"
import { checkFieldZones } from "./fieldZoneCheck"
import { matchingGrandwalkers, nexusInstances } from "../../../../shared/rules/grandwalker"
import { isAttacking } from "../../../../shared/rules/battleSides"
import { checkAuraCondition, countAuraCounter } from "../../../../shared/rules/bp"
import { selfHasSoulCore } from "../../../../shared/rules/soulCore"
import { noteCoverage, noteGrantSource } from "../../../../shared/coverage"
import { countEffectCounter, fireFieldEventTriggers } from "../EffectModules"
import { applyAttackStepNexusAsSpirit } from "../PhaseManager"
import { bpWatched } from "../stepTriggers"
import type { CardInstance, Color, EffectDef, SymbolMark, GameState, PlayerId, ResolvedTargetFilter, TimedContent, TimedRecord, PlayerRuleDef } from "../../type"
import { currentLevel, findInstanceAnywhere, getCard, nextInstanceSeq, opponentOf, rawLevel } from "../GameState"
import { ownFieldSymbolColors } from "../../../../shared/cost"
import { combinedGateOk, continuousNegatedFor, effectActiveOnBoard, entryActive, whileEntryHolds } from "../../../../shared/rules/effectStop"
import { boardResistanceAgainst, continuousEffectReaches } from "../../../../shared/rules/resistance"
import { applyTimedSymbolsZero } from "./playerRuleContinuous"
import { applyIgnoreEffectLevel } from "./ignoreEffectLevel"
import { applyStealOpponentSymbols } from "./stealOpponentSymbols"
import { applyColorOverrides } from "./colorOverride"
import { levelAsSnapshot, levelAsSnapshotEqual, type LevelAsSnapshot } from "./continuousSnapshot"
import { applyProfileAsGrant } from "./profileAs"
import { zeroBraveSymbolByHost } from "./braveSymbolByHost"
import { applyLiveTimedSymbolAdds, applyTimedSymbolSets } from "./timedSymbols"
import { withoutNegatedUnbounceable } from "./negatedUnbounceable"
import { levelCostModCostIn } from "../../../../shared/rules/summonLevelCost"
import { fieldLevelCostKey, recordLevelCostKey } from "../../../../shared/rules/levelCostOrder"
import { keywordGrantTargetMatches } from "../../../../shared/rules/keywordState"
import {
    countSymbols,
        effectActiveOn,
    effectiveBp,
    effectSources,
    tegamotoEffectsBanned,
    hostsForWhileCombined,
    instHasStaticKeyword,
    instAllCosts,
    instColors,
    instHasColor,
    isOnlyColor,
    instHasCost,
    instanceSymbolCount,
    instanceSymbolFaces,
    symbolUnitToEntry,
    colorlessGrantKind,
    instEffectsSuppressed,
    instIsVanilla,
    isVanillaCard,
    isVirtualSource,
    isImajinBrave,
    cardNameContains,
    cardNameIs,
    matchesTarget, fieldCandidates,
    timedContentsOn,
    timedRecordsOn,
    matchesFamilyFilter,
    spiritHasKeyword,
    spiritHasKeywordOrLabel,
    bravesOf,
    lentSpiritsOf,
    braveCostAsFor,
    applySpiritStateBraveCostAs,
    hostsOf,
    selfHostsOf,
    instIsCombined,
    spiritHasLabeledKeyword,
    LABELED_KEYWORDS,
    onlyColors,
    battlers,
    allBraveHosts,
} from "../../../../shared/rules"

// 期間つき効果を一覧に記録する（docs/design/TIMED_EFFECTS.md）。一覧への追加はここだけにし、記録したら必ず個体の写しを作り直す
export function recordTimed(state: GameState, given: TimedRecord): void {
    const record = withoutNegatedUnbounceable(state, given)
    const src = state.currentEffectSource
    const stamped: TimedRecord = {
        ...(src?.cardId !== undefined && record.sourceCardId === undefined ? { sourceCardId: src.cardId } : {}),
        ...(src?.type !== undefined && record.sourceType === undefined ? { sourceType: src.type } : {}),
        ...(src?.colors !== undefined && record.sourceColors === undefined ? { sourceColors: src.colors } : {}),
        ...(src?.usedVia === "accel" && record.fromAccel === undefined ? { fromAccel: true as const } : {}),
        ...record,
        ...(record.content.some((c) => c.type === "levelCostUp") ? { levelCostSeq: nextInstanceSeq() } : {}),
        ...(record.content.some((c) => c.type === "symbolAdd") ? { symbolAddSeq: nextInstanceSeq() } : {}),
    }
    state.timedEffects.push(stamped)
    refreshLevelAsOverrides(state)
}

export function consumeNextAttackTimedEffects(state: GameState, pid: PlayerId, inst: CardInstance): void {
    let changed = false
    for (const r of state.timedEffects) {
        if (r.target.kind !== "nextAttack" || r.target.pid !== pid) continue
        if (!matchesTarget(state, pid, inst, r.target.filter)) continue
        r.target = { kind: "instance", instanceId: inst.instanceId }
        changed = true
    }
    if (changed) refreshLevelAsOverrides(state)
}

// 一覧から個体の写し（timed〜）をゼロから作り直す。盤面を受け取らない読み取り関数（instHasColor 等）はこの写しを読む
// 「すべて」の記録の照合は、期間つきの写しを含まない状態で行う（期間つきで青にした個体は、別の「青のスピリットすべて」の記録の照合では青に数えない）。
// そう読むべきか割れるカードが出たら、ユーザーと相談して決める（2026-09-25 時点で該当カードなし）
// against省略時は従来どおり全面免疫のboolean。against指定時は種別限定の側だけに積む（対象選択可否は崩さない）
function grantImmune(state: GameState, inst: CardInstance, c: { against?: NonNullable<CardInstance["immuneAgainstThisTurn"]>; whileAttacking?: true; from?: "opponent" | "any" }): void {
    if (c.whileAttacking === true && !isAttacking(state, inst.instanceId)) return
    if (c.against === undefined) {
        inst.immuneToOpponentThisTurn = true
        if (c.from === "any") inst.immuneToAllThisTurn = true
    } else inst.immuneAgainstThisTurn = [...(inst.immuneAgainstThisTurn ?? []), ...c.against]
}

// 働き始めた順の番号。初めて見る鍵は末尾に足す。働かなくなった鍵は組み直しの最後に落とす
function levelCostOrderIndex(state: GameState, key: string, seen: Set<string>): number {
    const list = (state.levelCostOrder ??= [])
    seen.add(key)
    const i = list.indexOf(key)
    return i >= 0 ? i : list.push(key) - 1
}

// 重なった「◯にする」は、同じLvなら後から働き始めた方を残す
function setLevelCost(inst: CardInstance, set: { level: number; value: number }, order: number, domainName?: string): void {
    const prev = inst.levelCostSetContinuous
    if (prev?.order !== undefined && prev.level === set.level && prev.order > order) return
    inst.levelCostSetContinuous = { ...set, order, ...(domainName !== undefined ? { domainName } : {}) }
}

function addLevelCostOrder(inst: CardInstance, order: number, amount: number, byOpponent: boolean): void {
    ;(inst.levelCostAddsContinuous ??= []).push({ order, amount, ...(byOpponent ? { byOpponent: true as const } : {}) })
}

function applyTimedCopies(state: GameState, levelCostSeen: Set<string>): void {
    const all: CardInstance[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves]) {
            inst.timedColors = []
            inst.tempBpBuff = 0
            delete inst.battleBpBuff
            delete inst.battleBpAs
            delete inst.timedBpSet
            delete inst.colorless
            delete inst.colorlessColorOnly
            inst.immuneToOpponentThisTurn = false
            delete inst.immuneToAllThisTurn
            delete inst.immuneAgainstThisTurn
            delete inst.untargetableByOpponentMagicTimed
            delete inst.countAsThisTurn
            delete inst.lifeDamageNegatedFor
            delete inst.lifeDamageEffectsNegatedFor
            delete inst.lifeCapThisTurn
            delete inst.timedLevel
            delete inst.timedExtraSymbols
            delete inst.timedSymbolsAdded
            delete inst.timedSymbolsAddedEntries
            delete inst.timedSymbolNegations
            delete inst.timedCostDelta
            delete inst.timedCostSetTo
            inst.tempAlsoCosts = []
            delete inst.timedSymbolsOverride
            delete inst.timedUltimateSymbolCount
            delete inst.timedSymbolLoss
            delete inst.timedEffectsDisabled
            delete inst.timedEffectsDisabledExceptContinuous
            delete inst.timedVanillaAs
            delete inst.timedCountsAsKourin
            delete inst.timedAttackStepEffectsDisabled
            delete inst.hasCombinedBraveEffects
        }
        // 合体中のブレイヴにも写す。スピリット状態で与えた色は合体しても残る（#507。2026-11-14 ユーザー確認）
        all.push(...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves)
    }
    // 合体スピリットのコストと色はブレイヴの分も含むので、照合の前に載せておく（「コスト4以上のスピリットすべて」など。2026-12-23）。
    // この後の組み直しで上書きされる。ブレイヴのコストを変える【合体時】（SD26-X02）はここでは見えない
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of allBraveHosts(player)) {
            const braves = bravesOf(player, host)
            if (braves.length > 0) host.braveComposite = braveCompositeOf(state, pid, braves, host)
        }
    }
    // 照合は写しを空にした状態で全員ぶん先に済ませる（写しを書きながら照合すると処理順で結果が変わるため）
    const ownerOf = new Map<string, PlayerId>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...state.players[pid].field.combinedBraves]) {
            ownerOf.set(inst.instanceId, pid)
        }
    }
    const hits = all.map((inst) => [inst, timedRecordsOn(state, inst)] as const)
    for (const [inst, records] of hits) {
        const instPid = ownerOf.get(inst.instanceId)
        // 記録順に処理する＝後から掛けた Lv が勝つ
        for (const r of records) {
            for (const c of r.content) {
                if (c.type === "color" && c.color !== undefined && !inst.timedColors.includes(c.color)) inst.timedColors.push(c.color)
                // bpAs は「すべて」の記録からも写す（下の1体指定だけのループに置かない）
                if (c.type === "bpAs") inst.battleBpAs = { levels: [...c.levels], amount: c.amount }
                if (c.type === "symbolAdd" && c.activeWhile !== undefined && !checkAuraCondition(state, r.ownerPid, c.activeWhile, inst)) continue
                if (c.type === "symbolAdd" && c.color && c.liveCounter === undefined) {
                    const count = c.count ?? 1
                    ;(inst.timedSymbolsAdded ??= []).push(...new Array<SymbolMark | { anyOf: Color[] }>(count).fill(c.color))
                    const seq = r.symbolAddSeq ?? -1
                    const entries = (inst.timedSymbolsAddedEntries ??= [])
                    for (let i = 0; i < count; i++) entries.push({ recordSeq: seq, index: i, mark: c.color })
                } else if (c.type === "symbolAdd" && c.liveCounter === undefined) {
                    inst.timedExtraSymbols = (inst.timedExtraSymbols ?? 0) + 1
                }
                if (c.type === "symbolNegateOne") (inst.timedSymbolNegations ??= []).push(c.origin)
                if (c.type === "effectsDisabled" && c.exceptContinuous === true) inst.timedEffectsDisabledExceptContinuous = true
                else if (c.type === "effectsDisabled") inst.timedEffectsDisabled = true
                if (c.type === "vanillaAs") inst.timedVanillaAs = true
                if (c.type === "countsAsKourin") inst.timedCountsAsKourin = true
                if (c.type === "attackStepEffectsDisabled") (inst.timedAttackStepEffectsDisabled ??= []).push(c.turn)
                if (c.type === "colorless") {
                    if (c.keepSymbolColor === true) inst.colorlessColorOnly = true
                    else inst.colorless = true
                }
                if (c.type === "alsoCost" && !inst.tempAlsoCosts.includes(c.cost)) inst.tempAlsoCosts.push(c.cost)
                if (c.type === "cost" && c.setTo !== undefined) inst.timedCostSetTo = c.setTo
                else if (c.type === "cost") inst.timedCostDelta = (inst.timedCostDelta ?? 0) + c.amount
                if (c.type === "levelCostUp") {
                    if (r.levelCostSeq !== undefined) addLevelCostOrder(inst, levelCostOrderIndex(state, recordLevelCostKey(r.levelCostSeq), levelCostSeen), c.amount, instPid !== undefined && r.ownerPid !== instPid && c.amount > 0)
                    inst.levelCostBonusContinuous = (inst.levelCostBonusContinuous ?? 0) + c.amount
                    if (instPid !== undefined && r.ownerPid !== instPid && c.amount > 0) {
                        inst.levelCostOpponentMinBonusContinuous = (inst.levelCostOpponentMinBonusContinuous ?? 0) + c.amount
                    }
                }
                if (c.type === "levelCostSet") {
                    inst.levelCostSetContinuous = { level: c.level, value: c.value }
                }
                // symbolSet は継続効果のシンボル増減・固定と合体ブレイヴを載せた後（applyTimedSymbolSets）で適用する（BS32-069-2）
            }
        }
    }
    // 1体に掛けた記録を写す。BP+ は一定量だけ（「すべて」と「1体につき」の量は effectiveBp が読むたびに数え直す＝timedRuleBp）
    const byId = new Map(all.map((inst) => [inst.instanceId, inst]))
    for (const r of state.timedEffects) {
        const inst = r.target.kind === "instance" ? byId.get(r.target.instanceId) : undefined
        if (!inst) continue
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === state.turn)) continue // N10
        for (const c of r.content) {
            if (c.type === "bpSet") {
                inst.tempBpBuff = 0
                delete inst.battleBpBuff
                inst.timedBpSet = {
                    amount: c.amount,
                    priorAuras: c.priorAuras ?? [],
                    priorBraveIds: c.priorBraveIds ?? [],
                }
            }
            // whileEntry の記録は写さず effectiveBp が読む（発生源のエントリが有効かを読むたびに見るため）
            if (c.type === "bp" && c.amountCounter === undefined && r.whileEntry === undefined) {
                if (r.until === "battle") inst.battleBpBuff = (inst.battleBpBuff ?? 0) + c.amount
                else inst.tempBpBuff += c.amount
            }
            // 記録を出した側（ownerPid）が意味を持つ内容はここで写す（timedContentsOn では誰が出したかが消えるため）
            if (c.type === "immune") grantImmune(state, inst, c)
            if (c.type === "untargetableByOpponentMagic") inst.untargetableByOpponentMagicTimed = true
            if (c.type === "countAs") inst.countAsThisTurn = { pid: r.ownerPid, count: c.count, ...(c.sourceTypes ? { sourceTypes: c.sourceTypes } : {}) }
            if (c.type === "noLifeDamage") {
                const protectedPid = c.forOpponent ? opponentOf(r.ownerPid) : r.ownerPid
                inst.lifeDamageNegatedFor = protectedPid
                if (c.includeEffects) inst.lifeDamageEffectsNegatedFor = protectedPid
            }
            if (c.type === "lifeCap") inst.lifeCapThisTurn = Math.min(inst.lifeCapThisTurn ?? Number.POSITIVE_INFINITY, c.max)
        }
    }
    // 「すべて」（rule 記録）の免疫は、記録を出した後に場に出たスピリットにも掛かる。
    // 走査は battlers（スピリット＋アルティメット）で、filter の kinds が絞る（省くとスピリットだけ。BS28-059）
    for (const r of state.timedEffects) {
        if (r.target.kind !== "rule") continue
        const t = r.target
        for (const c of r.content) {
            if (c.type !== "immune" && c.type !== "noLifeDamage") continue
            for (const pid of ["p1", "p2"] as PlayerId[]) {
                if (t.pid !== undefined && t.pid !== pid) continue
                for (const inst of battlers(state.players[pid])) {
                    if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === state.turn)) continue // N10
                    if (!matchesTarget(state, pid, inst, t.filter, t.selfInstanceId)) continue
                    if (c.type === "immune") {
                        grantImmune(state, inst, c)
                    } else {
                        const protectedPid = c.forOpponent ? opponentOf(r.ownerPid) : r.ownerPid
                        inst.lifeDamageNegatedFor = protectedPid
                        if (c.includeEffects) inst.lifeDamageEffectsNegatedFor = protectedPid
                    }
                }
            }
        }
    }
    // 「〜として扱う」の Lv は、期間つきの耐性を写したあとで当てる。ここではまだ Lv の置き換えを消した状態なので、耐性は本来の Lv で判定でき、
    // 「耐性が Lv で決まり、その Lv を置き換えが決める」循環にならない。計算し直すたびに見るので、後から耐性を得た／失った個体も正しくなる（2026-11-03 ユーザーと決定）。
    // 自分の効果による Lv の置き換え（levelAsContinuous）はこの後で組むので、それで得る耐性はここでは見えない（既知の限界）
    // 相手の「すべて」の記録を【装甲】などで防ぐ判定は timedRecordsOn の中にある
    for (const inst of all) {
        // 記録順に処理する＝後から掛けた Lv が勝つ
        for (const r of timedRecordsOn(state, inst)) {
            for (const c of r.content) {
                if (c.type !== "level") continue
                const levels = getCard(inst.cardId).levels
                if (c.requireLevelExists && c.set !== undefined && !levels.some((l) => l.level === c.set)) continue
                // min＝そのカードの最低Lv（BS29-051。Q19339）。max と同じく個体ごとに算出する
                // （アルティメットの最低は Lv3 なので、初期値 1 では Lv1 になってしまう。POSITIVE_INFINITY から取る）
                const to = c.max ? levels.reduce((m, l) => Math.max(m, l.level), 1) : c.min ? levels.reduce((m, l) => Math.min(m, l.level), Number.POSITIVE_INFINITY) : c.set
                if (to !== undefined) inst.timedLevel = to
            }
        }
    }
    // シンボル喪失は、BP の写しができたあとにもう一度照合する（「BP1000以下の相手のスピリットすべては〜」が、このターンのBP増減でも入れ替わるように。
    // 他の「すべて」は写しを空にして照合するので BP の増減は見えない。2026-10-11 ユーザー確認）
    for (const inst of all) {
        for (const c of timedContentsOn(state, inst)) {
            if (c.type === "symbolLoss" && (c.symbol ?? c.color) !== undefined) (inst.timedSymbolLoss ??= []).push(c.symbol ?? c.color!)
            if (c.type === "effectsDisabled" && c.exceptContinuous === true) inst.timedEffectsDisabledExceptContinuous = true
            else if (c.type === "effectsDisabled") inst.timedEffectsDisabled = true
        }
    }
}

// pid にこのターンの間の制約を掛ける（効果の中の「さらに、このターンの間〜」から書く）
export function recordPlayerRule(state: GameState, pid: PlayerId, rule: PlayerRuleDef, until: "turn" | "game" = "turn"): void {
    recordTimed(state, { content: [{ type: "playerRule", rule }], target: { kind: "player", pid }, until, ownerPid: pid })
}

// 1体を BP+（このターン／このバトルの間）。ownerPid＝効果を出した側
export function recordBp(state: GameState, ownerPid: PlayerId, inst: CardInstance, amount: number, until: "turn" | "battle"): void {
    // 見張りの効果が場にいなければ fireBpReachedTriggers が観測しないので、ここで BP0 に届いたターンを残す（いれば観測側が書く）
    const holder = amount < 0 && !bpWatched(state) ? (["p1", "p2"] as PlayerId[]).find((p) => battlers(state.players[p]).includes(inst)) : undefined
    const before = holder ? effectiveBp(state, holder, inst) : 0
    recordTimed(state, { content: [{ type: "bp", amount }], target: { kind: "instance", instanceId: inst.instanceId }, until, ownerPid })
    if (holder && before > 0 && effectiveBp(state, holder, inst) <= 0) inst.bpZeroTurn = state.turn
    // 「このスピリットの効果でBP0になったとき」の発生源判定用に、効果による下げの原因を残す
    // マジックには発生源の個体が無いので、lendSelfThisTurn で貸した仮想発生源を原因にする（P13-15「この効果で」）
    const src = state.currentEffectSource
    const causeId = src?.instanceId ?? (src?.type === "magic" && src.cardId !== undefined ? state.players[src.pid].turnVirtualInstances.find((v) => v.cardId === src.cardId)?.instanceId : undefined)
    if (amount < 0 && causeId !== undefined) {
        state.bpMinusSourceBy = { ...state.bpMinusSourceBy, [inst.instanceId]: causeId }
    }
    // 自分のスピリットがフラッシュ効果のBP+で増えた（相手のスピリットへの+は「自分の」にならないので対象外）
    if (state.flashEffect && amount > 0 && state.players[ownerPid].field.spirits.some((x) => x.instanceId === inst.instanceId)) {
        fireFieldEventTriggers(state, ownerPid, "ownSpiritBpUpByFlash", { pid: ownerPid, inst }, instColors(inst))
    }
}

// ソウルコアで働く写し効果（levelAs treatAs:"source"／bpEqualizeFamily／symbolFix copyFromSource。
// BS34-039 八龍）が複数重なったときの「働き始めた時点」（#1348）。矛盾する効果は後から発揮した
// 効果が優先（CONFIRMED_RULES・公式回答 #571）で、常在効果の「後から発揮した」＝後から働き
// 始めたもの。八龍は場に出ていてソウルコアが置かれて初めて働くので、働き始めた時点は
// ソウルコアが置かれた時点（soulCorePlacedSeq）そのもの。刻印が無い個体（直接組み立てた盤面等）は
// 場の並び（出た順）で比べる
function soulCopyActivation(player: GameState["players"][PlayerId], source: CardInstance): number {
    return source.soulCorePlacedSeq ?? player.field.spirits.indexOf(source)
}

// 継続効果の組み直し。Lv 扱いが連鎖するとき（結晶地帯 BSC19-040 で最高Lv扱いになった
// スペースゴジラ BSC19-X02 の Lv3 効果が結晶地帯を Lv2 扱いにする、など）は1周では
// 届かないため、Lv 扱いの結果が変わらなくなるまで上限つきで繰り返す（issue #1037）。
// 前周の Lv 扱いを次周の判定（currentLevel）へ種として渡し、今周に書かれなかった分は
// 種を消してから次周へ進む（発生源が離れた・Lv が上がって効果が止まった分が残らない）。
const LEVEL_AS_REFRESH_MAX_PASSES = 8 // 揺れ続ける盤面では上限で止め、最後の周の結果を使う

// 置かれたスピリットカードから得た仮想発生源（SJ19-02）をホストの現在状態と同期する唯一の場所。
// ホストが field.spirits から離れた（離脱・アルティメット《煌臨》など）仮想発生源とその追加シンボルを取り除き、
// 残っている分の lentHostLevel をホストの現在Lvへ揃える
function syncLentSpiritLevels(state: GameState): void {
    const removedIds = new Set<string>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        const keep: CardInstance[] = []
        for (const v of player.turnVirtualInstances) {
            if (v.lentSpiritHostId === undefined) {
                keep.push(v)
                continue
            }
            const host = player.field.spirits.find((s) => s.instanceId === v.lentSpiritHostId)
            if (host === undefined) {
                removedIds.add(v.instanceId)
                continue
            }
            v.lentHostLevel = currentLevel(host).level
            keep.push(v)
        }
        player.turnVirtualInstances = keep
    }
    if (removedIds.size > 0) {
        state.timedEffects = state.timedEffects.filter(
            (r) => r.sourceInstanceId === undefined || !removedIds.has(r.sourceInstanceId),
        )
    }
}

export function refreshLevelAsOverrides(state: GameState): void {
    checkFieldZones(state)
    syncLentSpiritLevels(state)
    let prev = levelAsSnapshot(state)
    let levelCostSeen = new Set<string>()
    for (let pass = 0; pass < LEVEL_AS_REFRESH_MAX_PASSES; pass++) {
        levelCostSeen = new Set<string>()
        refreshLevelAsOverridesOnce(state, prev, levelCostSeen)
        syncLentSpiritLevels(state)
        const next = levelAsSnapshot(state)
        if (levelAsSnapshotEqual(prev, next)) break
        prev = next
    }
    if (state.phase === "attack") applyAttackStepNexusAsSpirit(state)
    if (state.levelCostOrder !== undefined) state.levelCostOrder = state.levelCostOrder.filter((k) => levelCostSeen.has(k))
}

function refreshLevelAsOverridesOnce(state: GameState, prevLevelAs: LevelAsSnapshot, levelCostSeen: Set<string>): void {
    const mutualSymbolGrants: { toPid: PlayerId; inst: CardInstance; color: Color }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        delete state.players[pid].borrowedSymbolsContinuous
        // カードを渡さなければ「封じている効果があるか」だけを見る。無ければ1枚ずつは調べない（常時効果の再計算のたびに通るので、手元の枚数だけ重くなっていた）
        const bannedTegamoto = tegamotoEffectsBanned(state, pid) === null ? [] : state.players[pid].tegamoto.filter((id) => tegamotoEffectsBanned(state, pid, id) !== null)
        if (bannedTegamoto.length > 0) state.players[pid].tegamotoSymbolBannedIdsContinuous = bannedTegamoto
        else delete state.players[pid].tegamotoSymbolBannedIdsContinuous
        for (const inst of [
            ...battlers(state.players[pid]),
            ...nexusInstances(state.players[pid]),
            ...state.players[pid].field.combinedBraves,
        ]) {
            delete inst.levelAsContinuous
            delete inst.ignoreEffectLevelContinuous
            delete inst.bpAsContinuous
            delete inst.bpEqualizeContinuous
            delete inst.bpFixedContinuous
            delete inst.levelAsEffectsOnly
            delete inst.levelCostBonusContinuous
            delete inst.levelCostOpponentMinBonusContinuous
            delete inst.levelCostLv1LockContinuous
            delete inst.levelCostSetContinuous
            delete inst.levelCostAddsContinuous
            delete inst.levelCostBonusByLevelContinuous
            delete inst.levelCostMinByLevelContinuous
            delete inst.namesAsContinuous
            delete inst.nameReplacedContinuous
            delete inst.colorsAsContinuous
            delete inst.symbolColorsAsContinuous
            delete inst.symbolPairAsContinuous
            delete inst.colorOnlyAsContinuous
            delete inst.colorOverrideContinuous
            delete inst.teamsAsContinuous
            delete inst.ultimateSymbolAsContinuous
            delete inst.alsoUltimateSymbolContinuous
            delete inst.alsoGodSymbolContinuous
            delete inst.symbolsOverrideContinuous
            delete inst.symbolsZeroContinuous
            delete inst.symbolsBorrowedAwayContinuous
            delete inst.symbolColorLockedContinuous
            delete inst.symbolsAddedContinuous
            delete inst.symbolsAddedForSummonReduction
            delete inst.symbolsForSummonReduction
            delete inst.armorColorsGranted
            delete inst.heavyArmorColorsGranted
            delete inst.superArmorColorsGranted
            delete inst.braveImmuneAll
            delete inst.braveImmuneMatchArmorColors
            delete inst.braveImmuneMatchArmorFamilyColors
            delete inst.grantedMagicNegate
            delete inst.alsoCostsContinuous
            delete inst.costDeltaContinuous
            delete inst.costAsContinuous
            delete inst.costAsIncludesBravesContinuous
            delete inst.alsoCostsWhenDestroyed
            delete inst.treatedAsVanillaContinuous
            delete inst.effectsDisabledContinuous
            delete inst.profileAsContinuous
            delete inst.braveComposite
            delete inst.braveStatsAsContinuous
            // 合体中のブレイヴ側の目印。coresOverride は**ここでしか使っていない**ときだけ消す
            // （クロスシザースのネクサスコア数リンクは field.nexuses に載るので混ざらない）
            if (inst.braveCombined === true) {
                delete inst.braveCombined
                delete inst.coresOverride
            }
        }
    }
    applyTimedCopies(state, levelCostSeen)
    // 前周の Lv 扱いと色の付与を種として戻す（連鎖の判定用。期間つきの写しの
    // 照合には混ぜないため applyTimedCopies の後）。色は今周に書かれた分を控えて
    // 走査の後で種と置き換える（種の古い色が今周の付与と混ざって残らないため）。
    // シンボルの追加は種にしない（自分の追加分を数えて条件から外れる効果がある）
    const levelAsWritten = new Set<string>()
    const colorsWritten = new Map<string, Color[]>()
    const symbolColorsWritten = new Map<string, Color[]>()
    const symbolPairAsWritten = new Map<string, [Color, Color]>()
    const ultimateSymbolAsWritten = new Map<string, Color[]>()
    const setLevelAs = (inst: CardInstance, level: number): void => {
        inst.levelAsContinuous = level
        delete inst.levelAsEffectsOnly
        levelAsWritten.add(inst.instanceId)
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves]) {
            const seed = prevLevelAs.get(inst.instanceId)
            if (seed === undefined) continue
            if (seed.level !== undefined) inst.levelAsContinuous = seed.level
            if (seed.effectsOnly) inst.levelAsEffectsOnly = true
            if (seed.colors !== undefined) inst.colorsAsContinuous = [...seed.colors]
            if (seed.symbolColors !== undefined) inst.symbolColorsAsContinuous = [...seed.symbolColors]
            if (seed.symbolPairAs !== undefined) inst.symbolPairAsContinuous = [...seed.symbolPairAs]
            if (seed.ultimateSymbolAs !== undefined) inst.ultimateSymbolAsContinuous = [...seed.ultimateSymbolAs]
        }
    }
    // 合体しているブレイヴがホストへ足すぶんを組み直す（docs/design/BRAVE.md §3）。
    // **レベルに依らない値だけ**（コスト・色・シンボル）。「合体時BP+」はホストのコア数で変わるので
    // ここには入れず、shared/rules.ts の effectiveBp が都度引く
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of allBraveHosts(player)) {
            const braves = bravesOf(player, host)
            if (braves.length === 0) continue
            // 合体状態の目印（braveCombined）と判定に使うコア数は、組み直しの**前**に立てる。
            // braveCostAsFor は entryActive で【合体時】を見るので、印が立っていないと
            // selfOnly のコスト0を見失う（SD26-X02）。印を立ててから組めば、組み直しの
            // 呼び出し時点（ループ前・ループ後・合体条件の確かめ直し）で答えが変わらない。
            // ⚠️ ホストの levelCostBonusContinuous（バァラル型「Lvコスト+N」）は**写さない**
            // （§12 の5。上がるのはホストのLvコストだけ）
            for (const brave of braves) {
                brave.braveCombined = true
                brave.coresOverride = host.coresOverride ?? host.cores
            }
            const composite = braveCompositeOf(state, pid, braves, host)
            host.braveComposite = composite
            if (braves.some((b) => !isVanillaCard(getCard(b.cardId)))) {
                host.hasCombinedBraveEffects = true
            }
            const armorBraves = [
                ...braves,
                ...player.battleVirtualInstances.filter((b) => b.lentImajinHostId === host.instanceId),
            ]
            for (const brave of armorBraves) {
                // ブレイヴが持つ静的【装甲】もホストへ反映する（hasArmorAgainstはstateを受け取らない
                // 純粋述語で、ホストのカード自身しか見ないため。BS10フェンリルキャノンType-B）
                const braveLevel = currentLevel(brave).level
                for (const effect of getCard(brave.cardId).effects) {
                    if (effect.kind !== "keyword") continue
                    if (effect.keyword !== "armor" && effect.keyword !== "heavyArmor" && effect.keyword !== "superArmor") continue
                    if (!entryActive(state, pid, brave, effect, braveLevel, host)) continue
                    // 【重装甲】も同じ理由でホストへ写す（hasHeavyArmorAgainst も state を受け取らない純粋述語。
                    // BS12-055 ゲッコ・グライダー＝【合体時】【重装甲：紫/黄】）。【超装甲】も同じ（BS26-058 等）
                    const granted =
                        effect.keyword === "heavyArmor"
                            ? (host.heavyArmorColorsGranted ??= [])
                            : effect.keyword === "superArmor"
                              ? (host.superArmorColorsGranted ??= [])
                              : (host.armorColorsGranted ??= [])
                    for (const c of effect.colors ?? []) {
                        if (!granted.includes(c)) granted.push(c)
                    }
                    noteGrantSource(host, effect)
                }
            }
        }
        // 置かれたスピリットカードから得た静的【装甲】【重装甲】【超装甲】もホストへ反映する（SJ19-02）
        for (const host of player.field.spirits) {
            for (const lent of lentSpiritsOf(player, host)) {
                const lentLevel = currentLevel(lent).level
                for (const effect of getCard(lent.cardId).effects) {
                    if (effect.kind !== "keyword") continue
                    if (effect.keyword !== "armor" && effect.keyword !== "heavyArmor" && effect.keyword !== "superArmor") continue
                    if (!entryActive(state, pid, lent, effect, lentLevel, host)) continue
                    const granted =
                        effect.keyword === "heavyArmor"
                            ? (host.heavyArmorColorsGranted ??= [])
                            : effect.keyword === "superArmor"
                              ? (host.superArmorColorsGranted ??= [])
                              : (host.armorColorsGranted ??= [])
                    for (const c of effect.colors ?? []) {
                        if (!granted.includes(c)) granted.push(c)
                    }
                    noteGrantSource(host, effect)
                }
            }
        }
    }
    // treatAs:"source"（BS34-039 八龍）の写し元 Lv は、他の八龍に写される前の自分の Lv を使う
    // （勝った八龍は自分の値を写す。#1348）。Lv 扱いの種（前周の写し）を外して測る。
    // 対象ごとに「どの時点の発生源が書いたか」を持ち、後から働き始めた発生源の写しだけが上書きする
    const levelCopySourceLevel = new Map<string, number>()
    const levelCopyWritten = new Map<string, number>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            if (!getCard(source.cardId).effects.some((e) => e.kind === "levelAs" && e.treatAs === "source")) continue
            const seeded = source.levelAsContinuous
            delete source.levelAsContinuous
            levelCopySourceLevel.set(source.instanceId, currentLevel(source).level)
            if (seeded !== undefined) source.levelAsContinuous = seeded
        }
    }
    // treatAs "max" は対象インスタンス自身のカードが持つ最高Lvに解決する（斬竜刀のガイ／崩壊する戦線：
    // 対象ごとに異なりうるため、発生源でなく対象カードのlevelsを参照する）。
    // "coresScaled" はコア数で換算する（1個→Lv1、2個→Lv2、3個以上→"max"と同じ。サファイアの城壁）
    const resolveTreatAs = (treatAs: Extract<EffectDef, { kind: "levelAs" }>["treatAs"], inst: CardInstance, source: CardInstance, sourcePid: PlayerId): number => {
        if (treatAs === "source") return levelCopySourceLevel.get(source.instanceId) ?? currentLevel(source).level
        const maxLevel = () => getCard(inst.cardId).levels.reduce((max, lv) => Math.max(max, lv.level), 0)
        if (treatAs === "max") return maxLevel()
        if (treatAs === "coresScaled") return inst.cores >= 3 ? maxLevel() : inst.cores === 2 ? 2 : 1
        if (typeof treatAs === "object") {
            // 相対シフト（「Lvを1つ上のものとして扱う」）。**いまのレベル**を起点にする。
            // 起点は Lv 扱い（levelAsContinuous）を除いた currentLevel（期間つきの置き換えは含む。
            // 繰り返しの種が残っていると周ごとに1つずつ上がってしまうため、ここだけ外して読む）。
            // そのカードの最高Lvで頭打ち（レベル表に無い値を入れると置き換えが黙って無視される）
            const seeded = inst.levelAsContinuous
            delete inst.levelAsContinuous
            const base = currentLevel(inst).level
            if (seeded !== undefined) inst.levelAsContinuous = seeded
            const delta = "plus" in treatAs ? treatAs.plus : countAuraCounter(state, sourcePid, treatAs.plusCounter, inst)
            return Math.min(maxLevel(), base + delta)
        }
        return treatAs
    }
    applyIgnoreEffectLevel(state) // 他の継続効果より先に積む（F55A-15・BS55-021 裏）
    // grantTeams は同周回の symbolAddGrant 等（ownDistinctTeamSpirits）が instTeams で参照するため、
    // 合体ブレイヴがホストより後に回っても漏れないよう本ループより前に先に積む
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "grantTeams") continue
                if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                // whileCombined の合体中ブレイヴの「このスピリットに」はホスト（symbolAddGrant と同じ。BSC16-031-2）
                const targets =
                    effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                        ? hostsForWhileCombined(player, source, effect.whileCombined)
                        : [source]
                for (const target of targets) {
                    noteCoverage(effect, "grantTeams")
                    if (!target.teamsAsContinuous) target.teamsAsContinuous = []
                    for (const t of effect.teams) {
                        if (!target.teamsAsContinuous.includes(t)) target.teamsAsContinuous.push(t)
                    }
                }
            }
        }
    }
    // colorFromTegamotoBraves（N4・BS39-X04）は同周回の【超装甲：可変】（colorsFrom:"selfColors"）が
    // instColors で参照するため、本ループより前に先に積む（シンボル色は変えない＝colorOnlyAsContinuous）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "colorFromTegamotoBraves") continue
                if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                noteCoverage(effect, "colorFromTegamotoBraves")
                for (const cid of player.tegamoto) {
                    const data = getCard(cid)
                    if (data.type !== "brave") continue
                    if (!source.colorOnlyAsContinuous) source.colorOnlyAsContinuous = []
                    for (const c of data.colors) {
                        if (!source.colorOnlyAsContinuous.includes(c)) source.colorOnlyAsContinuous.push(c)
                    }
                }
            }
        }
    }
    // 【装甲】等の付与は本ループより前に両陣営分を先に積む。相手側の effectStop／
    // spiritEffectsDisabledGrant が p1 の走査で先に effectsDisabledContinuous を立てると、
    // p2 側の付与で【装甲】を持つ対象まで止まってしまうため（BS43-059-e1：【装甲：青】持ちの
    // 「果物」は止まらない）。本ループでも同じ関数を呼ぶ（冪等。Lv 扱い等が本ループで
    // 変わった場合の追随のため）
    const applyArmorGrant = (pid: PlayerId, source: CardInstance, effect: EffectDef): boolean => {
        const player = state.players[pid]
        if (effect.kind === "keywordGrant" && (effect.keyword === "armor" || effect.keyword === "heavyArmor" || effect.keyword === "superArmor")) {
            // 継続付与の装甲（BS05白夜の虚空Lv2：転召持ちに装甲：赤/紫/緑/白を付与）／重装甲（器AP。BS13-056ホーク・ブレイカー）。
            // hasArmorAgainst/hasHeavyArmorAgainstはstateを受け取らない設計のため、対象スピリットのCardInstance.
            // armorColorsGranted/heavyArmorColorsGrantedへ毎回再計算して反映する（levelAsContinuous等と同じ「都度再構築」方式）。
            // 【超装甲】（BS25-067）も同じく superArmorColorsGranted へ写すが、付与先にアルティメットがいる分は
            // hasSuperArmorAgainst の直接走査が拾う（ここの走査は field.spirits だけ）
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return true
            // onlyWhileSpiritState：発生源自身が合体しているときは発揮しない（BS13-056：「このブレイヴがスピリット状態の間」）
            if (effect.onlyWhileSpiritState && instIsCombined(source)) return true
            if (effect.phase !== undefined && state.phase !== effect.phase) return true
            if (effect.turn === "own" && pid !== state.turnPlayer) return true
            if (effect.turn === "opponent" && pid === state.turnPlayer) return true
            for (const spirit of player.field.spirits) {
                if (!keywordGrantTargetMatches(state, pid, source, effect, spirit)) continue
                noteCoverage(effect, "keywordGrant")
                const granted =
                    effect.keyword === "heavyArmor"
                        ? (spirit.heavyArmorColorsGranted ??= [])
                        : effect.keyword === "superArmor"
                          ? (spirit.superArmorColorsGranted ??= [])
                          : (spirit.armorColorsGranted ??= [])
                for (const c of effect.colors ?? []) {
                    if (!granted.includes(c)) granted.push(c)
                }
            }
            return true
        }
        if (effect.kind === "keyword" && (effect.keyword === "armor" || effect.keyword === "heavyArmor") && effect.colorsFrom === "opponentFieldSymbols") {
            // 【装甲：∞】：持ち主から見た相手フィールドのシンボル色を毎回算出して自身へ反映する
            // （hasArmorAgainstはstateを受け取らない純粋述語のため、armorColorsGrantedへ都度全消去→再構築で渡す。
            // BS06鎧神機ヴァルハランス。sourceは実在するカード自身＝effectSourcesが返す実フィールド発生源）
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return true
            const oppColors = ownFieldSymbolColors(state, opponentOf(pid))
            if (oppColors.size > 0) {
                noteCoverage(effect, "keyword")
                const granted = effect.keyword === "heavyArmor" ? (source.heavyArmorColorsGranted ??= []) : (source.armorColorsGranted ??= [])
                for (const c of oppColors) {
                    if (!granted.includes(c)) granted.push(c)
                }
            }
            return true
        }
        if (effect.kind === "keyword" && (effect.keyword === "heavyArmor" || effect.keyword === "superArmor") && effect.colorsFrom === "selfColors") {
            // 【重装甲：可変】＝「このスピリットの色の相手の効果を受けない」（BS12-X04 月光神龍ルナテック・
            // ストライクヴルム）。**付与色も含めて毎回算出する**（2026-09-03 ユーザー確認。BS12-027 Lv2 が
            // 「自分の[ルナテック]すべてを紫/緑のスピリットとしても扱う」と組む）。
            // 【装甲：∞】の colorsFrom:"opponentFieldSymbols" と同じ都度再構築。【超装甲：可変】（BS28-X02）も同形
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return true
            const own = effect.keyword === "superArmor" ? (source.superArmorColorsGranted ??= []) : (source.heavyArmorColorsGranted ??= [])
            for (const c of instColors(source)) if (!own.includes(c)) own.push(c)
            noteGrantSource(source, effect)
            return true
        }
        if (effect.kind === "braveImmuneGrant") {
            // 第3の耐性軸（BS12初出）：相手のブレイヴの効果を受けない。target:"self"は発生源自身、
            // target:"ownAll"は持ち主のスピリットすべて（filter/phase/turnで絞る）
            if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return true
            if (effect.phase !== undefined && state.phase !== effect.phase) return true
            if (effect.turn === "own" && pid !== state.turnPlayer) return true
            if (effect.turn === "opponent" && pid === state.turnPlayer) return true
            const targets = effect.target === "self" ? [source] : player.field.spirits
            for (const spirit of targets) {
                if (!matchesTarget(state, pid, spirit, effect.filter, source.instanceId)) continue
                noteCoverage(effect, "braveImmuneGrant")
                if (effect.scope === "all") spirit.braveImmuneAll = true
                else if (effect.scope === "matchArmorFamilyColors") spirit.braveImmuneMatchArmorFamilyColors = true
                else spirit.braveImmuneMatchArmorColors = true
            }
            return true
        }
        return false
    }
    // symbolFix（copyFromSource 以外）は本走査の後でまとめて適用する（#2445。
    // 追加がすべて載った状態で条件を見るため。控える順は本走査の順のまま）
    const deferredSymbolFix: { pid: PlayerId; source: CardInstance; effect: Extract<EffectDef, { kind: "symbolFix" }> }[] = []
    const applySymbolFix = (pid: PlayerId, source: CardInstance, effect: Extract<EffectDef, { kind: "symbolFix" }>): void => {
        const player = state.players[pid]
        if (effect.copyFromSource) return
        // 持ち主の対象スピリット（familyFilter一致）のシンボルを、そのスピリット元々の
        // シンボル1色目でcount個に固定する（継続。BS08海底に眠りし古代都市Lv2）
        if (!entryActive(state, pid, source, effect, currentLevel(source).level)) return
        // phaseTurn（BS09-008炎皇帝アグニフォンLv2-3＝『自分のアタックステップ』、BS35-XX02-3＝『自分のターン』）
        if (effect.phaseTurn) {
            if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) return
            if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) return
            if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) return
        }
        if (effect.condition && !symbolFixConditionMet(state, pid, source, effect.condition, effect.keyword)) return
        if (zeroBraveSymbolByHost(state, pid, source, effect)) return
        // target:"self" は発生源自身だけ（BS11-039 天使ティアエル）
        const symbolFixTargets = effect.target === "self" ? [source] : [...((effect.kinds ?? ["spirit"]).includes("spirit") ? player.field.spirits : []), ...((effect.kinds ?? ["spirit"]).includes("ultimate") ? player.field.ultimates : [])]
        for (const spirit of symbolFixTargets) {
            if (effect.filter !== undefined && !matchesTarget(state, pid, spirit, effect.filter, source.instanceId)) continue
            if (effect.nameContains !== undefined && !cardNameContains(spirit, effect.nameContains)) continue
            if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter) && !(effect.orKeyword && spiritHasKeywordOrLabel(state, pid, spirit, effect.orKeyword))) continue
            if (effect.colorFilter !== undefined && !instHasColor(spirit, effect.colorFilter)) continue
            if (effect.minCores !== undefined && spirit.cores < effect.minCores) continue
            if (effect.minBp !== undefined && effectiveBp(state, pid, spirit) < effect.minBp) continue
            noteCoverage(effect, "symbolFix")
            // designatedColorOnSummon（BSC29-014）：召喚の軽減計算の間だけ、指定した色 count 個にする。
            // 指定色は召喚中のカードを引数で受け取る読み側（shared/rules/symbols.ts）が決める
            if (effect.designatedColorOnSummon && effect.summonedPick !== undefined) {
                spirit.symbolsForSummonReduction = { designatedCount: effect.count ?? 0, pick: effect.summonedPick, on: effect.summonReductionOnly ? effect.on : ["summon"] }
                continue
            }
            // symbols（BS35 F12）：複数色配列への固定（例：6色1つずつ）
            if (effect.symbols !== undefined) {
                const fixed = [...effect.symbols]
                if (effect.summonReductionOnly) spirit.symbolsForSummonReduction = { symbols: fixed, ...(effect.summonedPick !== undefined ? { pick: effect.summonedPick } : {}), on: effect.on }
                else spirit.symbolsOverrideContinuous = fixed
                continue
            }
            // color 指定時はその色に固定する（省略時は対象が元々持つシンボルの1色目）
            const baseColor = effect.color ?? onlyColors(getCard(spirit.cardId).symbol)[0]
            if (!baseColor) continue
            const fixed = new Array<Color>(effect.count ?? 0).fill(baseColor)
            // summonReductionOnly：召喚の軽減計算のあいだだけ使う置き場へ入れる。
            // summonedPick（BS30-068-1）は刻印に一緒に持たせ、読み側が召喚中のカードと照合する
            if (effect.summonReductionOnly) spirit.symbolsForSummonReduction = { symbols: fixed, ...(effect.summonedPick !== undefined ? { pick: effect.summonedPick } : {}), on: effect.on }
            else spirit.symbolsOverrideContinuous = fixed
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            for (const effect of getCard(source.cardId).effects) applyArmorGrant(pid, source, effect)
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        // effectSources() でこのターンだけの仮想発生源（マジックが貸した継続効果。lendSelfThisTurn。
        // BS02-101リフレクションアーマー）も含める。keywordGrant/colorAs/levelAsはいずれも
        // 「誰が継続効果を出しているか」を問うA分類の走査のため、TURN_EFFECT_SOURCES.md §1 に沿う
        const sources = effectSources(state, pid)
        const uniqueSymbolAddSeen = new Set<string>()
        for (const source of sources) {
            for (const effect of getCard(source.cardId).effects) {
                if (applyArmorGrant(pid, source, effect)) continue
                if (effect.kind === "effectEntryGrant") {
                    // 誘発でなく効果エントリ本体を継続付与する（BS12-068光の聖剣Lv1）。
                    // grantedMagicNegateへ積み、triggers.findMagicNegateSourceがcard自身のeffectsと合わせて走査する
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    for (const spirit of player.field.spirits) {
                        if (
                            effect.keywordFilterAny &&
                            !effect.keywordFilterAny.some((k) => spiritHasKeyword(state, pid, spirit, k))
                        ) {
                            continue
                        }
                        if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) {
                            continue
                        }
                        noteCoverage(effect, "effectEntryGrant")
                        ;(spirit.grantedMagicNegate ??= []).push(effect.granted)
                    }
                    continue
                }
                if (effect.kind === "vanillaAsGrant") {
                    // 「系統：『造兵』を持つ自分のスピリットすべてを、カードに効果の記述を持たない
                    // スピリットとしても扱う」（BS04スイッチヒッター）。instIsVanilla は state を受け取らない
                    // 純粋述語なので、対象の CardInstance.treatedAsVanillaContinuous へ毎回再構築して反映する
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    // chosenInstance（BS12-081メロディアスハープ）：陣営を問わず選んだ1体だけ
                    if (effect.target === "chosenInstance") {
                        const chosenId = source.lentChoiceInstanceId
                        const chosen =
                            chosenId === undefined
                                ? undefined
                                : (state.players.p1.field.spirits.find((s) => s.instanceId === chosenId) ??
                                  state.players.p2.field.spirits.find((s) => s.instanceId === chosenId))
                        if (chosen) {
                            noteCoverage(effect, "vanillaAsGrant")
                            chosen.treatedAsVanillaContinuous = true
                        }
                        continue
                    }
                    // self（BS12-046ナタ・ゴレム／BS12-059ショゴルス）：発生源自身。
                    // 合体中ブレイヴ自身の効果なら「このスピリット」はホストを指す（BRAVE.md §12.3。destroyAsMaxLevelGrantと同じ考え方）
                    if (effect.target === "self") {
                        noteCoverage(effect, "vanillaAsGrant")
                        const isBrave = player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)
                        if (isBrave) {
                            for (const host of hostsOf(player, source)) host.treatedAsVanillaContinuous = true
                        } else {
                            source.treatedAsVanillaContinuous = true
                        }
                        continue
                    }
                    for (const spirit of player.field.spirits) {
                        if (
                            effect.familyFilter &&
                            !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)
                        ) {
                            continue
                        }
                        if (effect.colorFilter !== undefined && !instHasColor(spirit, effect.colorFilter)) continue
                        noteCoverage(effect, "vanillaAsGrant")
                        spirit.treatedAsVanillaContinuous = true
                    }
                    continue
                }
                if (effect.kind === "levelCostMod") {
                    // 「相手のスピリットすべてのLvコストを+1する」（BS09-017蛇凰神バァラルLv2-3）。
                    // 加算は重ねられる（同名を2体並べたら+2）。維持コア割れの掃除は
                    // GameEngine.handleAction の事後フック（sweepLevelCostDepletion）が行う
                    // F44-7（BS44-020）：target:"self" で自身の Lv1 コストを 0 にする効果は、
                    // 再計算の先頭で levelCostSetContinuous が消えた直後のコア 0 個でも自分の Lv1 として判定する
                    const sourceLv =
                        effect.target === "self" &&
                        effect.setLevel !== undefined &&
                        source.cores >= effect.setLevel.value &&
                        (effect.levels === null || effect.levels.includes(effect.setLevel.level))
                            ? Math.max(currentLevel(source).level, effect.setLevel.level)
                            : currentLevel(source).level
                    if (!entryActive(state, pid, source, effect, sourceLv)) continue
                    if (effect.phaseTurn !== undefined) {
                        if (state.phase !== effect.phaseTurn.phase) continue
                        if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
                        if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
                    }
                    // 相手側へ当てる加算は装甲などで防げる（Q5469。BS32-X02-2）。発生源の種別はカードの種別そのまま渡す
                    // （「スピリットの効果を受けない」等の種別で結果が変わる耐性のため）。ownAll には付けない
                    const reaches = (targetPid: PlayerId, target: typeof source): boolean =>
                        effect.target === "ownAll" ||
                        effect.target === "self" ||
                        continuousEffectReaches(state, targetPid, target, {
                            pid,
                            type: getCard(source.cardId).type,
                            colors: instColors(source),
                            instanceId: source.instanceId,
                            cardId: source.cardId,
                        })
                    const order = levelCostOrderIndex(state, fieldLevelCostKey(source.instanceId, effect.id), levelCostSeen)
                    const applyAmount = (target: typeof source, fromOpponent: boolean): void => {
                        if (effect.amount === undefined) return
                        const minLv = getCard(target.cardId).levels[0]?.level
                        if (effect.targetLevels === "all" || (minLv !== undefined && Array.isArray(effect.targetLevels) && effect.targetLevels.includes(minLv))) {
                            addLevelCostOrder(target, order, effect.amount, fromOpponent && effect.amount > 0)
                        }
                        if (effect.targetLevels === "all") {
                            target.levelCostBonusContinuous = (target.levelCostBonusContinuous ?? 0) + effect.amount
                            if (fromOpponent && effect.amount > 0) target.levelCostOpponentMinBonusContinuous = (target.levelCostOpponentMinBonusContinuous ?? 0) + effect.amount
                            return
                        }
                        if (!Array.isArray(effect.targetLevels) || effect.targetLevels.length === 0) {
                            throw new Error(`levelCostMod(${effect.id}): targetLevels が不正です`)
                        }
                        const byLv = (target.levelCostBonusByLevelContinuous ??= {})
                        for (const lv of effect.targetLevels) {
                            byLv[lv] = (byLv[lv] ?? 0) + effect.amount
                            if (effect.minCost !== undefined) {
                                const minMap = (target.levelCostMinByLevelContinuous ??= {})
                                minMap[lv] = minMap[lv] === undefined ? effect.minCost : Math.max(minMap[lv]!, effect.minCost)
                            }
                        }
                        if (fromOpponent && effect.amount > 0 && minLv !== undefined && effect.targetLevels.includes(minLv)) {
                            target.levelCostOpponentMinBonusContinuous = (target.levelCostOpponentMinBonusContinuous ?? 0) + effect.amount
                        }
                    }
                    if (effect.target === "self") {
                        if (!continuousNegatedFor(state, source, source.instanceId, effect.id)) {
                            noteCoverage(effect, "levelCostMod")
                            applyAmount(source, false)
                            if (effect.setLevel) setLevelCost(source, effect.setLevel, order)
                            if (effect.setLv1) {
                                source.levelCostLv1LockContinuous =
                                    source.levelCostLv1LockContinuous === undefined
                                        ? effect.setLv1.value
                                        : Math.min(source.levelCostLv1LockContinuous, effect.setLv1.value)
                            }
                        }
                        continue
                    }
                    if (effect.target === "ownGrandwalkers" || effect.target === "opponentGrandwalkers") {
                        // BS44-073：自分の創界神ネクサスすべての指定Lvコストを増減（Q636）
                        // BS46-X08：相手の創界神ネクサスすべてのLv2コストを+3（Q19529）
                        const gwOwner = effect.target === "opponentGrandwalkers" ? opponentOf(pid) : pid
                        const isOpp = effect.target === "opponentGrandwalkers"
                        for (const gw of state.players[gwOwner].field.grandwalkers) {
                            if (effect.name !== undefined && !cardNameIs(gw, effect.name)) continue
                            if (effect.nameContains !== undefined && !cardNameContains(gw, effect.nameContains)) continue
                            if (effect.nameExcludes !== undefined && effect.nameExcludes.some((n) => cardNameIs(gw, n))) continue
                            if (effect.color !== undefined && !instHasColor(gw, effect.color)) continue
                            if (effect.familyFilter && !matchesFamilyFilter(state, gwOwner, gw, effect.familyFilter)) continue
                            if (!levelCostModCostIn(effect.costIn, instAllCosts(gw))) continue
                            if (continuousNegatedFor(state, gw, source.instanceId, effect.id)) continue
                            noteCoverage(effect, "levelCostMod")
                            applyAmount(gw, isOpp)
                        }
                        continue
                    }
                    if (effect.target === "opponentNexusesAll") {
                        // BS15-015吸血令嬢エサルフリーダ：相手のネクサスすべての「Lvコスト」を+amount
                        for (const nexus of state.players[opponentOf(pid)].field.nexuses) {
                            if (!levelCostModCostIn(effect.costIn, instAllCosts(nexus))) continue
                            if (!reaches(opponentOf(pid), nexus)) continue
                            noteCoverage(effect, "levelCostMod")
                            applyAmount(nexus, true)
                        }
                        continue
                    }
                    const targetPid = effect.target === "opponentAll" ? opponentOf(pid) : pid
                    const kinds = effect.kinds ?? ["spirit"]
                    const targets = [
                        ...(kinds.includes("spirit") ? state.players[targetPid].field.spirits : []),
                        ...(kinds.includes("ultimate") ? state.players[targetPid].field.ultimates : []),
                    ]
                    for (const spirit of targets) {
                        if (effect.excludeSelf && spirit.instanceId === source.instanceId) continue
                        if (continuousNegatedFor(state, spirit, source.instanceId, effect.id)) continue // N10
                        // familyFilter（F7）：系統を持つスピリットだけ。field.spirits だけを走査するので
                        // アルティメットには効かない（「スピリット」と書かれている。ULTIMATE_PLAN B1）
                        if (effect.familyFilter && !matchesFamilyFilter(state, targetPid, spirit, effect.familyFilter)) continue
                        if (effect.color !== undefined && !instHasColor(spirit, effect.color)) continue
                        if (effect.onlyColor !== undefined) {
                            const cols = instColors(spirit)
                            if (cols.length !== 1 || cols[0] !== effect.onlyColor) continue
                        }
                        if (effect.name !== undefined && !cardNameIs(spirit, effect.name)) continue
                        if (effect.nameContains !== undefined && !cardNameContains(spirit, effect.nameContains)) continue
                        if (effect.nameExcludes !== undefined && effect.nameExcludes.some((n) => cardNameIs(spirit, n))) continue
                        // costIn（BS32-X02-2）：場の個体は「コストとしても扱う」・合体ブレイヴ分を含む instAllCosts で見る
                        if (!levelCostModCostIn(effect.costIn, instAllCosts(spirit))) continue
                        if (!reaches(targetPid, spirit)) continue
                        noteCoverage(effect, "levelCostMod")
                        applyAmount(spirit, effect.target === "opponentAll")
                        if (effect.setLevel) setLevelCost(spirit, effect.setLevel, order, (effect as { ability?: string }).ability === "domain" ? getCard(source.cardId).name : undefined)
                        // setLv1（F7）：最低Lvのコスト固定。複数重なったら小さい方（決定的に）
                        if (effect.setLv1) {
                            spirit.levelCostLv1LockContinuous =
                                spirit.levelCostLv1LockContinuous === undefined
                                    ? effect.setLv1.value
                                    : Math.min(spirit.levelCostLv1LockContinuous, effect.setLv1.value)
                        }
                    }
                    continue
                }
                if (effect.kind === "spiritEffectsDisabledGrant") {
                    // 「自分のスピリットをブロックした【転召】を持たない相手のスピリットが持つ効果すべては
                    // 発揮されない」（BS07ルナースラッシュ）。treatedAsVanillaContinuous（＝対象判定用の述語）とは別物で、
                    // こちらは effectSources / activeConstraints / spiritHasKeyword / fireTrigger の
                    // 4か所が CardInstance.effectsDisabledContinuous を見て実際に発揮を止める
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    // chosenInstance（BS12-081メロディアスハープ）：陣営を問わず選んだ1体だけ
                    if (effect.target === "chosenInstance") {
                        const chosenId = source.lentChoiceInstanceId
                        const chosen =
                            chosenId === undefined
                                ? undefined
                                : (state.players.p1.field.spirits.find((s) => s.instanceId === chosenId) ??
                                  state.players.p2.field.spirits.find((s) => s.instanceId === chosenId))
                        if (chosen) {
                            noteCoverage(effect, "spiritEffectsDisabledGrant")
                            chosen.effectsDisabledContinuous = true
                        }
                        continue
                    }
                    const targetPids: PlayerId[] = effect.target === "opponentAll" ? [opponentOf(pid)] : effect.target === "bothAll" ? ["p1", "p2"] : [pid]
                    // filter.kinds に "ultimate" があればアルティメットも走査する（levelAs の分岐と同じ形。省略時はスピリットだけ）
                    const kindList = (effect.filter as unknown as ResolvedTargetFilter | undefined)?.kinds ?? ["spirit"]
                    for (const targetPid of targetPids) for (const spirit of [...(kindList.includes("spirit") ? state.players[targetPid].field.spirits : []), ...(kindList.includes("ultimate") ? state.players[targetPid].field.ultimates : [])]) {
                        if (continuousNegatedFor(state, spirit, source.instanceId, effect.id)) continue // N10
                        if (effect.filter && !matchesTarget(state, targetPid, spirit, effect.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
                        if (
                            effect.familyFilter &&
                            !matchesFamilyFilter(state, targetPid, spirit, effect.familyFilter)
                        ) {
                            continue
                        }
                        // 【装甲】などで防げる対象は飛ばす（Q5012。constraintGrant の opponentAll 経路と同じ呼び方）
                        if (!continuousEffectReaches(state, targetPid, spirit, { pid, type: getCard(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                        // 【転召】を持たない相手のみ。除外判定にはこのスピリットの静的キーワードだけを見る
                        // （spiritHasKeyword は effectsDisabledContinuous を見るため、ここで使うと
                        //   「無効化したせいでキーワードが消え、次の再構築でも無効化され続ける」自己参照になる）
                        if (
                            effect.keywordExclude !== undefined &&
                            instHasStaticKeyword(spirit, effect.keywordExclude)
                        ) {
                            continue
                        }
                        // 「自分のスピリットをブロックした相手のスピリット」＝現在のバトルのブロッカーのみ
                        if (effect.blockingOnly && state.battle?.blockerInstanceId !== spirit.instanceId) continue
                        // 「このスピリットをブロックしている相手のスピリット」＝発生源自身がアタッカーで対象がブロッカーのみ（CB01 FC1-5a・Q12814）
                        if (effect.blockingSelfOnly && (state.battle?.attackerInstanceId !== source.instanceId || state.battle?.blockerInstanceId !== spirit.instanceId)) continue
                        noteCoverage(effect, "spiritEffectsDisabledGrant")
                        spirit.effectsDisabledContinuous = true
                    }
                    continue
                }
                if (effect.kind === "profileAsGrant") {
                    applyProfileAsGrant(state, pid, source, effect)
                    continue
                }
                if (effect.kind === "effectStop") {
                    // 相手スピリット変種（BS43-059-1）：キーワード・装甲も含め効果すべてを止めるため
                    // spiritEffectsDisabledGrant と同じ目印を立てる（entryActive 側の判定と二重だが、
                    // spiritHasKeyword 等 entryActive を通らない読み手はこちらを見る）。
                    // 【装甲】で防げるかは BS31-067 の前例に合わせ continuousEffectReaches で見る
                    if (effect.stop.side !== "opponent" || !("filter" in effect.stop)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    if (effect.condition !== undefined && !checkAuraCondition(state, pid, effect.condition, source)) continue
                    const targetPid = opponentOf(pid)
                    for (const spirit of state.players[targetPid].field.spirits) {
                        if (continuousNegatedFor(state, spirit, source.instanceId, effect.id)) continue
                        if (!matchesTarget(state, targetPid, spirit, effect.stop.filter as unknown as ResolvedTargetFilter, source.instanceId)) continue
                        if (!continuousEffectReaches(state, targetPid, spirit, { pid, type: getCard(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                        noteCoverage(effect, "effectStop")
                        spirit.effectsDisabledContinuous = true
                    }
                    continue
                }
                if (effect.kind === "nameAsGrant") {
                    // 「コストNの自分のスピリットすべては、カード名に『◯◯』が入っているものとして扱う」
                    // （アルカナプリンス・オベロLv2／アルカナプリンセス・アンLv2）。
                    // cardNameContains は state を受け取らない純粋述語なので、colorsAsContinuous と同じく
                    // 対象の CardInstance.namesAsContinuous へ毎回再構築して反映する
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    // whileCombined（ブレイヴの【合体時】限定。P044 星鎧龍ジーク・ブレイヴ）：
                    // 合体していなければ付与しない。合体中のブレイヴは field.combinedBraves にいるため、
                    // 「このスピリット」＝ホスト（合体スピリット）に付与する（BRAVE.md §12.3。vanillaAsGrant と同じ考え方）
                    const combinedBrave = player.field.combinedBraves.find((b) => b.instanceId === source.instanceId)
                    if (effect.whileCombined && combinedBrave) {
                        for (const host of hostsForWhileCombined(player, source, effect.whileCombined)) {
                            noteCoverage(effect, "nameAsGrant")
                            if (effect.replace === true) {
                                host.nameReplacedContinuous = effect.nameIncludes
                            } else {
                                if (!host.namesAsContinuous) host.namesAsContinuous = []
                                if (!host.namesAsContinuous.includes(effect.nameIncludes)) {
                                    host.namesAsContinuous.push(effect.nameIncludes)
                                }
                            }
                        }
                        continue
                    }
                    const nameTargets = effect.target === "anyAll" ? [...player.field.spirits, ...state.players[opponentOf(pid)].field.spirits] : player.field.spirits
                    for (const spirit of nameTargets) {
                        // 器BK：target:"self"は発生源自身にだけ付与する
                        if (effect.target === "self" && spirit.instanceId !== source.instanceId) continue
                        // 「コストNの自分のスピリット」は付与コスト（道化師クラン）も込みで判定する
                        if (effect.costFilter !== undefined && !instHasCost(spirit, effect.costFilter)) continue
                        if (effect.colorFilter !== undefined && !instHasColor(spirit, effect.colorFilter)) continue
                        // 系統の絞り込み（BS29-068 翡翠の老木 Lv2「系統：殻人」。付与も考慮する matchesFamilyFilter）
                        if (effect.familyFilter !== undefined && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                        noteCoverage(effect, "nameAsGrant")
                        if (effect.replace === true) {
                            spirit.nameReplacedContinuous = effect.nameIncludes
                        } else {
                            if (!spirit.namesAsContinuous) spirit.namesAsContinuous = []
                            if (!spirit.namesAsContinuous.includes(effect.nameIncludes)) {
                                spirit.namesAsContinuous.push(effect.nameIncludes)
                            }
                        }
                    }
                    continue
                }
                if (effect.kind === "colorAs") {
                    if (effect.replace === true) continue
                    // 発生源自身（target:"ownAll" は持ち主のスピリットすべて）が指定色としても扱われる
                    // （継続。百面相のフラットフェイス／妖精ティングリー）
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    if (effect.condition !== undefined && !checkAuraCondition(state, pid, effect.condition, source)) continue
                    noteCoverage(effect, "colorAs")
                    // 仮想発生源は場に実在しないため、target:"self" の対象にはできない（TURN_EFFECT_SOURCES.md §4.1）
                    const targets =
                        effect.target === "ownAll"
                            ? player.field.spirits
                            : effect.target === "ownNexusesAll"
                              ? player.field.nexuses
                              : effect.target === "ownGrandwalkers"
                                ? player.field.grandwalkers
                                : effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                                  ? hostsForWhileCombined(player, source, effect.whileCombined)
                                  : [source]
                    if (effect.turn === "own" && pid !== state.turnPlayer) continue
                    if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                    if (effect.phaseTurn) {
                        if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) continue
                        if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                        if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
                    }
                    for (const target of targets) {
                        if (effect.name !== undefined && !cardNameIs(target, effect.name)) continue
                        if (effect.nameIncludes !== undefined && !cardNameContains(target, effect.nameIncludes)) continue
                        if (effect.familyFilter !== undefined && !matchesFamilyFilter(state, pid, target, effect.familyFilter)) continue
                        if ("symbolPairAs" in effect && effect.symbolPairAs !== undefined) { target.symbolPairAsContinuous = [...effect.symbolPairAs]; symbolPairAsWritten.set(target.instanceId, [...effect.symbolPairAs]); continue }
                        if (effect.colorOnly === true) {
                            target.colorOnlyAsContinuous = [...new Set([...(target.colorOnlyAsContinuous ?? []), ...effect.colors])]
                            continue
                        }
                        // symbolOnly はシンボルの色だけに足す（色そのものは変えない）
                        const colorDest = effect.symbolOnly === true ? (target.symbolColorsAsContinuous ??= []) : (target.colorsAsContinuous ??= [])
                        const writtenMap = effect.symbolOnly === true ? symbolColorsWritten : colorsWritten
                        const writtenColors = writtenMap.get(target.instanceId) ?? []
                        writtenMap.set(target.instanceId, writtenColors)
                        for (const c of effect.colors) {
                            if (!colorDest.includes(c)) colorDest.push(c)
                            if (!writtenColors.includes(c)) writtenColors.push(c)
                        }
                        if (effect.alsoUltimateSymbol === true) target.alsoUltimateSymbolContinuous = true
                        if (effect.alsoGodSymbol === true) target.alsoGodSymbolContinuous = true
                    }
                    continue
                }
                if (effect.kind === "grantTeams") {
                    continue
                }
                if (effect.kind === "ultimateSymbolAs") {
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    noteCoverage(effect, "ultimateSymbolAs")
                    for (const target of player.field.ultimates) {
                        if (effect.familyFilter !== undefined && !matchesFamilyFilter(state, pid, target, effect.familyFilter)) continue
                        // colorFilter（BS30-041-3「自分の赤のアルティメット」）：対象の今の色で見る（colorAs の付与も含む。対象の絞りは matchesTarget の color と同じ見方）
                        if (effect.colorFilter !== undefined && !instColors(target).includes(effect.colorFilter)) continue
                        if (!target.ultimateSymbolAsContinuous) target.ultimateSymbolAsContinuous = []
                        if (!target.ultimateSymbolAsContinuous.includes(effect.color)) target.ultimateSymbolAsContinuous.push(effect.color)
                        const writtenUltimate = ultimateSymbolAsWritten.get(target.instanceId) ?? []
                        ultimateSymbolAsWritten.set(target.instanceId, writtenUltimate)
                        if (!writtenUltimate.includes(effect.color)) writtenUltimate.push(effect.color)
                    }
                    continue
                }
                if (effect.kind === "symbolAddGrant") {
                    // 継続的な「シンボルを追加する」（BS12初出。BS12-006竜拳士アルディ・バロン／
                    // BS12-X01金牛龍神ドラゴニック・タウラス）。盤面のシンボル数に効く（軽減計算・ライフダメージ両方）
                    if (!effectActiveOnBoard(state, pid, source, effect, currentLevel(source).level)) continue
                    if (effect.whileSpirit === true && player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)) continue
                    if (effect.condition && !symbolAddGrantConditionMet(state, pid, source, effect, effect.condition)) continue
                    if (effect.phaseTurn) {
                        if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) continue // phase 省略＝ステップを問わない（『自分のターン』）
                        if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                        if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
                    }
                    const rawCount =
                        effect.counter !== undefined
                            ? countEffectCounter(state, pid, opponentOf(pid), source, effect.counter, undefined)
                            : (effect.count ?? 1)
                    const count = effect.max !== undefined ? Math.min(rawCount, effect.max) : rawCount
                    if (count <= 0) continue
                    if (effect.uniqueByName === true) {
                        const key = `${getCard(source.cardId).name}|${effect.id}`
                        if (uniqueSymbolAddSeen.has(key)) continue
                        uniqueSymbolAddSeen.add(key)
                    }
                    const baseTargets =
                        effect.target === "ownCreationStones"
                            ? player.field.creationStones.filter((cs) => effect.creationStoneFilter.color === "any" || instHasColor(cs, effect.creationStoneFilter.color))
                            : effect.target === "ownAll"
                            ? fieldCandidates(player, effect.filter).filter((sp) => matchesTarget(state, pid, sp, effect.filter as ResolvedTargetFilter | undefined, source.instanceId))
                            : effect.whileCombined !== undefined && player.field.combinedBraves.includes(source)
                              ? hostsForWhileCombined(player, source, effect.whileCombined).filter((h) => matchesTarget(state, pid, h, effect.filter as ResolvedTargetFilter | undefined)) // 合体中のブレイヴの「このスピリットに」はホスト（BS23-066）。filter は「合体元が〜のとき」（BSC18-036-2）
                              : effect.filter !== undefined
                                ? matchesTarget(state, pid, source, effect.filter as unknown as ResolvedTargetFilter)
                                    ? [source]
                                    : []
                                : [source]
                    const gwTargets = effect.alsoGrandwalkers !== undefined ? matchingGrandwalkers(state, pid, effect.alsoGrandwalkers).map((g) => g.inst) : []
                    const targets = gwTargets.length > 0 ? [...baseTargets, ...gwTargets.filter((g) => !baseTargets.includes(g))] : baseTargets
                    for (const target of targets) {
                        noteCoverage(effect, "symbolAddGrant")
                        if (effect.summonReductionOnly === true) {
                            if (!target.symbolsAddedForSummonReduction) target.symbolsAddedForSummonReduction = []
                            for (let i = 0; i < count; i++) {
                                target.symbolsAddedForSummonReduction.push({
                                    color: effect.color,
                                    ...(effect.summonedPick !== undefined ? { pick: effect.summonedPick } : {}),
                                })
                            }
                        } else {
                            if (!target.symbolsAddedContinuous) target.symbolsAddedContinuous = []
                            for (let i = 0; i < count; i++) target.symbolsAddedContinuous.push(effect.color)
                        }
                    }
                    continue
                }
                if (effect.kind === "costDelta") {
                    // 継続的な「コスト+N」（BS11-017 ムシャツバメLv2-3）／「コストNとして扱う」（BS25-008 アパト）
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (effect.phaseTurn) {
                        if (state.phase !== effect.phaseTurn.phase) continue
                        if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                        if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
                    }
                    const kindList = effect.kinds ?? ["spirit"]
                    // opponentAll は相手の場を見る（BS26-X01-2）。familyFilter などの判定は発生源の持ち主基準のまま
                    const costDeltaField = effect.target === "opponentAll" ? state.players[opponentOf(pid)].field : player.field
                    const costDeltaTargets = effect.target === "self"
                        ? [source]
                        : effect.target === "braveHost"
                          ? (player.field.combinedBraves.includes(source) ? hostsOf(player, source) : [])
                          : [
                              ...(kindList.includes("spirit") ? costDeltaField.spirits : []),
                              ...(kindList.includes("ultimate") ? costDeltaField.ultimates : []),
                              ...(kindList.includes("nexus") ? costDeltaField.nexuses : []),
                          ]
                    // amountCounter（BS30-032-1・BS30-049-3）：量は amount × 数。数は発生源の持ち主基準で
                    // 1回だけ数える（対象ごとに変わる軸はこの欄では使わない）
                    const counterValue = effect.amountCounter !== undefined
                        ? countEffectCounter(state, pid, opponentOf(pid), source, effect.amountCounter, getCard(source.cardId).type)
                        : 1
                    for (const spirit of costDeltaTargets) {
                        if (continuousNegatedFor(state, spirit, source.instanceId, effect.id)) continue // N10
                        // uncombinedOnly（BS30-X08-4）：合体している個体には足さない
                        if (effect.uncombinedOnly === true && instIsCombined(spirit)) continue
                        if (effect.combinedOnly === true && !instIsCombined(spirit)) continue
                        if (effect.familyFilter !== undefined && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                        if (effect.colorFilter !== undefined && !instHasColor(spirit, effect.colorFilter)) continue
                        if (effect.filter !== undefined && !matchesTarget(state, effect.target === "opponentAll" ? opponentOf(pid) : pid, spirit, { ...effect.filter, kinds: effect.filter.kinds ?? kindList.filter((k): k is "spirit" | "ultimate" => k !== "nexus") }, source.instanceId)) continue
                        noteCoverage(effect, "costDelta")
                        if (effect.setTo !== undefined) {
                            spirit.costAsContinuous = effect.setTo
                            if (effect.combinedOnly === true || effect.target === "braveHost") spirit.costAsIncludesBravesContinuous = true
                        }
                        else spirit.costDeltaContinuous = (spirit.costDeltaContinuous ?? 0) + (effect.amountPerUnderCard !== undefined ? effect.amountPerUnderCard * (spirit.underCards?.length ?? 0) : (effect.amount ?? 0) * counterValue)
                    }
                    continue
                }
                if (effect.kind === "symbolFix") {
                    if (!effect.copyFromSource) deferredSymbolFix.push({ pid, source, effect })
                    continue
                }
                if (effect.kind === "braveStatsAs") {
                    // 「自分のスピリット状態のブレイヴすべてを"コスト◯/系統：◯/Lv1 BP◯"の
                    // スピリット状態のブレイヴとして扱う」（継続。BS10-X06天蠍神騎スコル・スピア）。
                    // 対象は field.spirits にいる card.type==="brave" の個体のみ（合体中のブレイヴは
                    // field.combinedBraves にいるため自然に対象外＝BRAVE.md §12.7）。
                    // ステータスだけを上書きし、そのブレイヴが元から持つ効果は残す（effectsDisabledContinuousは立てない）
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    for (const spirit of player.field.spirits) {
                        if (getCard(spirit.cardId).type !== "brave") continue
                        if (effect.filter?.imajinOnly && !isImajinBrave(spirit.cardId)) continue
                        if (effect.filter?.minCores !== undefined && spirit.cores < effect.filter.minCores) continue
                        noteCoverage(effect, "braveStatsAs")
                        spirit.braveStatsAsContinuous = {
                            cost: effect.cost,
                            family: effect.family,
                            braveLevels: effect.braveLevels,
                        }
                        // ⚠️ **シンボルの色とカードの色は別の値**（シンボルの色がカードの色と違う
                        // スピリットが実在する。2026-08-29 ユーザー指摘）。カードのcolorsからシンボル色を
                        // 導いてはいけない。ここは**発生源自身のシンボル色**で固定する（2026-08-29 ユーザー確認）。
                        // テキストが定めているのは「コスト◯/系統◯/シンボル1個/Lv1 BP◯」という1つの型で、
                        // シンボルの色も発生源が定める（ブレイヴごとに変わるなら一律に書けない）。
                        // そのため**元々シンボルを持たないブレイヴにも1個与えられる**。
                        // 別の色のシンボルを定める効果が出てきたら、そのときに色の軸をEffectDefへ足す。
                        // symbolCount 省略時はシンボルを上書きしない（BS38-RVX06＝シンボルを与えない）
                        if (effect.symbolCount === undefined) continue
                        const baseColor = onlyColors(getCard(source.cardId).symbol)[0]
                        if (!baseColor) continue
                        spirit.symbolsOverrideContinuous = new Array(effect.symbolCount).fill(baseColor)
                    }
                    continue
                }
                if (effect.kind === "nexusSymbolControl") {
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    if ("target" in effect && effect.target === "opponentGrandwalkers") {
                        const oppPid = opponentOf(pid)
                        for (const gw of state.players[oppPid].field.grandwalkers) {
                            noteCoverage(effect, "nexusSymbolControl")
                            gw.symbolColorLockedContinuous = effect.color
                            if (!mutualSymbolGrants.some((m) => m.toPid === pid && m.inst.instanceId === gw.instanceId)) {
                                mutualSymbolGrants.push({ toPid: pid, inst: gw, color: effect.color })
                            }
                        }
                        continue
                    }
                    if ("target" in effect && effect.target === "allGrandwalkers") {
                        if (state.phase !== effect.phaseTurn.phase) continue
                        if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
                        if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
                        for (const targetPid of ["p1", "p2"] as const) {
                            for (const gw of state.players[targetPid].field.grandwalkers) {
                                noteCoverage(effect, "nexusSymbolControl")
                                gw.symbolColorLockedContinuous = effect.symbol
                            }
                        }
                        continue
                    }
                    if (effect.turn === "own" && state.turnPlayer !== pid) continue
                    const srcInfo = {
                        pid,
                        type: getCard(source.cardId).type,
                        colors: instColors(source),
                        instanceId: source.instanceId,
                        cardId: source.cardId,
                    }
                    for (const targetPid of ["p1", "p2"] as const) {
                        for (const nexus of state.players[targetPid].field.nexuses) {
                            if (targetPid !== pid && !continuousEffectReaches(state, targetPid, nexus, srcInfo)) continue
                            const symCount = nexus.symbolsOverrideContinuous?.length ?? getCard(nexus.cardId).symbol.length
                            if (symCount <= 0) continue
                            noteCoverage(effect, "nexusSymbolControl")
                            nexus.symbolsOverrideContinuous = new Array(symCount).fill(effect.color)
                            if (targetPid !== pid) {
                                nexus.symbolsBorrowedAwayContinuous = true
                                const borrowed = state.players[pid].borrowedSymbolsContinuous ?? (state.players[pid].borrowedSymbolsContinuous = [])
                                for (let i = 0; i < symCount; i++) borrowed.push([effect.color])
                            }
                        }
                    }
                    continue
                }
                if (effect.kind === "alsoCostGrant") {
                    // 持ち主のスピリットすべてを「コストNとしても扱う」（継続。道化師クラン）。
                    // instHasCost / instMatchesCostFilter は state を受け取らない設計のため、
                    // 対象の CardInstance.alsoCostsContinuous へ毎回再計算して反映する
                    if (effect.lentOnly && !isVirtualSource(source)) continue
                    if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                    for (const spirit of player.field.spirits) {
                        // familyFilter（SD02-013 転召の祭壇Lv2＝召喚するカードと同じ系統のみ）
                        if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                        // 器AY：combinedOnly（BS13-069星空のコンサートホールLv2）＝合体スピリットのみ対象
                        if (effect.combinedOnly && !instIsCombined(spirit)) continue
                        // plus 指定時は「元のコスト+plus としても扱う」（相対値版。固定値の cost と排他）
                        const value = effect.plus !== undefined
                            ? getCard(spirit.cardId).cost + effect.plus
                            : effect.cost
                        // costs（複数値。BS11-064 闇の聖剣＝コスト3/4）と cost/plus（単一値）を1本にまとめる
                        noteGrantSource(spirit, effect)
                        const values = effect.costs ?? (value !== undefined ? [value] : [])
                        if (values.length === 0) continue
                        // whenDestroyedOnly：破壊されたときの判定にだけ効く（置き場を分ける）
                        const key = effect.whenDestroyedOnly ? "alsoCostsWhenDestroyed" : "alsoCostsContinuous"
                        for (const v of values) {
                            if (!spirit[key]) spirit[key] = []
                            if (!spirit[key].includes(v)) spirit[key].push(v)
                        }
                    }
                    continue
                }
                if (effect.kind === "bpAs" || effect.kind === "bpEqualizeFamily") {
                    // シンボル固定（applyTimedSymbolSets）の後にまとめて適用する（BS32-XX02-3 が0化後のシンボル数を読むため）
                    continue
                }
                if (effect.kind !== "levelAs") continue
                if (effect.lentOnly && !isVirtualSource(source)) continue
                // 合体中のブレイヴが発生源なら、アタックしているのはホスト（合体スピリット）
                if (effect.whileAttacking === true && !isAttacking(state, source.instanceId) && !hostsOf(player, source).some((h) => isAttacking(state, h.instanceId))) continue
                // 【合体時】：発生源が合体しているときだけ（BS10-078 聖鎧獣アメミード。BS30-X08-4 の付与も通す）
                if (!combinedGateOk(state, pid, source, effect)) continue
                if (
                    effect.sourceMinLevel !== undefined &&
                    (source.timedLevel ?? rawLevel(source)) < effect.sourceMinLevel
                ) {
                    continue
                }
                if (
                    effect.sourceLevels !== undefined &&
                    !effect.sourceLevels.includes(source.timedLevel ?? rawLevel(source))
                ) {
                    continue
                }
                // 発生源自身の Lv が効果の Lv に届かなければ発揮しない（2026-10-03 ユーザー確認）。
                // Lv は前周までの Lv 扱い込みで見る（連鎖で上がった Lv の効果も発揮する。issue #1037）。
                // 自分自身を上げる効果は、書く前の判定なので素の Lv で見られ、自己起動はしない。
                // sourceMinLevel／sourceLevels は「素のレベル（上書き無視）」の指定なので上の判定のまま
                if (
                    effect.sourceMinLevel === undefined && effect.sourceLevels === undefined &&
                    !entryActive(state, pid, source, effect, currentLevel(source).level)
                ) {
                    continue
                }
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                if (effect.condition && !levelAsConditionMet(state, pid, source, effect, effect.condition)) continue
                // subjectFilter（BS32-053-1）：対象個体ごとの絞り込み。全 target 分岐をこの入口に通す。
                // 欄が無い既存データは素通りする
                const applyLevelAs = (subject: CardInstance, subjectPid: PlayerId): boolean => {
                    if (continuousNegatedFor(state, subject, source.instanceId, effect.id)) return false // N10
                    if (
                        getCard(subject.cardId).type === "nexus" &&
                        boardResistanceAgainst(state, subjectPid, subject, {
                            op: "other",
                            scope: "area",
                            actorPid: pid,
                            sourceType: getCard(source.cardId).type,
                            sourceInstanceId: source.instanceId,
                            ...(effect.pierce !== undefined ? { pierce: effect.pierce } : {}),
                        }) !== null
                    ) {
                        return false
                    }
                    if (
                        getCard(subject.cardId).type !== "nexus" &&
                        subjectPid !== pid &&
                        !continuousEffectReaches(state, subjectPid, subject, {
                            pid,
                            type: getCard(source.cardId).type,
                            colors: instColors(source),
                            instanceId: source.instanceId,
                            cardId: source.cardId,
                            ...(effect.pierce !== undefined ? { pierce: effect.pierce } : {}),
                        })
                    ) {
                        return false
                    }
                    if (effect.subjectEmptiedByDomain !== undefined) {
                        const set = subject.levelCostSetContinuous
                        if (subject.cores !== 0 || set?.domainName !== effect.subjectEmptiedByDomain || set.value !== 0) return false
                    }
                    if (effect.subjectRawLevels !== undefined && !effect.subjectRawLevels.includes(rawLevel(subject))) return false
                    if (effect.subjectFilter !== undefined && !matchesTarget(state, subjectPid, subject, effect.subjectFilter, source.instanceId)) return false
                    if (effect.subjectCondition !== undefined) {
                        if ("ownSpiritSameColorWithFamily" in effect.subjectCondition) {
                            const colors = instColors(subject)
                            const family = effect.subjectCondition.ownSpiritSameColorWithFamily
                            if (colors.length === 0 || !player.field.spirits.some((s) => matchesFamilyFilter(state, pid, s, family) && colors.some((c) => instHasColor(s, c)))) return false
                        }
                    }
                    // treatAs:"source" が複数重なったら後から働き始めた発生源が勝つ（#1348）。
                    // 先に働いていた発生源の写しは、勝った発生源が書いた対象を上書きしない
                    if (effect.treatAs === "source") {
                        const activation = soulCopyActivation(player, source)
                        if ((levelCopyWritten.get(subject.instanceId) ?? -Infinity) > activation) return false
                        levelCopyWritten.set(subject.instanceId, activation)
                    }
                    noteCoverage(effect, "levelAs")
                    setLevelAs(subject, resolveTreatAs(effect.treatAs, subject, source, pid))
                    return true
                }
                if (effect.target === "self") {
                    // 合体中のブレイヴの「このスピリット」は合体スピリット：ブレイヴ側のLv表（braveLevels）とホストの両方に掛ける。
                    // ただし whileAttacking（『このスピリットのアタック時』）はアタックした合体スピリットだけが対象で、
                    // 異魔神ブレイヴの2体合体でアタックしていない側の合体元には掛けない（#1543。轟魔神 BS39-058）
                    const hosts = player.field.combinedBraves.includes(source) ? hostsOf(player, source) : []
                    const subjects = [source, ...(effect.whileAttacking === true ? hosts.filter((h) => isAttacking(state, h.instanceId)) : hosts)]
                    for (const subject of subjects) applyLevelAs(subject, pid)
                } else if (effect.target === "ownNexusesAll") {
                    // nameContains指定時はカード名にこの文字列を含む自分のネクサスのみ（BS13-072未完成の古代戦艦：羅針盤Lv2）
                    for (const nexus of player.field.nexuses) {
                        if (effect.nameContains !== undefined && !cardNameContains(nexus, effect.nameContains)) continue
                        applyLevelAs(nexus, pid)
                    }
                } else if (effect.target === "opponentNexusesAll") {
                    // 発生源の持ち主の相手の全ネクサス（ウッド・ゴレム）。
                    // effectsOnly 指定時は**効果の発揮判定にだけ効く**置き換えなので、
                    // 表示や「Lv1のネクサスを破壊する」の判定には当たらない（displayLevel が無視する）
                    for (const nexus of state.players[opponentOf(pid)].field.nexuses) {
                        if (applyLevelAs(nexus, opponentOf(pid)) && effect.effectsOnly) nexus.levelAsEffectsOnly = true
                    }
                } else if (effect.target === "ownSpiritsAll") {
                    // 発生源の持ち主のスピリットすべて（修飾なし。BS10-056蒼天大聖モンゴクウ）。
                    // 都度全消去→再構築（このファイル冒頭のコメント参照）なので、解決より後に召喚された
                    // スピリットにもこのターン中ずっと自然に効く（levelAs は個体への印ではなく走査のたびに再適用されるため）
                    // 発生源自身は自分の Lv のまま。負けた発生源の写しで上書きされないよう書いた扱いにする（#1348）
                    if (effect.treatAs === "source") {
                        const activation = soulCopyActivation(player, source)
                        const prev = levelCopyWritten.get(source.instanceId)
                        // 勝った発生源自身は自分の Lv に戻す（先に働いていた発生源の写しを消す）
                        if (prev !== undefined && activation > prev) {
                            delete source.levelAsContinuous
                            levelAsWritten.delete(source.instanceId)
                        }
                        if ((prev ?? -Infinity) < activation) levelCopyWritten.set(source.instanceId, activation)
                    }
                    const kindList = effect.kinds ?? ["spirit"]
                    const subjects = [...(kindList.includes("spirit") ? player.field.spirits : []), ...(kindList.includes("ultimate") ? player.field.ultimates : [])]
                    for (const spirit of subjects) {
                        if (effect.combinedOnly && !instIsCombined(spirit)) continue
                        if (effect.treatAs === "source" && spirit.instanceId === source.instanceId) continue
                        if (effect.nameContains !== undefined && !cardNameContains(spirit, effect.nameContains)) continue
                        // costMinFilter（BS11-047 海王神獣トライ・ポセイドス＝コスト7以上）
                        if (
                            effect.costMinFilter !== undefined &&
                            !instAllCosts(spirit).some((c) => c >= effect.costMinFilter!)
                        ) {
                            continue
                        }
                        applyLevelAs(spirit, pid)
                    }
                } else if (effect.target === "ownSpiritsByKeyword") {
                    // 「持つ」は今の Lv で見る（Q20242「Lv3にならないと【強化】を持たない」・Q22494）。付与されたキーワードも含む（確定規則2026-09-25）
                    const kindList = effect.kinds ?? ["spirit"]
                    const subjects = [...(kindList.includes("spirit") ? player.field.spirits : []), ...(kindList.includes("ultimate") ? player.field.ultimates : [])]
                    for (const spirit of subjects) {
                        if (effect.attackerOnly && !isAttacking(state, spirit.instanceId)) continue
                        if (effect.nameExcludes !== undefined && effect.nameExcludes.some((n) => cardNameIs(spirit, n))) continue
                        if (effect.keywordFilter === undefined || !spiritHasKeyword(state, pid, spirit, effect.keywordFilter)) continue
                        applyLevelAs(spirit, pid)
                    }
                } else if (effect.target === "ownSpiritsByFamily") {
                    // マッスルチャージ：familyFilterの系統（配列＝OR）を持つ持ち主のスピリットすべてを
                    // それぞれの最高Lvとして扱う（BS06。matchesFamilyFilterはtempKeywords等の付与も考慮する）
                    // kinds でアルティメットも対象に含める（BS24-053「自分のアルティメットすべてのLvを」）。
                    // nameContains は kinds:["ultimate"] と併用できる（BS25-005「カード名に「ガイ・アスラ」と入っている自分のアルティメットすべてをLv6として扱う」）
                    const kindList = effect.kinds ?? ["spirit"]
                    const subjects = [...(kindList.includes("spirit") ? player.field.spirits : []), ...(kindList.includes("ultimate") ? player.field.ultimates : [])]
                    for (const spirit of subjects) {
                        if (effect.combinedOnly && !instIsCombined(spirit)) continue
                        if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                        if (effect.nameContains !== undefined && !cardNameContains(spirit, effect.nameContains)) continue
                        if (effect.nameExcludes !== undefined && effect.nameExcludes.some((n) => cardNameIs(spirit, n))) continue
                        applyLevelAs(spirit, pid)
                    }
                } else if (effect.target === "ownSpiritsVanilla") {
                    // カードに効果の記述を持たない（バニラ）持ち主のスピリットすべて（サファイアの城壁）。
                    // summonedThisTurnOnly 指定時は「召喚されたターンの間」だけ（BS04心臓破りの巨大坂Lv2）
                    for (const spirit of player.field.spirits) {
                        if (!instIsVanilla(spirit)) continue
                        if (effect.summonedThisTurnOnly && spirit.summonedTurn !== state.turn) continue
                        applyLevelAs(spirit, pid)
                    }
                } else if (effect.target === "opponentSpiritsAll") {
                    // 発生源の持ち主の相手のスピリットすべて（BS03フォーカード／BS04ジャッジメントライツ）。kinds 指定時はアルティメットも対象（BS49-052）
                    const oppPid = opponentOf(pid)
                    const kindList = effect.kinds ?? ["spirit"]
                    const subjects = [...(kindList.includes("spirit") ? state.players[oppPid].field.spirits : []), ...(kindList.includes("ultimate") ? state.players[oppPid].field.ultimates : [])]
                    for (const spirit of subjects) {
                        applyLevelAs(spirit, oppPid)
                    }
                } else if (effect.target === "opponentBlockersOfOwnKeyword") {
                    // SD02-005 天使ヘルヴィムLv2-3：**このキーワードを持つ自分のスピリット**を
                    // ブロックしている相手をLv1として扱う。バトルは同時に1つしか起きないので対象は最大1体だが、
                    // 効果文の「すべて」に合わせて集合として扱う
                    const battle = state.battle
                    const kw = effect.keywordFilter
                    if (battle && battle.blockerInstanceId && kw) {
                        const attacker = battlers(state.players[pid]).find(
                            (sp) => sp.instanceId === battle.attackerInstanceId,
                        )
                        if (attacker && spiritHasKeyword(state, pid, attacker, kw)) {
                            const blocker = battlers(state.players[opponentOf(pid)]).find(
                                (sp) => sp.instanceId === battle.blockerInstanceId,
                            )
                            if (blocker) {
                                applyLevelAs(blocker, opponentOf(pid))
                            }
                        }
                    }
                }
            }
        }
    }
    // 今周の走査で書かれなかった Lv 扱いの種を消し、色の付与は種を今周に
    // 書かれた分で置き換える。これで今周の結果が次の周の種になる
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid]), ...field.combinedBraves]) {
            if (!levelAsWritten.has(inst.instanceId)) {
                delete inst.levelAsContinuous
                delete inst.levelAsEffectsOnly
            }
            const writtenColors = colorsWritten.get(inst.instanceId)
            if (writtenColors === undefined) delete inst.colorsAsContinuous
            else inst.colorsAsContinuous = writtenColors
            const writtenSymbolColors = symbolColorsWritten.get(inst.instanceId)
            if (writtenSymbolColors === undefined) delete inst.symbolColorsAsContinuous
            else inst.symbolColorsAsContinuous = writtenSymbolColors
            const writtenSymbolPair = symbolPairAsWritten.get(inst.instanceId); if (writtenSymbolPair === undefined) delete inst.symbolPairAsContinuous; else inst.symbolPairAsContinuous = writtenSymbolPair
            const writtenUltimate = ultimateSymbolAsWritten.get(inst.instanceId)
            if (writtenUltimate === undefined) delete inst.ultimateSymbolAsContinuous
            else inst.ultimateSymbolAsContinuous = writtenUltimate
        }
    }
    // 控えておいた symbolFix を、シンボルの追加がすべて載った状態で本走査の順に適用する
    for (const deferred of deferredSymbolFix) applySymbolFix(deferred.pid, deferred.source, deferred.effect)
    // ---- 2パス目：armorEffectiveGrant（BS12-031メカニフォンLv2） ----
    // 「このスピリットが持つ【装甲】（付与された分も含めた実効の色）を自分のスピリットすべてに与える」。
    // ①の静的＋通常付与（armorColorsGranted/heavyArmorColorsGrantedの再構築）が全て終わったあとに
    // 発生源自身の実効【装甲】色を算出して配る（②は①の結果だけを読み、②が書いた結果は読まない＝循環回避）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "armorEffectiveGrant") continue
                if (!entryActive(state, pid, source, effect, currentLevel(source).level)) continue
                if (effect.armorKind === "superArmor") {
                    // 【超装甲】版（BS28-031）：写し元は sourceFilter に合う自分のスピリット（エントリ持ち自身ではない）。
                    // 写すのは【超装甲】だけ（【装甲】とは別の効果。Q843）。時限付与は写さない（装甲版と同じ）
                    const colors: Color[] = []
                    for (const src of player.field.spirits) {
                        if (effect.sourceFilter && !matchesTarget(state, pid, src, effect.sourceFilter, source.instanceId)) continue
                        const srcLevel = currentLevel(src).level
                        for (const e of getCard(src.cardId).effects) {
                            if (e.kind !== "keyword" || e.keyword !== "superArmor") continue
                            if (!entryActive(state, pid, src, e, srcLevel)) continue
                            for (const c of e.colors ?? []) if (!colors.includes(c)) colors.push(c)
                        }
                        for (const c of src.superArmorColorsGranted ?? []) if (!colors.includes(c)) colors.push(c)
                    }
                    if (colors.length === 0) continue
                    const targets = effect.target === "self" ? [source] : player.field.spirits
                    for (const spirit of targets) {
                        noteCoverage(effect, "armorEffectiveGrant")
                        const granted = (spirit.superArmorColorsGranted ??= [])
                        for (const c of colors) if (!granted.includes(c)) granted.push(c)
                    }
                    continue
                }
                const level = currentLevel(source).level
                const ownArmorColors: Color[] = []
                for (const e of getCard(source.cardId).effects) {
                    if (e.kind !== "keyword" || e.keyword !== "armor") continue
                    if (!entryActive(state, pid, source, e, level)) continue
                    for (const c of e.colors ?? []) if (!ownArmorColors.includes(c)) ownArmorColors.push(c)
                }
                for (const c of source.armorColorsGranted ?? []) if (!ownArmorColors.includes(c)) ownArmorColors.push(c)
                if (ownArmorColors.length === 0) continue
                const targets = effect.target === "self" ? [source] : player.field.spirits
                for (const spirit of targets) {
                    noteCoverage(effect, "armorEffectiveGrant")
                    const granted = (spirit.armorColorsGranted ??= [])
                    for (const c of ownArmorColors) if (!granted.includes(c)) granted.push(c)
                }
            }
        }
    }
    // symbolFix の copyFromSource（BS34-039-3）：symbolAddGrant 等がすべて載った後の発生源のシンボル構成を写す。
    // ソウルコアで働く写しが複数重なったら後から働き始めた発生源が勝ち、写す値は他の写しで
    // 上書きされる前の発生源自身の構成を使う（#1348。Lv・BP の写しと同じ順で決める）
    // 写す構成は表示面（instanceSymbolFaces）から作る。色単位だけ読むと神・極・無色のシンボルが写しから落ちる（#2546）
    const sourceSymbolEntries = (inst: CardInstance): (SymbolMark | { anyOf: Color[] })[] =>
        instanceSymbolFaces(inst).map((u) => symbolUnitToEntry(u))
    const symbolCopySourceSymbols = new Map<string, (SymbolMark | { anyOf: Color[] })[]>()
    const symbolCopyWritten = new Map<string, number>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            if (getCard(source.cardId).effects.some((e) => e.kind === "symbolFix" && e.copyFromSource && e.condition && "selfHasSoulCore" in e.condition)) {
                symbolCopySourceSymbols.set(source.instanceId, sourceSymbolEntries(source))
            }
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "symbolFix" || !effect.copyFromSource) continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.phaseTurn) {
                    if (effect.phaseTurn.phase !== undefined && state.phase !== effect.phaseTurn.phase) continue
                    if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                    if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
                }
                if (effect.condition && !symbolFixConditionMet(state, pid, source, effect.condition, effect.keyword)) continue
                const soulGated = effect.condition !== undefined && "selfHasSoulCore" in effect.condition
                const sourceSymbols = (soulGated ? symbolCopySourceSymbols.get(source.instanceId) : undefined) ?? sourceSymbolEntries(source)
                const activation = soulCopyActivation(player, source)
                // 発生源自身は自分のシンボルのまま（負けた発生源に上書きされない。#1348）
                if (soulGated && effect.target !== "self") {
                    const prev = symbolCopyWritten.get(source.instanceId)
                    // 勝った発生源自身は自分のシンボルに戻す（先に働いていた発生源の写しを消し、
                    // 写し前の自分の構成と自然な構成が違うときだけ固定として置き直す）
                    if (prev !== undefined && activation > prev) {
                        delete source.symbolsOverrideContinuous
                        if (JSON.stringify(sourceSymbolEntries(source)) !== JSON.stringify(sourceSymbols)) {
                            source.symbolsOverrideContinuous = [...sourceSymbols]
                        }
                    }
                    if ((prev ?? -Infinity) < activation) symbolCopyWritten.set(source.instanceId, activation)
                }
                const symbolFixTargets = effect.target === "self" ? [source] : [...((effect.kinds ?? ["spirit"]).includes("spirit") ? player.field.spirits : []), ...((effect.kinds ?? ["spirit"]).includes("ultimate") ? player.field.ultimates : [])]
                for (const spirit of symbolFixTargets) {
                    if (effect.target !== "self" && spirit.instanceId === source.instanceId) continue
                    if (effect.filter !== undefined && !matchesTarget(state, pid, spirit, effect.filter, source.instanceId)) continue
                    if (effect.nameContains !== undefined && !cardNameContains(spirit, effect.nameContains)) continue
                    if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter) && !(effect.orKeyword && spiritHasKeywordOrLabel(state, pid, spirit, effect.orKeyword))) continue
                    if (effect.colorFilter !== undefined && !instHasColor(spirit, effect.colorFilter)) continue
                    if (effect.minCores !== undefined && spirit.cores < effect.minCores) continue
                    if (effect.minBp !== undefined && effectiveBp(state, pid, spirit) < effect.minBp) continue
                    if (soulGated && (symbolCopyWritten.get(spirit.instanceId) ?? -Infinity) > activation) continue
                    if (soulGated) symbolCopyWritten.set(spirit.instanceId, activation)
                    noteCoverage(effect, "symbolFix")
                    spirit.symbolsOverrideContinuous = [...sourceSymbols]
                }
            }
        }
    }
    // 色とシンボルの置き換え継続効果（colorAs replace:true。BS34-036）。【超装甲】等の付与が揃った後に耐性判定する
    applyColorOverrides(state)
    // 期間つき symbolSet（1体指定・全体ルールの両方）を記録順に適用する（BS32-069-2）。
    // 継続効果のシンボル増減・固定と合体ブレイヴが載った後で評価するため、継続効果で増えた分も含めて
    // minSymbols を照合でき、後から掛けた symbolSet が先に掛けたものを上書きする
    applyTimedSymbolSets(state)
    // bpAs・bpEqualizeFamily は symbolSet 後のシンボル数で条件を判定する（BS32-XX02-3）
    applyBpAsOverrides(state)
    // liveCounter つき symbolAdd（F30-13。BSC30-X01）：相手のBP等を読むため、BPの組み直し後に毎回最新の数で足す
    applyLiveTimedSymbolAdds(state)
    // クロスシザースのネクサス⇔コア数リンク（coresLinkedTo）を同期する。
    // リンク元スピリットが消えていれば両フィールドをクリアする
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const nexus of state.players[pid].field.nexuses) {
            if (!nexus.coresLinkedTo) continue
            const source = findInstanceAnywhere(state, nexus.coresLinkedTo)
            if (!source) {
                delete nexus.coresLinkedTo
                delete nexus.coresOverride
                continue
            }
            nexus.coresOverride = source.cores
        }
    }
    // kind:"coresAs"。クロスシザースのリンクが無いネクサスの coresOverride は毎回ここで組み直す
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const nexus of state.players[pid].field.nexuses) if (!nexus.coresLinkedTo) delete nexus.coresOverride
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "coresAs" || !entryActive(state, pid, source, effect, level)) continue
                if (effect.phaseTurn && (state.phase !== effect.phaseTurn.phase || (effect.phaseTurn.turn === "own") !== (pid === state.turnPlayer))) continue
                for (const nexus of state.players[pid].field.nexuses) {
                    if (nexus.coresLinkedTo || !cardNameContains(nexus, effect.nameContains)) continue
                    noteCoverage(effect, "coresAs")
                    nexus.coresOverride = effect.count
                }
            }
        }
    }
    // 常時無色・アタック/バトル中の無色（kind:"colorlessGrant"）。Lvを読むので、levelAs の上書きを組んだ後に判定する。
    // 宣言の時点から立つよう、アタック宣言の直後にもこの関数が呼ばれている（GameEngine）
    const blockerId = state.battle?.blockerInstanceId
    const applyColorlessKind = (inst: CardInstance, kind: "full" | "colorOnly" | null): void => {
        if (kind === "full") inst.colorless = true
        else if (kind === "colorOnly") inst.colorlessColorOnly = true
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of battlers(state.players[pid])) {
            const alwaysKind = colorlessGrantKind(state, pid, inst, "always")
            applyColorlessKind(inst, alwaysKind)
            if (alwaysKind === "full") continue
            if (isAttacking(state, inst.instanceId)) applyColorlessKind(inst, colorlessGrantKind(state, pid, inst))
            if (blockerId !== undefined && inst.instanceId === blockerId) applyColorlessKind(inst, colorlessGrantKind(state, pid, inst, "blocker"))
        }
    }
    // お互いの異魔神ブレイヴのシンボルを0にする制約（globalConstraint:"imajinSymbolsZero"。BS41-081-1）。
    // スピリット状態・合体中とも判定し、合体中の異魔神は合体先スピリットが1体でも効果を受けないなら0にしない（Q22809〜Q22811）
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const field = state.players[pid].field
        for (const inst of [...field.spirits, ...field.combinedBraves]) {
            if (!isImajinBrave(inst.cardId)) continue
            const hosts = selfHostsOf(state.players[pid], inst)
            let zeroed = false
            for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
                if (zeroed) break
                for (const source of effectSources(state, sourcePid)) {
                    if (zeroed) break
                    const level = currentLevel(source).level
                    for (const effect of getCard(source.cardId).effects) {
                        if (effect.kind !== "globalConstraint" || effect.constraint.type !== "imajinSymbolsZero") continue
                        if (!entryActive(state, sourcePid, source, effect, level)) continue
                        if (effect.phase !== undefined && state.phase !== effect.phase) continue
                        if (effect.turn === "own" && sourcePid !== state.turnPlayer) continue
                        if (effect.turn === "opponent" && sourcePid === state.turnPlayer) continue
                        const src = {
                            pid: sourcePid,
                            type: getCard(source.cardId).type,
                            colors: instColors(source),
                            instanceId: source.instanceId,
                            cardId: source.cardId,
                        }
                        if (!hosts.every((h) => continuousEffectReaches(state, pid, h, src))) continue
                        noteCoverage(effect, "globalConstraint")
                        zeroed = true
                        break
                    }
                }
            }
            if (zeroed) inst.symbolsZeroContinuous = true
        }
    }
    // G46-1（BS46-005 Lv3・BS46-056 Lv2-3）／F5253-8（BS52-030・フィールドマジック・BS52-X09）／
    // F5558-20（SD58-013-1、filter で絞る）：ネクサス／創界神ネクサスのシンボルを0にする。
    // side:"opponent" は発生源の相手だけ、side:"both" は両陣営。
    // refreshLevelAsOverridesOnce 冒頭で symbolsZeroContinuous を全消去してから再計算するため、発生源が場を離れたら即座に戻る
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "nexusSymbolsZero") continue
                if (!entryActive(state, sourcePid, source, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === state.turnPlayer) continue
                const src = {
                    pid: sourcePid,
                    type: getCard(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                }
                const targetPids: PlayerId[] = effect.constraint.side === "both" ? ["p1", "p2"] : [sourcePid === "p1" ? "p2" : "p1"]
                for (const pid of targetPids) {
                    const field = state.players[pid].field
                    const filter = effect.constraint.filter
                    if (effect.constraint.target.includes("grandwalker")) {
                        const onlyColor = effect.constraint.grandwalkerOnlyColor
                        const hit = field.grandwalkers.filter((gw) =>
                            (onlyColor === undefined || isOnlyColor(instColors(gw), onlyColor)) &&
                            (filter === undefined || (matchesTarget(state, pid, gw, filter, source.instanceId) && continuousEffectReaches(state, pid, gw, src))),
                        )
                        for (const gw of hit) gw.symbolsZeroContinuous = true
                        if (hit.length > 0) noteCoverage(effect, "globalConstraint")
                    }
                    if (effect.constraint.target.includes("nexus")) {
                        const normalNexuses = [...field.nexuses, ...field.spirits.filter((s) => getCard(s.cardId).type === "nexus")]
                        for (const nx of normalNexuses) {
                            if (filter !== undefined && !matchesTarget(state, pid, nx, filter, source.instanceId)) continue
                            if (!continuousEffectReaches(state, pid, nx, src)) continue
                            nx.symbolsZeroContinuous = true
                            noteCoverage(effect, "globalConstraint")
                        }
                    }
                }
            }
        }
    }
    applyTimedNameContainsAs(state)
    applyEffectStopSymbolsZero(state)
    applyTimedSymbolsZero(state)
    // nexusSymbolControl（WSB-11・mutual:true）の相手側への共有シンボル反映。シンボル増減・0化がすべて揃った最終個数で積む
    for (const { toPid, inst, color } of mutualSymbolGrants) {
        const symCount = instanceSymbolCount(inst)
        if (symCount <= 0) continue
        const borrowed = state.players[toPid].borrowedSymbolsContinuous ?? (state.players[toPid].borrowedSymbolsContinuous = [])
        for (let i = 0; i < symCount; i++) borrowed.push([color])
    }
    applyStealOpponentSymbols(state)
    applySpiritStateBraveCostAs(state)
    // 合体コストの組み直し（2回目）。ブレイヴ自身への costDelta（BS30-058-2「このブレイヴをコスト2として扱う」）
    // は継続効果のループで costAsContinuous / costDeltaContinuous へ書かれるため、ループより前
    // （上の組み直し）の時点ではまだ読めない。ループの後に全ホストで組み直す。
    // braveCostAsFor は組み直しの前に braveCombined を立てる形に直したので、ここで全ホストを
    // 組み直しても selfOnly のコスト0を見失わない（SD26-X02）。下のブレイヴへの costDelta
    // も、合体コストへは bravesOf 経由で入るので再帰で拾う
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of allBraveHosts(player)) {
            const braves = bravesOf(player, host)
            if (braves.length === 0) continue
            host.braveComposite = braveCompositeOf(state, pid, braves, host)
        }
    }
}

// 期間つき symbolSet（1体指定・全体ルール）を記録順に適用する（BS32-069-2）。
// 継続効果（symbolAddGrant / symbolFix / braveStatsAs）と合体ブレイヴを反映した後に評価することで、
// 「この効果が無いときのシンボル数」に継続効果の増減も含めつつ、後から掛けた symbolSet が勝つ規則を保つ
// 継続的な「BPを◯として扱う」（bpAs）と「他スピリットと同じBP扱い」（bpEqualizeFamily）。
// applyTimedSymbolSets の後に実行し、シンボル0化後のシンボル数で condition を判定する（BS32-XX02-3）
function applyBpAsOverrides(state: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "bpAs") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.condition?.ownSymbolCountAtLeast !== undefined) {
                    const { color, count } = effect.condition.ownSymbolCountAtLeast
                    if (countSymbols(player, [color]) < count) continue
                }
                if (effect.target === "opponentBattlers") {
                    const oppPid = opponentOf(pid)
                    for (const inst of battlers(state.players[oppPid])) {
                        if (continuousNegatedFor(state, inst, source.instanceId, effect.id)) continue // N10
                        if (!continuousEffectReaches(state, oppPid, inst, { pid, type: getCard(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                        noteCoverage(effect, "bpAs")
                        inst.bpAsContinuous = { amount: effect.amount, ...(effect.targetLevels ? { levels: [...effect.targetLevels] } : {}) }
                    }
                    continue
                }
                if (effect.target === "allUltimates") {
                    // お互いのアルティメットすべて（BS30-X03-2）。相手側は【装甲】等の判定を通す
                    for (const targetPid of [pid, opponentOf(pid)] as PlayerId[]) {
                        for (const ult of state.players[targetPid].field.ultimates) {
                            if (continuousNegatedFor(state, ult, source.instanceId, effect.id)) continue // N10
                            if (!continuousEffectReaches(state, targetPid, ult, { pid, type: getCard(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })) continue
                            noteCoverage(effect, "bpAs")
                            ult.bpAsContinuous = { amount: effect.amount, ...(effect.targetLevels ? { levels: [...effect.targetLevels] } : {}) }
                        }
                    }
                    continue
                }
                if (!effect.familyFilter) continue
                for (const spirit of player.field.spirits) {
                    if (!matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                    noteCoverage(effect, "bpAs")
                    spirit.bpAsContinuous = { amount: effect.amount, ...(effect.targetLevels ? { levels: [...effect.targetLevels] } : {}) }
                }
            }
        }
    }
    // ソウルコアで働く写し（BS34-039）が複数重なったら後から働き始めた発生源が勝ち、
    // 写す値は他の写しで上書きされる前の発生源自身の BP を使う（#1348。Lv・シンボルと同じ順）
    const bpCopySourceBp = new Map<string, number>()
    const bpCopyWritten = new Map<string, number>()
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            if (getCard(source.cardId).effects.some((e) => e.kind === "bpEqualizeFamily" && e.condition !== undefined)) {
                bpCopySourceBp.set(source.instanceId, effectiveBp(state, pid, source))
            }
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "bpEqualizeFamily") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                const soulGated = effect.condition !== undefined
                const sourceBp = (soulGated ? bpCopySourceBp.get(source.instanceId) : undefined) ?? effectiveBp(state, pid, source)
                const activation = soulCopyActivation(player, source)
                // 発生源自身は自分の BP のまま（負けた発生源に上書きされない。#1348）
                if (soulGated) {
                    const prev = bpCopyWritten.get(source.instanceId)
                    // 勝った発生源自身は自分の BP に戻す（先に働いていた発生源の写しを消す）
                    if (prev !== undefined && activation > prev) {
                        delete source.bpFixedContinuous
                        delete source.bpEqualizeContinuous
                    }
                    if ((prev ?? -Infinity) < activation) bpCopyWritten.set(source.instanceId, activation)
                }
                for (const spirit of player.field.spirits) {
                    if (spirit.instanceId === source.instanceId) continue
                    if (effect.familyFilter && !matchesFamilyFilter(state, pid, spirit, effect.familyFilter)) continue
                    if (effect.nameContains) {
                        if (!cardNameContains(spirit, effect.nameContains)) continue
                        if (!effect.includeSameName && getCard(spirit.cardId).name === getCard(source.cardId).name) continue
                    }
                    if (soulGated && (bpCopyWritten.get(spirit.instanceId) ?? -Infinity) > activation) continue
                    if (soulGated) bpCopyWritten.set(spirit.instanceId, activation)
                    noteCoverage(effect, "bpEqualizeFamily")
                    if (effect.fixed) spirit.bpFixedContinuous = sourceBp
                    else spirit.bpEqualizeContinuous = sourceBp
                }
            }
        }
    }
}
