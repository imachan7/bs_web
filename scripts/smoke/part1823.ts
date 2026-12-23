// smoke パート1823（BSC25 u04：F6 CardPick.maxCostCounter／F7 freeSummonFromHandOnOwnSummoned zones・spiritSummoned／F8 IfCond.lastTargetsShareBrave・u04 全8枚発火確認）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const SEIMASHIN = "BSC25-036" // 聖魔神（紫・ブレイヴ・コスト5・異魔神）
const GALDEA = "BSC25-X02" // 魔神竜騎ガルデア（紫・スピリット・コスト9）
const KURUMA = "BSC25-022" // クルマホッパー（緑・スピリット・コスト3）
const ALBA = "BSC25-023" // 辛騎士アルバ・ゼピュロス（緑・スピリット・コスト4）
const BLAST = "BSC25-024" // 辛騎士ブラスト・コンドル（緑・スピリット・コスト5）
const GORDO = "BSC25-025" // 空の騎士ゴルド・フェザント（緑・スピリット・コスト5）
const SILVA = "BSC25-026" // 空の騎士シルバ・クレイン（緑・スピリット・コスト5）
const MAINECOO = "BSC25-028" // 疾走猫メインクー（緑・スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・通常ブレイヴ・コスト3）
const SOMALILY_TEST = "ZTEST1823-SOMALILY" // 疾走猫ソマリリィ（未実装のためテスト内一時登録）

CARD_DB.set(SOMALILY_TEST, {
    cardId: SOMALILY_TEST,
    name: "疾走猫ソマリリィ",
    type: "spirit",
    colors: ["green"],
    cost: 3,
    reduction: ["green"],
    family: ["剣獣"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as CardData)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SEIMASHIN).name === "聖魔神" && getCard(SEIMASHIN).type === "brave" && getCard(SEIMASHIN).braveSlots !== undefined, "SEIMASHINは聖魔神（異魔神ブレイヴ）")
    assert(getCard(GALDEA).name === "魔神竜騎ガルデア" && getCard(GALDEA).type === "spirit", "GALDEAは魔神竜騎ガルデア")
    assert(getCard(KURUMA).name === "クルマホッパー" && getCard(KURUMA).cost === 3, "KURUMAはコスト3のクルマホッパー")
    assert(getCard(ALBA).name === "辛騎士アルバ・ゼピュロス" && getCard(ALBA).cost === 4, "ALBAはコスト4の辛騎士アルバ・ゼピュロス")
    assert(getCard(BLAST).name === "辛騎士ブラスト・コンドル", "BLASTは辛騎士ブラスト・コンドル")
    assert(getCard(GORDO).name === "空の騎士ゴルド・フェザント", "GORDOは空の騎士ゴルド・フェザント")
    assert(getCard(SILVA).name === "空の騎士シルバ・クレイン", "SILVAは空の騎士シルバ・クレイン")
    assert(getCard(MAINECOO).name === "疾走猫メインクー", "MAINECOOは疾走猫メインクー")
    assert(getCard(NORMAL_BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(NORMAL_BRAVE).braveSlots === undefined, "NORMAL_BRAVEは通常ブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function attachImajin(
    s: GameState,
    pid: PlayerId,
    braveCardId: string,
    slots: { left?: ReturnType<typeof createInstance>; right?: ReturnType<typeof createInstance> },
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    if (slots.left) {
        slots.left.braveRefs = [...(slots.left.braveRefs ?? []), { instanceId: brave.instanceId, slot: "left" }]
    }
    if (slots.right) {
        slots.right.braveRefs = [...(slots.right.braveRefs ?? []), { instanceId: brave.instanceId, slot: "right" }]
    }
    refreshLevelAsOverrides(s)
    return brave
}

function attachNormalBrave(
    s: GameState,
    pid: PlayerId,
    braveCardId: string,
    host: ReturnType<typeof createInstance>,
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

// 対話モードで無償召喚の「召喚する」承諾後に立つ「置くコア数」選択を最小コアで答える
function answerSummonCoresIfAsked(s: GameState, pid: PlayerId): void {
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0 && !s.pendingChoice.handFreeSummon) {
        handleAction(s, pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
}

console.log("=== 1. F6 BSC25-036 聖魔神：右合体時（ライフ以下のコストのスピリットをトラッシュから無償召喚） ===")
{
    // 1a. 動く：ライフ3のときコスト3のスピリットを召喚できる
    const s = game("f6-ok")
    s.players.p1.life = 3
    const host = put(s, "p1", MAINECOO, 2)
    attachImajin(s, "p1", SEIMASHIN, { right: host })
    s.players.p1.trashCards = [KURUMA] // コスト3
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KURUMA), "F6動く：ライフ3でコスト3のスピリットがトラッシュから無償召喚される")
    assert(s.players.p1.trashCards.length === 0, "F6動く：トラッシュからカードが減っている")

    // 1b. 動かない：ライフ3のときコスト4のスピリットは候補にならない
    const s2 = game("f6-ng")
    s2.players.p1.life = 3
    const host2 = put(s2, "p1", MAINECOO, 2)
    attachImajin(s2, "p1", SEIMASHIN, { right: host2 })
    s2.players.p1.trashCards = [ALBA] // コスト4
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === ALBA), "F6動かない：ライフ3ではコスト4のスピリットは召喚されない")
    assert(s2.players.p1.trashCards.includes(ALBA), "F6動かない：トラッシュに残ったまま")
}

console.log("=== 2. BSC25-036 聖魔神：左合体時（ライフ5以下でコア1個をライフへ・ソウルコア不可） ===")
{
    // 2a. ライフ5で通常コア2個 → ライフ+1
    const s = game("036-left-ok")
    s.players.p1.life = 5
    const host = put(s, "p1", MAINECOO, 2)
    attachImajin(s, "p1", SEIMASHIN, { left: host })
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.life === 6 && host.cores === 1, "聖魔神左合体時：ライフ5以下で自分のコア1個がライフへ移る")

    // 2b. Q20946：ソウルコアのみ → ライフへ置けない
    const s2 = game("036-left-soul")
    s2.players.p1.life = 4
    const host2 = put(s2, "p1", MAINECOO, 1)
    host2.soulCoreOn = true
    s2.players.p1.soulCore = { zone: "instance", instanceId: host2.instanceId }
    attachImajin(s2, "p1", SEIMASHIN, { left: host2 })
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.players.p1.life === 4 && host2.cores === 1, "聖魔神左合体時（Q20946）：ソウルコアはライフに置けない")

    // 2c. ライフ6 → 増えない
    const s3 = game("036-left-ng")
    s3.players.p1.life = 6
    const host3 = put(s3, "p1", MAINECOO, 2)
    attachImajin(s3, "p1", SEIMASHIN, { left: host3 })
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId })
    assert(s3.players.p1.life === 6 && host3.cores === 2, "聖魔神左合体時：ライフ6では動かない")
}

console.log("=== 3. F7 BSC25-X02 魔神竜騎ガルデア（トラッシュ誘発・複数枚・手札と取り違えない・対話） ===")
{
    // 3a. 動く（対話）：トラッシュ2枚＋手札1枚の状態で異魔神ブレイヴを召喚 → トラッシュの2枚だけ1枚ずつ召喚され手札は残る
    const s = game("f7-x02-ok", true)
    s.players.p1.hand = [SEIMASHIN, GALDEA]
    s.players.p1.trashCards = [GALDEA, GALDEA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "異魔神ブレイヴ召喚が通る")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("トラッシュ"), "1枚目：トラッシュからの無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "1枚目を承諾")
    answerSummonCoresIfAsked(s, "p1")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("トラッシュ"), "2枚目：トラッシュからの無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "2枚目を承諾")
    answerSummonCoresIfAsked(s, "p1")
    assert(s.pendingChoice === null, "確認待ちがすべて解消される")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === GALDEA).length === 2, "F7動く：トラッシュのガルデア2枚が召喚される")
    assert(s.players.p1.trashCards.length === 0, "F7動く：トラッシュから2枚減っている")
    assert(s.players.p1.hand.filter((id) => id === GALDEA).length === 1, "F7動く：手札のガルデアは取り違えず1枚残っている")

    // 3b. 動かない：通常のブレイヴ召喚時・手札のみにあるとき
    const s2 = game("f7-x02-ng")
    s2.players.p1.hand = [NORMAL_BRAVE]
    s2.players.p1.trashCards = [GALDEA]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === GALDEA), "F7動かない：通常ブレイヴ召喚時は誘発しない")

    const s3 = game("f7-x02-hand-only")
    s3.players.p1.hand = [SEIMASHIN, GALDEA]
    s3.players.p1.trashCards = []
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === GALDEA), "F7動かない：手札にあるガルデアは誘発しない")

    // 3c. X02-e2：異魔神ブレイヴ合体中 Lv3 アタック時（コア3個以上の相手スピリット1体破壊）
    const s4 = game("x02-e2")
    const galdea = put(s4, "p1", GALDEA, 4) // Lv3
    attachImajin(s4, "p1", SEIMASHIN, { left: galdea })
    const opp3 = put(s4, "p2", VANILLA, 3)
    const opp2 = put(s4, "p2", VANILLA, 2)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: galdea.instanceId })
    assert(!s4.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "X02-e2：コア3個の相手スピリットが破壊される")
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "X02-e2：コア2個の相手スピリットは破壊されない")
}

console.log("=== 4. F7 BSC25-028 疾走猫メインクー（特定カード名スピリット召喚時・手札2枚・トラッシュと取り違えない・対話） ===")
{
    // 4a. 動く（対話）：手札2枚＋トラッシュ1枚の状態で[疾走猫ソマリリィ]召喚 → 手札2枚だけ1枚ずつ召喚され召喚時+2コアも発火
    const s = game("f7-028-ok", true)
    s.players.p1.hand = [SOMALILY_TEST, MAINECOO, MAINECOO]
    s.players.p1.trashCards = [MAINECOO]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "疾走猫ソマリリィ召喚が通る")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("手札"), "1枚目：手札からの無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "1枚目を承諾")
    answerSummonCoresIfAsked(s, "p1")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("手札"), "2枚目：手札からの無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "2枚目を承諾")
    answerSummonCoresIfAsked(s, "p1")
    assert(s.pendingChoice === null, "確認待ちがすべて解消される")
    const summoned = s.players.p1.field.spirits.filter((sp) => sp.cardId === MAINECOO)
    assert(summoned.length === 2, "F7動く：手札のメインクー2枚が召喚される")
    assert(summoned.every((sp) => sp.cores === 3), "028-e2：召喚時効果でボイドからコア2個ずつ置かれている（維持1+2=3）")
    assert(s.players.p1.hand.length === 0, "F7動く：手札から2枚減っている")
    assert(s.players.p1.trashCards.filter((id) => id === MAINECOO).length === 1, "F7動く：トラッシュのメインクーは取り違えず残っている")

    // 4b. 動かない：別名スピリット召喚時
    const s2 = game("f7-028-ng-name")
    s2.players.p1.hand = [VANILLA, MAINECOO]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MAINECOO), "F7動かない：別名スピリット召喚時は誘発しない")

    // 4c. 動かない：相手が[疾走猫ソマリリィ]を召喚したとき
    const s3 = game("f7-028-ng-opp")
    s3.turnPlayer = "p2"
    s3.players.p1.hand = [MAINECOO]
    s3.players.p2.hand = [SOMALILY_TEST]
    handleAction(s3, "p2", { type: "summon", handIndex: 0 })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === MAINECOO), "F7動かない：相手の召喚では誘発しない")
}

console.log("=== 5. F8 BSC25-022 クルマホッパー（lastTargetsShareBrave：同一ブレイヴ合体2体判定・対話含む） ===")
{
    // 5a. 動く：同じ異魔神ブレイヴの左右に合体した2体にコアを置く → 追加でリザーブ+1
    // （緑シンボル2つでコスト3→軽減1→2＋維持1＝計3消費、追加リザーブ+1 → 差し引き -2）
    const s = game("f8-ok")
    const leftHost = put(s, "p1", GORDO, 1)
    const rightHost = put(s, "p1", SILVA, 1)
    attachImajin(s, "p1", SEIMASHIN, { left: leftHost, right: rightHost })
    s.players.p1.hand = [KURUMA]
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(leftHost.cores === 2 && rightHost.cores === 2, "F8動く：合体スピリット2体にボイドからコア1個ずつ置かれる")
    assert(s.players.p1.reserve === reserveBefore - 3 + 1, "F8動く：同じブレイヴ合体の2体なのでリザーブにコア+1される")

    // 5b. 動く（対話）：合体スピリット3体（うち2体が同一ブレイヴ）から同一ブレイヴの2体を選ぶ → リザーブ+1
    const sInt = game("f8-ok-interactive", true)
    const h1 = put(sInt, "p1", GORDO, 1)
    const h2 = put(sInt, "p1", SILVA, 1)
    const h3 = put(sInt, "p1", VANILLA, 1)
    attachImajin(sInt, "p1", SEIMASHIN, { left: h1, right: h2 })
    attachNormalBrave(sInt, "p1", NORMAL_BRAVE, h3)
    sInt.players.p1.hand = [KURUMA]
    const resIntBefore = sInt.players.p1.reserve
    assert(handleAction(sInt, "p1", { type: "summon", handIndex: 0 }) === null, "対話召喚が通る")
    assert(sInt.pendingChoice?.kind === "target", "1体目の対象選択待ちが立つ")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", instanceId: h1.instanceId }) === null, "1体目を選択")
    assert(sInt.pendingChoice?.kind === "target", "2体目の対象選択待ちが立つ")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", instanceId: h2.instanceId }) === null, "2体目を選択")
    assert(sInt.pendingChoice === null, "対話がすべて完了")
    assert(h1.cores === 2 && h2.cores === 2 && h3.cores === 1, "F8対話：選んだ2体にだけコアが置かれる")
    assert(sInt.players.p1.reserve === resIntBefore - 3 + 1, "F8対話：同一ブレイヴの2体を選んだのでリザーブ+1される")

    // 5c. 動かない：別々のブレイヴと合体している2体 → リザーブ+1されない
    const s2 = game("f8-ng-diff")
    const a1 = put(s2, "p1", GORDO, 1)
    const a2 = put(s2, "p1", VANILLA, 1)
    attachImajin(s2, "p1", SEIMASHIN, { left: a1 })
    attachNormalBrave(s2, "p1", NORMAL_BRAVE, a2)
    s2.players.p1.hand = [KURUMA]
    const res2Before = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(a1.cores === 2 && a2.cores === 2, "F8別ブレイヴ：2体それぞれにコア1個ずつ置かれる")
    assert(s2.players.p1.reserve === res2Before - 3, "F8動かない：別々のブレイヴなので追加リザーブなし")

    // 5d. 動かない：合体スピリットが1体しかいない → リザーブ+1されない
    const s3 = game("f8-ng-one")
    const only = put(s3, "p1", GORDO, 1)
    attachImajin(s3, "p1", SEIMASHIN, { left: only })
    s3.players.p1.hand = [KURUMA]
    const res3Before = s3.players.p1.reserve
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(only.cores === 2, "F8 1体のみ：1体にコア1個置かれる")
    assert(s3.players.p1.reserve === res3Before - 3, "F8動かない：1体しか置けなかったので追加リザーブなし")
}

console.log("=== 6. BSC25-023・024・025・026 の発火・連携確認 ===")
{
    // 6a. 023-e1（オープン2→「騎士」召喚 summonedBy:"BSC25-023"→残り破棄）＋024-e1（023効果で召喚→疲労2＋爪鳥全回復）
    const s = game("023-024-chain")
    const alba = put(s, "p1", ALBA, 1) // Lv1（023-e2 は Lv2 のため 024-e1 の疲労2体だけを分離して確かめる）
    const allyBird = put(s, "p1", GORDO, 1)
    allyBird.isRested = true
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    // デッキの上2枚を BLAST（騎士）と VANILLA に固定（先頭がデッキトップ）
    s.players.p1.deck.unshift(BLAST, VANILLA)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: alba.instanceId })
    const blastInst = s.players.p1.field.spirits.find((sp) => sp.cardId === BLAST)
    assert(blastInst !== undefined, "023-e1：デッキから辛騎士ブラスト・コンドルが無償召喚される")
    assert(blastInst?.summonedBy === ALBA, "023-e1：summonedBy に BSC25-023 が記録されている")
    assert(s.players.p1.trashCards.includes(VANILLA), "023-e1：残ったカードは破棄される")
    assert(opp1.isRested && opp2.isRested, "024-e1：相手スピリット2体が疲労する")
    assert(!allyBird.isRested, "024-e1：辛騎士アルバ・ゼピュロスの効果で召喚されたので爪鳥スピリットが回復する")

    // 6a2. 023-e2（【合体時】Lv2 爪鳥アタックで相手のスピリット1体を疲労させる）
    const s023e2 = game("023-e2")
    const albaLv2 = put(s023e2, "p1", ALBA, 3) // Lv2
    attachImajin(s023e2, "p1", SEIMASHIN, { left: albaLv2 })
    const attackerBird = put(s023e2, "p1", GORDO, 1)
    const oppTarget = put(s023e2, "p2", VANILLA, 1)
    handleAction(s023e2, "p1", { type: "nextPhase" })
    handleAction(s023e2, "p1", { type: "attack", instanceId: attackerBird.instanceId })
    assert(oppTarget.isRested, "023-e2：合体中Lv2アルバ・ゼピュロスがいる状態で爪鳥がアタックし相手スピリットが疲労する")

    // 6b. 024-e2（Lv2 自分の合体スピリットがアタックしたとき、疲労状態の相手スピリット1体を手札に戻す）
    const s2 = game("024-e2")
    put(s2, "p1", BLAST, 3) // Lv2
    const combinedAttacker = put(s2, "p1", GORDO, 1)
    attachImajin(s2, "p1", SEIMASHIN, { right: combinedAttacker })
    const oppRested = put(s2, "p2", VANILLA, 1)
    oppRested.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: combinedAttacker.instanceId })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "024-e2：疲労状態の相手スピリットが手札に戻る")
    assert(s2.players.p2.hand.includes(VANILLA), "024-e2：相手の手札に加わっている")

    // 6c. 025-e1（アタック時 爪鳥2体にコア+1）＆ 026-e1（アタック時 疲労1＋ゴルド・フェザントがいれば自身にコア+1）
    const s3 = game("025-026")
    const gordo = put(s3, "p1", GORDO, 1)
    const silva = put(s3, "p1", SILVA, 1)
    const opp = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: gordo.instanceId })
    assert(gordo.cores === 2 && silva.cores === 2, "025-e1：爪鳥2体にボイドからコア1個ずつ置かれる")
    takeLifeAndResolve(s3, "p2")
    handleAction(s3, "p1", { type: "attack", instanceId: silva.instanceId })
    assert(opp.isRested, "026-e1：相手のスピリット1体が疲労する")
    assert(silva.cores === 3, "026-e1：ゴルド・フェザントがいるので自身にコア+1される")
}

console.log("すべてのチェックに合格しました 🎉（part1823）")
