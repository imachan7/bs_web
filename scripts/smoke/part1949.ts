// smoke パート1949（BS43 u14d：BS43-X04 闇輝石六将 機械獣神フェンリグ。keepAndReturnRest・burstEventCountAtLeast・【闇奥義・天獄】・Q7042/Q7044〜Q7058。BS43_PARTS.md §7.4）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    giveTimed,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    summary,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { ownCardsOnlyColor } from "../../shared/rules/symbols"

const X04 = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（白・コスト6・誕晶神/機獣/武装・Sバースト/【闇奥義・天獄】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const STRONG_DRAW = "SD02-017" // ストロングドロー（3枚引いて2枚破棄）
const VOUDAN = "BS40-X04" // 槍煌神機ヴォーダン（白・手札で相手の効果を受けない）
const SEA_ICE = "BS40-072" // 凍りついた海原（白ネクサス・手札保護）
const X03 = "BS43-X03" // 忍煌龍ジークフリード・児雷也（緑・Lv2-3【煌空蝉】）
const SHIELD_KONG = "BS43-038" // 機械戦隊シールドコング（白・Lv2で機獣に【重装甲：紫/白】）
const MAJIRO = "BS43-040" // シールドマジロ（白・コスト4・機獣）
const VOLCANO = "BS43-084" // 凍れる火山（白ネクサス）
const WHITE_BRAVE = "BS42-075" // 煌龍銃剣ガンズ・バルムンク-ガンモード-（白ブレイヴ・コスト6）

function mk(cardId: string, cores = 1): CardInstance {
    return createInstance(cardId, 1, cores)
}

function makeCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, cores = 2): { host: CardInstance; brave: CardInstance } {
    const host = mk(hostCardId, cores)
    const brave = mk(braveCardId, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.spirits.push(host)
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

function newGame(): GameState {
    return createGame("g1", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 10 }, p2: { [VANILLA]: 10 } })
}

function setupBurstGame(interactive = false): GameState {
    const s = newGame()
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turnPlayer = "p2"
    s.players.p1.burst = X04
    s.players.p1.reserve = 6
    s.players.p2.reserve = 10
    s.players.p2.hand = []
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    return s
}

function runKeep(s: GameState, self: CardInstance | null = null): void {
    resolveAction(
        s,
        "p1",
        self,
        { type: "keepAndReturnRest", side: "opponent", keep: 4, zones: ["hand", "tegamoto", "field"], to: "deckBottom" },
        undefined,
        ["white"],
        "spirit",
        undefined,
        undefined,
        X04,
    )
}

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard(X04)
    assert(c.name === "闇輝石六将 機械獣神フェンリグ", "名前一致")
    assert(c.type === "spirit" && c.cost === 6 && c.colors.length === 1 && c.colors[0] === "white", "白コスト6スピリット")
    assert(c.family.includes("誕晶神") && c.family.includes("機獣") && c.family.includes("武装"), "系統一致")
    assert((c.effects ?? []).length === 2, "効果2件")
}

console.log("=== 1. 4枚以下なら何も戻らない / 5枚以上なら4枚残して残りをデッキ下へ ===")
{
    // 1a: 指定できるカードがちょうど4枚（手札2 + 手元1 + スピリット1 + セットバースト1）→ すべて残る（Q7044）
    const s = setupBurstGame(false)
    s.players.p2.hand = [VANILLA, MAJIRO]
    s.players.p2.tegamoto = [VOLCANO]
    const sp = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(sp)
    s.players.p2.burst = VANILLA
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    assert(s.players.p2.hand.length === 2, "4枚以下: 手札2枚そのまま")
    assert(s.players.p2.tegamoto.length === 1, "4枚以下: 手元1枚そのまま")
    assert(s.players.p2.field.spirits.length === 1, "4枚以下: フィールド1体そのまま")
    assert(s.players.p2.burst !== null, "4枚以下: セット中バーストはそのまま")
    assert(s.players.p2.deck.length === deckBefore, "4枚以下: デッキ枚数不変")
}
{
    // 1b: 対話モードで6枚（スピリット2・手元1・手札3）から4枚指定し、残り2枚を指定順でデッキの下へ戻す + Q7046 非公開検査
    const s = setupBurstGame(true)
    const sp1 = mk(VANILLA, 1)
    const sp2 = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(sp1, sp2)
    s.players.p2.tegamoto = [VOLCANO]
    s.players.p2.hand = ["BS01-002", "BS43-040", "BS43-084"]
    s.players.p2.burst = X04
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1枚目選択待ち")
    assert(s.pendingChoice!.prompt.includes("あと 4 枚"), `プロンプト確認: ${s.pendingChoice!.prompt}`)

    // Q7046: p1 視点の viewFor の pendingChoice に相手の手札の cardId が一切含まれないこと
    const p1View = viewFor(s, { kind: "player", pid: "p1" })
    const choiceJson = JSON.stringify(p1View.pendingChoice)
    assert(!choiceJson.includes("BS01-002") && !choiceJson.includes("BS43-040") && !choiceJson.includes("BS43-084"), `Q7046: 相手手札のcardIdが漏れていないこと`)
    assert(p1View.pendingChoice?.keepZonePick?.handIndices.length === 3, "keepZonePickに手札枚数分の添字がある")

    // 1枚目: sp1、2枚目: tegamoto:0、3枚目: hand:0、4枚目: hand:2 を残す
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp1.instanceId }) === null, "1枚目 sp1 指定")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("あと 3 枚"), "あと3枚")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "tegamoto:0" }) === null, "2枚目 tegamoto:0 指定")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("あと 2 枚"), "あと2枚")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "3枚目 hand:0 指定")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("あと 1 枚"), "あと1枚")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "4枚目 hand:2 指定")

    // hand:1 (BS43-040) と sp2 (BS43-040) の2枚がまとめて1回の orderPick で順番選択される
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "手札＋フィールド2枚のまとめて順番選択待ち")
    assert(s.pendingChoice!.orderPick!.keys.length === 2, "順番選択に2枚並ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice!.orderPick!.keys }) === null, "順番決定")
    assert(s.pendingChoice === null, "選択完了")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === sp1.instanceId, "sp1 が残り sp2 が戻った")
    assert(s.players.p2.tegamoto.length === 1 && s.players.p2.tegamoto[0] === VOLCANO, "手元が残った")
    assert(s.players.p2.hand.length === 2 && s.players.p2.hand[0] === "BS01-002" && s.players.p2.hand[1] === "BS43-084", "指定した手札2枚が残った")
    assert(s.players.p2.burst !== null, "セット中バーストは戻らない")
    assert(s.players.p2.deck.length === deckBefore + 2, "2枚がデッキの下に戻った")
}
{
    // 1c: 対話モードで非フィールド2枚以上（手札2枚）を戻すとき、orderPick で自分が決めた順番通りにデッキの下へ並ぶ（Q7044）
    const s = setupBurstGame(true)
    const sp1 = mk(VANILLA, 1)
    const sp2 = mk(VANILLA, 1)
    const sp3 = mk(VANILLA, 1)
    const sp4 = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(sp1, sp2, sp3, sp4)
    s.players.p2.hand = [MAJIRO, VOLCANO] // index 0 = MAJIRO, index 1 = VOLCANO

    runKeep(s)
    for (const sp of [sp1, sp2, sp3, sp4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット4体指定")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "手札2枚の戻す順番選択待ち（Q7044）")
    assert(s.pendingChoice!.orderPick!.cardIds.includes(MAJIRO) && s.pendingChoice!.orderPick!.cardIds.includes(VOLCANO), "orderPick で手札の内容が確認できる")
    // VOLCANO (hand:1) を先に、MAJIRO (hand:0) を一番下にする
    assert(handleAction(s, "p1", { type: "resolveChoice", order: ["hand:1", "hand:0"] }) === null, "順番決定")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p2.hand.length === 0, "手札0枚")
    const len = s.players.p2.deck.length
    assert(s.players.p2.deck[len - 2] === VOLCANO && s.players.p2.deck[len - 1] === MAJIRO, "選んだ順（VOLCANO → MAJIRO）でデッキの下に並んだ")
}

console.log("=== 2. Sバースト条件（1度に2枚以上 / 6枚以上 / どちらも不成立 / 1枚ずつ2回 Q7045・Q7058） ===")
{
    // 2a: Q7045 ストロングドローで手札5枚→3ドロー2破棄（結果5枚のまま）→ 1度に2枚以上増えたので発動し戻す効果も発揮
    const s = setupBurstGame(false)
    s.players.p2.hand = [STRONG_DRAW, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚（使用で4枚→3引いて7枚→2破棄で5枚）
    s.players.p2.field.spirits.push(mk(VANILLA, 1))
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ストロングドロー使用")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X04), "Q7045: フェンリグ召喚")
    assert(s.players.p2.hand.length + s.players.p2.field.spirits.length === 4, `Q7045: 1度に3枚増えたので4枚残し発動（残り=${s.players.p2.hand.length + s.players.p2.field.spirits.length}）`)
}
{
    // 2b: 手札が1枚増えて6枚以上になった → 発動し戻す効果も発揮
    const s = setupBurstGame(false)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚 → 1ドローで6枚
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X04), "6枚以上: フェンリグ召喚")
    assert(s.players.p2.hand.length === 4, `6枚以上: 手札6枚→4枚になった（実際=${s.players.p2.hand.length}）`)
}
{
    // 2c: 手札が1枚増えて5枚以下（かつ1度に2枚以上増えていない）→ 召喚はするが戻す効果は発揮しない
    const s = setupBurstGame(false)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚 → 1ドローで5枚
    s.players.p2.field.spirits.push(mk(VANILLA, 1)) // 合計6枚だが条件不成立
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X04), "不成立時: フェンリグ自体は召喚される")
    assert(s.players.p2.hand.length === 5 && s.players.p2.field.spirits.length === 1, "不成立時: 戻す効果は発揮しない")
}
{
    // 2d: Q7058 1枚ずつ2回増えただけでは「1度に2枚以上増えた」にならない（合算しない）
    const s = setupBurstGame(false)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA] // 3枚 → 1枚ずつ2回引いて5枚
    s.players.p2.field.spirits.push(mk(VANILLA, 1))
    resolveAction(s, "p2", null, {
        type: "sequence",
        actions: [
            { type: "draw", count: 1 },
            { type: "draw", count: 1 },
        ],
    })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X04), "Q7058: フェンリグ召喚")
    assert(s.players.p2.hand.length === 5 && s.players.p2.field.spirits.length === 1, "Q7058: 1枚ずつ増えただけでは戻す効果は発揮しない")
    assert(s.log.some((l) => JSON.stringify(l).includes("手札は1度に1枚増え、いま5枚")), "戻すかどうかの理由（増えた枚数と手札の枚数）がログに出る")
}

console.log("=== 3. 合体スピリットの4パターン（Q7047） ===")
{
    // 3a: スピリットだけ指定 → スピリットが残り、ブレイヴはデッキの下へ
    const s = setupBurstGame(true)
    const { host, brave } = makeCombined(s, "p2", X04, WHITE_BRAVE, 2)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    runKeep(s)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "ホスト指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "hand:2")
    assert(s.pendingChoice === null, "完了")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === host.instanceId), "ホストは残る")
    assert(s.players.p2.field.combinedBraves.length === 0, "ブレイヴはフィールドから消えた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === WHITE_BRAVE, "ブレイヴはデッキの下へ")
    assert(brave.instanceId !== "" && (host.braveRefs ?? []).length === 0, "ホストの braveRefs も外れた")
}
{
    // 3b: ブレイヴだけ指定 → スピリットはデッキの下へ、ブレイヴはフィールドに残る（持ち主がコアを置く Q7047）
    const s = setupBurstGame(true)
    const { host, brave } = makeCombined(s, "p2", X04, WHITE_BRAVE, 2)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    runKeep(s)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: brave.instanceId }) === null, "ブレイヴ指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "hand:2")
    // ホスト離脱に伴うブレイヴ残存時のコア配置（p2 に選択が来たら応答する）
    if (s.pendingChoice !== null && s.pendingChoice.pid === "p2") {
        const opt = s.pendingChoice.options?.[0]
        if (opt !== undefined) handleAction(s, "p2", { type: "resolveChoice", option: opt })
    }
    assert(s.players.p2.field.spirits.some((i) => i.cardId === WHITE_BRAVE && i.cores >= 1), "ブレイヴがスピリット状態でフィールドに残った")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === host.instanceId), "ホストはフィールドから離れた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === X04, "ホストはデッキの下へ")
}
{
    // 3c: 両方指定 → 合体スピリットごと残る
    const s = setupBurstGame(true)
    const { host, brave } = makeCombined(s, "p2", X04, WHITE_BRAVE, 2)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    runKeep(s)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "ホスト指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: brave.instanceId }) === null, "ブレイヴ指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === host.instanceId), "ホスト残存")
    assert(s.players.p2.field.combinedBraves.some((i) => i.instanceId === brave.instanceId), "ブレイヴ合体のまま残存")
    assert(s.players.p2.hand.length === 2, "指定しなかった手札1枚が戻った")
}
{
    // 3d: 両方指定せず → 両方デッキの下へ
    const s = setupBurstGame(true)
    makeCombined(s, "p2", X04, WHITE_BRAVE, 2)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    runKeep(s)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "hand:2")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:3" }) === null, "hand:3")
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "ホスト＋合体ブレイヴ2枚のまとめて順番選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice!.orderPick!.keys }) === null, "順番決定")
    assert(s.pendingChoice === null, "完了")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.combinedBraves.length === 0, "ホストもブレイヴもデッキの下へ")
    assert(s.players.p2.deck.slice(-2).includes(WHITE_BRAVE) && s.players.p2.deck.slice(-2).includes(X04), "両方デッキの下にある")
}

console.log("=== 4. 煌臨スピリット・重装甲：白・手札保護・手札自己耐性（Q7047・Q7048・Q7050） ===")
{
    // 4a: 煌臨スピリットが指定されなかったとき、煌臨元ごとデッキの下へ（煌臨元単体は指定候補に入らない）
    const s = setupBurstGame(false)
    const kourinSp = mk(MAJIRO, 2)
    kourinSp.kourinOrigins = [VANILLA]
    s.players.p2.field.spirits.push(mk(VANILLA, 1), mk(VANILLA, 1), mk(VANILLA, 1), mk(VANILLA, 1), kourinSp)
    const deckBefore = s.players.p2.deck.length
    runKeep(s)
    assert(s.players.p2.field.spirits.length === 4, "4体残り煌臨スピリットは戻った")
    assert(s.players.p2.deck.length === deckBefore + 2, `煌臨スピリット＋煌臨元の2枚がデッキの下へ（増分=${s.players.p2.deck.length - deckBefore}）`)
}
{
    // 4b: Q7048 【重装甲：白】を持つスピリットとそれに合体したブレイヴは指定候補にも入らず戻らない
    const s = setupBurstGame(true)
    const kong = mk(SHIELD_KONG, 3) // Lv2: 機獣すべてに【重装甲：紫/白】付与（自身も機獣）
    const { host: armoredHost, brave: armoredBrave } = makeCombined(s, "p2", X04, WHITE_BRAVE, 2) // 機獣・コスト6
    const plainSp = mk(VANILLA, 1) // 機獣ではないので耐性なし
    s.players.p2.field.spirits.push(kong, plainSp)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 選択可能 = plainSp 1 + 手札5 = 6枚
    refreshLevelAsOverrides(s)

    const fenrig = mk(X04, 1)
    s.players.p1.field.spirits.push(fenrig)
    runKeep(s, fenrig)
    assert(s.pendingChoice !== null, "選択待ち")
    assert(!s.pendingChoice!.candidates.includes(armoredHost.instanceId), "Q7048: 重装甲：白の機獣は指定不可")
    assert(!s.pendingChoice!.candidates.includes(armoredBrave.instanceId), "Q7048: 重装甲：白に合体したブレイヴも指定不可")
    assert(s.pendingChoice!.candidates.includes(plainSp.instanceId), "耐性のないスピリットは指定可能")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "hand:2")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:3" }) === null, "hand:3")
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "手札＋耐性なしスピリット2枚のまとめて順番選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice!.orderPick!.keys }) === null, "順番決定")
    assert(s.pendingChoice === null, "完了")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === armoredHost.instanceId), "Q7048: 重装甲：白スピリットは残る")
    assert(s.players.p2.field.combinedBraves.some((i) => i.instanceId === armoredBrave.instanceId), "Q7048: 合体ブレイヴも残る")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === plainSp.instanceId), "耐性のないスピリットは戻った")
}
{
    // 4c: Q7048 BS40-072（手札保護）があるとき、手札は指定候補に入らず戻らない
    const s = setupBurstGame(true)
    const sea = mk(SEA_ICE, 1)
    s.players.p2.field.nexuses.push(sea)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 保護されている
    const sp1 = mk(VANILLA, 1)
    const sp2 = mk(VANILLA, 1)
    const sp3 = mk(VANILLA, 1)
    const sp4 = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(sp1, sp2, sp3, sp4) // フィールド合計5枚（スピリット4 + ネクサス1）
    const fenrig = mk(X04, 1)
    s.players.p1.field.spirits.push(fenrig)

    runKeep(s, fenrig)
    assert(s.pendingChoice !== null && (s.pendingChoice.keepZonePick?.handIndices.length ?? 0) === 0, "Q7048: 手札保護中は手札が指定候補に入らない")
    for (const sp of [sp1, sp2, sp3, sp4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット4体指定")
    }
    assert(s.players.p2.hand.length === 5, "Q7048: 手札5枚はすべて残った")
    assert(s.players.p2.field.nexuses.length === 0, "指定しなかった凍りついた海原は戻った")
}
{
    // 4d: Q7050 手札の BS40-X04（槍煌神機ヴォーダン）が指定されなかったとき、公開して手札に残る
    const s = setupBurstGame(false)
    s.players.p2.field.spirits.push(mk(VANILLA, 1), mk(VANILLA, 1), mk(VANILLA, 1), mk(VANILLA, 1))
    s.players.p2.hand = [VOUDAN, VANILLA]
    runKeep(s)
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VOUDAN, "Q7050: ヴォーダンは手札に残る")
    assert(s.log.some((line) => line.includes("槍煌神機ヴォーダン") && line.includes("公開")), "Q7050: 公開ログが出た")
}

console.log("=== 5. 【煌空蝉】（BS43-X03）との絡み（Q7042） ===")
{
    // 5a: BS43-X03 が「残すカード」に指定されたとき → 煌臨元を召喚し、フィールドで残るのはその召喚スピリットのみ（手札指定は維持）
    const s = setupBurstGame(true)
    const x03 = mk(X03, 3) // Lv2: 【煌空蝉】有効
    x03.kourinOrigins = [MAJIRO]
    const otherSp = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(x03, otherSp)
    s.players.p2.hand = [VANILLA, VOLCANO, VANILLA] // 3枚（合計5枚）
    const fenrig = mk(X04, 1)
    s.players.p1.field.spirits.push(fenrig)

    runKeep(s, fenrig)
    // x03, otherSp, hand:0, hand:1 の4枚を指定
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: x03.instanceId }) === null, "x03 指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherSp.instanceId }) === null, "otherSp 指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0 指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1 指定")

    // p2 に【煌空蝉】の使用確認が来る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "Q7042前段: p2 に【煌空蝉】確認")
    const useOpt = s.pendingChoice!.options?.find((o) => o.includes("煌空蝉") || o.includes("召喚"))
    assert(useOpt !== undefined, `【煌空蝉】選択肢あり: ${JSON.stringify(s.pendingChoice!.options)}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: useOpt! }) === null, "【煌空蝉】使用")

    // 召喚時のコア置き（p2）・フィールドの戻し順番選択（p1）があれば応答する
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        if (s.pendingChoice.orderPick !== undefined) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", order: s.pendingChoice.orderPick.keys }) === null, "戻し順番選択")
        } else if (!answerCoreLevel(s, s.pendingChoice.pid)) {
            break
        }
    }
    assert(s.pendingChoice === null, `解決完了（残=${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === MAJIRO, "Q7042前段: フィールドに残ったのは召喚した煌臨元のみ")
    assert(s.players.p2.hand.length === 2 && s.players.p2.hand[1] === VOLCANO, "Q7042前段: 手札の指定は変更されず2枚残った")
}
{
    // 5b: BS43-X03 が指定されなかったとき → 煌臨元を召喚し、フィールドからデッキの下へ戻るのはその召喚スピリットのみ（手札未指定分は戻る）
    const s = setupBurstGame(true)
    const x03 = mk(X03, 3) // Lv2: 【煌空蝉】有効
    x03.kourinOrigins = [MAJIRO]
    const otherSp = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(x03, otherSp)
    s.players.p2.hand = [VANILLA, VOLCANO, VANILLA, VANILLA, VANILLA] // 5枚（合計7枚）
    const fenrig = mk(X04, 1)
    s.players.p1.field.spirits.push(fenrig)

    runKeep(s, fenrig)
    // 手札4枚だけ指定（x03 も otherSp も指定しない）
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "hand:0")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:1" }) === null, "hand:1")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:2" }) === null, "hand:2")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:3" }) === null, "hand:3")

    // p2 に【煌空蝉】の使用確認が来る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "Q7042後段: p2 に【煌空蝉】確認")
    const useOpt = s.pendingChoice!.options?.find((o) => o.includes("煌空蝉") || o.includes("召喚"))
    assert(useOpt !== undefined, `【煌空蝉】選択肢あり: ${JSON.stringify(s.pendingChoice!.options)}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: useOpt! }) === null, "【煌空蝉】使用")

    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        if (s.pendingChoice.orderPick !== undefined) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", order: s.pendingChoice.orderPick.keys }) === null, "戻し順番選択")
        } else if (!answerCoreLevel(s, s.pendingChoice.pid)) {
            break
        }
    }
    assert(s.pendingChoice === null, `解決完了（残=${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === x03.instanceId), "Q7042後段: BS43-X03 はフィールドに残る")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === otherSp.instanceId), "Q7042後段: 他のフィールドスピリットも残る")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === MAJIRO), "Q7042後段: 召喚した煌臨元のみデッキの下へ戻った")
    assert(s.players.p2.hand.length === 4, "Q7042後段: 指定しなかった手札1枚はデッキの下へ戻った")
}

console.log("=== 6. Lv2・Lv3【闇奥義・天獄】（Q7051〜Q7057） ===")
{
    // 6a: 白のみ＆4枚以上（フェンリグ + 合体白ブレイヴ + 白ネクサス + 手元白1 = 4枚、煌臨元とバーストに赤があってもOK）→ 相手1つバウンス＆自身回復
    const s = newGame()
    s.turn = 2
    s.interactiveTargets = false
    s.phase = "attack"
    s.turnPlayer = "p1"
    const { host: fenrig } = makeCombined(s, "p1", X04, WHITE_BRAVE, 2) // Lv2 (2コア), 合体ブレイヴ込み2枚
    fenrig.kourinOrigins = [VANILLA] // 赤の煌臨元は数えない・阻害しない（Q7055）
    s.players.p1.field.nexuses.push(mk(VOLCANO, 1)) // 3枚目
    s.players.p1.tegamoto = [MAJIRO] // 4枚目
    s.players.p1.burst = VANILLA // 赤バーストは数えない・阻害しない
    const oppTarget = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(oppTarget)

    assert(ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto"], color: "white", atLeast: 4 }), "Q7054/Q7055: 合体ブレイヴ込み4枚・赤煌臨元/赤バースト無視で成立")
    assert(handleAction(s, "p1", { type: "attack", instanceId: fenrig.instanceId }) === null, "フェンリグ Lv2 アタック")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "【闇奥義・天獄】: 相手スピリットを手札に戻した")
    assert(!fenrig.isRested, "【闇奥義・天獄】: 戻したのでフェンリグが回復した")
}
{
    // 6b: Q7052 別の色としても扱うスピリットがいると不成立 / Q7053 無色は阻害しないが枚数に数えない
    const s = newGame()
    s.turn = 2
    s.interactiveTargets = false
    s.phase = "attack"
    s.turnPlayer = "p1"
    const fenrig = mk(X04, 2) // Lv2
    const whiteSp1 = mk(MAJIRO, 1)
    const whiteSp2 = mk(MAJIRO, 1)
    const whiteSp3 = mk(MAJIRO, 1)
    s.players.p1.field.spirits.push(fenrig, whiteSp1, whiteSp2, whiteSp3)
    giveTimed(s, whiteSp3, { type: "color", color: "red" }, "turn", "p1") // 赤としても扱う
    refreshLevelAsOverrides(s)
    const oppTarget = mk(VANILLA, 1)
    s.players.p2.field.spirits.push(oppTarget)

    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto"], color: "white", atLeast: 4 }), "Q7052: 赤としても扱うスピリットがいると不成立")
    assert(handleAction(s, "p1", { type: "attack", instanceId: fenrig.instanceId }) === null, "アタック")
    assert(s.players.p2.field.spirits.length === 1 && fenrig.isRested, "Q7052: 発揮せずバウンスも回復も起きない")

    // Q7053: 無色扱いのカードは阻害しないが枚数に数えない
    s.timedEffects = []
    giveTimed(s, whiteSp3, { type: "colorless" }, "turn", "p1")
    refreshLevelAsOverrides(s)
    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto"], color: "white", atLeast: 4 }), "Q7053: 無色扱いを含めて3枚では不足")
    s.players.p1.tegamoto = [MAJIRO]
    assert(ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto"], color: "white", atLeast: 4 }), "Q7053: 無色扱いがあっても他に白4枚あれば成立")
}
{
    // 6c: Lv1 では【闇奥義・天獄】は発揮しない
    const s = newGame()
    s.turn = 2
    s.interactiveTargets = false
    s.phase = "attack"
    s.turnPlayer = "p1"
    const fenrig = mk(X04, 1) // Lv1
    s.players.p1.field.spirits.push(fenrig, mk(MAJIRO, 1), mk(MAJIRO, 1), mk(MAJIRO, 1))
    s.players.p2.field.spirits.push(mk(VANILLA, 1))
    assert(handleAction(s, "p1", { type: "attack", instanceId: fenrig.instanceId }) === null, "Lv1 アタック")
    assert(s.players.p2.field.spirits.length === 1 && fenrig.isRested, "Lv1では【闇奥義・天獄】は発揮しない")
}

console.log("=== 7. まとめて1回の戻す順番選択・途中残留・同名複数・離脱時選択待ち（Q7044 レビュー修正） ===")
{
    // 7a: フィールドのスピリット（煌臨元つき）を手札・手元のカードより先（上側）に1回の選択で並べる
    const s = setupBurstGame(true)
    const keep1 = mk(VANILLA, 1)
    const keep2 = mk(VANILLA, 1)
    const keep3 = mk(VANILLA, 1)
    const keep4 = mk(VANILLA, 1)
    const retSp = mk(X04, 1)
    retSp.kourinOrigins = [STRONG_DRAW]
    s.players.p2.field.spirits.push(keep1, keep2, keep3, keep4, retSp)
    s.players.p2.hand = [MAJIRO]
    s.players.p2.tegamoto = [VOLCANO]
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    for (const sp of [keep1, keep2, keep3, keep4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "7a: 残す4体指定")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "7a: まとめて1回の順番選択待ち")
    const keys = s.pendingChoice!.orderPick!.keys
    assert(keys.length === 4, `7a: 手札・手元・フィールド・煌臨元の計4枚が1回に並ぶ（実際=${keys.length}）`)
    const spKey = `field:${retSp.instanceId}`
    const originKey = `origin:${retSp.instanceId}:0`
    assert(keys.includes(spKey) && keys.includes(originKey) && keys.includes("hand:0") && keys.includes("tegamoto:0"), "7a: 全領域の鍵が揃っている")
    // フィールドスピリット → 煌臨元 → 手札 → 手元 の順（フィールド側を手札より先・上側に置く）
    assert(handleAction(s, "p1", { type: "resolveChoice", order: [spKey, originKey, "hand:0", "tegamoto:0"] }) === null, "7a: フィールド先頭の順で決定")
    assert(s.pendingChoice === null, "7a: フィールド側や煌臨元側の追加選択待ちは出ずに完了")
    assert(s.players.p2.deck.length === deckBefore + 4, "7a: 4枚がデッキの下に加わった")
    const tail = s.players.p2.deck.slice(-4)
    assert(
        tail[0] === X04 && tail[1] === STRONG_DRAW && tail[2] === MAJIRO && tail[3] === VOLCANO,
        `7a: フィールド→煌臨元→手札→手元の順（実際=${tail.join(",")}）`,
    )
}
{
    // 7b: 戻す予定のうち1枚が「離れるとき」の残留効果で戻らなかったとき、その1枚だけ並びから抜けて残りは指定順になる
    const TOBI = "BS41-030" // 勇輝トビカミキリー（相手の効果でフィールドを離れるとき、ボイドから1コア置いて疲労状態で残る・任意）
    const s = setupBurstGame(true)
    const keep1 = mk(VANILLA, 1)
    const keep2 = mk(VANILLA, 1)
    const keep3 = mk(VANILLA, 1)
    const keep4 = mk(VANILLA, 1)
    const tobi = mk(TOBI, 1)
    const sp2 = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(keep1, keep2, keep3, keep4, tobi, sp2)
    s.players.p2.hand = [VOLCANO]
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    for (const sp of [keep1, keep2, keep3, keep4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "7b: 残す4体指定")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "7b: 3枚のまとめて順番選択待ち")
    // トビカミキリー → sp2(MAJIRO) → hand:0(VOLCANO) の順を指定
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [`field:${tobi.instanceId}`, `field:${sp2.instanceId}`, "hand:0"] }) === null,
        "7b: 順番決定",
    )
    // p2 にトビカミキリーの残留確認が来る → 残すを選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "7b: トビカミキリー残留確認")
    const stayOpt = s.pendingChoice!.options?.find((o) => o.includes("残")) ?? s.pendingChoice!.options?.[0]
    assert(stayOpt !== undefined, `7b: 残留選択肢あり（${JSON.stringify(s.pendingChoice!.options)}）`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: stayOpt! }) === null, "7b: トビカミキリーを残す")
    assert(s.pendingChoice === null, "7b: 完了")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === tobi.instanceId && i.isRested), "7b: トビカミキリーは疲労状態で場に残った")
    assert(s.players.p2.deck.length === deckBefore + 2, `7b: 戻ったのは2枚だけ（増分=${s.players.p2.deck.length - deckBefore}）`)
    const tail = s.players.p2.deck.slice(-2)
    assert(tail[0] === MAJIRO && tail[1] === VOLCANO, `7b: 残った2枚が指定順（MAJIRO → VOLCANO。実際=${tail.join(",")}）`)
}
{
    // 7c-1: 同名カードが手札とフィールドの両方にあり（さらにデッキ最下にも同名1枚）、両方戻るとき枚数と順番が一致する
    const s = setupBurstGame(true)
    const keep1 = mk(VANILLA, 1)
    const keep2 = mk(VANILLA, 1)
    const keep3 = mk(VANILLA, 1)
    const keep4 = mk(VANILLA, 1)
    const spDup = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(keep1, keep2, keep3, keep4, spDup)
    s.players.p2.hand = [MAJIRO, VOLCANO]
    s.players.p2.deck.push(MAJIRO) // 元からデッキ最下にある同名カード
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    for (const sp of [keep1, keep2, keep3, keep4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "7c-1: 残す4体指定")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "7c-1: 3枚の順番選択待ち")
    // フィールドMAJIRO → 手札VOLCANO → 手札MAJIRO
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [`field:${spDup.instanceId}`, "hand:1", "hand:0"] }) === null,
        "7c-1: 順番決定",
    )
    assert(s.pendingChoice === null, "7c-1: 完了")
    assert(s.players.p2.deck.length === deckBefore + 3, "7c-1: 3枚がデッキの下に加わった")
    const tail = s.players.p2.deck.slice(-4)
    assert(
        tail[0] === MAJIRO && tail[1] === MAJIRO && tail[2] === VOLCANO && tail[3] === MAJIRO,
        `7c-1: 元最下MAJIROを崩さず [MAJIRO, VOLCANO, MAJIRO]（実際=${tail.join(",")}）`,
    )
}
{
    // 7c-2: 同名カード（BS41-030）が手札とフィールドの両方にあり、フィールド側だけ残留して戻らないとき、手札側1枚だけ戻る
    const TOBI = "BS41-030"
    const s = setupBurstGame(true)
    const keep1 = mk(VANILLA, 1)
    const keep2 = mk(VANILLA, 1)
    const keep3 = mk(VANILLA, 1)
    const keep4 = mk(VANILLA, 1)
    const tobi = mk(TOBI, 1)
    s.players.p2.field.spirits.push(keep1, keep2, keep3, keep4, tobi)
    s.players.p2.hand = [TOBI, VOLCANO]
    s.players.p2.deck.push(TOBI) // 元からデッキ最下にある同名カード
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    for (const sp of [keep1, keep2, keep3, keep4]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "7c-2: 残す4体指定")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "7c-2: 3枚の順番選択待ち")
    // フィールドTOBI → 手札VOLCANO → 手札TOBI
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [`field:${tobi.instanceId}`, "hand:1", "hand:0"] }) === null,
        "7c-2: 順番決定",
    )
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "7c-2: トビカミキリー残留確認")
    const stayOpt = s.pendingChoice!.options?.find((o) => o.includes("残")) ?? s.pendingChoice!.options?.[0]
    assert(handleAction(s, "p2", { type: "resolveChoice", option: stayOpt! }) === null, "7c-2: フィールド側を残す")
    assert(s.pendingChoice === null, "7c-2: 完了")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === tobi.instanceId), "7c-2: フィールド側は残った")
    assert(s.players.p2.deck.length === deckBefore + 2, `7c-2: 戻ったのは手札2枚だけ（増分=${s.players.p2.deck.length - deckBefore}）`)
    const tail = s.players.p2.deck.slice(-3)
    assert(
        tail[0] === TOBI && tail[1] === VOLCANO && tail[2] === TOBI,
        `7c-2: 元最下TOBI＋手札[VOLCANO, TOBI]（実際=${tail.join(",")}）`,
    )
}
{
    // 7d: 離れるときの効果（BS38-019 ownSpiritReturned）で選択待ちがはさまっても、再開後に決めた順へ並べ直される
    const TRIGGER_SP = "BS38-019" // Lv2・アタックステップ：他の自スピリットが戻ったとき、手札から神皇/十冠を召喚できる（任意）
    const s = setupBurstGame(true)
    s.phase = "attack"
    const trigSp = mk(TRIGGER_SP, 3) // Lv2
    const keep2 = mk(VANILLA, 1)
    const keep3 = mk(VANILLA, 1)
    const retSp = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(trigSp, keep2, keep3, retSp)
    s.players.p2.hand = [TRIGGER_SP, VOLCANO] // hand:0 は十冠（残す）、hand:1 は戻す
    const deckBefore = s.players.p2.deck.length

    runKeep(s)
    for (const sp of [trigSp, keep2, keep3]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "7d: 残すスピリット指定")
    }
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "7d: 残す手札（十冠）指定")
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "7d: 2枚の順番選択待ち")
    // フィールドMAJIRO → 手札VOLCANO（フィールド側を上側にする）
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [`field:${retSp.instanceId}`, "hand:1"] }) === null,
        "7d: 順番決定",
    )
    // BS38-019 の「他の自スピリットが戻ったとき」の任意選択待ちがはさまる
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "7d: 離れるときの効果で選択待ちがはさまった")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "7d: 任意効果をスキップして再開")
    assert(s.pendingChoice === null, "7d: 再開して完了")
    assert(s.players.p2.deck.length === deckBefore + 2, "7d: 2枚がデッキの下に加わった")
    const tail = s.players.p2.deck.slice(-2)
    assert(tail[0] === MAJIRO && tail[1] === VOLCANO, `7d: 選択待ちを挟んでもフィールド→手札の順（実際=${tail.join(",")}）`)
}

summary()
