// smoke パート1338（BSC18-u03：F26 summon の pick 絞り／N2 オンステージの戻しをネクサスの疲労で代える。issue #1076）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const LAURA = "BSC18-004" // ローラ・ビャクラン（私服・シャイニーハーツ）
const SMILE = "BSC18-001" // ［オレンジスマイル］ラン・ブレイセア（衣装・シャイニーハーツ・別名）
const TIGER = "BSC18-005" // ［パープルタイガー］ローラ・ビャクラン（衣装・シャイニーハーツ）
const ROSE = "BSC18-010" // ローズ・ベリィ（私服・アブソリューツ）
const QUEEN = "BSC18-011" // ［アイドルクィーン］ローズ・ベリィ（衣装・アブソリューツ）
const BACKSTAGE = "BSC18-039" // バックステージ（ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LAURA).team?.includes("シャイニーハーツ") === true, "LAURAはシャイニーハーツ")
    assert(getCard(SMILE).family.includes("衣装") && getCard(SMILE).team?.includes("シャイニーハーツ") === true, "SMILEは衣装でシャイニーハーツ")
    assert(getCard(QUEEN).family.includes("衣装") && getCard(QUEEN).team?.includes("アブソリューツ") === true, "QUEENは衣装でアブソリューツ")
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F26 動く: Lv2 のローラが、手札のシャイニーハーツの別名の衣装をオンステージで召喚する ===")
{
    const s = game("f26-team-pick")
    const me = put(s, "p1", LAURA, 3) // Lv2
    s.players.p1.hand = [SMILE]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-004-e2" }) === null, "Lv2では別名の衣装でも使える")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === SMILE)
    assert(summoned !== undefined, "別名の衣装が召喚された")
    assert(summoned?.summonedBy === "onstage", "召喚経路はオンステージ")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === LAURA, "使ったスピリットがデッキの一番下にある")
    assert(s.players.p1.hand.length === 1, "1枚引いた")
}

console.log("=== F26 動かない: アブソリューツの衣装は候補に出ず、Lv1 では別名を呼べない ===")
{
    const s = game("f26-wrong-team")
    const me = put(s, "p1", LAURA, 3) // Lv2
    s.players.p1.hand = [QUEEN] // 衣装だがアブソリューツ
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-004-e2" }) !== null, "チームが違う衣装だけでは使えない")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "戻されない")

    const s2 = game("f26-level1")
    const me2 = put(s2, "p1", LAURA, 1) // Lv1
    s2.players.p1.hand = [SMILE]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC18-004-e1" }) !== null, "Lv1では別名の衣装を呼べない")
    s2.players.p1.hand = [TIGER]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC18-004-e1" }) === null, "Lv1ではローラ・ビャクランの衣装を呼べる")
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === TIGER), "衣装が召喚された")
}

console.log("=== N2 動く: バックステージを疲労させるとスピリットが残り、召喚とドローは行われ、そのあとアタックできる ===")
{
    const s = game("n2-substitute")
    const me = put(s, "p1", ROSE, 1)
    const nexus = putNexus(s, "p1", BACKSTAGE, 0)
    s.players.p1.hand = [QUEEN]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-010-e1" }) === null, "オンステージを使う")
    assert(nexus.isRested, "バックステージが疲労した")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "スピリットはフィールドに残った")
    assert(!me.isRested, "残ったスピリットは回復状態のまま")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === QUEEN), "衣装が召喚された")
    assert(s.players.p1.hand.length === 3, "010-3 で3枚引いた")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] !== ROSE, "デッキの下に戻っていない")
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "そのあとアタックできる（確定規則180行目）")
}

console.log("=== N2 動かない: バックステージが疲労状態なら聞かれず、スピリットはデッキの下に戻る ===")
{
    const s = game("n2-nexus-rested")
    const me = put(s, "p1", ROSE, 1)
    const nexus = putNexus(s, "p1", BACKSTAGE, 0)
    nexus.isRested = true
    s.players.p1.hand = [QUEEN]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-010-e1" }) === null, "オンステージを使う")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "スピリットはフィールドに残らない")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ROSE, "デッキの一番下に戻った")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === QUEEN), "衣装が召喚された")
}

console.log("=== N2 対話: 断ればデッキの下に戻り、疲労させる側を選べば残る ===")
{
    const s = game("n2-interactive-decline", true)
    const me = put(s, "p1", ROSE, 1)
    const nexus = putNexus(s, "p1", BACKSTAGE, 0)
    s.players.p1.hand = [QUEEN]
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-010-e1" }) === null, "オンステージを使う")
    assert(s.pendingChoice?.kind === "option", "代えるかどうか聞かれる")
    assert(act(s, "p1", { type: "resolveChoice", option: "デッキの下に戻す" }) === null, "断る")
    answerCoreLevel(s, "p1")
    assert(!nexus.isRested, "バックステージは疲労しない")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ROSE, "デッキの一番下に戻った")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === QUEEN), "衣装が召喚された")

    const s2 = game("n2-interactive-accept", true)
    const me2 = put(s2, "p1", ROSE, 1)
    const nexus2 = putNexus(s2, "p1", BACKSTAGE, 0)
    s2.players.p1.hand = [QUEEN]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC18-010-e1" }) === null, "オンステージを使う")
    assert(s2.pendingChoice?.kind === "option", "代えるかどうか聞かれる")
    const option = s2.pendingChoice?.options?.find((o) => o.includes("疲労させて"))
    assert(option !== undefined, "疲労させる選択肢がある")
    assert(act(s2, "p1", { type: "resolveChoice", option: option! }) === null, "疲労させる側を選ぶ")
    answerCoreLevel(s2, "p1")
    assert(nexus2.isRested, "バックステージが疲労した")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === me2.instanceId), "スピリットはフィールドに残った")
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === QUEEN), "衣装が召喚された")
}

console.log("=== 013-3: Lv3 でアブソリューツが相手のスピリットにブロックされたら回復する（fieldEvent の場面） ===")
{
    const s = game("bsc18-013-blocked")
    put(s, "p1", "BSC18-013", 5) // Lv3
    const attacker = put(s, "p1", QUEEN, 1) // アブソリューツ
    const blocker = put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アブソリューツでアタック")
    assert(attacker.isRested, "アタックで疲労した")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手のスピリットがブロック")
    assert(!attacker.isRested, "ブロックされたので回復した")
}

console.log("=== 040-2: 自分のスピリットがマイユニットを発揮したらギャラクシーエキスポにコア1個（fieldEvent の場面） ===")
{
    const s = game("bsc18-040-myunit")
    s.phase = "main"
    const expo = putNexus(s, "p1", "BSC18-040", 0)
    const ran = put(s, "p1", SMILE, 1) // マイユニット：1
    put(s, "p1", "BSC18-016", 1) // 並べる詩姫
    put(s, "p2", VANILLA, 1) // 破壊できる相手
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ran.instanceId }) === null, "マイユニット持ちでアタック")
    assert(expo.cores === 1, "ギャラクシーエキスポにボイドからコア1個が置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part1338）")
