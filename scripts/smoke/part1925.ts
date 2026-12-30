// smoke パート1925（BS43 u05 黄10枚：既存部品での全エントリ発火と条件不成立）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { isMagicCard } from "../../shared/rules/magicAs"
import { cardNameContains, trashCardNameMatches } from "../../shared/rules/targetFilter"
import { zoneCardCostAs } from "../../shared/cost"

const C048 = "BS43-048" // 不思議王国キングライオン
const C050 = "BS43-050" // 天使クリーエル
const C052 = "BS43-052" // 天使リースリエル
const C053 = "BS43-053" // 天使メガエル
const C055 = "BS43-055" // 不思議王国パンプティダンディ
const C076 = "BS43-076" // 神罰銃ヘヴンズベンジェンス
const C095 = "BS43-095" // エンジェリックインパクト
const RV22 = "BS43-RV022" // 郵便ペンタン
const RV23 = "BS43-RV023" // 天使ヘルヴィム
const RV24 = "BS43-RV024" // 女帝ペンプレス

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000 / Lv2 BP3000）
const PENTAN = "BS02-058" // ペンタン（黄・コスト3）
const MIKAFAR = "BS02-X08" // 大天使ミカファール（黄・コスト7）
const KOURIN_Y = "BS40-053" // 煌天使レジエル（黄・コスト6・《煌臨：黄＆コスト3以上》）
const SILENT = "BS01-144" // サイレントウォール（白・コスト4・フラッシュ）
const NEXUS_G = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス）
const ULTIMATE = "BS24-063" // アルティメット・ズ・ガイン（紫・Lv3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C048).name === "不思議王国キングライオン", "BS43-048")
    assert(getCard(C050).name === "天使クリーエル", "BS43-050")
    assert(getCard(C052).name === "天使リースリエル", "BS43-052")
    assert(getCard(C053).name === "天使メガエル", "BS43-053")
    assert(getCard(C055).name === "不思議王国パンプティダンディ", "BS43-055")
    assert(getCard(C076).name === "神罰銃ヘヴンズベンジェンス", "BS43-076")
    assert(getCard(C095).name === "エンジェリックインパクト", "BS43-095")
    assert(getCard(RV22).name === "郵便ペンタン", "BS43-RV022")
    assert(getCard(RV23).name === "天使ヘルヴィム", "BS43-RV023")
    assert(getCard(RV24).name === "女帝ペンプレス", "BS43-RV024")
    assert(getCard(PENTAN).name === "ペンタン", "BS02-058")
    assert(getCard(MIKAFAR).name === "大天使ミカファール", "BS02-X08")
    assert(getCard(KOURIN_Y).name === "煌天使レジエル" && getCard(KOURIN_Y).cost === 6, "BS40-053")
    assert(getCard(SILENT).name === "サイレントウォール", "BS01-144")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-063")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function enterOwnFlash(s: GameState): void {
    const atk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
}

console.log("=== 1. BS43-048 不思議王国キングライオン（アクセル＆輝属召喚ドロー） ===")
{
    const s = game("c048")
    put(s, "p2", VANILLA, 1) // Lv1
    const oppLv2 = put(s, "p2", VANILLA, 3) // Lv2
    s.players.p1.hand = [C048]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-048-e1" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLv2.instanceId), "048-e1: Lv2相手スピリットが手札に戻る")
    assert(s.players.p2.field.spirits.length === 1, "048-e1: Lv1相手スピリットは場に残る")
    assert(s.players.p1.tegamoto.includes(C048), "048-e1: アクセル後に手元に置かれる")

    // e2: 自身召喚ではドローせず、他の「輝属」召喚で1ドロー
    const s2 = game("c048-e2")
    s2.players.p1.hand = [C048, C048, VANILLA]
    const handBefore1 = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === handBefore1 - 1, "048-e2: 自身の召喚ではドローしない")
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === handBefore1 - 1, "048-e2: 2体目の輝属召喚で1ドロー")
    const beforeVanilla = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === beforeVanilla - 1, "048-e2: 系統外の召喚ではドローしない")
}

console.log("=== 2. BS43-050 天使クリーエル（magicAs＆フラッシュシンボル0） ===")
{
    const s = game("c050")
    assert(isMagicCard(getCard(C050), "hand", s, "p1"), "050-e1: 手札でマジックカード扱い")
    assert(!isMagicCard(getCard(C050), "field", s, "p1"), "050-e1: フィールドではマジックカード扱いしない")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C050]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(instanceSymbolCount(opp) === 0, "050-e2: 相手スピリットのシンボルが0になる")
}

console.log("=== 3. BS43-052 天使リースリエル（magicAs・アタック/ブロック不可・デッキ破棄不可・破壊耐性） ===")
{
    const s = game("c052")
    assert(isMagicCard(getCard(C052), "hand", s, "p1"), "052-e1: 手札でマジックカード扱い")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C052]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const hasCantAttack = s.timedEffects.some(
        (r) => r.target.kind === "instance" && r.target.instanceId === opp.instanceId && r.content.some((c) => c.type === "cantAttack"),
    )
    const hasCantBlock = s.timedEffects.some(
        (r) => r.target.kind === "instance" && r.target.instanceId === opp.instanceId && r.content.some((c) => c.type === "cantBlock"),
    )
    assert(hasCantAttack && hasCantBlock, "052-e2: 相手スピリットにアタック/ブロック不可が付与")

    // e3 & e4
    const me = put(s, "p1", C052, 1)
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["red"], "magic")
    assert(s.players.p1.deck.length === deckBefore, "052-e3: デッキは破棄されない")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "052-e4: 相手の効果で破壊されない")
}

console.log("=== 4. BS43-053 天使メガエル（magicAs・天霊回復・アタック時BP-4000破壊ドロー） ===")
{
    const s = game("c053")
    assert(isMagicCard(getCard(C053), "hand", s, "p1"), "053-e1: 手札でマジックカード扱い")
    const angel = put(s, "p1", C050, 1)
    const other = put(s, "p1", VANILLA, 1)
    angel.isRested = true
    other.isRested = true
    s.players.p1.hand = [C053]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!angel.isRested && other.isRested, "053-e2: 天霊のみ回復する")

    // e3: BP0になったとき破壊＆1ドロー／ならないときは破壊・ドローなし
    const s2 = game("c053-e3")
    const me = put(s2, "p1", C053, 1)
    const weak = put(s2, "p2", VANILLA, 3) // BP3000
    s2.phase = "attack"
    const handBefore = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === weak.instanceId), "053-e3: BP3000がBP0になり破壊")
    assert(s2.players.p1.hand.length === handBefore + 1, "053-e3: 破壊後に1ドロー")

    const s3 = game("c053-e3-no")
    const me3 = put(s3, "p1", C053, 1)
    const strong = put(s3, "p2", KOURIN_Y, 1) // BP5000
    s3.phase = "attack"
    const handBefore3 = s3.players.p1.hand.length
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === strong.instanceId), "053-e3(動かない): BP5000は破壊されない")
    assert(s3.players.p1.hand.length === handBefore3, "053-e3(動かない): 破壊できなければドローしない")
}

console.log("=== 5. BS43-055 不思議王国パンプティダンディ（アクセル＆消滅/破壊時手札戻し） ===")
{
    const s = game("c055")
    const opp = put(s, "p2", KOURIN_Y, 1) // BP5000
    s.players.p1.hand = [C055]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-055-e1" })
    assert(effectiveBp(s, "p2", opp) === 3000, "055-e1: 相手スピリットBP-2000")
    assert(s.players.p1.hand.length === 1, "055-e1: 1ドロー")
    assert(s.players.p1.tegamoto.includes(C055), "055-e1: 手元に置かれる")

    // e2: 相手による破壊でトラッシュの四道と自身が手札へ
    const s2 = game("c055-e2")
    const me = put(s2, "p1", C055, 1)
    s2.players.p1.trashCards = [C048]
    const opp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.hand.includes(C055) && s2.players.p1.hand.includes(C048), "055-e2: 相手破壊で四道と自身が手札に戻る")

    // 自分の効果破壊では戻らない
    const s3 = game("c055-e2-own")
    const me3 = put(s3, "p1", C055, 1)
    s3.players.p1.trashCards = [C048]
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s3.players.p1.hand.includes(C055), "055-e2(動かない): 自分の効果破壊では戻らない")
}

console.log("=== 6. BS43-076 神罰銃ヘヴンズベンジェンス（装填＆合体アタック時マジック無償使用） ===")
{
    const s = game("c076")
    const b = put(s, "p1", C076, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KOURIN_Y, SILENT]
    enterOwnFlash(s)
    // スピリット状態の076に黄コスト6のKOURIN_Yを《煌臨》→【装填】で合体
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: b.instanceId })
    assert(b.cardId === KOURIN_Y && (b.braveRefs?.length ?? 0) === 1, "076-e1/e2: 装填で煌臨→合体")
    // 合体アタック中のフラッシュでコア0でもマジック無償使用
    const s2 = game("c076-e3")
    const host = put(s2, "p1", KOURIN_Y, 1)
    combineBrave(s2, "p1", host, C076)
    s2.players.p1.reserve = 0
    s2.players.p1.hand = [SILENT]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.trashCards.includes(SILENT), "076-e3: 合体アタック中に手札のマジックを無償使用できた")
}

console.log("=== 7. BS43-095 エンジェリックインパクト（通常バウンス＆ミカファール時デッキトップ） ===")
{
    const s = game("c095-normal")
    const oppLv1 = put(s, "p2", VANILLA, 1) // Lv1
    const oppLv2 = put(s, "p2", VANILLA, 3) // Lv2
    const oppUlt = put(s, "p2", ULTIMATE, 1) // Lv3
    s.players.p1.hand = [C095]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppLv1.instanceId), "095-e1(通常): Lv1は場に残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLv2.instanceId), "095-e1(通常): Lv2スピリットは手札に戻る")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "095-e1(通常): Lv3アルティメットは手札に戻る")

    const s2 = game("c095-mikafar")
    const mika = put(s2, "p1", MIKAFAR, 1)
    put(s2, "p2", VANILLA, 1) // Lv1
    put(s2, "p2", ULTIMATE, 1) // Lv3
    s2.players.p1.hand = [C095]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mika.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const oppDeckBefore = s2.players.p2.deck.length
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.length === 0, "095-e1(ミカファール): Lv1含むすべてが場を離れる")
    assert(s2.players.p2.deck.length === oppDeckBefore + 2, "095-e1(ミカファール): デッキの上に戻る")
}

console.log("=== 9. BS43-RV022 郵便ペンタン（ドローステップ+1＆アタックステップ破壊時手札戻し） ===")
{
    const s = game("rv022-draw")
    put(s, "p1", RV22, 1)
    put(s, "p1", PENTAN, 1)
    put(s, "p1", PENTAN, 1)
    s.turn = 2
    endTurn(s) // p2ターン
    endTurn(s) // p1のドローステップを通過
    assert(s.players.p1.hand.length === 2, "RV022-e1: ペンタン3体以上でドローステップに2枚引く")

    const s2 = game("rv022-draw-no")
    put(s2, "p1", RV22, 1)
    put(s2, "p1", PENTAN, 1)
    s2.turn = 2
    endTurn(s2)
    endTurn(s2)
    assert(s2.players.p1.hand.length === 1, "RV022-e1(動かない): 2体以下では1枚のみ")

    // e2: Lv2・アタックステップで相手の効果破壊→手札に戻る
    const s3 = game("rv022-revive")
    put(s3, "p1", RV22, 2) // Lv2
    const pen = put(s3, "p1", PENTAN, 1)
    const opp = put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 1000 } }, undefined, ["red"], "magic")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === pen.instanceId), "RV022-e2: ペンタンが場を離れる")
    assert(s3.players.p1.hand.includes(PENTAN), "RV022-e2: 相手の効果破壊でペンタンが手札に戻る")
}

console.log("=== 10. BS43-RV023 天使ヘルヴィム（Sバースト・召喚時オープン・光芒） ===")
{
    const s = game("rv023")
    put(s, "p1", C050, 1) // 破壊される役
    put(s, "p1", C050, 1) // 残って黄シンボル1（＋ヘルヴィム自身1＝計2枚オープン）
    const opp = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", RV23)
    // デッキ上2枚を ネクサス＋スピリット に固定
    s.players.p1.deck[0] = NEXUS_G
    s.players.p1.deck[1] = PENTAN
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV23), "RV023-e1: 相手破壊後にSバーストで無償召喚")
    assert(s.players.p1.hand.includes(PENTAN), "RV023-e2: 召喚時オープンでスピリットを手札に加える")

    // e3: Lv2【光芒】
    const s2 = game("rv023-kobo")
    const hel = put(s2, "p1", RV23, 2) // Lv2
    s2.players.p1.hand = [SILENT]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: hel.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p1.hand.includes(SILENT), "RV023-e3: Lv2光芒で使用したマジックがバトル終了時に手札に戻る")
}

console.log("=== 11. BS43-RV024 女帝ペンプレス（ペンタン扱い・開始時BP-＆バウンス・コスト3化） ===")
{
    const s = game("rv024")
    const emp = put(s, "p1", RV24, 2) // Lv2（ペンタンとしても扱う）
    put(s, "p1", PENTAN, 1)
    put(s, "p1", PENTAN, 1) // 計3体（黄シンボル3）
    const opp3000 = put(s, "p2", VANILLA, 2) // Lv2 BP3000
    const opp5000 = put(s, "p2", KOURIN_Y, 1) // BP5000
    // e1: 場・ゾーン両方で「ペンタン」としても扱う
    assert(cardNameContains(emp, "ペンタン"), "RV024-e1: 場でカード名「ペンタン」としても扱う")
    assert(trashCardNameMatches(RV24, "ペンタン", s), "RV024-e1: ゾーンでカード名「ペンタン」としても扱う")
    // e3: Lv2で手札/トラッシュのペンタン（RV22元4軽減3→コスト3化で実効0）がコスト3になる
    assert(zoneCardCostAs(s, "p1", getCard(RV22), "hand") === 3, "RV024-e3: 手札の郵便ペンタンがコスト3化")
    assert(zoneCardCostAs(s, "p1", getCard(RV22), "trash") === 3, "RV024-e3: トラッシュの郵便ペンタンもコスト3化")
    assert(zoneCardCostAs(s, "p1", getCard(RV24), "hand") === 3 && zoneCardCostAs(s, "p1", getCard(RV24), "trash") === 3, "RV024-e3: 「ペンタン」として扱う2枚目の女帝ペンプレスもコスト3化")
    assert(effectiveCost(s, "p1", getCard(RV22)) === 0, "RV024-e3: 軽減3込みで実効コスト0")
    // Lv1では元コストのまま（RV22: 4-3=1）
    emp.cores = 1
    refreshLevelAsOverrides(s)
    assert(zoneCardCostAs(s, "p1", getCard(RV22), "hand") === undefined, "RV024-e3(動かない): Lv1ではコスト置換なし")
    assert(effectiveCost(s, "p1", getCard(RV22)) === 1, "RV024-e3(動かない): Lv1では元コスト4のまま（軽減3で実効1）")
    // e2: アタックステップ開始時 BP-3000 → BP3000は手札へ、BP5000は残る
    handleAction(s, "p1", { type: "nextPhase" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp3000.instanceId), "RV024-e2: BP0になった相手スピリットが手札に戻る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp5000.instanceId), "RV024-e2: BP0にならなかった相手は場に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1925）")
