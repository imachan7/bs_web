// smoke パート2198（WAVE1-SAGA u05：BS48-075・BS48-084・SD49-005 と部品 WS-6・WS-9・WS-14 の検証）
import {
    act as rawAct,
    assert,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveCost } from "../../shared/cost"
import { countSymbols } from "../../shared/rules"
import { braveCostAsFor } from "../../shared/rules/constraints"
import { attachBrave } from "../../server/src/logic/brave"
import { burstActivationFee } from "../../server/src/logic/burstActivationFee"

setCardLookup(getCard)

const TRISHULA = "BS48-075" // 破壊龍槍トリシューラ（紫・神話ブレイヴ）
const GODBLADE = "BS48-084" // 神魔剣ゴッドブレイド（青・神話ブレイヴ）
const ZODIAC = "SD49-005" // 十二星槍ゾディアックランサー（6色・神話ブレイヴ）

const SHIVA = "BS48-X09" // 破壊の創界神シヴァ（紫・創界神/インディーダ）
const DAN = "BS47-10thX02" // 創界神ダン（6色・創界神/光導/ウル）
const MOTHER = "BS48-028" // マザーエイリゴン（紫・死竜・コスト6）
const PISCES = "SD49-002" // 甲冑双魚ピスケ・オステウス（光導・コスト5）
const CRUSADER_ACCEL = "BS37-013" // クルセイダードラゴン（死竜・手札【アクセル】コア2個除去）
const SD34_TARGET = "SD34-001" // 死竜（相手による破壊時＆消滅時に相手ネクサス1つ破壊）
const ULT_C4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NORMAL_NEXUS = "BS01-102" // 燃えさかる戦場（通常ネクサス・Lv1維持コア0）
const SANSATSU = "BS15-074" // 三札之術（ライフ減少後バースト）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（セット中効果を受けない・ライフ減少後バースト）
const ZEKOU = "SD06-016" // 絶甲氷盾（フラッシュマジック）

// テスト専用カード（消滅時/破壊時チェック用の創界神・指定アタック光導スピリット・高BPブロッカー）
const TEST_GW_DESTROYER = "ZTEST2198-GW-DESTROYER"
const TEST_KODO_DIRECT = "ZTEST2198-KODO-DIRECT"
const TEST_BLOCKER_SAME_BP = "ZTEST2198-BLOCKER-SAME"
const TEST_SPIRIT_C4 = "ZTEST2198-SPIRIT-C4"
const TEST_IDS = [TEST_GW_DESTROYER, TEST_KODO_DIRECT, TEST_BLOCKER_SAME_BP, TEST_SPIRIT_C4]

function registerTestCards(): void {
    const baseSpirit = getCard(VANILLA_RED)
    const baseGw = getCard(SHIVA)

    // 創界神ネクサス自身の【神技】で相手スピリット破壊／コア除去するテスト用インディーダ創界神
    CARD_DB.set(TEST_GW_DESTROYER, {
        ...baseGw,
        cardId: TEST_GW_DESTROYER,
        name: "テスト破壊創界神",
        colors: ["purple"],
        family: ["創界神", "インディーダ"],
        effect: "",
        effects: [
            {
                id: `${TEST_GW_DESTROYER}-e1`,
                kind: "activated",
                levels: null,
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "destroy", count: 1 },
                },
            },
            {
                id: `${TEST_GW_DESTROYER}-e2`,
                kind: "activated",
                levels: null,
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "removeCores", from: ["spirit"], count: 2 },
                },
            },
        ],
    } as CardData)

    // 指定アタック持ちの光導・コスト5スピリット（WS-14 指定ブロック除外の検証用）
    CARD_DB.set(TEST_KODO_DIRECT, {
        ...baseSpirit,
        cardId: TEST_KODO_DIRECT,
        name: "テスト指定アタック光導",
        colors: ["red"],
        cost: 5,
        family: ["光導"],
        levels: [
            { level: 1, cores: 1, bp: 5000 },
            { level: 2, cores: 3, bp: 8000 },
        ],
        effect: "",
        effects: [
            {
                id: `${TEST_KODO_DIRECT}-e1`,
                kind: "constraintGrant",
                levels: [1, 2],
                target: "ownAll",
                filter: { family: "光導" },
                constraint: { type: "canDirectAttack", targetFilter: "any" },
            },
        ],
    } as CardData)

    // SD49-002(Lv1 BP5000)＋SD49-005(+3000)＝8000 と相打ちになるBP8000スピリット
    CARD_DB.set(TEST_BLOCKER_SAME_BP, {
        ...baseSpirit,
        cardId: TEST_BLOCKER_SAME_BP,
        name: "テスト相打ちブロッカー",
        colors: ["red"],
        cost: 5,
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        effect: "",
        effects: [],
    } as CardData)

    // コスト4の通常スピリット（BS48-084-e3 の対象外チェック用）
    CARD_DB.set(TEST_SPIRIT_C4, {
        ...baseSpirit,
        cardId: TEST_SPIRIT_C4,
        name: "テストコスト4スピリット",
        colors: ["red"],
        cost: 4,
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effect: "",
        effects: [],
    } as CardData)
}

function cleanupTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

function act(state: GameState, pid: PlayerId, action: Parameters<typeof rawAct>[2], label: string): void {
    const err = rawAct(state, pid, action)
    assert(err === null, `${label}（失敗: ${err ?? ""}）`)
}

function makeGame(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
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

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return brave
}

registerTestCards()
try {
    console.log("=== 前提: 対象3枚と主要補助カードの機械確認 ===")
    {
        assert(getCard(TRISHULA).name === "破壊龍槍トリシューラ", "BS48-075 名称確認")
        assert(getCard(GODBLADE).name === "神魔剣ゴッドブレイド", "BS48-084 名称確認")
        assert(getCard(ZODIAC).name === "十二星槍ゾディアックランサー", "SD49-005 名称確認")
        assert(getCard(SHIVA).family.includes("インディーダ"), "BS48-X09 インディーダ確認")
        assert(getCard(DAN).family.includes("光導"), "BS47-10thX02 光導確認")
        assert(getCard(CRUSADER_ACCEL).family.includes("死竜"), "BS37-013 死竜確認")
        assert(getCard(SD34_TARGET).effects.length >= 1, "SD34-001 破壊時/消滅時効果確認")
    }

    console.log("=== 1. BS48-075-e1（スピリット合体中アタック時：無色化＆コア2個以下破壊）===")
    {
        // 動く場面：無色化して紫シンボルが減り、コア2個以下の相手スピリットを破壊
        const s = makeGame("p2198-075-e1-ok")
        const host = putSpirit(s, "p1", MOTHER, 2)
        combineBrave(s, "p1", host, TRISHULA)
        const oppWeak = putSpirit(s, "p2", VANILLA_RED, 2)
        const oppHeavy = putSpirit(s, "p2", VANILLA_RED, 3)

        const purpleBefore = countSymbols(s.players.p1, ["purple"])
        assert(purpleBefore >= 2, `合体直後は紫シンボルが2以上（実際: ${purpleBefore}）`)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "トリシューラ合体スピリットのアタック")

        assert(host.colorless === true, "アタック時効果で無色化される")
        const purpleAfter = countSymbols(s.players.p1, ["purple"])
        assert(purpleAfter === 0, `無色化後は紫シンボルが0になる（実際: ${purpleAfter}）`)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "コア2個以下のスピリットが破壊される")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHeavy.instanceId), "コア3個のスピリットは破壊されない")
    }
    {
        // 動く場面：コア2個以下のアルティメットも破壊できる
        const s = makeGame("p2198-075-e1-ult")
        const host = putSpirit(s, "p1", MOTHER, 2)
        combineBrave(s, "p1", host, TRISHULA)
        const oppUlt = putUltimate(s, "p2", ULT_C4, 2)
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "トリシューラ合体スピリットのアタック（対アルティメット）")
        assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "コア2個以下のアルティメットが破壊される")
    }
    {
        // 動かない場面：コア3個以上のスピリットしかいない場合は破壊されない
        const s = makeGame("p2198-075-e1-none")
        const host = putSpirit(s, "p1", MOTHER, 2)
        combineBrave(s, "p1", host, TRISHULA)
        const oppHeavy = putSpirit(s, "p2", VANILLA_RED, 3)
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "対象なしアタック")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHeavy.instanceId), "コア3個のみなら破壊されない")
    }

    console.log("=== 2. BS48-075-e2（WS-6：創界神合体中・死竜/創界神による破壊・消滅・BP比べ破壊で相手効果抑止）===")
    {
        // 動く場面1（創界神ネクサスの効果による破壊）
        const s = makeGame("p2198-075-e2-gw-destroy")
        const gw = putGrandwalker(s, "p1", TEST_GW_DESTROYER, 4)
        combineBrave(s, "p1", gw, TRISHULA)
        const ownNexus = putNexus(s, "p1", NORMAL_NEXUS, 0)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppTarget = putSpirit(s, "p2", SD34_TARGET, 1)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "フラッシュを開くためのアタック")
        act(s, "p2", { type: "pass" }, "p2フラッシュパス")
        act(
            s,
            "p1",
            { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_DESTROYER}-e1` },
            "創界神ネクサス効果でSD34-001を破壊",
        )
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "相手SD34-001が破壊された")
        assert(
            s.players.p1.field.nexuses.some((n) => n.instanceId === ownNexus.instanceId),
            "創界神ネクサスによる破壊で相手破壊時効果が抑止され、自分のネクサスが破壊されない",
        )
    }
    {
        // 動く場面2（創界神ネクサスの効果による消滅）
        const s = makeGame("p2198-075-e2-gw-vanish")
        const gw = putGrandwalker(s, "p1", TEST_GW_DESTROYER, 4)
        combineBrave(s, "p1", gw, TRISHULA)
        const ownNexus = putNexus(s, "p1", NORMAL_NEXUS, 0)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppTarget = putSpirit(s, "p2", SD34_TARGET, 2)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "フラッシュを開くためのアタック")
        act(s, "p2", { type: "pass" }, "p2フラッシュパス")
        act(
            s,
            "p1",
            { type: "activateAbility", instanceId: gw.instanceId, effectId: `${TEST_GW_DESTROYER}-e2` },
            "創界神ネクサス効果でSD34-001のコアを0にして消滅",
        )
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "相手SD34-001が消滅した")
        assert(
            s.players.p1.field.nexuses.some((n) => n.instanceId === ownNexus.instanceId),
            "WS-6：消滅でも相手消滅時効果が抑止され、自分のネクサスが破壊されない",
        )
    }
    {
        // 動く場面3（死竜スピリットによるBP比べ破壊）
        const s = makeGame("p2198-075-e2-bp-destroy")
        const gw = putGrandwalker(s, "p1", SHIVA, 4)
        combineBrave(s, "p1", gw, TRISHULA)
        const ownNexus = putNexus(s, "p1", NORMAL_NEXUS, 0)
        const shiryuu = putSpirit(s, "p1", MOTHER, 3) // 高BP死竜
        const oppTarget = putSpirit(s, "p2", SD34_TARGET, 1) // 低BP

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: shiryuu.instanceId }, "死竜スピリットのアタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "block", instanceId: oppTarget.instanceId }, "SD34-001でブロック")
        act(s, "p2", { type: "pass" }, "フラッシュ②p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ②p1パス")

        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "BP比べで相手SD34-001が破壊された")
        assert(
            s.players.p1.field.nexuses.some((n) => n.instanceId === ownNexus.instanceId),
            "死竜のBP比べ破壊でも相手破壊時効果が抑止される",
        )
    }
    {
        // 動かない場面1（Q20670：手札の死竜カードの【アクセル】による消滅は抑止されない）
        const s = makeGame("p2198-075-e2-q20670-accel")
        const gw = putGrandwalker(s, "p1", SHIVA, 4)
        combineBrave(s, "p1", gw, TRISHULA)
        const ownNexus = putNexus(s, "p1", NORMAL_NEXUS, 0)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppTarget = putSpirit(s, "p2", SD34_TARGET, 2)
        s.players.p1.hand.push(CRUSADER_ACCEL)
        const handIdx = s.players.p1.hand.length - 1

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "フラッシュを開くためのアタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        const accelEid = getCard(CRUSADER_ACCEL).effects.find((e) => e.kind === "handActivated")!.id
        act(s, "p1", { type: "useHandAbility", handIndex: handIdx, effectId: accelEid }, "手札の死竜【アクセル】を使用")

        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "【アクセル】で相手SD34-001が消滅した")
        assert(
            !s.players.p1.field.nexuses.some((n) => n.instanceId === ownNexus.instanceId),
            "Q20670：手札の死竜【アクセル】では抑止されず、相手の消滅時効果で自分のネクサスが破壊される",
        )
    }
    {
        // 動かない場面2（合体種別違い：BS48-075をスピリット合体中にしても【ネクサス合体中】のe2は働かない）
        const s = makeGame("p2198-075-e2-wrong-host")
        const ownNexus = putNexus(s, "p1", NORMAL_NEXUS, 0)
        const shiryuu = putSpirit(s, "p1", MOTHER, 3)
        combineBrave(s, "p1", shiryuu, TRISHULA)
        const oppTarget = putSpirit(s, "p2", SD34_TARGET, 3) // コア3なのでe1のアタック時破壊は避ける

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: shiryuu.instanceId }, "スピリット合体中トリシューラのアタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "block", instanceId: oppTarget.instanceId }, "SD34-001でブロック")
        act(s, "p2", { type: "pass" }, "フラッシュ②p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ②p1パス")

        assert(
            !s.players.p1.field.nexuses.some((n) => n.instanceId === ownNexus.instanceId),
            "スピリット合体中では【ネクサス合体中】のe2が働かず、相手破壊時効果で自分のネクサスが破壊される",
        )
    }

    console.log("=== 3. BS48-084-e1（合体中コスト0）===")
    {
        const s = makeGame("p2198-084-e1")
        const ult = putUltimate(s, "p1", ULT_C4, 1) // コスト4
        const brave = createInstance(GODBLADE, s.turn, 1) // コスト5
        s.players.p1.field.spirits.push(brave)
        refreshLevelAsOverrides(s)
        assert(braveCostAsFor(s, "p1", brave) === undefined, "合体前ブレイヴはコスト0化されない（元コスト5）")

        s.players.p1.field.spirits = []
        attachBrave(s, "p1", ult, brave)
        refreshLevelAsOverrides(s)
        assert(braveCostAsFor(s, "p1", brave, ult) === 0, "アルティメット合体中のブレイヴコストは0になる")
    }

    console.log("=== 4. BS48-084-e2（WS-9：アルティメット合体中アタック時・相手バースト発動コスト+3）===")
    {
        // 動く場面1（支払い成立：3コア払って発動）
        const s = makeGame("p2198-084-e2-pay-ok", true)
        const ult = putUltimate(s, "p1", ULT_C4, 1)
        combineBrave(s, "p1", ult, GODBLADE)
        placeBurst(s, "p2", SANSATSU)
        s.players.p2.reserve = 5

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: ult.instanceId }, "ゴッドブレイド合体アルティメットのアタック")
        assert(burstActivationFee(s, "p2", SANSATSU, "set") === 3, "アタック中のバースト発動追加コストは3")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "takeLife" }, "ライフで受ける")
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate !== undefined, "バースト発動確認が出る")
        assert(s.pendingChoice?.prompt.includes("コスト3を支払います") === true, "確認文に3コスト支払いが含まれる")
        // ライフ減少（ULT_C4＋GODBLADE＝2点）でリザーブは 5+2=7。ここから3コア支払って三札之術を発動
        act(s, "p2", { type: "resolveChoice", option: s.pendingChoice?.options?.[0] ?? "はい" }, "3コスト支払ってバースト発動")
        assert(s.players.p2.reserve === 4, `バースト発動で3コア支払われた（期待:4, 実際:${s.players.p2.reserve}）`)
        assert(s.players.p2.burst === null, "バーストが発動した")
    }
    {
        // 動く場面2（Q20673：コア不足で発動できず伏せたまま）
        const s = makeGame("p2198-084-e2-q20673-cant-pay", true)
        const ult = putUltimate(s, "p1", ULT_C4, 1)
        combineBrave(s, "p1", ult, GODBLADE)
        placeBurst(s, "p2", SANSATSU)
        s.players.p2.reserve = 0 // ライフ2点増えても2コアしかない（3に足りない）

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: ult.instanceId }, "アタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "takeLife" }, "ライフで受ける")

        assert(s.pendingChoice?.burstActivate === undefined, "Q20673：コア不足ならバースト発動確認は出ない")
        assert(s.players.p2.burst === SANSATSU, "Q20673：発動できず伏せたまま残る")
    }
    {
        // 動く場面3（Q20674：効果を受けないバースト『選ばれし探索者アレックス』にも効く）
        const s = makeGame("p2198-084-e2-q20674-alex", true)
        const ult = putUltimate(s, "p1", ULT_C4, 1)
        combineBrave(s, "p1", ult, GODBLADE)
        placeBurst(s, "p2", ALEX)
        s.players.p2.reserve = 0 // ライフ減少後2コア（3に足りない）

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: ult.instanceId }, "アタック")
        assert(burstActivationFee(s, "p2", ALEX, "set") === 3, "Q20674：アレックスに対しても発動コストは3")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "takeLife" }, "ライフで受ける")

        assert(s.pendingChoice?.burstActivate === undefined, "Q20674：効果を受けないアレックスでもコア不足なら発動不可")
        assert(s.players.p2.burst === ALEX, "Q20674：アレックスは伏せたまま")
    }
    {
        // 動かない場面1（別のスピリットがアタック中＝合体アルティメット本人はアタックしていない）
        const s = makeGame("p2198-084-e2-other-attack", true)
        const ult = putUltimate(s, "p1", ULT_C4, 1)
        combineBrave(s, "p1", ult, GODBLADE)
        const other = putSpirit(s, "p1", VANILLA_RED, 1)
        placeBurst(s, "p2", SANSATSU)
        s.players.p2.reserve = 0

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: other.instanceId }, "別のスピリットでアタック")
        assert(burstActivationFee(s, "p2", SANSATSU, "set") === 0, "WS-9：本人がアタックしていないので発動コストは0")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "takeLife" }, "ライフで受ける")
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate !== undefined, "追加コスト0でバースト発動確認が出る")
        act(s, "p2", { type: "resolveChoice", option: s.pendingChoice?.options?.[0] ?? "はい" }, "追加コスト0でバースト発動")
        assert(s.players.p2.burst === null, "追加コストなしでバーストが発動した")
    }
    {
        // 動かない場面2（創界神ネクサス合体中ではアルティメット合体中のe2は働かない）
        const s = makeGame("p2198-084-e2-gw-host")
        const gw = putGrandwalker(s, "p1", SHIVA, 2)
        combineBrave(s, "p1", gw, GODBLADE)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        placeBurst(s, "p2", SANSATSU)
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "アタック")
        assert(burstActivationFee(s, "p2", SANSATSU, "set") === 0, "ネクサス合体中ではバースト追加コストは0")
    }

    console.log("=== 5. BS48-084-e3（ネクサス合体中【神技：1】コスト3以下破壊）===")
    {
        // 動く場面
        const s = makeGame("p2198-084-e3-ok")
        const gw = putGrandwalker(s, "p1", SHIVA, 3)
        const brave = combineBrave(s, "p1", gw, GODBLADE)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppC1 = putSpirit(s, "p2", VANILLA_RED, 1)
        const oppC4 = putSpirit(s, "p2", TEST_SPIRIT_C4, 1)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "アタック")
        act(s, "p2", { type: "pass" }, "p2フラッシュパス")
        act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-084-e3" }, "神技：1でコスト3以下破壊")

        assert(gw.cores === 2, "創界神ネクサスのコアが1個減った")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC1.instanceId), "コスト1スピリットが破壊された")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC4.instanceId), "コスト4スピリットは残る")
    }
    {
        // 動かない場面：コスト4以上しかいない場合、破壊されない
        const s = makeGame("p2198-084-e3-none")
        const gw = putGrandwalker(s, "p1", SHIVA, 3)
        const brave = combineBrave(s, "p1", gw, GODBLADE)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppC4 = putSpirit(s, "p2", TEST_SPIRIT_C4, 1)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "アタック")
        act(s, "p2", { type: "pass" }, "p2フラッシュパス")
        const errNoTarget = rawAct(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS48-084-e3" })
        assert(errNoTarget !== null, "対象なし神技：1は発動できない")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC4.instanceId), "コスト4は破壊されない")
    }

    console.log("=== 6. SD49-005-e1（軽減シンボルを6色としても扱う）===")
    {
        const s = makeGame("p2198-sd49-e1")
        const zCard = getCard(ZODIAC)
        assert(effectiveCost(s, "p1", zCard) === 5, "シンボル無しならコスト5")
        putSpirit(s, "p1", VANILLA_RED, 1) // 赤シンボル1
        assert(effectiveCost(s, "p1", zCard) === 4, "赤シンボル1で神軽減1を満たしコスト4になる")
    }

    console.log("=== 7. SD49-005-e2 & e3（WS-14：通常ブロックでフラッシュ②スキップ・バースト発動可・指定ブロックはスキップせず・BP勝ち相手のみ破壊でライフ-1）===")
    {
        // 動く場面1（通常ブロックでフラッシュ②を飛ばし、BP勝ちでライフ-1、さらにライフ減少後バーストを発動可能）
        const s = makeGame("p2198-sd49-e2-e3-normal-block", true)
        const host = putSpirit(s, "p1", PISCES, 1) // Lv1 BP5000 + 3000 = 8000
        combineBrave(s, "p1", host, ZODIAC)
        const oppBlocker = putSpirit(s, "p2", VANILLA_RED, 1) // BP1000
        s.players.p2.hand.push(ZEKOU) // フラッシュ②があれば撃てるマジック
        placeBurst(s, "p2", SANSATSU) // ライフ減少後バースト
        const lifeBefore = s.players.p2.life

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "ゾディアックランサー合体スピリットのアタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }, "通常ブロック宣言")

        assert(s.isFlashTiming === false, "WS-14：通常ブロック後にフラッシュ②が開かない")
        assert(s.players.p2.life === lifeBefore - 1, "SD49-005-e3：BP比べで相手だけ破壊し相手ライフが1減った")
        // Q19788〜Q19795：フラッシュ②を飛ばしてもバーストは発動可能
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate !== undefined, "WS-14：フラッシュ②スキップ下でもバースト発動確認が出る")
        act(s, "p2", { type: "resolveChoice", option: s.pendingChoice?.options?.[0] ?? "はい" }, "WS-14：フラッシュ②スキップ下でもバーストは発動できる")
        if (s.pendingChoice) {
            act(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options?.[0] ?? "発動する" }, "宣言済みバーストを適用")
        }
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBlocker.instanceId), "そのままバトル解決され相手ブロッカーが破壊された")
        assert(s.players.p2.burst === null, "バーストが発動した")
    }
    {
        // 動かない場面1（指定アタックでブロックされたときはフラッシュ②を飛ばさない）
        const s = makeGame("p2198-sd49-e2-designated-block")
        const host = putSpirit(s, "p1", TEST_KODO_DIRECT, 1)
        combineBrave(s, "p1", host, ZODIAC)
        const oppBlocker = putSpirit(s, "p2", VANILLA_RED, 1)

        s.phase = "attack"
        act(
            s,
            "p1",
            { type: "attack", instanceId: host.instanceId, targetSpiritInstanceId: oppBlocker.instanceId },
            "指定アタック宣言",
        )
        assert(s.battle?.blockerInstanceId === oppBlocker.instanceId, "指定アタックでブロック成立")
        assert(s.isFlashTiming === true, "WS-14：指定する効果でブロックされたときはフラッシュ②が開く")
    }
    {
        // 動かない場面2（BP相打ちのときはSD49-005-e3で相手ライフは減らない）
        const s = makeGame("p2198-sd49-e3-tie")
        const host = putSpirit(s, "p1", PISCES, 1) // BP5000 + 3000 = 8000
        combineBrave(s, "p1", host, ZODIAC)
        const oppSame = putSpirit(s, "p2", TEST_BLOCKER_SAME_BP, 1) // BP8000
        const lifeBefore = s.players.p2.life

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "block", instanceId: oppSame.instanceId }, "同BPでブロック")

        assert(s.players.p2.life === lifeBefore, "相打ち（両方破壊）では相手ライフは減らない")
    }
    {
        // 動かない場面3（創界神ネクサス合体中では【スピリット合体中】のe2は働かずフラッシュ②が開く）
        const s = makeGame("p2198-sd49-e2-gw-host")
        const gw = putGrandwalker(s, "p1", DAN, 2)
        combineBrave(s, "p1", gw, ZODIAC)
        const attacker = putSpirit(s, "p1", PISCES, 1)
        const oppBlocker = putSpirit(s, "p2", VANILLA_RED, 1)

        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "別スピリットのアタック")
        act(s, "p2", { type: "pass" }, "フラッシュ①p2パス")
        act(s, "p1", { type: "pass" }, "フラッシュ①p1パス")
        act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }, "通常ブロック")
        assert(s.isFlashTiming === true, "ネクサス合体中ではフラッシュ②スキップは働かない")
    }

    console.log("=== 8. SD49-005-e4（ネクサス合体中【神域】自分のエンドステップ：光導スピリット全回復）===")
    {
        // 動く場面（自分のエンドステップで光導だけ回復、非光導は疲労のまま）
        const s = makeGame("p2198-sd49-e4-ok")
        const gw = putGrandwalker(s, "p1", DAN, 2)
        combineBrave(s, "p1", gw, ZODIAC)
        const kodo = putSpirit(s, "p1", PISCES, 1)
        const nonKodo = putSpirit(s, "p1", VANILLA_RED, 1)
        kodo.isRested = true
        nonKodo.isRested = true

        s.phase = "attack"
        act(s, "p1", { type: "endTurn" }, "自分のターン終了（エンドステップ通過）")
        assert(!s.players.p1.field.spirits.find((sp) => sp.instanceId === kodo.instanceId)!.isRested, "光導スピリットが回復した")
        assert(s.players.p1.field.spirits.find((sp) => sp.instanceId === nonKodo.instanceId)!.isRested, "非光導スピリットは疲労のまま")
    }
    {
        // 動かない場面（スピリット合体中ではエンドステップ回復は働かない）
        const s = makeGame("p2198-sd49-e4-spirit-host")
        const kodo = putSpirit(s, "p1", PISCES, 1)
        combineBrave(s, "p1", kodo, ZODIAC)
        kodo.isRested = true

        s.phase = "attack"
        act(s, "p1", { type: "endTurn" }, "自分のターン終了")
        assert(kodo.isRested === true, "スピリット合体中では【ネクサス合体中】のe4は働かない")
    }

    summary()
} finally {
    cleanupTestCards()
}
