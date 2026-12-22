// smoke パート1817（#1719 の5件＋BS19-113：払うもの・上げ幅をプレイヤーが選ぶ。選ぶ余地が無ければ聞かない）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { decideAiAction } from "../../server/src/ai/index"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const AWAKEN_SP = "BS01-013" // タウロスナイト（赤・コスト4・【覚醒】・Lv1/2/3）
const BRAVE = "BS17-057" // ギョクジーグ（ブレイヴ・Lv1維持1）
const MIKAFAEL = "BS08-X33" // 堕天使ミカファール（黄・アタック時トラッシュの黄マジック使用）
const YELLOW_MAGIC = "BS02-104" // アディショナルカラー（黄・コスト2・軽減黄2）
const REGENESIS = "X13-12" // 裁きの神剣リ・ジェネシス（赤・summonExtraDiscard: spirit 1枚）
const NORG_DENS = "BS13-047" // 深海大帝ノーグ・デンス（召喚時 blockCost: discardMagic 1枚）
const DOUBLE_BICEPS = "BS19-113" // ダブルバイセップス（青・Lvを2つまで上のものとして扱う）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLA確認")
    assert(getCard(AWAKEN_SP).name === "タウロスナイト" && getCard(AWAKEN_SP).levels.length === 3, "AWAKEN_SP確認")
    assert(getCard(BRAVE).name === "ギョクジーグ" && getCard(BRAVE).type === "brave", "BRAVE確認")
    assert(getCard(MIKAFAEL).name === "堕天使ミカファール", "MIKAFAEL確認")
    assert(getCard(YELLOW_MAGIC).name === "アディショナルカラー" && getCard(YELLOW_MAGIC).colors.includes("yellow"), "YELLOW_MAGIC確認")
    assert(getCard(REGENESIS).name === "裁きの神剣リ・ジェネシス", "REGENESIS確認")
    assert(getCard(NORG_DENS).name === "深海大帝ノーグ・デンス", "NORG_DENS確認")
    assert(getCard(DOUBLE_BICEPS).name === "ダブルバイセップス", "DOUBLE_BICEPS確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function soulOf(s: GameState, pid: PlayerId = "p1") {
    return s.players[pid].soulCore
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, hostCores = 2) {
    const host = put(s, pid, hostCardId, hostCores)
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

console.log("=== 1. ブレイヴの分離・残す：[ソウルコア]を選べる／[ソウルコア]込みでしか払えない盤面で進む ===")
{
    // 1a. 任意分離で placeSoulCoreFromReserve: true を選ぶ → [ソウルコア]がブレイヴ上に置かれる
    const s1 = game("brave-detach-soul", true)
    const { brave } = putCombined(s1, "p1", VANILLA, BRAVE, 2)
    s1.players.p1.reserve = 2
    s1.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s1, "p1", { type: "detachBrave", braveInstanceId: brave.instanceId, placeSoulCoreFromReserve: true })
    assert(err1 === null, `任意分離([ソウルコア]選択)が成功する: ${err1}`)
    const sc1 = soulOf(s1)
    assert(sc1?.zone === "instance" && sc1.instanceId === brave.instanceId, "分離したブレイヴに[ソウルコア]が置かれる")
    assert(s1.players.p1.reserve === 1, "リザーブの通常コア1個が残る")

    // 1b. 任意分離で placeSoulCoreFromReserve: false を選ぶ → 通常コアが置かれ[ソウルコア]はリザーブに残る
    const s2 = game("brave-detach-normal", true)
    const { brave: b2 } = putCombined(s2, "p1", VANILLA, BRAVE, 2)
    s2.players.p1.reserve = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    const err2 = handleAction(s2, "p1", { type: "detachBrave", braveInstanceId: b2.instanceId, placeSoulCoreFromReserve: false })
    assert(err2 === null, `任意分離(通常コア選択)が成功する: ${err2}`)
    assert(soulOf(s2)?.zone === "reserve", "[ソウルコア]はリザーブに残る")
    assert(s2.players.p1.reserve === 1, "リザーブが1減る")

    // 1c. [ソウルコア]込みでしか払えない盤面（リザーブ=[ソウルコア]1個のみ）で任意分離が最後まで進む
    const s3 = game("brave-detach-only-soul", true)
    const { brave: b3 } = putCombined(s3, "p1", VANILLA, BRAVE, 1)
    s3.players.p1.reserve = 1
    s3.players.p1.soulCore = { zone: "reserve" }
    const err3 = handleAction(s3, "p1", { type: "detachBrave", braveInstanceId: b3.instanceId, placeSoulCoreFromReserve: true })
    assert(err3 === null, `[ソウルコア]のみ盤面で任意分離が通る: ${err3}`)
    const sc3 = soulOf(s3)
    assert(sc3?.zone === "instance" && sc3.instanceId === b3.instanceId, "[ソウルコア]がブレイヴ上に移動")
    assert(s3.players.p1.reserve === 0, "リザーブが0になる")

    // 1d. 場を離れるときにブレイヴを残す：[ソウルコア]込みでしか払えない盤面で最後まで進む
    const s4 = game("brave-keep-only-soul", true)
    const { host: h4, brave: b4 } = putCombined(s4, "p1", VANILLA, BRAVE, 1)
    s4.players.p1.reserve = 1
    s4.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s4, "p1", h4.instanceId)
    assert(s4.pendingChoice?.braveKeep !== undefined, "ブレイヴを残す選択待ちが立つ")
    const keepOpt = s4.pendingChoice!.options![0]!
    const err4 = handleAction(s4, "p1", { type: "resolveChoice", option: keepOpt, placeSoulCoreFromReserve: true })
    assert(err4 === null, `[ソウルコア]のみ盤面でブレイヴを残す確定が通る: ${err4}`)
    assert(s4.pendingChoice === null, "選択待ちが解消して先へ進む")
    assert(s4.players.p1.field.spirits.some((sp) => sp.instanceId === b4.instanceId), "ブレイヴがスピリット状態で場に残る")
    const sc4 = soulOf(s4)
    assert(sc4?.zone === "instance" && sc4.instanceId === b4.instanceId, "[ソウルコア]がブレイヴ上に置かれる")

    // 1e. 選ぶ余地が無いとき（[ソウルコア]がトラッシュで通常コアのみ）：省略してもそのまま進む
    const s5 = game("brave-detach-no-choice", true)
    const { brave: b5 } = putCombined(s5, "p1", VANILLA, BRAVE, 2)
    s5.players.p1.reserve = 2
    s5.players.p1.soulCore = { zone: "trash" }
    const err5 = handleAction(s5, "p1", { type: "detachBrave", braveInstanceId: b5.instanceId })
    assert(err5 === null, `選ぶ余地が無い任意分離が通る: ${err5}`)
    assert(s5.pendingChoice === null, "余計な選択待ちは出ない")
}

console.log("=== 2. 効果でマジックを使う支払い（BS08-X33）：[ソウルコア]を選べる ===")
{
    // 2a. リザーブに[ソウルコア]と通常コアがあり、paySoulCoreFromReserve: true で払う
    const s1 = game("effect-cast-soul", true)
    const mika = put(s1, "p1", MIKAFAEL, 2) // Lv2: アタック時トラッシュの黄マジックを使用できる
    s1.players.p1.trashCards = [YELLOW_MAGIC] // コスト2・黄軽減2 → ミカファール1シンボルでコスト1
    s1.players.p1.reserve = 2
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.phase = "attack"
    const errAtk = handleAction(s1, "p1", { type: "attack", instanceId: mika.instanceId })
    assert(errAtk === null, `ミカファールのアタックが通る: ${errAtk}`)
    assert(s1.pendingChoice?.kind === "card" && s1.pendingChoice.cardZone === "trash", "トラッシュのマジック選択待ちが立つ")
    const errPick = handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0, paySoulCoreFromReserve: true })
    assert(errPick === null, `[ソウルコア]払いで効果マジック使用が通る: ${errPick}`)
    assert(soulOf(s1)?.zone === "trash", "[ソウルコア]がトラッシュへ移動した")

    // 2b. 通常コアのみで払う（paySoulCoreFromReserve なし）→ [ソウルコア]はリザーブに残る
    const s2 = game("effect-cast-normal", true)
    const mika2 = put(s2, "p1", MIKAFAEL, 2)
    s2.players.p1.trashCards = [YELLOW_MAGIC]
    s2.players.p1.reserve = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mika2.instanceId })
    const errPick2 = handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(errPick2 === null, `通常コア払いで効果マジック使用が通る: ${errPick2}`)
    assert(soulOf(s2)?.zone === "reserve", "[ソウルコア]はリザーブに残る")
}

console.log("=== 3. 【覚醒】：移動元に[ソウルコア]と通常コアの両方があるとき選べる ===")
{
    const setupAwaken = (seed: string, srcCores: number, soulOnSrc: boolean) => {
        const s = game(seed, true)
        const target = put(s, "p1", AWAKEN_SP, 1)
        const src = put(s, "p1", VANILLA, srcCores)
        s.players.p1.soulCore = soulOnSrc ? { zone: "instance", instanceId: src.instanceId } : { zone: "trash" }
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: target.instanceId })
        // アタック後のフラッシュ優先権は防御側(p2)→パスで攻撃側(p1)へ
        handleAction(s, "p2", { type: "pass" })
        return { s, target, src }
    }

    // 3a. 両方あるとき includeSoulCore: true → [ソウルコア]が移動する
    const { s: s1, target: t1, src: src1 } = setupAwaken("awaken-soul", 2, true)
    const err1 = handleAction(s1, "p1", { type: "awaken", instanceId: t1.instanceId, fromInstanceId: src1.instanceId, count: 1, includeSoulCore: true })
    assert(err1 === null, `覚醒(includeSoulCore:true)が通る: ${err1}`)
    assert(s1.players.p1.soulCore?.zone === "instance" && s1.players.p1.soulCore.instanceId === t1.instanceId, "[ソウルコア]が覚醒先へ移動")

    // 3b. 両方あるとき includeSoulCore: false → 通常コアが移動し[ソウルコア]は残る
    const { s: s2, target: t2, src: src2 } = setupAwaken("awaken-normal", 2, true)
    const err2 = handleAction(s2, "p1", { type: "awaken", instanceId: t2.instanceId, fromInstanceId: src2.instanceId, count: 1, includeSoulCore: false })
    assert(err2 === null, `覚醒(includeSoulCore:false)が通る: ${err2}`)
    assert(s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === src2.instanceId, "[ソウルコア]は移動元に残る")

    // 3c. [ソウルコア]1個だけ（選ぶ余地なし）→ includeSoulCore 省略でそのまま移動
    const { s: s3, target: t3, src: src3 } = setupAwaken("awaken-only-soul", 1, true)
    const err3 = handleAction(s3, "p1", { type: "awaken", instanceId: t3.instanceId, fromInstanceId: src3.instanceId, count: 1 })
    assert(err3 === null, `選ぶ余地が無い覚醒が通る: ${err3}`)
    assert(s3.players.p1.soulCore?.zone === "instance" && s3.players.p1.soulCore.instanceId === t3.instanceId, "[ソウルコア]が移動")
    assert(s3.pendingChoice === null, "選択待ちは出ない")

    // 3d. 自動経路（includeSoulCore 省略、両方あり）→ 従来どおり通常コア優先で変わらない
    const { s: s4, target: t4, src: src4 } = setupAwaken("awaken-auto", 2, true)
    const err4 = handleAction(s4, "p1", { type: "awaken", instanceId: t4.instanceId, fromInstanceId: src4.instanceId, count: 1 })
    assert(err4 === null, `覚醒(省略・自動経路)が通る: ${err4}`)
    assert(s4.players.p1.soulCore?.zone === "instance" && s4.players.p1.soulCore.instanceId === src4.instanceId, "自動経路では従来どおり通常コア優先")
}

console.log("=== 4. 召喚の追加コスト（X13-12）：破棄する手札を選べる／1枚なら聞かない ===")
{
    // 4a. 候補が2枚あり extraDiscardHandIndices で2枚目を選ぶ → 選んだカードが破棄される
    const s1 = game("extra-discard-pick", true)
    s1.players.p1.hand = [REGENESIS, VANILLA, AWAKEN_SP]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, extraDiscardHandIndices: [2] })
    assert(err1 === null, `X13-12の召喚(手札2番破棄)が通る: ${err1}`)
    assert(s1.players.p1.trashCards.includes(AWAKEN_SP), "選んだタウロスナイトが破棄された")
    assert(s1.players.p1.hand.includes(VANILLA), "選んでいないロクケラトプスは手札に残る")

    // 4b. 候補が1枚しか無い（選ぶ余地なし）→ extraDiscardHandIndices 省略で即召喚・選択待ちなし
    const s2 = game("extra-discard-no-choice", true)
    s2.players.p1.hand = [REGENESIS, VANILLA]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `X13-12の召喚(候補1枚・省略)が通る: ${err2}`)
    assert(s2.players.p1.trashCards.includes(VANILLA), "唯一のスピリットが破棄された")
    assert(s2.pendingChoice === null, "選択待ちは出ない")
}

console.log("=== 5. ブロックの追加コスト（discardMagic）：破棄する手札を選べる／1枚なら聞かない／AIが答えられる ===")
{
    const setupBlockDiscard = (seed: string, defHand: string[]) => {
        const s = game(seed, true)
        const atk = put(s, "p1", NORG_DENS, 2)
        // BS13-047 の召喚時効果と同等の blockCost(discardMagic) を付与
        s.timedEffects.push({
            sourceCardId: NORG_DENS,
            ownerPid: "p1",
            target: { kind: "instance", instanceId: atk.instanceId },
            until: "turn",
            content: [{ type: "blockCost", cost: "discardMagic", count: 1 }],
        })
        const blk = put(s, "p2", VANILLA, 1)
        s.players.p2.hand = [...defHand]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        return { s, atk, blk }
    }

    // 5a. 防御側手札にマジックが2枚ある → ブロック宣言で選択待ちが立ち、選んだ1枚が破棄される
    const { s: s1, blk: b1 } = setupBlockDiscard("block-discard-pick", [YELLOW_MAGIC, DOUBLE_BICEPS])
    const err1 = handleAction(s1, "p2", { type: "block", instanceId: b1.instanceId })
    assert(err1 === null, `ブロック宣言が通る: ${err1}`)
    assert(s1.pendingChoice?.blockDiscardPick !== undefined && s1.pendingChoice.kind === "card", "破棄する手札の選択待ちが立つ")
    assert(s1.pendingChoice!.cardIndices?.length === 2, "候補はマジック2枚")
    const errPick = handleAction(s1, "p2", { type: "resolveChoice", cardIndex: 1 })
    assert(errPick === null, `2枚目のマジック選択が通る: ${errPick}`)
    assert(s1.pendingChoice === null, "選択待ちが解消")
    assert(s1.players.p2.trashCards.includes(DOUBLE_BICEPS), "選んだダブルバイセップスが破棄された")
    assert(s1.players.p2.hand.includes(YELLOW_MAGIC), "選んでいないアディショナルカラーは手札に残る")
    assert(s1.battle?.blockerInstanceId === b1.instanceId, "ブロックが成立した")

    // 5b. 防御側手札にマジックが1枚だけ（選ぶ余地なし）→ 聞かずに即破棄してブロック成立
    const { s: s2, blk: b2 } = setupBlockDiscard("block-discard-no-choice", [YELLOW_MAGIC, VANILLA])
    const err2 = handleAction(s2, "p2", { type: "block", instanceId: b2.instanceId })
    assert(err2 === null, `候補1枚のブロック宣言が通る: ${err2}`)
    assert(s2.pendingChoice === null, "選ぶ余地が無いので選択待ちは出ない")
    assert(s2.players.p2.trashCards.includes(YELLOW_MAGIC), "唯一のマジックが破棄された")
    assert(s2.battle?.blockerInstanceId === b2.instanceId, "そのままブロック成立")

    // 5c. AI が blockDiscardPick の選択待ちに答えられる
    const { s: s3, blk: b3 } = setupBlockDiscard("block-discard-ai", [YELLOW_MAGIC, DOUBLE_BICEPS])
    handleAction(s3, "p2", { type: "block", instanceId: b3.instanceId })
    assert(s3.pendingChoice?.blockDiscardPick !== undefined, "AI用の選択待ちが立つ")
    const aiMove = decideAiAction(s3, "p2")
    assert(aiMove !== null && aiMove.action.type === "resolveChoice", "AIがresolveChoiceを返す")
    const errAi = handleAction(s3, "p2", aiMove!.action)
    assert(errAi === null && s3.pendingChoice === null && s3.battle?.blockerInstanceId === b3.instanceId, `AIの回答でブロックが成立する: ${errAi}`)
}

console.log("=== 6. BS19-113（ダブルバイセップス）：上げ幅1か2を選べる／1つしか上げられなければ聞かない ===")
{
    // 6a. Lv1（最高Lv3）に使用 → 1つ上げる（Lv2）を選んだら Lv2 になる
    const s1 = game("bs19-113-up1", true)
    const sp1 = put(s1, "p1", AWAKEN_SP, 1) // Lv1 (max Lv3)
    s1.players.p1.hand = [DOUBLE_BICEPS]
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp1.instanceId })
    assert(err1 === null, `BS19-113使用が通る: ${err1}`)
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.options?.length === 2, "1つ上げる／2つ上げるの選択待ちが立つ")
    const errOpt1 = handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(errOpt1 === null, `1つ上げるの選択が通る: ${errOpt1}`)
    assert(currentLevel(sp1).level === 2, `1つ上げるを選んだのでLv2（実際: Lv${currentLevel(sp1).level}）`)

    // 6b. Lv1（最高Lv3）に使用 → 2つ上げる（Lv3）を選んだら Lv3 になる
    const s2 = game("bs19-113-up2", true)
    const sp2 = put(s2, "p1", AWAKEN_SP, 1)
    s2.players.p1.hand = [DOUBLE_BICEPS]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp2.instanceId })
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length === 2, "選択肢が2つ")
    const errOpt2 = handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    assert(errOpt2 === null, `2つ上げるの選択が通る: ${errOpt2}`)
    assert(currentLevel(sp2).level === 3, `2つ上げるを選んだのでLv3（実際: Lv${currentLevel(sp2).level}）`)

    // 6c. Lv2（最高Lv3：上げられる幅が1つだけ）→ 聞かずにそのまま Lv3 になる
    const s3 = game("bs19-113-no-choice", true)
    const sp3 = put(s3, "p1", AWAKEN_SP, 3) // Lv2 (cores: 3)
    s3.players.p1.hand = [DOUBLE_BICEPS]
    const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp3.instanceId })
    assert(err3 === null, `上げ幅1つだけのBS19-113が通る: ${err3}`)
    assert(s3.pendingChoice === null, "上げられる幅が1つしかないので選択待ちは出ない")
    assert(currentLevel(sp3).level === 3, `そのままLv3になる（実際: Lv${currentLevel(sp3).level}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1817）")
