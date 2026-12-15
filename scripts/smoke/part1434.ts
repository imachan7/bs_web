// smoke パート1434（データ誤記5枚の修正＋validate 小物：VALID_KINDS/TRIGGERS の型宣言抽出、
// levels の形、keyword ラベル全 kind＋見出し照合、burst event 専用軸の許可表）
import {
    assert,
    bpGainOf,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    hasKeyword,
    refreshLevelAsOverrides,
    resolveMagic,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { validateCards } from "../validate-cards"

const KAERUMU = "EX13-02" // 魔具使いのカエルム（Lv2･Lv3『破壊時』コア2個以下の相手スピリット1体を破壊）
const NEEDLE = "BS32-077" // 螺旋ニードル（フラッシュ：スピリット1体をBP+3000）
const GRIEFIA = "BS26-035" // ［歌姫令嬢］グリーフィア・ダルク（【チーム：シャイニーハーツ】）
const DRAGOON = "BS25-031" // サンストーン・ドラグーン（【連鎖：条件《青シンボル》】）
const IGREN = "BS29-X02" // 大剣聖イーグレン（【連鎖：条件《究極シンボル》】）
const FORCECLOAK = "BS32-079" // フォースクローク（Sバースト：自分のライフ減少後）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAERUMU).name === "魔具使いのカエルム", "EX13-02はカエルム")
    assert(getCard(NEEDLE).name === "螺旋ニードル", "BS32-077は螺旋ニードル")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
    for (const id of [KAERUMU, NEEDLE, GRIEFIA, DRAGOON, IGREN]) {
        const issues = validateCards([getCard(id)])
        assert(issues.length === 0, `${id} の実データは検査を通る（実際: ${issues.map((i) => i.message).join(" / ")}）`)
    }
}

console.log("=== 1. EX13-02『破壊時』はコア2個以下の相手スピリットを破壊し、3個は壊さない ===")
{
    const s = game("kaerumu")
    const self = put(s, "p1", KAERUMU, 3) // Lv2
    const two = put(s, "p2", VANILLA, 2)
    const three = put(s, "p2", VANILLA, 3)
    destroySpirit(s, "p1", self.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === two.instanceId), "コア2個の相手スピリットが破壊される")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === three.instanceId), "コア3個の相手スピリットは残る")
}

console.log("=== 2. BS32-077 フラッシュは自分のスピリットにもBP+3000できる ===")
{
    const s = game("needle")
    const own = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    resolveMagic(s, "p1", NEEDLE, "flash", own.instanceId)
    assert(bpGainOf(s, own) === 3000, `自分のスピリットにBP+3000が付く（実際: ${bpGainOf(s, own)}）`)
}

console.log("=== 3. ラベル欠落3枚：【連鎖】と【チーム】の参照に当たる ===")
{
    assert(hasKeyword(DRAGOON, "rensa"), "BS25-031は【連鎖】を持つ")
    assert(hasKeyword(IGREN, "rensa"), "BS29-X02は【連鎖】を持つ")
    assert((getCard(GRIEFIA).team ?? []).includes("シャイニーハーツ"), "BS26-035はシャイニーハーツ所属")
}

console.log("=== 4. validate が誤記を落とす（burst専用軸・keyword・見出し・levels・trigger） ===")
{
    // burst event 専用軸を対象外 event に書く
    const burstAxis = structuredClone(getCard(FORCECLOAK))
    const burst = burstAxis.effects.find((e) => e.kind === "burst") as unknown as Record<string, unknown>
    burst["destroyedMinBp"] = 5000
    assert(
        validateCards([burstAxis]).some((i) => i.message.includes("destroyedMinBp")),
        "ownLifeDamaged に destroyedMinBp を書くと落ちる",
    )
    // alsoOnVanishByOpponent 単独は死に軸
    const vanish = structuredClone(getCard(FORCECLOAK))
    ;(vanish.effects.find((e) => e.kind === "burst") as unknown as Record<string, unknown>)["alsoOnVanishByOpponent"] = true
    assert(
        validateCards([vanish]).some((i) => i.message.includes("alsoOnVanishByOpponent")),
        "byOpponentEffectOnly 無しの alsoOnVanishByOpponent は落ちる",
    )
    // kind:"keyword" 以外のラベル誤記
    const label = structuredClone(getCard(IGREN))
    ;(label.effects[0] as unknown as Record<string, unknown>)["keyword"] = "rensaX"
    assert(
        validateCards([label]).some((i) => i.message.includes("rensaX")),
        "triggered の keyword ラベル誤記が落ちる",
    )
    // 見出しがあるのに team 欄が無い
    const team = structuredClone(getCard(GRIEFIA))
    delete team.team
    assert(
        validateCards([team]).some((i) => i.message.includes("シャイニーハーツ")),
        "【チーム：シャイニーハーツ】見出しに team 欄が無いと落ちる",
    )
    // levels の形（範囲外・空・重複）
    for (const bad of [[7], [], [2, 2], [0], [1.5]]) {
        const c = structuredClone(getCard(KAERUMU))
        ;(c.effects[0] as unknown as Record<string, unknown>)["levels"] = bad
        assert(
            validateCards([c]).some((i) => i.message.includes("levels が不正")),
            `levels:${JSON.stringify(bad)} は落ちる`,
        )
    }
    // trigger 誤記は落ち、26系 kind（型にあるが手写し VALID_KINDS に無かった）は通る
    const trig = structuredClone(getCard(KAERUMU))
    ;(trig.effects[0] as unknown as Record<string, unknown>)["trigger"] = "onAttak"
    assert(
        validateCards([trig]).some((i) => i.message.includes("onAttak")),
        "trigger 誤記が落ちる",
    )
    const kind26 = structuredClone(getCard(KAERUMU))
    ;(kind26.effects[0] as unknown as Record<string, unknown>)["kind"] = "meisai"
    assert(
        !validateCards([kind26]).some((i) => i.message.includes("未知の effect kind")),
        "26系 kind meisai は未知扱いされない（型宣言から抽出）",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1434）")
