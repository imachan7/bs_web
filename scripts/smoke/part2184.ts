// smoke パート2184（BS49 gw-u06：W49-24 / W49-20 / W49-18 と BS49-032 / 092 / X10 / 10thX03）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { millDeck } from "../../server/src/logic/zones/mill"
import { countSymbols, nexusKindRules } from "../../shared/rules"
import { refreshBlockedByRule } from "../../shared/rules/cantRefresh"

const INVICTA = "BS49-032" // 蟻炎の騎師団長インビクタ（緑・コスト4・天渡/殻人）
const DREAM_BEAM = "BS49-092" // ドリームビーム（白・コスト5・マジック）
const SUSANO = "BS49-X10" // 創界神スサノヲ（青/赤・コスト3・創界神ネクサス）
const AQUA_X = "BS49-10thX03" // 宝瓶神機アクア・エリシオンX（白・コスト7・化神/光導/武装）

const CHIRYU = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人）
const KAISHU = "BS16-050" // ガイメイル・ヒドラ（青・コスト4・海首）
const KORU = "BS49-040" // ゴッドシーカー コル・ハープル（白・コスト3・甲竜）
const BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・ブレイヴ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const NEXUS_NORMAL = "BS01-098" // 燃えさかる戦場（赤・コスト3・通常ネクサス）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_6COLOR = "BS47-10thX02" // 創界神ダン（6色・創界神ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(INVICTA).name === "蟻炎の騎師団長インビクタ" && getCard(INVICTA).type === "spirit", "BS49-032")
    assert(getCard(DREAM_BEAM).name === "ドリームビーム" && getCard(DREAM_BEAM).type === "magic", "BS49-092")
    assert(getCard(SUSANO).name === "創界神スサノヲ" && getCard(SUSANO).type === "nexus", "BS49-X10")
    assert(getCard(AQUA_X).name === "宝瓶神機アクア・エリシオンX" && getCard(AQUA_X).type === "spirit", "BS49-10thX03")
    assert(getCard(CHIRYU).family.includes("地竜") && getCard(CHIRYU).cost === 1, "BS01-002 は地竜・コスト1")
    assert(getCard(KAKUJIN).family.includes("殻人") && getCard(KAKUJIN).cost === 5, "BS01-070 は殻人・コスト5")
    assert(getCard(KAISHU).family.includes("海首") && getCard(KAISHU).cost === 4, "BS16-050 は海首・コスト4")
    assert(getCard(KORU).name === "ゴッドシーカー コル・ハープル", "BS49-040 はコル・ハープル")
    assert(getCard(GW_6COLOR).colors.length === 6, "BS47-10thX02 は6色創界神")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 12
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 30 }, () => CHIRYU)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function withSyntheticCards(cards: CardData[], fn: () => void): void {
    for (const c of cards) CARD_DB.set(c.cardId, c)
    try {
        fn()
    } finally {
        for (const c of cards) CARD_DB.delete(c.cardId)
    }
}

console.log("=== 1. BS49-032 蟻炎の騎師団長インビクタ（W49-24 { lastMoved: CardPick }） ===")
{
    // 1a. 動く場面：召喚時に手札（殻人2＋非殻人1）を全破棄→3ドロー＋破棄した殻人2枚ぶん相手創界神2つからspreadで合計2個ボイドへ
    const s = game("bs49-032-e1-ok")
    const gw1 = putNexus(s, "p2", GW_RED, 1)
    const gw2 = putNexus(s, "p2", GW_6COLOR, 2)
    s.players.p1.hand = [INVICTA, KAKUJIN, CHIRYU, KAKUJIN]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "032-e1: 召喚成功")
    assert(s.players.p1.trashCards.filter((id) => id === KAKUJIN).length === 2, "032-e1: 殻人2枚が破棄された")
    assert(s.players.p1.trashCards.includes(CHIRYU), "032-e1: 非殻人も手札全破棄で破棄された")
    assert(s.players.p1.hand.length === 3, "032-e1: 殻人を1枚以上破棄したので3枚ドロー")
    assert(gw1.cores + gw2.cores === 1, `032-e1: 3枚ドロー後も殻人2枚ぶん相手の創界神2つから合計2個ボイドへ (残=${gw1.cores + gw2.cores})`)

    // 1b. 動かない場面（殻人0枚）：非殻人のみ破棄してもドローもコア除去も起きない
    const sNo = game("bs49-032-e1-nokakujin")
    const gwNo = putNexus(sNo, "p2", GW_RED, 3)
    sNo.players.p1.hand = [INVICTA, CHIRYU, CHIRYU]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "032-e1(殻人なし): 召喚成功")
    assert(sNo.players.p1.hand.length === 0, "032-e1(殻人なし): 手札破棄後ドローしない")
    assert(gwNo.cores === 3, "032-e1(殻人なし): 相手創界神のコアは減らない")

    // 1c. 動かない場面（手札0枚）：召喚後手札0枚なので確認も出ず発火しない
    const sZero = game("bs49-032-e1-zero", true)
    sZero.players.p1.hand = [INVICTA]
    assert(handleAction(sZero, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "032-e1(手札0): 召喚成功")
    assert(sZero.pendingChoice === null, "032-e1(手札0): 確認が出ない")

    // 1d. 対話あり・任意で断る：手札は破棄されず残る
    const sDec = game("bs49-032-e1-decline", true)
    sDec.players.p1.hand = [INVICTA, KAKUJIN]
    assert(handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "032-e1(断る): 召喚開始")
    assert(sDec.pendingChoice?.kind === "option" && sDec.pendingChoice.confirm === true, `032-e1(断る): 任意確認が出る (kind=${sDec.pendingChoice?.kind})`)
    assert(handleAction(sDec, "p1", { type: "resolveChoice" }) === null, "032-e1(断る): 断る")
    assert(sDec.players.p1.hand.length === 1 && sDec.players.p1.hand[0] === KAKUJIN, "032-e1(断る): 手札が残る")

    // 1e. e2a/e2b/e2c: Lv2・相手ターンに破壊・手札/デッキ戻し・相手効果ライフ減少を防ぐ
    const s2 = game("bs49-032-e2")
    const inv = putSpirit(s2, "p1", INVICTA, 3) // Lv2
    s2.turnPlayer = "p2"
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === inv.instanceId), "032-e2a: 相手ターンLv2で破壊されない")
    resolveAction(s2, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["white"], "magic")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === inv.instanceId), "032-e2b: 相手ターンLv2で手札に戻らない")
    resolveAction(s2, "p2", null, { type: "return", to: "deckBottom", count: 1 }, undefined, ["white"], "magic")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === inv.instanceId), "032-e2b: 相手ターンLv2でデッキに戻らない")
    const lifeBefore = s2.players.p1.life
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(s2.players.p1.life === lifeBefore, "032-e2c: 相手ターンLv2で相手効果によるライフ減少を防ぐ")

    // 1f. e2 動かない場面（自分ターン）：自分ターンでは防がない
    s2.turnPlayer = "p1"
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(s2.players.p1.life === lifeBefore - 1, "032-e2c(自分ターン): 自分ターンではライフ減少を防がない")
}

console.log("=== 2. BS49-092 ドリームビーム ===")
{
    const KRISHNA: CardData = {
        ...getCard(GW_RED),
        cardId: "TEST-KRISHNA",
        name: "創界神クリシュナ",
        colors: ["white"],
        family: ["創界神", "インディーダ"],
        effects: [],
    }
    const BOUNCE_IMMUNE: CardData = {
        ...getCard(CHIRYU),
        cardId: "TEST-BOUNCE-IMMUNE",
        name: "バウンス耐性テスト",
        effects: [
            {
                id: "TEST-BI-e1",
                kind: "immunityGrant",
                levels: [1],
                target: "self",
                against: "bounce",
                toDeck: true,
            },
        ],
    }
    const WHITE_ARMOR: CardData = {
        ...getCard(CHIRYU),
        cardId: "TEST-WHITE-ARMOR",
        name: "重装甲白テスト",
        effects: [
            {
                id: "TEST-WA-e1",
                kind: "keyword",
                keyword: "heavyArmor",
                levels: [1],
                colors: ["white"],
            },
        ],
    }

    withSyntheticCards([KRISHNA, BOUNCE_IMMUNE, WHITE_ARMOR], () => {
        // 2a. e1: コル・ハープルのオープンで手札に加わり、自分の創界神（別名でも可）にコア+1
        const s1 = game("bs49-092-e1")
        const ownGw = putNexus(s1, "p1", GW_RED, 1)
        const koru = putSpirit(s1, "p1", KORU, 1)
        s1.players.p1.deck = [DREAM_BEAM, CHIRYU, CHIRYU]
        resolveAction(s1, "p1", koru, { type: "revealOpen", count: 1 }, undefined, ["white"], "spirit", undefined, undefined, KORU)
        assert(s1.players.p1.hand.includes(DREAM_BEAM), "092-e1: コル・ハープルのオープンで手札に加わる")
        assert(ownGw.cores === 2, `092-e1: 自分の創界神にコア+1 (実=${ownGw.cores})`)

        // 2b. e1 否定：別カードのオープンでは手札に加わらない
        const s1n = game("bs49-092-e1-neg")
        const other = putSpirit(s1n, "p1", CHIRYU, 1)
        s1n.players.p1.deck = [DREAM_BEAM, CHIRYU]
        resolveAction(s1n, "p1", other, { type: "revealOpen", count: 1 }, undefined, ["red"], "spirit", undefined, undefined, CHIRYU)
        assert(!s1n.players.p1.hand.includes(DREAM_BEAM), "092-e1(非該当): 別カードのオープンでは加わらない")

        // 2c. e2: 創界神クリシュナのデッキ破棄で手札に加わり、自分の創界神にコア+1
        const s2 = game("bs49-092-e2")
        const krishna = putNexus(s2, "p1", "TEST-KRISHNA", 1)
        s2.players.p1.deck = [DREAM_BEAM, CHIRYU]
        millDeck(s2, "p1", 1, "p1", { sourceType: "nexus", sourceCardId: "TEST-KRISHNA", sourceInstanceId: krishna.instanceId })
        assert(s2.players.p1.hand.includes(DREAM_BEAM), "092-e2: 創界神クリシュナの破棄で手札に加わる")
        assert(krishna.cores === 2, `092-e2: 自分の創界神にコア+1 (実=${krishna.cores})`)

        // 2d. e3（対話あり・クリシュナのコア支払いを承諾）：バウンス耐性持ちを効果無効化してデッキ下へ
        const s3 = game("bs49-092-e3-pay", true)
        const k3 = putNexus(s3, "p1", "TEST-KRISHNA", 2)
        putSpirit(s3, "p2", "TEST-BOUNCE-IMMUNE", 1)
        s3.players.p1.hand = [DREAM_BEAM]
        const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0 })
        assert(err3 === null, `092-e3(承諾): フラッシュ使用 (err=${err3})`)
        assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.confirm === true, `092-e3(承諾): クリシュナのコア支払い確認が出る (kind=${s3.pendingChoice?.kind})`)
        assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! }) === null, "092-e3(承諾): 承諾")
        assert(k3.cores === 1, "092-e3(承諾): クリシュナのコア1個をボイドへ")
        assert(s3.players.p2.field.spirits.length === 0, "092-e3(承諾): バウンス耐性持ちを戻した")
        assert(s3.players.p2.deck[s3.players.p2.deck.length - 1] === "TEST-BOUNCE-IMMUNE", "092-e3(承諾): デッキの下に戻った")

        // 2e. e3（対話あり・クリシュナのコア支払いを断る）：コアは減らず手札に戻る
        const s4 = game("bs49-092-e3-decline", true)
        const k4 = putNexus(s4, "p1", "TEST-KRISHNA", 2)
        putSpirit(s4, "p2", "TEST-BOUNCE-IMMUNE", 1)
        s4.players.p1.hand = [DREAM_BEAM]
        const err4 = handleAction(s4, "p1", { type: "castMagic", handIndex: 0 })
        assert(err4 === null, `092-e3(断る): フラッシュ使用 (err=${err4})`)
        assert(s4.pendingChoice?.kind === "option" && s4.pendingChoice.confirm === true, "092-e3(断る): 確認が出る")
        assert(handleAction(s4, "p1", { type: "resolveChoice" }) === null, "092-e3(断る): 断る")
        assert(k4.cores === 2, "092-e3(断る): クリシュナのコアは減らない")
        assert(s4.players.p2.field.spirits.length === 0, "092-e3(断る): 場から離れた")
        assert(s4.players.p2.hand.includes("TEST-BOUNCE-IMMUNE"), "092-e3(断る): 手札に戻った")

        // 2f. e3（クリシュナ無し）：確認なしで手札に戻る
        const s5 = game("bs49-092-e3-nok", true)
        putSpirit(s5, "p2", "TEST-BOUNCE-IMMUNE", 1)
        s5.players.p1.hand = [DREAM_BEAM]
        const err5 = handleAction(s5, "p1", { type: "castMagic", handIndex: 0 })
        assert(err5 === null, `092-e3(クリシュナなし): フラッシュ使用 (err=${err5})`)
        assert(s5.pendingChoice === null, "092-e3(クリシュナなし): 確認なしで解決")
        assert(s5.players.p2.hand.includes("TEST-BOUNCE-IMMUNE"), "092-e3(クリシュナなし): 手札に戻った")

        // 2g. e3 動かない場面（Q25647・重装甲：白）：効果を受けず戻らない
        const s6 = game("bs49-092-e3-armor")
        putSpirit(s6, "p2", "TEST-WHITE-ARMOR", 1)
        s6.players.p1.hand = [DREAM_BEAM]
        const err6 = handleAction(s6, "p1", { type: "castMagic", handIndex: 0 })
        assert(err6 === null, `092-e3(重装甲白): 使用 (err=${err6})`)
        assert(s6.players.p2.field.spirits.length === 1, "092-e3(重装甲白): 効果を受けず場に残る")
    })
}

console.log("=== 3. BS49-X10 創界神スサノヲ（W49-20 ownSpiritBattleEnded onlyIfBlocked） ===")
{
    // 3a. 《神託》配置時：地竜/海首/天渡/化神＆コスト3以上だけコア+1（コスト1の地竜は対象外）
    const s0 = game("bs49-x10-oracle")
    s0.players.p1.hand = [SUSANO]
    s0.players.p1.deck = [KAISHU, INVICTA, CHIRYU, CHIRYU] // 海首コスト4(対象), 天渡コスト4(対象), 地竜コスト1(対象外)
    assert(handleAction(s0, "p1", { type: "setNexus", handIndex: 0 }) === null, "X10-1: 配置成功")
    const gw0 = s0.players.p1.field.grandwalkers[0]!
    assert(gw0.cores === 2, `X10-1: 対象2枚ぶんコア+2 (実=${gw0.cores})`)

    // 3b. e1: シンボルが赤/青としても扱われる
    assert(countSymbols(s0.players.p1, ["red"]) >= 1 && countSymbols(s0.players.p1, ["blue"]) >= 1, "X10-e1: 赤/青の両方のシンボルを数える")

    // 3c. e2【神技：3】：ブレイヴコスト無視でコスト6以下破壊（合体コスト8でも元コスト5なら破壊可、元コスト7は不可）
    const s2 = game("bs49-x10-e2")
    s2.phase = "attack"
    const sus2 = putNexus(s2, "p1", SUSANO, 4)
    const atk2e = putSpirit(s2, "p1", CHIRYU, 1)
    const host5 = putSpirit(s2, "p2", KAKUJIN, 1) // コスト5
    const br = createInstance(BRAVE3, s2.turn, 0) // コスト3（合体合計8）
    s2.players.p2.field.combinedBraves.push(br)
    host5.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2e.instanceId }) === null, "X10-e2: アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "X10-e2: p2フラッシュパス")
    const actErr = handleAction(s2, "p1", { type: "activateAbility", instanceId: sus2.instanceId, effectId: "BS49-X10-e2" })
    assert(actErr === null, `X10-e2: 神技起動 (err=${actErr})`)
    assert(sus2.cores === 1, "X10-e2: コア3個をボイドへ")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === host5.instanceId), "X10-e2: ブレイヴ無視で元コスト5の合体スピリットを破壊")

    const s2n = game("bs49-x10-e2-neg")
    s2n.phase = "attack"
    const sus2n = putNexus(s2n, "p1", SUSANO, 4)
    const atk2n = putSpirit(s2n, "p1", CHIRYU, 1)
    putSpirit(s2n, "p2", AQUA_X, 1) // コスト7
    assert(handleAction(s2n, "p1", { type: "attack", instanceId: atk2n.instanceId }) === null, "X10-e2(非該当): アタック宣言")
    assert(handleAction(s2n, "p2", { type: "pass" }) === null, "X10-e2(非該当): p2フラッシュパス")
    handleAction(s2n, "p1", { type: "activateAbility", instanceId: sus2n.instanceId, effectId: "BS49-X10-e2" })
    assert(s2n.players.p2.field.spirits.length === 1, "X10-e2(非該当): 元コスト7は破壊できない")

    // 3d. e3a【神域】Lv2 自分アタックステップ：相手は効果でアタックステップを終了できない
    const s3a = game("bs49-x10-e3a")
    s3a.phase = "attack"
    putNexus(s3a, "p1", SUSANO, 5) // Lv2
    const atk3a = putSpirit(s3a, "p1", CHIRYU, 1)
    assert(handleAction(s3a, "p1", { type: "attack", instanceId: atk3a.instanceId }) === null, "X10-e3a: アタック宣言")
    resolveAction(s3a, "p2", null, { type: "endAttackStep" }, undefined, ["white"], "magic")
    assert(!s3a.endAttackStepAfterBattle, "X10-e3a: Lv2で相手の効果によるアタックステップ終了を止める")

    const s3an = game("bs49-x10-e3a-lv1")
    s3an.phase = "attack"
    putNexus(s3an, "p1", SUSANO, 4) // Lv1
    const atk3an = putSpirit(s3an, "p1", CHIRYU, 1)
    assert(handleAction(s3an, "p1", { type: "attack", instanceId: atk3an.instanceId }) === null, "X10-e3a(Lv1): アタック宣言")
    resolveAction(s3an, "p2", null, { type: "endAttackStep" }, undefined, ["white"], "magic")
    assert(s3an.endAttackStepAfterBattle === true, "X10-e3a(Lv1): Lv1では止めない")

    // 3e. e3b【神域】動く場面1：地竜スピリットがブロックされバトル終了時まで生存→相手ライフ-1
    const s3b = game("bs49-x10-e3b-ok")
    s3b.phase = "attack"
    putNexus(s3b, "p1", SUSANO, 5)
    const atk = putSpirit(s3b, "p1", CHIRYU, 3) // BP3000
    const blk = putSpirit(s3b, "p2", CHIRYU, 1) // BP1000
    const life3b = s3b.players.p2.life
    assert(handleAction(s3b, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X10-e3b: 地竜アタック")
    passFlash(s3b)
    declareBlock(s3b, "p2", blk.instanceId)
    passFlash(s3b)
    assert(s3b.players.p2.life === life3b - 1, `X10-e3b: ブロックされ生存で相手ライフ-1 (期待=${life3b - 1}, 実=${s3b.players.p2.life})`)

    // 3f. e3b 動く場面2：海首スピリットがブロックされ、ブロッカーがフラッシュで先に場を離れてもブロックされたバトル→相手ライフ-1
    const s3b2 = game("bs49-x10-e3b-blocker-left")
    s3b2.phase = "attack"
    putNexus(s3b2, "p1", SUSANO, 5)
    const atk2 = putSpirit(s3b2, "p1", KAISHU, 1)
    const blk2 = putSpirit(s3b2, "p2", CHIRYU, 1)
    const life3b2 = s3b2.players.p2.life
    assert(handleAction(s3b2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "X10-e3b(海首): アタック")
    passFlash(s3b2)
    declareBlock(s3b2, "p2", blk2.instanceId)
    resolveAction(s3b2, "p1", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    passFlash(s3b2)
    assert(s3b2.players.p2.life === life3b2 - 1, "X10-e3b(海首): ブロッカーが先に離れてもブロックされたバトル終了時でライフ-1")

    // 3g. e3b 動かない場面1：ブロックされなかった（ライフ受け）→追加のライフ減少は起きない（アタックの1点だけ）
    const s3bNoBlk = game("bs49-x10-e3b-unblocked")
    s3bNoBlk.phase = "attack"
    putNexus(s3bNoBlk, "p1", SUSANO, 5)
    const atkUn = putSpirit(s3bNoBlk, "p1", CHIRYU, 1)
    const lifeUn = s3bNoBlk.players.p2.life
    assert(handleAction(s3bNoBlk, "p1", { type: "attack", instanceId: atkUn.instanceId }) === null, "X10-e3b(非ブロック): アタック")
    passFlash(s3bNoBlk)
    assert(handleAction(s3bNoBlk, "p2", { type: "takeLife" }) === null, "X10-e3b(非ブロック): ライフ受け")
    assert(s3bNoBlk.players.p2.life === lifeUn - 1, "X10-e3b(非ブロック): アタックの1点だけで追加ダメージなし")

    // 3h. e3b 動かない場面2（Q23017）：ブロックされた地竜がバトルで破壊されて場に残らない→ライフ減少なし
    const s3bDead = game("bs49-x10-e3b-dead")
    s3bDead.phase = "attack"
    putNexus(s3bDead, "p1", SUSANO, 5)
    const atkDead = putSpirit(s3bDead, "p1", CHIRYU, 1) // BP1000
    const blkWin = putSpirit(s3bDead, "p2", KAKUJIN, 1) // BP3000
    const lifeDead = s3bDead.players.p2.life
    assert(handleAction(s3bDead, "p1", { type: "attack", instanceId: atkDead.instanceId }) === null, "X10-e3b(Q23017): アタック")
    passFlash(s3bDead)
    declareBlock(s3bDead, "p2", blkWin.instanceId)
    passFlash(s3bDead)
    assert(s3bDead.players.p2.life === lifeDead, "X10-e3b(Q23017): アタッカーが場に残らないので相手ライフは減らない")

    // 3i. e3b 動かない場面3：地竜/海首でないスピリット（殻人）がブロックされて生存しても発火しない
    const s3bOther = game("bs49-x10-e3b-otherfam")
    s3bOther.phase = "attack"
    putNexus(s3bOther, "p1", SUSANO, 5)
    const atkOther = putSpirit(s3bOther, "p1", KAKUJIN, 1) // BP3000・殻人
    const blkLow = putSpirit(s3bOther, "p2", CHIRYU, 1) // BP1000
    const lifeOther = s3bOther.players.p2.life
    assert(handleAction(s3bOther, "p1", { type: "attack", instanceId: atkOther.instanceId }) === null, "X10-e3b(他系統): アタック")
    passFlash(s3bOther)
    declareBlock(s3bOther, "p2", blkLow.instanceId)
    passFlash(s3bOther)
    assert(s3bOther.players.p2.life === lifeOther, "X10-e3b(他系統): 殻人は対象外なので相手ライフは減らない")
}

console.log("=== 4. BS49-10thX03 宝瓶神機アクア・エリシオンX（W49-18 CantRefreshDef grandwalker） ===")
{
    // 4a. e1: 軽減シンボルが6色としても扱われる
    const s1 = game("bs49-10thx03-e1")
    putSpirit(s1, "p1", CHIRYU, 1) // 赤シンボル1
    putSpirit(s1, "p1", KAISHU, 1) // 青シンボル1
    assert(effectiveCost(s1, "p1", getCard(AQUA_X)) === 5, `10thX03-e1: 赤1+青1でコスト7→5 (実=${effectiveCost(s1, "p1", getCard(AQUA_X))})`)

    // 4b. e2: 【重装甲：赤/紫/白/青】
    const aq = putSpirit(s1, "p1", AQUA_X, 1)
    assert(spiritHasKeyword(s1, "p1", aq, "heavyArmor"), "10thX03-e2: 重装甲を持つ")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === aq.instanceId), "10thX03-e2: 赤マジックの破壊を受けない")
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, undefined, ["green"], "magic")
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === aq.instanceId), "10thX03-e2: 緑マジックの破壊は受ける")

    // 4c. e3a + e3b（対話あり・承諾）：相手リフレッシュステップにスピリット・アルティメット・創界神は回復不可、通常ネクサスは回復、効果回復は止めない(Q7883)
    const s3 = game("bs49-10thx03-e3-accept", true)
    const aq3 = putSpirit(s3, "p1", AQUA_X, 2) // Lv2
    const dan = putNexus(s3, "p1", GW_6COLOR, 3) // 6色創界神コア3
    const oppSp = putSpirit(s3, "p2", CHIRYU, 1)
    const oppUlt = putUltimate(s3, "p2", ULT, 1)
    const oppGw = putNexus(s3, "p2", GW_RED, 2)
    const oppNx = putNexus(s3, "p2", NEXUS_NORMAL, 1)
    oppSp.isRested = true
    oppUlt.isRested = true
    oppGw.isRested = true
    oppNx.isRested = true

    endTurn(s3)
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.confirm === true, `10thX03-e3b: 相手リフレッシュ開始時に星界放の確認が出る (kind=${s3.pendingChoice?.kind})`)
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! }) === null, "10thX03-e3b: 星界放を承諾")
    assert(dan.cores === 0, "10thX03-e3b: 6色創界神からコア3個を取り除いた")
    assert(aq3.cores === 5, "10thX03-e3b: 自分のスピリットにコア3個を置いた")
    assert(oppSp.isRested, "10thX03-e3a: 相手スピリットはリフレッシュステップで回復できない")
    assert(oppUlt.isRested, "10thX03-e3a: 相手アルティメットはリフレッシュステップで回復できない")
    assert(oppGw.isRested, "10thX03-e3b: 相手創界神ネクサスはリフレッシュステップで回復できない")
    assert(!oppNx.isRested, "10thX03-e3b: 相手の通常ネクサスは回復する")
    assert(!s3.timedEffects.some((r) => r.until === "step"), "10thX03-e3b: リフレッシュステップ終了時にstep記録が消える")

    // Q7883: 効果による回復は止めない
    assert(refreshSpirit(s3, "p2", oppSp, "magic"), "10thX03-e3(Q7883): 効果によるスピリット回復は通る")
    assert(refreshSpirit(s3, "p2", oppGw, "magic"), "10thX03-e3(Q7883): 効果による創界神回復は通る")

    // 4d. e3b（対話あり・断る）：断ると相手創界神は回復する
    const s4 = game("bs49-10thx03-e3-decline", true)
    putSpirit(s4, "p1", AQUA_X, 2)
    const dan4 = putNexus(s4, "p1", GW_6COLOR, 3)
    const oppGw4 = putNexus(s4, "p2", GW_RED, 2)
    oppGw4.isRested = true
    endTurn(s4)
    assert(s4.pendingChoice?.kind === "option" && s4.pendingChoice.confirm === true, "10thX03-e3b(断る): 確認が出る")
    assert(handleAction(s4, "p1", { type: "resolveChoice" }) === null, "10thX03-e3b(断る): 断る")
    assert(dan4.cores === 3, "10thX03-e3b(断る): コアは動かない")
    assert(!oppGw4.isRested, "10thX03-e3b(断る): 相手創界神は回復する")

    // 4e. e3b（Q7884・相手創界神0個）：確認も出ずコアも置けない
    const s5 = game("bs49-10thx03-e3-no-oppgw", true)
    putSpirit(s5, "p1", AQUA_X, 2)
    const dan5 = putNexus(s5, "p1", GW_6COLOR, 3)
    putNexus(s5, "p2", NEXUS_NORMAL, 1) // 通常ネクサスのみ
    endTurn(s5)
    assert(s5.pendingChoice === null, "10thX03-e3b(Q7884・0個): 相手創界神0個なので確認が出ない")
    assert(dan5.cores === 3, "10thX03-e3b(Q7884・0個): コアは動かない")

    // 4f. e3b（Q7884・回復状態の相手創界神のみ）：回復状態だけでもコアを置ける
    const s6 = game("bs49-10thx03-e3-ready-oppgw", true)
    const aq6 = putSpirit(s6, "p1", AQUA_X, 2)
    const dan6 = putNexus(s6, "p1", GW_6COLOR, 3)
    const oppGw6 = putNexus(s6, "p2", GW_RED, 2)
    oppGw6.isRested = false
    endTurn(s6)
    assert(s6.pendingChoice?.kind === "option" && s6.pendingChoice.confirm === true, "10thX03-e3b(Q7884・回復のみ): 確認が出る")
    assert(handleAction(s6, "p1", { type: "resolveChoice", option: s6.pendingChoice!.options![0]! }) === null, "10thX03-e3b(Q7884・回復のみ): 承諾できる")
    assert(dan6.cores === 0 && aq6.cores === 5, "10thX03-e3b(Q7884・回復のみ): コア3個が移動した")

    // 4g. W49-18 回帰確認：既存 cardType:"nexus" は創界神ネクサスに効かないまま
    const s7 = game("bs49-10thx03-nexus-vs-gw")
    const nx7 = putNexus(s7, "p2", NEXUS_NORMAL, 1)
    const gw7 = putNexus(s7, "p2", GW_RED, 1)
    s7.timedEffects.push({
        ownerPid: "p1",
        until: "turn",
        target: { kind: "player", pid: "p2" },
        content: [{ type: "playerRule", rule: { type: "cantRefresh", cardType: "nexus", by: "step" } }],
    })
    assert(refreshBlockedByRule(s7, "p2", nx7, { by: "step" }), "W49-18: cardType:nexus は通常ネクサスを止める")
    assert(!refreshBlockedByRule(s7, "p2", gw7, { by: "step" }), "W49-18: cardType:nexus は創界神ネクサスを止めない")
}

console.log("すべてのチェックに合格しました 🎉（part2184）")
