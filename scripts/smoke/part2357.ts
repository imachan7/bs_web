// smoke パート2357（#2463：別の名前としても扱うカードを、名前を見る残りの箇所でも条件に当てる）
import { assert, createGame, createInstance, destroySpirit, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { payAssistCandidates } from "../../shared/rules/activation"
import { cardMatchesSummonPick } from "../../shared/rules/level"
import { summonPayOffOptions } from "../../shared/summonPayOff"
import { summonFromHandFreeCandidateMatches as candidateMatchesShared } from "../../shared/rules/summonGate"
import { summonFromHandFreeCandidateMatches as candidateMatchesServer } from "../../server/src/logic/summon"
import { uncountedBraves } from "../../shared/rules/braveExtraCombine"
import { matchesBraveHostStatic } from "../../server/src/ai/strategy"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ZEPANDON = "CB01-015" // 合体魔王獣ゼッパンドン（「ゼットン」としても扱う）
const BASE = "BSC24-042" // 科学特捜隊基地（「ゼットン」等を召喚するとき疲労で1コスト肩代わり）
const SEVEN = "CB01-042" // ウルトラセブン（「ウルトラマン」としても扱う）
const LAND_OF_LIGHT = "CB01-056" // 光の国（「ウルトラマン」召喚時に疲労で軽減全満たし）
const PENPRESS = "BS43-RV024" // 女帝ペンプレス（「ペンタン」としても扱う）
const MONGOKU = "BS10-056" // 蒼天大聖モンゴクウ（トラッシュでは「猿人モンゴクウ」としても扱う）
const SHOGUN = "BS15-043" // ショーグンペンタン（破壊時、破棄した「ペンタン」を手札へ）
const PENTAN = "BS02-058" // ペンタン
const JEEK_BRAVE = "P044" // 星鎧龍ジーク・ブレイヴ（合体中、ホストは「ジークヴルム」を含むものとして扱う）
const BALMUNG = "SD39-011" // 煌龍銃剣ガンズ・バルムンク（「ジーク」を含むホストの合体数に数えない）
const ZERO_ONE = "CB12-018" // 仮面ライダー001（「仮面ライダーゼロワン」としても扱う）
const ATTACHE = "CB12-024" // アタッシュカリバー（合体条件：カード名に「ゼロワン」等を含む）
const PRINCE = "BS13-037" // 皇子ペンタン（「皇帝アンプルール」としても扱う・系統：歌鳥）
const NOVA = "X010" // 超皇帝ジークペンタン・ノヴァ（【転召：歌鳥】、[皇帝アンプルール]で転召したとき「ペンタン」を召喚）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(ZEPANDON).name === "合体魔王獣ゼッパンドン" && !getCard(ZEPANDON).name.includes("ゼットン"), "ZEPANDON は印刷名にゼットンを含まない")
    assert(getCard(BASE).name === "科学特捜隊基地" && getCard(BASE).type === "nexus", "BASE")
    assert(getCard(SEVEN).name === "ウルトラセブン" && !getCard(SEVEN).name.includes("ウルトラマン"), "SEVEN は印刷名にウルトラマンを含まない")
    assert(getCard(LAND_OF_LIGHT).name === "光の国" && getCard(LAND_OF_LIGHT).type === "nexus", "LAND_OF_LIGHT")
    assert(getCard(PENPRESS).name === "女帝ペンプレス" && !getCard(PENPRESS).name.includes("ペンタン"), "PENPRESS は印刷名にペンタンを含まない")
    assert(getCard(MONGOKU).name === "蒼天大聖モンゴクウ" && !getCard(MONGOKU).name.includes("猿人"), "MONGOKU は印刷名に猿人を含まない")
    assert(getCard(SHOGUN).name === "ショーグンペンタン" && getCard(PENTAN).name.includes("ペンタン"), "SHOGUN / PENTAN")
    assert(getCard(JEEK_BRAVE).name === "星鎧龍ジーク・ブレイヴ" && getCard(BALMUNG).name === "煌龍銃剣ガンズ・バルムンク", "JEEK_BRAVE / BALMUNG")
    assert(getCard(ZERO_ONE).name === "仮面ライダー001" && !getCard(ZERO_ONE).name.includes("ゼロワン"), "ZERO_ONE は印刷名にゼロワンを含まない")
    assert(getCard(ATTACHE).name === "アタッシュカリバー" && getCard(ATTACHE).type === "brave", "ATTACHE")
    assert(getCard(PRINCE).name === "皇子ペンタン" && getCard(PRINCE).family.includes("歌鳥"), "PRINCE は歌鳥")
    assert(getCard(NOVA).name === "超皇帝ジークペンタン・ノヴァ" && getCard(NOVA).type === "spirit", "NOVA")
}

function game(seed: string, deckCard = VANILLA): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => deckCard)
    s.players.p2.deck = Array.from({ length: 40 }, () => deckCard)
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    return s
}

console.log("=== 1. payAssistByExhaust の summonedNameIncludes（activation.ts） ===")
{
    const s = game("a1")
    const base = putOnField(s, "p1", BASE, 0)
    assert(
        payAssistCandidates(s, "p1", { cardId: ZEPANDON, flash: false }).some((c) => c.instanceId === base.instanceId),
        "「ゼットン」としても扱うゼッパンドンの召喚で科学特捜隊基地が肩代わり候補になる",
    )
    assert(
        !payAssistCandidates(s, "p1", { cardId: VANILLA, flash: false }).some((c) => c.instanceId === base.instanceId),
        "名前の付いていないカードでは候補にならない",
    )
}

console.log("=== 2. cardMatchesSummonPick の nameIncludes（level.ts）と summonPayOff の呼び出し ===")
{
    const s = game("a2")
    const pick = { cardType: "spirit", nameIncludes: "ウルトラマン" } as const
    assert(cardMatchesSummonPick(getCard(SEVEN), pick, s, "p1"), "「ウルトラマン」としても扱うウルトラセブンが pick に当たる")
    assert(!cardMatchesSummonPick(getCard(VANILLA), pick, s, "p1"), "名前の付いていないカードは当たらない")
    putOnField(s, "p1", LAND_OF_LIGHT, 0)
    assert(summonPayOffOptions(s, "p1", SEVEN).length > 0, "光の国がウルトラセブン召喚の肩代わり候補になる")
    assert(summonPayOffOptions(s, "p1", VANILLA).length === 0, "名前の付いていないカードでは候補にならない")
}

console.log("=== 3. 効果召喚の候補 nameIncludes（summonGate.ts / summon.ts、共有とサーバー） ===")
{
    const s = game("a3")
    const action = { type: "summon", from: "hand", nameIncludes: "ペンタン" } as const
    assert(candidateMatchesShared(s, "p1", null, action, PENPRESS, "hand"), "共有：手札の女帝ペンプレスが「ペンタン」候補になる")
    assert(candidateMatchesServer(s, "p1", null, action, PENPRESS, "hand"), "サーバー：手札の女帝ペンプレスが「ペンタン」候補になる")
    assert(!candidateMatchesShared(s, "p1", null, action, VANILLA, "hand"), "共有：名前の付いていないカードは候補にならない")
    assert(!candidateMatchesServer(s, "p1", null, action, VANILLA, "hand"), "サーバー：名前の付いていないカードは候補にならない")
    const trashAction = { type: "summon", from: "hand", nameIncludes: "猿人" } as const
    assert(candidateMatchesShared(s, "p1", null, trashAction, MONGOKU, "trash"), "共有：トラッシュのモンゴクウが「猿人」候補になる（trashNameAs）")
    assert(candidateMatchesServer(s, "p1", null, trashAction, MONGOKU, "trash"), "サーバー：トラッシュのモンゴクウが「猿人」候補になる（trashNameAs）")
    assert(!candidateMatchesShared(s, "p1", null, trashAction, MONGOKU, "hand"), "共有：手札のモンゴクウは「猿人」候補にならない")
}

console.log("=== 4. ショーグンペンタンの破棄回収 thenHandIfNameIncludes（revive.ts） ===")
for (const [deckCard, toHand] of [[PENPRESS, true], [VANILLA, false]] as const) {
    const s = game(`a4-${deckCard}`, deckCard)
    const me = putOnField(s, "p1", SHOGUN, 2)
    destroySpirit(s, "p1", me.instanceId)
    const p = s.players.p1
    assert(p.hand.includes(deckCard) === toHand, `破棄した${getCard(deckCard).name}は手札に${toHand ? "加わる" : "加わらない"}`)
    assert(p.field.spirits.some((sp) => sp.cardId === SHOGUN) === (deckCard === PENPRESS), "黄のスピリットを破棄したときだけ場に残る（前提の確認）")
}

console.log("=== 5. braveExtraCombine の hostNameContains（braveExtraCombine.ts） ===")
for (const withJeek of [true, false]) {
    const s = game(`a5-${withJeek}`)
    const host = putOnField(s, "p1", PENPRESS, 1)
    const balmung = createInstance(BALMUNG, s.turn, 0)
    s.players.p1.field.combinedBraves.push(balmung)
    const refs = [{ slot: "single" as const, instanceId: balmung.instanceId }]
    if (withJeek) {
        const jeek = createInstance(JEEK_BRAVE, s.turn, 0)
        s.players.p1.field.combinedBraves.push(jeek)
        refs.push({ slot: "single" as const, instanceId: jeek.instanceId })
    }
    host.braveRefs = refs
    refreshLevelAsOverrides(s)
    assert(
        uncountedBraves(s, "p1", host).some((b) => b.instanceId === balmung.instanceId) === withJeek,
        withJeek ? "「ジークヴルム」を含むものとして扱うホストではバルムンクを合体数に数えない" : "付与名が無ければバルムンクを数える",
    )
}

console.log("=== 6. AI の合体条件 cardName（strategy.ts） ===")
{
    const s = game("a6")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(matchesBraveHostStatic(view, "p1", getCard(ZERO_ONE), getCard(ATTACHE)), "「仮面ライダーゼロワン」としても扱う001がアタッシュカリバーの合体先になる")
    assert(!matchesBraveHostStatic(view, "p1", getCard(VANILLA), getCard(ATTACHE)), "名前の付いていないカードは合体先にならない")
}

console.log("=== 7. 【転召】主体の名前（tensho.ts の eventInfo.names） ===")
for (const [subject, summoned] of [[PRINCE, true], [SHOGUN, false]] as const) {
    const s = game(`a7-${subject}`)
    putOnField(s, "p1", subject, 2)
    s.players.p1.hand = [NOVA]
    s.players.p1.trashCards = [PENTAN]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `超皇帝ジークペンタン・ノヴァを召喚できる（${err ?? "成立"}）`)
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === PENTAN) === summoned,
        summoned ? "[皇帝アンプルール]で転召したのでトラッシュのペンタンが召喚される" : "皇帝アンプルールでない転召ではペンタンは召喚されない",
    )
}

console.log("すべてのチェックに合格しました 🎉（part2357）")
