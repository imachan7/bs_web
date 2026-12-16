// smoke パート1519（BSC20_24 u34：F45 AuraCounter ownFieldMagics／F46 costMod 加算 lentOnly＋zones＋手元 origin:"tegamoto"、および全5枚の疎通）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const STAGE = "BSC23-048" // 夜想のトワイライトゴシックステージ（黄・ネクサス・コスト3）
const MIRACLE = "BSC23-049" // 溢れる奇跡（黄・マジック・コスト3・歌）
const NEVER = "BSC23-050" // ネバーアゲイン もう一度（黄・マジック・コスト3・歌）
const KNEEL = "BSC23-051" // 跪いて エブリワン（黄・マジック・コスト4・歌）
const SENRAN = "BSC23-052" // 戦乱魂歌（黄・マジック・コスト6・歌）

const TG_DIVA = "BSC18-027" // ［黒曜石の乙女］ネイ・ランテイル（黄・コスト6・詩姫・トワイライトゴシック・Lv1 BP5000）
const OTHER_DIVA = "BSC18-001" // ［オレンジスマイル］ラン・ブレイセア（黄・コスト3・詩姫・別チーム）
const NON_DIVA = "BS01-002" // ロクケラトプス（赤・コスト1・非詩姫）
const COST4_SPIRIT = "BS01-016" // コスト4以上のスピリット
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）
const NON_SONG = "BS01-117" // ダブルドロー（赤・マジック・非歌）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STAGE).name === "夜想のトワイライトゴシックステージ" && getCard(STAGE).type === "nexus", "BSC23-048はネクサス")
    assert(getCard(MIRACLE).name === "溢れる奇跡" && getCard(MIRACLE).type === "magic", "BSC23-049はマジック")
    assert(getCard(NEVER).name === "ネバーアゲイン もう一度" && getCard(NEVER).type === "magic", "BSC23-050はマジック")
    assert(getCard(KNEEL).name === "跪いて エブリワン" && getCard(KNEEL).type === "magic", "BSC23-051はマジック")
    assert(getCard(SENRAN).name === "戦乱魂歌" && getCard(SENRAN).type === "magic", "BSC23-052はマジック")
    assert(getCard(TG_DIVA).team?.includes("トワイライトゴシック") === true && getCard(TG_DIVA).family.includes("詩姫"), "BSC18-027はトワイライトゴシック詩姫")
    assert(getCard(OTHER_DIVA).family.includes("詩姫") && !getCard(OTHER_DIVA).team?.includes("トワイライトゴシック"), "BSC18-001は別チーム詩姫")
    assert(getCard(NON_DIVA).cost === 1 && !getCard(NON_DIVA).family.includes("詩姫"), "BS01-002は非詩姫コスト1")
    assert(getCard(COST4_SPIRIT).type === "spirit" && getCard(COST4_SPIRIT).cost >= 4, "BS01-016はコスト4以上のスピリット")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "BS24-058はコスト4アルティメット")
    assert(getCard(NON_SONG).type === "magic" && !(getCard(NON_SONG).typeTags ?? []).includes("歌"), "BS01-117は非歌マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => NON_DIVA)
    s.players.p2.deck = Array.from({ length: 40 }, () => NON_DIVA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    handleAction(s, s.priorityPlayer, { type: "pass" })
    handleAction(s, s.priorityPlayer, { type: "pass" })
}

console.log("=== 1. F45（BSC23-048-2）：AuraCounter ownFieldMagics ===")
{
    const s = game("f45-bp")
    const stage = putNexus(s, "p1", STAGE, 1) // Lv2
    const tg = putSpirit(s, "p1", TG_DIVA, 1) // 素BP 5000
    const other = putSpirit(s, "p1", OTHER_DIVA, 1)
    const ult = putUltimate(s, "p1", ULT4, 1) // 素BP 6000
    const baseOther = effectiveBp(s, "p1", other)

    // 動かない：フィールドに歌が無い（手札・トラッシュ・相手フィールドの歌は数えない）
    s.players.p1.hand.push(MIRACLE)
    s.players.p1.trashCards.push(NEVER)
    putFieldMagic(s, "p2", KNEEL)
    putFieldMagic(s, "p1", NON_SONG)
    assert(effectiveBp(s, "p1", tg) === 5000, "自分フィールドに歌が無ければBPは上がらない")

    // 動く：自分フィールドに歌2枚 → BP+4000（9000）
    putFieldMagic(s, "p1", MIRACLE)
    putFieldMagic(s, "p1", NEVER)
    assert(effectiveBp(s, "p1", tg) === 9000, "Lv2で自分フィールドの歌2枚によりトワイライトゴシックがBP+4000")
    assert(effectiveBp(s, "p1", other) === baseOther, "別チームのスピリットには効かない")
    assert(effectiveBp(s, "p1", ult) === 6000, "自分のアルティメットには効かない")

    // 追従：1枚減ると BP+2000（7000）
    s.players.p1.field.magics.pop()
    assert(effectiveBp(s, "p1", tg) === 7000, "歌が1枚に減るとBP+2000に追従")

    // 動かない：Lv1（コア0）では上がらない
    stage.cores = 0
    assert(effectiveBp(s, "p1", tg) === 5000, "Lv1ではBPは上がらない")
}

console.log("=== 2. F46（BSC23-049-1）：costMod 加算 lentOnly＋zones＋手元 origin:'tegamoto' ===")
{
    // 2a. 動く（対話あり・ソウルコア支払い・手札/手元とも-1・手元から実召喚・後から入った詩姫にも効く）
    const s = game("f46-work", true)
    s.phase = "main"
    s.players.p1.hand = [MIRACLE, OTHER_DIVA, NON_DIVA]
    s.players.p1.tegamoto = [OTHER_DIVA]
    s.players.p2.hand = [OTHER_DIVA]
    s.players.p2.tegamoto = [OTHER_DIVA]
    s.players.p1.deck = [TG_DIVA, ...s.players.p1.deck]

    // 軽減シンボル無し盤面なので OTHER_DIVA（素コスト3）は使用前コスト3
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, undefined) === 3, "使用前：手札の詩姫はコスト3")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, "tegamoto") === 3, "使用前：手元の詩姫はコスト3")

    // ソウルコアで支払って使用 → 1ドロー（TG_DIVA）→ フィールド配置の選択で「置く」を選ぶ
    const r1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(r1 === null, `溢れる奇跡をソウルコア払いで使用できる（err=${r1}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "フィールドに置くかの確認が出る")
    const r2 = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(r2 === null, `フィールドに置くを選べる（err=${r2}）`)
    assert(s.players.p1.field.magics.some((m) => m.cardId === MIRACLE), "溢れる奇跡がフィールドに置かれた")
    assert(s.players.p1.hand.includes(TG_DIVA), "1枚ドローして後から手札に入った詩姫がある")

    // 軽減なし（フィールドのマジックはシンボルなし）でコスト-1
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, undefined) === 2, "手札の詩姫がコスト-1（3→2）")
    assert(effectiveCost(s, "p1", getCard(TG_DIVA), false, [], false, true, false, undefined) === 5, "後から手札に入った詩姫もコスト-1（6→5）")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, "tegamoto") === 2, "手元の詩姫もコスト-1（3→2）")

    // 動かない軸：トラッシュ・デッキ・非詩姫・相手
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, false, false, "trash") === 3, "トラッシュからの詩姫には効かない")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, false, false, "deck") === 3, "デッキからの詩姫には効かない")
    assert(effectiveCost(s, "p1", getCard(NON_DIVA), false, [], false, true, false, undefined) === 1, "非詩姫スピリットには効かない")
    assert(effectiveCost(s, "p2", getCard(OTHER_DIVA), false, [], false, true, false, undefined) === 3, "相手の手札の詩姫には効かない")
    assert(effectiveCost(s, "p2", getCard(OTHER_DIVA), false, [], false, true, false, "tegamoto") === 3, "相手の手元の詩姫には効かない")

    // 実際にリザーブ3コア（コスト2＋維持コア1）だけで手元から召喚できることを検証
    s.players.p1.reserve = 3
    const rSummon = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, level: 1 })
    assert(rSummon === null, `コスト-1された手元の詩姫を計3コア（コスト2＋Lv1維持1）で召喚できる（err=${rSummon}）`)
    assert(s.players.p1.reserve === 0, "支払い後のリザーブが0")

    // 次ターン：フィールドに溢れる奇跡が残っていても lentOnly により効かない（軽減シンボルの影響を省くため場のスピリットを空にする）
    endTurn(s)
    endTurn(s)
    s.players.p1.field.spirits = []
    assert(s.players.p1.field.magics.some((m) => m.cardId === MIRACLE), "次ターンもフィールドに溢れる奇跡が残っている")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, undefined) === 3, "次ターンは手札の詩姫のコストが戻る（lentOnly）")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, "tegamoto") === 3, "次ターンは手元の詩姫のコストが戻る（lentOnly）")
}

{
    // 2b. 動かない：ソウルコアで支払わなければコストは下がらない
    const s = game("f46-no-soul")
    s.phase = "main"
    s.players.p1.hand = [MIRACLE, OTHER_DIVA]
    s.players.p1.tegamoto = [OTHER_DIVA]
    const r = handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: false })
    assert(r === null, `通常コアのみで溢れる奇跡を使用できる（err=${r}）`)
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, undefined) === 3, "ソウルコア無しなら手札の詩姫は下がらない")
    assert(effectiveCost(s, "p1", getCard(OTHER_DIVA), false, [], false, true, false, "tegamoto") === 3, "ソウルコア無しなら手元の詩姫は下がらない")
}

console.log("=== 3. 既存器カード疎通（BSC23-048-1・050・051・052） ===")
{
    // 3a. BSC23-048-1：ドローステップ置換（同名2枚でも1回だけ）／断れば通常ドロー
    const s = game("048-draw-replace", true)
    putNexus(s, "p1", STAGE, 0)
    putNexus(s, "p1", STAGE, 0)
    putFieldMagic(s, "p1", MIRACLE)
    s.players.p1.hand = []
    s.turnPlayer = "p2"
    endTurn(s) // p1 のターン開始 → ドローステップ置換の確認が出る
    assert(s.pendingChoice !== null, "ドローステップに置換確認が出る")
    const rYes = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(rYes === null, `置換を選べる（err=${rYes}）`)
    if (s.pendingChoice !== null && s.pendingChoice.kind === "card") {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "戻す歌マジックを選べる")
    }
    assert(s.pendingChoice === null, "同名2枚あっても重複しない（uniqueByName）")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === MIRACLE, "フィールドの歌マジックを手札に戻し通常ドローはしない")
}

{
    // 3b. BSC23-050-1：ソウルコア払いで詩姫疲労ブロック＋BP+3000＋フィールド配置／ソウルコア無しはBP+3000しない
    const s = game("050-soul")
    s.phase = "main"
    const diva = putSpirit(s, "p1", OTHER_DIVA, 1)
    diva.isRested = true
    const beforeBp = effectiveBp(s, "p1", diva)
    s.players.p1.hand = [NEVER]
    const r = handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(r === null, `ネバーアゲイン もう一度をソウルコア払いで使用できる（err=${r}）`)
    assert(effectiveBp(s, "p1", diva) === beforeBp + 3000, "ソウルコア払いでBP+3000される")
    assert(s.players.p1.field.magics.some((m) => m.cardId === NEVER), "フィールドに置かれた")

    const s2 = game("050-nosoul")
    s2.phase = "main"
    const diva2 = putSpirit(s2, "p1", OTHER_DIVA, 1)
    const beforeBp2 = effectiveBp(s2, "p1", diva2)
    s2.players.p1.hand = [NEVER]
    const r2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: false })
    assert(r2 === null, `通常コア払いで使用できる（err=${r2}）`)
    assert(effectiveBp(s2, "p1", diva2) === beforeBp2, "ソウルコア無しならBP+3000しない")
}

{
    // 3c. BSC23-051-1：コスト4以上の相手スピリットのアタックでライフが減らない／コスト3以下・アルティメットは減る
    const s = game("051-guard")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const big = putSpirit(s, "p2", COST4_SPIRIT, 1)
    const small = putSpirit(s, "p2", NON_DIVA, 1)
    const ult = putUltimate(s, "p2", ULT4, 1)
    s.players.p1.hand = [KNEEL]
    s.players.p1.life = 5

    // まずコスト4以上の相手スピリットがアタック → フラッシュで跪いて エブリワン使用 → ライフ減少しない
    assert(handleAction(s, "p2", { type: "attack", instanceId: big.instanceId }) === null, "コスト4スピリットがアタック")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュで跪いて エブリワンを使用")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 5, "コスト4以上の相手スピリットのアタックではライフが減らない")

    // コスト3以下の相手スピリットのアタックではライフが減る
    assert(handleAction(s, "p2", { type: "attack", instanceId: small.instanceId }) === null, "コスト1スピリットがアタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, "コスト3以下の相手スピリットのアタックではライフが減る")

    // アルティメットのアタックではライフが減る
    assert(handleAction(s, "p2", { type: "attack", instanceId: ult.instanceId }) === null, "コスト4アルティメットがアタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 3, "アルティメットのアタックではライフが減る")
}

{
    // 3d. BSC23-052-1・2：Sバーストでライフ+1（ソウルコアがトラッシュでも通常コア）＋相手歌マジック破棄＋フラッシュで相手アルティメットBP-10000破壊
    const s = game("052-burst")
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.life = 4
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    placeBurst(s, "p1", SENRAN)
    putFieldMagic(s, "p2", MIRACLE)
    const atk = putSpirit(s, "p2", NON_DIVA, 1)
    const oppUlt = putUltimate(s, "p2", ULT4, 1) // BP 6000
    s.players.p1.reserve = 10

    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受けてSバースト発動")
    assert(s.players.p1.life === 4, "ライフ減少(4→3)後のSバーストでボイドから1個置きライフが4に戻る")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュのまま（ライフには通常コアを置く）")
    assert(s.players.p2.field.magics.length === 0 && s.players.p2.trashCards.includes(MIRACLE), "相手フィールドの歌マジック1枚を破棄")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "フラッシュ効果で相手アルティメットをBP-10000しBP0破壊")
    assert(s.players.p1.field.magics.some((m) => m.cardId === SENRAN), "戦乱魂歌が自分のフィールドに置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part1519）")
