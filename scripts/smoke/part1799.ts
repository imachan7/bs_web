// smoke パート1799（BS38 u09：F17 maxCostAsBurstEvent・F18 attackerCost・F19 lowestCost・u09全8枚）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"

const STARTLE = "BS38-024" // スタートル（白・スピリット・コスト1）
const TSUCHIBUTA = "BS38-040" // ツチブタギア（青・スピリット・コスト1・爆蒼）
const ASHIKA = "BS38-041" // アシカモシカ（青・スピリット・コスト3）
const CHOUCHIN = "BS38-042" // チョウチンリザード（青・スピリット・コスト3）
const SQUIDMEN = "BS38-044" // 獄海勇士スキッドメン（青・スピリット・コスト4）
const GENERAL = "BS38-047" // 獄海将軍スキッドメン・ジェネラル（青・スピリット・コスト7）
const YAMANSHII = "BS38-058" // 黄金爆獣ダッシュ・ヤマンシー（青・アルティメット・コスト6・爆蒼）
const ADMIRAL = "BS38-059" // 獄海提督スキッドメン・アドミラル（青・アルティメット・コスト6）

const VANILLA_1 = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const SPIRIT_6 = "BS01-021" // 焔竜魔人マ・グー（赤・スピリット・コスト6）
const ZEKKOU = "SD06-016" // 絶甲氷盾（白・マジック・コスト4・ライフ減少後バースト）
const WHITE_ULT = "BS38-054" // 鋼極天バッファキャノン（白・アルティメット・コスト5・白軽減2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STARTLE).name === "スタートル" && getCard(STARTLE).type === "spirit" && getCard(STARTLE).cost === 1, "BS38-024 スタートル")
    assert(getCard(TSUCHIBUTA).name === "ツチブタギア" && getCard(TSUCHIBUTA).type === "spirit" && getCard(TSUCHIBUTA).cost === 1, "BS38-040 ツチブタギア")
    assert(getCard(ASHIKA).name === "アシカモシカ" && getCard(ASHIKA).type === "spirit" && getCard(ASHIKA).cost === 3, "BS38-041 アシカモシカ")
    assert(getCard(CHOUCHIN).name === "チョウチンリザード" && getCard(CHOUCHIN).type === "spirit" && getCard(CHOUCHIN).cost === 3, "BS38-042 チョウチンリザード")
    assert(getCard(SQUIDMEN).name === "獄海勇士スキッドメン" && getCard(SQUIDMEN).type === "spirit" && getCard(SQUIDMEN).cost === 4, "BS38-044 獄海勇士スキッドメン")
    assert(getCard(GENERAL).name === "獄海将軍スキッドメン・ジェネラル" && getCard(GENERAL).type === "spirit" && getCard(GENERAL).cost === 7, "BS38-047 獄海将軍スキッドメン・ジェネラル")
    assert(getCard(YAMANSHII).name === "黄金爆獣ダッシュ・ヤマンシー" && getCard(YAMANSHII).type === "ultimate" && getCard(YAMANSHII).cost === 6, "BS38-058 黄金爆獣ダッシュ・ヤマンシー")
    assert(getCard(ADMIRAL).name === "獄海提督スキッドメン・アドミラル" && getCard(ADMIRAL).type === "ultimate" && getCard(ADMIRAL).cost === 6, "BS38-059 獄海提督スキッドメン・アドミラル")
    assert(getCard(VANILLA_1).name === "ロクケラトプス" && getCard(VANILLA_1).cost === 1, "BS01-002 ロクケラトプス")
    assert(getCard(SPIRIT_6).name === "焔竜魔人マ・グー" && getCard(SPIRIT_6).cost === 6, "BS01-021 焔竜魔人マ・グー")
    assert(getCard(ZEKKOU).name === "絶甲氷盾" && getCard(ZEKKOU).cost === 4, "SD06-016 絶甲氷盾")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_1)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F17 maxCostAsBurstEvent（BS38-044-2）：動く（対話でコスト4以下のみ候補・コスト6は対象外） ===")
{
    const s = game("f17-ok", true)
    put(s, "p1", SQUIDMEN, 3) // Lv2
    const oppCost3 = put(s, "p2", ASHIKA, 1) // コスト3（対象内）
    const oppCost4 = put(s, "p2", SQUIDMEN, 1) // コスト4（対象内）
    const oppCost6 = put(s, "p2", SPIRIT_6, 1) // コスト6（対象外）
    const oppUlt6 = put(s, "p2", YAMANSHII, 1) // アルティメット・コスト6（対象外）
    fireFieldEventTriggers(s, "p1", "ownBurstActivated", undefined, undefined, undefined, undefined, {
        burstCost: 4,
        burstColors: ["white"],
    })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates !== undefined, "F17：対話で対象選択待ちになる")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(oppCost3.instanceId) && cands.includes(oppCost4.instanceId), "F17：コスト3・4が候補に入る")
    assert(!cands.includes(oppCost6.instanceId) && !cands.includes(oppUlt6.instanceId), "F17：コスト6スピリット・アルティメットは候補外")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppCost4.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCost4.instanceId), "F17：選んだコスト4が破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppCost3.instanceId), "F17：選ばなかったコスト3は残る")
}

console.log("=== 2. F17 maxCostAsBurstEvent（BS38-044-2）：アルティメット破壊＆コスト超過で不発 ===")
{
    const s1 = game("f17-ult")
    put(s1, "p1", SQUIDMEN, 3) // Lv2
    const oppUlt6 = put(s1, "p2", YAMANSHII, 1) // コスト6アルティメット
    fireFieldEventTriggers(s1, "p1", "ownBurstActivated", undefined, undefined, undefined, undefined, {
        burstCost: 7,
        burstColors: ["blue"],
    })
    assert(!s1.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt6.instanceId), "F17：コスト7バースト発動後にコスト6アルティメットを破壊できる")

    const s2 = game("f17-miss")
    put(s2, "p1", SQUIDMEN, 3) // Lv2
    const oppCost6 = put(s2, "p2", SPIRIT_6, 1) // コスト6のみ
    fireFieldEventTriggers(s2, "p1", "ownBurstActivated", undefined, undefined, undefined, undefined, {
        burstCost: 4,
        burstColors: ["white"],
    })
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppCost6.instanceId), "F17：コスト4バースト発動後にコスト6以上は破壊されない")
}

console.log("=== 3. F18 attackerCost（BS38-047-1）：動く（コスト6アタック→6枚破棄＋アルティメット破棄で破壊＋無償召喚） ===")
{
    const s = game("f18-ok")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", SPIRIT_6, 1) // コスト6
    put(s, "p2", VANILLA_1, 1) // 破壊対象
    // p2 のデッキ上から6枚の中にアルティメット（BS38-058）を混ぜる（先頭・末尾どちらでも拾えるよう先頭側にも配置）
    s.players.p2.deck = [
        VANILLA_1,
        VANILLA_1,
        YAMANSHII,
        VANILLA_1,
        VANILLA_1,
        VANILLA_1,
        ...Array.from({ length: 20 }, () => VANILLA_1),
    ]
    const deckBefore = s.players.p2.deck.length
    placeBurst(s, "p1", GENERAL)
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(takeLifeAndResolve(s, "p1") === null, "F18：ライフで受けて解決する")
    // 非対話モードなのでバーストが自動発動し、6枚破棄＋相手1体破壊＋BS38-047無償召喚まで完了する
    assert(s.players.p2.deck.length === deckBefore - 6, `F18：コスト6のアタッカーぶん6枚破棄される（残り${s.players.p2.deck.length}）`)
    assert(s.players.p2.field.spirits.length === 1, `F18：アルティメット破棄により相手スピリット1体が破壊される（残り${s.players.p2.field.spirits.length}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GENERAL), "F18：BS38-047が無償召喚される")
}

console.log("=== 4. F18 attackerCost（BS38-047-1）：動かない（アタック外の効果ライフ減少→0枚破棄・破壊なし・召喚のみ） ===")
{
    const s = game("f18-no-attack")
    s.turnPlayer = "p2"
    s.phase = "main"
    put(s, "p2", SPIRIT_6, 1)
    s.players.p2.deck = [YAMANSHII, ...Array.from({ length: 20 }, () => VANILLA_1)]
    const deckBefore = s.players.p2.deck.length
    placeBurst(s, "p1", GENERAL)
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.deck.length === deckBefore, "F18非アタック：アタック中でないのでデッキ破棄は0枚")
    assert(s.players.p2.field.spirits.length === 1, "F18非アタック：破壊は起きない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GENERAL), "F18非アタック：自身のみ無償召喚される")
}

console.log("=== 5. F19 lowestCost（BS38-059-1）：動く（召喚時Uトリガー・同コスト2体から対話で1体選択・高コストは候補外） ===")
{
    const s = game("f19-summon", true)
    s.phase = "main"
    const low1 = put(s, "p2", VANILLA_1, 1) // コスト1
    const low2 = put(s, "p2", VANILLA_1, 1) // コスト1
    const high3 = put(s, "p2", ASHIKA, 1) // コスト3（候補外）
    s.players.p2.deck.unshift(VANILLA_1) // コスト1 < 6 でUトリガーヒット
    s.players.p1.hand = [ADMIRAL]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates !== undefined, "F19：召喚時Uトリガーヒットで対象選択待ちになる")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.length === 2 && cands.includes(low1.instanceId) && cands.includes(low2.instanceId), "F19：最小コストの2体だけが候補に入る")
    assert(!cands.includes(high3.instanceId), "F19：より高コストのスピリットは候補外")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: low1.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low1.instanceId), "F19：選んだ最小コスト1体が破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === low2.instanceId), "F19：選ばなかった同コスト1体は残る（Q19465）")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === high3.instanceId), "F19：高コストは残る")
}

console.log("=== 6. F19 lowestCost（BS38-059-1）：アタック時Uトリガー（高コスト除外・アルティメット除外） ===")
{
    const s = game("f19-attack")
    s.phase = "attack"
    const adm = put(s, "p1", ADMIRAL, 1)
    const oppCost3 = put(s, "p2", ASHIKA, 1) // コスト3（最小スピリット）
    const oppCost6 = put(s, "p2", SPIRIT_6, 1) // コスト6（候補外）
    s.players.p2.deck.unshift(VANILLA_1) // ヒット
    handleAction(s, "p1", { type: "attack", instanceId: adm.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCost3.instanceId), "F19アタック時：最小コストのスピリットが破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppCost6.instanceId), "F19アタック時：高コストスピリットは破壊されない")
}

console.log("=== 7. BS38-024 スタートル（スピリットソウル白・Lv2アルティメット存在時のBP+5000＆破壊耐性） ===")
{
    const s = game("bs38-024")
    const st = put(s, "p1", STARTLE, 2) // Lv2 (BP3000)
    const oppSrc = put(s, "p2", VANILLA_1, 1) // 相手効果の発生源
    // スピリットソウル：白（自身白シンボル1＋スピリットソウル白1＝白軽減2でコスト5→3）
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 3, "BS38-024：白アルティメット召喚時に白シンボルが1つ追加されコスト5→3")
    // アルティメットなし：BP3000
    assert(effectiveBp(s, "p1", st) === 3000, "BS38-024：アルティメットなし時はBP3000")
    // アルティメットあり：BP+5000（8000）・相手の効果で破壊されない
    const ult = put(s, "p1", YAMANSHII, 1)
    assert(effectiveBp(s, "p1", st) === 8000, "BS38-024：自分のアルティメットがいる間はBP+5000（8000）")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === st.instanceId), "BS38-024：自分のアルティメットがいる間は相手の効果で破壊されない")
    // アルティメットが離れるとBP+5000と破壊耐性が消える
    s.players.p1.field.ultimates = s.players.p1.field.ultimates.filter((x) => x.instanceId !== ult.instanceId)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", st) === 3000, "BS38-024：アルティメット離脱でBP+5000が消える")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === st.instanceId), "BS38-024：アルティメット離脱後は相手の効果で破壊される")
}

console.log("=== 8. BS38-040 ツチブタギア（deckMillBonus・自分のアタックステップのみ+1枚） ===")
{
    const s = game("bs38-040")
    put(s, "p1", TSUCHIBUTA, 1)
    s.phase = "main"
    const d0 = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(s.players.p2.deck.length === d0 - 2, "BS38-040：メインステップ中はデッキ破棄が増えない（2枚）")
    s.phase = "attack"
    const d1 = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(s.players.p2.deck.length === d1 - 3, "BS38-040：自分のアタックステップ中は相手へのデッキ破棄が+1枚（3枚）")
}

console.log("=== 9. BS38-041 アシカモシカ＆BS38-042 チョウチンリザード ===")
{
    // BS38-041：バーストありで召喚→コア+1、なしで召喚→コア+0
    const s1 = game("bs38-041-on")
    s1.phase = "main"
    placeBurst(s1, "p1", ZEKKOU)
    s1.players.p1.hand = [ASHIKA]
    handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const a1 = s1.players.p1.field.spirits.find((x) => x.cardId === ASHIKA)
    assert(a1 !== undefined && a1.cores === 2, `BS38-041：バーストセット中に召喚するとボイドからコア+1（コア${a1?.cores}）`)

    const s2 = game("bs38-041-off")
    s2.phase = "main"
    s2.players.p1.hand = [ASHIKA]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const a2 = s2.players.p1.field.spirits.find((x) => x.cardId === ASHIKA)
    assert(a2 !== undefined && a2.cores === 1, "BS38-041：バースト未セットならコア増加なし")

    // BS38-042：召喚時1ドロー1破棄＋スピリットソウル青
    const s3 = game("bs38-042")
    s3.phase = "main"
    s3.players.p1.hand = [CHOUCHIN, VANILLA_1]
    const trashBefore = s3.players.p1.trashCards.length
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p1.hand.length === 1 && s3.players.p1.trashCards.length === trashBefore + 1, "BS38-042：召喚時に1ドローして手札1枚を破棄する")
    // スピリットソウル：青（自身シンボル1＋スピリットソウル1＝青軽減2）
    assert(effectiveCost(s3, "p1", getCard(YAMANSHII)) === 4, "BS38-042：アルティメット召喚時に青シンボルが1つ追加されコスト6→4")
}

console.log("=== 10. BS38-044-e1＆BS38-047-e2＆BS38-059-e3（獄海シナジー・破壊耐性・シンボル追加） ===")
{
    const s = game("bs38-gokukai")
    const sq = put(s, "p1", SQUIDMEN, 1)
    const gen = put(s, "p1", GENERAL, 3) // Lv2
    const adm = put(s, "p1", ADMIRAL, 3) // Lv4
    // BS38-047-e2：自分のアタックステップ中、「獄海」に青シンボル+1
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(sq) === 2, "BS38-047-e2：自分アタックステップ中、獄海勇士スキッドメンのシンボルが+1（2）")
    assert(instanceSymbolCount(gen) === 2, "BS38-047-e2：自分アタックステップ中、獄海将軍自身のシンボルも+1（2）")
    assert(instanceSymbolCount(adm) === 2, "BS38-047-e2：自分アタックステップ中、獄海提督アルティメットのシンボルも+1（2）")
    // BS38-044-e1：バーストセット中、相手による破壊時に疲労状態で残る
    placeBurst(s, "p1", ZEKKOU)
    destroySpirit(s, "p1", sq.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sq.instanceId && x.isRested), "BS38-044-e1：バーストセット中、相手による破壊時に疲労状態で場に残る")
    // BS38-059-e3：Lv4、相手の効果で「獄海」破壊時に疲労状態で残る
    destroySpirit(s, "p1", gen.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === gen.instanceId && x.isRested), "BS38-059-e3：相手の効果で破壊された獄海将軍が疲労状態で場に残る")
}

console.log("=== 11. BS38-058 黄金爆獣ダッシュ・ヤマンシー（召喚/アタック時Uトリガー最高Lv＋Lv4アタック時手札枚数破棄） ===")
{
    const s = game("bs38-058")
    s.phase = "main"
    const tb = put(s, "p1", TSUCHIBUTA, 1) // 爆蒼・Lv1（最高Lv3）
    assert(currentLevel(tb).level === 1, "BS38-058前提：ツチブタギアはLv1")
    s.players.p2.deck.unshift(VANILLA_1) // 召喚時Uトリガーヒット
    s.players.p1.hand = [YAMANSHII]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) // Lv3で召喚
    assert(currentLevel(tb).level === 3, "BS38-058-e1：召喚時Uトリガーヒットで爆蒼スピリットが最高Lv（Lv3）扱いになる")
    const ym = s.players.p1.field.ultimates.find((x) => x.cardId === YAMANSHII)!
    assert(currentLevel(ym).level === 5, "BS38-058-e1：自身も爆蒼アルティメットなので最高Lv（Lv5）扱いになる")

    // アタック時（e2 Uトリガー＋e3 Lv4〜5 相手手札枚数ぶん破棄）
    s.phase = "attack"
    s.players.p2.hand = [VANILLA_1, VANILLA_1, VANILLA_1] // 手札3枚
    s.players.p2.deck.unshift(VANILLA_1) // アタック時Uトリガーヒット用
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: ym.instanceId })
    // Uトリガーで1枚トラッシュ＋相手手札3枚＋ツチブタギア+1枚＝4枚破棄 → 合計5枚減少
    assert(s.players.p2.deck.length === deckBefore - 5, `BS38-058-e2/e3：Uトリガー1枚＋手札3枚＋ツチブタギア+1枚で計5枚減る（残り${s.players.p2.deck.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1799）")
