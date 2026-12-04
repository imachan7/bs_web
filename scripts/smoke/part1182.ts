// smoke パート1182（BS25 緑 U09：019-1 Uトリガーで置かれたらガード、020-2 相手による消滅時の【分身】、
// 023-1 分身を重ねる・分離する、023-2 分身2体以下のとき全【分身】を発揮。docs/design/BS25_PLAN_green.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    instHasCost,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"

const SESEL = "BS25-019" // サーベルセセリ（緑・コスト1）
const FUGA = "BS25-020" // 生還者フーガ（緑・コスト3）
const IBIS = "BS25-023" // ナイトアイビス（緑・コスト5）
const DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const HASHI = "BS23-022" // 火忍ハシビロウ（緑・【分身：1】召喚時）
const BUNSHIN = "BS22-T001" // 分身スピリット（緑・コスト0・Lv1BP3000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const MATAN = "BS10-028" // マタンゴル（緑・コスト5・BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SESEL).name === "サーベルセセリ" && getCard(SESEL).cost === 1, "SESELはコスト1のスピリット")
    assert(getCard(FUGA).name === "生還者フーガ" && getCard(FUGA).cost === 3, "FUGAはコスト3のスピリット")
    assert(getCard(IBIS).name === "ナイトアイビス" && getCard(IBIS).cost === 5, "IBISはコスト5のスピリット")
    assert(getCard(DRAG).name === "アルティメット・ドラグサウルス" && getCard(DRAG).type === "ultimate" && getCard(DRAG).cost === 4, "DRAGはコスト4のアルティメット")
    assert(getCard(HASHI).effects.some((e) => e.kind === "triggered" && e.keyword === "bunshin"), "HASHIは【分身：1】を持つ")
    assert(getCard(BUNSHIN).name === "分身スピリット" && getCard(BUNSHIN).cost === 0 && getCard(BUNSHIN).levels[0]!.bp === 3000, "BUNSHINはコスト0・BP3000")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(MATAN).name === "マタンゴル" && getCard(MATAN).levels[0]!.bp === 6000, "MATANはBP6000")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function makeBunshin(s: GameState, pid: PlayerId, cores = 1, rested = false): CardInstance {
    const inst = createInstance(BUNSHIN, s.turn, cores)
    inst.bunshinOf = VANILLA
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean => s.players[pid].field.spirits.some((x) => x.instanceId === inst.instanceId)

console.log("=== 019-1 セセリ：コスト7以下の相手のアルティメットのUトリガーで置かれたらガード（ヒットしない） ===")
{
    const s = game("sesel-guard")
    const drag = createInstance(DRAG, s.turn, 3)
    s.players.p1.field.ultimates.push(drag)
    s.players.p2.deck = [SESEL, ...Array.from({ length: 39 }, () => VANILLA)]
    const rok = put(s, "p2", VANILLA)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: drag.instanceId }) === null, "ドラグサウルスはアタックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.trashCards.includes(SESEL), "セセリはトラッシュに置かれた")
    assert(onField(s, "p2", rok), "ガードしてヒット効果の破壊は出ない（ロクケラトプスは残る）")
    assert(s.players.p2.life === 4, "ライフは5→4")
}

console.log("=== 019-1 セセリ：コスト8のアルティメットには効かず、通常のコスト比較でヒットする ===")
{
    const s = game("sesel-cost8")
    const drag = createInstance(DRAG, s.turn, 3)
    s.players.p1.field.ultimates.push(drag)
    // このターンの間ドラグサウルスのコストを+4してコスト8にする（ガードの上限は今のコストで見る）
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "cost", amount: 4 }], duration: "turn" }, drag.instanceId)
    assert(instHasCost(drag, 8), "ドラグサウルスはコスト8として扱われる")
    s.players.p2.deck = [SESEL, ...Array.from({ length: 39 }, () => VANILLA)]
    const rok = put(s, "p2", VANILLA)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: drag.instanceId }) === null, "コスト8のドラグサウルスはアタックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!onField(s, "p2", rok), "ヒットしてヒット効果の破壊が出る（ロクケラトプスは破壊された）")
    assert(s.players.p2.trashCards.includes(SESEL) && s.players.p2.trashCards.includes(VANILLA), "トラッシュにはセセリと破壊されたロクケラトプス")
}

console.log("=== 020-2 フーガ：相手の効果で消滅したとき【分身：1】で分身が出る ===")
{
    const s = game("fuga-vanish")
    const fuga = put(s, "p1", FUGA, 1)
    const opp = put(s, "p2", VANILLA)
    resolveAction(s, "p2", opp, { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", targets: 1, count: "all" })
    assert(!onField(s, "p1", fuga), "フーガはコア0で消滅した")
    assert(s.players.p1.trashCards.includes(FUGA), "フーガはトラッシュへ")
    const bunshin = s.players.p1.field.spirits.find((x) => x.cardId === BUNSHIN)
    assert(bunshin !== undefined && bunshin.cores === 1 && bunshin.bunshinOf === VANILLA, "分身スピリットがコア1個で出た")
    assert(s.players.p1.deck.length === 39, "デッキの上から1枚を分身にした")
    assert(s.players.p1.reserve === 9, "リザーブからコア1個を置いた")
}

console.log("=== 020-2 フーガ：自分の効果での消滅では【分身】は発揮しない ===")
{
    const s = game("fuga-own-effect")
    const fuga = put(s, "p1", FUGA, 1)
    const own = put(s, "p1", VANILLA)
    resolveAction(s, "p1", own, { type: "removeCores", side: "own", from: ["spirit"], to: "void", targets: 1, count: "all" })
    assert(!onField(s, "p1", fuga), "フーガは消滅した")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BUNSHIN), "自分の効果では分身は出ない")
    assert(s.players.p1.deck.length === 40, "デッキも減らない")
}

console.log("=== 023-1 ナイトアイビス：分身がバトルしたとき重ねて、そのバトルの間コスト6/BP20000として扱う ===")
{
    const s = game("ibis-stack")
    put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    const b2 = makeBunshin(s, "p1")
    const matan = put(s, "p2", MATAN)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    assert(effectiveBp(s, "p1", b1) === 20000 && instHasCost(b1, 6), "重ねてこのバトルの間コスト6/BP20000として扱う")
    assert(!onField(s, "p1", b2), "重ねられた分身はフィールドから外れる")
    assert(b1.cores === 2, "重ねた分身のコアはバトル中の分身へ移る（Q4773）")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: matan.instanceId }) === null, "BP6000でブロック")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p2", matan), "BP20000でブロッカーを破壊した")
    assert(onField(s, "p1", b1) && b1.isRested, "バトルした分身は疲労状態で残る")
    assert(onField(s, "p1", b2) && b2.isRested && b2.cores === 1, "バトル終了時、重ねた分身は疲労状態で分離する（Q4775）")
    assert(effectiveBp(s, "p1", b1) === 3000 && instHasCost(b1, 0), "バトルが終わればコスト0/BP3000に戻る")
    assert(b1.cores === 1 && s.players.p1.reserve === 10, "分離した分身のコアは場の分身から置いた（Q4775）")
}

console.log("=== 023-1 ナイトアイビス：回復状態の分身がいなければ重ねられずBP3000のまま ===")
{
    const s = game("ibis-no-stack")
    put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    makeBunshin(s, "p1", 1, true) // 疲労状態の分身は重ねられない
    const matan = put(s, "p2", MATAN)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    assert(effectiveBp(s, "p1", b1) === 3000, "重ねられずBP3000のまま")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: matan.instanceId }) === null, "BP6000でブロック")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p1", b1), "BP3000ではBP6000に破壊される")
    assert(s.players.p1.trashCards.includes(VANILLA), "分身が場を離れて元のカードがトラッシュへ")
    assert(s.players.p1.reserve === 11, "破壊された分身のコアはリザーブへ戻る")
}

console.log("=== 023-2 ナイトアイビス：分身2体以下のとき全【分身】を発揮できる ===")
{
    const s = game("ibis-fire-all")
    put(s, "p1", IBIS, 2) // Lv2
    put(s, "p1", HASHI)
    makeBunshin(s, "p1")
    toAttackPhase(s)
    const ibis = s.players.p1.field.spirits.find((x) => x.cardId === IBIS)!
    assert(act(s, "p1", { type: "attack", instanceId: ibis.instanceId }) === null, "ナイトアイビスはアタックできる")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === BUNSHIN).length === 2, "ハシビロウの【分身】も発揮して分身が2体になった")
    assert(s.players.p1.deck.length === 39 && s.players.p1.reserve === 9, "デッキの上から1枚・リザーブからコア1個")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 023-2 ナイトアイビス：分身が3体いれば発揮できない ===")
{
    const s = game("ibis-fire-cap")
    put(s, "p1", IBIS, 2)
    put(s, "p1", HASHI)
    makeBunshin(s, "p1")
    makeBunshin(s, "p1")
    makeBunshin(s, "p1")
    toAttackPhase(s)
    const ibis = s.players.p1.field.spirits.find((x) => x.cardId === IBIS)!
    assert(act(s, "p1", { type: "attack", instanceId: ibis.instanceId }) === null, "ナイトアイビスはアタックできる")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === BUNSHIN).length === 3, "分身は3体のまま増えない")
    assert(s.players.p1.deck.length === 40, "デッキも減らない")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 023-1 分離：リザーブが空でも、場のスピリットのコアを分離した分身に置ける（Q4775） ===")
{
    const s = game("ibis-sep-field-core")
    s.players.p1.reserve = 0
    put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    const b2 = makeBunshin(s, "p1")
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(onField(s, "p1", b2) && b2.isRested && b2.cores === 1, "リザーブが空でもコア1個で分離した（場のコアを置いた）")
    assert(b1.cores === 1, "コアはバトルを終えた分身から置いた")
    assert(s.players.p1.reserve === 0, "リザーブは減っていない")
}

console.log("=== 023-1 分離：置けるコアがなければコア0で出て、維持コア不足で消滅する ===")
{
    const s = game("ibis-sep-no-core")
    s.players.p1.reserve = 0
    const ibis = put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    const b2 = makeBunshin(s, "p1")
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    // フラッシュ①で、ナイトアイビスとバトル中の分身のコアをボイドへ（両方消滅）
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", targets: 2, count: "all" })
    assert(!onField(s, "p1", b1) && !onField(s, "p1", ibis), "ナイトアイビスとバトル中の分身は消滅した")
    assert(!onField(s, "p1", b2), "分離した分身はコアを置けず、コア0で消滅した")
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length >= 2, "消滅した分身の元のカードはトラッシュへ")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(s.players.p2.life === 5, "アタッカーが残っていないのでライフは減らない")
}

console.log("=== 023-2 【分身】の同時発揮：2体ならターンプレイヤーが解決順を選ぶ（Q4776） ===")
{
    const s = game("ibis-order-two")
    s.interactiveTargets = true
    put(s, "p1", IBIS, 2)
    put(s, "p1", HASHI)
    put(s, "p1", FUGA)
    toAttackPhase(s)
    const ibis = s.players.p1.field.spirits.find((x) => x.cardId === IBIS)!
    assert(act(s, "p1", { type: "attack", instanceId: ibis.instanceId }) === null, "ナイトアイビスはアタックできる")
    let orderOptions: string[] | null = null
    for (let guard = 0; s.pendingChoice !== null && guard < 50; guard++) {
        const p = s.pendingChoice!
        if (p.triggerOrder) {
            orderOptions = p.options ?? []
            act(s, "p1", { type: "resolveChoice", option: orderOptions[1]! })
            continue
        }
        if (p.kind === "option") {
            act(s, "p1", { type: "resolveChoice", option: p.options?.find((o) => o === "1") ?? p.options?.[0] ?? "" })
            continue
        }
        act(s, "p1", { type: "resolveChoice", instanceId: p.candidates[0]! })
    }
    assert(orderOptions !== null && orderOptions.length === 2, "2体の同時発揮で解決順の選択が出た")
    const fugaIdx = s.log.findIndex((l) => l.includes("生還者フーガの【分身】を発揮させる"))
    const hashiIdx = s.log.findIndex((l) => l.includes("火忍ハシビロウの【分身】を発揮させる"))
    assert(fugaIdx !== -1 && hashiIdx !== -1 && fugaIdx < hashiIdx, "選んだ方（フーガ）を先に解決した")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === BUNSHIN).length === 2, "両方の【分身】が発揮された")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 023-2 【分身】の同時発揮：1体なら解決順の選択は出ない ===")
{
    const s = game("ibis-order-one")
    s.interactiveTargets = true
    put(s, "p1", IBIS, 2)
    put(s, "p1", HASHI)
    toAttackPhase(s)
    const ibis = s.players.p1.field.spirits.find((x) => x.cardId === IBIS)!
    assert(act(s, "p1", { type: "attack", instanceId: ibis.instanceId }) === null, "ナイトアイビスはアタックできる")
    let sawOrderChoice = false
    for (let guard = 0; s.pendingChoice !== null && guard < 50; guard++) {
        const p = s.pendingChoice!
        if (p.triggerOrder) {
            sawOrderChoice = true
            act(s, "p1", { type: "resolveChoice", option: (p.options ?? [])[0] ?? "" })
            continue
        }
        if (p.kind === "option") {
            act(s, "p1", { type: "resolveChoice", option: p.options?.find((o) => o === "1") ?? p.options?.[0] ?? "" })
            continue
        }
        act(s, "p1", { type: "resolveChoice", instanceId: p.candidates[0]! })
    }
    assert(!sawOrderChoice, "1体なら解決順の選択は出ない")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === BUNSHIN).length === 1, "【分身】は発揮された")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== Q4774 フラッシュ中に重ねた分身が破壊されたら、分離した分身がアタックを引き継ぐ ===")
{
    const s = game("ibis-takeover-flash")
    put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    const b2 = makeBunshin(s, "p1")
    const rok = put(s, "p2", VANILLA)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    assert(b1.stackedBunshin !== undefined, "回復状態の分身を重ねている")
    // フラッシュ①で、相手の効果でバトル中の分身を破壊する
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { bunshin: true } })
    assert(!onField(s, "p1", b1), "バトル中の分身は破壊された")
    assert(onField(s, "p1", b2) && b2.isRested && b2.cores === 1, "重ねた分身は疲労状態で分離し、コアを置いた")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: rok.instanceId }) === null, "バトルは続いており、ブロックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p2", rok), "引き継いだ分身（BP3000）でBP比較まで進み、ブロッカーを破壊した")
    assert(onField(s, "p1", b2), "引き継いだ分身は生き残った")
}

console.log("=== Q4774 BP比較で重ねた分身が破壊されたら、分離した分身は残るが比べ直さない ===")
{
    const s = game("ibis-takeover-bp")
    put(s, "p1", IBIS, 1)
    const b1 = makeBunshin(s, "p1")
    const b2 = makeBunshin(s, "p1")
    const matan = put(s, "p2", MATAN)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: b1.instanceId }) === null, "分身はアタックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "block", instanceId: matan.instanceId }) === null, "ブロックした")
    // フラッシュ②でブロッカーをBP26000にする（BP20000に勝つ）
    resolveAction(s, "p2", null, { type: "timedEffect", content: [{ type: "bp", amount: 20000 }], duration: "turn", side: "own", count: 1 }, matan.instanceId)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(!onField(s, "p1", b1), "BP比較で重ねた分身は破壊された")
    assert(onField(s, "p1", b2) && b2.isRested && b2.cores === 1, "分離した分身は疲労状態で残る")
    assert(onField(s, "p2", matan), "バトルはそのまま終わる（BP3000で比べ直さないのでブロッカーは残る）")
    assert(s.players.p2.life === 5, "ライフは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1182）")
