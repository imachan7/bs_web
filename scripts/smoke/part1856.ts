// smoke パート1856（BS40 u18・u19：SD37・SD38 ほか14枚。docs/design/KOURIN.md）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    destroySpirit,
    fireStepTriggers,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    effectiveBp,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const YELLOW3 = "BS02-059" // ロム（黄・コスト3・BP3000）
const GREEN1 = "BS01-051" // フライングミラージュ（緑・コスト1・BP2000）
const BRAVE_R = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・合体BP+2000）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    else s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function advanceToPhase(s: GameState, target: string): void {
    let guard = 0
    while (s.phase !== target && guard < 12) {
        const err = handleAction(s, s.turnPlayer, { type: "nextPhase" })
        assert(err === null, `nextPhase失敗: ${err}`)
        guard++
    }
    assert(s.phase === target, `フェーズ ${target}（現在: ${s.phase}）`)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS40-053").name === "煌天使レジエル" && getCard(YELLOW3).colors.includes("yellow") && getCard(YELLOW3).cost === 3, "BS40-053と黄コスト3")
    assert(getCard("SD37-005").family.includes("皇獣") && getCard("SD38-011").type === "nexus", "SD37-005・SD38-011")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA")
}

console.log("=== 1. BS40-053 煌天使レジエル（煌臨・煌臨時・Lv3フラッシュ） ===")
{
    const s = game("c053")
    enableSoulCore(s, { zone: "reserve" })
    advanceToPhase(s, "attack")
    const host = put(s, "p1", YELLOW3, 3)
    const opp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", "BS24-058", 1)
    s.players.p1.hand = ["BS40-053"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ホストでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "黄コスト3へ煌臨")
    assert(host.cardId === "BS40-053", "レジエルに重なった")
    assert(s.timedEffects.some((r) => JSON.stringify(r).includes("cantAttack")), "煌臨時：相手スピリットすべてアタック不可の期間効果が置かれた")
    // Lv3（コア3）フラッシュ：手札破棄で相手1体BP-7000→BP0破壊
    s.players.p1.hand = [VANILLA]
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パスで優先権が戻る")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS40-053-e3" })
    assert(err === null, `Lv3フラッシュ発動: ${err}`)
    assert(s.players.p1.trashCards.includes(VANILLA), "手札1枚破棄した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "BP0になった相手スピリットが破壊された")

    // 動かない場面: 黄でない／コスト3未満には煌臨できない
    const s2 = game("c053-no")
    enableSoulCore(s2, { zone: "reserve" })
    advanceToPhase(s2, "attack")
    const red = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = ["BS40-053"]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: red.instanceId }) === null, "赤でアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red.instanceId }) !== null, "赤コスト1には煌臨できない")
}

console.log("=== 2. SD37-001・SD37-003（アタック時ドロー・指定アタック） ===")
{
    const s = game("sd37-001")
    advanceToPhase(s, "attack")
    const a = put(s, "p1", "SD37-001", 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: a.instanceId }) === null, "SD37-001アタック")
    assert(s.players.p1.hand.length === 1, "アタック時1枚ドロー")

    const s2 = game("sd37-003")
    advanceToPhase(s2, "attack")
    const b = put(s2, "p1", "SD37-003", 3) // Lv2
    const opp = put(s2, "p2", VANILLA, 1)
    opp.isRested = true
    assert(handleAction(s2, "p1", { type: "attack", instanceId: b.instanceId, targetSpiritInstanceId: opp.instanceId }) === null, "Lv2で疲労状態の相手を指定アタック")
    assert(s2.players.p1.hand.length === 1, "アタック時1枚ドロー")

    // 動かない場面: Lv1では指定アタックできない
    const s3 = game("sd37-003-lv1")
    advanceToPhase(s3, "attack")
    const c = put(s3, "p1", "SD37-003", 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: c.instanceId, targetSpiritInstanceId: opp3.instanceId }) !== null, "Lv1では指定アタック不可")
}

console.log("=== 3. SD37-004（召喚時BP5000以下破壊） ===")
{
    const s = game("sd37-004")
    advanceToPhase(s, "main")
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", "BS40-053", 3) // BP10000
    s.players.p1.hand = ["SD37-004"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD37-004召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === small.instanceId), "BP5000以下が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === big.instanceId), "BP10000は破壊されない")
}

console.log("=== 4. SD37-005 煌炎狐サンビフォックス（煌臨・煌臨時3体破壊＋ドロー） ===")
{
    const s = game("sd37-005")
    enableSoulCore(s, { zone: "reserve" })
    advanceToPhase(s, "attack")
    const host = put(s, "p1", "SD37-001", 1) // 皇獣
    put(s, "p2", VANILLA, 1)
    put(s, "p2", GREEN1, 1)
    const big = put(s, "p2", "BS40-053", 3)
    s.players.p1.hand = ["SD37-005"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "皇獣でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "皇獣へ煌臨")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === big.instanceId, "BP5000以下2体が破壊されBP10000だけ残る")
    assert(s.players.p1.hand.length === 3, "破壊した2体ぶん2枚ドロー＋アタック時ドロー1枚")
}

console.log("=== 5. SD37-013 レッドライトニング（合体ブレイヴ破壊→BP6000以下破壊） ===")
{
    const s = game("sd37-013")
    advanceToPhase(s, "main")
    const host = put(s, "p2", "SD37-003", 3) // Lv2 BP5000、合体で7000
    const brave = createInstance(BRAVE_R, s.turn, 0)
    brave.braveCombined = true
    s.players.p2.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", host) === 7000, "合体中BP7000")
    s.players.p1.hand = ["SD37-013"]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "レッドライトニング使用")
    assert(s.players.p2.trashCards.includes(BRAVE_R), "合体ブレイヴが破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === host.instanceId), "BP6000以下になったホストも破壊された（Q26627）")

    // 合体ブレイヴが無くても後段は行う（Q26628）
    const s2 = game("sd37-013-no-brave")
    advanceToPhase(s2, "main")
    const small = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = ["SD37-013"]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ブレイヴ無しでも使用できる")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === small.instanceId), "後段でBP6000以下が破壊された")
}

console.log("=== 6. SD38-002（召喚時コア・破壊時疲労） ===")
{
    const s = game("sd38-002")
    advanceToPhase(s, "main")
    const reserveBefore = s.players.p1.reserve
    s.players.p1.hand = ["SD38-002"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD38-002召喚")
    assert(s.players.p1.reserve === reserveBefore - 3, "召喚コスト3＋維持コア1-ボイドから1個で差し引き-3")
    const self = s.players.p1.field.spirits.find((sp) => sp.cardId === "SD38-002")!
    self.cores = 3 // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", self.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(opp.isRested, "相手による破壊時に相手スピリット1体が疲労した")
}

console.log("=== 7. SD38-003（破壊時オープン召喚・エンド回復） ===")
{
    const s = game("sd38-003")
    advanceToPhase(s, "main")
    const self = put(s, "p1", "SD38-003", 1)
    s.players.p1.deck = [VANILLA, GREEN1, ...s.players.p1.deck]
    destroySpirit(s, "p1", self.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "オープンしたスピリットが無償召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN1), "コスト合計5まで2体目も召喚された")

    const s2 = game("sd38-003-end")
    const self2 = put(s2, "p1", "SD38-003", 3) // Lv2
    self2.isRested = true
    advanceToPhase(s2, "attack")
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "ターン終了でエンドステップを通る")
    assert((self2.isRested as boolean) === false, "自分のエンドステップで回復する")
}

console.log("=== 8. SD38-004（召喚時相手が疲労・アタック時疲労） ===")
{
    const s = game("sd38-004")
    advanceToPhase(s, "main")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["SD38-004"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD38-004召喚")
    assert(opp.isRested, "相手のスピリット1体が疲労した")

    const s2 = game("sd38-004-atk")
    advanceToPhase(s2, "attack")
    const a = put(s2, "p1", "SD38-004", 3) // Lv2
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: a.instanceId }) === null, "Lv2アタック")
    assert(opp2.isRested, "アタック時に相手1体が疲労した")
}

console.log("=== 9. SD38-005（神速・アタック時バウンス） ===")
{
    const s = game("sd38-005")
    advanceToPhase(s, "attack")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = ["SD38-005"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "フラッシュで神速召喚できる")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === "SD38-005"), "神速で場に出た")

    const s2 = game("sd38-005-atk")
    advanceToPhase(s2, "attack")
    const a = put(s2, "p1", "SD38-005", 3) // Lv2
    const opp = put(s2, "p2", VANILLA, 1)
    opp.isRested = true
    assert(handleAction(s2, "p1", { type: "attack", instanceId: a.instanceId }) === null, "Lv2アタック")
    assert(s2.players.p2.hand.includes(VANILLA), "疲労状態の相手1体が手札に戻った")
}

console.log("=== 10. SD38-007（相手効果破壊で残る・アタック時コア） ===")
{
    const s = game("sd38-007")
    advanceToPhase(s, "main")
    const self = put(s, "p1", "SD38-007", 2)
    self.isRested = true
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === self.instanceId), "相手の効果で破壊されても場に残る")
    assert(self.isRested, "同じ状態（疲労）のまま残る")

    const s2 = game("sd38-007-atk")
    advanceToPhase(s2, "attack")
    const a = put(s2, "p1", "SD38-007", 2) // Lv2
    assert(handleAction(s2, "p1", { type: "attack", instanceId: a.instanceId }) === null, "Lv2アタック")
    assert(a.cores === 3, "ボイドからコア1個が自身に置かれた")
}

console.log("=== 11. SD38-008 煌翼鳥グリューゲル（煌臨・煌臨時・バトル勝利ライフ） ===")
{
    const s = game("sd38-008")
    enableSoulCore(s, { zone: "reserve" })
    advanceToPhase(s, "attack")
    const host = put(s, "p1", "SD38-004", 2) // コスト4・Lv2 BP6000
    host.isRested = true
    s.players.p1.hand = ["SD38-008"]
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "コスト3以上へ煌臨")
    assert(host.cardId === "SD38-008" && (host.isRested as boolean) === false, "煌臨時に回復した")
    assert(effectiveBp(s, "p1", host) === 12000, "煌臨時BP+5000（Lv1 BP7000+5000）")

    const s2 = game("sd38-008-win")
    advanceToPhase(s2, "attack")
    const a = put(s2, "p1", "SD38-008", 3) // Lv2 BP10000
    const opp = put(s2, "p2", VANILLA, 1)
    const lifeBefore = s2.players.p2.life
    assert(handleAction(s2, "p1", { type: "attack", instanceId: a.instanceId }) === null, "Lv2アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: opp.instanceId }) === null, "相手がブロック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(s2.players.p2.life === lifeBefore - 1, "BP比べで相手だけ破壊しライフのコア1個がトラッシュへ")
}

console.log("=== 12. SD38-009 酋鳥タイランバード（バースト・召喚時オープン＋残る効果） ===")
{
    const s = game("sd38-009-burst")
    advanceToPhase(s, "main")
    placeBurst(s, "p1", "SD38-009")
    const mine = put(s, "p1", VANILLA, 1)
    const src = put(s, "p2", GREEN1, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "SD38-009"), "相手による破壊後バーストで無償召喚された")

    const s2 = game("sd38-009-summon")
    advanceToPhase(s2, "main")
    s2.players.p1.deck = [GREEN1, VANILLA, GREEN1, ...s2.players.p1.deck]
    s2.players.p1.hand = ["SD38-009"]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD38-009召喚")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === GREEN1), "緑のスピリットが無償召喚された")
    assert(s2.players.p1.deck[0] === VANILLA, "残ったカードはデッキの上に戻る")
    // このターンの間、自分のスピリットが相手によって破壊されたら手札に戻る
    const green = s2.players.p1.field.spirits.find((sp) => sp.cardId === GREEN1)!
    destroySpirit(s2, "p1", green.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.hand.includes(GREEN1), "相手によって破壊された自分のスピリットが手札に戻った")
    assert(green !== undefined, "対象がいた")
}

console.log("=== 13. SD38-011 不死鳥の尾羽（コアステップドロー・爪鳥を残す） ===")
{
    const s = game("sd38-011-core")
    put(s, "p1", "SD38-011", 0)
    put(s, "p1", "SD38-011", 0)
    const reserveBefore = s.players.p1.reserve
    fireStepTriggers(s, "core")
    assert(s.players.p1.hand.length === 1, "重複しないので2つあっても1枚だけドロー（Q24216）")
    assert(s.players.p1.reserve === reserveBefore, "コアステップのコアは置かれない")

    const s2 = game("sd38-011-revive")
    advanceToPhase(s2, "attack")
    // 相手のアタックステップにするためターンを相手へ
    const nexus = put(s2, "p2", "SD38-011", 1) // Lv2
    const bird = put(s2, "p2", "SD38-002", 1) // 爪鳥
    const src = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === bird.instanceId), "爪鳥が疲労状態で場に残った")
    assert(bird.isRested, "残った爪鳥は疲労状態")
    assert(nexus.isRested, "ネクサスを疲労させて払った")
}

console.log("すべてのチェックに合格しました 🎉（part1856）")
