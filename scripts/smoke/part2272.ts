// smoke パート2272（BSC35 u02 5枚：BSC35-001・008・009・010・013 と部品 B35-1・B35-2・B35-3。docs/design/BSC35_PLAN.md・BSC35_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { nexusKindRules } from "../../shared/rules"

const C001 = "BSC35-001" // ［スターフェス］ラビィ・ダーリン（黄・コスト4・Lv1:1/Lv2:3）
const C008 = "BSC35-008" // ［スターフェス］ジャンヌ・ドラニエス（黄・コスト9・Lv1:1/Lv2:3/Lv3:5）
const C009 = "BSC35-009" // ［スターフェス］リアス・ウロヴォルン（黄・コスト2・Lv1:1/Lv2:2/Lv3:3）
const C010 = "BSC35-010" // ［スターフェス］リオル・ティーダ（黄・コスト2・Lv1:1/Lv2:2/Lv3:3）
const C013 = "BSC35-013" // ［スターフェス］ネガズボッ子（黄・コスト3・Lv1:1/Lv2:3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const RYUNE = "BSC31-X02" // ［学園制服］リューネ・マト（黄・コスト8・詩姫/制服/衣装。オープンされたとき手札に加えられる）
const ISIS = "BS45-X08" // 創界神イシス（黄1色・創界神ネクサス）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・創界神ネクサス）
const REI = "BSC23-010" // レイ・オーバ（黄・コスト4・詩姫/私服）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of [
        [C001, "［スターフェス］ラビィ・ダーリン"], [C008, "［スターフェス］ジャンヌ・ドラニエス"],
        [C009, "［スターフェス］リアス・ウロヴォルン"], [C010, "［スターフェス］リオル・ティーダ"],
        [C013, "［スターフェス］ネガズボッ子"],
    ] as const) {
        assert(getCard(id).name === name && getCard(id).type === "spirit" && getCard(id).colors.includes("yellow"), `${id} は ${name}`)
    }
    assert(getCard(C009).family.includes("星麗") && getCard(C009).team?.includes("プリティアニマルズ") === true, "009 は系統：星麗＋【プリティアニマルズ】")
    assert(getCard(C013).team?.includes("グランシエスタ") === true, "013 は【グランシエスタ】")
    assert(!getCard(RYUNE).family.includes("星麗"), "リューネ・マトは系統：星麗を持たない（001の回収条件に当たらない）")
    assert(getCard(ISIS).nexusKind === "grandwalker" && getCard(ISIS).colors.length === 1 && getCard(ISIS).colors[0] === "yellow", "イシスは黄1色の創界神ネクサス")
    assert(getCard(ARTEMIS).nexusKind === "grandwalker" && getCard(ARTEMIS).name.includes("アルテミス"), "アルテミスは創界神ネクサス")
    assert(getCard(REI).name === "レイ・オーバ", "BSC23-010 はレイ・オーバ")
    assert(KEYWORD_REGISTRY.duetPart.label === "デュエットパート", "B35-2: 【デュエットパート】のラベルが画面表示の表にある")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summon(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, { type: "summon", handIndex: 0, cores })
    assert(err === null, `${cardId} 召喚 (${err})`)
    return s.players[pid].field.spirits.find((x) => x.cardId === cardId)!
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. BSC35-001 ラビィ・ダーリン（B35-1） ===")
{
    // 動く：系統：「星麗」をこの効果で手札に加えたらボイドからコア1個
    const s = game("001-seirei")
    s.players.p1.deck.unshift(C009)
    const inst = summon(s, "p1", C001, 1)
    assert(s.players.p1.hand.includes(C009), "001: 星麗のカードを手札に加えた")
    assert(inst.cores === 2, `001: この効果で加えたのでコア+1 (cores=${inst.cores})`)

    // 動く：黄1色の創界神ネクサスカードでも同じ
    const sGw = game("001-gw")
    sGw.players.p1.deck.unshift(ISIS)
    const instGw = summon(sGw, "p1", C001, 1)
    assert(sGw.players.p1.hand.includes(ISIS) && instGw.cores === 2, "001: 黄1色創界神を手札に加えてコア+1")

    // 動かない：条件に当たらないカードはデッキの上に戻り、コアは置かない
    const sNo = game("001-nomatch")
    const instNo = summon(sNo, "p1", C001, 1)
    assert(sNo.players.p1.hand.length === 0 && sNo.players.p1.deck[0] === VANILLA, "001: 当たらないカードはデッキの上に戻る")
    assert(instNo.cores === 1, "001: 手札に加えていないのでコアは置かない")

    // 動かない（Q12355）：オープンされたカード自身の効果で手札に加わってもコアは置かない
    const sOther = game("001-openedby")
    sOther.players.p1.deck.unshift(RYUNE)
    const instOther = summon(sOther, "p1", C001, 1)
    assert(sOther.players.p1.hand.includes(RYUNE), "001-Q12355: リューネ・マトは自身の効果で手札に加わった")
    assert(instOther.cores === 1, `001-Q12355: この効果で加えていないのでコアは置かない (cores=${instOther.cores})`)

    // 任意を断ればオープンしない（対話）
    const sDecline = game("001-decline", true)
    sDecline.players.p1.deck.unshift(C009)
    sDecline.players.p1.hand = [C001]
    assert(handleAction(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "001断る: 召喚開始")
    assert(sDecline.pendingChoice !== null, "001断る: 任意確認が出る")
    assert(handleAction(sDecline, "p1", { type: "resolveChoice" }) === null, "001断る: 断る")
    assert(!sDecline.players.p1.hand.includes(C009) && sDecline.players.p1.deck[0] === C009, "001断る: オープンしない")
}

console.log("=== 2. BSC35-008 ジャンヌ・ドラニエス（バースト＋B35-2） ===")
{
    // 動く：相手の効果で相手の手札が5枚になった後、相手の手札1枚につきコア1個を相手のスピリット1体からトラッシュへ→無償召喚
    const s = game("008-burst")
    const oppSpirit = putSpirit(s, "p2", VANILLA, 7)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    placeBurst(s, "p1", C008)
    resolveAction(s, "p2", oppSpirit, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === 5, "008: 相手の手札は5枚")
    assert(oppSpirit.cores === 2, `008: 手札5枚ぶんコア5個をトラッシュへ (cores=${oppSpirit.cores})`)
    assert(s.players.p2.trashCores === 5, "008: コアは相手のトラッシュへ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C008), "008: 効果発揮後に無償召喚された")

    // 動かない：相手の手札が4枚ならコアは置かず、「この効果発揮後」の召喚もしない（Q17104。条件は続きまで掛かる）
    const s4 = game("008-burst-4")
    const oppSpirit4 = putSpirit(s4, "p2", VANILLA, 7)
    s4.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    placeBurst(s4, "p1", C008)
    resolveAction(s4, "p2", oppSpirit4, { type: "draw", count: 1 })
    assert(oppSpirit4.cores === 7, "008: 手札4枚ではコアを置かない")
    assert(!s4.players.p1.field.spirits.some((x) => x.cardId === C008), "008: 手札4枚では召喚もしない（Q17104）")

    // B35-2 動く：Lv2で[ソウルコア]がある間、レイ・オーバとジャンヌ・ドラニエスは相手の効果で破壊されない
    const sDuet = game("008-duet")
    const janne = putSpirit(sDuet, "p1", C008, 3)
    putSoulCoreOn(sDuet, "p1", janne)
    const rei = putSpirit(sDuet, "p1", REI, 1)
    const oppSrc = putSpirit(sDuet, "p2", VANILLA, 1)
    assert(spiritHasKeyword(sDuet, "p1", janne, "duetPart"), "008: Lv2で【デュエットパート】を持つ（ラベル表示の判定）")
    resolveAction(sDuet, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(sDuet.players.p1.field.spirits.includes(rei), "008: レイ・オーバは相手の効果で破壊されない")
    resolveAction(sDuet, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "ジャンヌ・ドラニエス" } })
    assert(sDuet.players.p1.field.spirits.includes(janne), "008: ジャンヌ・ドラニエス自身も破壊されない")

    // B35-2 動かない：[ソウルコア]が無ければ破壊される。Lv1では【デュエットパート】を持たない
    const sNoSoul = game("008-duet-nosoul")
    const janneNo = putSpirit(sNoSoul, "p1", C008, 3)
    const reiNo = putSpirit(sNoSoul, "p1", REI, 1)
    const oppSrcNo = putSpirit(sNoSoul, "p2", VANILLA, 1)
    resolveAction(sNoSoul, "p2", oppSrcNo, { type: "destroy", count: 1, filter: { nameContains: "レイ・オーバ" } })
    assert(!sNoSoul.players.p1.field.spirits.includes(reiNo), "008: ソウルコアが無ければレイ・オーバは破壊される")
    const janneLv1 = putSpirit(sNoSoul, "p1", C008, 1)
    assert(!spiritHasKeyword(sNoSoul, "p1", janneLv1, "duetPart") && spiritHasKeyword(sNoSoul, "p1", janneNo, "duetPart"), "008: 【デュエットパート】はLv2・Lv3だけ")
}

console.log("=== 3. BSC35-009 リアス・ウロヴォルン（B35-2＋Lv3誘発） ===")
{
    // B35-2 動く：Lv1でも[ソウルコア]がある間、リオル・ティーダは破壊されない
    const s = game("009-duet")
    const rias = putSpirit(s, "p1", C009, 1)
    putSoulCoreOn(s, "p1", rias)
    const riol = putSpirit(s, "p1", C010, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "リオル・ティーダ" } })
    assert(s.players.p1.field.spirits.includes(riol), "009: リオル・ティーダは相手の効果で破壊されない")

    // B35-2 動かない：[ソウルコア]が無ければ破壊される
    const sNo = game("009-duet-nosoul")
    putSpirit(sNo, "p1", C009, 1)
    const riolNo = putSpirit(sNo, "p1", C010, 1)
    const oppSrcNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppSrcNo, { type: "destroy", count: 1, filter: { nameContains: "リオル・ティーダ" } })
    assert(!sNo.players.p1.field.spirits.includes(riolNo), "009: ソウルコアが無ければリオル・ティーダは破壊される")

    // Lv3 動く：【プリティアニマルズ】/系統：「星麗」の自分のスピリットが召喚されたとき、相手のコア1個をリザーブへ
    const s3 = game("009-lv3")
    putSpirit(s3, "p1", C009, 3)
    const oppSpirit = putSpirit(s3, "p2", VANILLA, 3)
    const reserveBefore = s3.players.p2.reserve
    summon(s3, "p1", C010, 1)
    assert(oppSpirit.cores === 2, `009-Lv3: 相手のコア1個を置いた (cores=${oppSpirit.cores})`)
    assert(s3.players.p2.reserve === reserveBefore + 1, "009-Lv3: コアの行き先は相手のリザーブ")

    // Lv3 重複不可：同名2体いても1回だけ
    const sDup = game("009-lv3-dup")
    putSpirit(sDup, "p1", C009, 3)
    putSpirit(sDup, "p1", C009, 3)
    const oppDup = putSpirit(sDup, "p2", VANILLA, 3)
    summon(sDup, "p1", C010, 1)
    assert(oppDup.cores === 2, "009-Lv3: 〔重複不可〕で1個だけ")

    // Lv3 動かない（Q12366）：このスピリット自身をLv3で召喚しても発揮しない
    const sSelf = game("009-lv3-self")
    const oppSelf = putSpirit(sSelf, "p2", VANILLA, 3)
    summon(sSelf, "p1", C009, 3)
    assert(oppSelf.cores === 3, "009-Lv3: 自身のLv3召喚では発揮しない（Q12366）")
}

console.log("=== 4. BSC35-010 リオル・ティーダ（B35-2＋起動） ===")
{
    // B35-2 動く：[ソウルコア]がある間、リアス・ウロヴォルンは破壊されない
    const s = game("010-duet")
    const riol = putSpirit(s, "p1", C010, 1)
    putSoulCoreOn(s, "p1", riol)
    const rias = putSpirit(s, "p1", C009, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { nameContains: "リアス・ウロヴォルン" } })
    assert(s.players.p1.field.spirits.includes(rias), "010: リアス・ウロヴォルンは相手の効果で破壊されない")

    // 起動 動く：Lv2でこのスピリット以外の系統：「星麗」1体を疲労させて1枚ドロー。ターンに1回はカード名ごと
    const sAct = game("010-activated")
    const riolAct = putSpirit(sAct, "p1", C010, 2)
    const ally = putSpirit(sAct, "p1", C009, 1)
    assert(handleAction(sAct, "p1", { type: "activateAbility", instanceId: riolAct.instanceId, effectId: "BSC35-010-e2" }) === null, "010: 起動できる")
    assert(ally.isRested === true, "010: 他の星麗スピリットを疲労させた")
    assert(sAct.players.p1.hand.length === 1, "010: 1枚ドローした")
    const riol2 = putSpirit(sAct, "p1", C010, 2)
    putSpirit(sAct, "p1", C001, 1)
    assert(handleAction(sAct, "p1", { type: "activateAbility", instanceId: riol2.instanceId, effectId: "BSC35-010-e2" }) !== null, "010: 同名2体目でもターンに1回まで")

    // 起動 動かない：疲労させる相手がこのスピリット自身しかいなければ使えない
    const sAlone = game("010-activated-alone")
    const riolAlone = putSpirit(sAlone, "p1", C010, 2)
    putSpirit(sAlone, "p1", VANILLA, 1)
    handleAction(sAlone, "p1", { type: "activateAbility", instanceId: riolAlone.instanceId, effectId: "BSC35-010-e2" })
    assert(sAlone.players.p1.hand.length === 0 && riolAlone.isRested === false, "010: 自身以外の星麗がいなければドローしない")
}

console.log("=== 5. BSC35-013 ネガズボッ子（召喚時＋B35-3） ===")
{
    // 召喚時 動く：【グランシエスタ】のスピリットカード1枚を手札へ、残りはデッキの下へ
    const s = game("013-summon")
    s.players.p1.deck = [C013, C001, C009, ...s.players.p1.deck]
    summon(s, "p1", C013, 1)
    assert(s.players.p1.hand.includes(C013), "013: 【グランシエスタ】のスピリットカードを手札に加えた")
    const bottom2 = s.players.p1.deck.slice(-2)
    assert(bottom2.includes(C001) && bottom2.includes(C009), "013: 残りはデッキの下に戻る")

    // 召喚時 動かない：候補が無ければ手札に加えない
    const sNo = game("013-summon-nomatch")
    sNo.players.p1.deck = [C001, C009, C010, ...sNo.players.p1.deck]
    summon(sNo, "p1", C013, 1)
    assert(sNo.players.p1.hand.length === 0, "013: 候補が無ければ手札に加えない")
    const bottom3 = sNo.players.p1.deck.slice(-3)
    assert(bottom3.includes(C001) && bottom3.includes(C009) && bottom3.includes(C010), "013: 候補が無くても残りはデッキの下へ")

    // B35-3：Lv2でお互いの「アルテミス」を含む創界神ネクサス1つにつきBP+5000
    const sAura = game("013-aura")
    const negazu = putSpirit(sAura, "p1", C013, 3)
    assert(effectiveBp(sAura, "p1", negazu) === 5000, `013: 創界神0つではBP5000 (bp=${effectiveBp(sAura, "p1", negazu)})`)
    putNexus(sAura, "p1", ARTEMIS, 0)
    assert(effectiveBp(sAura, "p1", negazu) === 10000, `013: 自分のアルテミス1つでBP+5000 (bp=${effectiveBp(sAura, "p1", negazu)})`)
    putNexus(sAura, "p2", ARTEMIS, 0)
    assert(effectiveBp(sAura, "p1", negazu) === 15000, `013: お互いのアルテミス2つでBP+10000 (bp=${effectiveBp(sAura, "p1", negazu)})`)
    putNexus(sAura, "p2", ISIS, 0)
    assert(effectiveBp(sAura, "p1", negazu) === 15000, "013: 「アルテミス」を含まない創界神では上がらない")

    // B35-3 動かない：Lv1では上がらない
    const sLv1 = game("013-aura-lv1")
    const negazuLv1 = putSpirit(sLv1, "p1", C013, 1)
    putNexus(sLv1, "p1", ARTEMIS, 0)
    putNexus(sLv1, "p2", ARTEMIS, 0)
    assert(effectiveBp(sLv1, "p1", negazuLv1) === 3000, "013: Lv1ではBPは上がらない")
}

console.log("すべてのチェックに合格しました 🎉（part2272）")
