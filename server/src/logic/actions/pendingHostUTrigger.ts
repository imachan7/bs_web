// 合体先のスピリットの、まだ解決していない【Uトリガー】を探す・取り除く（「発揮しないことで」のコスト）
import type { CardInstance, GameState, PlayerId, ResumeFrame } from "../../type"
import { levelStillMet } from "../levelRecheck"
import { hostsOf } from "../../../../shared/rules"

// N2（BS29-055-3・059-3）：ホスト自身の待機中の Uトリガーフレームを探す。
// 形は2通り：(a) triggerBatch フレームのグループの中に残っている action フレーム、
// (b) バッチを経ずに積まれた素の action フレーム。列の早い方を返す。
// フレームの levelRecheck があれば、その Lv も満たしていること（Q2717）。
// 探すホストは、合体中のブレイヴの合体先（バトル中ならアタッカーを優先）。
// pay.ts から logic/uTrigger.ts を読むと fieldEventTriggers 経由で循環するので、この部分だけ独立させる。
// 支払いの本体（logic/uTrigger.ts のハンドラ）は removePendingHostUTrigger を呼ぶ
function skipHostUTriggerHost(state: GameState, owner: PlayerId, self: CardInstance | null): CardInstance | undefined {
    if (self === null) return undefined
    // 合体中のブレイヴの効果はホストを self として解決される（fireTrigger の entryFrame は
    // ホストの instanceId を selfInstanceId にする）ため、self 自身が合体しているホストの
    // 場合は self が「ホストの Uトリガー」の持ち主。ブレイヴ自身が self の経路では hostsOf で探す
    if ((self.braveRefs ?? []).length > 0) return self
    const hosts = hostsOf(state.players[owner], self)
    if (hosts.length === 0) return undefined
    const attackerId = state.battle?.attackerInstanceId
    return hosts.find((h) => h.instanceId === attackerId) ?? hosts[0]
}

function locatePendingHostUTrigger(state: GameState, hostInstanceId: string): { remove: () => void } | null {
    const isMatch = (frame: Extract<ResumeFrame, { kind: "action" }>): boolean => {
        if (frame.action.type !== "uTrigger" || frame.selfInstanceId !== hostInstanceId) return false
        if (frame.levelRecheck !== undefined && !levelStillMet(state, frame.levelRecheck)) return false
        return true
    }
    for (let i = 0; i < state.resumeStack.length; i++) {
        const frame = state.resumeStack[i]!
        if (frame.kind === "triggerBatch") {
            for (let g = 0; g < frame.groups.length; g++) {
                const group = frame.groups[g]!
                for (let j = 0; j < group.frames.length; j++) {
                    const f = group.frames[j]!
                    if (f.kind !== "action" || !isMatch(f)) continue
                    return {
                        remove: () => {
                            group.frames.splice(j, 1)
                            if (group.frames.length === 0) frame.groups.splice(g, 1)
                            if (frame.groups.length === 0) {
                                state.resumeStack.splice(i, 1)
                                if (i < state.resumeInsertAt) state.resumeInsertAt--
                            }
                        },
                    }
                }
            }
        } else if (frame.kind === "action" && isMatch(frame)) {
            return {
                remove: () => {
                    state.resumeStack.splice(i, 1)
                    if (i < state.resumeInsertAt) state.resumeInsertAt--
                },
            }
        }
    }
    return null
}

// pay の成立判定（CHECKER）が使う：待機中のホストの Uトリガーがあるか
export function hasPendingHostUTrigger(state: GameState, owner: PlayerId, self: CardInstance | null): boolean {
    const host = skipHostUTriggerHost(state, owner, self)
    if (host === undefined) return false
    return locatePendingHostUTrigger(state, host.instanceId) !== null
}

// 支払いの本体（logic/uTrigger.ts のハンドラ）が使う：列の早い待機中のホストの Uトリガーを1つ取り除き、そのホストを返す
export function removePendingHostUTrigger(state: GameState, owner: PlayerId, self: CardInstance | null): CardInstance | null {
    const host = skipHostUTriggerHost(state, owner, self)
    if (host === undefined) return null
    const found = locatePendingHostUTrigger(state, host.instanceId)
    if (found === null) return null
    found.remove()
    return host
}
