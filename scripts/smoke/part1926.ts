// smoke パート1926（BS43 u06 青12枚：既存部品での全エントリ発火と条件不成立）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instHasColor } from "../../shared/rules"

const C058 = "BS43-058" // 爆蒼海賊団チャコッペ
const C061 = "BS43-061" // 爆蒼海賊団カバック
const C063 = "BS43-063" // 龍皇海賊団 刀使いのヨシギリ
const C065 = "BS43-065" // 三つ首海賊団シュナウザー
const C066 = "BS43-066" // 三つ首海賊団ポインタス
const C067 = "BS43-067" // ジャイアントヒーロー メタルナックル
const C069 = "BS43-069" // 爆蒼海賊団 一番隊隊長ボボノア
const C070 = "BS43-070" // 海賊船の神皇カラミティ・ボア・シップ
const C088 = "BS43-088" // 海賊たちの楽園
const C089 = "BS43-089" // 出撃！ 爆蒼海賊艦隊
const RV29 = "BS43-RV029" // フォレスト・ゴレム
const RV30 = "BS43-RV030" // フォート・ゴレム

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN_SP = "BS01-053" // リーヴォルフ（緑・コスト2・剣獣）
const UNBLOCK_SP = "BS01-015" // スピノアックス（赤・コスト4・unblockableBy持ち）
const BRAVE_Y = "BS43-076" // 神罰銃ヘヴンズベンジェンス（黄・ブレイヴ・コスト5）
const SILENT = "BS01-144" // サイレントウォール（マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C058).name === "爆蒼海賊団チャコッペ", "BS43-058")
    assert(getCard(C061).name === "爆蒼海賊団カバック", "BS43-061")
    assert(getCard(C063).name === "龍皇海賊団 刀使いのヨシギリ", "BS43-063")
    assert(getCard(C065).name === "三つ首海賊団シュナウザー", "BS43-065")
    assert(getCard(C066).name === "三つ首海賊団ポインタス", "BS43-066")
    assert(getCard(C067).name === "ジャイアントヒーロー メタルナックル", "BS43-067")
    assert(getCard(C069).name === "爆蒼海賊団 一番隊隊長ボボノア", "BS43-069")
    assert(getCard(C070).name === "海賊船の神皇カラミティ・ボア・シップ", "BS43-070")
    assert(getCard(C088).name === "海賊たちの楽園", "BS43-088")
    assert(getCard(C089).name === "出撃！ 爆蒼海賊艦隊", "BS43-089")
    assert(getCard(RV29).name === "フォレスト・ゴレム", "BS43-RV029")
    assert(getCard(RV30).name === "フォート・ゴレム", "BS43-RV030")
    assert(getCard(UNBLOCK_SP).name === "スピノアックス" && getCard(UNBLOCK_SP).cost === 4, "BS01-015")
    assert(getCard(BRAVE_Y).type === "brave" && getCard(BRAVE_Y).cost === 5, "BS43-076")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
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

console.log("=== 1. BS43-058 爆蒼海賊団チャコッペ（消滅/破壊時・最大軽減で爆蒼召喚） ===")
{
    const s = game("c058")
    put(s, "p1", C058, 1)
    s.players.p1.reserve = 2 // コスト3軽減2→支払1＋維持コア1＝2コアで足りる
    s.players.p1.hand = [C061]
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C061), "058-e1: 相手破壊時に最大軽減で爆蒼を召喚")

    const s2 = game("c058-own")
    const me = put(s2, "p1", C058, 1)
    s2.players.p1.hand = [C061]
    destroySpirit(s2, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === C061), "058-e1(動かない): 自分の効果破壊では召喚しない")
}

console.log("=== 2. BS43-061 爆蒼海賊団カバック（アクセル海賊BP+3000＆アタック時1ドロー1破棄） ===")
{
    const s = game("c061")
    const pirate = put(s, "p1", C058, 1) // BP1000
    const nonPirate = put(s, "p1", VANILLA, 1) // BP1000
    s.players.p1.hand = [C061]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-061-e1" })
    assert(effectiveBp(s, "p1", pirate) === 4000, "061-e1: 海賊スピリットがBP+3000")
    assert(effectiveBp(s, "p1", nonPirate) === 1000, "061-e1: 海賊以外は上がらない")
    assert(s.players.p1.tegamoto.includes(C061), "061-e1: 手元に置かれる")

    // e2
    const me = put(s, "p1", C061, 1)
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.trashCards.length >= 1, "061-e2: アタック時1ドロー後1破棄")
}

console.log("=== 3. BS43-063 龍皇海賊団 刀使いのヨシギリ（煌臨・煌臨時破壊コア増・他海賊アタック回復） ===")
{
    const s = game("c063")
    const pirate = put(s, "p1", C058, 2)
    const nonPirate = put(s, "p1", VANILLA, 2)
    const opp = put(s, "p2", VANILLA, 1) // コスト1
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C063]
    enterOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonPirate.instanceId }) !== null, "063-e1(動かない): 海賊以外には煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: pirate.instanceId }) === null, "063-e1: 海賊に煌臨できた")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "063-e2: 煌臨時にコスト5以下を破壊")
    assert(pirate.cores === 3, "063-e2: 破壊することで自身に+1コア")

    // e3: Lv2・他海賊アタックで回復／同名アタックでは回復しない
    const s2 = game("c063-e3")
    const yoshi1 = put(s2, "p1", C063, 2) // Lv2
    const yoshi2 = put(s2, "p1", C063, 1)
    const ally = put(s2, "p1", C058, 1)
    yoshi1.isRested = true
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: yoshi2.instanceId })
    assert(yoshi1.isRested, "063-e3(動かない): 同名の2体目のアタックでは回復しない")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    handleAction(s2, "p1", { type: "attack", instanceId: ally.instanceId })
    assert(!yoshi1.isRested, "063-e3: 他の海賊アタックで回復")
}

console.log("=== 4. BS43-065 三つ首海賊団シュナウザー（異合/剣獣アタック破壊＆連鎖緑・Lv2緑扱い） ===")
{
    const s = game("c065")
    const me = put(s, "p1", C065, 3) // Lv2（緑としても扱う）
    assert(instHasColor(me, "green"), "065-e2: Lv2で緑としても扱う")
    const opp = put(s, "p2", UNBLOCK_SP, 1) // コスト4
    s.phase = "attack"
    const resBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "065-e1: コスト以下の相手を破壊")
    assert(s.players.p1.reserve === resBefore + 1, "065-e1/e2: Lv2自身の緑シンボルで連鎖しリザーブ+1")

    // Lv1かつ緑シンボルなし→連鎖不発
    const s2 = game("c065-lv1")
    const me2 = put(s2, "p1", C065, 1) // Lv1
    put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    const resBefore2 = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p1.reserve === resBefore2, "065-e1(動かない): Lv1緑シンボルなしでは連鎖しない")
}

console.log("=== 5. BS43-066 三つ首海賊団ポインタス（煌臨・召喚/煌臨時手札ブレイヴ破棄＆連鎖緑2） ===")
{
    const s = game("c066-summon")
    put(s, "p1", GREEN_SP, 1)
    put(s, "p1", GREEN_SP, 1) // 緑シンボル2
    s.players.p1.hand = [C066]
    s.players.p2.hand = [VANILLA, BRAVE_Y]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === C066)!
    assert(s.players.p2.trashCards.includes(BRAVE_Y), "066-e2: 召喚時に相手手札のブレイヴ1枚を破棄")
    assert(inst.cores === 3, "066-e2: 緑シンボル2つで連鎖し自身に+2コア")

    // 煌臨時（緑シンボル0で連鎖不発）
    const s2 = game("c066-kourin")
    const base = put(s2, "p1", C061, 2) // 青コスト3
    const low = put(s2, "p1", C058, 2) // 青コスト0
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = [C066]
    s2.players.p2.hand = [BRAVE_Y]
    enterOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "066-e1(動かない): コスト0には煌臨不可")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "066-e1: 青コスト3へ煌臨できた")
    assert(s2.players.p2.trashCards.includes(BRAVE_Y), "066-e3: 煌臨時に相手手札のブレイヴを破棄")
    assert(base.cores === 2, "066-e3(動かない): 緑シンボル不足で連鎖不発")
}

console.log("=== 6. BS43-067 ジャイアントヒーロー メタルナックル（メインアクセル・闘神ライフ減少時10枚破棄） ===")
{
    const s = game("c067")
    const fighter = put(s, "p1", C067, 1) // 闘神
    s.players.p1.hand = [C067]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-067-e1" })
    assert(s.players.p1.tegamoto.includes(C067), "067-e1: メインアクセル後に手元へ")
    s.phase = "attack"
    const oppDeckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: fighter.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.deck.length === oppDeckBefore - 10, "067-e2: 闘神のアタックでライフ減らし相手デッキ10枚破棄")
}

console.log("=== 7. BS43-069 爆蒼海賊団 一番隊隊長ボボノア（Sバースト・爆蒼アタック時3枚破棄アンブロッカブル） ===")
{
    const s = game("c069-burst")
    put(s, "p1", C058, 1)
    const oppCombined = put(s, "p2", UNBLOCK_SP, 1) // コスト4
    combineBrave(s, "p2", oppCombined, BRAVE_Y) // ＋コスト5ブレイヴ＝計9
    const oppCost6 = put(s, "p2", RV30, 1) // コスト6
    placeBurst(s, "p1", C069)
    resolveAction(s, "p2", oppCost6, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCombined.instanceId), "069-e1: ブレイヴのコストを無視してコスト4合体スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppCost6.instanceId), "069-e1(動かない): コスト6は破壊されない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C069), "069-e1: Sバースト後に無償召喚")

    // e2: Lv2 爆蒼アタック時3枚破棄→アクセル持ち破棄でアンブロッカブル
    const s2 = game("c069-e2")
    const bobo = put(s2, "p1", C069, 3) // Lv2
    const blocker = put(s2, "p2", VANILLA, 1)
    s2.players.p2.deck[0] = C061 // アクセル持ちスピリット
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: bobo.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    const blockErr = declareBlock(s2, "p2", blocker.instanceId)
    assert(blockErr !== null, "069-e2: アクセル持ちが破棄されブロックされない")
}

console.log("=== 8. BS43-070 海賊船の神皇カラミティ・ボア・シップ（煌臨・煌臨/アタック時・Lv2破壊/消滅回復） ===")
{
    const s = game("c070")
    const base = put(s, "p1", C063, 3) // 異合コスト4・コア3（Lv2）
    const oppLow = put(s, "p2", VANILLA, 1) // コスト1
    const oppHigh = put(s, "p2", RV30, 1) // コスト6
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C070, C058, C061]
    enterOwnFlash(s)
    // e1 & e2: 煌臨時
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(base.cardId === C070, "070-e1: 異合コスト4へ煌臨")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "070-e2: 最低コストの相手スピリット破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "070-e2: コスト6は残る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C058 || x.cardId === C061), "070-e2: 破壊後に手札の海賊を無償召喚")

    // バトルを終わらせてから e3 & e4: Lv2アタック時に破壊→回復
    for (let i = 0; i < 6 && s.isFlashTiming; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "070-e3: アタック時に最低コスト破壊")
    assert(!base.isRested, "070-e4: Lv2アタック中に相手スピリット破壊で回復")

    // e5: Lv2アタック中に相手スピリット消滅で回復
    const s2 = game("c070-vanish")
    const ship = put(s2, "p1", C070, 3) // Lv2
    const oppV = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: ship.instanceId })
    // 先にアタック時破壊で消えた後に別個体を置いてフラッシュでコア除去消滅させる
    ship.isRested = true
    const oppV2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p1", ship, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, undefined, ["blue"], "spirit")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppV2.instanceId), "070-e5: 相手スピリットが消滅")
    assert(!ship.isRested, "070-e5: Lv2アタック中に相手スピリット消滅で回復")
}

console.log("=== 9. BS43-088 海賊たちの楽園（配置時海賊に+1コア・Lv2ボイドからライフ不可） ===")
{
    const s = game("c088")
    const pirate = put(s, "p1", C058, 1)
    s.players.p1.hand = [C088]
    handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(pirate.cores === 2, "088-e1: 配置時に海賊スピリットにボイドから+1コア")
    const nex = s.players.p1.field.nexuses.find((x) => x.cardId === C088)!
    nex.cores = 1 // Lv2
    refreshLevelAsOverrides(s)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", pirate, { type: "placeCores", from: "void", to: "life", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.life === lifeBefore, "088-e2: Lv2でボイドからライフにコアを増やせない")
}

console.log("=== 10. BS43-089 出撃！ 爆蒼海賊艦隊（爆蒼アタック時BP+5000・Lv2アンブロッカブルからライフ保護） ===")
{
    const s = game("c089")
    const nex = putNexus(s, "p1", C089, 1) // Lv2
    const bakusou = put(s, "p1", C058, 1) // BP1000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: bakusou.instanceId })
    assert(effectiveBp(s, "p1", bakusou) === 6000, "089-e1: 爆蒼アタック時にBP+5000")

    // e2: 相手アタックステップにアンブロッカブル持ちのアタックでライフ減らない
    const s2 = game("c089-e2")
    putNexus(s2, "p2", C089, 1) // p2側Lv2
    const att = put(s2, "p1", UNBLOCK_SP, 1) // unblockableBy持ち
    const normal = put(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    const lifeBefore = s2.players.p2.life
    handleAction(s2, "p1", { type: "attack", instanceId: att.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === lifeBefore, "089-e2: アンブロッカブル持ちのアタックでライフが減らない")
    handleAction(s2, "p1", { type: "attack", instanceId: normal.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === lifeBefore - 1, "089-e2(動かない): 通常スピリットのアタックではライフが減る")
}

console.log("=== 11. BS43-RV029 フォレスト・ゴレム（召喚時コスト4/5破壊＆連鎖緑・Lv2強襲1） ===")
{
    const s = game("rv029")
    put(s, "p1", GREEN_SP, 1) // 緑シンボル1
    const nex = putNexus(s, "p1", C088, 0)
    const opp4a = put(s, "p2", UNBLOCK_SP, 1) // コスト4＋ブレイヴコスト5
    combineBrave(s, "p2", opp4a, BRAVE_Y)
    const opp4b = put(s, "p2", UNBLOCK_SP, 1) // コスト4（2体目）
    const opp5 = put(s, "p2", C066, 1) // コスト5
    s.players.p1.hand = [RV29]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const golem = s.players.p1.field.spirits.find((x) => x.cardId === RV29)!
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "RV029-e1: コスト5を1体破壊")
    assert(s.players.p2.field.spirits.filter((x) => x.cardId === UNBLOCK_SP).length === 1, "RV029-e1: コスト4を1体だけ破壊（ブレイヴコスト無視）")
    assert(golem.cores === 2, "RV029-e1: 緑シンボルありで連鎖し自身に+1コア")

    // e2/e3: Lv2強襲1
    golem.cores = 3
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(!golem.isRested && nex.isRested, "RV029-e2/e3: Lv2強襲1でネクサス疲労し回復")
}

console.log("=== 12. BS43-RV030 フォート・ゴレム（ネクサス時コスト4・強襲1・Lv2破壊時ネクサス破棄残し） ===")
{
    const s = game("rv030")
    assert(effectiveCost(s, "p1", getCard(RV30)) === 6, "RV030-e1(動かない): ネクサスなしではコスト6")
    const nex = putNexus(s, "p1", C088, 0)
    assert(effectiveCost(s, "p1", getCard(RV30)) === 3, "RV030-e1: ネクサスありで手札のコスト4化（青軽減1で実効3）")

    const fort = put(s, "p1", RV30, 1) // Lv1
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: fort.instanceId })
    assert(!fort.isRested && nex.isRested, "RV030-e2/e3: Lv1強襲1でネクサス疲労し回復")

    // e4: Lv2相手破壊時に手札ネクサス破棄で疲労状態で残る
    fort.cores = 4 // Lv2
    fort.isRested = false
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [C088]
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === fort.instanceId) && fort.isRested, "RV030-e4: 手札ネクサス破棄で疲労状態で場に残る")
    assert(s.players.p1.trashCards.includes(C088), "RV030-e4: 手札のネクサスが破棄された")
}

console.log("すべてのチェックに合格しました 🎉（part1926）")
