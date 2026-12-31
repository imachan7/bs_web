// smoke パート2392（SD5558 u07：F5558-5・F5558-6・F5558-13 と SD56-RV004・SD56-RV005・SD57-RV001・SD57-X01）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    effectiveCost,
    fireStepTriggers,
    getCard,
    giveBp,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { instColors } from "../../shared/rules/level"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const RV004 = "SD56-RV004" // 皇牙獣キンタローグ・ベアー（赤・コスト6・起幻/覇皇/皇獣・Lv1:1/6000 Lv2:3/8000 Lv3:5/13000）
const RV005 = "SD56-RV005" // キジ・トリア（白・コスト3・雄将/機獣・Lv1:1/2000 Lv2:2/5000）
const RV001 = "SD57-RV001" // 天魔王ゴッド・ゼクス -零ノ型-（紫・コスト4・天魔王・Lv1:1/3000）
const X01 = "SD57-X01" // クィーン・お市（紫/白・コスト7・起幻/機巧/魔影・Lv1:1/6000 Lv2:2/8000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・Lv1:1/1000）
const GW_APOLLON = "BS44-X07" // 創界神アポローン（創界神/オリン・起幻なし）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（創界神/エジット・起幻なし）
const GW_ALEX = "SD58-CP01" // プロデューサーアレックス（創界神・起幻なし）
const NEXUS_HAOU = "SD56-RV006" // 英雄皇の神剣（通常ネクサス・覇皇）
const SIX_SPIRIT = "BS34-XX02" // 天魔王ゴッド・ゼクス -破ノ型-（6色スピリット）
const SIX_GW = "BS45-CP02" // 一番星のレイ（6色創界神ネクサス）

console.log("=== 前提: 既存カードの機械確認 ===")
{
    assert(getCard(RV004).name === "皇牙獣キンタローグ・ベアー", "RV004確認")
    assert(getCard(RV005).name === "キジ・トリア", "RV005確認")
    assert(getCard(RV001).name === "天魔王ゴッド・ゼクス -零ノ型-", "RV001確認")
    assert(getCard(X01).name === "クィーン・お市", "X01確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLA確認")
    assert(getCard(GW_APOLLON).family.includes("創界神") && !getCard(GW_APOLLON).family.includes("起幻"), "GW_APOLLON確認")
    assert(getCard(GW_OSIRIS).family.includes("創界神") && !getCard(GW_OSIRIS).family.includes("起幻"), "GW_OSIRIS確認")
    assert(getCard(GW_ALEX).family.includes("創界神") && !getCard(GW_ALEX).family.includes("起幻"), "GW_ALEX確認")
    assert(getCard(NEXUS_HAOU).type === "nexus" && !getCard(NEXUS_HAOU).family.includes("創界神") && getCard(NEXUS_HAOU).family.includes("覇皇"), "NEXUS_HAOU確認")
    assert(getCard(SIX_SPIRIT).type === "spirit" && getCard(SIX_SPIRIT).colors.length === 6, "SIX_SPIRIT確認")
    assert(getCard(SIX_GW).family.includes("創界神") && getCard(SIX_GW).colors.length === 6, "SIX_GW確認")
}

// 系統：「起幻」／「覇皇」／「雄将」を持つ創界神ネクサスは他担当ユニットのため、最小限のテスト用創界神ネクサスを仮登録する
const TEST_GW_KIGEN = "TEST-P2392-GW-KIGEN"
const TEST_GW_HAOU = "TEST-P2392-GW-HAOU"
const TEST_GW_YUSHO = "TEST-P2392-GW-YUSHO"

const baseGw = getCard(GW_APOLLON)
const TEMP_CARDS: CardData[] = [
    {
        ...baseGw,
        cardId: TEST_GW_KIGEN,
        name: "テスト起幻創界神",
        colors: ["red"],
        family: ["創界神", "起幻"],
        effect: "",
        effects: [],
    },
    {
        ...baseGw,
        cardId: TEST_GW_HAOU,
        name: "テスト覇皇創界神",
        colors: ["red"],
        family: ["創界神", "覇皇", "起幻"],
        effect: "",
        effects: [],
    },
    {
        ...baseGw,
        cardId: TEST_GW_YUSHO,
        name: "テスト雄将創界神",
        colors: ["white"],
        family: ["創界神", "雄将"],
        effect: "",
        effects: [],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function game(name: string): GameState {
    const s = createGame(name, { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.burst = null
    s.players.p1.burstSet = false
    s.players.p2.burst = null
    s.players.p2.burstSet = false
    s.interactiveTargets = false
    return s
}

function chooseOption(s: GameState, pid: PlayerId, matcher: (opt: string) => boolean, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === pid && pc.kind === "option", `${label}: option待ちが出ている`)
    const opt = (pc!.options ?? []).find(matcher)
    assert(opt !== undefined, `${label}: 選択肢が見つかる（実=${JSON.stringify(pc!.options)}）`)
    const err = act(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `${label}: 選択が通る（err=${err}）`)
}

try {
    console.log("=== 1. SD56-RV004-e1（F5558-5）: 起幻を持たない相手の創界神ネクサス2つ破壊＋ドロー＋無償召喚 ===")
    {
        const s = game("rv004-gw2")
        s.interactiveTargets = true
        s.turnPlayer = "p2"
        s.phase = "main"
        placeBurst(s, "p1", RV004)
        putOnField(s, "p2", GW_APOLLON, 2)
        putOnField(s, "p2", GW_OSIRIS, 2)
        putOnField(s, "p2", TEST_GW_KIGEN, 2)
        s.players.p2.hand = [RV001]
        const p1HandBefore = s.players.p1.hand.length

        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2が召喚時効果持ちスピリットを召喚")
        // バースト発動確認
        chooseOption(s, "p1", (o) => o.includes("発動"), "RV004バースト発動")
        // モード選択：創界神ネクサス2つ破壊
        chooseOption(s, "p1", (o) => o.includes("創界神ネクサス"), "創界神ネクサス破壊モード")
        // 効果召喚のコア置き待ちがあれば答える
        answerCoreLevel(s, "p1")

        assert(s.pendingChoice === null, "pendingChoiceが残っていない")
        // 起幻を持たない2つが破壊され、起幻を持つ創界神ネクサスは残る
        assert(s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.grandwalkers[0]!.cardId === TEST_GW_KIGEN, "起幻持ち創界神だけが残る")
        assert(s.players.p2.trashCards.includes(GW_APOLLON) && s.players.p2.trashCards.includes(GW_OSIRIS), "起幻なしの創界神2つがトラッシュにある")
        assert(s.players.p1.hand.length === p1HandBefore + 1, "1枚ドローしている")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RV004), "効果発揮後にRV004が無償召喚される")
    }

    console.log("=== 2. SD56-RV004-e1（F5558-5）: インタラクティブ選択で3つから2つ選ぶ（起幻は候補に出ない） ===")
    {
        const s = game("rv004-interactive")
        s.interactiveTargets = true
        s.turnPlayer = "p2"
        s.phase = "main"
        placeBurst(s, "p1", RV004)
        const g1 = putOnField(s, "p2", GW_APOLLON, 1)
        const g2 = putOnField(s, "p2", GW_OSIRIS, 1)
        const g3 = putOnField(s, "p2", GW_ALEX, 1)
        const gk = putOnField(s, "p2", TEST_GW_KIGEN, 1)
        s.players.p2.hand = [RV001]

        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2召喚")
        chooseOption(s, "p1", (o) => o.includes("発動"), "バースト発動")
        chooseOption(s, "p1", (o) => o.includes("創界神ネクサス"), "創界神モード")

        // 1つ目選択：候補は起幻なしの3つだけ
        const pc1 = s.pendingChoice
        assert(pc1 !== null && pc1.kind === "target" && pc1.pid === "p1", "1つ目の対象選択が出ている")
        assert(pc1!.candidates.length === 3, `候補は3つ（実=${pc1!.candidates.length}）`)
        assert(!pc1!.candidates.includes(gk.instanceId), "起幻持ち創界神は候補に含まれない")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId }) === null, "1つ目にアポローンを選ぶ")

        // 2つ目選択：残りの2つ
        const pc2 = s.pendingChoice
        assert(pc2 !== null && pc2.kind === "target" && pc2.pid === "p1", "2つ目の対象選択が出ている")
        assert(pc2!.candidates.length === 2 && !pc2!.candidates.includes(g1.instanceId), "残り2つが候補に出る")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: g3.instanceId }) === null, "2つ目にアレックスを選ぶ")

        answerCoreLevel(s, "p1")
        assert(s.pendingChoice === null, "完了後に待ちなし")
        const remainIds = s.players.p2.field.grandwalkers.map((g) => g.instanceId)
        assert(remainIds.includes(g2.instanceId) && remainIds.includes(gk.instanceId) && remainIds.length === 2, "選ばなかったオシリスと起幻持ちだけ残る")
        assert(s.players.p2.trashCards.includes(GW_APOLLON) && s.players.p2.trashCards.includes(GW_ALEX), "選んだ2つが破壊された")
    }

    console.log("=== 3. SD56-RV004-e1: 候補が1つしかない側を選んでも1つ破壊して進む（CONFIRMED_RULES 111） ===")
    {
        const s = game("rv004-partial")
        s.interactiveTargets = true
        s.turnPlayer = "p2"
        s.phase = "main"
        placeBurst(s, "p1", RV004)
        putOnField(s, "p2", GW_APOLLON, 1)
        putOnField(s, "p2", TEST_GW_KIGEN, 1)
        s.players.p2.hand = [RV001]
        const p1HandBefore = s.players.p1.hand.length

        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2召喚")
        chooseOption(s, "p1", (o) => o.includes("発動"), "バースト発動")
        chooseOption(s, "p1", (o) => o.includes("創界神ネクサス"), "候補1つでも創界神モードを選べる")
        answerCoreLevel(s, "p1")

        assert(s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.grandwalkers[0]!.cardId === TEST_GW_KIGEN, "1つだけ破壊し起幻は残る")
        assert(s.players.p1.hand.length === p1HandBefore + 1, "ドローも進む")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RV004), "無償召喚も進む")
    }

    console.log("=== 4. SD56-RV004-e1: スピリット2体破壊モード ===")
    {
        const s = game("rv004-spirit-mode")
        s.interactiveTargets = true
        s.turnPlayer = "p2"
        s.phase = "main"
        placeBurst(s, "p1", RV004)
        const low1 = putOnField(s, "p2", VANILLA, 1)
        const high = putOnField(s, "p2", VANILLA, 1)
        giveBp(s, high, 12000) // BP13000 > 10000
        s.players.p2.hand = [RV001] // 召喚時 BP3000 <= 10000

        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2召喚")
        chooseOption(s, "p1", (o) => o.includes("発動"), "バースト発動")
        chooseOption(s, "p1", (o) => o.includes("BP10000以下"), "スピリット破壊モード")
        answerCoreLevel(s, "p1")

        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low1.instanceId), "BP10000以下が破壊された")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "BP13000は残る")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RV004), "RV004が召喚される")
    }

    console.log("=== 5. SD56-RV004-e2: Lv2-3 覇皇/雄将アタック時、そのBP以下の相手スピリット1体破壊 ===")
    {
        const s = game("rv004-e2")
        s.turnPlayer = "p1"
        s.phase = "attack"
        const bear = putOnField(s, "p1", RV004, 3) // Lv2: BP8000, 覇皇
        const nonHaou = putOnField(s, "p1", VANILLA, 1) // 地竜（対象外）
        const foeLow = putOnField(s, "p2", VANILLA, 1)
        giveBp(s, foeLow, 5000) // BP6000 <= 8000
        const foeHigh = putOnField(s, "p2", VANILLA, 1)
        giveBp(s, foeHigh, 11000) // BP12000 > 8000

        // 対象外系統のアタックでは発揮しない
        assert(handleAction(s, "p1", { type: "attack", instanceId: nonHaou.instanceId }) === null, "非覇皇アタック")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === foeLow.instanceId), "非覇皇アタックでは破壊されない")
        // バトルを終わらせる（ブロックしない）
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ブロックなし（ライフ受け）")

        // 覇皇スピリットのアタックでBP8000以下を1体破壊
        assert(handleAction(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "覇皇アタック")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === foeLow.instanceId), "BP6000が破壊された")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === foeHigh.instanceId), "BP12000は残る")
    }

    console.log("=== 6. SD56-RV005-e1/e2a/e2b（F5558-6）: 赤扱い・バーストセット中のスピリット/創界神耐性 ===")
    {
        const s = game("rv005-resist")
        const kiji = putOnField(s, "p1", RV005, 1) // Lv1: 雄将・白/赤
        const bear = putOnField(s, "p1", RV004, 1) // 覇皇スピリット
        const vanilla = putOnField(s, "p1", VANILLA, 1) // 対象外スピリット
        const gwHaou = putOnField(s, "p1", TEST_GW_HAOU, 2) // 覇皇創界神
        const gwYusho = putOnField(s, "p1", TEST_GW_YUSHO, 2) // 雄将創界神
        const gwOther = putOnField(s, "p1", GW_APOLLON, 2) // 対象外創界神
        const normalNexus = putOnField(s, "p1", NEXUS_HAOU, 1) // 覇皇の通常ネクサス（対象外）
        const oppSource = putOnField(s, "p2", RV001, 1)

        // e1: 色は白と赤の両方
        const colors = instColors(kiji)
        assert(colors.includes("white") && colors.includes("red"), `キジ・トリアは白/赤（実=${colors.join(",")}）`)

        const resisted = (target: typeof bear, sourceType: "spirit" | "nexus" | "magic") =>
            boardResistanceAgainst(s, "p1", target, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType }) !== null

        // バースト未セットの間は耐性が付かない
        assert(!resisted(bear, "spirit"), "バースト未セット時はスピリットに耐性なし")
        assert(!resisted(gwHaou, "spirit"), "バースト未セット時は創界神に耐性なし")
        assert(!resisted(gwHaou, "nexus"), "バースト未セット時はネクサス効果への耐性なし")

        // バーストをセットしている間
        placeBurst(s, "p1", RV004)
        refreshLevelAsOverrides(s)

        // 動く：覇皇/雄将のスピリット＆創界神ネクサスに相手のスピリット/ネクサス効果への耐性
        assert(resisted(bear, "spirit"), "覇皇スピリットは相手スピリット効果を受けない")
        assert(resisted(kiji, "nexus"), "雄将スピリットは相手ネクサス効果を受けない")
        assert(resisted(gwHaou, "spirit"), "覇皇創界神は相手スピリット効果を受けない")
        assert(resisted(gwHaou, "nexus"), "覇皇創界神は相手ネクサス効果を受けない")
        assert(resisted(gwYusho, "spirit"), "雄将創界神は相手スピリット効果を受けない")

        // 動かない：対象外系統・通常ネクサス・マジック効果には付かない
        assert(!resisted(vanilla, "spirit"), "非覇皇/雄将スピリットには付かない")
        assert(!resisted(gwOther, "spirit"), "非覇皇/雄将創界神には付かない")
        assert(!resisted(normalNexus, "spirit"), "覇皇の通常ネクサスには付かない")
        assert(!resisted(gwHaou, "magic"), "相手マジック効果への耐性は付かない")

        // 実際に相手スピリットの destroyGrandwalker で雄将創界神は破壊されず、対象外創界神だけ破壊される
        resolveAction(s, "p2", oppSource, {
            type: "destroyGrandwalker",
            side: "opponent",
            count: 2,
            filter: { familyExclude: "起幻" },
        })
        assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === gwYusho.instanceId), "雄将創界神は耐性で破壊されない")
        assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === gwOther.instanceId), "対象外創界神は破壊される")

        // バーストを外すと雄将創界神も破壊されるようになる
        s.players.p1.burst = null
        s.players.p1.burstSet = false
        refreshLevelAsOverrides(s)
        resolveAction(s, "p2", oppSource, {
            type: "destroyGrandwalker",
            side: "opponent",
            count: 1,
            filter: { familyExclude: "起幻" },
        })
        assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === gwYusho.instanceId), "バースト解除後は雄将創界神も破壊される")
    }

    console.log("=== 7. SD56-RV005-e3: Lv2相手アタックステップ開始時（Q17246 公開して手札に戻す／手札からセット） ===")
    {
        const s = game("rv005-e3")
        s.interactiveTargets = true
        putOnField(s, "p1", RV005, 2) // Lv2
        placeBurst(s, "p1", RV004)
        s.turnPlayer = "p2"
        s.phase = "attack"
        const logBefore = s.log.length

        // 動く：相手アタックステップ開始時、バーストをオープンして手札に戻す（Q17246）
        fireStepTriggers(s, "attack")
        chooseOption(s, "p1", (o) => o.includes("発動") || o.includes("発揮"), "e3任意発揮")
        chooseOption(s, "p1", (o) => o.includes("手札に戻す"), "バースト手札戻しモード")
        assert(s.players.p1.burst === null, "バーストが空になった")
        assert(s.players.p1.hand.includes(RV004), "バーストカードが手札に戻った")
        const addedLog = s.log.slice(logBefore).join("\n")
        assert(addedLog.includes("皇牙獣キンタローグ・ベアー"), `Q17246: 戻したバーストのカード名が公開ログに残る（log=${addedLog}）`)

        // 動く：もう1回、手札からバーストをセットするモード
        fireStepTriggers(s, "attack")
        chooseOption(s, "p1", (o) => o.includes("発動") || o.includes("発揮"), "e3任意発揮2")
        chooseOption(s, "p1", (o) => o.includes("セットする"), "手札からセットモード")
        if (s.pendingChoice !== null && s.pendingChoice.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札のバーストを選んでセット")
        }
        assert(s.players.p1.burst === RV004 && s.players.p1.burstSet, "手札のバーストがセットされた")

        // 動かない：自分のアタックステップ開始時では発揮しない
        s.turnPlayer = "p1"
        fireStepTriggers(s, "attack")
        assert(s.pendingChoice === null, "自分のアタックステップ開始時では発揮しない")
    }

    console.log("=== 8. SD57-RV001-e1（F5558-5・Q17263/Q17264/Q17265）: 召喚時ドロー＋六天連鎖《シンボル3色》で創界神1つ破壊 ===")
    {
        // 動く：シンボル3色（赤＋白＋召喚した自身の紫）で起幻でない創界神1つを破壊
        const s = game("rv001-3colors")
        putOnField(s, "p1", VANILLA, 1) // 赤
        putOnField(s, "p1", RV005, 1) // 白（赤扱いだが1シンボル1色なので白として数え、赤・白・紫の3色）
        putOnField(s, "p2", GW_APOLLON, 2) // 起幻なし
        putOnField(s, "p2", TEST_GW_KIGEN, 2) // 起幻あり
        s.players.p1.hand = [RV001]
        const handBefore = s.players.p1.hand.length

        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV001召喚")
        assert(s.players.p1.hand.length === handBefore, "1枚使って1枚ドローで手札枚数維持")
        assert(s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.grandwalkers[0]!.cardId === TEST_GW_KIGEN, "起幻なしのアポローンが破壊され起幻持ちは残る")

        // 動かない：シンボル2色（RV005 1体＝白/赤どちらでも1色 Q17265 ＋ RV001＝紫）＋色のない神シンボル（Q17264）では破壊しない
        const s2 = game("rv001-2colors")
        putOnField(s2, "p1", RV005, 1) // 白/赤の1シンボル＝1色（Q17265）
        putOnField(s2, "p1", TEST_GW_KIGEN, 1) // 色のない神シンボル＝数えない（Q17264）
        putOnField(s2, "p2", GW_OSIRIS, 2)
        s2.players.p1.hand = [RV001]
        const handBefore2 = s2.players.p1.hand.length

        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "RV001召喚（2色）")
        assert(s2.players.p1.hand.length === handBefore2, "2色でもドローは発揮する")
        assert(s2.players.p2.field.grandwalkers.length === 1 && s2.players.p2.field.grandwalkers[0]!.cardId === GW_OSIRIS, "シンボル2色では破壊しない")
    }

    console.log("=== 9. SD57-X01-e1（F5558-13）: 6色スピリット/ネクサスがあるときフラッシュで2コスト召喚 ===")
    {
        // 動く：自分の6色創界神ネクサスがあるとき、相手アタックステップのフラッシュで2コスト支払って召喚（軽減なし）
        const s = game("x01-flash-gw")
        putOnField(s, "p1", SIX_GW, 1) // 6色創界神ネクサス
        putOnField(s, "p1", RV001, 1) // 紫シンボル（軽減に使われないことの確認用）
        putOnField(s, "p1", RV005, 1) // 白シンボル（同上）
        s.players.p1.hand = [X01]
        s.players.p1.reserve = 5
        const oppAtk = putOnField(s, "p2", VANILLA, 3)
        s.turnPlayer = "p2"
        s.phase = "attack"
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック宣言")

        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "SD57-X01-e1" } })
        assert(err === null, `6色創界神ネクサスありでフラッシュ召喚が通る（err=${err}）`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === X01), "X01が召喚された")
        // 支払い2コスト＋Lv1コア1個＝合計3コア消費（軽減シンボルがあっても2コスト固定）
        assert(s.players.p1.reserve === 2, `固定2コスト＋Lv1コア1個でリザーブ5→2（実=${s.players.p1.reserve}）`)
        // 召喚時効果（X01-e2a）も同時確認：相手フィールドのコア2個がリザーブへ、自身は無色化、シンボル色は軽減に残る（Q17272）
        const x01Inst = s.players.p1.field.spirits.find((sp) => sp.cardId === X01)!
        assert(instColors(x01Inst).length === 0, "X01-e2a: 召喚時効果でこのターンの間無色になる")
        assert(oppAtk.cores === 1, `X01-e2a: 相手フィールドのコア2個がリザーブへ（3→${oppAtk.cores}）`)
        // Q17272: 無色でもシンボルは紫のままなので紫軽減に使える
        const sQ = game("x01-q17272")
        sQ.players.p1.hand = [X01]
        sQ.players.p1.reserve = 10
        assert(handleAction(sQ, "p1", { type: "summon", handIndex: 0 }) === null, "X01通常召喚")
        const x01Q = sQ.players.p1.field.spirits.find((sp) => sp.cardId === X01)!
        assert(instColors(x01Q).length === 0, "無色化されている")
        // RV001はコスト4・軽減赤/紫/白 → X01の紫シンボル1つでコスト3に軽減される
        assert(effectiveCost(sQ, "p1", getCard(RV001)) === 3, `Q17272: 無色化しても紫シンボルで軽減できる（実=${effectiveCost(sQ, "p1", getCard(RV001))}）`)

        // 動く：自分の6色スピリットがあるとき、自分のアタックステップでもフラッシュ召喚できる
        const sSp = game("x01-flash-sp")
        const sixSp = putOnField(sSp, "p1", SIX_SPIRIT, 1)
        sSp.players.p1.hand = [X01]
        sSp.players.p1.reserve = 5
        sSp.turnPlayer = "p1"
        sSp.phase = "attack"
        assert(handleAction(sSp, "p1", { type: "attack", instanceId: sixSp.instanceId }) === null, "p1アタック宣言")
        assert(handleAction(sSp, "p2", { type: "pass" }) === null, "p2フラッシュパス")
        const errSp = handleAction(sSp, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "SD57-X01-e1" } })
        assert(errSp === null, `6色スピリットありで自分アタックステップのフラッシュ召喚が通る（err=${errSp}）`)

        // 動かない：6色のスピリット/ネクサスが無いときはフラッシュ召喚できない
        const sNo = game("x01-flash-no")
        putOnField(sNo, "p1", VANILLA, 1)
        putOnField(sNo, "p1", RV001, 1)
        putOnField(sNo, "p1", RV005, 1)
        sNo.players.p1.hand = [X01]
        sNo.players.p1.reserve = 5
        const oppAtk2 = putOnField(sNo, "p2", VANILLA, 1)
        sNo.turnPlayer = "p2"
        sNo.phase = "attack"
        assert(handleAction(sNo, "p2", { type: "attack", instanceId: oppAtk2.instanceId }) === null, "p2アタック宣言")
        const errNo = handleAction(sNo, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "SD57-X01-e1" } })
        assert(errNo !== null, "6色スピリット/ネクサスが無ければフラッシュ召喚できない")
    }

    console.log("=== 10. SD57-X01-e2b: アタック時にも無色化＋相手フィールドコア2個をリザーブ（創界神コアは含まない） ===")
    {
        const s = game("x01-attack")
        const x01 = putOnField(s, "p1", X01, 1)
        const foeSp = putOnField(s, "p2", VANILLA, 3)
        const foeGw = putOnField(s, "p2", GW_APOLLON, 3)
        s.turnPlayer = "p1"
        s.phase = "attack"

        assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック宣言")
        assert(instColors(x01).length === 0, "X01-e2b: アタック時に無色になる")
        assert(foeSp.cores === 1, `X01-e2b: 相手スピリットからコア2個をリザーブへ（3→${foeSp.cores}）`)
        assert(foeGw.cores === 3, "創界神ネクサスのコアは含まない")
    }

    console.log("=== 11. SD57-X01-e3（Q17273）: Lv2-3相手によって離れるとき、トラッシュの6色スピリット1枚を無償召喚 ===")
    {
        // 動く：Lv2で相手の効果によって破壊されたとき、トラッシュの6色スピリットを無償召喚
        const s = game("x01-leave-opp")
        s.interactiveTargets = true
        const x01 = putOnField(s, "p1", X01, 2) // Lv2
        const oppSrc = putOnField(s, "p2", VANILLA, 1)
        s.players.p1.trashCards = [SIX_SPIRIT, VANILLA]
        resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, x01.instanceId)
        chooseOption(s, "p1", (o) => o.includes("発動") || o.includes("発揮") || o.includes("召喚"), "X01-e3任意発揮")
        answerCoreLevel(s, "p1")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SIX_SPIRIT), "トラッシュの6色スピリットが無償召喚された")
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "非6色スピリットは召喚されない")

        // 動かない：自分の効果で離れたときは発揮しない
        const sSelf = game("x01-leave-self")
        const x01Self = putOnField(sSelf, "p1", X01, 2) // Lv2
        sSelf.players.p1.trashCards = [SIX_SPIRIT]
        resolveAction(sSelf, "p1", x01Self, { type: "destroy", side: "own", count: 1 }, x01Self.instanceId)
        assert(sSelf.pendingChoice === null && !sSelf.players.p1.field.spirits.some((sp) => sp.cardId === SIX_SPIRIT), "自分の効果で離れたときは発揮しない")

        // 動かない：Lv1では発揮しない
        const sLv1 = game("x01-leave-lv1")
        const x01Lv1 = putOnField(sLv1, "p1", X01, 1) // Lv1
        const oppSrcLv1 = putOnField(sLv1, "p2", VANILLA, 1)
        sLv1.players.p1.trashCards = [SIX_SPIRIT]
        resolveAction(sLv1, "p2", oppSrcLv1, { type: "destroy", count: 1 }, x01Lv1.instanceId)
        assert(sLv1.pendingChoice === null && !sLv1.players.p1.field.spirits.some((sp) => sp.cardId === SIX_SPIRIT), "Lv1では発揮しない")
    }
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}

console.log("part2392 OK")
