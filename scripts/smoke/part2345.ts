// smoke パート2345（CB12-X01 仮面ライダーカイザ ［2］：F1012-34 相手アタックステップ開始時の条件無視バースト・無色扱い破壊・アタック時のブロック不可とバトル終了時破壊）
// 設計: docs/design/REST_PARTS_gw14.md / Q&A: Q14084〜Q14090
import {
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { instColors } from "../../shared/rules"

const KAIZA = "CB12-X01" // 仮面ライダーカイザ ［2］（赤/紫・コスト9）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_ARMOR = "BS12-025" // 白・Lv2(3コア)で【重装甲：赤】
const STEP_REMOVER = "CB10-033" // Lv2(3コア) 自分のアタックステップ開始時、相手スピリット全てのコア1個をリザーブへ
const STEP_SUMMONER = "SD42-006" // 仮面ライダーディケイド（自分のアタックステップ開始時、手札の系統「仮面」コスト4以下を召喚）
const MASK_LOW = "SD42-001" // ディケイド響鬼（赤・系統「仮面」・コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAIZA).deckName === "仮面ライダーカイザ ［2］" && getCard(KAIZA).type === "spirit", "KAIZAは仮面ライダーカイザ ［2］")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(RED_ARMOR).type === "spirit", "RED_ARMORはスピリット")
    assert(getCard(STEP_REMOVER).type === "spirit", "STEP_REMOVERはスピリット")
    assert(getCard(STEP_SUMMONER).name === "仮面ライダーディケイド" && getCard(MASK_LOW).name === "ディケイド響鬼", "ステップ開始時召喚の札")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

console.log("=== 1. 相手アタックステップ開始時に相手スピリット3体以上で発動でき、ステップ開始時効果が2回起きない ===")
{
    const s = game("kaiza-step-start-3", true)
    // p1（ターン側）にスピリット3体（うち1体は開始時コアシュート持ち Lv2=3コア）
    const p1a = putOnField(s, "p1", STEP_REMOVER, 4) // コア4なのでカイザの3以下破壊に当たらない
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", VANILLA, 1)
    // p2（非ターン側）にバーストとしてカイザをセット＋コア5のスピリット（開始時効果の回数確認用）
    const p2Target = putOnField(s, "p2", VANILLA, 5)
    placeBurst(s, "p2", KAIZA)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    // 相手アタックステップ開始時バーストの確認が立つ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "p2にバースト発動確認が立つ")
    // 発動を選ぶ（options[0] が発動）
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 残りの選択があれば自動で片付ける
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if ((pc.candidates?.length ?? 0) > 0) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if ((pc.options?.length ?? 0) > 0) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(s.pendingChoice === null, "選択待ちがすべて完了している")
    // カイザは場に召喚され、コア1の2体が破壊され、コア4の STEP_REMOVER だけが残る
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KAIZA), "カイザが召喚された")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.instanceId === p1a.instanceId, "コア3以下の2体が破壊された")
    // ステップ開始時効果（相手全スピリットから1コア除去）は1回だけ起きる（2回なら 5 -> 3 になるが、1回なら 5 -> 4）
    assert(p2Target.cores === 4, `ステップ開始時効果が1回だけ発揮した（残コア=${p2Target.cores}）`)
}

console.log("=== 2. 相手スピリットが2体以下ならアタックステップ開始時に聞かれない ===")
{
    const s = game("kaiza-step-start-2", true)
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", KAIZA)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice === null, "相手スピリット2体以下では確認が立たない")
    assert(s.players.p2.burst === KAIZA, "バーストは伏せたまま")
}

console.log("=== 3. Q14088：開始時効果でスピリットが2体→3体になってもカイザは発動しない ===")
{
    const s = game("kaiza-q14088", false)
    putOnField(s, "p1", STEP_SUMMONER, 1)
    putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [MASK_LOW]
    placeBurst(s, "p2", KAIZA)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.field.spirits.length === 3, "ステップ開始時効果でp1のスピリットが3体になった")
    assert(s.players.p2.burst === KAIZA, "開始時点で2体だったためカイザは発動していない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === KAIZA), "カイザは召喚されていない")
}

console.log("=== 4. Q14089：無色扱いで【重装甲：赤】の相手も破壊でき、召喚後は赤/紫に戻る ===")
{
    const s = game("kaiza-colorless", false)
    const armored = putOnField(s, "p1", RED_ARMOR, 3) // Lv2で【重装甲：赤】、コア3以下
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", KAIZA)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "無色扱い破壊で【重装甲：赤】の相手を破壊できた")
    const kaiza = s.players.p2.field.spirits.find((sp) => sp.cardId === KAIZA)
    assert(kaiza !== undefined, "カイザが召喚された")
    const colors = instColors(kaiza!)
    assert(colors.includes("red") && colors.includes("purple"), `召喚後のカイザの色は赤/紫（実際=${colors.join(",")}）`)
}

console.log("=== 5. Lv2アタック時：相手1体はブロックできず、カイザが場を離れてもバトル終了時に破壊される（Q14090） ===")
{
    const s = game("kaiza-attack-q14090", false)
    const kaiza = putOnField(s, "p1", KAIZA, 3) // Lv2
    const blocker = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kaiza.instanceId })
    // ブロック宣言が拒否される
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, "ブロック不可の対象はブロックできない")
    // バトル途中でカイザを場から取り除く（手札へ戻す）
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { onlyInstanceId: kaiza.instanceId } })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kaiza.instanceId), "カイザはバトル中に場を離れた")
    // フラッシュを閉じてライフで受けてバトル終了へ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "カイザが場を離れた後でもバトル終了時に対象スピリットが破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part2345）")
