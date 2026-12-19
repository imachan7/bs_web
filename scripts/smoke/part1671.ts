// smoke パート1671（BS36 u04 前半：N1 optionalSummonCost・F3 paidOriginalCost・BS36-007/009/010）
import { assert, createGame, createInstance, handleAction, runTurnStart, summary } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { currentLevel } from "../../shared/rules"
import { fireSummonTrigger } from "../../server/src/logic/triggers"

const DECK = { "BS37-020": 40 }

function setupMain(hand: string[] = [], reserve = 15, trashCards: string[] = []) {
    const s = createGame("room", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK })
    runTurnStart(s)
    s.players.p1.hand = [...hand]
    s.players.p1.trashCards = [...trashCards]
    s.players.p1.reserve = reserve
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 10
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

console.log("=== 1. N1: handUsageOptions と optionalSummonCost の選択・検証 ===")
{
    const s = setupMain(["BS36-007", "BS01-001"], 10)
    // 赤シンボル2つ（BS36-007 は本来コスト7→5、コスト5選択時は5→3）
    s.players.p1.field.spirits.push(createInstance("BS01-001", 1, 1), createInstance("BS01-001", 1, 1))
    const opts = handUsageOptions(s, "p1", 0)
    const normal = opts.find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === undefined)
    const opt5 = opts.find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === 5)
    assert(normal !== undefined && opt5 !== undefined, "BS36-007 は通常召喚とコスト5召喚の2項目が handUsageOptions に出ること")
    assert(normal!.cost === 5 && normal!.need === 6 && normal!.usable === true, `通常召喚は軽減2でコスト5・必要6（実際 cost=${normal!.cost}, need=${normal!.need}）`)
    assert(opt5!.cost === 3 && opt5!.need === 4 && opt5!.usable === true && opt5!.label === "コスト5として召喚する", `コスト5召喚は軽減2でコスト3・必要4（実際 cost=${opt5!.cost}, need=${opt5!.need}）`)

    // リザーブ4個（通常召喚は不可、コスト5召喚のみ可）
    s.players.p1.reserve = 4
    s.players.p1.field.spirits.forEach((sp) => { sp.cores = 1 })
    const optsShort = handUsageOptions(s, "p1", 0)
    const nShort = optsShort.find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === undefined)!
    const oShort = optsShort.find((o) => o.kind === "summon" && o.action.type === "summon" && o.action.useOptionalCost === 5)!
    assert(nShort.usable === false && oShort.usable === true, "リザーブ4個では通常召喚は不可だがコスト5召喚は使えること")

    // 動かない場面：存在しないコスト値・効果の無いカード・手元からの指定は拒否される
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, useOptionalCost: 3 }) !== null, "存在しない任意コスト値(3)は拒否されること")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 1, useOptionalCost: 5 }) !== null, "optionalSummonCost の無いカードへの指定は拒否されること")
    s.players.p1.tegamoto.push("BS36-007")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, useOptionalCost: 5 }) !== null, "手元からの召喚では useOptionalCost が拒否されること")
}

console.log("=== 2. BS36-007 五賢龍帝ハドリアヌス：通常軽減あり本来のコスト召喚で手札/トラッシュ計3枚配置（対話あり） ===")
{
    const s = setupMain(["BS36-007", "BS17-062"], 10, ["BS17-062", "BS17-062"])
    s.interactiveTargets = true
    // 赤シンボル2つ（コスト7 - 軽減2 = 5、維持1 → 計6消費で残4）
    s.players.p1.field.spirits.push(createInstance("BS01-001", 1, 1), createInstance("BS01-001", 1, 1))
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS36-007 通常軽減あり本来のコスト召喚が成功すること: ${err}`)
    assert(s.players.p1.reserve === 4, `コスト5＋維持1=6消費（残4、実際${s.players.p1.reserve}）`)
    // 手札1枚＋トラッシュ2枚から選択待ちが立つ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "手札とトラッシュの選択待ちが立つこと")
    // 1枚目：手札から選ぶ
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札から選ぶ" }) === null, "手札から選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札のネクサス1枚目を選ぶ")
    // 2枚目：トラッシュのみ残るので直接 card 選択
    assert(s.pendingChoice !== null && s.pendingChoice.cardZone === "trash", "残りはトラッシュの選択になること")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "トラッシュのネクサス1枚目を選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "トラッシュのネクサス2枚目を選ぶ")
    // 置くコア選択（3枚とも0コアで確定）
    for (let i = 0; i < 3 && s.pendingChoice !== null; i++) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, `ネクサス${i + 1}枚目の置くコアを選ぶ`)
    }
    assert(s.pendingChoice === null, "選択待ちがすべて解消すること")
    assert(s.players.p1.field.nexuses.length === 3, `手札1＋トラッシュ2の計3枚のネクサスが配置されること（実際${s.players.p1.field.nexuses.length}）`)
}

console.log("=== 3. BS36-007（動かない場面）：コスト5召喚では召喚時効果が発揮しない（Q5864）・Lv2 最高Lv扱い（Q5865） ===")
{
    const s = setupMain(["BS36-007", "BS17-062"], 10, ["BS17-062"])
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, useOptionalCost: 5 })
    assert(err === null, `BS36-007 コスト5召喚が成功すること: ${err}`)
    assert(s.players.p1.reserve === 4, `コスト5＋維持1=6消費（残4、実際${s.players.p1.reserve}）`)
    assert(s.players.p1.field.nexuses.length === 0, "コスト5召喚では召喚時効果でネクサスを配置しないこと")

    // Lv1 の間は他の五賢龍帝も最高Lv扱いにならない、Lv2 になると自身と他の五賢龍帝が最高Lv扱いになる
    const hadrianus = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS36-007")!
    const trajan = createInstance("BS36-010", 1, 1) // Lv1（最高Lv3）
    const other = createInstance("BS01-001", 1, 1) // 五賢龍帝ではない
    s.players.p1.field.spirits.push(trajan, other)
    assert(currentLevel(trajan).level === 1, "BS36-007 が Lv1 のときは BS36-010 は Lv1 のまま")
    // コアを3個にして Lv2 へ（moveCore 経由で継続効果を再計算）
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: hadrianus.instanceId, direction: "add" }) === null, "コア追加1")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: hadrianus.instanceId, direction: "add" }) === null, "コア追加2")
    assert(currentLevel(hadrianus).level === 2, "BS36-007 自身が Lv2 であること")
    assert(currentLevel(trajan).level === 3, `BS36-007 Lv2 により BS36-010 が最高Lv(3)扱いになること（実際${currentLevel(trajan).level}）`)
    assert(currentLevel(other).level === 1, "五賢龍帝ではないスピリットには効かないこと")
}

console.log("=== 4. F3 + BS36-009 五賢龍帝ネルウァ：《彷徨う天空寺院》可（Q5880）・コスト変更不可（Q5881）・アルティメット不疲労 ===")
{
    // 動く場面：BS17-062 彷徨う天空寺院（赤シンボル2＋疲労で2コスト肩代わり）を使って本来のコスト召喚
    const s = setupMain(["BS36-009"], 10)
    const temple = createInstance("BS17-062", 1, 0)
    s.players.p1.field.nexuses.push(temple)
    const oppSp1 = createInstance("BS37-020", 1, 1)
    const oppSp2 = createInstance("BS37-020", 1, 1)
    const oppUlt = createInstance("BS24-X01", 1, 3)
    s.players.p2.field.spirits.push(oppSp1, oppSp2)
    s.players.p2.field.ultimates.push(oppUlt)
    // コスト9 - 赤軽減2 = 7、天空寺院で2肩代わり → 支払い5＋維持1 = 6消費（残4）
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [temple.instanceId] })
    assert(err === null, `BS36-009 を彷徨う天空寺院の肩代わりで召喚できること: ${err}`)
    assert(temple.isRested === true, "彷徨う天空寺院が疲労すること")
    assert(s.players.p1.reserve === 4, `コスト9-軽減2-肩代わり2=5＋維持1=6消費（残4、実際${s.players.p1.reserve}）`)
    assert(oppSp1.isRested === true && oppSp2.isRested === true, "彷徨う天空寺院を使った召喚でも召喚時効果が発揮し相手スピリットすべてを疲労させること")
    assert(oppUlt.isRested === false, "相手のアルティメットは疲労しないこと")

    // 動かない場面①：コスト5召喚では相手スピリットを疲労させない（Q5879）
    const s5 = setupMain(["BS36-009"], 10)
    const opp5 = createInstance("BS37-020", 1, 1)
    s5.players.p2.field.spirits.push(opp5)
    assert(handleAction(s5, "p1", { type: "summon", handIndex: 0, useOptionalCost: 5 }) === null, "BS36-009 コスト5召喚")
    assert(opp5.isRested === false, "コスト5召喚では相手スピリットを疲労させないこと")

    // 動かない場面②：コスト変更（handCostDeltaForPid）がある召喚では発揮しない（Q5881 相当）
    const sMod = setupMain(["BS36-009"], 15)
    const oppMod = createInstance("BS37-020", 1, 1)
    sMod.players.p2.field.spirits.push(oppMod)
    sMod.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p1" },
        sourceCardId: "BS01-100",
        sourceColors: ["red"],
        sourceType: "nexus",
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "handCostDeltaForPid", amount: -1, cardType: "spirit" } }],
    })
    assert(handleAction(sMod, "p1", { type: "summon", handIndex: 0 }) === null, "コスト-1効果ありの BS36-009 召喚")
    assert(sMod.players.p1.reserve === 6, `コスト9-1=8＋維持1=9消費（残6、実際${sMod.players.p1.reserve}）`)
    assert(oppMod.isRested === false, "コスト変更効果を受けた召喚では召喚時効果が発揮しないこと")
}

console.log("=== 5. BS36-010 五賢龍帝トラヤヌス：五賢龍帝数だけトラッシュ通常コア→ライフ（最大5）・ソウルコア不可 ===")
{
    // 動く場面：五賢龍帝2体（既存1＋自身1）、トラッシュ通常コア3個、ライフ3 → +2 でライフ5（最大5まで）
    const s = setupMain(["BS36-010"], 15)
    s.players.p1.life = 3
    s.players.p1.trashCores = 3
    s.players.p1.field.spirits.push(createInstance("BS36-007", 1, 1)) // 赤シンボル1（コスト10→9）
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS36-010 本来のコスト召喚が成功すること: ${err}`)
    assert(s.players.p1.life === 5, `五賢龍帝2体でライフ3→5になること（実際${s.players.p1.life}）`)

    // 動かない場面①：トラッシュにソウルコアしか無いときはライフに置けない（SOULCORE §1）
    const sSoul = setupMain([], 5)
    sSoul.players.p1.life = 3
    sSoul.players.p1.trashCores = 1
    sSoul.players.p1.soulCore = { zone: "trash" }
    const trajanSoul = createInstance("BS36-010", 1, 1)
    sSoul.players.p1.field.spirits.push(trajanSoul)
    fireSummonTrigger(sSoul, "p1", trajanSoul, false, undefined, false, false, true)
    assert(sSoul.players.p1.life === 3, `トラッシュにソウルコアしか無いときはライフが増えないこと（実際${sSoul.players.p1.life}）`)
    assert(sSoul.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュに残ること")

    // 動かない場面②：ライフ5のときは6以上に増えない
    const sFull = setupMain(["BS36-010"], 15)
    sFull.players.p1.life = 5
    sFull.players.p1.trashCores = 3
    assert(handleAction(sFull, "p1", { type: "summon", handIndex: 0 }) === null, "ライフ5での BS36-010 召喚")
    assert(sFull.players.p1.life === 5, "すでにライフ5のときは6以上に増えないこと")

    // 動かない場面③：コスト5召喚では発揮しない
    const s5 = setupMain(["BS36-010"], 10)
    s5.players.p1.life = 3
    s5.players.p1.trashCores = 3
    assert(handleAction(s5, "p1", { type: "summon", handIndex: 0, useOptionalCost: 5 }) === null, "BS36-010 コスト5召喚")
    assert(s5.players.p1.life === 3, "コスト5召喚ではライフが増えないこと")
}

summary()
