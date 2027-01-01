// BS55 u09（黄8枚・表裏10面＋F55B-4〜F55B-8＋BS55-057 ownLifeIncreased）のスモークテスト
import {
    act,
    assert,
    createGame,
    placeBurst,
    putOnField,
    summary,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

// 架空テストカード（必須欄を全部書く）
const TEST_MADAN_MAGIC: CardData = {
    cardId: "TEST_BS55U09_MADAN",
    name: "テスト魔弾マジック",
    type: "magic",
    colors: ["yellow"],
    cost: 3,
    reduction: [],
    family: ["起幻", "魔弾"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：自分はデッキから1枚ドローする。",
    effects: [{ id: "TEST_BS55U09_MADAN-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
}
const TEST_DEPLOY_NEXUS: CardData = {
    cardId: "TEST_BS55U09_DEP_NX",
    name: "テスト配置時ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 1, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このネクサスの配置時』自分はデッキから1枚ドローする。",
    effects: [{ id: "TEST_BS55U09_DEP_NX-e1", kind: "triggered", trigger: "onDeploy", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } }],
}
const TEST_PLAIN_NEXUS: CardData = {
    cardId: "TEST_BS55U09_PLAIN_NX",
    name: "テスト無効果ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_YELLOW_MONO: CardData = {
    cardId: "TEST_BS55U09_Y_MONO",
    name: "テスト黄1色",
    type: "spirit",
    colors: ["yellow"],
    cost: 2,
    reduction: [],
    family: ["起幻", "想獣"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_YELLOW_MULTI: CardData = {
    cardId: "TEST_BS55U09_Y_MULTI",
    name: "テスト黄赤多色",
    type: "spirit",
    colors: ["yellow", "red"],
    cost: 2,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_WBS_DISCARDER: CardData = {
    cardId: "TEST_BS55U09_WBS_D",
    name: "テストWBS破棄役",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["起幻", "闘神"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：自分の手札1枚を破棄する。",
    effects: [{ id: "TEST_BS55U09_WBS_D-e1", kind: "activated", timing: "flashBattle", levels: [1], action: { type: "discard", from: "hand", side: "own", count: 1 } }],
}
const TEST_MELTIANA: CardData = {
    cardId: "TEST_BS55U09_MELT",
    name: "テスト・メルティアナ",
    type: "spirit",
    colors: ["yellow"],
    cost: 3,
    reduction: [],
    family: ["起幻", "想獣"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_DOMA_TRASH: CardData = {
    cardId: "TEST_BS55U09_DOMA",
    name: "テスト導魔",
    type: "spirit",
    colors: ["yellow"],
    cost: 2,
    reduction: [],
    family: ["導魔"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_ULTIMATE_LV3: CardData = {
    cardId: "TEST_BS55U09_ULT",
    name: "テストLv3アルティメット",
    type: "ultimate",
    colors: ["white"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_JIKAN_SPIRIT: CardData = {
    cardId: "TEST_BS55U09_JIKAN",
    name: "テスト時冠スピリット",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["起幻", "時冠"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}
const TEST_LIFE_REBIRTH_FRONT: CardData = {
    cardId: "TEST_BS55U09_LR_A",
    name: "テストライフ転醒A",
    type: "spirit",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["起幻", "時冠"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "転醒R",
    limited: false,
    effect: "《転醒：自分のカウント3以下》時冠の自分のスピリットによって相手のライフが減ったとき裏返せる。",
    effects: [],
    face: "front",
    backFace: "TEST_BS55U09_LR_B",
    rebirth: [{
        name: "転醒",
        levels: [1],
        countMax: 3,
        when: [{ on: "opponentLifeReducedByOwnSpirit", filter: { kinds: ["spirit"], family: "時冠" } }],
        cores: { type: "none" },
        pay: null,
    }],
}
const TEST_LIFE_REBIRTH_BACK: CardData = {
    cardId: "TEST_BS55U09_LR_B",
    name: "テストライフ転醒B",
    type: "spirit",
    colors: ["blue"],
    cost: 6,
    reduction: [],
    family: ["起幻", "時冠"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "転醒R",
    limited: false,
    effect: "",
    effects: [],
    face: "back",
    frontFace: "TEST_BS55U09_LR_A",
    countOnFlip: 1,
}
const TEST_OPP_DESTROY_MAGIC: CardData = {
    cardId: "TEST_BS55U09_DEST_M",
    name: "テスト破壊マジック",
    type: "magic",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["起幻"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：相手のスピリット1体を破壊する。",
    effects: [{ id: "TEST_BS55U09_DEST_M-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
}
const TEST_OPP_LIFE_PLUS_MAGIC: CardData = {
    cardId: "TEST_BS55U09_LIFE_M",
    name: "テストライフ増加マジック",
    type: "magic",
    colors: ["yellow"],
    cost: 1,
    reduction: [],
    family: ["起幻"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：ボイドからコア1個を自分のライフに置く。",
    effects: [{ id: "TEST_BS55U09_LIFE_M-e1", kind: "magic", timing: "flash", action: { type: "placeCores", from: "void", to: "life", count: 1 } }],
}
const TEST_BURST_ON_LIFE: CardData = {
    cardId: "TEST_BS55U09_BLIFE",
    name: "テストライフバースト",
    type: "spirit",
    colors: ["yellow"],
    cost: 2,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【バースト：自分のライフ減少後】自分はデッキから1枚ドローする。",
    effects: [{ id: "TEST_BS55U09_BLIFE-e1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
}

const TEMP_CARDS: CardData[] = [
    TEST_MADAN_MAGIC, TEST_DEPLOY_NEXUS, TEST_PLAIN_NEXUS, TEST_YELLOW_MONO, TEST_YELLOW_MULTI,
    TEST_WBS_DISCARDER, TEST_MELTIANA, TEST_DOMA_TRASH, TEST_ULTIMATE_LV3, TEST_JIKAN_SPIRIT,
    TEST_LIFE_REBIRTH_FRONT, TEST_LIFE_REBIRTH_BACK, TEST_OPP_DESTROY_MAGIC, TEST_OPP_LIFE_PLUS_MAGIC, TEST_BURST_ON_LIFE,
]
for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

const dummyDeck = () => Array.from({ length: 12 }, () => TEST_YELLOW_MONO.cardId)

function makeGame(phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const deckRecipe = { [TEST_YELLOW_MONO.cardId]: 40 }
    const s = createGame("bs55u09", { p1: "P1", p2: "P2" }, { p1: deckRecipe, p2: deckRecipe })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = interactive
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = dummyDeck()
    s.players.p2.deck = dummyDeck()
    s.players.p1.reserve = 6
    s.players.p2.reserve = 6
    return s
}

function answerIfPending(s: GameState, pid: PlayerId, prefer?: string): void {
    for (let i = 0; i < 8; i++) {
        const pc = s.pendingChoice
        if (!pc) break
        if (pc.pid !== pid) break
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const pick = prefer && opts.includes(prefer) ? prefer : opts[0]
            if (pick !== undefined) {
                act(s, pid, { type: "resolveChoice", option: pick })
                continue
            }
        }
        break
    }
}

// 1. BS55-050 モリフーリン（F55B-4 magicFreeUseFromTrash・Q8666・Q8667）
console.log("\n=== 1. BS55-050 モリフーリン（カウント2以下回収 / カウント3以上フラッシュ無償使用） ===")
{
    const s = makeGame("main", "p2", false)
    s.players.p1.trashCards = [TEST_MADAN_MAGIC.cardId]
    s.players.p1.count = 2
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    putOnField(s, "p1", "BS55-050", 1)
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `カウント2以下 castMagic: ${err ?? ""}`)
    assert(s.players.p1.hand.includes(TEST_MADAN_MAGIC.cardId), "カウント2以下：トラッシュの魔弾マジックが手札に戻る")
}
{
    const s = makeGame("main", "p2", false)
    s.players.p1.trashCards = [TEST_MADAN_MAGIC.cardId]
    s.players.p1.count = 3
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    const deckBefore = s.players.p1.deck.length
    putOnField(s, "p1", "BS55-050", 1)
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `カウント3以上 castMagic: ${err ?? ""}`)
    assert(!s.players.p1.hand.includes(TEST_MADAN_MAGIC.cardId), "カウント3以上：手札には戻らない（Q8667）")
    assert(s.players.p1.deck.length === deckBefore - 1, "カウント3以上：魔弾マジックのフラッシュ効果（1ドロー）が無償使用された")
    assert(s.players.p1.trashCards.includes(TEST_MADAN_MAGIC.cardId), "カウント3以上：使用後はトラッシュに残る")
}
{
    // 対話モード：選択肢に答えてトラッシュのフラッシュ効果を使用
    const s = makeGame("main", "p2", true)
    s.players.p1.trashCards = [TEST_MADAN_MAGIC.cardId]
    s.players.p1.count = 3
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    const deckBefore = s.players.p1.deck.length
    putOnField(s, "p1", "BS55-050", 1)
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice !== null, "対話：フラッシュ使用するかの選択待ちになる")
    const err = act(s, "p1", { type: "resolveChoice", option: TEST_MADAN_MAGIC.name })
    assert(err === null, `対話選択: ${err ?? ""}`)
    assert(s.players.p1.deck.length === deckBefore - 1, "対話：選んだマジックのフラッシュ効果が発揮される")
}

// 2. BS55-051(A/B) アルカナシュバリエ・オジェ / トランプタワー（F55B-5 ownSpiritLeavesField）
console.log("\n=== 2. BS55-051(A/B) 黄1色離脱転醒・想獣破壊残存・裏面転醒時召喚 ===")
{
    const s = makeGame("main", "p2", false)
    s.players.p1.count = 0
    s.players.p1.trashCards = [TEST_YELLOW_MONO.cardId]
    const oge = putOnField(s, "p1", "BS55-051", 2)
    putOnField(s, "p1", TEST_YELLOW_MONO.cardId, 1)
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    const back = s.players.p1.field.nexuses.find((n) => n.instanceId === oge.instanceId)
    assert(back !== undefined && back.cardId === "BS55-051_B", "黄1色の離脱でオジェがトランプタワーに転醒する")
    assert(s.players.p1.count === 1, "転醒でカウント+1される")
}
{
    // 多色スピリット（黄赤）では転醒しない
    const s = makeGame("main", "p2", true)
    s.players.p1.count = 0
    const oge = putOnField(s, "p1", "BS55-051", 1)
    const multi = putOnField(s, "p1", TEST_YELLOW_MULTI.cardId, 1)
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice) act(s, "p2", { type: "resolveChoice", instanceId: multi.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === oge.instanceId && sp.cardId === "BS55-051"), "黄を含む多色の離脱では転醒しない")
}
{
    // BS55-051(A) Lv2：想獣が相手効果破壊されるとボイド1個をオジェに置いて疲労残存
    const s = makeGame("main", "p2", true)
    s.players.p1.count = 4
    const oge = putOnField(s, "p1", "BS55-051", 2)
    const souju = putOnField(s, "p1", TEST_YELLOW_MONO.cardId, 1)
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice) act(s, "p2", { type: "resolveChoice", instanceId: souju.instanceId })
    answerIfPending(s, "p1")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === souju.instanceId && sp.isRested), "想獣が疲労状態で残る")
    assert(souju.cores === 2, "ボイドからコア1個が対象の想獣に置かれる")
}
{
    // BS55-051_B Lv2：四道/想獣が相手効果破壊で疲労残存
    const s = makeGame("main", "p2", false)
    putOnField(s, "p1", "BS55-051_B", 1)
    const souju = putOnField(s, "p1", TEST_YELLOW_MONO.cardId, 1)
    s.players.p2.hand = [TEST_OPP_DESTROY_MAGIC.cardId]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === souju.instanceId && sp.isRested), "BS55-051_B Lv2で想獣が疲労残存")
}

// 3. F55B-5 opponentLifeReducedByOwnSpirit（架空カード）
console.log("\n=== 3. F55B-5 opponentLifeReducedByOwnSpirit（時冠スピリットで相手ライフ減少） ===")
{
    const s = makeGame("attack", "p1", false)
    s.players.p1.count = 0
    const lr = putOnField(s, "p1", TEST_LIFE_REBIRTH_FRONT.cardId, 1)
    const jikan = putOnField(s, "p1", TEST_JIKAN_SPIRIT.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: jikan.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === lr.instanceId && sp.cardId === TEST_LIFE_REBIRTH_BACK.cardId), "時冠スピリットのライフ減少で転醒する")
}
{
    const s = makeGame("attack", "p1", false)
    s.players.p1.count = 0
    const lr = putOnField(s, "p1", TEST_LIFE_REBIRTH_FRONT.cardId, 1)
    const nonJikan = putOnField(s, "p1", TEST_YELLOW_MONO.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: nonJikan.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === lr.instanceId && sp.cardId === TEST_LIFE_REBIRTH_FRONT.cardId), "非時冠スピリットのライフ減少では転醒しない")
}

// 4. BS55-052 宵闇の魔女ポリフォニア（F55B-6 opponentDeployTriggerNexusDeployed・Q8671）
console.log("\n=== 4. BS55-052 宵闇の魔女ポリフォニア（配置時前割り込み召喚＆ネクサス封じ） ===")
{
    const s = makeGame("main", "p2", false)
    s.players.p1.hand = ["BS55-052"]
    s.players.p1.reserve = 2
    s.players.p2.hand = [TEST_DEPLOY_NEXUS.cardId]
    const p1DeckBefore = s.players.p1.deck.length
    const p2DeckBefore = s.players.p2.deck.length
    act(s, "p2", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-052"), "配置時持ちネクサス配置でポリフォニアが無償召喚される")
    assert(s.players.p1.deck.length === p1DeckBefore - 1, "ポリフォニア召喚時1ドロー")
    assert(s.players.p2.deck.length === p2DeckBefore, "相手のネクサス配置時効果は発揮されない（Q8671）")
}
{
    const s = makeGame("main", "p2", false)
    s.players.p1.hand = ["BS55-052"]
    s.players.p1.reserve = 2
    s.players.p2.hand = [TEST_PLAIN_NEXUS.cardId]
    act(s, "p2", { type: "setNexus", handIndex: 0 })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-052"), "配置時を持たないネクサスでは召喚されない")
}

// 5. BS55-053(A/B) 星霊獣ペルシフォーネ（召喚時デッキ下1ドロー・ライフ5以下+1・転醒・バースト不発Q8674・フラッシュ）
console.log("\n=== 5. BS55-053(A/B) 星霊獣ペルシフォーネ ===")
{
    const s = makeGame("main", "p1", false)
    s.players.p1.deck = [TEST_YELLOW_MONO.cardId, TEST_YELLOW_MULTI.cardId, TEST_MADAN_MAGIC.cardId]
    s.players.p1.hand = ["BS55-053"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(TEST_MADAN_MAGIC.cardId), "召喚時：デッキの下から1枚ドローする")
}
{
    const s = makeGame("attack", "p1", false)
    s.players.p1.count = 0
    s.players.p1.life = 5
    placeBurst(s, "p1", TEST_BURST_ON_LIFE.cardId)
    const p1DeckBefore = s.players.p1.deck.length
    const p = putOnField(s, "p1", "BS55-053", 2)
    putOnField(s, "p2", TEST_ULTIMATE_LV3.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: p.instanceId })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === p.instanceId && sp.cardId === "BS55-053_B"), "Lv2アタックで転醒する")
    assert(s.players.p1.count === 1, "転醒でカウント+1")
    assert(!p.isRested, "裏面転醒時でライフ1個を置いて回復する")
    assert(s.players.p1.deck.length === p1DeckBefore, "自分のバースト効果は発揮できない（Q8674）")
    const lifeBefore = s.players.p1.life
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: p.instanceId, effectId: "BS55-053_B-e2" })
    assert(err === null, `BS55-053_B-e2: ${err ?? ""}`)
    assert(s.players.p1.life === lifeBefore + 1, "フラッシュ：ライフ+1")
    assert(s.players.p2.field.ultimates.length === 0, "フラッシュ：Lv3相手アルティメットがデッキ下へ")
}

{
    // 「ターンに1回、回復する」は転醒時とアタック時で1つの数え。コアを置くのは2回目もできる
    const s = makeGame("attack", "p1", false)
    s.players.p1.count = 0
    s.players.p1.life = 5
    const p = putOnField(s, "p1", "BS55-053", 2)
    act(s, "p1", { type: "attack", instanceId: p.instanceId })
    assert(p.cardId === "BS55-053_B" && !p.isRested, "転醒時に回復した（1回目）")
    for (let i = 0; i < 6 && s.battle !== null; i++) {
        if (act(s, "p2", { type: "takeLife" }) !== null) act(s, s.priorityPlayer, { type: "pass" })
    }
    assert(s.battle === null, "1回目のバトルが終わった")
    const life = s.players.p1.life
    const cores = p.cores
    assert(act(s, "p1", { type: "attack", instanceId: p.instanceId }) === null, "回復したので2回目のアタックができる")
    assert(s.players.p1.life === life - 1 && p.cores === cores + 1, "2回目もライフのコア1個を置ける")
    assert(p.isRested === true, "同じターンの2回目は回復しない（転醒時に使っている）")
}

// 6. BS55-055 ドルイドの舞姫アシュリーカ（Q8676）
console.log("\n=== 6. BS55-055 ドルイドの舞姫アシュリーカ ===")
{
    const s = makeGame("main", "p1", false)
    s.players.p1.trashCards = [TEST_MADAN_MAGIC.cardId, TEST_DOMA_TRASH.cardId, TEST_DOMA_TRASH.cardId, TEST_DOMA_TRASH.cardId, TEST_DOMA_TRASH.cardId]
    s.players.p1.hand = ["BS55-055"]
    s.players.p1.reserve = 7
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(TEST_MADAN_MAGIC.cardId), "召喚時：魔弾マジックをトラッシュから回収")
    const ash = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS55-055")!
    ash.cores = 3
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: ash.instanceId })
    assert(!ash.isRested, "Lv2アタック時：トラッシュの導魔4枚除外で回復")
    assert(s.players.p1.excludedCards.length === 4, "導魔4枚が除外されている")
}

{
    // 対話：除外するかは1回だけ聞く
    const s = makeGame("attack", "p1", true)
    s.players.p1.trashCards = Array.from({ length: 4 }, () => TEST_DOMA_TRASH.cardId)
    const ash = putOnField(s, "p1", "BS55-055", 3)
    act(s, "p1", { type: "attack", instanceId: ash.instanceId })
    let asked = 0
    for (let i = 0; i < 10 && s.pendingChoice?.pid === "p1"; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else { asked++; act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) }
    }
    assert(asked === 1 && !ash.isRested, "導魔4枚の除外は、確認1回で回復まで進む")
}

// 7. BS55-056 大天使イスフィールX（F55B-7 repeatOptional・Q8677・Q8678）
console.log("\n=== 7. BS55-056 大天使イスフィールX（マジック無償使用＋同一フラッシュ任意再発揮） ===")
{
    const s = makeGame("attack", "p1", false)
    s.players.p1.hand = [TEST_MADAN_MAGIC.cardId]
    s.players.p1.life = 5
    const deckBefore = s.players.p1.deck.length
    const isf = putOnField(s, "p1", "BS55-056", 2)
    putOnField(s, "p2", TEST_YELLOW_MONO.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: isf.instanceId })
    assert(s.players.p1.deck.length === deckBefore - 2, "手札の魔弾マジック（1ドロー）が2回発揮される（Q8677）")
    assert(s.players.p2.field.spirits.length === 0, "Lv2アタック時：BP-3000×ライフ数で相手スピリット破壊（Q8678）")
}
{
    // ブロック時＋対話で再発揮に答える
    const s = makeGame("attack", "p2", true)
    s.players.p1.hand = [TEST_MADAN_MAGIC.cardId]
    const deckBefore = s.players.p1.deck.length
    const isf = putOnField(s, "p1", "BS55-056", 1)
    const atk = putOnField(s, "p2", TEST_YELLOW_MONO.cardId, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "block", instanceId: isf.instanceId })
    answerIfPending(s, "p1")
    assert(s.players.p1.deck.length === deckBefore - 2, "ブロック時対話：同じフラッシュ効果をもう1度発揮する")
}

// 8. BS55-057 星霊獣ゼフィール（burst.alsoOn: ownLifeIncreased・Q8680）
console.log("\n=== 8. BS55-057 星霊獣ゼフィール（ライフ増加で条件無視発動） ===")
{
    const s = makeGame("attack", "p1", false)
    placeBurst(s, "p1", "BS55-057")
    s.players.p1.hand = [TEST_OPP_LIFE_PLUS_MAGIC.cardId, TEST_MELTIANA.cardId]
    const atk = putOnField(s, "p1", TEST_YELLOW_MONO.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    const errCast = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errCast === null, `ゼフィール castMagic: ${errCast ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-057"), "自分のライフ増加でゼフィールが条件無視で発動・無償召喚される")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_MELTIANA.cardId), "アタックステップなのでメルティアナも無償召喚される")
}
{
    const s = makeGame("main", "p2", false)
    placeBurst(s, "p1", "BS55-057")
    s.players.p2.hand = [TEST_OPP_LIFE_PLUS_MAGIC.cardId]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.burst === "BS55-057", "相手のライフ増加では発動しない")
}

// 9. BS55-059 マスク・ザ・ミステリオ（F55B-8 phaseTurn・oncePerTurnByName・Q8683・Q8684）
console.log("\n=== 9. BS55-059 マスク・ザ・ミステリオ（アタックステップ限定＆同名ターン1回） ===")
{
    const s = makeGame("attack", "p1", false)
    s.players.p1.hand = ["BS55-059"]
    const wbs = putOnField(s, "p1", TEST_WBS_DISCARDER.cardId, 1)
    const trashBefore = s.players.p1.trashCores
    const totalBefore = s.players.p1.reserve + s.players.p1.trashCores + s.players.p1.life + s.players.p1.field.spirits.reduce((a, sp) => a + sp.cores, 0)
    act(s, "p1", { type: "attack", instanceId: wbs.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: wbs.instanceId, effectId: "TEST_BS55U09_WBS_D-e1" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-059"), "アタックステップでWBS効果破棄されるとき召喚される")
    const totalAfter = s.players.p1.reserve + s.players.p1.trashCores + s.players.p1.life + s.players.p1.field.spirits.reduce((a, sp) => a + sp.cores, 0)
    assert(totalAfter === totalBefore + 1 && s.players.p1.trashCores > trashBefore, "ボイドからコア1個がトラッシュに置かれる")
    s.players.p1.hand = ["BS55-059"]
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: wbs.instanceId, effectId: "TEST_BS55U09_WBS_D-e1" })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === "BS55-059").length === 1, "同名2枚目は同ターンに召喚できない（Q8684）")
}
{
    // 断っただけでは「ターンに1回」は減らない
    const s = makeGame("attack", "p1", true)
    s.players.p1.hand = ["BS55-059"]
    const wbs = putOnField(s, "p1", TEST_WBS_DISCARDER.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: wbs.instanceId })
    const use = (answer: string | undefined): void => {
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: wbs.instanceId, effectId: "TEST_BS55U09_WBS_D-e1" })
        for (let i = 0; i < 10 && s.pendingChoice?.pid === "p1"; i++) {
            const pc = s.pendingChoice
            if (pc.trashFreeSummon !== undefined) act(s, "p1", answer === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: answer })
            else if (pc.kind === "card") act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
            else if (pc.kind === "target") act(s, "p1", { type: "resolveChoice", instanceId: pc.candidates![0]! })
            else act(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
        }
    }
    use(undefined)
    assert(s.players.p1.trashCards.includes("BS55-059") && !s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-059"), "召喚しないと答えるとトラッシュに置かれる")
    s.players.p1.hand = ["BS55-059"]
    use("召喚する")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS55-059"), "断った後の2枚目は、同じターンでも召喚できる")
}
{
    // Lv2アタック時：手札のWBSを手元に置いてコスト6以下の相手スピリット破壊
    const s = makeGame("attack", "p1", false)
    s.players.p1.hand = [TEST_WBS_DISCARDER.cardId]
    const m = putOnField(s, "p1", "BS55-059", 3)
    putOnField(s, "p2", TEST_YELLOW_MONO.cardId, 1)
    act(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(s.players.p1.tegamoto.includes(TEST_WBS_DISCARDER.cardId), "手札のWBS1枚が手元に置かれる")
    assert(s.players.p2.field.spirits.length === 0, "コスト6以下の相手スピリットが破壊される")
}

// 合成カードを掃除
for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)

summary()
