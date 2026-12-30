// smoke パート1934（BS43 u15：【チェンジ】・SD42 10枚＋handSwap 共通部品＋SD42-011/012）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { findOpenAccelEntry } from "../../server/src/logic/keywords/accelUse"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { accelCostModTotal, findAccelFreeGrant } from "../../shared/cost"
import {
    cardHasAccel,
    cardHasChange,
    countSymbols,
    effectiveBp,
    handAccelUseDenial,
    instBaseCost,
    instColors,
    instanceSymbolCount,
} from "../../shared/rules"
import { changeSwapCandidates } from "../../shared/rules/handSwap"
import { handUsageOptions } from "../../shared/rules/handUsage"

const KUUGA = "SD42-004" // ディケイドクウガ（コスト3・赤・仮面・チェンジ4(赤3) BP5000以下1体破壊）
const AGITO = "SD42-005" // ディケイドアギト（コスト4・赤・仮面・指定アタック＋チェンジ持ち自スピいればBP+3000＋Lv2ドロー）
const DENO = "SD42-007" // ディケイド電王（コスト4・赤・仮面・チェンジ3(赤白) アタック中自スピBP+2000＋白としても扱う）
const DECADE = "SD42-010" // 仮面ライダーディケイド -ライドブッカー装備-（コスト6・赤・仮面・チェンジ6(赤3) BP合計12000まで破壊＋アタック時BP5000+1000×仮面）
const KIVA = "SD42-011" // ディケイドキバ（コスト6・赤・仮面/夜族・ライフ減後バーストBP6000以下全破壊＋召喚・Lv2アタック時相手ライフ→トラッシュ）
const RIDEBOOKER = "SD42-012" // ライドブッカー（コスト4・赤ブレイヴ・召喚時3枚オープン仮面1回収・合体中チェンジ入れ替え時コスト0）
const BUILD = "SD42-CP08" // 仮面ライダービルド ラビットタンクフォーム（コスト3・赤青・仮面・チェンジ3(赤青) 相手合体ブレイヴ1破壊＋召喚時任意3枚オープン）
const JOKER = "SD42-CP09" // 仮面ライダーW ジョーカージョーカー（コスト4・紫・仮面・チェンジ6(赤3緑1) BP6000以下全破壊＋サイクロンいれば赤シンボル+1）
const CYCLONE = "SD42-CP10" // 仮面ライダーW サイクロンサイクロン（コスト4・緑・仮面・チェンジ4(赤2緑1) 相手ネクサス1破壊＋ジョーカーいればコア+2）
const COMPLETE = "SD42-X01" // 仮面ライダーディケイド コンプリートフォーム（コスト9・赤・仮面・煌臨6以上・煌臨時5枚オープン仮面無償好きなだけ召喚＋Lv2-3仮面BP+5000）

const ROQUELATOPS = "BS01-002" // ロクケラトプス（コスト1・赤・BP1000/3000）
const TAURUS = "BS01-013" // タウロスナイト（コスト4・赤・BP3000/5000/7000）
const NEXUS_RED = "BS01-101" // 燃えさかる戦場（赤ネクサス）
const BRAVE_COST4 = "BS35-068" // コスト4ブレイヴ・合体条件コスト4以上
const GOD_ZEX_SHU = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-
const GOD_ZEX_GO = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-
const ACCEL_CARD = "BS37-004" // スピノスレッガー（【アクセル】持ち）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUUGA).name === "ディケイドクウガ", "SD42-004")
    assert(getCard(AGITO).name === "ディケイドアギト", "SD42-005")
    assert(getCard(DENO).name === "ディケイド電王", "SD42-007")
    assert(getCard(DECADE).name === "仮面ライダーディケイド -ライドブッカー装備-", "SD42-010")
    assert(getCard(KIVA).name === "ディケイドキバ", "SD42-011")
    assert(getCard(RIDEBOOKER).name === "ライドブッカー", "SD42-012")
    assert(getCard(BUILD).name === "仮面ライダービルド ラビットタンクフォーム", "SD42-CP08")
    assert(getCard(JOKER).name === "仮面ライダーW ジョーカージョーカー", "SD42-CP09")
    assert(getCard(CYCLONE).name === "仮面ライダーW サイクロンサイクロン", "SD42-CP10")
    assert(getCard(COMPLETE).name === "仮面ライダーディケイド コンプリートフォーム", "SD42-X01")
    assert(getCard(BRAVE_COST4).type === "brave" && getCard(BRAVE_COST4).cost === 4, "BS35-068はコスト4ブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => ROQUELATOPS)
    s.players.p2.deck = Array.from({ length: 30 }, () => ROQUELATOPS)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startBattle(s: GameState, attackerPid: PlayerId, attackerId: string) {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    act(s, attackerPid, { type: "attack", instanceId: attackerId })
}

console.log("=== 1. SD42-004 【チェンジ】基本動作・回復状態入れ替え・非アクセル判定・UIラベル ===")
{
    const s = game("u15-1")
    const atk = put(s, "p1", AGITO, 2)
    const oppSp = put(s, "p2", ROQUELATOPS, 1) // BP1000
    s.players.p1.hand = [KUUGA]

    // 【アクセル】とは別枠（CB04 Q13063）
    assert(cardHasChange(getCard(KUUGA)), "SD42-004 は cardHasChange=true")
    assert(!cardHasAccel(getCard(KUUGA)), "SD42-004 は cardHasAccel=false")
    assert(findOpenAccelEntry(KUUGA) === undefined, "findOpenAccelEntry は【チェンジ】を拾わない")
    assert(handAccelUseDenial(s, "p1", getCard(KUUGA)) === null, "handAccelUseDenial は【チェンジ】に掛からない")
    assert(findAccelFreeGrant(s, "p1", getCard(KUUGA)) === null, "findAccelFreeGrant は【チェンジ】に掛からない")
    assert(accelCostModTotal(s, "p1", getCard(KUUGA)) === 0, "accelCostModTotal は【チェンジ】に掛からない")

    startBattle(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" }) // p1 へフラッシュ優先権

    const opts = handUsageOptions(s, "p1", 0)
    const changeOpt = opts.find((o) => o.kind === "handAbility")
    assert(changeOpt !== undefined && changeOpt.label === "チェンジ" && changeOpt.usable, `手札メニューが「チェンジ」: ${changeOpt?.label}`)

    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-004-e1" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手BP5000以下が破壊された")
    assert(atk.cardId === KUUGA, "入れ替え後は同じインスタンスがディケイドクウガになる")
    assert(!atk.isRested, "疲労状態のアタッカーが回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(AGITO), "元のスピリットが手札に戻った")
    assert(s.battle?.attackerInstanceId === atk.instanceId, "バトル中ならバトルを続ける（Q1137）")
}

console.log("=== 2. SD42-004 対話選択：破棄する／対象なし破棄 ===")
{
    // 2a: 対話モードで「破棄する」（skip）を選ぶ
    const s = game("u15-2a", true)
    const atk = put(s, "p1", AGITO, 2)
    put(s, "p2", ROQUELATOPS, 1)
    s.players.p1.hand = [KUUGA]

    startBattle(s, "p1", atk.instanceId)
    // AGITO の指定アタックは任意なので選ばず、フラッシュへ
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-004-e1" })

    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.skipLabel === "破棄する", "入れ替え対象選択＋破棄するボタンが出る")
    assert(s.pendingChoice!.candidates.includes(atk.instanceId), "AGITO が入れ替え候補に入る")
    act(s, "p1", { type: "resolveChoice" }) // 破棄する
    assert(s.pendingChoice === null, "選択完了")
    assert(atk.cardId === AGITO && atk.isRested, "破棄を選んだので AGITO はそのまま")
    assert(s.players.p1.trashCards.includes(KUUGA), "SD42-004 がトラッシュに破棄された")

    // 2b: 候補0体なら自動で破棄される
    const s2 = game("u15-2b", true)
    const nonKamen = put(s, "p1", TAURUS, 2)
    const atk2 = put(s2, "p1", TAURUS, 2)
    put(s2, "p2", ROQUELATOPS, 1)
    s2.players.p1.hand = [KUUGA]
    startBattle(s2, "p1", atk2.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-004-e1" })
    assert(nonKamen.cardId === TAURUS, "別盤面確認")
    assert(s2.pendingChoice === null, "候補0体なら選択を出さず破棄")
    assert(s2.players.p1.trashCards.includes(KUUGA), "候補0体でトラッシュへ破棄された")
}

console.log("=== 3. Q1138（煌臨元も手札に戻る：チェンジ＆BS35-XX02）＋Q1139・Q1143（対象外） ===")
{
    // 3a: 【チェンジ】で煌臨元つきスピリットを入れ替えると煌臨元も手札に戻る
    const s = game("u15-3a")
    const host = put(s, "p1", AGITO, 3, false)
    host.kourinOrigins = [ROQUELATOPS, TAURUS]
    put(s, "p2", ROQUELATOPS, 1)
    s.players.p1.hand = [KUUGA]
    startBattle(s, "p1", host.instanceId)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-004-e1" })
    assert(host.cardId === KUUGA, "入れ替え成立")
    assert((host.kourinOrigins?.length ?? 0) === 0, "煌臨元が場に残らない（Q1138）")
    assert(s.players.p1.hand.includes(AGITO) && s.players.p1.hand.includes(ROQUELATOPS) && s.players.p1.hand.includes(TAURUS), "本体と煌臨元すべてが手札に戻った")

    // 3b: BS35-XX02（handSwapWithField）でも煌臨元が手札に戻り、状態維持（keep）
    const s2 = game("u15-3b")
    const gx = put(s2, "p1", GOD_ZEX_GO, 3, false)
    gx.kourinOrigins = [ROQUELATOPS]
    s2.players.p1.hand = [GOD_ZEX_SHU]
    startBattle(s2, "p1", gx.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "handSwapWithField", handIndex: 0, effectId: "BS35-XX02-e1", targetInstanceId: gx.instanceId })
    assert(gx.cardId === GOD_ZEX_SHU, "BS35-XX02 入れ替え成立")
    assert(gx.isRested, "BS35-XX02 は疲労状態を維持（state: keep）")
    assert((gx.kourinOrigins?.length ?? 0) === 0, "BS35-XX02 でも煌臨元が場に残らない（Q1138）")
    assert(s2.players.p1.hand.includes(GOD_ZEX_GO) && s2.players.p1.hand.includes(ROQUELATOPS), "BS35-XX02 で本体と煌臨元が手札に戻った")

    // 3c: Q1143（分身・スピリット状態のブレイヴ・スピリット化ネクサスは不可）＆コスト7以上・非仮面不可
    const s3 = game("u15-3c")
    const valid = put(s3, "p1", AGITO, 1)
    const bunshin = put(s3, "p1", AGITO, 1)
    bunshin.bunshinOf = "dummy"
    const braveAsSpirit = put(s3, "p1", RIDEBOOKER, 1)
    const nexusAsSpirit = put(s3, "p1", AGITO, 1)
    nexusAsSpirit.asSpiritThisTurn = { cost: 4, family: ["仮面"], levels: [{ level: 1, cores: 1, bp: 3000 }] }
    const highCost = put(s3, "p1", COMPLETE, 1) // コスト9
    const nonKamen = put(s3, "p1", TAURUS, 1)
    const cands = changeSwapCandidates(s3, "p1", KUUGA, { family: "仮面", cost: { max: 6 } }).map((x) => x.instanceId)
    assert(cands.includes(valid.instanceId), "通常コスト4仮面は候補")
    assert(!cands.includes(bunshin.instanceId), "分身スピリットは候補外（Q1143）")
    assert(!cands.includes(braveAsSpirit.instanceId), "スピリット状態のブレイヴは候補外（Q1143）")
    assert(!cands.includes(nexusAsSpirit.instanceId), "スピリット化ネクサスは候補外（Q1143）")
    assert(!cands.includes(highCost.instanceId), "コスト7以上は候補外")
    assert(!cands.includes(nonKamen.instanceId), "非仮面は候補外")

    // Q1139: 効果で手札に戻らない状態（cantBounce）のスピリットは入れ替え対象外
    putNexus(s3, "p2", "BS19-099", 0)
    const candsBlocked = changeSwapCandidates(s3, "p1", KUUGA, { family: "仮面", cost: { max: 6 } }).map((x) => x.instanceId)
    assert(candsBlocked.length === 0, "効果で手札に戻らないスピリットは候補外（Q1139）")
}

console.log("=== 4. SD42-005 ディケイドアギト（指定アタック・【チェンジ】持ち参照・Lv2ドロー） ===")
{
    // 4a: 【チェンジ】持ちがいない（【アクセル】持ちのみ）ときはBP+3000しない
    const s = game("u15-4a")
    const agito = put(s, "p1", AGITO, 1) // Lv1 BP3000
    put(s, "p1", ACCEL_CARD, 1) // アクセル持ちはチェンジではない
    const handBefore = s.players.p1.hand.length
    startBattle(s, "p1", agito.instanceId)
    assert(effectiveBp(s, "p1", agito) === 3000, `アクセル持ちだけではBP+3000しない: ${effectiveBp(s, "p1", agito)}`)
    assert(s.players.p1.hand.length === handBefore, "Lv1なのでドローしない")

    // 4b: 【チェンジ】持ちがいてLv2ならBP+3000（5000→8000）＋1ドロー
    const s2 = game("u15-4b")
    const agito2 = put(s2, "p1", AGITO, 3) // Lv2 BP5000
    put(s2, "p1", KUUGA, 1) // 【チェンジ】持ち
    const handBefore2 = s2.players.p1.hand.length
    startBattle(s2, "p1", agito2.instanceId)
    assert(effectiveBp(s2, "p1", agito2) === 8000, `チェンジ持ちありでBP+3000: ${effectiveBp(s2, "p1", agito2)}`)
    assert(s2.players.p1.hand.length === handBefore2 + 1, "Lv2アタック時で1枚ドロー")
}

console.log("=== 5. SD42-007 ディケイド電王（アタック中BP+2000引き継ぎ＋白としても扱う） ===")
{
    const s = game("u15-5")
    const atk = put(s, "p1", AGITO, 1) // Lv1 BP3000
    s.players.p1.hand = [DENO]
    startBattle(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-007-e1" })

    assert(atk.cardId === DENO, "電王と入れ替わった")
    assert(!atk.isRested, "回復状態で入れ替わった")
    // 電王Lv1 BP4000 + バトル中BP+2000 = 6000
    assert(effectiveBp(s, "p1", atk) === 6000, `入れ替え後もBP+2000を引き継ぐ: ${effectiveBp(s, "p1", atk)}`)
    assert(instColors(atk).includes("white"), "色として白も持つ")
    assert(countSymbols(s.players.p1, ["white"]) >= 1, "シンボルとして白も持つ")
}

console.log("=== 6. SD42-010 仮面ライダーディケイド（BP合計12000対話選択→settleDerived→入れ替え選択＋アタック時上限加算） ===")
{
    // 6a: 対話モードでBP合計12000の選択を済ませた後、入れ替え対象選択に進む
    const s = game("u15-6a", true)
    const agito = put(s, "p1", AGITO, 2)
    const opp1 = put(s, "p2", TAURUS, 2) // Lv2 BP5000
    const opp2 = put(s, "p2", TAURUS, 3) // Lv3 BP7000（合計12000）
    const opp3 = put(s, "p2", ROQUELATOPS, 1) // BP1000（残る）
    s.players.p1.hand = [DECADE]

    startBattle(s, "p1", agito.instanceId)
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-010-e1" })

    assert(s.pendingChoice?.kind === "target", "まずBP合計12000の破壊対象選択が出る")
    act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    act(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    if (s.pendingChoice?.candidates.includes(opp3.instanceId)) {
        act(s, "p1", { type: "resolveChoice" }) // 破壊を確定
    }

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId || x.instanceId === opp2.instanceId), "BP合計12000の2体が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "選ばなかった1体は残る")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.skipLabel === "破棄する", "破壊完了後に入れ替え選択が出る")
    act(s, "p1", { type: "resolveChoice", instanceId: agito.instanceId })
    assert(agito.cardId === DECADE && !agito.isRested, "ディケイドと回復状態で入れ替わった")

    // 6b: Lv2アタック時 BP5000 + 仮面1体につき+1000（2体→7000以下破壊）
    const s2 = game("u15-6b")
    const dec = put(s2, "p1", DECADE, 3) // Lv2 仮面(1)
    put(s2, "p1", KUUGA, 1) // 仮面(2) → 上限7000
    const opp7000 = put(s2, "p2", TAURUS, 3) // BP7000
    const opp8000 = put(s2, "p2", COMPLETE, 1) // BP8000
    startBattle(s2, "p1", dec.instanceId)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp7000.instanceId), "BP7000が破壊された")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === opp8000.instanceId), "BP8000は残る")
}

console.log("=== 7. SD42-011 ディケイドキバ（ライフ減後バースト＋Lv2アタック時相手ライフ→トラッシュ） ===")
{
    // 7a: ライフ減少後バースト（BP6000以下全破壊→召喚）
    const s = game("u15-7a")
    s.players.p2.burstSet = true
    s.players.p2.burst = KIVA
    const oppSmall = put(s, "p1", TAURUS, 2) // BP5000
    const oppBig = put(s, "p1", COMPLETE, 1) // BP8000
    startBattle(s, "p1", oppBig.instanceId)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    if (s.battle && s.isFlashTiming) {
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
    }
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "バーストでBP6000以下が破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "BP8000は残る")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === KIVA), "バースト発動後にディケイドキバが召喚された")

    // 7b: Lv2アタック時、相手のライフ（ソウルコア含む）が減るとトラッシュへ
    const s2 = game("u15-7b")
    enableSoulCore(s2)
    s2.players.p2.life = 1
    s2.players.p2.soulCore = { zone: "life" }
    const kiva = put(s2, "p1", KIVA, 3) // Lv2
    const trashBefore = s2.players.p2.trashCores
    const reserveBefore = s2.players.p2.reserve
    startBattle(s2, "p1", kiva.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    if (s2.battle && s2.isFlashTiming) {
        act(s2, "p2", { type: "pass" })
        act(s2, "p1", { type: "pass" })
    }
    assert(s2.players.p2.trashCores === trashBefore + 1, `ライフコアがトラッシュへ: ${s2.players.p2.trashCores}`)
    assert(s2.players.p2.reserve === reserveBefore, "リザーブには増えない")
    const soulAfter: { zone: string } | null = s2.players.p2.soulCore
    assert(soulAfter?.zone === "trash", "ソウルコアもトラッシュへ置かれる")

    // 7c: 否定ケース：ディケイドキバがLv2で場にいても別スピリットのアタックならリザーブへ
    const s3 = game("u15-7c")
    put(s3, "p1", KIVA, 3) // Lv2 だが非アタック
    const other = put(s3, "p1", AGITO, 1)
    const trashBefore3 = s3.players.p2.trashCores
    const reserveBefore3 = s3.players.p2.reserve
    startBattle(s3, "p1", other.instanceId)
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "takeLife" })
    if (s3.battle && s3.isFlashTiming) {
        act(s3, "p2", { type: "pass" })
        act(s3, "p1", { type: "pass" })
    }
    assert(s3.players.p2.trashCores === trashBefore3, "別スピリットのアタックではトラッシュへ行かない")
    assert(s3.players.p2.reserve === reserveBefore3 + 1, "通常どおりリザーブへ置かれる")
}

console.log("=== 8. SD42-012 ライドブッカー（召喚時3枚オープン＋合体中チェンジ入れ替え時コスト0） ===")
{
    // 8a: 召喚時3枚オープンで仮面スピリット1回収、残り破棄
    const s = game("u15-8a")
    s.players.p1.deck = [ROQUELATOPS, NEXUS_RED, AGITO] // 末尾がデッキトップ
    s.players.p1.hand = [RIDEBOOKER]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(AGITO), "仮面スピリットを手札に加えた")
    assert(s.players.p1.trashCards.includes(ROQUELATOPS) && s.players.p1.trashCards.includes(NEXUS_RED), "残り2枚は破棄された")

    // 8b: コスト4仮面＋ライドブッカー（コスト4）＝場コスト8だが【チェンジ】入れ替え候補に入る。別ブレイヴ（コスト4）では不可
    const s2 = game("u15-8b")
    const hostWithRb = put(s2, "p1", AGITO, 2) // コスト4
    const rb = createInstance(RIDEBOOKER, s2.turn, 0)
    attachBrave(s2, "p1", hostWithRb, rb)
    const hostWithOther = put(s2, "p1", AGITO, 2) // コスト4
    const otherBr = createInstance(BRAVE_COST4, s2.turn, 0)
    attachBrave(s2, "p1", hostWithOther, otherBr)
    refreshLevelAsOverrides(s2)

    assert(instBaseCost(hostWithRb) === 8, `通常の場のコストは8のまま: ${instBaseCost(hostWithRb)}`)
    assert(instBaseCost(hostWithOther) === 8, `対照の場のコストも8: ${instBaseCost(hostWithOther)}`)
    const cands = changeSwapCandidates(s2, "p1", KUUGA, { family: "仮面", cost: { max: 6 } }).map((x) => x.instanceId)
    assert(cands.includes(hostWithRb.instanceId), "ライドブッカー合体中はコスト0扱いで入れ替え候補に入る")
    assert(!cands.includes(hostWithOther.instanceId), "通常コスト4ブレイヴ合体中はコスト8なので候補外")
}

console.log("=== 9. SD42-CP08 / CP09 / CP10（ブレイヴ破壊・全破壊・ネクサス破壊・名称参照） ===")
{
    // 9a: SD42-CP08 チェンジ（相手合体ブレイヴ破壊）＋召喚時3枚オープン
    const s = game("u15-9a")
    const own = put(s, "p1", AGITO, 2)
    const oppHost = put(s, "p2", TAURUS, 2)
    const oppBr = createInstance(BRAVE_COST4, s.turn, 0)
    attachBrave(s, "p2", oppHost, oppBr)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [BUILD]
    startBattle(s, "p1", own.instanceId)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-CP08-e1" })
    assert(s.players.p2.field.combinedBraves.length === 0, "相手の合体ブレイヴが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHost.instanceId), "ホストは残る")
    assert(own.cardId === BUILD, "ビルドと入れ替わった")

    const sSummon = game("u15-9a2")
    sSummon.players.p1.deck = [ROQUELATOPS, NEXUS_RED, KUUGA]
    sSummon.players.p1.hand = [BUILD]
    act(sSummon, "p1", { type: "summon", handIndex: 0 })
    assert(sSummon.players.p1.hand.includes(KUUGA), "ビルド召喚時で仮面回収")

    // 9b: SD42-CP09 チェンジ（BP6000以下全破壊）＋サイクロン参照赤シンボル+1
    const s2 = game("u15-9b")
    const own2 = put(s2, "p1", AGITO, 3) // コア3（入れ替え後Lv2）
    put(s2, "p2", ROQUELATOPS, 1) // BP1000
    put(s2, "p2", TAURUS, 2) // BP5000
    const oppBig = put(s2, "p2", COMPLETE, 1) // BP8000
    s2.players.p1.hand = [JOKER]
    startBattle(s2, "p1", own2.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-CP09-e1" })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.instanceId === oppBig.instanceId, "BP6000以下すべて破壊")
    assert(own2.cardId === JOKER, "ジョーカージョーカーと入れ替わった")
    assert(instanceSymbolCount(own2) === 1, "サイクロンがいないのでシンボル1")
    put(s2, "p1", CYCLONE, 1)
    assert(instanceSymbolCount(own2) === 2, "サイクロンがいるので赤シンボル+1で合計2")

    // 9c: SD42-CP10 チェンジ（相手ネクサス破壊）＋ジョーカー参照コア+2
    const s3 = game("u15-9c")
    const own3 = put(s3, "p1", AGITO, 2)
    putNexus(s3, "p2", NEXUS_RED, 1)
    s3.players.p1.hand = [CYCLONE]
    startBattle(s3, "p1", own3.instanceId)
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-CP10-e1" })
    assert(s3.players.p2.field.nexuses.length === 0, "相手ネクサスが破壊された")
    assert(own3.cardId === CYCLONE, "サイクロンサイクロンと入れ替わった")

    const s4 = game("u15-9c2")
    const cyc = put(s4, "p1", CYCLONE, 2) // Lv2
    startBattle(s4, "p1", cyc.instanceId)
    assert(cyc.cores === 2, "ジョーカーがいないのでコア増加しない")

    const s5 = game("u15-9c3")
    const cyc2 = put(s5, "p1", CYCLONE, 2) // Lv2
    put(s5, "p1", JOKER, 1)
    startBattle(s5, "p1", cyc2.instanceId)
    assert(cyc2.cores === 4, `ジョーカーがいるのでボイドからコア+2: ${cyc2.cores}`)
}

console.log("=== 10. SD42-X01 コンプリートフォーム（煌臨・煌臨時5枚オープン無償召喚・Lv2-3仮面BP+5000） ===")
{
    const s = game("u15-10")
    enableSoulCore(s)
    const baseSp = put(s, "p1", DECADE, 3) // コスト6・コア3
    const nonKamen = put(s, "p1", TAURUS, 1) // BP3000
    s.players.p1.hand = [COMPLETE]
    // デッキトップ5枚（先頭から5枚）に仮面2枚＋非仮面3枚
    s.players.p1.deck = [KUUGA, AGITO, ROQUELATOPS, NEXUS_RED, ROQUELATOPS, NEXUS_RED]

    startBattle(s, "p1", baseSp.instanceId)
    act(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseSp.instanceId })
    assert(err === null, `煌臨成功: ${err}`)
    assert(baseSp.cardId === COMPLETE, "コンプリートフォームが煌臨した")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュに置かれた")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KUUGA), "オープンした仮面1体目を無償召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === AGITO), "オープンした仮面2体目を無償召喚")
    assert(s.players.p1.deck.length === 4, `残り3枚がデッキ下に戻り合計4枚: ${s.players.p1.deck.length}`)
    // Lv2-3 で系統「仮面」すべて BP+5000（コンプリートLv2=10000→15000、非仮面タウロスは3000のまま）
    assert(effectiveBp(s, "p1", baseSp) === 15000, `コンプリート自身も仮面なのでBP+5000: ${effectiveBp(s, "p1", baseSp)}`)
    assert(effectiveBp(s, "p1", nonKamen) === 3000, `非仮面はBP+5000されない: ${effectiveBp(s, "p1", nonKamen)}`)
}

console.log("part1934: すべての確認に合格 ✅")
