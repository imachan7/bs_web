// smoke パート1419（BS33 u07：F14 freeSummonFromHand coresGainedFromVoid / F15 lifeLossCause byOpponentEffectOnly / F16 moveCards.picks）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BIRANBA = "BS33-020" // 龍面鬼ビランバ（紫・スピリット・コスト10）
const DIVERGENCE = "BS33-062" // No.21 ダイバージェンスヒル（紫・ネクサス・コスト3）
const HANGONJU = "BS33-074" // 反魂呪（紫・マジック・コスト4・フラッシュ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const CORE_BOOST_MAGIC = "BS01-136" // メイン：ボイドからコア1個をリザーブへ（緑・マジック・コスト3）
const YAZOKU_6 = "BS01-046" // 幻龍シェイロン（紫・スピリット・コスト6・夜族・召喚時あり）
const YAZOKU_6B = "BS01-048" // 吸血姫ヴァンピレス（紫・スピリット・コスト6・夜族・召喚時あり）
const YAZOKU_1 = "BS07-010" // アシュタル（紫・スピリット・コスト1・夜族）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BIRANBA).name === "龍面鬼ビランバ" && getCard(BIRANBA).type === "spirit", "BIRANBAは龍面鬼ビランバ")
    assert(getCard(DIVERGENCE).name === "No.21 ダイバージェンスヒル" && getCard(DIVERGENCE).type === "nexus", "DIVERGENCEはNo.21 ダイバージェンスヒル")
    assert(getCard(HANGONJU).name === "反魂呪" && getCard(HANGONJU).type === "magic", "HANGONJUは反魂呪")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(CORE_BOOST_MAGIC).type === "magic", "CORE_BOOST_MAGICはマジック")
    assert(getCard(YAZOKU_6).family.includes("夜族") && getCard(YAZOKU_6).cost === 6, "YAZOKU_6はコスト6の夜族")
    assert(getCard(YAZOKU_6B).family.includes("夜族") && getCard(YAZOKU_6B).cost === 6, "YAZOKU_6Bはコスト6の夜族")
    assert(getCard(YAZOKU_1).family.includes("夜族") && getCard(YAZOKU_1).cost === 1, "YAZOKU_1はコスト1の夜族")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
}

console.log("=== F14-1. 動く：相手がコアステップ以外でボイドからコア増加→手札2枚召喚＆合計4個をボイドへ ===")
{
    const s = game("f14-ok")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [BIRANBA, BIRANBA]
    s.players.p2.hand = [CORE_BOOST_MAGIC]
    const oppSp = putSpirit(s, "p2", VANILLA, 3)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `F14-1: コアブーストマジック使用成功 (${String(err)})`)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === BIRANBA).length === 2, "F14-1: 手札のビランバ2枚とも召喚")
    assert(s.players.p1.hand.length === 0, "F14-1: 手札は0枚")
    const remaining = (s.players.p2.field.spirits.includes(oppSp) ? oppSp.cores : 0) + (s.players.p2.field.ultimates.includes(oppUlt) ? oppUlt.cores : 0)
    assert(remaining === 2, `F14-1: 相手のスピリット/アルティメットから合計4個ボイドへ（残り合計2、実際=${remaining}）`)
}

console.log("=== F14-2. 動く（ソウルコアあり）：通常コアのみボイドへ行きソウルコアは残る ===")
{
    const s = game("f14-soul")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [BIRANBA]
    s.players.p2.hand = [CORE_BOOST_MAGIC]
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    placeSoulCoreOn(s, "p2", oppSp)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `F14-2: マジック使用成功 (${String(err)})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BIRANBA), "F14-2: ビランバが召喚された")
    assert(s.players.p2.field.spirits.includes(oppSp) && oppSp.cores === 1 && oppSp.soulCoreOn === true, `F14-2: ソウルコア1個だけ残り消滅しない（cores=${oppSp.cores}）`)
}

console.log("=== F14-3. 動かない：自分が増やした／コアステップ／召喚を断る ===")
{
    const s1 = game("f14-own")
    s1.turnPlayer = "p1"
    s1.phase = "main"
    s1.players.p1.hand = [BIRANBA, CORE_BOOST_MAGIC]
    const oppSp = putSpirit(s1, "p2", VANILLA, 3)
    handleAction(s1, "p1", { type: "castMagic", handIndex: 1, timing: "main" })
    assert(s1.players.p1.field.spirits.length === 0 && oppSp.cores === 3, "F14-3a: 自分が増やしてもビランバは誘発しない")

    const s2 = game("f14-corestep")
    s2.turnPlayer = "p2"
    s2.phase = "start"
    s2.players.p1.hand = [BIRANBA]
    putSpirit(s2, "p2", VANILLA, 3)
    handleAction(s2, "p2", { type: "nextPhase" }) // core
    handleAction(s2, "p2", { type: "nextPhase" }) // draw
    assert(s2.players.p1.field.spirits.length === 0, "F14-3b: コアステップの増加ではビランバは誘発しない")

    const s3 = game("f14-decline", true)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    s3.players.p1.hand = [BIRANBA]
    s3.players.p2.hand = [CORE_BOOST_MAGIC]
    const oppSp3 = putSpirit(s3, "p2", VANILLA, 3)
    handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.pendingChoice?.handFreeSummon?.cardId === BIRANBA, "F14-3c: 対話モードでは召喚確認が出る")
    const errDec = handleAction(s3, "p1", { type: "resolveChoice" })
    assert(errDec === null, `F14-3c: 断る成功 (${String(errDec)})`)
    assert(s3.players.p1.field.spirits.length === 0 && s3.players.p1.hand.includes(BIRANBA) && oppSp3.cores === 3, "F14-3c: 断れば召喚せずコアも動かない")
}

console.log("=== F15-1. 動く（ソウルコアあり）：相手の効果でライフ減少→ネクサスのソウルコアを自スピリットへ移し相手ライフ-1 ===")
{
    const s = game("f15-ok")
    const nex = putNexus(s, "p1", DIVERGENCE, 1)
    placeSoulCoreOn(s, "p1", nex)
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const p2LifeBefore = s.players.p2.life
    const p2ResBefore = s.players.p2.reserve
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["purple"], "magic")
    assert(s.players.p1.life === 4, `F15-1: p1ライフは4（実際=${s.players.p1.life}）`)
    assert(nex.cores === 0 && !nex.soulCoreOn, `F15-1: ネクサスからソウルコアが移動しLv1へ（cores=${nex.cores}）`)
    assert(ally.cores === 2 && ally.soulCoreOn === true, `F15-1: 自スピリットにソウルコアが移った（cores=${ally.cores}）`)
    assert(s.players.p2.life === p2LifeBefore - 1 && s.players.p2.reserve === p2ResBefore + 1, "F15-1: 相手ライフ1個がリザーブへ")
}

console.log("=== F15-2. 動かない：アタック減少／自分のコスト減少／ソウルコア無し／自スピリット無し／断る ===")
{
    const s1 = game("f15-attack")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const nex1 = putNexus(s1, "p1", DIVERGENCE, 1)
    placeSoulCoreOn(s1, "p1", nex1)
    putSpirit(s1, "p1", VANILLA, 1)
    const atk = putSpirit(s1, "p2", VANILLA, 1)
    const p2Life1 = s1.players.p2.life
    handleAction(s1, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "takeLife" })
    assert(s1.players.p1.life === 4 && nex1.soulCoreOn === true && s1.players.p2.life === p2Life1, "F15-2a: アタックによるライフ減少では誘発しない")

    const s2 = game("f15-selfcost")
    const nex2 = putNexus(s2, "p1", DIVERGENCE, 1)
    placeSoulCoreOn(s2, "p1", nex2)
    putSpirit(s2, "p1", VANILLA, 1)
    const p2Life2 = s2.players.p2.life
    resolveAction(s2, "p1", null, { type: "removeCores", side: "own", from: ["life"], to: "trash", target: "self", count: 1 })
    assert(s2.players.p1.life === 4 && nex2.soulCoreOn === true && s2.players.p2.life === p2Life2, "F15-2b: 自分のコストによるライフ減少では誘発しない")

    const s3 = game("f15-nosoul")
    const nex3 = putNexus(s3, "p1", DIVERGENCE, 1) // 通常コアのみ
    putSpirit(s3, "p1", VANILLA, 1)
    const p2Life3 = s3.players.p2.life
    resolveAction(s3, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["purple"], "magic")
    assert(nex3.cores === 1 && s3.players.p2.life === p2Life3, "F15-2c: ソウルコアが無ければ発揮しない")

    const s4 = game("f15-nospirit")
    const nex4 = putNexus(s4, "p1", DIVERGENCE, 1)
    placeSoulCoreOn(s4, "p1", nex4)
    const p2Life4 = s4.players.p2.life
    resolveAction(s4, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["purple"], "magic")
    assert(nex4.soulCoreOn === true && s4.players.p2.life === p2Life4, "F15-2d: 置き先の自スピリットがいなければ発揮しない")

    const s5 = game("f15-decline", true)
    const nex5 = putNexus(s5, "p1", DIVERGENCE, 1)
    placeSoulCoreOn(s5, "p1", nex5)
    putSpirit(s5, "p1", VANILLA, 1)
    const p2Life5 = s5.players.p2.life
    resolveAction(s5, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["purple"], "magic")
    assert(s5.pendingChoice !== null, "F15-2e: 対話モードで任意確認が出る")
    handleAction(s5, "p1", { type: "resolveChoice" })
    assert(nex5.soulCoreOn === true && s5.players.p2.life === p2Life5, "F15-2e: 断ればソウルコアは動かず相手ライフも減らない")
}

console.log("=== F16-1. 動く（ソウルコアあり）：相手ターン＋ソウルコア支払いで夜族1枚＋コスト2以下1枚を同時召喚 ===")
{
    const s = game("f16-both")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [HANGONJU]
    s.players.p1.trashCards = [YAZOKU_6, VANILLA]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `F16-1: 反魂呪使用成功 (${String(err)})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === YAZOKU_6), "F16-1: 夜族が召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "F16-1: コスト2以下が召喚された")
    assert(atk.cores === 1, `F16-1: 召喚時効果（シェイロン）が同時召喚後に解決し相手コアが1に（実際=${atk.cores}）`)
}

console.log("=== F16-2. 動く：両枠該当＋夜族のみの2枚でも最大2体召喚される ===")
{
    const s = game("f16-matching")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [HANGONJU]
    // 両枠該当（コスト1夜族）が先頭、夜族のみ（コスト6夜族）が2番目
    s.players.p1.trashCards = [YAZOKU_1, YAZOKU_6B]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `F16-2: 反魂呪使用成功 (${String(err)})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === YAZOKU_1) && s.players.p1.field.spirits.some((sp) => sp.cardId === YAZOKU_6B), "F16-2: 両枠該当をコスト2以下枠に回して2体とも召喚")

    const sSame = game("f16-same-slot")
    sSame.turnPlayer = "p2"
    sSame.phase = "attack"
    const atkSame = putSpirit(sSame, "p2", VANILLA, 1)
    sSame.players.p1.hand = [HANGONJU]
    // 夜族コスト6が2枚（コスト2以下なし）→ 夜族枠の1体のみ召喚
    sSame.players.p1.trashCards = [YAZOKU_6, YAZOKU_6B]
    sSame.players.p1.soulCore = { zone: "reserve" }
    handleAction(sSame, "p2", { type: "attack", instanceId: atkSame.instanceId })
    const errSame = handleAction(sSame, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(errSame === null, `F16-2b: 夜族2枚でも使用成功 (${String(errSame)})`)
    assert(sSame.players.p1.field.spirits.length === 1, `F16-2b: 同じ枠に2枚あっても1枠1体のみ召喚（実際=${sSame.players.p1.field.spirits.length}）`)
}

console.log("=== F16-3. 動く：夜族なし・コスト2以下のみでも相手ターン＋ソウルコア支払いで使用でき後半だけ召喚 ===")
{
    const s = game("f16-second-only")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [HANGONJU]
    s.players.p1.trashCards = [VANILLA]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `F16-3: 夜族なしでも使用成功 (${String(err)})`)
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.cardId === VANILLA, "F16-3: コスト2以下1体のみ召喚")
}

console.log("=== F16-4. 動かない：自分ターン／ソウルコア未使用／候補なし ===")
{
    const s1 = game("f16-ownturn")
    s1.turnPlayer = "p1"
    s1.phase = "main"
    s1.players.p1.hand = [HANGONJU]
    s1.players.p1.trashCards = [YAZOKU_6, VANILLA]
    s1.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err1 === null, `F16-4a: 自分ターン使用成功 (${String(err1)})`)
    assert(s1.players.p1.field.spirits.length === 1 && s1.players.p1.field.spirits[0]!.cardId === YAZOKU_6, "F16-4a: 自分ターンは夜族1体のみ")

    const s2 = game("f16-nosoulpay")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [HANGONJU]
    s2.players.p1.trashCards = [YAZOKU_6, VANILLA]
    s2.players.p1.soulCore = { zone: "reserve" }
    handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId })
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: false })
    assert(err2 === null, `F16-4b: 通常コア支払い使用成功 (${String(err2)})`)
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.field.spirits[0]!.cardId === YAZOKU_6, "F16-4b: ソウルコア未使用は夜族1体のみ")

    const s3 = game("f16-notarget")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const atk3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [HANGONJU]
    s3.players.p1.trashCards = []
    s3.players.p1.soulCore = { zone: "reserve" }
    handleAction(s3, "p2", { type: "attack", instanceId: atk3.instanceId })
    const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err3 !== null, "F16-4c: どちらの候補も無ければ使用不可")
}

console.log("すべてのチェックに合格しました 🎉（part1419）")
