// smoke パート2276（BSC35 u05 6枚：BSC35-A009・A011・A015・A016・X01・XA02 と部品 B35-10・B35-11。docs/design/BSC35_PLAN.md・BSC35_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { activatableAbilities } from "../../shared/rules/activation"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const A009 = "BSC35-A009" // ［サンシャインコーデ］星宮いちご（黄・コスト5・ソレイユ）
const A011 = "BSC35-A011" // ［サマーナイトミラクルコーデ］夏樹みくる（黄・コスト6・WM）
const A015 = "BSC35-A015" // ［ラブデスティニーコーデ］神城カレン（黄・コスト8・ラブミーティア）
const A016 = "BSC35-A016" // ［ソウルデスティニーコーデ］明日香ミライ（黄・コスト8・ラブミーティア）
const X01 = "BSC35-X01" // ［スターフェス］レイ・オーバ（黄・コスト7・シャイニーハーツ）
const XA02 = "BSC35-XA02" // ［メロディダイヤモンドコーデ］友希あいね（黄・コスト6・ピュアパレット）
const A008 = "BSC35-A008" // ［サンライズコーデ］霧矢あおい
const A010 = "BSC35-A010" // ［サンセットコーデ］紫吹 蘭
const A012 = "BSC35-A012" // ［サマーナイトムーンコーデ］神崎美月
const XA03 = "BSC35-XA03" // ［マテリアルサファイアコーデ］湊 みお
const REI = "BSC23-010" // レイ・オーバ（黄・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（コスト4・Lv3:1）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of [
        [A009, "［サンシャインコーデ］星宮いちご"], [A011, "［サマーナイトミラクルコーデ］夏樹みくる"],
        [A015, "［ラブデスティニーコーデ］神城カレン"], [A016, "［ソウルデスティニーコーデ］明日香ミライ"],
        [X01, "［スターフェス］レイ・オーバ"], [XA02, "［メロディダイヤモンドコーデ］友希あいね"],
        [A008, "［サンライズコーデ］霧矢あおい"], [A010, "［サンセットコーデ］紫吹 蘭"],
        [A012, "［サマーナイトムーンコーデ］神崎美月"], [XA03, "［マテリアルサファイアコーデ］湊 みお"],
        [REI, "レイ・オーバ"],
    ] as const) {
        assert(getCard(id).name === name && getCard(id).type === "spirit", `${id} は ${name}`)
    }
    assert(getCard(A009).team?.includes("ソレイユ") === true && getCard(A015).team?.includes("ラブミーティア") === true, "team欄が生成値どおり")
    assert(getCard(ULT).type === "ultimate" && getCard(NEXUS).type === "nexus", "ULTはアルティメット・NEXUSはネクサス")
    assert(KEYWORD_REGISTRY.loveMeZone.label === "ラブミーゾーン", "B35-11: 【ラブミーゾーン】のラベル")
    assert(KEYWORD_REGISTRY.soloStage.label === "ソロステージ", "B35-11: 【ソロステージ】のラベル")
    assert(KEYWORD_REGISTRY.tomodachiKara.label === "トモダチカラ", "B35-11: 【トモダチカラ】のラベル")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 14
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 30 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function passBoth(s: GameState): void {
    for (let i = 0; i < 4; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

console.log("=== 1. BSC35-A009 星宮いちご（B35-10＋アタック時回復） ===")
{
    // B35-10 動く：3人がそろえばボタンが出て、[ソウルコア]を置くとソレイユ全員ブロックされない
    const s = game("a009-appeal")
    s.phase = "attack"
    const ichigo = putSpirit(s, "p1", A009, 2)
    putSoulCoreOn(s, "p1", ichigo)
    putSpirit(s, "p1", A008, 1)
    const ran = putSpirit(s, "p1", A010, 1)
    const blocker = putSpirit(s, "p2", VANILLA, 3)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ran.instanceId }) === null, "A009: 紫吹 蘭アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "A009: 相手パス")
    assert(activatableAbilities(s, "p1", ichigo).some((a) => a.effectId === "BSC35-A009-e1"), "A009: 3人そろえば起動ボタンが出る")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: ichigo.instanceId, effectId: "BSC35-A009-e1" }) === null, "A009: 【アピール】起動")
    assert(s.players.p1.soulCore?.zone === "trash", "A009: [ソウルコア]はトラッシュへ")
    assert(timedHas(s, ran, "unblockable"), "A009: ソレイユにブロックされない記録")
    passBoth(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "A009: ソレイユはブロックできない")

    // B35-10 動かない：「霧矢あおい」がいなければボタンも出ず、サーバーも拒否する
    const sNo = game("a009-appeal-no")
    sNo.phase = "attack"
    const ichigoNo = putSpirit(sNo, "p1", A009, 2)
    putSoulCoreOn(sNo, "p1", ichigoNo)
    const ranNo = putSpirit(sNo, "p1", A010, 1)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: ranNo.instanceId }) === null, "A009: 紫吹 蘭アタック（霧矢あおい不在）")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "A009: 相手パス（霧矢あおい不在）")
    assert(!activatableAbilities(sNo, "p1", ichigoNo).some((a) => a.effectId === "BSC35-A009-e1"), "A009: 霧矢あおい不在ではボタンが出ない")
    assert(handleAction(sNo, "p1", { type: "activateAbility", instanceId: ichigoNo.instanceId, effectId: "BSC35-A009-e1" }) !== null, "A009: 霧矢あおい不在では起動できない")
    assert(sNo.players.p1.soulCore?.zone === "instance", "A009: [ソウルコア]は置かれない")

    // アタック時 動く：Lv2でソレイユ3体を回復（自身含む）
    const sAtk = game("a009-attack")
    sAtk.phase = "attack"
    const ichigoAtk = putSpirit(sAtk, "p1", A009, 2)
    const aoi = putSpirit(sAtk, "p1", A008, 1, true)
    const ranAtk = putSpirit(sAtk, "p1", A010, 1, true)
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: ichigoAtk.instanceId }) === null, "A009: アタック")
    assert(!aoi.isRested && !ranAtk.isRested, "A009: ソレイユの仲間が回復した")

    // アタック時 動かない：Lv1では回復しない
    const sLv1 = game("a009-attack-lv1")
    sLv1.phase = "attack"
    const ichigoLv1 = putSpirit(sLv1, "p1", A009, 1)
    const aoiLv1 = putSpirit(sLv1, "p1", A008, 1, true)
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: ichigoLv1.instanceId }) === null, "A009-Lv1: アタック")
    assert(aoiLv1.isRested, "A009-Lv1: 回復しない")
}

console.log("=== 2. BSC35-A011 夏樹みくる（バースト＋B35-10） ===")
{
    // バースト 動く：相手の効果で自分のスピリットが破壊された後、相手1体を手札へ＋神崎美月と自身を無償召喚
    const s = game("a011-burst")
    const victim = putSpirit(s, "p1", REI, 1)
    const oppSpirit = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [A012]
    placeBurst(s, "p1", A011)
    resolveAction(s, "p2", oppSpirit, { type: "destroy", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(!s.players.p1.field.spirits.includes(victim), "A011: 自分のスピリットは破壊された")
    assert(s.players.p2.hand.includes(VANILLA) && !s.players.p2.field.spirits.includes(oppSpirit), "A011: 相手のスピリット1体を手札に戻した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A012), "A011: 手札の神崎美月を無償召喚した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A011), "A011: このカード自身も無償召喚した")

    // バースト 動かない：自分の効果による破壊では発動しない
    const sOwn = game("a011-burst-own")
    putSpirit(sOwn, "p1", REI, 1)
    const ownSrc = putSpirit(sOwn, "p1", VANILLA, 1)
    const oppSpiritOwn = putSpirit(sOwn, "p2", VANILLA, 3)
    placeBurst(sOwn, "p1", A011)
    resolveAction(sOwn, "p1", ownSrc, { type: "destroy", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(sOwn.players.p2.field.spirits.includes(oppSpiritOwn), "A011: 自分の効果の破壊では相手を戻さない")
    assert(!sOwn.players.p1.field.spirits.some((x) => x.cardId === A011), "A011: 自分の効果の破壊では召喚しない")

    // 【アピール】動く：神崎美月がいてLv2を保てば、相手のスピリットすべてアタック/ブロックできない
    const sAct = game("a011-appeal")
    sAct.phase = "attack"
    const mikuru = putSpirit(sAct, "p1", A011, 4)
    putSoulCoreOn(sAct, "p1", mikuru)
    putSpirit(sAct, "p1", A012, 1)
    const oppAct = putSpirit(sAct, "p2", VANILLA, 3)
    assert(handleAction(sAct, "p1", { type: "attack", instanceId: mikuru.instanceId }) === null, "A011: アタック")
    assert(handleAction(sAct, "p2", { type: "pass" }) === null, "A011: 相手パス")
    assert(activatableAbilities(sAct, "p1", mikuru).some((a) => a.effectId === "BSC35-A011-e2"), "A011: 神崎美月がいればボタンが出る")
    assert(handleAction(sAct, "p1", { type: "activateAbility", instanceId: mikuru.instanceId, effectId: "BSC35-A011-e2" }) === null, "A011: 【アピール】起動")
    assert(sAct.players.p1.soulCore?.zone === "trash", "A011: [ソウルコア]はトラッシュへ")
    assert(timedHas(sAct, oppAct, "cantAttack") && timedHas(sAct, oppAct, "cantBlock"), "A011: 相手のスピリットはアタック/ブロックできない")

    // 【アピール】Lvが下がる場合（Q12417）：[ソウルコア]は置けるが後半は発揮しない
    const sDrop = game("a011-appeal-drop")
    sDrop.phase = "attack"
    const mikuruDrop = putSpirit(sDrop, "p1", A011, 3)
    putSoulCoreOn(sDrop, "p1", mikuruDrop)
    putSpirit(sDrop, "p1", A012, 1)
    const oppDrop = putSpirit(sDrop, "p2", VANILLA, 3)
    assert(handleAction(sDrop, "p1", { type: "attack", instanceId: mikuruDrop.instanceId }) === null, "A011-Q12417: アタック")
    assert(handleAction(sDrop, "p2", { type: "pass" }) === null, "A011-Q12417: 相手パス")
    assert(handleAction(sDrop, "p1", { type: "activateAbility", instanceId: mikuruDrop.instanceId, effectId: "BSC35-A011-e2" }) === null, "A011-Q12417: 起動自体はできる")
    assert(sDrop.players.p1.soulCore?.zone === "trash", "A011-Q12417: [ソウルコア]はトラッシュへ行く")
    assert(!timedHas(sDrop, oppDrop, "cantAttack"), "A011-Q12417: Lv1になるので後半は発揮しない")

    // 【アピール】動かない：神崎美月がいなければボタンも出ない
    const sNo = game("a011-appeal-no")
    sNo.phase = "attack"
    const mikuruNo = putSpirit(sNo, "p1", A011, 4)
    putSoulCoreOn(sNo, "p1", mikuruNo)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: mikuruNo.instanceId }) === null, "A011: アタック（神崎美月不在）")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "A011: 相手パス（神崎美月不在）")
    assert(!activatableAbilities(sNo, "p1", mikuruNo).some((a) => a.effectId === "BSC35-A011-e2"), "A011: 神崎美月不在ではボタンが出ない")
    assert(handleAction(sNo, "p1", { type: "activateAbility", instanceId: mikuruNo.instanceId, effectId: "BSC35-A011-e2" }) !== null, "A011: 神崎美月不在では起動できない")
}

console.log("=== 3. BSC35-A015 神城カレン（バースト＋【ラブミーゾーン】） ===")
{
    // バースト 動く①：ライフ減少後、ボイドからコア1個をライフへ→自身を無償召喚
    const s = game("a015-burst-life")
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", A015)
    resolveAction(s, "p2", oppSrc, { type: "lifeCrush", count: 1, dest: "trash" })
    assert(s.players.p1.life === 5, `A015: ライフにコア1個を置いて戻った (life=${s.players.p1.life})`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A015), "A015: このカードを無償召喚した")

    // バースト 動く②（対話）：明日香ミライの無償召喚を選ぶ
    const sPick = game("a015-burst-summon", true)
    const oppSrcPick = putSpirit(sPick, "p2", VANILLA, 1)
    sPick.players.p1.hand = [A016]
    placeBurst(sPick, "p1", A015)
    resolveAction(sPick, "p2", oppSrcPick, { type: "lifeCrush", count: 1, dest: "trash" })
    // バースト発動確認→モード選択の順に答える
    for (let i = 0; i < 6 && sPick.pendingChoice !== null; i++) {
        const pc = sPick.pendingChoice
        if (pc.kind === "option" && (pc.options?.length ?? 0) >= 2) {
            const opt = pc.options!.find((o) => o.includes("明日香ミライ")) ?? pc.options![1]
            assert(handleAction(sPick, "p1", { type: "resolveChoice", option: opt! }) === null, "A015: 明日香ミライ召喚のモードを選ぶ")
        } else if (pc.kind === "card") {
            assert(handleAction(sPick, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 }) === null, "A015: 手札の明日香ミライを選ぶ")
        } else if (pc.kind === "target") {
            assert(handleAction(sPick, "p1", { type: "resolveChoice", instanceId: pc.candidates![0]! }) === null, "A015: 対象を選ぶ")
        } else {
            assert(handleAction(sPick, pc.pid ?? "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "A015: 確認に答える")
        }
    }
    assert(sPick.players.p1.field.spirits.some((x) => x.cardId === A016), "A015: 手札の明日香ミライを無償召喚した")
    assert(sPick.players.p1.field.spirits.some((x) => x.cardId === A015), "A015: このカードも無償召喚した")
    assert(sPick.players.p1.life === 4, "A015: ライフ回復のモードは選んでいない")

    // 【ラブミーゾーン】アタック時：明日香ミライを回復し、バトル中は2名とも相手の効果を受けない
    const sAtk = game("a015-zone-attack")
    sAtk.phase = "attack"
    const karen = putSpirit(sAtk, "p1", A015, 2)
    const mirai = putSpirit(sAtk, "p1", A016, 2, true)
    const oppAtk = putSpirit(sAtk, "p2", VANILLA, 3)
    assert(spiritHasKeyword(sAtk, "p1", karen, "loveMeZone"), "A015: Lv2で【ラブミーゾーン】を持つ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: karen.instanceId }) === null, "A015: アタック")
    assert(!mirai.isRested, "A015: 明日香ミライ1体を回復した")
    resolveAction(sAtk, "p2", oppAtk, { type: "destroy", count: 1, filter: { nameContains: "明日香ミライ" } })
    assert(sAtk.players.p1.field.spirits.includes(mirai), "A015: アタック中、明日香ミライは相手の効果を受けない")
    resolveAction(sAtk, "p2", oppAtk, { type: "destroy", count: 1, filter: { nameContains: "神城カレン" } })
    assert(sAtk.players.p1.field.spirits.includes(karen), "A015: アタック中、神城カレンも相手の効果を受けない")

    // 動かない：アタック/ブロックしていない間は相手の効果を受ける
    const sIdle = game("a015-zone-idle")
    putSpirit(sIdle, "p1", A015, 2)
    const miraiIdle = putSpirit(sIdle, "p1", A016, 2)
    const oppIdle = putSpirit(sIdle, "p2", VANILLA, 1)
    resolveAction(sIdle, "p2", oppIdle, { type: "destroy", count: 1, filter: { nameContains: "明日香ミライ" } })
    assert(!sIdle.players.p1.field.spirits.includes(miraiIdle), "A015: バトルしていない間は破壊される")

    // 【ラブミーゾーン】ブロック時：明日香ミライを回復する
    const sBlk = game("a015-zone-block")
    sBlk.phase = "attack"
    sBlk.turnPlayer = "p2"
    const karenBlk = putSpirit(sBlk, "p1", A015, 2)
    const miraiBlk = putSpirit(sBlk, "p1", A016, 2, true)
    const attacker = putSpirit(sBlk, "p2", VANILLA, 3)
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "A015: 相手アタック")
    passBoth(sBlk)
    assert(handleAction(sBlk, "p1", { type: "block", instanceId: karenBlk.instanceId }) === null, "A015: ブロック")
    assert(!miraiBlk.isRested, "A015: ブロック時も明日香ミライを回復した")

    // ターンに1回：断っても消費せず、使えば2回目は発揮しない（対話＋再発火）
    const sOnce = game("a015-once", true)
    const karenOnce = putSpirit(sOnce, "p1", A015, 2)
    const miraiOnce = putSpirit(sOnce, "p1", A016, 2, true)
    fireTrigger(sOnce, "p1", karenOnce, "onAttack")
    assert(sOnce.pendingChoice !== null, "A015-once: 回復の確認が出る")
    assert(handleAction(sOnce, "p1", { type: "resolveChoice" }) === null, "A015-once: 断る")
    assert(miraiOnce.isRested, "A015-once: 断れば回復しない")
    fireTrigger(sOnce, "p1", karenOnce, "onAttack")
    assert(sOnce.pendingChoice !== null, "A015-once: 断ってもターンに1回は消費していない")
    const pc = sOnce.pendingChoice!
    assert(handleAction(sOnce, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "A015-once: 今度は使う")
    if (sOnce.pendingChoice?.kind === "target") {
        assert(handleAction(sOnce, "p1", { type: "resolveChoice", instanceId: miraiOnce.instanceId }) === null, "A015-once: 明日香ミライを選ぶ")
    }
    assert(!miraiOnce.isRested, "A015-once: 断った後でも回復できる")
}

console.log("=== 4. BSC35-A016 明日香ミライ（バースト＋【ラブミーゾーン】） ===")
{
    // バースト 動く：相手のスピリットのアタック後、このバトル中ライフは1しか減らず、自身を召喚してバーストをセットできる
    const s = game("a016-burst")
    s.phase = "attack"
    s.turnPlayer = "p2"
    const attacker = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [A011]
    placeBurst(s, "p1", A016)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "A016: 相手アタック")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A016), "A016: バーストでこのカードを無償召喚した")
    assert(s.pendingChoice?.kind === "card", "A016: セットするバーストの選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices?.[0] ?? 0 }) === null, "A016: 手札の夏樹みくるをセットに選ぶ")
    assert(s.players.p1.burst === A011, "A016: 手札のバースト効果を持つカードをセットした")
    resolveAction(s, "p2", attacker, { type: "lifeCrush", count: 2, dest: "trash" })
    assert(s.players.p1.life === 4, `A016: このバトル中ライフは1しか減らない (life=${s.players.p1.life})`)

    // バースト 動かない：相手のアルティメットのアタックでは発動しない
    const sUlt = game("a016-burst-ult")
    sUlt.phase = "attack"
    sUlt.turnPlayer = "p2"
    const ult = createInstance(ULT, sUlt.turn, 1)
    sUlt.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(sUlt)
    placeBurst(sUlt, "p1", A016)
    assert(handleAction(sUlt, "p2", { type: "attack", instanceId: ult.instanceId }) === null, "A016: 相手アルティメットアタック")
    assert(!sUlt.players.p1.field.spirits.some((x) => x.cardId === A016), "A016: アルティメットのアタックでは発動しない")

    // 【ラブミーゾーン】アタック時：神城カレンを回復し、バトル中は相手の効果を受けない
    const sAtk = game("a016-zone-attack")
    sAtk.phase = "attack"
    const mirai = putSpirit(sAtk, "p1", A016, 2)
    const karen = putSpirit(sAtk, "p1", A015, 2, true)
    const oppAtk = putSpirit(sAtk, "p2", VANILLA, 3)
    assert(spiritHasKeyword(sAtk, "p1", mirai, "loveMeZone"), "A016: Lv2で【ラブミーゾーン】を持つ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: mirai.instanceId }) === null, "A016: アタック")
    assert(!karen.isRested, "A016: 神城カレン1体を回復した")
    resolveAction(sAtk, "p2", oppAtk, { type: "destroy", count: 1, filter: { nameContains: "神城カレン" } })
    assert(sAtk.players.p1.field.spirits.includes(karen), "A016: アタック中、神城カレンは相手の効果を受けない")

    // 【ラブミーゾーン】ブロック時：神城カレンを回復する。Lv1では発揮しない
    const sBlk = game("a016-zone-block")
    sBlk.phase = "attack"
    sBlk.turnPlayer = "p2"
    const miraiBlk = putSpirit(sBlk, "p1", A016, 2)
    const karenBlk = putSpirit(sBlk, "p1", A015, 2, true)
    const attackerBlk = putSpirit(sBlk, "p2", VANILLA, 3)
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: attackerBlk.instanceId }) === null, "A016: 相手アタック")
    passBoth(sBlk)
    assert(handleAction(sBlk, "p1", { type: "block", instanceId: miraiBlk.instanceId }) === null, "A016: ブロック")
    assert(!karenBlk.isRested, "A016: ブロック時も神城カレンを回復した")

    const sLv1 = game("a016-zone-lv1")
    sLv1.phase = "attack"
    const miraiLv1 = putSpirit(sLv1, "p1", A016, 1)
    const karenLv1 = putSpirit(sLv1, "p1", A015, 2, true)
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: miraiLv1.instanceId }) === null, "A016-Lv1: アタック")
    assert(karenLv1.isRested, "A016-Lv1: 回復しない")
}

console.log("=== 5. BSC35-X01 レイ・オーバ（【ソロステージ】＋アタック時） ===")
{
    // 【ソロステージ】動く：[ソウルコア]がある間、レイ・オーバすべて破壊されず手札/デッキに戻らない
    const s = game("x01-solo-stage")
    const reiMain = putSpirit(s, "p1", X01, 1)
    putSoulCoreOn(s, "p1", reiMain)
    const reiAlly = putSpirit(s, "p1", REI, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    assert(spiritHasKeyword(s, "p1", reiMain, "soloStage"), "X01: 【ソロステージ】を持つ")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(s.players.p1.field.spirits.includes(reiAlly) && s.players.p1.field.spirits.includes(reiMain), "X01: 相手の効果で破壊されない")
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(s.players.p1.field.spirits.includes(reiAlly), "X01: 相手の効果で手札に戻らない")

    // 動かない：[ソウルコア]が無ければ破壊・バウンスできる
    const sNo = game("x01-solo-stage-no")
    putSpirit(sNo, "p1", X01, 1)
    const reiNo = putSpirit(sNo, "p1", REI, 1)
    const oppNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppNo, { type: "destroy", count: 2, filter: { nameContains: "レイ・オーバ" } })
    assert(!sNo.players.p1.field.spirits.includes(reiNo), "X01: ソウルコアが無ければ破壊される")

    // アタック時 動く：Lv3アタック中は相手は効果でアタックステップを終了できず、バトル終了時に[ソウルコア]でライフ2個までトラッシュへ
    const sAtk = game("x01-attack")
    sAtk.phase = "attack"
    const reiAtk = putSpirit(sAtk, "p1", X01, 3)
    putSoulCoreOn(sAtk, "p1", reiAtk)
    const blocker = putSpirit(sAtk, "p2", VANILLA, 3)
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: reiAtk.instanceId }) === null, "X01: アタック")
    resolveAction(sAtk, "p2", blocker, { type: "endAttackStep" })
    assert(sAtk.phase === "attack" && sAtk.battle !== null, "X01: 相手は効果でアタックステップを終了できない")
    passBoth(sAtk)
    assert(handleAction(sAtk, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "X01: ブロックされる")
    passBoth(sAtk)
    assert(sAtk.players.p1.soulCore?.zone === "trash", "X01: バトル終了時に[ソウルコア]をトラッシュへ置いた")
    assert(sAtk.players.p2.life === 3, `X01: 相手のライフのコア2個をトラッシュへ (life=${sAtk.players.p2.life})`)

    // 動かない：Lv1アタックではバトル終了時の効果は発揮しない
    const sLv1 = game("x01-attack-lv1")
    sLv1.phase = "attack"
    const reiLv1 = putSpirit(sLv1, "p1", X01, 1)
    putSoulCoreOn(sLv1, "p1", reiLv1)
    const blockerLv1 = putSpirit(sLv1, "p2", VANILLA, 3)
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: reiLv1.instanceId }) === null, "X01-Lv1: アタック")
    passBoth(sLv1)
    assert(handleAction(sLv1, "p2", { type: "block", instanceId: blockerLv1.instanceId }) === null, "X01-Lv1: ブロックされる")
    passBoth(sLv1)
    assert(sLv1.players.p1.soulCore?.zone === "instance" && sLv1.players.p2.life === 5, "X01-Lv1: [ソウルコア]もライフも動かない")
}

console.log("=== 6. BSC35-XA02 友希あいね（耐性＋【トモダチカラ】） ===")
{
    // 耐性 動く：友希あいね/湊 みおは相手のスピリット/マジックの効果を受けない（ネクサスの効果は受ける）
    const s = game("xa02-immune")
    putSpirit(s, "p1", XA02, 1)
    const mio = putSpirit(s, "p1", XA03, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "湊 みお" } })
    assert(s.players.p1.field.spirits.includes(mio), "XA02: 湊 みおは相手のスピリットの効果を受けない")
    const oppNexus = createInstance(NEXUS, s.turn, 1)
    s.players.p2.field.nexuses.push(oppNexus)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppNexus, { type: "destroy", count: 1, filter: { nameContains: "湊 みお" } })
    assert(!s.players.p1.field.spirits.includes(mio), "XA02: 相手のネクサスの効果は受ける")

    // 【トモダチカラ】動く：星麗4体で黄シンボル+2、湊 みおがいれば相手のバーストを破棄。星麗が減ればシンボルも減る（liveCounter）
    const sAtk = game("xa02-tomodachi")
    sAtk.phase = "attack"
    const aine = putSpirit(sAtk, "p1", XA02, 2)
    putSpirit(sAtk, "p1", XA03, 1)
    const ally1 = putSpirit(sAtk, "p1", A009, 1)
    putSpirit(sAtk, "p1", A015, 1)
    placeBurst(sAtk, "p2", A011)
    const symbolsBefore = instanceSymbolCount(aine)
    assert(spiritHasKeyword(sAtk, "p1", aine, "tomodachiKara"), "XA02: Lv2で【トモダチカラ】を持つ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: aine.instanceId }) === null, "XA02: アタック")
    assert(instanceSymbolCount(aine) === symbolsBefore + 2, `XA02: 星麗4体で黄シンボル+2 (${symbolsBefore}→${instanceSymbolCount(aine)})`)
    assert(sAtk.players.p2.burst === null, "XA02: 湊 みおがいるので相手のバースト1つを破棄した")
    resolveAction(sAtk, "p1", aine, { type: "destroy", count: 1, side: "own", filter: { nameContains: "星宮いちご" } })
    assert(!sAtk.players.p1.field.spirits.includes(ally1), "XA02: 星麗の仲間が離れた")
    assert(instanceSymbolCount(aine) === symbolsBefore + 1, `XA02: 星麗3体になると黄シンボルは+1に数え直す (${instanceSymbolCount(aine)})`)

    // 動かない：湊 みおがいなければバーストは破棄しない。Lv1ではシンボルも増えない
    const sNo = game("xa02-tomodachi-no")
    sNo.phase = "attack"
    const aineNo = putSpirit(sNo, "p1", XA02, 2)
    putSpirit(sNo, "p1", A009, 1)
    placeBurst(sNo, "p2", A011)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: aineNo.instanceId }) === null, "XA02: アタック（湊 みお不在）")
    assert(sNo.players.p2.burst === A011, "XA02: 湊 みおがいなければバーストは破棄しない")

    const sLv1 = game("xa02-tomodachi-lv1")
    sLv1.phase = "attack"
    const aineLv1 = putSpirit(sLv1, "p1", XA02, 1)
    putSpirit(sLv1, "p1", XA03, 1)
    placeBurst(sLv1, "p2", A011)
    const symbolsLv1 = instanceSymbolCount(aineLv1)
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: aineLv1.instanceId }) === null, "XA02-Lv1: アタック")
    assert(instanceSymbolCount(aineLv1) === symbolsLv1 && sLv1.players.p2.burst === A011, "XA02-Lv1: シンボル追加もバースト破棄もしない")
}

console.log("すべてのチェックに合格しました 🎉（part2276）")



