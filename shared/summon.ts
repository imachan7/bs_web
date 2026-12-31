// 召喚まわりの共有ルール判定層。
//
// shared/rules.ts と shared/cost.ts の**両方**に依存する判定をここに置く。
// （cost.ts は rules.ts を import しているので、rules.ts 側から effectiveCost を呼ぶと循環参照になる。
//  依存が一方向になるよう、両者を使う判定は下流のこのファイルへ分ける）
//
// 制約は rules.ts と同じ: node 組み込みモジュールを import しないこと（クライアントへバンドルするため）。
import type { BraveHostKind, CardData, CardInstance, FamilyFilter, PlayerId } from "../server/src/type"
import type { Board } from "./board"
import { card } from "./cardDb"
import { effectiveCost } from "./cost"
import { braveSlotsUsed, uncountedBraves, extraCombineCountAllowed } from "./rules/braveExtraCombine"
import { isCombineBanned } from "./rules/combineBan"
import { activeConstraints, cantCombineWithBrave, cantSpiritStateBrave, cardNameContains, timedContentsOn, zoneSpiritEffectsDisabled, handCardBanned, isAttacking, isFlashLockedFor, matchesBraveCondition, matchingImajinSlots, imajinFreeSlots, hostAvailableImajinSlots, isImajinBrave, summonMinCores, battlers, hostKindOf, hostsOf, allBraveHosts, isSagaBrave, matchesAnyBraveCondition, nonGrandwalkerCombinedBraves } from "./rules"
import { flashUseDenial } from "./rules/flashUse"

// 召喚（type:"summon"）で場に出せるカードか。
// **ブレイヴは単体で場に出すとスピリットとして扱われる**ので、こちらも true になる（BRAVE.md §1.1）。
// サーバーの validateSummon が同じ規則で受け付けるため、クライアントの
// 「手札から出せるか」の判定は必ずこれを通すこと（片方だけ spirit 判定になっていると
// 「クリックできるのにサーバーが弾く」／「出せるはずのカードが押せない」のズレが出る）
// 戻り値を型述語にしてあるのは、呼び出し側（クライアントの sendPlay）で
// **カード種別の網羅漏れをコンパイル時に検出する**ため（種別が増えたら never チェックが落ちる）
export function isSummonableCardType(type: CardData["type"]): type is "spirit" | "brave" | "ultimate" {
    return type === "spirit" || type === "brave" || type === "ultimate"
}

// 合体先（ダイレクトブレイヴ）に選べる自分のスピリットの instanceId 一覧。
// 条件はサーバーの validateSummon と同じ:
//   ・自分のフィールドのスピリットで、まだブレイヴが合体していない
//   ・そのブレイヴの合体条件を満たす
// 空配列なら合体先が無い（＝スピリット状態でしか召喚できない）
export function braveCombineCandidates(board: Board, pid: PlayerId, braveCardId: string, opts?: { hostKinds?: BraveHostKind[] | undefined; hostUncombinedOnly?: true | undefined; braveInstanceId?: string | undefined; fromHand?: boolean | undefined }): string[] {
    if (card(braveCardId).type !== "brave") return []
    const field = board.players[pid].field
    const braveInst =
        opts?.braveInstanceId !== undefined
            ? (field.spirits.find((sp) => sp.instanceId === opts.braveInstanceId) ?? field.combinedBraves.find((b) => b.instanceId === opts.braveInstanceId))
            : undefined
    const imajinFree =
        isImajinBrave(braveCardId) && opts?.braveInstanceId !== undefined
            ? imajinFreeSlots(board.players[pid], opts.braveInstanceId)
            : undefined
    if (imajinFree !== undefined && imajinFree.length === 0) return []
    const hostPool = isSagaBrave(braveCardId) ? allBraveHosts(board.players[pid]) : battlers(board.players[pid])
    return hostPool
        // スピリット状態のブレイヴにはブレイヴを合体できない（2026-10-03 ユーザー指摘。例外はイリテバン自身の効果＝combineOwnBrave hostSelf）
        .filter((host) => card(host.cardId).type !== "brave")
        .filter((host) => opts?.braveInstanceId === undefined || !(host.braveRefs ?? []).some((r) => r.instanceId === opts.braveInstanceId))
        .filter((host) => canCombineBraveCount(board, pid, host, braveCardId))
        // 「このスピリットは合体できない」（BS11-X02 滅神星龍ダークヴルム・ノヴァ）
        .filter((host) => !cantCombineWithBrave(board, pid, host, braveCardId))
        // 場全体の合体禁止（combineBan：BS42-004 異魔神／SD41-RVX01 相手スピリットすべて）
        .filter((host) => !isCombineBanned(board, pid, host, braveCardId, braveInst, opts?.braveInstanceId === undefined && opts?.fromHand !== false))
        .filter((host) =>
            isImajinBrave(braveCardId)
                ? matchingImajinSlots(board, pid, host, braveCardId, hostAvailableImajinSlots(host, imajinFree ?? ["left", "right"])).length > 0
                : matchesAnyBraveCondition(board, pid, host, braveCardId),
        )
        // combineOwnBrave の合体先の絞り（種別・未合体限定。枠の空きは canCombineBraveCount が別に見る）
        .filter((host) => opts?.hostKinds === undefined || opts.hostKinds.includes(hostKindOf(board, pid, host)))
        .filter((host) => opts?.hostUncombinedOnly !== true || (host.braveRefs ?? []).length === 0)
        .map((host) => host.instanceId)
}

// combineOwnBrave で合体させられる自分のブレイヴの一覧：スピリット状態のブレイヴ
// （ほかのブレイヴが合体している「塊」は除く）＋、alsoCombinedBraves のときは合体中のブレイヴも（付け替え）。
// 系統の絞り（braveFamily）はカード記載の系統で見る（付与系統は見ない）。
// ハンドラ（braveActions.ts）・pay の CHECKER・braveCombineOntoSelfCandidates が
// 同じ候補を見るための共有関数（候補の作り方をここ以外に書かないこと）
export function combineOwnBraveCandidates(
    board: Board,
    pid: PlayerId,
    action: { braveFamily?: FamilyFilter | undefined; alsoCombinedBraves?: true | undefined; imajinEmptySlotOnly?: true | undefined },
): CardInstance[] {
    const player = board.players[pid]
    const familyOk = (sp: CardInstance): boolean =>
        action.braveFamily === undefined || [action.braveFamily].flat().some((f) => card(sp.cardId).family.includes(f))
    const spiritState = player.field.spirits.filter(
        (sp) => card(sp.cardId).type === "brave" && (sp.braveRefs ?? []).length === 0 && familyOk(sp),
    )
    if (action.alsoCombinedBraves === true) return [...spiritState, ...nonGrandwalkerCombinedBraves(player).filter((sp) => familyOk(sp))]
    if (action.imajinEmptySlotOnly === true) {
        return [
            ...spiritState,
            ...player.field.combinedBraves.filter((sp) => isImajinBrave(sp.cardId) && familyOk(sp) && imajinFreeSlots(player, sp.instanceId).length > 0),
        ]
    }
    return spiritState
}

// メインステップの交換（BRAVE.md §6.4.1）で、合体中のブレイヴを to へ移せるか。
// move＝to の空いている枠へ移す（2体と合体できるスピリットの2枠目も含む。条件は普通の合体と同じ見方）。
// swap＝to の枠が1つで埋まっているので、そのブレイヴと入れ替える。条件は合体先のスピリットだけで見る（今ついているブレイヴのコストを含めない。Q71）。両側とも満たすときだけ（Q66）。
// 枠が2つとも埋まっているスピリットは、どちらと入れ替えるかが決まらないので null。
// 異魔神ブレイヴ（左右の枠）も同じ形で扱う（#1716）。2体と合体中の異魔神は、
// fromHostInstanceId で外す側を指定すれば片方だけ交換できる（残りと合体継続。#1736。
// Q11854 は【オンステージ】召喚時の交換ができないという回答で、メインステップの任意交換の読みではない）。
// 1体合体中なら、移り先では元の左右の枠を優先し、その枠の合体条件を
// 満たさなければ反対の枠へ入る（両方満たすときは元の枠のまま。左右を変えたければ交換の後に
// 左右入れ替え（Q576）で選び直せるので、到達できる盤面は減らない）
export interface BraveExchangePlan {
    mode: "move" | "swap"
    // 移すブレイヴが to で入る枠。通常ブレイヴは "single"
    slot: "left" | "right" | "single"
}

export function braveExchangePlan(board: Board, pid: PlayerId, braveInstanceId: string, toInstanceId: string, fromHostInstanceId?: string): BraveExchangePlan | null {
    const field = board.players[pid].field
    const refsOf = (sp: CardInstance) => sp.braveRefs ?? []
    const allHosts = allBraveHosts(board.players[pid])
    const hostsOfBrave = (id: string) => allHosts.filter((sp) => refsOf(sp).some((r) => r.instanceId === id))
    const fromHosts = hostsOfBrave(braveInstanceId)
    const from = fromHostInstanceId === undefined
        ? (fromHosts.length === 1 ? fromHosts[0] : undefined)
        : fromHosts.find((sp) => sp.instanceId === fromHostInstanceId)
    const to = allHosts.find((sp) => sp.instanceId === toInstanceId)
    const brave = field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!from || fromHosts.length === 0 || fromHosts.length > 2 || !to || !brave) return null
    if (fromHosts.some((sp) => sp.instanceId === to.instanceId)) return null
    const has = (sp: CardInstance, type: string) => activeConstraints(board, pid, sp).some((c) => c.type === type)
    if (has(from, "cantSeparate") || cantCombineWithBrave(board, pid, to, brave.cardId) || card(to.cardId).type === "brave") return null
    if (isCombineBanned(board, pid, to, brave.cardId, brave, false)) return null
    const slotFor = (mode: "move" | "swap"): BraveExchangePlan["slot"] | null => {
        if (!isImajinBrave(brave.cardId)) return "single"
        const origin = refsOf(from).find((r) => r.instanceId === braveInstanceId)?.slot
        if (origin !== "left" && origin !== "right") return null
        const other: "left" | "right" = origin === "left" ? "right" : "left"
        // 左右合体で片方だけ交換するときは、反対の枠は残りのホストが使っているので元の枠だけ
        const slots = fromHosts.length > 1 ? [origin] : [origin, other]
        // 条件の見方は mode に合わせる（move は普通の合体、swap は今のブレイヴのコストを除く。Q71）
        const matched = matchingImajinSlots(board, pid, to, brave.cardId, slots, mode === "swap")
        return matched[0] ?? null
    }
    if (canCombineBraveCount(board, pid, to, brave.cardId)) {
        if (!matchesAnyBraveCondition(board, pid, to, brave.cardId)) return null
        const slot = slotFor("move")
        return slot === null ? null : { mode: "move", slot }
    }
    const refs = refsOf(to)
    // 入れ替えでは両ホストともブレイヴを失って受け取るので、分離禁止・合体禁止は両側で見る
    if (refs.length !== 1 || has(to, "cantSeparate")) return null
    const other = field.combinedBraves.find((b) => b.instanceId === refs[0]!.instanceId)
    if (other && cantCombineWithBrave(board, pid, from, other.cardId)) return null
    if (!other || hostsOfBrave(other.instanceId).length !== 1) return null // 入れ替え相手が左右合体中なら、戻る側が決まらないので対象外
    if (!matchesAnyBraveCondition(board, pid, to, brave.cardId, true)) return null
    if (!matchesAnyBraveCondition(board, pid, from, other.cardId, true)) return null
    const slot = slotFor("swap")
    return slot === null ? null : { mode: "swap", slot }
}

export function braveExchangeMode(board: Board, pid: PlayerId, braveInstanceId: string, toInstanceId: string, fromHostInstanceId?: string): "move" | "swap" | null {
    return braveExchangePlan(board, pid, braveInstanceId, toInstanceId, fromHostInstanceId)?.mode ?? null
}

export function braveExchangeTargets(board: Board, pid: PlayerId, braveInstanceId: string, fromHostInstanceId?: string): string[] {
    return allBraveHosts(board.players[pid]).filter((to) => braveExchangeMode(board, pid, braveInstanceId, to.instanceId, fromHostInstanceId) !== null).map((to) => to.instanceId)
}

// メインステップの任意分離（§6.4）の可否判定（コア支払い以外）。サーバー validateDetachBrave と画面の分離ボタン表示で共有する
export function detachBraveDenial(board: Board, pid: PlayerId, braveInstanceId: string, hostInstanceId?: string): string | null {
    const player = board.players[pid]
    const brave = player.field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
    if (!brave) return "合体しているブレイヴが見つかりません"
    // 異魔神ブレイヴの左右合体（実体1つ・参照2本）は、片方だけ外して残りと合体継続も、
    // 両方から外してスピリット状態にすることもできる（§6.4・§11.6。2026-12-21 ユーザー確認。
    // Q11854 は【オンステージ】召喚時の交換ができないという回答で、任意分離の読みではない）
    const hosts = hostsOf(player, brave)
    if (hosts.length === 0 || hosts.length > 2) return "このブレイヴは分離できません"
    const targets = hostInstanceId === undefined ? hosts : hosts.filter((sp) => sp.instanceId === hostInstanceId)
    if (targets.length === 0) return "このブレイヴは分離できません"
    if (targets.some((host) => activeConstraints(board, pid, host).some((c) => c.type === "cantSeparate"))) {
        return "この合体スピリットは分離できません"
    }
    // 片方だけ外すときはスピリット状態にならないので、「スピリット状態にできない」は効かない
    if (targets.length === hosts.length && cantSpiritStateBrave(board, pid)) return "相手の効果により、ブレイヴをスピリット状態にできません"
    return null
}

export function canDetachBrave(board: Board, pid: PlayerId, braveInstanceId: string, hostInstanceId?: string): boolean {
    return detachBraveDenial(board, pid, braveInstanceId, hostInstanceId) === null
}

// 【抜刀】の「このスピリットと合体可能な」（公式 Q800・Q802）：合体条件だけを見る（合体禁止中でも true＝Q798）。
// 合体数に空きがあれば合体中のブレイヴのコストを含めて数え、埋まっていれば含めない
export function braveCombinableWithHost(board: Board, pid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    if (card(braveCardId).type !== "brave") return false
    return matchesBraveCondition(board, pid, host, braveCardId, !canCombineBraveCount(board, pid, host, braveCardId))
}

// このスピリットに合体できるブレイヴの上限数（既定1）。器P。BS13-X01光龍騎神サジット・アポロドラゴン
// 「ブレイヴ2つまでと合体できる」＝ constraint combineLimit で上限を上げる。
// RuleValidator（ダイレクトブレイヴの召喚検証）とbraveCombineCandidatesの両方がここを読む
// 上限未満か。extraSlotSymbolless 指定の制約は2体目以降にシンボル0のブレイヴしか受け付けない
type CombineLimitConstraint = Extract<import("../server/src/type").ConstraintDef, { type: "combineLimit" }>

function combineLimitAllows(
    board: Board,
    pid: PlayerId,
    host: CardInstance,
    braveCardId: string,
    c: CombineLimitConstraint | undefined,
    bonus: number,
): boolean {
    const imajinLR = c !== undefined && c.imajinLeftAndRight === true
    const imajinAndNormal = c !== undefined && c.imajinAndNormal === true
    // 異魔神と合体しているスピリットは他のブレイヴと合体できず、他ブレイヴと合体中も異魔神とは合体できない（Q577）。
    // ただし imajinLeftAndRight（BS38-RVX01・SJ18-09）を持つホストは、異魔神ブレイヴ同士のみ左右1つずつ計2つまで合体できる（2026-12-20 ユーザー確認）
    const heldIds = (host.braveRefs ?? []).map((r) => r.instanceId)
    const incomingImajin = isImajinBrave(braveCardId)
    const holdingImajin =
        heldIds.length > 0 &&
        board.players[pid].field.combinedBraves.some((b) => heldIds.includes(b.instanceId) && isImajinBrave(b.cardId))
    if (imajinAndNormal) {
        if (incomingImajin && holdingImajin) return false
    } else if (heldIds.length > 0 && (incomingImajin || holdingImajin)) {
        if (!imajinLR || !incomingImajin || !holdingImajin) return false
        if (hostAvailableImajinSlots(host).length === 0) return false
    }
    const n = braveSlotsUsed(board, pid, host, braveCardId)
    const normalLimit = c && c.imajinLeftAndRight !== true && c.imajinAndNormal !== true ? c : undefined
    if (normalLimit && normalLimit.extraSlotSymbolless && n >= 1 && card(braveCardId).symbol.length > 0) return false
    let limit = (c ? c.limit : 1) + bonus
    // imajinLeftAndRight の追加枠は異魔神ブレイヴ専用（通常ブレイヴ同士の2つ目には使えない）
    if (imajinLR && n >= 1 && !incomingImajin) limit -= 1
    // imajinAndNormal は種類ごとに1つ。異魔神の枠が空いていても、異魔神でないブレイヴ同士の2つ目には使えない
    if (imajinAndNormal && !incomingImajin && !holdingImajin) limit -= 1
    // braveColors 付きの上限（P14-X01）：2つ目以降の枠は、合体中のブレイヴも新しいブレイヴも指定色のときだけ（Q17918「いいえ、できません。」）
    if (normalLimit && normalLimit.braveColors !== undefined && n >= 1) {
        const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
        const held = board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId)).map((b) => b.cardId)
        if (![...held, braveCardId].every((id) => card(id).colors.some((col) => normalLimit.braveColors!.includes(col)))) limit -= normalLimit.limit - 1
    }
    // braveNames 付きの上限（SJ14-16「[A]と[B]1つずつと合体できる」）：2つ目以降の枠は、合体中も新しいブレイヴも指定名のどれかで、同じ名前が重ならないときだけ
    if (normalLimit && normalLimit.braveNames !== undefined && n >= 1) {
        const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
        const held = board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId)).map((b) => b.cardId)
        const matched = [...held, braveCardId].map((id) => normalLimit.braveNames!.find((nm) => card(id).name.includes(nm)))
        if (matched.some((m) => m === undefined) || new Set(matched).size !== matched.length) limit -= normalLimit.limit - 1
    }
    // braveFamilies 付きの上限（BS27-X06）：2つ目以降の枠は、合体中も新しいブレイヴも指定系統を持つときだけ
    if (normalLimit && normalLimit.braveFamilies !== undefined && n >= 1) {
        const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
        const held = board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId)).map((b) => b.cardId)
        if (![...held, braveCardId].every((id) => card(id).family.some((f) => normalLimit.braveFamilies!.includes(f)))) limit -= normalLimit.limit - 1
    }
    // braveNameContains 付きの上限（F1012-21・CB10-068〜070「モジュール」）：2つ目以降の枠は、合体中も新しいブレイヴも指定語を含むときだけ（同名重複可）
    if (normalLimit && normalLimit.braveNameContains !== undefined && n >= 1) {
        const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
        const held = board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId))
        const heldOk = held.every((b) => cardNameContains(b, normalLimit.braveNameContains!))
        const incomingOk = card(braveCardId).name.includes(normalLimit.braveNameContains)
        if (!heldOk || !incomingOk) limit -= normalLimit.limit - 1
    }
    // perColor の上限（BS30-X06-2）：1色につき1つまで。色は上の braveColors 分岐と同じく
    // 印刷の色（card().colors）で見て、多色のブレイヴは持っている色すべてを埋める（Q19415）
    if (normalLimit && normalLimit.perColor === true && n >= 1) {
        const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
        const heldColors = new Set(
            board.players[pid].field.combinedBraves.filter((b) => ids.includes(b.instanceId)).flatMap((b) => card(b.cardId).colors),
        )
        if (card(braveCardId).colors.some((col) => heldColors.has(col))) limit = Math.min(limit, n)
    }
    // 追加枠は方式ごとに見る。上の「異魔神とは併用できない」などで断ったものを、追加枠で通さない（Q21637）
    return n < limit || extraCombineCountAllowed(board, pid, host, braveCardId)
}

export function canCombineBraveCount(board: Board, pid: PlayerId, host: CardInstance, braveCardId: string): boolean {
    const limits = activeConstraints(board, pid, host).filter((c): c is CombineLimitConstraint => c.type === "combineLimit")
    const bonus = timedContentsOn(board, host).reduce((n, t) => (t.type === "combineLimitBonus" ? n + t.amount : n), 0)
    // FP18-20（SJ18-09・Q18778）：合体上限の方式が複数あるときは、いずれか1つを満たせば合体できる（合計はしない）
    return limits.length === 0
        ? combineLimitAllows(board, pid, host, braveCardId, undefined, bonus)
        : limits.some((c) => combineLimitAllows(board, pid, host, braveCardId, c, bonus))
}

export function combineLimitFor(board: Board, pid: PlayerId, host: CardInstance): number {
    const limits = activeConstraints(board, pid, host).filter((c): c is CombineLimitConstraint => c.type === "combineLimit")
    const bonus = timedContentsOn(board, host).reduce((n, t) => (t.type === "combineLimitBonus" ? n + t.amount : n), 0)
    const maxLimit = limits.length > 0 ? Math.max(...limits.map((c) => c.limit)) : 1
    return maxLimit + bonus
}

function heldBravesFitLimit(heldBraves: CardInstance[], usedSlots: number, c: CombineLimitConstraint | undefined, bonus: number): boolean {
    if (usedSlots > (c ? c.limit : 1) + bonus) return false
    if (heldBraves.length <= 1) return true
    const imajinCount = heldBraves.filter((b) => isImajinBrave(b.cardId)).length
    const normalCount = heldBraves.length - imajinCount
    if (c?.imajinLeftAndRight === true) return normalCount === 0 && imajinCount <= 2
    if (c?.imajinAndNormal === true) return imajinCount <= 1 && normalCount <= 1
    // 通常の上限では異魔神ブレイヴは他ブレイヴと併用できない（Q577・Q18776）
    if (imajinCount > 0) return false
    if (c !== undefined && c.braveNameContains !== undefined) {
        if (!heldBraves.every((b) => cardNameContains(b, c.braveNameContains!))) return false
    }
    return true
}

// 現在の合体状態がいずれの有効な合体上限にも収まっていないか（FP18-20・Q18782）
export function isHostBravesOverLimit(board: Board, pid: PlayerId, host: CardInstance): boolean {
    const usedSlots = braveSlotsUsed(board, pid, host)
    if (usedSlots <= 1) return false
    const uncounted = uncountedBraves(board, pid, host).map((b) => b.instanceId)
    const heldIds = (host.braveRefs ?? []).map((r) => r.instanceId).filter((id) => !uncounted.includes(id))
    const heldBraves = board.players[pid].field.combinedBraves.filter((b) => heldIds.includes(b.instanceId))
    const limits = activeConstraints(board, pid, host).filter((c): c is CombineLimitConstraint => c.type === "combineLimit")
    const bonus = timedContentsOn(board, host).reduce((n, t) => (t.type === "combineLimitBonus" ? n + t.amount : n), 0)
    if (limits.length === 0) return !heldBravesFitLimit(heldBraves, usedSlots, undefined, bonus)
    return !limits.some((c) => heldBravesFitLimit(heldBraves, usedSlots, c, bonus))
}

// ---- 入れ替え召喚（kind:"battleSwapSummon"。BS07ブラックカラカロッサム） ----

// 手札のこのスピリットカードを、フラッシュ中のバトルで
// 「バトルしている自分の[substituteName]1体を手札に戻す」ことを**追加コスト**として、
// 疲労状態で召喚しバトルを引き継ぐ。効果文に「コストを支払わずに」が無いので**召喚コストは通常どおり必要**。
export interface BattleSwapSummonOption {
    effectId: string
    substituteName: string // 手札に戻す対象のカード名（[カード名]表記なので完全一致）
    substituteInstanceIds: string[] // 入れ替え元に指定できる自分のスピリット（バトル参加中・名前一致）
    cost: number // 軽減後の召喚コスト
    placeCores: number // 召喚時に置く維持コア（最小レベルぶん）
    totalCores: number // cost + placeCores。UI はこの数を支払い元選択の必要数として使う
}

// 判定の本体。**サーバー（RuleValidator.validateSummon）とクライアントUIの唯一の判定元**。
// substituteInstanceId を渡すとその個体で検証し、省略すると「入れ替え元になれる個体を全部集める」。
// 戻り値は失敗理由（string）か成功時のオプション。
// なお支払い元（paySources）の妥当性はここでは見ない——リザーブ／フィールドのコア配分は
// サーバー専用の検証（validatePaySources）が持つため。ここが返す totalCores がその必要数になる
export function battleSwapSummonCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    substituteInstanceId?: string,
): BattleSwapSummonOption | string {
    const cardId = board.players[pid].hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const banned = handCardBanned(board, pid, cardId)
    if (banned) return banned
    const cardData = card(cardId)
    if (cardData.type !== "spirit") return "スピリットカードではありません"
    const swap = zoneSpiritEffectsDisabled(board, cardId) ? undefined : cardData.effects.find((e) => e.kind === "battleSwapSummon")
    if (!swap || swap.kind !== "battleSwapSummon") return "このカードは入れ替え召喚できません"
    const battle = board.battle
    if (!board.isFlashTiming || !battle) return "フラッシュタイミングではありません"
    if (pid !== board.priorityPlayer) return "現在フラッシュの優先権がありません"
    if (isFlashLockedFor(board, pid)) return "効果により、フラッシュで手札のカードを使用できません"
    const flashDenial = flashUseDenial(board, pid)
    if (flashDenial) return flashDenial

    const spirits = board.players[pid].field.spirits
    // バトルに参加している自分のスピリット（アタッカー or ブロッカー）で、かつ名前が完全一致するもの。
    // [カード名]表記は完全一致（reviveOnDestroy.requireOwnFieldHasName と同じ扱い）。
    // 部分一致にすると "カラカロッサム" が[ブラックカラカロッサム]自身にも一致してしまう
    const inBattle = (instanceId: string): boolean =>
        isAttacking(board, instanceId) || battle.blockerInstanceId === instanceId
    const eligible = spirits.filter(
        (s) => inBattle(s.instanceId) && card(s.cardId).name === swap.substituteName,
    )
    if (substituteInstanceId !== undefined) {
        const substitute = spirits.find((s) => s.instanceId === substituteInstanceId)
        if (!substitute) return "入れ替え元のスピリットが見つかりません"
        if (!inBattle(substituteInstanceId)) return "入れ替え元のスピリットはバトルに参加していません"
        if (card(substitute.cardId).name !== swap.substituteName) {
            return `入れ替え元は[${swap.substituteName}]である必要があります`
        }
    } else if (eligible.length === 0) {
        return "入れ替え元にできるスピリットがバトルに参加していません"
    }

    // コストは**入れ替え元がまだ場にいる時点**で数える（軽減シンボルは召喚宣言時の盤面で決まる）。
    // GameEngine.doBattleSwapSummon も手札に戻す前に effectiveCost を呼んでおり、順序が一致している
    const cost = effectiveCost(board, pid, cardData)
    const placeCores = summonMinCores(board, pid, cardData)
    return {
        effectId: swap.id,
        substituteName: swap.substituteName,
        substituteInstanceIds:
            substituteInstanceId !== undefined ? [substituteInstanceId] : eligible.map((s) => s.instanceId),
        cost,
        placeCores,
        totalCores: cost + placeCores,
    }
}

// UI向け：手札の handIndex 枚目がいま入れ替え召喚できるなら、その選択肢を返す（できなければ null）。
// クライアントは substituteInstanceIds から入れ替え元を選ばせ、
// `{ type: "summon", handIndex, substituteInstanceId, paySources }` を送る。
// **コアが足りるかはここでは判定しない**（totalCores を返すので、支払い元選択UIの必要数に使うこと）。
// 送信後にコア不足ならサーバーがエラー文字列を返す
export function canBattleSwapSummon(
    board: Board,
    pid: PlayerId,
    handIndex: number,
): BattleSwapSummonOption | null {
    const result = battleSwapSummonCheck(board, pid, handIndex)
    return typeof result === "string" ? null : result
}
