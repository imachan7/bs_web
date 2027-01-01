// smoke パート2136（S3 裏向きの手元エンジン・配信 + BS48-022・025・026・027）
// 設計: docs/design/CHOUKOURIN_SHARED_PARTS.md §4 / docs/design/BS48_PLAN_basic.md
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { countCards } from "./countCards"
import { applyDebugBoard } from "../../server/src/logic/debugBoard"
import { countEffectCounter } from "../../server/src/logic/effectCounters"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { instBaseCost, isBurstSetImmune } from "../../shared/rules/level"

const C022 = "BS48-022" // ナヴァラサドラゴン（紫・スピリット・コスト4・天渡/死竜）
const C025 = "BS48-025" // ムリダンガムドラゴン（紫・スピリット・コスト5・天渡/死竜）
const C026 = "BS48-026" // 韋駄天龍スカンダーグ（紫・スピリット・コスト6・天渡/死竜）
const C027 = "BS48-027" // 破壊魔龍マヘシュヴァラ（紫・スピリット・コスト6・天渡/死竜）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const MAGIC = "BS01-118" // コールオブロスト（赤・マジック・コスト4・フラッシュBP+2000）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const MAGIC_AS = "BS32-040" // スピリット（magicAs 持ち・黄・フラッシュ）
const ACCEL = "BS48-045" // 神槍の鋼鉄機士レオンティウス（白・スピリット・【アクセル】）
const ANY_ZONE_COST = "BSC17-X02" // 骸皇アルティメット・ギ・ガッシャ（紫・アルティメット・コスト8・anyZoneでコスト5）
const MUMA = "BS01-029" // リブ・リーパー（紫・スピリット・無魔）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C022).name === "ナヴァラサドラゴン" && getCard(C022).cost === 4 && getCard(C022).family.includes("死竜"), "BS48-022")
    assert(getCard(C025).name === "ムリダンガムドラゴン" && getCard(C025).cost === 5 && getCard(C025).family.includes("死竜"), "BS48-025")
    assert(getCard(C026).name === "韋駄天龍スカンダーグ" && getCard(C026).cost === 6 && getCard(C026).family.includes("死竜"), "BS48-026")
    assert(getCard(C027).name === "破壊魔龍マヘシュヴァラ" && getCard(C027).cost === 6 && getCard(C027).family.includes("死竜"), "BS48-027")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(MAGIC).name === "コールオブロスト" && getCard(MAGIC).type === "magic", "MAGIC")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATE")
    assert(getCard(MAGIC_AS).type === "spirit" && getCard(MAGIC_AS).effects.some((e) => e.kind === "magicAs"), "MAGIC_AS")
    assert(getCard(ACCEL).name === "神槍の鋼鉄機士レオンティウス" && getCard(ACCEL).effects.some((e) => e.kind === "handActivated"), "ACCEL")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function assertOpponentNoCardLeak(s: GameState, secretCardId: string, label: string): void {
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    const specView = viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] })
    const cardName = getCard(secretCardId).name
    const oppJson = JSON.stringify(oppView)
    const specJson = JSON.stringify(specView)
    assert(!oppJson.includes(secretCardId), `${label}: 相手GameViewにcardId(${secretCardId})が漏れない`)
    assert(!oppJson.includes(cardName), `${label}: 相手GameViewにカード名(${cardName})が漏れない`)
    assert(!specJson.includes(secretCardId), `${label}: 観戦者GameViewにcardId(${secretCardId})が漏れない`)
    assert(oppView.players.p1.tegamotoFaceDown === null, `${label}: 相手のviewでp1.tegamotoFaceDownはnull`)
    assert(oppView.players.p1.tegamotoFaceDownCount === s.players.p1.tegamotoFaceDown.length, `${label}: 枚数のみ配信`)
    assert(specView.players.p1.tegamotoFaceDown === null, `${label}: 観戦者のviewでもtegamotoFaceDownはnull`)
}

console.log("=== 1. 裏向きの手元：置く・配信・秘密漏洩検査・枚数保存 ===")
{
    const s = game("s3-place-leak", true)
    s.players.p1.hand = [C027, MAGIC]
    s.players.p1.deck = [C026, C025, VANILLA, VANILLA]
    const totalNow = countCards(s)

    // 手札から1枚裏向きで手元に置く（対話選択の途中でも相手に漏れない）
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "tegamotoFaceDown", count: 1 })
    assert(s.pendingChoice?.kind === "card", `対話モードで手札選択が立つ（実際:${s.pendingChoice?.kind}）`)
    assertOpponentNoCardLeak(s, C027, "手札選択中")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === C027, "C027が裏向き手元へ")
    assert(s.players.p1.tegamoto.length === 0, "表向き手元には入らない")
    assert(countCards(s) === totalNow, "手札→裏向き手元で総枚数が保存される")
    assertOpponentNoCardLeak(s, C027, "手札→裏向き手元後")
    const ownView = viewFor(s, { kind: "player", pid: "p1" })
    assert(ownView.players.p1.tegamotoFaceDown !== null && ownView.players.p1.tegamotoFaceDown[0] === C027, "持ち主は中身が見える")

    // デッキから2枚裏向きで手元に置く（ログにカード名が出ない）
    const logLenBefore = s.log.length
    resolveAction(s, "p1", null, { type: "moveCards", from: "deck", dest: "tegamotoFaceDown", count: 2 })
    assert(s.players.p1.tegamotoFaceDown.length === 3, "デッキ上から2枚追加されて計3枚")
    assert(s.players.p1.tegamotoFaceDown[1] === C026 && s.players.p1.tegamotoFaceDown[2] === C025, "デッキ上から順に積まれる")
    assert(countCards(s) === totalNow, "デッキ→裏向き手元で総枚数が保存される")
    const newLogs = s.log.slice(logLenBefore).join("\n")
    assert(!newLogs.includes(getCard(C026).name) && !newLogs.includes(getCard(C025).name), "ログに裏向きで置いたカード名が出ない")
    assertOpponentNoCardLeak(s, C026, "デッキ→裏向き手元後(C026)")
    assertOpponentNoCardLeak(s, C025, "デッキ→裏向き手元後(C025)")
}

console.log("=== 2. コストを支払う召喚・使用（Q649・Q653〜655・Q658・Q659） ===")
{
    const s = game("s3-summon-cast")
    s.players.p1.tegamotoFaceDown = [VANILLA, MAGIC, MAGIC_AS, ACCEL]
    const total = countCards(s)

    // 2a. 裏向きの手元からスピリットを通常召喚できる（Q649）
    const rSummon = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(rSummon === null, `裏向き手元から通常召喚できる: ${rSummon ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "VANILLAがフィールドに出た")
    assert(s.players.p1.tegamotoFaceDown.length === 3, "裏向き手元から1枚減った")
    assert(countCards(s) === total, "召喚後も枚数保存")

    // 2b. 表向き指定（fromTegamoto: true）では裏向き手元のカードは召喚できない
    const rWrongZone = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(rWrongZone !== null, "fromTegamoto:trueでは裏向き手元を召喚できない")

    // 2c. 裏向きの手元からマジックカードを通常使用できる（Q649）
    const rMagic = handleAction(s, "p1", { type: "castMagic", handIndex: 0, fromTegamotoFaceDown: true, timing: "flash" })
    assert(rMagic === null, `裏向き手元からマジック使用できる: ${rMagic ?? ""}`)
    assert(s.players.p1.trashCards.includes(MAGIC), "使用したマジックがトラッシュへ")
    assert(s.players.p1.tegamotoFaceDown.length === 2, "裏向き手元からさらに1枚減った")

    // 2d. Q655: magicAs を持つスピリットを裏向き手元からマジックとして使用できない
    const rMagicAs = handleAction(s, "p1", { type: "castMagic", handIndex: 0, fromTegamotoFaceDown: true, timing: "flash" })
    assert(rMagicAs !== null, "Q655: 裏向き手元のmagicAsスピリットはマジックとして使用できない")

    // 2e. 同じ magicAs スピリットでもスピリットとしての通常召喚なら可能（Q649）
    const rMagicAsSummon = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(rMagicAsSummon === null, `裏向き手元のmagicAsスピリットを通常召喚はできる: ${rMagicAsSummon ?? ""}`)

    // 2f. Q653/Q659: 裏向き手元の【アクセル】持ちカードはアクセル使用できない（handActivated は手札/表向き手元のみ）
    assert(s.players.p1.tegamotoFaceDown[0] === ACCEL, "残りはACCEL")
    const rAccel = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS48-045-e1", fromTegamoto: true })
    assert(rAccel !== null, "Q653: 裏向き手元のアクセルは使用できない")

    // 2g. コア不足なら裏向き手元からの召喚は拒否される
    s.players.p1.reserve = 0
    s.players.p1.field.spirits = []
    const rNoCore = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(rNoCore !== null, "コア不足では裏向き手元から召喚できない")

    // 2h. Q659 後半: 手元に限らず召喚時に働く anyZone 効果（BSC17-X02: コストを5にする）は裏向き手元からでも働く
    const sAny = game("s3-anyzone-cost")
    put(sAny, "p1", MUMA, 1)
    put(sAny, "p1", MUMA, 1)
    put(sAny, "p1", MUMA, 1)
    sAny.players.p1.tegamotoFaceDown = [ANY_ZONE_COST]
    // コスト5 - 紫軽減3 = 2 + Lv3維持コア1 = 3コアで足りる（元コスト8のままなら8-3+1=6コア必要で失敗する）
    sAny.players.p1.reserve = 3
    const rAny = handleAction(sAny, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(rAny === null, `Q659後半: anyZoneコスト変更を持つBSC17-X02を裏向き手元からコスト5(-3)で召喚できる: ${rAny ?? ""}`)
    assert(sAny.players.p1.field.ultimates.some((u) => u.cardId === ANY_ZONE_COST), "BSC17-X02がフィールドに出た")
    assert(sAny.players.p1.reserve === 0, `消費コアは2+1=3（残りリザーブ:${sAny.players.p1.reserve}）`)
}

console.log("=== 3. 数える（Q650：合計は含め、絞り込み・裏向き専用は分ける） ===")
{
    const s = game("s3-count")
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [C022]
    s.players.p1.tegamotoFaceDown = [C025, C026, C027]
    s.players.p2.tegamoto = [VANILLA]
    s.players.p2.tegamotoFaceDown = [MAGIC, MAGIC]

    assert(countEffectCounter(s, "p1", "p2", null, "ownTegamotoFaceDown") === 3, "ownTegamotoFaceDownは裏向きのみ3枚")
    assert(countEffectCounter(s, "p1", "p2", null, { div: ["ownTegamotoFaceDown", 2] }) === 1, "2枚につき（3/2=1）")
    assert(countEffectCounter(s, "p1", "p2", null, "ownHandPlusTegamoto") === 5, "Q650: ownHandPlusTegamoto = 手札1+表1+裏3 = 5")
    assert(countEffectCounter(s, "p1", "p2", null, "opponentTegamoto") === 3, "Q650: opponentTegamoto = 表1+裏2 = 3")
    assert(countEffectCounter(s, "p1", "p2", null, "opponentHandPlusTegamoto") === s.players.p2.hand.length + 3, "Q650: opponentHandPlusTegamotoも裏向き含む")
}

console.log("=== 4. debugBoard・restartGame・AI legalMoves ===")
{
    const s = game("s3-infra")
    const dbgOk = applyDebugBoard(s, {
        players: {
            p1: { tegamotoFaceDown: [VANILLA, MAGIC], reserve: 10 },
            p2: { tegamotoFaceDown: [C027], reserve: 10 },
        },
    })
    assert(dbgOk === null, `debugBoardでtegamotoFaceDownを設定できる: ${dbgOk ?? ""}`)
    assert(s.players.p1.tegamotoFaceDown.length === 2, "p1のtegamotoFaceDown=2")
    assert(s.players.p2.tegamotoFaceDown.length === 1, "p2のtegamotoFaceDown=1")

    const dbgBad = applyDebugBoard(s, { players: { p1: { tegamotoFaceDown: ["NO-SUCH-CARD"] } } })
    assert(dbgBad !== null, "debugBoardは存在しないcardIdを拒否する")

    // AI legalMoves: 自分の裏向き手元の召喚・マジック使用が候補に入り、相手の裏向きは参照しない
    const moves = enumerateLegalMoves(s, "p1")
    assert(
        moves.some((m) => m.action.type === "summon" && m.action.fromTegamotoFaceDown === true && m.action.handIndex === 0),
        "AI legalMovesに自分の裏向き手元からの召喚が入る",
    )
    assert(
        moves.some((m) => m.action.type === "castMagic" && m.action.fromTegamotoFaceDown === true && m.action.handIndex === 1),
        "AI legalMovesに自分の裏向き手元からのマジック使用が入る",
    )

    // restartGame で裏向き手元もデッキに戻り空になる
    const beforeRestart = countCards(s)
    resolveAction(s, "p1", null, { type: "restartGame" })
    assert(s.players.p1.tegamotoFaceDown.length === 0 && s.players.p2.tegamotoFaceDown.length === 0, "restartGameで裏向き手元がリセット")
    assert(countCards(s) === beforeRestart, "restartGame後も総枚数保存")
}

console.log("=== 5. BS48-022 ナヴァラサドラゴン（e1・e2） ===")
{
    // e1 動く：手札1枚を裏向きで手元に置き2ドロー
    const s = game("bs48-022-e1")
    const sp = put(s, "p1", C022, 1)
    s.players.p1.hand = [C027]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === C027, "022-e1: 手札1枚が裏向き手元へ")
    assert(s.players.p1.hand.length === 2, "022-e1: 2枚ドローした")
    assertOpponentNoCardLeak(s, C027, "022-e1相手配信")

    // e1 動かない：手札0枚では払えずドローしない
    const s0 = game("bs48-022-e1-empty")
    const sp0 = put(s0, "p1", C022, 1)
    s0.players.p1.hand = []
    handleAction(s0, "p1", { type: "nextPhase" })
    handleAction(s0, "p1", { type: "attack", instanceId: sp0.instanceId })
    assert(s0.players.p1.tegamotoFaceDown.length === 0 && s0.players.p1.hand.length === 0, "022-e1: 手札0枚なら不発")

    // e1 任意を断る：対話モードで「いいえ」
    const sDecline = game("bs48-022-e1-decline", true)
    const spD = put(sDecline, "p1", C022, 1)
    sDecline.players.p1.hand = [C027]
    handleAction(sDecline, "p1", { type: "nextPhase" })
    handleAction(sDecline, "p1", { type: "attack", instanceId: spD.instanceId })
    assert(sDecline.pendingChoice?.kind === "option", "022-e1: 対話で任意確認が出る")
    const declineOpt = sDecline.pendingChoice!.options![1]!
    handleAction(sDecline, "p1", { type: "resolveChoice", option: declineOpt })
    assert(sDecline.players.p1.tegamotoFaceDown.length === 0 && sDecline.players.p1.hand.length === 1, "022-e1: 断ったら置かずドローせず")

    // e2 動く：Lv2自分のアタックステップ、死竜がコア3以下の相手スピリットを指定アタックできる
    const s2 = game("bs48-022-e2-ok")
    const sp2 = put(s2, "p1", C022, 3) // Lv2 (3コア)
    const opp3 = put(s2, "p2", VANILLA, 3)
    const opp4 = put(s2, "p2", VANILLA, 4)
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    const rBad4 = handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId, targetSpiritInstanceId: opp4.instanceId })
    assert(rBad4 !== null, "022-e2: コア4個は指定アタックできない")
    const rOk3 = handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId, targetSpiritInstanceId: opp3.instanceId })
    assert(rOk3 === null, `022-e2: コア3個以下を指定アタックできる: ${rOk3 ?? ""}`)

    // e2 動かない：Lv1／系統「死竜」でないスピリット／コア4個のみの盤面
    const s2No = game("bs48-022-e2-no")
    put(s2No, "p1", C022, 3) // Lv2
    const nonShiryu = put(s2No, "p1", VANILLA, 1)
    const oppTarget = put(s2No, "p2", VANILLA, 2)
    handleAction(s2No, "p1", { type: "nextPhase" })
    const rNonShiryu = handleAction(s2No, "p1", { type: "attack", instanceId: nonShiryu.instanceId, targetSpiritInstanceId: oppTarget.instanceId })
    assert(rNonShiryu !== null, "022-e2: 死竜でないスピリットは指定アタックできない")

    const s2Lv1 = game("bs48-022-e2-lv1")
    const spLv1 = put(s2Lv1, "p1", C022, 1) // Lv1
    const oppT = put(s2Lv1, "p2", VANILLA, 2)
    handleAction(s2Lv1, "p1", { type: "nextPhase" })
    const rLv1 = handleAction(s2Lv1, "p1", { type: "attack", instanceId: spLv1.instanceId, targetSpiritInstanceId: oppT.instanceId })
    assert(rLv1 !== null, "022-e2: Lv1では指定アタックできない")
}

console.log("=== 6. BS48-025 ムリダンガムドラゴン（e1・e2） ===")
{
    // e1 動く：召喚時にデッキ上2枚を裏向き手元へ → 計4枚なので2コアを相手アルティメットからリザーブへ
    const s = game("bs48-025-e1-ok")
    s.players.p1.hand = [C025]
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA] // 既存2枚 + 今回2枚 = 4枚 → 4/2 = 2コア
    s.players.p1.tegamoto = [VANILLA, VANILLA] // 表向きは数えない（6枚扱いにならない）
    s.players.p1.deck = [C026, C027, VANILLA]
    const oppUlt = put(s, "p2", ULTIMATE, 5)
    const rSum = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(rSum === null, `025-e1: 召喚成功: ${rSum ?? ""}`)
    assert(s.players.p1.tegamotoFaceDown.length === 4, "025-e1: 裏向き手元が4枚になった")
    assert(oppUlt.cores === 3, `025-e1: 相手アルティメットのコアが5→3（2個除去。実際:${oppUlt.cores}）`)
    assertOpponentNoCardLeak(s, C026, "025-e1相手配信")

    // e1 動かない：デッキ1枚なら1枚だけ置き、「そうしたとき」のコア除去は起きない（CONJUNCTION）
    const sShort = game("bs48-025-e1-short")
    sShort.players.p1.hand = [C025]
    sShort.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    sShort.players.p1.deck = [C026] // 1枚しか無い
    const oppSp = put(sShort, "p2", VANILLA, 4)
    handleAction(sShort, "p1", { type: "summon", handIndex: 0 })
    assert(sShort.players.p1.tegamotoFaceDown.length === 3 && sShort.players.p1.deck.length === 0, "025-e1: デッキ1枚なら1枚だけ置く")
    assert(oppSp.cores === 4, "025-e1: 2枚置けなかったのでコア除去は起きない")

    // e2 動く：Lv2アタック時に手札2枚を裏向き手元へ → 3ドロー & バトル中コスト6
    const s2 = game("bs48-025-e2-ok")
    const sp2 = put(s2, "p1", C025, 2) // Lv2 (2コア)
    s2.players.p1.hand = [C026, C027]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.players.p1.tegamotoFaceDown.length === 2, "025-e2: 手札2枚が裏向き手元へ")
    assert(s2.players.p1.hand.length === 3, "025-e2: 3枚ドローした")
    assert(instBaseCost(sp2) === 6, `025-e2: バトル中はコスト6（実際:${instBaseCost(sp2)}）`)

    // e2 動かない：手札1枚しか無い／Lv1
    const s2No = game("bs48-025-e2-no")
    const sp2No = put(s2No, "p1", C025, 2)
    s2No.players.p1.hand = [C026]
    handleAction(s2No, "p1", { type: "nextPhase" })
    handleAction(s2No, "p1", { type: "attack", instanceId: sp2No.instanceId })
    assert(s2No.players.p1.tegamotoFaceDown.length === 0 && s2No.players.p1.hand.length === 1, "025-e2: 手札1枚では不発")
    assert(instBaseCost(sp2No) === 5, "025-e2: 不発時は元のコスト5のまま")
}

console.log("=== 7. BS48-026 韋駄天龍スカンダーグ（e1・e2・e3） ===")
{
    // e1 動く／動かない：トラッシュに死竜スピリットがある間のみセット中の耐性
    const s1 = game("bs48-026-e1")
    placeBurst(s1, "p1", C026)
    s1.players.p1.trashCards = [VANILLA] // 死竜でないカードのみ
    assert(!isBurstSetImmune(s1, "p1", C026, "p2"), "026-e1: トラッシュに死竜が無ければ耐性なし")
    s1.players.p1.trashCards = [C022] // 死竜スピリットあり
    assert(isBurstSetImmune(s1, "p1", C026, "p2"), "026-e1: トラッシュに死竜スピリットがあれば相手効果耐性あり")

    // e2 動く：ライフ減少後バースト → コア3以下の相手スピリット/アルティメット2体破壊 + デッキ上1枚裏向き手元 + 無料召喚
    const s2 = game("bs48-026-e2-ok")
    placeBurst(s2, "p1", C026)
    s2.players.p1.deck = [C027, VANILLA]
    const oppA = put(s2, "p2", VANILLA, 3)
    const oppB = put(s2, "p2", ULTIMATE, 2)
    const oppKeep = put(s2, "p2", VANILLA, 4) // コア4個は残る
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === C026), "026-e2: スカンダーグが無料召喚された")
    assert(s2.players.p1.tegamotoFaceDown.length === 1 && s2.players.p1.tegamotoFaceDown[0] === C027, "026-e2: デッキ上1枚が裏向き手元へ")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "026-e2: コア3スピリットが破壊された")
    assert(!s2.players.p2.field.ultimates.some((sp) => sp.instanceId === oppB.instanceId), "026-e2: コア2アルティメットが破壊された")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppKeep.instanceId), "026-e2: コア4スピリットは破壊されない")
    assertOpponentNoCardLeak(s2, C027, "026-e2相手配信")

    // e2 条件に合わないカードのみの盤面（コア4個のみ）：破壊は0体、デッキ上1枚裏向き手元＆召喚は行う
    const s2Mismatch = game("bs48-026-e2-mismatch")
    placeBurst(s2Mismatch, "p1", C026)
    s2Mismatch.players.p1.deck = [C027, VANILLA]
    const opp4Only = put(s2Mismatch, "p2", VANILLA, 4)
    resolveAction(s2Mismatch, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2Mismatch.players.p2.field.spirits.some((sp) => sp.instanceId === opp4Only.instanceId), "026-e2: コア4個のみなら破壊されない")
    assert(s2Mismatch.players.p1.tegamotoFaceDown.length === 1, "026-e2: デッキ上1枚は裏向き手元へ")
    assert(s2Mismatch.players.p1.field.spirits.some((sp) => sp.cardId === C026), "026-e2: 無料召喚される")

    // e2 任意を断る：破壊も裏向き置きも召喚もせず、BS48-026はトラッシュへ行く
    const s2Decline = game("bs48-026-e2-decline", true)
    placeBurst(s2Decline, "p1", C026)
    s2Decline.players.p1.deck = [C027, VANILLA]
    const oppAlive = put(s2Decline, "p2", VANILLA, 1)
    resolveAction(s2Decline, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2Decline.pendingChoice?.kind === "option", "026-e2: バースト発動確認")
    const burstYes = s2Decline.pendingChoice!.options![0]!
    handleAction(s2Decline, "p1", { type: "resolveChoice", option: burstYes })
    assert(s2Decline.pendingChoice?.kind === "option", "026-e2: 破壊＆裏向き置きの任意確認")
    const optNo = s2Decline.pendingChoice!.options![1]!
    handleAction(s2Decline, "p1", { type: "resolveChoice", option: optNo })
    assert(s2Decline.pendingChoice === null, "026-e2: 断ったら召喚確認も出ず完了する")
    assert(s2Decline.players.p2.field.spirits.some((sp) => sp.instanceId === oppAlive.instanceId), "026-e2: 断ったので破壊されない")
    assert(s2Decline.players.p1.tegamotoFaceDown.length === 0, "026-e2: 断ったので裏向き置きもされない")
    assert(!s2Decline.players.p1.field.spirits.some((sp) => sp.cardId === C026), "026-e2: 断ったので召喚されない")
    assert(s2Decline.players.p1.trashCards.includes(C026), "026-e2: 断ったバーストカードはトラッシュへ行く")

    // e3 動く：裏向き手元5枚以上・Lv2・自分のアタックステップで自分の死竜がブロックされない
    const s3 = game("bs48-026-e3-ok")
    const sp26 = put(s3, "p1", C026, 3) // Lv2
    const blocker = put(s3, "p2", VANILLA, 1)
    s3.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: sp26.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    const rBlk = declareBlock(s3, "p2", blocker.instanceId)
    assert(rBlk !== null, "026-e3: 裏向き5枚以上で死竜はブロックされない")

    // e3 動かない：裏向き4枚＋表向き2枚（合計6枚でも裏向きは4枚）ではブロックできる
    const s3Four = game("bs48-026-e3-four")
    const sp26Four = put(s3Four, "p1", C026, 3) // Lv2
    const blockerFour = put(s3Four, "p2", VANILLA, 1)
    s3Four.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA, VANILLA]
    s3Four.players.p1.tegamoto = [VANILLA, VANILLA]
    handleAction(s3Four, "p1", { type: "nextPhase" })
    handleAction(s3Four, "p1", { type: "attack", instanceId: sp26Four.instanceId })
    handleAction(s3Four, "p2", { type: "pass" })
    handleAction(s3Four, "p1", { type: "pass" })
    const rBlkFour = declareBlock(s3Four, "p2", blockerFour.instanceId)
    assert(rBlkFour === null, `026-e3: 裏向き4枚ならブロックできる: ${rBlkFour ?? ""}`)

    // e3 動かない：死竜でない自分のスピリットは裏向き5枚でもブロックできる
    const s3Non = game("bs48-026-e3-non")
    put(s3Non, "p1", C026, 3)
    const nonShiryu = put(s3Non, "p1", VANILLA, 1)
    const blockerNon = put(s3Non, "p2", VANILLA, 1)
    s3Non.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s3Non, "p1", { type: "nextPhase" })
    handleAction(s3Non, "p1", { type: "attack", instanceId: nonShiryu.instanceId })
    handleAction(s3Non, "p2", { type: "pass" })
    handleAction(s3Non, "p1", { type: "pass" })
    const rBlkNon = declareBlock(s3Non, "p2", blockerNon.instanceId)
    assert(rBlkNon === null, `026-e3: 死竜でないスピリットはブロックできる: ${rBlkNon ?? ""}`)
}

console.log("=== 8. BS48-027 破壊魔龍マヘシュヴァラ（e1・e2a・e2b・e3） ===")
{
    // e2a 動く：召喚時にデッキ上2枚を裏向き手元へ → 相手のスピリット/アルティメット1体のコア3個をリザーブへ
    const sSum = game("bs48-027-e2a")
    sSum.players.p1.hand = [C027]
    sSum.players.p1.deck = [C022, C025, VANILLA]
    const oppUlt = put(sSum, "p2", ULTIMATE, 5)
    const rSum = handleAction(sSum, "p1", { type: "summon", handIndex: 0 })
    assert(rSum === null, `027-e2a: 召喚成功: ${rSum ?? ""}`)
    assert(sSum.players.p1.tegamotoFaceDown.length === 2, "027-e2a: デッキ上2枚が裏向き手元へ")
    assert(oppUlt.cores === 2, `027-e2a: 相手アルティメットのコアが5→2（実際:${oppUlt.cores}）`)
    assertOpponentNoCardLeak(sSum, C022, "027-e2a相手配信")

    // e1 + e2b 動く：死竜＆コスト4以上の自分のスピリットにフラッシュ《煌臨》 → 煌臨時効果で2枚裏向き手元＆3コア除去
    const sK = game("bs48-027-e1-e2b")
    const baseOk = put(sK, "p1", C022, 1) // 死竜・コスト4
    const baseBad = put(sK, "p1", VANILLA, 1) // 非死竜・コスト1
    const oppSp = put(sK, "p2", VANILLA, 4)
    sK.players.p1.hand = [C027]
    sK.players.p1.deck = [C025, C026, VANILLA]
    sK.players.p1.soulCore = { zone: "reserve" }
    handleAction(sK, "p1", { type: "nextPhase" })
    // baseBad(バニラ)でアタックしてフラッシュを開き、baseOk(C022)に煌臨する（C022のonAttackで手札が減らないようにする）
    handleAction(sK, "p1", { type: "attack", instanceId: baseBad.instanceId })
    handleAction(sK, "p2", { type: "pass" })
    const rKBad = handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseBad.instanceId })
    assert(rKBad !== null, "027-e1: 非死竜・コスト1には煌臨できない")
    const rKOk = handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseOk.instanceId })
    assert(rKOk === null, `027-e1: 死竜コスト4に煌臨成功: ${rKOk ?? ""}`)
    assert(baseOk.cardId === C027, "027-e1: 煌臨してマヘシュヴァラになった")
    assert(sK.players.p1.tegamotoFaceDown.length === 2, "027-e2b: 煌臨時で2枚裏向き手元へ")
    assert(oppSp.cores === 1, `027-e2b: 相手スピリットのコアが4→1（実際:${oppSp.cores}）`)

    // e3 動く：Lv2以上、アタック中のフラッシュで手札1枚を裏向き手元へ → 自身回復
    const s3 = game("bs48-027-e3-ok")
    const sp27 = put(s3, "p1", C027, 2) // Lv2 (2コア)
    s3.players.p1.hand = [C026]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: sp27.instanceId })
    assert(sp27.isRested === true, "アタック宣言で疲労状態")
    handleAction(s3, "p2", { type: "pass" })
    const rAct = handleAction(s3, "p1", { type: "activateAbility", instanceId: sp27.instanceId, effectId: "BS48-027-e3" })
    assert(rAct === null, `027-e3: フラッシュ起動成功: ${rAct ?? ""}`)
    assert(sp27.isRested === false, "027-e3: 自身が回復した")
    assert(s3.players.p1.tegamotoFaceDown.length === 1 && s3.players.p1.tegamotoFaceDown[0] === C026, "027-e3: 手札1枚が裏向き手元へ")
    assertOpponentNoCardLeak(s3, C026, "027-e3相手配信")

    // e3 動かない：Lv1では起動できない／手札0枚では起動できない
    const s3Lv1 = game("bs48-027-e3-lv1")
    const sp27Lv1 = put(s3Lv1, "p1", C027, 1) // Lv1
    s3Lv1.players.p1.hand = [C026]
    handleAction(s3Lv1, "p1", { type: "nextPhase" })
    handleAction(s3Lv1, "p1", { type: "attack", instanceId: sp27Lv1.instanceId })
    handleAction(s3Lv1, "p2", { type: "pass" })
    const rLv1 = handleAction(s3Lv1, "p1", { type: "activateAbility", instanceId: sp27Lv1.instanceId, effectId: "BS48-027-e3" })
    assert(rLv1 !== null, "027-e3: Lv1では起動できない")

    const s3Empty = game("bs48-027-e3-empty")
    const sp27Empty = put(s3Empty, "p1", C027, 2) // Lv2
    s3Empty.players.p1.hand = []
    handleAction(s3Empty, "p1", { type: "nextPhase" })
    handleAction(s3Empty, "p1", { type: "attack", instanceId: sp27Empty.instanceId })
    handleAction(s3Empty, "p2", { type: "pass" })
    const rEmpty = handleAction(s3Empty, "p1", { type: "activateAbility", instanceId: sp27Empty.instanceId, effectId: "BS48-027-e3" })
    assert(rEmpty !== null, "027-e3: 手札0枚では起動できない")
}

console.log("すべてのチェックに合格しました 🎉（part2136）")
