// ライフのコアの出入り（#1498。十二神皇編【封印】の準備）
// ライフからコアを外す入口はここ1つ。ライフに[ソウルコア]があるときの扱いは
// 公式 Q988（【封印】で自分の[ソウルコア]を自分のライフに置く）・Q990・Q991 で決まる。
import type { CardInstance, GameState, PlayerId } from "../type"
import { stampSoulCorePlaced } from "./soulCore"

// ライフからコアを n 個外す。数（life）を減らし、[ソウルコア]を外したときはその所在を dest へ動かす。
// 行き先の数（reserve・trashCores・個体の cores）を増やすのは呼び出し側。増やす数は戻り値の taken を使う。
// 数は呼び出し側が動かす分担なので、所在はポインタだけを移す（moveSoulCore を通すと数が二重に動く）
export function takeLifeCores(
    state: GameState,
    pid: PlayerId,
    n: number,
    dest: "reserve" | "trash" | "void" | "instance",
    opts?: { soulFromLife?: boolean; toInstanceId?: string },
): { taken: number; soulTaken: boolean } {
    if (dest === "instance" && opts?.toInstanceId === undefined) {
        throw new Error('takeLifeCores: dest:"instance" には toInstanceId が必須')
    }
    const player = state.players[pid]
    const soulInLife = player.soulCore?.zone === "life"
    const normal = soulInLife ? player.life - 1 : player.life
    let taken: number
    let soulTaken = false
    if (dest === "void") {
        // [ソウルコア]はボイドに置けないので外さない（Q991）
        taken = Math.min(n, normal)
    } else if (normal < n) {
        // 通常のコアで足りなければ[ソウルコア]も外す
        taken = Math.min(n, player.life)
        soulTaken = soulInLife && taken > normal
    } else {
        taken = n
        // 通常のコアで足りるときは、持ち主が選んだときだけ[ソウルコア]を外す（Q990）。
        // 選ばせる処理は次の PR で、呼び出し側はまだ soulFromLife を渡さない
        soulTaken = soulInLife && opts?.soulFromLife === true && taken >= 1
    }
    if (taken < 0) taken = 0
    player.life -= taken
    if (soulTaken) {
        if (dest === "instance") {
            const toInstanceId = opts!.toInstanceId!
            player.soulCore = { zone: "instance", instanceId: toInstanceId }
            const inst = findFieldInstance(state, toInstanceId)
            if (inst) {
                inst.soulCoreOn = true
                stampSoulCorePlaced(inst)
            }
        } else if (dest === "reserve" || dest === "trash") {
            player.soulCore = { zone: dest }
        }
    }
    return { taken, soulTaken }
}

// 置き先の個体を場から探す（soulCoreOn の写し用。場にいない個体へ置く経路では写しは付けられない）
function findFieldInstance(state: GameState, instanceId: string): CardInstance | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        const hit =
            f.spirits.find((x) => x.instanceId === instanceId) ??
            f.ultimates.find((x) => x.instanceId === instanceId) ??
            f.nexuses.find((x) => x.instanceId === instanceId) ??
            f.combinedBraves.find((x) => x.instanceId === instanceId)
        if (hit) return hit
    }
    return undefined
}
