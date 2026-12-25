// smoke パート2006（S1 ステップ2 EffectPay 統一：freeSummonFromHand 系 + trashSummonOnNameSummoned + 追加7枚）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireTrigger,
    getCard,
    handleAction,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { battleLockedByConstraint, braveCostAsFor } from "../../shared/rules/constraints"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { attachBrave } from "../../server/src/logic/brave"
import { checkEffectPayText } from "../check-effect-pay-text"
import type { CardData } from "../../server/src/type"

// 追加7枚
const BS44_007 = "BS44-007" // ファルスクロス・ドラゴン（星竜召喚時 as:3、星竜バースト耐性、アタック時BP5000以下破壊→1ドロー）
const BS44_009 = "BS44-009" // 太陽黒星サンスポット・ドラゴン（星竜召喚時 as:3、召喚時BP10000以下破壊効果封じ、アタック時1ドロー）
const BS44_010 = "BS44-010" // 太陽皇ヘリオスフィア・ドラゴン（星竜召喚時 as:4、アタック開始時トラッシュコア回収→5個以上でBP10000以下破壊、アタック/ブロック時自BP以下破壊）
const BS45_015 = "BS45-015" // 黒死狼デスボーン・ガルム（界渡相手破壊時 as:4、アタック時界渡数コア除去）
const BS45_016 = "BS45-016" // 魔界騎士パンデガイズ（魔界相手破壊時 fixed:1、召喚時相手選択破壊、アタック時魔神トラッシュfixed:4召喚→アンブロッカブル）
const BS45_032 = "BS45-032" // 七大英雄獣アガメムノン（相手効果破棄時 fixed:1+3ドロー、剣獣BP勝利ライフ→トラッシュ、Lv2お互いソウルコア以外コア除去耐性）
const BS45_RV006 = "BS45-RV006" // 地球神剣ガイアノホコ（アルティメット召喚時 fixed:1、非XUアルティメット合体中コスト0＆バースト封じ）

// 補助カード
const STAR_DRAGON_LOW = "BS09-005" // 銀河竜アンドロメテオス（星竜・コスト4・赤軽減2）
const RED_VANILLA = "BS01-002" // 赤バニラ（BP3000・シンボル赤1）
const PURPLE_SYM = "BS01-030" // 紫スピリット（紫シンボル1）
const MAKAI_SPIRIT = "BS45-012" // 魔界従騎士アフザナック（カード名に「魔界」）
const MAJIN_SPIRIT = "BS45-RV002" // 魔界七将ベリオット（系統「魔神」）
const ON_DESTROY_SPIRIT = "BS34-010" // 破壊時効果持ちスピリット（BP5000以下）
const KENJYU_SPIRIT = "BS01-055" // 緑スピリット
const NO_FREE_SUMMON = "BS41-069" // noFreeSummonByEffect（効果で無償召喚できない）
const TRASH_FROZEN = "BS34-055" // trashFrozen（トラッシュのカードの効果を使えない）
const ULT_COST6_NO_XU = "SD28-008" // コスト6アルティメット（XUトリガーなし）
const SPIRIT_COST5 = "SD28-006" // コスト5スピリット（合体条件を満たすがアルティメットではない）
const TRASH_FREE_SUMMON = "BS11-004" // trashSummonOnNameSummoned pay:"free" (nameIncludes:"太陽")

console.log("=== 前提: 使用カードの機械確認 ===")
{
    assert(getCard(BS44_007).name === "ファルスクロス・ドラゴン", "BS44-007確認")
    assert(getCard(BS44_009).name === "太陽黒星サンスポット・ドラゴン", "BS44-009確認")
    assert(getCard(BS44_010).name === "太陽皇ヘリオスフィア・ドラゴン", "BS44-010確認")
    assert(getCard(BS45_015).name === "黒死狼デスボーン・ガルム", "BS45-015確認")
    assert(getCard(BS45_016).name === "魔界騎士パンデガイズ", "BS45-016確認")
    assert(getCard(BS45_032).name === "七大英雄獣アガメムノン", "BS45-032確認")
    assert(getCard(BS45_RV006).name === "地球神剣ガイアノホコ", "BS45-RV006確認")
    assert(getCard(STAR_DRAGON_LOW).family.includes("星竜"), "STAR_DRAGON_LOW確認")
    assert(getCard(ULT_COST6_NO_XU).type === "ultimate" && getCard(ULT_COST6_NO_XU).cost === 6, "ULT_COST6_NO_XU確認")
    assert(getCard(SPIRIT_COST5).type === "spirit" && getCard(SPIRIT_COST5).cost === 5, "SPIRIT_COST5確認")
    assert(getCard(MAJIN_SPIRIT).family.includes("魔神"), "MAJIN_SPIRIT確認")
    assert(getCard(TRASH_FREE_SUMMON).name === "プロミネンスワイバーン", "TRASH_FREE_SUMMON確認")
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
    s.players.p1.deck = Array(20).fill(RED_VANILLA)
    s.players.p2.deck = Array(20).fill(RED_VANILLA)
    s.phase = "main"
    s.turnPlayer = "p1"
    return s
}

let nextId = 100
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, nextId++, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, nextId++, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}

console.log("=== 1. BS44-007 / BS44-009 / BS44-010: { as: N } は軽減が効き、不足時は不発、対話・断り・AI も動く ===")
{
    // 1a: 非対話：赤シンボル1つ + 星竜召喚（合計赤シンボル2つ）→ BS44-007(as:3) は 3-2=1コスト+維持1=2コアで召喚される
    const s = game("p2006-1a")
    putSpirit(s, "p1", RED_VANILLA, 1) // 赤シンボル1
    s.players.p1.hand = [STAR_DRAGON_LOW, BS44_007]
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 0
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `星竜召喚に成功 (${err ?? "ok"})`)
    const summoned007 = s.players.p1.field.spirits.find((sp) => sp.cardId === BS44_007)
    assert(summoned007 !== undefined, "BS44-007-e1: 星竜召喚に誘発して手札から召喚された")
    // BS09-005(コスト4-赤軽減1=3) + BS44-007(as:3-赤軽減2=1) = 合計4コスト支払い
    assert(s.players.p1.trashCores === 4, `BS44-007-e1: 軽減後コストがトラッシュへ支払われた (trashCores=${s.players.p1.trashCores})`)
}
{
    // 1b: コア不足なら BS44-007 は召喚されない（確認も出ない）
    const s = game("p2006-1b", true)
    s.players.p1.hand = [STAR_DRAGON_LOW, BS44_007]
    // BS09-005(コスト4+維持1=5) + 残り1コア（BS44-007 の as:3-軽減1=2 + 維持1=3 に足りない）
    s.players.p1.reserve = 6
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "星竜召喚")
    assert(s.pendingChoice === null, "BS44-007-e1: コア不足では確認待ちが出ない")
    assert(s.players.p1.hand.includes(BS44_007), "BS44-007-e1: 手札に残る")
}
{
    // 1c: 対話ありでの確認・断り・AI legalMoves・承諾再開
    const s = game("p2006-1c", true)
    putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.hand = [STAR_DRAGON_LOW, BS44_007]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "星竜召喚")
    assert(s.pendingChoice?.handFreeSummon?.cardId === BS44_007, "対話: BS44-007 の召喚確認が出る")
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(aiMoves.length >= 2, `AI legalMoves が召喚する/しないを返す (count=${aiMoves.length})`)
    // 断る
    const beforeReserve = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚を断る")
    assert(s.players.p1.hand.includes(BS44_007), "断ったら手札に残る")
    assert(s.players.p1.reserve === beforeReserve, "断ったらコアは減らない")

    // 承諾してコア選択まで再開
    const s2 = game("p2006-1c-accept", true)
    putSpirit(s2, "p1", RED_VANILLA, 1)
    s2.players.p1.hand = [STAR_DRAGON_LOW, BS44_007]
    s2.players.p1.reserve = 10
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "星竜召喚")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚を承諾")
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.[0]) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0] }) === null, "置くコア数を選択")
    }
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BS44_007), "承諾後に BS44-007 が召喚された")
}
{
    // 1d: BS44-007-e2（自分のアタックステップ中、星竜は相手バースト耐性）と BS44-007-e3（アタック時BP5000以下破壊→1ドロー）
    const s = game("p2006-1d")
    const sp007 = putSpirit(s, "p1", BS44_007, 2) // Lv2
    const oppSp = putSpirit(s, "p2", RED_VANILLA, 1) // BP3000 <= 5000
    s.phase = "main"
    assert(boardResistanceAgainst(s, "p1", sp007, { actorPid: "p2", sourceType: "spirit", burst: true, op: "destroy", scope: "targeted" }) === null, "BS44-007-e2: メインステップはバースト耐性なし")
    toAttackPhase(s)
    assert(boardResistanceAgainst(s, "p1", sp007, { actorPid: "p2", sourceType: "spirit", burst: true, op: "destroy", scope: "targeted" }) !== null, "BS44-007-e2: 自分のアタックステップ中は星竜に相手バースト耐性")
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", sp007, "onAttack")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "BS44-007-e3: BP5000以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "BS44-007-e3: 破壊することで1枚ドロー")
}
{
    // 1e: BS44-009（e1: as:3 召喚 + BS11-004 trashSummonOnNameSummoned pay:"free" 同時検証, e2: 召喚時BP10000以下破壊+破壊時効果封じ, e3: アタック時1ドロー）
    const s = game("p2006-1e")
    putSpirit(s, "p1", RED_VANILLA, 1)
    const oppVictim = putSpirit(s, "p2", ON_DESTROY_SPIRIT, 1) // BP<=10000、破壊時効果あり
    s.players.p2.hand = [RED_VANILLA]
    s.players.p1.hand = [STAR_DRAGON_LOW, BS44_009]
    s.players.p1.trashCards = [TRASH_FREE_SUMMON] // 「太陽」を含む BS44-009 召喚でトラッシュから無償召喚
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "星竜召喚→BS44-009召喚")
    const sp009 = s.players.p1.field.spirits.find((sp) => sp.cardId === BS44_009)
    assert(sp009 !== undefined, "BS44-009-e1: 手札からコスト3として召喚された")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppVictim.instanceId), "BS44-009-e2: 召喚時でBP10000以下を破壊")
    assert(s.players.p2.hand.length === 1, "BS44-009-e2: 破壊したスピリットの破壊時効果（手札破棄→ドロー）は発揮されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TRASH_FREE_SUMMON), "BS11-004: trashSummonOnNameSummoned(pay:'free') が太陽召喚で発火")
    sp009!.cores = 3 // Lv2
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", sp009!, "onAttack")
    assert(s.players.p1.hand.length === handBefore + 1, "BS44-009-e3: Lv2アタック時1ドロー")
}
{
    // 1f: BS44-010（e1: as:4 召喚, e2: アタックステップ開始時トラッシュコア回収[ソウルコア除く]→5個以上で破壊, e3a/e3b: アタック/ブロック時自BP以下破壊）
    const s = game("p2006-1f")
    putSpirit(s, "p1", RED_VANILLA, 1)
    putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.hand = [STAR_DRAGON_LOW, BS44_010]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "星竜召喚→BS44-010召喚")
    const sp010 = s.players.p1.field.spirits.find((sp) => sp.cardId === BS44_010)
    assert(sp010 !== undefined, "BS44-010-e1: 手札からコスト4として召喚された")
    // トラッシュに通常コア5個＋ソウルコア1個（合計6）を置く → アタックステップ開始時に通常コア5個だけ回収され、相手BP10000以下を破壊
    s.players.p1.trashCores = 6
    s.players.p1.soulCore = { zone: "trash" }
    const oppA = putSpirit(s, "p2", RED_VANILLA, 1)
    toAttackPhase(s)
    assert(s.players.p1.soulCore.zone === "trash", "BS44-010-e2: ソウルコアはトラッシュに残る")
    assert(sp010!.cores >= 6, `BS44-010-e2: トラッシュから5個以上置かれた (cores=${sp010!.cores})`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "BS44-010-e2: 5個以上置いたのでBP10000以下を破壊")
    // e3a: アタック時自BP以下破壊
    const oppB = putSpirit(s, "p2", RED_VANILLA, 1)
    fireTrigger(s, "p1", sp010!, "onAttack")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "BS44-010-e3a: アタック時に自BP以下を破壊")
    // e3b: ブロック時自BP以下破壊
    const oppC = putSpirit(s, "p2", RED_VANILLA, 1)
    fireTrigger(s, "p1", sp010!, "onBlock")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC.instanceId), "BS44-010-e3b: ブロック時に自BP以下を破壊")
}

console.log("=== 2. BS45-015: 界渡破壊時 as:4（軽減あり）＆アタック時界渡数コア除去 ===")
{
    const s = game("p2006-2")
    putSpirit(s, "p1", PURPLE_SYM, 1)
    putSpirit(s, "p1", PURPLE_SYM, 1) // 紫シンボル2
    const kaiwata = putSpirit(s, "p1", BS44_007, 1) // 系統「界渡」
    s.players.p1.hand = [BS45_015]
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    // 相手によって破壊される
    destroySpirit(s, "p1", kaiwata.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const sp015 = s.players.p1.field.spirits.find((sp) => sp.cardId === BS45_015)
    assert(sp015 !== undefined, "BS45-015-e1: 界渡スピリットが相手によって破壊されて召喚された")
    // コスト4として - 紫軽減2 = 2コスト支払い + 維持1
    assert(s.players.p1.trashCores === 2, `BS45-015-e1: as:4 で紫軽減2が効き2コスト支払い (trashCores=${s.players.p1.trashCores})`)
    // アタック時: 界渡（BS45-015自身1体）につき相手スピリットからコア1個リザーブへ
    const oppTarget = putSpirit(s, "p2", RED_VANILLA, 3)
    fireTrigger(s, "p1", sp015!, "onAttack")
    assert(oppTarget.cores === 2, `BS45-015-e2: 界渡1体につき相手スピリットのコア1個をリザーブへ (cores=${oppTarget.cores})`)
}

console.log("=== 3. BS45-016: 魔界破壊時 fixed:1（軽減なし・noFreeSummonByEffect貫通・ソウルコア支払い可）＆召喚時・アタック時 ===")
{
    // 3a: 紫シンボル4つがあっても fixed:1 は軽減されず1コスト支払う。noFreeSummonByEffect 盤面でも召喚できる
    const s = game("p2006-3a")
    for (let i = 0; i < 4; i++) putSpirit(s, "p1", PURPLE_SYM, 1) // 紫シンボル4
    putSpirit(s, "p2", NO_FREE_SUMMON, 1) // 効果で無償召喚できない
    const makai = putSpirit(s, "p1", MAKAI_SPIRIT, 1)
    const oppSac = putSpirit(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = [BS45_016]
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    destroySpirit(s, "p1", makai.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const sp016 = s.players.p1.field.spirits.find((sp) => sp.cardId === BS45_016)
    assert(sp016 !== undefined, "BS45-016-e1: noFreeSummonByEffect 下でも fixed:1 で召喚された")
    assert(s.players.p1.trashCores === 1, `BS45-016-e1: 紫シンボル4でも軽減されず1コスト支払い (trashCores=${s.players.p1.trashCores})`)
    // 召喚時(BS45-016-e2): 相手のスピリット/アルティメット1体を相手が破壊する
    assert(s.players.p2.field.spirits.length === 1, `BS45-016-e2: 召喚時で相手が1体破壊した (残り=${s.players.p2.field.spirits.length})`)
    // Lv2アタック時(BS45-016-e3): トラッシュの魔神スピリットを fixed:4 で召喚 → このバトルの間ブロックされない
    sp016!.cores = 3
    s.players.p1.trashCards = [MAJIN_SPIRIT]
    s.players.p1.reserve = 6
    s.players.p1.trashCores = 0
    fireTrigger(s, "p1", sp016!, "onAttack")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAJIN_SPIRIT), "BS45-016-e3: トラッシュの魔神を4コスト支払って召喚")
    assert(s.players.p1.trashCores === 4, `BS45-016-e3: 軽減されず4コスト支払い (trashCores=${s.players.p1.trashCores})`)
    assert(
        s.timedEffects.some(
            (te) => te.target.kind === "instance" && te.target.instanceId === sp016!.instanceId && te.content.some((c) => c.type === "unblockable"),
        ),
        "BS45-016-e3: 召喚したのでブロックされないが付与された",
    )
    void oppSac
}

console.log("=== 4. BS45-032: 相手効果で手札破棄時 fixed:1 + 3ドロー（非対話・対話再開・trashFrozen封じ・自分効果では不発）＆e2/e3 ===")
{
    // 4a: 非対話：相手効果で破棄 → 1コスト支払って召喚 + 3枚ドロー
    const s = game("p2006-4a")
    s.players.p1.hand = [BS45_032]
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS45_032), "BS45-032-e1: 相手効果破棄で1コスト支払って召喚")
    assert(s.players.p1.trashCores === 1, `BS45-032-e1: fixed:1 で1コスト支払い (trashCores=${s.players.p1.trashCores})`)
    assert(s.players.p1.hand.length === 3, `BS45-032-e1: そうしたとき3枚ドロー (hand=${s.players.p1.hand.length})`)
}
{
    // 4b: 対話あり：確認→承諾→コア数選択を経て召喚＋3枚ドロー
    const s = game("p2006-4b", true)
    s.players.p1.hand = [BS45_032]
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.pendingChoice?.trashFreeSummon?.cardId === BS45_032, "BS45-032-e1(対話): 破棄後の召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚を承諾")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "置くコア数を選択")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS45_032), "BS45-032-e1(対話): 召喚完了")
    assert(s.players.p1.hand.length === 3, `BS45-032-e1(対話): 召喚後に3枚ドロー (hand=${s.players.p1.hand.length})`)
}
{
    // 4c: コア不足／trashFrozen（Q7346）／自分の効果で破棄 → いずれも召喚されない
    const sNoCore = game("p2006-4c-nocore")
    sNoCore.players.p1.hand = [BS45_032]
    sNoCore.players.p1.reserve = 1 // 1コスト+維持1=2コア必要なので不足
    resolveAction(sNoCore, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(!sNoCore.players.p1.field.spirits.some((sp) => sp.cardId === BS45_032), "BS45-032-e1: コア不足では召喚されない")
    assert(sNoCore.players.p1.hand.length === 0, "BS45-032-e1: 召喚されなければ3ドローもしない")

    const sFrozen = game("p2006-4c-frozen")
    putSpirit(sFrozen, "p2", TRASH_FROZEN, 1)
    sFrozen.players.p1.hand = [BS45_032]
    sFrozen.players.p1.reserve = 5
    resolveAction(sFrozen, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(!sFrozen.players.p1.field.spirits.some((sp) => sp.cardId === BS45_032), "BS45-032-e1(Q7346): trashFrozen下ではトラッシュで発揮できず召喚されない")

    const sOwn = game("p2006-4c-own")
    sOwn.players.p1.hand = [BS45_032]
    sOwn.players.p1.reserve = 5
    resolveAction(sOwn, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!sOwn.players.p1.field.spirits.some((sp) => sp.cardId === BS45_032), "BS45-032-e1: 自分の効果で破棄されたときは発揮しない")
}
{
    // 4d: BS45-032-e2（剣獣BP勝利→相手ライフ1個を相手のトラッシュへ）＆ BS45-032-e3（Lv2お互いのスピリット/アルティメットのソウルコア以外保護）
    const s = game("p2006-4d")
    const sp032 = putSpirit(s, "p1", BS45_032, 3) // Lv2・系統「剣獣」・BP14000
    const oppLow = putSpirit(s, "p2", RED_VANILLA, 2) // BP3000
    // e3: お互いソウルコア以外のコアを取り除けない
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(oppLow.cores === 2, `BS45-032-e3: Lv2でお互いのスピリットのコア除去が防がれる (cores=${oppLow.cores})`)
    // e2: 自分のアタックステップで剣獣がBPを比べ相手スピリットだけを破壊→相手ライフ1個を相手トラッシュへ
    toAttackPhase(s)
    const oppLifeBefore = s.players.p2.life
    const oppTrashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp032.instanceId }) === null, "アガメムノンでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppLow.instanceId }) === null, "相手がブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2ブロック後パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1ブロック後パス")
    assert(s.players.p2.life === oppLifeBefore - 1, `BS45-032-e2: BP勝利で相手ライフが1減る (life=${s.players.p2.life})`)
    assert(s.players.p2.trashCores === oppTrashBefore + 1, `BS45-032-e2: 減ったライフは相手トラッシュへ行く (trashCores=${s.players.p2.trashCores})`)
    void KENJYU_SPIRIT
}

console.log("=== 5. BS45-RV006: アルティメット召喚時 fixed:1（合体時は維持0で1コアから召喚可）＆アルティメット合体中のみコスト0・バースト封じ ===")
{
    // 5a: 自分のアルティメット召喚 → 手札の BS45-RV006 を fixed:1 で召喚（残り1コアだけでも合体召喚できる）
    const s = game("p2006-5a")
    // SD28-008 の召喚条件を満たすため緑スピリットを場に置く
    putSpirit(s, "p1", KENJYU_SPIRIT, 1)
    s.players.p1.hand = [ULT_COST6_NO_XU, BS45_RV006]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "アルティメット召喚")
    const summonedBrave =
        s.players.p1.field.spirits.find((sp) => sp.cardId === BS45_RV006) ??
        s.players.p1.field.combinedBraves.find((b) => b.cardId === BS45_RV006)
    assert(summonedBrave !== undefined, "BS45-RV006-e1: アルティメット召喚に誘発して1コスト支払って召喚された")
}
{
    // 5b: BS45-RV006-e2 & e3 はアルティメット合体中だけ働き、スピリット合体中は働かない
    const sUlt = game("p2006-5b-ult")
    const ult = putUltimate(sUlt, "p1", ULT_COST6_NO_XU, 1)
    const braveUlt = createInstance(BS45_RV006, 0, 1)
    attachBrave(sUlt, "p1", ult, braveUlt)
    assert(braveCostAsFor(sUlt, "p1", braveUlt, ult) === 0, "BS45-RV006-e2: 非XUアルティメット合体中はブレイヴのコストが0")
    toAttackPhase(sUlt)
    assert(handleAction(sUlt, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "合体アルティメットでアタック")
    assert(battleLockedByConstraint(sUlt, "p2", "burst"), "BS45-RV006-e3: アルティメット合体中のアタック時は相手バースト発動不可")

    const sSp = game("p2006-5b-sp")
    const sp = putSpirit(sSp, "p1", SPIRIT_COST5, 1)
    const braveSp = createInstance(BS45_RV006, 0, 1)
    attachBrave(sSp, "p1", sp, braveSp)
    assert(braveCostAsFor(sSp, "p1", braveSp, sp) === undefined, "BS45-RV006-e2: スピリット合体中はコスト0にならない")
    toAttackPhase(sSp)
    assert(handleAction(sSp, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "合体スピリットでアタック")
    assert(!battleLockedByConstraint(sSp, "p2", "burst"), "BS45-RV006-e3: スピリット合体中は相手バーストを封じない")
}

console.log("=== 6. 検証器: EffectPay 検査（freeSummonFromHand 系） ===")
{
    const base = {
        cardId: "TEST-999",
        name: "テスト",
        type: "spirit" as const,
        colors: ["red" as const],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["red" as const],
        flash: false,
        rarity: "C",
        limited: false,
    }
    // checkEffectPayText: freeSummonFromHand で pay が不正/欠落していたら落ちる
    const payErrs: string[] = []
    checkEffectPayText(
        {
            ...base,
            effect: "手札にあるこのカードは、相手の効果で破棄されたとき、1コスト支払って召喚できる。",
            effects: [{ id: "e1", kind: "freeSummonFromHandOnDiscarded", by: "opponent", levels: null }],
        } as unknown as CardData,
        (_id, msg) => payErrs.push(msg),
    )
    assert(payErrs.length >= 1, "freeSummonFromHandOnDiscarded で pay 欠落は checkEffectPayText で落ちる")
}

console.log("すべてのチェックに合格しました 🎉（part2006）")
