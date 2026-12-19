// smoke パート1669（BS36 u06：N2 相手リザーブ支払い・F7 同時破壊バースト・F8 自身バーストセット pay・F9 デッキ内コスト置換・N4 カード種類宣言＋両トラッシュ除外）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"
import { braveCombineCandidates } from "../../shared/summon"
import { handUsageOptions } from "../../shared/rules/handUsage"

const WHITE_RIDER = "BS36-016" // 戊の四騎龍ホワイトライダー（紫・スピリット・コスト5・死竜）
const INUWASHER = "BS36-026" // 丁騎士長イヌワッシャー（緑・スピリット・コスト6）
const NIJIROU = "BS36-027" // はぐれ忍者ニジロウ（緑・スピリット・コスト6）
const HARKILY = "BS36-028" // 蜂人ハーキリー・B（緑・スピリット・コスト7・デッキでコスト3）
const SONIC_WASP = "BS36-X03" // 辛速の勇者ソニックワスプ・A（緑・スピリット・コスト3・神速）
const SKULL_DRAGON = "BS36-017" // スカルドラゴン（紫・スピリット・コスト6・死竜）
const UROVORIAS = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・スピリット・コスト7・神皇/死竜）
const FLAME_BARRICADE = "BS36-072" // フレイムバリケード（赤・マジック・コスト3）
const FIRE_MAJIN = "BS36-057" // 火魔神（赤・ブレイヴ・シンボル無し）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WHITE_RIDER).name === "戊の四騎龍ホワイトライダー" && getCard(WHITE_RIDER).cost === 5, "BS36-016")
    assert(getCard(INUWASHER).name === "丁騎士長イヌワッシャー" && getCard(INUWASHER).cost === 6, "BS36-026")
    assert(getCard(NIJIROU).name === "はぐれ忍者ニジロウ" && getCard(NIJIROU).cost === 6, "BS36-027")
    assert(getCard(HARKILY).name === "蜂人ハーキリー・B" && getCard(HARKILY).cost === 7, "BS36-028")
    assert(getCard(SONIC_WASP).name === "辛速の勇者ソニックワスプ・A" && getCard(SONIC_WASP).cost === 3, "BS36-X03")
    assert(getCard(SKULL_DRAGON).name === "スカルドラゴン" && getCard(SKULL_DRAGON).family.includes("死竜"), "BS36-017は死竜")
    assert(getCard(UROVORIAS).name === "辰の十二神皇ウロヴォリアス" && getCard(UROVORIAS).family.includes("神皇"), "BS36-X02は神皇")
    assert(getCard(FLAME_BARRICADE).name === "フレイムバリケード" && getCard(FLAME_BARRICADE).type === "magic", "BS36-072はマジック")
    assert(getCard(FIRE_MAJIN).name === "火魔神" && getCard(FIRE_MAJIN).symbol.length === 0, "BS36-057はシンボル無しブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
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

console.log("=== 1. N2（BS36-016-2）: 相手リザーブ通常コアとの混在支払い（Q5891・Q5892） ===")
{
    // 動く：Lv2（2コア）で死竜スピリット（スカルドラゴン・コスト6・紫軽減1で実効5）を召喚。相手リザーブから3、自分から2+維持1を支払う
    const s = game("n2-mix")
    put(s, "p1", WHITE_RIDER, 2)
    s.players.p1.hand = [SKULL_DRAGON]
    s.players.p1.reserve = 3 // コスト残り2 + 維持1
    s.players.p2.reserve = 4
    s.players.p2.trashCores = 0
    const opts = handUsageOptions(s, "p1", 0, "hand")
    assert(opts.some((o) => o.kind === "summon" && o.usable), "handUsageOptions が相手リザーブ込みで召喚可と判定")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, oppReserveCores: 3 })
    assert(err === null, `混在支払いで召喚成功: ${String(err)}`)
    assert(s.players.p2.reserve === 1, `相手リザーブ 4→1（実際 ${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCores === 3, `相手トラッシュ 0→3（実際 ${s.players.p2.trashCores}）`)
    assert(s.players.p1.reserve === 0, `自分リザーブ 3→0（実際 ${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SKULL_DRAGON), "スカルドラゴンが召喚された")
}

console.log("=== 2. N2（BS36-016-2）: 動かない場面（ソウルコア不可・維持コア不可・非死竜・Lv1） ===")
{
    // 相手のソウルコアは使えない
    const s1 = game("n2-soul")
    put(s1, "p1", WHITE_RIDER, 2)
    s1.players.p1.hand = [SKULL_DRAGON]
    s1.players.p1.reserve = 5
    s1.players.p2.reserve = 1
    s1.players.p2.soulCore = { zone: "reserve" }
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, oppReserveCores: 1 })
    assert(err1 !== null, "相手のソウルコアは支払いに使えない")

    // 維持コアには使えない（自分リザーブ0・相手リザーブ10でも維持1が払えない）
    const s2 = game("n2-maintain")
    put(s2, "p1", WHITE_RIDER, 2)
    s2.players.p1.hand = [SKULL_DRAGON]
    s2.players.p1.reserve = 0
    s2.players.p2.reserve = 10
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, oppReserveCores: 5 })
    assert(err2 !== null, "維持コアには相手リザーブを使えない")

    // 系統「死竜」でないカードには使えない
    const s3 = game("n2-non-shiryu")
    put(s3, "p1", WHITE_RIDER, 2)
    s3.players.p1.hand = [VANILLA]
    s3.players.p1.reserve = 2
    s3.players.p2.reserve = 5
    const err3 = handleAction(s3, "p1", { type: "summon", handIndex: 0, oppReserveCores: 1 })
    assert(err3 !== null, "非死竜カードには使えない")

    // Lv1（1コア）では使えない
    const s4 = game("n2-lv1")
    put(s4, "p1", WHITE_RIDER, 1)
    s4.players.p1.hand = [SKULL_DRAGON]
    s4.players.p1.reserve = 5
    s4.players.p2.reserve = 5
    const err4 = handleAction(s4, "p1", { type: "summon", handIndex: 0, oppReserveCores: 1 })
    assert(err4 !== null, "Lv1では相手リザーブ支払いを使えない")
}

console.log("=== 3. F7（BS36-026-1）: 同時破壊で神皇と非神皇が落ちた後のバースト（非対話＆対話） ===")
{
    // 動く（非対話）：同時破壊で神皇（BS36-X02）と非神皇（BS01-002）が破壊 → 相手1体疲労＋神皇を無償召喚＋イヌワッシャー召喚
    const s = game("f7-simultaneous")
    placeBurst(s, "p2", INUWASHER)
    const god = put(s, "p2", UROVORIAS, 1)
    const other = put(s, "p2", VANILLA, 1)
    const oppSp = put(s, "p1", VANILLA, 1)
    destroyTargetsBatch(
        s,
        "p1",
        [
            { pid: "p2", instanceId: god.instanceId },
            { pid: "p2", instanceId: other.instanceId },
        ],
        { byOpponentEffect: true, sourcePid: "p1", sourceType: "magic" },
    )
    applyDeclaredBursts(s)
    assert(oppSp.isRested === true, "相手のスピリット1体が疲労した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === UROVORIAS), "同時破壊された神皇スピリットをトラッシュから無償召喚した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === INUWASHER), "丁騎士長イヌワッシャー自身が召喚された")
}
{
    // 動く（対話あり）：同時破壊 → バースト発動確認 → 疲労対象選択 → 神皇召喚確認 → 自身召喚
    const s = game("f7-interactive", true)
    placeBurst(s, "p2", INUWASHER)
    const god = put(s, "p2", UROVORIAS, 1)
    const other = put(s, "p2", VANILLA, 1)
    const opp1 = put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    destroyTargetsBatch(
        s,
        "p1",
        [
            { pid: "p2", instanceId: god.instanceId },
            { pid: "p2", instanceId: other.instanceId },
        ],
        { byOpponentEffect: true, sourcePid: "p1", sourceType: "magic" },
    )
    // 1. バースト発動確認
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "バースト発動確認が出た")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 2. 疲労対象選択
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "疲労対象の選択が出た")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: opp1.instanceId })
    // 3. 残りの選択（トラッシュの神皇召喚・コア数選択など）を最後まで進める
    for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
    }
    assert(s.pendingChoice === null, "すべての選択が解決した")
    assert(opp1.isRested === true, "選んだ相手スピリットが疲労した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === UROVORIAS), "対話経路でも同時破壊された神皇を召喚した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === INUWASHER), "対話経路でもイヌワッシャー自身が召喚された")
}
{
    // 動かない（Q5901）：発動前からトラッシュにあった神皇は召喚できない（自身召喚は起きる：Q5902）
    const s = game("f7-old-trash")
    placeBurst(s, "p2", INUWASHER)
    s.players.p2.trashCards.push(UROVORIAS)
    const other = put(s, "p2", VANILLA, 1)
    destroyTargetsBatch(s, "p1", [{ pid: "p2", instanceId: other.instanceId }], { byOpponentEffect: true, sourcePid: "p1", sourceType: "magic" })
    applyDeclaredBursts(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === UROVORIAS), "前からトラッシュにあった神皇は召喚されない")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === INUWASHER), "イヌワッシャー自身は召喚される（Q5902）")
}

console.log("=== 4. F8（BS36-026-2）: バトル終了時に自身をバーストセットする pay（Q5903） ===")
{
    // 動く：このターン既にバーストをセット済みでも、Lv2バトル終了時に自身をセットしてボイドから+1コア
    const s = game("f8-set-self")
    const inu = put(s, "p1", INUWASHER, 3) // Lv2
    s.players.p1.burstSetThisTurn = true
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: inu.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.burst === INUWASHER && s.players.p1.burstSet === true, "自身がバーストとしてセットされた")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === inu.instanceId), "場から離れた")
    // 乗っていた3コアがリザーブへ + ボイドから1コア = +4
    assert(s.players.p1.reserve === reserveBefore + 4, `リザーブ +3(帰還)+1(ボイド)=+4（実際 ${s.players.p1.reserve - reserveBefore}）`)
}
{
    // 動かない：既にバーストがセットされている場合はセットできずコアも増えない
    const s = game("f8-already-set")
    const inu = put(s, "p1", INUWASHER, 3) // Lv2
    placeBurst(s, "p1", INUWASHER)
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: inu.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === inu.instanceId), "バーストセット済みなので場に残る")
    assert(s.players.p1.reserve === reserveBefore, "コアは増えない")
}

console.log("=== 5. F9（BS36-028-1・BS36-027-1）: デッキ内コスト3扱い（Q5905）とシンボル無しブレイヴ合体（Q5906） ===")
{
    // 動く：BS36-027 の召喚時4枚オープンで、デッキ内の BS36-028（本来コスト7）をコスト3以下として無償召喚
    const s = game("f9-deck-cost3")
    s.players.p1.hand = [NIJIROU]
    s.players.p1.deck = [HARKILY, FLAME_BARRICADE, SKULL_DRAGON, FLAME_BARRICADE, ...Array.from({ length: 30 }, () => VANILLA)]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `ニジロウ召喚成功: ${String(err)}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HARKILY), "デッキからオープンした蜂人ハーキリー・Bをコスト3以下として無償召喚した")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === SKULL_DRAGON), "コスト6のスカルドラゴンは召喚されない")
    assert(s.players.p1.trashCards.includes(SKULL_DRAGON), "残ったカードは破棄された")

    // 動かない：手札にある BS36-028 は本来のコスト7のまま
    const s2 = game("f9-hand-cost7")
    assert(effectiveCost(s2, "p1", getCard(HARKILY), false, [], false, true) === 7, "手札では本来のコスト7のまま")

    // BS36-028-2：シンボル無しブレイヴの合体条件を無視して合体できる
    const s3 = game("f9-brave-symbolless")
    const hark = put(s3, "p1", HARKILY, 1)
    const cands = braveCombineCandidates(s3, "p1", FIRE_MAJIN)
    assert(cands.includes(hark.instanceId), "シンボル無しブレイヴ（火魔神）の合体先候補に蜂人ハーキリー・Bが入る")
}

console.log("=== 6. N4（BS36-X03-2）: カード種類宣言（5種）＋両トラッシュからのゲーム除外（Q5943〜Q5947） ===")
{
    // 動く（対話あり）：召喚時に5種提示 → 「マジック」選択 → お互いのトラッシュのマジックすべてを除外し、他種別は残る
    const s = game("n4-exile-interactive", true)
    s.players.p1.hand = [SONIC_WASP]
    s.players.p1.trashCards = [FLAME_BARRICADE, VANILLA]
    s.players.p2.trashCards = [FLAME_BARRICADE, SKULL_DRAGON]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `ソニックワスプ召喚成功: ${String(err)}`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.length === 5, "カード種類5択の選択待ちが出た")
    handleAction(s, "p1", { type: "resolveChoice", option: "マジック" })
    assert(s.pendingChoice === null, "選択が完了した")
    assert(s.players.p1.excludedCards.includes(FLAME_BARRICADE), "自分のトラッシュのマジックが除外された")
    assert(s.players.p2.excludedCards.includes(FLAME_BARRICADE), "相手のトラッシュのマジックが除外された")
    assert(s.players.p1.trashCards.includes(VANILLA) && !s.players.p1.trashCards.includes(FLAME_BARRICADE), "自分のスピリットはトラッシュに残る")
    assert(s.players.p2.trashCards.includes(SKULL_DRAGON) && !s.players.p2.trashCards.includes(FLAME_BARRICADE), "相手のスピリットはトラッシュに残る")
}
{
    // 動く（Q5947）：お互いのトラッシュが0枚でもカード種類を指定する
    const s = game("n4-empty-trash", true)
    s.players.p1.hand = [SONIC_WASP]
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice !== null && s.pendingChoice.options?.length === 5, "トラッシュ0枚でも5種指定の選択が出る（Q5947）")
    handleAction(s, "p1", { type: "resolveChoice", option: "ネクサス" })
    assert(s.pendingChoice === null, "0枚除外でも正常終了")
}

console.log("すべてのチェックに合格しました 🎉（part1669）")
