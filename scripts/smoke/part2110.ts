// smoke パート2110（CB08-u06：組1 10枚の確認。docs/design/CB08_NOTES.md）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { effectiveCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import { trashFrozen } from "../../shared/rules/constraints"

const CB08_060 = "CB08-060" // 仮面ライダーオーズ シャウタ コンボ（青・コスト4・仮面）
const CB08_048 = "CB08-048" // 仮面ライダーカリス（黄・コスト3・仮面/四道）
const CB08_014 = "CB08-014" // 仮面ライダーディケイド（2018ver.）（赤・コスト10・仮面）
const CB08_036 = "CB08-036" // 仮面ライダースナイプ シューティングゲーマー レベル1（白・コスト1・仮面/動玩）
const CB08_037 = "CB08-037" // 仮面ライダーブレイブ クエストゲーマー レベル1（白・コスト1・仮面/動玩）
const CB08_072 = "CB08-072" // タイムマジーン ビークルモード（赤・コスト4ネクサス）
const CB08_074 = "CB08-074" // BOARD（黄・コスト3ネクサス）
const CB08_X01 = "CB08-X01" // 仮面ライダーウォズ（赤・コスト6・仮面）
const CB08_X04 = "CB08-X04" // 仮面ライダーオーズ プトティラ コンボ（青・コスト6・仮面/異合）
const CB08_XX01 = "CB08-XX01" // 仮面ライダーオーマジオウ（6色・コスト20・仮面）
const SHIDO_CHANGE = "CB08-052" // 仮面ライダーギャレン ジャックフォーム（黄・コスト5・仮面/四道・チェンジ）
const SHIDO_KOURIN = "CB08-X03" // 仮面ライダーブレイド キングフォーム（黄・コスト13・仮面/四道・煌臨）
const CHANGE_NOOP = "CB08-008" // 仮面ライダージオウ ディケイドアーマービルドフォーム（赤・コスト3チェンジ・仮面）
const CHANGE_EVOL = "CB08-035" // エボルト（怪人態）（紫白・コスト6チェンジ・エボル入れ替え）
const CHANGE_SNIPE = "CB06-056" // 仮面ライダースナイプ シミュレーションゲーマー レベル50（白・スナイプ/ゲーマー）
const CHANGE_BRAVE = "CB06-060" // 仮面ライダーブレイブ ファンタジーゲーマー レベル50（白・ブレイブ/ゲーマー）
const CHANGE_EXAID = "CB06-061" // 仮面ライダーエグゼイド マキシマムゲーマー レベル99（白・ゲーマー）
const ULT_TARGET = "BS24-058" // アルティメット（対象確認用）
const BUGSTER_HI = "CB06-032" // ダークグラファイトバグスター（BP6000・バグスター）
const MASK_C3 = "CB08-003" // 仮面ライダージオウ フォーゼアーマー（赤・コスト3・仮面）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CB08_060).name === "仮面ライダーオーズ シャウタ コンボ" && getCard(CB08_060).type === "spirit", "CB08-060")
    assert(getCard(CB08_048).name === "仮面ライダーカリス" && getCard(CB08_048).type === "spirit", "CB08-048")
    assert(getCard(CB08_014).name === "仮面ライダーディケイド（2018ver.）" && getCard(CB08_014).type === "spirit", "CB08-014")
    assert(getCard(CB08_036).name === "仮面ライダースナイプ シューティングゲーマー レベル1" && getCard(CB08_036).type === "spirit", "CB08-036")
    assert(getCard(CB08_037).name === "仮面ライダーブレイブ クエストゲーマー レベル1" && getCard(CB08_037).type === "spirit", "CB08-037")
    assert(getCard(CB08_072).name === "タイムマジーン ビークルモード" && getCard(CB08_072).type === "nexus", "CB08-072")
    assert(getCard(CB08_074).name === "BOARD" && getCard(CB08_074).type === "nexus", "CB08-074")
    assert(getCard(CB08_X01).name === "仮面ライダーウォズ" && getCard(CB08_X01).type === "spirit", "CB08-X01")
    assert(getCard(CB08_X04).name === "仮面ライダーオーズ プトティラ コンボ" && getCard(CB08_X04).type === "spirit", "CB08-X04")
    assert(getCard(CB08_XX01).name === "仮面ライダーオーマジオウ" && getCard(CB08_XX01).type === "spirit", "CB08-XX01")
    assert(getCard(SHIDO_CHANGE).family.includes("仮面") && getCard(SHIDO_CHANGE).family.includes("四道"), "SHIDO_CHANGE")
    assert(getCard(SHIDO_KOURIN).family.includes("仮面") && getCard(SHIDO_KOURIN).family.includes("四道"), "SHIDO_KOURIN")
    assert(getCard(CHANGE_NOOP).name === "仮面ライダージオウ ディケイドアーマービルドフォーム", "CHANGE_NOOP")
    assert(getCard(CHANGE_EVOL).name === "エボルト（怪人態）", "CHANGE_EVOL")
    assert(getCard(CHANGE_SNIPE).name.includes("スナイプ") && getCard(CHANGE_SNIPE).name.includes("ゲーマー"), "CHANGE_SNIPE")
    assert(getCard(CHANGE_BRAVE).name.includes("ブレイブ") && getCard(CHANGE_BRAVE).name.includes("ゲーマー"), "CHANGE_BRAVE")
    assert(getCard(CHANGE_EXAID).name.includes("ゲーマー"), "CHANGE_EXAID")
    assert(getCard(ULT_TARGET).type === "ultimate", "ULT_TARGET")
    assert(getCard(BUGSTER_HI).name.includes("バグスター") && getCard(BUGSTER_HI).levels[0]!.bp > 3000, "BUGSTER_HI")
    assert(getCard(MASK_C3).family.includes("仮面") && getCard(MASK_C3).cost === 3, "MASK_C3")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    const r0 = handleAction(s, "p1", { type: "nextPhase" })
    assert(r0 === null, `アタックステップへ移行: ${r0}`)
    const r1 = handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    assert(r1 === null, `アタック宣言: ${r1}`)
    const r2 = handleAction(s, "p2", { type: "pass" })
    assert(r2 === null, `相手フラッシュパス: ${r2}`)
}

console.log("=== 1. CB08-060 #1: 【チェンジ】2ドロー1破棄＋同名ターン1制限 ===")
{
    const s = game("cb08-060-change")
    const atk = put(s, "p1", MASK_C3, 2)
    s.players.p1.hand = [CB08_060, CB08_060]
    enterAttackFlash(s, atk.instanceId)

    const beforeDeck = s.players.p1.deck.length
    const r1 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-060-e1" })
    assert(r1 === null, `1回目のチェンジが通る: ${r1}`)
    assert(s.players.p1.deck.length === beforeDeck - 2, "2枚ドローする")
    assert(s.players.p1.trashCards.length === 1, "手札1枚を破棄する")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB08_060), "MASK_C3と入れ替わって場に出る")
    assert(s.players.p1.hand.includes(MASK_C3), "入れ替えたMASK_C3が手札に戻る")

    // 同じターン中の2枚目は同名ターン1制限で使えない（画面選択肢も拒否・サーバーも拒否）
    handleAction(s, "p2", { type: "pass" })
    const idx2 = s.players.p1.hand.indexOf(CB08_060)
    assert(idx2 >= 0, "2枚目のCB08-060が手札に残っている")
    const opts = handUsageOptions(s, "p1", idx2)
    const chOpt = opts.find((o) => o.kind === "handAbility" && o.effectId === "CB08-060-e1")
    assert(chOpt !== undefined && chOpt.usable === false && chOpt.denial !== null, "UI候補でも同名ターン1で拒否される")
    const r2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: idx2, effectId: "CB08-060-e1" })
    assert(r2 !== null, "2回目の同名チェンジはサーバーで拒否される")
}

console.log("=== 2. CB08-060 #2: Lv2で相手トラッシュのみ凍結（Lv1では無効・自トラッシュは対象外） ===")
{
    const s = game("cb08-060-lv2")
    const me = put(s, "p1", CB08_060, 1) // Lv1
    assert(!trashFrozen(s, "p2"), "Lv1では相手トラッシュ凍結なし")
    assert(!trashFrozen(s, "p1"), "自トラッシュは凍結されない")

    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(trashFrozen(s, "p2"), "Lv2で相手トラッシュが凍結される")
    assert(!trashFrozen(s, "p1"), "Lv2でも自トラッシュは凍結されない")
}

console.log("=== 3. CB08-048 #1: 手札/手元からのライフ減少無効（Q13577：次の効果は受ける） ===")
{
    // 手札から破棄して防ぐ → 2回目の効果では減る
    const s = game("cb08-048-guard-hand")
    s.players.p1.hand = [CB08_048]
    const oppSp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 5, "手札のCB08-048破棄でライフが減らない")
    assert(s.players.p1.trashCards.includes(CB08_048) && s.players.p1.hand.length === 0, "CB08-048が手札からトラッシュへ")

    // Q13577: 別の効果では減る
    resolveAction(s, "p2", oppSp, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 4, "Q13577: 次の効果ではライフが減る")

    // 手元から破棄して防ぐ
    const s2 = game("cb08-048-guard-tegamoto")
    s2.players.p1.tegamoto = [CB08_048]
    const oppSp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSp2, { type: "opponentLifeToReserve", count: 1 })
    assert(s2.players.p1.life === 5, "手元のCB08-048破棄でライフが減らない")
    assert(s2.players.p1.trashCards.includes(CB08_048) && s2.players.p1.tegamoto.length === 0, "CB08-048が手元からトラッシュへ")
}

console.log("=== 4. CB08-048 #2: 手札の【チェンジ】破棄を手元に置換（対話あり・なし／不在時は破棄） ===")
{
    // 対話なし・入れ替え先なし（エボル入れ替えなのでカリス自身も候補外）→ 手元へ
    const s = game("cb08-048-tegamoto-auto")
    put(s, "p1", CB08_048, 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CHANGE_EVOL]
    enterAttackFlash(s, atk.instanceId)
    const r = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-035-e1" })
    assert(r === null, `チェンジ使用成功: ${r}`)
    assert(s.players.p1.tegamoto.includes(CHANGE_EVOL), "破棄せず手元に置かれる")
    assert(!s.players.p1.trashCards.includes(CHANGE_EVOL), "トラッシュには置かれない")

    // 対話あり・入れ替えを断って「発動する」→ 手元へ
    const si = game("cb08-048-tegamoto-interactive", true)
    put(si, "p1", CB08_048, 1)
    const atk2 = put(si, "p1", MASK_C3, 1)
    si.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(si, atk2.instanceId)
    assert(handleAction(si, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "対話チェンジ開始")
    assert(si.pendingChoice?.kind === "target", "入れ替え対象選択が出る")
    assert(handleAction(si, "p1", { type: "resolveChoice" }) === null, "入れ替えを断る（破棄する）")
    assert(si.pendingChoice?.kind === "option" && si.pendingChoice.options !== undefined, "CB08-048の手元置き確認が出る")
    assert(handleAction(si, "p1", { type: "resolveChoice", option: si.pendingChoice!.options![0]! }) === null, "手元置きを承諾")
    assert(si.pendingChoice === null, "選択待ち解消")
    assert(si.players.p1.tegamoto.includes(CHANGE_NOOP) && !si.players.p1.trashCards.includes(CHANGE_NOOP), "対話承諾で手元へ")

    // 対話あり・手元置きを断る → トラッシュへ
    const si2 = game("cb08-048-tegamoto-decline", true)
    put(si2, "p1", CB08_048, 1)
    const atk3 = put(si2, "p1", VANILLA, 1)
    si2.players.p1.hand = [CHANGE_EVOL]
    enterAttackFlash(si2, atk3.instanceId)
    assert(handleAction(si2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-035-e1" }) === null, "対話チェンジ開始(候補なし)")
    assert(si2.pendingChoice?.kind === "option" && si2.pendingChoice.options !== undefined, "CB08-048の手元置き確認が出る(候補なし)")
    assert(handleAction(si2, "p1", { type: "resolveChoice", option: si2.pendingChoice!.options![1]! }) === null, "手元置きを断る")
    assert(si2.pendingChoice === null, "選択待ち解消")
    assert(si2.players.p1.trashCards.includes(CHANGE_EVOL) && !si2.players.p1.tegamoto.includes(CHANGE_EVOL), "断ったらトラッシュへ")

    // CB08-048 がいないときは通常どおりトラッシュへ
    const sn = game("cb08-048-absent")
    const atk4 = put(sn, "p1", VANILLA, 1)
    sn.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(sn, atk4.instanceId)
    assert(handleAction(sn, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "不在時チェンジ")
    assert(sn.players.p1.trashCards.includes(CHANGE_NOOP) && !sn.players.p1.tegamoto.includes(CHANGE_NOOP), "CB08-048不在ならトラッシュへ")
}

console.log("=== 5. CB08-014 #1・#2・#3: 【チェンジ】発揮後無償召喚／アタック時召喚破壊／Lv2回復 ===")
{
    // #1: 破棄に終わった【チェンジ】でもお互いのアタックステップなら手札から無償召喚（両陣営）
    const s = game("cb08-014-change-summon")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CHANGE_NOOP, CB08_014]
    s.players.p2.hand = [CB08_014]
    enterAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "破棄になるチェンジ実行")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB08_014), "自分のチェンジ後（破棄）にp1のCB08-014が無償召喚")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === CB08_014), "相手のチェンジ後にp2のCB08-014も無償召喚")

    // #2: アタック時に手札の系統「仮面」コスト6以下を無償召喚→BP10000以下を破壊（召喚しないなら破壊なし）
    const s2 = game("cb08-014-attack")
    const dec = put(s2, "p1", CB08_014, 1)
    const oppTarget = put(s2, "p2", VANILLA, 1) // BP1000
    s2.players.p1.hand = [MASK_C3]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: dec.instanceId }) === null, "CB08-014でアタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === MASK_C3), "MASK_C3が手札から無償召喚される")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "BP10000以下の相手スピリットが破壊される")

    const s2b = game("cb08-014-attack-no-hand")
    const dec2 = put(s2b, "p1", CB08_014, 1)
    const oppTarget2 = put(s2b, "p2", VANILLA, 1)
    s2b.players.p1.hand = [VANILLA] // 系統「仮面」なし
    assert(handleAction(s2b, "p1", { type: "nextPhase" }) === null, "アタックステップへ(不発)")
    assert(handleAction(s2b, "p1", { type: "attack", instanceId: dec2.instanceId }) === null, "CB08-014でアタック(不発)")
    assert(s2b.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget2.instanceId), "召喚できなければ破壊も起きない")

    // #3: Lv2疲労中のCB08-014はお互いの【チェンジ】発揮後に回復する（Lv1は回復しない）
    const s3 = game("cb08-014-refresh")
    const decLv2 = put(s3, "p1", CB08_014, 3) // Lv2
    const decLv1 = put(s3, "p1", CB08_014, 1) // Lv1
    decLv2.isRested = true
    decLv1.isRested = true
    const atk3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3, atk3.instanceId)
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "チェンジ実行(回復確認)")
    assert(!decLv2.isRested, "Lv2のCB08-014が回復する")
    assert(decLv1.isRested, "Lv1のCB08-014は回復しない")
}

console.log("=== 6. CB08-036 #1・#2: 【チェンジ】入れ替え時割り込み（ゲーマー／スナイプ分岐・Q13566）／Lv3アタック時フラッシュ ===")
{
    // #1a: 「ゲーマー」を含む【チェンジ】（スナイプなし）で入れ替え → 手札に戻る前に相手スピリット1体を手札に戻す（対話ありで手札に戻る前の割り込みを確認）
    const s = game("cb08-036-gamer-interactive", true)
    const snipe1 = put(s, "p1", CB08_036, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const opp3 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CHANGE_EXAID]
    enterAttackFlash(s, snipe1.instanceId)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-061-e1" }) === null, "エグゼイドのチェンジ開始")
    // エグゼイド本文の対象選択（opp1を手札に戻す）
    assert(s.pendingChoice?.kind === "target", "エグゼイド本文のバウンス対象選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId }) === null, "opp1を選択")
    // 入れ替え対象選択で snipe1 を選ぶ
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates?.includes(snipe1.instanceId), "入れ替え対象選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: snipe1.instanceId }) === null, "CB08-036を入れ替え対象に指定")
    // Q13566: CB08-036が手札に戻る前に割り込み、相手スピリット選択待ちになる
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === snipe1.instanceId && sp.cardId === CB08_036), "Q13566: 割り込み解決中はCB08-036がまだ場にいる")
    assert(!s.players.p1.hand.includes(CB08_036), "Q13566: 割り込み解決中はCB08-036がまだ手札に戻っていない")
    assert(s.pendingChoice?.kind === "target", "CB08-036 #1の対象選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId }) === null, "opp2を手札に戻す")
    assert(s.pendingChoice === null, "入れ替えまで完了")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "opp2が手札に戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "opp3は残る")
    assert(s.players.p1.hand.includes(CB08_036), "割り込み後にCB08-036が手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CHANGE_EXAID), "エグゼイドと入れ替わった")

    // #1b: 「スナイプ」を含む【チェンジ】で入れ替え → かわりに相手アルティメットをデッキの下に戻す
    const s2 = game("cb08-036-snipe-alt")
    const snipe2 = put(s2, "p1", CB08_036, 1)
    const ult = createInstance(ULT_TARGET, s2.turn, 3)
    s2.players.p2.field[fieldZoneOf(ult.cardId)].push(ult)
    refreshLevelAsOverrides(s2)
    s2.players.p1.hand = [CHANGE_SNIPE]
    const deckBefore = s2.players.p2.deck.length
    enterAttackFlash(s2, snipe2.instanceId)
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-056-e1" }) === null, "スナイプのチェンジ実行")
    assert(!s2.players.p2.field.ultimates.some((sp) => sp.instanceId === ult.instanceId), "スナイプ分岐で相手アルティメットが場から離れる")
    assert(s2.players.p2.deck.length === deckBefore + 1 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === ULT_TARGET, "相手アルティメットがデッキの下に戻る")

    // #1c: 「ゲーマー」を含まない【チェンジ】では割り込み不発
    const s3 = game("cb08-036-non-gamer")
    const snipe3 = put(s3, "p1", CB08_036, 1)
    const oppKeep = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3, snipe3.instanceId)
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "非ゲーマーのチェンジ")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppKeep.instanceId), "非ゲーマーのチェンジではバウンスしない")

    // #2: Lv3アタック時フラッシュ（コア4個トラッシュ→相手スピリット1体をデッキの下へ。Lv2は不可）
    const s4 = game("cb08-036-flash")
    const snipeLv3 = put(s4, "p1", CB08_036, 5) // Lv3
    const oppBot = put(s4, "p2", VANILLA, 1)
    const d4 = s4.players.p2.deck.length
    const trashBefore4 = s4.players.p1.trashCores
    enterAttackFlash(s4, snipeLv3.instanceId)
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: snipeLv3.instanceId, effectId: "CB08-036-e2" }) === null, "Lv3フラッシュ起動")
    assert(snipeLv3.cores === 1 && s4.players.p1.trashCores === trashBefore4 + 4, "自身のコア4個がトラッシュへ移動")
    assert(!s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppBot.instanceId), "相手スピリットが場から離れる")
    assert(s4.players.p2.deck.length === d4 + 1 && s4.players.p2.deck[s4.players.p2.deck.length - 1] === VANILLA, "デッキの下に戻る")

    const s4b = game("cb08-036-flash-lv2-denied")
    const snipeLv2 = put(s4b, "p1", CB08_036, 4) // Lv2 (Lv3には5個必要)
    put(s4b, "p2", VANILLA, 1)
    enterAttackFlash(s4b, snipeLv2.instanceId)
    assert(handleAction(s4b, "p1", { type: "activateAbility", instanceId: snipeLv2.instanceId, effectId: "CB08-036-e2" }) !== null, "Lv2ではフラッシュ起動不可")
}

console.log("=== 7. CB08-037 #1・#2: 【チェンジ】入れ替え時コアブ（ゲーマー／ブレイブ分岐・Q13567）／Lv2アタック・ブロック時バウンス ===")
{
    const ownCores = (st: GameState) =>
        st.players.p1.reserve + st.players.p1.trashCores + st.players.p1.field.spirits.reduce((n, sp) => n + sp.cores, 0)

    // #1a: 「ゲーマー」（ブレイブなし）で入れ替え → ボイドからコア1個をトラッシュへ（Q13567）
    const s = game("cb08-037-gamer")
    const brave1 = put(s, "p1", CB08_037, 1)
    s.players.p1.hand = [CHANGE_EXAID]
    enterAttackFlash(s, brave1.instanceId)
    const coresBefore = ownCores(s)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-061-e1" }) === null, "エグゼイドのチェンジ実行")
    assert(ownCores(s) === coresBefore + 1, "ゲーマー入れ替えでボイドから1コア増える")

    // #1b: 「ブレイブ」で入れ替え → かわりにボイドからコア2個をトラッシュへ
    const s2 = game("cb08-037-brave-alt")
    const brave2 = put(s2, "p1", CB08_037, 1)
    s2.players.p1.hand = [CHANGE_BRAVE]
    enterAttackFlash(s2, brave2.instanceId)
    const coresBefore2 = ownCores(s2)
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-060-e1" }) === null, "ブレイブのチェンジ実行")
    assert(ownCores(s2) === coresBefore2 + 2, "ブレイブ分岐でボイドから2コア増える")

    // #1c: 非ゲーマーではコア増加なし
    const s3 = game("cb08-037-non-gamer")
    const brave3 = put(s3, "p1", CB08_037, 1)
    s3.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3, brave3.instanceId)
    const coresBefore3 = ownCores(s3)
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "非ゲーマーのチェンジ")
    assert(ownCores(s3) === coresBefore3, "非ゲーマーではボイドからのコア増加なし")

    // #2a: Lv2アタック時：高BPの「バグスター」持ちは戻せるが、高BPの非バグスターは戻せない
    const s4 = game("cb08-037-attack-bugster")
    const braveLv2 = put(s4, "p1", CB08_037, 3) // Lv2
    const oppBugster = put(s4, "p2", BUGSTER_HI, 1) // BP > 3000・バグスター
    const oppHigh = put(s4, "p2", CB08_014, 1) // BP7000・非バグスター
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: braveLv2.instanceId }) === null, "Lv2 CB08-037でアタック")
    assert(!s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppBugster.instanceId), "高BPでも「バグスター」なら手札に戻る")
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "BP3000超の非バグスターは残る")

    // #2b: Lv2ブロック時：BP3000以下の相手スピリットを手札に戻す（Lv1は不発）
    const s5 = game("cb08-037-block")
    const oppAtk = put(s5, "p1", VANILLA, 1) // BP1000
    const braveBlock = put(s5, "p2", CB08_037, 3) // Lv2
    assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ(ブロック確認)")
    assert(handleAction(s5, "p1", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s5, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s5, "p2", { type: "block", instanceId: braveBlock.instanceId }) === null, "Lv2 CB08-037でブロック")
    assert(!s5.players.p1.field.spirits.some((sp) => sp.instanceId === oppAtk.instanceId), "ブロック時にBP3000以下の相手スピリットが手札に戻る")
}

console.log("=== 8. CB08-072 #1・#2: ドローステップ+1＆1破棄（Q23792 2枚で3ドロー後2枚同時破棄）／ネクサス入れ替え（Q23793） ===")
{
    // #1: タイムマジーン2枚配置で、3枚ドローしてから2枚まとめて破棄（Q23792）
    const s = game("cb08-072-draw-2copies")
    s.players.p1.field.nexuses.push(createInstance(CB08_072, s.turn, 0), createInstance(CB08_072, s.turn, 0))
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [VANILLA]
    const deckBefore = s.players.p1.deck.length
    const trashCardsBefore = s.players.p1.trashCards.length
    s.turnPlayer = "p1"
    runTurnStart(s)
    assert(s.players.p1.deck.length === deckBefore - 3, "Q23792: 2枚配置で通常1+2=3枚ドローする")
    assert(s.players.p1.trashCards.length === trashCardsBefore + 2, "Q23792: ドロー後に2枚破棄する")
    assert(s.players.p1.hand.length === 1 + 3 - 2, "手札は1+3-2=2枚になる")

    // ドロー後の破棄を選んでいる間に中断しても、ドローステップの誘発（魔女の住処 等）が飛ばされない
    {
        const si = game("cb08-072-draw-interactive", true)
        si.players.p1.field.nexuses.push(createInstance("BS01-099", si.turn, 3))
        si.players.p1.hand = [CB08_X01, VANILLA, VANILLA, VANILLA]
        si.turnPlayer = "p1"
        const logFrom = si.log.length
        runTurnStart(si)
        assert(handleAction(si, "p1", { type: "resolveChoice", option: "発動する" }) === null, "ウォズを手元に置く")
        assert(si.pendingChoice?.kind === "card", "ドロー後に破棄するカードを選ぶ")
        assert(handleAction(si, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "破棄を選ぶ")
        assert(si.log.slice(logFrom).some((l) => JSON.stringify(l).includes(getCard("BS01-099").name)), "選んだあとにドローステップの誘発が働く")
    }

    // #2a: コア1個以上（Lv2）のタイムマジーンを「ジオウ」の【チェンジ】（CB08-008）で入れ替えられる（Q23793）
    const s2 = game("cb08-072-nexus-swap")
    const nx = createInstance(CB08_072, s2.turn, 2)
    s2.players.p1.field[fieldZoneOf(nx.cardId)].push(nx)
    const atk = put(s2, "p1", VANILLA, 1) // 仮面なしなのでスピリット候補なし
    s2.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s2, atk.instanceId)
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "ジオウのチェンジでネクサス入れ替え")
    assert(s2.players.p1.field.nexuses.length === 0, "タイムマジーンがネクサス欄から離れる")
    assert(s2.players.p1.hand.includes(CB08_072), "タイムマジーンが手札に戻る")
    const swapped = s2.players.p1.field.spirits.find((sp) => sp.cardId === CHANGE_NOOP)
    assert(swapped !== undefined && swapped.cores === 2 && !swapped.isRested, "Q23793: コア2個を引き継ぎ回復状態でスピリット欄に出る")

    // #2b: コア0個（Lv1）では入れ替え不可 → 破棄
    const s3 = game("cb08-072-nexus-0cores")
    s3.players.p1.field.nexuses.push(createInstance(CB08_072, s3.turn, 0))
    const atk3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3, atk3.instanceId)
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-008-e1" }) === null, "コア0ネクサスでジオウのチェンジ")
    assert(s3.players.p1.field.nexuses.length === 1 && s3.players.p1.trashCards.includes(CHANGE_NOOP), "コア0では入れ替えられずチェンジは破棄")

    // #2c: ジオウ/ゲイツ/ウォズ以外（エグゼイド）ではLv2でも入れ替え不可
    const s4 = game("cb08-072-nexus-non-zio")
    s4.players.p1.field.nexuses.push(createInstance(CB08_072, s4.turn, 2))
    const atk4 = put(s4, "p1", VANILLA, 1)
    s4.players.p1.hand = [CHANGE_EXAID]
    enterAttackFlash(s4, atk4.instanceId)
    assert(handleAction(s4, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-061-e1" }) === null, "エグゼイドのチェンジ")
    assert(s4.players.p1.field.nexuses.length === 1 && s4.players.p1.trashCards.includes(CHANGE_EXAID), "非ジオウ/ゲイツ/ウォズではネクサスと入れ替え不可")
}

console.log("=== 9. CB08-074 #1・#2: 手元から仮面+四道の【チェンジ】/《煌臨》許可／Lv2他回復自スピリットでBP+4000 ===")
{
    // #1a: BOARD 配置中に手元の仮面+四道（CB08-052）から【チェンジ】できる（UI候補・サーバー実行ともに可、非四道CB08-008は不可）
    const s = game("cb08-074-tegamoto-change")
    s.players.p1.field.nexuses.push(createInstance(CB08_074, s.turn, 0))
    const maskHost = put(s, "p1", MASK_C3, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [SHIDO_CHANGE, CHANGE_NOOP]
    enterAttackFlash(s, maskHost.instanceId)
    const opts0 = tegamotoUsageOptions(s, "p1", 0)
    const opts1 = tegamotoUsageOptions(s, "p1", 1)
    assert(opts0.some((o) => o.kind === "handAbility" && o.usable && o.action.type === "useHandAbility" && o.action.fromTegamoto === true), "手元の仮面+四道にチェンジ候補が出る")
    assert(!opts1.some((o) => o.kind === "handAbility"), "四道を持たない手元カードにはチェンジ候補が出ない")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 1, effectId: "CB08-008-e1", fromTegamoto: true }) !== null, "非四道の手元チェンジはサーバーで拒否")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-052-e1", fromTegamoto: true }) === null, "手元のCB08-052からチェンジ実行")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIDO_CHANGE), "手元から入れ替わって場に出る")

    // #1b: BOARD 配置中に手元の仮面+四道（CB08-X03）から《煌臨》できる（BOARD不在なら不可）
    const s2 = game("cb08-074-tegamoto-kourin")
    enableSoulCore(s2)
    s2.players.p1.field.nexuses.push(createInstance(CB08_074, s2.turn, 0))
    const yellow5 = put(s2, "p1", SHIDO_CHANGE, 1) // 黄・コスト5
    s2.players.p1.tegamoto = [SHIDO_KOURIN]
    enterAttackFlash(s2, yellow5.instanceId)
    const kOpts = tegamotoUsageOptions(s2, "p1", 0)
    assert(kOpts.some((o) => o.kind === "kourin" && o.usable), "手元の仮面+四道に煌臨候補が出る")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yellow5.instanceId, fromTegamoto: true }) === null, "手元のCB08-X03で煌臨実行")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SHIDO_KOURIN), "手元から煌臨して場に出る")

    const s2b = game("cb08-074-no-board-kourin")
    enableSoulCore(s2b)
    const yellow5b = put(s2b, "p1", SHIDO_CHANGE, 1)
    s2b.players.p1.tegamoto = [SHIDO_KOURIN]
    enterAttackFlash(s2b, yellow5b.instanceId)
    assert(handleAction(s2b, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yellow5b.instanceId, fromTegamoto: true }) !== null, "BOARD不在なら手元煌臨は不可")

    // #2: Lv2 バトル中の自スピリット（アタック・ブロック両方）は、他に回復状態の自スピリットがいる間 BP+4000（いなければ+0）
    const s3 = game("cb08-074-lv2-bp")
    s3.players.p1.field.nexuses.push(createInstance(CB08_074, s3.turn, 1)) // Lv2
    const atk3 = put(s3, "p1", VANILLA, 1) // BP1000
    const ally = put(s3, "p1", VANILLA, 1) // 回復状態
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", atk3) === 1000, "バトル外ではBP+4000されない")
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ(BP確認)")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "アタック宣言(BP確認)")
    assert(effectiveBp(s3, "p1", atk3) === 5000, "他に回復自スピリットがいるアタック中はBP+4000")
    ally.isRested = true
    assert(effectiveBp(s3, "p1", atk3) === 1000, "他の自スピリットが疲労したらBP+4000が消える")

    // ブロック側でも BP+4000 される
    const s3b = game("cb08-074-lv2-bp-block")
    s3b.players.p2.field.nexuses.push(createInstance(CB08_074, s3b.turn, 1)) // Lv2
    const oppAtk = put(s3b, "p1", VANILLA, 1)
    const blk = put(s3b, "p2", VANILLA, 1) // BP1000
    const blkAlly = put(s3b, "p2", VANILLA, 1) // 回復状態
    refreshLevelAsOverrides(s3b)
    assert(handleAction(s3b, "p1", { type: "nextPhase" }) === null, "アタックステップへ(ブロックBP)")
    assert(handleAction(s3b, "p1", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック(ブロックBP)")
    assert(handleAction(s3b, "p2", { type: "pass" }) === null, "p2フラッシュパス(ブロックBP)")
    assert(handleAction(s3b, "p1", { type: "pass" }) === null, "p1フラッシュパス(ブロックBP)")
    assert(handleAction(s3b, "p2", { type: "block", instanceId: blk.instanceId }) === null, "ブロック宣言(ブロックBP)")
    assert(effectiveBp(s3b, "p2", blk) === 5000, "ブロック中でも他に回復自スピリットがいればBP+4000")
    blkAlly.isRested = true
    assert(effectiveBp(s3b, "p2", blk) === 1000, "他の自スピリットが疲労したらブロック中もBP+4000が消える")
}

// 10. CB08-X01 仮面ライダーウォズ：#1手札→手元でドロー+1（4枚以上で1枚破棄・Q13633〜Q13636）+#2手元からコスト6以上ありでアタック開始時無償召喚+#3Lv2疲労フラッシュ
{
    // #1a: 1枚手元に置き、ドロー後の手札が4枚未満なら破棄しない
    const s = game("cb08-x01-draw-under4")
    s.players.p1.hand = [CB08_X01]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    runTurnStart(s)
    assert(s.players.p1.tegamoto.includes(CB08_X01), "ウォズが手元に置かれる")
    assert(s.players.p1.hand.length === 2, "通常1枚+ウォズ1枚=2枚ドローし、4枚未満なので破棄なし")
    assert(s.players.p1.trashCards.length === 0, "手札4枚未満は破棄されない")

    // #1：名前の一部が同じ別のカード（フューチャーリング クイズ）は「このカード」ではない
    const sn = game("cb08-x01-name", true)
    sn.players.p1.hand = ["CB08-002", CB08_X01]
    runTurnStart(sn)
    for (let i = 0; i < 4 && sn.pendingChoice; i++) handleAction(sn, "p1", { type: "resolveChoice", option: "発動する" })
    assert(sn.players.p1.tegamoto.join() === CB08_X01, "手元に置くのはこのカードだけ")

    // #1b: 2枚手元に置き、ドロー後の手札が4枚以上なら2枚まとめて破棄（Q13633・Q13636）
    const s2 = game("cb08-x01-draw-2copies")
    s2.players.p1.hand = [CB08_X01, CB08_X01, VANILLA, VANILLA]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    runTurnStart(s2)
    assert(s2.players.p1.tegamoto.filter((c) => c === CB08_X01).length === 2, "ウォズ2枚が手元に置かれる")
    assert(s2.players.p1.hand.length === 3, "残2枚+ドロー3枚=5枚→2枚破棄で手札3枚")
    assert(s2.players.p1.trashCards.length === 2, "2枚ぶんまとめて破棄される")

    // #2a: 手元のウォズ、相手側にコスト6以上のスピリットがいれば自分のアタックステップ開始時に無償召喚できる
    const s3 = game("cb08-x01-tegamoto-summon")
    s3.players.p1.tegamoto = [CB08_X01]
    put(s3, "p2", CB08_014, 1) // コスト10（相手側でもOK）
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === CB08_X01), "手元のウォズが無償召喚される")
    assert(!s3.players.p1.tegamoto.includes(CB08_X01), "手元から場へ移動した")

    // #2b: コスト6以上のスピリットがいなければ手元から召喚されない
    const s3b = game("cb08-x01-tegamoto-no-c6")
    s3b.players.p1.tegamoto = [CB08_X01]
    put(s3b, "p2", VANILLA, 1) // コスト1
    assert(handleAction(s3b, "p1", { type: "nextPhase" }) === null, "アタックステップへ(コスト6不在)")
    assert(!s3b.players.p1.field.spirits.some((sp) => sp.cardId === CB08_X01), "コスト6以上不在では召喚されない")
    assert(s3b.players.p1.tegamoto.includes(CB08_X01), "手元に残る")

    // #3: Lv2 疲労フラッシュでウォズ以外のコスト6以上自スピリット1体をBP+10000＆相手ライフ1個をリザーブへ
    const s4 = game("cb08-x01-lv2-flash")
    const wozLv2 = put(s4, "p1", CB08_X01, 3) // Lv2
    const wozOther = put(s4, "p1", CB08_X01, 1) // ウォズ（対象外）
    const decade = put(s4, "p1", CB08_014, 1) // コスト10・非ウォズ（BP8000）
    const atk = put(s4, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s4, "p1", decade)
    const oppLifeBefore = s4.players.p2.life
    const oppResBefore = s4.players.p2.reserve
    enterAttackFlash(s4, atk.instanceId)
    assert(
        handleAction(s4, "p1", { type: "activateAbility", instanceId: wozLv2.instanceId, effectId: "CB08-X01-e3" }) === null,
        "Lv2ウォズのフラッシュ起動",
    )
    assert(wozLv2.isRested, "コストでウォズが疲労する")
    assert(effectiveBp(s4, "p1", decade) === bpBefore + 10000, "ウォズ以外のコスト6以上がBP+10000される")
    assert(effectiveBp(s4, "p1", wozOther) === 6000, "ウォズ名称の別個体はBP+10000されない")
    assert(s4.players.p2.life === oppLifeBefore - 1 && s4.players.p2.reserve === oppResBefore + 1, "相手ライフ1個が相手リザーブへ")

    // Lv1 では起動不可
    const s4b = game("cb08-x01-lv1-deny")
    const wozLv1 = put(s4b, "p1", CB08_X01, 1) // Lv1
    const atk4b = put(s4b, "p1", VANILLA, 1)
    enterAttackFlash(s4b, atk4b.instanceId)
    assert(
        handleAction(s4b, "p1", { type: "activateAbility", instanceId: wozLv1.instanceId, effectId: "CB08-X01-e3" }) !== null,
        "Lv1ウォズは#3フラッシュ起動不可",
    )
}

// 11. CB08-X04 仮面ライダーオーズ プトティラ コンボ：#1チェンジ（自フィールドカード枚数で上限+1・Q13642）+#2アタック時最高コスト破壊＆相手通常コア1ボイド（Q13643）
{
    // #1: 自フィールドカード数（スピリット+裏向きunderCard+ネクサス+合体ブレイヴ+場マジック=5枚。煌臨元・セットバーストは除外）→ 上限4+5=9
    const s = game("cb08-x04-change-count")
    const host = put(s, "p1", MASK_C3, 1) // 1枚
    host.underCards = [VANILLA] // +1枚（裏向き下カードは数える）
    host.kourinOrigins = [VANILLA, VANILLA] // 煌臨元は数えない
    s.players.p1.field.nexuses.push(createInstance(CB08_072, s.turn, 0)) // +1枚
    const brave = createInstance(VANILLA, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave) // +1枚
    s.players.p1.field.magics.push(createInstance(VANILLA, s.turn, 0)) // +1枚（合計5枚）
    s.players.p1.burst = VANILLA // セットバーストは数えない
    s.players.p1.burstSet = true
    const opp10 = put(s, "p2", CB08_014, 1) // コスト10（上限9超過で破壊されない）
    const opp6 = put(s, "p2", CB08_X01, 1) // コスト6（上限9以下で破壊される）
    s.players.p1.hand = [CB08_X04]
    enterAttackFlash(s, host.instanceId)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-X04-e1" }) === null, "プトティラのチェンジ使用")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp10.instanceId), "Q13642: 煌臨元・バーストを数えないため上限9となりコスト10は破壊されない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp6.instanceId), "上限9以下のコスト6は破壊される")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB08_X04), "仮面コスト6以下と入れ替わる")

    // #2a: アタック時、相手の最高コストスピリット（通常コア2+ソウルコア1=計3）を破壊 → 通常コア1個がボイド、残2個が相手リザーブへ
    const s2 = game("cb08-x04-attack-opp-void")
    enableSoulCore(s2)
    const putotyra = put(s2, "p1", CB08_X04, 3) // Lv2
    const oppBig = put(s2, "p2", CB08_014, 2) // 通常コア2 + ソウルコア1
    s2.players.p2.soulCore = { zone: "instance", instanceId: oppBig.instanceId }
    oppBig.cores = 3
    const oppSmall = put(s2, "p2", VANILLA, 1) // コスト1
    const oppResBefore = s2.players.p2.reserve
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ(#2a)")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: putotyra.instanceId }) === null, "プトティラアタック(#2a)")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "最高コストの相手スピリットが破壊される")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "低コストは残る")
    assert(s2.players.p2.reserve === oppResBefore + 2, "通常コア1個がボイドに置かれ、残り通常1+ソウルコア1=2個が相手リザーブへ")
    assert((s2.players.p2.soulCore as { zone: string } | null)?.zone === "reserve", "ソウルコアはリザーブに退避される")

    // #2b: 相手の最高コストスピリットにソウルコア1個だけ乗っているときはボイド送り0個
    const s2b = game("cb08-x04-attack-soul-only")
    enableSoulCore(s2b)
    const putotyraB = put(s2b, "p1", CB08_X04, 3)
    const oppSoulOnly = put(s2b, "p2", CB08_014, 1)
    s2b.players.p2.soulCore = { zone: "instance", instanceId: oppSoulOnly.instanceId }
    const oppResB = s2b.players.p2.reserve
    assert(handleAction(s2b, "p1", { type: "nextPhase" }) === null, "アタックステップへ(#2b)")
    assert(handleAction(s2b, "p1", { type: "attack", instanceId: putotyraB.instanceId }) === null, "プトティラアタック(#2b)")
    assert(s2b.players.p2.reserve === oppResB + 1 && (s2b.players.p2.soulCore as { zone: string } | null)?.zone === "reserve", "ソウルコアのみならボイドへ送られずリザーブへ")

    // #2c: 自分の別スピリットが最高コストなら自分のスピリットを破壊し、ボイド送りは起きない（Q13643）
    const s2c = game("cb08-x04-attack-own-highest")
    const putotyraC = put(s2c, "p1", CB08_X04, 3) // コスト6（自身は除外）
    const ownBig = put(s2c, "p1", CB08_014, 2) // コスト10・コア2
    const oppLow = put(s2c, "p2", VANILLA, 1) // コスト1
    const ownResBefore = s2c.players.p1.reserve
    assert(handleAction(s2c, "p1", { type: "nextPhase" }) === null, "アタックステップへ(#2c)")
    assert(handleAction(s2c, "p1", { type: "attack", instanceId: putotyraC.instanceId }) === null, "プトティラアタック(#2c)")
    assert(!s2c.players.p1.field.spirits.some((sp) => sp.instanceId === ownBig.instanceId), "Q13643: 自分の別スピリットが最高コストなら自スピリットを破壊する")
    assert(s2c.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "相手の低コストは残る")
    assert(s2c.players.p1.reserve === ownResBefore + 2, "自分のスピリット破壊ではボイド送りせず全コアがリザーブへ戻る")
}

// 12. CB08-XX01 仮面ライダーオーマジオウ：#1お互いのフィールドカード×-3軽減（Q13658）+#2召喚時コスト20以下スピリット/アルティメット破壊+#3Lv2アタック時フラッシュ1コストチェンジ＆1ドロー
{
    // #1: お互いのフィールドカード枚数×-3（煌臨元・セット中バーストは数えない・Q13658）
    const s = game("cb08-xx01-cost-reduce")
    const p1Sp = put(s, "p1", VANILLA, 1) // 1
    p1Sp.underCards = [VANILLA] // +1（裏向き下カードは数える）
    p1Sp.kourinOrigins = [VANILLA, VANILLA] // 煌臨元は数えない
    s.players.p1.burst = VANILLA // セットバーストは数えない
    s.players.p1.burstSet = true
    put(s, "p2", VANILLA, 1) // +1（相手スピリット。計3枚 → 20 - 9 = 11）
    const xxCard = getCard(CB08_XX01)
    assert(effectiveCost(s, "p1", xxCard) === 11, "Q13658: 両者フィールド3枚（煌臨元・バースト除く）で20-9=11")
    s.players.p1.field.nexuses.push(createInstance(CB08_072, s.turn, 0)) // +1
    s.players.p2.field.combinedBraves.push(createInstance(VANILLA, s.turn, 0)) // +1
    s.players.p2.field.magics.push(createInstance(VANILLA, s.turn, 0)) // +1
    put(s, "p2", VANILLA, 1) // +1（計7枚 → 20 - 21 = 0）
    assert(effectiveCost(s, "p1", xxCard) === 0, "両者フィールド7枚でコスト0になる")

    // #2: 召喚時、コスト20以下の相手アルティメットを破壊できる
    const s2 = game("cb08-xx01-summon-destroy-ult")
    for (let i = 0; i < 7; i++) put(s2, "p1", VANILLA, 1) // 7枚→コスト0
    const oppUlt = createInstance(ULT_TARGET, s2.turn, 1)
    s2.players.p2.field[fieldZoneOf(oppUlt.cardId)].push(oppUlt)
    s2.players.p1.hand = [CB08_XX01]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "オーマジオウ召喚")
    assert(s2.players.p2.field.ultimates.length === 0, "召喚時効果でコスト20以下の相手アルティメットを破壊")

    // #3a: Lv2 アタック中フラッシュで1コスト支払って仮面【チェンジ】使用＆効果発揮後1ドロー（非対話）
    const s3 = game("cb08-xx01-attack-flash-change")
    const oma = put(s3, "p1", CB08_XX01, 3) // Lv2
    s3.players.p1.reserve = 5
    s3.players.p1.hand = [CHANGE_NOOP] // 印刷コスト3・仮面
    s3.players.p1.deck = [VANILLA, VANILLA]
    enterAttackFlash(s3, oma.instanceId)
    assert(
        handleAction(s3, "p1", { type: "activateAbility", instanceId: oma.instanceId, effectId: "CB08-XX01-e3" }) === null,
        "Lv2オーマジオウのアタック時フラッシュ起動",
    )
    assert(s3.players.p1.reserve === 4, "印刷コスト3ではなく1コストだけ支払う")
    assert(s3.players.p1.trashCards.includes(CHANGE_NOOP), "チェンジが使用・解決された")
    assert(s3.players.p1.hand.length === 1 && s3.players.p1.deck.length === 1, "チェンジ効果発揮後に1枚ドローする")

    // リザーブが0でも、フィールドのコアから1コスト払える（リザーブはマイナスにならない）
    const s3r = game("cb08-xx01-pay-from-field")
    const omaR = put(s3r, "p1", CB08_XX01, 4)
    s3r.players.p1.reserve = 0
    s3r.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3r, omaR.instanceId)
    assert(handleAction(s3r, "p1", { type: "activateAbility", instanceId: omaR.instanceId, effectId: "CB08-XX01-e3" }) === null, "リザーブ0で#3起動")
    assert(s3r.players.p1.reserve === 0 && s3r.players.p1.trashCores === 1, "フィールドのコア1個で支払う")

    // #3b: 対話モードでもカード選択→入れ替え辞退→効果発揮後1ドローの順で完了する
    const s3i = game("cb08-xx01-attack-flash-interactive", true)
    const omaI = put(s3i, "p1", CB08_XX01, 3)
    const swapCand = put(s3i, "p1", MASK_C3, 1)
    s3i.players.p1.reserve = 5
    s3i.players.p1.hand = [CHANGE_NOOP]
    s3i.players.p1.deck = [VANILLA, VANILLA]
    enterAttackFlash(s3i, omaI.instanceId)
    assert(
        handleAction(s3i, "p1", { type: "activateAbility", instanceId: omaI.instanceId, effectId: "CB08-XX01-e3" }) === null,
        "対話モードで#3起動",
    )
    assert(s3i.pendingChoice?.kind === "card", "使用するチェンジカード選択待ち")
    assert(handleAction(s3i, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "CHANGE_NOOPを選択")
    assert(s3i.pendingChoice?.kind === "target", "入れ替え対象選択待ち")
    assert(handleAction(s3i, "p1", { type: "resolveChoice" }) === null, "入れ替えを断る（破棄）")
    assert(s3i.pendingChoice === null, "選択待ち解消")
    assert(s3i.players.p1.reserve === 4, "対話モードでも1コスト支払い")
    assert(s3i.players.p1.hand.length === 1 && s3i.players.p1.deck.length === 1, "対話モードでもチェンジ解決後に1枚ドロー")
    assert(s3i.players.p1.field.spirits.some((sp) => sp.instanceId === swapCand.instanceId), "入れ替え辞退で場は維持")

    // #3c: Lv1／非アタック中では起動不可
    const s3n = game("cb08-xx01-flash-deny")
    const omaLv1 = put(s3n, "p1", CB08_XX01, 1) // Lv1
    const omaLv2Idle = put(s3n, "p1", CB08_XX01, 3) // Lv2だがアタックしていない
    s3n.players.p1.hand = [CHANGE_NOOP]
    enterAttackFlash(s3n, omaLv1.instanceId)
    assert(
        handleAction(s3n, "p1", { type: "activateAbility", instanceId: omaLv1.instanceId, effectId: "CB08-XX01-e3" }) !== null,
        "Lv1オーマジオウは#3起動不可",
    )
    assert(
        handleAction(s3n, "p1", { type: "activateAbility", instanceId: omaLv2Idle.instanceId, effectId: "CB08-XX01-e3" }) !== null,
        "アタックしていないオーマジオウは#3起動不可",
    )
}

console.log("すべてのチェックに合格しました 🎉（part2110）")
