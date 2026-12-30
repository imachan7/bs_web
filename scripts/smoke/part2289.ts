// smoke パート2289（BS50-051・061・064・066：G50-17 創界神ネクサス由来のライフ減少の上限・G50-19 openedExtraToHand（ownEffect・any）・G50-20 期間つきの創界神スサノヲすべてLv2）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { currentLevel } from "../../shared/rules/level"
import { CARD_DB } from "../../server/src/logic/GameState"

const GUARD = "BS50-061" // カイヤナイト・ゴレム（青・スピリット・コスト3）
const GOD_SEEKER = "BS50-064" // ゴッドシーカー アクアオーラ・ゴレム（青・スピリット・コスト3）
const SUSANOO_GW = "BS49-X10" // 創界神スサノヲ（青・赤・ネクサス・創界神）
const POSEIDON_GW = "BS47-X09" // 創界神ポセイドン（青・ネクサス・創界神）
const HEPHAES_GW = "BS50-X13" // 創界神ヘファイストス（青・ネクサス・創界神）
const BLUE_SAGA_A = "BS48-083" // 神海三叉槍トリアイナ・ギガ（青・神話ブレイヴ・コスト5）
const BLUE_SAGA_B = "BS50-078" // 神変形アックス・アームズ（青・神話ブレイヴ・コスト3）
const BLUE_SAGA_TENSHO = "BS49-085" // 荒波霊刃アラナミ（青・神話ブレイヴ・系統「天渡」・コスト5）
const RED_SAGA = "BS49-079" // 地獄金棒ゴクソツ（赤・神話ブレイヴ）
const BLUE_NORMAL_BRAVE = "BS29-064" // 双刃リゲルエッジ（青・ブレイヴ・非神話）
const OPEN_MAGIC = "BS03-142" // 自分のデッキ上5枚オープンするマジック（青）
const VANILLA = "BS01-002" // ロクケラトプス（赤・地竜・コスト1・バニラ・BP1000）
const EARTH_BIG = "BS21-008" // ガルノタウルス（赤・地竜・コスト6・BP5000）
const EARTH_SMALL = "BS40-006" // 勇輝竜エラス・モーディアス（赤・地竜・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GUARD).name === "カイヤナイト・ゴレム" && getCard(GUARD).type === "spirit", "GUARD確認")
    assert(getCard(GOD_SEEKER).name === "ゴッドシーカー アクアオーラ・ゴレム" && getCard(GOD_SEEKER).type === "spirit", "GOD_SEEKER確認")
    assert(getCard(SUSANOO_GW).name === "創界神スサノヲ" && getCard(SUSANOO_GW).type === "nexus" && getCard(SUSANOO_GW).nexusKind === "grandwalker", "SUSANOO_GW確認")
    assert(getCard(POSEIDON_GW).nexusKind === "grandwalker" && getCard(HEPHAES_GW).name === "創界神ヘファイストス", "POSEIDON_GW・HEPHAES_GW確認")
    assert(getCard(BLUE_SAGA_A).colors.join() === "blue" && getCard(BLUE_SAGA_A).type === "brave" && getCard(BLUE_SAGA_A).family.includes("神話"), "BLUE_SAGA_A確認")
    assert(getCard(BLUE_SAGA_TENSHO).family.includes("天渡") && getCard(BLUE_SAGA_TENSHO).colors.join() === "blue", "BLUE_SAGA_TENSHO確認")
    assert(getCard(RED_SAGA).colors.join() === "red" && getCard(RED_SAGA).family.includes("神話"), "RED_SAGA確認")
    assert(getCard(BLUE_NORMAL_BRAVE).colors.join() === "blue" && !getCard(BLUE_NORMAL_BRAVE).family.includes("神話"), "BLUE_NORMAL_BRAVE確認")
    assert(getCard(OPEN_MAGIC).type === "magic", "OPEN_MAGIC確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(EARTH_BIG).cost === 6 && getCard(EARTH_BIG).family.includes("地竜"), "EARTH_BIG確認")
    assert(getCard(EARTH_SMALL).cost === 5 && getCard(EARTH_SMALL).family.includes("地竜"), "EARTH_SMALL確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

// 直前のターンに場に出たことにする（summonedTurn が今のターンだとアタックできないため）
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちを、与えた答えで最後まで進める（答えが無い欄は先頭の候補。options が無ければ cardIndices の先頭）
function drain(s: GameState, answer: (pc: NonNullable<GameState["pendingChoice"]>) => Parameters<typeof handleAction>[2], max = 12): number {
    let steps = 0
    while (s.pendingChoice && steps < max) {
        steps++
        const pc = s.pendingChoice
        const a = answer(pc)
        const err = handleAction(s, pc.pid, a)
        assert(err === null, `選択への答え: ${err}`)
    }
    return steps
}

// 既定の答え：順番の選択は並びのまま、選択は先頭、任意の確認は先頭の選択肢
function defaultAnswer(pc: NonNullable<GameState["pendingChoice"]>): Parameters<typeof handleAction>[2] {
    if (pc.orderPick !== undefined) return { type: "resolveChoice", order: pc.orderPick.keys }
    if (pc.options !== undefined && pc.options.length > 0) return { type: "resolveChoice", option: pc.options[0]! }
    if (pc.cardIndices !== undefined && pc.cardIndices.length > 0) return { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }
    return { type: "resolveChoice" }
}

// 手札に加える選択か（同じ reveal 欄でも、残りの順番選択と区別する）
function isPickPrompt(pc: NonNullable<GameState["pendingChoice"]>): boolean {
    return pc.cardZone === "reveal" && pc.prompt.includes("手札に加える")
}

console.log("=== 1. BS50-061 創界神ネクサス1つからのライフ減少は1まで（創界神ネクサスごとに数える） ===")
{
    // 1a: 061がいる → 創界神1つから2減らそうとすると1だけ。同じ創界神からはターン中もう減らない。別の創界神からはさらに1減る
    const s = game("061-guard")
    putSpirit(s, "p2", GUARD, 1)
    const g1 = putNexus(s, "p2", SUSANOO_GW)
    const g2 = putNexus(s, "p2", POSEIDON_GW)
    s.players.p1.life = 5
    resolveAction(s, "p2", g1, { type: "opponentLifeToReserve", count: 2 }, "TEST-061-G1", ["blue"], "nexus")
    assert(s.players.p1.life === 4, `1a: 創界神1つから2減らしても1だけ（実測 ${5 - s.players.p1.life}）`)
    resolveAction(s, "p2", g1, { type: "opponentLifeToReserve", count: 2 }, "TEST-061-G1b", ["blue"], "nexus")
    assert(s.players.p1.life === 4, "1a: 同じ創界神ネクサスからはこのターンもう減らない")
    resolveAction(s, "p2", g2, { type: "opponentLifeToReserve", count: 2 }, "TEST-061-G2", ["blue"], "nexus")
    assert(s.players.p1.life === 3, `1a: 別の創界神ネクサスからはさらに1減る（実測 ${s.players.p1.life}）`)

    // 1b: 両陣営で掛かる。p1 の創界神からも p2 のライフは1しか減らない
    const s2 = game("061-both")
    putSpirit(s2, "p1", GUARD, 1)
    const h = putNexus(s2, "p1", HEPHAES_GW)
    s2.players.p2.life = 5
    resolveAction(s2, "p1", h, { type: "opponentLifeToReserve", count: 3 }, "TEST-061-H", ["blue"], "nexus")
    assert(s2.players.p2.life === 4, `1b: 相手のライフも1しか減らない（実測 ${5 - s2.players.p2.life}）`)

    // 1c: 普通のネクサス・スピリットからの減少は止めない（061がいても2減る）
    const s3 = game("061-normal")
    putSpirit(s3, "p2", GUARD, 1)
    const sp = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.life = 5
    resolveAction(s3, "p2", sp, { type: "opponentLifeToReserve", count: 2 }, "TEST-061-SP", ["red"], "spirit")
    assert(s3.players.p1.life === 3, `1c: スピリットからの減少は2のまま（実測 ${5 - s3.players.p1.life}）`)

    // 1d: 061がいないと創界神1つから2減る（上限が効いているのは061のおかげ）
    const s4 = game("061-none")
    const g4 = putNexus(s4, "p2", SUSANOO_GW)
    s4.players.p1.life = 5
    resolveAction(s4, "p2", g4, { type: "opponentLifeToReserve", count: 2 }, "TEST-061-NONE", ["blue"], "nexus")
    assert(s4.players.p1.life === 3, `1d: 061がいなければ2減る（実測 ${5 - s4.players.p1.life}）`)
}

console.log("=== 2. BS50-051 BP0でフラッシュ破壊・無償で召喚（自分の効果記述なしのスピリットがいるときだけ） ===")
{
    // 2a: 自分に効果の記述を持たないスピリットがいる → 相手の BP1000 のスピリットを BP0 にして破壊。このカードは無償で召喚できる
    const s = game("051-destroy")
    putSpirit(s, "p1", VANILLA, 1)
    const target = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS50-051"]
    const reserveBefore = s.players.p1.reserve
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: target.instanceId })
    assert(castErr === null, `2a: フラッシュで使用 (${castErr})`)
    drain(s, defaultAnswer)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "2a: BP0になった相手のスピリットが破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS50-051"), "2a: 発揮後にこのカードを無償で召喚した")
    assert(s.log.some((l) => l.includes("吹雪ガール") && l.includes("コストを支払わずに召喚")), "2a: コストを支払わずに召喚した（ログ）")
    assert(!s.players.p1.trashCards.includes("BS50-051"), "2a: トラッシュに置かれていない")
}
{
    // 2b: 効果の記述を持つ自分のスピリットしかいない → BP0のまま破壊しない
    const s = game("051-no-vanilla")
    putSpirit(s, "p1", GOD_SEEKER, 1)
    const target = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS50-051"]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: target.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "2b: 効果の記述を持つ自分のスピリットしかいないと破壊しない")
}

console.log("=== 3. BS50-064 召喚時・アタック時の4枚オープン（ターンに1回・任意）／Lv2の自分の効果オープンで青1色の神話ブレイヴを好きなだけ ===")
{
    // 3a: 召喚時（Lv1）：デッキ上4枚のうち創界神ヘファイストスと天渡の青ブレイヴを手札、残りは破棄
    const s = game("064-summon")
    s.players.p1.hand = [GOD_SEEKER]
    s.players.p1.deck = [HEPHAES_GW, BLUE_SAGA_TENSHO, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `3a: 召喚成功 (${err})`)
    drain(s, (pc) => (pc.options !== undefined && pc.options.length > 0 ? { type: "resolveChoice", option: pc.options[0]! } : pc.cardIndices ? { type: "resolveChoice", cardIndex: pc.cardIndices[0]! } : { type: "resolveChoice" }))
    assert(s.players.p1.hand.includes(HEPHAES_GW) && s.players.p1.hand.includes(BLUE_SAGA_TENSHO), `3a: 創界神ヘファイストスと天渡の青ブレイヴを手札に加えた（手札 ${s.players.p1.hand.join(",")}）`)
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "3a: 残りは破棄された")
}
{
    // 3b: Lv2・自分のマジックのオープン（対話）：青1色の神話ブレイヴ2枚から1枚選び、2枚目は「やめる」→残りは1回だけ元の行き先へ
    const s = game("064-open-lv2", true)
    const god = putSpirit(s, "p1", GOD_SEEKER, 2)
    assert(currentLevel(god).level === 2, "3b: 前提：Lv2")
    s.players.p1.hand = [OPEN_MAGIC]
    s.players.p1.deck = [BLUE_SAGA_A, BLUE_SAGA_B, VANILLA, RED_SAGA, BLUE_NORMAL_BRAVE]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `3b: マジック使用成功 (${err})`)
    const candidateIds: string[][] = []
    let picks = 0
    drain(s, (pc) => {
        if (isPickPrompt(pc) && pc.cardIndices !== undefined) {
            const idx = pc.cardIndices
            candidateIds.push(idx.map((i) => s.revealedCards!.cardIds[i]!))
            picks++
            // 1回目は1枚目、2回目以降はやめる（選ばない）
            return picks === 1 ? { type: "resolveChoice", cardIndex: idx[0]! } : { type: "resolveChoice" }
        }
        return defaultAnswer(pc)
    })
    assert(candidateIds.length >= 1 && candidateIds[0]!.every((id) => id === BLUE_SAGA_A || id === BLUE_SAGA_B), `3b: 候補は青1色の神話ブレイヴだけ（${candidateIds[0]?.join(",")}）`)
    const got = [BLUE_SAGA_A, BLUE_SAGA_B].filter((id) => s.players.p1.hand.includes(id))
    assert(got.length === 1, `3b: 青の神話ブレイヴを1枚だけ手札に加えた（${got.length}）`)
    const others = [BLUE_SAGA_A, BLUE_SAGA_B, RED_SAGA, BLUE_NORMAL_BRAVE].filter((id) => !s.players.p1.hand.includes(id))
    for (const id of others) {
        const where = [...s.players.p1.deck, ...s.players.p1.trashCards, ...(s.revealedCards?.cardIds ?? [])].filter((c) => c === id).length
        assert(where === 1, `3b: 手札に加えなかった ${id} は元の行き先へ1回だけ（${where}）`)
    }
    assert(s.players.p1.hand.length === 1, `3b: 手札は1枚（2回出ていない。${s.players.p1.hand.length}）`)
    assert(s.pendingChoice === null, `3b: 選択がすべて完了（残り: ${s.pendingChoice?.prompt} / ${s.pendingChoice?.kind}）`)
}
{
    // 3c: Lv1 では聞かれない（手札に入らない）
    const s = game("064-open-lv1", true)
    putSpirit(s, "p1", GOD_SEEKER, 1)
    s.players.p1.hand = [OPEN_MAGIC]
    s.players.p1.deck = [BLUE_SAGA_A, BLUE_SAGA_B, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!(s.pendingChoice !== null && isPickPrompt(s.pendingChoice)), "3c: Lv1では追加回収の選択が出ない")
    assert(!s.players.p1.hand.includes(BLUE_SAGA_A) && !s.players.p1.hand.includes(BLUE_SAGA_B), "3c: Lv1では青の神話ブレイヴを加えない")
}
{
    // 3d: 相手のターンに自分の効果でオープンしても聞かれない（自分のターン限定）
    const s = game("064-opp-turn", true)
    const god = putSpirit(s, "p1", GOD_SEEKER, 2)
    s.turnPlayer = "p2"
    s.players.p1.deck = [BLUE_SAGA_A, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p1", god, { type: "revealOpen", count: 5 }, "TEST-064-OPP", ["blue"], "spirit")
    assert(!(s.pendingChoice !== null && isPickPrompt(s.pendingChoice)), "3d: 相手のターンでは聞かない")
}
{
    // 3e: 青1色でない・神話でないブレイヴは候補に出ない（相手の効果でのオープンも対象外）
    const s = game("064-nonmatch", true)
    putSpirit(s, "p1", GOD_SEEKER, 2)
    s.players.p1.deck = [RED_SAGA, BLUE_NORMAL_BRAVE, VANILLA, VANILLA]
    const god = s.players.p1.field.spirits[0]!
    resolveAction(s, "p1", god, { type: "revealOpen", count: 4 }, "TEST-064-NM", ["blue"], "spirit")
    assert(!(s.pendingChoice !== null && isPickPrompt(s.pendingChoice)), "3e: 候補が無ければ聞かない")
    assert(!s.players.p1.hand.includes(RED_SAGA) && !s.players.p1.hand.includes(BLUE_NORMAL_BRAVE), "3e: 赤の神話・青の非神話は加えない")
}
{
    // 3f: アタック時（e1b）：Lv1でアタックすると4枚オープンして創界神ヘファイストスを手札に加える
    const s = game("064-attack")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const att = putSpirit(s, "p1", GOD_SEEKER, 1)
    s.players.p1.deck = [HEPHAES_GW, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "attack", instanceId: att.instanceId })
    assert(err === null, `3f: アタック宣言 (${err})`)
    drain(s, (pc) => (pc.options !== undefined && pc.options.length > 0 ? { type: "resolveChoice", option: pc.options[0]! } : pc.cardIndices ? { type: "resolveChoice", cardIndex: pc.cardIndices[0]! } : { type: "resolveChoice" }))
    assert(s.players.p1.hand.includes(HEPHAES_GW), "3f: アタック時に創界神ヘファイストスを手札に加えた")
}

console.log("=== 4. BS50-066 対象のアタックで自分の「創界神スサノヲ」すべてをLv2（離れても続き・ターンが変われば戻る） ===")
{
    // 4a: コスト6以上の地竜がアタック → 自分の創界神スサノヲ2つとも Lv2。このスピリットが離れても続く。相手のスサノヲは変わらない
    const s = game("066-attack")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS50-066", 1)
    const sus1 = putNexus(s, "p1", SUSANOO_GW)
    const sus2 = putNexus(s, "p1", SUSANOO_GW)
    const oppSus = putNexus(s, "p2", SUSANOO_GW)
    const big = putSpirit(s, "p1", EARTH_BIG, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: big.instanceId }) === null, "4a: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "4a: p2パス")
    drain(s, (pc) => (pc.options !== undefined && pc.options.length > 0 ? { type: "resolveChoice", option: pc.options[0]! } : pc.cardIndices ? { type: "resolveChoice", cardIndex: pc.cardIndices[0]! } : { type: "resolveChoice" }))
    assert(currentLevel(sus1).level === 2 && currentLevel(sus2).level === 2, `4a: 自分の創界神スサノヲ2つともLv2（${currentLevel(sus1).level},${currentLevel(sus2).level}）`)
    assert(currentLevel(oppSus).level === 1, "4a: 相手の創界神スサノヲは変わらない")
    // アタッカーが場を離れても、このターンの間は続く
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== big.instanceId)
    refreshLevelAsOverrides(s)
    assert(currentLevel(sus1).level === 2, "4a: アタッカーが離れてもこのターンはLv2")
    // ターンが変わると戻る
    endTurn(s)
    refreshLevelAsOverrides(s)
    assert(currentLevel(sus1).level === 1 && currentLevel(sus2).level === 1, "4a: ターンが変わるとLv1に戻る")
}
{
    // 4b: コスト5以下の地竜では働かない
    const s = game("066-cost5")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS50-066", 1)
    const sus = putNexus(s, "p1", SUSANOO_GW)
    const small = putSpirit(s, "p1", EARTH_SMALL, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: small.instanceId }) === null, "4b: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "4b: p2パス")
    drain(s, (pc) => (pc.options !== undefined && pc.options.length > 0 ? { type: "resolveChoice", option: pc.options[0]! } : pc.cardIndices ? { type: "resolveChoice", cardIndex: pc.cardIndices[0]! } : { type: "resolveChoice" }))
    assert(currentLevel(sus).level === 1, "4b: コスト5ではLv2にならない")
}

console.log("=== 5. BS50-066-e1 創界神スサノヲの効果でデッキからトラッシュに置かれたら、コストを支払わずに召喚できる ===")
{
    const s = game("066-mill")
    const sus = putNexus(s, "p1", SUSANOO_GW)
    s.players.p1.deck = ["BS50-066"] // デッキの1枚を、創界神スサノヲの効果で破棄する（デッキからトラッシュに置かれる）
    resolveAction(s, "p1", sus, { type: "discard", from: "deck", side: "own", count: 1 }, "TEST-066-MILL", ["blue"], "nexus")
    drain(s, defaultAnswer)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS50-066"), "5a: 創界神スサノヲの効果でトラッシュに置かれたシロイワノハイドラを無償で召喚した")
    assert(s.log.some((l) => l.includes("シロイワノハイドラ") && l.includes("コストを支払わずに召喚")), "5a: コストを支払わずに召喚した（ログ）")
}

console.log("=== 6. BS50-064 非対話では「好きなだけ」＝全部（候補が複数でも聞かない） ===")
{
    const s = game("064-open-nonint")
    putSpirit(s, "p1", GOD_SEEKER, 2)
    s.players.p1.hand = [OPEN_MAGIC]
    s.players.p1.deck = [BLUE_SAGA_A, BLUE_SAGA_B, VANILLA, RED_SAGA, BLUE_NORMAL_BRAVE]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    drain(s, defaultAnswer)
    assert(s.players.p1.hand.includes(BLUE_SAGA_A) && s.players.p1.hand.includes(BLUE_SAGA_B), "6: 非対話では青の神話ブレイヴを2枚とも加える")
    assert(!s.players.p1.hand.includes(RED_SAGA) && !s.players.p1.hand.includes(BLUE_NORMAL_BRAVE), "6: 赤・非神話は加えない")
}

console.log("=== 8. BS50-061-e1・e2 相手の効果で戻らない／効果でライフに[ソウルコア]以外を置けない（お互い） ===")
{
    // 8a: 061（Lv1）がいると、相手の効果で手札に戻らない。同じ効果で普通のスピリットは戻る
    const s = game("061-immune")
    const g = putSpirit(s, "p1", GUARD, 1)
    const v = putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], instanceIds: [g.instanceId] } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g.instanceId), "8a: 相手の効果で手札に戻らない")
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], instanceIds: [v.instanceId] } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === v.instanceId), "8a: 061のない普通のスピリットは戻る（対照）")
}
{
    // 8b: 効果でライフに通常のコアを置けない（お互い）。061がなければ置ける
    const s = game("061-life-core")
    putSpirit(s, "p1", GUARD, 1)
    // 置く先は効果の持ち主（p1）のライフ。061 は両陣営に効く
    const before = s.players.p1.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "life", count: 1 })
    assert(s.players.p1.life === before, `8b: 効果でライフに通常コアを置けない（${before}→${s.players.p1.life}）`)
    const s2 = game("061-life-core-none")
    const before2 = s2.players.p1.life
    resolveAction(s2, "p1", null, { type: "placeCores", from: "reserve", to: "life", count: 1 })
    assert(s2.players.p1.life === before2 + 1, `8b: 061がなければ置ける（対照 ${before2}→${s2.players.p1.life}）`)
}

console.log("=== 7. BS50-051-e1 創界神ツクヨミの効果でデッキからトラッシュに置かれたら、コストを支払わずに召喚できる ===")
{
    // 創界神ツクヨミ（BS50-X11）はまだ data/cards に無いため、名前だけ差し替えた創界神ネクサスで確かめる（part2075 と同じ形）
    const TSUKUYOMI = "TEST-TSUKUYOMI"
    CARD_DB.set(TSUKUYOMI, { ...getCard(SUSANOO_GW), cardId: TSUKUYOMI, name: "創界神ツクヨミ", effects: [] })
    const s = game("051-e1-mill")
    const tsu = putNexus(s, "p1", TSUKUYOMI)
    s.players.p1.deck = ["BS50-051"]
    resolveAction(s, "p1", tsu, { type: "discard", from: "deck", side: "own", count: 1 }, "TEST-051-E1", ["blue"], "nexus")
    drain(s, defaultAnswer)
    CARD_DB.delete(TSUKUYOMI)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS50-051"), "7a: 創界神ツクヨミの効果でトラッシュに置かれた吹雪ガールを無償で召喚した")
    assert(s.log.some((l) => l.includes("吹雪ガール") && l.includes("コストを支払わずに")), "7a: コストを支払わずに（ログ）")
}

console.log(`=== 全体 ===`)
console.log("すべてのチェックに合格しました 🎉（part2289）")
