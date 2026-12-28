// smoke パート2138（S12 1段目：reviveOnDestroy.cost.action 統一＋BS49-009・BS51-003・BS51-069）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { flushBounces, markBounce } from "../../server/src/logic/bounce"
import { destroyTargetsBatch } from "../../server/src/logic/removal"

const BS48_049 = "BS48-049" // 神華の妖精アザレア（黄・コスト3・天渡/楽族）
const BS48_RV005 = "BS48-RV005" // 幻獣神姫エキドゥナ（黄・コスト6・天渡/楽族/想獣）
const MAGIC_PLAIN = "BS01-118" // フレイムダンス（赤・マジック・系統なし）
const BS49_009 = "BS49-009" // 聖仙龍マ・リーチ -人態-（赤・コスト5・天渡/古竜）
const BS51_003 = "BS51-003" // 天照竜兵（赤・コスト3・武竜）
const BS51_069 = "BS51-069" // ロードナイト・ゴレム（青・コスト3・天渡/造兵）
const KIKOU = "BS51-050" // 攻性・天照機巧タジカラオ（白・コスト4・家臣/機巧）
const ZOUHEI = "BS03-023" // 人造生命体No.44（紫・コスト7・造兵）
const SUMMON_C3 = "BS01-030" // グリプ・ハンズ（紫・コスト3・召喚時1ドロー）
const SUMMON_C7 = "BS01-X02" // 魔界七将デスペラード（紫・コスト8・召喚時コアシュート）
const BRAVE_C3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・ブレイヴ・召喚時BP+2000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 系統：「創造」のカードが未収録のためテスト用ダミーを一時登録する（part2122 と同じ）
const TEST_SOZO_A = "TEST-BS49-SOZO-A"
const TEST_SOZO_B = "TEST-BS49-SOZO-B"
const TEST_SOZO_LEAVE = "TEST-BS49-SOZO-LEAVE"
const TEST_RAKUGOKU_MAGIC = "TEST-BS48-RAKUGOKU-MAGIC"
const makeSozoDummy = (cardId: string, name: string, effects: CardData["effects"] = []): CardData => ({
    cardId,
    name,
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: ["red"],
    family: ["創造"],
    levels: [
        { level: 1, cores: 1, bp: 2000 },
        { level: 2, cores: 3, bp: 5000 },
    ],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects,
})
const makeRakugokuMagic = (): CardData => ({
    cardId: TEST_RAKUGOKU_MAGIC,
    name: "テスト楽族マジック",
    type: "magic",
    colors: ["yellow"],
    cost: 3,
    reduction: ["yellow"],
    family: ["楽族"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS48_049).name === "神華の妖精アザレア" && getCard(BS48_049).family.includes("楽族"), "BS48-049 確認")
    assert(getCard(BS48_RV005).family.includes("楽族") && getCard(BS48_RV005).type === "spirit", "BS48-RV005 確認")
    assert(getCard(MAGIC_PLAIN).type === "magic" && !getCard(MAGIC_PLAIN).family.includes("楽族"), "MAGIC_PLAIN 確認")
    assert(getCard(BS49_009).name === "聖仙龍マ・リーチ -人態-" && getCard(BS49_009).type === "spirit", "BS49-009 確認")
    assert(getCard(BS51_003).name === "天照竜兵" && getCard(BS51_003).type === "spirit", "BS51-003 確認")
    assert(getCard(BS51_069).name === "ロードナイト・ゴレム" && getCard(BS51_069).type === "spirit", "BS51-069 確認")
    assert(getCard(KIKOU).family.includes("機巧") && getCard(KIKOU).colors.includes("white"), "KIKOU は白・機巧")
    assert(getCard(ZOUHEI).family.includes("造兵"), "ZOUHEI は造兵")
    assert(getCard(SUMMON_C3).cost === 3 && getCard(SUMMON_C7).cost >= 7, "召喚時テスト用コスト確認")
    assert(getCard(BRAVE_C3).type === "brave" && getCard(BRAVE_C3).cost <= 6, "BRAVE_C3 はコスト6以下ブレイヴ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("造兵"), "VANILLA 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function oppLeave(s: GameState, target: ReturnType<typeof createInstance>, kind: "destroy" | "hand" | "tegamoto" | "deckTop" | "deckBottom" | "excluded" | "vanish", byPid: PlayerId = "p2"): void {
    const src = put(s, byPid, VANILLA, 1)
    s.currentEffectSource = { pid: byPid, cardId: VANILLA, instanceId: src.instanceId, type: "spirit", colors: ["red"] }
    if (kind === "destroy") {
        destroySpirit(s, "p1", target.instanceId, "destroy", { sourcePid: byPid, sourceType: "spirit" })
    } else if (kind === "vanish") {
        target.cores = 0
        destroySpirit(s, "p1", target.instanceId, "deplete", { sourcePid: byPid, sourceType: "spirit" })
    } else if (kind === "excluded") {
        target.waiting = { kind: "return", event: target.instanceId, to: "excluded", ...(byPid === "p2" ? { byOpponent: true as const } : {}), sourcePid: byPid, sourceType: "spirit" }
        delete s.currentEffectSource
        flushBounces(s)
        return
    } else {
        markBounce(s, "p1", target, kind, "テスト効果")
        delete s.currentEffectSource
        flushBounces(s)
        return
    }
    delete s.currentEffectSource
}

CARD_DB.set(TEST_SOZO_A, makeSozoDummy(TEST_SOZO_A, "テスト創造A"))
CARD_DB.set(TEST_SOZO_B, makeSozoDummy(TEST_SOZO_B, "テスト創造B"))
CARD_DB.set(
    TEST_SOZO_LEAVE,
    makeSozoDummy(TEST_SOZO_LEAVE, "テスト創造離脱時", [
        {
            id: "TEST-SOZO-LEAVE-e1",
            kind: "triggered",
            trigger: "onLeaveField",
            levels: [1, 2],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]),
)
CARD_DB.set(TEST_RAKUGOKU_MAGIC, makeRakugokuMagic())

try {
    console.log("=== 1. BS49-009-e1: 相手の効果で離れるとき（破壊・手札・手元・デッキ・除外）創造1体を手元に置いて同じ状態で残る ===")
    for (const kind of ["destroy", "hand", "tegamoto", "deckTop", "excluded"] as const) {
        for (const rested of [false, true]) {
            const s = game(`bs49-009-${kind}-${rested}`)
            const target = put(s, "p1", BS49_009, 1, rested)
            put(s, "p1", TEST_SOZO_A, 1)
            oppLeave(s, target, kind, "p2")
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId), `BS49-009 ${kind}(rested=${rested}): 場に残る`)
            assert(target.isRested === rested, `BS49-009 ${kind}(rested=${rested}): 同じ状態（rested=${rested}）を維持`)
            assert(s.players.p1.tegamoto.includes(TEST_SOZO_A), `BS49-009 ${kind}: 創造スピリットが手元に置かれた`)
            assert(!s.players.p1.field.spirits.some((x) => x.cardId === TEST_SOZO_A), `BS49-009 ${kind}: 創造スピリットは場から離れた`)
        }
    }

    console.log("=== 1b. BS49-009-e1: 働かない場面（消滅・自分の効果・バトル・創造不在・非創造のみ） ===")
    {
        // 消滅（Q7765）
        const s = game("bs49-009-vanish")
        const target = put(s, "p1", BS49_009, 1)
        put(s, "p1", TEST_SOZO_A, 1)
        oppLeave(s, target, "vanish", "p2")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId), "BS49-009 消滅: 残れない")
        assert(s.players.p1.tegamoto.length === 0 && s.players.p1.field.spirits.some((x) => x.cardId === TEST_SOZO_A), "BS49-009 消滅: 創造スピリットも手元に置かれない")

        // 自分の効果（破壊・手札戻し）
        for (const kind of ["destroy", "hand"] as const) {
            const sOwn = game(`bs49-009-own-${kind}`)
            const t = put(sOwn, "p1", BS49_009, 1)
            put(sOwn, "p1", TEST_SOZO_A, 1)
            oppLeave(sOwn, t, kind, "p1")
            assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId), `BS49-009 自分効果(${kind}): 働かない`)
            assert(sOwn.players.p1.tegamoto.length === 0, `BS49-009 自分効果(${kind}): 手元に置かない`)
        }

        // バトル破壊
        const sBat = game("bs49-009-battle")
        const tBat = put(sBat, "p1", BS49_009, 1)
        put(sBat, "p1", TEST_SOZO_A, 1)
        destroySpirit(sBat, "p1", tBat.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === tBat.instanceId), "BS49-009 バトル破壊: 働かない")
        assert(sBat.players.p1.tegamoto.length === 0, "BS49-009 バトル破壊: 手元に置かない")

        // 創造以外のスピリットしか居ない（払えない）
        const sNoSozo = game("bs49-009-nosozo", true)
        const tNoSozo = put(sNoSozo, "p1", BS49_009, 1)
        put(sNoSozo, "p1", VANILLA, 1)
        oppLeave(sNoSozo, tNoSozo, "hand", "p2")
        assert(sNoSozo.pendingChoice === null, "BS49-009 非創造のみ: 確認が出ない")
        assert(!sNoSozo.players.p1.field.spirits.some((x) => x.instanceId === tNoSozo.instanceId), "BS49-009 非創造のみ: 手札に戻る")
        assert(sNoSozo.players.p1.hand.includes(BS49_009), "BS49-009 非創造のみ: 手札へ移動")
    }

    console.log("=== 1c. BS49-009-e1: 対話モード（断る／2体から選んで中断＆再開・手札戻し経路） ===")
    {
        // 断る
        const sDec = game("bs49-009-decline", true)
        const tDec = put(sDec, "p1", BS49_009, 1)
        put(sDec, "p1", TEST_SOZO_A, 1)
        oppLeave(sDec, tDec, "hand", "p2")
        assert(sDec.pendingChoice?.kind === "option", "BS49-009 対話: 確認が出る")
        handleAction(sDec, "p1", { type: "resolveChoice", option: "残らない" })
        assert(!sDec.players.p1.field.spirits.some((x) => x.instanceId === tDec.instanceId), "BS49-009 断る: 手札に戻る")
        assert(sDec.players.p1.tegamoto.length === 0, "BS49-009 断る: 創造は場に残る")

        // 2体から選んで中断→再開（同時に戻る別スピリット VANILLA はそのまま手札へ帰る）
        const sPick = game("bs49-009-pick", true)
        const tPick = put(sPick, "p1", BS49_009, 1, true)
        const other = put(sPick, "p1", VANILLA, 1)
        const sozoA = put(sPick, "p1", TEST_SOZO_A, 1)
        const sozoB = put(sPick, "p1", TEST_SOZO_B, 1)
        const oppSrc = put(sPick, "p2", VANILLA, 1)
        sPick.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSrc.instanceId, type: "spirit", colors: ["red"] }
        markBounce(sPick, "p1", tPick, "hand", "テスト同時戻し")
        markBounce(sPick, "p1", other, "hand", "テスト同時戻し")
        delete sPick.currentEffectSource
        flushBounces(sPick)
        assert(sPick.pendingChoice?.kind === "option", "BS49-009 対話選択: まず残るか確認")
        handleAction(sPick, "p1", { type: "resolveChoice", option: "フィールドに残る" })
        assert(sPick.pendingChoice?.kind === "target", "BS49-009 対話選択: 創造スピリットを選ぶ選択待ちに入る")
        assert(sPick.pendingChoice?.candidates.includes(sozoA.instanceId) === true && sPick.pendingChoice?.candidates.includes(sozoB.instanceId) === true, "候補は創造2体")
        assert(!sPick.pendingChoice?.candidates.includes(tPick.instanceId), "離れようとしている本人は候補に入らない")
        handleAction(sPick, "p1", { type: "resolveChoice", instanceId: sozoB.instanceId })
        assert(sPick.pendingChoice === null, "選択後に再開して完了")
        assert(sPick.players.p1.field.spirits.some((x) => x.instanceId === tPick.instanceId) && tPick.isRested === true, "BS49-009 は疲労のまま残る")
        assert(sPick.players.p1.tegamoto.includes(TEST_SOZO_B) && !sPick.players.p1.tegamoto.includes(TEST_SOZO_A), "選んだ創造Bだけ手元へ")
        assert(!sPick.players.p1.field.spirits.some((x) => x.instanceId === other.instanceId) && sPick.players.p1.hand.includes(VANILLA), "同時戻しの別スピリットは手札へ戻る")
    }

    console.log("=== 2. BS49-009-e2: Lv2・3 自身と創造すべてにアタック時BP+10000＋ブロック時ライフ1点（重複しない） ===")
    {
        // Lv2 で創造スピリットがアタック＆ブロック（BS49-009 を2体並べて重複しないことも同時に確認）
        const s = game("bs49-009-e2-sozo")
        put(s, "p1", BS49_009, 3) // Lv2
        put(s, "p1", BS49_009, 3) // Lv2（2体目：重複しない）
        const sozo = put(s, "p1", TEST_SOZO_A, 1) // Lv1 BP2000
        const blocker = put(s, "p2", VANILLA, 1)
        const baseBp = effectiveBp(s, "p1", sozo)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sozo.instanceId })
        assert(effectiveBp(s, "p1", sozo) === baseBp + 10000, `BS49-009-e2: 2体いても重複せず BP+10000（期待 ${baseBp + 10000}、実測 ${effectiveBp(s, "p1", sozo)}）`)
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        declareBlock(s, "p2", blocker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(s.players.p2.life === 4, `BS49-009-e2: ブロックされたバトル終了時に相手ライフ-1（重複せず4、実測 ${s.players.p2.life}）`)

        // 自身も付与対象
        const sSelf = game("bs49-009-e2-self")
        const me = put(sSelf, "p1", BS49_009, 3) // Lv2 BP8000
        const meBase = effectiveBp(sSelf, "p1", me)
        sSelf.phase = "attack"
        handleAction(sSelf, "p1", { type: "attack", instanceId: me.instanceId })
        assert(effectiveBp(sSelf, "p1", me) === meBase + 10000, "BS49-009-e2: 自身もBP+10000")

        // Lv1 では付与されない／非創造には付与されない
        const sLv1 = game("bs49-009-e2-lv1")
        put(sLv1, "p1", BS49_009, 1) // Lv1
        const sozo1 = put(sLv1, "p1", TEST_SOZO_A, 1)
        const b1 = effectiveBp(sLv1, "p1", sozo1)
        sLv1.phase = "attack"
        handleAction(sLv1, "p1", { type: "attack", instanceId: sozo1.instanceId })
        assert(effectiveBp(sLv1, "p1", sozo1) === b1, "BS49-009-e2: Lv1では付与されない")
    }

    console.log("=== 3. BS51-003-e1: 武竜/機巧すべて、相手の効果で手札に戻るとき限定で手札1枚破棄して同じ状態で残る ===")
    {
        // 手札戻し：自身（武竜）と機巧（BS51-050）の2体が同時に手札へ戻る → 1体ごとに手札1枚（計2枚）破棄して2体とも同じ状態で残る
        const s = game("bs51-003-two")
        const a = put(s, "p1", BS51_003, 1, false)
        const b = put(s, "p1", KIKOU, 1, true)
        s.players.p1.hand = [VANILLA, VANILLA]
        const oppSrc = put(s, "p2", VANILLA, 1)
        s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSrc.instanceId, type: "spirit", colors: ["red"] }
        markBounce(s, "p1", a, "hand", "テスト同時手札戻し")
        markBounce(s, "p1", b, "hand", "テスト同時手札戻し")
        delete s.currentEffectSource
        flushBounces(s)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === a.instanceId) && a.isRested === false, "BS51-003 2体同時: 自身（回復）残る")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === b.instanceId) && b.isRested === true, "BS51-003 2体同時: 機巧（疲労）残る")
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 2, "BS51-003 2体同時: 手札2枚破棄")

        // 手札1枚だけなら1体残り、もう1体は手札へ戻る
        const sOne = game("bs51-003-onehand")
        const a1 = put(sOne, "p1", BS51_003, 1)
        const b1 = put(sOne, "p1", KIKOU, 1)
        sOne.players.p1.hand = [VANILLA]
        const oppSrc1 = put(sOne, "p2", VANILLA, 1)
        sOne.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSrc1.instanceId, type: "spirit", colors: ["red"] }
        markBounce(sOne, "p1", a1, "hand", "テスト同時手札戻し")
        markBounce(sOne, "p1", b1, "hand", "テスト同時手札戻し")
        delete sOne.currentEffectSource
        flushBounces(sOne)
        assert(sOne.players.p1.field.spirits.length === 1 && sOne.players.p1.hand.length === 1 && sOne.players.p1.trashCards.length === 1, "BS51-003 手札1枚: 1体だけ残り1体は手札へ")

        // 対話モード：2体同時戻しで1体目は手札2枚から選んで残し、2体目は断る
        const sInt = game("bs51-003-interactive", true)
        const ia = put(sInt, "p1", BS51_003, 1)
        const ib = put(sInt, "p1", KIKOU, 1)
        sInt.players.p1.hand = [VANILLA, ZOUHEI]
        const oppSrcI = put(sInt, "p2", VANILLA, 1)
        sInt.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSrcI.instanceId, type: "spirit", colors: ["red"] }
        markBounce(sInt, "p1", ia, "hand", "テスト同時手札戻し")
        markBounce(sInt, "p1", ib, "hand", "テスト同時手札戻し")
        delete sInt.currentEffectSource
        flushBounces(sInt)
        assert(sInt.pendingChoice?.kind === "option", "BS51-003 対話: 1体目の確認")
        handleAction(sInt, "p1", { type: "resolveChoice", option: "フィールドに残る" })
        assert(sInt.pendingChoice?.kind === "card", "BS51-003 対話: 破棄する手札を選ぶ選択待ち")
        handleAction(sInt, "p1", { type: "resolveChoice", cardIndex: 1 })
        assert(sInt.pendingChoice?.kind === "option", "BS51-003 対話: 戻る処理に帰って2体目の確認が出る")
        handleAction(sInt, "p1", { type: "resolveChoice", option: "残らない" })
        assert(sInt.pendingChoice === null, "BS51-003 対話: 完了")
        assert(sInt.players.p1.field.spirits.some((x) => x.instanceId === ia.instanceId), "BS51-003 対話: 1体目は残る")
        assert(!sInt.players.p1.field.spirits.some((x) => x.instanceId === ib.instanceId) && sInt.players.p1.hand.includes(KIKOU), "BS51-003 対話: 2体目は手札へ")
        assert(sInt.players.p1.trashCards.includes(ZOUHEI) && sInt.players.p1.hand.includes(VANILLA), "BS51-003 対話: 選んだ手札だけ破棄")

        // 働かない離れ方：破壊・デッキ上・デッキ下・手元・除外・消滅・自分効果手札戻し・バトル
        for (const kind of ["destroy", "deckTop", "deckBottom", "tegamoto", "excluded", "vanish"] as const) {
            const sNo = game(`bs51-003-no-${kind}`)
            const t = put(sNo, "p1", BS51_003, 1)
            sNo.players.p1.hand = [VANILLA]
            oppLeave(sNo, t, kind, "p2")
            assert(!sNo.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId), `BS51-003 ${kind}: 働かない`)
            assert(sNo.players.p1.hand.length === 1, `BS51-003 ${kind}: 手札は破棄されない`)
        }
        const sOwnHand = game("bs51-003-own-hand")
        const tOwn = put(sOwnHand, "p1", BS51_003, 1)
        sOwnHand.players.p1.hand = [VANILLA]
        oppLeave(sOwnHand, tOwn, "hand", "p1")
        assert(!sOwnHand.players.p1.field.spirits.some((x) => x.instanceId === tOwn.instanceId), "BS51-003 自分効果手札戻し: 働かない")

        const sBat = game("bs51-003-battle")
        const tBat = put(sBat, "p1", BS51_003, 1)
        sBat.players.p1.hand = [VANILLA]
        destroySpirit(sBat, "p1", tBat.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === tBat.instanceId), "BS51-003 バトル破壊: 働かない")

        // 系統外（VANILLA）には働かない／手札0枚は払えない
        const sOtherFam = game("bs51-003-otherfam")
        put(sOtherFam, "p1", BS51_003, 1)
        const v = put(sOtherFam, "p1", VANILLA, 1)
        sOtherFam.players.p1.hand = [VANILLA]
        oppLeave(sOtherFam, v, "hand", "p2")
        assert(!sOtherFam.players.p1.field.spirits.some((x) => x.instanceId === v.instanceId), "BS51-003 系統外: 働かない")
    }

    console.log("=== 4. BS51-003-e2: Lv2・3『相手のエンドステップ』ライフ未減少＋白シンボルありでコア+1 ===")
    {
        const sOk = game("bs51-003-e2-ok")
        sOk.turnPlayer = "p2"
        const me = put(sOk, "p1", BS51_003, 3) // Lv2
        put(sOk, "p1", KIKOU, 1) // 白シンボル
        fireStepTriggers(sOk, "end")
        assert(me.cores === 4, `BS51-003-e2 成立: コア+1（期待4、実測 ${me.cores}）`)

        // 白シンボルなし
        const sNoWhite = game("bs51-003-e2-nowhite")
        sNoWhite.turnPlayer = "p2"
        const meNw = put(sNoWhite, "p1", BS51_003, 3)
        fireStepTriggers(sNoWhite, "end")
        assert(meNw.cores === 3, "BS51-003-e2 白シンボルなし: 増えない")

        // このターンライフ減少あり
        const sLost = game("bs51-003-e2-lost")
        sLost.turnPlayer = "p2"
        sLost.lifeLostThisTurn = { p1: true }
        const meLost = put(sLost, "p1", BS51_003, 3)
        put(sLost, "p1", KIKOU, 1)
        fireStepTriggers(sLost, "end")
        assert(meLost.cores === 3, "BS51-003-e2 ライフ減少あり: 増えない")

        // Lv1
        const sLv1 = game("bs51-003-e2-lv1")
        sLv1.turnPlayer = "p2"
        const me1 = put(sLv1, "p1", BS51_003, 1)
        put(sLv1, "p1", KIKOU, 1)
        fireStepTriggers(sLv1, "end")
        assert(me1.cores === 1, "BS51-003-e2 Lv1: 増えない")
    }

    console.log("=== 5. BS51-069-e1: コスト6以下の『このスピリット/アルティメットの召喚時』効果は発揮されない ===")
    {
        // コスト3スピリット（BS01-030）は封じられる
        const s = game("bs51-069-e1-c3")
        put(s, "p2", BS51_069, 1)
        s.players.p1.hand = [SUMMON_C3]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.length === 0, "BS51-069-e1: コスト3スピリットの召喚時ドローが封じられた")

        // コスト6以下ブレイヴ（BS10-061）は封じられない
        const sBr = game("bs51-069-e1-brave")
        put(sBr, "p2", BS51_069, 1)
        const ally = put(sBr, "p1", VANILLA, 1)
        const baseBp = effectiveBp(sBr, "p1", ally)
        sBr.players.p1.hand = [BRAVE_C3]
        sBr.phase = "main"
        handleAction(sBr, "p1", { type: "summon", handIndex: 0 })
        assert(effectiveBp(sBr, "p1", ally) === baseBp + 2000, "BS51-069-e1: ブレイヴの召喚時は封じられない")

        // コスト7以上スピリット（BS01-X02）は封じられない
        const sC7 = game("bs51-069-e1-c7")
        const guard = put(sC7, "p2", BS51_069, 2)
        sC7.players.p1.hand = [SUMMON_C7]
        sC7.phase = "main"
        handleAction(sC7, "p1", { type: "summon", handIndex: 0 })
        assert(guard.cores === 1, "BS51-069-e1: コスト7以上スピリットの召喚時は発揮される")
    }

    console.log("=== 6. BS51-069-e2: 相手の効果で離れるとき手札の「造兵」1枚破棄で疲労状態で残る ===")
    for (const kind of ["destroy", "hand", "tegamoto", "deckTop", "excluded"] as const) {
        const s = game(`bs51-069-${kind}`)
        const target = put(s, "p1", BS51_069, 1, false)
        s.players.p1.hand = [VANILLA, ZOUHEI]
        oppLeave(s, target, kind, "p2")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId), `BS51-069 ${kind}: 場に残る`)
        assert(target.isRested === true, `BS51-069 ${kind}: 疲労状態で残る`)
        assert(s.players.p1.trashCards.includes(ZOUHEI) && s.players.p1.hand.includes(VANILLA), `BS51-069 ${kind}: 造兵カードだけを破棄`)
    }

    console.log("=== 6b. BS51-069-e2: 合わないカードしか無い・消滅・自分効果・バトル・対話断り ===")
    {
        // 非造兵しか手札に無い（破壊・手札戻しの両方で確認が出ずに離れる）
        for (const kind of ["destroy", "hand"] as const) {
            const sNo = game(`bs51-069-nomatch-${kind}`, true)
            const t = put(sNo, "p1", BS51_069, 1)
            sNo.players.p1.hand = [VANILLA, KIKOU]
            oppLeave(sNo, t, kind, "p2")
            assert(sNo.pendingChoice === null, `BS51-069 非造兵のみ(${kind}): 確認が出ない`)
            assert(!sNo.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId), `BS51-069 非造兵のみ(${kind}): 場を離れる`)
            assert(sNo.players.p1.trashCards.filter((id) => id === VANILLA || id === KIKOU).length === 0, `BS51-069 非造兵のみ(${kind}): 手札は破棄されない`)
        }

        // 消滅（Q8113）
        const sVan = game("bs51-069-vanish")
        const tVan = put(sVan, "p1", BS51_069, 1)
        sVan.players.p1.hand = [ZOUHEI]
        oppLeave(sVan, tVan, "vanish", "p2")
        assert(!sVan.players.p1.field.spirits.some((x) => x.instanceId === tVan.instanceId), "BS51-069 消滅: 残れない")
        assert(sVan.players.p1.hand.includes(ZOUHEI), "BS51-069 消滅: 造兵カードも破棄されない")

        // 自分の効果／バトル
        const sOwn = game("bs51-069-own")
        const tOwn = put(sOwn, "p1", BS51_069, 1)
        sOwn.players.p1.hand = [ZOUHEI]
        oppLeave(sOwn, tOwn, "destroy", "p1")
        assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === tOwn.instanceId), "BS51-069 自分効果: 働かない")

        const sBat = game("bs51-069-battle")
        const tBat = put(sBat, "p1", BS51_069, 1)
        sBat.players.p1.hand = [ZOUHEI]
        destroySpirit(sBat, "p1", tBat.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === tBat.instanceId), "BS51-069 バトル破壊: 働かない")

        // 対話モード：断る
        const sDec = game("bs51-069-decline", true)
        const tDec = put(sDec, "p1", BS51_069, 1)
        sDec.players.p1.hand = [ZOUHEI]
        oppLeave(sDec, tDec, "deckTop", "p2")
        assert(sDec.pendingChoice?.kind === "option", "BS51-069 対話: 確認が出る")
        handleAction(sDec, "p1", { type: "resolveChoice", option: "残らない" })
        assert(!sDec.players.p1.field.spirits.some((x) => x.instanceId === tDec.instanceId), "BS51-069 対話断り: デッキ上へ戻る")
        assert(sDec.players.p1.hand.includes(ZOUHEI), "BS51-069 対話断り: 造兵カードは手札に残る")

        // 対話モード：造兵2枚＋非造兵1枚の手札で、造兵2枚だけが候補になる
        const sPick = game("bs51-069-pick", true)
        const tPick = put(sPick, "p1", BS51_069, 1)
        sPick.players.p1.hand = [VANILLA, ZOUHEI, BS51_069]
        oppLeave(sPick, tPick, "hand", "p2")
        assert(sPick.pendingChoice?.kind === "option", "BS51-069 対話選択: 残るか確認")
        handleAction(sPick, "p1", { type: "resolveChoice", option: "フィールドに残る" })
        assert(sPick.pendingChoice?.kind === "card", "BS51-069 対話選択: 造兵を選ぶ選択待ち")
        assert(
            sPick.pendingChoice?.cardIndices?.length === 2 &&
                sPick.pendingChoice.cardIndices.includes(1) &&
                sPick.pendingChoice.cardIndices.includes(2) &&
                !sPick.pendingChoice.cardIndices.includes(0),
            "BS51-069 対話選択: 造兵の2枚だけが候補",
        )
        handleAction(sPick, "p1", { type: "resolveChoice", cardIndex: 1 })
        assert(sPick.pendingChoice === null, "BS51-069 対話選択: 完了")
        assert(sPick.players.p1.field.spirits.some((x) => x.instanceId === tPick.instanceId) && tPick.isRested === true, "BS51-069 対話選択: 疲労状態で残る")
        assert(sPick.players.p1.trashCards.includes(ZOUHEI) && sPick.players.p1.hand.length === 2, "BS51-069 対話選択: 選んだ造兵だけ破棄")
    }

    console.log("=== 7. 直し1: returnToTegamotoHandler 待機入れ子でも onLeaveField と合体ブレイヴ分離が普段の道で動く ===")
    {
        // 7a. 手元に置いた「創造」スピリットが onLeaveField を持つ（破壊経路・バウンス経路の両方）
        for (const kind of ["destroy", "hand"] as const) {
            const s = game(`bs49-009-cost-onleave-${kind}`)
            const target = put(s, "p1", BS49_009, 1)
            const costSp = put(s, "p1", TEST_SOZO_LEAVE, 1)
            const handBefore = s.players.p1.hand.length
            oppLeave(s, target, kind, "p2")
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId), `BS49-009 onLeaveField(${kind}): BS49-009は残る`)
            assert(!s.players.p1.field.spirits.some((x) => x.instanceId === costSp.instanceId) && s.players.p1.tegamoto.includes(TEST_SOZO_LEAVE), `BS49-009 onLeaveField(${kind}): 創造スピリットが手元へ`)
            assert(s.players.p1.hand.length === handBefore + 1, `BS49-009 onLeaveField(${kind}): 手元に置かれたスピリットの onLeaveField(1ドロー) が発火`)
        }

        // 7b. 手元に置いた「創造」スピリットに合体ブレイヴがいる（対話：ブレイヴをスピリット状態で残すか確認が出る）
        for (const kind of ["destroy", "hand"] as const) {
            const s = game(`bs49-009-cost-brave-${kind}`, true)
            const target = put(s, "p1", BS49_009, 1)
            const costSp = put(s, "p1", TEST_SOZO_A, 2)
            const brave = createInstance(BRAVE_C3, s.turn, 0)
            brave.braveCombined = true
            s.players.p1.field.combinedBraves.push(brave)
            costSp.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
            oppLeave(s, target, kind, "p2")
            assert(s.pendingChoice?.kind === "option", `BS49-009 合体コスト(${kind}): 残る確認が出る`)
            handleAction(s, "p1", { type: "resolveChoice", option: kind === "destroy" ? "復活させる" : "フィールドに残る" })
            // 合体ブレイヴをスピリット状態で残すかどうかの確認（flushBraveKeeps）が普段の道で出る
            assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("残す")) === true, `BS49-009 合体コスト(${kind}): 合体ブレイヴを残す確認が出る`)
            handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options!.find((o) => !o.includes("残す"))! })
            assert(s.pendingChoice === null, `BS49-009 合体コスト(${kind}): 完了`)
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId), `BS49-009 合体コスト(${kind}): BS49-009は場に残る`)
            assert(s.players.p1.tegamoto.includes(TEST_SOZO_A) && s.players.p1.tegamoto.includes(BRAVE_C3), `BS49-009 合体コスト(${kind}): 本体と合体ブレイヴが手元へ`)
            assert(s.players.p1.field.combinedBraves.length === 0, `BS49-009 合体コスト(${kind}): 合体ブレイヴが残骸になっていない`)
        }
    }

    console.log("=== 8. BS48-049-e1: 召喚時〔ターンに1回：同名〕楽族マジック1枚をフィールドに置いて2ドロー ===")
    {
        // 8a. 楽族マジックあり → フィールドに置いて2ドロー
        const s = game("bs48-049-e1-ok")
        s.players.p1.hand = [BS48_049, MAGIC_PLAIN, TEST_RAKUGOKU_MAGIC]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.field.magics.length === 1 && s.players.p1.field.magics[0]!.cardId === TEST_RAKUGOKU_MAGIC, "BS48-049-e1: 楽族マジックだけフィールドに置かれた")
        assert(s.players.p1.hand.length === 3 && s.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049-e1: 非楽族マジックは手札に残り2ドローされた")

        // 8b. 同じターンに2体目を召喚 → 同名ターン1回で発揮しない
        s.players.p1.hand.push(BS48_049, TEST_RAKUGOKU_MAGIC)
        const handBefore2 = s.players.p1.hand.length
        handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.indexOf(BS48_049) })
        assert(s.players.p1.field.magics.length === 1, "BS48-049-e1: 同名ターン1回で2体目は置けない")
        assert(s.players.p1.hand.length === handBefore2 - 1, "BS48-049-e1: 2体目はドローしない")

        // 8c. 非楽族マジックしか手札に無い → 置けずドローしない
        const sNo = game("bs48-049-e1-nomatch")
        sNo.players.p1.hand = [BS48_049, MAGIC_PLAIN]
        sNo.phase = "main"
        handleAction(sNo, "p1", { type: "summon", handIndex: 0 })
        assert(sNo.players.p1.field.magics.length === 0, "BS48-049-e1 非楽族のみ: フィールドに置かれない")
        assert(sNo.players.p1.hand.length === 1 && sNo.players.p1.hand[0] === MAGIC_PLAIN, "BS48-049-e1 非楽族のみ: ドローされない")
    }

    console.log("=== 9. BS48-049-e2: 複数体同時破壊（2枚破棄・1枚だけ破棄・断る・手札0フィールドのみ） ===")
    {
        const oppDestroyBatch = (s: GameState, ids: string[], byPid: PlayerId = "p2"): void => {
            const src = put(s, byPid, VANILLA, 1)
            s.currentEffectSource = { pid: byPid, cardId: VANILLA, instanceId: src.instanceId, type: "spirit", colors: ["red"] }
            destroyTargetsBatch(
                s,
                byPid,
                ids.map((instanceId) => ({ pid: "p1" as const, instanceId })),
                { sourcePid: byPid, sourceType: "spirit" },
            )
            delete s.currentEffectSource
        }

        // 9a. 2体同時破壊・対話で2体とも選んで手札1枚＋フィールド1枚のマジックを破棄 → 2体とも同じ状態で残る
        const s2 = game("bs48-049-destroy-2", true)
        const aza = put(s2, "p1", BS48_049, 1, false) // 回復状態
        const ally = put(s2, "p1", BS48_RV005, 1, true) // 疲労状態
        s2.players.p1.hand = [VANILLA, MAGIC_PLAIN]
        s2.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, s2.turn, 0))
        oppDestroyBatch(s2, [aza.instanceId, ally.instanceId])
        assert(s2.pendingChoice?.kind === "target" && s2.pendingChoice.revivePickMany?.phase === "bodies", "BS48-049 2体同時破壊: 残す体の複数選択が出る")
        assert(s2.pendingChoice?.counter?.max === 2, `BS48-049 2体同時破壊: 上限は2体（実測 ${s2.pendingChoice?.counter?.max}）`)
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: aza.instanceId })
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
        handleAction(s2, "p1", { type: "resolveChoice" }) // 確定（2体）
        assert(s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options?.length ?? 0) === 2, "BS48-049 2体同時破壊: 1枚目のマジック選択（手札＋フィールド）")
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
        assert(s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options?.length ?? 0) === 1, "BS48-049 2体同時破壊: 2枚目のマジック選択")
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
        assert(s2.pendingChoice === null, "BS48-049 2体同時破壊: 完了")
        assert(s2.players.p1.field.spirits.some((x) => x.instanceId === aza.instanceId) && aza.isRested === false, "BS48-049 2体同時破壊: 1体目は回復状態のまま残る")
        assert(s2.players.p1.field.spirits.some((x) => x.instanceId === ally.instanceId) && ally.isRested === true, "BS48-049 2体同時破壊: 2体目は疲労状態のまま残る")
        assert(s2.players.p1.field.magics.length === 0 && s2.players.p1.hand.length === 1 && s2.players.p1.hand[0] === VANILLA, "BS48-049 2体同時破壊: 手札とフィールドのマジック2枚が破棄された")

        // 9b. 2体同時破壊・対話で1体だけ選んで1枚破棄 → 1体残り1体破壊
        const s1 = game("bs48-049-destroy-1", true)
        const aza1 = put(s1, "p1", BS48_049, 1, false)
        const ally1 = put(s1, "p1", BS48_RV005, 1, true)
        s1.players.p1.hand = [MAGIC_PLAIN]
        s1.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, s1.turn, 0))
        oppDestroyBatch(s1, [aza1.instanceId, ally1.instanceId])
        handleAction(s1, "p1", { type: "resolveChoice", instanceId: ally1.instanceId })
        handleAction(s1, "p1", { type: "resolveChoice" }) // 1体だけ確定
        assert(s1.pendingChoice?.kind === "option", "BS48-049 1体だけ残す: 破棄するマジック選択")
        handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options!.find((o) => o.includes("フィールド"))! })
        assert(s1.pendingChoice === null, "BS48-049 1体だけ残す: 完了")
        assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === aza1.instanceId), "BS48-049 1体だけ残す: 選ばれなかった体は破壊")
        assert(s1.players.p1.field.spirits.some((x) => x.instanceId === ally1.instanceId) && ally1.isRested === true, "BS48-049 1体だけ残す: 選んだ体は疲労のまま残る")
        assert(s1.players.p1.field.magics.length === 0 && s1.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049 1体だけ残す: フィールドのマジックだけ破棄")

        // 9c. 2体同時破壊・対話で断る（0体）→ 2体とも破壊、マジック破棄なし
        const s0 = game("bs48-049-destroy-0", true)
        const aza0 = put(s0, "p1", BS48_049, 1)
        const ally0 = put(s0, "p1", BS48_RV005, 1)
        s0.players.p1.hand = [MAGIC_PLAIN]
        oppDestroyBatch(s0, [aza0.instanceId, ally0.instanceId])
        handleAction(s0, "p1", { type: "resolveChoice" }) // 0体で断る
        assert(s0.pendingChoice === null, "BS48-049 断り: 完了")
        assert(s0.players.p1.field.spirits.length === 0, "BS48-049 断り: 2体とも破壊")
        assert(s0.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049 断り: マジックは破棄されない")

        // 9d. 手札0枚でフィールドのマジックだけ1枚（2体同時破壊）→ 最大1体だけ残る
        const sFieldOnly = game("bs48-049-destroy-fieldonly", true)
        const azaF = put(sFieldOnly, "p1", BS48_049, 1)
        const allyF = put(sFieldOnly, "p1", BS48_RV005, 1)
        sFieldOnly.players.p1.hand = []
        sFieldOnly.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, sFieldOnly.turn, 0))
        oppDestroyBatch(sFieldOnly, [azaF.instanceId, allyF.instanceId])
        assert(sFieldOnly.pendingChoice?.counter?.max === 1, `BS48-049 手札0フィールド1: 上限は1体（実測 ${sFieldOnly.pendingChoice?.counter?.max}）`)
        handleAction(sFieldOnly, "p1", { type: "resolveChoice", instanceId: azaF.instanceId })
        handleAction(sFieldOnly, "p1", { type: "resolveChoice" })
        assert(sFieldOnly.pendingChoice?.kind === "option" && sFieldOnly.pendingChoice.options?.[0]?.includes("フィールド") === true, "BS48-049 手札0フィールド1: フィールドのマジックが選ばれる")
        handleAction(sFieldOnly, "p1", { type: "resolveChoice", option: sFieldOnly.pendingChoice!.options![0]! })
        assert(sFieldOnly.players.p1.field.spirits.some((x) => x.instanceId === azaF.instanceId), "BS48-049 手札0フィールド1: 選んだ1体が残る")
        assert(!sFieldOnly.players.p1.field.spirits.some((x) => x.instanceId === allyF.instanceId), "BS48-049 手札0フィールド1: もう1体は破壊")
        assert(sFieldOnly.players.p1.field.magics.length === 0 && sFieldOnly.players.p1.trashCards.includes(TEST_RAKUGOKU_MAGIC), "BS48-049 手札0フィールド1: フィールドマジック破棄")
    }

    console.log("=== 10. BS48-049-e2: 複数体同時バウンス／手元／デッキ／除外＋消滅・自分効果・バトル ===")
    {
        const oppBounceBatch = (s: GameState, insts: ReturnType<typeof createInstance>[], kind: "hand" | "tegamoto" | "deckTop" | "excluded", byPid: PlayerId = "p2"): void => {
            const src = put(s, byPid, VANILLA, 1)
            s.currentEffectSource = { pid: byPid, cardId: VANILLA, instanceId: src.instanceId, type: "spirit", colors: ["red"] }
            for (const inst of insts) {
                if (kind === "excluded") {
                    inst.waiting = { kind: "return", event: inst.instanceId, to: "excluded", ...(byPid === "p2" ? { byOpponent: true as const } : {}), sourcePid: byPid, sourceType: "spirit" }
                } else {
                    markBounce(s, "p1", inst, kind, "テスト同時バウンス")
                }
            }
            delete s.currentEffectSource
            flushBounces(s)
        }

        // 10a. 2体同時手札戻し・対話で1体だけ残して1体戻す
        const sB1 = game("bs48-049-bounce-1", true)
        const bAza = put(sB1, "p1", BS48_049, 1, false)
        const bAlly = put(sB1, "p1", BS48_RV005, 1, true)
        sB1.players.p1.hand = [MAGIC_PLAIN]
        sB1.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, sB1.turn, 0))
        oppBounceBatch(sB1, [bAza, bAlly], "hand")
        assert(sB1.pendingChoice?.kind === "target" && sB1.pendingChoice.revivePickMany?.mode === "bounce" && sB1.pendingChoice.counter?.max === 2, "BS48-049 2体同時手札戻し: 複数選択が出る")
        handleAction(sB1, "p1", { type: "resolveChoice", instanceId: bAlly.instanceId })
        handleAction(sB1, "p1", { type: "resolveChoice" }) // 1体だけ確定
        assert(sB1.pendingChoice?.kind === "option", "BS48-049 2体同時手札戻し: マジック破棄選択")
        handleAction(sB1, "p1", { type: "resolveChoice", option: sB1.pendingChoice!.options![0]! })
        assert(sB1.pendingChoice === null, "BS48-049 2体同時手札戻し: 完了")
        assert(sB1.players.p1.field.spirits.some((x) => x.instanceId === bAlly.instanceId) && bAlly.isRested === true, "BS48-049 2体同時手札戻し: 選んだ1体が疲労のまま残る")
        assert(!sB1.players.p1.field.spirits.some((x) => x.instanceId === bAza.instanceId) && sB1.players.p1.hand.includes(BS48_049), "BS48-049 2体同時手札戻し: 選ばなかった1体は手札へ戻る")

        // 10b. 2体同時手札戻し・対話で断る
        const sB0 = game("bs48-049-bounce-0", true)
        const b0A = put(sB0, "p1", BS48_049, 1)
        const b0B = put(sB0, "p1", BS48_RV005, 1)
        sB0.players.p1.hand = [MAGIC_PLAIN]
        oppBounceBatch(sB0, [b0A, b0B], "hand")
        handleAction(sB0, "p1", { type: "resolveChoice" }) // 0体で断る
        assert(sB0.players.p1.field.spirits.length === 0 && sB0.players.p1.hand.includes(BS48_049) && sB0.players.p1.hand.includes(BS48_RV005), "BS48-049 手札戻し断り: 2体とも手札へ")
        assert(sB0.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049 手札戻し断り: マジック破棄なし")

        // 10c. 手元・デッキ・除外の2体同時離脱（非対話）→ 2枚破棄で2体とも同じ状態で残る
        for (const kind of ["tegamoto", "deckTop", "excluded"] as const) {
            const s = game(`bs48-049-bounce-${kind}`)
            const u1 = put(s, "p1", BS48_049, 1, false)
            const u2 = put(s, "p1", BS48_RV005, 1, true)
            s.players.p1.hand = [MAGIC_PLAIN]
            s.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, s.turn, 0))
            oppBounceBatch(s, [u1, u2], kind)
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === u1.instanceId) && u1.isRested === false, `BS48-049 ${kind}: 1体目回復のまま残る`)
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === u2.instanceId) && u2.isRested === true, `BS48-049 ${kind}: 2体目疲労のまま残る`)
            assert(s.players.p1.field.magics.length === 0 && !s.players.p1.hand.includes(MAGIC_PLAIN), `BS48-049 ${kind}: 手札＋フィールドのマジック2枚が破棄された`)
        }

        // 10d. 消滅では働かない（Q7725：残れないので破棄もできない）
        const sVan = game("bs48-049-vanish")
        const vAza = put(sVan, "p1", BS48_049, 1)
        sVan.players.p1.hand = [MAGIC_PLAIN]
        sVan.players.p1.field.magics.push(createInstance(TEST_RAKUGOKU_MAGIC, sVan.turn, 0))
        oppLeave(sVan, vAza, "vanish", "p2")
        assert(!sVan.players.p1.field.spirits.some((x) => x.instanceId === vAza.instanceId), "BS48-049 消滅: 残れない")
        assert(sVan.players.p1.hand.includes(MAGIC_PLAIN) && sVan.players.p1.field.magics.length === 1, "BS48-049 消滅: マジックも破棄されない")

        // 10e. 自分の効果では働かない／バトル破壊では働かない
        const sOwn = game("bs48-049-own")
        const oAza = put(sOwn, "p1", BS48_049, 1)
        sOwn.players.p1.hand = [MAGIC_PLAIN]
        oppLeave(sOwn, oAza, "destroy", "p1")
        assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === oAza.instanceId), "BS48-049 自分効果: 働かない")
        assert(sOwn.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049 自分効果: マジック破棄されない")

        const sBat = game("bs48-049-battle")
        const bBat = put(sBat, "p1", BS48_049, 1)
        sBat.players.p1.hand = [MAGIC_PLAIN]
        destroySpirit(sBat, "p1", bBat.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === bBat.instanceId), "BS48-049 バトル破壊: 働かない")
        assert(sBat.players.p1.hand.includes(MAGIC_PLAIN), "BS48-049 バトル破壊: マジック破棄されない")
    }
} finally {
    CARD_DB.delete(TEST_SOZO_A)
    CARD_DB.delete(TEST_SOZO_B)
    CARD_DB.delete(TEST_SOZO_LEAVE)
    CARD_DB.delete(TEST_RAKUGOKU_MAGIC)
}

console.log("すべてのチェックに合格しました 🎉（part2138）")
