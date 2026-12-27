// smoke パート2056（#2125 BSC33-X03/X04/X05。設計は docs/design/BSC3233_PLAN_gw.md の X03/X04/X05 節、
// Q&A は docs/design/BSC33_QA.md Q12300〜Q12315）
// - C-18（X03）: PlayerRuleDef noHandGain を handGainDenial 1か所で判定。直接 hand.push 経路も塞ぐ
// - C-19（X04）: removeCores の repeatByGrandwalkerPay（支払い宣言→総量配分→支払い元配分→同時適用）
// - C-20（X05）: leavingCoresPartial（破壊→ボイド／デッキ下→トラッシュを1種類に統一）
import {
    act,
    assert,
    createGame,
    enableSoulCore,
    endTurn,
    getCard,
    giveTimedToPlayer,
    handleAction,
    placeBurst,
    playerHas,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import { createInstance } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scoreSmartChoice } from "../../server/src/ai/choiceEval"

const X03 = "BSC33-X03" // ［学園の四魔女～冬の装い～］フラム・サンドリア（黄・コスト6）
const X04 = "BSC33-X04" // ［冬の装い］リアス・ウロヴォルン（黄・コスト5）
const X05 = "BSC33-X05" // ［太陽女王］セイクレア・メトゥーム（黄・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_YELLOW = "BSC32-028" // キキ・ベーレシア（黄1色の創界神ネクサス）
const HOST = "BSC33-037" // ［学園制服］セイクレア・メトゥーム（グランシエスタ）
const FUYU = "BSC33-001" // ［冬の装い］エマ・ジーン
const UTA = "BSC33-056" // グロリアスシールド（【タイプ：歌】のマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X03).name.includes("フラム・サンドリア") && getCard(X03).type === "spirit" && getCard(X03).effects.length === 2, "X03")
    assert(getCard(X04).name.includes("リアス・ウロヴォルン") && getCard(X04).type === "spirit" && getCard(X04).effects.length === 2, "X04")
    assert(getCard(X05).name.includes("セイクレア・メトゥーム") && getCard(X05).type === "spirit" && getCard(X05).effects.length === 4, "X05（神煌臨＋召喚時＋煌臨時＋Lv3）")
    assert(getCard(GW_YELLOW).type === "nexus" && getCard(GW_YELLOW).nexusKind === "grandwalker" && getCard(GW_YELLOW).colors.length === 1 && getCard(GW_YELLOW).colors[0] === "yellow", "GW_YELLOWは黄1色の創界神")
    assert(getCard(HOST).name.includes("セイクレア・メトゥーム") && (getCard(HOST).team ?? []).includes("グランシエスタ"), "HOSTはグランシエスタ")
    assert((getCard(X05).team ?? []).includes("グランシエスタ"), "X05自身もグランシエスタ")
    assert(getCard(FUYU).name.includes("冬の装い"), "FUYUは冬の装い")
    assert(getCard(UTA).type === "magic" && getCard(UTA).typeTags?.includes("歌") === true, "UTAは歌マジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus" && getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "magic") s.players[pid].field.magics.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// プロデューサー創界神（BSC33-CP01/CP02）は未実装のため、黄創界神の写しに
// カード名「プロデューサーアレックス」を付けたダミーで代用する（part2068 のダミー登録前例）
const PRODUCER = "ZTEST2056-PRODUCER"
CARD_DB.set(PRODUCER, { ...getCard(GW_YELLOW), cardId: PRODUCER, name: "プロデューサーアレックス", effects: [] })
function putProducer(s: GameState, cores: number): CardInstance {
    return put(s, "p1", PRODUCER, cores)
}

// X03 を召喚して支払いまで済ませ、相手に noHandGain が積まれた状態にする（非対話）
function activateNoHandGain(s: GameState): void {
    putProducer(s, 3)
    put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [X03]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X03召喚")
    assert(playerHas(s, "p2", "noHandGain"), "前提: 相手に noHandGain が積まれている")
}

console.log("=== 1. X03召喚時：デッキ上へ戻し、プロデューサー創界神のコア3個で次の相手ターンの手札増加を止める ===")
{
    const s = game("x03-main", true)
    const gw = putProducer(s, 3)
    const victim = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [X03]
    const deckBefore = s.players.p2.deck.length
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X03召喚")
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
    }
    assert(s.pendingChoice === null, "選択が全部終わった")
    assert(!s.players.p2.field.spirits.includes(victim) && s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[0] === VANILLA, "相手スピリット1体がデッキの上に戻った")
    assert(gw.cores === 0, "プロデューサー創界神のコア3個がボイドに置かれた")
    assert(s.timedEffects.some((r) => r.content.some((c) => c.type === "playerRule" && c.rule.type === "noHandGain")), "noHandGain の記録が積まれている（発揮ターンはまだ有効でない）")
    assert(!playerHas(s, "p2", "noHandGain"), "Q12300: 発揮ターンではまだ有効でない")
    // Q12300：発揮したターンでは相手は手札を増やせる
    const handBefore = s.players.p2.hand.length
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === handBefore + 1, "Q12300: 発揮ターンでは相手もドローできる")
    // 相手ターンへ
    endTurn(s)
    assert(s.turnPlayer === "p2", `前提: 相手ターンになった（${s.turnPlayer}）`)
    // Q12303：ドローステップでドローできない（ターン開始を済ませた手札枚数で見る）
    assert(s.players.p2.hand.length === handBefore + 1, `Q12303: ドローステップで手札が増えていない（${s.players.p2.hand.length}）`)
    // Q12301：相手スピリットを手札に戻せない
    const back = put(s, "p2", VANILLA, 1)
    const p1src = s.players.p1.field.spirits.find((i) => i.cardId === X03)!
    resolveAction(s, "p1", p1src, { type: "return", to: "hand", count: 1 })
    assert(s.players.p2.field.spirits.includes(back) && s.players.p2.hand.length === handBefore + 1, "Q12301: 手札に戻せない")
    // 効果ドローもできない
    resolveAction(s, "p2", src, { type: "draw", count: 2 })
    assert(s.players.p2.hand.length === handBefore + 1, "効果ドローでも増えない")
    // Q12304：デッキをオープンはできるが手札に加えられない（残りは破棄）
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p2", src, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", dest: "hand", count: 1 },
            { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
        ],
    } as never)
    assert(s.players.p2.hand.length === handBefore + 1 && s.players.p2.trashCards.includes(VANILLA), "Q12304: オープンしても手札に加えられず破棄される")
    // 次の自分のターンを経て、さらに次の相手ターンでは解けている
    endTurn(s)
    assert(s.turnPlayer === "p1", "前提: 自分のターンに戻った")
    const p2hand = s.players.p2.hand.length
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.players.p2.hand.length === p2hand + 1, "次の次の相手ターンではドローできる（期限切れ）")
}

console.log("=== 2. X03：支払いを断る／払えない／相手スピリットがいない ===")
{
    // 2a: 対話で断る
    const s = game("x03-decline", true)
    const gw = putProducer(s, 3)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [X03]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X03召喚")
    // 戻す対象の選択 → 支払い確認、の順に答える
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "戻す対象を選ぶ")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice" }) === null, "支払いを断る")
        }
    }
    assert(s.pendingChoice === null && gw.cores === 3 && !playerHas(s, "p2", "noHandGain"), "断ればコアは減らず制限も付かない")
    assert(s.players.p2.field.spirits.length === 0, "デッキ上へ戻す方は発揮している")

    // 2b: プロデューサー創界神のコアが2個しかない（払えない）
    const s2 = game("x03-cannot-pay")
    const gw2 = putProducer(s2, 2)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [X03]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "X03召喚")
    assert(s2.players.p2.field.spirits.length === 0 && gw2.cores === 2 && !playerHas(s2, "p2", "noHandGain"), "払えなければ戻すだけ")

    // 2c: プロデューサーでない創界神では払えない
    const s3 = game("x03-not-producer")
    const gw3 = put(s3, "p1", GW_YELLOW, 3)
    put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [X03]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "X03召喚")
    assert(gw3.cores === 3 && !playerHas(s3, "p2", "noHandGain"), "カード名にプロデューサーを含まない創界神では払えない")
}

console.log("=== 3. X03 Lv3アタック時：フィールドの歌マジック1枚につき相手スピリットのコア1個をトラッシュへ ===")
{
    const s = game("x03-attack")
    const x03 = put(s, "p1", X03, 4) // Lv3
    put(s, "p1", UTA, 0)
    put(s, "p1", UTA, 0)
    const a = put(s, "p2", VANILLA, 3)
    const b = put(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x03.instanceId }) === null, "X03アタック")
    assert(a.cores + b.cores === 4 && s.players.p2.trashCores === 2, `歌2枚でコア2個がトラッシュへ（a=${a.cores} b=${b.cores} trash=${s.players.p2.trashCores}）`)

    // Lv2では発揮しない（前提：アタック自体は成立）
    const s2 = game("x03-attack-lv2")
    const x03b = put(s2, "p1", X03, 2) // Lv2
    put(s2, "p1", UTA, 0)
    const c = put(s2, "p2", VANILLA, 3)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: x03b.instanceId }) === null, "Lv2でアタック")
    assert(c.cores === 3 && s2.players.p2.trashCores === 0, "Lv2ではコアを置かない")

    // 歌が0枚なら0個
    const s3 = game("x03-attack-no-uta")
    const x03c = put(s3, "p1", X03, 4)
    const d = put(s3, "p2", VANILLA, 3)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: x03c.instanceId }) === null, "歌なしでアタック")
    assert(d.cores === 3 && s3.players.p2.trashCores === 0, "歌0枚では0個")

    // 歌2枚でも、取るのは選んだ1体だけから（Q24625）
    const s4 = game("x03-attack-one-body", true)
    const x03d = put(s4, "p1", X03, 4)
    put(s4, "p1", UTA, 0)
    put(s4, "p1", UTA, 0)
    const e = put(s4, "p2", VANILLA, 4)
    const f = put(s4, "p2", VANILLA, 4)
    s4.phase = "attack"
    assert(act(s4, "p1", { type: "attack", instanceId: x03d.instanceId }) === null, "歌2枚でアタック")
    assert(act(s4, "p1", { type: "resolveChoice", instanceId: f.instanceId }) === null, "fを選ぶ")
    assert(f.cores === 2 && e.cores === 4 && s4.pendingChoice?.kind !== "target", `選んだ1体から2個取り、もう1体からは取らない（e=${e.cores} f=${f.cores}）`)
}

console.log("=== 4. Q12302：手札を増やせない間も【チェンジ】の入れ替えはできる ===")
{
    const s = game("x03-change", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    giveTimedToPlayer(s, "p2", { type: "playerRule", rule: { type: "noHandGain" } }, "turn")
    assert(playerHas(s, "p2", "noHandGain"), "前提: p2は手札を増やせない")
    const atk = put(s, "p2", "CB04-002", 1) // 仮面・コスト3
    s.players.p2.hand = ["CB04-003"]
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    if (s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    else act(s, "p1", { type: "pass" })
    const res = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" })
    assert(res === null, `【チェンジ】発動（${res}）`)
    assert(s.pendingChoice?.kind === "target", "入れ替え対象の選択待ち")
    assert(act(s, "p2", { type: "resolveChoice", instanceId: atk.instanceId }) === null, "入れ替える")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === "CB04-003") && s.players.p2.hand.includes("CB04-002"), "Q12302: 入れ替えはできる（手札枚数は増えていない）")
}

// 直接 hand.push 経路の共通前提：X03 の記録と同じものを直接置く（part1200 の前例）
function restrict(s: GameState): void {
    giveTimedToPlayer(s, "p2", { type: "playerRule", rule: { type: "noHandGain" } }, "turn")
    assert(playerHas(s, "p2", "noHandGain"), "前提: p2は手札を増やせない")
}

console.log("=== 5. 直接経路：セット中バースト→手札（drawDiscard） ===")
{
    const s = game("direct-burst-hand")
    const src = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", VANILLA)
    resolveAction(s, "p1", src, { type: "discard", from: "burst", side: "opponent", dest: "hand" })
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.burst === null, "前提: 制限が無ければバーストが手札に戻る")

    const s2 = game("direct-burst-hand-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p2", VANILLA)
    resolveAction(s2, "p1", src2, { type: "discard", from: "burst", side: "opponent", dest: "hand" })
    assert(s2.players.p2.burst === VANILLA && s2.players.p2.hand.length === 0, "制限中はセットされたまま")
}

console.log("=== 6. 直接経路：手元→手札で対象化を無効（targetNegate） ===")
{
    // BS47-045：相手の効果の対象になるとき、手元の系統「機人」1枚を手札に戻すことで受けない
    const s = game("direct-tegamoto")
    const src = put(s, "p1", VANILLA, 1)
    const target = put(s, "p2", "BS47-045", 1)
    s.players.p2.tegamoto = ["BS01-086"] // クイーン・ワルキューレ（機人）
    resolveAction(s, "p1", src, { type: "destroy", count: 1 })
    assert(s.players.p2.field.spirits.includes(target) && s.players.p2.hand.includes("BS01-086"), "前提: 制限が無ければ手元を手札に戻して無効")

    const s2 = game("direct-tegamoto-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    const target2 = put(s2, "p2", "BS47-045", 1)
    s2.players.p2.tegamoto = ["BS01-086"]
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1 })
    assert(!s2.players.p2.field.spirits.includes(target2) && s2.players.p2.tegamoto.includes("BS01-086") && s2.players.p2.hand.length === 0, "制限中は払えず破壊される")
}

console.log("=== 7. 直接経路：デッキ破棄の割り込み手札加え（mill intercept）／破棄された自身の手札戻り ===")
{
    const s = game("direct-mill-intercept")
    const src = put(s, "p1", VANILLA, 1)
    s.players.p2.deck = ["CB02-069", VANILLA, VANILLA] // グレイソード：破棄される代わりに手札へ
    resolveAction(s, "p1", src, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(s.players.p2.hand.includes("CB02-069"), "前提: 制限が無ければ手札に加わる")

    const s2 = game("direct-mill-intercept-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    s2.players.p2.deck = ["CB02-069", VANILLA, VANILLA]
    resolveAction(s2, "p1", src2, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(s2.players.p2.hand.length === 0 && s2.players.p2.trashCards.includes("CB02-069"), "制限中は加えられず破棄される")

    const s3 = game("direct-mill-return")
    const src3 = put(s3, "p1", VANILLA, 1)
    s3.players.p2.deck = ["BS25-080", VANILLA] // パワーダウン：破棄されたとき手札に戻る
    resolveAction(s3, "p1", src3, { type: "discard", from: "deck", side: "opponent", count: 1 })
    assert(s3.players.p2.hand.includes("BS25-080"), "前提: 制限が無ければ手札に戻る")

    const s4 = game("direct-mill-return-blocked")
    restrict(s4)
    const src4 = put(s4, "p1", VANILLA, 1)
    s4.players.p2.deck = ["BS25-080", VANILLA]
    resolveAction(s4, "p1", src4, { type: "discard", from: "deck", side: "opponent", count: 1 })
    assert(s4.players.p2.hand.length === 0 && s4.players.p2.trashCards.includes("BS25-080"), "制限中はトラッシュに残る")
}

console.log("=== 8. 直接経路：トラッシュの自身効果で手札に戻る（名前召喚時） ===")
{
    // BS23-005：トラッシュにあるとき、カード名に「シャイニング・ドラゴン」を含む自分のスピリットが召喚されたら手札に戻る
    const s = game("direct-trash-return")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.trashCards = ["BS23-005"]
    s.players.p2.hand = ["SD10-X01"] // 輝龍シャイニング・ドラゴン
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "シャイニング・ドラゴン召喚")
    assert(s.players.p2.hand.includes("BS23-005"), "前提: 制限が無ければトラッシュから手札に戻る")

    const s2 = game("direct-trash-return-blocked")
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    restrict(s2)
    s2.players.p2.trashCards = ["BS23-005"]
    s2.players.p2.hand = ["SD10-X01"]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "シャイニング・ドラゴン召喚")
    assert(!s2.players.p2.hand.includes("BS23-005") && s2.players.p2.trashCards.includes("BS23-005"), "制限中はトラッシュに残る")
}

console.log("=== 9. 直接経路：ライフ減少時のオープン加え（lifeGate） ===")
{
    // BS43-086 Lv2：ライフが減るときデッキ上1枚をオープンし、黄マジックなら減らない。カードは手札へ
    const s = game("direct-lifegate")
    const src = put(s, "p1", VANILLA, 1)
    put(s, "p2", "BS43-086", 2)
    s.players.p2.deck = [UTA, VANILLA]
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 5 && s.players.p2.hand.includes(UTA), "前提: 制限が無ければライフを守って手札に加わる")

    const s2 = game("direct-lifegate-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", "BS43-086", 2)
    s2.players.p2.deck = [UTA, VANILLA]
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.players.p2.life === 5 && s2.players.p2.hand.length === 0 && s2.players.p2.trashCards.includes(UTA), "制限中も判定は成立し、カードは破棄される（Q12304の読み）")
}

console.log("=== 10. 直接経路：トラッシュ回収（キーワードスピリット破壊時／自分のバースト発動時） ===")
{
    // P14-X05：トラッシュにあるとき、自分の【連鎖】スピリットが相手によって破壊されたら手札に戻る
    const s = game("direct-trash-kw")
    const src = put(s, "p1", VANILLA, 1)
    put(s, "p2", "BS19-006", 1) // ケファレダガー（連鎖）
    s.players.p2.trashCards = ["P14-X05"]
    resolveAction(s, "p1", src, { type: "destroy", count: 1 })
    assert(s.players.p2.hand.includes("P14-X05"), "前提: 制限が無ければ手札に戻る")

    const s2 = game("direct-trash-kw-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", "BS19-006", 1)
    s2.players.p2.trashCards = ["P14-X05"]
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1 })
    assert(!s2.players.p2.hand.includes("P14-X05") && s2.players.p2.trashCards.includes("P14-X05"), "制限中はトラッシュに残る")

    // BSC15-003：トラッシュにあるとき、自分のバーストが発動したら手札に戻る
    const s3 = game("direct-trash-burst")
    s3.phase = "attack"
    const atk = put(s3, "p1", VANILLA, 1)
    s3.players.p2.trashCards = ["BSC15-003"]
    placeBurst(s3, "p2", "BS15-076") // 妖華吸血爪（ライフ減少時2ドロー）
    assert(act(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s3, "p2") === null, "ライフで受ける")
    assert(s3.players.p2.hand.includes("BSC15-003"), "前提: バースト発動でトラッシュから手札に戻る")

    const s4 = game("direct-trash-burst-blocked")
    restrict(s4)
    s4.phase = "attack"
    const atk4 = put(s4, "p1", VANILLA, 1)
    s4.players.p2.trashCards = ["BSC15-003"]
    placeBurst(s4, "p2", "BS15-076")
    assert(act(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s4, "p2") === null, "ライフで受ける")
    assert(!s4.players.p2.hand.includes("BSC15-003") && s4.players.p2.trashCards.includes("BSC15-003"), "制限中はトラッシュに残る")
}

console.log("=== 11. 直接経路：破壊の手札振り替え（SD34-011）／分身の元カード手札（BS33-028） ===")
{
    const s = game("direct-redirect-hand")
    const src = put(s, "p1", VANILLA, 1)
    put(s, "p2", "SD34-011", 2) // 紫水晶の古宮殿 Lv2
    const victim = put(s, "p2", "BS15-X04", 1) // 相手による破壊時効果を持つ
    resolveAction(s, "p1", src, { type: "destroy", count: 1 })
    assert(!s.players.p2.field.spirits.includes(victim) && s.players.p2.hand.includes("BS15-X04") && !s.players.p2.trashCards.includes("BS15-X04"), "前提: 破壊時効果を発揮して手札に戻る")

    const s2 = game("direct-redirect-hand-blocked")
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", "SD34-011", 2)
    const victim2 = put(s2, "p2", "BS15-X04", 1)
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1 })
    assert(!s2.players.p2.field.spirits.includes(victim2) && !s2.players.p2.hand.includes("BS15-X04") && s2.players.p2.trashCards.includes("BS15-X04"), "制限中は通常どおりトラッシュへ")

    // 分身：BS33-028 Lv2（ソウルコアあり）のもとで分身が破壊されたら元のカードが手札へ
    for (const blocked of [false, true]) {
        const s3 = game(blocked ? "direct-bunshin-blocked" : "direct-bunshin", true)
        if (blocked) restrict(s3)
        const src3 = put(s3, "p1", VANILLA, 1)
        const yoroi = put(s3, "p2", "BS33-028", 3)
        enableSoulCore(s3)
        s3.players.p2.soulCore = { zone: "instance", instanceId: yoroi.instanceId }
        yoroi.soulCoreOn = true
        const bunshin = put(s3, "p2", VANILLA, 1)
        bunshin.bunshinOf = VANILLA
        refreshLevelAsOverrides(s3)
        resolveAction(s3, "p1", src3, { type: "destroy", count: 1 })
        if (s3.pendingChoice?.kind === "target") {
            assert(act(s3, s3.pendingChoice.pid, { type: "resolveChoice", instanceId: bunshin.instanceId }) === null, "分身を対象に選ぶ")
        }
        assert(!s3.players.p2.field.spirits.includes(bunshin), "前提: 分身が破壊された")
        if (blocked) {
            assert(s3.players.p2.hand.length === 0 && s3.players.p2.trashCards.includes(VANILLA), "制限中は元のカードがトラッシュへ")
        } else {
            assert(s3.players.p2.hand.includes(VANILLA), "前提: 元のカードが手札に加わる")
        }
    }
}

console.log("=== 12. X04召喚時：黄1色創界神のコアを払った分だけ繰り返す（非対話の自動選択） ===")
{
    // 払える・除去先が十分：3個払って合計8個
    const s = game("x04-auto")
    const gw = put(s, "p1", GW_YELLOW, 3)
    const a = put(s, "p2", VANILLA, 5)
    const b = put(s, "p2", VANILLA, 5)
    s.players.p1.hand = [X04]
    const reserveBefore = s.players.p2.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(gw.cores === 0 && a.cores + b.cores === 2 && s.players.p2.reserve === reserveBefore + 8, `3個払って合計8個をリザーブへ（gw=${gw.cores} 残=${a.cores + b.cores}）`)

    // 除去先が基本分だけ：払わない
    const s2 = game("x04-auto-no-waste")
    const gw2 = put(s2, "p1", GW_YELLOW, 3)
    const c = put(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [X04]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(gw2.cores === 3 && c.cores === 0, "有用でない分は払わない（非対話の読み）")

    // 黄1色でない創界神では払えない（6色）
    const s3 = game("x04-not-yellow-only")
    const gw3 = put(s3, "p1", "BS46-XX02", 3) // 創界神アンターク（6色）
    const d = put(s3, "p2", VANILLA, 5)
    s3.players.p1.hand = [X04]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(gw3.cores === 3 && d.cores === 3, "黄1色でない創界神では基本の2個だけ（Q12306）")

    // 対象がいない：宣言も支払いもしない
    const s4 = game("x04-no-target")
    const gw4 = put(s4, "p1", GW_YELLOW, 3)
    s4.players.p1.hand = [X04]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(gw4.cores === 3 && s4.pendingChoice === null, "対象なしでは払わない（読み）")
}

// 対話の選択を答え続ける。宣言 option は declare を選び、対象は先頭候補
function answerX04(s: GameState, declare: string): string[] {
    const seen: string[] = []
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        seen.push(`${pc.kind}:${pc.prompt}|${(pc.options ?? []).join("/")}`)
        if (pc.kind === "option") {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options?.includes(declare) ? declare : (pc.options?.[0] ?? "") })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
    return seen
}

console.log("=== 13. X04召喚時（対話）：宣言0個／1個／同じスピリットへ繰り返し指定（Q12305・Q12307） ===")
{
    const s = game("x04-declare0", true)
    const gw = put(s, "p1", GW_YELLOW, 3)
    const a = put(s, "p2", VANILLA, 5)
    s.players.p1.hand = [X04]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options ?? []).includes("0個") && (s.pendingChoice.options ?? []).includes("3個"), `支払い個数を宣言する（${s.pendingChoice?.options}）`)
    answerX04(s, "0個")
    assert(s.pendingChoice === null && gw.cores === 3 && a.cores === 3, "0個宣言では基本の2個だけ")

    const s2 = game("x04-declare1", true)
    const gw2 = put(s2, "p1", GW_YELLOW, 3)
    const b = put(s2, "p2", VANILLA, 6)
    s2.players.p1.hand = [X04]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    answerX04(s2, "1個")
    assert(s2.pendingChoice === null && gw2.cores === 2 && b.cores === 2, `1個払って合計4個を同じスピリットから（gw=${gw2.cores} b=${b.cores}）`)

    // 支払い元が2つの黄創界神に分かれる
    const s3 = game("x04-pay-sources", true)
    const gwA = put(s3, "p1", GW_YELLOW, 2)
    const gwB = put(s3, "p1", GW_YELLOW, 2)
    const c = put(s3, "p2", VANILLA, 8)
    s3.players.p1.hand = [X04]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    answerX04(s3, "3個")
    assert(s3.pendingChoice === null && gwA.cores + gwB.cores === 1 && c.cores === 0, `3個を2つの創界神から払って合計8個（gw=${gwA.cores}+${gwB.cores} c=${c.cores}）`)

    // 【強化】（BS19-017 Lv2）の+1は発揮のたびに乗る：（2+1）×2＝6個（Q12307「複数発揮する」）
    const s4 = game("x04-kyoka", true)
    const gw4 = put(s4, "p1", GW_YELLOW, 3)
    put(s4, "p1", "BS19-017", 3)
    const d = put(s4, "p2", VANILLA, 8)
    s4.players.p1.hand = [X04]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    answerX04(s4, "1個")
    assert(s4.pendingChoice === null && gw4.cores === 2 && d.cores === 2, `強化ありで1個払うと合計6個（gw=${gw4.cores} d=${d.cores}）`)
}

console.log("=== 14. X04 Lv2-3『自分のターン』：冬の装いが相手の効果で場を離れたら相手ライフのコア1個をボイドへ ===")
{
    // 相手の効果を対象指定つきで解決する（X04自身も冬の装いなので対象を明示する）
    function opponentEffect(s: GameState, target: CardInstance, action: never): void {
        const src = put(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", src, action)
        for (let i = 0; i < 8 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "target" && pc.candidates.includes(target.instanceId)) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: target.instanceId })
            } else if (pc.kind === "option") {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            } else if (pc.candidates.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            } else {
                act(s, pc.pid, { type: "resolveChoice" })
            }
        }
    }
    const destroy = { type: "destroy", count: 1 } as never

    // 破壊
    const s = game("x04-leave-destroy", true)
    put(s, "p1", X04, 2) // Lv2
    const fuyu = put(s, "p1", FUYU, 1)
    opponentEffect(s, fuyu, destroy)
    assert(!s.players.p1.field.spirits.includes(fuyu), "前提: 冬の装いが破壊された")
    assert(s.players.p2.life === 4, `破壊で相手ライフのコア1個がボイドへ（life=${s.players.p2.life}）`)

    // 手札に戻される（Q12308）
    const s2 = game("x04-leave-return", true)
    put(s2, "p1", X04, 2)
    const fuyu2 = put(s2, "p1", FUYU, 1)
    opponentEffect(s2, fuyu2, { type: "return", to: "hand", count: 1 } as never)
    assert(s2.players.p1.hand.includes(FUYU) && s2.players.p2.life === 4, "手札に戻されても発揮する")

    // デッキに戻される（Q12308）
    const s2b = game("x04-leave-deck", true)
    put(s2b, "p1", X04, 2)
    const fuyu2b = put(s2b, "p1", FUYU, 1)
    opponentEffect(s2b, fuyu2b, { type: "return", to: "deckBottom", count: 1 } as never)
    assert(!s2b.players.p1.field.spirits.includes(fuyu2b) && s2b.players.p2.life === 4, "デッキに戻されても発揮する")

    // 消滅（コア除去で0個）
    const s3 = game("x04-leave-vanish", true)
    put(s3, "p1", X04, 2)
    const fuyu3 = put(s3, "p1", FUYU, 1)
    opponentEffect(s3, fuyu3, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 } as never)
    assert(!s3.players.p1.field.spirits.includes(fuyu3), "前提: 消滅した")
    assert(s3.players.p2.life === 4, `消滅でも発揮する（life=${s3.players.p2.life}）`)

    // 相手ターンでは発揮しない
    const s4 = game("x04-leave-opp-turn", true)
    s4.turnPlayer = "p2"
    s4.priorityPlayer = "p2"
    put(s4, "p1", X04, 2)
    const fuyu4 = put(s4, "p1", FUYU, 1)
    opponentEffect(s4, fuyu4, destroy)
    assert(!s4.players.p1.field.spirits.includes(fuyu4) && s4.players.p2.life === 5, "相手ターンでは発揮しない")

    // Lv1では発揮しない
    const s5 = game("x04-leave-lv1", true)
    put(s5, "p1", X04, 1)
    const fuyu5 = put(s5, "p1", FUYU, 1)
    opponentEffect(s5, fuyu5, destroy)
    assert(!s5.players.p1.field.spirits.includes(fuyu5) && s5.players.p2.life === 5, "Lv1では発揮しない")

    // 冬の装いでないスピリットでは発揮しない
    const s6 = game("x04-leave-not-fuyu", true)
    put(s6, "p1", X04, 2)
    const van6 = put(s6, "p1", VANILLA, 1)
    opponentEffect(s6, van6, destroy)
    assert(!s6.players.p1.field.spirits.includes(van6) && s6.players.p2.life === 5, "冬の装いでなければ発揮しない")

    // Q12309：相手ライフがソウルコアだけならボイドに置けない
    const s7 = game("x04-leave-soul-life", true)
    put(s7, "p1", X04, 2)
    const fuyu7 = put(s7, "p1", FUYU, 1)
    s7.players.p2.life = 1
    enableSoulCore(s7)
    s7.players.p2.soulCore = { zone: "life" }
    opponentEffect(s7, fuyu7, destroy)
    assert(!s7.players.p1.field.spirits.includes(fuyu7), "前提: 破壊された")
    assert(s7.players.p2.life === 1 && s7.players.p2.soulCore?.zone === "life", "Q12309: ライフのソウルコアはボイドに置けない")
}

console.log("=== 15. X05召喚時：グランシエスタ1体につき相手スピリット/アルティメット1体をデッキの下へ ===")
{
    const s = game("x05-summon")
    put(s, "p1", HOST, 1)
    const a = put(s, "p2", VANILLA, 2)
    const b = put(s, "p2", VANILLA, 2)
    const c = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [X05]
    const deckBefore = s.players.p2.deck.length
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X05召喚")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.deck.length === deckBefore + 2, "グランシエスタ2体（HOST＋X05自身）で2体がデッキの下へ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻った")
    void a; void b; void c
}

console.log("=== 16. X05《神煌臨》：ソウルコアをトラッシュ／創界神コアをスピリットへ。煌臨時も戻す ===")
{
    // ソウルコア経路
    const s = game("x05-kourin-soul", true)
    enableSoulCore(s)
    const host = put(s, "p1", HOST, 1)
    const victim = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [X05]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "HOSTアタック")
    if (s.priorityPlayer === "p1") act(s, "p1", { type: "pass" })
    else act(s, "p2", { type: "pass" })
    // フラッシュで神煌臨（優先権が p1 に戻るまでパスを回す）
    for (let i = 0; i < 4 && s.priorityPlayer !== "p1"; i++) act(s, s.priorityPlayer!, { type: "pass" })
    const res = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(res === null, `神煌臨（${res}）`)
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates.includes(victim.instanceId) ? victim.instanceId : pc.candidates[0]! })
        else act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
    }
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X05), "X05が重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュに置かれた")
    assert(!s.players.p2.field.spirits.includes(victim), "煌臨時効果で相手スピリットがデッキの下へ")

    // 名前が合わない対象には重ねられない
    const s2 = game("x05-kourin-name", true)
    enableSoulCore(s2)
    const van = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [X05]
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: van.instanceId }) === null, "アタック")
    for (let i = 0; i < 4 && s2.priorityPlayer !== "p1"; i++) act(s2, s2.priorityPlayer!, { type: "pass" })
    const res2 = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: van.instanceId })
    assert(res2 !== null && s2.players.p1.hand.includes(X05), "「セイクレア・メトゥーム」を含まないスピリットには重ねられない")
}

console.log("=== 17. X05 Lv3『自分のアタックステップ』：デッキの下に戻る相手のコア合計3個はトラッシュへ ===")
{
    // 1体（5コア）：3個トラッシュ、2個リザーブ
    const s = game("x05-leaving-one")
    const x05 = put(s, "p1", X05, 4) // Lv3
    const victim = put(s, "p2", VANILLA, 5)
    s.phase = "attack"
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", x05, { type: "return", to: "deckBottom", count: 1 })
    assert(!s.players.p2.field.spirits.includes(victim), "前提: デッキの下に戻った")
    assert(s.players.p2.trashCores === 3 && s.players.p2.reserve === reserveBefore + 2, `合計3個トラッシュ・残りリザーブ（trash=${s.players.p2.trashCores}）`)

    // 同時に2体（Q12311）：合計3個のまま
    const s2 = game("x05-leaving-two")
    const x05b = put(s2, "p1", X05, 4)
    put(s2, "p2", VANILLA, 4)
    put(s2, "p2", VANILLA, 4)
    s2.phase = "attack"
    const reserve2 = s2.players.p2.reserve
    resolveAction(s2, "p1", x05b, { type: "return", to: "deckBottom", count: 2 })
    assert(s2.players.p2.field.spirits.length === 0, "前提: 2体とも戻った")
    assert(s2.players.p2.trashCores === 3 && s2.players.p2.reserve === reserve2 + 5, `Q12311: 2体でも合計3個（trash=${s2.players.p2.trashCores}）`)

    // 別の効果でもう一度（Q12313）：再度3個
    const s3 = game("x05-leaving-twice")
    const x05c = put(s3, "p1", X05, 4)
    put(s3, "p2", VANILLA, 4)
    put(s3, "p2", VANILLA, 4)
    s3.phase = "attack"
    resolveAction(s3, "p1", x05c, { type: "return", to: "deckBottom", count: 1 })
    resolveAction(s3, "p1", x05c, { type: "return", to: "deckBottom", count: 1 })
    assert(s3.players.p2.trashCores === 6, `Q12313: 効果ごとに合計3個（trash=${s3.players.p2.trashCores}）`)

    // X05が2体（Q12314）：合計6個
    const s4 = game("x05-leaving-two-copies")
    const x05d = put(s4, "p1", X05, 4)
    put(s4, "p1", X05, 4)
    put(s4, "p2", VANILLA, 8)
    s4.phase = "attack"
    resolveAction(s4, "p1", x05d, { type: "return", to: "deckBottom", count: 1 })
    assert(s4.players.p2.trashCores === 6, `Q12314: 2体で合計6個（trash=${s4.players.p2.trashCores}）`)

    // Lv2では起きない／メインステップでは起きない／手札戻しでは起きない
    const s5 = game("x05-leaving-lv2")
    const x05e = put(s5, "p1", X05, 2)
    put(s5, "p2", VANILLA, 5)
    s5.phase = "attack"
    const reserve5 = s5.players.p2.reserve
    resolveAction(s5, "p1", x05e, { type: "return", to: "deckBottom", count: 1 })
    assert(s5.players.p2.trashCores === 0 && s5.players.p2.reserve === reserve5 + 5, "Lv2では全コアがリザーブへ")

    const s6 = game("x05-leaving-main")
    const x05f = put(s6, "p1", X05, 4)
    put(s6, "p2", VANILLA, 5)
    s6.phase = "main"
    resolveAction(s6, "p1", x05f, { type: "return", to: "deckBottom", count: 1 })
    assert(s6.players.p2.trashCores === 0, "メインステップでは起きない")

    const s7 = game("x05-leaving-hand")
    const x05g = put(s7, "p1", X05, 4)
    put(s7, "p2", VANILLA, 5)
    s7.phase = "attack"
    resolveAction(s7, "p1", x05g, { type: "return", to: "hand", count: 1 })
    assert(s7.players.p2.trashCores === 0, "手札に戻るときは起きない")

    // ソウルコア（countedLast の読み）：通常コアで足りればソウルはリザーブ、足りなければソウルもトラッシュ
    const s8 = game("x05-leaving-soul-enough")
    const x05h = put(s8, "p1", X05, 4)
    const v8 = put(s8, "p2", VANILLA, 4)
    enableSoulCore(s8)
    s8.players.p2.soulCore = { zone: "instance", instanceId: v8.instanceId }
    v8.soulCoreOn = true
    s8.phase = "attack"
    resolveAction(s8, "p1", x05h, { type: "return", to: "deckBottom", count: 1 })
    assert(s8.players.p2.trashCores === 3 && (s8.players.p2.soulCore?.zone as string) === "reserve", `通常コアで足りればソウルはリザーブ（soul=${s8.players.p2.soulCore?.zone}）`)

    const s9 = game("x05-leaving-soul-short")
    const x05i = put(s9, "p1", X05, 4)
    const v9 = put(s9, "p2", VANILLA, 2)
    enableSoulCore(s9)
    s9.players.p2.soulCore = { zone: "instance", instanceId: v9.instanceId }
    v9.soulCoreOn = true
    s9.phase = "attack"
    resolveAction(s9, "p1", x05i, { type: "return", to: "deckBottom", count: 1 })
    assert(s9.players.p2.trashCores === 2 && (s9.players.p2.soulCore?.zone as string) === "trash", `足りない分はソウルもトラッシュ（soul=${s9.players.p2.soulCore?.zone} trash=${s9.players.p2.trashCores}）`)
}

console.log("=== 18. AI評価：X04の支払い個数宣言で常に0個にならない／対話の手元無効化も塞ぐ ===")
{
    const s = game("x04-ai-choice", true)
    put(s, "p1", GW_YELLOW, 3)
    put(s, "p2", VANILLA, 8)
    s.players.p1.hand = [X04]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    // 召喚の支払い・対象選択を進めて宣言まで到達する
    for (let i = 0; i < 10 && !(s.pendingChoice?.options ?? []).includes("1個"); i++) {
        const pc = s.pendingChoice
        if (!pc) break
        if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
    }
    assert((s.pendingChoice?.options ?? []).includes("1個"), "前提: 支払い個数の宣言が出ている")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    const score = (option: string) => scoreSmartChoice(view, "p1", { type: "resolveChoice", option })
    assert(score("1個") > score("0個"), `追加除去が有用ならAIは0個より1個を高く評価する（0個=${score("0個")} 1個=${score("1個")}）`)
    assert(score("3個") > score("0個"), "3個も0個より高い")

    // 対話ありの手元→手札無効化（control.ts の決定ハンドラ）も制限中は払えない
    const s2 = game("direct-tegamoto-interactive", true)
    restrict(s2)
    const src2 = put(s2, "p1", VANILLA, 1)
    const target2 = put(s2, "p2", "BS47-045", 1)
    s2.players.p2.tegamoto = ["BS01-086"]
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1 })
    for (let i = 0; i < 8 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        const who = pc.pid
        if (pc.kind === "target") act(s2, who, { type: "resolveChoice", instanceId: pc.candidates.includes(target2.instanceId) ? target2.instanceId : pc.candidates[0]! })
        else if (pc.kind === "card") act(s2, who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else act(s2, who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
    }
    assert(!s2.players.p2.field.spirits.includes(target2) && s2.players.p2.tegamoto.includes("BS01-086") && s2.players.p2.hand.length === 0, "対話でも制限中は手元を手札に戻して無効化できない")
}
