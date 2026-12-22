// smoke パート1330（BSC16-u01：F9 手札/手元・手元だけからの効果召喚。issue #1048）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RUN = "BSC16-001" // ラン・ブレイセア（私服）
const SMILE = "BSC16-002" // ［スマイルガール］ラン・ブレイセア（衣装）
const PRETTY = "BSC16-004" // ［プリティーガール］ラビィ・ダーリン（衣装・名前違い）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RUN).name === "ラン・ブレイセア" && getCard(RUN).family.includes("私服"), "RUNは私服のラン・ブレイセア")
    assert(getCard(SMILE).family.includes("衣装") && getCard(SMILE).name.includes("ラン・ブレイセア"), "SMILEは衣装のラン・ブレイセア")
    assert(getCard(RUN).team?.includes("シャイニーハーツ") === true, "RUNはシャイニーハーツ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F9 動く: 衣装が手元だけにあってもオンステージで召喚でき、1枚引く ===")
{
    const s = game("f9-tegamoto-only-candidate")
    const me = put(s, "p1", RUN, 1)
    const opponent = put(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [SMILE]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC16-001-e1" }) === null, "手元に衣装があるので使える")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === SMILE)
    assert(summoned !== undefined, "手元の衣装が召喚された")
    assert(summoned?.summonedBy === "onstage", "召喚経路はオンステージ")
    assert(s.players.p1.tegamoto.length === 0, "手元から出た")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === RUN, "使ったスピリットがデッキの一番下にある")
    assert(s.players.p1.hand.length === 2, "オンステージと召喚時で合計2枚引いた")
    assert(opponent.isRested, "オンステージで召喚された衣装の召喚時で相手1体が疲労した")
}

console.log("=== F9 動かない: 手札にも手元にも該当の衣装が無ければ使えず、戻されない ===")
{
    const s = game("f9-no-candidate")
    const me = put(s, "p1", RUN, 1)
    s.players.p1.hand = [PRETTY] // 衣装だが名前が違う
    s.players.p1.tegamoto = [RUN] // 名前は合うが私服
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC16-001-e1" }) !== null, "候補が無いので使えない")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "戻されない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.tegamoto.length === 1, "手札・手元はそのまま")
}

console.log("=== F9 手元だけの指定: 手札の衣装は選ばれず、手元の衣装だけが召喚される ===")
{
    const s = game("f9-only-from-tegamoto")
    s.players.p1.hand = [SMILE]
    resolveAction(s, "p1", null, {
        type: "summon",
        from: "hand",
        onlyFrom: "tegamoto",
        count: 1,
        familyFilter: "衣装",
        nameIncludes: "ラン・ブレイセア",
    })
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === SMILE), "手札にあっても召喚されない")
    assert(s.players.p1.hand.includes(SMILE), "手札に残る")

    s.players.p1.tegamoto = [SMILE]
    resolveAction(s, "p1", null, {
        type: "summon",
        from: "hand",
        onlyFrom: "tegamoto",
        count: 1,
        familyFilter: "衣装",
        nameIncludes: "ラン・ブレイセア",
    })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === SMILE), "手元にあれば召喚される")
    assert(s.players.p1.hand.includes(SMILE) && s.players.p1.tegamoto.length === 0, "出たのは手元の1枚")
}

console.log("=== F9 対話: 手札と手元の両方に候補があるとき、置き場を選んで手元から召喚できる ===")
{
    const s = game("f9-interactive", true)
    const me = put(s, "p1", RUN, 1)
    s.players.p1.hand = [SMILE]
    s.players.p1.tegamoto = [SMILE]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC16-001-e1" }) === null, "オンステージを使う")
    assert(s.pendingChoice?.kind === "option", "置き場を選ばせる")
    assert(act(s, "p1", { type: "resolveChoice", option: "手元から選ぶ" }) === null, "手元から選ぶ")
    // 候補が1枚なのでカード選択は挟まらず、そのまま召喚へ進む（置くコアの選択だけ残ることがある）
    answerCoreLevel(s, "p1")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === SMILE), "手元の衣装が召喚された")
    assert(s.players.p1.tegamoto.length === 0, "手元から出た")
}


console.log("=== BSC16-004-2: 味方のオンステージ召喚で、そのスピリットにボイドからコア1個 ===")
{
    const s = game("bsc16-004-field-event")
    put(s, "p1", PRETTY, 1)
    const me = put(s, "p1", RUN, 1)
    s.players.p1.tegamoto = [SMILE]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC16-001-e1" }) === null, "オンステージを使う")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === SMILE)
    assert(summoned !== undefined && summoned.cores === 2, "維持コア1個＋ボイドから1個でコア2個")
}

console.log("=== BSC16-007-3: コスト7のシャイニーハーツがBP比べで破壊すると相手ライフが1減る ===")
{
    const s = game("bsc16-007-field-event")
    put(s, "p1", "BSC16-007", 3) // Lv2
    const queen = put(s, "p1", "BSC16-008", 3) // Lv2・コスト7
    const blocker = put(s, "p2", VANILLA, 3) // Lv3（Lv1/Lv2は008の効果でブロックできない）
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    assert(act(s, "p1", { type: "attack", instanceId: queen.instanceId }) === null, "烈の女王でアタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロック")
    // フラッシュ②を閉じてバトルを解決する
    while (s.isFlashTiming && s.battle) {
        if (act(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === blocker.instanceId), "ブロッカーが破壊された")
    assert(s.players.p2.life === lifeBefore - 1, "相手のライフが1減った")
    assert(s.players.p2.reserve === reserveBefore + 1 + 3, "ライフのコア1個（＋破壊されたブロッカーのコア3個）が相手のリザーブへ置かれた")
}


console.log("=== BSC16-005-3: 私服しかいない間、疲労状態でブロックできる（衣装がいるとできない） ===")
{
    const s = game("bsc16-005-rested-block")
    s.turnPlayer = "p2"
    const saya = put(s, "p1", "BSC16-005", 2) // Lv2
    saya.isRested = true
    const attacker = put(s, "p2", VANILLA, 1)
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(declareBlock(s, "p1", saya.instanceId) === null, "私服だけなので疲労状態でブロックできる")

    const s2 = game("bsc16-005-rested-block-off")
    s2.turnPlayer = "p2"
    const saya2 = put(s2, "p1", "BSC16-005", 2)
    saya2.isRested = true
    put(s2, "p1", SMILE, 1) // 衣装が1体いる
    const attacker2 = put(s2, "p2", VANILLA, 1)
    assert(act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "相手がアタック")
    assert(declareBlock(s2, "p1", saya2.instanceId) !== null, "衣装がいるので疲労状態ではブロックできない")
}

console.log("=== BSC16-006-3: シャイニーハーツ3体いる間、疲労状態でブロックできる ===")
{
    const s = game("bsc16-006-rested-block")
    s.turnPlayer = "p2"
    const saya = put(s, "p1", "BSC16-006", 2) // Lv2
    saya.isRested = true
    put(s, "p1", RUN, 1)
    put(s, "p1", "BSC16-003", 1)
    const attacker = put(s, "p2", VANILLA, 1)
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(declareBlock(s, "p1", saya.instanceId) === null, "シャイニーハーツ3体なので疲労状態でブロックできる")
}

console.log("すべてのチェックに合格しました 🎉（part1330）")
