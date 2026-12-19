// BS36 u07 検証（BS36-041・043・070・053・054。BS36-XX02 は part1631.ts で検証済み）
// - N6: suppressOpponentSpiritsDuringSummon（BS36-041。召喚宣言〜召喚完了まで相手スピリットの効果を無効化、Q5913）
// - F11: magicFreeUseFromHandOrTegamoto.allowBurstInsteadOfFlash（BS36-043。バースト/フラッシュ選択・thenPay 継続、Q5914・Q5915）
// - F12: spiritEffectsDisabledGrant の condition: { selfHasSoulCore: true } / phaseTurn.phase 省略（BS36-070）
// - F13: AuraCondition / symbolAddGrant / immunityGrant / triggered の ownHandAtMost（BS36-053・BS36-054、Q5925〜Q5927）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveCost } from "../../shared/cost"
import { effectiveBp, instanceSymbolCount, instEffectsSuppressed } from "../../shared/rules"

const JACK = "BS36-041"       // ジャックオーランタン（黄・コスト3・妖戒/漂精・N6）
const SUSERI = "BS36-043"     // お忍び姫 須勢理（黄・コスト4・戦姫/楽族・F11）
const APPLE = "BS36-070"      // No.29 アップルグッド（黄ネクサス・コスト3・F12）
const TWIN = "BS36-053"       // 辛異獣ツインヘッドライオン（青・コスト5・F13）
const SNAKE = "BS36-054"      // スネーキリン（青・コスト6・F13）

const MOMO = "BS36-039"       // 果物人モモピーチ（黄・コスト2・軽減Y2・漂精・N6なし比較用）
const LAFRANCE = "BS36-044"   // 果物人ラ・フラン（黄・コスト4・【増食：コスト5以下】）
const HAKUDOU = "BS32-034"    // ハクドウトカゲ（白・コスト5・Lv2: コスト3以下の軽減無効）
const SHIEN = "BS33-019"      // 紫煙獅子（紫・コスト6・Lv2: 効果召喚にコスト+5）
const DREAM = "BS14-107"      // 夢幻祈祷（黄マジック・バースト+フラッシュ・thenPay: flash）
const FUU = "BS14-112"        // 封渦斬（青マジック・バースト+フラッシュ・非黄/青バースト検証用）
const SCARECROW = "BS16-038"  // コスト3 効果持ちスピリット
const VANILLA = "BS01-002"    // ロクケラトプス（赤・コスト1）
const COST4 = "BS36-042"      // コスト4 比較用スピリット

function game(name: string): GameState {
    const s = createGame(name, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

console.log("=== 1. N6 BS36-041 通常召喚：相手ハクドウトカゲの軽減無効を受けない（動く／動かない） ===")
{
    const s = game("n6-hakudou")
    put(s, "p2", HAKUDOU, 3) // Lv2: コスト3以下の軽減無効
    put(s, "p1", MOMO, 1) // 黄シンボル1
    put(s, "p1", COST4, 1) // 黄シンボル2
    s.players.p1.hand = [JACK, MOMO]

    // 動く: BS36-041（コスト3・軽減Y2）は相手スピリットの効果を無効化して軽減できる → 支払コスト1
    const jackCost = effectiveCost(s, "p1", getCard(JACK))
    assert(jackCost === 1, `BS36-041 はハクドウトカゲ下でも軽減できコスト1（実際: ${jackCost}）`)

    // 動かない: N6を持たない BS36-039（コスト2・軽減Y2）はハクドウトカゲで軽減無効 → 支払コスト2
    const momoCost = effectiveCost(s, "p1", getCard(MOMO))
    assert(momoCost === 2, `N6なしの BS36-039 は軽減無効でコスト2（実際: ${momoCost}）`)
}

console.log("=== 2. N6 BS36-041 効果召喚（Q5913）：紫煙獅子の+5コストを受けない（動く／動かない） ===")
{
    // 動く: 増食で BS36-041 を召喚 → 紫煙獅子 Lv2 の +5 が適用されず、リザーブ不足でも召喚できる
    const s1 = game("n6-shien-works")
    put(s1, "p2", SHIEN, 3) // Lv2: 紫以外の効果召喚に +5 コスト
    s1.players.p1.hand = [LAFRANCE]
    s1.players.p1.reserve = 5 // ラ・フラン(4) + 配置1 = 5 → 召喚後の残りリザーブは0（+5払えない）
    s1.players.p1.deck = [JACK, VANILLA, ...Array(10).fill(VANILLA)]
    const r1 = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(r1 === null, `ラ・フラン召喚成功: ${r1 ?? ""}`)
    assert(s1.players.p1.field.spirits.some(sp => sp.cardId === JACK), "紫煙獅子下でも BS36-041 は増食で0コスト召喚できる")

    // 動かない: 同じ条件で N6 を持たない BS36-039（漂精・コスト2）は +5 を払えず召喚できない
    const s2 = game("n6-shien-blocks")
    put(s2, "p2", SHIEN, 3)
    s2.players.p1.hand = [LAFRANCE]
    s2.players.p1.reserve = 5
    s2.players.p1.deck = [MOMO, VANILLA, ...Array(10).fill(VANILLA)]
    const r2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(r2 === null, `ラ・フラン召喚成功(比較): ${r2 ?? ""}`)
    assert(!s2.players.p1.field.spirits.some(sp => sp.cardId === MOMO), "N6なしの BS36-039 は紫煙獅子の+5で召喚できない")
}

console.log("=== 3. BS36-041 ②破壊/消滅時ドロー・③Lv2メイン起動効果 ===")
{
    const s = game("jack-e2-e3")
    const jack = put(s, "p1", JACK, 3) // Lv2
    const opp = put(s, "p2", SCARECROW, 1)
    const beforeHand = s.players.p1.hand.length

    // ③ Lv2 メイン起動：疲労させて相手スピリット1体の効果をターン中無効
    const actRes = handleAction(s, "p1", { type: "activateAbility", instanceId: jack.instanceId, effectId: "BS36-041-e3" })
    assert(actRes === null, `BS36-041-e3 起動成功: ${actRes ?? ""}`)
    assert(jack.isRested, "BS36-041 が疲労する")
    assert(instEffectsSuppressed(opp), "対象相手スピリットの効果が無効になる")

    // ② 相手による破壊で1ドロー
    const p2Src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", p2Src, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.length === beforeHand + 1, `相手破壊で1ドロー（手札 ${s.players.p1.hand.length}）`)
}

console.log("=== 4. F11 BS36-043 アタック時：バースト効果とフラッシュ効果の選択＋thenPay継続（Q5915） ===")
{
    // 4a. 対話モードで「バースト効果」を選択 → ライフ+1＆thenPay確認が出る
    const s = game("f11-burst-interactive")
    s.interactiveTargets = true
    s.phase = "attack"
    const suseri = put(s, "p1", SUSERI, 3) // Lv2
    s.players.p1.hand = [DREAM] // 夢幻祈祷（黄・バースト: ライフ+1 + thenPay: flash）
    s.players.p1.reserve = 5

    const atkRes = handleAction(s, "p1", { type: "attack", instanceId: suseri.instanceId })
    assert(atkRes === null, `須勢理アタック成功: ${atkRes ?? ""}`)
    // optional: true の発揮確認が出た場合は「発動する」を選ぶ
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発動する")) {
        handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `使用選択が出る（実際: ${s.pendingChoice?.kind ?? "none"}）`)
    if (s.pendingChoice?.kind === "option") {
        const opts = s.pendingChoice.options ?? []
        assert(opts.some(o => o.includes("（フラッシュ効果）")), `フラッシュ効果の選択肢がある: ${opts.join(", ")}`)
        assert(opts.some(o => o.includes("（バースト効果）")), `バースト効果の選択肢がある: ${opts.join(", ")}`)
        const burstOpt = opts.find(o => o.includes("（バースト効果）"))!
        handleAction(s, "p1", { type: "resolveChoice", option: burstOpt })
    }
    assert(s.players.p1.life === 6, `バースト効果でライフ+1（実際: ${s.players.p1.life}）`)
    assert(s.players.p1.trashCards.includes(DREAM), "使用したマジックがトラッシュへ移動")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `Q5915: thenPay フラッシュ発揮の確認選択が出る（実際: ${s.pendingChoice?.kind ?? "none"}）`)

    // 4b. 対話モードで「フラッシュ効果」を選択 → バースト効果は発動せずライフ5のまま
    const s2 = game("f11-flash-interactive")
    s2.interactiveTargets = true
    s2.phase = "attack"
    const suseri2 = put(s2, "p1", SUSERI, 3)
    s2.players.p1.hand = [DREAM]
    handleAction(s2, "p1", { type: "attack", instanceId: suseri2.instanceId })
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.includes("発動する")) {
        handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" })
    }
    assert(s2.pendingChoice?.kind === "option", "フラッシュ選択テストで option 選択が出る")
    if (s2.pendingChoice?.kind === "option") {
        const flashOpt = (s2.pendingChoice.options ?? []).find(o => o.includes("（フラッシュ効果）"))!
        handleAction(s2, "p1", { type: "resolveChoice", option: flashOpt })
    }
    assert(s2.players.p1.life === 5, `フラッシュ効果選択時はライフ変化なし（実際: ${s2.players.p1.life}）`)

    // 4c. 動かない：黄以外のバースト持ちマジック（青の封渦斬）は対象外でマジック使用選択が出ない
    const s3 = game("f11-non-yellow")
    s3.interactiveTargets = true
    s3.phase = "attack"
    const suseri3 = put(s3, "p1", SUSERI, 3)
    s3.players.p1.hand = [FUU]
    handleAction(s3, "p1", { type: "attack", instanceId: suseri3.instanceId })
    if (s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.includes("発動する")) {
        handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" })
    }
    assert(s3.pendingChoice === null, `青マジックのみでは須勢理のマジック選択は出ない（実際: ${s3.pendingChoice?.kind ?? "none"}）`)
    assert(s3.players.p1.hand.includes(FUU), "青マジックは手札に残る")
}

console.log("=== 5. BS36-043 ①召喚時：マジック1枚破棄→2ドロー ===")
{
    const s = game("suseri-summon")
    s.players.p1.hand = [SUSERI, DREAM]
    const r = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(r === null, `須勢理召喚成功: ${r ?? ""}`)
    assert(s.players.p1.trashCards.includes(DREAM), "手札のマジックを破棄した")
    assert(s.players.p1.hand.length === 2, `2枚ドローした（手札 ${s.players.p1.hand.length}）`)
}

console.log("=== 6. F12 BS36-070 No.29 アップルグッド：自ターン・Lv2・ソウルコア条件（動く／動かない） ===")
{
    const s = game("f12-apple")
    const apple = putNexus(s, "p1", APPLE, 2) // Lv2（Lv2必要コア1）
    s.players.p1.soulCore = { zone: "instance", instanceId: apple.instanceId }
    const ownHyou = put(s, "p1", MOMO, 1) // 漂精（BP2000 → +3000 = 5000）
    const ownOther = put(s, "p1", VANILLA, 1) // 竜人（BP1000）
    const oppCost3 = put(s, "p2", SCARECROW, 1) // コスト3
    const oppCost4 = put(s, "p2", COST4, 1) // コスト4
    refreshLevelAsOverrides(s)

    // ① 漂精 BP+3000
    assert(effectiveBp(s, "p1", ownHyou) === 5000, `漂精はBP+3000（実際: ${effectiveBp(s, "p1", ownHyou)}）`)
    assert(effectiveBp(s, "p1", ownOther) === 1000, `非漂精はBP変化なし（実際: ${effectiveBp(s, "p1", ownOther)}）`)

    // ② 動く：自ターン・Lv2・ソウルコアあり → コスト3相手スピリットの効果無効
    assert(instEffectsSuppressed(oppCost3), "自ターン・Lv2・ソウルコアありで相手コスト3スピリットの効果が無効")
    // 動かない：相手コスト4は対象外
    assert(!instEffectsSuppressed(oppCost4), "相手コスト4スピリットは無効にならない")

    // 動かない：相手ターン
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(!instEffectsSuppressed(oppCost3), "相手ターンは無効にならない")
    s.turnPlayer = "p1"

    // 動かない：ソウルコアを外す
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(!instEffectsSuppressed(oppCost3), "ソウルコアが無ければ無効にならない")

    // 動かない：Lv1（コア0）
    apple.cores = 0
    refreshLevelAsOverrides(s)
    assert(!instEffectsSuppressed(oppCost3), "Lv1では無効にならない")
}

console.log("=== 7. F13 BS36-053 辛異獣ツインヘッドライオン：手札枚数条件（≤3耐性・≤2 BP/シンボル・≤1合計10破壊） ===")
{
    const s = game("f13-twin")
    const twin = put(s, "p1", TWIN, 5) // Lv3（基礎BP8000）
    const p2Src = put(s, "p2", VANILLA, 1)

    // 手札4枚：耐性なし・BP+10000なし・シンボル1
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", twin) === 8000, `手札4枚ではBP変化なし（${effectiveBp(s, "p1", twin)}）`)
    assert(instanceSymbolCount(twin) === 1, `手札4枚ではシンボル1（${instanceSymbolCount(twin)}）`)

    // 手札3枚：破壊耐性あり、BP+10000はまだなし
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", twin) === 8000, `手札3枚ではまだBP+10000なし（${effectiveBp(s, "p1", twin)}）`)
    resolveAction(s, "p2", p2Src, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.includes(twin), "手札3枚では相手の破壊効果を受けない")

    // 手札2枚：BP+10000＆青シンボル+1
    s.players.p1.hand = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", twin) === 18000, `手札2枚でBP+10000（${effectiveBp(s, "p1", twin)}）`)
    assert(instanceSymbolCount(twin) === 2, `手札2枚でシンボル+1（${instanceSymbolCount(twin)}）`)

    // 手札2枚でアタック：Lv3 合計コスト10破壊は動かない
    s.phase = "attack"
    const oppA = put(s, "p2", COST4, 1) // コスト4
    const oppB = put(s, "p2", SHIEN, 1) // コスト6（4+6=10）
    handleAction(s, "p1", { type: "attack", instanceId: twin.instanceId })
    assert(s.players.p2.field.spirits.includes(oppA) && s.players.p2.field.spirits.includes(oppB), "手札2枚ではLv3アタック時破壊は発揮しない")

    // 手札1枚でアタック：合計コスト10まで破壊が動く
    const s2 = game("f13-twin-atk1")
    s2.phase = "attack"
    const twin2 = put(s2, "p1", TWIN, 5)
    s2.players.p1.hand = [VANILLA]
    const oppA2 = put(s2, "p2", COST4, 1) // コスト4
    const oppB2 = put(s2, "p2", SHIEN, 1) // コスト6
    handleAction(s2, "p1", { type: "attack", instanceId: twin2.instanceId })
    assert(!s2.players.p2.field.spirits.includes(oppA2) && !s2.players.p2.field.spirits.includes(oppB2), "手札1枚以下なら合計コスト10まで相手スピリットを破壊")

    // 手札4枚だと破壊される（動かない確認）
    const s3 = game("f13-twin-hand4-destroy")
    const twin3 = put(s3, "p1", TWIN, 1)
    const p2Src3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", p2Src3, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s3.players.p1.field.spirits.includes(twin3), "手札4枚では破壊耐性が働かず破壊される")
}

console.log("=== 8. F13 BS36-054 スネーキリン：手札0枚で相手バースト確認・青以外は破棄（Q5927） ===")
{
    // 8a. 動く：手札0枚・相手バーストが非青（黄の夢幻祈祷）→ 破棄される
    const s1 = game("f13-snake-nonblue")
    s1.phase = "attack"
    const snake1 = put(s1, "p1", SNAKE, 3) // Lv2
    s1.players.p1.hand = []
    s1.players.p2.burst = DREAM // 黄
    s1.players.p2.burstSet = true
    handleAction(s1, "p1", { type: "attack", instanceId: snake1.instanceId })
    assert(s1.players.p2.burst === null, "手札0枚で非青バーストが破棄される")
    assert(s1.players.p2.trashCards.includes(DREAM), "破棄されたバーストが相手トラッシュへ行く")

    // 8b. Q5927 動く：手札0枚・相手バーストが青（封渦斬）→ 破棄されず裏向きで残る
    const s2 = game("f13-snake-blue")
    s2.phase = "attack"
    const snake2 = put(s2, "p1", SNAKE, 3) // Lv2
    s2.players.p1.hand = []
    s2.players.p2.burst = FUU // 青
    s2.players.p2.burstSet = true
    handleAction(s2, "p1", { type: "attack", instanceId: snake2.instanceId })
    assert(s2.players.p2.burst === FUU, "青のバーストは破棄されずに残る（Q5927）")

    // 8c. 動かない：Lv1では手札0枚でもバースト破棄は動かない
    const s3 = game("f13-snake-lv1")
    s3.phase = "attack"
    const snake3 = put(s3, "p1", SNAKE, 1) // Lv1
    s3.players.p1.hand = []
    s3.players.p2.burst = DREAM
    s3.players.p2.burstSet = true
    handleAction(s3, "p1", { type: "attack", instanceId: snake3.instanceId })
    assert(s3.players.p2.burst === DREAM, "Lv1ではバースト破棄は発動しない")

    // 8d. ① アタック時手札破棄→破棄枚数ぶんコスト5以下破壊
    const s4 = game("f13-snake-discard-destroy")
    s4.phase = "attack"
    const snake4 = put(s4, "p1", SNAKE, 1)
    s4.players.p1.hand = [VANILLA, VANILLA]
    const opp1 = put(s4, "p2", COST4, 1) // コスト4 ≤ 5
    const opp2 = put(s4, "p2", SCARECROW, 1) // コスト3 ≤ 5
    handleAction(s4, "p1", { type: "attack", instanceId: snake4.instanceId })
    assert(s4.players.p1.hand.length === 0, "手札を破棄した")
    assert(!s4.players.p2.field.spirits.includes(opp1) && !s4.players.p2.field.spirits.includes(opp2), "破棄枚数ぶんコスト5以下を破壊した")
}

console.log("part1663 OK")
