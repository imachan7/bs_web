// smoke パート1458（BS34 u10：F17 moveCards の sameName（BS34-076 神威ウィンド）＋ソウルコア関連節の動作確認）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { soulCoreInTrash } from "../../server/src/logic/soulCore"

const KAMUI_WIND = "BS34-076" // 神威ウィンド（緑・マジック・コスト3）
const NINPU_STORM = "BS34-077" // 忍風ストーム（緑・マジック・コスト4）
const CLOUD_HORSE = "BS34-064" // No.10 クラウドホース（緑・ネクサス・コスト5・Lv2コア2）
const DAIBEAT = "BS34-029" // 大地の忍ダイビート（緑・スピリット・コスト8・Sバースト）
const AOGIRI = "BS34-CP03" // 緑影の起導士アオギリ（緑・スピリット・コスト5・起導：緑）
const GORADON = "BS01-001" // ゴラドン（赤・コスト0）
const ROKUKERA = "BS01-002" // ロクケラトプス（赤・コスト1）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAMUI_WIND).name === "神威ウィンド" && getCard(KAMUI_WIND).type === "magic", "BS34-076は神威ウィンド")
    assert(getCard(NINPU_STORM).name === "忍風ストーム" && getCard(NINPU_STORM).type === "magic", "BS34-077は忍風ストーム")
    assert(getCard(CLOUD_HORSE).name === "No.10 クラウドホース" && getCard(CLOUD_HORSE).type === "nexus", "BS34-064はNo.10 クラウドホース")
    assert(getCard(DAIBEAT).name === "大地の忍ダイビート" && getCard(DAIBEAT).type === "spirit", "BS34-029は大地の忍ダイビート")
    assert(getCard(AOGIRI).name === "緑影の起導士アオギリ" && getCard(AOGIRI).type === "spirit", "BS34-CP03は緑影の起導士アオギリ")
    assert(getCard(GORADON).name === "ゴラドン" && getCard(GORADON).type === "spirit", "BS01-001はゴラドン")
    assert(getCard(ROKUKERA).name === "ロクケラトプス" && getCard(ROKUKERA).type === "spirit", "BS01-002はロクケラトプス")
    assert(getCard(ULT_DRAG).name === "アルティメット・ドラグサウルス" && getCard(ULT_DRAG).type === "ultimate", "BS24-058はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => ROKUKERA)
    s.players.p2.deck = Array.from({ length: 40 }, () => GORADON)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F17 動く（非対話）：相手のトラッシュの同名カード3枚だけをデッキの下に戻す ===")
{
    const s = game("f17-auto", false)
    s.players.p2.trashCards = [GORADON, ROKUKERA, ROKUKERA, GORADON, ROKUKERA]
    const deckBefore = s.players.p2.deck.length
    const mode2 = {
        type: "moveCards" as const,
        from: "trash" as const,
        side: "opponent" as const,
        dest: "deckBottom" as const,
        count: 3,
        upTo: true as const,
        requireCandidate: true as const,
        pick: { sameName: true as const },
    }
    resolveAction(s, "p1", null, mode2)
    assert(s.players.p2.deck.length === deckBefore + 3, "同名カード3枚が相手のデッキ下に戻る")
    assert(
        s.players.p2.deck.slice(-3).every((id) => id === ROKUKERA),
        "戻ったのは末尾のカードと同名のロクケラトプス3枚だけ",
    )
    assert(
        s.players.p2.trashCards.length === 2 && s.players.p2.trashCards.every((id) => id === GORADON),
        "異名のゴラドン2枚はトラッシュに残る",
    )
}

console.log("=== 2. F17 動く（対話）：1枚目選択後、2枚目の候補が同名カードのみに絞られる ===")
{
    const s = game("f17-interactive", true)
    s.players.p1.hand = [KAMUI_WIND]
    s.players.p2.trashCards = [GORADON, ROKUKERA, ROKUKERA]
    const deckBefore = s.players.p2.deck.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "神威ウィンドを使用できる")
    assert(s.pendingChoice?.kind === "option", "神威ウィンドのモード選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "相手のトラッシュの同名カード3枚までをデッキの下に戻す" })
    assert(s.pendingChoice?.kind === "card", "1枚目のカード選択が出る")
    assert(s.pendingChoice?.cardIndices?.length === 3, "1枚目はトラッシュの3枚すべてが候補")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(s.pendingChoice?.kind === "card", "同名の2枚目があるため続けて選択が出る")
    assert(
        s.pendingChoice?.cardIndices?.length === 1 && s.pendingChoice.cardIndices[0] === 2,
        "2枚目の候補は1枚目と同名のロクケラトプス（index 2）だけに絞られる（ゴラドン index 0 は除外）",
    )
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 2 })
    assert(s.pendingChoice === null, "同名候補が尽きて完了する")
    assert(s.players.p2.deck.length === deckBefore + 2, "ロクケラトプス2枚が相手のデッキ下に戻る")
    assert(
        s.players.p2.trashCards.length === 1 && s.players.p2.trashCards[0] === GORADON,
        "ゴラドンはトラッシュに残る",
    )
}

console.log("=== 3. F17 動く（対話・Q25470）：同名カードが1枚だけのカードを選んで1枚だけ戻せる ===")
{
    const s = game("f17-single", true)
    s.players.p1.hand = [KAMUI_WIND]
    s.players.p2.trashCards = [GORADON, ROKUKERA, ROKUKERA]
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p1", { type: "resolveChoice", option: "相手のトラッシュの同名カード3枚までをデッキの下に戻す" })
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice === null, "ゴラドンは1枚だけなのでそのまま確定する")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck.at(-1) === GORADON, "ゴラドン1枚が相手のデッキ下に戻る")
    assert(s.players.p2.trashCards.length === 2, "ロクケラトプス2枚はトラッシュに残る")
}

console.log("=== 4. F17 動かない：相手トラッシュが空かつ相手場にアルティメットのみでは使用できない ===")
{
    const s = game("f17-no-target", false)
    s.players.p1.hand = [KAMUI_WIND]
    s.players.p1.trashCards = [GORADON, GORADON] // 自分のトラッシュは対象外
    s.players.p2.trashCards = []
    put(s, "p2", ULT_DRAG, 3) // アルティメットは疲労の対象外
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "相手スピリットも相手トラッシュも無いときは神威ウィンドを使用できない")
    assert(s.players.p1.trashCards.length === 2, "自分のトラッシュのカードは動かない")
}

console.log("=== 5. ソウルコアあり（BS34-077 忍風ストーム・Q25471）：疲労対象無しでもソウルコア支払いでコア+1 ===")
{
    const s = game("storm-soul", false)
    enableSoulCore(s)
    s.players.p1.hand = [NINPU_STORM]
    const reserveBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, "ソウルコア支払いなら疲労対象無しでも忍風ストームを使用できる")
    assert(soulCoreInTrash(s.players.p1), "支払ったソウルコアがトラッシュにある")
    // コスト4払い（うちソウルコア1含む）＋ボイドからリザーブにコア1個追加 → リザーブは -4 + 1 = -3
    assert(s.players.p1.reserve === reserveBefore - 4 + 1, "ボイドからコア1個がリザーブに置かれる")
}

console.log("=== 6. ソウルコアあり（BS34-CP03 緑影の起導士アオギリ）：ソウルコア召喚で緑Sバースト発動＋1ドロー ===")
{
    const s = game("aogiri-kido", false)
    enableSoulCore(s)
    s.players.p1.hand = [AOGIRI]
    placeBurst(s, "p1", DAIBEAT)
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true, cores: 1 })
    assert(err === null, "ソウルコアを召喚コストに使ってアオギリを召喚できる")
    assert(soulCoreInTrash(s.players.p1), "支払ったソウルコアがトラッシュにある")
    assert(s.players.p1.burst === null, "セット中の緑Sバースト（ダイビート）が起導で発動した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DAIBEAT), "ダイビートがバースト効果で召喚された")
    assert(s.players.p1.hand.length === handBefore - 1 + 1, "バースト発動後に1枚ドローした")
    assert(
        s.timedEffects.some((te) => te.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstActivation")),
        "起導発動の追加効果で相手バースト発動禁止が付与された",
    )
}

console.log("=== 7. BS34-064-2 動く：自分のスピリット／リザーブのソウルコアを払って相手2体（スピリット/アルティメット）を疲労 ===")
{
    for (const fromZone of ["spirit", "reserve"] as const) {
        const s = game(`cloud-horse-ok-${fromZone}`, false)
        enableSoulCore(s)
        const nexus = createInstance(CLOUD_HORSE, s.turn, 2)
        s.players.p1.field.nexuses.push(nexus)
        const ownSp = put(s, "p1", GORADON, 2)
        if (fromZone === "spirit") {
            s.players.p1.soulCore = { zone: "instance", instanceId: ownSp.instanceId }
            ownSp.soulCoreOn = true
        } else {
            s.players.p1.soulCore = { zone: "reserve" }
        }
        const atk = put(s, "p2", GORADON, 1)
        const foeSp = put(s, "p2", ROKUKERA, 1)
        const foeUlt = put(s, "p2", ULT_DRAG, 3)
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        const err = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
        assert(err === null, `(${fromZone}) 相手スピリットがアタックできる`)
        assert(soulCoreInTrash(s.players.p1), `(${fromZone}) ソウルコアが自分のトラッシュへ置かれた`)
        assert(foeSp.isRested && foeUlt.isRested, `(${fromZone}) 相手のスピリットとアルティメットの2体が疲労した`)
    }
}

console.log("=== 8. BS34-064-2 動かない：ソウルコアがネクサス上にあるときは払えず疲労しない ===")
{
    const s = game("cloud-horse-ng-nexus", false)
    enableSoulCore(s)
    const nexus = createInstance(CLOUD_HORSE, s.turn, 2)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.soulCore = { zone: "instance", instanceId: nexus.instanceId }
    nexus.soulCoreOn = true
    refreshLevelAsOverrides(s)
    const atk = put(s, "p2", GORADON, 1)
    const foeSp = put(s, "p2", ROKUKERA, 1)
    const foeUlt = put(s, "p2", ULT_DRAG, 3)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const err = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, "相手スピリットがアタックできる")
    assert(!soulCoreInTrash(s.players.p1), "ネクサス上のソウルコアは移せずトラッシュに置かれない")
    assert(!foeSp.isRested && !foeUlt.isRested, "相手のスピリット/アルティメットは疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1458）")
