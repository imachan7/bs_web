// smoke パート1647（BS35 u01：F1 blockedByDirectedTarget onBattleEnd／F2 combineOwnBrave braveFromLastTarget+hostFilter+recordTargets／F3 placeCores spread+lastPlacedOnSelf）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RAPIDO = "BS35-009" // 爆走ラピード（赤・スピリット・コスト6）
const REKKA = "BS35-087" // 烈火槍激破（赤・マジック・コスト6）
const BUGEISHA = "BS35-X01" // 魂皆伝ブゲイシャー・ドラゴン（赤・スピリット・コスト7・武竜）
const RINDOU = "BS35-002" // 魂剣竜リンドウ（赤・スピリット・コスト2・武竜）
const SAMURAI = "BS35-008" // 魂侍龍サムライ・ドラゴン・ヘヴン（赤・スピリット・コスト5・武竜・非主君）
const SHUKUN = "BS31-X01" // 戦国龍ソウルドラゴン（赤・スピリット・コスト7・主君/武竜）
const KENJIN = "BS19-X07" // 黒蟲の妖刀ウスバカゲロウ（緑・ブレイヴ・コスト5・剣刃・合体条件コスト5以上）
const NEXUS = "BS01-099" // 百識の谷（赤・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAPIDO).name === "爆走ラピード" && getCard(RAPIDO).type === "spirit", "BS35-009は爆走ラピード")
    assert(getCard(REKKA).name === "烈火槍激破" && getCard(REKKA).type === "magic", "BS35-087は烈火槍激破")
    assert(getCard(BUGEISHA).name === "魂皆伝ブゲイシャー・ドラゴン" && getCard(BUGEISHA).family.includes("武竜"), "BS35-X01は武竜")
    assert(getCard(RINDOU).name === "魂剣竜リンドウ" && getCard(RINDOU).family.includes("武竜"), "BS35-002は武竜")
    assert(getCard(SAMURAI).name === "魂侍龍サムライ・ドラゴン・ヘヴン" && !getCard(SAMURAI).family.includes("主君") && getCard(SAMURAI).cost >= 5, "BS35-008はコスト5の非主君")
    assert(getCard(SHUKUN).name === "戦国龍ソウルドラゴン" && getCard(SHUKUN).family.includes("主君") && getCard(SHUKUN).cost >= 5, "BS31-X01は主君コスト7")
    assert(getCard(KENJIN).name === "黒蟲の妖刀ウスバカゲロウ" && getCard(KENJIN).type === "brave" && getCard(KENJIN).family.includes("剣刃"), "BS19-X07は剣刃ブレイヴ")
    assert(getCard(NEXUS).name === "百識の谷" && getCard(NEXUS).type === "nexus", "BS01-099はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && !s.pendingChoice && guard++ < 10) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. F1 爆走ラピード（動く：指定アタック→ブロック→バトル終了時に相手ライフ-1） ===")
{
    const s = game("f1-direct-block")
    const atk = putSpirit(s, "p1", RAPIDO, 1) // Lv1 BP5000
    const def = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP2000
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const err = handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId })
    assert(err === null, `指定アタック成功: ${String(err)}`)
    closeFlash(s) // フラッシュ①終了 → 指定ブロック確定 → フラッシュ②
    closeFlash(s) // フラッシュ②終了 → BP比較・破壊・バトル終了時
    assert(s.players.p2.life === 4, `指定アタックでブロックされたバトル終了時に相手ライフ-1（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.field.spirits.length === 0, "ブロッカーはBP比較で破壊済み")
}

console.log("=== 2. F1 爆走ラピード（動く：指定ブロック後にブロッカーが場を離れてもバトル終了時に相手ライフ-1・Q5772） ===")
{
    const s = game("f1-blocker-left")
    const atk = putSpirit(s, "p1", RAPIDO, 1)
    const def = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: def.instanceId })
    // 指定アタック成立時点で指定ブロックが確定し、フラッシュタイミングが開いている
    assert(s.battle?.blockerInstanceId === def.instanceId, "指定ブロック成立")
    // フラッシュ中にブロッカーを破壊して場を離れさせる
    destroySpirit(s, "p2", def.instanceId)
    closeFlash(s) // フラッシュ終了 → ブロッカー不在のバトル終了
    assert(s.players.p2.life === 4, `ブロッカー離脱後のバトル終了でも相手ライフ-1（実際: ${s.players.p2.life}）`)
}

console.log("=== 3. F1 爆走ラピード（動かない：通常アタックでブロックされたバトル終了時は減らない・Q5773） ===")
{
    const s = game("f1-normal-block")
    const atk = putSpirit(s, "p1", RAPIDO, 1)
    const def = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s) // フラッシュ①終了 → ブロック宣言待ち
    const bErr = handleAction(s, "p2", { type: "block", instanceId: def.instanceId })
    assert(bErr === null, `通常ブロック成功: ${String(bErr)}`)
    closeFlash(s) // フラッシュ②終了 → バトル解決・終了
    assert(s.players.p2.life === 5, `通常アタックのブロックでは相手ライフは減らない（実際: ${s.players.p2.life}）`)
}

console.log("=== 4. F2 烈火槍激破（動く：対話あり・回復状態の剣刃ブレイヴ→主君へ合体→トラッシュ全コア(ソウルコア含む)置き） ===")
{
    const s = game("f2-work", true)
    const shukun = putSpirit(s, "p1", SHUKUN, 1)
    const brave = putSpirit(s, "p1", KENJIN, 1)
    brave.isRested = false // 回復状態でも対象に取れる（Q25478）
    s.players.p1.hand = [REKKA]
    s.players.p1.trashCores = 3
    s.players.p1.soulCore = { zone: "trash" }
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    // アタック宣言してフラッシュタイミングへ
    handleAction(s, "p1", { type: "attack", instanceId: shukun.instanceId })
    // 優先権を p1 へ
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `アタックステップのフラッシュで使用成功: ${String(err)}`)
    assert(s.pendingChoice !== null, "対話ありで剣刃ブレイヴの回復選択待ちが出る")
    const pickErr = handleAction(s, "p1", { type: "resolveChoice", instanceId: brave.instanceId })
    assert(pickErr === null, `剣刃ブレイヴ選択成功: ${String(pickErr)}`)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "「合体させることで」は別の選択なので、するかを聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice === null, "主君1体なので合体先は自動で決まり、コア置きまで完了")
    assert((shukun.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "剣刃ブレイヴが主君に合体した")
    assert(s.players.p1.trashCores === 0, `トラッシュのコアがすべて移った（残り: ${s.players.p1.trashCores}）`)
    assert(shukun.cores === 1 + 1 + 8, `合体スピリットのコア＝元1＋ブレイヴ1＋トラッシュ8(元3+支払5)（実際: ${shukun.cores}）`)
    const sc = s.players.p1.soulCore as GameState["players"]["p1"]["soulCore"]
    assert(sc?.zone === "instance" && sc.instanceId === shukun.instanceId, "トラッシュのソウルコアも合体スピリットに移った")
}

console.log("=== 5. F2 烈火槍激破（動かない：メインステップでは使えない） ===")
{
    const s = game("f2-main-forbidden")
    putSpirit(s, "p1", SHUKUN, 1)
    putSpirit(s, "p1", KENJIN, 1)
    s.players.p1.hand = [REKKA]
    s.players.p1.trashCores = 2
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "メインステップでは烈火槍激破を使用できない")
}

console.log("=== 6. F2 烈火槍激破（動かない：主君以外のスピリットには合体できずコアも置かれない） ===")
{
    const s = game("f2-non-shukun")
    const nonShukun = putSpirit(s, "p1", SAMURAI, 1) // コスト5だが主君ではない
    const brave = putSpirit(s, "p1", KENJIN, 1)
    brave.isRested = true
    s.players.p1.hand = [REKKA]
    s.players.p1.trashCores = 2
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: nonShukun.instanceId })
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `使用自体は成功: ${String(err)}`)
    assert(!brave.isRested, "剣刃ブレイヴの回復は解決する")
    assert((nonShukun.braveRefs ?? []).length === 0, "主君ではないスピリットには合体しない")
    assert(s.players.p1.trashCores === 7, `合体できないのでトラッシュのコアは置かれない（元2+支払5=7、実際: ${s.players.p1.trashCores}）`)
}

console.log("=== 7. F2 烈火槍激破（動かない：対話ありで回復を選ばなければ合体もコア置きも起きない） ===")
{
    const s = game("f2-skip-refresh", true)
    const shukun = putSpirit(s, "p1", SHUKUN, 1)
    const brave = putSpirit(s, "p1", KENJIN, 1)
    brave.isRested = true
    s.players.p1.hand = [REKKA]
    s.players.p1.trashCores = 2
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: shukun.instanceId })
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice !== null, "回復選択待ちが出る")
    const skipErr = handleAction(s, "p1", { type: "resolveChoice" })
    assert(skipErr === null, `回復をスキップ: ${String(skipErr)}`)
    assert(brave.isRested === true, "回復を断ったので疲労のまま")
    assert((shukun.braveRefs ?? []).length === 0, "回復を断ったので合体しない")
    assert(s.players.p1.trashCores === 7, `回復を断ったのでトラッシュのコアも置かれない（元2+支払5=7、実際: ${s.players.p1.trashCores}）`)
}

console.log("=== 8. F3 魂皆伝ブゲイシャー・ドラゴン（動く：対話あり・自身と別の武竜に振り分け(ソウルコア含む)→相手ネクサス破壊） ===")
{
    const s = game("f3-placed-on-self", true)
    const bugeisha = putSpirit(s, "p1", BUGEISHA, 1)
    const rindou = putSpirit(s, "p1", RINDOU, 1)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.trashCores = 2
    s.players.p1.soulCore = { zone: "trash" } // 通常1＋ソウルコア1
    handleAction(s, "p1", { type: "nextPhase" }) // attack step 開始 → X01-e1 発火
    assert(s.pendingChoice !== null, "1個目の置き先選択待ちが出る")
    // 1個目を自身（ブゲイシャー）へ、ソウルコアを含める
    handleAction(s, "p1", { type: "resolveChoice", instanceId: bugeisha.instanceId })
    assert(s.pendingChoice?.kind === "option", "ソウルコアを含めるか聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" })
    assert(s.pendingChoice !== null, "2個目の置き先選択待ちが出る")
    // 2個目を別の武竜（リンドウ）へ
    handleAction(s, "p1", { type: "resolveChoice", instanceId: rindou.instanceId })
    assert(bugeisha.cores === 2 && bugeisha.soulCoreOn === true, `ブゲイシャーにソウルコアが置かれた（cores=${bugeisha.cores}）`)
    assert(rindou.cores === 2, `リンドウにも1個置かれた（cores=${rindou.cores}）`)
    assert(s.players.p1.trashCores === 0, "トラッシュのコアをすべて振り分けた")
    assert(s.players.p2.field.nexuses.length === 0, `自身にコアを置いたので相手ネクサス1つを破壊した（残り: ${s.players.p2.field.nexuses.length}）`)
}

console.log("=== 9. F3 魂皆伝ブゲイシャー・ドラゴン（動かない：対話あり・別の武竜だけに置き自身に置かなければ相手ネクサスは破壊されない） ===")
{
    const s = game("f3-not-on-self", true)
    const bugeisha = putSpirit(s, "p1", BUGEISHA, 1)
    const rindou = putSpirit(s, "p1", RINDOU, 1)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.trashCores = 2
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice !== null, "1個目の置き先選択待ちが出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: rindou.instanceId })
    assert(s.pendingChoice !== null, "2個目の置き先選択待ちが出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: rindou.instanceId })
    assert(bugeisha.cores === 1, "ブゲイシャー自身には置いていない")
    assert(rindou.cores === 3, `リンドウに2個置かれた（cores=${rindou.cores}）`)
    assert(s.players.p2.field.nexuses.length === 1, `自身に置いていないので相手ネクサスは破壊されない（残り: ${s.players.p2.field.nexuses.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1647）")
