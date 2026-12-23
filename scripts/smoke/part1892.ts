// smoke パート1892（煌臨編 段2 u05：SD39-001〜007・009・013 の9枚。#1957）
// 計画の表 docs/design/BS41_PLAN_white.md の「動く／動かない」を場面にする
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VIPER = "BS01-038" // スケル・バイパー（紫・コスト4・妖蛇）
const BRAVE = "BS13-057" // ポッポール（ブレイヴ）

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string, number][] = [
        ["SD39-001", "SD0-L9", "spirit", 1],
        ["SD39-002", "秩序軍オブリ・ガード", "spirit", 3],
        ["SD39-003", "秩序軍ソルダー・アズール", "spirit", 4],
        ["SD39-004", "愛国の機士パトリオート", "spirit", 4],
        ["SD39-005", "白の探索者WG-7", "spirit", 5],
        ["SD39-006", "戦乙女機シュベルトラウテ", "spirit", 6],
        ["SD39-007", "秩序軍 白炎機神ローゲ", "spirit", 6],
        ["SD39-009", "栄光の機士オー・スペリア", "spirit", 8],
        ["SD39-013", "ランパートウォール", "magic", 4],
    ]
    for (const [id, name, type, cost] of expect) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost && c.colors[0] === "white", `${id}は${name}`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(BRAVE).type === "brave", "VANILLA/BRAVE")
    assert(getCard("BS40-043").name === "雷神機ドンナー", "BS40-043は雷神機ドンナー（武装＆コスト6以上煌臨）")
    assert(getCard("SD39-005").family.includes("武装"), "SD39-005は武装")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    return s.players[pid].field.spirits.some((i) => i.cardId === cardId)
}

console.log("=== SD39-001 SD0-L9: 相手効果で破壊されない・煌臨でコア1個 ===")
{
    const s = game("001-immune")
    put(s, "p1", "SD39-001", 1)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "SD39-001"), "相手の効果で破壊されない")
    const mine = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", mine, { type: "destroy", side: "own", count: 1, filter: { nameIs: "SD0-L9" } })
    assert(!onField(s, "p1", "SD39-001"), "自分の効果による破壊は受ける")
}
{
    const s = game("001-kourin")
    put(s, "p1", "SD39-001", 2) // Lv2
    const host = put(s, "p1", "BS41-036", 1) // 武装
    s.players.p1.hand = ["BS41-041"]
    s.phase = "attack"
    const coresBefore = s.players.p1.field.spirits.reduce((n, i) => n + i.cores, 0)
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨する")
    const coresAfter = s.players.p1.field.spirits.reduce((n, i) => n + i.cores, 0)
    assert(coresAfter === coresBefore + 1, "Lv2、自分が煌臨で重ねるときボイドからコア1個")
}
{
    const s = game("001-kourin-lv1")
    put(s, "p1", "SD39-001", 1) // Lv1
    const host = put(s, "p1", "BS41-036", 1)
    s.players.p1.hand = ["BS41-041"]
    s.phase = "attack"
    const coresBefore = s.players.p1.field.spirits.reduce((n, i) => n + i.cores, 0)
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const coresAfter = s.players.p1.field.spirits.reduce((n, i) => n + i.cores, 0)
    assert(coresAfter === coresBefore, "Lv1では置かれない")
}

console.log("=== SD39-002 秩序軍オブリ・ガード: 超装甲・相手アタックステップBP+5000＋疲労ブロック ===")
{
    const s = game("002-armor")
    put(s, "p1", "SD39-002", 1)
    const red = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", red, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "SD39-002"), "【超装甲：赤】で赤の破壊を受けない")
    const purple = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", purple, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "SD39-002"), "紫の破壊は受ける")
}
{
    const s = game("002-block")
    const self = put(s, "p1", "SD39-002", 2) // Lv2 BP3000
    self.isRested = true
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", self) === 8000, "相手アタックステップ中BP+5000")
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(declareBlock(s, "p1", self.instanceId) === null, "疲労状態でブロックできる")
    const s2 = game("002-own")
    const self2 = put(s2, "p1", "SD39-002", 2)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    assert(effectiveBp(s2, "p1", self2) === 3000, "自分のアタックステップでは上がらない")
}

console.log("=== SD39-003 秩序軍ソルダー・アズール: デッキ破棄で召喚・召喚時バウンス ===")
{
    const s = game("003-mill")
    const mine = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.deck = ["SD39-003", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", mine, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(onField(s, "p1", "SD39-003"), "自分のデッキ破棄でも解決後に無償召喚できる")
    assert(!onField(s, "p2", VANILLA) && s.players.p2.hand.includes(VANILLA), "召喚時、相手1体を手札に戻す")
}
{
    const s = game("003-hand")
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SD39-003"]
    resolveAction(s, "p1", mine, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!onField(s, "p1", "SD39-003") && s.players.p1.trashCards.includes("SD39-003"), "手札破棄では召喚できない")
}

console.log("=== SD39-004 愛国の機士パトリオート: Lv2アタック時バースト破棄 ===")
{
    const s = game("004-attack")
    const self = put(s, "p1", "SD39-004", 2) // Lv2
    placeBurst(s, "p2", VANILLA)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(VANILLA), "Lv2アタック時、相手バーストを破棄")
    const s2 = game("004-lv1")
    const self2 = put(s2, "p1", "SD39-004", 1) // Lv1
    placeBurst(s2, "p2", VANILLA)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(s2.players.p2.burst === VANILLA, "Lv1では破棄しない")
}

console.log("=== SD39-005 白の探索者WG-7: 召喚時オープン5枚・BP+3000・コスト6にできる ===")
{
    const s = game("005-summon")
    s.players.p1.hand = ["SD39-005"]
    s.players.p1.deck = [BRAVE, "BS41-041", VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(BRAVE) && s.players.p1.hand.includes("BS41-041"), "ブレイヴ1枚と煌臨持ちスピリット1枚を手札へ")
    assert(s.players.p1.deck.length === 38, "残り3枚はデッキの下へ")
}
{
    const s = game("005-cost6")
    const self = put(s, "p1", "SD39-005", 2) // Lv2 BP6000・武装・コスト5
    s.players.p1.hand = ["BS40-043"] // 武装＆コスト6以上
    s.phase = "attack"
    assert(effectiveBp(s, "p1", self) === 9000, "お互いのアタックステップ中BP+3000")
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: self.instanceId }) === null, "Lv2はコスト6として煌臨対象にできる")
    assert(self.cardId === "BS40-043", "重なった")
    const s2 = game("005-cost6-lv1")
    const self2 = put(s2, "p1", "SD39-005", 1) // Lv1
    s2.players.p1.hand = ["BS40-043"]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: self2.instanceId }) !== null, "Lv1ではコスト5のまま重ねられない")
}

console.log("=== SD39-006 戦乙女機シュベルトラウテ: バースト・相手アタックステップ耐性 ===")
{
    const s = game("006-burst")
    placeBurst(s, "p1", "SD39-006")
    put(s, "p2", VANILLA, 1) // コスト1
    put(s, "p2", "BS41-044", 1) // コスト6
    const opp = put(s, "p2", VIPER, 1)
    s.players.p2.hand = [VANILLA]
    s.turnPlayer = "p2"
    resolveAction(s, "p2", opp, { type: "summon", from: "hand", declinable: true })
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(!onField(s, "p2", VANILLA), "コスト5以下の相手スピリットすべてをデッキの下へ")
    assert(onField(s, "p2", "BS41-044"), "コスト6は残る")
    assert(onField(s, "p1", "SD39-006"), "効果発揮後、無償召喚した")
}
{
    const s = game("006-normal")
    placeBurst(s, "p1", "SD39-006")
    s.turnPlayer = "p2"
    s.players.p2.hand = [VANILLA]
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(s.players.p1.burst === "SD39-006", "通常召喚では発動しない")
}
{
    const s = game("006-immune")
    put(s, "p1", "SD39-006", 2) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "SD39-006"), "Lv2相手アタックステップ、相手スピリットの効果を受けない")
    s.phase = "main"
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "SD39-006"), "メインステップでは受ける")
}

console.log("=== SD39-007 秩序軍 白炎機神ローゲ: 煌臨・超装甲・煌臨中疲労ブロック ===")
{
    const s = game("007-kourin")
    const host = put(s, "p1", "BS41-040", 1) // 武装・コスト4
    s.players.p1.hand = ["SD39-007"]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "武装＆コスト3以上に煌臨")
    assert(host.cardId === "SD39-007", "重なった")
    const s2 = game("007-kourin-no")
    const host2 = put(s2, "p1", "BS41-036", 1) // 武装・コスト1
    s2.players.p1.hand = ["SD39-007"]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "コスト3未満には重ねられない")
}
{
    const s = game("007-armor")
    put(s, "p1", "SD39-007", 1)
    const purple = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", purple, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "SD39-007"), "【超装甲：紫】で紫の破壊を受けない")
    const red = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", red, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "SD39-007"), "赤の破壊は受ける")
}
{
    const s = game("007-block")
    const self = put(s, "p1", "SD39-007", 3) // Lv2
    self.kourinOrigins = ["BS41-040"]
    self.isRested = true
    refreshLevelAsOverrides(s)
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(declareBlock(s, "p1", self.instanceId) === null, "煌臨中Lv2は疲労状態でブロックできる")
    const s2 = game("007-block-no")
    const self2 = put(s2, "p1", "SD39-007", 3)
    self2.isRested = true
    const attacker2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId })
    assert(declareBlock(s2, "p1", self2.instanceId) !== null, "煌臨中でないと疲労ブロックできない")
}

console.log("=== SD39-009 栄光の機士オー・スペリア: デッキ破棄で召喚・アタック時バウンスでブロックされない ===")
{
    const s = game("009-mill")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = ["SD39-009", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 1 })
    assert(onField(s, "p1", "SD39-009"), "デッキ破棄解決後に無償召喚できる")
}
{
    const s = game("009-attack")
    const self = put(s, "p1", "SD39-009", 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s.players.p2.hand.includes(VANILLA) && !onField(s, "p2", VANILLA), "相手1体を手札に戻した")
    assert(timedHas(s, self, "unblockable"), "このターンの間ブロックされない")
    const s2 = game("009-attack-no")
    const self2 = put(s2, "p1", "SD39-009", 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(!timedHas(s2, self2, "unblockable"), "戻せる相手がいなければ付かない")
}

console.log("=== SD39-013 ランパートウォール: バースト回収＋無償召喚・フラッシュでアタックステップ終了 ===")
{
    const s = game("013-burst")
    placeBurst(s, "p1", "SD39-013")
    put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VIPER, 1)
    s.players.p1.hand = ["BS41-036"] // 武装スピリット
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(s.players.p1.hand.includes(VANILLA), "破壊された自分のスピリットカードを手札に戻した")
    assert(onField(s, "p1", "BS41-036"), "そうしたとき、手札の武装スピリットを無償召喚した")
}
{
    // 消滅でも発動する
    const s = game("013-vanish")
    placeBurst(s, "p1", "SD39-013")
    put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", opp, { type: "removeCores", from: ["spirit"], to: "trash", count: 1 })
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(s.players.p1.hand.includes(VANILLA), "消滅した自分のスピリットカードも手札に戻せる")
}
{
    const s = game("013-own")
    placeBurst(s, "p1", "SD39-013")
    const mine = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", mine, { type: "destroy", count: 1 })
    assert(s.players.p1.burst === "SD39-013", "自壊では発動しない")
}
{
    const s = game("013-flash")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SD39-013"]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.phase !== "attack", "バトル終了時、アタックステップが終了した")
}

console.log("すべてのチェックに合格しました 🎉（part1892）")
