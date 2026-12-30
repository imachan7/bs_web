// smoke パート2339（BS50-010 龍星皇メテオヴルムX：煌臨元の無償召喚＋このターンの間【煌臨中】扱い。docs/design/REST_PARTS_gw11.md・Q7904〜Q7907）
import { instIsKourin } from "../../shared/rules/kourin"
import {
    assert,
    createGame,
    endTurn,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const METEOR_X = "BS50-010" // 龍星皇メテオヴルムX（赤・コスト7・Lv1(1) / Lv2(3) / Lv3(4)）
const SEVEN_SWORD = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・《煌臨：コスト4以上》・煌臨時BP7000以下破壊・Lv2-3【煌臨中】バウンス耐性）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・フラッシュ：相手のスピリット1体を手札に戻す）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(METEOR_X).name === "龍星皇メテオヴルムX" && getCard(METEOR_X).cost === 7, "METEOR_Xはコスト7のスピリット")
    assert(getCard(SEVEN_SWORD).name === "煌刃皇セブンソードタイガー" && getCard(SEVEN_SWORD).type === "spirit", "SEVEN_SWORDは煌刃皇セブンソードタイガー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(DREAM_RIBBON).name === "ドリームリボン" && getCard(DREAM_RIBBON).type === "magic", "DREAM_RIBBONはドリームリボン")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 対話あり：召喚するかを煌臨時より先に選び（Q7904）、召喚後も煌臨時発揮（Q7905）・ターン中は【煌臨中】扱い（Q7906）・次ターンは外れる ===")
{
    const s = game("kourin-origin-summon-counts-as-kourin", true)
    const me = putOnField(s, "p1", METEOR_X, 3) // Lv2（通常コア3、ソウルコアはリザーブ）
    const atk = putOnField(s, "p1", VANILLA, 1)
    const oppSp = putOnField(s, "p2", VANILLA, 1) // 煌臨時破壊の対象
    s.players.p1.hand = [SEVEN_SWORD]
    s.players.p2.hand = [DREAM_RIBBON]

    // 自分のアタックステップでアタック宣言 → 相手フラッシュパス → 自分フラッシュで《煌臨》
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }) === null, "メテオヴルムXに煌臨")

    // Q7904：『煌臨時』より先に、煌臨元になった BS50-010 を召喚するかの選択が出る
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("召喚する") === true, "煌臨時より先に召喚確認が出る（Q7904）")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "この時点では煌臨時破壊はまだ起きていない")

    // 「召喚する」を選択 → コア配置選択（1個以上）
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚するを選ぶ")
    // 召喚コア配置・煌臨時（BP7000以下破壊＋トラッシュコア回収）の選択を消化
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, `対象選択: ${pc.prompt}`)
        } else if (pc.kind === "option") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, `選択肢: ${pc.prompt}`)
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, `選択を確定: ${pc.prompt}`)
        }
    }

    // BS50-010 が場に召喚され、重ねた BS40-009 の煌臨元カードは 0 枚だが【煌臨中】扱い
    assert(s.players.p1.field.spirits.some((x) => x.cardId === METEOR_X), "BS50-010 が煌臨元から無償召喚された")
    assert(me.cardId === SEVEN_SWORD && (me.kourinOrigins?.length ?? 0) === 0, "煌臨元カードは無くなった")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "煌臨元が無くなっても『煌臨時』効果は発揮した（Q7905）")
    assert(instIsKourin(me), "召喚後もこのターンの間は【煌臨中】として扱う（Q7906）")

    // Q7906：BS40-009 Lv2 の【煌臨中】バウンス耐性が働き、相手のドリームリボンで選んでも手札に戻らない
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がドリームリボンを使用")
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(me.instanceId), "BS40-009 を対象に選ぶ")
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: me.instanceId }) === null, "BS40-009 を選ぶ")
    }
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "【煌臨中】耐性により BS40-009 は手札に戻らず場に残る（Q7906）")

    // 次のターンには【煌臨中】扱いが外れる
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 pass")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")
    endTurn(s)
    assert(!instIsKourin(me), "次のターンには【煌臨中】として扱わない")
    // 次ターンに相手がドリームリボンで戻せることも確認
    s.phase = "attack"
    s.players.p2.hand = [DREAM_RIBBON]
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "次ターンに相手がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 pass")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "次ターンにドリームリボンを使用")
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(me.instanceId), "次ターンは【煌臨中】が切れてバウンス対象になる")
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: me.instanceId }) === null, "BS40-009 を手札に戻す")
    }
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "次ターンはバウンスされた")
}

console.log("=== 2. 召喚しないを選べば煌臨元が残り、timedCountsAsKourin は付かない ===")
{
    const s = game("kourin-origin-decline", true)
    const me = putOnField(s, "p1", METEOR_X, 3)
    const atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }) === null, "煌臨")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("召喚しない") === true, "召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "召喚しないを選ぶ")

    assert(!s.players.p1.field.spirits.some((x) => x.cardId === METEOR_X), "BS50-010 は召喚されない")
    assert(me.kourinOrigins?.includes(METEOR_X) === true, "煌臨元として残っている")
    assert(me.timedCountsAsKourin !== true, "召喚していないので timedCountsAsKourin は付かない")
    assert(instIsKourin(me), "煌臨元が残っているので今までどおり【煌臨中】")
}

console.log("=== 3. Q7907：[ソウルコア]1個＋通常コア2個でLv2のとき、ソウルコアを置いてLv1になったら発揮できない ===")
{
    const s = game("kourin-origin-q7907", false)
    // BS50-010 にコア3個（うちソウルコア1個＋通常コア2個＝Lv2）。ソウルコアをトラッシュに置くとコア2個＝Lv1
    const me = putOnField(s, "p1", METEOR_X, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    const atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 pass")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }) === null, "自身のソウルコアを置いて煌臨")

    assert(!s.players.p1.field.spirits.some((x) => x.cardId === METEOR_X), "Q7907：Lv2でなくなったらBS50-010は召喚できない")
    assert(me.kourinOrigins?.includes(METEOR_X) === true, "BS50-010は煌臨元のまま残る")
    assert(me.timedCountsAsKourin !== true, "timedCountsAsKourin は付かない")
}

console.log("=== 4. 相手のアタックステップでは発揮しない ===")
{
    const s = game("kourin-origin-opp-attack-step", false)
    const me = putOnField(s, "p1", METEOR_X, 3) // Lv2
    s.turnPlayer = "p2"
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手がアタック宣言")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId }) === null, "相手のアタックステップに煌臨")

    assert(!s.players.p1.field.spirits.some((x) => x.cardId === METEOR_X), "相手のアタックステップでは召喚されない")
    assert(me.kourinOrigins?.includes(METEOR_X) === true, "BS50-010は煌臨元のまま残る")
}

console.log("すべてのチェックに合格しました 🎉（part2339）")
