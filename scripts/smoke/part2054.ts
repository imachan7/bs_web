// smoke パート2054（SDBSC47 F47-25：SD47-003 ウジャバト。召喚時／相手の効果でフィールドを離れる
// 系統：「爪鳥」の自分のスピリット/アルティメットを、手札1枚破棄＋ボイドからコア1個で疲労状態で残す。
// Q17032 破壊・消滅・手札/手元/デッキ戻し、Q17033 3体中2体だけ残せる）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { flushBounces, markBounce } from "../../server/src/logic/bounce"
import { destroyTargetsBatch } from "../../server/src/logic/removal"

const UJA = "SD47-003" // ウジャバト（緑・コスト4・十冠/爪鳥・Lv1コア1/Lv2コア3/Lv3コア4）
const KAMOME = "BS10-024" // カモメーヴェ（爪鳥・効果なし・Lv1コア1）
const ULT = "BSC17-005" // アルティメット・セッコーキジ（新生/爪鳥・アルティメット・Lv3コア1）
const VANILLA = "BS01-002" // ロクケラトプス（地竜・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(UJA).name === "ウジャバト" && getCard(UJA).type === "spirit" && getCard(UJA).cost === 4 && getCard(UJA).family.includes("爪鳥"), "UJAはウジャバト")
    assert(getCard(KAMOME).name === "カモメーヴェ" && getCard(KAMOME).family.includes("爪鳥") && getCard(KAMOME).effects.length === 0, "KAMOMEは爪鳥・効果なし")
    assert(getCard(ULT).name === "アルティメット・セッコーキジ" && getCard(ULT).type === "ultimate" && getCard(ULT).family.includes("爪鳥"), "ULTは爪鳥アルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("爪鳥"), "VANILLAは爪鳥でない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, id: string) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].find((x) => x.instanceId === id)

console.log("=== 1. 召喚時：ボイドからコア1個をリザーブへ ===")
{
    const s = game("uja-summon")
    s.players.p1.hand = [UJA]
    const reserveBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `召喚が通る: ${err}`)
    assert(onField(s, "p1", s.players.p1.field.spirits[0]!.instanceId) !== undefined, "前提：場に出ている")
    // コスト4（場に緑シンボルなしで軽減なし）＋維持1を払い、召喚時で+1＝差し引き-4
    assert(s.players.p1.reserve === reserveBefore - 4, `召喚時でリザーブが1個増える（reserve=${s.players.p1.reserve}）`)
}

console.log("=== 2. 破壊で残す（対話：確認→破棄する手札を選ぶ。コア+1・疲労）／断ると通常どおり離れる ===")
{
    const s = game("uja-destroy", true)
    put(s, "p1", UJA, 1)
    const k = put(s, "p1", KAMOME, 1)
    s.players.p1.hand = [VANILLA, KAMOME]
    destroySpirit(s, "p1", k.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm !== undefined, "残すか聞かれる")
    let err = handleAction(s, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(err === null, `承諾: ${err}`)
    assert(s.pendingChoice?.reviveCostPick !== undefined, "破棄する手札を選ぶ")
    // pickMany の1体だけのときはトグル＋確定
    err = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(err === null, `手札を選ぶ: ${err}`)
    err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `確定: ${err}`)
    const stayed = onField(s, "p1", k.instanceId)
    assert(stayed !== undefined && stayed.cores === 2 && stayed.isRested, `コア+1・疲労状態で残る（cores=${stayed?.cores}, rested=${stayed?.isRested}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === KAMOME && s.players.p1.trashCards.includes(VANILLA), "選んだ手札1枚だけ破棄")

    const s2 = game("uja-destroy-decline", true)
    put(s2, "p1", UJA, 1)
    const k2 = put(s2, "p1", KAMOME, 1)
    s2.players.p1.hand = [VANILLA]
    destroySpirit(s2, "p1", k2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice?.reviveConfirm !== undefined, "断る場面でも聞かれる")
    const err2 = handleAction(s2, "p1", { type: "resolveChoice" })
    assert(err2 === null, `断る: ${err2}`)
    assert(onField(s2, "p1", k2.instanceId) === undefined && s2.players.p1.trashCards.includes(KAMOME), "断ると通常どおり破壊されてトラッシュへ")
    assert(s2.players.p1.hand.length === 1, "断ると手札は破棄しない")
}

console.log("=== 3. 消滅で残す（相手の効果でコア0個） ===")
{
    const s = game("uja-vanish")
    put(s, "p1", UJA, 3)
    const k = put(s, "p1", KAMOME, 1)
    s.players.p1.hand = [VANILLA]
    // 相手の効果で自分のスピリットすべてのコア1個をリザーブへ（カモメーヴェだけ0個になって消滅する）
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1, target: "all" }, undefined, ["purple"], "magic")
    const stayed = onField(s, "p1", k.instanceId)
    assert(stayed !== undefined && stayed.cores === 1 && stayed.isRested, `消滅でもボイドから1個置いて疲労状態で残る（cores=${stayed?.cores}）`)
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(VANILLA), "手札1枚を破棄した")
}

console.log("=== 4. 手札・手元・デッキに戻るときに残す（対話：確認→破棄する手札を選ぶ） ===")
for (const to of ["hand", "tegamoto", "deckBottom"] as const) {
    const s = game(`uja-bounce-${to}`, true)
    put(s, "p1", UJA, 1)
    const k = put(s, "p1", KAMOME, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s, "p1", k, to)
    delete s.currentEffectSource
    flushBounces(s)
    assert(s.pendingChoice?.bounceStayChoice?.instanceId === k.instanceId, `${to}：残すか聞かれる`)
    let err = handleAction(s, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(err === null, `${to} 残る: ${err}`)
    assert(s.pendingChoice?.bounceStayChoice !== undefined && s.pendingChoice.kind === "card", `${to}：破棄する手札を選ぶ`)
    err = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(err === null, `${to} 手札を選ぶ: ${err}`)
    const stayed = onField(s, "p1", k.instanceId)
    assert(stayed !== undefined && stayed.cores === 2 && stayed.isRested, `${to}：コア+1・疲労状態で残る（cores=${stayed?.cores}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.filter((id) => id === VANILLA).length === 1, `${to}：手札1枚だけ破棄`)
    assert(!s.players.p1.tegamoto.includes(KAMOME) && !s.players.p1.hand.includes(KAMOME), `${to}：行き先へは行かない`)
}

console.log("=== 5. 同時に3体離れ、手札2枚で選んだ2体だけ残す（Q17033。破壊・pickMany） ===")
{
    const s = game("uja-multi-destroy", true)
    const uja = put(s, "p1", UJA, 1)
    const k1 = put(s, "p1", KAMOME, 1)
    const k2 = put(s, "p1", KAMOME, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    destroyTargetsBatch(
        s,
        "p2",
        [uja, k1, k2].map((x) => ({ pid: "p1" as PlayerId, instanceId: x.instanceId })),
        { sourcePid: "p2", sourceType: "magic" },
    )
    assert(s.pendingChoice?.revivePickMany?.phase === "bodies", "残す体を選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 3 && s.pendingChoice.counter?.max === 2, "候補3体・上限は手札枚数の2体")
    for (const id of [k1.instanceId, k2.instanceId]) {
        const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: id })
        assert(err === null, `体を選ぶ: ${err}`)
    }
    let err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `体の確定: ${err}`)
    assert(s.pendingChoice?.revivePickMany?.phase === "cards", "破棄する手札を選ぶ")
    for (const i of [0, 1]) {
        err = handleAction(s, "p1", { type: "resolveChoice", cardIndex: i })
        assert(err === null, `手札を選ぶ: ${err}`)
    }
    err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `手札の確定: ${err}`)
    assert(s.pendingChoice === null, "選択待ち終了")
    for (const inst of [k1, k2]) {
        const stayed = onField(s, "p1", inst.instanceId)
        assert(stayed !== undefined && stayed.cores === 2 && stayed.isRested, "選んだ2体はコア+1・疲労状態で残る")
    }
    assert(onField(s, "p1", uja.instanceId) === undefined && s.players.p1.trashCards.includes(UJA), "選ばなかったウジャバト自身は通常どおり破壊される")
    assert(s.players.p1.hand.length === 0, "手札2枚を破棄した")
}

console.log("=== 6. 同時に3体手札へ戻り、手札2枚で2体だけ残す（1体ずつ聞かれ、断った分は戻る） ===")
{
    const s = game("uja-multi-bounce", true)
    const uja = put(s, "p1", UJA, 1)
    const k1 = put(s, "p1", KAMOME, 1)
    const k2 = put(s, "p1", KAMOME, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.currentEffectSource = { pid: "p2", type: "magic" }
    for (const inst of [uja, k1, k2]) markBounce(s, "p1", inst, "hand")
    delete s.currentEffectSource
    flushBounces(s)
    // まずウジャバト自身を断り、カモメーヴェ2体を残す
    let guard = 0
    while (s.pendingChoice && guard < 10) {
        guard += 1
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            const err = handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
            assert(err === null, `手札を選ぶ: ${err}`)
        } else if (pc.bounceStayChoice?.instanceId === uja.instanceId) {
            const err = handleAction(s, "p1", { type: "resolveChoice", option: "残らない" })
            assert(err === null, `自身は残らない: ${err}`)
        } else {
            const err = handleAction(s, "p1", { type: "resolveChoice", option: "フィールドに残る" })
            assert(err === null, `残る: ${err}`)
        }
    }
    assert(s.pendingChoice === null, "選択待ち終了")
    for (const inst of [k1, k2]) {
        const stayed = onField(s, "p1", inst.instanceId)
        assert(stayed !== undefined && stayed.cores === 2 && stayed.isRested, "残した2体はコア+1・疲労状態")
    }
    assert(onField(s, "p1", uja.instanceId) === undefined && s.players.p1.hand.includes(UJA), "断ったウジャバトは手札へ戻る")
    assert(s.players.p1.hand.length === 1, "手札2枚破棄＋戻った1枚で手札1枚")
}

console.log("=== 7. アルティメットも対象（破壊） ===")
{
    const s = game("uja-ultimate")
    put(s, "p1", UJA, 1)
    const u = put(s, "p1", ULT, 1)
    s.players.p1.hand = [VANILLA]
    destroySpirit(s, "p1", u.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    const stayed = onField(s, "p1", u.instanceId)
    assert(stayed !== undefined && stayed.cores === 2 && stayed.isRested, `アルティメットもコア+1・疲労状態で残る（cores=${stayed?.cores}）`)
    assert(s.players.p1.hand.length === 0, "手札1枚を破棄した")
}

console.log("=== 8. 動かない場面：自分の効果・バトルBP比較・爪鳥でない・相手の個体・手札なし ===")
{
    // 8a. 自分の効果による破壊
    const s1 = game("uja-own-effect", true)
    put(s1, "p1", UJA, 1)
    const k1 = put(s1, "p1", KAMOME, 1)
    s1.players.p1.hand = [VANILLA]
    destroySpirit(s1, "p1", k1.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s1.pendingChoice === null, "8a: 自分の効果では聞かれない")
    assert(onField(s1, "p1", k1.instanceId) === undefined && s1.players.p1.trashCards.includes(KAMOME), "8a: 前提確認として実際に破壊されてトラッシュへ")
    assert(s1.players.p1.hand.length === 1, "8a: 手札は破棄しない")

    // 8b. バトルのBP比較による破壊
    const s2 = game("uja-battle", true)
    put(s2, "p1", UJA, 1)
    const k2 = put(s2, "p1", KAMOME, 1)
    s2.players.p1.hand = [VANILLA]
    destroySpirit(s2, "p1", k2.instanceId, "destroy", { battle: { attackerLevel: 1, attackerColors: ["red"], attackerBp: 5000 } })
    assert(s2.pendingChoice === null, "8b: BP比較では聞かれない")
    assert(onField(s2, "p1", k2.instanceId) === undefined && s2.players.p1.trashCards.includes(KAMOME), "8b: 前提確認として実際に破壊されてトラッシュへ")

    // 8c. 爪鳥でない自分のスピリット
    const s3 = game("uja-non-family", true)
    put(s3, "p1", UJA, 1)
    const v3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [VANILLA]
    destroySpirit(s3, "p1", v3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.pendingChoice === null, "8c: 爪鳥でない個体は聞かれない")
    assert(onField(s3, "p1", v3.instanceId) === undefined && s3.players.p1.trashCards.includes(VANILLA), "8c: 前提確認として実際に破壊されてトラッシュへ")

    // 8d. 相手の爪鳥（自分のウジャバトの効果では残せない）
    const s4 = game("uja-opponent-body", true)
    put(s4, "p1", UJA, 1)
    const k4 = put(s4, "p2", KAMOME, 1)
    s4.players.p1.hand = [VANILLA]
    s4.players.p2.hand = [VANILLA]
    destroySpirit(s4, "p2", k4.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s4.pendingChoice === null, "8d: 相手の個体は聞かれない")
    assert(onField(s4, "p2", k4.instanceId) === undefined && s4.players.p2.trashCards.includes(KAMOME), "8d: 前提確認として実際に破壊されてトラッシュへ")
    assert(s4.players.p1.hand.length === 1 && s4.players.p2.hand.length === 1, "8d: どちらの手札も破棄しない")

    // 8e. 手札が無いときは破壊でも戻しでも聞かない
    const s5 = game("uja-no-hand-destroy", true)
    put(s5, "p1", UJA, 1)
    const k5 = put(s5, "p1", KAMOME, 1)
    s5.players.p1.hand = []
    destroySpirit(s5, "p1", k5.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s5.pendingChoice === null, "8e: 手札なしの破壊では聞かれない")
    assert(onField(s5, "p1", k5.instanceId) === undefined && s5.players.p1.trashCards.includes(KAMOME), "8e: 前提確認として実際に破壊されてトラッシュへ")

    const s6 = game("uja-no-hand-bounce", true)
    put(s6, "p1", UJA, 1)
    const k6 = put(s6, "p1", KAMOME, 1)
    s6.players.p1.hand = []
    s6.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s6, "p1", k6, "tegamoto")
    delete s6.currentEffectSource
    flushBounces(s6)
    assert(s6.pendingChoice === null, "8e: 手札なしの手元戻しでは聞かれない")
    assert(onField(s6, "p1", k6.instanceId) === undefined && s6.players.p1.tegamoto.includes(KAMOME), "8e: 前提確認として実際に手元へ置かれる")
}

console.log("=== 9. 既存カードの手元行き：leave は残れる／handOrDeck は残れない（Q17032） ===")
{
    // 9a. BS45-023 テウメソス・フォックス（「フィールドを離れるとき」＝leave・任意）：手元行きでも聞かれて残れる
    assert(getCard("BS45-023").name === "テウメソス・フォックス", "BS45-023確認")
    const s1 = game("leave-tegamoto-optional", true)
    const fox = put(s1, "p1", "BS45-023", 1)
    s1.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s1, "p1", fox, "tegamoto")
    delete s1.currentEffectSource
    flushBounces(s1)
    assert(s1.pendingChoice?.bounceStayChoice?.instanceId === fox.instanceId, "9a: 手元行きでも残すか聞かれる")
    const err1 = handleAction(s1, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(err1 === null, `9a 残る: ${err1}`)
    const stayed1 = onField(s1, "p1", fox.instanceId)
    assert(stayed1 !== undefined && stayed1.cores === 2 && stayed1.isRested, `9a: ボイドから1個置いて疲労状態で残る（cores=${stayed1?.cores}）`)
    assert(!s1.players.p1.tegamoto.includes("BS45-023"), "9a: 手元へは行かない")

    // 9b. PX13-01 焔聖獣イグニス・ティーガー（「手札かデッキに戻るとき」＝handOrDeck・強制）：手札行きは残るが手元行きは残れない
    assert(getCard("PX13-01").name === "焔聖獣イグニス・ティーガー", "PX13-01確認")
    const s2 = game("handordeck-hand")
    const px2 = put(s2, "p1", "PX13-01", 1)
    px2.isRested = true
    s2.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s2, "p1", px2, "hand")
    delete s2.currentEffectSource
    flushBounces(s2)
    assert(onField(s2, "p1", px2.instanceId) !== undefined && !px2.isRested, "9b: 前提確認として手札行きでは回復状態で残る")
    assert(!s2.players.p1.hand.includes("PX13-01"), "9b: 手札へは行かない")

    const s3 = game("handordeck-tegamoto")
    const px3 = put(s3, "p1", "PX13-01", 1)
    s3.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s3, "p1", px3, "tegamoto")
    delete s3.currentEffectSource
    flushBounces(s3)
    assert(s3.pendingChoice === null, "9b: 手元行きでは聞かれない")
    assert(onField(s3, "p1", px3.instanceId) === undefined && s3.players.p1.tegamoto.includes("PX13-01"), "9b: 前提確認として実際に手元へ置かれる")

    // 9c. BS41-RV009 大天使ガブリエレン（leave・強制・Lv3）：手元行きでも疲労状態で残り1枚ドロー
    assert(getCard("BS41-RV009").name === "大天使ガブリエレン", "BS41-RV009確認")
    const s4 = game("leave-tegamoto-forced")
    const gab = put(s4, "p1", "BS41-RV009", 5)
    const deckBefore = s4.players.p1.deck.length
    s4.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s4, "p1", gab, "tegamoto")
    delete s4.currentEffectSource
    flushBounces(s4)
    assert(onField(s4, "p1", gab.instanceId) !== undefined && gab.isRested, "9c: 手元行きでも疲労状態で残る")
    assert(!s4.players.p1.tegamoto.includes("BS41-RV009"), "9c: 手元へは行かない")
    assert(s4.players.p1.deck.length === deckBefore - 1 && s4.players.p1.hand.length === 1, "9c: 残った直後に1枚ドロー")

    // 9d. BS47-057 天星12宮 聖星使ジェミニック（leave・ownAll・強制）：対象の光導スピリットが手元行きでも疲労状態で残る
    assert(getCard("BS47-057").name === "天星12宮 聖星使ジェミニック", "BS47-057確認")
    const s5 = game("leave-tegamoto-ownall")
    put(s5, "p1", "BS47-057", 3)
    const target5 = put(s5, "p1", "BS47-057", 1)
    s5.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s5, "p1", target5, "tegamoto")
    delete s5.currentEffectSource
    flushBounces(s5)
    assert(onField(s5, "p1", target5.instanceId) !== undefined && target5.isRested, "9d: ownAll 強制でも手元行きで疲労状態で残る")
    assert(!s5.players.p1.tegamoto.includes("BS47-057"), "9d: 手元へは行かない")

    // 9e. CB04-070 デンライナー（leave だが revived が手元置き）：手札行きでは手元置きを聞き、手元行きでは聞かない
    assert(getCard("CB04-070").name === "デンライナー" && getCard("CB04-064").name === "モモタロス", "CB04-070・CB04-064確認")
    const s6 = game("leave-totegamoto-hand", true)
    const nexus6 = createInstance("CB04-070", s6.turn, 1)
    s6.players.p1.field.nexuses.push(nexus6)
    const brave6 = put(s6, "p1", "CB04-064", 1)
    s6.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s6, "p1", brave6, "hand")
    delete s6.currentEffectSource
    flushBounces(s6)
    assert(s6.pendingChoice?.bounceStayChoice?.instanceId === brave6.instanceId, "9e: 手札行きでは手元に置くか聞かれる")
    const err6 = handleAction(s6, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(err6 === null, `9e 手元に置く: ${err6}`)
    assert(onField(s6, "p1", brave6.instanceId) === undefined && s6.players.p1.tegamoto.includes("CB04-064"), "9e: 手札の代わりに手元へ置かれる")
    assert(!s6.players.p1.hand.includes("CB04-064"), "9e: 手札へは行かない")

    const s7 = game("leave-totegamoto-tegamoto", true)
    const nexus7 = createInstance("CB04-070", s7.turn, 1)
    s7.players.p1.field.nexuses.push(nexus7)
    const brave7 = put(s7, "p1", "CB04-064", 1)
    s7.currentEffectSource = { pid: "p2", type: "magic" }
    markBounce(s7, "p1", brave7, "tegamoto")
    delete s7.currentEffectSource
    flushBounces(s7)
    assert(s7.pendingChoice === null, "9e: もともと手元行きなら聞かれない")
    assert(onField(s7, "p1", brave7.instanceId) === undefined && s7.players.p1.tegamoto.includes("CB04-064"), "9e: 前提確認として実際に手元へ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part2054）")
