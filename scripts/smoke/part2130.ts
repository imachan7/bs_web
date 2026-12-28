// smoke パート2130（F50-3 BS50-023 / F50-5 BS50-028 handGainCap / F51-9 BS51-022 whileAttacking costMod + Q8054 + AuraCounter ownTrashCards）
import {
    assert,
    createGame,
    createInstance,
    draw,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { setCardLookup } from "../../shared/cardDb"
import { handGainCapFor } from "../../shared/rules/handGate"

setCardLookup(getCard)

const BS50_023 = "BS50-023" // 岩赤王ボアネフェル（紫・コスト5・界渡/妖蛇）
const BS50_028 = "BS50-028" // 盾騎士オオセンチ（緑・コスト3・殻人）
const BS51_022 = "BS51-022" // 十式戦鬼・影小次郎（紫・コスト4・天渡/剣使/魔影・Lv1:3000/Lv2:5000/Lv3:6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MAGIC = "BS01-117" // ダブルドロー（赤・マジック・コスト4・メイン2ドロー）
const ARMOR_GREEN = "BS02-045" // 装甲機竜ファーブニル（白・Lv2装甲:赤/紫/緑）
const OPENED_RED = "BS44-073" // アポローンの龍星神殿（自分の赤の効果でオープン時手札）
const HAND_IMMUNE = "BS12-067" // 自分の手札は相手の効果を受けないネクサス
const MAEI = "BS02-018" // 悪魔スプラー（紫・魔影）
const YOKAI = "BS31-049" // 一つ目ボーズ（黄・妖戒）
const PURPLE_YELLOW = "BS50-082" // 紫/黄の2色カード

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS50_023).name === "岩赤王ボアネフェル" && getCard(BS50_023).cost === 5, "BS50-023は岩赤王ボアネフェル(コスト5)")
    assert(getCard(BS50_028).name === "盾騎士オオセンチ" && getCard(BS50_028).cost === 3, "BS50-028は盾騎士オオセンチ(コスト3)")
    assert(getCard(BS51_022).name === "十式戦鬼・影小次郎" && getCard(BS51_022).cost === 4, "BS51-022は十式戦鬼・影小次郎(コスト4)")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(MAGIC).name === "ダブルドロー" && getCard(MAGIC).type === "magic" && getCard(MAGIC).cost === 4, "MAGICはダブルドロー(コスト4)")
    assert(getCard(ARMOR_GREEN).name === "装甲機竜ファーブニル", "ARMOR_GREENは装甲機竜ファーブニル")
    assert(getCard(OPENED_RED).name === "アポローンの龍星神殿", "OPENED_REDはアポローンの龍星神殿")
    assert(getCard(HAND_IMMUNE).type === "nexus", "HAND_IMMUNEはネクサス")
    assert(getCard(MAEI).family.includes("魔影"), "MAEIは魔影")
    assert(getCard(YOKAI).family.includes("妖戒"), "YOKAIは妖戒")
    assert(getCard(PURPLE_YELLOW).colors.includes("purple") && getCard(PURPLE_YELLOW).colors.includes("yellow"), "PURPLE_YELLOWは紫/黄の2色カード")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

console.log("=== 1. F50-3（BS50-023-e1）：相手のフィールドにマジックがある間、手札/トラッシュでコスト3 ===")
{
    const s = game("f50-3-cost")
    s.players.p1.hand = [BS50_023]
    s.players.p1.trashCards = [BS50_023]
    // 相手の場にマジックなし → コスト5
    assert(effectiveCost(s, "p1", getCard(BS50_023)) === 5, "相手フィールドマジックなしは手札コスト5")
    assert(effectiveCost(s, "p1", getCard(BS50_023), false, [], false, false, false, "trash") === 5, "相手フィールドマジックなしはトラッシュコスト5")

    // 自分の場だけマジックあり → 条件不一致でコスト5
    s.players.p1.field.magics.push(createInstance(MAGIC, s.turn, 0))
    assert(effectiveCost(s, "p1", getCard(BS50_023)) === 5, "自分フィールドマジックのみではコスト5のまま")

    // 相手の場にマジックあり → 手札/トラッシュともコスト3
    s.players.p2.field.magics.push(createInstance(MAGIC, s.turn, 0))
    assert(effectiveCost(s, "p1", getCard(BS50_023)) === 3, "相手フィールドマジックありで手札コスト3")
    assert(effectiveCost(s, "p1", getCard(BS50_023), false, [], false, false, false, "trash") === 3, "相手フィールドマジックありでトラッシュコスト3")
}

console.log("=== 2. BS50-023-e2：妖蛇アタック時に相手フィールドマジック破棄で1ドロー ===")
{
    // 成立する場面：妖蛇がアタック
    const s = game("bs50-023-e2-ok")
    const boa = put(s, "p1", BS50_023, 1)
    s.players.p2.field.magics.push(createInstance(MAGIC, s.turn, 0))
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: boa.instanceId })
    assert(s.players.p2.field.magics.length === 0, "妖蛇アタックで相手フィールドマジックを破棄")
    assert(s.players.p2.trashCards.includes(MAGIC), "破棄したマジックが相手トラッシュにある")
    assert(s.players.p1.hand.length === 1, "破棄コストの代償で1枚ドロー")

    // 成立しない場面1：非妖蛇がアタック
    const s2 = game("bs50-023-e2-non-yoja")
    put(s2, "p1", BS50_023, 1)
    const van = put(s2, "p1", VANILLA, 1)
    s2.players.p2.field.magics.push(createInstance(MAGIC, s2.turn, 0))
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: van.instanceId })
    assert(s2.players.p2.field.magics.length === 1, "非妖蛇アタックでは相手フィールドマジックは破棄されない")
    assert(s2.players.p1.hand.length === 0, "非妖蛇アタックではドローしない")

    // 成立しない場面2：相手フィールドマジックなし
    const s3 = game("bs50-023-e2-no-magic")
    const boa3 = put(s3, "p1", BS50_023, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: boa3.instanceId })
    assert(s3.players.p1.hand.length === 0, "相手フィールドマジックがなければコスト不払いでドローしない")
}

console.log("=== 3. F50-5（BS50-028-e1）：handGainCap（相手スピリット効果のデッキ/オープン増加上限1枚） ===")
{
    const s = game("f50-5-basic")
    put(s, "p1", BS50_028, 1)

    // AI・画面と共有する handGainCapFor の直接確認
    assert(handGainCapFor(s, { pid: "p2", from: "deck", cause: "effect", srcType: "spirit" }) === 1, "共有関数: 相手スピリット・デッキ増加の上限は1")
    assert(handGainCapFor(s, { pid: "p2", from: "revealed", cause: "effect", srcType: "spirit" }) === 1, "共有関数: 相手スピリット・オープン増加の上限は1")
    assert(handGainCapFor(s, { pid: "p2", from: "deck", cause: "effect", srcType: "magic" }) === undefined, "共有関数: マジック効果には上限なし")
    assert(handGainCapFor(s, { pid: "p2", from: "trash", cause: "effect", srcType: "spirit" }) === undefined, "共有関数: トラッシュ回収には上限なし")
    assert(handGainCapFor(s, { pid: "p1", from: "deck", cause: "effect", srcType: "spirit" }) === undefined, "共有関数: 発生源の持ち主側には上限なし")

    // 相手スピリット効果で2ドロー → 1枚に制限
    const oppSp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "draw", count: 2 })
    assert(s.players.p2.hand.length === 1, "相手スピリット効果の2ドローは1枚に制限される")

    // ターンの累計ではない（別の効果なら再び1枚増やせる）
    resolveAction(s, "p2", oppSp, { type: "draw", count: 2 })
    assert(s.players.p2.hand.length === 2, "別効果なら同じターンでも再び1枚増やせる（累計ではない）")

    // 相手マジック効果（ダブルドロー）は対象外 → 2枚ドロー
    s.players.p2.hand = []
    resolveAction(s, "p2", null, { type: "draw", count: 2 }, undefined, undefined, "magic")
    assert(s.players.p2.hand.length === 2, "マジック効果の2ドローは制限されない")

    // ドローステップは対象外 → 2枚ドロー
    s.players.p2.hand = []
    draw(s, "p2", 2, true)
    assert(s.players.p2.hand.length === 2, "ドローステップのドローは制限されない")

    // トラッシュからの回収は対象外 → 2枚増える
    s.players.p2.hand = []
    s.players.p2.trashCards = [VANILLA, MAGIC]
    resolveAction(s, "p2", oppSp, { type: "moveCards", from: "trash", dest: "hand", count: 2 })
    assert(s.players.p2.hand.length === 2, "トラッシュから手札に加える効果は制限されない")

    // Q7926：装甲：緑を持つ相手のスピリットの効果でも1枚に制限される
    const sArmor = game("f50-5-q7926")
    put(sArmor, "p1", BS50_028, 1)
    const armorSp = put(sArmor, "p2", ARMOR_GREEN, 4) // Lv2: 装甲赤/紫/緑
    resolveAction(sArmor, "p2", armorSp, { type: "draw", count: 2 })
    assert(sArmor.players.p2.hand.length === 1, "Q7926: 装甲:緑を持つ相手スピリットの効果でも1枚に制限される")
}

console.log("=== 4. F50-5：オープンから手札に加えるとき、対話で対戦者が1枚を選ぶ（自動で1枚目にしない） ===")
{
    const s = game("f50-5-reveal-choice", true)
    put(s, "p1", BS50_028, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, MAGIC, MAEI, ...s.players.p2.deck]
    resolveAction(s, "p2", oppSp, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 3 },
            { type: "moveCards", from: "revealed", dest: "hand", count: "all" },
            { type: "revealRest", destPid: "p2", rest: "trash" },
        ],
    })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "reveal", "オープンから複数枚加える場面で対戦者にカード選択が出る")
    assert((s.pendingChoice?.cardIndices?.length ?? 0) === 3, "オープンした3枚すべてが選択候補に並ぶ")
    // 1枚目（index 0）ではなく2枚目（index 1: MAGIC）を選ぶ
    handleAction(s, "p2", { type: "resolveChoice", cardIndex: 1 })
    assert(s.pendingChoice === null, "1枚選んだら追加選択なしで完了する")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === MAGIC, "選んだ2枚目（MAGIC）だけが手札に加わる")
    assert(s.players.p2.trashCards.length === 2, "残りの2枚はトラッシュに置かれる")
}

console.log("=== 5. F50-5（Q7927）：同じタイミングで解決する別効果（openedBy）と合わせて1枚まで ===")
{
    const s = game("f50-5-q7927")
    put(s, "p1", BS50_028, 1)
    const oppRedSp = put(s, "p2", VANILLA, 1) // 赤スピリット
    s.players.p2.deck = [OPENED_RED, MAGIC, MAEI, ...s.players.p2.deck]
    resolveAction(s, "p2", oppRedSp, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 3 },
            { type: "moveCards", from: "revealed", dest: "hand", count: "all" },
            { type: "revealRest", destPid: "p2", rest: "trash" },
        ],
    })
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === OPENED_RED, "Q7927: openedByで1枚手札に加えたので本体の手札追加は0枚（合計1枚）")
    assert(s.players.p2.trashCards.length === 2, "Q7927: 残りの2枚はトラッシュに置かれる")
}

console.log("=== 6. BS50-028-e2a / e2b：Lv2自分アタックステップ、アタック中の殻人は相手効果で破壊されずコア2個以下にならない ===")
{
    // 成立する場面：Lv2 BS50-028 がアタック中
    const s = game("bs50-028-e2-ok")
    const oosenchi = put(s, "p1", BS50_028, 3) // Lv2 (cores=3)
    const benchKaku = put(s, "p1", BS50_028, 3) // アタックしていない殻人
    const oppSp = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: oosenchi.instanceId })

    // 相手効果で破壊 → アタック中の殻人は破壊されない
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, filter: { attackingOnly: true } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === oosenchi.instanceId), "アタック中の殻人は相手効果で破壊されない")

    // 相手効果でコア3個除去 → コア2個以下にならず3個残る
    resolveAction(s, "p2", oppSp, { type: "removeCores", side: "opponent", count: 3, to: "reserve", from: ["field"], filter: { kinds: ["spirit", "ultimate"], attackingOnly: true } })
    assert(oosenchi.cores === 3, "アタック中の殻人は相手効果でコア2個以下にならない（3個維持）")

    // 成立しない場面1：アタックしていない殻人は破壊される
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, benchKaku.instanceId)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === benchKaku.instanceId), "アタックしていない殻人は破壊される")

    // 成立しない場面2：アタックしている非殻人は破壊される
    const s2 = game("bs50-028-e2-non-kaku")
    put(s2, "p1", BS50_028, 3) // Lv2
    const van = put(s2, "p1", VANILLA, 3)
    const oppSp2 = put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: van.instanceId })
    resolveAction(s2, "p2", oppSp2, { type: "destroy", count: 1, filter: { attackingOnly: true } })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === van.instanceId), "非殻人のアタッカーは破壊される")

    // 成立しない場面3：Lv1 では効果なし
    const s3 = game("bs50-028-e2-lv1")
    const lv1 = put(s3, "p1", BS50_028, 1) // Lv1
    const oppSp3 = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: lv1.instanceId })
    resolveAction(s3, "p2", oppSp3, { type: "destroy", count: 1, filter: { attackingOnly: true } })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === lv1.instanceId), "Lv1では破壊耐性が働かない")
}

console.log("=== 7. F51-9（BS51-022-e1）：costMod whileAttacking（アタック中のみ・体数再計算・Q8054 手札耐性） ===")
{
    const s = game("f51-9-costmod")
    const kojiro = put(s, "p1", BS51_022, 1) // 魔影1体
    s.players.p2.hand = [MAGIC, VANILLA]
    s.players.p2.tegamoto = [MAGIC]

    // アタック前：コスト変化なし
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 4, "アタック前は相手手札マジックのコスト4")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 4, "アタック前は相手手元マジックのコスト4")

    // アタック開始：魔影1体なので +1 → 5（非マジックは変化なし）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kojiro.instanceId })
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 5, "アタック中(1体)は相手手札マジックのコスト5")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 5, "アタック中(1体)は相手手元マジックのコスト5")
    assert(effectiveCost(s, "p2", getCard(VANILLA)) === 1, "マジック以外（スピリット）のコストは変わらない")

    // 妖戒スピリットが増えると使うたびに数え直されて +2 → 6
    const yokai = put(s, "p1", YOKAI, 1)
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 6, "妖戒が増えて2体になると手札マジックのコスト6")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 6, "妖戒が増えて2体になると手元マジックのコスト6")

    // 妖戒スピリットが場を離れると再び +1 → 5
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== yokai.instanceId)
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 5, "体数が減ると再計算されてコスト5に戻る")

    // Q8054：相手の手札が効果を受けない間は、手札マジックのコストは上がらず、手元マジックだけ上がる
    s.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 4, "Q8054: 相手手札耐性中は手札マジックのコストは上がらない(4)")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 5, "Q8054: 相手手札耐性中でも手元マジックのコストは上がる(5)")
}

console.log("=== 8. BS51-022-e2：Lv2･Lv3 自分トラッシュの紫/黄カード2枚につきBP+1000（赤は数えない・2色は1枚） ===")
{
    const s = game("bs51-022-e2-bp")
    const kojiro = put(s, "p1", BS51_022, 3) // Lv2: 基本BP5000

    // トラッシュ0枚 → 5000
    assert(effectiveBp(s, "p1", kojiro) === 5000, "トラッシュ0枚でLv2 BP5000")

    // トラッシュ1枚（紫）→ 切り捨てで +0（5000）
    s.players.p1.trashCards = [MAEI]
    assert(effectiveBp(s, "p1", kojiro) === 5000, "トラッシュ紫1枚は切り捨てでBP5000")

    // 赤のカードを2枚足しても数えない → 1枚扱いのまま +0（5000）
    s.players.p1.trashCards = [MAEI, VANILLA, MAGIC]
    assert(effectiveBp(s, "p1", kojiro) === 5000, "赤のカードは数えずBP5000のまま")

    // 紫/黄の2色カード1枚だけは1枚として数える → 切り捨てで +0（5000）
    s.players.p1.trashCards = [PURPLE_YELLOW]
    assert(effectiveBp(s, "p1", kojiro) === 5000, "紫/黄の2色カード1枚は1枚として数えBP5000")

    // 紫1 + 黄1 = 2枚 → +1000（6000）
    s.players.p1.trashCards = [MAEI, YOKAI]
    assert(effectiveBp(s, "p1", kojiro) === 6000, "トラッシュ紫/黄2枚でBP6000(+1000)")

    // 紫1 + 黄1 + 紫/黄2色1 = 3枚 → 切り捨てで +1000（6000）
    s.players.p1.trashCards = [MAEI, YOKAI, PURPLE_YELLOW]
    assert(effectiveBp(s, "p1", kojiro) === 6000, "トラッシュ紫/黄3枚（2色カード含む）は切り捨てでBP6000(+1000)")

    // 紫/黄4枚 + 赤2枚 = 対象4枚 → +2000（7000）
    s.players.p1.trashCards = [MAEI, YOKAI, PURPLE_YELLOW, BS50_023, VANILLA, MAGIC]
    assert(effectiveBp(s, "p1", kojiro) === 7000, "トラッシュ紫/黄4枚(+赤2枚)でBP7000(+2000)")

    // Lv1（コア1個・基本BP3000）では効果なし
    kojiro.cores = 1
    assert(effectiveBp(s, "p1", kojiro) === 3000, "Lv1ではBP+1000が働かずBP3000")
}

console.log("すべてのチェックに合格しました 🎉（part2130）")
