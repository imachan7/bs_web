// smoke パート1891（煌臨編 段2 u04：BS41-036〜047・078・079 の13枚。#1957）
// 計画の表 docs/design/BS41_PLAN_white.md の「動く／動かない」を場面にする
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"
import { instColors } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VIPER = "BS01-038" // スケル・バイパー（紫・コスト4・妖蛇・召喚時1ドロー）
const PURPLE5 = "BS01-043" // ドラキュリウス（紫・コスト5・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string, number][] = [
        ["BS41-036", "AN-SO2", "spirit", 1],
        ["BS41-037", "アードワークス", "spirit", 2],
        ["BS41-038", "アグレッサー・セロウ", "spirit", 3],
        ["BS41-039", "秩序軍パブリック・ローダー", "spirit", 4],
        ["BS41-040", "ガンスミス・ミーメ", "spirit", 4],
        ["BS41-041", "秩序軍ブリゲイド・ガンナー", "spirit", 5],
        ["BS41-042", "宵闇の蛇王アルベリヒ", "spirit", 5],
        ["BS41-043", "煌めきの女神フライア", "spirit", 6],
        ["BS41-044", "戦乙女機ロスヴァイセ", "spirit", 6],
        ["BS41-046", "邪龍皇ファブニール", "spirit", 8],
        ["BS41-047", "秩序軍神グレイス・オーダー", "spirit", 8],
        ["BS41-078", "白の聖遺物", "nexus", 4],
        ["BS41-079", "氷石柱の大地", "nexus", 4],
    ]
    for (const [id, name, type, cost] of expect) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost && c.colors[0] === "white", `${id}は${name}`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(VIPER).family.includes("妖蛇") && getCard(VIPER).colors[0] === "purple", "VIPERは紫の妖蛇")
    assert(getCard(PURPLE5).cost === 5 && getCard(PURPLE5).colors[0] === "purple" && getCard(PURPLE5).effects.length === 0, "PURPLE5は紫コスト5バニラ")
    assert(getCard("BS41-036").family.includes("武装") && getCard("BS41-042").family.includes("機獣"), "036武装・042機獣")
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
    const list = getCard(cardId).type === "nexus" ? s.players[pid].field.nexuses : s.players[pid].field.spirits
    list.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    return s.players[pid].field.spirits.some((i) => i.cardId === cardId)
}

console.log("=== BS41-036 AN-SO2: 相手のデッキ破棄で召喚＋保護、Lv2紫としても扱う ===")
{
    const s = game("036-mill")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [VANILLA, "BS41-036", VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 3 })
    assert(onField(s, "p1", "BS41-036"), "破棄されるかわりに召喚された")
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 1, "036より前の1枚だけ破棄され、残りは止まった")
    assert(s.players.p1.deck.length === 38, "デッキは2枚減っただけ")
}
{
    // 自分のデッキ破棄効果では発揮しない
    const s = game("036-own-mill")
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.deck = ["BS41-036", ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", mine, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(!onField(s, "p1", "BS41-036") && s.players.p1.trashCards.includes("BS41-036"), "自分の破棄ではトラッシュへ")
}
{
    const s = game("036-color")
    const lv2 = put(s, "p1", "BS41-036", 2)
    assert(instColors(lv2).includes("white") && instColors(lv2).includes("purple"), "Lv2は白と紫")
    assert(countSymbols(s.players.p1, ["purple"]) === 1 && countSymbols(s.players.p1, ["white"]) === 1, "Lv2シンボルは紫としても白としても数える")
    lv2.cores = 1
    refreshLevelAsOverrides(s)
    assert(!instColors(lv2).includes("purple"), "Lv1は白のみ")
}

console.log("=== BS41-037 アードワークス: Lv2ブロック時BP+7000 ===")
{
    const s = game("037-block")
    const blocker = put(s, "p1", "BS41-037", 2) // Lv2 BP3000
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", blocker) === 3000, "バトル外はBP3000")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(declareBlock(s, "p1", blocker.instanceId) === null, "ブロック")
    assert(effectiveBp(s, "p1", blocker) === 10000, "ブロック中BP+7000で10000")
}
{
    const s = game("037-lv1")
    const blocker = put(s, "p1", "BS41-037", 1) // Lv1 BP2000
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    declareBlock(s, "p1", blocker.instanceId)
    assert(effectiveBp(s, "p1", blocker) === 2000, "Lv1では上がらない")
}

console.log("=== BS41-038 アグレッサー・セロウ: ブロック/破壊時、白にコア1個 ===")
{
    const s = game("038-block", true)
    const ally = put(s, "p1", "BS41-037", 1) // 白
    const blocker = put(s, "p1", "BS41-038", 1)
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    declareBlock(s, "p1", blocker.instanceId)
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.cores === 2, "ブロック時、白の味方にボイドからコア1個")
}
{
    const s = game("038-destroy", true)
    const ally = put(s, "p1", "BS41-037", 1)
    const self = put(s, "p1", "BS41-038", 1)
    destroySpirit(s, "p1", self.instanceId)
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(!onField(s, "p1", "BS41-038") && ally.cores === 2, "破壊時も白の味方にコア1個")
}
{
    // 白がいなければ不発（赤の味方には置かない）
    const s = game("038-nowhite")
    const ally = put(s, "p1", VANILLA, 1)
    const self = put(s, "p1", "BS41-038", 1)
    destroySpirit(s, "p1", self.instanceId)
    assert(ally.cores === 1, "白がいないので置かれない")
}

console.log("=== BS41-039 秩序軍パブリック・ローダー: ブレイヴ耐性・相手ドローで1ドロー ===")
{
    const s = game("039-brave")
    const self = put(s, "p1", "BS41-039", 1)
    const brave = put(s, "p2", "BS13-057", 1) // ポッポール（ブレイヴ）
    assert(getCard("BS13-057").type === "brave", "BS13-057はブレイヴ")
    resolveAction(s, "p2", brave, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "BS41-039"), "相手ブレイヴの破壊を受けない")
    const spirit = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", spirit, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "BS41-039") && self.cores >= 0, "相手スピリットの破壊は受ける")
}
{
    const s = game("039-draw")
    put(s, "p1", "BS41-039", 2) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    const before = s.players.p1.hand.length
    resolveAction(s, "p2", opp, { type: "draw", count: 1 })
    assert(s.players.p1.hand.length === before + 1, "相手ターンに効果ドローしたら自分も1枚引く")
}
{
    const s = game("039-draw-lv1")
    put(s, "p1", "BS41-039", 1) // Lv1
    const opp = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    resolveAction(s, "p2", opp, { type: "draw", count: 1 })
    assert(s.players.p1.hand.length === 0, "Lv1では引かない")
}

console.log("=== BS41-040 ガンスミス・ミーメ: コスト5紫/白を無償召喚＋【連鎖：紫】1ドロー ===")
{
    const s = game("040-rensa")
    s.players.p1.hand = ["BS41-040", PURPLE5]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "040を召喚")
    assert(onField(s, "p1", "BS41-040") && onField(s, "p1", PURPLE5), "紫コスト5を無償召喚した")
    assert(s.players.p1.hand.length === 1, "召喚した紫シンボルで連鎖が成立し1ドロー")
}
{
    // 白コスト5を召喚しても紫シンボルが無ければドローしない
    const s = game("040-white")
    s.players.p1.hand = ["BS41-040", "BS41-041"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(onField(s, "p1", "BS41-041"), "白コスト5も無償召喚できる")
    assert(s.players.p1.hand.length === 0, "紫シンボルが無いのでドローしない")
}

console.log("=== BS41-041 秩序軍ブリゲイド・ガンナー: 煌臨・煌臨時バウンス・煌臨元召喚＋バースト破棄 ===")
{
    const s = game("041-kourin")
    const host = put(s, "p1", "BS41-036", 2) // 武装・Lv2（重ねると041 Lv2）
    const opp = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", VANILLA)
    s.players.p1.hand = ["BS41-041"]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ホストでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "武装に煌臨")
    assert(host.cardId === "BS41-041" && host.kourinOrigins?.[0] === "BS41-036", "重なって036が煌臨元")
    assert(!onField(s, "p2", VANILLA) && s.players.p2.hand.includes(VANILLA), "煌臨時、相手1体を手札に戻す")
    // フラッシュ『アタック時』ターンに1回、煌臨元を無償召喚して相手バースト破棄
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS41-041-e3" }) === null, "起動効果を使う")
    assert(onField(s, "p1", "BS41-036"), "煌臨元の036を無償召喚した")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(VANILLA), "相手バーストを破棄した")
}
{
    // 武装以外には重ねられない
    const s = game("041-nowaza")
    const host = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["BS41-041"]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "武装以外には煌臨できない")
}

console.log("=== BS41-042 宵闇の蛇王アルベリヒ: 召喚時紫にコア2・超装甲・妖蛇疲労ブロック ===")
{
    const s = game("042-summon")
    const ally = put(s, "p1", VIPER, 1) // 紫
    s.players.p1.hand = ["BS41-042"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(ally.cores === 3, "召喚時、紫の味方1体にコア2個")
}
{
    const s = game("042-armor")
    put(s, "p1", "BS41-042", 1)
    const red = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", red, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "BS41-042"), "【超装甲：赤】で赤の破壊を受けない")
    const purple = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", purple, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "BS41-042"), "紫の破壊は受ける")
}
{
    const s = game("042-block")
    put(s, "p1", "BS41-042", 2) // Lv2
    const viper = put(s, "p1", VIPER, 1)
    viper.isRested = true
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(declareBlock(s, "p1", viper.instanceId) === null, "Lv2で疲労した妖蛇がブロックできる")
}
{
    const s = game("042-block-lv1")
    put(s, "p1", "BS41-042", 1) // Lv1
    const viper = put(s, "p1", VIPER, 1)
    viper.isRested = true
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p1", { type: "block", instanceId: viper.instanceId }) !== null, "Lv1では疲労ブロックできない")
}

console.log("=== BS41-043 煌めきの女神フライア: 相手アタックステップ煌臨・バトル終了・トラッシュ耐性 ===")
{
    const s = game("043-kourin")
    const host = put(s, "p1", "BS41-038", 1) // コスト3
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS41-043"]
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "相手アタックステップに煌臨")
    assert(host.cardId === "BS41-043", "重なった")
    assert(s.players.p2.hand.includes(VANILLA) && !onField(s, "p2", VANILLA), "バトル中の相手を手札に戻した")
    assert(s.battle === null, "ただちにバトルが終了した")
}
{
    // 自分のアタックステップでは使えない
    const s = game("043-own")
    const host = put(s, "p1", "BS41-038", 1)
    s.players.p1.hand = ["BS41-043"]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "自分のアタックステップでは煌臨できない")
}
{
    const s = game("043-trash")
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = ["BS41-043"]
    resolveAction(s, "p1", mine, { type: "moveCards", from: "trash", count: 1, dest: "hand", pick: { cardType: "spirit" } })
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes("BS41-043"), "トラッシュの043は一切の効果を受けない")
    s.players.p1.trashCards = [VANILLA]
    resolveAction(s, "p1", mine, { type: "moveCards", from: "trash", count: 1, dest: "hand", pick: { cardType: "spirit" } })
    assert(s.players.p1.hand.includes(VANILLA), "通常のカードは回収できる")
}

console.log("=== BS41-044 戦乙女機ロスヴァイセ: バースト・超装甲Lv2 ===")
{
    const s = game("044-burst")
    placeBurst(s, "p1", "BS41-044")
    s.turnPlayer = "p2"
    s.players.p2.hand = [VIPER] // 召喚時1ドロー持ち
    act(s, "p2", { type: "summon", handIndex: 0 })
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(!onField(s, "p2", VIPER) && s.players.p2.deck[s.players.p2.deck.length - 1] === VIPER, "相手1体をデッキの下に戻した")
    assert(onField(s, "p1", "BS41-044"), "効果発揮後、無償召喚した")
}
{
    const s = game("044-armor")
    put(s, "p1", "BS41-044", 2) // Lv2
    const purple = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", purple, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "BS41-044"), "Lv2【超装甲：紫】で紫の破壊を受けない")
}
{
    const s = game("044-armor-lv1")
    put(s, "p1", "BS41-044", 1) // Lv1
    const purple = put(s, "p2", VIPER, 1)
    resolveAction(s, "p2", purple, { type: "destroy", count: 1 })
    assert(!onField(s, "p1", "BS41-044"), "Lv1では受ける")
}

console.log("=== BS41-046 邪龍皇ファブニール: 煌臨/アタック時ハンデス＋回復・超装甲Lv3 ===")
{
    const s = game("046-kourin")
    const host = put(s, "p1", "BS41-042", 1) // 機獣・コスト5
    s.players.p1.hand = ["BS41-046"]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "機獣＆コスト5以上に煌臨")
    assert(s.players.p2.hand.length === 4, "相手手札5枚以上でランダムに1枚破棄")
    assert(host.isRested === false, "このスピリットは回復した")
}
{
    const s = game("046-attack")
    const self = put(s, "p1", "BS41-046", 1)
    self.kourinOrigins = ["BS41-042"]
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s.players.p2.hand.length === 4 && self.isRested === false, "煌臨中アタック時も破棄＋回復")
}
{
    // 煌臨中でない／相手手札4枚では発揮しない
    const s = game("046-no")
    const self = put(s, "p1", "BS41-046", 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s.players.p2.hand.length === 5, "煌臨中でないと発揮しない")
    const s2 = game("046-hand4")
    const self2 = put(s2, "p1", "BS41-046", 1)
    self2.kourinOrigins = ["BS41-042"]
    refreshLevelAsOverrides(s2)
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(s2.players.p2.hand.length === 4, "相手手札4枚では発揮しない")
}
{
    const s = game("046-armor")
    put(s, "p1", "BS41-046", 3) // Lv3
    const red = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", red, { type: "destroy", count: 1 })
    assert(onField(s, "p1", "BS41-046"), "Lv3【超装甲：赤】で受けない")
    const s2 = game("046-armor-lv2")
    put(s2, "p1", "BS41-046", 2) // Lv2
    const red2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", red2, { type: "destroy", count: 1 })
    assert(!onField(s2, "p1", "BS41-046"), "Lv2では受ける")
}

console.log("=== BS41-047 秩序軍神グレイス・オーダー: 煌臨/アタック時オープン召喚・煌臨中疲労ブロック ===")
{
    const s = game("047-kourin")
    const host = put(s, "p1", "BS41-041", 1) // 白・コスト5
    s.players.p1.hand = ["BS41-047"]
    s.players.p1.deck = ["BS41-036", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "白＆コスト5以上に煌臨")
    assert(onField(s, "p1", "BS41-036"), "オープンした武装スピリットを無償召喚")
    assert(s.players.p1.trashCards.includes(VANILLA), "残ったカードは破棄")
}
{
    const s = game("047-attack")
    const self = put(s, "p1", "BS41-047", 1)
    s.players.p1.deck = ["BS41-046", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)] // 死竜
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(onField(s, "p1", "BS41-046"), "アタック時も死竜スピリットを無償召喚")
}
{
    const s = game("047-nomatch")
    const self = put(s, "p1", "BS41-047", 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "該当が無ければ2枚とも破棄")
}
{
    const s = game("047-block")
    const self = put(s, "p1", "BS41-047", 3) // Lv2
    self.kourinOrigins = ["BS41-041"]
    self.isRested = true
    refreshLevelAsOverrides(s)
    const attacker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(declareBlock(s, "p1", self.instanceId) === null, "煌臨中Lv2は疲労状態でブロックできる")
    const s2 = game("047-block-no")
    const self2 = put(s2, "p1", "BS41-047", 3)
    self2.isRested = true
    const attacker2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId })
    assert(declareBlock(s2, "p1", self2.instanceId) !== null, "煌臨中でないと疲労ブロックできない")
}

console.log("=== BS41-078 白の聖遺物: ドロー置き換え・相手エンドで煌臨中にコア ===")
{
    const s = game("078-draw")
    put(s, "p1", "BS41-078", 0) // Lv1
    s.players.p1.deck = ["BS41-036", VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "draw"
    fireStepTriggers(s, "draw")
    assert(s.players.p1.hand.length === 1, "2枚オープンして1枚手札に加えた")
    assert(s.players.p1.deck.length === 39, "残り1枚はデッキの下へ（デッキは1枚減）")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] !== s.players.p1.hand[0], "手札とデッキ下は別のカード")
}
{
    const s = game("078-end")
    put(s, "p1", "BS41-078", 2) // Lv2
    const ally = put(s, "p1", "BS41-047", 1)
    ally.kourinOrigins = ["BS41-041"]
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(ally.cores === 2, "相手エンドステップ、煌臨中の味方にボイドからコア1個")
    const s2 = game("078-end-lv1")
    put(s2, "p1", "BS41-078", 0) // Lv1
    const ally2 = put(s2, "p1", "BS41-047", 1)
    ally2.kourinOrigins = ["BS41-041"]
    refreshLevelAsOverrides(s2)
    s2.turnPlayer = "p2"
    s2.phase = "end"
    fireStepTriggers(s2, "end")
    assert(ally2.cores === 1, "Lv1では置かれない")
}

console.log("=== BS41-079 氷石柱の大地: ライフ未減少でライフ→リザーブ＋ドロー・破棄上限4 ===")
{
    const s = game("079-end")
    put(s, "p1", "BS41-079", 0) // Lv1
    s.turnPlayer = "p2"
    s.phase = "end"
    const life = s.players.p1.life
    const reserve = s.players.p1.reserve
    fireStepTriggers(s, "end")
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(s.players.p1.life === life - 1 && s.players.p1.reserve === reserve + 1, "ライフのコア1個をリザーブへ")
    assert(s.players.p1.hand.length === 1, "そうしたとき1ドロー")
}
{
    const s = game("079-lost")
    put(s, "p1", "BS41-079", 0)
    s.turnPlayer = "p2"
    s.phase = "end"
    s.lifeLostThisTurn = { p1: true }
    fireStepTriggers(s, "end")
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(s.players.p1.life === 5 && s.players.p1.hand.length === 0, "ライフが減っていたら発揮しない")
}
{
    const s = game("079-cap")
    put(s, "p1", "BS41-079", 1) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 6 })
    assert(s.players.p1.trashCards.length === 4, "Lv2では相手の破棄効果はターンに4枚まで")
    const s2 = game("079-cap-lv1")
    put(s2, "p1", "BS41-079", 0) // Lv1
    const opp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "discard", from: "deck", side: "opponent", count: 6 })
    assert(s2.players.p1.trashCards.length === 6, "Lv1では止まらない")
}

console.log("すべてのチェックに合格しました 🎉（part1891）")
