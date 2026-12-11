// smoke パート1308（BS30 u01：XUトリガー6枚。N2 は既存の uTrigger の xu 欄で書く。#932・#941）
// 段6 の場の確認（uTrigger.ts）はこの単位で直す。場面8 は直す前は落ちる。
import {
    act,
    assert,
    answerPayConfirm,
    bpBuffOf,
    createGame,
    createInstance,
    getCard,
    lockedFor,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { isTrashWaiting } from "../../shared/rules/waiting"

const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const X04 = "BS30-X04"
const E043 = "BS30-043"
const E045 = "BS30-045"
const E048 = "BS30-048"
const E050 = "BS30-050"
const X07 = "BS30-X07"
const SPIRIT5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5・スピリット）
const BRAVE57 = "BS29-057" // 蛇星鞭サビク（紫・ブレイヴ。043-5 の合体用）
const lv3 = [{ level: 3, cores: 1, bp: 10000 }]
const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, ...extra })
    return id
}
const D = (n: number): string => vanilla(`TEST-D${n}`, n)
const GUARDANY = vanilla("TEST-GA", 2, { effects: [{ id: "TEST-GA-e1", kind: "uTriggerGuard", levels: null }] })
// 相手のアルティメット1体（BP10000・コスト5。X04-2 の破壊対象）
const ULT5 = vanilla("TEST-ULT5", 5, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }, { level: 4, cores: 2, bp: 14000 }] })
// 破壊されたとき、相手のアルティメット1体を破壊するアルティメット（場面8用）
const VENGEFUL = vanilla("TEST-VENGE", 5, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }],
    effects: [{ id: "TEST-VENGE-e1", kind: "triggered", trigger: "onDestroy", levels: null, optional: false,
        action: { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } } }] })
// 破壊されたとき、持ち主が1枚ドローするスピリット／アルティメット（X07-4 の誘発の並び用）
const WATCH_SPIRIT = vanilla("TEST-WS", 5, { effects: [{ id: "TEST-WS-e1", kind: "triggered", trigger: "onDestroy", levels: null, optional: false, action: { type: "draw", count: 1 } }] })
const WATCH_ULT = vanilla("TEST-WU", 5, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }],
    effects: [{ id: "TEST-WU-e1", kind: "triggered", trigger: "onDestroy", levels: null, optional: false, action: { type: "draw", count: 1 } }] })
// 【装甲：緑】のスピリット（045-4：装甲持ちも疲労する）
const ARMORED = vanilla("TEST-ARM", 3, { effects: [{ id: "TEST-ARM-e1", kind: "keyword", keyword: "armor", levels: null, colors: ["green"] }] })

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE)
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
function rigDeck(s: GameState, pid: PlayerId, tops: string[]): void {
    s.players[pid].deck = [...tops, ...Array.from({ length: 40 - tops.length }, () => BASE)]
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言が通る")
}
// pay の「発動する」確認が出ている間、答えて進める（最大10回）
function drainPayConfirms(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 10; i++) {
        const pc = s.pendingChoice
        if (!pc || pc.kind !== "option" || !(pc.options ?? []).includes("発動する")) return
        answerPayConfirm(s, pid)
    }
    throw new Error("pay の確認が解消しない")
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
// デッキから置いた札の枚数（破壊されたカードもトラッシュに入るので、置いた札だけ数える）
function placedCount(s: GameState, pid: PlayerId): number {
    return s.players[pid].trashCards.filter((c) => c === "TEST-D1" || c === "TEST-GA").length
}

console.log("=== 前提：6枚のデータ ===")
{
    assert(getCard(X04).name === "リューマン・ザ・フォーミュラー", "X04 はリューマン・ザ・フォーミュラー")
    assert(getCard(E043).name === "骸骨剣聖エグゾスカル", "043 は骸骨剣聖エグゾスカル")
    assert(getCard(E045).name === "神虎ベンガウル", "045 は神虎ベンガウル")
    assert(getCard(E048).name === "ホワイトフォックス", "048 はホワイトフォックス")
    assert(getCard(E050).name === "砲天使長ファイエル", "050 は砲天使長ファイエル")
    assert(getCard(X07).name === "アルティメット・リーフ・シードラ", "X07 はアルティメット・リーフ・シードラ")
    for (const id of [X04, E043, E045, E048, E050, X07]) {
        assert(JSON.stringify(getCard(id).effects).includes('"xu"'), `${id} は xu を持つ`)
    }
    assert(JSON.stringify(getCard(X04).summonCondition).includes('"atLeast":2'), "X04-1 はスピリット2体")
    assert(JSON.stringify(getCard(E043).summonCondition).includes('"purple"'), "043-1 は紫のスピリット")
    assert(JSON.stringify(getCard(X07).summonCondition).includes('"green","blue"'), "X07-1 は緑/青のスピリット")
    assert(getCard(E043).effects.some((e) => e.kind === "globalConstraint" && (e as { whileCombined?: true }).whileCombined === true && JSON.stringify((e as { constraint: unknown }).constraint).includes("noDeckMill")), "043-5 は合体時のデッキ破棄されない")
    assert(getCard(X07).effects.some((e) => e.kind === "globalConstraint" && JSON.stringify((e as { constraint: unknown }).constraint).includes('"lock":"magic"')), "X07-5 はマジック使用できない")
}

console.log("=== X04 動く：ライフ3でヒットし、U と XU の両方が効く ===")
{
    const s = game("x04-a")
    s.players.p1.life = 3
    const x04 = put(s, "p1", X04, 1)
    put(s, "p2", ULT5, 1)
    const spirit = put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", x04)
    drainPayConfirms(s, "p1")
    assert(s.players.p2.field.ultimates.length === 0, "U のヒットで相手のアルティメットを破壊した")
    assert(s.players.p2.life === 4, "U のヒットで相手のライフが4になった")
    assert(s.players.p2.field.spirits.length === 0, "XU のヒットで相手のスピリットを破壊した")
    assert(x04.isRested === false, "XU のヒットでこのアルティメットが回復した")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
    assert(s.players.p2.deck.length === 38, "相手のデッキが2枚減った")
    void spirit
}
console.log("=== X04 動かない：ライフ4では XU を行わない ===")
{
    const s = game("x04-b")
    s.players.p1.life = 4
    const x04 = put(s, "p1", X04, 1)
    put(s, "p2", ULT5, 1)
    put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", x04)
    drainPayConfirms(s, "p1")
    assert(s.players.p2.field.ultimates.length === 0, "U のヒットで相手のアルティメットを破壊した")
    assert(s.players.p2.field.spirits.length === 1, "XU を行わないので相手のスピリットは残る")
    assert(x04.isRested === true, "XU を行わないので回復しない")
    assert(placedCount(s, "p2") === 1, "置いたのは U の1枚だけ")
}
console.log("=== X04 動く：ガードされてもライフ3なら XU を行う ===")
{
    const s = game("x04-c")
    s.players.p1.life = 3
    const x04 = put(s, "p1", X04, 1)
    put(s, "p2", ULT5, 1)
    put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [GUARDANY, D(1)])
    attack(s, "p1", x04)
    drainPayConfirms(s, "p1")
    assert(s.players.p2.field.ultimates.length === 1, "ガードされたので U のヒット効果は出ない")
    assert(s.players.p2.field.spirits.length === 0, "ガードされても XU が行われ、スピリットを破壊した")
    assert(x04.isRested === false, "XU のヒットで回復した")
    assert(placedCount(s, "p2") === 2, "ガード札と XU の札の2枚が置かれた")
}
console.log("=== 050 動く：ライフ4で払って3になれば段6で XU を行う ===")
{
    const s = game("050-a")
    s.players.p1.life = 4
    s.players.p1.trashCores = 2
    const f050 = put(s, "p1", E050, 2)
    put(s, "p2", ULT5, 1)
    const spirit = put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", f050)
    drainPayConfirms(s, "p1")
    assert(s.players.p2.field.ultimates.length === 0, "U のヒットで相手のアルティメットをデッキの下に戻した")
    assert(s.players.p2.deck.includes("TEST-ULT5"), "戻したアルティメットが相手のデッキにある")
    assert(s.players.p1.life === 5, "払いで4→3になり、XU のヒットでトラッシュのコア2個がライフに置かれて5になった")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアを使い切った")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
    assert(bpBuffOf(s, spirit) === -10000, "XU のヒットで相手のスピリットが BP-10000")
    finishBattle(s, "p2")
    assert(bpBuffOf(s, spirit) === 0, "バトルが終われば BP は戻る")
}
console.log("=== 050 動かない：ライフ4で払えなければ XU を行わない ===")
{
    const s = game("050-b")
    s.players.p1.life = 4
    s.players.p1.trashCores = 2
    const f050 = put(s, "p1", E050, 2)
    const spirit = put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", f050)
    drainPayConfirms(s, "p1")
    assert(s.players.p1.life === 4, "相手にアルティメットがいないので払わず、ライフは4のまま")
    assert(s.players.p1.trashCores === 2, "XU を行わないのでトラッシュのコアは残る")
    assert(placedCount(s, "p2") === 1, "置いたのは U の1枚だけ")
    assert(bpBuffOf(s, spirit) === 0, "XU を行わないので BP は下がらない")
}
console.log("=== 043 動く：Lv4 で XU がヒットし、相手のスピリットのコアすべてをリザーブに置く ===")
{
    const s = game("043-a")
    s.players.p1.life = 3
    put(s, "p1", E043, 2)
    const spirit = put(s, "p2", BASE, 2)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.field.spirits.length === 0, "コアが0個になり消滅した")
    assert(s.players.p2.reserve === 11, "残りのコア1個がリザーブに置かれた（U で1個をボイドへ）")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
    void spirit
}
console.log("=== 043 動く：XU のヒットで相手のアルティメットのコアすべてを置く ===")
{
    const s = game("043-b")
    s.players.p1.life = 3
    put(s, "p1", E043, 2)
    put(s, "p2", ULT5, 3)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.field.ultimates.length === 0, "アルティメットのコアが0個になり消滅した")
    assert(s.players.p2.reserve === 13, "アルティメットのコア3個がリザーブに置かれた")
}
console.log("=== 043 動かない：Lv3 では Uトリガーを行わない ===")
{
    const s = game("043-c")
    s.players.p1.life = 3
    put(s, "p1", E043, 1)
    put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.trashCards.length === 0, "Uトリガーを行わないのでデッキから置かない")
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットは残る")
}
console.log("=== X07 動く：XU がヒットし、コスト7以下のスピリットとアルティメットを同時に破壊する ===")
{
    const s = game("x07-a")
    s.players.p1.life = 3
    put(s, "p1", X07, 1)
    put(s, "p2", WATCH_SPIRIT, 1)
    put(s, "p2", WATCH_ULT, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.life === 4, "U のヒットで相手のライフが4になった（バーストが無くても置ける）")
    assert(s.players.p2.field.spirits.length === 0, "XU のヒットでスピリットを破壊した")
    assert(s.players.p2.field.ultimates.length === 0, "XU のヒットでアルティメットを破壊した")
    assert(s.players.p2.hand.length === 2, "同時に破壊された2体の破壊時がどちらも発火した")
}
console.log("=== X07 動く：スピリットしかいなければスピリットだけ破壊する ===")
{
    const s = game("x07-b")
    s.players.p1.life = 3
    put(s, "p1", X07, 1)
    put(s, "p2", SPIRIT5, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.field.spirits.length === 0, "スピリットを破壊した")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
}
console.log("=== X07 動く：同時破壊は2体とも選んでから破壊待機に入る ===")
{
    const s = game("x07-sim")
    s.interactiveTargets = true
    s.players.p1.life = 3
    put(s, "p1", X07, 1)
    const watchSpirit = put(s, "p2", WATCH_SPIRIT, 1)
    put(s, "p2", SPIRIT5, 1)
    const watchUlt = put(s, "p2", WATCH_ULT, 1)
    put(s, "p2", ULT5, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", s.players.p1.field.ultimates[0]!)
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "target" && pc.pid === "p1", "スピリットを選ぶ選択待ちが立つ")
    assert(pc!.candidates.length === 2, "スピリットの候補は2体")
    assert(s.players.p2.field.spirits.length === 2, "選ぶまでスピリットは場に残る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: watchSpirit.instanceId }) === null, "スピリットを選ぶ")
    // 2体目の選択が立つ間も、選んだスピリットはまだ場に残る（sequence ならここで既に破壊されている）
    const pc2 = s.pendingChoice
    assert(pc2 !== null && pc2.kind === "target" && pc2.pid === "p1", "アルティメットを選ぶ選択待ちが立つ")
    assert(pc2!.candidates.length === 2, "アルティメットの候補は2体")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === watchSpirit.instanceId), "2体目を選ぶ間も、選んだスピリットはまだ場に残る")
    assert(!isTrashWaiting(watchSpirit), "2体目を選ぶ間は、選んだスピリットはまだ破壊待機に入っていない")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: watchUlt.instanceId }) === null, "アルティメットを選ぶ")
    // 2体の破壊時が同時に発火するので、解決順を聞かれる（先頭を選ぶ。残りは続けて解決する）
    const pc3 = s.pendingChoice
    assert(pc3 !== null && pc3.kind === "option" && (pc3.prompt ?? "").includes("同時に発揮する効果があります"), "破壊時の解決順を聞かれる")
    const first = pc3!.options?.[0]
    assert(first !== undefined, "解決順の選択肢がある")
    assert(act(s, "p1", { type: "resolveChoice", option: first! }) === null, "解決順を選ぶ")
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p2.field.spirits.length === 1, "選んだスピリットだけ破壊された")
    assert(s.players.p2.field.ultimates.length === 1, "選んだアルティメットだけ破壊された")
    assert(s.players.p2.hand.length === 2, "同時に破壊された2体の破壊時がどちらも発火した")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
}
console.log("=== 048 動く：XU がヒットし、相手のアルティメットを手札に戻して回復する ===")
{
    const s = game("048-a")
    s.players.p1.life = 3
    const fox = put(s, "p1", E048, 2)
    put(s, "p2", ULT5, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", fox)
    assert(timedHas(s, fox, "unblockable"), "U のヒットでこのバトルの間ブロックされない")
    drainPayConfirms(s, "p1")
    assert(s.players.p2.field.ultimates.length === 0, "XU のヒットで相手のアルティメットを手札に戻した")
    assert(s.players.p2.hand.includes("TEST-ULT5"), "戻したアルティメットが相手の手札にある")
    assert(fox.isRested === false, "XU のヒットで回復した")
}
console.log("=== 048 動かない：相手にアルティメットがいなければ何も起きない ===")
{
    const s = game("048-b")
    s.players.p1.life = 3
    const fox = put(s, "p1", E048, 2)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", fox)
    drainPayConfirms(s, "p1")
    assert(fox.isRested === true, "XU のヒット効果が出ないので回復しない")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
}
console.log("=== 045 動く：XU がヒットし、相手のスピリットとアルティメットすべてを疲労させる ===")
{
    const s = game("045-a")
    s.players.p1.life = 3
    const bengal = put(s, "p1", E045, 2)
    const own1 = put(s, "p1", BASE, 1)
    const own2 = put(s, "p1", BASE, 1)
    own1.isRested = true
    own2.isRested = true
    const armored = put(s, "p2", ARMORED, 1)
    const plain = put(s, "p2", BASE, 1)
    const ult = put(s, "p2", ULT5, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", bengal)
    assert(bengal.cores === 4, "U のヒットでボイドからコア2個が置かれた")
    assert(!own1.isRested && !own2.isRested, "U のヒットで合体していないスピリット2体が回復した")
    assert(armored.isRested === true, "【装甲】持ちのスピリットも XU のヒットで疲労する")
    assert(plain.isRested === true && ult.isRested === true, "相手のスピリットとアルティメットが疲労した")
}
console.log("=== 場面8 動かない：Uトリガーの解決中に場を離れたら XU を行わない ===")
{
    const s = game("scene8-no")
    s.players.p1.life = 3
    const x04 = put(s, "p1", X04, 1)
    put(s, "p2", VENGEFUL, 1)
    put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", x04)
    drainPayConfirms(s, "p1")
    assert(s.players.p1.field.ultimates.length === 0, "破壊時でこのアルティメットが場を離れた")
    assert(s.players.p2.field.ultimates.length === 0, "U のヒットで相手のアルティメットを破壊した")
    assert(placedCount(s, "p2") === 1, "XU を行わないので、置いたのは U の1枚だけ")
    assert(s.players.p2.deck.length === 39, "XU の札は置かれていない")
    assert(s.players.p2.field.spirits.length === 1, "XU のヒット効果が出ないので相手のスピリットは残る")
}
console.log("=== 場面8 動く：場に残っていれば XU を行う ===")
{
    const s = game("scene8-yes")
    s.players.p1.life = 3
    const x04 = put(s, "p1", X04, 1)
    put(s, "p2", ULT5, 1)
    put(s, "p2", BASE, 1)
    rigDeck(s, "p2", [D(1), D(1)])
    attack(s, "p1", x04)
    drainPayConfirms(s, "p1")
    assert(placedCount(s, "p2") === 2, "U と XU でデッキから2枚置いた")
    assert(s.players.p2.field.spirits.length === 0, "XU のヒットで相手のスピリットを破壊した")
    assert(x04.isRested === false, "XU のヒットで回復した")
}
console.log("=== 043-5 動く：合体しているとき、お互いのデッキは破棄されない ===")
{
    const s = game("043-5")
    const e043 = put(s, "p1", E043, 2)
    putCombined(s, "p1", e043, BRAVE57)
    const before = s.players.p1.deck.length
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
    assert(s.players.p1.deck.length === before, "合体中はデッキ破棄が起きない")
    // 分離すれば破棄される
    s.players.p1.field.combinedBraves = []
    e043.braveRefs = []
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
    assert(s.players.p1.deck.length === before - 1, "分離すればデッキ破棄が起きる")
}
console.log("=== X07-5 動く：Lv5 でアタックしている間、相手はマジックを使用できない ===")
{
    const s = game("x07-5")
    const x07 = put(s, "p1", X07, 9)
    attack(s, "p1", x07)
    assert(lockedFor(s, "p2", "magic") === true, "Lv5 のアタック中は相手のマジックが封じられる")
}
console.log("=== X07-5 動かない：Lv4 以下では封じられない ===")
{
    const s = game("x07-5b")
    const x07 = put(s, "p1", X07, 2)
    attack(s, "p1", x07)
    assert(lockedFor(s, "p2", "magic") === false, "Lv4 ではマジックは使える")
}
console.log("すべてのチェックに合格しました 🎉（part1308）")
