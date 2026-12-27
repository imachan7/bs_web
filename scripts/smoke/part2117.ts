// smoke パート2117（BS51 u02：BS51-RV011・039・045・CP03・048・050・051・052・056・058・CP04・RV013 の12枚）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    endTurn,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
} from "./helpers"
import type { GameAction, GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { removeCores } from "../../server/src/logic/removal"
import { canBlock } from "../../shared/block"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { kourinCheck } from "../../shared/rules/kourin"
import { grantedColorsOf, instanceSymbolColors } from "../../shared/rules/symbols"

const NECROMANCY = "BS51-RV011" // ネクロマンシー
const WASP_A = "BS51-039" // 蜂弓騎士クロアナ・ワスプ・A
const DARWIN = "BS51-045" // 筆頭騎士ダーウィン
const USUBAKAGEROU = "BS51-CP03" // 黒蟲の妖刀ウスバカゲロウ
const KIKOUHEI = "BS51-048" // 汎性・天照機巧兵
const TAJIKARAO = "BS51-050" // 攻性・天照機巧タジカラオ
const TAMANOOYA = "BS51-051" // 砲性・天照機巧タマノオヤ
const FUTODAMA = "BS51-052" // 防性・天照機巧フトダマ
const VARAHA = "BS51-056" // ヴィシュナーガ・ヴァラーハ
const HIKAHIME = "BS51-058" // 天照機巧・第一位 日華比売
const CROWN_SOLAR = "BS51-CP04" // 天空の光剣クラウン・ソーラー
const KOUYOKU = "BS51-RV013" // 光翼之太刀

// 補助カード（既存カード）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const MEIFU_NEXUS = "BS06-077" // 冥府の深淵（紫ネクサス・名前に「冥府」）
const ULT_COST4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・Lv3 BP6000）
const HIEN = "BS31-003" // ヒエンドラゴン（赤・コスト3・家臣/武竜）
const SHIROGANE = "BS33-035" // 機巧竜シロガネドラゴン（白・コスト4・機巧/甲竜・召喚時バウンス）
const KOURYU_COST2 = "BS46-039" // スコレステッドゲッコー（白・コスト2・甲竜）
const BURST_SPIRIT = "BSC15-010" // ブリガン・ゴレム（バーストで召喚）
const COST8_SP = "BS34-048" // 黄・コスト8

function newGame(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (soul) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, cores = 3) {
    const host = putSpirit(s, pid, hostCardId, cores)
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [{ instanceId: brave.instanceId, slot: "single" }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

function answer(s: GameState, action: GameAction): void {
    const pc = s.pendingChoice
    assert(pc !== null, "選択待ちがある")
    const err = handleAction(s, pc!.pid, action)
    assert(err === null, `選択応答が通る（${pc!.prompt} / ${err ?? ""}）`)
}

function driveZeroCounter(s: GameState, zeroCardId: string | null, payReturn: boolean): number {
    let prompts = 0
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.zeroCounter?.stage === "present") {
            prompts++
            if (zeroCardId === null) {
                answer(s, { type: "resolveChoice" })
            } else {
                const opt = pc.options?.find((o) => o.includes(getCard(zeroCardId).name))
                assert(opt !== undefined, `${getCard(zeroCardId).name}を提示できる`)
                answer(s, { type: "resolveChoice", option: opt! })
            }
        } else if (pc.zeroCounter?.stage === "addMore") {
            answer(s, { type: "resolveChoice" })
        } else if (pc.prompt.includes("手札に戻しますか") || pc.prompt.includes("トラッシュに置くことで")) {
            if (!payReturn) {
                answer(s, { type: "resolveChoice" })
            } else {
                const opt = pc.options?.find((o) => o.includes("発動") || o.includes("支払")) ?? pc.options![0]!
                answer(s, { type: "resolveChoice", option: opt, paySources: pc.effectCostPay?.suggestByOption?.[0] ?? [] } as GameAction)
            }
        } else if (pc.effectCostPay) {
            if (!payReturn && pc.optional) {
                answer(s, { type: "resolveChoice" })
            } else {
                answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
            }
        } else if (pc.kind === "target") {
            answer(s, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option") {
            answer(s, { type: "resolveChoice", option: pc.options![0]! })
        } else {
            answer(s, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return prompts
}

function freeSummonFromHand(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].hand = [cardId, ...s.players[pid].hand]
    resolveAction(s, pid, null, { type: "sequence", actions: [{ type: "summon", from: "hand" }] } as never)
    for (let i = 0; i < 10 && s.pendingChoice?.effectCostPay; i++) {
        const pc = s.pendingChoice
        answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay!.suggestByOption?.[0] ?? [] } as GameAction)
    }
}

console.log("=== 1. BS51-RV011 ネクロマンシー（e1: ゼロカウンター / e2: メイン） ===")
{
    // e1: ノーコスト召喚に割り込み → デッキ下バウンス → 1コア払って手札に戻る
    const s = newGame("rv011-pay")
    s.players.p2.hand = [NECROMANCY]
    s.players.p2.reserve = 3
    freeSummonFromHand(s, "p1", VANILLA)
    const prompts = driveZeroCounter(s, NECROMANCY, true)
    assert(prompts === 1, "ゼロカウンター提示が出る")
    assert(s.players.p1.field.spirits.length === 0, "相手スピリットがデッキ下に戻る")
    assert(s.players.p2.hand.includes(NECROMANCY), "1コア支払いでネクロマンシーが手札に戻る")
    assert(s.players.p2.trashCores >= 1, "1コアがトラッシュに置かれる")

    // e1: 1コア支払いを断るとトラッシュへ
    const s2 = newGame("rv011-decline-pay")
    s2.players.p2.hand = [NECROMANCY]
    s2.players.p2.reserve = 3
    freeSummonFromHand(s2, "p1", VANILLA)
    driveZeroCounter(s2, NECROMANCY, false)
    assert(s2.players.p1.field.spirits.length === 0, "バウンス自体は起きる")
    assert(!s2.players.p2.hand.includes(NECROMANCY) && s2.players.p2.trashCards.includes(NECROMANCY), "断るとトラッシュへ")

    // e1 否定: バースト効果での召喚には割り込まない
    const s3 = newGame("rv011-burst-no")
    s3.players.p2.hand = [NECROMANCY]
    placeBurst(s3, "p1", BURST_SPIRIT)
    assert(s3.players.p1.burst !== null, "バーストがセットされている")

    // e2: メイン効果でトラッシュの「冥府」を含むカードを手札に戻す
    const s4 = newGame("rv011-main")
    s4.players.p1.trashCards = [MEIFU_NEXUS, VANILLA]
    resolveMagic(s4, "p1", NECROMANCY, "main")
    assert(s4.pendingChoice === null, "候補1枚なので自動で戻る")
    assert(s4.players.p1.hand.includes(MEIFU_NEXUS), "冥府の深淵が手札に戻る")
    assert(s4.players.p1.trashCards.includes(VANILLA), "冥府を含まないカードはトラッシュに残る")
}

console.log("=== 2. BS51-039 蜂弓騎士クロアナ・ワスプ・A（e1: 召喚時 / e2: Lv2コア下限） ===")
{
    // e1: 相手スピリット重疲労＋「A」を含む自分スピリット3体までコア+1
    const s = newGame("039-e1")
    const a1 = putSpirit(s, "p1", WASP_A, 1)
    const a2 = putSpirit(s, "p1", WASP_A, 1)
    const nonA = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", a1, "onSummon")
    assert(s.pendingChoice === null, "相手1体・Aスピリット2体なのでそのまま解決")
    assert(opp.isRested && opp.heavyRested === true, "相手スピリットが重疲労する")
    assert(a1.cores === 2 && a2.cores === 2, "名前にAを含む2体にコア+1")
    assert(nonA.cores === 1, "名前にAを含まないスピリットには置かれない")

    // e2: Lv2の間、自分の「殻人」は相手の効果でコアが3個未満にならない
    const s3 = newGame("039-e2-check")
    const k1 = putSpirit(s3, "p1", WASP_A, 4) // Lv2 殻人
    s3.interactiveTargets = false
    resolveAction(s3, "p2", null, { type: "removeCores", from: ["spirit"], to: "reserve", count: 3 })
    assert(k1.cores === 3, "Lv2の殻人は相手効果で3個未満にならない")
    // 非殻人は3個未満になる
    const s3b = newGame("039-e2-non-kakujin")
    putSpirit(s3b, "p1", WASP_A, 3) // Lv2
    const other = putSpirit(s3b, "p1", VANILLA, 4)
    removeCores(s3b, "p1", other, 3, {
        kind: "effect",
        actorPid: "p2",
        sourceType: "magic",
        sourceColors: ["purple"],
        sourceInstanceId: undefined,
        sourceCardId: undefined,
        extraSourceTypes: undefined,
        scope: "targeted",
    })
    assert(other.cores === 1, "非殻人は3個未満になる")
    // Lv1では無効
    const s4 = newGame("039-e2-lv1")
    const kLv1 = putSpirit(s4, "p1", WASP_A, 2) // Lv1
    s4.interactiveTargets = false
    resolveAction(s4, "p2", null, { type: "removeCores", from: ["spirit"], to: "reserve", count: 1 })
    assert(kLv1.cores === 1, "Lv1ではコア3個下限が働かない")
}

console.log("=== 3. BS51-045 筆頭騎士ダーウィン（e1: アタック開始時 / e2: Lv2ライフ貫通） ===")
{
    // e1: 手札＋手元からコスト5以下「殻人」を1コストで2体まで召喚 → 手札すべて破棄で3ドロー
    const s = newGame("045-e1-ok")
    putSpirit(s, "p1", DARWIN, 1)
    s.players.p1.hand = [WASP_A, DARWIN, VANILLA] // DARWINはコスト6なので対象外
    s.players.p1.tegamoto = [WASP_A]
    s.players.p1.reserve = 5
    toAttackPhase(s)
    // 1枚目（手札または手元のWASP_A）を選択
    assert(s.pendingChoice !== null, "召喚候補の選択待ちが出る")
    const c1 = s.pendingChoice!
    const candCount = c1.cardIndices?.length ?? c1.options?.length ?? 0
    assert(candCount === 2, `コスト5以下の殻人2枚（手札1＋手元1）だけが候補（実際:${candCount}）`)
    if (c1.cardIndices) answer(s, { type: "resolveChoice", cardIndex: c1.cardIndices[0]! })
    else answer(s, { type: "resolveChoice", option: c1.options![0]! })
    // 支払い
    if (s.pendingChoice?.effectCostPay) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]!, paySources: s.pendingChoice.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
    }
    // 召喚時の重疲労＋コア置き等があれば進める／2枚目の召喚はスキップ（1体召喚済み）
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.prompt.includes("破棄") || pc.prompt.includes("ドロー")) {
            // 手札すべて破棄して3ドローを選ぶ
            const opt = pc.options?.find((o) => !o.includes("しない")) ?? pc.options![0]!
            answer(s, { type: "resolveChoice", option: opt })
        } else if (pc.optional && (pc.cardIndices || pc.prompt.includes("召喚"))) {
            // 2枚目は召喚しない
            answer(s, { type: "resolveChoice" })
        } else if (pc.kind === "target") {
            answer(s, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option") {
            answer(s, { type: "resolveChoice", option: pc.options![0]! })
        } else {
            answer(s, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        }
    }
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === WASP_A).length === 1, "コスト5以下殻人を召喚した")
    assert(s.players.p1.hand.length === 3, "手札をすべて破棄して3枚ドローした")

    // e1 否定: 1体も召喚しなかったら破棄・ドローは起きない
    const s2 = newGame("045-e1-skip")
    putSpirit(s2, "p1", DARWIN, 1)
    s2.players.p1.hand = [WASP_A, VANILLA]
    toAttackPhase(s2)
    assert(s2.pendingChoice !== null, "召喚選択が出る")
    answer(s2, { type: "resolveChoice" }) // 召喚しない
    assert(s2.pendingChoice === null, "0体召喚なら破棄確認も出ない")
    assert(s2.players.p1.hand.length === 2, "手札はそのまま")

    // e2: Lv2 殻人スピリットのアタックで相手ライフ減少 → 追加でライフ1個をトラッシュへ（同名ターン1回）
    const s3 = newGame("045-e2")
    const d1 = putSpirit(s3, "p1", DARWIN, 3) // Lv2
    const d2 = putSpirit(s3, "p1", DARWIN, 3) // 2体目（同名ターン1回検証用）
    toAttackPhase(s3)
    // 1回目アタック（相手ノーブロックでライフ減少）
    assert(handleAction(s3, "p1", { type: "attack", instanceId: d1.instanceId }) === null, "1回目アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "フラッシュp2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "フラッシュp1パス")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ノーブロック")
    assert(s3.players.p2.life === 3, "アタック1点＋e2で1点＝合計2点減る")
    assert(s3.players.p2.trashCores === 1, "e2で減った1個はトラッシュへ")
    // 2回目アタック（同名ターン1回なので追加貫通は起きない）
    assert(handleAction(s3, "p1", { type: "attack", instanceId: d2.instanceId }) === null, "2回目アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "フラッシュp2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "フラッシュp1パス")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ノーブロック")
    assert(s3.players.p2.life === 2, "同名ターン1回なので2回目は通常1点のみ減少")
    assert(s3.players.p2.trashCores === 1, "トラッシュのコアは増えない")
}

console.log("=== 4. BS51-CP03 黒蟲の妖刀ウスバカゲロウ（e1: アクセル / e2: 合体アタック時） ===")
{
    // e1: アクセル使用 → バトル中相手バースト発揮不可 → 手元へ
    const s = newGame("cp03-e1-tegamoto")
    const att = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [USUBAKAGEROU]
    s.players.p1.reserve = 8
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP03-e1" }) === null, "アクセル使用")
    if (s.pendingChoice?.effectCostPay) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]!, paySources: s.pendingChoice.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
    }
    // 手元に置くか1コスト召喚か選ぶ → 手元に置く（断る）
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("手元") || o.includes("しない"))
        if (opt) answer(s, { type: "resolveChoice", option: opt })
        else answer(s, { type: "resolveChoice" })
    }
    assert(s.players.p1.tegamoto.includes(USUBAKAGEROU), "アクセル後に手元に置かれる")
    assert(
        s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")),
        "バトル中相手のバースト効果発揮不可が積まれる",
    )

    // e1: 1コスト支払って召喚するルート
    const s2 = newGame("cp03-e1-summon")
    const att2 = putSpirit(s2, "p1", DARWIN, 1) // コスト6（合体条件5以上）
    s2.players.p1.hand = [USUBAKAGEROU]
    s2.players.p1.reserve = 8
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP03-e1" }) === null, "アクセル使用")
    for (let i = 0; i < 15 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.effectCostPay) {
            answer(s2, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
        } else if (pc.kind === "option") {
            const summonOpt = pc.options?.find((o) => o.includes("召喚")) ?? pc.options![0]!
            answer(s2, { type: "resolveChoice", option: summonOpt })
        } else if (pc.kind === "target") {
            answer(s2, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            answer(s2, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        }
    }
    assert(!s2.players.p1.tegamoto.includes(USUBAKAGEROU), "手元には置かれない")
    const summonedBrave =
        s2.players.p1.field.spirits.some((sp) => sp.cardId === USUBAKAGEROU) ||
        s2.players.p1.field.combinedBraves.some((b) => b.cardId === USUBAKAGEROU)
    assert(summonedBrave, "手元に置く代わりに1コストで召喚された")

    // e2: 合体アタック時、BP勝負で相手スピリットだけ破壊 → 相手ライフ1個をトラッシュへ
    const s3 = newGame("cp03-e2")
    const { host } = putCombined(s3, "p1", DARWIN, USUBAKAGEROU, 3)
    const opp = putSpirit(s3, "p2", VANILLA, 1) // BP1000
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s3, "p2", { type: "block", instanceId: opp.instanceId }) === null, "相手ブロック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "ブロック後p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "ブロック後p1パス")
    assert(s3.players.p2.field.spirits.length === 0, "相手スピリットがBP破壊される")
    assert(s3.players.p2.life === 4 && s3.players.p2.trashCores === 1, "合体アタック時効果で相手ライフ1個がトラッシュへ")
}

console.log("=== 5. BS51-048 汎性・天照機巧兵（e1: 重装甲赤付与 / e2: 相手エンドステップ） ===")
{
    const s = newGame("048-e1")
    const kikou = putSpirit(s, "p1", KIKOUHEI, 1)
    const buryu = putSpirit(s, "p1", HIEN, 1) // 家臣/武竜
    const other = putSpirit(s, "p1", VANILLA, 1)
    assert(hasHeavyArmorAgainst(kikou, ["red"], s), "機巧に重装甲:赤が付く")
    assert(hasHeavyArmorAgainst(buryu, ["red"], s), "武竜に重装甲:赤が付く")
    assert(!hasHeavyArmorAgainst(kikou, ["blue"], s), "青には耐性なし")
    assert(!hasHeavyArmorAgainst(other, ["red"], s), "非武竜/機巧には付かない")

    // e2: 相手エンドステップ、ライフ減少なし＆Lv2でコア+1
    const s2 = newGame("048-e2-ok")
    const kLv2 = putSpirit(s2, "p2", KIKOUHEI, 2) // Lv2
    endTurn(s2)
    assert(kLv2.cores === 3, "ライフ減少なしの相手エンドステップでコア+1")

    // e2 否定: ライフが減ったターンは増えない
    const s3 = newGame("048-e2-lost")
    const kLv2b = putSpirit(s3, "p2", KIKOUHEI, 2)
    s3.lifeLostThisTurn = { p2: true }
    endTurn(s3)
    assert(kLv2b.cores === 2, "ライフが減っていたら増えない")
}

console.log("=== 6. BS51-050 攻性・天照機巧タジカラオ（e1: アタック / e2: ブロック / e3: 重装甲） ===")
{
    // e1: アタック時、ソウルコアありでコア+1＆バウンス
    const s = newGame("050-e1-soul")
    const t = putSpirit(s, "p1", TAJIKARAO, 1, true)
    putSpirit(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", t, "onAttack")
    assert(t.cores === 2, "アタック時コア+1")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "ソウルコアありでバウンス")

    // e1 否定: ソウルコアなしならバウンスしない
    const s2 = newGame("050-e1-nosoul")
    const t2 = putSpirit(s2, "p1", TAJIKARAO, 1, false)
    putSpirit(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", t2, "onAttack")
    assert(t2.cores === 2, "コア+1は起きる")
    assert(s2.players.p2.field.spirits.length === 1, "ソウルコアなしではバウンスしない")

    // e2: ブロック時、ソウルコアありでコア+1＆バウンス
    const s3 = newGame("050-e2")
    const t3 = putSpirit(s3, "p2", TAJIKARAO, 1, true)
    putSpirit(s3, "p1", VANILLA, 1)
    fireTrigger(s3, "p2", t3, "onBlock")
    assert(t3.cores === 2 && s3.players.p1.field.spirits.length === 0, "ブロック時もコア+1＆バウンス")

    // e3: Lv2重装甲赤/紫（Lv1では無し）
    const s4 = newGame("050-e3")
    const tLv1 = putSpirit(s4, "p1", TAJIKARAO, 1)
    assert(!hasHeavyArmorAgainst(tLv1, ["red"], s4), "Lv1は重装甲なし")
    tLv1.cores = 2
    refreshLevelAsOverrides(s4)
    assert(hasHeavyArmorAgainst(tLv1, ["red"], s4), "Lv2は赤耐性")
    assert(hasHeavyArmorAgainst(tLv1, ["purple"], s4), "Lv2は紫耐性")
    assert(!hasHeavyArmorAgainst(tLv1, ["white"], s4), "Lv2は白耐性なし")
}

console.log("=== 7. BS51-051 砲性・天照機巧タマノオヤ（e1: 重装甲 / e2: 相手エンドステップ任意バウンス） ===")
{
    const s = newGame("051-e1")
    const tm = putSpirit(s, "p1", TAMANOOYA, 1)
    assert(hasHeavyArmorAgainst(tm, ["purple"], s), "Lv1から紫耐性")
    assert(hasHeavyArmorAgainst(tm, ["white"], s), "Lv1から白耐性")
    assert(!hasHeavyArmorAgainst(tm, ["red"], s), "赤耐性なし")

    // e2: 相手エンドステップ、アルティメットも手札に戻せる
    const s2 = newGame("051-e2-ok")
    putSpirit(s2, "p2", TAMANOOYA, 2) // Lv2
    putUltimate(s2, "p1", ULT_COST4, 1)
    endTurn(s2)
    assert(s2.pendingChoice !== null, "任意ステップ効果の確認が出る")
    answer(s2, { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    if (s2.pendingChoice?.kind === "target") {
        answer(s2, { type: "resolveChoice", instanceId: s2.pendingChoice.candidates[0]! })
    }
    assert(s2.players.p1.field.ultimates.length === 0 && s2.players.p1.hand.includes(ULT_COST4), "アルティメットを手札に戻せる")

    // e2: 断るルート
    const s3 = newGame("051-e2-decline")
    putSpirit(s3, "p2", TAMANOOYA, 2)
    putSpirit(s3, "p1", VANILLA, 1)
    endTurn(s3)
    assert(s3.pendingChoice !== null, "任意確認が出る")
    answer(s3, { type: "resolveChoice" }) // 断る
    assert(s3.players.p1.field.spirits.length === 1, "断れば戻らない")
}

console.log("=== 8. BS51-052 防性・天照機巧フトダマ（e1: 赤扱い / e2: 重装甲付与 / e3: 疲労ブロック） ===")
{
    const s = newGame("052")
    const f = putSpirit(s, "p2", FUTODAMA, 2) // Lv2
    const buryu = putSpirit(s, "p2", HIEN, 1)
    const other = putSpirit(s, "p2", VANILLA, 1)
    assert(grantedColorsOf(f).includes("red"), "e1: 赤としても扱う")
    assert(hasHeavyArmorAgainst(buryu, ["purple"], s), "e2: 武竜に重装甲:紫")
    assert(hasHeavyArmorAgainst(f, ["white"], s), "e2: 機巧に重装甲:白")
    assert(hasHeavyArmorAgainst(f, ["blue"], s), "e2: 機巧に重装甲:青")
    assert(!hasHeavyArmorAgainst(other, ["purple"], s), "e2: 非対象はなし")

    // e3: 相手アタックステップ中、武竜/機巧は疲労ブロック可能
    buryu.isRested = true
    other.isRested = true
    const att = putSpirit(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(canBlock(s, "p2", buryu, "p1", att) === null, "e3: Lv2相手アタックステップ中は武竜が疲労ブロック可能")
    assert(canBlock(s, "p2", other, "p1", att) !== null, "e3: 非対象は疲労ブロック不可")
    f.cores = 1 // Lv1に下げる
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", buryu, "p1", att) !== null, "e3: Lv1では疲労ブロック不可")
}

console.log("=== 9. BS51-056 ヴィシュナーガ・ヴァラーハ（e1: 煌臨 / e2: 召喚時 / e3: 煌臨時） ===")
{
    // e1: 重装甲なしのコスト4甲竜に煌臨 → ソウルコアはトラッシュへ
    const s = newGame("056-kourin-trash")
    const base = putSpirit(s, "p1", SHIROGANE, 2) // コスト4 甲竜（重装甲なし）
    const lowCost = putSpirit(s, "p1", KOURYU_COST2, 1) // コスト2 甲竜（対象外）
    s.players.p1.hand = [VARAHA]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(typeof kourinCheck(s, "p1", 0, base.instanceId) !== "string", "コスト4以上甲竜に煌臨できる")
    assert(typeof kourinCheck(s, "p1", 0, lowCost.instanceId) === "string", "コスト2甲竜には煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "重装甲なし甲竜へ煌臨")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "重装甲なし甲竜への煌臨ではソウルコアがトラッシュへ行く")

    // e1 + e3: 重装甲持ちコスト4甲竜（BS51-048で重装甲付与）に煌臨 → ソウルコアを置いたまま煌臨＆煌臨時効果
    const s2 = newGame("056-kourin-keep")
    putSpirit(s2, "p1", KIKOUHEI, 1) // SHIROGANE（機巧/甲竜）に重装甲:赤を付与
    const base2 = putSpirit(s2, "p1", SHIROGANE, 2)
    const opp1 = putSpirit(s2, "p2", VANILLA, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    const opp3 = putSpirit(s2, "p2", VANILLA, 1) // SHIROGANEの召喚時バウンスが起きない確認用
    s2.players.p1.hand = [VARAHA]
    s2.players.p1.reserve = 6
    s2.players.p1.soulCore = { zone: "reserve" }
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: base2.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId }) === null, "煌臨実行")
    // 2体バウンス→煌臨元のSHIROGANEを1コスト召喚（召喚時効果スキップ）
    for (let i = 0; i < 20 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.effectCostPay) {
            answer(s2, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
        } else if (pc.kind === "target") {
            answer(s2, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option") {
            answer(s2, { type: "resolveChoice", option: pc.options![0]! })
        } else {
            answer(s2, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        }
    }
    const varahaInst = s2.players.p1.field.spirits.find((sp) => sp.cardId === VARAHA)!
    assert(varahaInst !== undefined, "ヴァラーハが場にいる")
    assert(s2.players.p1.soulCore?.zone === "reserve", "重装甲持ち甲竜への煌臨なのでソウルコアはトラッシュに行かない")
    assert(varahaInst.cores === 3, "煌臨元の2コア＋煌臨時効果1コア＝3コア")
    const summonedShirogane = s2.players.p1.field.spirits.find((sp) => sp.cardId === SHIROGANE)
    assert(summonedShirogane !== undefined && !summonedShirogane.isRested, "煌臨元の甲竜が回復状態で召喚される")
    assert(s2.players.p2.field.spirits.length === 1, "2体だけバウンスされ、シロガネの召喚時バウンスは発揮されない")
    void opp1
    void opp2
    void opp3

    // e2: 召喚時効果も同様に2体バウンス＋コア+1
    const s3 = newGame("056-e2")
    const v = putSpirit(s3, "p1", VARAHA, 1)
    putSpirit(s3, "p2", VANILLA, 1)
    putSpirit(s3, "p2", VANILLA, 1)
    fireTrigger(s3, "p1", v, "onSummon")
    assert(s3.players.p2.field.spirits.length === 0, "召喚時2体バウンス")
    assert(v.cores === 2, "召喚時コア+1")
}

console.log("=== 10. BS51-058 天照機巧・第一位 日華比売（e1: 重装甲付与 / e2: シンボル固定 / e3: ブロック不可） ===")
{
    const s = newGame("058")
    const h = putSpirit(s, "p1", HIKAHIME, 3) // Lv2 主君・コスト7
    const kashin = putSpirit(s, "p1", HIEN, 1) // 家臣・コスト3
    const other = putSpirit(s, "p1", VANILLA, 1)
    const cost8 = putSpirit(s, "p1", COST8_SP, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)

    // e1: 主君に重装甲:赤/紫/黄
    assert(hasHeavyArmorAgainst(h, ["red"], s), "e1: 主君に赤耐性")
    assert(hasHeavyArmorAgainst(h, ["purple"], s), "e1: 主君に紫耐性")
    assert(hasHeavyArmorAgainst(h, ["yellow"], s), "e1: 主君に黄耐性")
    assert(!hasHeavyArmorAgainst(kashin, ["yellow"], s), "e1: 非主君には付かない")

    // e2: 自分のアタックステップ中、コスト7以下の家臣/主君のシンボルを赤と白1つずつに固定
    assert(instanceSymbolColors(kashin).length === 1, "メインステップ中は通常シンボル")
    toAttackPhase(s)
    refreshLevelAsOverrides(s)
    const kSyms = instanceSymbolColors(kashin)
    const hSyms = instanceSymbolColors(h)
    assert(kSyms.length === 2 && kSyms.includes("red") && kSyms.includes("white"), "e2: 家臣コスト7以下が赤白固定")
    assert(hSyms.length === 2 && hSyms.includes("red") && hSyms.includes("white"), "e2: 主君コスト7以下が赤白固定")
    assert(instanceSymbolColors(other).length === 1, "e2: 非家臣/主君は変化なし")
    const c8Syms = instanceSymbolColors(cost8)
    assert(!c8Syms.includes("red") && !c8Syms.includes("white"), "e2: コスト8は対象外")

    // e3: 自分のアタックステップ中、主君は相手スピリットにブロックされない
    assert(canBlock(s, "p2", opp, "p1", h) !== null, "e3: 主君は相手スピリットにブロックされない")
    assert(canBlock(s, "p2", opp, "p1", kashin) === null, "e3: 非主君はブロックされる")
}

console.log("=== 11. BS51-CP04 天空の光剣クラウン・ソーラー（e1: アクセル / e2-e3: 合体アタック / e4-e5: 合体ブロック） ===")
{
    // e1: アクセルで自分スピリット1体がバトル中ブロックされない＋手元に置く
    const s = newGame("cp04-e1")
    const att = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CROWN_SOLAR]
    s.players.p1.reserve = 8
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP04-e1" }) === null, "アクセル使用")
    if (s.pendingChoice?.effectCostPay) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]!, paySources: s.pendingChoice.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
    }
    assert(s.pendingChoice === null, "自分スピリット1体なので自動解決")
    assert(s.players.p1.tegamoto.includes(CROWN_SOLAR), "使用後は手元に置かれる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(canBlock(s, "p2", opp, "p1", att) !== null, "バトル中ブロックされない")

    // e2 & e3: 合体アタック時、コア+1＆アタックステップ中1回だけ回復
    const s2 = newGame("cp04-e2-e3")
    const { host } = putCombined(s2, "p1", DARWIN, CROWN_SOLAR, 3)
    toAttackPhase(s2)
    host.isRested = true
    fireTrigger(s2, "p1", host, "onAttack")
    assert(host.cores === 4 && !host.isRested, "1回目アタック時: コア+1＆回復")
    host.isRested = true
    fireTrigger(s2, "p1", host, "onAttack")
    assert(host.cores === 5 && host.isRested, "2回目アタック時: コア+1は起きるが回復はステップ1回のため起きない")

    // e4 & e5: 合体ブロック時、コア+1＆アタックステップ中1回だけ回復
    const s3 = newGame("cp04-e4-e5")
    const { host: blk } = putCombined(s3, "p2", DARWIN, CROWN_SOLAR, 3)
    toAttackPhase(s3)
    blk.isRested = true
    fireTrigger(s3, "p2", blk, "onBlock")
    assert(blk.cores === 4 && !blk.isRested, "1回目ブロック時: コア+1＆回復")
    blk.isRested = true
    fireTrigger(s3, "p2", blk, "onBlock")
    assert(blk.cores === 5 && blk.isRested, "2回目ブロック時: コア+1は起きるが回復はステップ1回のため起きない")
}

console.log("=== 12. BS51-RV013 光翼之太刀（e1: ゼロカウンター / e2: フラッシュ） ===")
{
    // e1: ゼロカウンター → デッキ下バウンス → 1コア払って手札に戻る
    const s = newGame("rv013-e1")
    s.players.p2.hand = [KOUYOKU]
    s.players.p2.reserve = 3
    freeSummonFromHand(s, "p1", VANILLA)
    const prompts = driveZeroCounter(s, KOUYOKU, true)
    assert(prompts === 1, "光翼之太刀のゼロカウンター提示が出る")
    assert(s.players.p1.field.spirits.length === 0, "相手スピリットがデッキ下に戻る")
    assert(s.players.p2.hand.includes(KOUYOKU), "1コア支払いで手札に戻る")

    // e2: フラッシュでスピリット/アルティメット1体をターン中BP+3000＋疲労ブロック可能
    const s2 = newGame("rv013-e2")
    const ult = putUltimate(s2, "p2", ULT_COST4, 1) // Lv3 BP6000
    const att = putSpirit(s2, "p1", VANILLA, 1)
    ult.isRested = true
    toAttackPhase(s2)
    assert(canBlock(s2, "p2", ult, "p1", att) !== null, "使用前は疲労ブロック不可")
    resolveMagic(s2, "p2", KOUYOKU, "flash")
    assert(s2.pendingChoice === null, "対象1体なので自動解決")
    assert(effectiveBp(s2, "p2", ult) === 9000, "ターン中BP+3000")
    assert(canBlock(s2, "p2", ult, "p1", att) === null, "ターン中疲労ブロック可能")
}

console.log("part2117 OK ✅")
