// smoke パート1945（BS43 u14b：BS43-X02 虚神帝アンゴル・モーゼス。coreCap【虚空域】・アタック時召喚/条件無視煌臨・blockCost spiritCoreToVoid。BS43_PARTS.md §7.2）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectDef, PlayerState, SoulCoreLocation } from "../../server/src/type"
import { canBlock } from "../../shared/block"
import { validateBlock } from "../../server/src/logic/RuleValidator"

function placeSoulCore(p: PlayerState, loc: SoulCoreLocation): void {
    for (const inst of [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses]) {
        delete inst.soulCoreOn
    }
    p.soulCore = loc
    if (loc.zone === "instance") {
        const inst = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses].find((i) => i.instanceId === loc.instanceId)
        if (inst) inst.soulCoreOn = true
    }
}

function withTempEffects(cardId: string, effects: EffectDef[], fn: () => void): void {
    const c = getCard(cardId)
    const saved = c.effects
    c.effects = effects
    try {
        fn()
    } finally {
        c.effects = saved
    }
}

const X02 = "BS43-X02" // 虚神帝アンゴル・モーゼス（紫・コスト8・虚神）
const KATA = "BS41-RV002" // 激神皇カタストロフドラゴン（赤・コスト10・虚神・《煌臨：コスト6以上＆Lv3》）
const MADU = "BS43-016" // 虚神将マデュラン（紫・コスト4・神将）
const ARMOR_P = "BS42-037" // 槍機士フンディング（白・コスト1・Lv1-2【重装甲：紫】）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1:1 / Lv2:3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X02).name === "虚神帝アンゴル・モーゼス" && getCard(X02).type === "spirit" && getCard(X02).cost === 8, "X02は虚神帝アンゴル・モーゼス")
    assert(getCard(KATA).name === "激神皇カタストロフドラゴン" && getCard(KATA).family.includes("虚神"), "KATAは虚神の煌臨スピリット")
    assert(getCard(MADU).name === "虚神将マデュラン" && getCard(MADU).family.includes("神将") && getCard(MADU).cost === 4, "MADUはコスト4の神将")
    assert(getCard(ARMOR_P).name === "槍機士フンディング" && getCard(ARMOR_P).type === "spirit", "ARMOR_Pは槍機士フンディング（重装甲：紫）")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlashBoth(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. 【虚空域】3個以上の相手スピリットが、X02が出たときに2個になりLvが下がる・リザーブに戻る・後から置いても2個になる ===")
{
    const s = game("corecap-basic")
    s.players.p1.hand = [X02]
    const opp = put(s, "p2", MADU, 4) // Lv1:1 / Lv2:3 / Lv3:4 → コア4でLv3
    assert(currentLevel(opp).level === 3, `召喚前はコア4でLv3（実際:Lv${currentLevel(opp).level}）`)
    const resBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `X02の召喚に成功: ${String(err)}`)
    assert(opp.cores === 2, `X02が出ると相手スピリットのコアが2個になる（実際:${opp.cores}）`)
    assert(currentLevel(opp).level === 1, `コアが2個に減ってLv1に下がる（実際:Lv${currentLevel(opp).level}）`)
    assert(s.players.p2.reserve === resBefore + 2, `減った2個はリザーブに戻る（期待:${resBefore + 2}, 実際:${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCores === trashBefore, "トラッシュには行かない")

    // あとからコアを置いても2個になる
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    const resBeforeMove = s.players.p2.reserve
    const errMove = handleAction(s, "p2", { type: "moveCore", instanceId: opp.instanceId, direction: "add" })
    assert(errMove === null, `コア移動自体は通る: ${String(errMove)}`)
    assert(opp.cores === 2, `あとからコアを置いても2個に戻る（実際:${opp.cores}）`)
    assert(s.players.p2.reserve === resBeforeMove, "増やした分がリザーブに戻る")
}

console.log("=== 2. Q7032：コアを3個以上置いて召喚でき、召喚時効果の前に2個になる ===")
{
    const s = game("corecap-q7032")
    put(s, "p1", X02, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [MADU]
    const lv2OnSummon: EffectDef = {
        id: "test-lv2-summon",
        kind: "triggered",
        trigger: "onSummon",
        levels: [2],
        optional: false,
        action: { type: "draw", count: 1 },
    }
    withTempEffects(MADU, [lv2OnSummon], () => {
        const handBefore = s.players.p2.hand.length
        const err = handleAction(s, "p2", { type: "summon", handIndex: 0, cores: 3 })
        assert(err === null, `コア3個置いて召喚できる: ${String(err)}`)
        const summoned = s.players.p2.field.spirits[0]!
        assert(summoned.cores === 2, `召喚時効果の前にコアが2個になる（実際:${summoned.cores}）`)
        assert(currentLevel(summoned).level === 1, "Lv1に下がっている")
        assert(s.players.p2.hand.length === handBefore - 1, "Lv2限定の召喚時ドローは発揮していない")
    })
}

console.log("=== 3. Q30234：効果の「その後」が先で、効果終了後に2個になる ===")
{
    const s = game("corecap-q30234")
    put(s, "p1", X02, 1)
    const opp = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    // 効果内でコアを3個にし、直後の「その後」でコア3個以上なら1ドローする
    resolveAction(s, "p2", opp, {
        type: "sequence",
        actions: [
            { type: "placeCores", from: "void", to: "spirit", target: "self", count: 2 },
            { type: "if", cond: { self: { cores: 3 } }, then: { type: "draw", count: 1 } },
        ],
    })
    assert(s.players.p2.hand.length === handBefore + 1, "効果の途中（「その後」）ではまだ3個あるためドローできる")
    assert(opp.cores === 2, `効果終了後のルール処理で2個になる（実際:${opp.cores}）`)
}

console.log("=== 4. Q7026：【重装甲：紫】は3個以上のまま／アルティメットは対象外 ===")
{
    const s = game("corecap-resist-ult")
    const armored = put(s, "p2", ARMOR_P, 4)
    const ult = put(s, "p2", ULT, 4)
    const normal = put(s, "p2", VANILLA, 4)
    s.players.p1.hand = [X02]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `X02召喚成功: ${String(err)}`)
    assert(armored.cores === 4, `【重装甲：紫】を持つスピリットは4個のまま（実際:${armored.cores}）`)
    assert(ult.cores === 4, `アルティメットは対象外で4個のまま（実際:${ult.cores}）`)
    assert(normal.cores === 2, `通常の相手スピリットは2個になる（実際:${normal.cores}）`)
}

console.log("=== 5. [ソウルコア]が乗っているとき残すかを持ち主が選ぶ（対話あり＋途中に選択が挟まった後の再開） ===")
{
    // 5a: [ソウルコア]を残す
    const s1 = game("corecap-soul-keep", true)
    const opp1 = put(s1, "p2", VANILLA, 3)
    placeSoulCore(s1.players.p2, { zone: "instance", instanceId: opp1.instanceId })
    s1.players.p1.hand = [X02]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err1 === null, `召喚成功: ${String(err1)}`)
    assert(s1.pendingChoice?.pid === "p2" && s1.pendingChoice.coreCapSoulPick !== undefined, "持ち主(p2)にソウルコアを残すか聞く待ちが立つ")
    const errAns1 = handleAction(s1, "p2", { type: "resolveChoice", option: "[ソウルコア]を残す" })
    assert(errAns1 === null, `回答成功: ${String(errAns1)}`)
    assert(opp1.cores === 2, "コアが2個になる")
    assert(s1.players.p2.soulCore?.zone === "instance" && s1.players.p2.soulCore.instanceId === opp1.instanceId, "ソウルコアがスピリット上に残る")
    assert(s1.pendingChoice === null, "選択待ちが解消する")

    // 5b: [ソウルコア]をリザーブに置く＋召喚時効果の再開
    const s2 = game("corecap-soul-move-resume", true)
    put(s2, "p1", X02, 1)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand = [VANILLA]
    placeSoulCore(s2.players.p2, { zone: "reserve" })
    const lv1Draw: EffectDef = {
        id: "test-lv1-summon-draw",
        kind: "triggered",
        trigger: "onSummon",
        levels: [1, 2],
        optional: false,
        action: { type: "draw", count: 1 },
    }
    withTempEffects(VANILLA, [lv1Draw], () => {
        const err2 = handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 3, placeSoulCoreFromReserve: true })
        assert(err2 === null, `ソウルコア込み3個で召喚: ${String(err2)}`)
        assert(s2.pendingChoice?.pid === "p2" && s2.pendingChoice.coreCapSoulPick !== undefined, "召喚時効果の前にソウルコア選択待ちが立つ")
        assert(s2.players.p2.hand.length === 0, "選択に答える前は召喚時ドローがまだ走っていない")
        const errAns2 = handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]をリザーブに置く" })
        assert(errAns2 === null, `回答成功: ${String(errAns2)}`)
        const summoned = s2.players.p2.field.spirits[0]!
        assert(summoned.cores === 2, "コアが2個になる")
        assert(s2.players.p2.soulCore?.zone === "reserve", "ソウルコアがリザーブに移る")
        assert(s2.players.p2.hand.length === 1, "選択の後に召喚時効果（1ドロー）が再開して完了する")
        assert(s2.pendingChoice === null, "選択待ちが残っていない")
    })
}

console.log("=== 6. アタック時効果（BS43-X02-e2）：虚神の無償召喚／神将への条件無視《煌臨》（ソウルコア払いは必須・Q7027） ===")
{
    // 6a: 虚神の無償召喚
    const s1 = game("attack-summon", true)
    const x02 = put(s1, "p1", X02, 1)
    s1.players.p1.hand = [KATA]
    s1.phase = "attack"
    const err = handleAction(s1, "p1", { type: "attack", instanceId: x02.instanceId })
    assert(err === null, `アタック宣言成功: ${String(err)}`)
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.options?.includes("発動する") === true, "任意誘発の確認が立つ")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承諾")
    // 場には神将がいないため、無償召喚のみ成立 → 召喚するコアを選ぶ待ち等へ進む（または即召喚）
    if (s1.pendingChoice?.kind === "option") {
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! }) === null, "モード選択")
    }
    if (s1.pendingChoice?.kind === "card") {
        assert(handleAction(s1, "p1", { type: "resolveChoice", cardIndex: s1.pendingChoice.cardIndices![0]! }) === null, "カード選択")
    }
    if (s1.pendingChoice?.kind === "option") {
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! }) === null, "維持コア選択")
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === KATA), "手札の虚神（KATA）が無償召喚された")

    // 6b: 条件を無視して系統：「神将」を持つ自分のスピリットに《煌臨》で重ねる（ソウルコアはトラッシュへ）
    const s2 = game("attack-kourin", true)
    const x02b = put(s2, "p1", X02, 1)
    const madu = put(s2, "p1", MADU, 1) // コスト4・Lv1（本来の煌臨条件「コスト6以上＆Lv3」を満たさない）
    placeSoulCore(s2.players.p1, { zone: "reserve" })
    s2.players.p1.hand = [KATA]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: x02b.instanceId }) === null, "アタック宣言成功")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.includes("発動する") === true, "任意誘発の確認が立つ")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承諾")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.includes("条件を無視して《煌臨》で重ねる") === true, "召喚と煌臨の両モードが提示される")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "条件を無視して《煌臨》で重ねる" }) === null, "煌臨モードを選択")
    // 候補が1枚・1体なのでそのまま重なる（選択待ちが残れば答える）
    if (s2.pendingChoice?.kind === "card") {
        assert(handleAction(s2, "p1", { type: "resolveChoice", cardIndex: s2.pendingChoice.cardIndices![0]! }) === null, "煌臨カード選択")
    }
    if (s2.pendingChoice?.kind === "target") {
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: madu.instanceId }) === null, "重ね先の神将を選択")
    }
    assert(madu.cardId === KATA, `条件を無視して神将(MADU)にKATAが煌臨した（実際:${madu.cardId}）`)
    assert((madu.kourinOrigins ?? []).includes(MADU), "MADUが煌臨元カードになっている")
    assert(s2.players.p1.soulCore?.zone === "trash", "Q7027：ソウルコアはトラッシュに置かれた")

    // 6c: Q7027：ソウルコアがトラッシュにあるときは煌臨モードが選べない
    const s3 = game("attack-kourin-no-soul", true)
    const x02c = put(s3, "p1", X02, 1)
    put(s3, "p1", MADU, 1)
    placeSoulCore(s3.players.p1, { zone: "trash" })
    s3.players.p1.hand = [KATA]
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: x02c.instanceId }) === null, "アタック宣言成功")
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.includes("発動する") === true, "召喚モードが成立するため任意誘発は出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "承諾すると召喚のみが自動選択される")
    assert(
        !(s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.includes("条件を無視して《煌臨》で重ねる")),
        "Q7027：ソウルコアがトラッシュにあるときは煌臨モードが出ない",
    )

    // 6d: 手札に虚神がいないときは動かない
    const s4 = game("attack-no-kyoshin", true)
    const x02d = put(s4, "p1", X02, 1)
    s4.players.p1.hand = [VANILLA]
    s4.phase = "attack"
    assert(handleAction(s4, "p1", { type: "attack", instanceId: x02d.instanceId }) === null, "アタック宣言成功")
    assert(s4.pendingChoice === null, "手札に虚神がいなければアタック時効果の確認は出ない")
}

console.log("=== 7. Lv2・Lv3 ブロックコスト（blockCost spiritCoreToVoid）：払う・2体から1個ずつ・消滅不可・重装甲・Lv1は不発 ===")
{
    // 7a: Lv1ではブロックコストが掛からない
    const sLv1 = game("block-lv1-off")
    const atk1 = put(sLv1, "p1", X02, 1) // Lv1
    const blk1 = put(sLv1, "p2", VANILLA, 1) // コア1のみ
    sLv1.phase = "attack"
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "Lv1アタック成功")
    passFlashBoth(sLv1)
    assert(canBlock(sLv1, "p2", blk1, "p1", atk1) === null, "Lv1ではブロックコストが掛からずコア1でブロックできる")
    assert(handleAction(sLv1, "p2", { type: "block", instanceId: blk1.instanceId }) === null, "Lv1アタックをブロック成功")

    // 7b: 1体から2個払ってブロック（別のスピリットから2個）
    const sPay = game("block-pay-two")
    put(sPay, "p1", X02, 2) // Lv2
    const ally = put(sPay, "p1", VANILLA, 1) // 自分の別スピリットのアタックでも効く
    const blk = put(sPay, "p2", VANILLA, 1)
    const donor = put(sPay, "p2", VANILLA, 2)
    sPay.phase = "attack"
    assert(handleAction(sPay, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "味方アタック成功")
    passFlashBoth(sPay)
    assert(canBlock(sPay, "p2", blk, "p1", ally) === null, "別スピリットから2個払えるのでブロック可能")
    assert(handleAction(sPay, "p2", { type: "block", instanceId: blk.instanceId }) === null, "ブロック宣言成功")
    assert(sPay.battle?.blockerInstanceId === blk.instanceId, "ブロックが成立した")
    assert(!sPay.players.p2.field.spirits.some((sp) => sp.instanceId === donor.instanceId), "コア2個をボイドに置いた別スピリットは消滅する")

    // 7c: 対話ありで2体から1個ずつ払ってブロック（途中に選択が挟まった後の再開）
    const sSplit = game("block-split-interactive", true)
    const atkS = put(sSplit, "p1", X02, 2) // Lv2
    const b1 = put(sSplit, "p2", VANILLA, 2) // 自身からは1個まで出せる（維持コア1残す）
    const b2 = put(sSplit, "p2", VANILLA, 1) // 1個出せる（消滅）
    sSplit.phase = "attack"
    assert(handleAction(sSplit, "p1", { type: "attack", instanceId: atkS.instanceId }) === null, "Lv2アタック成功")
    passFlashBoth(sSplit)
    assert(canBlock(sSplit, "p2", b1, "p1", atkS) === null, "b1から1個＋b2から1個の合計2個でブロック可能")
    assert(handleAction(sSplit, "p2", { type: "block", instanceId: b1.instanceId }) === null, "ブロック宣言（支払い選択待ちへ）")
    assert(sSplit.pendingChoice?.pid === "p2" && sSplit.pendingChoice.blockExhaustPick?.spiritCoreToVoidTollIndex === 0, "1個目の支払い先を選ぶ待ちが立つ")
    assert(handleAction(sSplit, "p2", { type: "resolveChoice", instanceId: b1.instanceId }) === null, "1個目をb1からボイドへ")
    // b1は残り1個（維持コア1）なので2個目はb2のみが候補 → 自動でb2から1個ボイドへ行き、ブロック宣言が完了する
    assert(sSplit.pendingChoice === null, "2個目も払い終えて選択待ちが解消する")
    assert(sSplit.battle?.blockerInstanceId === b1.instanceId, "ブロック宣言が再開して成立した")
    assert(b1.cores === 1, `b1のコアが1個残る（実際:${b1.cores}）`)
    assert(!sSplit.players.p2.field.spirits.some((sp) => sp.instanceId === b2.instanceId), "b2はコア0で消滅した")

    // 7d: Q7029：消滅するスピリットではブロックできない（1体のみ・コア2個・維持コア1）
    const sDeplete = game("block-q7029-deplete")
    const atkD = put(sDeplete, "p1", X02, 2)
    const onlyBlk = put(sDeplete, "p2", VANILLA, 2)
    sDeplete.phase = "attack"
    assert(handleAction(sDeplete, "p1", { type: "attack", instanceId: atkD.instanceId }) === null, "Lv2アタック成功")
    passFlashBoth(sDeplete)
    assert(canBlock(sDeplete, "p2", onlyBlk, "p1", atkD) !== null, "Q7029：2個払うと消滅するのでcanBlockが拒否")
    assert(validateBlock(sDeplete, "p2", onlyBlk.instanceId) !== null, "Q7029：validateBlockも拒否")

    // 7e: Q7031：全員が【重装甲：紫】でコアをボイドに置けないならブロックできない
    const sArmorAll = game("block-q7031-armor")
    const atkA = put(sArmorAll, "p1", X02, 2)
    const arm1 = put(sArmorAll, "p2", ARMOR_P, 3)
    put(sArmorAll, "p2", ARMOR_P, 3)
    sArmorAll.phase = "attack"
    assert(handleAction(sArmorAll, "p1", { type: "attack", instanceId: atkA.instanceId }) === null, "Lv2アタック成功")
    passFlashBoth(sArmorAll)
    assert(canBlock(sArmorAll, "p2", arm1, "p1", atkA) !== null, "Q7031：全スピリットが重装甲：紫ならブロックできない")
    assert(validateBlock(sArmorAll, "p2", arm1.instanceId) !== null, "Q7031：validateBlockも拒否")

    // 7f: Q7030：【重装甲：紫】でブロックしても、別の耐性なしスピリットから2個払えるならブロックできる
    const sArmorOther = game("block-q7030-other")
    const atkO = put(sArmorOther, "p1", X02, 2)
    const armBlk = put(sArmorOther, "p2", ARMOR_P, 1)
    const payer = put(sArmorOther, "p2", VANILLA, 2)
    sArmorOther.phase = "attack"
    assert(handleAction(sArmorOther, "p1", { type: "attack", instanceId: atkO.instanceId }) === null, "Lv2アタック成功")
    passFlashBoth(sArmorOther)
    assert(canBlock(sArmorOther, "p2", armBlk, "p1", atkO) === null, "Q7030：別スピリットから払えるので重装甲持ちでブロック可能")
    assert(handleAction(sArmorOther, "p2", { type: "block", instanceId: armBlk.instanceId }) === null, "ブロック宣言成功")
    assert(sArmorOther.battle?.blockerInstanceId === armBlk.instanceId, "ブロック成立")
    assert(!sArmorOther.players.p2.field.spirits.some((sp) => sp.instanceId === payer.instanceId), "耐性なしスピリットから2個払われた")

    // 7g: [ソウルコア]はボイドに置けない（通常コアが足りなければブロックできない）
    const sSoulVoid = game("block-soul-not-void")
    const atkV = put(sSoulVoid, "p1", X02, 2)
    const sb1 = put(sSoulVoid, "p2", VANILLA, 2) // 通常1＋ソウル1
    placeSoulCore(sSoulVoid.players.p2, { zone: "instance", instanceId: sb1.instanceId })
    sSoulVoid.phase = "attack"
    assert(handleAction(sSoulVoid, "p1", { type: "attack", instanceId: atkV.instanceId }) === null, "Lv2アタック成功")
    passFlashBoth(sSoulVoid)
    assert(canBlock(sSoulVoid, "p2", sb1, "p1", atkV) !== null, "通常コアが1個しかないので2個払えずブロック不可")
}

console.log("すべてのチェックに合格しました 🎉（part1945）")
