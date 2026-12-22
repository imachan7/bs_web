// smoke パート1559（【封印】2b の残り：revive / blockCost / deckMillNegate / vanishSave / voidCoreReplace のライフ[ソウルコア]選択。Q990・Q991・Q22727）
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
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、サーバー側に戻す（part1556 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KUUJA = "BS13-036" // 星鳥クージャ（黄・スピリット・ownLifeOneToReserve）
const SEIMEI = "BS14-X02" // 呪の覇王カオティック・セイメイ（紫・Lv3【呪滅撃】opponentLifeOneToTrash）
const JUMETSU_VOID = "BS24-X02" // 呪滅撃のライフコストをボイドへ変更（Lv2-3 alsoJumetsugekiCost:true）
const ULT_BLOCKER = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const SWORD = "BS08-064" // 鳳翼の聖剣（黄・ネクサス・Lv2 deckMillNegate ownLifeToReserve:1）
const HILL = "BS26-070" // ソルージュの丘（黄・ネクサス・Lv2 vanishSaveByPay payLifeOne:true）
const ONMYODO = "BS32-011" // 陰陽童（紫・スピリット・voidCoreFromLife main）
const CORE_BONUS = "BS01-057" // coreBonus +1（緑・スピリット）
const BUNSHIN_VOID = "BS24-089" // bunshinCoreFromVoid（緑・ネクサス）

const TEST_SELF_LIFE_REVIVE = "TEST-FUUIN2-SELF-LIFE-REVIVE"
const TEST_VOID_LIFE_REVIVE = "TEST-FUUIN2-VOID-LIFE-REVIVE"
const TEST_BLOCK_LIFE_ATK = "TEST-FUUIN2-BLOCK-LIFE-ATK"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_SELF_LIFE_REVIVE, {
        ...base,
        cardId: TEST_SELF_LIFE_REVIVE,
        name: "テスト用ライフ自身置き復活",
        effects: [
            {
                id: `${TEST_SELF_LIFE_REVIVE}-e1`,
                kind: "reviveOnDestroy",
                levels: null,
                scope: "self",
                when: { byOpponent: true },
                cost: { ownLifeOneToSelf: true },
                revived: { rested: true },
            },
        ],
    })
    CARD_DB.set(TEST_VOID_LIFE_REVIVE, {
        ...base,
        cardId: TEST_VOID_LIFE_REVIVE,
        name: "テスト用ライフボイド復活",
        effects: [
            {
                id: `${TEST_VOID_LIFE_REVIVE}-e1`,
                kind: "reviveOnDestroy",
                levels: null,
                scope: "self",
                when: { byOpponent: true },
                cost: { ownLifeOneToVoid: true },
                revived: { rested: true },
            },
        ],
    })
    CARD_DB.set(TEST_BLOCK_LIFE_ATK, {
        ...base,
        cardId: TEST_BLOCK_LIFE_ATK,
        name: "テスト用ブロックライフコスト",
        effects: [
            {
                id: `${TEST_BLOCK_LIFE_ATK}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: null,
                optional: false,
                action: {
                    type: "timedEffect",
                    target: "self",
                    duration: "battle",
                    content: [{ type: "blockCost", cost: "lifeCoreToReserve", count: 1, ultimateOnly: true }],
                },
            },
        ],
    })
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(KUUJA).name === "星鳥クージャ" && getCard(KUUJA).colors.includes("yellow"), "KUUJA確認")
    assert(getCard(SEIMEI).name === "呪の覇王カオティック・セイメイ", "SEIMEI確認")
    assert(getCard(ULT_BLOCKER).type === "ultimate", "ULT_BLOCKERはアルティメット")
    assert(getCard(SWORD).name === "鳳翼の聖剣" && getCard(SWORD).type === "nexus", "SWORD確認")
    assert(getCard(HILL).name === "ソルージュの丘" && getCard(HILL).type === "nexus", "HILL確認")
    assert(getCard(ONMYODO).name === "陰陽童", "ONMYODO確認")
}

function game(seed: string, interactive = true): GameState {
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setLifeWithSoul(s: GameState, pid: PlayerId, totalLife: number, soulInLife: boolean): void {
    const p = s.players[pid]
    p.life = totalLife
    p.soulCore = soulInLife ? { zone: "life" } : { zone: "reserve" }
}

console.log("=== 1. revive.ts（ownLifeOneToReserve / ownLifeOneToSelf / 呪滅撃+toVoid / ownLifeOneToVoid） ===")
{
    function destroyByOpponent(s: GameState, targetId: string): void {
        const src = put(s, "p1", VANILLA, 1)
        resolveAction(s, "p1", src, { type: "destroy", count: 1 }, targetId, ["red"], "spirit")
    }

    // 1a: ownLifeOneToReserve（星鳥クージャ）ソウルコアを含める
    const s = game("revive-res-include", true)
    s.phase = "attack"
    const kuuja = put(s, "p2", KUUJA, 1)
    setLifeWithSoul(s, "p2", 3, true)
    const resBefore = s.players.p2.reserve
    destroyByOpponent(s, kuuja.instanceId)
    if (s.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "1a: 復活を承認")
    }
    assert(s.pendingChoice?.reviveCostPick !== undefined && s.pendingChoice.pid === "p2", "1a: ライフのソウル選択が立つ")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "1a: ソウルコアを含める")
    assert(s.pendingChoice === null, "1a: 選択解消")
    assert(s.players.p2.life === 2 && s.players.p2.reserve === resBefore + 1, "1a: ライフ-1・リザーブ+1")
    assert(s.players.p2.soulCore?.zone === "reserve", "1a: ソウルコアがリザーブへ")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === kuuja.instanceId), "1a: 場に残る")

    // 1b: ownLifeOneToReserve ソウルコアは残す
    const s2 = game("revive-res-keep", true)
    s2.phase = "attack"
    const kuuja2 = put(s2, "p2", KUUJA, 1)
    setLifeWithSoul(s2, "p2", 3, true)
    destroyByOpponent(s2, kuuja2.instanceId)
    if (s2.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s2, "p2", { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "1b: 復活を承認")
    }
    assert(s2.pendingChoice?.reviveCostPick !== undefined, "1b: ソウル選択が立つ")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "1b: 残すを選択")
    assert(s2.players.p2.life === 2 && s2.players.p2.soulCore?.zone === "life", "1b: ソウルコアはライフに残る")

    // 1c: 動かない場面（ソウルコアなし→聞かれずに即復活）
    const s3 = game("revive-res-nosoul", true)
    s3.phase = "attack"
    const kuuja3 = put(s3, "p2", KUUJA, 1)
    setLifeWithSoul(s3, "p2", 3, false)
    destroyByOpponent(s3, kuuja3.instanceId)
    if (s3.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s3, "p2", { type: "resolveChoice", option: s3.pendingChoice.options![0]! }) === null, "1c: 復活を承認")
    }
    assert(s3.pendingChoice === null && s3.players.p2.life === 2, "1c: ソウルコアなしは聞かず即復活")

    // 1d: ownLifeOneToSelf ソウルコアを含める → スピリット上へ
    const s4 = game("revive-self-include", true)
    const selfRev = put(s4, "p2", TEST_SELF_LIFE_REVIVE, 1)
    setLifeWithSoul(s4, "p2", 3, true)
    destroyByOpponent(s4, selfRev.instanceId)
    if (s4.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s4, "p2", { type: "resolveChoice", option: s4.pendingChoice.options![0]! }) === null, "1d: 復活を承認")
    }
    assert(s4.pendingChoice?.reviveCostPick !== undefined && s4.pendingChoice.pid === "p2", "1d: ソウル選択が立つ")
    assert(handleAction(s4, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "1d: 含めるを選択")
    assert(s4.players.p2.soulCore?.zone === "instance" && s4.players.p2.soulCore.instanceId === selfRev.instanceId, "1d: ソウルコアがスピリット上へ")
    assert(selfRev.cores === 2 && selfRev.soulCoreOn === true, "1d: コア+1・soulCoreOn")

    // 1e: 【呪滅撃】＋行き先ボイド変更（BS14-X02 + BS24-X02・Q22727）：相手(p1)が選ぶ。含める→リザーブ、残す→ボイド
    const s5 = game("revive-jumetsu-void-soul", true)
    const j = put(s5, "p2", SEIMEI, 4) // Lv3
    put(s5, "p2", JUMETSU_VOID, 4) // Lv2-3
    setLifeWithSoul(s5, "p1", 3, true)
    const p1ResBefore = s5.players.p1.reserve
    destroyByOpponent(s5, j.instanceId)
    if (s5.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s5, "p2", { type: "resolveChoice", option: s5.pendingChoice.options![0]! }) === null, "1e: 復活を承認")
    }
    assert(s5.pendingChoice?.reviveCostPick !== undefined && s5.pendingChoice.pid === "p1", "1e: ライフの持ち主(相手p1)に選択が出る")
    assert(handleAction(s5, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める（リザーブへ）" }) === null, "1e: 相手がソウルコアを含める")
    assert(s5.players.p1.life === 2, "1e: 相手ライフ3→2")
    assert(s5.players.p1.reserve === p1ResBefore + 1, "1e: Q22727 ソウルコアはボイドでなくリザーブへ")
    assert(s5.players.p1.soulCore?.zone === "reserve", "1e: ソウルコア所在がリザーブ")
    assert(s5.players.p2.field.spirits.some((sp) => sp.instanceId === j.instanceId), "1e: 呪滅撃で場に残る")

    const s6 = game("revive-jumetsu-void-keep", true)
    const j2 = put(s6, "p2", SEIMEI, 4)
    put(s6, "p2", JUMETSU_VOID, 4)
    setLifeWithSoul(s6, "p1", 3, true)
    const p1ResBefore6 = s6.players.p1.reserve
    destroyByOpponent(s6, j2.instanceId)
    if (s6.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s6, "p2", { type: "resolveChoice", option: s6.pendingChoice.options![0]! }) === null, "1e-keep: 復活を承認")
    }
    assert(handleAction(s6, "p1", { type: "resolveChoice", option: "[ソウルコア]は残す（通常コアをボイドへ）" }) === null, "1e-keep: 残すを選択")
    assert(s6.players.p1.life === 2 && s6.players.p1.reserve === p1ResBefore6, "1e-keep: 通常コアはボイドへ（リザーブ増えず）")
    assert(s6.players.p1.soulCore?.zone === "life", "1e-keep: ソウルコアはライフに残る")

    // 1f: 動かない場面（元からボイド ownLifeOneToVoid・Q991）：聞かれずに通常コアのみボイドへ
    const s7 = game("revive-orig-void", true)
    const v = put(s7, "p2", TEST_VOID_LIFE_REVIVE, 1)
    setLifeWithSoul(s7, "p2", 3, true)
    destroyByOpponent(s7, v.instanceId)
    if (s7.pendingChoice?.reviveConfirm !== undefined) {
        assert(handleAction(s7, "p2", { type: "resolveChoice", option: s7.pendingChoice.options![0]! }) === null, "1f: 復活を承認")
    }
    assert(s7.pendingChoice === null, "1f: 元からボイドは聞かれない（Q991）")
    assert(s7.players.p2.life === 2 && s7.players.p2.soulCore?.zone === "life", "1f: 通常コアのみボイドへ")
}

console.log("=== 2. GameEngine.ts（ブロックの追加コスト lifeCoreToReserve） ===")
{
    function setupBlock(seed: string, life: number, soulInLife: boolean): { s: GameState; ultId: string } {
        const s = game(seed, true)
        const atk = put(s, "p1", TEST_BLOCK_LIFE_ATK, 1)
        const ult = put(s, "p2", ULT_BLOCKER, 1)
        setLifeWithSoul(s, "p2", life, soulInLife)
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "防御フラッシュパス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃フラッシュパス")
        return { s, ultId: ult.instanceId }
    }

    // 2a: 動く場面（含める→リザーブへ／残す→ライフに残る）
    const { s, ultId } = setupBlock("block-life-include", 3, true)
    const resBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "block", instanceId: ultId }) === null, "2a: ブロック宣言")
    assert(s.pendingChoice?.blockLifeSoulPick !== undefined && s.pendingChoice.pid === "p2", "2a: blockLifeSoulPick が立つ")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "2a: 含めるを選択")
    assert(s.pendingChoice === null && s.isFlashTiming === true, "2a: ブロック完了しフラッシュへ")
    assert(s.players.p2.life === 2 && s.players.p2.reserve === resBefore + 1, "2a: ライフ-1・リザーブ+1")
    assert(s.players.p2.soulCore?.zone === "reserve", "2a: ソウルコアがリザーブへ")

    const { s: s2, ultId: ultId2 } = setupBlock("block-life-keep", 3, true)
    assert(handleAction(s2, "p2", { type: "block", instanceId: ultId2 }) === null, "2a-keep: ブロック宣言")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "2a-keep: 残すを選択")
    assert(s2.players.p2.life === 2 && s2.players.p2.soulCore?.zone === "life", "2a-keep: ソウルコアはライフに残る")

    // 2b: 動かない場面（ライフ1＝ソウルコアのみ→聞かれずに移動して敗北）
    const { s: s3, ultId: ultId3 } = setupBlock("block-life-onlysoul", 1, true)
    assert(handleAction(s3, "p2", { type: "block", instanceId: ultId3 }) === null, "2b: ブロック宣言")
    assert(s3.pendingChoice === null && s3.players.p2.life === 0 && s3.players.p2.soulCore?.zone === "reserve", "2b: 聞かれずソウルコアがリザーブへ")
}

console.log("=== 3. zones/mill.ts（deckMillNegate ownLifeToReserve：鳳翼の聖剣） ===")
{
    function putOldSword(s: GameState, pid: PlayerId): void {
        const sw = put(s, pid, SWORD, 1)
        sw.summonedTurn = 1 // 配置ターンの破棄不可（e1）を避ける
    }

    // 3a: 動く場面（含める／残す）
    const s = game("mill-negate-include", true)
    const attacker = put(s, "p1", VANILLA, 1)
    putOldSword(s, "p2")
    setLifeWithSoul(s, "p2", 3, true)
    const resBefore = s.players.p2.reserve
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", attacker, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s.pendingChoice?.deckMillNegate !== undefined && (s.pendingChoice.options?.length ?? 0) === 2, "3a: 2択の無効化確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "無効にする（[ソウルコア]を含める）" }) === null, "3a: ソウルコアを含めて無効化")
    assert(s.players.p2.life === 2 && s.players.p2.reserve === resBefore + 1, "3a: ライフ-1・リザーブ+1")
    assert(s.players.p2.soulCore?.zone === "reserve", "3a: ソウルコアがリザーブへ")
    assert(s.players.p2.deck.length === deckBefore, "3a: デッキ破棄が無効化された")

    const s2 = game("mill-negate-keep", true)
    const attacker2 = put(s2, "p1", VANILLA, 1)
    putOldSword(s2, "p2")
    setLifeWithSoul(s2, "p2", 3, true)
    resolveAction(s2, "p1", attacker2, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "無効にする（[ソウルコア]は残す）" }) === null, "3a-keep: 残して無効化")
    assert(s2.players.p2.life === 2 && s2.players.p2.soulCore?.zone === "life", "3a-keep: ソウルコアはライフに残る")

    // 3b: 動かない場面（ソウルコアなし→1択確認のみ、辞退で破棄続行）
    const s3 = game("mill-negate-nosoul", true)
    const attacker3 = put(s3, "p1", VANILLA, 1)
    putOldSword(s3, "p2")
    setLifeWithSoul(s3, "p2", 3, false)
    const deckBefore3 = s3.players.p2.deck.length
    resolveAction(s3, "p1", attacker3, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s3.pendingChoice?.deckMillNegate !== undefined && s3.pendingChoice.options?.length === 1, "3b: ソウルコアなしは1択")
    assert(handleAction(s3, "p2", { type: "resolveChoice" }) === null, "3b: 辞退")
    assert(s3.players.p2.deck.length === deckBefore3 - 2, "3b: 辞退でデッキ破棄が続行")
}

console.log("=== 4. vanishSave.ts + removeCores.ts（payLifeOne：ソルージュの丘） ===")
{
    // 4a: 動く場面（含める／残す）
    const s = game("vanish-save-include", true)
    const src = put(s, "p1", VANILLA, 1)
    put(s, "p2", HILL, 1) // Lv2: コア1個
    const target = put(s, "p2", VANILLA, 1)
    setLifeWithSoul(s, "p2", 3, true)
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, target.instanceId, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.options?.length === 3, "4a: 0 / 残す / 含めるの3択")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "1（[ソウルコア]を含める）" }) === null, "4a: ソウルコアを含めて残す")
    assert(s.players.p2.life === 2, "4a: ライフ3→2")
    assert(s.players.p2.soulCore?.zone === "instance" && s.players.p2.soulCore.instanceId === target.instanceId, "4a: ソウルコアがスピリット上へ")
    assert(target.cores === 1 && target.soulCoreOn === true && !target.isRested, "4a: 回復状態で場に残る")

    const s2 = game("vanish-save-keep", true)
    const src2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", HILL, 1)
    const target2 = put(s2, "p2", VANILLA, 1)
    setLifeWithSoul(s2, "p2", 3, true)
    resolveAction(s2, "p1", src2, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, target2.instanceId, ["red"], "spirit")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "1（[ソウルコア]は残す）" }) === null, "4a-keep: 通常コアで残す")
    assert(s2.players.p2.life === 2 && s2.players.p2.soulCore?.zone === "life", "4a-keep: ソウルコアはライフに残る")

    // 4b: 動かない場面（0で消滅／ソウルコアなしでは2択）
    const s3 = game("vanish-save-zero", true)
    const src3 = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", HILL, 1)
    const target3 = put(s3, "p2", VANILLA, 1)
    setLifeWithSoul(s3, "p2", 3, false)
    resolveAction(s3, "p1", src3, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, target3.instanceId, ["red"], "spirit")
    assert(s3.pendingChoice?.options?.length === 2, "4b: ソウルコアなしは2択（0/1）")
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: "0" }) === null, "4b: 0を選択")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === target3.instanceId), "4b: 0で消滅")
}

console.log("=== 5. voidCoreReplace.ts（陰陽童：アクション4経路＋同期案A） ===")
{
    // 5a: placeCores（from:void → 陰陽童でライフ置換）
    const s = game("voidrep-place-include", true)
    s.phase = "main"
    put(s, "p2", ONMYODO, 1)
    const self = put(s, "p1", VANILLA, 1)
    setLifeWithSoul(s, "p1", 3, true)
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p1", self, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "5a: 陰陽童置換でソウル選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "5a: 含めるを選択")
    assert(s.players.p1.life === 2 && s.players.p1.reserve === resBefore + 1 && s.players.p1.soulCore?.zone === "reserve", "5a: ソウルコアがリザーブへ")

    // 5b: bounce（voidCoreToOwnTrashIfOpponent）＋陰陽童
    const s2 = game("voidrep-bounce", true)
    s2.phase = "main"
    put(s2, "p2", ONMYODO, 1)
    put(s2, "p2", SWORD, 1)
    const self2 = put(s2, "p1", VANILLA, 1)
    setLifeWithSoul(s2, "p1", 3, true)
    const trashBefore = s2.players.p1.trashCores
    resolveAction(s2, "p1", self2, { type: "return", to: "hand", nexus: "only", count: 1, voidCoreToOwnTrashIfOpponent: 1 }, undefined, ["red"], "spirit")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "5b: ネクサス戻し後にソウル選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "5b: 含めるを選択")
    assert(s2.players.p1.life === 2 && s2.players.p1.trashCores === trashBefore + 1 && s2.players.p1.soulCore?.zone === "trash", "5b: ソウルコアがトラッシュへ")

    // 5c: coreDrainAllOthers＋陰陽童
    const s3 = game("voidrep-drain", true)
    s3.phase = "main"
    put(s3, "p2", ONMYODO, 2)
    put(s3, "p2", VANILLA, 1)
    const self3 = put(s3, "p1", VANILLA, 2)
    setLifeWithSoul(s3, "p1", 3, true)
    resolveAction(s3, "p1", self3, { type: "coreDrainAllOthers" }, undefined, ["purple"], "spirit")
    assert(s3.pendingChoice !== null && s3.pendingChoice.pid === "p1", "5c: 消滅報酬のライフ置換でソウル選択が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "5c: 含めるを選択")
    assert(s3.players.p1.life === 2 && s3.players.p1.soulCore?.zone === "instance" && s3.players.p1.soulCore.instanceId === self3.instanceId, "5c: ソウルコアがselfへ")

    // 5d: bunshin（bunshinCoreFromVoid）＋陰陽童
    const s4 = game("voidrep-bunshin", true)
    s4.phase = "main"
    put(s4, "p2", ONMYODO, 1)
    put(s4, "p1", BUNSHIN_VOID, 1)
    const self4 = put(s4, "p1", VANILLA, 1)
    setLifeWithSoul(s4, "p1", 3, true)
    resolveAction(s4, "p1", self4, { type: "bunshin", max: 1 }, undefined, ["green"], "spirit")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: "ボイドから置く" }) === null, "5d: ボイドから置く")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: "1" }) === null, "5d: 1体")
    assert(s4.pendingChoice !== null && s4.pendingChoice.pid === "p1", "5d: 分身のライフ置換でソウル選択が出る")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "5d: 含めるを選択")
    assert(s4.players.p1.life === 2 && s4.players.p1.soulCore?.zone === "instance", "5d: ソウルコアが分身スピリットへ")

    // 5e: 動かない場面（陰陽童なし→ボイドから置かれライフ選択なし）
    const s5 = game("voidrep-no-onmyodo", true)
    s5.phase = "main"
    const self5 = put(s5, "p1", VANILLA, 1)
    setLifeWithSoul(s5, "p1", 3, true)
    resolveAction(s5, "p1", self5, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s5.pendingChoice === null && s5.players.p1.life === 3, "5e: 陰陽童なしはライフ選択なし")

    // 5f: 同期経路（案A：coreBonus＋陰陽童）は聞かずに通常コア優先、不足時ソウルコア移動
    const s6 = game("voidrep-sync-corebonus", true)
    s6.phase = "main"
    put(s6, "p2", ONMYODO, 1)
    const bonusSp = put(s6, "p1", CORE_BONUS, 1)
    setLifeWithSoul(s6, "p1", 3, true)
    resolveAction(s6, "p1", bonusSp, { type: "placeCores", from: "reserve", to: "spirit", target: "self", count: 1 }, undefined, ["green"], "spirit")
    assert(s6.pendingChoice === null && s6.players.p1.life === 2 && s6.players.p1.soulCore?.zone === "life", "5f: 同期経路は聞かずに通常コアから外す")
}

console.log("すべてのチェックに合格しました 🎉（part1559）")
