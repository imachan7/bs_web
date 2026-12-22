// smoke パート1296（BS29 u06：F9① cardPlacedUnderOpponent／F9② destroyedByOwnEffect の sourceType 省略／
// F9③ byAttackOnly の ownSpiritReducedLife 対応／F9④ selfOnly の合体ブレイヴ寄せ／
// F10 removeCores from:["life"] count:"any" の効果形／F11 バースト thenPay の経路 "burst" を ctx で運ぶ。issue #879）
// 新しい部品（F9・F10・F11）の場面だけを入れる（既存の部品だけの節は書かない）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    fireFieldEventTriggers,
    fireSummonTrigger,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MORI = "BS29-067" // 串刺しの森（紫ネクサス・コスト4。067-1：カードが相手のスピリット/アルティメットの下に置かれたときドロー。067-2：下にカードがある相手は回復できない）
const X08 = "BS29-X08" // 蛇帝星鎧ブレイヴピオーズ（紫ブレイヴ・コスト8。X08-1：召喚時にライフのコアを好きなだけトラッシュへ、その数だけ破壊。X08-3：自分の効果で相手のスピリットを破壊/消滅→相手は手札1枚破棄）
const X05 = "BS29-X05" // アルティメット・マンティス（緑アルティメット・コスト8。X05-3：Uトリガーヒットで自分の赤/緑/青に「アタックでライフを減らしたら lifeCrush」を貸与）
const RIGEL = "BS29-064" // 双刃リゲルエッジ（青ブレイヴ・コスト4。064-3：合体アタック中にこのアルティメットが効果で回復したとき、コスト以下の相手スピリット1体を破壊）
const SHIELD = "BS29-078" // ディメンションシールド（白マジック・コスト4。バースト：ライフ減少後。フラッシュは経路で分岐）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5）
const RYUMAN = "BS29-041" // 龍剣聖リューマン・マスターエッジ（赤アルティメット・コスト3）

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
// ブロックされたバトルを最後まで進める（フラッシュはパス）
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

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MORI).name === "串刺しの森" && getCard(MORI).type === "nexus", "067は串刺しの森（ネクサス）")
    assert(getCard(X08).name === "蛇帝星鎧ブレイヴピオーズ" && getCard(X08).type === "brave" && getCard(X08).cost === 8, "X08はブレイヴピオーズ（ブレイヴ・コスト8）")
    assert(getCard(X05).name === "アルティメット・マンティス" && getCard(X05).type === "ultimate" && getCard(X05).cost === 8, "X05はアルティメット・マンティス")
    assert(getCard(RIGEL).name === "双刃リゲルエッジ" && getCard(RIGEL).type === "brave" && getCard(RIGEL).cost === 4, "064は双刃リゲルエッジ（ブレイヴ・コスト4）")
    assert(getCard(SHIELD).name === "ディメンションシールド" && getCard(SHIELD).type === "magic" && getCard(SHIELD).cost === 4, "078はディメンションシールド（マジック・コスト4）")
    assert(JSON.stringify(getCard(MORI).effects).includes("cardPlacedUnderOpponent"), "067-1は新イベント cardPlacedUnderOpponent")
    const x08e2 = getCard(X08).effects.find((e) => e.id === "BS29-X08-e2")
    const x08e3 = getCard(X08).effects.find((e) => e.id === "BS29-X08-e3")
    assert(x08e2 !== undefined && x08e2.kind === "fieldEvent" && x08e2.destroyedByOwnEffect !== undefined && x08e2.destroyedByOwnEffect.sourceType === undefined, "X08-3は destroyedByOwnEffect の sourceType 省略形（破壊）")
    assert(x08e3 !== undefined && x08e3.kind === "fieldEvent" && x08e3.destroyedByOwnEffect !== undefined && x08e3.destroyedByOwnEffect.sourceType === undefined, "X08-3は destroyedByOwnEffect の sourceType 省略形（消滅）")
    assert(JSON.stringify(getCard(X08).effects).includes('"count":"any"'), "X08-1は removeCores count:any")
    assert(JSON.stringify(getCard(X05).effects).includes('"byAttackOnly":true'), "X05-3の貸与エントリは byAttackOnly")
    assert(JSON.stringify(getCard(SHIELD).effects).includes('"magicUsedVia":"burst"'), "078-2は if の magicUsedVia:burst で分岐")
    assert(JSON.stringify(getCard(SHIELD).effects).includes("lendSelfThisBattle"), "078-2の手札使用側は lendSelfThisBattle")
    assert(JSON.stringify(getCard(RIGEL).effects).includes('"refreshSourceTypeFilter"'), "064-3は refreshSourceTypeFilter")
}

console.log("=== F9① 067-1 動く：placeUnder で2枚置いてもドローは1枚（1回の解決で1回・同名でターン1回） ===")
{
    const s = game("part1296-067a")
    put(s, "p1", MORI, 0) // Lv1
    const src = put(s, "p1", VANILLA, 1)
    const foe1 = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "placeUnder", count: 2 })
    assert((foe1.underCards ?? []).length === 2, "相手のスピリットの下に2枚置かれた")
    assert(s.players.p1.hand.length === 1, "2枚置いてもドローは1枚だけ")
    assert(s.players.p2.deck.length === 38, "相手のデッキは2枚減った")
    resolveAction(s, "p1", src, { type: "placeUnder", count: 1 })
    assert((foe1.underCards ?? []).length === 3, "もう1枚置かれた")
    assert(s.players.p1.hand.length === 1, "同じターン2回目の配置ではドローしない（ターンに1回・同名共通）")
}

console.log("=== F9① 067-1 動く：相手が placeUnderSelf で自分のスピリットの下に置いてもドローする ===")
{
    const s = game("part1296-067b")
    put(s, "p1", MORI, 0)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "placeUnderSelf", from: "deck", upTo: 2 })
    assert((foe.underCards ?? []).length === 2, "相手は自分のスピリットの下に2枚置いた")
    assert(s.players.p1.hand.length === 1, "相手のスピリットの下に置かれたので1枚ドローした")
}

console.log("=== F9① 067-1 動かない：メインステップの配置ではドローしない（アタックステップ限定） ===")
{
    const s = game("part1296-067c")
    s.phase = "main"
    put(s, "p1", MORI, 0)
    const src = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "placeUnder", count: 1 })
    assert((foe.underCards ?? []).length === 1, "カードは置かれた")
    assert(s.players.p1.hand.length === 0, "メインステップではドローしない")
}

console.log("=== F9② X08-3 動く：自分の効果で相手のスピリットを破壊すると、相手は手札1枚を破棄する ===")
{
    const s = game("part1296-x08a")
    const host = put(s, "p1", RED5, 1)
    putCombined(s, "p1", host, X08)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p1", host, { type: "destroy", count: 1 })
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットは破壊された")
    assert(s.players.p2.hand.length === 2, "相手は手札1枚を破棄した")
    assert(s.players.p1.hand.length === 0, "自分の手札は減らない")
}

console.log("=== F9② X08-3 動く：自分のコア除去効果で相手のスピリットを消滅させても、相手は手札1枚を破棄する ===")
{
    const s = game("part1296-x08b")
    const host = put(s, "p1", RED5, 1)
    putCombined(s, "p1", host, X08)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p1", host, { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", count: 1 })
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットは消滅した")
    assert(s.players.p2.hand.length === 2, "相手は手札1枚を破棄した")
    assert(s.players.p1.hand.length === 2, "自分の手札は減らない（破棄させる相手を取り違えない）")
}

console.log("=== F9② X08-3 動かない：バトルで破壊したときは手札を破棄しない ===")
{
    const s = game("part1296-x08c")
    const host = put(s, "p1", RED5, 1)
    putCombined(s, "p1", host, X08)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    attack(s, "p1", host)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p2.trashCards.includes(VANILLA), "ブロッカーはバトルで破壊された")
    assert(s.players.p2.hand.length === 3, "バトル破壊では手札は破棄しない")
}

console.log("=== F9③ X05-3 動く：Uトリガーヒット後のアタックでライフを減らすと、さらに1個リザーブへ（効果の減少では増えない） ===")
{
    const s = game("part1296-x05a")
    const x05 = put(s, "p1", X05, 3) // Lv4（Uトリガーあり）
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", x05)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 3, "アタックで1個＋貸与の lifeCrush で1個、ライフは合計2個減った")
    assert(s.players.p2.reserve === 12, "減った2個はどちらも相手のリザーブへ置かれた")
    // 同じターンの間、効果でライフを減らしても貸与は発揮しない（byAttackOnly はアタックだけ）
    resolveAction(s, "p1", x05, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 2, "効果による減少は1個だけ（貸与は重ならない）")
    assert(s.players.p2.reserve === 13, "リザーブは1個だけ増えた")
}

console.log("=== F9④ 064-3 動く：合体アタック中に効果で回復すると、合体コスト以下の相手スピリット1体を破壊する ===")
{
    const s = game("part1296-064a")
    const host = put(s, "p1", RYUMAN, 1) // コスト3のアルティメット（ブレイヴ込みの合体コストは3+4=7）
    putCombined(s, "p1", host, RIGEL)
    put(s, "p2", VANILLA, 1) // コスト1（対象になる）
    put(s, "p2", RED5, 1) // コスト5（対象になる）
    const huge = put(s, "p2", "BS03-101", 1) // ボルカノ・ゴレム（コスト8。合体コスト7を超えるので破壊されない）
    attack(s, "p1", host)
    assert(host.isRested === true, "アタッカーは疲労している（前提）")
    resolveAction(s, "p1", host, { type: "refresh", target: "self" })
    assert(host.isRested === false, "効果で回復した")
    assert(s.players.p2.field.spirits.length === 2, "相手のスピリット1体だけが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === huge.instanceId), "合体コストを超えるスピリットは破壊されない")
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.trashCards[0] !== "BS03-101", "破壊されたのは合体コスト以下のスピリット")
    finishBattle(s, "p2")
}

console.log("=== F9④ 064-3 動かない：ブロック側のバトルで回復しても破壊しない ===")
{
    const s = game("part1296-064b")
    s.turnPlayer = "p2"
    const host = put(s, "p1", RYUMAN, 1)
    putCombined(s, "p1", host, RIGEL)
    const foe = put(s, "p2", RED5, 1)
    attack(s, "p2", foe)
    assert(declareBlock(s, "p1", host.instanceId) === null, "合体アルティメットでブロックできる")
    assert(host.isRested === true, "ブロッカーは疲労している（前提）")
    resolveAction(s, "p1", host, { type: "refresh", target: "self" })
    assert(host.isRested === false, "効果で回復した")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === foe.instanceId), "ブロック側のバトルでは破壊は発揮しない（アタッカーは場に残る）")
    finishBlockedBattle(s)
}

console.log("=== F10 X08-1 動く：ライフのコア2個をトラッシュに置き、相手のスピリット2体を破壊する ===")
{
    const s = game("part1296-x08d", true)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const x08 = createInstance(X08, s.turn, 1)
    s.players.p1.field.spirits.push(x08)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", x08)
    // 選択待ちに答える（コアを置く数は「2」、対象は先頭から）
    for (let guard = 0; guard < 20 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (pc.options ?? []).includes("2") ? "2" : pc.options?.[0] ?? ""
            assert(act(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択肢「${opt}」を選ぶ`)
        } else if (pc.kind === "target") {
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "対象を選ぶ")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice" }) === null, "選択に答える")
        }
    }
    assert(s.pendingChoice === null || s.pendingChoice === undefined, "選択待ちは解消した")
    assert(s.players.p1.life === 3, "ライフのコア2個を置いた（5→3）")
    assert(s.players.p1.trashCores === 2, "置いたコアはトラッシュへ")
    assert(s.players.p2.field.spirits.length === 1, "置いた数だけ相手のスピリットを破壊した（3体→1体）")
    assert(s.players.p2.trashCards.length === 2, "破壊された2体はトラッシュへ")
}

console.log("=== F10 X08-1 動く：ライフを全部置くとライフ0で敗北する（特例なし） ===")
{
    const s = game("part1296-x08e")
    s.players.p1.life = 2
    const x08 = createInstance(X08, s.turn, 1)
    s.players.p1.field.spirits.push(x08)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", x08)
    assert(s.players.p1.life === 0, "ライフのコアを全部置けた（2→0）")
    assert(s.players.p1.trashCores === 2, "置いたコアはトラッシュへ")
    assert(s.winner === "p2", "ライフ0で敗北した")
}

console.log("=== F11 078-2 動く：バースト経由（thenPay）では、ライフを減らした相手を破壊する ===")
{
    const s = game("part1296-078a")
    s.players.p1.burst = SHIELD
    s.players.p1.burstSet = true
    const attacker = put(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false, lifeDamagers: [attacker.instanceId] }
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged")
    assert(s.players.p2.field.spirits.length === 0, "ライフを減らした相手のスピリットは破壊された")
    assert(s.players.p2.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ")
    assert(s.players.p1.reserve === 6, "thenPay のコスト4を支払った（10→6）")
    assert(s.endAttackStepAfterBattle === true, "バースト効果でアタックステップ終了が立った")
    assert(s.players.p1.burst === null, "バーストは消費された")
}

console.log("=== F11 078-2 動く：手札から使うと貸与になり、ライフが減ったときに減らした相手を破壊する ===")
{
    const s = game("part1296-078b")
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", RED5, 1)
    s.players.p1.hand = [SHIELD]
    attack(s, "p2", attacker)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでディメンションシールドを使用する")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === attacker.instanceId), "使用した時点ではアタッカーは破壊されない（バースト経由の分岐ではない）")
    assert(s.players.p1.battleVirtualInstances.length === 1, "このバトルの間の貸与が積まれた")
    assert(s.players.p1.reserve === 6, "コスト4を支払った（10→6）")
    finishBattle(s, "p1")
    assert(s.players.p1.life === 4, "アタックでライフが1個減った")
    assert(s.players.p2.trashCards.includes(RED5), "ライフを減らしたアタッカーは貸与の効果で破壊された")
    assert(s.players.p2.field.spirits.length === 0, "アタッカーは場に残らない")
}

console.log("すべてのチェックに合格しました 🎉（part1296）")
