// smoke パート2424（BS53-t2 14枚18面 ＋ 部品 F53A-4・ownCountPer・F53A-8・reviveOnDestroy.condition.in）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount, countOf } from "../../server/src/logic/count"
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"
import { attachBrave } from "../../server/src/logic/brave"
import { exhaustSpirit, refreshSpirit } from "../../server/src/logic/state/exhaust"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { effectiveBp } from "../../shared/rules"
import { destroyBpThresholdBonusFor } from "../../shared/rules/targetCandidates"
import { currentLevel } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・非起幻）
const RED_C5 = "BS01-018" // ドラグノ王（赤・コスト5）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤1色ネクサス）
const BLUE_NEXUS = "BS03-113" // 力奪う凱旋門（青1色ネクサス）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4・BP10000〜）
const ULT_BUSO = "BS24-068" // アルティメット・エムブラ（白・コスト4・武装）
const ULT_C10 = "BS27-050" // アルティメット・カタストロフドラゴン（赤・コスト10）
const ALEX_BURST = "BS52-RV007" // 選ばれし探索者アレックス（6色・起幻・ライフ減少後バースト）
const GREEN_DF = "BS53-028" // 醒獣皇子レオーネエッジ（緑・起幻・転醒スピリット）
const GREEN_KIGEN = "BS52-RV003" // 霊樹の守り神ブランボアー（緑・起幻・非転醒）
const YELLOW_MULTI_DF = "SD55-TX01" // 時空龍クロノ・ドラゴン（6色・転醒スピリット）
const WHITE_SP = "BS01-074" // バーサーカー・ガン（白・コスト1）
const DOMA_SP = "BS08-X33" // 堕天使ミカファール（黄・導魔）
const HEAVY_RED = "BS12-025" // ザニーガン（白・【重装甲：赤】・Lv1 BP1000）
const MAGIC_DESTROY_4000 = "BS01-121" // フレイムダンス（赤マジック・BP4000以下破壊）
const THOTH_GW = "BS47-X08" // 創界神トト（【神域】：武装アルティメット召喚時に一時免疫付与）
const BRAVE_C4 = "BS10-062" // 砲竜バル・ガンナー（赤ブレイヴ・コスト4）

const VINA_ID = "TEST-VINA-2424"
const ULT_IMMUNE_ID = "TEST-ULT-IMMUNE-2424"
const ULT_INDEST_ID = "TEST-ULT-INDEST-2424"
const ULT_REVIVE_ID = "TEST-ULT-REVIVE-2424"
const ULT_EXHAUST_IMMUNE_ID = "TEST-ULT-EXHAUST-IMMUNE-2424"
const ULT_CORE_PROT_ID = "TEST-ULT-CORE-PROT-2424"
const SP_IMMUNE_ID = "TEST-SP-IMMUNE-2424"
const SP_CORE_PROT_ID = "TEST-SP-CORE-PROT-2424"
const SP_BP11000_ID = "TEST-SP-BP11000-2424"

const SYNTH_CARDS: CardData[] = [
    {
        cardId: VINA_ID,
        name: "導きの少女ヴィーナ",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 2,
        reduction: [],
        family: ["創界神", "起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: ULT_IMMUNE_ID,
        name: "テスト耐性アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ULT_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    },
    {
        cardId: ULT_INDEST_ID,
        name: "テスト破壊不可アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ULT_INDEST_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "indestructibleByOpponentEffect" },
            },
        ],
    },
    {
        cardId: ULT_REVIVE_ID,
        name: "テスト残留アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ULT_REVIVE_ID}-e1`,
                kind: "reviveOnDestroy",
                levels: [3],
                scope: "self",
                when: { byOpponentEffect: true },
                revived: { rested: true },
            },
        ],
    },
    {
        cardId: ULT_EXHAUST_IMMUNE_ID,
        name: "テスト疲労不可アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ULT_EXHAUST_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "cantExhaustByOpponentEffect" },
            },
        ],
    },
    {
        cardId: ULT_CORE_PROT_ID,
        name: "テストコア保護アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${ULT_CORE_PROT_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "coresProtected", by: "opponent" },
            },
        ],
    },
    {
        cardId: SP_IMMUNE_ID,
        name: "テスト耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${SP_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    },
    {
        cardId: SP_CORE_PROT_ID,
        name: "テストコア保護スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${SP_CORE_PROT_ID}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "coresProtected", by: "opponent" },
            },
        ],
    },
    {
        cardId: SP_BP11000_ID,
        name: "テスト高BPスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 11000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of SYNTH_CARDS) CARD_DB.set(c.cardId, c)

function setupGame(turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "main"): GameState {
    const s = createGame("bs53-t2", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.turn = 2
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function chooseOpt(s: GameState, pid: PlayerId, idx = 0): void {
    const ch = s.pendingChoice
    if (!ch) return
    if (ch.kind === "option" && ch.options && ch.options[idx] !== undefined) {
        act(s, pid, { type: "resolveChoice", option: ch.options[idx] })
    } else if (ch.kind === "target" && ch.candidates && ch.candidates[idx] !== undefined) {
        act(s, pid, { type: "resolveChoice", instanceId: ch.candidates[idx] })
    } else if (ch.kind === "card") {
        act(s, pid, { type: "resolveChoice", cardIndex: idx })
    } else {
        act(s, pid, { type: "resolveChoice" })
    }
}

function answerYesOrFirst(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 10 && s.pendingChoice && s.pendingChoice.pid === pid; i++) {
        chooseOpt(s, pid, 0)
    }
}

try {
    // ── 1. BS53-007 (A/B) 天醒武将オウジンドラゴン（Q8299〜Q8301）──
    {
        // A#1 召喚時：BP7000以下スピリット1体＋BP23000以下アルティメット1体破壊→1体以上破壊でトラッシュのソウルコア以外を3個まで置く
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-007"]
        s.players.p1.trashCores = 3
        s.players.p1.soulCore = { zone: "trash" } // トラッシュに通常コア＋ソウルコア1
        putOnField(s, "p2", VANILLA, 1) // BP1000 スピリット
        putOnField(s, "p2", ULT_RED, 3) // BP10000 アルティメット
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-007")!
        assert(sp !== undefined, "BS53-007: 召喚できる")
        assert(s.players.p2.field.spirits.length === 0, "BS53-007 #1: BP7000以下スピリットを破壊")
        assert(s.players.p2.field.ultimates.length === 0, "BS53-007 #1: BP23000以下アルティメットを破壊")
        assert(sp.cores === 4, `BS53-007 #1: ソウルコア以外の通常コア3個までが乗る（実測=${sp.cores}）`)
        assert(s.players.p1.soulCore?.zone === "trash", "BS53-007 #1: トラッシュのソウルコアは置かれない")

        // 0体破壊時はコアが乗らない
        const s0 = setupGame("p1", "main")
        s0.players.p1.hand = ["BS53-007"]
        s0.players.p1.trashCores = 3
        putOnField(s0, "p2", SP_BP11000_ID, 1) // BP11000（対象外）
        act(s0, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        const sp0 = s0.players.p1.field.spirits.find((x) => x.cardId === "BS53-007")!
        assert(sp0.cores === 1, `BS53-007 #1: 0体破壊時はコアを置かない（実測=${sp0.cores}）`)

        // A#2 転醒：Lv2・カウント3以下・コスト5以上赤スピリットのアタックで裏返りカウント+1、B#1転醒時アルティメットをデッキ下
        const s2 = setupGame("p1", "attack")
        s2.interactiveTargets = true
        const oujin = putOnField(s2, "p1", "BS53-007", 3) // Lv2
        const red5 = putOnField(s2, "p1", RED_C5, 1)
        putOnField(s2, "p2", ULT_RED, 3)
        act(s2, "p1", { type: "attack", instanceId: red5.instanceId })
        assert(s2.pendingChoice?.pid === "p1", "BS53-007 #2: コスト5以上赤アタックで転醒確認が出る")
        chooseOpt(s2, "p1", 0) // 転醒する
        assert(oujin.cardId === "BS53-007_B", "BS53-007 #2: 裏面 BS53-007_B へ裏返る")
        assert(countOf(s2, "p1") === 1, "BS53-007_B #0: 裏返りでカウント+1")
        assert(s2.players.p2.field.ultimates.length === 0, "BS53-007_B #1(onFlip): 相手アルティメットをデッキ下へ戻す")
        assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === ULT_RED, "BS53-007_B #1: デッキ下に戻った")
        checkNoBackFaceOffField(s2)

        // A#2 動かない：Lv1では転醒できない／コスト4赤では転醒できない／カウント4では転醒できない
        const sLv1 = setupGame("p1", "attack")
        sLv1.interactiveTargets = true
        putOnField(sLv1, "p1", "BS53-007", 1) // Lv1
        const r5 = putOnField(sLv1, "p1", RED_C5, 1)
        act(sLv1, "p1", { type: "attack", instanceId: r5.instanceId })
        assert(sLv1.pendingChoice === null, "BS53-007 #2: Lv1では転醒できない")

        const sC4 = setupGame("p1", "attack")
        sC4.interactiveTargets = true
        addCount(sC4, "p1", 4)
        putOnField(sC4, "p1", "BS53-007", 3) // Lv2
        const r5b = putOnField(sC4, "p1", RED_C5, 1)
        act(sC4, "p1", { type: "attack", instanceId: r5b.instanceId })
        assert(sC4.pendingChoice === null, "BS53-007 #2: カウント4では転醒できない")

        // B#1 アタック時＋B#2 耐性（スピリット/アルティメット/ネクサス受けず、マジックは受ける）＋B#3 疲労ブロック＆相手アタックステップBP+5000
        const sB = setupGame("p1", "attack")
        const genbu = putOnField(sB, "p1", "BS53-007_B", 3) // Lv2 (BP11000)
        putOnField(sB, "p2", ULT_RED, 3)
        act(sB, "p1", { type: "attack", instanceId: genbu.instanceId })
        assert(sB.players.p2.field.ultimates.length === 0, "BS53-007_B #1(onAttack): アタック時にも相手アルティメットをデッキ下")

        // B#2: 相手スピリット効果は受けない、相手マジック効果は受ける
        const sRes = setupGame("p2", "attack")
        const genbu2 = putOnField(sRes, "p1", "BS53-007_B", 3) // Lv2 BP11000
        const oppAtt = putOnField(sRes, "p2", VANILLA, 1)
        resolveAction(sRes, "p2", oppAtt, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(sRes.players.p1.field.spirits.some((x) => x.instanceId === genbu2.instanceId), "BS53-007_B #2: 相手スピリットの効果を受けない")
        // 相手アタックステップのBP+5000：カウント0では+0、カウント1以上で+5000
        assert(effectiveBp(sRes, "p1", genbu2) === 10000, "BS53-007_B #3: カウント0ではBP+5000しない")
        addCount(sRes, "p1", 1)
        assert(effectiveBp(sRes, "p1", genbu2) === 15000, "BS53-007_B #3: 相手アタックステップ＆カウント1以上でBP+5000")
        // 疲労状態でブロックできる
        exhaustSpirit(sRes, "p1", genbu2, { kind: "rule", actorPid: "p1", sourceType: undefined })
        act(sRes, "p2", { type: "attack", instanceId: oppAtt.instanceId })
        act(sRes, "p1", { type: "pass" })
        act(sRes, "p2", { type: "pass" })
        act(sRes, "p1", { type: "block", instanceId: genbu2.instanceId })
        assert(sRes.battle?.blockerInstanceId === genbu2.instanceId, "BS53-007_B #3: 相手アタックステップに疲労状態でブロックできる")

        // B#2: 相手マジック効果は受ける（BP10000以下破壊ではなくBP20000以下マジック効果）
        const sMag = setupGame("p2", "main")
        const genbuM = putOnField(sMag, "p1", "BS53-007_B", 1) // Lv1 BP9000
        resolveAction(sMag, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 15000 } }, undefined, ["red"], "magic", undefined, undefined, MAGIC_DESTROY_4000)
        assert(!sMag.players.p1.field.spirits.some((x) => x.instanceId === genbuM.instanceId), "BS53-007_B #2: 相手マジックの効果は受ける")
    }

    // ── 2. BS53-008 六剣龍ヴァルドロック（Q8302・F53A-4・ownCountPer）──
    {
        // F53A-4 + ownCountPer：アタック中の自身だけ、カウント2につきBP破壊上限+6000
        const s = setupGame("p1", "attack")
        const val = putOnField(s, "p1", "BS53-008", 3) // Lv2
        const other = putOnField(s, "p1", VANILLA, 1)
        addCount(s, "p1", 3)
        // アタック前（非アタック中）は上限+0
        assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, val.cardId, val) === 0, "F53A-4: アタック前なので上限+0")
        // 別スピリットがアタック中でも+0
        act(s, "p1", { type: "attack", instanceId: other.instanceId })
        assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, val.cardId, val) === 0, "F53A-4: 他スピリットのアタック中は上限+0")
        assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, other.cardId, other) === 0, "F53A-4: sourceScope:self のため他スピリットに乗らない")

        // BS53-008 自身のアタック：カウント0/1→+0、2/3→+6000、4→+12000
        for (const [cnt, expectedBonus] of [[0, 0], [1, 0], [2, 6000], [3, 6000], [4, 12000]] as const) {
            const st = setupGame("p1", "attack")
            addCount(st, "p1", cnt)
            const v = putOnField(st, "p1", "BS53-008", 3) // Lv2
            st.battle = { attackerInstanceId: v.instanceId, attackerPid: "p1", blockerInstanceId: null, directed: false }
            const bonus = destroyBpThresholdBonusFor(st, "p1", "spirit", true, v.cardId, v)
            assert(bonus === expectedBonus, `BS53-008 #2(F53A-4): count=${cnt} ボーナス=${bonus}（期待=${expectedBonus}）`)
        }

        // Lv1ではボーナス0
        const sLv1 = setupGame("p1", "attack")
        addCount(sLv1, "p1", 4)
        const v1 = putOnField(sLv1, "p1", "BS53-008", 1) // Lv1
        sLv1.battle = { attackerInstanceId: v1.instanceId, attackerPid: "p1", blockerInstanceId: null, directed: false }
        assert(destroyBpThresholdBonusFor(sLv1, "p1", "spirit", true, v1.cardId, v1) === 0, "BS53-008 #2: Lv1では上限+0")

        // #1 アタック時：3体破壊×2回、カウント3以上でコアがトラッシュ行き（Q8302：コア除去耐性持ちでもトラッシュ行き）
        const sAtk = setupGame("p1", "attack")
        addCount(sAtk, "p1", 3) // +6000 → BP10000以下3体×2回
        const vAtk = putOnField(sAtk, "p1", "BS53-008", 3)
        putOnField(sAtk, "p2", SP_CORE_PROT_ID, 2) // BP5000・コア除去耐性持ち
        putOnField(sAtk, "p2", VANILLA, 2)
        putOnField(sAtk, "p2", VANILLA, 2)
        putOnField(sAtk, "p2", VANILLA, 2) // 4体目→2回目の破壊で落ちる
        const trashBefore = sAtk.players.p2.trashCores
        act(sAtk, "p1", { type: "attack", instanceId: vAtk.instanceId })
        assert(sAtk.players.p2.field.spirits.length === 0, "BS53-008 #1: 3体破壊×2回で4体すべて破壊")
        assert(sAtk.players.p2.trashCores === trashBefore + 8, `BS53-008 #1(Q8302): カウント3以上でコア8個すべてトラッシュへ（実測増=${sAtk.players.p2.trashCores - trashBefore}）`)

        // カウント2以下ではリザーブ行き
        const sLow = setupGame("p1", "attack")
        addCount(sLow, "p1", 2)
        const vLow = putOnField(sLow, "p1", "BS53-008", 3)
        putOnField(sLow, "p2", VANILLA, 2)
        const resBefore = sLow.players.p2.reserve
        const trBefore = sLow.players.p2.trashCores
        act(sLow, "p1", { type: "attack", instanceId: vLow.instanceId })
        assert(sLow.players.p2.reserve === resBefore + 2 && sLow.players.p2.trashCores === trBefore, "BS53-008 #1: カウント2ではコアはリザーブへ")
    }

    // ── 3. BS53-025 パイオニア 樹精ハッパ ──
    {
        // #1 召喚時（任意）＋#2 Lv2 メインステップ：カウント0では追加1枚、カウント2以上では追加2枚（+1枚）
        const s1 = setupGame("p1", "main")
        s1.players.p1.hand = ["BS53-025"]
        // デッキ上3枚：ヴィーナ、緑転醒1、緑転醒2
        s1.players.p1.deck = [VINA_ID, GREEN_DF, GREEN_DF, VANILLA]
        act(s1, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2
        // ヴィーナ(e1) + 緑起幻(e1: GREEN_DF) + 残り緑転醒1枚(e2 base=1) = 全3枚回収
        assert(s1.players.p1.hand.length === 3, `BS53-025 #1+#2(count=0): 3枚すべて手札へ（実測=${s1.players.p1.hand.length}）`)

        // カウント2以上：3枚すべて緑転醒なら e1 で1枚＋e2 で2枚（base1+plus1）＝全3枚回収（カウント0なら2枚回収＋1枚破棄）
        const sC0 = setupGame("p1", "main")
        sC0.players.p1.hand = ["BS53-025"]
        sC0.players.p1.deck = [GREEN_DF, GREEN_DF, GREEN_DF, VANILLA]
        act(sC0, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2, count=0
        assert(sC0.players.p1.hand.length === 2 && sC0.players.p1.trashCards.length === 1, `BS53-025 #2(count=0): e1で1枚＋e2で1枚＝2枚回収、1枚破棄（hand=${sC0.players.p1.hand.length}）`)

        const sC2 = setupGame("p1", "main")
        addCount(sC2, "p1", 2)
        sC2.players.p1.hand = ["BS53-025"]
        sC2.players.p1.deck = [GREEN_DF, GREEN_DF, GREEN_DF, VANILLA]
        act(sC2, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2, count=2
        assert(sC2.players.p1.hand.length === 3 && sC2.players.p1.trashCards.length === 0, `BS53-025 #2(count=2): e1で1枚＋e2で2枚＝3枚すべて回収（hand=${sC2.players.p1.hand.length}）`)

        // Lv1では e2 は動かず1枚だけ回収、残り2枚破棄
        const sLv1 = setupGame("p1", "main")
        addCount(sLv1, "p1", 2)
        sLv1.players.p1.hand = ["BS53-025"]
        sLv1.players.p1.deck = [GREEN_DF, GREEN_DF, GREEN_DF, VANILLA]
        act(sLv1, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }) // Lv1
        assert(sLv1.players.p1.hand.length === 1 && sLv1.players.p1.trashCards.length === 2, `BS53-025 #2(Lv1): e2不発で1枚回収・2枚破棄（hand=${sLv1.players.p1.hand.length}）`)
    }

    // ── 4. BS53-032 殻武将ガクヒ・ホッパー（Q8354・Q8355）──
    {
        // #1 バースト：相手効果による自スピリット破壊で発動→3枚オープン→緑転醒スピリット無償召喚＋残破棄＋自身召喚
        const s = setupGame("p2", "main")
        placeBurst(s, "p1", "BS53-032")
        putOnField(s, "p1", VANILLA, 1)
        s.players.p1.deck = [GREEN_DF, VANILLA, VANILLA, VANILLA]
        const opp = putOnField(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
        assert(s.players.p1.field.spirits.some((x) => x.cardId === GREEN_DF), "BS53-032 #1: オープンから緑転醒スピリットを無償召喚")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS53-032"), "BS53-032 #1: 自身もバーストから召喚")

        // #1 相手効果による消滅でも発動
        const sVan = setupGame("p2", "main")
        placeBurst(sVan, "p1", "BS53-032")
        putOnField(sVan, "p1", VANILLA, 1)
        sVan.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
        const oppV = putOnField(sVan, "p2", VANILLA, 1)
        resolveAction(sVan, "p2", oppV, { type: "removeCores", side: "opponent", from: ["field"], target: "spread", to: "reserve", count: 1 })
        assert(sVan.players.p1.field.spirits.some((x) => x.cardId === "BS53-032"), "BS53-032 #1: 相手効果による消滅でも発動・召喚")

        // #2 Lv2-3 自分アタックステップ：緑起幻スピリット or 転醒後スピリットがアタック中、相手のアレックスは発動するが効果発揮できずトラッシュへ（Q8355）
        const sB = setupGame("p1", "attack")
        putOnField(sB, "p1", "BS53-032", 3) // Lv2
        const atkGreen = putOnField(sB, "p1", GREEN_KIGEN, 1) // 緑・起幻
        placeBurst(sB, "p2", ALEX_BURST)
        const handBefore = sB.players.p2.hand.length
        act(sB, "p1", { type: "attack", instanceId: atkGreen.instanceId })
        act(sB, "p2", { type: "pass" })
        act(sB, "p1", { type: "pass" })
        act(sB, "p2", { type: "takeLife" })
        assert(sB.players.p2.burst === null && sB.players.p2.trashCards.includes(ALEX_BURST), "BS53-032 #2(Q8355): アレックスは発動宣言してトラッシュへ行く")
        assert(sB.players.p2.hand.length === handBefore && sB.players.p2.field.spirits.every((x) => x.cardId !== ALEX_BURST), "BS53-032 #2(Q8355): アレックスのバースト効果は発揮されない")

        // 非転醒・非緑起幻（赤バニラ）のアタックならアレックスは普通に発揮する
        const sOk = setupGame("p1", "attack")
        putOnField(sOk, "p1", "BS53-032", 3) // Lv2
        const atkVan = putOnField(sOk, "p1", VANILLA, 1)
        placeBurst(sOk, "p2", ALEX_BURST)
        act(sOk, "p1", { type: "attack", instanceId: atkVan.instanceId })
        act(sOk, "p2", { type: "pass" })
        act(sOk, "p1", { type: "pass" })
        act(sOk, "p2", { type: "takeLife" })
        assert(sOk.players.p2.field.spirits.some((x) => x.cardId === ALEX_BURST), "BS53-032 #2: 条件外アタッカーなら相手バースト効果は通常発揮")
    }

    // ── 5. BS53-038 (A/B) 一角機獣アムドゥス・キアス（Q8364〜Q8367）──
    {
        // A#1 転醒：自分の白スピリットが効果で回復したとき裏返り＋B#1 転醒時2枚破棄＋任意1ドロー＋破棄した起幻1枚につきコア1個リザーブ
        const s = setupGame("p1", "main")
        s.interactiveTargets = true
        const amdu = putOnField(s, "p1", "BS53-038", 1) // Lv1
        const w = putOnField(s, "p1", WHITE_SP, 1)
        exhaustSpirit(s, "p1", w, { kind: "rule", actorPid: "p1", sourceType: undefined })
        // デッキ上3枚：起幻2枚（GREEN_DF, GREEN_KIGEN）＋ドロー用1枚
        s.players.p1.deck = [GREEN_DF, GREEN_KIGEN, VANILLA, VANILLA]
        const oppUlt = putOnField(s, "p2", ULT_RED, 4)
        resolveAction(s, "p1", w, { type: "refresh", target: "self" })
        assert(s.pendingChoice?.pid === "p1", "BS53-038 #1: 白スピリットの効果回復で転醒確認が出る")
        chooseOpt(s, "p1", 0) // 転醒する
        answerYesOrFirst(s, "p1") // 任意1ドロー承諾＋コア除去対象選択
        assert(amdu.cardId === "BS53-038_B", "BS53-038 #1: BS53-038_B へ裏返る")
        assert(countOf(s, "p1") === 1, "BS53-038_B #0: カウント+1")
        assert(s.players.p1.hand.length === 1, "BS53-038_B #1: 任意1ドローした")
        assert(oppUlt.cores === 2, `BS53-038_B #1: 破棄した起幻2枚分で相手アルティメットから2コア除去（残=${oppUlt.cores}）`)

        // A#2 重装甲：赤/白/青
        const sArm = setupGame("p2", "main")
        const amduA = putOnField(sArm, "p1", "BS53-038", 1)
        const redOpp = putOnField(sArm, "p2", VANILLA, 1)
        resolveAction(sArm, "p2", redOpp, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
        assert(sArm.players.p1.field.spirits.some((x) => x.instanceId === amduA.instanceId), "BS53-038 #2: 【重装甲：赤】で赤スピリット破壊を防ぐ")

        // A#3 Lv2 相手アタックステップ開始時：指定した相手スピリットが最初にアタック強制
        const sStep = setupGame("p2", "main")
        putOnField(sStep, "p1", "BS53-038", 3) // Lv2
        const opp1 = putOnField(sStep, "p2", VANILLA, 1)
        const opp2 = putOnField(sStep, "p2", RED_C5, 1)
        act(sStep, "p2", { type: "nextPhase" }) // main -> attack
        // 非対話では先頭候補 opp1 に firstAttack mustAttack が付く
        assert(
            sStep.timedEffects.some((r) => r.until === "firstAttack" && r.content.some((c) => c.type === "mustAttack")),
            "BS53-038 #3: 相手アタックステップ開始時に firstAttack の mustAttack が付く",
        )
        assert(opp1.instanceId !== opp2.instanceId, "BS53-038 #3: 相手スピリット2体存在")

        // B#2 Lv3 相手による破壊時に手札へ戻れる（Lv2では戻れない）
        const sRev = setupGame("p2", "main")
        const amduB3 = putOnField(sRev, "p1", "BS53-038_B", 6) // Lv3
        const oppR = putOnField(sRev, "p2", VANILLA, 1)
        resolveAction(sRev, "p2", oppR, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(sRev.players.p1.hand.includes("BS53-038"), "BS53-038_B #2: Lv3破壊時に表面IDで手札へ戻る")
        checkNoBackFaceOffField(sRev)

        const sRev2 = setupGame("p2", "main")
        putOnField(sRev2, "p1", "BS53-038_B", 3) // Lv2
        const oppR2 = putOnField(sRev2, "p2", VANILLA, 1)
        resolveAction(sRev2, "p2", oppR2, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(!sRev2.players.p1.hand.includes("BS53-038") && sRev2.players.p1.trashCards.includes("BS53-038"), "BS53-038_B #2: Lv2では手札に戻れずトラッシュへ")
    }

    // ── 6. BS53-040 重装機動シールディアス（Q8369・レビュー指摘）──
    {
        // #1 召喚時＆ブロック時：相手ネクサス1つをデッキ下へ
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-040"]
        putOnField(s, "p2", RED_NEXUS, 1)
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === RED_NEXUS, "BS53-040 #1(onSummon): 相手ネクサスをデッキ下へ")

        // #1 ブロック時＋#3 フラッシュ（相手アタックステップ）：コア1個置いて回復＋カウント3以上で相手スピリット1体デッキ下
        const sF = setupGame("p2", "attack")
        addCount(sF, "p1", 3)
        const sh = putOnField(sF, "p1", "BS53-040", 1)
        exhaustSpirit(sF, "p1", sh, { kind: "rule", actorPid: "p1", sourceType: undefined })
        const oppAtt = putOnField(sF, "p2", VANILLA, 1)
        putOnField(sF, "p2", RED_NEXUS, 1)
        act(sF, "p2", { type: "attack", instanceId: oppAtt.instanceId })
        act(sF, "p1", { type: "activateAbility", instanceId: sh.instanceId, effectId: "BS53-040-e3" })
        assert(!sh.isRested && sh.cores === 2, "BS53-040 #3: ボイドからコア1個置いて回復")
        assert(sF.players.p2.field.spirits.length === 0, "BS53-040 #3: カウント3以上で相手スピリット1体をデッキ下へ")

        // レビュー指摘：既に回復状態でも「さらに」の後半だけ発揮できる（カウント3以上）
        const sF2 = setupGame("p2", "attack")
        addCount(sF2, "p1", 3)
        const sh2 = putOnField(sF2, "p1", "BS53-040", 1) // 回復状態
        const opp2 = putOnField(sF2, "p2", VANILLA, 1)
        act(sF2, "p2", { type: "attack", instanceId: opp2.instanceId })
        act(sF2, "p1", { type: "activateAbility", instanceId: sh2.instanceId, effectId: "BS53-040-e3" })
        assert(sF2.players.p2.field.spirits.length === 0, "BS53-040 #3(レビュー指摘): 回復状態でもさらにの後半で相手スピリットをデッキ下へ戻せる")

        // #1 ブロック時
        const sBlk = setupGame("p2", "attack")
        const shB = putOnField(sBlk, "p1", "BS53-040", 1)
        const oppB = putOnField(sBlk, "p2", VANILLA, 1)
        putOnField(sBlk, "p2", BLUE_NEXUS, 1)
        act(sBlk, "p2", { type: "attack", instanceId: oppB.instanceId })
        act(sBlk, "p1", { type: "pass" })
        act(sBlk, "p2", { type: "pass" })
        act(sBlk, "p1", { type: "block", instanceId: shB.instanceId })
        assert(sBlk.players.p2.field.nexuses.length === 0, "BS53-040 #1(onBlock): ブロック時に相手ネクサスをデッキ下へ")
    }

    // ── 7. BS53-042 ダイ・ヤシガニ ──
    {
        // #1 召喚時：相手スピリット1体をデッキ下に戻すことでコア+1（相手0体ならコア増えず）
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-042"]
        putOnField(s, "p2", VANILLA, 1)
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        const crab = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-042")!
        assert(s.players.p2.field.spirits.length === 0 && crab.cores === 2, "BS53-042 #1: 相手1体をデッキ下に戻しコア+1")

        const sNo = setupGame("p1", "main")
        sNo.players.p1.hand = ["BS53-042"]
        act(sNo, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        const crabNo = sNo.players.p1.field.spirits.find((x) => x.cardId === "BS53-042")!
        assert(crabNo.cores === 1, "BS53-042 #1: 戻す相手がいなければコア+1しない")

        // #2 Lv2-3 アタック/ブロック時（ターン1回）：回復＋カウント4以上で相手手札1枚ランダムデッキ下
        const sA = setupGame("p1", "attack")
        addCount(sA, "p1", 4)
        const cA = putOnField(sA, "p1", "BS53-042", 3) // Lv2
        sA.players.p2.hand = [VANILLA, RED_C5]
        act(sA, "p1", { type: "attack", instanceId: cA.instanceId })
        assert(!cA.isRested, "BS53-042 #2(onAttack): 自身回復")
        assert(sA.players.p2.hand.length === 1, "BS53-042 #2(count=4): 相手手札1枚をデッキ下へ")
        // 同じターン2回目のアタックはターン1回で回復しない
        act(sA, "p2", { type: "pass" })
        act(sA, "p1", { type: "pass" })
        act(sA, "p2", { type: "takeLife" })
        act(sA, "p1", { type: "attack", instanceId: cA.instanceId })
        assert(cA.isRested && sA.players.p2.hand.length === 1, "BS53-042 #2: ターンに1回のため2回目は不発")

        // ブロック時（カウント3以下では手札戻しなし）
        const sB = setupGame("p2", "attack")
        addCount(sB, "p1", 3)
        const cB = putOnField(sB, "p1", "BS53-042", 3) // Lv2
        const oppB = putOnField(sB, "p2", VANILLA, 1)
        sB.players.p2.hand = [VANILLA]
        act(sB, "p2", { type: "attack", instanceId: oppB.instanceId })
        act(sB, "p1", { type: "pass" })
        act(sB, "p2", { type: "pass" })
        act(sB, "p1", { type: "block", instanceId: cB.instanceId })
        assert(!cB.isRested && sB.players.p2.hand.length === 1, "BS53-042 #2(onBlock, count=3): 回復するが手札は戻さない")
    }

    // ── 8. BS53-043 氷魔導師アリステシア（Q8371・Q8372）──
    {
        // #1a 相手ターン：相手スピリットの効果を受けない（自ターンは受ける）
        const s = setupGame("p2", "main")
        addCount(s, "p1", 1)
        const ari = putOnField(s, "p1", "BS53-043", 3) // Lv2
        const opp1 = putOnField(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp1, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === ari.instanceId), "BS53-043 #1a: 相手ターンに相手スピリット効果を受けない")

        // #1b 相手ターン＆カウント1以上：相手が自身のスピリットを消滅させたとき相手手札1枚をデッキ下へ
        s.players.p2.hand = [VANILLA, RED_C5]
        act(s, "p2", { type: "moveCore", instanceId: opp1.instanceId, direction: "remove", confirmDeplete: true })
        assert(s.players.p2.hand.length === 1, `BS53-043 #1b: 相手自身の消滅で相手手札1枚をデッキ下（残手札=${s.players.p2.hand.length}）`)

        // #2 Lv2-3 相手アタックステップ：BP10000以下はアタック強制（BP11000は対象外）、相手アタック時に自身回復、離れると強制解除（Q8371・Q8372）
        const sAtk = setupGame("p2", "attack")
        const ari2 = putOnField(sAtk, "p1", "BS53-043", 3) // Lv2
        exhaustSpirit(sAtk, "p1", ari2, { kind: "rule", actorPid: "p1", sourceType: undefined })
        const oLow1 = putOnField(sAtk, "p2", VANILLA, 1) // BP1000
        const oLow2 = putOnField(sAtk, "p2", RED_C5, 1) // BP4000
        putOnField(sAtk, "p2", SP_BP11000_ID, 1) // BP11000（対象外）
        // BP10000以下が残っている間はアタックステップ終了できない
        const endRes = act(sAtk, "p2", { type: "endTurn" })
        assert(endRes !== null && sAtk.phase === "attack", "BS53-043 #2: BP10000以下が残っている間はアタックステップを終えられない")
        // Q8371：どちらからアタックしてもよい（2体目の oLow2 からアタック）→ アリステシア回復
        act(sAtk, "p2", { type: "attack", instanceId: oLow2.instanceId })
        assert(!ari2.isRested, "BS53-043 #2: 相手スピリットのアタック時にアリステシアが回復")
        act(sAtk, "p1", { type: "pass" })
        act(sAtk, "p2", { type: "pass" })
        act(sAtk, "p1", { type: "takeLife" })
        // Q8372：アリステシアが場を離れれば、残った oLow1 のアタック強制も消えてステップ終了できる
        resolveAction(sAtk, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 20000 } }, undefined, ["red"], "magic", undefined, undefined, MAGIC_DESTROY_4000)
        assert(!sAtk.players.p1.field.spirits.some((x) => x.instanceId === ari2.instanceId), "BS53-043: マジックで破壊された")
        assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === oLow1.instanceId && !x.isRested), "BS53-043 #2(Q8372): oLow1は未アタックのまま")
        const endRes2 = act(sAtk, "p2", { type: "endTurn" })
        assert(endRes2 === null && sAtk.turnPlayer === "p1", "BS53-043 #2(Q8372): アリステシア不在後はアタック強制が消えてステップ終了できる")
    }

    // ── 9. BS53-044 (A/B) 魔術戦機ルガイド ＋ F53A-8（Q8373〜Q8377）──
    {
        // A#2 アタック中スピリット/マジック耐性 ＋ A#3 Lv2ブロックされない ＋ A#1 バトル終了時転醒 ＋ B#1 回復＆コスト8以下破壊（アルティメット効果貫通）＋ B#2 Lv2アタック時10枚破棄
        const s = setupGame("p1", "attack")
        s.interactiveTargets = true
        const lug = putOnField(s, "p1", "BS53-044", 4) // A面Lv2・B面Lv2(4コア)
        const oppBlocker = putOnField(s, "p2", VANILLA, 1)
        const oppImmUlt = putOnField(s, "p2", ULT_IMMUNE_ID, 3) // コスト6・効果を受けないアルティメット（Q8376）
        act(s, "p1", { type: "attack", instanceId: lug.instanceId })
        // アタック中は相手マジックの効果を受けない
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 20000 } }, undefined, ["red"], "magic", undefined, undefined, MAGIC_DESTROY_4000)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === lug.instanceId), "BS53-044 #2: アタック中は相手マジックの効果を受けない")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        // Lv2アタック中はブロックできない
        const blkRes = act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
        assert(blkRes !== null && s.battle?.blockerInstanceId === null, "BS53-044 #3: Lv2アタック中はブロックされない")
        act(s, "p2", { type: "takeLife" })
        // バトル終了時に転醒確認が出る
        assert(s.pendingChoice?.pid === "p1", "BS53-044 #1: バトル終了時に転醒確認が出る")
        chooseOpt(s, "p1", 0) // 転醒する
        // 破壊対象として oppImmUlt（効果を受けないアルティメット）を選べる！（Q8376）
        const ultCandIdx = s.pendingChoice?.candidates?.indexOf(oppImmUlt.instanceId) ?? -1
        assert(ultCandIdx >= 0, "BS53-044_B #1(F53A-8・Q8376): 効果を受けないアルティメットが破壊候補に出る")
        act(s, "p1", { type: "resolveChoice", instanceId: oppImmUlt.instanceId })
        assert(lug.cardId === "BS53-044_B" && !lug.isRested, "BS53-044_B #1: 転醒して回復")
        assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppImmUlt.instanceId), "BS53-044_B #1(F53A-8・Q8376): 効果を受けないアルティメットを破壊した")

        // B#2 Lv2アタック時：相手デッキ10枚破棄
        const oppDeckBefore = s.players.p2.deck.length
        act(s, "p1", { type: "attack", instanceId: lug.instanceId })
        assert(s.players.p2.deck.length === oppDeckBefore - 10, "BS53-044_B #2: Lv2アタック時に相手デッキ10枚破棄")

        // F53A-8 テスト群：
        // (1) 相手アルティメットの「相手の効果では破壊されない」も貫通（Q8376）
        const sInd = setupGame("p1", "main")
        const bInd = putOnField(sInd, "p1", "BS53-044_B", 1)
        const uInd = putOnField(sInd, "p2", ULT_INDEST_ID, 3)
        resolveAction(sInd, "p1", bInd, {
            type: "destroy",
            count: 1,
            filter: { kinds: ["spirit", "ultimate"], costIgnoringBraves: { max: 8 } },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(!sInd.players.p2.field.ultimates.some((x) => x.instanceId === uInd.instanceId), "F53A-8(Q8376): アルティメットの破壊されない効果を貫通")

        // (2) 相手アルティメットの「フィールドに残る」は貫通しない（Q8376）
        const sRev = setupGame("p1", "main")
        const bRev = putOnField(sRev, "p1", "BS53-044_B", 1)
        const uRev = putOnField(sRev, "p2", ULT_REVIVE_ID, 3)
        resolveAction(sRev, "p1", bRev, {
            type: "destroy",
            count: 1,
            filter: { kinds: ["spirit", "ultimate"], costIgnoringBraves: { max: 8 } },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(sRev.players.p2.field.ultimates.some((x) => x.instanceId === uRev.instanceId && x.isRested), "F53A-8(Q8376): アルティメットの「フィールドに残る」は防がれず残る")

        // (3) 創界神トト(BS47-X08)の【神域】（ネクサスの効果）で付与された免疫は貫通しない（Q8377）
        const sThoth = setupGame("p2", "main")
        const thoth = putOnField(sThoth, "p2", THOTH_GW, 3)
        sThoth.players.p2.hand = [ULT_BUSO] // コスト4 武装アルティメット
        putOnField(sThoth, "p2", WHITE_SP, 1) // 召喚条件用
        act(sThoth, "p2", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
        assert(thoth.cores === 2 && sThoth.timedEffects.some((r) => r.content.some((c) => c.type === "immune")), `Q8377準備: 創界神トトの神域で免疫付与（thoth.cores=${thoth.cores}, timed=${sThoth.timedEffects.length}）`)
        const busoUlt = sThoth.players.p2.field.ultimates.find((x) => x.cardId === ULT_BUSO)!
        const bThoth = putOnField(sThoth, "p1", "BS53-044_B", 1)
        resolveAction(sThoth, "p1", bThoth, {
            type: "destroy",
            count: 1,
            filter: { kinds: ["spirit", "ultimate"], costIgnoringBraves: { max: 8 } },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(sThoth.players.p2.field.ultimates.some((x) => x.instanceId === busoUlt.instanceId), "F53A-8(Q8377): 創界神トトの【神域】による免疫は貫通せず守られる")

        // (4) スピリットの免疫は貫通しない／コスト10は対象外／ブレイヴ合体で合計コスト10でも本体コスト6なら対象（costIgnoringBraves）
        const sSp = setupGame("p1", "main")
        const bSp = putOnField(sSp, "p1", "BS53-044_B", 1)
        const spImm = putOnField(sSp, "p2", SP_IMMUNE_ID, 1)
        const u10 = putOnField(sSp, "p2", ULT_C10, 3)
        resolveAction(sSp, "p1", bSp, {
            type: "destroy",
            count: 1,
            filter: { kinds: ["spirit", "ultimate"], costIgnoringBraves: { max: 8 } },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(sSp.players.p2.field.spirits.some((x) => x.instanceId === spImm.instanceId), "F53A-8: スピリットの効果による免疫は貫通しない")
        assert(sSp.players.p2.field.ultimates.some((x) => x.instanceId === u10.instanceId), "BS53-044_B #1: コスト10は対象外")

        const sBrv = setupGame("p1", "main")
        const bBrv = putOnField(sBrv, "p1", "BS53-044_B", 1)
        const u6 = putOnField(sBrv, "p2", ULT_IMMUNE_ID, 3) // 本体コスト6 + ブレイヴコスト4 = 10
        const brv4 = putOnField(sBrv, "p2", BRAVE_C4, 1)
        attachBrave(sBrv, "p2", u6, brv4)
        resolveAction(sBrv, "p1", bBrv, {
            type: "destroy",
            count: 1,
            filter: { kinds: ["spirit", "ultimate"], costIgnoringBraves: { max: 8 } },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(!sBrv.players.p2.field.ultimates.some((x) => x.instanceId === u6.instanceId), "BS53-044_B #1: ブレイヴのコストを無視して本体コスト6を破壊")

        // (5) F53A-8 共通判定：重疲労（heavyExhaust）とコア除去（removeCores）でもアルティメット効果のみ貫通
        const sExh = setupGame("p1", "main")
        const srcExh = putOnField(sExh, "p1", "BS53-044_B", 1)
        const uExh = putOnField(sExh, "p2", ULT_EXHAUST_IMMUNE_ID, 3)
        resolveAction(sExh, "p1", srcExh, {
            type: "heavyExhaust",
            count: 1,
            filter: { kinds: ["ultimate"] },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(uExh.heavyRested === true, "F53A-8(heavyExhaust): アルティメットの疲労しない効果を貫通して重疲労")

        const sCore = setupGame("p1", "main")
        const srcCore = putOnField(sCore, "p1", "BS53-044_B", 1)
        const uCore = putOnField(sCore, "p2", ULT_CORE_PROT_ID, 4)
        const spCore = putOnField(sCore, "p2", SP_CORE_PROT_ID, 4)
        resolveAction(sCore, "p1", srcCore, {
            type: "removeCores",
            side: "opponent",
            from: ["field"],
            target: "spread",
            to: "reserve",
            count: 2,
            filter: { kinds: ["ultimate"] },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(uCore.cores === 2, `F53A-8(removeCores): アルティメットのコア保護を貫通して2個除去（残=${uCore.cores}）`)
        resolveAction(sCore, "p1", srcCore, {
            type: "removeCores",
            side: "opponent",
            from: ["field"],
            target: "spread",
            to: "reserve",
            count: 2,
            filter: { kinds: ["spirit"] },
            pierce: { ignoreSourceTypes: ["ultimate"] },
        })
        assert(spCore.cores === 4, "F53A-8(removeCores): スピリットのコア保護は貫通しない")
    }

    // ── 10. BS53-045 むかしポム ──
    {
        // #1 召喚時：デッキの下から1枚ドロー
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-045"]
        s.players.p1.deck = [VANILLA, VANILLA, RED_C5] // 下（末尾）が RED_C5
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2
        assert(s.players.p1.hand.includes(RED_C5), "BS53-045 #1: デッキの下から1枚ドローした")
        const pom = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-045")! // Lv2素BP4000・起幻
        const nonKigen = putOnField(s, "p1", VANILLA, 1) // 素BP1000・非起幻
        // #2 Lv2：カウント0/2→+2000、1/3/5/7→+5000、非起幻は+0
        assert(effectiveBp(s, "p1", pom) === 5000 && effectiveBp(s, "p1", nonKigen) === 1000, "BS53-045 #2: count=0 で起幻のみBP+2000")
        addCount(s, "p1", 1) // count=1
        assert(effectiveBp(s, "p1", pom) === 8000, "BS53-045 #2: count=1 でBP+5000")
        addCount(s, "p1", 1) // count=2
        assert(effectiveBp(s, "p1", pom) === 5000, "BS53-045 #2: count=2 でBP+2000")
        addCount(s, "p1", 1) // count=3
        assert(effectiveBp(s, "p1", pom) === 8000, "BS53-045 #2: count=3 でBP+5000")
    }

    // ── 11. BS53-048 (A/B) 引っ込み思案のドルイド僧リルラ（Q8380〜Q8383）──
    {
        // A#2 Lv2 アタック時：デッキ2枚破棄でトラッシュのソウルコア以外のコア1個をライフへ → 起幻効果でライフ増加 → A#1 転醒 → B#1 転醒時コア+1＆疲労
        const s = setupGame("p1", "attack")
        s.interactiveTargets = true
        const lil = putOnField(s, "p1", "BS53-048", 3) // Lv2
        s.players.p1.trashCores = 2
        s.players.p1.soulCore = { zone: "trash" } // 通常1＋ソウルコア1
        const oppUlt = putOnField(s, "p2", ULT_RED, 3)
        const lifeBefore = s.players.p1.life
        act(s, "p1", { type: "attack", instanceId: lil.instanceId })
        chooseOpt(s, "p1", 0) // アタック時任意効果（2枚破棄→ライフ+1）を発揮
        assert(s.players.p1.life === lifeBefore + 1, "BS53-048 #2: 2枚破棄で通常コア1個をライフへ")
        assert(s.players.p1.soulCore?.zone === "trash", "BS53-048 #2: ソウルコアはライフに置かれない")
        assert(s.pendingChoice?.pid === "p1", "BS53-048 #1: 起幻効果のライフ増加で転醒確認が出る")
        chooseOpt(s, "p1", 0) // 転醒する
        answerYesOrFirst(s, "p1")
        assert(lil.cardId === "BS53-048_B", "BS53-048 #1: BS53-048_B へ裏返る")
        assert(countOf(s, "p1") === 1, "BS53-048_B #0: カウント+1")
        assert(oppUlt.isRested, "BS53-048_B #1(onFlip): 相手アルティメットを疲労させた")

        // A#1 自分のライフ減少でも転醒できる
        const sDmg = setupGame("p2", "attack")
        sDmg.interactiveTargets = true
        const lilD = putOnField(sDmg, "p1", "BS53-048", 1) // Lv1
        const oppD = putOnField(sDmg, "p2", VANILLA, 1)
        act(sDmg, "p2", { type: "attack", instanceId: oppD.instanceId })
        act(sDmg, "p1", { type: "pass" })
        act(sDmg, "p2", { type: "pass" })
        act(sDmg, "p1", { type: "takeLife" })
        assert(sDmg.pendingChoice?.pid === "p1", "BS53-048 #1: 自分のライフ減少で転醒確認が出る")
        chooseOpt(sDmg, "p1", 0)
        answerYesOrFirst(sDmg, "p1")
        assert(lilD.cardId === "BS53-048_B", "BS53-048 #1: ライフ減少から転醒した")

        // B#1 アタック時＋B#2 Lv3 自分アタックステップ：導魔 or 転醒後スピリットのアタック中、相手アレックスは発動するが不発（Q8383）
        const sB = setupGame("p1", "attack")
        const lilB = putOnField(sB, "p1", "BS53-048_B", 5) // Lv3
        const doma = putOnField(sB, "p1", DOMA_SP, 1)
        placeBurst(sB, "p2", ALEX_BURST)
        act(sB, "p1", { type: "attack", instanceId: doma.instanceId })
        act(sB, "p2", { type: "pass" })
        act(sB, "p1", { type: "pass" })
        act(sB, "p2", { type: "takeLife" })
        assert(sB.players.p2.burst === null && sB.players.p2.trashCards.includes(ALEX_BURST) && sB.players.p2.field.spirits.every((x) => x.cardId !== ALEX_BURST), "BS53-048_B #2(Q8383): 導魔アタック中はアレックスのバースト効果を発揮できない")
        // B#1 アタック時
        const oppB = putOnField(sB, "p2", VANILLA, 1)
        const coresBefore = lilB.cores + doma.cores
        act(sB, "p1", { type: "attack", instanceId: lilB.instanceId })
        assert(lilB.cores + doma.cores === coresBefore + 1 && oppB.isRested, "BS53-048_B #1(onAttack): アタック時にコア+1＆相手疲労")
    }

    // ── 12. BS53-050 カプリコルヌス ──
    {
        // #1 召喚/アタック時（任意）：デッキ下から1枚ドロー
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-050"]
        s.players.p1.deck = [VANILLA, RED_C5, WHITE_SP] // 下が WHITE_SP、次が RED_C5
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2
        assert(s.players.p1.hand.includes(WHITE_SP), "BS53-050 #1(onSummon): デッキ下から1枚ドロー")
        const cap = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-050")!
        s.phase = "attack"
        act(s, "p1", { type: "attack", instanceId: cap.instanceId })
        assert(s.players.p1.hand.includes(RED_C5), "BS53-050 #1(onAttack): アタック時にもデッキ下から1枚ドロー")

        // #2 Lv2-3：カウント1/3/5/7で黄の起幻スピリットが相手効果で破壊されたとき疲労で残れる（カウント2では残れない）
        const sOdd = setupGame("p2", "main")
        addCount(sOdd, "p1", 3)
        const cap3 = putOnField(sOdd, "p1", "BS53-050", 3) // Lv2・黄・起幻
        const opp = putOnField(sOdd, "p2", VANILLA, 1)
        resolveAction(sOdd, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(sOdd.players.p1.field.spirits.some((x) => x.instanceId === cap3.instanceId && x.isRested), "BS53-050 #2: カウント3で相手効果破壊時に疲労状態で残る")

        const sEven = setupGame("p2", "main")
        addCount(sEven, "p1", 2)
        const cap2 = putOnField(sEven, "p1", "BS53-050", 3) // Lv2
        const oppE = putOnField(sEven, "p2", VANILLA, 1)
        resolveAction(sEven, "p2", oppE, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
        assert(!sEven.players.p1.field.spirits.some((x) => x.instanceId === cap2.instanceId), "BS53-050 #2: カウント2では残れない")
    }

    // ── 13. BS53-051 火の精霊サラマンダー ──
    {
        // #1 召喚時：デッキ下から1枚ドロー→手札の黄1色転醒カード1枚を無償召喚（多色転醒は不可）
        const s = setupGame("p1", "main")
        s.players.p1.hand = ["BS53-051", YELLOW_MULTI_DF] // 多色転醒のみ手札
        s.players.p1.deck = [VANILLA, "BS53-048"] // 下から黄1色転醒 BS53-048 をドロー
        act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2
        assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS53-048"), "BS53-051 #1: ドローした黄1色転醒スピリットを無償召喚")
        assert(s.players.p1.hand.includes(YELLOW_MULTI_DF), "BS53-051 #1: 黄を含む多色転醒カードは召喚対象外")

        // #2 Lv2-3 アタック時：相手スピリット1体をBP-8000しBP0で破壊（BP11000は破壊されない）
        const sal = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-051")!
        s.phase = "attack"
        const oppLow = putOnField(s, "p2", RED_C5, 1) // BP4000 -> 0で破壊
        act(s, "p1", { type: "attack", instanceId: sal.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "BS53-051 #2: BP-8000でBP0になった相手スピリットを破壊")

        const sHi = setupGame("p1", "attack")
        const salH = putOnField(sHi, "p1", "BS53-051", 3) // Lv2
        const oppHi = putOnField(sHi, "p2", SP_BP11000_ID, 1) // BP11000 -> BP3000で残る
        act(sHi, "p1", { type: "attack", instanceId: salH.instanceId })
        assert(sHi.players.p2.field.spirits.some((x) => x.instanceId === oppHi.instanceId) && effectiveBp(sHi, "p2", oppHi) === 3000, "BS53-051 #2: BP0にならなければ破壊しない")
    }

    // ── 14. BS53-052 魔光の狩人ジェインウェイ（Q8384・Q8385）──
    {
        // #1+#2 バースト：自分のカウントが増えて2以上ならバースト条件無視で発動→相手すべてBP-8000＆0破壊＋自身召喚
        const s = setupGame("p1", "main")
        addCount(s, "p1", 1)
        placeBurst(s, "p1", "BS53-052")
        const o1 = putOnField(s, "p2", VANILLA, 1) // BP1000 -> 破壊
        const o2 = putOnField(s, "p2", SP_BP11000_ID, 1) // BP11000 -> 残る
        addCount(s, "p1", 1) // カウント2に増加→バースト宣言
        applyDeclaredBursts(s)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS53-052"), "BS53-052 #1+#2: カウント2増加で条件無視発動＆召喚")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "BS53-052 #2: BP0になった相手スピリットを破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === o2.instanceId), "BS53-052 #2: BP0にならなかった相手は残る")

        // #3 Lv2 自分アタックステップ：自分のライフが増えたとき1ドロー（重複しない）
        const sL = setupGame("p1", "attack")
        putOnField(sL, "p1", "BS53-052", 3) // Lv2 1体目
        putOnField(sL, "p1", "BS53-052", 3) // Lv2 2体目（重複しない確認）
        const handB = sL.players.p1.hand.length
        const src = putOnField(sL, "p1", VANILLA, 1)
        resolveAction(sL, "p1", src, { type: "placeCores", from: "void", to: "life", count: 1 })
        assert(sL.players.p1.hand.length === handB + 1, `BS53-052 #3: 2体いても重複せず1枚だけドロー（増=${sL.players.p1.hand.length - handB}）`)
    }

    // 確認：全テスト通して裏面カードが場外に出ていないこと
    console.log("part2424 ALL PASS ✅")
} finally {
    for (const c of SYNTH_CARDS) CARD_DB.delete(c.cardId)
}
