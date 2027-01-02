// smoke パート2252（CB11-002・003・006・010・013 と部品 F0911-27 ownKeywordPresented。docs/design/CB0911_PLAN_basic.md・CB11_QA.md）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C002 = "CB11-002" // バードラモン ［2］（赤・コスト4・Lv1:1/Lv2:2）
const C003 = "CB11-003" // グレイモン ［3］（赤・コスト4・Lv1:1/Lv2:3/Lv3:5）
const C006 = "CB11-006" // ガルルモン ［3］（紫・コスト4・Lv1:1/Lv2:3）
const C010 = "CB11-010" // トゲモン ［2］（緑・コスト4・Lv1:1/Lv2:3）
const C013 = "CB11-013" // イッカクモン ［2］（青・コスト4・Lv1:1/Lv2:3）

const GARUDA = "CB02-X02" // ガルダモン（赤・完全体）
const METALGREY3 = "CB11-004" // メタルグレイモン ［3］（赤・完全体、同名扱い Q13976）
const WEREGARURU3 = "CB11-007" // ワーガルルモン ［3］（紫・完全体）
const LILYMON = "CB02-X05" // リリモン（緑・完全体）
const ZUDOMON = "CB02-X08" // ズドモン（青・完全体・最大Lv3）

const OTHER_RED_PERF = "CB02-008" // スカルグレイモン（赤・完全体・別名）
const OTHER_PUR_PERF = "CB02-016" // レディーデビモン（紫・完全体・別名）
const OTHER_GRN_PERF = "CB02-025" // ジュレイモン（緑・完全体・別名）
const OTHER_BLU_PERF = "CB02-050" // メガシードラモン（青・完全体・別名）

const AGUMON = "CB02-001" // アグモン（赤・成長期）
const GABUMON = "CB02-011" // ガブモン（紫・成長期）
const WARGREY = "CB02-X01" // ウォーグレイモン（赤/白・究極体・煌臨：赤/白＆コスト6以上）
const GOMAMON = "CB02-045" // ゴマモン（青・成長期）
const BIRDRA_OLD = "CB02-003" // バードラモン（赤・成熟期）

const ARMOR_PURPLE = "BS02-045" // Lv1【装甲：紫】
const ON_BLOCK_SPIRIT = "BS02-047" // Lv2『このスピリットのブロック時』フラッシュ封じ
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C002).deckName === "バードラモン ［2］" && getCard(C002).colors.includes("red"), "C002はバードラモン ［2］")
    assert(getCard(C003).deckName === "グレイモン ［3］" && getCard(C003).colors.includes("red"), "C003はグレイモン ［3］")
    assert(getCard(C006).deckName === "ガルルモン ［3］" && getCard(C006).colors.includes("purple"), "C006はガルルモン ［3］")
    assert(getCard(C010).deckName === "トゲモン ［2］" && getCard(C010).colors.includes("green"), "C010はトゲモン ［2］")
    assert(getCard(C013).deckName === "イッカクモン ［2］" && getCard(C013).colors.includes("blue"), "C013はイッカクモン ［2］")
    assert(getCard(GARUDA).name === "ガルダモン" && getCard(GARUDA).family.includes("完全体"), "GARUDAはガルダモン")
    assert(getCard(METALGREY3).deckName === "メタルグレイモン ［3］" && getCard(METALGREY3).family.includes("完全体"), "METALGREY3はメタルグレイモン ［3］")
    assert(getCard(WEREGARURU3).deckName === "ワーガルルモン ［3］" && getCard(WEREGARURU3).family.includes("完全体"), "WEREGARURU3はワーガルルモン ［3］")
    assert(getCard(LILYMON).name === "リリモン" && getCard(LILYMON).family.includes("完全体"), "LILYMONはリリモン")
    assert(getCard(ZUDOMON).name === "ズドモン" && getCard(ZUDOMON).family.includes("完全体"), "ZUDOMONはズドモン")
    assert(getCard(ARMOR_PURPLE).effects.some((e) => e.kind === "keyword" && e.keyword === "armor"), "ARMOR_PURPLEは装甲持ち")
    assert(getCard(ON_BLOCK_SPIRIT).effects.some((e) => e.kind === "triggered" && e.trigger === "onBlock"), "ON_BLOCK_SPIRITはブロック時効果持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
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

function mustAct(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}: 操作が成立すること（err=${String(err)}）`)
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && !s.pendingChoice) {
        mustAct(s, s.priorityPlayer, { type: "pass" }, "フラッシュパス")
    }
}

function tryOppDestroy(s: GameState, targetId: string): void {
    const oppSrc = s.players.p2.field.spirits[0] ?? null
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, targetId, ["red"], "spirit")
}

console.log("=== 0. 共通: 手札に召喚できるカードが無いときは【超進化】を選べない ===")
{
    const s = game("common-no-cand", true)
    const me = put(s, "p1", C002, 2)
    s.players.p1.hand = [VANILLA] // 完全体なし
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "対象なしアタック")
    assert(s.pendingChoice === null, "手札に召喚できるカードが無いときは【超進化】の確認が出ない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "CB11-002は場に残ったまま")
}

console.log("=== 1. CB11-002 バードラモン ［2］（ガルダモンへ耐性付与・自分アタックステップ限定・煌臨で解除） ===")
{
    // 1a. 動く: Lv2でガルダモン提示→自分アタックステップ中は相手効果でもBP比べでも破壊されない
    const s = game("002-work")
    const me = put(s, "p1", C002, 2) // Lv2
    const oppBig = put(s, "p2", WARGREY, 4) // BP16000（ガルダモンLv1のBP5000より高い）
    s.players.p1.hand = [GARUDA]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "002 Lv2アタック")
    assert(s.players.p1.hand.includes(C002), "002: バードラモンが手札に戻った")
    const garuda = s.players.p1.field.spirits.find((sp) => sp.cardId === GARUDA)
    assert(garuda !== undefined, "002: ガルダモンが召喚された")

    // 相手効果で破壊を試みる→破壊されない
    tryOppDestroy(s, garuda!.instanceId)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === garuda!.instanceId), "002: 自分アタックステップ中は相手効果で破壊されない")

    // BP比べで破壊されない（ガルダモンでアタック→高BPのoppBigがブロック）
    closeFlash(s)
    if (s.battle) mustAct(s, "p2", { type: "takeLife" }, "最初のバトル終了")
    garuda!.isRested = false
    mustAct(s, "p1", { type: "attack", instanceId: garuda!.instanceId }, "ガルダモンアタック")
    closeFlash(s)
    mustAct(s, "p2", { type: "block", instanceId: oppBig.instanceId }, "高BPでブロック")
    closeFlash(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === garuda!.instanceId), "002: 自分アタックステップ中はBP比べでも破壊されない")

    // 1b. 動かない（相手ターン）: ターン終了して相手ターンになると破壊される
    endTurn(s)
    assert(s.turnPlayer === "p2", "相手ターンに移った")
    tryOppDestroy(s, garuda!.instanceId)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === garuda!.instanceId), "002: 相手ターンでは破壊される")
}
{
    // 1c. 動かない（Q13972 endsOnCardSwap）: 同じ自分アタックステップ中に別のカードが《煌臨》した後は破壊される
    const s = game("002-kourin-clear", true)
    const me = put(s, "p1", C002, 2) // Lv2
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [GARUDA, WARGREY]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "002 対話アタック")
    assert(s.pendingChoice !== null, "002: 【超進化】発動確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", option: "発動する" }, "002 【超進化】承諾")
    // 置くコアの確認が出たら1個で答える
    if (s.pendingChoice?.kind === "option") {
        mustAct(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "002 置くコア選択")
    }
    const garuda = s.players.p1.field.spirits.find((sp) => sp.cardId === GARUDA)
    assert(garuda !== undefined, "002-kourin: ガルダモン召喚完了")
    // フラッシュで《煌臨》（p2パス→p1がWARGREYをガルダモンに煌臨）
    assert(s.isFlashTiming === true, "フラッシュタイミング中")
    if (s.priorityPlayer === "p2") mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    const warIdx = s.players.p1.hand.indexOf(WARGREY)
    assert(warIdx >= 0, "手札にウォーグレイモンがある")
    mustAct(s, "p1", { type: "kourin", handIndex: warIdx, targetInstanceId: garuda!.instanceId }, "ガルダモンへ《煌臨》")
    // 煌臨時効果の確認/対象選択が出たらスキップまたは自動消化
    if (s.pendingChoice?.kind === "option") {
        mustAct(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "煌臨時確認")
    }
    if (s.pendingChoice?.kind === "target") {
        mustAct(s, "p1", { type: "resolveChoice" }, "煌臨時対象スキップ")
    }
    assert(garuda!.cardId === WARGREY, "煌臨でcardIdがウォーグレイモンに差し替わった")
    s.interactiveTargets = false
    tryOppDestroy(s, garuda!.instanceId)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === garuda!.instanceId), "002(Q13972): 別のカードが《煌臨》した後は破壊される")
}
{
    // 1d. 動かない（Lv1 / 別名提示）: Lv1でガルダモン提示・Lv2で別名提示は耐性なし
    const s1 = game("002-lv1")
    const me1 = put(s1, "p1", C002, 1) // Lv1
    put(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [GARUDA]
    mustAct(s1, "p1", { type: "attack", instanceId: me1.instanceId }, "002 Lv1アタック")
    const g1 = s1.players.p1.field.spirits.find((sp) => sp.cardId === GARUDA)
    assert(g1 !== undefined, "002-lv1: 召喚はされる")
    tryOppDestroy(s1, g1!.instanceId)
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === g1!.instanceId), "002-lv1: Lv1では耐性が付かず破壊される")

    const s2 = game("002-wrong-name")
    const me2 = put(s2, "p1", C002, 2) // Lv2
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [OTHER_RED_PERF]
    mustAct(s2, "p1", { type: "attack", instanceId: me2.instanceId }, "002 別名アタック")
    const o2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === OTHER_RED_PERF)
    assert(o2 !== undefined, "002-wrong-name: 召喚はされる")
    tryOppDestroy(s2, o2!.instanceId)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === o2!.instanceId), "002-wrong-name: 別名では耐性が付かず破壊される")
}

console.log("=== 2. CB11-003 グレイモン ［3］（赤/紫の成長期/究極体を3枚まで回収・0枚可・提示カードのみ召喚） ===")
{
    // 2a. 動く（対話で提示選択→トラッシュ回収選択→戻したカードがあっても提示カードが召喚される）
    const s = game("003-work-interactive", true)
    const me = put(s, "p1", C003, 3) // Lv2
    s.players.p1.hand = [METALGREY3, OTHER_RED_PERF] // 2候補あるので提示選択が出る
    // トラッシュ: 対象3枚（赤成長期・紫成長期・赤究極体）＋ 対象外2枚（青成長期・赤成熟期）
    s.players.p1.trashCards = [AGUMON, GABUMON, WARGREY, GOMAMON, BIRDRA_OLD]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "003 対話アタック")
    mustAct(s, "p1", { type: "resolveChoice", option: "発動する" }, "003 【超進化】承諾")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "hand", "003: 手札から提示するカードの選択が出る")
    const mgIdx = s.players.p1.hand.indexOf(METALGREY3)
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: mgIdx }, "003 メタルグレイモン ［3］を提示")

    // トラッシュ回収の選択（対象外 GOMAMON・BIRDRA_OLD は候補に含まれない）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "trash", "003: トラッシュ回収の選択が出る")
    const candIds = (s.pendingChoice!.cardIndices ?? []).map((idx) => s.players.p1.trashCards[idx])
    assert(candIds.includes(AGUMON) && candIds.includes(GABUMON) && candIds.includes(WARGREY), "003: 赤/紫の成長期・究極体3枚が候補")
    assert(!candIds.includes(GOMAMON) && !candIds.includes(BIRDRA_OLD), "003: 色違い・系統違いは候補外")
    // 2枚だけ回収して3枚目をスキップ（3枚まで任意）
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.trashCards.indexOf(AGUMON) }, "003 1枚目回収")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.trashCards.indexOf(GABUMON) }, "003 2枚目回収")
    mustAct(s, "p1", { type: "resolveChoice" }, "003 3枚目スキップ")

    // 置くコアの確認が出たら1個で答える（手札のカードを選び直さないことも確認）
    assert(!(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "hand"), "003: 召喚するカードを選び直さない")
    if (s.pendingChoice?.kind === "option") {
        mustAct(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "003 置くコア選択")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === METALGREY3), "003: 提示したメタルグレイモン ［3］が召喚された")
    assert(s.players.p1.hand.includes(C003), "003: グレイモン ［3］が手札に戻った")
    assert(s.players.p1.hand.includes(AGUMON) && s.players.p1.hand.includes(GABUMON), "003: 選んだ2枚が手札に戻った")
    assert(s.players.p1.hand.includes(OTHER_RED_PERF), "003: 提示していない別カードは手札に残る")
}
{
    // 2b. 動く（0枚でもよい）: トラッシュに該当なしでも召喚まで成立
    const s = game("003-zero")
    const me = put(s, "p1", C003, 3)
    s.players.p1.hand = [METALGREY3]
    s.players.p1.trashCards = [GOMAMON, BIRDRA_OLD] // 対象外のみ
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "003 トラッシュ対象外のみアタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === METALGREY3), "003-zero: 0枚回収でも召喚成立")
    assert(s.players.p1.trashCards.length === 2, "003-zero: 対象外2枚はトラッシュに残る")
}
{
    // 2c. 動かない（Lv1 / 別名提示）: 回収せず召喚だけ
    const s1 = game("003-lv1")
    const me1 = put(s1, "p1", C003, 1) // Lv1
    s1.players.p1.hand = [METALGREY3]
    s1.players.p1.trashCards = [AGUMON, GABUMON]
    mustAct(s1, "p1", { type: "attack", instanceId: me1.instanceId }, "003 Lv1アタック")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === METALGREY3), "003-lv1: 召喚はされる")
    assert(s1.players.p1.trashCards.length === 2, "003-lv1: Lv1では回収しない")

    const s2 = game("003-wrong-name")
    const me2 = put(s2, "p1", C003, 3) // Lv2
    s2.players.p1.hand = [OTHER_RED_PERF]
    s2.players.p1.trashCards = [AGUMON, GABUMON]
    mustAct(s2, "p1", { type: "attack", instanceId: me2.instanceId }, "003 別名アタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === OTHER_RED_PERF), "003-wrong-name: 召喚はされる")
    assert(s2.players.p1.trashCards.length === 2, "003-wrong-name: 別名では回収しない")
}

console.log("=== 3. CB11-006 ガルルモン ［3］（無色扱いで【装甲：紫】貫通・3個を別々のスピリットに振り分け可） ===")
{
    // 3a. 動く: 無色扱いで【装甲：紫】持ちからも取り除け、2体に振り分けられる
    const s = game("006-work", true)
    const me = put(s, "p1", C006, 3) // Lv2
    const oppArmor = put(s, "p2", ARMOR_PURPLE, 2) // Lv1【装甲：紫】コア2
    const oppOther = put(s, "p2", VANILLA, 2) // コア2
    const reserveBefore = s.players.p2.reserve
    s.players.p1.hand = [WEREGARURU3]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "006 対話アタック")
    mustAct(s, "p1", { type: "resolveChoice", option: "発動する" }, "006 【超進化】承諾")
    // 候補1枚なので自動でワーガルルモン［3］提示 → 無色化 → コア3個除去（1個ずつ2体へ振り分ける）
    assert(s.pendingChoice?.kind === "target", "006: コア除去1個目の対象選択が出る")
    assert(s.pendingChoice!.candidates.includes(oppArmor.instanceId), "006: 無色扱いなので【装甲：紫】持ちが候補に含まれる")
    mustAct(s, "p1", { type: "resolveChoice", instanceId: oppArmor.instanceId }, "006 1個目を装甲持ちから")
    mustAct(s, "p1", { type: "resolveChoice", instanceId: oppOther.instanceId }, "006 2個目を別スピリットから")
    mustAct(s, "p1", { type: "resolveChoice", instanceId: oppArmor.instanceId }, "006 3個目を装甲持ちから")
    assert(oppArmor.cores === 0 && !s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "006: 【装甲：紫】持ちから2個取り除かれて消滅した")
    assert(oppOther.cores === 1, `006: 別スピリットから1個取り除かれた（残り${oppOther.cores}）`)
    assert(s.players.p2.reserve === reserveBefore + 3, `006: 合計3個が相手リザーブへ（+${s.players.p2.reserve - reserveBefore}）`)
    if (s.pendingChoice?.kind === "option") {
        mustAct(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "006 置くコア選択")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WEREGARURU3), "006: ワーガルルモン ［3］が召喚された")
}
{
    // 3b. 動かない（Lv1 / 別名提示）: コア除去なし（【装甲：紫】持ちに対してCB11-007の紫の召喚時効果は通らないが、CB11-006の無色なら通る）
    const s1 = game("006-lv1")
    const me1 = put(s1, "p1", C006, 1) // Lv1
    const opp1 = put(s1, "p2", ARMOR_PURPLE, 3)
    s1.players.p1.hand = [WEREGARURU3]
    mustAct(s1, "p1", { type: "attack", instanceId: me1.instanceId }, "006 Lv1アタック")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === WEREGARURU3), "006-lv1: 召喚はされる")
    assert(opp1.cores === 3, "006-lv1: Lv1では無色コア除去しない")

    const s2 = game("006-wrong-name")
    const me2 = put(s2, "p1", C006, 3) // Lv2
    const opp2 = put(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [OTHER_PUR_PERF]
    mustAct(s2, "p1", { type: "attack", instanceId: me2.instanceId }, "006 別名アタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === OTHER_PUR_PERF), "006-wrong-name: 召喚はされる")
    assert(opp2.cores === 3, "006-wrong-name: 別名ではコア除去しない")
}

console.log("=== 4. CB11-010 トゲモン ［2］（疲労状態の相手スピリット効果無効・ブロック時不発 Q13991） ===")
{
    // 4a. 動く: ブロック時点で回復状態だったスピリットもブロックで疲労するため『ブロック時』が出ない
    const s = game("010-work")
    const me = put(s, "p1", C010, 3) // Lv2
    const oppBlocker = put(s, "p2", ON_BLOCK_SPIRIT, 3) // Lv2・回復状態
    s.players.p1.hand = [LILYMON]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "010 Lv2アタック")
    const lily = s.players.p1.field.spirits.find((sp) => sp.cardId === LILYMON)
    assert(lily !== undefined, "010: リリモンが召喚された")
    closeFlash(s)
    if (s.battle) mustAct(s, "p2", { type: "takeLife" }, "最初のバトル終了")
    const atk = put(s, "p1", VANILLA, 1)
    oppBlocker.isRested = false
    mustAct(s, "p1", { type: "attack", instanceId: atk.instanceId }, "バニラアタック")
    closeFlash(s)
    mustAct(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }, "回復状態からブロック")
    const hasFlashLock = s.timedEffects.some((r) => r.content.some((c) => c.type === "battleLock" && c.lock === "allFlash"))
    assert(!hasFlashLock, "010(Q13991): ブロックで疲労したスピリットの『ブロック時』が発揮されない")
}
{
    // 4b. 動かない（Lv1 / 別名提示）: ブロックしたスピリットの『ブロック時』が発揮される
    const s = game("010-wrong-name")
    const me = put(s, "p1", C010, 3) // Lv2
    const oppBlocker = put(s, "p2", ON_BLOCK_SPIRIT, 3) // Lv2
    s.players.p1.hand = [OTHER_GRN_PERF]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "010 別名アタック")
    const other = s.players.p1.field.spirits.find((sp) => sp.cardId === OTHER_GRN_PERF)
    assert(other !== undefined, "010-wrong-name: 召喚はされる")
    closeFlash(s)
    if (s.battle) mustAct(s, "p2", { type: "takeLife" }, "最初のバトル終了")
    const atk = put(s, "p1", VANILLA, 1)
    oppBlocker.isRested = false
    mustAct(s, "p1", { type: "attack", instanceId: atk.instanceId }, "バニラアタック")
    closeFlash(s)
    mustAct(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }, "ブロック")
    const hasFlashLock = s.timedEffects.some((r) => r.content.some((c) => c.type === "battleLock" && c.lock === "allFlash"))
    assert(hasFlashLock, "010-wrong-name: 別名提示では効果無効が付かず『ブロック時』が発揮される")
}

console.log("=== 5. CB11-013 イッカクモン ［2］（青の完全体/究極体を最高Lv扱い・後から出た個体にも効く） ===")
{
    // 5a. 動く: 召喚されたズドモン・後から出た青完全体にも効き、青でない・系統違いには効かない
    const s = game("013-work")
    const me = put(s, "p1", C013, 3) // Lv2
    const redPerf = put(s, "p1", GARUDA, 1) // 赤・完全体（色違い）
    const blueRookie = put(s, "p1", GOMAMON, 1) // 青・成長期（系統違い）
    s.players.p1.hand = [ZUDOMON]
    mustAct(s, "p1", { type: "attack", instanceId: me.instanceId }, "013 Lv2アタック")
    const zudo = s.players.p1.field.spirits.find((sp) => sp.cardId === ZUDOMON)
    assert(zudo !== undefined, "013: ズドモンが召喚された")
    const zudoMaxLv = Math.max(...getCard(ZUDOMON).levels.map((l) => l.level))
    assert(currentLevel(zudo!).level === zudoMaxLv, `013: ズドモンが最高Lv${zudoMaxLv}扱い（実測Lv${currentLevel(zudo!).level}）`)

    // 後から出た青の完全体にも効く
    const lateBluePerf = put(s, "p1", OTHER_BLU_PERF, 1)
    const lateMaxLv = Math.max(...getCard(OTHER_BLU_PERF).levels.map((l) => l.level))
    assert(currentLevel(lateBluePerf).level === lateMaxLv, `013: 後から出た青完全体も最高Lv${lateMaxLv}扱い（実測Lv${currentLevel(lateBluePerf).level}）`)

    // 青でない・系統違いには効かない
    assert(currentLevel(redPerf).level === 1, `013: 赤の完全体には効かない（実測Lv${currentLevel(redPerf).level}）`)
    assert(currentLevel(blueRookie).level === 1, `013: 青の成長期には効かない（実測Lv${currentLevel(blueRookie).level}）`)
}
{
    // 5b. 動かない（Lv1 / 別名提示）: 最高Lvにならない
    const s1 = game("013-lv1")
    const me1 = put(s1, "p1", C013, 1) // Lv1
    s1.players.p1.hand = [ZUDOMON]
    mustAct(s1, "p1", { type: "attack", instanceId: me1.instanceId }, "013 Lv1アタック")
    const z1 = s1.players.p1.field.spirits.find((sp) => sp.cardId === ZUDOMON)
    assert(z1 !== undefined && currentLevel(z1).level === 1, "013-lv1: Lv1では最高Lv扱いにならない")

    const s2 = game("013-wrong-name")
    const me2 = put(s2, "p1", C013, 3) // Lv2
    s2.players.p1.hand = [OTHER_BLU_PERF]
    mustAct(s2, "p1", { type: "attack", instanceId: me2.instanceId }, "013 別名アタック")
    const o2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === OTHER_BLU_PERF)
    assert(o2 !== undefined && currentLevel(o2).level === 1, "013-wrong-name: 別名提示では最高Lv扱いにならない")
}

console.log("すべてのチェックに合格しました 🎉（part2252）")
