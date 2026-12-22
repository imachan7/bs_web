// smoke パート1295（BS29 u05：N5 手元マジックのフラッシュ発揮・N6 両者デッキ上オープン比較・
// F8 moveCards alsoFrom＋dest:tegamoto／onMilledFromDeck by:opponentUTriggerOnly＋thenAction。issue #878）
import {
    act,
    assert,
    bpBuffOf,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    fireSummonTrigger,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { timedContentsOn } from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { millDeck } from "../../server/src/logic/zones/mill"

const SPIKA = "BS29-062" // 星霊杖スピカ（黄ブレイヴ・コスト4。062-1 召喚時：手札/トラッシュのマジック1枚を手元へ。062-3 合体時：手元のコスト5マジックのフラッシュを発揮）
const PUNISH = "BS29-081" // ヘブンズパニッシュ（黄マジック・コスト5。フラッシュ：両者デッキ上オープン比較、勝てば相手1体 BP-15000）
const SNAKE = "BS29-008" // アスクレスネーク（紫スピリット・コスト1。008-1 Uトリガーで置かれたらガード＋2枚ドロー。008-2 Lv2）
const FOX = "BS29-024" // フォックセイバー（白スピリット・コスト4。024-1 Uトリガーで置かれたらガード＋手札へ。024-2 Lv2･Lv3：自分のグリフォンがバトルしたら回復）
const FLAME = "BS03-120" // フレイムサイクロン（赤マジック・コスト5。フラッシュ：BP5000以下のスピリット/アルティメット1体を破壊）
const BOOK = "BS02-108" // マジックブック（黄マジック・コスト5。フラッシュ：BP+4000。メイン：手札のマジックを手元に置いて置いた枚数ドロー）
const POISON = "BS01-129" // ポイズンシュート（紫マジック・コスト5。フラッシュ：コア除去。メイン場面には使わない）
const DOUBLE = "BS01-117" // ダブルドロー（赤マジック・コスト4。フラッシュあり。062-3 のコスト違いの囮）
const TEMPEST = "BS01-122" // フレイムテンペスト（赤マジック・コスト6。フラッシュあり。062-3 のコスト違いの囮）
const X06 = "BS29-X06" // アルティメット・グリフォン（白アルティメット・コスト8。Lv3：BP14000。Lv4-5：Uトリガー）
const ZANI = "BS12-025" // ザニーガン（白スピリット・コスト1。Lv2：colorAs 赤＋【重装甲：赤】）
const SAIL = "BS12-028" // セイルフィッシュ（白スピリット・コスト3。Lv1･Lv2：【重装甲：白】）
const MARCHEL = "BS29-033" // 天使マーチェル（黄スピリット・コスト6。Lv1：）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5）
const FIELD = "BS02-081" // 緑芽吹く原野（緑ネクサス。自分のマジックを使用したとき、ボイドからコア1個をリザーブへ）
const BRANCH = "BS05-074" // ブランチロック（緑マジック・コスト5。フラッシュ：シンボル2色以上なら相手2体を疲労）
const REDRAY = "BS19-098" // レッドレイ（赤マジック・コスト5。フラッシュ：BP5000以下を破壊。【連鎖：条件《紫シンボル》】）
const DESTINY = "X13-11" // ソードディスティニー（赤マジック・コスト5。フラッシュ：戦闘中の剣使の合体数+1・手札のブレイヴを直接合体。ターンに1回しか使えない）
const RYUMAN = "BS29-041" // 龍剣聖リューマン・マスターエッジ（赤アルティメット・コスト3。Lv3『アタック時』ドロー1。剣使）
const TERRA = "BS01-003" // テラノセイバー（赤スピリット・コスト2。Lv2 BP6000）
const DEATH = "BS01-031" // デス・ハーデス（紫スピリット・コスト3。効果なし・紫シンボル）
const MIRAGE = "BS01-051" // フライングミラージュ（緑スピリット・コスト1。効果なし・緑シンボル）
const DAMASCUS = "BS19-009" // 流星の剣使いダマスクス（赤スピリット・コスト5。Lv1は【強化】のみ・剣使）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言が通る")
}
// option の選択待ちに、部分一致で答える
function answerOptionContaining(s: GameState, pid: PlayerId, sub: string): void {
    const pc = s.pendingChoice
    assert(pc !== undefined && pc !== null && pc.kind === "option", `option の選択待ちがある（${sub}）`)
    const opt = pc!.options?.find((o) => o.includes(sub))
    assert(opt !== undefined, `選択肢に「${sub}」を含むものがある (${pc!.options?.join(" / ")})`)
    assert(act(s, pid, { type: "resolveChoice", option: opt! }) === null, `「${opt}」を選ぶ`)
}
// target の選択待ちに、指定した個体で答える
function answerTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pc = s.pendingChoice
    assert(pc !== undefined && pc !== null && pc.kind === "target", "target の選択待ちがある")
    assert(act(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}
// 非対話でバトルを最後まで進める（フラッシュはパス、ブロックせずライフで受ける）
function finishBattle(s: GameState, defender: PlayerId): void {
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        const e = act(s, defender, { type: "takeLife" })
        if (e) throw new Error(`バトルが進まない: ${e}`)
    }
    assert(!s.battle, "バトルが終わった")
}
// ブロックされたバトルを最後まで進める（フラッシュはパス。バトル解決は同期待ちで進む）
function finishBlockedBattle(s: GameState): void {
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        break
    }
    assert(!s.battle, "ブロックされたバトルが終わった")
}
// 個体に付いている BP の期間つき補正の量（無ければ undefined）
function bpTimed(s: GameState, inst: ReturnType<typeof createInstance>): number | undefined {
    const found = timedContentsOn(s, inst).find((c): c is { type: "bp"; amount: number } => c.type === "bp")
    return found?.amount
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SPIKA).name === "星霊杖スピカ", "062は星霊杖スピカ")
    assert(getCard(PUNISH).name === "ヘブンズパニッシュ", "081はヘブンズパニッシュ")
    assert(getCard(SNAKE).name === "アスクレスネーク", "008はアスクレスネーク")
    assert(getCard(FOX).name === "フォックセイバー", "024はフォックセイバー")
    assert(JSON.stringify(getCard(SPIKA).effects).includes("fireMagicFlashFromTegamoto"), "062-3は fireMagicFlashFromTegamoto")
    assert(JSON.stringify(getCard(SPIKA).effects).includes('"hostKinds":["ultimate"]'), "062-3は hostKinds:[\"ultimate\"]")
    assert(JSON.stringify(getCard(PUNISH).effects).includes("openBothCompareCost"), "081-1は openBothCompareCost")
    assert(JSON.stringify(getCard(SNAKE).effects).includes("opponentUTriggerOnly"), "008-1は by:\"opponentUTriggerOnly\"")
    const s1 = getCard(SNAKE).effects.find((e) => e.id === "BS29-008-e1")
    assert(s1 !== undefined && s1.kind === "onMilledFromDeck" && s1.thenAction?.type === "draw" && s1.thenAction?.count === 2, "008-1は thenAction:draw2")
    assert(JSON.stringify(getCard(FOX).effects).includes('"then":"returnThisToHand"'), "024-1は then:\"returnThisToHand\"")
    assert(getCard(FLAME).cost === 5 && getCard(BOOK).cost === 5 && getCard(POISON).cost === 5, "テスト用マジック3枚はコスト5")
    assert(getCard(DOUBLE).cost === 4 && getCard(TEMPEST).cost === 6, "囮のマジックはコスト4とコスト6")
}

console.log("=== N5 062-3 動く：コスト5ちょうどだけが候補（コスト4・6は使われない） ===")
{
    const s = game("part1295-062a")
    const x06 = put(s, "p1", X06, 1) // Lv3（Uトリガーは Lv4-5 なので出ない）
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [DOUBLE, FLAME, TEMPEST]
    const foe = put(s, "p2", VANILLA, 2)
    const magicUsedBefore = s.magicUsedThisTurn.p1
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 0, "フレイムサイクロンで相手スピリットが破壊された")
    assert(s.players.p2.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ")
    assert(s.players.p1.tegamoto.length === 3 && s.players.p1.tegamoto.includes(FLAME), "使ったフレイムサイクロンは手元に残る")
    assert(s.players.p1.tegamoto.includes(DOUBLE) && s.players.p1.tegamoto.includes(TEMPEST), "コスト4・6のマジックは使われない")
    assert(s.magicUsedThisTurn.p1 === magicUsedBefore, "マジックの使用回数は増えない")
    assert(foe.cores === 2, "破壊されたスピリットのコアは変わらない（対照用）")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 動く：対話では「手元：名前」で選ぶ ===")
{
    const s = game("part1295-062a-int", true)
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [FLAME]
    const foe = put(s, "p2", VANILLA, 2)
    attack(s, "p1", x06)
    answerOptionContaining(s, "p1", "発動する")
    answerOptionContaining(s, "p1", "フレイムサイクロン")
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", foe.instanceId)
    assert(s.players.p2.field.spirits.length === 0, "選んだフレイムサイクロンで相手スピリットが破壊された")
    assert(s.players.p1.tegamoto.includes(FLAME), "使ったフレイムサイクロンは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 動く：フラッシュだけ発揮しメインは発揮しない（マジックブック） ===")
{
    const s = game("part1295-062b")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [BOOK]
    s.players.p1.hand = [POISON]
    const foe = put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    // ブックのフラッシュは「スピリット1体」なのでアルティメットのホストは対象外で、
    // 唯一の対象である相手スピリットに BP+4000 が付く（filter 無し＝kinds 既定 ["spirit"]）
    assert(bpBuffOf(s, x06) === 0, "マジックブックのフラッシュはアルティメットのホストを対象に取れない")
    assert(bpBuffOf(s, foe) === 4000, "マジックブックのフラッシュ BP+4000 が相手スピリットに付いた")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === POISON, "メインは発揮しない（手札のマジックは手元へ動かない）")
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === BOOK, "マジックブックは手元に残る")
    assert(s.players.p1.deck.length === 40, "メインのドローも発揮しない（デッキは減らない）")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 動かない：使用扱いにならない（ownMagicUsed は発揮しない・記録が変わらない） ===")
{
    const s = game("part1295-062c")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    put(s, "p1", FIELD, 1) // 自分のマジックを使用したときボイドからコア1個をリザーブへ
    s.players.p1.tegamoto = [FLAME]
    put(s, "p2", VANILLA, 1)
    const reserveBefore = s.players.p1.reserve
    const magicUsedBefore = s.magicUsedThisTurn.p1
    const lastMagicBefore = s.lastMagicUsed
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 0, "フレイムサイクロンで相手スピリットが破壊された")
    assert(s.players.p1.reserve === reserveBefore, "ownMagicUsed は発揮しない（原野でリザーブは増えない）")
    assert(s.magicUsedThisTurn.p1 === magicUsedBefore, "マジックの使用回数は増えない")
    assert(s.lastMagicUsed === lastMagicBefore, "最後に使用したマジックの記録は変わらない")
    assert(s.players.p1.tegamoto.includes(FLAME), "フレイムサイクロンは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 動かない：スピリット合体では発揮しない ===")
{
    const s = game("part1295-062d")
    const host = put(s, "p1", RED5, 1) // コスト5のスピリット
    putCombined(s, "p1", host, SPIKA)
    s.players.p1.tegamoto = [FLAME]
    const foe = put(s, "p2", VANILLA, 1)
    attack(s, "p1", host)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === foe.instanceId, "スピリット合体ではフラッシュは発揮されず相手スピリットは残る")
    assert(s.players.p1.tegamoto.includes(FLAME), "フレイムサイクロンは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 動かない：同じターンの2回目の合体アタックでは発揮しない ===")
{
    const s = game("part1295-062e")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [FLAME]
    const foe1 = put(s, "p2", VANILLA, 1)
    const foe2 = put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 1, "1回目の合体アタックで1体破壊された")
    assert(s.players.p2.trashCards.includes(foe1.cardId), "1回目で破壊されたのは先に置いたスピリット")
    finishBattle(s, "p2")
    x06.isRested = false
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === foe2.instanceId, "2回目の合体アタックでは発揮せず残りのスピリットは残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 重装甲：【重装甲：赤】は止めない（Q20478・発生源は白のアルティメット） ===")
{
    const s = game("part1295-062f-red")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [FLAME]
    const zani = put(s, "p2", ZANI, 3) // Lv2・colorAs 赤・【重装甲：赤】
    assert(currentLevel(zani).level === 2, "ザニーガンは Lv2（前提）")
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 0, "赤のフラッシュ破壊でも、発生源が白のアルティメットなら【重装甲：赤】は止めない")
    assert(s.players.p2.trashCards.includes(ZANI), "ザニーガンは破壊された")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 重装甲：【重装甲：白】でも止めない（Q20478・発生源のホストが白でもアルティメットの効果） ===")
{
    const s = game("part1295-062f-white")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [FLAME]
    const sail = put(s, "p2", SAIL, 1) // Lv1・【重装甲：白】・BP2000
    attack(s, "p1", x06)
    // Q20478「アルティメットの効果として発揮するので防げません」。【重装甲】の列挙は
    // スピリット/ブレイヴ/ネクサス/マジックで、アルティメットを含まない（#1266）
    assert(s.players.p2.field.spirits.length === 0 && !s.players.p2.field.spirits.some((sp) => sp.instanceId === sail.instanceId), "白のアルティメットの効果なので【重装甲：白】でも止めない")
    assert(s.players.p2.trashCards.includes(SAIL), "セイルフィッシュは破壊された")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 条件：シンボル2色以上ならブランチロックで2体疲労する ===")
{
    const s = game("part1295-062l-branch")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    put(s, "p1", VANILLA, 1) // 赤シンボル
    put(s, "p1", MIRAGE, 1) // 緑シンボル（2色目）
    s.players.p1.tegamoto = [BRANCH]
    const foe1 = put(s, "p2", VANILLA, 1)
    const foe2 = put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(foe1.isRested === true && foe2.isRested === true, "シンボル2色以上でブランチロックが発揮し相手2体が疲労する")
    assert(s.players.p1.tegamoto.includes(BRANCH), "ブランチロックは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 条件：シンボル1色だけならブランチロックは不発 ===")
{
    const s = game("part1295-062l-branch-1color")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    put(s, "p1", VANILLA, 1) // 赤シンボル1色だけ（スピカはシンボル無し）
    s.players.p1.tegamoto = [BRANCH]
    const foe1 = put(s, "p2", VANILLA, 1)
    const foe2 = put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(foe1.isRested === false && foe2.isRested === false, "シンボル1色だけでは条件を満たさず何も起きない")
    assert(s.players.p1.tegamoto.includes(BRANCH), "ブランチロックは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 連鎖：紫シンボルがあるときレッドレイの連鎖が発揮する ===")
{
    const s = game("part1295-062m-rensa")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    put(s, "p1", DEATH, 1) // 紫シンボル
    s.players.p1.tegamoto = [REDRAY]
    const a = put(s, "p2", VANILLA, 1) // BP1000・連鎖の前半で破壊される
    const b = put(s, "p2", TERRA, 3) // Lv2・BP6000・コスト2
    b.isRested = true // 連鎖の後半の対象（疲労・コスト4以下）
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 0, "紫シンボルがあるとき前半と連鎖の後半で2体とも破壊される")
    assert(s.players.p2.trashCards.includes(VANILLA) && s.players.p2.trashCards.includes(TERRA), "破壊された2体はトラッシュへ")
    assert(s.players.p1.tegamoto.includes(REDRAY), "レッドレイは手元に残る")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 連鎖：紫シンボルが無いときレッドレイの連鎖は発揮しない ===")
{
    const s = game("part1295-062m-rensa-no-purple")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    s.players.p1.tegamoto = [REDRAY]
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", TERRA, 3)
    b.isRested = true
    attack(s, "p1", x06)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === b.instanceId, "紫シンボルが無いとき前半だけが発揮し疲労したテラノセイバーは残る")
    assert(s.players.p2.trashCards.includes(VANILLA), "前半で破壊されたロクケラトプスはトラッシュへ")
    assert(b.isRested === true, "連鎖が発揮しなかったテラノセイバーは疲労したまま")
    finishBattle(s, "p2")
}

console.log("=== N5 062-3 使用制限：ソードディスティニーは062-3の発揮では使用回数に数えない ===")
{
    const s = game("part1295-062n-destiny")
    const x06 = put(s, "p1", X06, 1)
    putCombined(s, "p1", x06, SPIKA)
    const kenshi = put(s, "p1", DAMASCUS, 1) // Lv1・剣使スピリット（2回目のバトルでアタックする）
    s.players.p1.tegamoto = [DESTINY]
    s.players.p1.hand = [DESTINY, SPIKA]
    // 1回目：X06 の合体アタックで 062-3 が手元のソードディスティニーを発揮する。
    // 戦闘中の剣使スピリットはいない（アタッカーはアルティメット）ため designate は空振りするが、
    // 発揮自体は行われ、使用の回数には数えない（2026-12-09 ユーザー確認・#901）
    attack(s, "p1", x06)
    assert(s.players.p1.tegamoto.includes(DESTINY), "発揮したソードディスティニーは手元に残る")
    assert(!(s.magicEffectsUsedByName?.p1 ?? []).includes("ソードディスティニー|flash"), "062-3の発揮は使用の回数に数えない")
    assert(x06.braveRefs?.length === 1, "062-3の発揮ではブレイヴは合体しない（戦闘中の剣使スピリットがいないため）")
    finishBattle(s, "p2")
    // 2回目：剣使スピリットでアタックし、通常の使用でもう1度発揮できる
    attack(s, "p1", kenshi)
    assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスする")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "同じターンに通常の使用でもう1度使える")
    assert(kenshi.braveRefs?.length === 1, "通常の使用で手札のブレイヴが剣使スピリットに直接合体する")
    assert(s.players.p1.reserve === 6, "コスト5−赤シンボル1＝4を支払った（本物の使用）")
    finishBattle(s, "p2")
    assert(s.players.p1.trashCards.includes(SPIKA), "バトル終了時に直接合体したブレイヴは破壊される")
    assert((kenshi.braveRefs?.length ?? 0) === 0, "バトル終了後は剣使スピリットにブレイヴは残らない")
}

console.log("=== F8① 062-1 動く：手札とトラッシュ両方にマジックがあるとき非対話は手札優先 ===")
{
    const s = game("part1295-062g")
    s.players.p1.hand = [FLAME]
    s.players.p1.trashCards = [BOOK]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", alsoFrom: "trash", pick: { cardType: "magic" }, count: 1, dest: "tegamoto" })
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === FLAME, "手札のマジックが手元へ行く")
    assert(s.players.p1.hand.length === 0, "手札は空になる")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === BOOK, "トラッシュのマジックは残る")
    assert(!s.players.p1.hand.includes(FLAME), "置いたカードが手札に行かないこと")
}

console.log("=== F8① 062-1 動く：トラッシュだけならトラッシュから手元へ ===")
{
    const s = game("part1295-062h")
    s.players.p1.hand = [VANILLA]
    s.players.p1.trashCards = [BOOK]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", alsoFrom: "trash", pick: { cardType: "magic" }, count: 1, dest: "tegamoto" })
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === BOOK, "トラッシュのマジックが手元へ行く")
    assert(s.players.p1.trashCards.length === 0, "トラッシュは空になる")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "手札のスピリットは動かない")
}

console.log("=== F8① 062-1 動く：召喚時効果の配線（スピカを召喚すると手札のマジックが手元へ） ===")
{
    const s = game("part1295-062i")
    s.players.p1.hand = [FLAME]
    s.players.p1.trashCards = [BOOK]
    const spika = createInstance(SPIKA, s.turn, 1)
    s.players.p1.field.spirits.push(spika)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", spika)
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === FLAME, "召喚時に手札のマジックが手元へ行く")
    assert(s.players.p1.hand.length === 0, "手札は空になる")
    assert(s.players.p1.trashCards.includes(BOOK), "トラッシュのマジックは残る")
}

// 対話版：手札とトラッシュ両方にマジックがあるとき、ゾーンを先に聞く（moveCards alsoFrom の対話経路）。
// トラッシュに2枚あるので、ゾーン選択の後にカード選択も中断する（cardZone はトラッシュ）
console.log("=== F8① 062-1 対話：両方にマジックがあるときゾーンを選ぶ ===")
{
    const s = game("part1295-062i-int", true)
    s.players.p1.hand = [FLAME]
    s.players.p1.trashCards = [POISON, BOOK]
    const spika = createInstance(SPIKA, s.turn, 1)
    s.players.p1.field.spirits.push(spika)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", spika)
    answerOptionContaining(s, "p1", "トラッシュから選ぶ")
    assert(s.pendingChoice?.kind === "card" && (s.pendingChoice as { cardZone?: string }).cardZone === "trash", "カード選択はトラッシュから聞く")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.trashCards.indexOf(POISON) }) === null, "トラッシュのポイズンシュートを選ぶ")
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === POISON, "選んだトラッシュのマジックが手元へ行く")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === BOOK, "トラッシュには選ばなかったマジックが残る")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === FLAME, "手札のマジックは残る")
}

console.log("=== F8① 062-1 動かない：手札にもトラッシュにもマジックが無ければ不発 ===")
{
    const s = game("part1295-062j")
    s.players.p1.hand = [VANILLA]
    s.players.p1.trashCards = [VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", alsoFrom: "trash", pick: { cardType: "magic" }, count: 1, dest: "tegamoto" })
    assert(s.players.p1.tegamoto.length === 0, "マジックが無ければ手元には何も置かれない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "手札とトラッシュは変わらない")
}

console.log("=== N6 081-1 動く：比較に勝つ（BP-15000・開いた2枚はデッキ下へ・枚数不変） ===")
{
    const s = game("part1295-081a")
    s.players.p1.deck = [RED5, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    const target = put(s, "p2", VANILLA, 2) // BP2000・最大BP
    const other = put(s, "p2", VANILLA, 1) // BP1000
    resolveMagic(s, "p1", PUNISH, "flash")
    assert(bpTimed(s, target) === -15000, "比較に勝ち、最大BPの相手スピリットに BP-15000")
    assert(bpTimed(s, other) === undefined, "もう1体には BP は付かない")
    assert(s.players.p1.deck.length === 40 && s.players.p2.deck.length === 40, "デッキ枚数は変わらない")
    assert(s.players.p1.deck[39] === RED5, "開いた自分のカードはデッキの下へ戻る")
    assert(s.players.p2.deck[39] === VANILLA, "開いた相手のカードはデッキの下へ戻る")
    assert(s.players.p1.deck[0] === VANILLA, "自分のデッキの上は次のカードになる")
}

console.log("=== N6 081-1 動かない：比較に負ける（BP なし・2枚はデッキ下へ戻る） ===")
{
    const s = game("part1295-081b")
    s.players.p1.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.deck = [RED5, ...Array.from({ length: 39 }, () => VANILLA)]
    const target = put(s, "p2", VANILLA, 2)
    const other = put(s, "p2", VANILLA, 1)
    resolveMagic(s, "p1", PUNISH, "flash")
    assert(bpTimed(s, target) === undefined && bpTimed(s, other) === undefined, "比較に負ければ BP は変わらない")
    assert(s.players.p1.deck.length === 40 && s.players.p2.deck.length === 40, "デッキ枚数は変わらない")
    assert(s.players.p1.deck[39] === VANILLA, "開いた自分のカードはデッキの下へ戻る")
    assert(s.players.p2.deck[39] === RED5, "開いた相手のカードはデッキの下へ戻る")
}

console.log("=== N6 081-1 動かない：デッキ0枚（どちらか0枚でオープンも比較も BP もなし・デッキ不変） ===")
{
    const s = game("part1295-081c-own")
    s.players.p1.deck = []
    const target = put(s, "p2", VANILLA, 2)
    const topBefore = s.players.p2.deck[0]
    resolveMagic(s, "p1", PUNISH, "flash")
    assert(s.players.p1.deck.length === 0, "自分のデッキは0枚のまま")
    assert(s.players.p2.deck.length === 40 && s.players.p2.deck[0] === topBefore, "相手のデッキは開かれず不変")
    assert(bpTimed(s, target) === undefined, "BP は変わらない")
}
{
    const s = game("part1295-081c-opp")
    s.players.p2.deck = []
    const target = put(s, "p2", VANILLA, 2)
    resolveMagic(s, "p1", PUNISH, "flash")
    assert(s.players.p2.deck.length === 0, "相手のデッキは0枚のまま")
    assert(s.players.p1.deck.length === 40, "自分のデッキは開かれず不変")
    assert(bpTimed(s, target) === undefined, "BP は変わらない")
}

console.log("=== N6 081-1 ：マーチェルの攻撃中に使うと2体に BP-15000 ===")
{
    const s = game("part1295-081d")
    const marchel = put(s, "p1", MARCHEL, 1) // Lv1・
    s.players.p1.hand = [PUNISH]
    s.players.p1.deck = [RED5, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    const targetA = put(s, "p2", VANILLA, 2) // BP2000
    const targetB = put(s, "p2", VANILLA, 1) // BP1000
    attack(s, "p1", marchel)
    assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスする")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ヘブンズパニッシュをフラッシュで使用する")
    assert(bpTimed(s, targetA) === -15000, "で1体目にも BP-15000")
    assert(bpTimed(s, targetB) === -15000, "で2体目にも BP-15000")
    assert(s.players.p1.hand.length === 0, "使ったマジックは手札に無い")
    assert(s.players.p1.reserve === 6, "コスト5−黄シンボル1＝4を支払った（本物の使用）")
    assert(s.players.p1.deck.length === 40 && s.players.p2.deck.length === 40, "デッキ枚数は変わらない")
    assert(s.players.p1.deck[39] === RED5, "開いた自分のカードはデッキの下へ戻る")
    assert(s.players.p2.deck[39] === VANILLA, "開いた相手のカードはデッキの下へ戻る")
}

// 対話版：【分散】で count 2 になった BP は1体ずつ選ぶ（placeBp 相手側ループの対話経路）。
// 1体目の選択の解決後、再開スタックの消化で開いた2枚がデッキ下へ戻る（戻しフレームの drain 経路）
console.log("=== N6 081-1 対話：【分散】で2体選ぶ（1体ずつ対象選択） ===")
{
    const s = game("part1295-081d-int", true)
    const marchel = put(s, "p1", MARCHEL, 1) // Lv1・【分散：2】
    s.players.p1.hand = [PUNISH]
    s.players.p1.deck = [RED5, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    const targetA = put(s, "p2", VANILLA, 2) // BP2000
    const targetB = put(s, "p2", VANILLA, 1) // BP1000
    attack(s, "p1", marchel)
    assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスする")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ヘブンズパニッシュをフラッシュで使用する")
    answerTarget(s, "p1", targetA.instanceId)
    assert(bpTimed(s, targetA) === -15000, "対話で選んだ1体目に BP-15000")
    // 残り候補は1体だけなので2体目は選択待ちにならず自動で付く
    assert(bpTimed(s, targetB) === -15000, "残り1体の2体目にも BP-15000（自動）")
    assert(s.players.p1.deck.length === 40 && s.players.p2.deck.length === 40, "デッキ枚数は変わらない")
    assert(s.players.p1.deck[39] === RED5, "開いた自分のカードはデッキの下へ戻る")
    assert(s.players.p2.deck[39] === VANILLA, "開いた相手のカードはデッキの下へ戻る")
    assert(s.players.p1.reserve === 6, "コスト5−黄シンボル1＝4を支払った（本物の使用）")
    finishBattle(s, "p2")
}

console.log("=== F8② 008-1 動く：相手のUトリガーで置かれたらガード＋2枚ドロー ===")
{
    const s = game("part1295-008a")
    const x06 = put(s, "p1", X06, 2) // Lv4・Uトリガーあり
    s.players.p2.deck = [SNAKE, ...Array.from({ length: 39 }, () => VANILLA)]
    const foe = put(s, "p2", VANILLA, 2)
    attack(s, "p1", x06)
    assert(s.players.p2.hand.length === 2, "ガード札の効果で2枚ドローした")
    assert(s.players.p2.trashCards.includes(SNAKE), "アスクレスネークはトラッシュに残る")
    assert(foe.cores === 2, "ガードされたのでヒット効果のコア除去は発揮されなかった")
    assert(s.players.p2.deck.length === 37, "デッキは置いた1枚＋引いた2枚で37枚")
    finishBattle(s, "p2")
}

console.log("=== F8② 008-1 動かない：通常のデッキ破棄で置かれても引かない ===")
{
    const s = game("part1295-008b")
    s.players.p2.deck = [SNAKE, ...Array.from({ length: 39 }, () => VANILLA)]
    millDeck(s, "p2", 1, "p1", { sourceType: "spirit" })
    assert(s.players.p2.hand.length === 0, "通常のミルではドローしない")
    assert(s.players.p2.trashCards.includes(SNAKE), "アスクレスネークはトラッシュへ置かれた")
    assert(s.players.p2.deck.length === 39, "デッキは1枚減るだけ")
}

console.log("=== F8② 024-1 動く：相手のUトリガーで置かれたらガード＋手札に戻る ===")
{
    const s = game("part1295-024a")
    const x06 = put(s, "p1", X06, 2) // Lv4・Uトリガーあり
    s.players.p2.deck = [FOX, ...Array.from({ length: 39 }, () => VANILLA)]
    const foe = put(s, "p2", VANILLA, 2)
    attack(s, "p1", x06)
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === FOX, "フォックセイバーが手札に戻った")
    assert(!s.players.p2.trashCards.includes(FOX), "フォックセイバーはトラッシュに残らない")
    assert(foe.cores === 2, "ガードされたのでヒット効果のコア除去は発揮されなかった")
    assert(s.players.p2.deck.length === 39, "デッキは置いた1枚だけで39枚")
    finishBattle(s, "p2")
}

console.log("=== F8② 024-1 動かない：通常のデッキ破棄で置かれても手札に戻らない ===")
{
    const s = game("part1295-024b")
    s.players.p2.deck = [FOX, ...Array.from({ length: 39 }, () => VANILLA)]
    millDeck(s, "p2", 1, "p1", { sourceType: "spirit" })
    assert(s.players.p2.hand.length === 0, "通常のミルでは手札に戻らない")
    assert(s.players.p2.trashCards.includes(FOX), "フォックセイバーはトラッシュへ置かれた")
    assert(s.players.p2.deck.length === 39, "デッキは1枚減るだけ")
}

console.log("=== 024-2 動く：自分のアルティメット・グリフォンがバトルしたときフォックセイバーが回復する ===")
{
    const s = game("part1295-024c")
    const x06 = put(s, "p1", X06, 1) // Lv3
    put(s, "p1", FOX, 2) // Lv2
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(x06.isRested === false, "グリフォンはフォックセイバーの効果で回復した")
    finishBattle(s, "p2")
}
{
    const s = game("part1295-024c-ctrl")
    const x06 = put(s, "p1", X06, 1)
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(x06.isRested === true, "フォックセイバーが無ければグリフォンは疲労したまま（対照）")
    finishBattle(s, "p2")
}

console.log("=== 024-2 動かない：同じターン2回目のバトルでは回復しない（ターン1回） ===")
{
    const s = game("part1295-024d")
    const x06 = put(s, "p1", X06, 1)
    put(s, "p1", FOX, 2) // Lv2
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", x06)
    assert(x06.isRested === false, "1回目のバトルでは回復する")
    finishBattle(s, "p2")
    attack(s, "p1", x06)
    assert(x06.isRested === true, "2回目のバトルでは回復しない（ターン1回を使い切った）")
    finishBattle(s, "p2")
}

console.log("=== 062-2 軽い場面：合体条件はコスト3以上のスピリット/アルティメット・シンボル無し ===")
{
    const s = game("part1295-062k")
    const big = put(s, "p1", RED5, 1) // コスト5
    const small = put(s, "p1", VANILLA, 1) // コスト1
    const hosts = braveCombineCandidates(s, "p1", SPIKA)
    assert(hosts.includes(big.instanceId), "コスト5のスピリットには合体できる")
    assert(!hosts.includes(small.instanceId), "コスト1のスピリットには合体できない")
    assert(JSON.stringify(getCard(SPIKA).braveCondition) === JSON.stringify({ kind: ["spirit", "ultimate"], minCost: 3 }), "合体条件はコスト3以上のスピリット/アルティメット")
    assert(getCard(SPIKA).symbol.length === 0, "スピカはシンボルを持たない")
}

console.log("=== 008-2 軽い場面：Lv2でブロックした相手スピリットをバトル終了時に破壊する ===")
{
    const s = game("part1295-008c")
    const snake = put(s, "p1", SNAKE, 2) // Lv2・BP2000・
    assert(currentLevel(snake).level === 2, "アスクレスネークは Lv2（前提）")
    const blocker = put(s, "p2", MARCHEL, 1) // BP4000・BP比較では勝つ
    attack(s, "p1", snake)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "マーチェルでブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p2.field.spirits.length === 0, "で BP比較に勝ったブロッカーもバトル終了時に破壊される")
    assert(s.players.p2.trashCards.includes(MARCHEL), "ブロッカーはトラッシュへ")
    assert(s.players.p1.trashCards.includes(SNAKE), "アタッカーは BP比較に負けて破壊される")
}
{
    const s = game("part1295-008c-lv1")
    const snake = put(s, "p1", SNAKE, 1) // Lv1・なし
    assert(currentLevel(snake).level === 1, "アスクレスネークは Lv1（前提）")
    const blocker = put(s, "p2", MARCHEL, 1)
    attack(s, "p1", snake)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "マーチェルでブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p2.field.spirits.length === 1, "Lv1 ではが無いのでブロッカーは残る")
}

console.log("すべてのチェックに合格しました 🎉（part1295）")
