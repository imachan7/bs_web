// 【分散：N】（BS29。編の公式Q&A Q906〜Q917）
// 『このスピリットのバトル時』、自分が相手のスピリット/アルティメット1体を対象とした
// マジックカードを使用したとき、その対象をN体にする。
//
// 掛かるのは「マジックカードの使用」の解決だけ（通常使用と効果による使用。
// バースト発動・バースト効果での発揮・再発揮は使用ではない＝Q907・Q909）。
// 印（isUse）は cast／effectUse から resolveMagic の引数で運ばれ、エントリの解決直前に
// applyBunsan が action を書き換える。元のカードデータの action は書き換えず、コピーを返す
import type { CardInstance, EffectAction, EffectCounter, EffectDef, GameState, PlayerId } from "../../type"
import { currentLevel, findBattler, getCard, opponentOf } from "../GameState"
import { attackingIds, bravesOf, combinedBraveEntryOk, effectActiveAtLevel, hostKindOf, instEffectsSuppressed, instIsCombined, timedKeywords } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import { combinedGateOk } from "../../../../shared/rules/effectStop"
import { countEffectCounter } from "../EffectModules"

export interface BunsanBest {
    count: number
    entry: EffectDef | null
}

// いまのバトルで pid 側の参加者が持つ【分散】の最大値と、その値を出したエントリ。バトルが無ければ 0。
// 複数持ちは足し合わせず最大値（031-2 の処理順の読み）。参加者は呼ぶたびに state.battle から読み直す
export function bunsanValue(state: GameState, pid: PlayerId): BunsanBest {
    const battle = state.battle
    if (!battle) return { count: 0, entry: null }
    let best: BunsanBest = { count: 0, entry: null }
    for (const instanceId of [...attackingIds(state), battle.blockerInstanceId, battle.coBlockerInstanceId]) {
        if (instanceId === null || instanceId === undefined) continue
        const inst = findBattler(state.players[pid], instanceId)
        if (!inst) continue
        const cand = bunsanCountOf(state, pid, inst)
        if (cand.count > best.count) best = cand
    }
    return best
}

// 1体が持つ【分散：N】の最大値とエントリ（本体の今のLvのエントリ＋合体中ブレイヴの【合体時】エントリ＋期間つき付与。
// 合流の仕方は spiritHasKeyword と同じ。期間つき付与はカードのエントリが無いので entry: null）
function bunsanCountOf(state: GameState, pid: PlayerId, inst: CardInstance): BunsanBest {
    if (instEffectsSuppressed(inst)) return { count: 0, entry: null }
    let best: BunsanBest = { count: 0, entry: null }
    const level = currentLevel(inst).level
    for (const e of getCard(inst.cardId).effects) {
        if (e.kind !== "keyword" || e.keyword !== "bunsan") continue
        if (e.outsideFieldOnly === true) continue
        if (!combinedGateOk(state, pid, inst, e)) continue
        if (!combinedBraveEntryOk(inst, e)) continue
        if (!effectActiveAtLevel(e.levels, level)) continue
        const n = e.count ?? 1
        if (n > best.count) best = { count: n, entry: e }
    }
    for (const brave of bravesOf(state.players[pid], inst)) {
        for (const e of getCard(brave.cardId).effects) {
            if (e.kind !== "keyword" || e.keyword !== "bunsan") continue
            if (e.outsideFieldOnly === true) continue
            if (e.hostKinds !== undefined && !e.hostKinds.includes(hostKindOf(state, pid, inst))) continue
            if (!combinedBraveEntryOk(brave, e)) continue
            const n = e.count ?? 1
            if (n > best.count) best = { count: n, entry: e }
        }
    }
    for (const k of timedKeywords(state, inst)) {
        const n = k.count ?? 1
        if (k.keyword === "bunsan" && n > best.count) best = { count: n, entry: null }
    }
    return best
}

// ===== ここから書き換え =====

// 節の中で見つけた「相手のスピリット/アルティメットを選ぶ選択」1つ
interface Selection {
    node: Record<string, unknown>
    axis: "count" | "targets" | null // null＝体数の軸が無く書き換えられない選択（moveUnder 等）
    value: number // 現在の体数（数えられない形は NaN）
    rewritable: boolean
}

const SELECTION_TYPES = new Set(["destroy", "exhaust", "heavyExhaust", "return", "timedEffect", "removeCores", "designate", "moveUnder", "bpMinus"])

// filter.kinds がスピリット/アルティメット以外を含むか（省いたときはスピリットだけ＝PATTERNS）
function kindsOutsideSpiritUltimate(node: Record<string, unknown>): boolean {
    const filter = node.filter as { kinds?: string[] } | undefined
    if (!filter?.kinds) return false
    return filter.kinds.some((k) => k !== "spirit" && k !== "ultimate")
}

// 新規の対象選択でないもの（直前の指定の消費・固定対象）を除外して、選択ノードを分類する。
// 戻り値：{ selection } ＝相手のスピリット/アルティメットを選ぶ選択として数える／
//         "ignored" ＝数えない（自分側・固定対象・ネクサスだけ等）／
//         "blocking" ＝数えるが書き換えられない選択（種別が混ざる・すべて対象 等）
function classify(state: GameState, pid: PlayerId, node: Record<string, unknown>): { selection: Selection } | "ignored" | "blocking" {
    const type = node.type as string
    if (!SELECTION_TYPES.has(type)) return "ignored"
    const filter = node.filter as { lastTarget?: boolean } | undefined
    if (filter?.lastTarget === true) return "ignored" // 直前の designate の消費は新しい選択ではない
    if (node.all === true) return "blocking" // 「すべて」は1体ではない
    const side = node.side as string | undefined
    if (side === "own" || side === "both" || node.anySide === true) return "ignored" // 自分も選べるものは対象外（Q910）
    if (kindsOutsideSpiritUltimate(node)) return "blocking"
    const formula = node.countCounter !== undefined || node.targetsCounter !== undefined
    switch (type) {
        case "destroy": {
            if (node.target === "self" || node.nexus === "only") return "ignored"
            if (node.countPerOpponentTrashMagicColors !== undefined) return "blocking"
            const value = typeof node.count === "number" ? node.count : Number.NaN
            return { selection: { node, axis: "count", value, rewritable: !formula && typeof node.count === "number" } }
        }
        case "exhaust": {
            if (node.target === "self" || node.nexus === "only") return "ignored"
            if (node.nexus === "also" || node.countFromBofu !== undefined) return "blocking"
            const value = typeof node.count === "number" ? node.count : Number.NaN
            return { selection: { node, axis: "count", value, rewritable: !formula && typeof node.count === "number" } }
        }
        case "heavyExhaust": {
            const value = typeof node.count === "number" ? node.count : 1
            return { selection: { node, axis: "count", value, rewritable: !formula } }
        }
        case "return": {
            if (node.target !== undefined || node.nexus === "only") return "ignored"
            if (node.nexus === "also" || node.countPerOpponentNexus !== undefined || node.budget !== undefined || node.costBudget !== undefined) return "blocking"
            const value = typeof node.count === "number" ? node.count : 1
            return { selection: { node, axis: "count", value, rewritable: !formula } }
        }
        case "timedEffect": {
            if (node.target !== undefined) return "ignored" // self／lastTargets 等の固定対象は新しい選択ではない
            // countCounter 指定時は解決時の対象数を数え、1体のときだけ【分散】で書き換える（BS32-081-1。Q25439）
            const value =
                node.countCounter !== undefined
                    ? countEffectCounter(state, pid, opponentOf(pid), null, node.countCounter as EffectCounter, "magic")
                    : typeof node.count === "number"
                      ? node.count
                      : node.count === undefined
                        ? 1
                        : Number.NaN
            return { selection: { node, axis: "count", value, rewritable: node.targetsCounter === undefined } }
        }
        case "removeCores": {
            if (node.target === "self" || node.target === "event") return "ignored"
            if (node.target === "all") return "blocking"
            const from = node.from as string[] | undefined
            if (from !== undefined && !from.includes("spirit") && !from.includes("field")) return "ignored" // リザーブ等だけ／ネクサスだけ
            if (from !== undefined && from.includes("nexus")) return "blocking" // スピリットとネクサスが混ざる
            // 体数の軸は targets（count は1体あたりの個数＝量の軸。Q911・Q912）。
            // spread は上限が無いのが「1体」相当で、書き換えで targets に上限を立てる
            const value = typeof node.targets === "number" ? node.targets : 1
            return { selection: { node, axis: "targets", value, rewritable: node.targetsCounter === undefined } }
        }
        case "designate": {
            if (side === "own") return "ignored"
            const value = typeof node.count === "number" ? node.count : 1
            return { selection: { node, axis: "count", value, rewritable: true } }
        }
        case "moveUnder": {
            // 移し先の相手のスピリット/アルティメット1体を選ぶ（軸が無いので書き換えられない）
            return { selection: { node, axis: null, value: 1, rewritable: false } }
        }
        case "bpMinus": {
            // countCounter 指定時は解決時の対象数を数え、1体のときだけ【分散】で書き換える（Q914・Q25423）
            const value =
                node.countCounter !== undefined
                    ? countEffectCounter(state, pid, opponentOf(pid), null, node.countCounter as EffectCounter, "magic")
                    : typeof node.count === "number"
                      ? node.count
                      : 1
            return { selection: { node, axis: "count", value, rewritable: true } }
        }
    }
    return "ignored"
}

// 節の部分木を走査して選択を集める。if の内側の選択があった節は丸ごと対象外（Q914・Q915）
function collectSelections(state: GameState, pid: PlayerId, root: EffectAction): { selections: Selection[]; blocking: number; hasIfSelection: boolean } {
    const selections: Selection[] = []
    let blocking = 0
    let hasIfSelection = false
    const visit = (node: unknown, inIf: boolean): void => {
        if (Array.isArray(node)) {
            for (const child of node) visit(child, inIf)
            return
        }
        if (node === null || typeof node !== "object") return
        const rec = node as Record<string, unknown>
        const type = rec.type as string | undefined
        if (type === "if") {
            visit(rec.then, true)
            visit(rec.else, true)
            return
        }
        if (type === "pay") {
            // コスト側の選択は節に数えない（節の判定は then だけを見る）
            visit(rec.then, inIf)
            return
        }
        if (type !== undefined && SELECTION_TYPES.has(type)) {
            const result = classify(state, pid, rec)
            if (result === "blocking") {
                if (inIf) hasIfSelection = true
                else blocking++
                return
            }
            if (result !== "ignored") {
                if (inIf) hasIfSelection = true
                else selections.push(result.selection)
                return
            }
            // "ignored" のノードは対象ノード（葉）なので内側へは降りない
            return
        }
        for (const value of Object.values(rec)) visit(value, inIf)
    }
    visit(root, false)
    return { selections, blocking, hasIfSelection }
}

// 部分木が直前の指定（lastTarget）を消費するか
function referencesLastTarget(root: unknown): boolean {
    if (Array.isArray(root)) return root.some(referencesLastTarget)
    if (root === null || typeof root !== "object") return false
    const rec = root as Record<string, unknown>
    if (rec.target === "lastTarget" || rec.target === "lastTargets") return true
    const filter = rec.filter as { lastTarget?: boolean } | undefined
    if (filter?.lastTarget === true) return true
    return Object.values(rec).some(referencesLastTarget)
}

function containsDesignate(root: unknown): boolean {
    if (Array.isArray(root)) return root.some(containsDesignate)
    if (root === null || typeof root !== "object") return false
    const rec = root as Record<string, unknown>
    if (rec.type === "designate") return true
    return Object.values(rec).some(containsDesignate)
}

// マジックのエントリの action に【分散】を掛ける。書き換えたコピーを返す（書き換えが無ければ元の action をそのまま返す）。
// 節の分け方：トップの sequence の子がそれぞれ1節（「その後」でタイミングが分かれる節はそれぞれに効く＝Q916）。
// pay は then が1節。designate の節は、それを lastTarget で消費する後続の節と同一の節として数える
export function applyBunsan(state: GameState, pid: PlayerId, action: EffectAction, paidWithSoulCore?: boolean): EffectAction {
    const { count: n, entry } = bunsanValue(state, pid)
    if (n <= 1) return action
    const copy = structuredClone(action) as EffectAction
    // 支払い時点で確定している paidWithSoulCore だけの分岐は、実際に解決される側の枝を通常の節として走査する（Q914・Q25423）
    const entryRoot: EffectAction | undefined =
        copy.type === "if" &&
        copy.cond !== undefined &&
        Object.keys(copy.cond as object).every((k) => k === "paidWithSoulCore" || k === "__eid")
            ? paidWithSoulCore === true
                ? copy.then
                : copy.else
            : copy
    if (!entryRoot) return action
    const roots: EffectAction[] = entryRoot.type === "sequence" ? [...entryRoot.actions] : entryRoot.type === "pay" ? [entryRoot.then] : [entryRoot]
    // designate を含む節と、それを消費する後続の節を1つの節にまとめる
    const sections: EffectAction[][] = []
    for (let i = 0; i < roots.length; i++) {
        const root = roots[i]!
        if (containsDesignate(root)) {
            const group = [root]
            while (i + 1 < roots.length && referencesLastTarget(roots[i + 1])) {
                i++
                group.push(roots[i]!)
            }
            sections.push(group)
        } else {
            sections.push([root])
        }
    }
    let changed = false
    for (const section of sections) {
        let selections: Selection[] = []
        let blocking = 0
        let hasIfSelection = false
        for (const root of section) {
            const found = collectSelections(state, pid, root)
            selections = [...selections, ...found.selections]
            blocking += found.blocking
            hasIfSelection = hasIfSelection || found.hasIfSelection
        }
        // 条件で対象が追加される節（Q914・Q915）と、同時に2つ以上の選択がある節（Q917）は書き換えない
        if (hasIfSelection || blocking > 0 || selections.length !== 1) continue
        const only = selections[0]!
        if (!only.rewritable || only.axis === null || only.value !== 1) continue
        only.node[only.axis] = n
        if (only.node.countCounter !== undefined) delete only.node.countCounter
        changed = true
    }
    if (changed && entry) noteCoverage(entry, "keyword")
    return changed ? copy : action
}
