// smoke パート2342（CB09-X03 サジタリウス・ノヴァ：煌臨・煌臨/アタック時コア除去・ゾディアーツ/ノヴァの破壊/消滅時1コスト支払いライフ減少。REST_PARTS_gw13.md）
import { coreZoneChoiceId } from "../../shared/rules"
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const NOVA = "CB09-X03" // サジタリウス・ノヴァ（紫・コスト8・光導/冥主）
const OUJA = "CB10-034" // 仮面ライダー王蛇（紫・コスト7・仮面/戦騎）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NOVA).name === "サジタリウス・ノヴァ" && getCard(NOVA).type === "spirit", "NOVAはサジタリウス・ノヴァ")
    assert(getCard(OUJA).name === "仮面ライダー王蛇" && getCard(OUJA).cost === 7 && getCard(OUJA).colors.includes("purple"), "OUJAは紫コスト7")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. e1《煌臨》＋e2a 煌臨時コア12個まで除去 ===")
{
    const s = game("x03-kourin")
    const base = putOnField(s, "p1", OUJA, 2)
    const atk = putOnField(s, "p1", VANILLA, 1)
    const opp = putOnField(s, "p2", VANILLA, 5)
    s.players.p1.hand = [NOVA]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュを開くためのアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスでp1フラッシュへ")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null, `e1: 煌臨が通ること (err=${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NOVA), "e1: サジタリウス・ノヴァが場に出ること")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "e2a: 煌臨時コア除去で相手スピリットが消滅すること")
}

console.log("=== 2. e2b アタック時コア除去で消滅 → e3 対話で1コスト支払いライフ-1 ===")
{
    const s = game("x03-vanish-interactive", true)
    const nova = putOnField(s, "p1", NOVA, 2) // Lv2
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "attack", instanceId: nova.instanceId })
    assert(err === null, `アタック宣言が通ること (err=${err})`)
    // e2b: コア除去の個数選択（1個）→ opp 消滅 → e3 支払い確認 → リザーブから1コア支払い
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        const one = s.pendingChoice.options?.find((o) => o === "1") ?? s.pendingChoice.options?.[0]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: one }) === null, "e2b 個数選択")
    }
    assert(s.pendingChoice !== null, "e3: 1コスト支払うかの確認が出ること")
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        const yes = s.pendingChoice.options?.find((o) => !o.includes("しない") && !o.includes("払わない")) ?? s.pendingChoice.options?.[0]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: yes }) === null, "e3 支払い承諾")
    }
    if (s.pendingChoice && s.pendingChoice.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: coreZoneChoiceId("reserve", "p1") }) === null, "e3 リザーブから1コア支払い")
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "e2b: 相手スピリットが消滅したこと")
    assert(s.players.p2.life === lifeBefore - 1, `e3: 相手ライフが1減ること (before=${lifeBefore}, after=${s.players.p2.life})`)
    assert(s.players.p1.reserve === reserveBefore - 1, `e3: 1コスト支払われていること (before=${reserveBefore}, after=${s.players.p1.reserve})`)
}

console.log("=== 3. e3 バトル破壊でも1コスト支払ってライフ-1 ===")
{
    const s = game("x03-battle-destroy")
    const nova = putOnField(s, "p1", NOVA, 2) // Lv2 BP9000
    const blocker = putOnField(s, "p2", VANILLA, 1) // BP1000
    const dummy = putOnField(s, "p2", VANILLA, 1) // e2b で先に消滅させる別スピリット（バトル用ブロッカーを残す）
    s.players.p2.field.spirits = [dummy, blocker]
    s.phase = "attack"
    // e2b が dummy を消滅させて e3 が1回発火、さらに blocker とのバトル破壊で e3 がもう1回発火する
    assert(handleAction(s, "p1", { type: "attack", instanceId: nova.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2")
    const lifeBeforeBattle = s.players.p2.life
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後フラッシュ1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後フラッシュ2")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "ブロッカーがバトルで破壊されたこと")
    assert(s.players.p2.life === lifeBeforeBattle - 1, `e3: バトル破壊でも相手ライフが1減ること (before=${lifeBeforeBattle}, after=${s.players.p2.life})`)
}

console.log("=== 4. ほかのスピリット（「ゾディアーツ」「ノヴァ」以外）の破壊では起きない ===")
{
    const s = game("x03-other-killer")
    putOnField(s, "p1", NOVA, 2) // Lv2 待機
    const other = putOnField(s, "p1", OUJA, 1) // BP5000（ノヴァ・ゾディアーツ以外）
    const blocker = putOnField(s, "p2", VANILLA, 1) // BP1000
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "他スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後フラッシュ1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後フラッシュ2")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "ブロッカーは破壊されたこと")
    assert(s.players.p2.life === lifeBefore, `e3: 他のスピリットによる破壊ではライフが減らないこと (life=${s.players.p2.life})`)
}

console.log("=== 5. 相手のターンでは起きない ===")
{
    const s = game("x03-opp-turn")
    const nova = putOnField(s, "p1", NOVA, 2) // Lv2 BP9000
    const oppAttacker = putOnField(s, "p2", VANILLA, 1) // BP1000
    s.turnPlayer = "p2"
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAttacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2")
    assert(handleAction(s, "p1", { type: "block", instanceId: nova.instanceId }) === null, "ノヴァでブロック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後フラッシュ1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後フラッシュ2")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppAttacker.instanceId), "相手アタッカーは破壊されたこと")
    assert(s.players.p2.life === lifeBefore, `e3: 相手ターンではライフが減らないこと (life=${s.players.p2.life})`)
}

console.log("=== 6. ライフを減らせないときは聞かれない（対話あり） ===")
{
    const s = game("x03-cant-reduce-life", true)
    const nova = putOnField(s, "p1", NOVA, 2)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.timedEffects.push({
        content: [{ type: "playerRule", rule: { type: "lifeGuard", max: 0 } }],
        target: { kind: "player", pid: "p2" },
        until: "turn",
        ownerPid: "p2",
        sourceCardId: VANILLA,
        sourceType: "magic",
        sourceColors: ["white"],
    })
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: nova.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        const one = s.pendingChoice.options?.find((o) => o === "1") ?? s.pendingChoice.options?.[0]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: one }) === null, "e2b 個数選択")
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "相手スピリットが消滅したこと")
    assert(s.pendingChoice === null, "e3: ライフを減らせないときは支払いを聞かれないこと")
    assert(s.players.p2.life === lifeBefore, "相手ライフは減らないこと")
}

console.log("すべてのチェックに合格しました 🎉（part2342）")
