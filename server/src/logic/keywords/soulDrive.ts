// ソウルドライブ（BS33）の発揮を伝える出来事。
// 挙動そのものは pay のコスト moveSoulCore to:"removed"（このスピリット/アルティメットの
// [ソウルコア]をゲームから除外する）と then の組み合わせで書き、キーワード丸ごとの処理は作らない。
// ここは「自分のソウルドライブの効果発揮後」（BS33-021-2）のために、then と派生効果を
// 解決し終えた直後に ownKeywordActivated（keyword:"soulDrive"）を発火するだけ。
// 断ったとき・払えなかったときは pay が then へ進まないので発火しない。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { findInstanceAnywhere } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

const soulDriveActivatedHandler: ActionHandler<"soulDriveActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    // 発揮した個体が除外で消滅していても主体として渡す（Q983）。場に残っていれば今の個体を使う
    const inst = findInstanceAnywhere(state, action.source.instanceId) ?? action.source
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", { pid: owner, inst }, undefined, undefined, undefined, {
        keyword: "soulDrive",
    })
}

const handlers = { soulDriveActivated: soulDriveActivatedHandler } satisfies Partial<ActionRegistry>

export default handlers
