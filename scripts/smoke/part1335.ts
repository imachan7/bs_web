// smoke パート1335（BSC16-u06：F15 pay の戻すコスト任意体数・F16 revealed 召喚の skipOnSummon・
// F17 endAttackStepAfterBattle の cond・chooseActionMode viableOnly。issue #1074）
import { assert, createGame, createInstance, effectiveBp, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canPayResolve } from "../../server/src/logic/actions/pay"

const VANILLA = "BS01-002" // ロクケラトプス
const SHIHIME1 = "BSC16-001" // ラン・ブレイセア（詩姫・私服）
const SHIHIME2 = "BSC16-003" // ラビィ・ダーリン（詩姫・私服）
const X03 = "BSC16-X03" // 歌姫トリックスター（詩姫・召喚時あり）
const HOCHA = "CP14-X09" // 世界を救う詩姫 ほちゃー（詩姫・バーストあり）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "white" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

console.log("=== F15+F16 効く: 詩姫2体を戻して2枚オープンし、詩姫1体を召喚時なしで召喚、残りは破棄 ===")
{
    const s = game("f15-return-any")
    put(s, "p1", SHIHIME1)
    put(s, "p1", SHIHIME2)
    s.players.p1.deck = [X03, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["BSC16-039", SHIHIME1]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, "ハードビートを使用できる")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.cardId === X03, "オープンした詩姫1体だけが場にいる")
    assert(s.players.p1.trashCards.includes(VANILLA), "詩姫でないオープンカードは破棄される")
    assert(s.players.p1.deck.slice(-2).join() === [SHIHIME1, SHIHIME2].join() || s.players.p1.deck.slice(-2).join() === [SHIHIME2, SHIHIME1].join(), "戻した2体はデッキの下にある")
    assert(s.players.p1.tegamoto.length === 0, "召喚した X03 の『召喚時』は発揮しない（手元に置かない）")
    assert(s.players.p1.hand.join() === SHIHIME1, "召喚時ドローも起きない")
}

console.log("=== F15 効かない: 詩姫がいなければ使えない／デッキ1枚なら戻せるのは1体まで ===")
{
    const s = game("f15-no-shihime")
    put(s, "p1", VANILLA)
    s.players.p1.hand = ["BSC16-039"]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err !== null, "詩姫がいなければ使用できない")
    assert(s.players.p1.hand.includes("BSC16-039"), "マジックは手札に残る")

    const s2 = game("f15-deck-cap")
    put(s2, "p1", SHIHIME1)
    put(s2, "p1", SHIHIME2)
    s2.players.p1.deck = [VANILLA]
    s2.players.p1.hand = ["BSC16-039"]
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(err2 === null, "デッキ1枚でも1体戻しで使用できる")
    assert(s2.players.p1.field.spirits.length === 1, "後半を解決しきれる1体だけ戻る（もう1体は場に残る）")
}

console.log("=== revealOpen の成立判定は countCounter でもデッキ枚数を要求しない: BS23-074 は【抜刀】3体・デッキ5枚でも使える ===")
{
    const s = game("swordraid-deck-short")
    put(s, "p1", "BS23-033") // 機甲剣聖ミノタウロス（【抜刀】）
    put(s, "p1", "BS23-005") // 流星の剣聖シューティングスター（【抜刀】）
    put(s, "p1", "BS23-050") // 異海剣聖シュブ・ニグラ（【抜刀】）
    s.players.p1.deck = Array.from({ length: 5 }, () => VANILLA)
    s.players.p1.hand = ["BS23-074"]
    // 成立判定（pay の then・任意効果の確認でも読まれる）自体がデッキ枚数を要求しないこと
    const main = getCard("BS23-074").effects[0]!
    assert(main.kind === "magic" && canPayResolve(s, "p1", null, main.action, ["red"], "magic"), "成立判定でもデッキ不足で不成立にならない")
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, "オープン枚数（3+3=6枚）よりデッキが少なくても使用できる")
    assert(s.players.p1.deck.length === 0, "見える分だけ（5枚）オープンする")
}

console.log("=== F16 効く: 他のカードの「召喚されたとき」は発揮する ===")
{
    const s = game("f16-other-trigger")
    const nexus = createInstance("BS28-067", s.turn, 1) // バーストを持つスピリットが召喚されたときドロー
    s.players.p1.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    s.revealedCards = { pid: "p1", cardIds: [HOCHA] }
    s.players.p1.hand = []
    resolveAction(s, "p1", null, {
        type: "moveCards", from: "revealed", count: 1, dest: "summon", pay: "free",
        pick: { cardType: "spirit", family: "詩姫" }, skipOnSummon: true,
    })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === HOCHA), "オープン中の詩姫が召喚される")
    assert(s.players.p1.hand.length === 1, "他のカードの「召喚されたとき」（ドロー）は発揮する")
}

console.log("=== F17 効く: バトル終了時に詩姫がいればアタックステップが終わる ===")
{
    const s = game("f17-ends")
    const attacker = put(s, "p1", VANILLA)
    put(s, "p2", SHIHIME1)
    s.players.p2.hand = ["BSC16-037"]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1がアタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "防御側がスイートハートを使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(takeLifeAndResolve(s, "p2") === null, "防御側がライフで受ける")
    assert(s.battle === null, "バトルが終了している")
    assert(s.turnPlayer === "p2", "詩姫が残っているのでアタックステップが終了しターンが移る")
}

console.log("=== F17 効かない: そのバトルで詩姫が全員破壊されたら終了しない ===")
{
    const s = game("f17-shihime-destroyed")
    const attacker = put(s, "p1", "BS01-053", 4) // リーヴォルフ Lv2 BP3000
    const blocker = put(s, "p2", SHIHIME1) // Lv1 BP1000
    s.players.p2.hand = ["BSC16-037"]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1がアタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "防御側がスイートハートを使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "詩姫でブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後フラッシュで防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス（バトル解決）")
    assert(!s.players.p2.field.spirits.includes(blocker), "詩姫ブロッカーが破壊される")
    assert(s.turnPlayer === "p1" && s.phase === "attack", "詩姫がいないのでアタックステップは終了しない")
}

console.log("=== F17 移行: BS23-081（ライフ2以下）は cond でも同じ ===")
{
    const run = (seed: string, life: number): GameState => {
        const s = game(seed)
        const attacker = put(s, "p1", VANILLA)
        s.players.p2.hand = ["BS23-081"]
        s.players.p2.life = life
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
        handleAction(s, "p1", { type: "pass" })
        takeLifeAndResolve(s, "p2")
        return s
    }
    // ライフで受けて1減るので、使用時3→終了時2で終了、使用時4→終了時3で終了しない
    assert(run("f17-bs23-081-life2", 3).turnPlayer === "p2", "バトル終了時にライフ2以下なら終了する")
    assert(run("f17-bs23-081-life3", 4).turnPlayer === "p1", "バトル終了時にライフ3以上なら終了しない")
}

console.log("=== viableOnly 効く: 038 は相手スピリットがいなければ Lv3 アルティメット側だけが選ばれる ===")
{
    const s = game("viable-038")
    const ult = createInstance("BS24-058", s.turn, 1) // Lv3
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    s.players.p1.trashCores = 1
    s.players.p1.hand = ["BSC16-038"]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, "ディーバメドレーを使用できる")
    assert(s.players.p2.field.ultimates.length === 0, "Lv3のアルティメットがデッキの下に戻る")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === "BS24-058", "アルティメットはデッキの一番下にある")
    assert(s.log.some((l) => l.includes("ボイド")), "トラッシュのコア1個がボイドへ置かれる")
}

console.log("=== viableOnly 効かない: 036 はどちらのモードも成立しなければ使えない ===")
{
    const s = game("viable-036-none")
    const ult = createInstance("BS24-058", s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = ["BSC16-036"]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err !== null, "自分のスピリットも私服も相手スピリットもいなければ使用できない")

    const s2 = game("viable-036-bp")
    const own = put(s2, "p1", VANILLA)
    const before = effectiveBp(s2, "p1", own)
    s2.players.p1.hand = ["BSC16-036"]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "自分のスピリットがいれば使用できる")
    assert(effectiveBp(s2, "p1", own) === before + 3000, "成立する BP+3000 側が選ばれる")
}

console.log("すべてのチェックに合格しました 🎉（part1335）")
