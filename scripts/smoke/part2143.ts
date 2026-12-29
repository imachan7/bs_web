// smoke パート2143（BS51 u09：F51-2・15・26・32・33 と BS51-006・028・034・074・RV004 全エントリ。Q8032〜Q8035・Q8065・Q8069・Q8130）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonDenial } from "../../shared/rules/summonGate"
import { kourinCheck } from "../../shared/rules/kourin"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { isMagicCard } from "../../shared/rules/magicAs"
import { effectiveBp } from "../../shared/rules"

const GENNAI = "BS51-006" // 絡繰武将ゲンナイ（赤・スピリット・コスト4・【一騎打】）
const NYX = "BS51-028" // 超星使徒サジットヴルム・ニクス（紫・スピリット・コスト6・超星・《煌臨》手札/トラッシュライフ3以下）
const BLISTER = "BS51-034" // 毒騎士ブリスター（緑・スピリット・コスト3・トラッシュ召喚時相手バースト破棄・Lv2相手バースト中耐性）
const ONYX = "BS51-074" // ブラックオニキス・ゴレム（青・スピリット・コスト5・フラッシュ召喚1コスト＋破壊・アタック時相手デッキ2枚オープン）
const BOKUBOKU = "BS51-RV004" // 琵琶剣士ぼくぼく（黄・スピリット・コスト4・マジック扱い・フラッシュBP-5000＆1コスト召喚）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）
const HADES = "BS01-031" // デス・ハーデス（紫・スピリット・コスト3・BP4000/7000）
const AQUILIS = "BS01-069" // 征空の翼アクィリーズ（緑・スピリット・コスト5・召喚時効果あり）
const PAPILLON = "BS01-079" // レインボウパピヨン（白・スピリット・コスト2・白シンボル）
const MAGIC_CARD = "BS01-118" // フレイムダンス（赤・マジック）
const BURST_SP = "BS14-010" // 赤・スピリット・バースト
const FUSHI_SP = "BS14-015" // 紫・スピリット・【不死：コスト4】
const ULT_SUMMON = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・召喚時効果あり）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（効果を受けないバースト）

// 超龍騎神グラン・サジット・ノヴァは未収録のためテスト用ダミーを登録
const GRAN_SAGIT = "TEST-BS51-GRAN-SAGIT"
CARD_DB.set(GRAN_SAGIT, {
    ...getCard(VANILLA),
    cardId: GRAN_SAGIT,
    name: "超龍騎神グラン・サジット・ノヴァ",
    cost: 8,
    family: ["超星", "光導"],
    effects: [],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GENNAI).name === "絡繰武将ゲンナイ" && getCard(GENNAI).cost === 4, "GENNAI確認")
    assert(getCard(NYX).name === "超星使徒サジットヴルム・ニクス" && getCard(NYX).family.includes("超星"), "NYX確認")
    assert(getCard(BLISTER).name === "毒騎士ブリスター" && getCard(BLISTER).cost === 3, "BLISTER確認")
    assert(getCard(ONYX).name === "ブラックオニキス・ゴレム" && getCard(ONYX).cost === 5, "ONYX確認")
    assert(getCard(BOKUBOKU).name === "琵琶剣士ぼくぼく" && getCard(BOKUBOKU).cost === 4, "BOKUBOKU確認")
    assert(getCard(AQUILIS).cost === 5 && getCard(AQUILIS).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon"), "AQUILIS確認")
    assert(getCard(PAPILLON).symbol.includes("white"), "PAPILLONは白シンボル持ち")
    assert(getCard(ULT_SUMMON).type === "ultimate" && getCard(ULT_SUMMON).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon"), "ULT_SUMMON確認")
    assert(getCard(MAGIC_CARD).type === "magic", "MAGIC_CARD確認")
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
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function denial(s: GameState, pid: PlayerId, cardId: string, from: "hand" | "trash" | "burst"): string | null {
    return summonDenial(s, {
        pid,
        cardId,
        from,
        cause: from === "hand" ? "normal" : "effect",
        ...(from === "burst" ? { viaBurstAction: true } : {}),
    })
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    handleAction(s, s.turnPlayer, { type: "nextPhase" })
    handleAction(s, s.turnPlayer, { type: "attack", instanceId: attackerId })
    assert(s.isFlashTiming === true, "アタックフラッシュに入っている")
}

// =============================================================================
// 1. F51-2 ＋ BS51-006（絡繰武将ゲンナイ）
// =============================================================================

console.log("=== 1a. F51-2：白シンボルありで【一騎打】勝利→コスト4以下召喚不可＋トラッシュスピリット召喚不可（白シンボル消滅後も継続・Q8035） ===")
{
    const s = game("f51-2-white")
    putSpirit(s, "p1", GENNAI, 1) // Lv1 BP4000
    const whiteSp = putSpirit(s, "p1", PAPILLON, 1) // 白シンボル
    putSpirit(s, "p2", VANILLA, 1) // BP1000（ゲンナイが勝つ）

    // 相手のスタートステップへ
    s.turnPlayer = "p2"
    runTurnStart(s)

    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットが【一騎打】で破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GENNAI), "ゲンナイは残っている")
    // ① コスト4以下は召喚不可、コスト5は召喚可
    assert(denial(s, "p2", VANILLA, "hand") !== null, "コスト1スピリットは手札から召喚不可")
    assert(denial(s, "p2", HADES, "hand") !== null, "コスト3スピリットは手札から召喚不可")
    assert(denial(s, "p2", AQUILIS, "hand") === null, "コスト5スピリットは手札から召喚可")
    // Q8032: バースト自身の召喚は止めない
    assert(denial(s, "p2", BURST_SP, "burst") === null, "バーストからの召喚は止めない（Q8032）")
    // ② トラッシュからのスピリット召喚不可（コスト5でも不可）
    assert(denial(s, "p2", AQUILIS, "trash") !== null, "トラッシュからコスト5スピリットも召喚不可")

    // Q8035: 白シンボルが場から離れても、このターンの間はトラッシュ召喚不可が継続する
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== whiteSp.instanceId)
    assert(denial(s, "p2", AQUILIS, "trash") !== null, "白シンボルが離れてもトラッシュ召喚不可が継続（Q8035）")

    // 実際にトラッシュ召喚効果を試みても召喚されない
    s.players.p2.trashCards.push(AQUILIS)
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1 })
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === AQUILIS), "トラッシュ召喚効果が実行されても場に出ない")
}

console.log("=== 1b. F51-2：白シンボルなしで【一騎打】勝利→コスト4以下召喚不可のみ、トラッシュ召喚は可 ===")
{
    const s = game("f51-2-no-white")
    putSpirit(s, "p1", GENNAI, 1) // Lv1 BP4000（白シンボルなし）
    putSpirit(s, "p2", VANILLA, 1) // BP1000

    s.turnPlayer = "p2"
    runTurnStart(s)

    assert(denial(s, "p2", VANILLA, "hand") !== null, "コスト1は手札から召喚不可")
    assert(denial(s, "p2", AQUILIS, "trash") === null, "白シンボルなしなのでトラッシュからコスト5スピリットは召喚可")
}

console.log("=== 1c. F51-2：【一騎打】相打ち（同BP）ではどちらも発揮しない ===")
{
    const s = game("f51-2-tie")
    putSpirit(s, "p1", GENNAI, 1) // Lv1 BP4000
    putSpirit(s, "p1", PAPILLON, 1)
    putSpirit(s, "p2", HADES, 1) // Lv1 BP4000（同BPで相打ち）

    s.turnPlayer = "p2"
    runTurnStart(s)

    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GENNAI), "相打ちでゲンナイも破壊された")
    assert(denial(s, "p2", VANILLA, "hand") === null, "相打ちではコスト4以下制限は付かない")
    assert(denial(s, "p2", AQUILIS, "trash") === null, "相打ちではトラッシュ召喚制限は付かない")
}

// =============================================================================
// 2. F51-32 ＋ BS51-028（超星使徒サジットヴルム・ニクス）
// =============================================================================

console.log("=== 2a. F51-32：手札からの《煌臨》はライフ5でも可能・煌臨時コア2個トラッシュ ===")
{
    const s = game("f51-32-hand")
    s.players.p1.life = 5
    const host = putSpirit(s, "p1", NYX, 1) // 超星・コスト6（煌臨対象）
    const oppSp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [NYX]
    s.players.p1.soulCore = { zone: "reserve" }

    enterAttackFlash(s, host.instanceId)
    // 防御側 p2 がパスして p1 にフラッシュ優先権を渡す
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(typeof kourinCheck(s, "p1", 0) !== "string", "手札からの煌臨はライフ5でも可能")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `手札からの煌臨成功: ${err ?? ""}`)
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアがトラッシュに置かれた")
    assert(host.kourinOrigins?.includes(NYX) === true, "煌臨元が重なっている")
    assert(oppSp.cores === 1 && s.players.p2.trashCores === 2, `煌臨時効果で相手のコア2個をトラッシュへ（残${oppSp.cores}, トラッシュ${s.players.p2.trashCores}）`)
}

console.log("=== 2b. F51-32：トラッシュからの《煌臨》はライフ4不可・ライフ3以下可能（Q8065） ===")
{
    // ライフ4 → 不可
    const s4 = game("f51-32-trash-life4")
    s4.players.p1.life = 4
    const host4 = putSpirit(s4, "p1", NYX, 1)
    s4.players.p1.trashCards = [NYX]
    s4.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s4, host4.instanceId)
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "p2パス")
    const err4 = handleAction(s4, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host4.instanceId, fromTrash: true })
    assert(err4 !== null, "ライフ4ではトラッシュから煌臨できない")

    // ライフ3 → 可能
    const s3 = game("f51-32-trash-life3")
    s3.players.p1.life = 3
    const host3 = putSpirit(s3, "p1", NYX, 1)
    const opp3 = putSpirit(s3, "p2", VANILLA, 3)
    s3.players.p1.trashCards = [NYX]
    s3.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s3, host3.instanceId)
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    const err3 = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId, fromTrash: true })
    assert(err3 === null, `ライフ3でトラッシュから煌臨成功: ${err3 ?? ""}`)
    assert((s3.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "トラッシュ煌臨でもソウルコアはトラッシュへ（Q8065）")
    assert(s3.players.p1.trashCards.length === 0, "トラッシュから取り除かれた")
    assert(opp3.cores === 1 && s3.players.p2.trashCores === 2, "トラッシュ煌臨でも煌臨時効果が発揮")

    // 非超星（コスト5）には煌臨不可
    const sBad = game("f51-32-bad-target")
    sBad.players.p1.life = 3
    const nonChosei = putSpirit(sBad, "p1", AQUILIS, 1)
    sBad.players.p1.hand = [NYX]
    sBad.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(sBad, nonChosei.instanceId)
    assert(handleAction(sBad, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBad, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonChosei.instanceId }) !== null, "非超星には煌臨不可")
}

console.log("=== 2c. BS51-028-e2 召喚時（コア2個トラッシュ）＆ e4 Lv2アタック時（任意回収・承諾/辞退/Lv1不発） ===")
{
    // e2: 召喚時
    const s = game("028-e2-summon")
    const opp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [NYX]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS51-028召喚")
    assert(opp.cores === 1 && s.players.p2.trashCores === 2, "召喚時で相手フィールドのコア2個をトラッシュへ")

    // e2: 体数の指定が無いので、別々のスピリットから1個ずつ取れる
    const sSpread = game("028-e2-spread")
    putSpirit(sSpread, "p2", VANILLA, 1)
    putSpirit(sSpread, "p2", VANILLA, 1)
    sSpread.players.p1.hand = [NYX]
    assert(handleAction(sSpread, "p1", { type: "summon", handIndex: 0 }) === null, "BS51-028召喚（相手はコア1個ずつの2体）")
    assert(sSpread.players.p2.trashCores === 2, "別々のスピリットからコアを1個ずつトラッシュへ")

    // e4: Lv2 アタック時（対話・承諾）
    const sYes = game("028-e4-yes", true)
    const nyxYes = putSpirit(sYes, "p1", NYX, 3) // Lv2
    sYes.players.p1.trashCards = [GRAN_SAGIT, VANILLA]
    handleAction(sYes, "p1", { type: "nextPhase" })
    handleAction(sYes, "p1", { type: "attack", instanceId: nyxYes.instanceId })
    assert(sYes.pendingChoice !== null && sYes.pendingChoice.kind === "option", "任意効果の選択が出る")
    assert(handleAction(sYes, "p1", { type: "resolveChoice", option: sYes.pendingChoice!.options![0]! }) === null, "使用を選ぶ")
    assert(sYes.players.p1.hand.includes(GRAN_SAGIT), "超龍騎神グラン・サジット・ノヴァが手札に戻った")
    assert(sYes.players.p1.trashCards.includes(VANILLA), "対象外のカードはトラッシュに残る")

    // e4: Lv2 アタック時（対話・辞退）
    const sNo = game("028-e4-no", true)
    const nyxNo = putSpirit(sNo, "p1", NYX, 3) // Lv2
    sNo.players.p1.trashCards = [GRAN_SAGIT]
    handleAction(sNo, "p1", { type: "nextPhase" })
    handleAction(sNo, "p1", { type: "attack", instanceId: nyxNo.instanceId })
    assert(sNo.pendingChoice !== null && sNo.pendingChoice.kind === "option", "任意効果の選択が出る")
    assert(handleAction(sNo, "p1", { type: "resolveChoice", option: sNo.pendingChoice!.options![1]! }) === null, "辞退を選ぶ")
    assert(sNo.players.p1.trashCards.includes(GRAN_SAGIT) && sNo.players.p1.hand.length === 0, "辞退すると手札に戻らない")

    // e4: Lv1 アタック時は発揮しない
    const sLv1 = game("028-e4-lv1")
    const nyxLv1 = putSpirit(sLv1, "p1", NYX, 1) // Lv1
    sLv1.players.p1.trashCards = [GRAN_SAGIT]
    handleAction(sLv1, "p1", { type: "nextPhase" })
    handleAction(sLv1, "p1", { type: "attack", instanceId: nyxLv1.instanceId })
    assert(sLv1.players.p1.trashCards.includes(GRAN_SAGIT) && sLv1.players.p1.hand.length === 0, "Lv1ではアタック時効果が発揮しない")
}

// =============================================================================
// 3. F51-15 ＋ BS51-034（毒騎士ブリスター）
// =============================================================================

console.log("=== 3a. BS51-034-e1/e2：召喚時・アタック時に相手フィールドのマジック1枚を相手が破棄 ===")
{
    const s = game("034-e1-e2")
    s.players.p2.field.magics.push(createInstance(MAGIC_CARD, s.turn, 0))
    s.players.p2.field.magics.push(createInstance(MAGIC_CARD, s.turn, 0))
    s.players.p1.hand = [BLISTER]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS51-034召喚")
    assert(s.players.p2.field.magics.length === 1 && s.players.p2.trashCards.includes(MAGIC_CARD), "召喚時で相手フィールドのマジック1枚破棄")

    const blister = s.players.p1.field.spirits.find((x) => x.cardId === BLISTER)!
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: blister.instanceId })
    assert(s.players.p2.field.magics.length === 0 && s.players.p2.trashCards.filter((c) => c === MAGIC_CARD).length === 2, "アタック時で残り1枚も破棄")
}

console.log("=== 3b. F51-15：相手のトラッシュからのスピリット召喚に相手バースト破棄を要求（通常バースト・バースト無し・耐性バーストQ8069・手札/自分側） ===")
{
    // 通常バーストあり：召喚でき、相手のバースト（自分のバーストではない）が破棄される
    const sOk = game("f51-15-ok")
    putSpirit(sOk, "p1", BLISTER, 1)
    placeBurst(sOk, "p1", BURST_SP) // ブリスター側のバースト（破棄されてはいけない）
    placeBurst(sOk, "p2", BURST_SP) // 召喚側（相手）のバースト（これが破棄される）
    sOk.players.p2.trashCards = [VANILLA]
    assert(denial(sOk, "p2", VANILLA, "trash") === null, "通常バーストありならトラッシュ召喚可能")
    resolveAction(sOk, "p2", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1 })
    assert(sOk.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "相手のトラッシュからスピリット召喚成功")
    assert(sOk.players.p2.burst === null && !sOk.players.p2.burstSet, "相手自身のバーストが破棄された")
    assert(sOk.players.p1.burst === BURST_SP && sOk.players.p1.burstSet, "ブリスター側のバーストは破棄されない")

    // バースト無し：トラッシュ召喚不可（候補・検証・AI・効果すべて）
    const sNo = game("f51-15-no-burst")
    putSpirit(sNo, "p1", BLISTER, 1)
    sNo.players.p2.trashCards = [VANILLA]
    assert(denial(sNo, "p2", VANILLA, "trash") !== null, "バースト無しではトラッシュ召喚不可")
    resolveAction(sNo, "p2", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1 })
    assert(!sNo.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "バースト無しでは効果によるトラッシュ召喚も不発")
    // 手札召喚・自分（p1）のトラッシュ召喚は影響しない
    assert(denial(sNo, "p2", VANILLA, "hand") === null, "手札からの召喚はバースト無しでも可能")
    assert(denial(sNo, "p1", VANILLA, "trash") === null, "ブリスター自身のコントローラーはトラッシュ召喚可能")

    // Q8069：効果を受けないバースト（アレックス）は破棄できないので召喚不可
    const sImm = game("f51-15-immune-burst")
    putSpirit(sImm, "p1", BLISTER, 1)
    placeBurst(sImm, "p2", ALEX)
    sImm.players.p2.trashCards = [VANILLA]
    assert(denial(sImm, "p2", VANILLA, "trash") !== null, "効果を受けないバーストではトラッシュ召喚不可（Q8069）")
    resolveAction(sImm, "p2", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1 })
    assert(!sImm.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "アレックスのみではトラッシュ召喚できない（Q8069）")
    assert(sImm.players.p2.burst === ALEX && sImm.players.p2.burstSet, "アレックスは破棄されず残る")

    // 【不死】経路でも同じ制約とバースト破棄が効く
    const sFushi = game("f51-15-fushi")
    sFushi.phase = "attack"
    putSpirit(sFushi, "p1", BLISTER, 1)
    sFushi.players.p2.trashCards = [FUSHI_SP]
    const cost4a = putSpirit(sFushi, "p2", GENNAI, 1)
    // バースト無しでは【不死】が発動しない
    resolveAction(sFushi, "p1", null, { type: "destroy", count: 1 }, cost4a.instanceId)
    assert(!sFushi.players.p2.field.spirits.some((x) => x.cardId === FUSHI_SP), "バースト無しでは【不死】で召喚できない")
    // バーストをセットすれば【不死】で召喚でき、バーストが破棄される
    placeBurst(sFushi, "p2", BURST_SP)
    const cost4b = putSpirit(sFushi, "p2", GENNAI, 1)
    resolveAction(sFushi, "p1", null, { type: "destroy", count: 1 }, cost4b.instanceId)
    assert(sFushi.players.p2.field.spirits.some((x) => x.cardId === FUSHI_SP), "バーストありなら【不死】で召喚できる")
    assert(sFushi.players.p2.burst === null && !sFushi.players.p2.burstSet, "【不死】召喚で相手のバーストが破棄された")
}

console.log("=== 3c. BS51-034-e4：Lv2・相手バーストセット中のみ相手効果耐性 ===")
{
    // Lv2＋相手バーストあり → 耐性あり
    const s1 = game("034-e4-immune")
    const b1 = putSpirit(s1, "p1", BLISTER, 3) // Lv2
    placeBurst(s1, "p2", BURST_SP)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", opp1, { type: "destroy", count: 1 })
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === b1.instanceId), "Lv2＋相手バーストありで相手効果を受けない")

    // Lv2＋相手バーストなし → 耐性なし
    const s2 = game("034-e4-no-burst")
    const b2 = putSpirit(s2, "p1", BLISTER, 3) // Lv2
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1 })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === b2.instanceId), "相手バーストなしでは破壊される")

    // Lv1＋相手バーストあり → 耐性なし
    const s3 = game("034-e4-lv1")
    const b3 = putSpirit(s3, "p1", BLISTER, 1) // Lv1
    placeBurst(s3, "p2", BURST_SP)
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1 })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === b3.instanceId), "Lv1では相手バーストがあっても耐性なし")
}

// =============================================================================
// 4. F51-33 ＋ BS51-074（ブラックオニキス・ゴレム）
// =============================================================================

console.log("=== 4a. F51-33：相手の召喚時効果持ちスピリット/アルティメットがいるとき1コストでフラッシュ召喚＋コスト4以下破壊 ===")
{
    // 相手に召喚時効果持ちスピリット（AQUILIS・コスト5）＋破壊対象（VANILLA・コスト1）
    const s = game("f51-33-spirit")
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", AQUILIS, 1)
    const low = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p1", ONYX, 1) // 青シンボルあり（固定1コストなので軽減されない確認用）
    s.players.p1.hand = [ONYX]
    s.players.p1.reserve = 5

    enterAttackFlash(s, atk.instanceId)
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.kind === "summon" && o.usable && o.mode?.kind === "flashSummon" && o.mode.effectId === "BS51-074-e1"), "手札UIにflashSummonが出る")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS51-074-e1" } })
    assert(err === null, `フラッシュ召喚成功: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === ONYX).length === 2, "BS51-074が召喚された")
    // 固定1コスト（軽減なし）＋維持1＝2消費（残3）
    assert(s.players.p1.reserve === 3, `固定1コスト＋維持1で残3（実測${s.players.p1.reserve}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "コスト4以下の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "コスト5の相手スピリットは破壊されない")

    // 相手に召喚時効果持ちアルティメット（ULT_SUMMON）でも条件を満たす
    const sUlt = game("f51-33-ult")
    sUlt.turnPlayer = "p2"
    const atkU = putUltimate(sUlt, "p2", ULT_SUMMON, 1)
    sUlt.players.p1.hand = [ONYX]
    enterAttackFlash(sUlt, atkU.instanceId)
    assert(summonModesFor(sUlt, "p1", ONYX, "hand").some((m) => m.mode.kind === "flashSummon" && m.mode.effectId === "BS51-074-e1"), "相手の召喚時持ちアルティメットでも条件を満たす")

    // 相手に召喚時効果持ちがいない（自分にだけいる）→ 条件を満たさない
    const sNg = game("f51-33-ng")
    sNg.turnPlayer = "p2"
    const atkVan = putSpirit(sNg, "p2", VANILLA, 1)
    putSpirit(sNg, "p1", AQUILIS, 1) // 自分の召喚時持ちは数えない
    sNg.players.p1.hand = [ONYX]
    enterAttackFlash(sNg, atkVan.instanceId)
    assert(summonModesFor(sNg, "p1", ONYX, "hand").length === 0, "相手の召喚時持ちがいなければflashSummon不可")
    assert(handleAction(sNg, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS51-074-e1" } }) !== null, "サーバーも拒否")
}

console.log("=== 4b. BS51-074-e2：アタック時任意で相手デッキ上2枚オープン→スピリットあればコア+1＆デッキ下 ===")
{
    // スピリットあり
    const sHit = game("074-e2-hit")
    const onyx = putSpirit(sHit, "p1", ONYX, 1)
    sHit.players.p2.deck = [MAGIC_CARD, VANILLA, MAGIC_CARD, MAGIC_CARD]
    const deckLen = sHit.players.p2.deck.length
    handleAction(sHit, "p1", { type: "nextPhase" })
    handleAction(sHit, "p1", { type: "attack", instanceId: onyx.instanceId })
    assert(onyx.cores === 2, `スピリットありでコア+1（実測${onyx.cores}）`)
    assert(sHit.players.p2.deck.length === deckLen, "オープンした2枚がデッキの下に戻った")

    // スピリットなし
    const sMiss = game("074-e2-miss")
    const onyx2 = putSpirit(sMiss, "p1", ONYX, 1)
    sMiss.players.p2.deck = [MAGIC_CARD, MAGIC_CARD, VANILLA]
    handleAction(sMiss, "p1", { type: "nextPhase" })
    handleAction(sMiss, "p1", { type: "attack", instanceId: onyx2.instanceId })
    assert(onyx2.cores === 1, "スピリットなしでコアは増えない")

    // 対話で辞退
    const sSkip = game("074-e2-skip", true)
    const onyx3 = putSpirit(sSkip, "p1", ONYX, 1)
    sSkip.players.p2.deck = [VANILLA, VANILLA, MAGIC_CARD]
    handleAction(sSkip, "p1", { type: "nextPhase" })
    handleAction(sSkip, "p1", { type: "attack", instanceId: onyx3.instanceId })
    assert(sSkip.pendingChoice !== null && sSkip.pendingChoice.kind === "option", "任意効果の選択が出る")
    assert(handleAction(sSkip, "p1", { type: "resolveChoice", option: sSkip.pendingChoice!.options![1]! }) === null, "辞退")
    assert(onyx3.cores === 1, "辞退するとコアは増えない")
}

// =============================================================================
// 5. F51-26 ＋ BS51-RV004（琵琶剣士ぼくぼく）
// =============================================================================

console.log("=== 5a. BS51-RV004-e1/e2：マジック扱い・BP-5000破壊・1コスト固定支払いで召喚（対話承諾） ===")
{
    const s = game("f51-26-accept", true)
    assert(isMagicCard(getCard(BOKUBOKU), "hand"), "手札ではマジックカードとしても扱う")
    assert(!isMagicCard(getCard(BOKUBOKU), "field"), "フィールドではマジックカードとして扱わない")
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", HADES, 1) // Lv1 BP4000（BP-5000で0→破壊）
    putSpirit(s, "p1", BOKUBOKU, 1) // 黄シンボル（1コスト固定の軽減なし確認用）
    s.players.p1.hand = [BOKUBOKU]
    s.players.p1.reserve = 10

    enterAttackFlash(s, atk.instanceId)
    // コスト4、黄シンボル1で軽減1→マジック使用コスト3
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュマジック使用開始: ${err ?? ""}`)
    // BP-5000の対象選択が出たら選ぶ（対象1体なら自動解決される場合あり）
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: atk.instanceId }) === null, "BP-5000対象選択")
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "BP0になった相手スピリットが破壊された")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "1コスト支払って召喚するかの選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚を選ぶ")
    // 召喚時のレベル選択が出たらLv1を選ぶ
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "Lv選択")
    }
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === BOKUBOKU).length === 2, "トラッシュに置かれず場に召喚された")
    assert(!s.players.p1.trashCards.includes(BOKUBOKU), "トラッシュには置かれていない")
    // 使用コスト3 ＋ 召喚固定コスト1（軽減なし） ＋ 維持コア1 ＝ 5消費（残5）
    assert(s.players.p1.reserve === 5, `使用3＋固定召喚1＋維持1＝残5（実測${s.players.p1.reserve}）`)
}

console.log("=== 5b. F51-26：BP0にならなければ生存・召喚を断るとトラッシュへ行きターン1回を消費（Q8130） ===")
{
    const s = game("f51-26-decline", true)
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", HADES, 4) // Lv2 BP7000（BP-5000で2000→破壊されない）
    s.players.p1.hand = [BOKUBOKU, BOKUBOKU]
    s.players.p1.reserve = 10

    enterAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1枚目使用")
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: atk.instanceId }) === null, "対象選択")
    }
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "BP2000の相手は破壊されない")
    assert(effectiveBp(s, "p2", atk) === 2000, `BP7000-5000=2000（実測${effectiveBp(s, "p2", atk)}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "召喚選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "召喚を断る")
    assert(s.players.p1.trashCards.includes(BOKUBOKU), "断ったのでトラッシュに置かれた")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BOKUBOKU), "召喚されていない")

    // 相手パスでフラッシュ優先権を戻しても、2枚目はターン1回消費済みで使用不可（Q8130）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "召喚を断ってもターン1回を消費済みで2枚目は使えない（Q8130）")
}

console.log("=== 5c. F51-26：1コスト＋維持コアが足りなければ召喚されずトラッシュへ ===")
{
    const s = game("f51-26-no-cores")
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", HADES, 1)
    s.players.p1.hand = [BOKUBOKU]
    s.players.p1.reserve = 5 // マジック使用に4消費→残1（固定召喚1＋維持1＝2に足りない）

    enterAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "マジック使用")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BOKUBOKU), "コア不足で召喚されない")
    assert(s.players.p1.trashCards.includes(BOKUBOKU), "コア不足時はトラッシュに置かれる")
}

// AI 候補チェック（BS51-034 の summonBurstDiscardToll で legalMoves が壊れないか）
console.log("=== 6. AI 合法手列挙の基本確認 ===")
{
    const s = game("ai-check")
    putSpirit(s, "p1", BLISTER, 1)
    s.players.p2.hand = [VANILLA]
    s.turnPlayer = "p2"
    const moves = enumerateLegalMoves(s, "p2")
    assert(moves.some((m) => m.action.type === "summon"), "手札召喚はAI候補に出る")
}

CARD_DB.delete(GRAN_SAGIT)
summary()
