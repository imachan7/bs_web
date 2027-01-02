// 合体条件が後から厳しくなったときの強制分離（BS21-X06「合体条件をコスト7以上にする」。2026-11-06 ユーザー確認）
import { isWaiting } from "../../../shared/rules/waiting"
import { zoneCardId } from "../../../shared/rules/cardFace"
import type { CardInstance, GameState, PlayerId } from "../type"
import { activeConstraints, boardResistanceAgainst, braveExtraMinCostFor, bravesOf, instEffectsSuppressed, isVanillaCard, matchesBraveCondition, battlers } from "../../../shared/rules"
import { matchesNexusBraveCondition } from "../../../shared/rules/sagaBrave"
import { braveCompositeOf } from "./state/braveComposite"
import { refreshLevelAsOverrides } from "./state/continuous"
import { isHostBravesOverLimit } from "../../../shared/summon"
import { separateBraveFromHost } from "./brave"
import { isExistingCombineBanned } from "../../../shared/rules/combineBan"
import { cantSpiritStateBrave } from "../../../shared/rules/constraints"
import { leaveField } from "./leaveField"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { notifyTrashGained } from "./rebirth"
import { getCard, log, suspend } from "./GameState"

// 一番外側の効果の出口（EffectModules・magic/resolve）と handleAction の後始末（安全網）で呼ぶ（#885）。
// 合体条件（系統・コスト・シンボル・キーワードなど）を、**そのブレイヴ自身の寄与を除いたホスト**で確かめ直し、
// 満たさなくなったブレイヴは持ち主が残すかトラッシュかを選ぶ（detachBraveByOwnerChoice＝相手の効果による分離と同じ手順）。
// 自分の寄与を除くのは、そのブレイヴのコストやシンボルで条件を満たしている誤りを避けるため。ほかのブレイヴの寄与は残す。
// 規則は「効果の解決を終えた後、そこから誘発する効果を解決する前に分離」（公式回答 2026-12-08・#885）。
// 効果の解決中は分離しない（2026-11-25 の手ごと分離（#707）を改め、11-06 の形に戻した）。
// 1枚外れて別のブレイヴの条件が崩れる連鎖は、継続効果を組み直して変化が無くなるまで確かめ直す（選択待ちが立ったら、答えた後の後始末で続きを見る）。
// 合体条件を無視して合体しているホスト（ignoreBraveCondition）は matchesBraveCondition が通すので分離しない。
// BS21-X06 の追加下限は、ホストが X06 の効果を受けないときだけ見ない。分離したものは X06 が消えても戻らない。
// 他の選択待ちが出ている間は見送り、選択待ちが解けてから判定する（途中で盤面を動かさないため）
export function separateBravesLostCondition(state: GameState): void {
    for (let guard = 0; guard < 20; guard++) {
        const before = state.players.p1.field.combinedBraves.length + state.players.p2.field.combinedBraves.length
        separateOnce(state)
        if (state.pendingChoice || state.winner) return
        if (state.players.p1.field.combinedBraves.length + state.players.p2.field.combinedBraves.length === before) return
        refreshLevelAsOverrides(state)
    }
}

// 転醒でネクサス／創界神ネクサスになったホスト1枚だけを見て、合体できなくなったブレイヴを分離する（Q1291）。
// 創界神ネクサスには、神話ブレイヴで合体条件を満たすものだけが残る。ほかの創界神ネクサスの合体は見ない
// （「合体条件を無視して合体」などで付いているブレイヴまで外してしまうため。2027-01-01、全体で見る形にして part を4本落とした）
export function separateBravesOfFlippedNexus(state: GameState, pid: PlayerId, host: CardInstance): void {
    const player = state.players[pid]
    const isGrandwalker = player.field.grandwalkers.includes(host)
    if (!isGrandwalker && !player.field.nexuses.includes(host) && !player.field.creationStones.includes(host)) return
    for (const brave of [...bravesOf(player, host)]) {
        const keeps = isGrandwalker && !isExistingCombineBanned(state, pid, host, brave) && matchesNexusBraveCondition(state, pid, host, brave.cardId, true)
        if (keeps) continue
        separateBraveFromHost(state, pid, host, brave)
        if (state.pendingChoice) return
    }
}

function separateOnce(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of battlers(player)) {
            if ((host.braveRefs ?? []).length === 0) continue
            // 待機状態（破壊・消滅・バウンス待機）の合体スピリットは、条件を満たさなくなっても合体したまま（ルールマニュアル（エターナル）Ver.17.0 の改訂「待機状態の統一」）
            if (isWaiting(host)) continue
            const extra = braveExtraMinCostFor(state, pid, host)
            const resisted = extra !== null && boardResistanceAgainst(state, pid, host, { op: "other", scope: "area", actorPid: extra.sourceOwner, sourceType: "spirit" }) !== null
            const braves = bravesOf(player, host)
            const lost = braves.filter(
                (brave) => isExistingCombineBanned(state, pid, host, brave) || !matchesWithout(state, pid, host, braves, brave, resisted),
            )
            for (const brave of lost) {
                separateBraveFromHost(state, pid, host, brave)
                if (state.pendingChoice) return
            }
        }
    }
}

// host から brave 1枚ぶんの寄与（braveRefs・braveComposite）だけを一時的に外して合体条件を判定し、必ず元に戻す。
// 判定側（keyword・シンボル・コスト）が host の実体を見るので、複製ではなく同じ実体を書き換える
function matchesWithout(state: GameState, pid: PlayerId, host: CardInstance, braves: CardInstance[], brave: CardInstance, ignoreExtraMinCost: boolean): boolean {
    const refs = host.braveRefs
    const composite = host.braveComposite
    const hadCombined = host.hasCombinedBraveEffects
    const rest = braves.filter((b) => b !== brave)
    try {
        host.braveRefs = (refs ?? []).filter((r) => r.instanceId !== brave.instanceId)
        host.braveComposite = braveCompositeOf(state, pid, rest, host)
        if (rest.some((b) => !isVanillaCard(getCard(b.cardId)))) {
            host.hasCombinedBraveEffects = true
        } else {
            delete host.hasCombinedBraveEffects
        }
        return matchesBraveCondition(state, pid, host, brave.cardId, false, ignoreExtraMinCost)
    } finally {
        if (refs === undefined) delete host.braveRefs
        else host.braveRefs = refs
        if (composite === undefined) delete host.braveComposite
        else host.braveComposite = composite
        if (hadCombined === undefined) delete host.hasCombinedBraveEffects
        else host.hasCombinedBraveEffects = hadCombined
    }
}

// 合体数の上限を上げていた効果（BS23-X01・SJ18-09 など）が消えて、上限を超えたホストの分離（Q4588・Q18782）。
// 対話モードでブレイヴが2つ以上あるときは、どのブレイヴを分離するか持ち主に選ばせる（FP18-20）
export function separateBravesOverLimit(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const host of battlers(player)) {
            if (isWaiting(host)) continue
            if (activeConstraints(state, pid, host).some((c) => c.type === "cantSeparate")) continue
            while (isHostBravesOverLimit(state, pid, host)) {
                const refs = host.braveRefs ?? []
                const braves = refs
                    .map((r) => ({ ref: r, brave: player.field.combinedBraves.find((b) => b.instanceId === r.instanceId) }))
                    .filter((x): x is { ref: (typeof refs)[number]; brave: CardInstance } => x.brave !== undefined)
                if (braves.length === 0) break
                if (braves.length >= 2 && state.interactiveTargets) {
                    const labels = braves.map((x, idx) => {
                        const base = getCard(x.brave.cardId).name
                        const side = x.ref.slot === "left" ? "（左）" : x.ref.slot === "right" ? "（右）" : ""
                        const dup = braves.filter((y) => getCard(y.brave.cardId).name === base).length > 1
                        return `${base}${side}${dup && !side ? `（${idx + 1}）` : ""}`
                    })
                    suspend(state, {
                        pid,
                        kind: "option",
                        prompt: `${getCard(host.cardId).name}の合体上限を超えています。分離するブレイヴを選んでください`,
                        candidates: [],
                        options: labels,
                        optional: false,
                        action: { type: "noop" },
                        selfInstanceId: host.instanceId,
                        braveOverLimitDetach: {
                            hostInstanceId: host.instanceId,
                            braveInstanceIds: braves.map((x) => x.brave.instanceId),
                        },
                    })
                    return
                }
                const target = braves.at(-1)!.brave
                const before = refs.length
                separateBraveFromHost(state, pid, host, target)
                if (state.pendingChoice || (host.braveRefs ?? []).length === before) return
            }
        }
    }
}

// BS11-X02 Lv3「相手は、ブレイヴをスピリット状態にできない」が効いている間、その側のスピリット状態のブレイヴは
// トラッシュに置く（公式 Q3042・Q16924。2026-11-24 ユーザー確認）。**破壊でも消滅でもない**ので破壊時・消滅時の誘発は出さず、
// 上のコアはリザーブへ。バトル中の攻撃側・ブロック側でも特別な後始末はしない（バウンスと同じく場から消えるだけ）
// 効果の途中でも、手を解決するたびに置く（ノヴァ優先。2026-11-24 ユーザー決定）。選択待ちの間は見送り、答えた後の手の出口で置く。
// 1枚でも置いたら true（呼び出し側が継続効果を組み直す）
export function trashSpiritStateBravesWhenForbidden(state: GameState): boolean {
    if (state.pendingChoice || state.winner) return false
    let trashed = false
    const soulToReservePids: PlayerId[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        if (!cantSpiritStateBrave(state, pid)) continue
        const player = state.players[pid]
        for (const brave of [...player.field.spirits]) {
            if (getCard(brave.cardId).type !== "brave" || isWaiting(brave)) continue
            leaveField(state, pid, brave, () => { soulToReservePids.push(pid) }, false)
            const braveZoneId = zoneCardId(brave)
            player.trashCards.push(braveZoneId)
            notifyTrashGained(state, pid, [braveZoneId])
            log(state, `${player.name}の${getCard(brave.cardId).name}は、ブレイヴをスピリット状態にできないためトラッシュに置かれた。`)
            trashed = true
        }
    }
    if (soulToReservePids.length > 0) resolveOwnSoulCoreToReserveHandItems(state, soulToReservePids)
    return trashed
}
