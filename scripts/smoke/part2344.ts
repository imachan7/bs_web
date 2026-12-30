// smoke パート2344（CB10-004 仮面ライダーライア：e1召喚時オープン・e2 fireLastMovedTrigger source:"ownField"。REST_PARTS_gw13.md）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const RAIA = "CB10-004" // 仮面ライダーライア（赤・コスト3・仮面/戦騎）
const OUJA = "CB10-034" // 仮面ライダー王蛇（紫・コスト7・仮面/戦騎。Lv2･Lv3アタック時：相手スピリットのコア2個をリザーブへ）
const VENT = "CB10-074" // ストライクベント（赤・マジック）
const MASK_ONLY = "CB10-011" // 仮面ライダーカブト ハイパーフォーム ［2］（赤・仮面のみ・【煌臨中】Lv2･Lv3アタック時追加ターン）
const SENKI_ONLY = "CB05-X06" // オメガモン ズワルト（紫・究極体/戦騎のみ・Lv2･Lv3/Lv3アタック時）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAIA).name === "仮面ライダーライア" && getCard(RAIA).type === "spirit", "RAIAは仮面ライダーライア")
    assert(getCard(OUJA).family.includes("仮面") && getCard(OUJA).family.includes("戦騎") && getCard(OUJA).colors.includes("purple"), "OUJAは紫・仮面＆戦騎")
    assert(getCard(VENT).name === "ストライクベント" && getCard(VENT).type === "magic", "VENTはベントを含むマジック")
    assert(getCard(MASK_ONLY).family.includes("仮面") && !getCard(MASK_ONLY).family.includes("戦騎"), "MASK_ONLYは仮面のみ")
    assert(getCard(SENKI_ONLY).family.includes("戦騎") && !getCard(SENKI_ONLY).family.includes("仮面"), "SENKI_ONLYは戦騎のみ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. e1 召喚時：上3枚オープン→「ベント」マジックすべて手札・残り破棄 ===")
{
    const s = game("004-summon")
    s.players.p1.hand = [RAIA]
    s.players.p1.deck = [VENT, VANILLA, VENT, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `召喚が通ること (err=${err})`)
    assert(s.players.p1.hand.filter((id) => id === VENT).length === 2, `ベント2枚が手札に加わること (hand=${s.players.p1.hand.join(",")})`)
    assert(s.players.p1.trashCards.includes(VANILLA), "残りのカードが破棄されること")
}

console.log("=== 2. e2 隣のスピリットの Lv2･Lv3『アタック時』を Lv1 相当でも発揮できる（Q13815・Q13817） ===")
{
    const s = game("004-borrow-lv-ignore")
    const raia = putOnField(s, "p1", RAIA, 3) // Lv2
    putOnField(s, "p1", OUJA, 1) // Lv1（本来のアタック時効果はLv2･Lv3）
    const opp = putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: raia.instanceId })
    assert(err === null, `アタック宣言が通ること (err=${err})`)
    assert(opp.cores === 1, `e2: Lv1の王蛇のLv2･Lv3アタック時効果をLv無視で発揮しコア2個除去できたこと (cores=${opp.cores})`)
}

console.log("=== 3. 同名の「仮面ライダーライア」は選べない ===")
{
    const s = game("004-exclude-same-name", true)
    const raia1 = putOnField(s, "p1", RAIA, 3) // Lv2
    putOnField(s, "p1", RAIA, 3) // 同名2体目
    putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: raia1.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice === null, "同名の仮面ライダーライアは候補にならず選択が出ないこと")
}

console.log("=== 4. 系統が片方だけ（「仮面」のみ／「戦騎」のみ）だと選べない ===")
{
    const s = game("004-one-family-only", true)
    const raia = putOnField(s, "p1", RAIA, 3) // Lv2
    putOnField(s, "p1", MASK_ONLY, 3) // 仮面のみ
    putOnField(s, "p1", SENKI_ONLY, 6) // 戦騎のみ
    putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: raia.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice === null, "系統が片方だけのスピリットは候補にならないこと")
}

console.log("=== 5. 【煌臨中】の効果は、このスピリットが【煌臨中】でなければ発揮できない（Q13816） ===")
{
    const s = game("004-while-kourin-blocked", true)
    const raia = putOnField(s, "p1", RAIA, 3) // Lv2・未煌臨
    const kabuto = putOnField(s, "p1", MASK_ONLY, 3)
    kabuto.kourinOrigins = [VANILLA] // 隣は煌臨中
    // 隣に系統「戦騎」を持たせて「仮面」＋「戦騎」にする（asSpiritThisTurn はターン終了まで保持される）
    kabuto.asSpiritThisTurn = { cost: getCard(MASK_ONLY).cost, family: ["仮面", "戦騎"], levels: getCard(MASK_ONLY).levels }
    putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: raia.instanceId }) === null, "未煌臨ライアでアタック")
    assert(s.pendingChoice === null, "Q13816: ライア自身が煌臨中でなければ【煌臨中】効果は候補に出ないこと")
}
{
    const s = game("004-while-kourin-allowed", true)
    const raia = putOnField(s, "p1", RAIA, 3) // Lv2
    raia.kourinOrigins = [VANILLA] // ライア自身が煌臨中
    const kabuto = putOnField(s, "p1", MASK_ONLY, 3)
    kabuto.asSpiritThisTurn = { cost: getCard(MASK_ONLY).cost, family: ["仮面", "戦騎"], levels: getCard(MASK_ONLY).levels }
    putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: raia.instanceId }) === null, "煌臨中ライアでアタック")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "Q13816: ライア自身が煌臨中なら【煌臨中】効果が候補に出ること")
}

console.log("=== 6. 対話ありで「発揮しない」を選んで断れる ===")
{
    const s = game("004-decline", true)
    const raia = putOnField(s, "p1", RAIA, 3) // Lv2
    putOnField(s, "p1", OUJA, 1)
    const opp = putOnField(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: raia.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "発揮する効果の選択が出ること")
    assert(s.pendingChoice?.options?.includes("発揮しない") === true, "「発揮しない」が選べること")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発揮しない" }) === null, "「発揮しない」を選択")
    assert(opp.cores === 3, `断ったため相手スピリットのコアは減らないこと (cores=${opp.cores})`)
}

console.log("すべてのチェックに合格しました 🎉（part2344）")
