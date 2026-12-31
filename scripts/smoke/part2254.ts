// smoke パート2254（CB09-018・020・033・XX01 と不足部品 F0911-5・6・8・26）
import {
    assert,
    cardHasColor,
    createGame,
    createInstance,
    declareBlock,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { Color } from "../../server/src/type"
import { handAbilityEffectiveCost } from "../../shared/cost"
import { destroySpirit } from "../../server/src/logic/removal"

const KICK = "CB09-018" // 仮面ライダーキックホッパー（赤・コスト6）
const PUNCH = "CB09-019" // 仮面ライダーパンチホッパー（赤・コスト6・仮面・名前に「パンチ」）
const WOZ_GINGA = "CB09-020" // 仮面ライダーウォズギンガファイナリー（赤・コスト6）
const WOZ_HOST = "CB08-X01" // 仮面ライダーウォズ（赤・コスト6・仮面・名前に「ウォズ」）
const WOZ_COST7 = "CB08-012" // 仮面ライダーウォズ フューチャーリング キカイ（赤・コスト7・仮面）
const SCORPION = "CB09-033" // スコーピオン・ゾディアーツ（紫・コスト3）
const KIWAMI = "CB09-XX01" // 仮面ライダー鎧武 極アームズ（6色・コスト10）
const STEFANOS = "BS47-045" // 鋼鉄聖機士ステファノス（白・コスト5・Lv1 BP4000・機人）
const BEELZE = "BS04-X14" // 魔界七将ベルゼビート（相手スピリット破壊時1ドロー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・Lv1 BP1000）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KICK).name === "仮面ライダーキックホッパー" && getCard(KICK).type === "spirit", "KICKはCB09-018")
    assert(getCard(PUNCH).name === "仮面ライダーパンチホッパー" && getCard(PUNCH).cost === 6, "PUNCHはCB09-019")
    assert(getCard(WOZ_GINGA).name === "仮面ライダーウォズギンガファイナリー" && getCard(WOZ_GINGA).type === "spirit", "WOZ_GINGAはCB09-020")
    assert(getCard(WOZ_HOST).name === "仮面ライダーウォズ" && getCard(WOZ_HOST).cost === 6, "WOZ_HOSTはCB08-X01")
    assert(getCard(WOZ_COST7).name === "仮面ライダーウォズ フューチャーリング キカイ" && getCard(WOZ_COST7).cost === 7, "WOZ_COST7はCB08-012")
    assert(getCard(SCORPION).name === "スコーピオン・ゾディアーツ" && getCard(SCORPION).type === "spirit", "SCORPIONはCB09-033")
    assert(getCard(KIWAMI).name === "仮面ライダー鎧武 極アームズ" && getCard(KIWAMI).cost === 10, "KIWAMIはCB09-XX01")
    assert(getCard(STEFANOS).name === "鋼鉄聖機士ステファノス" && getCard(STEFANOS).type === "spirit", "STEFANOSはBS47-045")
    assert(getCard(NEXUS).name === "古龍の縄張り" && getCard(NEXUS).type === "nexus", "NEXUSはBS01-101")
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

function enterAttackFlash(s: GameState, attackerId: string): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
}

console.log("=== 1. CB09-018（F0911-5：同じ対象を重ねて選べる同時繰り返し破壊・Q13680） ===")
{
    // 1a: 相手スピリット1体だけでも5回分その1体を選んで破壊＋入れ替え
    const s = game("cb09-018-one", true)
    const punch = put(s, "p1", PUNCH, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KICK]
    enterAttackFlash(s, punch.instanceId)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-018-e1" }) === null, "018 チェンジ使用")
    // 入れ替え選択（punch を選ぶ）
    assert(s.pendingChoice !== null, "入れ替え確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: punch.instanceId }) === null, "パンチホッパーと入れ替え")
    assert(s.pendingChoice === null, "処理完了")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "相手1体が破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KICK && !x.isRested), "キックホッパーが回復状態で入れ替わった")

    // 1b: 対話ありで2体に3回と2回選び、ステファノス（Q13680）の耐性確認は1回だけ＆払えば破壊されない
    const s2 = game("cb09-018-q13680", true)
    const punch2 = put(s2, "p1", PUNCH, 1)
    const stef = put(s2, "p2", STEFANOS, 1)
    const oppV = put(s2, "p2", VANILLA, 1)
    s2.players.p2.tegamoto = [STEFANOS] // 機人カードを手元に置く
    s2.players.p1.hand = [KICK]
    enterAttackFlash(s2, punch2.instanceId)
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-018-e1" }) === null, "018 チェンジ使用(Q13680)")
    const pickOrder = [stef.instanceId, stef.instanceId, stef.instanceId, oppV.instanceId, oppV.instanceId]
    for (let i = 0; i < 5; i++) {
        assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target", `${i + 1}/5回目の対象選択が出る`)
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: pickOrder[i]! }) === null, `${i + 1}/5回目の選択`)
    }
    // ステファノスの「その効果を受けない」確認が1回だけ出る
    let stefPrompts = 0
    let guard = 0
    while (s2.pendingChoice !== null && guard++ < 20) {
        if (s2.pendingChoice.pid === "p2") {
            stefPrompts++
            if (s2.pendingChoice.kind === "option") {
                const yesKey = s2.pendingChoice.options?.[0]
                assert(yesKey !== undefined, "耐性確認の選択肢がある")
                assert(handleAction(s2, "p2", { type: "resolveChoice", option: yesKey! }) === null, "ステファノス耐性を発動")
            } else if (s2.pendingChoice.kind === "card") {
                assert(handleAction(s2, "p2", { type: "resolveChoice", cardIndex: 0 }) === null, "手元の機人を手札へ戻す")
            } else {
                assert(false, `予期しない p2 choice: ${s2.pendingChoice.kind}`)
                break
            }
        } else {
            // 入れ替え選択（スキップして破棄）
            assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "入れ替えスキップ")
        }
    }
    assert(s2.pendingChoice === null, "1b 選択完了")
    assert(stefPrompts === 1 && s2.players.p2.tegamoto.length === 0, `ステファノスの耐性は1回だけ支払われた（確認回数=${stefPrompts}）`)
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === stef.instanceId), "ステファノスは3回選ばれていても破壊されない（Q13680）")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppV.instanceId), "ロクケラトプスは破壊された")

    // 1c: 動かない場面：「ザビー」/「パンチ」がいないときは1回だけ破壊
    const s3 = game("cb09-018-no-ally", false)
    const atk = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [KICK]
    enterAttackFlash(s3, atk.instanceId)
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-018-e1" }) === null, "ザビー/パンチなしでチェンジ使用")
    assert(s3.players.p2.field.spirits.length === 1, "ザビー/パンチ不在なら破壊は1体だけ")
}

console.log("=== 2. CB09-020（F0911-6：simultaneous にスピリット/ネクサス1つ破壊＋煌臨/バトル終了） ===")
{
    // 2a: 「ウォズ」に煌臨（対話あり）。1文目でスピリット、2文目でネクサスを先に全部選んで同時破壊
    const s = game("cb09-020-kourin-nexus", true)
    const woz = put(s, "p1", WOZ_HOST, 3)
    s.players.p1.soulCore = { zone: "reserve" }
    const oppS1 = put(s, "p2", VANILLA, 1)
    const oppS2 = put(s, "p2", VANILLA, 1)
    const oppN1 = putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [WOZ_GINGA]
    enterAttackFlash(s, woz.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: woz.instanceId }) === null, "ウォズに煌臨")
    // 1文目の対象選択（oppS1）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1文目の対象選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppS1.instanceId }) === null, "1文目でoppS1を選ぶ")
    // まだ破壊されていない（対象を先に全部決める）
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppS1.instanceId), "2文目の選択前はまだ破壊されていない")
    // 2文目の対象選択（oppS2 と oppN1 が候補にある）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2文目の対象選択")
    assert(
        s.pendingChoice!.candidates.includes(oppS2.instanceId) && s.pendingChoice!.candidates.includes(oppN1.instanceId),
        "2文目の候補に相手スピリットとネクサスの両方が入る",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppN1.instanceId }) === null, "2文目でネクサスを選ぶ")
    assert(s.pendingChoice === null, "同時破壊完了")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppS1.instanceId), "oppS1が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppS2.instanceId), "選んでいないoppS2は残る")
    assert(s.players.p2.field.nexuses.length === 0, "選んだネクサスが同時破壊された")

    // 2a-2: 2体のスピリットを同時破壊したとき「破壊したとき」誘発（ベルゼビート）が1回にまとまる
    const sSim = game("cb09-020-sim-trigger", false)
    const wozSim = put(sSim, "p1", WOZ_HOST, 3)
    put(sSim, "p1", BEELZE, 1)
    sSim.players.p1.soulCore = { zone: "reserve" }
    put(sSim, "p2", VANILLA, 1)
    put(sSim, "p2", VANILLA, 1)
    sSim.players.p1.hand = [WOZ_GINGA]
    const handBefore = sSim.players.p1.hand.length
    enterAttackFlash(sSim, wozSim.instanceId)
    assert(handleAction(sSim, "p1", { type: "kourin", handIndex: 0, targetInstanceId: wozSim.instanceId }) === null, "ウォズに煌臨(同時誘発)")
    assert(sSim.players.p2.field.spirits.length === 0, "相手スピリット2体が同時に破壊された")
    // 手札は煌臨で-1、ベルゼビートの1回誘発で+1 → handBefore と同じ
    assert(sSim.players.p1.hand.length === handBefore, "破壊したときの誘発が1回の出来事としてまとまり1枚だけドロー")

    // 2b: 1文目の対象（BP10000以下）がいなくても、2文目（ネクサス破壊）は出る
    const sNoFirst = game("cb09-020-no-first", false)
    const wozNf = put(sNoFirst, "p1", WOZ_HOST, 3)
    sNoFirst.players.p1.soulCore = { zone: "reserve" }
    put(sNoFirst, "p2", KIWAMI, 3) // Lv2 BP15000（BP10000超）
    putNexus(sNoFirst, "p2", NEXUS, 0)
    sNoFirst.players.p1.hand = [WOZ_GINGA]
    enterAttackFlash(sNoFirst, wozNf.instanceId)
    assert(handleAction(sNoFirst, "p1", { type: "kourin", handIndex: 0, targetInstanceId: wozNf.instanceId }) === null, "1文目対象なしで煌臨")
    // 非対話ではスピリット優先なので高BPスピリット（KIWAMI）が2文目で破壊される
    assert(sNoFirst.players.p2.field.spirits.length === 0, "1文目の対象がいなくても2文目で高BPスピリットを破壊できた")

    // 2c: 動かない場面：通常召喚（e2a）・「ウォズ」以外への煌臨では2文目が出ない
    const sSummon = game("cb09-020-summon", false)
    put(sSummon, "p2", VANILLA, 1)
    putNexus(sSummon, "p2", NEXUS, 0)
    sSummon.players.p1.hand = [WOZ_GINGA]
    assert(handleAction(sSummon, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "020を通常召喚(e2a)")
    assert(sSummon.players.p2.field.spirits.length === 0, "通常召喚で1文目は発揮")
    assert(sSummon.players.p2.field.nexuses.length === 1, "通常召喚では2文目は出ない")

    const sNonWoz = game("cb09-020-non-woz", false)
    const nonWoz = put(sNonWoz, "p1", PUNCH, 3)
    sNonWoz.players.p1.soulCore = { zone: "reserve" }
    put(sNonWoz, "p2", VANILLA, 1)
    putNexus(sNonWoz, "p2", NEXUS, 0)
    sNonWoz.players.p1.hand = [WOZ_GINGA]
    enterAttackFlash(sNonWoz, nonWoz.instanceId)
    assert(handleAction(sNonWoz, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonWoz.instanceId }) === null, "ウォズ以外へ煌臨")
    assert(sNonWoz.players.p2.field.spirits.length === 0, "1文目は発揮")
    assert(sNonWoz.players.p2.field.nexuses.length === 1, "ウォズ以外への煌臨では2文目が出ない")

    // 2d: e3 バトル終了時ライフ減少（重複しない）＆条件外では出ない
    const sBattle = game("cb09-020-e3", false)
    const g1 = put(sBattle, "p1", WOZ_GINGA, 3) // Lv2
    put(sBattle, "p1", WOZ_GINGA, 3) // 2体目 Lv2
    const oppLifeBefore = sBattle.players.p2.life
    assert(handleAction(sBattle, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sBattle, "p1", { type: "attack", instanceId: g1.instanceId }) === null, "ウォズギンガでアタック")
    assert(handleAction(sBattle, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBattle, "p1", { type: "pass" }) === null, "p1パス")
    takeLifeAndResolve(sBattle, "p2")
    // アタックのライフ1点 + e3の1点（重複しないので2体いても1点）= 合計2点減少
    assert(sBattle.players.p2.life === oppLifeBefore - 2, `e3は重複せず1点のみ減少（期待${oppLifeBefore - 2}、実測${sBattle.players.p2.life}）`)

    // 条件外（コスト1のバニラ）のバトル終了では e3 は出ない
    const sBattleNo = game("cb09-020-e3-no", false)
    put(sBattleNo, "p1", WOZ_GINGA, 3)
    const vAtk = put(sBattleNo, "p1", VANILLA, 1)
    const lifeBeforeNo = sBattleNo.players.p2.life
    assert(handleAction(sBattleNo, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sBattleNo, "p1", { type: "attack", instanceId: vAtk.instanceId }) === null, "バニラでアタック")
    assert(handleAction(sBattleNo, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBattleNo, "p1", { type: "pass" }) === null, "p1パス")
    takeLifeAndResolve(sBattleNo, "p2")
    assert(sBattleNo.players.p2.life === lifeBeforeNo - 1, "条件外スピリットのバトル終了ではe3は出ない")
}

console.log("=== 3. CB09-033（F0911-8：相手による消滅/破壊時に1ドロー＋自身をゲームから除外） ===")
{
    // 3a: e1 召喚時1ドロー
    const sSummon = game("cb09-033-summon", false)
    sSummon.players.p1.hand = [SCORPION]
    assert(handleAction(sSummon, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "033を召喚")
    assert(sSummon.players.p1.hand.length === 1, "召喚時効果で1枚ドロー")

    // 3b-1: e2a 相手の効果による破壊時 → 1ドロー＆除外（トラッシュには無い・両者に見える Q13711）
    const sDest = game("cb09-033-destroy-effect", false)
    const sc = put(sDest, "p1", SCORPION, 1)
    const handBefore = sDest.players.p1.hand.length
    destroySpirit(sDest, "p1", sc.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p2" })
    assert(sDest.players.p1.hand.length === handBefore + 1, "相手効果破壊で1ドロー")
    assert(sDest.players.p1.excludedCards.includes(SCORPION), "除外ゾーンに置かれた")
    assert(!sDest.players.p1.trashCards.includes(SCORPION), "トラッシュには置かれていない")
    assert(viewFor(sDest, { kind: "player", pid: "p1" }).players.p1.excludedCards.includes(SCORPION), "自分から除外カードが見える(Q13711)")
    assert(viewFor(sDest, { kind: "player", pid: "p2" }).players.p1.excludedCards.includes(SCORPION), "相手からも除外カードが見える(Q13711)")

    // 3b-2: e2a BP比べ敗北による破壊時も『相手による破壊時』として1ドロー＆除外
    const sBp = game("cb09-033-destroy-bp", false)
    const scBp = put(sBp, "p1", SCORPION, 1) // Lv1 BP1000
    const blocker = put(sBp, "p2", WOZ_HOST, 1) // Lv1 BP6000
    const handBp = sBp.players.p1.hand.length
    assert(handleAction(sBp, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sBp, "p1", { type: "attack", instanceId: scBp.instanceId }) === null, "033でアタック")
    assert(handleAction(sBp, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBp, "p1", { type: "pass" }) === null, "p1パス")
    declareBlock(sBp, "p2", blocker.instanceId)
    assert(handleAction(sBp, "p2", { type: "pass" }) === null, "ブロック後p2パス")
    assert(handleAction(sBp, "p1", { type: "pass" }) === null, "ブロック後p1パス")
    assert(sBp.players.p1.hand.length === handBp + 1, "BP比べ敗北でも1ドロー")
    assert(sBp.players.p1.excludedCards.includes(SCORPION), "BP比べ敗北でも除外された")
    assert(!sBp.players.p1.trashCards.includes(SCORPION), "BP比べ敗北でもトラッシュに無い")

    // 3c: e2b 相手の効果による消滅時 → 1ドロー＆除外
    const sVan = game("cb09-033-vanish-opp", false)
    put(sVan, "p1", SCORPION, 1)
    const oppSrc = put(sVan, "p2", VANILLA, 1)
    const handVan = sVan.players.p1.hand.length
    resolveAction(
        sVan,
        "p2",
        oppSrc,
        { type: "removeCores", from: ["spirit"], to: "reserve", count: 1, target: "one" },
    )
    assert(sVan.players.p1.hand.length === handVan + 1, "相手による消滅時で1ドロー")
    assert(sVan.players.p1.excludedCards.includes(SCORPION), "相手による消滅時で除外された")
    assert(!sVan.players.p1.trashCards.includes(SCORPION), "相手による消滅時でトラッシュに無い")

    // 3d: 動かない場面：自分の効果による消滅ではドローも除外も起きずトラッシュへ
    const sOwnVan = game("cb09-033-vanish-own", false)
    const scOwn = put(sOwnVan, "p1", SCORPION, 1)
    const handOwn = sOwnVan.players.p1.hand.length
    resolveAction(
        sOwnVan,
        "p1",
        scOwn,
        { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", count: 1, target: "self" },
    )
    assert(sOwnVan.players.p1.hand.length === handOwn, "自分の効果での消滅ではドローしない")
    assert(!sOwnVan.players.p1.excludedCards.includes(SCORPION), "自分の効果での消滅では除外されない")
    assert(sOwnVan.players.p1.trashCards.includes(SCORPION), "自分の効果での消滅ではトラッシュへ置かれる")
}

console.log("=== 4. CB09-XX01（F0911-26：reductionAlsoColor on:['change']・チェンジ・回復） ===")
{
    // 4a: 【チェンジ】は赤/紫/緑/白/青シンボルでも軽くなる／通常召喚の軽減は黄だけ／手札・トラッシュでも6色(Q13808)
    const s = game("cb09-xx01-cost", false)
    put(s, "p1", VANILLA, 1) // 赤シンボル1
    put(s, "p1", SCORPION, 1) // 紫シンボル1
    put(s, "p1", STEFANOS, 1) // 白シンボル1
    put(s, "p1", VANILLA, 1) // 赤シンボル2
    const kiwamiCard = getCard(KIWAMI)
    const changeCost = handAbilityEffectiveCost(s, "p1", 7, ["yellow", "yellow", "yellow", "yellow"], kiwamiCard, "hand", "change")
    assert(changeCost === 3, `チェンジは赤/紫/白シンボル4つで軽減されコスト3（実測${changeCost}）`)
    const summonCost = effectiveCost(s, "p1", kiwamiCard)
    assert(summonCost === 10, `通常召喚の軽減は黄だけなのでコスト10のまま（実測${summonCost}）`)
    const allSix: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
    for (const c of allSix) {
        assert(cardHasColor(kiwamiCard, c, "hand"), `手札でも${c}として扱う(Q13808)`)
        assert(cardHasColor(kiwamiCard, c, "other"), `トラッシュ等でも${c}として扱う(Q13808)`)
    }

    // 4b: 【チェンジ】実行（Lv1/2/3相手をデッキ下＋本来のコスト7と入れ替わりでライフ1点）
    const sCh = game("cb09-xx01-change", false)
    const host7 = put(sCh, "p1", WOZ_COST7, 1) // 本来のコスト7・仮面・赤シンボル1
    put(sCh, "p1", SCORPION, 1) // 紫シンボル1
    put(sCh, "p1", STEFANOS, 1) // 白シンボル1
    put(sCh, "p1", VANILLA, 1) // 赤シンボル1 → 計4軽減でチェンジコスト3
    put(sCh, "p2", WOZ_HOST, 1) // Lv1
    put(sCh, "p2", WOZ_HOST, 3) // Lv2
    put(sCh, "p2", WOZ_HOST, 6) // Lv3
    sCh.players.p1.hand = [KIWAMI]
    const oppLife0 = sCh.players.p2.life
    const p1Res0 = sCh.players.p1.reserve
    enterAttackFlash(sCh, host7.instanceId)
    assert(handleAction(sCh, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-XX01-e2" }) === null, "XX01チェンジ使用")
    assert(sCh.players.p1.reserve === p1Res0 - 3, `チェンジの支払いは3コア（残${sCh.players.p1.reserve}）`)
    assert(sCh.players.p2.field.spirits.length === 0, "相手のLv1/Lv2/Lv3が1体ずつデッキ下へ戻った")
    assert(sCh.players.p1.field.spirits.some((x) => x.cardId === KIWAMI && !x.isRested), "極アームズが回復状態で入れ替わった")
    assert(sCh.players.p2.life === oppLife0 - 1, "本来のコスト7と入れ替わり相手ライフ1点減少")

    // 4b-2: 本来のコスト6の仮面スピリットと入れ替わったときはライフは減らない
    const sCh6 = game("cb09-xx01-change-cost6", false)
    const host6 = put(sCh6, "p1", WOZ_HOST, 1) // 本来のコスト6・仮面
    sCh6.players.p1.hand = [KIWAMI]
    const oppLife6 = sCh6.players.p2.life
    enterAttackFlash(sCh6, host6.instanceId)
    assert(handleAction(sCh6, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-XX01-e2" }) === null, "コスト6と入れ替え")
    assert(sCh6.players.p2.life === oppLife6, "本来のコスト6と入れ替わってもライフは減らない")

    // 4c: e3a アタック時・e3b ブロック時 2コスト支払って回復（Lv2で動く・Lv1では動かない）
    const sAtk = game("cb09-xx01-attack-refresh", false)
    const k2 = put(sAtk, "p1", KIWAMI, 3) // Lv2
    assert(handleAction(sAtk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: k2.instanceId }) === null, "Lv2でアタック")
    assert(!k2.isRested, "e3a：2コスト支払って回復した")

    const sBlk = game("cb09-xx01-block-refresh", false)
    const oppAtk = put(sBlk, "p1", VANILLA, 1)
    const kBlk = put(sBlk, "p2", KIWAMI, 3) // Lv2
    assert(handleAction(sBlk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p1アタック")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "p1パス")
    declareBlock(sBlk, "p2", kBlk.instanceId)
    assert(!kBlk.isRested, "e3b：ブロック時に2コスト支払って回復した")

    // Lv1ではアタック時回復は発揮しない
    const sLv1 = game("cb09-xx01-lv1-no-refresh", false)
    const k1 = put(sLv1, "p1", KIWAMI, 1) // Lv1
    assert(handleAction(sLv1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: k1.instanceId }) === null, "Lv1でアタック")
    assert(k1.isRested, "Lv1では回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2254）")
