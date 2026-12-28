// smoke パート2155（BSC34-X05・BSC35-007：F3435-11 場マジックへの《煌臨》、F3435-12 手札/煌臨元の楽族マジック無償使用、F3435-15 相手手札ランダム→デッキ上。docs/design/BSC3435_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { kourinCheck, kourinCheckCard } from "../../shared/rules/kourin"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { magicFreeUseSurcharge } from "../../shared/cost"
import { destroySpirit } from "../../server/src/logic/removal"

const APHRO = "BSC34-X05" // 神華龍皇ジークフリード・アプロダイティ（黄・スピリット・コスト6）
const FLAM = "BSC35-007" // ［スターフェスの四魔女］フラム・サンドリア（黄・スピリット・コスト4）
const IRIS = "BS48-094" // アイリスフィールド（黄・マジック・コスト5・楽族・場の効果あり・フラッシュで場置き）
const MAIKA = "BS48-RV011" // 舞華ドロー（黄・マジック・コスト3・楽族・フラッシュで場置き）
const CLOVER = "BS48-093" // クローバーフィールド（黄・マジック・コスト4・楽族）
const AZALEA = "BS48-049" // 神華の妖精アザレア（黄・スピリット・コスト3・楽族）
const LOW_YELLOW_MAGIC = "BS02-104" // アディショナルカラー（黄・マジック・コスト2・非楽族）
const GREEN_MAGIC = "BS48-090" // ニクスバーク（緑・マジック・コスト4・非楽族）
const GREAT_WALL = "BS02-105" // グレートウォール（黄・マジック・コスト3・メイン＆フラッシュ両方あり）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・マジック・コスト4・非楽族）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(APHRO).name === "神華龍皇ジークフリード・アプロダイティ" && getCard(APHRO).type === "spirit" && getCard(APHRO).cost === 6, "APHROはBSC34-X05")
    assert(getCard(FLAM).name === "［スターフェスの四魔女］フラム・サンドリア" && getCard(FLAM).type === "spirit" && getCard(FLAM).cost === 4, "FLAMはBSC35-007")
    assert(getCard(IRIS).name === "アイリスフィールド" && getCard(IRIS).type === "magic" && getCard(IRIS).cost === 5, "IRISはBS48-094")
    assert(getCard(MAIKA).name === "舞華ドロー" && getCard(MAIKA).type === "magic" && getCard(MAIKA).cost === 3, "MAIKAはBS48-RV011")
    assert(getCard(CLOVER).name === "クローバーフィールド" && getCard(CLOVER).type === "magic" && getCard(CLOVER).cost === 4, "CLOVERはBS48-093")
    assert(getCard(AZALEA).name === "神華の妖精アザレア" && getCard(AZALEA).type === "spirit" && getCard(AZALEA).cost === 3, "AZALEAはBS48-049")
    assert(getCard(LOW_YELLOW_MAGIC).name === "アディショナルカラー" && getCard(LOW_YELLOW_MAGIC).type === "magic" && getCard(LOW_YELLOW_MAGIC).cost === 2, "LOW_YELLOW_MAGICはBS02-104")
    assert(getCard(GREEN_MAGIC).name === "ニクスバーク" && getCard(GREEN_MAGIC).type === "magic" && getCard(GREEN_MAGIC).cost === 4, "GREEN_MAGICはBS48-090")
    assert(getCard(GREAT_WALL).name === "グレートウォール" && getCard(GREAT_WALL).type === "magic" && getCard(GREAT_WALL).cost === 3, "GREAT_WALLはBS02-105")
    assert(getCard(DREAM_RIBBON).name === "ドリームリボン" && getCard(DREAM_RIBBON).type === "magic", "DREAM_RIBBONはBS01-146")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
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

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F3435-11 動く場面: 黄・コスト3以上の場マジックにリザーブのコアを置いて《煌臨》でき、場マジックの効果は止まる ===")
{
    const s = game("f11-ok")
    const fm = putFieldMagic(s, "p1", IRIS)
    const rakuzoku = putSpirit(s, "p1", AZALEA, 1)
    // 煌臨前：アタック中の楽族スピリットがいるとき、アイリスフィールドの場の効果（黄以外のマジック+1コスト）が効く
    s.battle = { attackerInstanceId: rakuzoku.instanceId, blockerInstanceId: null, directed: false }
    assert(magicFreeUseSurcharge(s, "p2", getCard(GREEN_MAGIC)) === 1, "煌臨前は場マジックの場の効果が効いている")
    s.battle = null

    s.players.p1.hand = [APHRO]
    const chk = kourinCheck(s, "p1", 0)
    assert(typeof chk !== "string" && chk.candidates.some((c) => c.instanceId === fm.instanceId), "kourinCheck の候補に場のマジックが入る")
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.kind === "kourin"), "handUsageOptions にも kourin が出る")

    const reserveBefore = s.players.p1.reserve
    const res = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: fm.instanceId })
    assert(res === null, `場のマジックへの《煌臨》が成功する (${res})`)
    assert(s.players.p1.field.magics.length === 0, "元の場マジックは field.magics から抜ける")
    const stacked = s.players.p1.field.spirits.find((sp) => sp.instanceId === fm.instanceId)
    assert(stacked !== undefined && stacked.cardId === APHRO, "同じ instanceId のスピリットとして field.spirits に移る")
    assert(stacked!.kourinOrigins?.[0] === IRIS, "煌臨元カードにアイリスフィールドが入る")
    assert(stacked!.cores === 1, "非対話ではリザーブから1個置かれる")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュに置かれる")
    assert(s.players.p1.reserve === reserveBefore - 2, "リザーブから置く分1個＋ソウルコア1個の計2個減る")

    // Q12349：煌臨元になったマジックカードの場の効果は発揮しない
    s.battle = { attackerInstanceId: rakuzoku.instanceId, blockerInstanceId: null, directed: false }
    assert(magicFreeUseSurcharge(s, "p2", getCard(GREEN_MAGIC)) === 0, "煌臨元になった場マジックの効果は発揮しなくなる（Q12349）")
}

console.log("=== 2. F3435-11 対話あり: 場マジックに置くリザーブのコア数を stepper で選んで再開できる ===")
{
    const s = game("f11-interactive", true)
    const fm = putFieldMagic(s, "p1", IRIS)
    s.players.p1.hand = [APHRO]
    s.players.p1.reserve = 5
    const res = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: fm.instanceId })
    assert(res === null && s.pendingChoice !== null, `対話ありでコア数選択の pendingChoice が出る (${res})`)
    assert(s.pendingChoice!.stepper === true && (s.pendingChoice!.options?.includes("3個") ?? false), "stepper で 1個〜5個を選べる")

    const res2 = handleAction(s, "p1", { type: "resolveChoice", option: "3個" })
    assert(res2 === null && s.pendingChoice === null, `3個を選んで再開し完了する (${res2})`)
    const stacked = s.players.p1.field.spirits.find((sp) => sp.instanceId === fm.instanceId)
    assert(stacked !== undefined && stacked.cardId === APHRO && stacked.cores === 3, "選んだ3個が置かれて《煌臨》する")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュに置かれる")
    assert(s.players.p1.reserve === 1, "リザーブ5個から置く3個＋ソウルコア1個が減り残り1個")
}

console.log("=== 3. F3435-11 通常《煌臨》（BSC34-X05-e1）: 黄・コスト3以上のスピリットに重ねられる ===")
{
    const s = game("f11-normal-spirit")
    const sp = putSpirit(s, "p1", AZALEA, 2)
    s.players.p1.hand = [APHRO]
    const res = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId })
    assert(res === null && sp.cardId === APHRO && sp.kourinOrigins?.[0] === AZALEA, `通常のスピリットへも《煌臨》できる (${res})`)
}

console.log("=== 4. F3435-11 動かない場面: 条件不一致（コスト不足/色違い）・リザーブ0・手元から・ソウルコアがトラッシュ ===")
{
    // 4a: 黄だがコスト2以下（片方だけ満たす）
    const s1 = game("f11-fail-cost")
    const lowYellow = putFieldMagic(s1, "p1", LOW_YELLOW_MAGIC)
    s1.players.p1.hand = [APHRO]
    const c1 = kourinCheck(s1, "p1", 0, lowYellow.instanceId)
    assert(typeof c1 === "string", "黄でもコスト2以下の場マジックには《煌臨》できない")

    // 4b: コスト3以上だが緑（片方だけ満たす）
    const s2 = game("f11-fail-color")
    const green = putFieldMagic(s2, "p1", GREEN_MAGIC)
    s2.players.p1.hand = [APHRO]
    const c2 = kourinCheck(s2, "p1", 0, green.instanceId)
    assert(typeof c2 === "string", "コスト3以上でも黄以外の場マジックには《煌臨》できない")

    // 4c: リザーブ0個（ソウルコアは場のスピリット上）
    const s3 = game("f11-fail-reserve0")
    const fm3 = putFieldMagic(s3, "p1", IRIS)
    const sp3 = putSpirit(s3, "p1", VANILLA, 2)
    s3.players.p1.reserve = 0
    s3.players.p1.soulCore = { zone: "instance", instanceId: sp3.instanceId }
    s3.players.p1.hand = [APHRO]
    const c3 = kourinCheck(s3, "p1", 0, fm3.instanceId)
    assert(typeof c3 === "string", "リザーブが0個のときは場マジックに《煌臨》できない")

    // 4d: 手元からは場マジックに《煌臨》できない（Q12348）
    const s4 = game("f11-fail-tegamoto")
    const fm4 = putFieldMagic(s4, "p1", IRIS)
    s4.players.p1.tegamoto = [APHRO]
    const c4 = kourinCheckCard(s4, "p1", APHRO, { from: "tegamoto", soul: "asPrinted", condition: "asPrinted", timing: "byEffect" }, fm4.instanceId)
    assert(typeof c4 === "string", "手元からは場マジックに《煌臨》できない（Q12348）")

    // 4e: ソウルコアがトラッシュにあるときは《煌臨》できない（Q12348）
    const s5 = game("f11-fail-soul-trash")
    const fm5 = putFieldMagic(s5, "p1", IRIS)
    s5.players.p1.soulCore = { zone: "trash" }
    s5.players.p1.hand = [APHRO]
    const c5 = kourinCheck(s5, "p1", 0, fm5.instanceId)
    assert(typeof c5 === "string", "ソウルコアがトラッシュにあれば場マジックに《煌臨》できない（Q12348）")
}

console.log("=== 5. F3435-12 動く場面: アタック時に煌臨元の楽族マジックを無償使用→場マジック3枚になり相手ライフ-1、煌臨元に戻らない ===")
{
    const s = game("f12-origin-life")
    s.phase = "attack"
    const aphro = putSpirit(s, "p1", APHRO, 1)
    aphro.kourinOrigins = [IRIS]
    putFieldMagic(s, "p1", CLOVER)
    putFieldMagic(s, "p1", MAIKA)
    s.players.p1.hand = []
    const oppLifeBefore = s.players.p2.life
    const oppReserveBefore = s.players.p2.reserve

    const res = handleAction(s, "p1", { type: "attack", instanceId: aphro.instanceId })
    assert(res === null, `アタック宣言が成功する (${res})`)
    assert(aphro.kourinOrigins!.length === 0, "使用した煌臨元マジックは煌臨元に戻らない（Q12352）")
    assert(s.players.p1.field.magics.length === 3, "使用したアイリスフィールドが場に置かれて場マジック3枚になる（Q12353）")
    assert(s.players.p2.life === oppLifeBefore - 1 && s.players.p2.reserve === oppReserveBefore + 1, "場マジック3枚以上で相手のライフ1個がリザーブに置かれる")
}

console.log("=== 6. F3435-12 対話あり: 手札/煌臨元とメイン/フラッシュ効果の選択（バトル中でもメイン効果を選べる） ===")
{
    // 6a: BSC34-X05 で手札と煌臨元の両方から選んで使用
    const s = game("f12-interactive-hand-origin", true)
    s.phase = "attack"
    const aphro = putSpirit(s, "p1", APHRO, 1)
    aphro.kourinOrigins = [IRIS]
    s.players.p1.hand = [MAIKA]
    putFieldMagic(s, "p1", CLOVER)
    putFieldMagic(s, "p1", CLOVER)
    const oppLifeBefore = s.players.p2.life

    const res = handleAction(s, "p1", { type: "attack", instanceId: aphro.instanceId })
    assert(res === null && s.pendingChoice !== null, `任意確認の選択待ちが出る (${res})`)
    const resConfirm = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(resConfirm === null && s.pendingChoice !== null, `使用するマジックの選択待ちが出る (${resConfirm})`)
    const opts = s.pendingChoice!.options ?? []
    assert(opts.some((o) => o.startsWith("手札：舞華ドロー（フラッシュ効果）")), `手札の楽族マジックが（フラッシュ効果）で候補に出る (${opts.join(", ")})`)
    assert(opts.some((o) => o.startsWith("煌臨元：アイリスフィールド（フラッシュ効果）")), `煌臨元の楽族マジックが（フラッシュ効果）で候補に出る (${opts.join(", ")})`)

    const resPick = handleAction(s, "p1", { type: "resolveChoice", option: "煌臨元：アイリスフィールド（フラッシュ効果）" })
    assert(resPick === null && s.pendingChoice === null, `煌臨元のアイリスフィールドを選んで解決完了 (${resPick})`)
    assert(aphro.kourinOrigins!.length === 0, "煌臨元から抜けて戻らない")
    assert(s.players.p2.life === oppLifeBefore - 1, "場マジック3枚で相手ライフが1減る")

    // 6b: バトル中でもメイン/フラッシュ両方持つマジックのメイン効果を選択して使用できる
    const s2 = game("f12-main-or-flash", true)
    s2.phase = "attack"
    const self2 = putSpirit(s2, "p1", APHRO, 1)
    s2.battle = { attackerInstanceId: self2.instanceId, blockerInstanceId: null, directed: false }
    s2.players.p1.hand = [GREAT_WALL]
    resolveAction(s2, "p1", self2, {
        type: "magicFreeUseFromHandOrTegamoto",
        handOnly: true,
        alsoKourinOrigins: true,
        chooseTiming: "mainOrFlash",
    })
    assert(s2.pendingChoice !== null, "メイン/フラッシュ両持ちで2択が出る")
    const opts2 = s2.pendingChoice!.options ?? []
    assert(opts2.includes("手札：グレートウォール（メイン効果）") && opts2.includes("手札：グレートウォール（フラッシュ効果）"), "バトル中でもメイン効果とフラッシュ効果の両方が候補に出る")
    const resMain = handleAction(s2, "p1", { type: "resolveChoice", option: "手札：グレートウォール（メイン効果）" })
    assert(resMain === null && s2.pendingChoice === null, `メイン効果を選んで解決完了 (${resMain})`)
    assert(s2.players.p1.turnVirtualInstances.some((v) => v.cardId === GREAT_WALL), "グレートウォールのメイン効果（lendSelfThisTurn）が発揮されている")
}

console.log("=== 7. F3435-12 動かない場面: 任意を断る／対象マジック無し／場マジック2枚以下（煌臨元は数えない） ===")
{
    // 7a: 任意確認を断る（場マジック3枚あってもライフは減らない）
    const s1 = game("f12-decline", true)
    s1.phase = "attack"
    const aphro1 = putSpirit(s1, "p1", APHRO, 1)
    aphro1.kourinOrigins = [IRIS]
    putFieldMagic(s1, "p1", CLOVER)
    putFieldMagic(s1, "p1", CLOVER)
    putFieldMagic(s1, "p1", CLOVER)
    const life1 = s1.players.p2.life
    handleAction(s1, "p1", { type: "attack", instanceId: aphro1.instanceId })
    assert(s1.pendingChoice !== null, "任意確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice" })
    assert(aphro1.kourinOrigins!.length === 1 && s1.players.p2.life === life1, "断ればマジックを使わずライフも減らない")

    // 7b: 系統：「楽族」以外のマジックしか無い（場マジック3枚あっても使用できないのでライフは減らない）
    const s2 = game("f12-no-rakuzoku")
    s2.phase = "attack"
    const aphro2 = putSpirit(s2, "p1", APHRO, 1)
    aphro2.kourinOrigins = [DREAM_RIBBON]
    s2.players.p1.hand = [DREAM_RIBBON]
    putFieldMagic(s2, "p1", CLOVER)
    putFieldMagic(s2, "p1", CLOVER)
    putFieldMagic(s2, "p1", CLOVER)
    const life2 = s2.players.p2.life
    handleAction(s2, "p1", { type: "attack", instanceId: aphro2.instanceId })
    assert(s2.players.p1.hand.length === 1 && aphro2.kourinOrigins!.length === 1 && s2.players.p2.life === life2, "楽族マジックが無ければ使用せずライフも減らない")

    // 7c: 解決後の場マジックが2枚以下（煌臨元にマジックがもう1枚あっても数えない：Q12353）
    const s3 = game("f12-only-2-magics")
    s3.phase = "attack"
    const aphro3 = putSpirit(s3, "p1", APHRO, 1)
    aphro3.kourinOrigins = [IRIS, CLOVER]
    putFieldMagic(s3, "p1", CLOVER)
    const life3 = s3.players.p2.life
    handleAction(s3, "p1", { type: "attack", instanceId: aphro3.instanceId })
    assert(s3.players.p1.field.magics.length === 2, "場マジックは2枚（煌臨元の残り1枚は場マジックではない）")
    assert(s3.players.p2.life === life3, "場マジック2枚以下ならライフは減らない（Q12353）")
}

console.log("=== 8. F3435-15 動く場面: 相手の手札5枚以上で召喚時、ランダムに1枚がデッキの上に戻り内容は見えない ===")
{
    const s = game("f15-ok", true)
    const oppHand = [VANILLA, AZALEA, IRIS, CLOVER, MAIKA]
    s.players.p2.hand = [...oppHand]
    const deckLenBefore = s.players.p2.deck.length
    s.players.p1.hand = [FLAM]
    const logLenBefore = s.log.length

    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(res === null && s.pendingChoice === null, `対話ありでも選択待ちは出ずにランダムで戻る (${res})`)
    assert(s.players.p2.hand.length === 4, "相手の手札が5枚→4枚に減る")
    assert(s.players.p2.deck.length === deckLenBefore + 1, "相手のデッキが1枚増える")
    const topCard = s.players.p2.deck[0]!
    assert(oppHand.includes(topCard) && !s.players.p2.hand.includes(topCard), "手札から抜けた1枚が相手のデッキの一番上に置かれている")

    // GameView とログに内容が出ていないことを確認
    const viewP1 = viewFor(s, { kind: "player", pid: "p1" })
    assert(viewP1.players.p2.hand === null && viewP1.players.p2.handCount === 4, "GameView で相手の手札内容は隠れている")
    assert(viewP1.players.p2.deckTopFaceUpCardId === undefined, "GameView で相手のデッキの上の内容は隠れている")
    const newLogs = s.log.slice(logLenBefore).join("\n")
    assert(newLogs.includes("内容を見ないでデッキの上に戻した") && !newLogs.includes(getCard(topCard).name), "ログにも戻したカード名が出ない")
}

console.log("=== 9. F3435-15 動かない場面: 相手の手札4枚以下では戻さない ===")
{
    const s = game("f15-fail-4cards")
    s.players.p2.hand = [VANILLA, AZALEA, IRIS, CLOVER]
    const deckLenBefore = s.players.p2.deck.length
    s.players.p1.hand = [FLAM]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.hand.length === 4 && s.players.p2.deck.length === deckLenBefore, "相手の手札4枚以下では何も戻らない")
}

console.log("=== 10. BSC35-007-e2 【ソロパート】: Lv2以上＆ソウルコアありで「フラム・サンドリア」が相手の効果で破壊されない（片方欠けで破壊される） ===")
{
    // 10a: Lv2 かつ ソウルコアあり → 破壊されない
    const s1 = game("solo-ok")
    const flam1 = putSpirit(s1, "p1", FLAM, 2)
    s1.players.p1.soulCore = { zone: "instance", instanceId: flam1.instanceId }
    refreshLevelAsOverrides(s1)
    destroySpirit(s1, "p1", flam1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === flam1.instanceId), "Lv2＆ソウルコアありで相手の効果で破壊されない")

    // 10b: Lv2 だが ソウルコアがリザーブ（片方だけ満たす）→ 破壊される
    const s2 = game("solo-no-soul")
    const flam2 = putSpirit(s2, "p1", FLAM, 2)
    s2.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s2)
    destroySpirit(s2, "p1", flam2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === flam2.instanceId), "ソウルコアが無ければ破壊される")

    // 10c: ソウルコアあり だが Lv1（片方だけ満たす）→ 破壊される
    const s3 = game("solo-lv1")
    const flam3 = putSpirit(s3, "p1", FLAM, 1)
    s3.players.p1.soulCore = { zone: "instance", instanceId: flam3.instanceId }
    refreshLevelAsOverrides(s3)
    destroySpirit(s3, "p1", flam3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === flam3.instanceId), "Lv1ならソウルコアがあっても破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part2155）")
