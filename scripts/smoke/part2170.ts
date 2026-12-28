// smoke パート2170（BS49 u07b：F49-19 BS49-049 鋼鉄機士アルゴス・F49-23 BS49-064 大砲の神海賊スジーパー）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ARGOS = "BS49-049" // 鋼鉄機士アルゴス（白・スピリット・コスト7）
const SUJIPER = "BS49-064" // 大砲の神海賊スジーパー（青・スピリット・コスト4）
const WHITE_CARD = "BS01-097" // 飛龍ヴァルキュリウス（白・スピリット・コスト8）
const RED_CARD = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const HAND_IMMUNE_NEXUS = "BS12-067" // 月光集める塔（白・ネクサス・手札全体耐性）
const SELF_IMMUNE_HAND = "BS40-X04" // 槍煌神機ヴォーダン（白・手札自己耐性）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ARGOS).name === "鋼鉄機士アルゴス" && getCard(ARGOS).type === "spirit" && getCard(ARGOS).colors.includes("white"), "ARGOSは鋼鉄機士アルゴス")
    assert(getCard(SUJIPER).name === "大砲の神海賊スジーパー" && getCard(SUJIPER).type === "spirit" && getCard(SUJIPER).colors.includes("blue"), "SUJIPERは大砲の神海賊スジーパー")
    assert(getCard(WHITE_CARD).name === "飛龍ヴァルキュリウス" && getCard(WHITE_CARD).colors.includes("white"), "WHITE_CARDは白")
    assert(getCard(RED_CARD).name === "ロクケラトプス" && !getCard(RED_CARD).colors.includes("white"), "RED_CARDは白でない")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(HAND_IMMUNE_NEXUS).name === "月光集める塔" && getCard(HAND_IMMUNE_NEXUS).type === "nexus", "HAND_IMMUNE_NEXUSは月光集める塔")
    assert(getCard(SELF_IMMUNE_HAND).name === "槍煌神機ヴォーダン", "SELF_IMMUNE_HANDは槍煌神機ヴォーダン")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].tegamotoFaceDown = []
        s.players[pid].trashCards = []
        s.players[pid].excludedCards = []
        s.players[pid].deck = Array.from({ length: 30 }, () => RED_CARD)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle; i++) {
        if (handleAction(s, "p2", { type: "pass" }) !== null) {
            if (handleAction(s, "p1", { type: "pass" }) !== null) break
        }
    }
}

console.log("=== 1. BS49-049-e1: 相手の効果で手元の白だけ手札に戻り、ほかの色は破棄される ===")
{
    const s = game("p2170-049-discard")
    putSpirit(s, "p1", ARGOS, 1) // Lv1
    s.players.p1.tegamoto = [WHITE_CARD, RED_CARD]
    resolveAction(s, "p2", null, { type: "discard", from: "tegamoto", side: "opponent", count: "all" })
    assert(s.players.p1.tegamoto.length === 0, "手元は空")
    assert(s.players.p1.hand.includes(WHITE_CARD), "白のカードは手札に戻る")
    assert(!s.players.p1.trashCards.includes(WHITE_CARD), "白のカードはトラッシュに行かない")
    assert(s.players.p1.trashCards.includes(RED_CARD), "白以外のカードは破棄される")
    assert(!s.players.p1.hand.includes(RED_CARD), "白以外のカードは手札に戻らない")

    // moveCards from:"tegamoto" dest:"trash" でも同じ
    const s2 = game("p2170-049-movecards-trash")
    putSpirit(s2, "p1", ARGOS, 1)
    s2.players.p1.tegamoto = [WHITE_CARD, RED_CARD]
    resolveAction(s2, "p2", null, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "trash", count: "all" })
    assert(s2.players.p1.hand.includes(WHITE_CARD) && !s2.players.p1.trashCards.includes(WHITE_CARD), "moveCards破棄でも白は手札に戻る")
    assert(s2.players.p1.trashCards.includes(RED_CARD), "moveCards破棄でも赤はトラッシュへ")
}

console.log("=== 2. BS49-049-e1: 相手の効果による除外でも白だけ手札に戻り、ほかは除外される ===")
{
    const s = game("p2170-049-exclude")
    putSpirit(s, "p1", ARGOS, 1)
    s.players.p1.tegamoto = [WHITE_CARD, RED_CARD]
    resolveAction(s, "p2", null, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "excluded", count: "all" })
    assert(s.players.p1.tegamoto.length === 0, "手元は空")
    assert(s.players.p1.hand.includes(WHITE_CARD) && !s.players.p1.excludedCards.includes(WHITE_CARD), "白は除外されず手札に戻る")
    assert(s.players.p1.excludedCards.includes(RED_CARD), "赤は除外される")

    // alsoFrom:"tegamotoFaceDown" dest:"excluded" 経路でも表向き白は手札に戻る
    const s2 = game("p2170-049-exclude-fd-path")
    putSpirit(s2, "p1", ARGOS, 1)
    s2.players.p1.tegamoto = [WHITE_CARD]
    resolveAction(s2, "p2", null, { type: "moveCards", from: "tegamoto", alsoFrom: "tegamotoFaceDown", side: "opponent", dest: "excluded", count: 1 })
    assert(s2.players.p1.hand.includes(WHITE_CARD) && !s2.players.p1.excludedCards.includes(WHITE_CARD), "手元/裏向き除外経路でも表向き白は手札に戻る")
}

console.log("=== 3. BS49-049-e1: 自分の効果では戻らない ===")
{
    const s = game("p2170-049-own")
    putSpirit(s, "p1", ARGOS, 1)
    s.players.p1.tegamoto = [WHITE_CARD]
    resolveAction(s, "p1", null, { type: "discard", from: "tegamoto", side: "own", count: "all" })
    assert(s.players.p1.trashCards.includes(WHITE_CARD) && s.players.p1.hand.length === 0, "自分の効果による破棄では戻らずトラッシュへ")

    const s2 = game("p2170-049-own-exclude")
    putSpirit(s2, "p1", ARGOS, 1)
    s2.players.p1.tegamoto = [WHITE_CARD]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "tegamoto", dest: "excluded", count: "all" })
    assert(s2.players.p1.excludedCards.includes(WHITE_CARD) && s2.players.p1.hand.length === 0, "自分の効果による除外では戻らず除外へ")
}

console.log("=== 4. BS49-049-e1: 裏向きの手元カードは色が無いので戻らない ===")
{
    const s = game("p2170-049-facedown-discard")
    putSpirit(s, "p1", ARGOS, 1)
    s.players.p1.tegamotoFaceDown = [WHITE_CARD]
    resolveAction(s, "p2", null, { type: "discard", from: "tegamoto", side: "opponent", count: "all" })
    assert(s.players.p1.trashCards.includes(WHITE_CARD) && s.players.p1.hand.length === 0, "裏向きは破棄されても手札に戻らない")

    const s2 = game("p2170-049-facedown-exclude")
    putSpirit(s2, "p1", ARGOS, 1)
    s2.players.p1.tegamotoFaceDown = [WHITE_CARD]
    resolveAction(s2, "p2", null, { type: "moveCards", from: "tegamoto", alsoFrom: "tegamotoFaceDown", side: "opponent", dest: "excluded", count: 1 })
    assert(s2.players.p1.excludedCards.includes(WHITE_CARD) && s2.players.p1.hand.length === 0, "裏向きは除外されても手札に戻らない")
}

console.log("=== 5. BS49-049-e2: Lv2アタック時に相手ネクサス1つをデッキの下に戻す（Lv1は不可） ===")
{
    const s1 = game("p2170-049-e2-lv1")
    const argos1 = putSpirit(s1, "p1", ARGOS, 1) // Lv1
    putNexus(s1, "p2", NEXUS, 0)
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: argos1.instanceId }) === null, "Lv1アタックできる")
    assert(s1.players.p2.field.nexuses.length === 1, "Lv1ではネクサスを戻さない")

    const s2 = game("p2170-049-e2-lv2")
    const argos2 = putSpirit(s2, "p1", ARGOS, 3) // Lv2
    putNexus(s2, "p2", NEXUS, 0)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: argos2.instanceId }) === null, "Lv2アタックできる")
    assert(s2.players.p2.field.nexuses.length === 0, "Lv2で相手ネクサスが場から離れた")
    assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === NEXUS, "戻したネクサスが相手デッキの一番下にある")
}

console.log("=== 6. BS49-064-e1a: 合計5枚では使えない・6枚で使える ===")
{
    // 5枚（対話あり：確認すら出ない）
    const s5 = game("p2170-064-5cards", true)
    const sp5 = putSpirit(s5, "p1", SUJIPER, 1)
    s5.players.p2.hand = [RED_CARD, RED_CARD, RED_CARD]
    s5.players.p2.tegamoto = [RED_CARD, RED_CARD]
    s5.phase = "attack"
    assert(handleAction(s5, "p1", { type: "attack", instanceId: sp5.instanceId }) === null, "5枚時にアタックできる")
    assert(s5.pendingChoice === null, "合計5枚では発動確認が出ない")
    assert(s5.players.p2.hand.length === 3 && s5.players.p2.tegamoto.length === 2, "合計5枚では破棄されない")

    // 6枚（非対話：全破棄して相手が3枚ドロー）
    const s6 = game("p2170-064-6cards", false)
    const sp6 = putSpirit(s6, "p1", SUJIPER, 1)
    s6.players.p2.hand = [RED_CARD, RED_CARD, RED_CARD, RED_CARD]
    s6.players.p2.tegamoto = [RED_CARD, RED_CARD]
    s6.phase = "attack"
    assert(handleAction(s6, "p1", { type: "attack", instanceId: sp6.instanceId }) === null, "6枚時にアタックできる")
    assert(s6.players.p2.tegamoto.length === 0, "手元はすべて破棄された")
    assert(s6.players.p2.trashCards.length === 8, `手札4+手元2+デッキ破棄2＝8枚がトラッシュ（実際 ${s6.players.p2.trashCards.length}）`)
    assert(s6.players.p2.hand.length === 3, `全破棄後に相手が3枚ドローした（実際 ${s6.players.p2.hand.length}）`)
}

console.log("=== 7. BS49-064-e1a: 対話ありで発動を断れる ===")
{
    const s = game("p2170-064-decline", true)
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    s.players.p2.hand = [RED_CARD, RED_CARD, RED_CARD, RED_CARD, RED_CARD, RED_CARD]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    // アタック時効果が2つあるので e1a を選ぶか、直接確認が出る
    if (s.pendingChoice && s.pendingChoice.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("大砲の神海賊スジーパー"))) {
        // 複数誘発の順番選択が出た場合は先頭（e1a）を選ぶ
        const idx = s.pendingChoice.options.findIndex((o) => o.includes("アタック/ブロック時"))
        const opt = idx >= 0 ? s.pendingChoice.options[idx]! : s.pendingChoice.options[0]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opt }) === null, "誘発順を選べる")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "p1 に発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "p1 が発動を断れる")
    assert(s.players.p2.hand.length === 6, "断ったので相手の手札は破棄されない")
    assert(s.players.p2.trashCards.length === 2, "e2 のデッキ2枚破棄だけは解決される")
}

console.log("=== 8. BS49-064-e1a: Q7828 手札6・手元0＋手札全体耐性 → 対象0枚で不成立 ===")
{
    const s = game("p2170-064-q7828")
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    putNexus(s, "p2", HAND_IMMUNE_NEXUS, 0)
    s.players.p2.hand = Array.from({ length: 6 }, () => RED_CARD)
    s.players.p2.tegamoto = []
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    assert(s.players.p2.hand.length === 6, "Q7828: 手札は耐性で残り、3ドローも起きない（6枚のまま）")
    assert(s.players.p2.trashCards.length === 2, "Q7828: トラッシュは e2 のデッキ破棄2枚のみ")
}

console.log("=== 9. BS49-064-e1a: Q7829 手札4・手元2＋手札全体耐性 → 手元2枚全破棄で成立、相手3ドロー ===")
{
    const s = game("p2170-064-q7829")
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    putNexus(s, "p2", HAND_IMMUNE_NEXUS, 0)
    s.players.p2.hand = Array.from({ length: 4 }, () => RED_CARD)
    s.players.p2.tegamoto = [RED_CARD, RED_CARD]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    assert(s.players.p2.tegamoto.length === 0, "Q7829: 対象の手元2枚はすべて破棄された")
    assert(s.players.p2.hand.length === 7, `Q7829: 手札4枚残り＋3ドロー＝7枚（実際 ${s.players.p2.hand.length}）`)
}

console.log("=== 10. BS49-064-e1a: Q7830 手札6枚のうち1枚が個別耐性 → 他5枚は破棄するが不成立 ===")
{
    const s = game("p2170-064-q7830")
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    s.players.p2.hand = [SELF_IMMUNE_HAND, RED_CARD, RED_CARD, RED_CARD, RED_CARD, RED_CARD]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === SELF_IMMUNE_HAND, "Q7830: 個別耐性カード1枚だけ残り、3ドローは起きない")
    assert(s.players.p2.trashCards.length === 7, `Q7830: 手札5枚破棄＋e2デッキ2枚破棄＝7枚（実際 ${s.players.p2.trashCards.length}）`)
}

console.log("=== 11. BS49-064-e1a: Q7827 対話ありで相手が3ドローを断れる ===")
{
    const s = game("p2170-064-q7827", true)
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    s.players.p2.hand = Array.from({ length: 6 }, () => RED_CARD)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    if (s.pendingChoice && s.pendingChoice.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("アタック/ブロック時"))) {
        const opt = s.pendingChoice.options.find((o) => o.includes("アタック/ブロック時"))!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opt }) === null, "e1aを先に選ぶ")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "破棄の発動確認は p1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "p1 が破棄を発動する")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "Q7827: 3ドローの確認は相手（p2）に出る")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "Q7827: 相手（p2）がドローを断れる")
    assert(s.players.p2.hand.length === 0, "相手が断ったので0枚のまま")
}

console.log("=== 12. BS49-064-e1b（ブロック時）と BS49-064-e2（アタック時シンボル0） ===")
{
    // アタック時 e2：相手デッキ2枚破棄＋このバトルの間シンボル0（ライフが減らない）
    const sa = game("p2170-064-e2-attack")
    const spA = putSpirit(sa, "p1", SUJIPER, 1)
    sa.phase = "attack"
    assert(handleAction(sa, "p1", { type: "attack", instanceId: spA.instanceId }) === null, "アタック宣言できる")
    assert(sa.players.p2.trashCards.length === 2, "e2: アタック時に相手デッキを上から2枚破棄した")
    closeFlash(sa)
    assert(handleAction(sa, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sa.players.p2.life === 5, `e2: バトル中シンボル0のためライフが減らない（実際 ${sa.players.p2.life}）`)

    // ブロック時 e1b：ブロック時に合計6枚以上の相手手札/手元を全破棄し、e2（アタック時限定）は動かない
    const sb = game("p2170-064-e1b-block")
    const atk = putSpirit(sb, "p1", RED_CARD, 1)
    const blk = putSpirit(sb, "p2", SUJIPER, 1)
    sb.players.p1.hand = Array.from({ length: 4 }, () => RED_CARD)
    sb.players.p1.tegamoto = [RED_CARD, RED_CARD]
    const p1DeckBefore = sb.players.p1.deck.length
    sb.phase = "attack"
    assert(handleAction(sb, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1 がアタック宣言")
    closeFlash(sb)
    assert(handleAction(sb, "p2", { type: "block", instanceId: blk.instanceId }) === null, "p2 のスジーパーがブロック宣言")
    assert(sb.players.p1.tegamoto.length === 0, "e1b: ブロック時に相手手元が破棄された")
    assert(sb.players.p1.trashCards.length === 6, `e1b: 手札4+手元2＝6枚破棄（e2のデッキ破棄は起きない。実際 ${sb.players.p1.trashCards.length}）`)
    assert(sb.players.p1.hand.length === 3, "e1b: 相手（p1）が3枚ドローした")
    assert(sb.players.p1.deck.length === p1DeckBefore - 3, "e2 はブロック時に発火しない（デッキ減はドロー3枚分のみ）")
}

console.log("=== 13. BS49-049-e1 × BS49-064-e1a: 手元の白カードが手札に戻ると対象全破棄は不成立 ===")
{
    const s = game("p2170-049-x-064")
    const sp = putSpirit(s, "p1", SUJIPER, 1)
    putSpirit(s, "p2", ARGOS, 1)
    s.players.p2.hand = [RED_CARD, RED_CARD, RED_CARD, RED_CARD]
    s.players.p2.tegamoto = [WHITE_CARD, RED_CARD]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言できる")
    assert(s.players.p2.tegamoto.length === 0, "手元は空")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === WHITE_CARD, "白カード1枚だけ手札に戻り、破棄できなかったため3ドローは不成立")
    assert(s.players.p2.trashCards.length === 7, `手札4+赤手元1+e2デッキ2＝7枚がトラッシュ（実際 ${s.players.p2.trashCards.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2170）")
