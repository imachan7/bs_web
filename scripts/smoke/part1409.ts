// smoke パート1409（AI 戦術強化：ストームアタック等のアタック中フラッシュ運用・フラッシュ込み突破リーサル・多シンボルブロック強要ラインと単シンボル先行順・頭数優位の膠着打破・選択評価）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { decideAiAction } from "../../server/src/ai/index"
import { pumpAiSync } from "../../server/src/ai/runner"
import { DEFAULT_POLICY, LEVEL_POLICY } from "../../server/src/ai/policy"
import { instanceSymbolCount } from "../../shared/rules"

const STORM = "BS14-100" // ストームアタック（緑・コスト4・フラッシュ：相手1体疲労→自分1体回復）
const TRIANGLE = "BS10-104" // トライアングルトラップ（緑・コスト3・フラッシュ：相手1体疲労 または コスト4以下3体疲労）
const HAND_REV = "SD22-015" // ネオ・ハンドリバース（赤・コスト5・メイン：手札すべて破棄で3枚ドロー）
const FONDACION = "BS04-031" // 陸帝フォン・ダシオン（緑・コスト6・緑シンボル2・アタック時効果なし）
const BALISTAR = "BS10-063" // 飛槍獣バリ・スター（赤ブレイヴ・コスト5・赤シンボル1・合体条件コスト5以上）
const ROKU = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1=1000/Lv2=3000/Lv3=4000）
const BEET = "BS01-050" // ビートビートル（緑・コスト0・Lv1=1000）
const HERA = "BS01-058" // ヘラクレス・ジオ（緑・コスト3・Lv2=3コアBP6000/Lv3=5コアBP8000）
const ULT_SIEG = "SD19-X01" // アルティメット・ジークフリード（赤アルティメット・Lv5=5コアBP20000）
const ZEKKO = "SD06-016" // 絶甲氷盾（白・バースト持ちマジック）

console.log("=== 前提: カードデータの機械確認 ===")
{
    assert(getCard(STORM).name === "ストームアタック" && getCard(STORM).type === "magic" && getCard(STORM).cost === 4, "STORM確認")
    assert(getCard(TRIANGLE).name === "トライアングルトラップ" && getCard(TRIANGLE).type === "magic", "TRIANGLE確認")
    assert(getCard(HAND_REV).name === "ネオ・ハンドリバース" && getCard(HAND_REV).type === "magic", "HAND_REV確認")
    assert(getCard(FONDACION).name === "陸帝フォン・ダシオン" && getCard(FONDACION).symbol.length === 2, "FONDACION確認")
    assert(getCard(BALISTAR).name === "飛槍獣バリ・スター" && getCard(BALISTAR).type === "brave" && getCard(BALISTAR).symbol.length === 1, "BALISTAR確認")
    assert(getCard(ROKU).name === "ロクケラトプス" && getCard(ROKU).cost === 1, "ROKU確認")
    assert(getCard(BEET).name === "ビートビートル" && getCard(BEET).cost === 0, "BEET確認")
    assert(getCard(HERA).name === "ヘラクレス・ジオ" && getCard(HERA).cost === 3, "HERA確認")
    assert(getCard(ULT_SIEG).name === "アルティメット・ジークフリード" && getCard(ULT_SIEG).type === "ultimate", "ULT_SIEG確認")
    assert(getCard(ZEKKO).name === "絶甲氷盾" && getCard(ZEKKO).type === "magic", "ZEKKO確認")
}

function baseGame(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 4
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.deck = Array.from({ length: 30 }, () => ROKU)
        p.hand = []
        p.burst = null
        p.burstSet = false
        p.reserve = 6
        p.trashCores = 0
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    refreshLevelAsOverrides(s)
    return s
}

console.log("=== 1. ストームアタックをメインや味方全員回復中に空撃ちせず、アタック中のフラッシュで使う ===")
{
    const s = baseGame("storm-timing")
    const myAtk = createInstance(HERA, 1, 5) // BP8000（回復状態）
    const oppBlk = createInstance(ROKU, 1, 2) // BP3000（回復状態）
    s.players.p1.field.spirits = [myAtk]
    s.players.p1.hand = [STORM]
    s.players.p2.field.spirits = [oppBlk]
    refreshLevelAsOverrides(s)

    // 旧方針はメインステップで味方が全員回復しているのにストームアタックを撃ってしまう
    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "castMagic", "旧方針はメインでストームアタックを空撃ちする")
    // 新既定はメインでは温存してアタックステップへ進む
    const mainMove = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
    assert(mainMove.action.type === "nextPhase", `新既定はメインで撃たずアタックステップへ進む（実際=${mainMove.action.type}）`)
    assert(handleAction(s, "p1", mainMove.action) === null, "アタックステップ移行")

    // アタック宣言で自分のアタッカーが疲労した後のブロック前フラッシュで使用する
    const atkMove = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
    assert(atkMove.action.type === "attack", "アタックを宣言する")
    assert(handleAction(s, "p1", atkMove.action) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がブロック前フラッシュをパス")

    const flashMove = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
    assert(flashMove.action.type === "castMagic", `アタック中のフラッシュでストームアタックを使う（実際=${flashMove.action.type}）`)

    // 相手ターンのブロック宣言前：自分に未疲労ブロッカーがいる（疲労味方0体）ならブロック後に両方活かせるようブロック前はパスする
    const def = baseGame("storm-def-wait")
    def.turnPlayer = "p2"
    def.phase = "attack"
    def.players.p1.life = 4
    def.players.p1.reserve = 5
    def.players.p1.hand = [STORM]
    const myGuard = createInstance(HERA, 1, 3) // BP6000 未疲労
    def.players.p1.field.spirits = [myGuard]
    const opp1 = createInstance(ROKU, 1, 2) // BP3000 アタック役
    const opp2 = createInstance(ROKU, 1, 2) // BP3000 後続未疲労
    def.players.p2.field.spirits = [opp1, opp2]
    refreshLevelAsOverrides(def)
    assert(handleAction(def, "p2", { type: "attack", instanceId: opp1.instanceId }) === null, "相手1体目アタック")
    assert(decideAiAction(def, "p1", new Set(), DEFAULT_POLICY)?.action.type === "pass", "疲労味方0体のブロック前は温存してパス")
    assert(handleAction(def, "p1", { type: "pass" }) === null && handleAction(def, "p2", { type: "pass" }) === null, "ブロック前フラッシュ終了")
    const blk = decideAiAction(def, "p1", new Set(), DEFAULT_POLICY)!
    assert(blk.action.type === "block" && handleAction(def, "p1", blk.action) === null, "ブロッカーでブロックして疲労状態になる")
    assert(decideAiAction(def, "p1", new Set(), DEFAULT_POLICY)?.action.type === "castMagic", "ブロック後フラッシュで後続疲労＋ブロッカー回復の両面で発動")
}

console.log("=== 2. ストームアタック込みのフラッシュ突破リーサルを読んでアタックから詰め切る ===")
{
    const s = baseGame("storm-flash-lethal")
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p1.reserve = 4
    s.players.p1.hand = [STORM]
    // 自分は BP4000（1シンボル）1体、相手はライフ2だが BP6000 の未疲労ブロッカー1体。
    // 盤面だけ見ると返り討ちだが、アタック宣言→フラッシュでストームアタックを撃てば相手ブロッカー疲労＋自身回復で2回通してリーサル
    const myRunner = createInstance(HERA, 1, 1) // Lv1 BP4000
    const oppWall = createInstance(HERA, 1, 3) // Lv2 BP6000
    s.players.p1.field.spirits = [myRunner]
    s.players.p2.field.spirits = [oppWall]
    s.players.p2.life = 2
    s.players.p2.reserve = 0
    refreshLevelAsOverrides(s)

    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "endTurn", "旧方針はBP負けを見てターン終了する")
    assert(decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)?.action.type === "attack", "新既定はストームアタック込みリーサルを読んでアタックに入る")

    let steps = 0
    while (!s.winner && steps < 30) {
        const acted = pumpAiSync(s, "p1", 10) + pumpAiSync(s, "p2", 10)
        if (acted === 0) break
        steps += acted
    }
    assert(s.winner === "p1" && s.players.p2.life === 0, `ストームアタックでブロッカーを寝かせ再アタックで削り切る（winner=${s.winner}, oppLife=${s.players.p2.life}）`)
}

console.log("=== 3. 序盤の無意味なコア献上抑制と、3シンボル持ちがいる時のブロック強要ライン削り＋単シンボル先行順 ===")
{
    // (3a) 3ターン目・少数盤面・相手ライフ5・相手コア0＆手札4枚＆バーストあり：単発1点のバニラ小突きは相手を加速させるだけなので控える
    const hold = baseGame("early-core-hold")
    hold.turn = 3
    hold.phase = "attack"
    hold.players.p1.field.spirits = [createInstance(ROKU, 1, 2)] // 1シンボル・アタック時効果なし
    hold.players.p2.life = 5
    hold.players.p2.reserve = 0
    hold.players.p2.trashCores = 0
    hold.players.p2.hand = [ROKU, ROKU, HERA, HERA]
    placeBurst(hold, "p2", ZEKKO)
    refreshLevelAsOverrides(hold)
    assert(decideAiAction(hold, "p1", new Set(), DEFAULT_POLICY)?.action.type === "endTurn", "コア枯渇＋手札多数＋バースト伏せの相手への無意味な単発1点小突きを控える")

    // (3b) 3シンボル持ち（2シンボル＋シンボル付きブレイヴ合体＝3シンボル）と1シンボル持ちが並び、相手ライフ4・ブロッカー1体のとき：
    // 単シンボルから先にアタックして「壁を吐かせるか、ライフ3以下の3シンボルブロック強要ラインへ落とすか」を迫る
    const force = baseGame("three-symbol-force-order")
    force.phase = "attack"
    const finisher = createInstance(FONDACION, 1, 4) // 2シンボル BP9000
    const brave = createInstance(BALISTAR, 1, 0) // +1シンボル
    brave.braveCombined = true
    finisher.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    force.players.p1.field.combinedBraves = [brave]
    const poke = createInstance(ROKU, 1, 3) // 1シンボル BP4000
    force.players.p1.field.spirits = [finisher, poke]
    force.players.p2.life = 4
    force.players.p2.reserve = 0
    force.players.p2.field.spirits = [createInstance(BEET, 1, 1)] // チャンプブロッカー BP1000
    refreshLevelAsOverrides(force)

    assert(instanceSymbolCount(finisher) === 3, `合体フィニッシャーは3シンボル（実際=${instanceSymbolCount(finisher)}）`)
    const firstAtk = decideAiAction(force, "p1", new Set(), DEFAULT_POLICY)!
    assert(
        firstAtk.action.type === "attack" && firstAtk.action.instanceId === poke.instanceId,
        "相手ライフ4（>3）でチャンプブロッカーがいる時は単シンボルから先に殴って3シンボルのブロック強要ラインへ削る",
    )
}

console.log("=== 4. 横展開の頭数優位による膠着打破（相手の大型壁1体に対しブロッカーを残しつつ軽量個体から二択を迫る） ===")
{
    const s = baseGame("wide-board-break")
    s.turn = 7
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 4
    s.players.p2.reserve = 0
    s.players.p2.hand = []
    // 自分は BP3000〜4000 が5体、相手は BP8000 の大型壁1体のみ。リーサル(5-1=4)ではない局面でも5体全員が硬直しないよう確認する
    s.players.p2.life = 5
    const cheap1 = createInstance(BEET, 1, 2) // コスト0 BP2000
    const cheap2 = createInstance(ROKU, 1, 2) // コスト1 BP3000
    const mid1 = createInstance(HERA, 1, 1) // コスト3 BP4000
    const mid2 = createInstance(HERA, 1, 1)
    const mid3 = createInstance(HERA, 1, 1)
    s.players.p1.field.spirits = [mid1, mid2, mid3, cheap2, cheap1]
    s.players.p2.field.spirits = [createInstance(HERA, 1, 5)] // Lv3 BP8000 壁1体
    refreshLevelAsOverrides(s)

    assert(decideAiAction(s, "p1", new Set(), LEVEL_POLICY)?.action.type === "endTurn", "旧方針は大型壁1体の前で5体全員が立ち止まる")
    const first = decideAiAction(s, "p1", new Set(), DEFAULT_POLICY)!
    assert(
        first.action.type === "attack" && first.action.instanceId === cheap1.instanceId,
        "新既定は守り手を残した頭数優位ウェーブを組み、最も被害の小さい軽量個体から先に突入させる",
    )
}

console.log("=== 5. 選択評価（既疲労の高BPアルティメット回避・3体疲労モード選択・手札過多での全破棄ドロー自損防止） ===")
{
    // (5a) 疲労対象選択：既に疲労済みの BP20000 アルティメットより未疲労の BP1000 スピリットを確実に選ぶ
    const ex = baseGame("exhaust-choice-ult")
    const restedUlt = createInstance(ULT_SIEG, 1, 5) // Lv5 BP20000 疲労済み
    restedUlt.isRested = true
    const readySmall = createInstance(BEET, 1, 1) // Lv1 BP1000 未疲労
    ex.players.p2.field.ultimates = [restedUlt]
    ex.players.p2.field.spirits = [readySmall]
    ex.pendingChoice = {
        pid: "p1",
        kind: "target",
        prompt: "疲労させる相手のスピリット/アルティメット1体を選んでください",
        candidates: [restedUlt.instanceId, readySmall.instanceId],
        optional: false,
        action: { type: "exhaust", count: 1 } as never,
    } as never
    const pickedId = (decideAiAction(ex, "p1", new Set(), DEFAULT_POLICY)?.action as { instanceId?: string }).instanceId
    assert(pickedId === readySmall.instanceId, "既疲労の高BPアルティメットではなく未疲労スピリットを選ぶ")

    // (5b) モード選択：相手にコスト4以下の未疲労スピリットが3体いるなら、1体疲労モードより3体疲労モードを選ぶ
    const md = baseGame("mode-multi-exhaust")
    md.players.p2.field.spirits = [createInstance(ROKU, 1, 2), createInstance(ROKU, 1, 2), createInstance(HERA, 1, 3)]
    const triAction = (getCard(TRIANGLE).effects[0] as { action: unknown }).action
    md.pendingChoice = {
        pid: "p1",
        kind: "option",
        prompt: "発揮する効果を選んでください",
        options: ["相手のスピリット1体を疲労させる", "コスト4以下の相手のスピリット3体を疲労させる"],
        candidates: [],
        optional: false,
        action: triAction as never,
    } as never
    const pickedOpt = (decideAiAction(md, "p1", new Set(), DEFAULT_POLICY)?.action as { option?: string }).option
    assert(pickedOpt?.includes("3体") === true, `対象が3体いる局面では3体疲労モードを選ぶ（実際=${pickedOpt}）`)

    // (5c) ネオ・ハンドリバース（手札すべて破棄→3枚ドロー）：他に手札が4枚あるときは枚数損＋コア損になるため撃たない
    const hr = baseGame("no-hand-reverse-loss")
    hr.players.p1.reserve = 8
    hr.players.p1.hand = [HAND_REV, ZEKKO, ZEKKO, STORM, STORM]
    refreshLevelAsOverrides(hr)
    assert(decideAiAction(hr, "p1", new Set(), DEFAULT_POLICY)?.action.type !== "castMagic", "手札4枚を捨てて3枚引く自損マジックは撃たない")
}

console.log("すべてのチェックに合格しました 🎉（part1409）")
