// smoke パート1401（BS32 u12：F23 強襲の代替支払い／F24 ネクサスのコストによる禁止／F25 levelAs の subjectFilter。issue #1205）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { attachBrave } from "../../server/src/logic/brave"
import { burstActivationForbidden, magicColorBanned } from "../../shared/rules/constraints"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FALCONIA = "BS07-052" // 隼の剣士ファルコニア（青・コスト5・強襲1）
const NEXUS_CARD = "BS02-085" // トパーズの流星（黄・ネクサス・コスト3）
const HOST4 = "BS03-089" // ディープ・アーノルド（青・コスト4・バニラ）
const HOST3 = "BS01-008" // メタルバーン（赤・コスト3・バニラ）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

// 場面用：コストだけ違う効果なしネクサス
for (const cost of [4, 5, 6]) {
    CARD_DB.set(`TEST-1205-NEXUS${cost}`, {
        ...getCard(NEXUS_CARD),
        cardId: `TEST-1205-NEXUS${cost}`,
        name: `場面用ネクサス${cost}`,
        cost,
        effects: [],
    })
}
// 場面用：フラッシュで1枚引くマジック（コスト4・6）
for (const cost of [4, 6]) {
    CARD_DB.set(`TEST-1205-MAGIC${cost}`, {
        ...getCard("BS01-117"),
        cardId: `TEST-1205-MAGIC${cost}`,
        name: `場面用マジック${cost}`,
        cost,
        reduction: [],
        effects: [{ id: `TEST-1205-MAGIC${cost}-e1`, kind: "magic", timing: "flash", action: { type: "draw", count: 1 } } as never],
    })
}
// 場面用：コスト5のSバースト（自分のライフ減少後、1枚引く）
CARD_DB.set("TEST-1205-SBURST5", {
    ...getCard("BS01-117"),
    cardId: "TEST-1205-SBURST5",
    name: "場面用Sバースト5",
    cost: 5,
    reduction: [],
    effects: [
        {
            id: "TEST-1205-SBURST5-e1",
            kind: "burst",
            event: "ownLifeDamaged",
            sBurst: true,
            action: { type: "draw", count: 1 },
        } as never,
    ],
})
// 場面用：コスト6のSバースト（自分のライフ減少後、1枚引く）
CARD_DB.set("TEST-1205-SBURST6", {
    ...getCard("TEST-1205-SBURST5"),
    cardId: "TEST-1205-SBURST6",
    name: "場面用Sバースト6",
    cost: 6,
    effects: [
        {
            id: "TEST-1205-SBURST6-e1",
            kind: "burst",
            event: "ownLifeDamaged",
            sBurst: true,
            action: { type: "draw", count: 1 },
        } as never,
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS32-051").name === "ガンダーラ・ハイドラ" && getCard("BS32-051").cost === 5, "051はガンダーラ・ハイドラ")
    assert(getCard("BS32-052").name === "紫蓮明王" && getCard("BS32-052").levels[1]!.cores === 3, "052は紫蓮明王（Lv2はコア3）")
    assert(getCard("BS32-053").name === "ホオジロタイガー" && getCard("BS32-053").levels[2]!.bp === 20000, "053はホオジロタイガー（Lv3 BP20000）")
    assert(getCard("BS32-061").name === "護法ゴレム" && getCard("BS32-061").type === "brave", "061は護法ゴレム（ブレイヴ）")
    assert(getCard("P055").name === "プリふじさん", "P055はプリふじさん")
    assert(getCard(FALCONIA).effect.includes("強襲"), "ファルコニアは強襲を持つ")
    assert(getCard(NEXUS_CARD).type === "nexus", "トパーズの流星はネクサス")
    assert(getCard(HOST4).cost === 4 && getCard(HOST3).cost === 3, "合体先候補のコスト")
    assert(getCard(ULTIMATE).type === "ultimate", "ドラグサウルスはアルティメット")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
function answer(s: GameState, pid: PlayerId, option: string): void {
    assert(
        s.pendingChoice?.options?.includes(option) === true,
        `「${option}」を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}／${(s.pendingChoice?.options ?? []).join("・")}）`,
    )
    assert(act(s, pid, { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}
function answerIfOffered(s: GameState, pid: PlayerId, option: string): void {
    if (s.pendingChoice?.options?.includes(option)) answer(s, pid, option)
}
function answerCard(s: GameState, pid: PlayerId, cardIndex: number): void {
    assert(s.pendingChoice?.cardIndices?.includes(cardIndex) === true, `カード${cardIndex}を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, pid, { type: "resolveChoice", cardIndex }) === null, `カード${cardIndex}を選ぶ`)
}
function closeFlash(s: GameState): void {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュをパスする")
    }
}
// 強襲の発動確認から支払いまでを進める（支払い方の選択肢があれば prefer を選ぶ）
function resolveKyoshu(s: GameState, prefer?: string): void {
    answerIfOffered(s, "p1", "発動する")
    answerIfOffered(s, "p1", "発動する")
    if (prefer !== undefined && s.pendingChoice?.options?.includes(prefer)) answer(s, "p1", prefer)
    if (s.pendingChoice?.cardIndices !== undefined) answerCard(s, "p1", s.pendingChoice.cardIndices[0]!)
    if (s.pendingChoice?.candidates !== undefined && s.pendingChoice.candidates.length > 0) {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "対象を選ぶ")
    }
}

console.log("=== F23 動く：回復状態のネクサスが無くても、トラッシュのネクサスカードを手札に戻して強襲で回復する ===")
{
    const s = game("1401-f23-ok")
    const me = put(s, "p1", "BS32-051", 2) // Lv2
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "051がアタックする")
    resolveKyoshu(s)
    assert(s.players.p1.hand.includes(NEXUS_CARD), "トラッシュのネクサスカードが手札に戻った")
    assert(!s.players.p1.trashCards.includes(NEXUS_CARD), "トラッシュからは無くなった")
    assert(me.isRested !== true, "強襲で回復した（疲労していない）")
    assert(me.kyoshuUsed?.count === 1, "強襲の回数を1回使った")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23：代替で払った分も強襲の回数上限に数える（2回まで、3回目は発揮しない） ===")
{
    const s = game("1401-f23-limit")
    const me = put(s, "p1", "BS32-051", 2)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD, NEXUS_CARD, NEXUS_CARD]
    for (let i = 1; i <= 2; i++) {
        assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, `${i}回目のアタック`)
        resolveKyoshu(s)
        assert(me.isRested !== true, `${i}回目も回復した`)
        closeFlash(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
    }
    assert(s.players.p1.hand.filter((id) => id === NEXUS_CARD).length === 2, "ネクサスカードは2枚だけ手札に戻った")
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "3回目のアタック")
    answerIfOffered(s, "p1", "発動する")
    answerIfOffered(s, "p1", "発動する")
    assert(me.isRested === true, "3回目は回復しない")
    assert(me.kyoshuUsed?.count === 2, "回数は2回のまま")
    assert(s.players.p1.hand.filter((id) => id === NEXUS_CARD).length === 2, "3回目は手札に戻らない")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23 動かない：トラッシュにネクサスカードが無く回復状態のネクサスも無ければ払えない ===")
{
    const s = game("1401-f23-none")
    const me = put(s, "p1", "BS32-051", 2)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [VANILLA]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "051がアタックする")
    assert(!s.pendingChoice?.options?.includes("発動する"), "払えないので確認が出ない")
    assert(me.isRested === true, "回復しない")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23 動かない：Lv1では代替を使えない／相手のアタックステップでは使えない ===")
{
    const s = game("1401-f23-lv1")
    const me = put(s, "p1", "BS32-051", 1) // Lv1
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv1の051がアタックする")
    assert(!s.pendingChoice?.options?.includes("発動する"), "Lv1では代替で払えないので確認が出ない")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")

    // 相手のアタックステップ：ブロック時の強襲（蹴撃の戦場跡Lv2）でも代替は使えない
    const s2 = game("1401-f23-opp-step")
    s2.turnPlayer = "p2"
    put(s2, "p1", "BS32-051", 2)
    const falconia = put(s2, "p1", FALCONIA, 1)
    const battlefield = put(s2, "p1", "BS07-066", 2) // Lv2
    battlefield.isRested = true // 通常のネクサス疲労では払えない状態にする
    const attacker = put(s2, "p2", VANILLA, 1)
    s2.players.p1.trashCards = [NEXUS_CARD]
    assert(act(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    closeFlash(s2)
    assert(act(s2, "p1", { type: "block", instanceId: falconia.instanceId }) === null, "ファルコニアがブロックする")
    assert(!s2.pendingChoice?.options?.includes("発動する"), "相手のアタックステップでは代替で払えないので確認が出ない")
    assert(s2.players.p1.trashCards.includes(NEXUS_CARD), "トラッシュのネクサスカードはそのまま")
}

console.log("=== F23 動かない：手札を増やせない状態では代替で払えない ===")
{
    const s = game("1401-f23-handgain")
    const me = put(s, "p1", "BS32-051", 2)
    // エメラルドフィールド（ドローステップ以外では手札を増やせない）を場に置く
    const field = createInstance("BS19-103", s.turn - 1, 0)
    s.players.p1.field.magics.push(field)
    refreshLevelAsOverrides(s)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "051がアタックする")
    assert(!s.pendingChoice?.options?.includes("発動する"), `手札に戻せないので確認が出ない（${s.pendingChoice?.prompt ?? "なし"}／${(s.pendingChoice?.options ?? []).join("・")}）`)
    assert(me.isRested === true, "回復しない")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23 P055変わる挙動：効果では疲労しない状態ではP055の代替に使えない ===")
{
    const s = game("1401-f23-p055-locked")
    const falconia = put(s, "p1", FALCONIA, 1)
    put(s, "p1", "P055", 1)
    // フレイムフィールド（お互いのスピリットは効果で疲労しない）を場に置く
    const field = createInstance("BS19-099", s.turn - 1, 0)
    s.players.p1.field.magics.push(field)
    refreshLevelAsOverrides(s)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: falconia.instanceId }) === null, "ファルコニアがアタックする")
    assert(!s.pendingChoice?.options?.includes("発動する"), `代替で払えないので確認が出ない（${s.pendingChoice?.prompt ?? "なし"}／${(s.pendingChoice?.options ?? []).join("・")}）`)
    assert(falconia.isRested === true, "回復しない")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23：両方払えるなら支払い方を選べる（代替を選ぶとネクサスは疲労しない／ネクサスを選ぶとトラッシュはそのまま） ===")
{
    const setup = (seed: string) => {
        const s = game(seed)
        const me = put(s, "p1", "BS32-051", 2)
        const nexus = put(s, "p1", "TEST-1205-NEXUS4", 0)
        put(s, "p2", VANILLA, 1)
        s.players.p1.trashCards = [NEXUS_CARD]
        assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "051がアタックする")
        answerIfOffered(s, "p1", "発動する")
        answerIfOffered(s, "p1", "発動する")
        return { s, me, nexus }
    }
    const a = setup("1401-f23-choose-alt")
    assert(
        JSON.stringify(a.s.pendingChoice?.options) === JSON.stringify(["ネクサスを疲労させる", "トラッシュのネクサスカードを手札に戻す"]),
        `支払い方の選択肢が並ぶ（${(a.s.pendingChoice?.options ?? []).join("・")}）`,
    )
    answer(a.s, "p1", "トラッシュのネクサスカードを手札に戻す")
    if (a.s.pendingChoice?.cardIndices !== undefined) answerCard(a.s, "p1", a.s.pendingChoice.cardIndices[0]!)
    assert(a.nexus.isRested !== true, "代替を選ぶとネクサスは疲労しない")
    assert(a.s.players.p1.hand.includes(NEXUS_CARD), "ネクサスカードが手札に戻った")
    assert(a.me.isRested !== true, "回復した")
    closeFlash(a.s)
    assert(act(a.s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")

    const b = setup("1401-f23-choose-nexus")
    answer(b.s, "p1", "ネクサスを疲労させる")
    assert(b.nexus.isRested === true, "ネクサスを選ぶとネクサスが疲労する")
    assert(b.s.players.p1.trashCards.includes(NEXUS_CARD), "トラッシュのネクサスカードはそのまま")
    assert(b.me.isRested !== true, "回復した")
    closeFlash(b.s)
    assert(act(b.s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23：051が2体いても選択肢の文言は1つで、戻るのは1枚だけ ===")
{
    const s = game("1401-f23-two-051")
    const me = put(s, "p1", "BS32-051", 2)
    put(s, "p1", "BS32-051", 2)
    const nexus = put(s, "p1", "TEST-1205-NEXUS4", 0)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD, NEXUS_CARD]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "051がアタックする")
    answerIfOffered(s, "p1", "発動する")
    answerIfOffered(s, "p1", "発動する")
    const labels = s.pendingChoice?.options ?? []
    assert(
        JSON.stringify(labels) === JSON.stringify(["ネクサスを疲労させる", "トラッシュのネクサスカードを手札に戻す"]),
        `051が2体いても文言は1つ（${labels.join("・")}）`,
    )
    answer(s, "p1", "トラッシュのネクサスカードを手札に戻す")
    if (s.pendingChoice?.cardIndices !== undefined) answerCard(s, "p1", s.pendingChoice.cardIndices[0]!)
    assert(s.players.p1.hand.filter((id) => id === NEXUS_CARD).length === 1, "手札に戻るのは1枚だけ")
    assert(nexus.isRested !== true, "ネクサスは疲労しない")
    assert(me.isRested !== true, "回復した")
    assert(me.kyoshuUsed?.count === 1, "強襲の回数は1回分だけ減る")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23：P055が2体いると疲労させる個体を選べる（2体目を選ぶと2体目だけが疲労する） ===")
{
    // ネクサスも払える：文言を選んだ後に発生源を選ぶ
    const s = game("1401-f23-two-p055")
    const falconia = put(s, "p1", FALCONIA, 1)
    const p055a = put(s, "p1", "P055", 1)
    const p055b = put(s, "p1", "P055", 1)
    const nexus = put(s, "p1", "TEST-1205-NEXUS4", 0)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: falconia.instanceId }) === null, "ファルコニアがアタックする")
    answerIfOffered(s, "p1", "発動する")
    answerIfOffered(s, "p1", "発動する")
    const labels = s.pendingChoice?.options ?? []
    assert(
        JSON.stringify(labels) === JSON.stringify(["ネクサスを疲労させる", "プリふじさんを疲労させる"]),
        `P055が2体いても文言は1つ（${labels.join("・")}）`,
    )
    answer(s, "p1", "プリふじさんを疲労させる")
    assert(
        JSON.stringify([...(s.pendingChoice?.candidates ?? [])].sort()) === JSON.stringify([p055a.instanceId, p055b.instanceId].sort()),
        `続けて発生源を選ぶ（候補: ${(s.pendingChoice?.candidates ?? []).join("・")}）`,
    )
    assert(act(s, "p1", { type: "resolveChoice", instanceId: p055b.instanceId }) === null, "2体目を選ぶ")
    assert(p055b.isRested === true, "2体目が疲労した")
    assert(p055a.isRested !== true, "1体目は疲労しない")
    assert(nexus.isRested !== true, "ネクサスは疲労しない")
    assert(falconia.isRested !== true, "ファルコニアが回復した")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")

    // ネクサスが無い：文言の選択なしで発生源の選択が出る
    const s2 = game("1401-f23-two-p055-no-nexus")
    const falconia2 = put(s2, "p1", FALCONIA, 1)
    const p055c = put(s2, "p1", "P055", 1)
    const p055d = put(s2, "p1", "P055", 1)
    put(s2, "p2", VANILLA, 1)
    assert(act(s2, "p1", { type: "attack", instanceId: falconia2.instanceId }) === null, "ファルコニアがアタックする")
    answerIfOffered(s2, "p1", "発動する")
    answerIfOffered(s2, "p1", "発動する")
    assert(
        JSON.stringify([...(s2.pendingChoice?.candidates ?? [])].sort()) === JSON.stringify([p055c.instanceId, p055d.instanceId].sort()),
        `ネクサスが無くても発生源を選ぶ（${s2.pendingChoice?.prompt ?? "選択待ちなし"}）`,
    )
    assert(act(s2, "p1", { type: "resolveChoice", instanceId: p055d.instanceId }) === null, "2体目を選ぶ")
    assert(p055d.isRested === true && p055c.isRested !== true, "2体目だけが疲労する")
    assert(falconia2.isRested !== true, "ファルコニアが回復した")
    closeFlash(s2)
    assert(act(s2, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23：他の自分のスピリットの強襲にも代替を使える ===")
{
    const s = game("1401-f23-other")
    put(s, "p1", "BS32-051", 2)
    const falconia = put(s, "p1", FALCONIA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [NEXUS_CARD]
    assert(act(s, "p1", { type: "attack", instanceId: falconia.instanceId }) === null, "ファルコニアがアタックする")
    resolveKyoshu(s)
    assert(s.players.p1.hand.includes(NEXUS_CARD), "ネクサスカードが手札に戻った")
    assert(falconia.isRested !== true, "ファルコニアが回復した")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F23 P055回帰：ネクサスが無くてもP055を疲労させて回復する／両方払えるなら選んだ方だけ疲労する ===")
{
    const s = game("1401-f23-p055")
    const falconia = put(s, "p1", FALCONIA, 1)
    const p055 = put(s, "p1", "P055", 1)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: falconia.instanceId }) === null, "ファルコニアがアタックする")
    resolveKyoshu(s)
    assert(p055.isRested === true, "P055が疲労した")
    assert(falconia.isRested !== true, "ファルコニアが回復した")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")

    const s2 = game("1401-f23-p055-choose")
    const falconia2 = put(s2, "p1", FALCONIA, 1)
    const p055b = put(s2, "p1", "P055", 1)
    const nexus = put(s2, "p1", "TEST-1205-NEXUS4", 0)
    put(s2, "p2", VANILLA, 1)
    assert(act(s2, "p1", { type: "attack", instanceId: falconia2.instanceId }) === null, "ファルコニアがアタックする")
    answerIfOffered(s2, "p1", "発動する")
    answerIfOffered(s2, "p1", "発動する")
    answer(s2, "p1", "プリふじさんを疲労させる")
    assert(p055b.isRested === true && nexus.isRested !== true, "選んだP055だけが疲労する")
    assert(falconia2.isRested !== true, "回復した")
    closeFlash(s2)
    assert(act(s2, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
}

console.log("=== F24 動く：自分のネクサスと同じコストの相手のバースト・マジックは止まる ===")
{
    const s = game("1401-f24-ok")
    const me = put(s, "p1", "BS32-052", 3) // Lv2
    put(s, "p1", "TEST-1205-NEXUS4", 0)
    put(s, "p1", "TEST-1205-NEXUS5", 0)
    put(s, "p2", VANILLA, 1)
    // 判定口の直接確認（疲労ネクサスも数える）
    s.players.p1.field.nexuses[0]!.isRested = true
    refreshLevelAsOverrides(s)
    assert(burstActivationForbidden(s, "p2", "ownLifeDamaged", "TEST-1205-SBURST5"), "コスト5のバーストは発動できない")
    assert(magicColorBanned(s, "p2", ["blue"], 4, true), "コスト4のマジックは使用できない（疲労ネクサスも数える）")
    assert(!burstActivationForbidden(s, "p2", "ownLifeDamaged", "TEST-1205-SBURST6"), "コスト6のバーストは止まらない")
    assert(!magicColorBanned(s, "p2", ["blue"], 6, true), "コスト6のマジックは止まらない")
    assert(!magicColorBanned(s, "p1", ["blue"], 4, true), "自分のマジックは止まらない")
    // ステップの途中でコスト6のネクサスが増えると禁止も増える
    put(s, "p1", "TEST-1205-NEXUS6", 0)
    assert(magicColorBanned(s, "p2", ["blue"], 6, true), "コスト6のネクサスを配置するとコスト6も禁止になる")
    assert(me.isRested !== true, "前提：052は回復状態")
}

console.log("=== F24 統合：相手はコスト5のSバーストを発動できずセットされたまま残る／コスト6は発動できる ===")
{
    const setup = (seed: string, burstId: string) => {
        const s = game(seed)
        const me = put(s, "p1", "BS32-052", 3)
        put(s, "p1", "TEST-1205-NEXUS4", 0)
        put(s, "p1", "TEST-1205-NEXUS5", 0)
        put(s, "p2", VANILLA, 1)
        s.players.p2.burst = burstId
        s.players.p2.burstSet = true
        assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "052がアタックする")
        answerIfOffered(s, "p1", "発動しない")
        closeFlash(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
        return s
    }
    const s = setup("1401-f24-burst-blocked", "TEST-1205-SBURST5")
    assert(s.players.p2.burstSet === true, "コスト5のSバーストはセットされたまま残る")
    assert(s.players.p2.hand.length === 0, "バースト効果で引いていない")
    const s2 = setup("1401-f24-burst-ok", "TEST-1205-SBURST6")
    answerIfOffered(s2, "p2", "発動する")
    assert(s2.players.p2.hand.length === 1, "コスト6のSバーストは発動して1枚引いた")
}

console.log("=== F24 統合：フラッシュで相手のコスト4マジックは使用できず、コスト6は使用できる ===")
{
    const s = game("1401-f24-magic")
    const me = put(s, "p1", "BS32-052", 3)
    put(s, "p1", "TEST-1205-NEXUS4", 0)
    put(s, "p1", "TEST-1205-NEXUS5", 0)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["TEST-1205-MAGIC4", "TEST-1205-MAGIC6"]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "052がアタックする")
    answerIfOffered(s, "p1", "発動しない")
    // フラッシュ優先権は防御側から
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, `コスト4のマジックは使用できない（拒否: ${err}）`)
    assert(s.players.p2.hand.length === 2, "手札は減っていない")
    assert(act(s, "p2", { type: "castMagic", handIndex: 1, timing: "flash" }) === null, "コスト6のマジックは使用できる")
    assert(s.players.p2.hand.length === 2, "コスト6を使って1枚引き、手札は2枚のまま")
}

console.log("=== F24 動かない：Lv1・相手のアタックステップ・メインステップでは止まらない ===")
{
    const s = game("1401-f24-lv1")
    put(s, "p1", "BS32-052", 1) // Lv1
    put(s, "p1", "TEST-1205-NEXUS5", 0)
    assert(!burstActivationForbidden(s, "p2", "ownLifeDamaged", "TEST-1205-SBURST5"), "Lv1では止まらない")
    assert(!magicColorBanned(s, "p2", ["blue"], 5, true), "Lv1ではマジックも止まらない")

    const s2 = game("1401-f24-opp-step")
    put(s2, "p1", "BS32-052", 3)
    put(s2, "p1", "TEST-1205-NEXUS5", 0)
    s2.turnPlayer = "p2"
    assert(!burstActivationForbidden(s2, "p2", "ownLifeDamaged", "TEST-1205-SBURST5"), "相手のアタックステップでは止まらない")
    s2.turnPlayer = "p1"
    s2.phase = "main"
    assert(!magicColorBanned(s2, "p2", ["blue"], 5, true), "メインステップでは止まらない")
}

console.log("=== 052-1 起導：ソウルコアをトラッシュに置いてセット中のSバーストを発動させる ===")
{
    const s = game("1401-052-kido")
    const me = put(s, "p1", "BS32-052", 2, true) // コア2個（うち1個がソウルコア）Lv1
    put(s, "p2", VANILLA, 1)
    s.players.p1.burst = "TEST-1205-SBURST5"
    s.players.p1.burstSet = true
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "052がアタックする")
    answerIfOffered(s, "p1", "発動する")
    answerIfOffered(s, "p1", "発動する")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ")
    assert(s.players.p1.hand.length === 1, "Sバーストが発動して1枚引いた")
    assert(s.players.p1.burstSet !== true, "バーストは発動済み")
}

console.log("=== F25 動く：ソウルコアが置かれた自分のスピリットは最高Lvとして扱う ===")
{
    const s = game("1401-f25-ok")
    const tiger = put(s, "p1", "BS32-053", 1, true) // コア1個（ソウルコア）
    const other = put(s, "p1", "BS32-051", 1) // ソウルコアなし・Lv1
    const ult = put(s, "p1", ULTIMATE, 1)
    const foe = put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(currentLevel(tiger).level === 3 && currentLevel(tiger).bp === 20000, "053はコア1個でもLv3（BP20000）")
    assert(currentLevel(other).level === 1, "ソウルコアが無い自分のスピリットは通常のLv")
    assert(currentLevel(ult).level === 3, "自分のアルティメットは最高Lv（Lv4）にならない")
    assert(currentLevel(foe).level === 1, "相手のスピリットは対象にならない")
    // ソウルコアを移すと移った先が最高Lvになり、離れた方は戻る
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: other.instanceId })
    refreshLevelAsOverrides(s)
    assert(currentLevel(other).level === 3, "ソウルコアが移った051はLv3として扱う")
    assert(currentLevel(tiger).level === 1, "ソウルコアが離れた053は元のLvに戻る")
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: ult.instanceId })
    refreshLevelAsOverrides(s)
    assert(currentLevel(ult).level === 3, "ソウルコアが置かれたアルティメットも最高Lvにならない")
    assert(currentLevel(other).level === 1, "ソウルコアが離れた051は元のLvに戻る")
    // Lv2までのスピリットはLv2として扱う
    const s2 = game("1401-f25-lv2max")
    put(s2, "p1", "BS32-053", 1)
    const falconia = put(s2, "p1", FALCONIA, 1, true)
    refreshLevelAsOverrides(s2)
    assert(getCard(FALCONIA).levels.length === 2, "前提：ファルコニアはLv2まで")
    assert(currentLevel(falconia).level === 2, "Lv2までのスピリットはLv2として扱う")
}

console.log("=== 053-2：Lv3でBP比べに勝つと相手の手札を見て2枚破棄する／相打ちでは破棄しない ===")
{
    const s = game("1401-053-battlewon")
    const tiger = put(s, "p1", "BS32-053", 1, true) // 053-1でLv3扱い
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    assert(act(s, "p1", { type: "attack", instanceId: tiger.instanceId }) === null, "053がアタックする")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: foe.instanceId }) === null, "相手がブロックする")
    closeFlash(s)
    // 破棄する2枚を選ぶ（手札の選択が2回出る）
    for (let i = 0; i < 4 && s.pendingChoice?.cardIndices !== undefined; i++) {
        answerCard(s, "p1", s.pendingChoice.cardIndices[0]!)
    }
    assert(s.players.p2.hand.length === 1, `相手の手札が2枚破棄された（残り${s.players.p2.hand.length}枚／選択待ち: ${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(s.players.p2.trashCards.filter((id) => id === VANILLA).length >= 2, "破棄したカードはトラッシュへ")
}

console.log("=== 053-2：破棄したカードの召喚確認（BS09-025）が挟まっても2枚目を選べて総数が変わらない ===")
{
    const s = game("1401-053-free-summon")
    const tiger = put(s, "p1", "BS32-053", 1, true) // 053-1でLv3扱い
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["BS09-025", HOST3, HOST4]
    const totalOf = () =>
        s.players.p2.hand.length +
        s.players.p2.trashCards.filter((id) => id === "BS09-025" || id === HOST3 || id === HOST4).length +
        s.players.p2.field.spirits.filter((i) => i.cardId === "BS09-025" || i.cardId === HOST3 || i.cardId === HOST4).length
    assert(totalOf() === 3, "前提：対象カードは3枚")
    assert(act(s, "p1", { type: "attack", instanceId: tiger.instanceId }) === null, "053がアタックする")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: foe.instanceId }) === null, "相手がブロックする")
    closeFlash(s)
    // 1枚目にBS09-025（相手の効果で破棄されたとき召喚できる）を選ぶ
    const firstIdx = s.pendingChoice?.cardIndices?.[0]
    assert(firstIdx !== undefined, `1枚目を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    answerCard(s, "p1", firstIdx!)
    // 召喚確認が出て、2枚目の選択で上書きされていない
    assert(
        s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("召喚する") === true,
        `召喚確認が出る（${s.pendingChoice?.prompt ?? "選択待ちなし"}／${(s.pendingChoice?.options ?? []).join("・")}）`,
    )
    answer(s, "p2", "召喚する")
    // 置くコアの数を聞かれたら先頭を選ぶ
    for (let i = 0; i < 4 && s.pendingChoice?.pid === "p2" && s.pendingChoice.options !== undefined && s.pendingChoice.options.length > 0; i++) {
        answer(s, "p2", s.pendingChoice.options[0]!)
    }
    assert(s.players.p2.field.spirits.some((i) => i.cardId === "BS09-025"), "BS09-025が召喚された")
    // 確認の後に2枚目を選べる
    const secondIdx = s.pendingChoice?.cardIndices?.[0]
    assert(secondIdx !== undefined, `2枚目を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    answerCard(s, "p1", secondIdx!)
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand.includes(HOST4), `相手の手札は選ばなかった1枚だけ残る（残り${s.players.p2.hand.length}枚）`)
    assert(s.players.p2.trashCards.includes(HOST3), "2枚目はトラッシュへ")
    assert(totalOf() === 3, "カードの総数が変わらない")
}

console.log("=== 061-2：合体中、相手のアタックステップのフラッシュでネクサスを疲労させて回復する（何度でも） ===")
{
    const s = game("1401-061-ok")
    s.turnPlayer = "p2"
    const host = put(s, "p1", HOST4, 1)
    const brave = createInstance("BS32-061", s.turn - 1, 0)
    attachBrave(s, "p1", host, brave)
    const nexus1 = put(s, "p1", "TEST-1205-NEXUS4", 0)
    const nexus2 = put(s, "p1", "TEST-1205-NEXUS5", 0)
    const attacker = put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    host.isRested = true
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    host.isRested = false
    assert(act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS32-061-e1" }) !== null && !nexus1.isRested, "合体スピリットが回復状態なら発動できない（Q6926）")
    host.isRested = true
    // フラッシュで061-2を発動する
    const err061 = act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS32-061-e1" })
    assert(err061 === null, `061-2を発動する（拒否: ${err061}／優先権: ${s.priorityPlayer}／flash: ${s.isFlashTiming}／選択待ち: ${s.pendingChoice?.prompt ?? "なし"} ${(s.pendingChoice?.options ?? []).join("・")}）`)
    answerIfOffered(s, "p1", "発動する")
    if (s.pendingChoice?.candidates !== undefined && s.pendingChoice.candidates.length > 0) {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: nexus1.instanceId }) === null, "ネクサス1つを選ぶ")
    }
    assert(nexus1.isRested === true, "ネクサスが疲労した")
    assert(host.isRested !== true, "合体スピリットが回復した")
    // もう一度（何度でも）。フラッシュ優先権が相手へ移っていたらパスしてもらう
    host.isRested = true
    if (s.priorityPlayer === "p2") assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスする")
    assert(
        act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS32-061-e1" }) === null,
        "061-2をもう一度発動する",
    )
    answerIfOffered(s, "p1", "発動する")
    if (s.pendingChoice?.candidates !== undefined && s.pendingChoice.candidates.length > 0) {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: nexus2.instanceId }) === null, "別のネクサスを選ぶ")
    }
    assert(nexus2.isRested === true && host.isRested !== true, "2回目も回復した")
}

console.log("=== 061 動かない：スピリット状態・自分のアタックステップでは発動できない ===")
{
    const s = game("1401-061-ng")
    const brave = put(s, "p1", "BS32-061", 1) // スピリット状態
    put(s, "p1", "TEST-1205-NEXUS4", 0)
    put(s, "p2", VANILLA, 1)
    const err = act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS32-061-e1" })
    assert(err !== null, `スピリット状態では発動できない（拒否: ${err}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1401）")
