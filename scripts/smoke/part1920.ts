// smoke パート1920（効果の召喚を「自動」で払うとき、場の[ソウルコア]を召喚したスピリットに置く。2026-12-24 ユーザー報告）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameAction } from "../../server/src/type"

const NINJA = "BS35-028" // はぐれ忍者マンティスロウ（相手による破壊時：手札の「忍風」を無償召喚できる）
const PANTHER = "BS31-030" // 異牙忍ラッパンサー（忍風。Lv1:1／Lv2:2）
const CYCLONE = "BS03-120" // フレイムサイクロン（フラッシュ：BP5000以下を1体破壊）

console.log("=== 破壊待機中のスピリットの[ソウルコア]を使って、効果で召喚する ===")
assert(getCard(NINJA).name === "はぐれ忍者マンティスロウ" && getCard(PANTHER).family.includes("忍風") && getCard(CYCLONE).type === "magic", "カードの確認")
for (const [label, cores, manual] of [["自動・コア1個", 1, false], ["自動・コア3個", 3, false], ["手動・コア1個", 1, true]] as const) {
    const s = createGame(`1920-${label}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p2"
    const p = s.players.p1
    p.reserve = 0
    p.trashCores = 0
    p.hand = [PANTHER]
    const ninja = createInstance(NINJA, 3, cores)
    p.field.spirits = [ninja]
    p.soulCore = { zone: "instance", instanceId: ninja.instanceId }
    ninja.soulCoreOn = true
    s.players.p2.reserve = 10
    s.players.p2.hand = [CYCLONE]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" } as GameAction) === null, `${label}：相手が破壊する`)
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const pick =
            c.kind === "card"
                ? { cardIndex: c.cardIndices![0]! }
                : c.kind === "target"
                  ? { targetInstanceId: c.candidates[0]! }
                  : { option: c.options!.at(-1)!, ...(c.effectCostPay && manual ? { paySources: [{ instanceId: ninja.instanceId, count: 1, soulCoreToMaintain: true }] } : {}) }
        assert(handleAction(s, c.pid, { type: "resolveChoice", ...pick } as GameAction) === null, `${label}：選択を進める`)
    }
    const panther = p.field.spirits.find((x) => x.cardId === PANTHER)
    assert(panther !== undefined && panther.cores === cores, `${label}：コア${cores}個で召喚した（実際 ${panther?.cores}）`)
    assert(p.soulCore?.zone === "instance" && p.soulCore.instanceId === panther?.instanceId, `${label}：[ソウルコア]が召喚したスピリットに乗る（実際 ${JSON.stringify(p.soulCore)}）`)
    assert(p.reserve === 0 && p.trashCores === 0, `${label}：コアの合計が変わらない（リザーブ ${p.reserve}・トラッシュ ${p.trashCores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1920）")
