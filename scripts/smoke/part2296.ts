// smoke パート2296（BS50-057 北風獣ケブウイ：合体中Lv2・3の風獣コスト8／BS50-062 クリソコラ・ゴレム：ヘファイストスの神託で無償召喚・造兵の破棄で青神話ブレイヴを1コスト召喚／BS51-033 休音獣チンチラスト：緑のオープンでブラフマーを追加回収。部品 G50-18 grantSummonOnHandDiscarded・G51-7 openedExtraToHand の openerColor）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { instAllCosts } from "../../shared/rules"
import { tryFreeSummonOnHandDiscard } from "../../server/src/logic/handFreeSummon"
import { millDeck } from "../../server/src/logic/zones/mill"

const KEBUWI = "BS50-057" // 北風獣ケブウイ（黄・Lv2は2コア）
const FU = "BS49-056" // 西風獣フウジャイウイ（風獣を含む名前）
const CRYSO = "BS50-062" // クリソコラ・ゴレム（青・造兵・Lv2は2コア）
const HEPH = "BS50-X13" // 創界神ヘファイストス（青・創界神ネクサス）
const SINNABAR = "BS50-067" // シンナバー・ゴレム（青・造兵スピリット）
const BLUE_SAGA = "BS50-079" // 神変形ランス・アームズ（青・神話ブレイヴ・造兵）
const YELLOW_BRAVE = "BS19-076" // ジャッククリ（黄・ブレイヴ・神話ではない）
const CHIN = "BS51-033" // ゴッドシーカー 休音獣チンチラスト（緑・Lv2は3コア）
const GREEN_TENSEI = "BS48-035" // 甲羽騎士ツノゼイド（緑・天渡）
const BRAHMA_NEXUS = "BS48-085" // ブラフマーの創造神殿（ブラフマーを含む名前）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・系統なし）
const KERUL = "BS02-063" // 冥犬ケルル・ベロス（黄・想獣・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KEBUWI).name === "北風獣ケブウイ" && getCard(KEBUWI).type === "spirit", "057は北風獣ケブウイのスピリット")
    assert(getCard(FU).name.includes("風獣") && getCard(FU).type === "spirit", "FUはカード名に風獣を含むスピリット")
    assert(getCard(CRYSO).name === "クリソコラ・ゴレム" && getCard(CRYSO).family.includes("造兵"), "062はクリソコラ・ゴレム（造兵）")
    assert(getCard(HEPH).name === "創界神ヘファイストス" && getCard(HEPH).type === "nexus", "HEPHは創界神ヘファイストスのネクサス")
    assert(getCard(SINNABAR).family.includes("造兵") && getCard(SINNABAR).type === "spirit", "SINNABARは造兵のスピリット")
    assert(getCard(BLUE_SAGA).type === "brave" && getCard(BLUE_SAGA).colors.length === 1 && getCard(BLUE_SAGA).colors[0] === "blue", "BLUE_SAGAは青1色のブレイヴ")
    assert(getCard(YELLOW_BRAVE).type === "brave" && getCard(YELLOW_BRAVE).colors[0] === "yellow", "YELLOW_BRAVEは黄のブレイヴ")
    assert(getCard(CHIN).name === "ゴッドシーカー 休音獣チンチラスト" && getCard(CHIN).colors[0] === "green", "CHINは緑のスピリット")
    assert(getCard(GREEN_TENSEI).colors[0] === "green" && getCard(GREEN_TENSEI).family.includes("天渡"), "GREEN_TENSEIは緑の天渡")
    assert(getCard(BRAHMA_NEXUS).name.includes("ブラフマー") && getCard(BRAHMA_NEXUS).type === "nexus", "BRAHMA_NEXUSはブラフマーを含むネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "brave") s.players[pid].field.combinedBraves.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 合体中のブレイヴを、ホストの braveRefs に繋ぐ（part1627 と同じ書き方）
function combine(s: GameState, host: ReturnType<typeof createInstance>, braveCardId: string): void {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return (
        f.spirits.some((x) => x.cardId === cardId) ||
        f.combinedBraves.some((x) => x.cardId === cardId) ||
        f.nexuses.some((x) => x.cardId === cardId) ||
        f.spirits.some((x) => (x.braveRefs ?? []).length > 0 && x.braveRefs!.some((r) => s.players[pid].field.combinedBraves.some((b) => b.instanceId === r.instanceId && b.cardId === cardId)))
    )
}

console.log("=== 1. BS50-057 北風獣ケブウイ：合体中Lv2の風獣すべてのコストを8にする ===")
{
    // 1a: Lv2で合体中：自分の風獣（自身を含む）がコスト8。相手の風獣は4のまま
    const s = game("057-combined-lv2")
    const host = put(s, "p1", KEBUWI, 2)
    const fu = put(s, "p1", FU, 1)
    const oppFu = put(s, "p2", FU, 1)
    combine(s, host, YELLOW_BRAVE)
    assert(instAllCosts(host).includes(8), "1a: 合体中Lv2のケブウイ自身はコスト8")
    assert(instAllCosts(fu).includes(8), "1a: 自分の風獣（西風獣フウジャイウイ）はコスト8")
    assert(!instAllCosts(oppFu).includes(8), "1a: 相手の風獣はコスト8にならない")
    assert(instAllCosts(oppFu).includes(4), "1a: 相手の風獣は元のコスト4のまま")
}
{
    // 1b: 合体していない（Lv2）→ 自分の風獣はコスト4のまま
    const s = game("057-not-combined")
    const host = put(s, "p1", KEBUWI, 2)
    const fu = put(s, "p1", FU, 1)
    assert(!instAllCosts(host).includes(8) && !instAllCosts(fu).includes(8), "1b: 合体していなければコストは8にならない")
}
{
    // 1c: Lv1で合体中 → 効かない
    const s = game("057-lv1-combined")
    const host = put(s, "p1", KEBUWI, 1)
    const fu = put(s, "p1", FU, 1)
    combine(s, host, YELLOW_BRAVE)
    assert(!instAllCosts(fu).includes(8), "1c: Lv1の合体中では風獣のコストは8にならない")
}

console.log("=== 2. BS50-062 クリソコラ・ゴレム：創界神ヘファイストスの神託でデッキからトラッシュに置かれたら、支払わずに召喚 ===")
{
    // 2a: ヘファイストスの効果でデッキの一番上が破棄される → 支払わずに場へ
    const s = game("062-heph-mill")
    const heph = put(s, "p1", HEPH, 0)
    s.players.p1.deck = [CRYSO, VANILLA, VANILLA]
    const reserveBefore = s.players.p1.reserve
    s.currentEffectSource = { pid: "p1", type: "nexus", instanceId: heph.instanceId, cardId: HEPH }
    millDeck(s, "p1", 1, "p1", { sourceType: "nexus", sourceInstanceId: heph.instanceId, sourceCardId: HEPH })
    assert(onField(s, "p1", CRYSO), "2a: 神託で破棄されたクリソコラ・ゴレムが支払わずに召喚された")
    // 無償なので、リザーブの減りは配置したコアの数だけ（コスト支払いの分は無い）
    const placed = s.players.p1.field.spirits.find((x) => x.cardId === CRYSO)
    assert(placed !== undefined && reserveBefore - s.players.p1.reserve === placed.cores, "2a: 無償の召喚：リザーブの減りは配置したコアの数だけ")
}
{
    // 2b: ヘファイストス以外の効果で破棄された → 召喚されずトラッシュに残る
    const s = game("062-other-mill")
    s.players.p1.deck = [CRYSO, VANILLA, VANILLA]
    millDeck(s, "p1", 1, "p1", { sourceType: "spirit" })
    assert(!onField(s, "p1", CRYSO) && s.players.p1.trashCards.includes(CRYSO), "2b: 他の効果で破棄されたら召喚されずトラッシュに残る")
}

console.log("=== 3. BS50-062 Lv2・造兵の破棄：手札の青1色の神話ブレイヴを、1コスト払って召喚できる ===")
{
    // 3a: Lv2・自分のターン・造兵の自分のスピリットの効果で破棄 → 1コスト払って召喚（トラッシュには残らない）
    const s = game("062-discard-ok")
    put(s, "p1", CRYSO, 2)
    const sin = put(s, "p1", SINNABAR, 1)
    s.players.p1.hand = []
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    const reserveBefore = s.players.p1.reserve
    const ok = tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p1")
    assert(ok === true, "3a: 造兵の自分のスピリットの破棄で召喚の誘いが出る")
    assert(!s.players.p1.trashCards.includes(BLUE_SAGA), "3a: 召喚したので神話ブレイヴはトラッシュに残らない")
    assert(onField(s, "p1", BLUE_SAGA), "3a: 神話ブレイヴが場に出た")
    // リザーブの減り ＝ 支払った1コスト ＋ 配置したコア。コストは配置コアを除いた分で1
    const braveOnField = s.players.p1.field.spirits.find((x) => x.cardId === BLUE_SAGA)
    assert(braveOnField !== undefined && reserveBefore - s.players.p1.reserve - braveOnField.cores === 1, "3a: 1コスト支払った（配置したコアを除いたリザーブの減りが1）")
}
{
    // 3b: Lv1 → 効かない（トラッシュに残る）
    const s = game("062-discard-lv1")
    put(s, "p1", CRYSO, 1)
    const sin = put(s, "p1", SINNABAR, 1)
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    assert(tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p1") === false, "3b: Lv1では召喚の誘いが出ない")
    assert(s.players.p1.trashCards.includes(BLUE_SAGA), "3b: Lv1ではトラッシュに残る")
}
{
    // 3c: 破棄したのが造兵でない自分のスピリット → 効かない
    const s = game("062-discard-not-zohei")
    put(s, "p1", CRYSO, 2)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: other.instanceId, cardId: VANILLA, families: [] }
    assert(tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p1") === false, "3c: 造兵でないスピリットの効果では召喚の誘いが出ない")
    assert(s.players.p1.trashCards.includes(BLUE_SAGA), "3c: トラッシュに残る")
}
{
    // 3d: 相手の効果で破棄された → 効かない
    const s = game("062-discard-opponent")
    put(s, "p1", CRYSO, 2)
    const sin = put(s, "p2", SINNABAR, 1)
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p2", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    assert(tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p2") === false, "3d: 相手の効果による破棄では召喚の誘いが出ない")
}
{
    // 3e: 青1色の神話ブレイヴでない（黄のブレイヴ）→ 効かない
    const s = game("062-discard-not-blue")
    put(s, "p1", CRYSO, 2)
    const sin = put(s, "p1", SINNABAR, 1)
    s.players.p1.trashCards.push(YELLOW_BRAVE)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    assert(tryFreeSummonOnHandDiscard(s, "p1", YELLOW_BRAVE, "spirit", "p1") === false, "3e: 青1色の神話ブレイヴでなければ召喚の誘いが出ない")
}
{
    // 3f: 相手のターン → 効かない
    const s = game("062-discard-opp-turn")
    put(s, "p1", CRYSO, 2)
    const sin = put(s, "p1", SINNABAR, 1)
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    s.turnPlayer = "p2"
    assert(tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p1") === false, "3f: 相手のターンでは召喚の誘いが出ない")
}
{
    // 3g: 対話モードでは確認の選択待ちで止まる（断ったときの処理は確認の答えで決まる）
    const s = game("062-discard-interactive", true)
    put(s, "p1", CRYSO, 2)
    const sin = put(s, "p1", SINNABAR, 1)
    s.players.p1.trashCards.push(BLUE_SAGA)
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: sin.instanceId, cardId: SINNABAR, families: ["造兵"] }
    tryFreeSummonOnHandDiscard(s, "p1", BLUE_SAGA, "spirit", "p1")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "3g: 対話では召喚するかの確認で止まる")
}

console.log("=== 4. BS51-033 休音獣チンチラスト：Lv2の緑の効果でオープンしたブラフマーを手札に（部品 openedExtraToHand の openerColor） ===")
{
    // 4a: Lv2（3コア）で召喚 → 自分の緑の効果（自身の召喚時）でオープン。ブラフマー（ネクサス）が手札に加わる
    const s = game("033-lv2-brahma")
    s.players.p1.hand = [CHIN]
    s.players.p1.deck = [BRAHMA_NEXUS, GREEN_TENSEI, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(err === null, `4a: 召喚成功 (${err})`)
    assert(s.players.p1.hand.includes(GREEN_TENSEI), "4a: 元の効果で緑の天渡スピリットを手札に加える")
    assert(s.players.p1.hand.includes(BRAHMA_NEXUS), "4a: Lv2の緑の効果でオープンされたブラフマーを手札に加える")
}
{
    // 4b: Lv1（1コア）→ 追加回収は効かない（元の効果だけ）
    const s = game("033-lv1-no-brahma")
    s.players.p1.hand = [CHIN]
    s.players.p1.deck = [BRAHMA_NEXUS, GREEN_TENSEI, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p1.hand.includes(BRAHMA_NEXUS), "4b: Lv1ではブラフマーを追加で手札に加えない")
}

{
    // 4c: Lv2のチンチラストが場にいても、赤のスピリット（SD54-002 ギラ・ズール）の効果でオープンしたブラフマーは加えない（色が緑でない）
    const s = game("033-red-opener")
    put(s, "p1", CHIN, 3)
    s.players.p1.hand = ["SD54-002"]
    s.players.p1.deck = [BRAHMA_NEXUS, GREEN_TENSEI, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p1.hand.includes(BRAHMA_NEXUS), "4c: 赤の効果でオープンしたブラフマーは緑の効果ではないので加えない")
}
{
    // 4d: 相手のターンに、自分の緑の効果（Lv2のチンチラストの効果）でオープンされても加えない（『自分のターン』）
    const s = game("033-opp-turn")
    const chin = put(s, "p1", CHIN, 3)
    s.players.p1.deck = [BRAHMA_NEXUS, VANILLA, VANILLA, VANILLA]
    s.turnPlayer = "p2"
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: chin.instanceId, cardId: CHIN, colors: ["green"] }
    resolveAction(s, "p1", chin, { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" }] })
    assert(!s.players.p1.hand.includes(BRAHMA_NEXUS), "4d: 相手のターンでは緑の効果のオープンでもブラフマーを加えない")
}
{
    // 4e: 同じ形を自分のターンでやると加わる（4d の対照）
    const s = game("033-own-turn-control")
    const chin = put(s, "p1", CHIN, 3)
    s.players.p1.deck = [BRAHMA_NEXUS, VANILLA, VANILLA, VANILLA]
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: chin.instanceId, cardId: CHIN, colors: ["green"] }
    resolveAction(s, "p1", chin, { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" }] })
    assert(s.players.p1.hand.includes(BRAHMA_NEXUS), "4e（対照）: 自分のターンの緑の効果のオープンならブラフマーを加える")
}

console.log("=== 5. 残りの効果（アタック時・コアの下限）の発火 ===")
function goAttack(s: GameState): void {
    while (s.phase !== "attack") {
        const err = handleAction(s, "p1", { type: "nextPhase" })
        assert(err === null, `アタックステップへ進めない: ${err}`)
    }
}
{
    // 5a: 057 Lv1〜3のアタック時：手札の想獣コスト4以下（冥犬ケルル・ベロス）を支払わずに召喚し、1枚ドロー
    const s = game("057-attack-summon")
    const host = createInstance(KEBUWI, s.turn - 1, 1) // 前のターンに出たので、このターンはアタックできる
    s.players.p1.field.spirits.push(host)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [KERUL]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    goAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "5a: 057がアタックできる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KERUL), "5a: アタック時に想獣（冥犬ケルル・ベロス）を支払わずに召喚")
    assert(s.players.p1.hand.length === 1, `5a: 召喚のあと1枚ドロー（手札1枚・実際 ${s.players.p1.hand.length}）`)
}
{
    // 5b: 057 のコア下限：コア1個のスピリットはコアを外せない（自分の操作でも）。2個なら1個は外せる
    const s = game("057-core-floor")
    const one = put(s, "p1", KEBUWI, 1)
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: one.instanceId, direction: "remove" }) !== null && one.cores === 1, "5b: コア1個のケブウイからはコアを外せない")
    const two = put(s, "p1", KEBUWI, 2)
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: two.instanceId, direction: "remove" }) === null && two.cores === 1, "5b: コア2個からは1個外せる（残りは下限の1）")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: two.instanceId, direction: "remove" }) !== null && two.cores === 1, "5b: 最後の1個は外せない")
}
{
    // 5c: 033 Lv1・Lv2のアタック時：ターンに1回、デッキを4枚オープンして緑の天渡（甲羽騎士ツノゼイド）を手札に加える
    const s = game("033-attack-open")
    const chin = createInstance(CHIN, s.turn - 1, 1)
    s.players.p1.field.spirits.push(chin)
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [GREEN_TENSEI, VANILLA, VANILLA, VANILLA, VANILLA]
    goAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: chin.instanceId }) === null, "5c: 033がアタックできる")
    assert(s.players.p1.hand.includes(GREEN_TENSEI), "5c: アタック時のオープンで緑の天渡を手札に加える")
}

console.log("すべてのチェックに合格しました 🎉（part2296）")
