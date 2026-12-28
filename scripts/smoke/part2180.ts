// smoke パート2180（BS49 u04：BS49-053・054・095・X03、W49-11・W49-12・W49-21）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const HIMEHIMA = "BS49-053" // 神華の妖精ヒメヒマ（黄・スピリット・コスト3・楽族）
const GARDENIA = "BS49-054" // 神華の魔女妖精ガーデニア（黄・スピリット・コスト4・天渡/楽族）
const GARDENIA_FIELD = "BS49-095" // ガーデニアフィールド（6色・マジック・コスト3・楽族・【華】）
const GLADIUS = "BS49-X03" // 殻神騎士ナイト・オブ・グラディウス（緑・スピリット・コスト8・化神/殻人）

const MARIGOLD = "BS48-056" // 神華の妖精女王マリーゴールド（黄・スピリット・コスト7・軽減黄3神2・楽族）
const CLOVER = "BS48-093" // クローバーフィールド（黄・マジック・コスト4・軽減黄2神1・楽族付与・【華】）
const IRIS = "BS48-094" // アイリスフィールド（黄・マジック・コスト5・軽減黄2神1・楽族・【華】）
const ANGEL_SONG = "BSC18-043" // いたずらエンジェル（黄・マジック・コスト4・軽減黄2・【歌】・楽族なし）
const CHAUU = "BS02-055" // チャウー（黄・スピリット・コスト2・軽減黄1・漂精・楽族なし）
const NIDHOGG = "BS01-081" // 銀燐竜ニーズホッグ（白・スピリット・コスト3・軽減白1）
const ISIS = "BS45-X08" // 創界神イシス（黄1色・創界神ネクサス）
const ALEX = "BS45-XX02" // 創界神アレックス（6色・創界神ネクサス）
const HERMES = "BS45-X07" // 創界神ヘルメス（緑・創界神ネクサス）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・神技2でBP6000以下破壊）
const NORMAL_NEXUS = "BS01-101" // 古龍の縄張り（赤・通常ネクサス）
const PLACED_TRIGGER = "BS48-051" // フィールドマジック配置時にライフ+1（Lv2-3・アタックステップ）
const IMMUNE_ULT = "BS49-075" // 相手の手元がある間相手の効果を受けないアルティメット
const UTRIGGER_ULT = "BS24-058" // Lv4アタック時【Uトリガー】
const BURST_LIFE = "BS14-092" // 烈光閃刃（【バースト：自分のライフ減少後】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HIMEHIMA).name === "神華の妖精ヒメヒマ" && getCard(HIMEHIMA).type === "spirit", "BS49-053確認")
    assert(getCard(GARDENIA).name === "神華の魔女妖精ガーデニア" && getCard(GARDENIA).type === "spirit", "BS49-054確認")
    assert(getCard(GARDENIA_FIELD).name === "ガーデニアフィールド" && getCard(GARDENIA_FIELD).type === "magic", "BS49-095確認")
    assert(getCard(GLADIUS).name === "殻神騎士ナイト・オブ・グラディウス" && getCard(GLADIUS).type === "spirit", "BS49-X03確認")
    assert(getCard(MARIGOLD).cost === 7 && getCard(MARIGOLD).reduction.filter((c) => c === "yellow").length === 3, "MARIGOLD確認")
    assert(getCard(ISIS).nexusKind === "grandwalker" && getCard(ISIS).colors.length === 1 && getCard(ISIS).colors[0] === "yellow", "ISIS黄1色創界神確認")
    assert(getCard(ALEX).nexusKind === "grandwalker" && getCard(ALEX).colors.length === 6, "ALEX6色創界神確認")
    assert(getCard(HERMES).nexusKind === "grandwalker" && getCard(HERMES).colors[0] === "green", "HERMES緑創界神確認")
    assert(getCard(ANGEL_SONG).type === "magic" && (getCard(ANGEL_SONG).typeTags ?? []).includes("歌"), "ANGEL_SONG確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. W49-11: BS49-053 / BS49-095 【華】マジック枚数ぶん黄軽減 ===")
{
    const s = game("w49-11-053")
    putSpirit(s, "p1", HIMEHIMA, 1) // 黄シンボル1つ
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 6, "【華】0枚なら黄シンボル1つぶんのみ軽減(7-1=6)")

    putFieldMagic(s, "p1", CLOVER)
    putFieldMagic(s, "p1", IRIS)
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 4, "【華】2枚で黄1+2=3軽減(7-3=4、神軽減は満たさない)")
    assert(effectiveCost(s, "p1", getCard(IRIS)) === 3, "053は楽族マジック使用にも効く(5-2=3、黄軽減2が上限)")
    assert(effectiveCost(s, "p1", getCard(GARDENIA_FIELD)) === 2, "楽族マジックBS49-095は黄軽減1が上限(3-1=2)")
    assert(effectiveCost(s, "p1", getCard(ANGEL_SONG)) === 3, "楽族でない黄マジックは053の【華】軽減が効かない(4-1=3)")
    assert(effectiveCost(s, "p1", getCard(NIDHOGG)) === 3, "黄軽減のないカードには効かない(3-0=3)")

    // さらに【華】を増やしても黄軽減の上限(3)を超えない
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 4, "【華】4枚でも黄軽減の上限3を超えない")
}
{
    // 非【華】マジックは数えない
    const s = game("w49-11-non-hana")
    putSpirit(s, "p1", HIMEHIMA, 1)
    putFieldMagic(s, "p1", ANGEL_SONG)
    putFieldMagic(s, "p1", ANGEL_SONG)
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 6, "【華】でないフィールドマジックは軽減に数えない(7-1=6)")
}
{
    // BS49-095 は召喚のみ（マジック使用には効かない）、非楽族召喚には効かない
    const s = game("w49-11-095-only")
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 4, "095が2枚(各+2=計+4)でも黄軽減3まで(7-3=4)")
    assert(effectiveCost(s, "p1", getCard(IRIS)) === 5, "095はマジック使用には効かない(5-0=5)")
    assert(effectiveCost(s, "p1", getCard(CHAUU)) === 2, "095は楽族以外のスピリット召喚には効かない(2-0=2)")

    // 053×2 + 095×2 の重複（上限は黄軽減3）
    putSpirit(s, "p1", HIMEHIMA, 1)
    putSpirit(s, "p1", HIMEHIMA, 1)
    assert(effectiveCost(s, "p1", getCard(MARIGOLD)) === 4, "053×2+095×2でも黄軽減上限3(7-3=4)")
}

console.log("=== 2. BS49-053-e2: Lv2 自分メインステップ 【華】マジック使用で相手ネクサスバウンス ===")
{
    // 動く：Lv2 + 自分メインステップ + 【華】マジック使用
    const s = game("053-e2-ok")
    putSpirit(s, "p1", HIMEHIMA, 2) // Lv2
    putNexus(s, "p2", NORMAL_NEXUS, 0)
    s.players.p1.hand.push(GARDENIA_FIELD)
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
    assert(s.players.p2.field.nexuses.length === 0, "Lv2で【華】マジック使用により相手ネクサスが手札に戻る")
    assert(s.players.p2.hand.includes(NORMAL_NEXUS), "相手ネクサスが相手手札に入った")
    assert(s.players.p1.field.magics.some((m) => m.cardId === GARDENIA_FIELD), "BS49-095自体はフィールドに置かれた")
}
{
    // 動かない：Lv1
    const s = game("053-e2-lv1")
    putSpirit(s, "p1", HIMEHIMA, 1) // Lv1
    putNexus(s, "p2", NORMAL_NEXUS, 0)
    s.players.p1.hand.push(GARDENIA_FIELD)
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
    assert(s.players.p2.field.nexuses.length === 1, "Lv1では相手ネクサスが戻らない")
}
{
    // 動かない：【華】でないマジック
    const s = game("053-e2-non-hana")
    putSpirit(s, "p1", HIMEHIMA, 2)
    putNexus(s, "p2", NORMAL_NEXUS, 0)
    s.players.p1.hand.push(ANGEL_SONG)
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
    assert(s.players.p2.field.nexuses.length === 1, "【華】でないマジックでは相手ネクサスが戻らない")
}

console.log("=== 3. BS49-054-e1: 相手のネクサス（創界神含む）の効果を受けない ===")
{
    const s = game("054-e1-immune")
    const g = putSpirit(s, "p1", GARDENIA, 1) // BP3000
    const apollon = putGrandwalker(s, "p2", APOLLON, 4) // 創界神ネクサス
    resolveAction(
        s,
        "p2",
        apollon,
        { type: "destroy", count: 1, filter: { maxBp: 6000 } },
        undefined,
        ["red"],
        "nexus",
    )
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g.instanceId), "相手の創界神ネクサスの効果を受けず破壊されない")

    // スピリットの破壊効果は受ける
    const enemySp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(
        s,
        "p2",
        enemySp,
        { type: "destroy", count: 1, filter: { maxBp: 6000 } },
        undefined,
        ["red"],
        "spirit",
    )
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === g.instanceId), "相手のスピリット効果は受けて破壊される")
}

console.log("=== 4. W49-12: BS49-054-e2 オープン4枚（強制1枚手札＋【華】好きなだけ場置き＋残り下） ===")
{
    // Q7820（対話あり）：4枚すべてが楽族＋【華】マジックでも1枚は手札に加える（0枚不可）
    const s = game("054-e2-q7820", true)
    s.players.p1.hand = []
    s.players.p1.deck = [GARDENIA_FIELD, CLOVER, IRIS, GARDENIA_FIELD, VANILLA]
    const g = putSpirit(s, "p1", GARDENIA, 1)
    fireSummonTrigger(s, "p1", g)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "オープンできるの任意確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === false, "Q7820：該当があれば手札回収は0枚不可(optional:false)")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) // 1枚手札へ
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "残りから【華】マジックを好きなだけフィールドに置く選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) // 1枚目場置き
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "2枚目の【華】マジック選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) // 2枚目場置き
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "3枚目の【華】マジック選択が出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // 3枚目は置かずに終える
    assert(s.pendingChoice === null, "残り1枚はデッキの下に戻って完了")
    assert(s.players.p1.hand.length === 1, "手札に1枚加わった")
    assert(s.players.p1.field.magics.length === 2, "フィールドに【華】マジックを2枚置いた")
    assert(s.players.p1.deck.length === 2, "元の残り1枚＋戻した1枚＝デッキ2枚")
}
{
    // 黄1色創界神(BS45-X08)は手札に加わる／黄を含む多色創界神(BS45-XX02)は加わらない
    const s1 = game("054-e2-gw-mono")
    s1.players.p1.hand = []
    s1.players.p1.deck = [ISIS, VANILLA, VANILLA, VANILLA, VANILLA]
    const g1 = putSpirit(s1, "p1", GARDENIA, 1)
    fireSummonTrigger(s1, "p1", g1)
    assert(s1.players.p1.hand.includes(ISIS), "黄1色の創界神ネクサスが手札に加わる")

    const s2 = game("054-e2-gw-multi")
    s2.players.p1.hand = []
    s2.players.p1.deck = [ALEX, VANILLA, VANILLA, VANILLA, VANILLA]
    const g2 = putSpirit(s2, "p1", GARDENIA, 1)
    fireSummonTrigger(s2, "p1", g2)
    assert(!s2.players.p1.hand.includes(ALEX) && s2.players.p1.hand.length === 0, "黄を含む6色創界神は手札に加わらない")
}
{
    // フィールドに置かれたときの誘発（ownFieldMagicPlaced）が同じ入口を通る
    const s = game("054-e2-placed-trigger")
    s.phase = "attack"
    putSpirit(s, "p1", PLACED_TRIGGER, 3) // Lv2: アタックステップに自分のフィールドにマジックが置かれたらライフ+1
    s.players.p1.hand = []
    s.players.p1.deck = [MARIGOLD, GARDENIA_FIELD, VANILLA, VANILLA, VANILLA]
    const beforeLife = s.players.p1.life
    const g = putSpirit(s, "p1", GARDENIA, 1)
    fireSummonTrigger(s, "p1", g)
    assert(s.players.p1.hand.includes(MARIGOLD), "楽族スピリットが手札に加わった")
    assert(s.players.p1.field.magics.some((m) => m.cardId === GARDENIA_FIELD), "オープンからフィールドに置かれた")
    assert(s.players.p1.life === beforeLife + 1, "ownFieldMagicPlaced が発火してライフ+1")
}

console.log("=== 5. BS49-054-e3: Lv2-3 アタック時 場のマジック枚数ぶん相手の手元破棄 ===")
{
    // 動く：【華】1枚 + 非【華】1枚 = 計2枚 → 相手の手元2枚破棄
    const s = game("054-e3-ok")
    const g = putSpirit(s, "p1", GARDENIA, 2) // Lv2
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    putFieldMagic(s, "p1", ANGEL_SONG)
    s.players.p2.tegamoto.push(VANILLA, CHAUU, NIDHOGG)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: g.instanceId })
    assert(s.players.p2.tegamoto.length === 1, "場のマジック2枚(非【華】含む)ぶん相手手元2枚を破棄")
}
{
    // 動かない：場のマジック0枚なら何もしない
    const s = game("054-e3-zero")
    const g = putSpirit(s, "p1", GARDENIA, 2)
    s.players.p2.tegamoto.push(VANILLA, CHAUU)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: g.instanceId })
    assert(s.players.p2.tegamoto.length === 2, "場のマジック0枚なら相手の手元を破棄しない")
}

console.log("=== 6. BS49-095-e1b/e1c: ライフ保護（Q25656・2枚重複）とデッキ破棄禁止（Q25657） ===")
{
    // Q25656：配置前に相手効果で1減った後、配置後はさらに1まで減り、2回目以降は減らない（2枚あっても上限1）
    const s = game("095-q25656")
    const enemy = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", enemy, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p1.life === 4, "配置前に相手効果でライフ5→4")

    putFieldMagic(s, "p1", GARDENIA_FIELD)
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    resolveAction(s, "p2", enemy, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p1.life === 3, "Q25656：配置後から数え始め、相手効果で1しか減らない(4→3)")

    resolveAction(s, "p2", enemy, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p1.life === 3, "同ターン2回目の相手効果では減らない(3のまま、2枚あっても上限1)")

    // アタックによるライフ減少は止まらない
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: enemy.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 2, "アタックではライフが減る(3→2)")
}
{
    // Q25657：お互いのデッキ破棄は止まるが、《神託》と【Uトリガー】は止まらない
    const s = game("095-q25657")
    putFieldMagic(s, "p1", GARDENIA_FIELD)
    const p1Deck0 = s.players.p1.deck.length
    const p2Deck0 = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["yellow"], "magic")
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 3 }, undefined, ["yellow"], "magic")
    assert(s.players.p2.deck.length === p2Deck0 && s.players.p1.deck.length === p1Deck0, "お互いのデッキ破棄は止まる")

    // 《神託》は止まらない
    s.players.p1.hand.push(HERMES)
    handleAction(s, "p1", { type: "setNexus", handIndex: s.players.p1.hand.length - 1 })
    assert(s.players.p1.deck.length === p1Deck0 - 3, "Q25657：《神託》の3枚トラッシュ置きは止まらない")

    // 【Uトリガー】は止まらない
    const ult = putUltimate(s, "p1", UTRIGGER_ULT, 5) // Lv4
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(s.players.p2.deck.length === p2Deck0 - 1, "Q25657：【Uトリガー】のトラッシュ置きは止まらない")
}

console.log("=== 7. W49-21: BS49-X03-e1 重疲労体数連動（2体・1体・0体・耐性・既重疲労） ===")
{
    // 2体重疲労 → 緑創界神コア2個を自身へ → 相手ライフ2点リザーブ
    const s = game("x03-e1-two")
    const gl = putSpirit(s, "p1", GLADIUS, 1) // Lv1
    const gw = putGrandwalker(s, "p1", HERMES, 3)
    const e1 = putSpirit(s, "p2", VANILLA, 1)
    const e2 = putSpirit(s, "p2", CHAUU, 1)
    const oppRes0 = s.players.p2.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gl.instanceId })
    assert(e1.heavyRested === true && e2.heavyRested === true, "相手2体が重疲労した")
    assert(gl.cores === 3 && gw.cores === 1, "緑創界神のコア2個を自身に置いた")
    assert(s.players.p2.life === 3 && s.players.p2.reserve === oppRes0 + 2, "重疲労2体につき相手ライフ2個をリザーブへ")
}
{
    // 1体重疲労 → 緑創界神コア2個を自身へ → 相手ライフ1点リザーブ
    const s = game("x03-e1-one")
    const gl = putSpirit(s, "p1", GLADIUS, 1)
    const gw = putGrandwalker(s, "p1", HERMES, 3)
    const e1 = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gl.instanceId })
    assert(e1.heavyRested === true, "相手1体が重疲労した")
    assert(gl.cores === 3 && gw.cores === 1, "1体重疲労ならコア2個を置ける")
    assert(s.players.p2.life === 4, "重疲労1体につき相手ライフ1個をリザーブへ")
}
{
    // Q7856（対話あり）：0体指定ならコア2個を置けない
    const s = game("x03-e1-zero-interactive", true)
    const gl = putSpirit(s, "p1", GLADIUS, 1)
    const gw = putGrandwalker(s, "p1", HERMES, 3)
    putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gl.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "重疲労の対象選択(upTo)が出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // 0体指定
    assert(s.pendingChoice === null, "Q7856：0体指定なら【界放：2】の支払い確認が出ない")
    assert(gl.cores === 1 && gw.cores === 3 && s.players.p2.life === 5, "コアもライフも変化しない")
}
{
    // 耐性で重疲労できなかった場合・すでに重疲労の場合も0扱い（コアを置けない）
    const s1 = game("x03-e1-immune")
    const gl1 = putSpirit(s1, "p1", GLADIUS, 1)
    const gw1 = putGrandwalker(s1, "p1", HERMES, 3)
    s1.players.p1.tegamoto.push(VANILLA) // 相手(p1)の手元にカードあり → p2のBS49-075は相手の効果を受けない
    const imm = putUltimate(s1, "p2", IMMUNE_ULT, 3)
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: gl1.instanceId })
    assert(!imm.heavyRested && gl1.cores === 1 && gw1.cores === 3 && s1.players.p2.life === 5, "耐性で重疲労0体ならコアを置けない")

    const s2 = game("x03-e1-already-heavy")
    const gl2 = putSpirit(s2, "p1", GLADIUS, 1)
    const gw2 = putGrandwalker(s2, "p1", HERMES, 3)
    const e = putSpirit(s2, "p2", VANILLA, 1)
    e.isRested = true
    e.heavyRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gl2.instanceId })
    assert(gl2.cores === 1 && gw2.cores === 3 && s2.players.p2.life === 5, "すでに重疲労の相手しかいなければ0体でコアを置けない")
}

console.log("=== 8. BS49-X03-e2a・e2b: Lv2 アタック時 相手バースト禁止 + アタック中自分スピリットすべてBP+15000 ===")
{
    const s = game("x03-e2-lv2")
    const gl = putSpirit(s, "p1", GLADIUS, 3) // Lv2 (BP11000)
    const ally = putSpirit(s, "p1", VANILLA, 1) // アタックしていない味方(BP1000)
    placeBurst(s, "p2", BURST_LIFE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gl.instanceId })
    assert(effectiveBp(s, "p1", gl) === 26000, "Lv2アタック中BS49-X03はBP+15000(11000→26000)")
    assert(effectiveBp(s, "p1", ally) === 1000, "アタックしていない味方はBP+15000されない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.burst === BURST_LIFE && s.players.p2.burstSet === true, "このバトルの間、相手のライフ減少後バーストは発動できない")
    assert(effectiveBp(s, "p1", gl) === 11000, "バトル終了後にBP+15000が切れる")
}
{
    // Lv1ではバースト禁止もBP+15000も起きない
    const s = game("x03-e2-lv1")
    const gl = putSpirit(s, "p1", GLADIUS, 1) // Lv1 (BP7000)
    placeBurst(s, "p2", BURST_LIFE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gl.instanceId })
    assert(effectiveBp(s, "p1", gl) === 7000, "Lv1ではBP+15000されない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.burst === null, "Lv1では相手のバーストが発動する")
}

console.log("すべてのチェックに合格しました 🎉（part2180）")
