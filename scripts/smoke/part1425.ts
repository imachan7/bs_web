// smoke パート1425（BS33 u13: F28 selfHasSoulCore・N7 デッキ表裏・F29 ownLifeOneToSelf+noOwnBurst）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    destroyTargetsBatch,
    draw,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const NADESHIKO = "BS33-043" // 戦国姫 撫子（黄・スピリット・コスト3・戦姫）
const CHARU = "BS32-039" // 戦国姫 茶亞琉（黄・スピリット・コスト3・戦姫・Lv1では復活効果なし）
const MAKURA = "BS33-045" // 枕返しキッド（黄・スピリット・コスト3・道化）
const MIKAGE = "BS33-046" // 戦国姫 御影（黄・スピリット・コスト4・戦姫）
const SETO = "BS33-047" // ジェネラル瀬戸大将（黄・スピリット・コスト4・magicAs）
const TAMAE = "BS33-081" // 魂円舞（黄・マジック・コスト5・ライフ減少後バースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BIG_SPIRIT = "BS33-CP02" // 砲天使カノン（黄・コスト8・BP7000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NADESHIKO).name === "戦国姫 撫子" && getCard(NADESHIKO).type === "spirit", "NADESHIKOは戦国姫 撫子")
    assert(getCard(MAKURA).name === "枕返しキッド" && getCard(MAKURA).type === "spirit", "MAKURAは枕返しキッド")
    assert(getCard(MIKAGE).name === "戦国姫 御影" && getCard(MIKAGE).type === "spirit", "MIKAGEは戦国姫 御影")
    assert(getCard(TAMAE).name === "魂円舞" && getCard(TAMAE).type === "magic", "TAMAEは魂円舞")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    enableSoulCore(s, { zone: "reserve" })
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

const OPP_EFFECT = { sourcePid: "p2" as PlayerId, sourceType: "spirit" as const }
const OWN_EFFECT = { sourcePid: "p1" as PlayerId, sourceType: "spirit" as const }
const OPP_BATTLE = { battle: { attackerPid: "p2" as PlayerId, attackerColors: ["red" as const] } }

console.log("=== 1. F28: 戦国姫 撫子（selfHasSoulCore）成立する場面 ===")
{
    // 1a: ソウルコアを置いた撫子自身が相手の効果で破壊→手札に戻り、ソウルコアはリザーブへ
    const s = game("f28-self-destroy")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", nadeshiko.instanceId, "destroy", OPP_EFFECT)
    assert(s.players.p1.field.spirits.length === 0, "1a: 撫子は場から離れる")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand.includes(NADESHIKO), "1a: 撫子が手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "1a: トラッシュには行かない")
    assert(s.players.p1.soulCore?.zone === "reserve", "1a: ソウルコアはリザーブに戻る")
}
{
    // 1b: 撫子（ソウルコアあり）が場にいる状態で、別の戦姫2体が同時に相手の効果で破壊→2体とも手札に戻る
    const s = game("f28-simultaneous-two-allies")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    const ally1 = put(s, "p1", NADESHIKO, 1)
    const ally2 = put(s, "p1", NADESHIKO, 1)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: ally1.instanceId },
            { pid: "p1", instanceId: ally2.instanceId },
        ],
        OPP_EFFECT,
    )
    assert(s.players.p1.hand.length === handBefore + 2, "1b: 同時破壊で別の戦姫2体とも手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "1b: トラッシュは空")
}
{
    // 1c: 撫子（ソウルコアあり）が場にいる状態で、別の戦姫が相手の効果で消滅→手札に戻る
    const s = game("f28-ally-vanish-exact")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    const ally = put(s, "p1", MIKAGE, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    resolveAction(
        s,
        "p2",
        oppSp,
        {
            type: "removeCores",
            side: "opponent",
            from: ["spirit"],
            to: "reserve",
            target: "one",
            filter: { cost: { min: 4, max: 4 } },
            count: 1,
        },
    )
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "1c: 御影は場から消滅する")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand.includes(MIKAGE), "1c: 相手効果で消滅した戦姫が手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "1c: 消滅した戦姫はトラッシュに行かない")
}
{
    // 1d: 撫子（ソウルコアあり）自身と別の戦姫（茶亞琉Lv1）が相手の効果で同時に破壊→両方とも手札に戻る（対話でも確認なし）
    const s = game("f28-self-and-ally-simultaneous-destroy", true)
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    const ally = put(s, "p1", CHARU, 1)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: nadeshiko.instanceId },
            { pid: "p1", instanceId: ally.instanceId },
        ],
        OPP_EFFECT,
    )
    assert(s.pendingChoice === null, "1d: 強制効果なので対話でも確認を出さない")
    assert(s.players.p1.field.spirits.length === 0, "1d: 2体とも場から離れる")
    assert(s.players.p1.hand.length === handBefore + 2 && s.players.p1.hand.includes(NADESHIKO) && s.players.p1.hand.includes(CHARU), "1d: 撫子自身と茶亞琉の両方が手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "1d: トラッシュは空")
    assert(s.players.p1.soulCore?.zone === "reserve", "1d: ソウルコアはリザーブに戻る")
}
{
    // 1e: 撫子（ソウルコアあり）自身と別の戦姫が相手の効果で同時に消滅→両方とも手札に戻る
    const s = game("f28-self-and-ally-simultaneous-vanish")
    const nadeshiko = put(s, "p1", NADESHIKO, 1)
    const ally = put(s, "p1", MIKAGE, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    resolveAction(
        s,
        "p2",
        oppSp,
        {
            type: "removeCores",
            side: "opponent",
            from: ["spirit"],
            to: "reserve",
            target: "all",
            count: 2,
        },
    )
    assert(s.players.p1.field.spirits.length === 0, "1e: 2体とも場から消滅する")
    assert(s.players.p1.hand.length === handBefore + 2 && s.players.p1.hand.includes(NADESHIKO) && s.players.p1.hand.includes(MIKAGE), "1e: 同時消滅でも撫子自身と御影の両方が手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "1e: トラッシュは空")
    assert(s.players.p1.soulCore?.zone === "reserve", "1e: ソウルコアはリザーブに戻る")
}

console.log("=== 2. F28: 戦国姫 撫子 成立しない場面 ===")
{
    // 2a: 撫子にソウルコアが置かれていない（リザーブにある）→手札に戻らずトラッシュ
    const s = game("f28-no-soulcore")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    enableSoulCore(s, { zone: "reserve" })
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", nadeshiko.instanceId, "destroy", OPP_EFFECT)
    assert(s.players.p1.hand.length === handBefore, "2a: ソウルコアなしでは手札に戻らない")
    assert(s.players.p1.trashCards.includes(NADESHIKO), "2a: トラッシュへ行く")
}
{
    // 2b: ソウルコアありでもバトルによる破壊→手札に戻らない
    const s = game("f28-battle-destroy")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", nadeshiko.instanceId, "destroy", OPP_BATTLE)
    assert(s.players.p1.hand.length === handBefore, "2b: バトル破壊では手札に戻らない")
    assert(s.players.p1.trashCards.includes(NADESHIKO), "2b: トラッシュへ行く")
}
{
    // 2c: ソウルコアありでも自分の効果による破壊→手札に戻らない
    const s = game("f28-own-effect")
    const nadeshiko = put(s, "p1", NADESHIKO, 2)
    putSoulCoreOn(s, "p1", nadeshiko)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", nadeshiko.instanceId, "destroy", OWN_EFFECT)
    assert(s.players.p1.hand.length === handBefore, "2c: 自分の効果の破壊では手札に戻らない")
    assert(s.players.p1.trashCards.includes(NADESHIKO), "2c: トラッシュへ行く")
}

console.log("=== 3. N7: 枕返しキッド（flipDeckTop・デッキ表裏）成立する場面 ===")
{
    // 3a: 対話モードでアタック→相手デッキを選択→1番上が表向きになり双方のviewから見える
    const s = game("n7-attack-opp", true)
    s.players.p2.deck = [MIKAGE, NADESHIKO, VANILLA]
    const makura = put(s, "p1", MAKURA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: makura.instanceId })
    assert(s.pendingChoice?.kind === "option", "3a: どちらのデッキか選ぶ選択肢が出る")
    assert(
        Boolean(s.pendingChoice?.options?.includes("自分のデッキ") && s.pendingChoice?.options?.includes("相手のデッキ")),
        "3a: 自分のデッキ／相手のデッキが選べる",
    )
    handleAction(s, "p1", { type: "resolveChoice", option: "相手のデッキ" })

    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    const v2 = viewFor(s, { kind: "player", pid: "p2" })
    assert(v1.players.p2.deckTopFaceUpCardId === MIKAGE, "3a: p1視点で相手デッキトップの表向きカードが見える")
    assert(v2.players.p2.deckTopFaceUpCardId === MIKAGE, "3a: p2視点でも相手自身のデッキトップの表向きカードが見える")
    assert(v1.players.p2.deckFaceUpCards?.length === 1 && v1.players.p2.deckFaceUpCards[0]?.index === 0, "3a: deckFaceUpCards[0]がindex 0")

    // 3b (Q5571): 表向きのデッキトップの上にバウンスでカードを戻す→戻ったカードは裏向き、表向きカードはindex 1へずれる
    const oppSp = put(s, "p2", BIG_SPIRIT, 1)
    resolveAction(s, "p1", makura, { type: "return", to: "deckTop", count: 1 })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
    }
    const vAfterBounce = viewFor(s, { kind: "player", pid: "p1" })
    assert(vAfterBounce.players.p2.deckTopFaceUpCardId === undefined, "3b: デッキ上に戻したカードは裏向き")
    assert(
        vAfterBounce.players.p2.deckFaceUpCards?.length === 1 &&
            vAfterBounce.players.p2.deckFaceUpCards[0]?.index === 1 &&
            vAfterBounce.players.p2.deckFaceUpCards[0]?.cardId === MIKAGE,
        "3b: 表向きカードは上から2枚目（index 1）にずれて保持される",
    )

    // 3c (Q5569): 1枚ドローするとindex 0(裏向き)が抜けて、表向きだったMIKAGEが再びindex 0(トップ)になり、さらにドローすると表向き印は消える
    draw(s, "p2", 1)
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === MIKAGE, "3c: 1枚ドローで表向きカードがトップに戻る")
    draw(s, "p2", 1)
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === undefined, "3c: 表向きカードをドローすると印は消える")
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckFaceUpCards === undefined, "3c: deckFaceUpCardsも空になる")
}
{
    // 3d (Q5570): すでに表向きのデッキトップをもう一度ひっくり返すと裏向きに戻る
    const s = game("n7-flip-twice")
    s.players.p2.deck = [MIKAGE, VANILLA]
    const makura = put(s, "p1", MAKURA, 1)
    resolveAction(s, "p1", makura, { type: "flipDeckTop", side: "opponent" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === MIKAGE, "3d: 1回目で表向き")
    resolveAction(s, "p1", makura, { type: "flipDeckTop", side: "opponent" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === undefined, "3d: 2回目で裏向きに戻る")
}
{
    // 3e (Q5572): 表向きのデッキトップをオープンしてデッキに戻すと裏向きになる
    const s = game("n7-open-return")
    s.players.p2.deck = [MIKAGE, VANILLA, NADESHIKO]
    const makura = put(s, "p1", MAKURA, 1)
    resolveAction(s, "p1", makura, { type: "flipDeckTop", side: "opponent" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === MIKAGE, "3e: 事前に表向き")
    resolveAction(s, "p2", put(s, "p2", VANILLA, 1), {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "revealRest", destPid: "p2", rest: "deckTop" },
        ],
    })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === undefined, "3e: オープンしてデッキに戻すと裏向きになる")
}
{
    // 3f: シャッフルすると表向き印はすべて消える
    const s = game("n7-shuffle")
    s.players.p2.deck = [MIKAGE, VANILLA, NADESHIKO]
    const makura = put(s, "p1", MAKURA, 1)
    resolveAction(s, "p1", makura, { type: "flipDeckTop", side: "opponent" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === MIKAGE, "3f: シャッフル前は表向き")
    resolveAction(s, "p2", put(s, "p2", VANILLA, 1), { type: "shuffleDeck" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckFaceUpCards === undefined, "3f: シャッフルで表向き印は消える")
}
{
    // 3g: 対話モードで「自分のデッキ」を選んだ場合も表向きになり双方から見える
    const s = game("n7-attack-own", true)
    s.players.p1.deck = [NADESHIKO, VANILLA]
    const makura = put(s, "p1", MAKURA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: makura.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: "自分のデッキ" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p1.deckTopFaceUpCardId === NADESHIKO, "3g: 自分のデッキトップが表向き（自分視点）")
    assert(viewFor(s, { kind: "player", pid: "p2" }).players.p1.deckTopFaceUpCardId === NADESHIKO, "3g: 自分のデッキトップが表向き（相手視点）")
}

console.log("=== 4. N7: 枕返しキッド 成立しない場面 ===")
{
    // 4a: 対象デッキが0枚のときは何も起きない
    const s = game("n7-empty-deck")
    s.players.p2.deck = []
    const makura = put(s, "p1", MAKURA, 1)
    resolveAction(s, "p1", makura, { type: "flipDeckTop", side: "opponent" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === undefined, "4a: 空デッキでは表向きにならない")
}
{
    // 4b: ブロック時にはアタック時効果は発動しない
    const s = game("n7-block-no-trigger", true)
    s.players.p1.deck = [NADESHIKO, VANILLA]
    s.players.p2.deck = [MIKAGE, VANILLA]
    const attacker = put(s, "p1", VANILLA, 1)
    const blocker = put(s, "p2", MAKURA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    declareBlock(s, "p2", blocker.instanceId)
    assert(s.pendingChoice?.kind !== "option", "4b: ブロック時にflipDeckTopは誘発しない")
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p1.deckTopFaceUpCardId === undefined, "4b: p1デッキは裏向きのまま")
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.deckTopFaceUpCardId === undefined, "4b: p2デッキは裏向きのまま")
}

console.log("=== 5. F29: 戦国姫 御影（ownLifeOneToSelf + noOwnBurst）成立する場面 ===")
{
    // 5a: 相手の効果で破壊→ライフから1個を御影に置いて疲労状態で残る。自分のライフ減少後バースト（魂円舞）は発動不可。ソウルコアはリザーブに残る
    const s = game("f29-effect-destroy")
    enableSoulCore(s, { zone: "reserve" })
    const mikage = put(s, "p1", MIKAGE, 2)
    placeBurst(s, "p1", TAMAE)
    const lifeBefore = s.players.p1.life
    destroySpirit(s, "p1", mikage.instanceId, "destroy", OPP_EFFECT)
    const remaining = s.players.p1.field.spirits.find((sp) => sp.instanceId === mikage.instanceId)
    assert(remaining !== undefined, "5a: 御影はフィールドに残る")
    assert(remaining?.isRested === true, "5a: 御影は疲労状態で残る")
    assert(remaining?.cores === 3, "5a: 元の2個に加えてライフのコア1個が御影に置かれる")
    assert(s.players.p1.life === lifeBefore - 1, "5a: ライフが1減る")
    assert(s.players.p1.burst === TAMAE, "5a: 自分のライフ減少後バーストは発動できない")
    assert(s.players.p1.soulCore?.zone === "reserve", "5a: リザーブのソウルコアは動かない")
}
{
    // 5b: バトルによる破壊でも同様に復活する
    const s = game("f29-battle-destroy")
    const mikage = put(s, "p1", MIKAGE, 1)
    const lifeBefore = s.players.p1.life
    destroySpirit(s, "p1", mikage.instanceId, "destroy", OPP_BATTLE)
    const remaining = s.players.p1.field.spirits.find((sp) => sp.instanceId === mikage.instanceId)
    assert(remaining !== undefined && remaining.isRested === true && remaining.cores === 2, "5b: バトル破壊でもライフ1個が加わり疲労して残る")
    assert(s.players.p1.life === lifeBefore - 1, "5b: ライフが1減る")
}

console.log("=== 6. F29: 戦国姫 御影 成立しない場面 ===")
{
    // 6a: 対話モードで任意復活を断る→トラッシュへ行きライフは減らない
    const s = game("f29-decline", true)
    const mikage = put(s, "p1", MIKAGE, 1)
    const lifeBefore = s.players.p1.life
    destroySpirit(s, "p1", mikage.instanceId, "destroy", OPP_EFFECT)
    assert(s.pendingChoice?.kind === "option", "6a: 復活するか確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.field.spirits.length === 0, "6a: 断ったので場から離れる")
    assert(s.players.p1.trashCards.includes(MIKAGE), "6a: トラッシュへ行く")
    assert(s.players.p1.life === lifeBefore, "6a: ライフは減らない")
}
{
    // 6b: ライフが0のときはコストを払えず破壊される
    const s = game("f29-life-zero")
    const mikage = put(s, "p1", MIKAGE, 1)
    s.players.p1.life = 0
    destroySpirit(s, "p1", mikage.instanceId, "destroy", OPP_EFFECT)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(MIKAGE), "6b: ライフ0では復活できない")
}
{
    // 6c: 自分の効果で破壊されたときは発動しない
    const s = game("f29-own-effect")
    const mikage = put(s, "p1", MIKAGE, 1)
    const lifeBefore = s.players.p1.life
    destroySpirit(s, "p1", mikage.instanceId, "destroy", OWN_EFFECT)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(MIKAGE), "6c: 自分の効果では復活しない")
    assert(s.players.p1.life === lifeBefore, "6c: ライフは減らない")
}
{
    // 6d: 相手のコア除去による消滅では発動しない（破壊されたときのみ）
    const s = game("f29-vanish")
    const mikage = put(s, "p1", MIKAGE, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(
        s,
        "p2",
        oppSp,
        { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 },
    )
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(MIKAGE), "6d: 消滅では復活しない")
    assert(s.players.p1.life === lifeBefore, "6d: ライフは減らない")
}

console.log("=== 7. BS33-047: ジェネラル瀬戸大将（magicAs + フラッシュ Lv比較） ===")
{
    const s = game("bs33-047-magic-as")
    const atk = put(s, "p1", NADESHIKO, 3) // Lv3 (BP5000)
    const blk = put(s, "p2", BIG_SPIRIT, 1) // Lv1 (BP6000)
    s.players.p1.hand.push(SETO)
    const handIdx = s.players.p1.hand.length - 1
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: handIdx, timing: "flash" })
    assert(s.players.p1.trashCards.includes(SETO), "7: ジェネラル瀬戸大将をマジックとしてフラッシュ使用できる")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    declareBlock(s, "p2", blk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.trashCards.includes(BIG_SPIRIT), "7: BPで負けてもLv比較でLv3がLv1に勝つ")
}

console.log("すべてのチェックに合格しました 🎉（part1425）")
