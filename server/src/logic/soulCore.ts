// ソウルコア（26系）のプリミティブ。設計は docs/design/SOULCORE.md
//
// 案B-inside（2026-10-06 ユーザー確定）: ソウルコアもコア。数値（reserve / trashCores / inst.cores）には
// **最初からソウルコアを含めて数える**。ポインタ (PlayerState.soulCore) は「どのコアが[ソウルコア]か」を
// 示す。レベル判定・維持コア・「コアの数」の比較・烈神速の閾値は数値をそのまま使えばよい。
// ポインタと数値の両方を動かすのは moveSoulCore（通常コア側の操作はポインタを触らない）。ライフから外す takeLifeCores は数を呼び出し側が動かす分担なのでポインタだけを移す。
//
// 通常コアだけを扱いたい場面（通常コアの取り出し上限・「リザーブからコアを置く」の候補数等）では
// normalReserveOf / normalTrashOf / normalCoresOn を使うこと（ソウルコアぶんを差し引いた数）。
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, DeckSpec, GameState, PaySource, PlayerId, PlayerState, SoulCoreLocation } from "../type"
import { buildDeck, instMinLevelCores, getCard, findBattler, nextInstanceSeq } from "./GameState"
import { requestChoice } from "./targeting"
import { coreRemovalCapacity } from "./coreGate"
import type { EffectAction } from "../types/effectAction"

// ソウルコアが loc にいるか。soulCore === null（この対戦でソウルコアなし）なら常に false
export function soulCoreIsAt(player: PlayerState, loc: SoulCoreLocation): boolean {
    const soul = player.soulCore
    if (soul === null) return false
    if (soul.zone !== loc.zone) return false
    if (loc.zone === "instance" && soul.zone === "instance") return soul.instanceId === loc.instanceId
    return true
}

// instanceId の個体（スピリット/ネクサス）の上にソウルコアが載っているか
export function soulCoreOnInstance(player: PlayerState, instanceId: string): boolean {
    const soul = player.soulCore
    return soul !== null && soul.zone === "instance" && soul.instanceId === instanceId
}

// リザーブにソウルコアがあるか（支払い・「リザーブの[ソウルコア]」効果の判定用）
export function soulCoreInReserve(player: PlayerState): boolean {
    return player.soulCore !== null && player.soulCore.zone === "reserve"
}

// moveSoulCore アクション（部品 D）が成立するか。from 省略＝どこにあってもよい（配列はOR）。
// from:"self"＝発生源自身の上／"field"＝場の個体の上。既に行き先にあるときは成立しない
// （to:"instance" の行き先個体はハンドラが選ぶので、ここでは「その個体に既に載っている」を見ない）
export function moveSoulCoreAllowed(
    soul: SoulCoreLocation | null,
    from: "reserve" | "trash" | "self" | "field" | "life" | ("reserve" | "trash" | "self" | "field" | "life")[] | undefined,
    to: "reserve" | "trash" | "instance" | "removed" | "life",
    selfId: string | undefined,
): boolean {
    if (soul === null) return false
    // 除外したソウルコアはゲーム中は再度使用できない（Q981）。どの行き先へも移せない
    if (soul.zone === "removed") return false
    if (to !== "instance" && soul.zone === to) return false
    if (from !== undefined) {
        const list = Array.isArray(from) ? from : [from]
        const matches = list.some(
            (f) =>
                (f === "reserve" && soul.zone === "reserve") ||
                (f === "trash" && soul.zone === "trash") ||
                (f === "field" && soul.zone === "instance") ||
                (f === "self" && soul.zone === "instance" && soul.instanceId === selfId) ||
                (f === "life" && soul.zone === "life"),
        )
        if (!matches) return false
    }
    return true
}

// トラッシュにソウルコアがあるか（「トラッシュの[ソウルコア]」効果・支払いの判定用）
export function soulCoreInTrash(player: PlayerState): boolean {
    return player.soulCore !== null && player.soulCore.zone === "trash"
}

// [ソウルコア]がこの個体に置かれた時点を刻む（#1348）。ソウルコアで働く継続効果が複数
// 重なったときの「後から働き始めた効果が優先」の判定材料。置かれる経路はすべてここを通す
export function stampSoulCorePlaced(inst: CardInstance): void {
    inst.soulCorePlacedSeq = nextInstanceSeq()
}

// 個体（スピリット/ネクサス/合体中ブレイヴ）を instanceId で探す。場から splice 済みでも呼び出し側が
// オブジェクトを持っている場合は moveSoulCore の fromInst 引数に直接渡すこと
function soulInstance(player: PlayerState, instanceId: string): CardInstance | undefined {
    return (
        findBattler(player, instanceId) ??
        nexusInstances(player).find((n) => n.instanceId === instanceId) ??
        player.field.combinedBraves.find((b) => b.instanceId === instanceId)
    )
}

// ソウルコアを to へ移す。**ポインタと数値の両方を書き換える関数**（案B-inside。ライフから外す takeLifeCores はポインタだけ）。
// 移動元・移動先の数値（reserve / trashCores / inst.cores）を1個ぶんずつ動かす。
// fromInst は移動元が個体で既に field から splice 済みのときに呼び出し側が渡す（数値調整に必要）。
// 移動先の妥当性（行き先の実在・「行けない場所はライフとボイド」）の検証は呼び出し側で済ませること。
// 戻り値: 別の場所から新たにトラッシュへ置かれたとき true（相手の[ソウルコア]がトラッシュに置かれた誘発用）
export function moveSoulCore(player: PlayerState, to: SoulCoreLocation, fromInst?: CardInstance): boolean {
    const from = player.soulCore
    const newlyTrashed = to.zone === "trash" && from !== null && from.zone !== "trash"
    if (from !== null) {
        if (from.zone === "reserve") {
            player.reserve -= 1
        } else if (from.zone === "trash") {
            player.trashCores -= 1
        } else if (from.zone === "removed") {
            // 除外先にはコア数値が無い（moveSoulCoreAllowed がここへ来る前に止める）
        } else if (from.zone === "life") {
            player.life -= 1
        } else {
            const inst = fromInst ?? soulInstance(player, from.instanceId)
            if (inst) {
                inst.cores -= 1
                delete inst.soulCoreOn
                delete inst.soulCorePlacedSeq
            }
        }
    }
    if (to.zone === "reserve") {
        player.reserve += 1
    } else if (to.zone === "trash") {
        player.trashCores += 1
    } else if (to.zone === "removed") {
        // ゲームからの除外（ソウルドライブ）。どのゾーンのコア数にも足さない
    } else if (to.zone === "life") {
        player.life += 1
    } else {
        const inst = soulInstance(player, to.instanceId)
        if (inst) {
            inst.cores += 1
            inst.soulCoreOn = true
            stampSoulCorePlaced(inst)
        }
    }
    player.soulCore = to
    return newlyTrashed
}

// ソウルコアのポインタと写しだけを移す
// 合体でブレイヴのコア数そのものがホストへ移ったとき（attachBrave）に使う。
// 数値は動かさない。from に載っていなければ何もしない
export function transferSoulCorePointer(player: PlayerState, from: CardInstance, to: CardInstance): void {
    if (!soulCoreOnInstance(player, from.instanceId)) return
    delete from.soulCoreOn
    to.soulCoreOn = true
    // 置かれた時点は合体で移っても変わらない（同じソウルコアが載り続けている。#1348）
    if (from.soulCorePlacedSeq !== undefined) to.soulCorePlacedSeq = from.soulCorePlacedSeq
    delete from.soulCorePlacedSeq
    player.soulCore = { zone: "instance", instanceId: to.instanceId }
}

// ---- 通常コアだけを数えるヘルパー（案B-inside: 数値にはソウルコアが含まれているため、
// 通常コアの取り出し上限を数える場面ではソウルコアぶんを差し引く）----

// リザーブの通常コア数（「リザーブからコアを置く」等の候補数・通常コアだけの支払い能力の検証で使う）
export function normalReserveOf(player: PlayerState): number {
    return player.reserve - (soulCoreInReserve(player) ? 1 : 0)
}

// リザーブから置くコア（remaining 個）が通常コアだけでは足りず、[ソウルコア]も置くことになるか。
// 指定が無くても置いたと記録しないと、リザーブ0個のまま所在だけ「リザーブ」に残り、次に[ソウルコア]を動かしたとき -1 になる
export function reserveSoulCoreMustBePlaced(player: PlayerState, remaining: number): boolean {
    return soulCoreInReserve(player) && remaining > normalReserveOf(player)
}

// トラッシュの通常コア数（「トラッシュのコアを〜へ置く」効果の取り出し上限で使う）
export function normalTrashOf(player: PlayerState): number {
    return player.trashCores - (soulCoreInTrash(player) ? 1 : 0)
}

// 手札の破棄や相手のリザーブで召喚コストを払い切ると、場の[ソウルコア]をコストに使う先が無い（初めからコスト0なら置くコアに読み替える）
export function fieldSoulCostLeftDenial(paySources: PaySource[] | undefined, cost: number, left: number): string | null {
    return cost >= 1 && left < 1 && paySources?.some((s) => s.includeSoulCore === true) === true ? "払うコストが残っていないため[ソウルコア]をコストに使えません" : null
}

// 個体の通常コア数（覚醒等「通常コアを移す」操作の取り出し上限で使う）
export function normalCoresOn(player: PlayerState, inst: CardInstance): number {
    return inst.cores - (soulCoreOnInstance(player, inst.instanceId) ? 1 : 0)
}

// 召喚/配置した個体の維持コアとして[ソウルコア]を置く（2026-10-06 ユーザー確定）。
// 案B-insideでは createInstance の cores に[ソウルコア]ぶんが既に含まれているため、
// ここではリザーブの取り崩し（reserve-1）とポインタの書き換えだけを行う。
// moveSoulCore と違い cores への加算をしない（呼び出し側が維持コア数に最初から含めて個体を作る）。
// 個体はまだフィールドに載っていないことがあるため inst オブジェクトを直接受け取る
export function placeSoulCoreOnSummoned(player: PlayerState, inst: CardInstance): boolean {
    if (!soulCoreInReserve(player)) return false
    player.reserve -= 1
    player.soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    stampSoulCorePlaced(inst)
    return true
}

// リザーブ（from を渡せばその個体の上）のコアをN個、持ち主のトラッシュに置く。通常コアから先に払い、足りなければ[ソウルコア]も所在ごと動かす。
// 払えるかは呼び出し側が先に確かめておく。`reserve -= n` と直接書くと、所在だけが元の場所に残る（#2399・#2496）
export function payCoresToTrash(player: PlayerState, count: number, from?: CardInstance): void {
    const soul = from ? soulCoreOnInstance(player, from.instanceId) && count > normalCoresOn(player, from) : soulCoreInReserve(player) && count > normalReserveOf(player)
    if (soul) moveSoulCore(player, { zone: "trash" }, from)
    const normal = count - (soul ? 1 : 0)
    if (from) from.cores -= normal
    else player.reserve -= normal
    player.trashCores += normal
}

// 維持コア（Lv1）を下回っているか（消滅判定）。数値にソウルコアが含まれるため inst.cores と直接比較する。
// ソウルコア1個だけが載っている個体はLv1の維持コアを満たすため消滅しない（2026-10-05 ユーザー確定）
export function wouldDepleteOf(player: PlayerState, inst: CardInstance): boolean {
    return inst.cores < instMinLevelCores(inst)
}

// 上の state + ownerPid 版（呼び出し側が pid しか持っていない場面で使う）
export function wouldDeplete(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    return wouldDepleteOf(state.players[ownerPid], inst)
}

// 個体が場を離れるときのソウルコア退避（破壊・消滅・手札/デッキへ戻る・バーストへ）。
// 既定の行き先は通常コアと同じリザーブ（coresToTrash 指定時はトラッシュ）。inst を渡すのは既に field から splice 済みでも
// 数値（inst.cores）を正しく動かせるようにするため。**cores を移す行より前に呼ぶこと**。
// リザーブへ移った通知（onSoulToReserve）は呼び出し側が受け取り忘れないよう必須にする（CB09-037-1）
export function soulCoreLeavesField(player: PlayerState, inst: CardInstance, dest: "reserve" | "trash", onSoulToReserve: () => void): void {
    if (!soulCoreOnInstance(player, inst.instanceId)) return
    moveSoulCore(player, { zone: dest }, inst)
    if (dest === "reserve") onSoulToReserve()
}

export type SoulCoreRemovalTarget =
    | { kind: "instance"; inst: CardInstance }
    | { kind: "reserve" | "trash"; choiceId: string }

// 段4（§1.3・2026-10-05 確定「文言の有無にかかわらず一律に聞く」、SOULCORE.md §5・2026-12-16 方針「自分の効果でも同じ」）:
// 効果で、[ソウルコア]のある個体・リザーブ・トラッシュからリザーブ/トラッシュへコアを移すとき、
// 持ち主に「ソウルコアを含めるか」を聞く。答えは効果アクションの再送（chosenOption）で戻る。
// ボイド行きは選択なし（ソウルコアは行けないため）。非対話のデフォルトは含めない（通常コア優先）
// 戻り値: true=含める / false=含めない / "asked"=聞いて中断した（呼び出し側はただちに抜けること）
export function soulCoreInclusionDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    target: SoulCoreRemovalTarget,
    dest: "reserve" | "trash",
    action: Extract<EffectAction, { soulChoiceTarget?: string }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
): boolean | "asked" {
    const targetKey = target.kind === "instance" ? target.inst.instanceId : target.choiceId
    // 再入: この取り元についての答えが chosenOption で戻ってきている
    if (action.soulChoiceTarget === targetKey && chosenOption !== undefined) {
        return chosenOption.includes("[ソウルコア]を含める")
    }
    // 聞く条件: ソウルコアがその場所にあり、行き先がリザーブ/トラッシュ（自分の効果でも相手の効果でも持ち主に聞く）
    const player = state.players[targetPid]
    const hasSoul =
        target.kind === "instance"
            ? soulCoreOnInstance(player, target.inst.instanceId)
            : target.kind === "reserve"
              ? soulCoreInReserve(player)
              : soulCoreInTrash(player)
    if (!hasSoul) return false
    // 答えが1つしか無いとき（通常コアが取れず[ソウルコア]だけ取れる／[ソウルコア]自体が取れない）は聞かない（BS41-031）
    if (target.kind === "instance") {
        const cap = coreRemovalCapacity(state, {
            ownerPid: targetPid,
            target: target.inst,
            amount: target.inst.cores,
            cause: "effect",
            actorPid,
            sourceType: state.currentEffectSource?.type,
            ...(dest === "reserve" ? { toReserve: true as const } : {}),
        })
        if (!cap.soul) return false
        if (cap.normal === 0) return true
    }
    if (!state.interactiveTargets) return false // 非対話のデフォルトは含めない
    const label = target.kind === "instance" ? getCard(target.inst.cardId).name : target.kind === "reserve" ? "リザーブ" : "トラッシュ"
    requestChoice(
        state,
        actorPid,
        `${sourceName}：${label}からコアを移す際、[ソウルコア]を含めますか？`,
        [],
        false,
        { ...action, soulChoiceTarget: targetKey },
        self,
        "option",
        ["[ソウルコア]は残す", "[ソウルコア]を含める"],
        targetPid, // 選ぶのは対象の持ち主。効果の解決は発動者側のまま（actorPid）
    )
    return "asked"
}

// 2026-12-13 ユーザー決定：どちらかのデッキに効果文に「ソウルコア」を含むカードが1枚でもあれば、
// その対戦は両方のプレイヤーをソウルコアありで始める（片方だけありにはしない）。
// ただし「[ソウルコア]以外」とだけ書くカードは数えない（ソウルコアを使わず、無効の対戦でもそのまま正しく動くため）
export function decksUseSoulCore(decks: Record<PlayerId, DeckSpec>): boolean {
    return (Object.values(decks) as DeckSpec[]).some((spec) =>
        buildDeck(spec).some((cardId) =>
            getCard(cardId).effect.replaceAll("[ソウルコア]以外", "").includes("ソウルコア"),
        ),
    )
}
