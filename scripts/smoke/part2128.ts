// smoke パート2128（S11：trashReturnOnEvent／trashReturnOnOwnSpiritDestroyed.by／trashReturnAtStep.includeFieldMagics と BS48-RV011・BS51-013・BS51-015・BS51-093）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { cardHasFamily } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"

const MAIKA_RV = "BS48-RV011" // 舞華ドロー（黄・マジック・コスト3）
const MAIKA_OLD = "BS34-080" // 舞華ドロー旧版（黄・マジック・コスト3）
const GORGON = "BS51-013" // 轟将龍ゴルゴノオビト（赤・スピリット・コスト8・天渡/地竜）
const YATAGARASU = "BS51-015" // 影八咫烏（紫・スピリット・コスト2・魔影）
const DIAMANT = "BS51-093" // ディアマントチャージ（青・マジック・コスト5）

const CHIRYU = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ・BP1000）
const COST4_SP = "BS01-012" // トライソードン（赤・コスト4・地竜・召喚時なし・BP1000）
const COST8_SUMMON = "BS01-025" // 要塞龍ギガ（赤・コスト8・機竜・召喚時あり・BP5000）
const NON_CHIRYU = "BS01-050" // ビートビートル（緑・コスト0・殻虫・バニラ・BP1000）
const BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・ブレイヴ・合体条件バニラ）
const ULT4_SUMMON = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット・召喚時あり・BP6000）
const YOJA_RET = "BS41-RV004" // by:"any"（妖蛇）
const KENJU_RET = "BS44-089" // by:"opponent"（剣獣）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAIKA_RV).name === "舞華ドロー" && getCard(MAIKA_RV).type === "magic", "MAIKA_RVは舞華ドロー")
    assert(getCard(MAIKA_OLD).name === "舞華ドロー" && getCard(MAIKA_OLD).type === "magic", "MAIKA_OLDは旧舞華ドロー")
    assert(getCard(GORGON).name === "轟将龍ゴルゴノオビト" && getCard(GORGON).type === "spirit", "GORGONは轟将龍ゴルゴノオビト")
    assert(getCard(YATAGARASU).name === "影八咫烏" && getCard(YATAGARASU).type === "spirit", "YATAGARASUは影八咫烏")
    assert(getCard(DIAMANT).name === "ディアマントチャージ" && getCard(DIAMANT).type === "magic", "DIAMANTはディアマントチャージ")
    assert(getCard(CHIRYU).family.includes("地竜") && getCard(CHIRYU).cost === 1, "CHIRYUは地竜コスト1")
    assert(getCard(COST4_SP).cost === 4 && getCard(COST8_SUMMON).cost === 8, "コスト4/8の確認")
    assert(getCard(NON_CHIRYU).name === "ビートビートル" && !getCard(NON_CHIRYU).family.includes("地竜"), "NON_CHIRYUは非地竜")
    assert(getCard(BRAVE3).type === "brave" && getCard(BRAVE3).cost === 3, "BRAVE3はコスト3ブレイヴ")
    assert(getCard(ULT4_SUMMON).type === "ultimate" && getCard(ULT4_SUMMON).cost === 4, "ULT4_SUMMONはコスト4アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => CHIRYU)
    s.players.p2.deck = Array.from({ length: 40 }, () => CHIRYU)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

// テスト用の一時カード（Q8044 のアタック時手札破棄スピリット・by:"opponentEffect" 確認用）
const TEST_ATK_DISCARD = "TEST-S11-ATK-DISCARD"
const TEST_ATK_DRAW = "TEST-S11-ATK-DRAW"
const TEST_OPP_EFF_RET = "TEST-S11-OPP-EFF-RET"
const TEST_MUMA_SP = "TEST-S11-MUMA-SP"
const TEST_YOJA_SP = "TEST-S11-YOJA-SP"
const TEST_KENJU_SP = "TEST-S11-KENJU-SP"

CARD_DB.set(TEST_ATK_DISCARD, {
    ...getCard(CHIRYU),
    cardId: TEST_ATK_DISCARD,
    name: "テスト地竜破棄",
    family: ["地竜"],
    effects: [
        {
            id: `${TEST_ATK_DISCARD}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "discard", from: "hand", side: "own", count: 1 },
        },
    ],
} as never)

CARD_DB.set(TEST_ATK_DRAW, {
    ...getCard(CHIRYU),
    cardId: TEST_ATK_DRAW,
    name: "テスト地竜ドロー",
    family: ["地竜"],
    effects: [
        {
            id: `${TEST_ATK_DRAW}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
} as never)

CARD_DB.set(TEST_OPP_EFF_RET, {
    ...getCard(YATAGARASU),
    cardId: TEST_OPP_EFF_RET,
    name: "テスト相手効果破壊戻り",
    effects: [
        {
            id: `${TEST_OPP_EFF_RET}-e1`,
            kind: "trashReturnOnOwnSpiritDestroyed",
            levels: null,
            familyFilter: "無魔",
            by: "opponentEffect",
            includeVanish: false,
            oncePerTurn: false,
        },
    ],
} as never)

CARD_DB.set(TEST_MUMA_SP, { ...getCard(CHIRYU), cardId: TEST_MUMA_SP, name: "テスト無魔", family: ["無魔"], levels: [{ level: 1, cores: 1, bp: 1000 }], effects: [] } as never)
CARD_DB.set(TEST_YOJA_SP, { ...getCard(CHIRYU), cardId: TEST_YOJA_SP, name: "テスト妖蛇", family: ["妖蛇"], levels: [{ level: 1, cores: 1, bp: 1000 }], effects: [] } as never)
CARD_DB.set(TEST_KENJU_SP, { ...getCard(CHIRYU), cardId: TEST_KENJU_SP, name: "テスト剣獣", family: ["剣獣"], levels: [{ level: 1, cores: 1, bp: 1000 }], effects: [] } as never)

try {
    console.log("=== 1. BS51-013 e1: ownSpiritAttack（動く・Q8045 ターン1回・非系統・Q8044・対話順序） ===")
    {
        // 動く＋Q8045（トラッシュに2枚あっても1枚だけ戻り、2回目のアタックでは戻らない）
        const s = game("gorgon-pos")
        const a1 = put(s, "p1", CHIRYU, 1)
        const a2 = put(s, "p1", CHIRYU, 1)
        s.players.p1.trashCards = [GORGON, GORGON]
        s.players.p1.hand = []
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: a1.instanceId })
        assert(s.players.p1.hand.filter((id) => id === GORGON).length === 1, "地竜アタックで1枚だけ手札に戻る（Q8045）")
        assert(s.players.p1.trashCards.filter((id) => id === GORGON).length === 1, "2枚目はトラッシュに残る")
        closeFlash(s)
        handleAction(s, "p2", { type: "takeLife" })
        handleAction(s, "p1", { type: "attack", instanceId: a2.instanceId })
        assert(s.players.p1.hand.filter((id) => id === GORGON).length === 1, "同ターン2回目のアタックでは2枚目は戻らない")
    }
    {
        // 動かない（系統違い）
        const s = game("gorgon-neg-family")
        const non = put(s, "p1", NON_CHIRYU, 1)
        s.players.p1.trashCards = [GORGON]
        s.players.p1.hand = []
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: non.instanceId })
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(GORGON), "非地竜/海首アタックでは戻らない")
    }
    {
        // 動かない（Q8044：アタック時効果で手札からトラッシュに落ちた札は戻らない）
        const s = game("gorgon-q8044")
        const atk = put(s, "p1", TEST_ATK_DISCARD, 1)
        s.players.p1.hand = [GORGON]
        s.players.p1.trashCards = []
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(GORGON), "Q8044: アタック時効果で落ちた札は戻らない")
    }
    {
        // 対話あり：アタック時効果との解決順を選び、任意確認に承諾すると戻る
        const s = game("gorgon-interactive", true)
        const atk = put(s, "p1", TEST_ATK_DRAW, 1)
        s.players.p1.trashCards = [GORGON]
        s.players.p1.hand = []
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "アタック時効果と同時発揮の順序選択が出る")
        const gorgonOpt = s.pendingChoice!.options!.find((o) => o.includes("轟将龍ゴルゴノオビト"))!
        handleAction(s, "p1", { type: "resolveChoice", option: gorgonOpt })
        assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("戻しますか"), "任意確認が出る")
        handleAction(s, "p1", { type: "resolveChoice", option: "戻す" })
        assert(s.players.p1.hand.includes(GORGON), "承諾で手札に戻る")
        assert(s.players.p1.hand.length === 2, "残りのアタック時ドローも解決する")
    }

    console.log("=== 2. BS51-013 e2/e3: バトル終了時ライフバーン＆Lv2以上ターン1回回復 ===")
    {
        // Lv1: e2のみ発火（ライフ-1）、e3は不発（回復しない）
        const s = game("gorgon-e2-lv1")
        const g = put(s, "p1", GORGON, 1) // Lv1
        s.players.p2.life = 5
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: g.instanceId })
        closeFlash(s)
        handleAction(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 3, "アタック1点＋e2バトル終了時1点でライフ3")
        assert(g.isRested === true, "Lv1なのでe3は発火せず疲労のまま")
    }
    {
        // Lv2: e2とe3の両方が発火し、2回目のバトル終了時はe3が不発
        const s = game("gorgon-e2-e3-lv2")
        const g = put(s, "p1", GORGON, 3) // Lv2
        s.players.p2.life = 5
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: g.instanceId })
        closeFlash(s)
        handleAction(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 3, "1回目: ライフ3")
        assert(g.isRested === false, "1回目: Lv2なのでe3で回復")
        handleAction(s, "p1", { type: "attack", instanceId: g.instanceId })
        closeFlash(s)
        handleAction(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 1, "2回目: ライフ1")
        assert(g.isRested === true, "2回目: e3はターン1回なので回復しない")
    }
    {
        // 非地竜/海首のバトル終了ではe2・e3とも不発
        const s = game("gorgon-e2-e3-neg")
        const g = put(s, "p1", GORGON, 3)
        g.isRested = true
        const non = put(s, "p1", NON_CHIRYU, 1)
        s.players.p2.life = 5
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: non.instanceId })
        closeFlash(s)
        handleAction(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 4 && g.isRested === true, "非地竜/海首ではe2・e3ともに発火しない")
    }

    console.log("=== 3. BS51-015 e1/e2: opponentSpiritVanished＆相手ターン効果ライフ上限1 ===")
    {
        // 動く：相手スピリット消滅でトラッシュの2枚が両方戻る（ターン1回なし）
        const s = game("yata-vanish-2")
        const oppSp = put(s, "p2", CHIRYU, 1)
        s.players.p1.trashCards = [YATAGARASU, YATAGARASU]
        s.players.p1.hand = []
        resolveAction(s, "p1", null, { type: "removeCores", from: ["field"], count: 1, to: "reserve" })
        assert(!s.players.p2.field.spirits.includes(oppSp), "相手スピリットが消滅した")
        assert(s.players.p1.hand.filter((id) => id === YATAGARASU).length === 2, "消滅で2枚とも手札に戻る")
    }
    {
        // Q8047：相手のコスト支払いによる自壊消滅でも戻る
        const s = game("yata-q8047")
        s.turnPlayer = "p2"
        s.phase = "main"
        const sac = put(s, "p2", NON_CHIRYU, 1) // 緑（赤軽減なし）
        s.players.p2.reserve = 1 // 召喚コスト1を場から払い、維持コア1をリザーブから払う→sacが消滅
        s.players.p2.hand = [CHIRYU]
        s.players.p1.trashCards = [YATAGARASU]
        s.players.p1.hand = []
        handleAction(s, "p2", { type: "summon", handIndex: 0, paySources: [{ instanceId: sac.instanceId, count: 1 }] })
        assert(!s.players.p2.field.spirits.includes(sac), "コスト支払いで相手スピリットが消滅した")
        assert(s.players.p1.hand.includes(YATAGARASU), "Q8047: 相手のコスト支払い消滅でも手札に戻る")
    }
    {
        // 動かない：相手スピリットの破壊では戻らない
        const s = game("yata-destroy-neg")
        const oppSp = put(s, "p2", CHIRYU, 1)
        s.players.p1.trashCards = [YATAGARASU]
        s.players.p1.hand = []
        destroySpirit(s, "p2", oppSp.instanceId, "destroy", { sourcePid: "p1" })
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(YATAGARASU), "相手スピリット破壊では戻らない")
    }
    {
        // 動かない：自分のスピリット消滅では戻らない
        const s = game("yata-own-vanish-neg")
        put(s, "p1", CHIRYU, 1)
        s.players.p1.trashCards = [YATAGARASU]
        s.players.p1.hand = []
        resolveAction(s, "p2", null, { type: "removeCores", from: ["field"], count: 1, to: "reserve" })
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(YATAGARASU), "自分のスピリット消滅では戻らない")
    }
    {
        // BS51-015 e2：相手ターンに相手の効果で減るライフはターン合計1まで
        const s = game("yata-e2")
        s.turnPlayer = "p2"
        put(s, "p1", YATAGARASU, 1)
        s.players.p1.life = 5
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
        assert(s.players.p1.life === 4, "相手ターンに相手効果2点でも1しか減らない")
        resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.life === 4, "同ターン2回目の相手効果でももう減らない")
    }

    console.log("=== 4. BS51-093 e1/e2: opponentSummoned＆コスト4/8破壊（ブレイヴ無視） ===")
    {
        // 動く：召喚時効果持ちの相手スピリット召喚で1枚だけ戻る（ターン1回）
        const s = game("diamant-pos-sp")
        s.turnPlayer = "p2"
        s.phase = "main"
        s.players.p2.hand = [COST8_SUMMON]
        s.players.p1.trashCards = [DIAMANT, DIAMANT]
        s.players.p1.hand = []
        handleAction(s, "p2", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.filter((id) => id === DIAMANT).length === 1, "相手召喚時効果持ちスピリット召喚で1枚戻る")
        assert(s.players.p1.trashCards.filter((id) => id === DIAMANT).length === 1, "ターン1回なので2枚目は残る")
    }
    {
        // 動く：召喚時効果持ちの相手アルティメット召喚でも戻る
        const s = game("diamant-pos-ult")
        s.turnPlayer = "p2"
        s.phase = "main"
        put(s, "p2", CHIRYU, 1) // 召喚条件：赤スピリット1体以上
        s.players.p2.hand = [ULT4_SUMMON]
        s.players.p1.trashCards = [DIAMANT]
        s.players.p1.hand = []
        handleAction(s, "p2", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes(DIAMANT), "相手召喚時効果持ちアルティメット召喚で戻る")
    }
    {
        // 対話あり：相手召喚時効果とトラッシュ戻りの解決順を選ぶ
        const s = game("diamant-interactive", true)
        s.turnPlayer = "p2"
        s.phase = "main"
        put(s, "p1", CHIRYU, 1) // 要塞龍ギガの召喚時効果の対象
        s.players.p2.hand = [COST8_SUMMON]
        s.players.p1.trashCards = [DIAMANT]
        s.players.p1.hand = []
        handleAction(s, "p2", { type: "summon", handIndex: 0 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "召喚時効果とトラッシュ戻りが同じ順序選択に並ぶ")
    }
    {
        // 動かない：召喚時効果を持たない相手スピリット召喚では戻らない
        const s = game("diamant-neg-nosummon")
        s.turnPlayer = "p2"
        s.phase = "main"
        s.players.p2.hand = [COST4_SP]
        s.players.p1.trashCards = [DIAMANT]
        s.players.p1.hand = []
        handleAction(s, "p2", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(DIAMANT), "召喚時効果なしでは戻らない")
    }
    {
        // BS51-093 e2：コスト4・コスト8・アルティメットを破壊でき、ブレイヴ合体で合計4（本体1）は破壊できない
        const s1 = game("diamant-e2-pos4")
        const target4 = put(s1, "p2", COST4_SP, 1)
        s1.players.p1.hand = [DIAMANT]
        s1.phase = "main"
        handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(!s1.players.p2.field.spirits.includes(target4), "コスト4スピリットを破壊できる")

        const s2 = game("diamant-e2-pos8")
        const target8 = put(s2, "p2", COST8_SUMMON, 1)
        s2.players.p1.hand = [DIAMANT]
        s2.phase = "main"
        handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(!s2.players.p2.field.spirits.includes(target8), "コスト8スピリットを破壊できる")

        const s3 = game("diamant-e2-pos-ult")
        const targetU = put(s3, "p2", ULT4_SUMMON, 1)
        s3.players.p1.hand = [DIAMANT]
        s3.phase = "main"
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(!s3.players.p2.field.ultimates.includes(targetU), "コスト4アルティメットを破壊できる")

        const s4 = game("diamant-e2-neg-brave")
        const host1 = put(s4, "p2", CHIRYU, 1) // 本来コスト1＋ブレイヴ3＝合計4
        const brv = createInstance(BRAVE3, s4.turn, 0)
        attachBrave(s4, "p2", host1, brv)
        s4.players.p1.hand = [DIAMANT]
        s4.phase = "main"
        handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s4.players.p2.field.spirits.includes(host1), "ブレイヴのコストを無視して本体1なので破壊できない")
    }

    console.log("=== 5. trashReturnOnOwnSpiritDestroyed.by（opponentEffect / opponent / any） ===")
    {
        // opponentEffect：相手効果破壊は戻る、バトル破壊・自壊は戻らない
        const s1 = game("by-oppeff-pos")
        const muma = put(s1, "p1", TEST_MUMA_SP, 1)
        s1.players.p1.trashCards = [TEST_OPP_EFF_RET]
        s1.players.p1.hand = []
        destroySpirit(s1, "p1", muma.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(s1.players.p1.hand.includes(TEST_OPP_EFF_RET), "opponentEffect: 相手効果破壊で戻る")

        const s2 = game("by-oppeff-neg-battle")
        const muma2 = put(s2, "p1", TEST_MUMA_SP, 1)
        s2.players.p1.trashCards = [TEST_OPP_EFF_RET]
        s2.players.p1.hand = []
        destroySpirit(s2, "p1", muma2.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(TEST_OPP_EFF_RET), "opponentEffect: バトル破壊では戻らない")

        const s3 = game("by-oppeff-neg-own")
        const muma3 = put(s3, "p1", TEST_MUMA_SP, 1)
        s3.players.p1.trashCards = [TEST_OPP_EFF_RET]
        s3.players.p1.hand = []
        destroySpirit(s3, "p1", muma3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
        assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.includes(TEST_OPP_EFF_RET), "opponentEffect: 自分の効果破壊では戻らない")
    }
    {
        // 移行した既存カード：BS41-RV004（by:"any"）・BS44-089（by:"opponent"）
        const s1 = game("by-any-mig")
        const yoja = put(s1, "p1", TEST_YOJA_SP, 1)
        s1.players.p1.trashCards = [YOJA_RET]
        s1.players.p1.hand = []
        destroySpirit(s1, "p1", yoja.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
        assert(s1.players.p1.hand.includes(YOJA_RET), "BS41-RV004(by:any): 自壊でも戻る")

        const s2 = game("by-opp-mig")
        const kenju = put(s2, "p1", TEST_KENJU_SP, 1)
        s2.players.p1.trashCards = [KENJU_RET]
        s2.players.p1.hand = []
        destroySpirit(s2, "p1", kenju.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
        assert(s2.players.p1.hand.includes(KENJU_RET), "BS44-089(by:opponent): バトル破壊でも戻る")
    }

    console.log("=== 6. BS48-RV011 e1/e2/e3: familyGrant・includeFieldMagics（Q25637/Q25638）・フラッシュ ===")
    {
        // e1：場の外でも系統「楽族」を持つ
        const s = game("maika-e1")
        assert(cardHasFamily(s, "p1", getCard(MAIKA_RV), "楽族"), "BS48-RV011 e1: 系統「楽族」を持つ")
    }
    {
        // e2 動く（フィールドのマジックから戻る）
        const s = game("maika-field")
        s.players.p1.field.magics.push(createInstance(MAIKA_RV, s.turn, 0))
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.hand = []
        s.phase = "end"
        fireStepTriggers(s, "end")
        assert(s.players.p1.hand.includes(MAIKA_RV) && s.players.p1.field.magics.length === 0, "フィールドの舞華ドローが手札に戻る")
    }
    {
        // e2 Q25637（フィールドとトラッシュに1枚ずつあってもターンに1枚しか戻らない）
        const s = game("maika-q25637")
        s.players.p1.field.magics.push(createInstance(MAIKA_RV, s.turn, 0))
        s.players.p1.trashCards = [MAIKA_RV]
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.hand = []
        s.phase = "end"
        fireStepTriggers(s, "end")
        assert(s.players.p1.hand.filter((id) => id === MAIKA_RV).length === 1, "Q25637: フィールドとトラッシュ合計2枚でも1枚だけ戻る")
        assert(s.players.p1.field.magics.length + s.players.p1.trashCards.length === 1, "残り1枚はそのまま残る")
    }
    {
        // e2 対話あり（フィールドとトラッシュ両方にあると場所選択が出て、選んだ側から戻る）
        const s = game("maika-interactive", true)
        s.players.p1.field.magics.push(createInstance(MAIKA_RV, s.turn, 0))
        s.players.p1.trashCards = [MAIKA_RV]
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.hand = []
        s.phase = "end"
        fireStepTriggers(s, "end")
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.includes("トラッシュから戻す") === true, "場所選択のPendingChoiceが出る")
        handleAction(s, "p1", { type: "resolveChoice", option: "トラッシュから戻す" })
        assert(s.players.p1.hand.includes(MAIKA_RV) && s.players.p1.trashCards.length === 0 && s.players.p1.field.magics.length === 1, "トラッシュから戻り、フィールド側は残る")
    }
    {
        // e2 Q25638（旧版 BS34-080 と新版 BS48-RV011 は別効果なので両方戻る）
        const s = game("maika-q25638")
        s.players.p1.field.magics.push(createInstance(MAIKA_RV, s.turn, 0))
        s.players.p1.trashCards = [MAIKA_OLD]
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.hand = []
        s.phase = "end"
        fireStepTriggers(s, "end")
        assert(s.players.p1.hand.includes(MAIKA_RV) && s.players.p1.hand.includes(MAIKA_OLD), "Q25638: 旧版と新版の両方が手札に戻る")
    }
    {
        // e2 動かない（トラッシュにソウルコアが無い）
        const s = game("maika-neg-nosoul")
        s.players.p1.field.magics.push(createInstance(MAIKA_RV, s.turn, 0))
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p1.hand = []
        s.phase = "end"
        fireStepTriggers(s, "end")
        assert(s.players.p1.hand.length === 0 && s.players.p1.field.magics.length === 1, "ソウルコアがトラッシュに無ければ戻らない")
    }
    {
        // e3 フラッシュ：BP0で破壊＋1ドロー＋フィールド配置／BP0にならないときはドローせずフィールド配置（Q25641）
        const s1 = game("maika-e3-zero")
        const low = put(s1, "p2", CHIRYU, 1) // BP1000 -> -3000で0
        s1.players.p1.hand = [MAIKA_RV]
        s1.phase = "main"
        handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(!s1.players.p2.field.spirits.includes(low), "BP0になった相手スピリットを破壊")
        assert(s1.players.p1.hand.length === 1, "BP0破壊で1枚ドロー")
        assert(s1.players.p1.field.magics.some((m) => m.cardId === MAIKA_RV), "使用後に自分のフィールドに置かれる")

        const s2 = game("maika-e3-nonzero")
        const high = put(s2, "p2", COST8_SUMMON, 1) // BP5000 -> -3000で2000
        s2.players.p1.hand = [MAIKA_RV]
        s2.phase = "main"
        handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s2.players.p2.field.spirits.includes(high), "BP0にならなければ破壊されない")
        assert(s2.players.p1.hand.length === 0, "Q25641: BP0にならなければドローできない")
        assert(s2.players.p1.field.magics.some((m) => m.cardId === MAIKA_RV), "それでもフィールドに置かれる")
    }
} finally {
    CARD_DB.delete(TEST_ATK_DISCARD)
    CARD_DB.delete(TEST_ATK_DRAW)
    CARD_DB.delete(TEST_OPP_EFF_RET)
    CARD_DB.delete(TEST_MUMA_SP)
    CARD_DB.delete(TEST_YOJA_SP)
    CARD_DB.delete(TEST_KENJU_SP)
}

console.log("すべてのチェックに合格しました 🎉（part2128）")
