// 場を離れる手順のうち、スピリット・アルティメットの置き場から抜く所。呼び出し側ごとに違う「その後」（行き先・合体していたブレイヴの扱い）は呼び出し側に残す
import type { CardInstance, GameState, PlayerId } from "../type"
import { soulCoreLeavesField } from "./soulCore"
import { trashUnderCards } from "./zones/underCards"
import { separateStackedBunshin } from "./keywords/bunshin"
import { takeOverBattle } from "./battleResolve"
import { effectiveBp } from "../../../shared/rules"

// 「疲労させたスピリットのBP」（BSC16-035-1）のように個体へ束縛した BP 増加は、束縛先が場を離れたら
// 0 にならず最後の値を保つ（処理順の表）。抜く前に束縛を外し、その時点の値で固定する
function freezeBoundBp(state: GameState, pid: PlayerId, inst: CardInstance): void {
    const bound = state.timedEffects.flatMap((r) =>
        r.content
            .filter(
                (c): c is Extract<typeof c, { type: "bp" }> =>
                    c.type === "bp" && typeof c.amountCounter === "object" && "bpOfInstance" in c.amountCounter && c.amountCounter.bpOfInstance === inst.instanceId,
            )
            .map((c) => ({ record: r, content: c })),
    )
    if (bound.length === 0) return
    const bp = effectiveBp(state, pid, inst)
    for (const { record, content } of bound) {
        content.amount *= bp
        delete content.amountCounter
        // 一定量になった分は写し（battleBpBuff／tempBpBuff）で読む形になる。次の作り直しまでの間も
        // 同じ値になるよう、写しへも足しておく（whileEntry の記録は写しに入らず記録を直接読む）
        if (record.target.kind !== "instance" || record.whileEntry !== undefined) continue
        const targetId = record.target.instanceId
        const target = (["p1", "p2"] as PlayerId[])
            .flatMap((p) => [...state.players[p].field.spirits, ...state.players[p].field.ultimates, ...state.players[p].field.nexuses, ...state.players[p].field.combinedBraves])
            .find((x) => x.instanceId === targetId)
        if (!target) continue
        if (record.until === "battle") target.battleBpBuff = (target.battleBpBuff ?? 0) + content.amount
        else target.tempBpBuff += content.amount
    }
}

// 場にいなければ false（何も動かさない）
export function removeFromField(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    const f = state.players[pid].field
    for (const zone of [f.spirits, f.ultimates]) {
        const i = zone.findIndex((x) => x.instanceId === inst.instanceId)
        if (i === -1) continue
        freezeBoundBp(state, pid, inst)
        zone.splice(i, 1)
        // 分身の上に分身を重ねている個体が場を離れたとき、重ねた分身は疲労状態で分離する（BS25-023）。
        // 分離した分身が待機に入っていなければ、離れた個体のバトルを引き継ぐ（Q4774）
        const separated = separateStackedBunshin(state, pid, inst)
        if (separated !== null && separated.waiting === undefined && zone.includes(separated)) takeOverBattle(state, inst.instanceId, separated.instanceId)
        return true
    }
    return false
}

// 抜く → 下のカードを破棄 → [ソウルコア]退避 → 乗っていたコアをリザーブへ。この順は既存の各所と同じ。
// trashUnder=false は下のカードを破棄しない呼び出し（破壊待機の発生源を手札・デッキへ戻す経路など。従来から破棄していない）
export function leaveField(state: GameState, pid: PlayerId, inst: CardInstance, trashUnder = true): boolean {
    if (!removeFromField(state, pid, inst)) return false
    const player = state.players[pid]
    if (trashUnder) trashUnderCards(state, pid, inst)
    soulCoreLeavesField(player, inst)
    player.reserve += inst.cores
    return true
}
