// smoke パート2432（BS53-TX03 緑の世界 / 緑の自然神・voidCoreGainToDraw 任意確認の全経路。docs/design/TENSEI_PLAN_BS53B.md・Q23123〜Q23132）
import {
    assert,
    createGame,
    destroyNexus,
    destroySpirit,
    enableSoulCore,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const GREEN_WORLD = "BS53-TX03" // 緑の世界（緑・ネクサス・コスト3・起幻）
const GREEN_GOD = "BS53-TX03_B" // 緑の自然神（緑・スピリット・コスト6・起幻/樹魔）
const FRUIT_REBIRTH = "BS52-062" // 命の果実 -原種-（緑・ネクサス・コスト4・起幻・cores:voidCore）
const FRUIT_REBIRTH_B = "BS52-062_B" // 命の果実の精ドライアッド（緑・スピリット・コスト6）
const WOLF_COST4 = "BS52-025" // 狼王ガウルシード（緑・スピリット・コスト4・起幻・召喚時ボイドコア+1）
const EAGLE_COST8 = "BS52-028" // 翼王クラウンイーグル（緑・スピリット・コスト8・起幻）
const POLLUX = "BS42-XX02" // 道化神ポルック＆カスター（voidCoreEffectRepeat）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const HIGH_COST_OPP = "BS52-028" // コスト8（コスト7以上の相手スピリット用）

// テスト専用カード（Q23128〜Q23130・5経路の任意 voidCoreGainToDraw 検証用。終了時に CARD_DB から削除する）
const TEST_GW = "TP2432-GW" // 緑・起幻の創界神ネクサス
const TEST_RAMP2 = "TP2432-RAMP2" // 緑・起幻・ボイドからコア2個増やすスピリット
const TEST_REVIVE_SELF_VOID = "TP2432-REV-SELF" // 緑・起幻・相手効果消滅/破壊時にボイドから1個自身に置いて残る（Q23130）
const TEST_REVIVE_LIFE = "TP2432-REV-LIFE" // 緑・起幻・cost.voidOneToLife で残る
const TEST_REVIVE_RESERVE_SELF = "TP2432-REV-RES-S" // 緑・起幻・scope:self・alsoVoidCoreToReserve:1
const TEST_REVIVE_RESERVE_ALL = "TP2432-REV-RES-A" // 緑・起幻・scope:ownAll・alsoVoidCoreToReserve:1
const TEST_REVIVE_TO_REVIVED = "TP2432-REV-TO-REV" // 緑・起幻・scope:ownAll・alsoVoidCoreToRevived:1
const TEST_GW_OR_SELF = "TP2432-GW-OR-SELF" // 緑・起幻・placeGrandwalkerCores(orSelf:true) 検証用スピリット
const TEST_NON_KIGEN_RAMP = "TP2432-NON-KIGEN" // 赤・非起幻・ボイドからコア1個増やすスピリット

const TEST_CARDS: CardData[] = [
    {
        cardId: TEST_GW,
        name: "テスト緑創界神",
        type: "nexus",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["創界神", "起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        effects: [],
    },
    {
        cardId: TEST_RAMP2,
        name: "テスト緑起幻2コア増",
        type: "spirit",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TP2432-RAMP2-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "placeCores", from: "void", to: "reserve", count: 2 },
            },
        ],
    },
    {
        cardId: TEST_REVIVE_SELF_VOID,
        name: "テスト緑起幻ボイド残存",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TP2432-REV-SELF-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "self",
                when: { byOpponentEffect: true },
                alsoOnVanishByOpponent: true,
                optional: true,
                cost: { voidOneToSelf: true },
                revived: { rested: true },
            },
        ],
    },
    {
        cardId: TEST_REVIVE_LIFE,
        name: "テスト緑起幻ライフ残存",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TP2432-REV-LIFE-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "self",
                when: { byOpponentEffect: true },
                optional: true,
                cost: { voidOneToLife: true },
                revived: { rested: true },
            },
        ],
    },
    {
        cardId: TEST_REVIVE_RESERVE_SELF,
        name: "テスト緑起幻リザーブ残存自",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TP2432-REV-RES-S-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "self",
                when: { byOpponentEffect: true },
                alsoVoidCoreToReserve: 1,
                revived: { toHand: true },
            },
        ],
    },
    {
        cardId: TEST_REVIVE_RESERVE_ALL,
        name: "テスト緑起幻リザーブ残存全",
        type: "nexus",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        nexusKind: "normal",
        effects: [
            {
                id: "TP2432-REV-RES-A-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "ownAll",
                when: { byOpponentEffect: true },
                alsoVoidCoreToReserve: 1,
                revived: { toHand: true },
            },
        ],
    },
    {
        cardId: TEST_REVIVE_TO_REVIVED,
        name: "テスト緑起幻残存個体コア置",
        type: "nexus",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        nexusKind: "normal",
        effects: [
            {
                id: "TP2432-REV-TO-REV-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "ownAll",
                when: { byOpponentEffect: true },
                optional: true,
                alsoVoidCoreToRevived: 1,
                revived: { rested: true },
            },
        ],
    },
    {
        cardId: TEST_GW_OR_SELF,
        name: "テスト緑起幻創界神or自身",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: TEST_NON_KIGEN_RAMP,
        name: "テスト赤非起幻コア増",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TP2432-NON-KIGEN-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    },
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    enableSoulCore(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function pickOptionMatching(s: GameState, pid: PlayerId, substr: string, label: string): void {
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === pid, `${label}: 選択肢待ち(${pid})が出ていること`)
    const opt = s.pendingChoice!.options!.find((o) => o.includes(substr))
    assert(opt !== undefined, `${label}: "${substr}" を含む選択肢があること (options=${JSON.stringify(s.pendingChoice?.options)})`)
    const err = handleAction(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `${label}: 選択応答が通ること (err=${err})`)
}

function assertVoidDrawPrompt(s: GameState, expectedCardId: string, expectedEffectId: string, label: string): void {
    assert(s.pendingChoice?.kind === "option", `${label}: option 選択待ちが出る`)
    assert(s.pendingChoice?.sourceCardId === expectedCardId, `${label}: sourceCardId=${expectedCardId} (got ${s.pendingChoice?.sourceCardId})`)
    assert(s.pendingChoice?.effectDefId === expectedEffectId, `${label}: effectDefId=${expectedEffectId} (got ${s.pendingChoice?.effectDefId})`)
    assert(s.pendingChoice!.options!.some((o) => o.includes("かわりに1枚ドローする")), `${label}: 「かわりに1枚ドローする」がある`)
    assert(s.pendingChoice!.options!.includes("コアを増やす"), `${label}: 「コアを増やす」がある`)
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        const a = getCard(GREEN_WORLD)
        const b = getCard(GREEN_GOD)
        assert(a.name === "緑の世界" && a.type === "nexus" && a.cost === 3 && a.colors.includes("green") && a.family.includes("起幻"), "BS53-TX03 の基本項目")
        assert(b.name === "緑の自然神" && b.type === "spirit" && b.cost === 6 && b.colors.includes("green") && b.family.includes("起幻"), "BS53-TX03_B の基本項目")
        assert(getCard(FRUIT_REBIRTH).name === "命の果実 -原種-" && getCard(FRUIT_REBIRTH_B).name === "命の果実の精ドライアッド", "BS52-062 の基本項目")
        assert(getCard(WOLF_COST4).cost === 4 && getCard(EAGLE_COST8).cost === 8, "コスト4/コスト8 緑起幻スピリット")
        assert(getCard(POLLUX).name === "道化神ポルック＆カスター", "BS42-XX02 の基本項目")
    }

    console.log("=== 1. BS53-TX03(A) 配置時 & excludeSelf ===")
    {
        const s = game("tx03-deploy", true)
        s.players.p1.hand.push(GREEN_WORLD)
        const resBefore = s.players.p1.reserve
        const handBefore = s.players.p1.hand.length
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: s.players.p1.hand.length - 1, cores: 0 }) === null, "緑の世界配置")
        // 配置時効果の任意確認（自身の #3 は excludeSelf:true なのでドロー置換は出ない）
        pickOptionMatching(s, "p1", "発動する", "緑の世界配置時")
        assert(!s.pendingChoice, "自身の配置時コア増では自身の #3 ドロー置換確認は出ない")
        // コスト3(軽減なし)で -3、ボイドから +1 → -2
        assert(s.players.p1.reserve === resBefore - 3 + 1, `A-#2(動く): 配置時ボイドから+1 (reserve=${s.players.p1.reserve})`)
        assert(s.players.p1.hand.length === handBefore - 1, "A-#3(動かない/excludeSelf): ドローしていない")

        // 2枚目の緑の世界を配置したときは、1枚目の #3 でドロー置換の確認が出る
        s.players.p1.hand.push(GREEN_WORLD)
        const hand2 = s.players.p1.hand.length
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: s.players.p1.hand.length - 1, cores: 0 }) === null, "2枚目緑の世界配置")
        pickOptionMatching(s, "p1", "発動する", "2枚目配置時")
        assertVoidDrawPrompt(s, GREEN_WORLD, "BS53-TX03-e2", "2枚目配置時に対する1枚目緑の世界の置換確認")
        pickOptionMatching(s, "p1", "かわりに1枚ドローする", "2枚目配置時ドロー置換")
        assert(s.players.p1.hand.length === hand2, "1枚目の #3 で1枚ドローに置換できた")
    }

    console.log("=== 2. BS53-TX03(A) 《転醒》 動く／動かない & Q23123〜Q23125 ===")
    {
        // Q23125(a): 相手スピリットのアタックによる疲労 → ソウルコアを置いて裏返る＋カウント+1＋B-#2 転醒時デッキ下戻し
        const s = game("tx03-rebirth-opp-atk", true)
        const gw = putOnField(s, "p1", GREEN_WORLD, 0)
        const opp = putOnField(s, "p2", VANILLA, 1) // コスト1（コスト6以下）
        s.turnPlayer = "p2"
        s.phase = "attack"
        assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "相手アタック")
        pickOptionMatching(s, "p1", "緑の世界", "Q23125(アタック疲労): 転醒確認")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === gw.instanceId && x.cardId === GREEN_GOD), "A-#1/Q23123-25(動く): 相手アタック疲労で緑の自然神へ裏返る")
        assert(s.players.p1.count === 1, "B-#1/Q23124(動く): 裏返ってカウント+1")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === gw.instanceId, "A-#1: ソウルコアが置かれている")
        // 相手スピリットは疲労状態かつコスト1なので B-#2 転醒時でデッキ下へ戻る
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "B-#2(転醒時・動く): 疲労コスト6以下の相手がデッキ下へ戻った")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "B-#2(転醒時・動く): デッキ下にある")

        // Q23125(b): 相手スピリットのブロックによる疲労 → 裏返せる
        const sBlk = game("tx03-rebirth-opp-blk", true)
        const gwBlk = putOnField(sBlk, "p1", GREEN_WORLD, 0)
        const myAtk = putOnField(sBlk, "p1", VANILLA, 1)
        const oppBlk = putOnField(sBlk, "p2", HIGH_COST_OPP, 1) // コスト8（B-#2 対象外）
        sBlk.phase = "attack"
        assert(handleAction(sBlk, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "自アタック")
        handleAction(sBlk, "p2", { type: "pass" })
        handleAction(sBlk, "p1", { type: "pass" })
        assert(handleAction(sBlk, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "相手ブロック")
        pickOptionMatching(sBlk, "p1", "緑の世界", "Q23125(ブロック疲労): 転醒確認")
        assert(sBlk.players.p1.field.spirits.some((x) => x.instanceId === gwBlk.instanceId && x.cardId === GREEN_GOD), "Q23125(動く): 相手ブロック疲労で転醒")
        assert(sBlk.players.p2.field.spirits.some((x) => x.instanceId === oppBlk.instanceId), "B-#2(動かない): コスト7以上の相手スピリットはデッキ下に戻せない")

        // 動く(c): コスト6以上の自分の緑のスピリット（コスト8）の疲労 → 裏返せる
        const sOwn6 = game("tx03-rebirth-own6", true)
        const gw6 = putOnField(sOwn6, "p1", GREEN_WORLD, 0)
        const eagle = putOnField(sOwn6, "p1", EAGLE_COST8, 1)
        sOwn6.phase = "attack"
        assert(handleAction(sOwn6, "p1", { type: "attack", instanceId: eagle.instanceId }) === null, "コスト8緑スピリットアタック")
        pickOptionMatching(sOwn6, "p1", "緑の世界", "コスト6以上自緑疲労で転醒確認")
        assert(sOwn6.players.p1.field.spirits.some((x) => x.instanceId === gw6.instanceId && x.cardId === GREEN_GOD), "A-#1(動く): コスト6以上自緑スピリット疲労で転醒")

        // 動かない(a): コスト5以下の自分の緑のスピリット（コスト4）の疲労 → 裏返せない
        const sOwn4 = game("tx03-rebirth-own4", true)
        const gw4 = putOnField(sOwn4, "p1", GREEN_WORLD, 0)
        const wolf = putOnField(sOwn4, "p1", WOLF_COST4, 1)
        sOwn4.phase = "attack"
        assert(handleAction(sOwn4, "p1", { type: "attack", instanceId: wolf.instanceId }) === null, "コスト4緑スピリットアタック")
        // wolf のアタック時ボイドコア増に対する緑の世界の置換確認だけが出て、転醒確認は出ない
        assertVoidDrawPrompt(sOwn4, GREEN_WORLD, "BS53-TX03-e2", "コスト4緑アタック時ボイド増の置換確認")
        pickOptionMatching(sOwn4, "p1", "コアを増やす", "コアを増やす")
        assert(!sOwn4.pendingChoice, "A-#1(動かない): コスト5以下自緑スピリット疲労では転醒確認が出ない")
        assert(sOwn4.players.p1.field.nexuses.some((x) => x.instanceId === gw4.instanceId), "A-#1(動かない): ネクサスのまま")

        // 動く(d): 相手の効果でフィールドを離れるとき → 裏返ってフィールドに残る
        const sLeave = game("tx03-rebirth-leave", true)
        const gwLeave = putOnField(sLeave, "p1", GREEN_WORLD, 0)
        destroyNexus(sLeave, "p1", gwLeave.instanceId, { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sLeave, "p1", "緑の世界", "相手効果離脱で転醒確認")
        assert(sLeave.players.p1.field.spirits.some((x) => x.instanceId === gwLeave.instanceId && x.cardId === GREEN_GOD), "A-#1(動く): 相手効果離脱で転醒して場に残る")

        // 動かない(b): カウント6以上では転醒できない
        const sCnt6 = game("tx03-rebirth-cnt6", true)
        sCnt6.players.p1.count = 6
        const gwCnt6 = putOnField(sCnt6, "p1", GREEN_WORLD, 0)
        const oppCnt6 = putOnField(sCnt6, "p2", VANILLA, 1)
        sCnt6.turnPlayer = "p2"
        sCnt6.phase = "attack"
        assert(handleAction(sCnt6, "p2", { type: "attack", instanceId: oppCnt6.instanceId }) === null, "カウント6で相手アタック")
        assert(!sCnt6.pendingChoice && sCnt6.players.p1.field.nexuses.some((x) => x.instanceId === gwCnt6.instanceId), "A-#1(動かない): カウント6以上では転醒できない")

        // 動かない(c): ソウルコアが除外されていて置けないときは転醒時に消滅警告が出る（置かれず0コアのまま裏返ると消滅）
        const sNoSoul = game("tx03-rebirth-nosoul", true)
        sNoSoul.players.p1.soulCore = { zone: "removed" }
        const gwNoSoul = putOnField(sNoSoul, "p1", GREEN_WORLD, 0)
        const oppNoSoul = putOnField(sNoSoul, "p2", VANILLA, 1)
        sNoSoul.turnPlayer = "p2"
        sNoSoul.phase = "attack"
        assert(handleAction(sNoSoul, "p2", { type: "attack", instanceId: oppNoSoul.instanceId }) === null, "ソウルコア除外で相手アタック")
        assert(
            sNoSoul.pendingChoice?.kind === "option" &&
                sNoSoul.pendingChoice.optionCards?.[0]?.rebirth?.willDeplete === true,
            `A-#1(ソウルコア除外): 消滅警告(willDeplete=true)付きで転醒確認が出る (optionCards=${JSON.stringify(sNoSoul.pendingChoice?.optionCards)})`,
        )
    }

    console.log("=== 3. BS53-TX03_B(B) アタック時 & 【根幻回帰】(Q23126) ===")
    {
        // B-#2 アタック時：疲労コスト6以下は戻る、回復状態は戻らない
        const s = game("tx03b-attack", true)
        const god = putOnField(s, "p1", GREEN_GOD, 1)
        const oppRested = putOnField(s, "p2", VANILLA, 1)
        oppRested.isRested = true
        const oppRefreshed = putOnField(s, "p2", VANILLA, 1)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: god.instanceId }) === null, "緑の自然神アタック")
        if (s.pendingChoice?.kind === "target") {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppRested.instanceId }) === null, "アタック時対象選択")
        }
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), `B-#2(アタック時・動く): 疲労コスト6以下はデッキ下へ (pending=${JSON.stringify(s.pendingChoice)})`)
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRefreshed.instanceId), "B-#2(アタック時・動かない): 回復状態は対象外")

        // B-#3【根幻回帰】(Q23126)：相手効果破壊でコストを支払ってA面配置し直し（カウント不変・配置時コア+1発動可）
        const sKg = game("tx03b-kongen", true)
        const godKg = putOnField(sKg, "p1", GREEN_GOD, 1)
        sKg.players.p1.count = 1
        destroySpirit(sKg, "p1", godKg.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sKg, "p1", "裏返して配置", "Q23126: 根幻回帰確認")
        // 配置するコア数の選択（0個でも可）
        if (sKg.pendingChoice?.kind === "option") {
            pickOptionMatching(sKg, "p1", "0", "根幻回帰配置コア0")
        }
        // A面配置時効果の確認
        pickOptionMatching(sKg, "p1", "発動する", "Q23126: 根幻回帰後のA面配置時")
        assert(sKg.players.p1.field.nexuses.some((x) => x.cardId === GREEN_WORLD), "B-#3/Q23126(動く): A面緑の世界として再配置された")
        assert(sKg.players.p1.count === 1, "B-#3/Q23126(動く): 配置なのでカウントは増えない")

        // B-#3 動かない：バトル破壊では【根幻回帰】できない
        const sKgBat = game("tx03b-kongen-battle", true)
        const godBat = putOnField(sKgBat, "p1", GREEN_GOD, 1)
        const wall = putOnField(sKgBat, "p2", EAGLE_COST8, 3)
        sKgBat.turnPlayer = "p1"
        sKgBat.phase = "attack"
        assert(handleAction(sKgBat, "p1", { type: "attack", instanceId: godBat.instanceId }) === null, "緑の自然神アタック（BP負け）")
        let blocked = false
        for (let i = 0; i < 20 && sKgBat.battle; i++) {
            if (sKgBat.pendingChoice) break
            if (sKgBat.isFlashTiming) handleAction(sKgBat, sKgBat.priorityPlayer, { type: "pass" })
            else if (!blocked) blocked = handleAction(sKgBat, "p2", { type: "block", instanceId: wall.instanceId }) === null
            else break
        }
        assert(blocked && !sKgBat.players.p1.field.spirits.some((x) => x.instanceId === godBat.instanceId), "B-#3: バトルで破壊されて場を離れた")
        assert(!sKgBat.pendingChoice && !sKgBat.players.p1.field.nexuses.some((x) => x.cardId === GREEN_WORLD), "B-#3(動かない): バトル破壊では根幻回帰できない")
    }

    console.log("=== 4. Q23127〜Q23132（緑の世界・緑の自然神の voidCoreGainToDraw） ===")
    {
        // Q23127: 緑の世界＋緑の自然神が合計2つあっても、1回のコア増で合計2枚ドローはできない（1枚のみ）
        const s27 = game("q23127", true)
        putOnField(s27, "p1", GREEN_WORLD, 0)
        putOnField(s27, "p1", GREEN_GOD, 1)
        s27.players.p1.hand.push(WOLF_COST4)
        const h27 = s27.players.p1.hand.length
        assert(handleAction(s27, "p1", { type: "summon", handIndex: s27.players.p1.hand.length - 1, cores: 1 }) === null, "Q23127召喚")
        pickOptionMatching(s27, "p1", "かわりに1枚ドローする", "Q23127ドロー置換")
        assert(!s27.pendingChoice, "Q23127(動かない): 2つ目の置換確認は出ない")
        assert(s27.players.p1.hand.length === h27, "Q23127: 1枚のみドロー（召喚-1 + ドロー1 = 0）")

        // Q23128: 創界神ネクサスにボイドからコアを置く効果ではドロー置換できない
        const s28 = game("q23128", true)
        putOnField(s28, "p1", GREEN_WORLD, 0)
        const gw28 = putOnField(s28, "p1", TEST_GW, 0)
        const src28 = putOnField(s28, "p1", TEST_GW_OR_SELF, 1)
        const h28 = s28.players.p1.hand.length
        resolveAction(s28, "p1", src28, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one" })
        assert(!s28.pendingChoice, "Q23128(動かない): 創界神へのコア置きでは置換確認が出ない")
        assert(gw28.cores === 1 && s28.players.p1.hand.length === h28, "Q23128: 創界神にコア+1されドローしない")

        // Q23129: ボイドからコア2個を増やす効果でも、かわりに1枚ドロー（2枚ではない）
        const s29 = game("q23129", true)
        putOnField(s29, "p1", GREEN_GOD, 1) // B面単体での発火カバレッジも確認
        s29.players.p1.hand.push(TEST_RAMP2)
        const h29 = s29.players.p1.hand.length
        const res29 = s29.players.p1.reserve
        assert(handleAction(s29, "p1", { type: "summon", handIndex: s29.players.p1.hand.length - 1, cores: 1 }) === null, "Q23129召喚")
        assertVoidDrawPrompt(s29, GREEN_GOD, "BS53-TX03_B-e3", "Q23129(B面): 置換確認")
        pickOptionMatching(s29, "p1", "かわりに1枚ドローする", "Q23129ドロー置換")
        assert(s29.players.p1.hand.length === h29, "Q23129: 2個増加でも1枚ドローのみ")
        assert(s29.players.p1.reserve === res29 - 3, `Q23129: コアは増えない（コスト2＋維持1のみ消費, reserve=${s29.players.p1.reserve}, before=${res29}）`)

        // Q23130: 破壊時はドロー置換で残せる／消滅時はドロー置換できず通常のコア置きで残る
        const s30d = game("q23130-destroy", true)
        putOnField(s30d, "p1", GREEN_WORLD, 0)
        const rev30d = putOnField(s30d, "p1", TEST_REVIVE_SELF_VOID, 1)
        const h30d = s30d.players.p1.hand.length
        destroySpirit(s30d, "p1", rev30d.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(s30d, "p1", "復活させる", "Q23130(破壊): 残存選択")
        assertVoidDrawPrompt(s30d, GREEN_WORLD, "BS53-TX03-e2", "Q23130(破壊): ドロー置換確認")
        pickOptionMatching(s30d, "p1", "かわりに1枚ドローする", "Q23130(破壊): ドロー選択")
        assert(s30d.players.p1.field.spirits.some((x) => x.instanceId === rev30d.instanceId), "Q23130(破壊・動く): 場に残る")
        assert(rev30d.cores === 1 && s30d.players.p1.hand.length === h30d + 1, "Q23130(破壊・動く): コア増えず1ドロー")

        const s30v = game("q23130-vanish", true)
        putOnField(s30v, "p1", GREEN_WORLD, 0)
        const rev30v = putOnField(s30v, "p1", TEST_REVIVE_SELF_VOID, 1)
        const opp30v = putOnField(s30v, "p2", VANILLA, 1)
        const h30v = s30v.players.p1.hand.length
        resolveAction(s30v, "p2", opp30v, { type: "removeCores", from: ["spirit"], side: "opponent", to: "trash", count: 1 })
        pickOptionMatching(s30v, "p1", "復活させる", "Q23130(消滅): 残存選択")
        assert(!s30v.pendingChoice, "Q23130(消滅・動かない): 消滅時はドロー置換の確認が出ない")
        assert(s30v.players.p1.field.spirits.some((x) => x.instanceId === rev30v.instanceId) && rev30v.cores === 1 && s30v.players.p1.hand.length === h30v, "Q23130(消滅): 通常コア+1で残存しドローなし")

        // Q23131: 1回目コア増 → ポルック＆カスター再発揮 → 2回目でドロー置換できる
        const s31 = game("q23131", true)
        putOnField(s31, "p1", GREEN_WORLD, 0)
        putOnField(s31, "p1", POLLUX, 3)
        s31.players.p1.hand.push(TEST_RAMP2)
        const h31 = s31.players.p1.hand.length
        const res31 = s31.players.p1.reserve
        assert(handleAction(s31, "p1", { type: "summon", handIndex: s31.players.p1.hand.length - 1, cores: 1 }) === null, "Q23131召喚")
        pickOptionMatching(s31, "p1", "コアを増やす", "Q23131: 1回目コア増")
        if (s31.pendingChoice?.kind === "option" && !s31.pendingChoice.options!.some((o) => o.includes("ドロー"))) {
            pickOptionMatching(s31, "p1", "発動する", "Q23131: ポルック＆カスター再発揮承認")
        }
        assertVoidDrawPrompt(s31, GREEN_WORLD, "BS53-TX03-e2", "Q23131(動く): 2回目の置換確認")
        pickOptionMatching(s31, "p1", "かわりに1枚ドローする", "Q23131: 2回目ドロー置換")
        // 召喚コスト2＋維持1(-3)＋1回目ボイド+2＝res31-1、手札は召喚-1＋2回目ドロー+1＝h31
        assert(s31.players.p1.reserve === res31 - 1 && s31.players.p1.hand.length === h31, "Q23131(動く): 1回目コア+2＋2回目1ドロー")

        // Q23132: 1回目をドロー置換 → ポルック＆カスターは発揮しない
        const s32 = game("q23132", true)
        putOnField(s32, "p1", GREEN_WORLD, 0)
        putOnField(s32, "p1", POLLUX, 3)
        s32.players.p1.hand.push(TEST_RAMP2)
        const h32 = s32.players.p1.hand.length
        assert(handleAction(s32, "p1", { type: "summon", handIndex: s32.players.p1.hand.length - 1, cores: 1 }) === null, "Q23132召喚")
        pickOptionMatching(s32, "p1", "かわりに1枚ドローする", "Q23132: 1回目ドロー置換")
        assert(!s32.pendingChoice, "Q23132(動かない): ドロー置換したためポルック＆カスターは発揮しない")
        assert(s32.players.p1.hand.length === h32, "Q23132: 1ドローのみで終了")

        // 非起幻・非緑は対象外
        const sNon = game("tx03-non-kigen", true)
        putOnField(sNon, "p1", GREEN_WORLD, 0)
        sNon.players.p1.hand.push(TEST_NON_KIGEN_RAMP)
        assert(handleAction(sNon, "p1", { type: "summon", handIndex: sNon.players.p1.hand.length - 1, cores: 1 }) === null, "非起幻召喚")
        assert(!sNon.pendingChoice, "A-#3(動かない): 非起幻・非緑では置換確認が出ない")
    }

    console.log("=== 5. 道1: 《転醒》 cores: voidCore（BS52-062） 対話で聞かれる→ドロー/コア ===")
    {
        // (a) コア0個の BS52-062 が転醒 → 「（消滅します）」付きで聞かれる → ドロー選択で消滅＆カウント+1なし
        const sDrawDep = game("path1-rebirth-draw-deplete", true)
        putOnField(sDrawDep, "p1", GREEN_WORLD, 0)
        const fruit0 = putOnField(sDrawDep, "p1", FRUIT_REBIRTH, 0)
        const opp0 = putOnField(sDrawDep, "p2", VANILLA, 1)
        const h0 = sDrawDep.players.p1.hand.length
        sDrawDep.turnPlayer = "p2"
        sDrawDep.phase = "attack"
        assert(handleAction(sDrawDep, "p2", { type: "attack", instanceId: opp0.instanceId }) === null, "道1(a)相手アタック")
        pickOptionMatching(sDrawDep, "p1", "命の果実", "道1(a): 命の果実を転醒選択")
        assertVoidDrawPrompt(sDrawDep, GREEN_WORLD, "BS53-TX03-e2", "道1(a): 転醒 voidCore の置換確認")
        assert(sDrawDep.pendingChoice!.options!.some((o) => o === "かわりに1枚ドローする（消滅します）"), "道1(a): コア0なので選択肢に「（消滅します）」が付く")
        pickOptionMatching(sDrawDep, "p1", "かわりに1枚ドローする（消滅します）", "道1(a): ドロー置換選択")
        assert(sDrawDep.players.p1.hand.length === h0 + 1, "道1(a): 1枚ドローした")
        assert(!sDrawDep.players.p1.field.spirits.some((x) => x.instanceId === fruit0.instanceId), "道1(a): コア不足で消滅した")
        assert(sDrawDep.players.p1.trashCards.includes(FRUIT_REBIRTH), "道1(a): 消滅してトラッシュへ")
        assert(sDrawDep.players.p1.count === 0, "道1(a): 消滅中断なのでカウントは増えない")

        // (b) コア0個の BS52-062 が転醒 → 「コアを増やす」選択 → ボイド+1で裏返り残りカウント+1
        const sCore = game("path1-rebirth-core", true)
        putOnField(sCore, "p1", GREEN_WORLD, 0)
        const fruit1 = putOnField(sCore, "p1", FRUIT_REBIRTH, 0)
        const opp1 = putOnField(sCore, "p2", VANILLA, 1)
        const h1 = sCore.players.p1.hand.length
        sCore.turnPlayer = "p2"
        sCore.phase = "attack"
        assert(handleAction(sCore, "p2", { type: "attack", instanceId: opp1.instanceId }) === null, "道1(b)相手アタック")
        pickOptionMatching(sCore, "p1", "命の果実", "道1(b): 命の果実を転醒選択")
        assertVoidDrawPrompt(sCore, GREEN_WORLD, "BS53-TX03-e2", "道1(b): 置換確認")
        pickOptionMatching(sCore, "p1", "コアを増やす", "道1(b): コアを増やす選択")
        assert(sCore.players.p1.hand.length === h1, "道1(b): ドローしていない")
        assert(sCore.players.p1.field.spirits.some((x) => x.instanceId === fruit1.instanceId && x.cardId === FRUIT_REBIRTH_B && x.cores === 1), "道1(b): コア1個でB面として残った")
        assert(sCore.players.p1.count === 1, "道1(b): カウント+1")

        // (c) コア1個の BS52-062 が転醒 → 「（消滅します）」なし → ドロー選択で1ドロー＆コア1のまま裏返りカウント+1
        const sDrawSurv = game("path1-rebirth-draw-survive", true)
        putOnField(sDrawSurv, "p1", GREEN_WORLD, 0)
        const fruit2 = putOnField(sDrawSurv, "p1", FRUIT_REBIRTH, 1)
        const opp2 = putOnField(sDrawSurv, "p2", VANILLA, 1)
        const h2 = sDrawSurv.players.p1.hand.length
        sDrawSurv.turnPlayer = "p2"
        sDrawSurv.phase = "attack"
        assert(handleAction(sDrawSurv, "p2", { type: "attack", instanceId: opp2.instanceId }) === null, "道1(c)相手アタック")
        pickOptionMatching(sDrawSurv, "p1", "命の果実", "道1(c): 命の果実を転醒選択")
        assertVoidDrawPrompt(sDrawSurv, GREEN_WORLD, "BS53-TX03-e2", "道1(c): 置換確認")
        assert(sDrawSurv.pendingChoice!.options!.some((o) => o === "かわりに1枚ドローする"), "道1(c): コア1個あるため「（消滅します）」は付かない")
        pickOptionMatching(sDrawSurv, "p1", "かわりに1枚ドローする", "道1(c): ドロー選択")
        assert(sDrawSurv.players.p1.hand.length === h2 + 1, "道1(c): 1枚ドローした")
        assert(sDrawSurv.players.p1.field.spirits.some((x) => x.instanceId === fruit2.instanceId && x.cardId === FRUIT_REBIRTH_B && x.cores === 1), "道1(c): コア1個のままB面で残る")
        assert(sDrawSurv.players.p1.count === 1, "道1(c): カウント+1")
    }

    console.log("=== 6. 道2: placeGrandwalkerCores(orSelf:true) 対話で聞かれる→ドロー/コア ===")
    {
        // share: "each"（自分＋創界神）→ ドロー選択で自分は1ドロー、創界神にはコア+1が再開される
        const sEachDraw = game("path2-gw-each-draw", true)
        putOnField(sEachDraw, "p1", GREEN_WORLD, 0)
        const gw = putOnField(sEachDraw, "p1", TEST_GW, 0)
        const sp = putOnField(sEachDraw, "p1", TEST_GW_OR_SELF, 1)
        const h = sEachDraw.players.p1.hand.length
        resolveAction(sEachDraw, "p1", sp, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "each", orSelf: true })
        assertVoidDrawPrompt(sEachDraw, GREEN_WORLD, "BS53-TX03-e2", "道2(each・ドロー): 置換確認")
        pickOptionMatching(sEachDraw, "p1", "かわりに1枚ドローする", "道2(each): ドロー選択")
        assert(sEachDraw.players.p1.hand.length === h + 1 && sp.cores === 1, "道2(each・ドロー): 自分分は1ドローに置換")
        assert(gw.cores === 1, "道2(each・ドロー): 創界神へのコア置きは正しく再開された")

        // share: "each" → コア選択で自分にも創界神にもコア+1
        const sEachCore = game("path2-gw-each-core", true)
        putOnField(sEachCore, "p1", GREEN_WORLD, 0)
        const gwC = putOnField(sEachCore, "p1", TEST_GW, 0)
        const spC = putOnField(sEachCore, "p1", TEST_GW_OR_SELF, 1)
        const hC = sEachCore.players.p1.hand.length
        resolveAction(sEachCore, "p1", spC, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "each", orSelf: true })
        assertVoidDrawPrompt(sEachCore, GREEN_WORLD, "BS53-TX03-e2", "道2(each・コア): 置換確認")
        pickOptionMatching(sEachCore, "p1", "コアを増やす", "道2(each): コア選択")
        assert(sEachCore.players.p1.hand.length === hC && spC.cores === 2 && gwC.cores === 1, "道2(each・コア): 両方にコア+1")

        // share: "one" で自分を選んだとき → ドロー／コア両方
        const sOneDraw = game("path2-gw-one-draw", true)
        putOnField(sOneDraw, "p1", GREEN_WORLD, 0)
        putOnField(sOneDraw, "p1", TEST_GW, 0)
        const spOne = putOnField(sOneDraw, "p1", TEST_GW_OR_SELF, 1)
        const hOne = sOneDraw.players.p1.hand.length
        resolveAction(sOneDraw, "p1", spOne, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one", orSelf: true })
        assert(sOneDraw.pendingChoice?.kind === "target", "道2(one): 置き先選択")
        assert(handleAction(sOneDraw, "p1", { type: "resolveChoice", instanceId: spOne.instanceId }) === null, "道2(one): 自分を選択")
        assertVoidDrawPrompt(sOneDraw, GREEN_WORLD, "BS53-TX03-e2", "道2(one・ドロー): 置換確認")
        pickOptionMatching(sOneDraw, "p1", "かわりに1枚ドローする", "道2(one): ドロー選択")
        assert(sOneDraw.players.p1.hand.length === hOne + 1 && spOne.cores === 1, "道2(one・ドロー): 1ドローでコア増えず")

        const sOneCore = game("path2-gw-one-core", true)
        putOnField(sOneCore, "p1", GREEN_WORLD, 0)
        putOnField(sOneCore, "p1", TEST_GW, 0)
        const spOneC = putOnField(sOneCore, "p1", TEST_GW_OR_SELF, 1)
        const hOneC = sOneCore.players.p1.hand.length
        resolveAction(sOneCore, "p1", spOneC, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one", orSelf: true })
        assert(handleAction(sOneCore, "p1", { type: "resolveChoice", instanceId: spOneC.instanceId }) === null, "道2(one・コア): 自分を選択")
        assertVoidDrawPrompt(sOneCore, GREEN_WORLD, "BS53-TX03-e2", "道2(one・コア): 置換確認")
        pickOptionMatching(sOneCore, "p1", "コアを増やす", "道2(one・コア): コア選択")
        assert(sOneCore.players.p1.hand.length === hOneC && spOneC.cores === 2, "道2(one・コア): 自分にコア+1")

        // share: "spread"（2個）で1個目に自分→ドロー選択、2個目に創界神→創界神にコア+1
        const sSprDraw = game("path2-gw-spread-draw", true)
        putOnField(sSprDraw, "p1", GREEN_WORLD, 0)
        const gwSpr = putOnField(sSprDraw, "p1", TEST_GW, 0)
        const spSpr = putOnField(sSprDraw, "p1", TEST_GW_OR_SELF, 1)
        const hSpr = sSprDraw.players.p1.hand.length
        resolveAction(sSprDraw, "p1", spSpr, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 2, share: "spread", orSelf: true })
        assert(handleAction(sSprDraw, "p1", { type: "resolveChoice", instanceId: spSpr.instanceId }) === null, "道2(spread): 1個目に自分を選択")
        assertVoidDrawPrompt(sSprDraw, GREEN_WORLD, "BS53-TX03-e2", "道2(spread): 置換確認")
        pickOptionMatching(sSprDraw, "p1", "かわりに1枚ドローする", "道2(spread): ドロー選択")
        assert(sSprDraw.pendingChoice?.kind === "target", "道2(spread): 2個目の置き先選択が再開する")
        assert(handleAction(sSprDraw, "p1", { type: "resolveChoice", instanceId: gwSpr.instanceId }) === null, "道2(spread): 2個目に創界神を選択")
        assert(!sSprDraw.pendingChoice && sSprDraw.players.p1.hand.length === hSpr + 1 && spSpr.cores === 1 && gwSpr.cores === 1, "道2(spread・ドロー): 1ドロー＋創界神コア+1")
    }

    console.log("=== 7. 道3: reviveOnDestroy cost.voidOneToLife 対話で聞かれる→ドロー/コア ===")
    {
        const sDraw = game("path3-revive-life-draw", true)
        putOnField(sDraw, "p1", GREEN_WORLD, 0)
        const sp = putOnField(sDraw, "p1", TEST_REVIVE_LIFE, 1)
        const life0 = sDraw.players.p1.life
        const h0 = sDraw.players.p1.hand.length
        destroySpirit(sDraw, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sDraw, "p1", "復活させる", "道3(ドロー): 残存選択")
        assertVoidDrawPrompt(sDraw, GREEN_WORLD, "BS53-TX03-e2", "道3(ドロー): 置換確認")
        pickOptionMatching(sDraw, "p1", "かわりに1枚ドローする", "道3(ドロー): ドロー選択")
        assert(sDraw.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "道3(ドロー): 場に残る")
        assert(sDraw.players.p1.life === life0 && sDraw.players.p1.hand.length === h0 + 1, "道3(ドロー): ライフ増えず1ドロー")

        const sCore = game("path3-revive-life-core", true)
        putOnField(sCore, "p1", GREEN_WORLD, 0)
        const spC = putOnField(sCore, "p1", TEST_REVIVE_LIFE, 1)
        const lifeC = sCore.players.p1.life
        const hC = sCore.players.p1.hand.length
        destroySpirit(sCore, "p1", spC.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sCore, "p1", "復活させる", "道3(コア): 残存選択")
        assertVoidDrawPrompt(sCore, GREEN_WORLD, "BS53-TX03-e2", "道3(コア): 置換確認")
        pickOptionMatching(sCore, "p1", "コアを増やす", "道3(コア): コア選択")
        assert(sCore.players.p1.field.spirits.some((x) => x.instanceId === spC.instanceId), "道3(コア): 場に残る")
        assert(sCore.players.p1.life === lifeC + 1 && sCore.players.p1.hand.length === hC, "道3(コア): ライフ+1・ドローなし")
    }

    console.log("=== 8. 道4: reviveOnDestroy alsoVoidCoreToReserve 対話で聞かれる→ドロー/コア ===")
    {
        // scope: "self"
        const sSelfDraw = game("path4-res-self-draw", true)
        putOnField(sSelfDraw, "p1", GREEN_WORLD, 0)
        const sp = putOnField(sSelfDraw, "p1", TEST_REVIVE_RESERVE_SELF, 1)
        const res0 = sSelfDraw.players.p1.reserve
        const h0 = sSelfDraw.players.p1.hand.length
        destroySpirit(sSelfDraw, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assertVoidDrawPrompt(sSelfDraw, GREEN_WORLD, "BS53-TX03-e2", "道4(self・ドロー): 置換確認")
        pickOptionMatching(sSelfDraw, "p1", "かわりに1枚ドローする", "道4(self・ドロー): ドロー選択")
        // 手札戻り(+1)＋ドロー(+1)＝+2、コアはスピリット上の1個がリザーブに戻るのみ（ボイド増なし）
        assert(sSelfDraw.players.p1.hand.length === h0 + 2 && sSelfDraw.players.p1.hand.includes(TEST_REVIVE_RESERVE_SELF), "道4(self・ドロー): 1ドロー＋手札に戻る")
        assert(sSelfDraw.players.p1.reserve === res0 + 1, "道4(self・ドロー): ボイドからリザーブには増えない")

        const sSelfCore = game("path4-res-self-core", true)
        putOnField(sSelfCore, "p1", GREEN_WORLD, 0)
        const spC = putOnField(sSelfCore, "p1", TEST_REVIVE_RESERVE_SELF, 1)
        const resC = sSelfCore.players.p1.reserve
        const hC = sSelfCore.players.p1.hand.length
        destroySpirit(sSelfCore, "p1", spC.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assertVoidDrawPrompt(sSelfCore, GREEN_WORLD, "BS53-TX03-e2", "道4(self・コア): 置換確認")
        pickOptionMatching(sSelfCore, "p1", "コアを増やす", "道4(self・コア): コア選択")
        assert(sSelfCore.players.p1.hand.length === hC + 1 && sSelfCore.players.p1.reserve === resC + 2, "道4(self・コア): 手札戻り＋ボイドからリザーブ+1")

        // scope: "ownAll"
        const sAllDraw = game("path4-res-all-draw", true)
        putOnField(sAllDraw, "p1", GREEN_WORLD, 0)
        putOnField(sAllDraw, "p1", TEST_REVIVE_RESERVE_ALL, 0)
        const victim = putOnField(sAllDraw, "p1", VANILLA, 1)
        const resA = sAllDraw.players.p1.reserve
        const hA = sAllDraw.players.p1.hand.length
        destroySpirit(sAllDraw, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assertVoidDrawPrompt(sAllDraw, GREEN_WORLD, "BS53-TX03-e2", "道4(ownAll・ドロー): 置換確認")
        pickOptionMatching(sAllDraw, "p1", "かわりに1枚ドローする", "道4(ownAll・ドロー): ドロー選択")
        assert(sAllDraw.players.p1.hand.length === hA + 2 && sAllDraw.players.p1.reserve === resA + 1, "道4(ownAll・ドロー): 1ドロー＋手札戻り・ボイド増なし")

        const sAllCore = game("path4-res-all-core", true)
        putOnField(sAllCore, "p1", GREEN_WORLD, 0)
        putOnField(sAllCore, "p1", TEST_REVIVE_RESERVE_ALL, 0)
        const victimC = putOnField(sAllCore, "p1", VANILLA, 1)
        const resAC = sAllCore.players.p1.reserve
        const hAC = sAllCore.players.p1.hand.length
        destroySpirit(sAllCore, "p1", victimC.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assertVoidDrawPrompt(sAllCore, GREEN_WORLD, "BS53-TX03-e2", "道4(ownAll・コア): 置換確認")
        pickOptionMatching(sAllCore, "p1", "コアを増やす", "道4(ownAll・コア): コア選択")
        assert(sAllCore.players.p1.hand.length === hAC + 1 && sAllCore.players.p1.reserve === resAC + 2, "道4(ownAll・コア): 手札戻り＋ボイドからリザーブ+1")
    }

    console.log("=== 9. 道5: reviveOnDestroy alsoVoidCoreToRevived（残したスピリットに置く分） 対話で聞かれる→ドロー/コア ===")
    {
        const sDraw = game("path5-revived-draw", true)
        putOnField(sDraw, "p1", GREEN_WORLD, 0)
        putOnField(sDraw, "p1", TEST_REVIVE_TO_REVIVED, 0)
        const victim = putOnField(sDraw, "p1", VANILLA, 1)
        const h0 = sDraw.players.p1.hand.length
        destroySpirit(sDraw, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sDraw, "p1", "復活させる", "道5(ドロー): 残存選択")
        assertVoidDrawPrompt(sDraw, GREEN_WORLD, "BS53-TX03-e2", "道5(ドロー): 置換確認")
        pickOptionMatching(sDraw, "p1", "かわりに1枚ドローする", "道5(ドロー): ドロー選択")
        assert(sDraw.players.p1.field.spirits.some((x) => x.instanceId === victim.instanceId), "道5(ドロー): 場に残る")
        assert(victim.cores === 1 && sDraw.players.p1.hand.length === h0 + 1, "道5(ドロー): 残したスピリットにコア増えず1ドロー")

        const sCore = game("path5-revived-core", true)
        putOnField(sCore, "p1", GREEN_WORLD, 0)
        putOnField(sCore, "p1", TEST_REVIVE_TO_REVIVED, 0)
        const victimC = putOnField(sCore, "p1", VANILLA, 1)
        const hC = sCore.players.p1.hand.length
        destroySpirit(sCore, "p1", victimC.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        pickOptionMatching(sCore, "p1", "復活させる", "道5(コア): 残存選択")
        assertVoidDrawPrompt(sCore, GREEN_WORLD, "BS53-TX03-e2", "道5(コア): 置換確認")
        pickOptionMatching(sCore, "p1", "コアを増やす", "道5(コア): コア選択")
        assert(sCore.players.p1.field.spirits.some((x) => x.instanceId === victimC.instanceId), "道5(コア): 場に残る")
        assert(victimC.cores === 2 && sCore.players.p1.hand.length === hC, "道5(コア): 残したスピリットにコア+1・ドローなし")
    }

    console.log("すべてのチェックに合格しました 🎉（part2432）")
} finally {
    for (const c of TEST_CARDS) CARD_DB.delete(c.cardId)
}
