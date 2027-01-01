// smoke パート2215（BS49-080・086・XX02：合体アタック時コスト+2・神技禁止・WSB-13神技/転神コア増・WSB-14白マジック/アクセル全無効。WAVE1_SAGA_BS49_PLAN / PARTS）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardData, CardInstance, GameState, PlayerId } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { handAbilityEffectiveCost } from "../../shared/cost"
import { cardHasFamily } from "../../shared/rules"
import { grandwalkerSkillBlockedFor, grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { grandwalkerSkills } from "../../shared/rules/activation"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const C080 = "BS49-080" // 儀式霊刃ダルクリス（紫・神話ブレイヴ・コスト4）
const C086 = "BS49-086" // アレスの甲殻神殿（緑・ネクサス・コスト4）
const CXX02 = "BS49-XX02" // 創界神グレン（赤・創界神ネクサス・コスト3）

const DOLL_SP = "BS49-022" // 白姫ドール†アルディラ†（紫・コスト6・ドール含む）
const GW_HERA = "BS46-X10" // 創界神ヘラ（紫1色・オリン・創界神）
const GW_BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（赤・【転神：2】・【神技：3】）
const GW_ZEUS = "BS46-X09" // 創界神ゼウス（赤・【神技：3/5】・Q22989）
const GW_HORUS = "BS47-X07" // 創界神ホルス（緑・【神技：4】＋Lv2【神域】で【神技：1】・Q22990）
const SAGA_RED = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤1色・神話ブレイヴ）
const KAKUJIN_SP = "BS49-029" // ゴッドシーカー 天騎士オールリィチ（緑・殻人）
const KORYU_SP = "BS48-008" // 円斬龍マ・クラム -人態-（赤・コスト5・古竜）
const HAND_IMMUNE_NX = "BS12-067" // 秩序龍の居城等（白・手札耐性・Q20678）
const FIREWALL = "SD10-015" // ファイアーウォール（赤マジック・バトル終了時アタックステップ終了）
const ZEKOU = "SD06-016" // 絶甲氷盾（白マジック・バトル終了時アタックステップ終了）
const HAKUSHO = "BS33-079" // 白晶防壁（白マジック・このターンの間ライフ減少1まで）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト用カード登録（創界神アレス BS49-X08 は未収録のため同名カードを立てる）
const T_ARES = "ZTEST2215-ARES"
const T_NON_DOLL = "ZTEST2215-NON-DOLL"
const T_W_ACCEL = "ZTEST2215-W-ACCEL"
const T_W_MAGIC_BATTLE = "ZTEST2215-W-MAGIC-BATTLE"
const T_W_MAGIC_BEND = "ZTEST2215-W-MAGIC-BEND"
const T_R_MAGIC_TURN = "ZTEST2215-R-MAGIC-TURN"
const T_GW_GREEN = "ZTEST2215-GW-GREEN"
const T_BIG_SP = "ZTEST2215-BIG-SP"

registerCard({
    cardId: T_ARES,
    name: "創界神アレス",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [{ cardType: "spirit" }], limit: null }, coreLimit: null,
    colors: ["green"],
    cost: 3,
    reduction: ["green"],
    family: ["創界神", "オリン"],
    levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 3, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_NON_DOLL,
    name: "テスト紫コスト6",
    type: "spirit",
    colors: ["purple"],
    cost: 6,
    reduction: [],
    family: ["呪鬼"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_W_ACCEL,
    name: "テスト白アクセル",
    type: "spirit",
    colors: ["white"],
    cost: 6,
    reduction: [],
    family: ["機獣"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["white"],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_W_ACCEL}-e1`,
            kind: "handActivated",
            timing: "flash",
            keyword: "accel",
            cost: { pay: 4, reduction: [] },
            action: {
                type: "sequence",
                actions: [
                    { type: "timedEffect", duration: "battle", all: true, side: "own", content: [{ type: "bp", amount: 5000 }] },
                    { type: "settleDerived" },
                    { type: "redirectUsedMagic", to: "tegamoto" },
                ],
            },
        },
    ],
})

registerCard({
    cardId: T_W_MAGIC_BATTLE,
    name: "テスト白バトルマジック",
    type: "magic",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_W_MAGIC_BATTLE}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "timedEffect", duration: "battle", all: true, side: "own", content: [{ type: "bp", amount: 3000 }] },
        },
    ],
})

registerCard({
    cardId: T_W_MAGIC_BEND,
    name: "テスト白バトル終了時マジック",
    type: "magic",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_W_MAGIC_BEND}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "atBattleEnd", requireSelfEntryActive: false, action: { type: "draw", count: 1 } },
        },
    ],
})

registerCard({
    cardId: T_R_MAGIC_TURN,
    name: "テスト赤ターンマジック",
    type: "magic",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_R_MAGIC_TURN}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "timedEffect", duration: "turn", all: true, side: "own", content: [{ type: "bp", amount: 3000 }] },
        },
    ],
})

registerCard({
    cardId: T_GW_GREEN,
    name: "テスト緑創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [{ cardType: "spirit" }], limit: null }, coreLimit: null,
    colors: ["green"],
    cost: 3,
    reduction: ["green"],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 3, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_GW_GREEN}-e1`,
            kind: "activated",
            keyword: "tenshin",
            timing: "flash",
            phaseTurn: { phase: "attack", turn: "own" },
            levels: [1, 2],
            action: {
                type: "pay",
                cost: { type: "grandwalkerCores", count: 2 },
                then: { type: "tenshin", bp: 3000, until: "turn" },
            },
        },
    ],
})

registerCard({
    cardId: T_BIG_SP,
    name: "テストBP8000",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["地竜", "創造"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C080).name === "儀式霊刃ダルクリス" && getCard(C080).type === "brave" && getCard(C080).braveKind === "saga", "C080は神話ブレイヴ")
    assert(getCard(C086).name === "アレスの甲殻神殿" && getCard(C086).type === "nexus", "C086はネクサス")
    assert(getCard(CXX02).name === "創界神グレン" && getCard(CXX02).nexusKind === "grandwalker", "CXX02は創界神ネクサス")
    assert(getCard(DOLL_SP).name.includes("ドール") && getCard(DOLL_SP).cost >= 5, "DOLL_SPはコスト5以上のドール")
    assert(getCard(GW_ZEUS).name === "創界神ゼウス" && getCard(GW_HORUS).name === "創界神ホルス", "ゼウス・ホルス確認")
    assert(getCard(GW_BRAHMA).name === "創造の創界神ブラフマー" && getCard(GW_HERA).name === "創界神ヘラ", "ブラフマー・ヘラ確認")
    assert(getCard(KAKUJIN_SP).family.includes("殻人") && getCard(KORYU_SP).family.includes("古竜"), "殻人・古竜確認")
    assert(getCard(ZEKOU).colors.includes("white") && getCard(HAKUSHO).colors.includes("white"), "白マジック確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. BS49-080-e1: ドール合体アタック中のみ相手白マジック/アクセル+2（Q20678含む） ===")
{
    const s = game("c080-e1")
    const doll = putSpirit(s, "p1", DOLL_SP, 1)
    attachBrave(s, "p1", doll, C080)
    const wMagic = getCard(ZEKOU) // cost 4
    const wAccel = getCard(T_W_ACCEL) // accel cost 4

    // アタック前は増えない
    const tegamotoCost = (st: GameState) => effectiveCost(st, "p2", wMagic, false, [], false, false, false, "tegamoto")
    assert(effectiveCost(s, "p2", wMagic) === 4, "アタック前は白マジック+2なし")
    assert(handAbilityEffectiveCost(s, "p2", 4, [], wAccel, "hand", "accel") === 4, "アタック前は白アクセル+2なし")

    // アタック中は手札・手元ともに+2
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: doll.instanceId }) === null, "ドールでアタック")
    assert(effectiveCost(s, "p2", wMagic) === 6, "ドール合体アタック中は相手手札の白マジック+2")
    assert(tegamotoCost(s) === 6, "ドール合体アタック中は相手手元の白マジック+2")
    assert(handAbilityEffectiveCost(s, "p2", 4, [], wAccel, "hand", "accel") === 6, "ドール合体アタック中は相手手札の白アクセル+2")

    // Q20678: 相手の手札が効果を受けない間は手札は+2されない（手元は+2される。BS12-067の白シンボル1個分で絶甲氷盾は1軽減）
    putNexus(s, "p2", HAND_IMMUNE_NX, 0)
    assert(effectiveCost(s, "p2", wMagic) === 3, "Q20678: 手札耐性があれば手札の白マジックは+2されない（4-1=3）")
    assert(handAbilityEffectiveCost(s, "p2", 4, [], wAccel, "hand", "accel") === 4, "Q20678: 手札耐性があれば手札の白アクセルは+2されない")
    assert(tegamotoCost(s) === 5, "Q20678: 手元の白マジックは+2される（6-1=5）")

    // 非ドールの紫コスト6と合体してアタックしても増えない
    const s2 = game("c080-e1-nondoll")
    const nonDoll = putSpirit(s2, "p1", T_NON_DOLL, 1)
    attachBrave(s2, "p1", nonDoll, C080)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "非ドール: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: nonDoll.instanceId }) === null, "非ドールでアタック")
    assert(effectiveCost(s2, "p2", wMagic) === 4, "非ドール合体アタック中は白マジック+2されない")
}

console.log("=== 2. BS49-080-e2: 創界神合体中・相手ターン・コア3個以上で相手の【神技】禁止（【転神】は止めない） ===")
{
    const s = game("c080-e2")
    const hera = putNexus(s, "p1", GW_HERA, 3)
    attachBrave(s, "p1", hera, C080)
    const brahma = putNexus(s, "p2", GW_BRAHMA, 5)
    s.players.p2.hand.push(T_BIG_SP)
    const p1Target = putSpirit(s, "p1", VANILLA, 1)

    // 自分のターン（p1ターン）は止めない
    assert(!grandwalkerSkillBlockedFor(s, "p2"), "自分ターン中は相手の【神技】を止めない")

    // 相手のターン（p2ターン）のアタックステップフラッシュで検証
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.priorityPlayer = "p2"
    const p2Att = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Att.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(grandwalkerSkillBlockedFor(s, "p2"), "相手ターン・コア3個以上で相手の【神技】禁止")
    const skillErr = handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: "BS48-X08-e3" })
    assert(skillErr !== null, "相手の【神技】は起動拒否される")
    // 【転神】は止めない
    const tenshinRes = handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: "BS48-X08-e2" })
    assert(tenshinRes === null, "【転神】は BS49-080-e2 で止められない")
    assert(brahma.tenshin !== undefined, "ブラフマーが【転神】した")

    // コア2個以下なら止めない
    const s2 = game("c080-e2-cores2")
    const hera2 = putNexus(s2, "p1", GW_HERA, 2)
    attachBrave(s2, "p1", hera2, C080)
    const brahma2 = putNexus(s2, "p2", GW_BRAHMA, 5)
    s2.players.p2.hand.push(T_BIG_SP)
    putSpirit(s2, "p1", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.priorityPlayer = "p2"
    const p2Att2 = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: p2Att2.instanceId }) === null, "p2アタック2")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1フラッシュパス2")
    assert(!grandwalkerSkillBlockedFor(s2, "p2"), "コア2個以下なら相手の【神技】を止めない")
    assert(handleAction(s2, "p2", { type: "activateAbility", instanceId: brahma2.instanceId, effectId: "BS48-X08-e3" }) === null, "コア2個以下なら相手の【神技】が通る")
    void p1Target
}

console.log("=== 3. BS49-086-e1・e2: 系統「天渡」＆配置時ボイド+1リザーブ・+1殻人スピリット ===")
{
    const s = game("c086-e1-e2")
    assert(cardHasFamily(s, "p1", getCard(C086), "天渡"), "BS49-086は手札/デッキ/トラッシュでも系統「天渡」を持つ")
    const kakujin = putSpirit(s, "p1", KAKUJIN_SP, 1)
    s.players.p1.hand.push(C086)
    const resBefore = s.players.p1.reserve
    // コスト4（殻人スピリットに緑シンボル1個あるので実効コスト3）を支払って配置→配置時リザーブ+1、殻人スピリット+1
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: s.players.p1.hand.length - 1, cores: 0 }) === null, "BS49-086配置")
    assert(s.players.p1.reserve === resBefore - 3 + 1, `配置時リザーブ+1 (期待:${resBefore - 2}, 実際:${s.players.p1.reserve})`)
    assert(kakujin.cores === 2, `配置時殻人スピリット+1 (実際:${kakujin.cores})`)

    // 殻人スピリットがいない場面（非殻人のみ）
    const s2 = game("c086-e2-nokakujin")
    const nonKakujin = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(C086)
    const res2Before = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: s2.players.p1.hand.length - 1, cores: 0 }) === null, "非殻人のみでBS49-086配置")
    assert(s2.players.p1.reserve === res2Before - 4 + 1, "殻人不在でもリザーブ+1は働く")
    assert(nonKakujin.cores === 1, "非殻人スピリットにはコアが置かれない")
}

console.log("=== 4. BS49-086-e3 (WSB-13): 【神技】/【転神】コア+1・UI/検証/支払い一致・Q22989・Q22990 ===")
{
    // 4a. 赤の創界神ブラフマー：【転神：2】→3、【神技：3】→4
    const s = game("c086-e3-tenshin")
    const shinden = putNexus(s, "p1", C086, 1) // Lv2
    putNexus(s, "p1", T_ARES, 0)
    const brahma = putNexus(s, "p2", GW_BRAHMA, 2) // コア2個（本来なら転神：2が可能）
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.priorityPlayer = "p2"
    const p2Att = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Att.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")

    // 画面ボタン（grandwalkerSkills）・grandwalkerSkillCost・サーバー検証がすべて3で一致
    assert(grandwalkerSkillCost(s, "p2", brahma, 2, [1, 2], undefined, true) === 3, "ブラフマー【転神】コストは3")
    const btns2 = grandwalkerSkills(viewFor(s, { kind: "player", pid: "p2" }), "p2", brahma).filter((b) => b.kind === "tenshin")
    assert(btns2.length === 1 && btns2[0]!.cost === 3 && btns2[0]!.missing === 1, "コア2個時の転神ボタンはcost:3, missing:1")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: "BS48-X08-e2" }) !== null, "コア2個では【転神：2→3】を発動できない")

    // コア3個に増やすと発動でき、3個ボイドに置かれる
    brahma.cores = 3
    const btns3 = grandwalkerSkills(viewFor(s, { kind: "player", pid: "p2" }), "p2", brahma).filter((b) => b.kind === "tenshin")
    assert(btns3.length === 1 && btns3[0]!.cost === 3 && btns3[0]!.missing === 0, "コア3個時の転神ボタンはcost:3, missing:0")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: "BS48-X08-e2" }) === null, "コア3個で【転神：3】発動成功")
    assert(brahma.cores === 0 && brahma.tenshin !== undefined, "3個支払って【転神】成立")

    // 4b. 条件を外す：Lv1（コア0）／アレス不在／緑の創界神は+1されない
    shinden.cores = 0
    refreshLevelAsOverrides(s)
    assert(grandwalkerSkillCost(s, "p2", brahma, 2, [1, 2], undefined, true) === 2, "Lv1では+1されない")
    shinden.cores = 1
    s.players.p1.field.grandwalkers = []
    refreshLevelAsOverrides(s)
    assert(grandwalkerSkillCost(s, "p2", brahma, 2, [1, 2], undefined, true) === 2, "創界神アレス不在では+1されない")
    putNexus(s, "p1", T_ARES, 0)
    const greenGw = putNexus(s, "p2", T_GW_GREEN, 2)
    assert(grandwalkerSkillCost(s, "p2", greenGw, 2, [1, 2], undefined, true) === 2, "緑の創界神は+1されない")

    // 4c. Q22989：BS46-X09 創界神ゼウス【神技：3/5】は 4/6 になると発揮できない
    const sz = game("c086-q22989")
    putNexus(sz, "p1", C086, 1) // Lv2
    const aresZ = putNexus(sz, "p1", T_ARES, 0)
    const zeus = putNexus(sz, "p2", GW_ZEUS, 10)
    putSpirit(sz, "p1", VANILLA, 1) // シンボル1つ（3個モードの対象）
    const sym2Sp = putSpirit(sz, "p1", T_BIG_SP, 1)
    attachBrave(sz, "p1", sym2Sp, SAGA_RED) // シンボル2つ（5個モードの対象）
    sz.turnPlayer = "p2"
    sz.phase = "attack"
    sz.priorityPlayer = "p2"
    const zAtt = putSpirit(sz, "p2", VANILLA, 1)
    assert(handleAction(sz, "p2", { type: "attack", instanceId: zAtt.instanceId }) === null, "ゼウス側アタック")
    assert(handleAction(sz, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sz, "p2", { type: "activateAbility", instanceId: zeus.instanceId, effectId: "BS46-X09-e2" }) !== null, "Q22989: ゼウス【神技：3/5】が4/6になるとどちらも発揮できない")
    // アレスが場にいなければ発揮できる
    sz.players.p1.field.grandwalkers = sz.players.p1.field.grandwalkers.filter((g) => g.instanceId !== aresZ.instanceId)
    refreshLevelAsOverrides(sz)
    assert(handleAction(sz, "p2", { type: "activateAbility", instanceId: zeus.instanceId, effectId: "BS46-X09-e2" }) === null, "アレス不在ならゼウス【神技：3/5】は発揮できる")

    // 4d. Q22990：BS47-X07 創界神ホルス（緑・Lv2はコア6個・【神技：4】＋Lv2【神域】で【神技：1】）
    const sh = game("c086-q22990")
    putNexus(sh, "p1", C086, 1) // Lv2
    putNexus(sh, "p1", T_ARES, 0)
    const horus = putNexus(sh, "p2", GW_HORUS, 6) // Lv2（コア6個）
    sh.turnPlayer = "p2"
    sh.phase = "attack"
    sh.priorityPlayer = "p2"
    // 合体前は緑のみ → +1されず、ホルス自身のLv2【神域】で【神技：1】になる
    assert(grandwalkerSkillCost(sh, "p2", horus, 4, [1, 2]) === 1, "Q22990: 緑単色のホルスは+1されず【神技：1】")
    // 赤の神話ブレイヴと合体すると赤を持つ → +1で【神技：5】になり、Lv2【神域】で【神技：1】にできない
    attachBrave(sh, "p2", horus, SAGA_RED)
    assert(grandwalkerSkillCost(sh, "p2", horus, 4, [1, 2]) === 5, "Q22990: 赤合体ホルスは【神技：5】になり【神技：1】にできない")
    const hAtt = putSpirit(sh, "p2", VANILLA, 1)
    assert(handleAction(sh, "p2", { type: "attack", instanceId: hAtt.instanceId }) === null, "ホルス側アタック")
    assert(handleAction(sh, "p1", { type: "pass" }) === null, "p1パス")
    // Lv2（コア6個）のまま【神技】を起動すると、1個ではなく5個ボイドに置かれる（残り1個）
    assert(handleAction(sh, "p2", { type: "activateAbility", instanceId: horus.instanceId, effectId: "BS47-X07-e2" }) === null, "Q22990: コア6個（Lv2）で【神技：5】発動成功")
    assert(horus.cores === 1, `Q22990: Lv2【神域】で1個にならず5個ボイドに置かれた（残:${horus.cores}）`)
    // コア4個では発動できない
    horus.cores = 4
    refreshLevelAsOverrides(sh)
    assert(handleAction(sh, "p1", { type: "pass" }) === null, "p1パス2")
    assert(handleAction(sh, "p2", { type: "activateAbility", instanceId: horus.instanceId, effectId: "BS47-X07-e2" }) !== null, "Q22990: コア4個では【神技：5】を発動できない")
}

console.log("=== 5. BS49-XX02: 《神託》（スピリット＆神話ブレイヴ）＆【神技：3】 ===")
{
    const s = game("cxx02-oracle-skill")
    const guren = putNexus(s, "p1", CXX02, 0)
    // 古竜・コスト3以上のスピリット召喚で神託+1
    s.players.p1.hand.push(KORYU_SP)
    assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "古竜コスト5召喚")
    assert(guren.cores === 1, `古竜召喚で神託+1 (実際:${guren.cores})`)
    // 神話ブレイヴ召喚でも神託+1
    s.players.p1.hand.push(SAGA_RED)
    assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "神話ブレイヴ召喚")
    assert(guren.cores === 2, `神話ブレイヴ召喚で神託+1 (実際:${guren.cores})`)
    // 非対象（コスト1）の召喚では増えない
    s.players.p1.hand.push(VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "バニラ召喚")
    assert(guren.cores === 2, "非対象召喚では神託が増えない")

    // 【神技：3】モード1：BP6000以下の相手スピリット破壊
    guren.cores = 6
    const oppSmall = putSpirit(s, "p2", VANILLA, 1) // BP1000
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const myAtt = s.players.p1.field.spirits.find((sp) => sp.cardId === KORYU_SP)!
    assert(handleAction(s, "p1", { type: "attack", instanceId: myAtt.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: guren.instanceId, effectId: "BS49-XX02-e1" }) === null, "【神技：3】スピリット破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "BP6000以下の相手スピリットが破壊された")
    assert(guren.cores === 3, "コア3個支払い")

    // 【神技：3】モード2：相手ネクサス破壊（BP6000以下スピリット不在）
    const oppNx = putNexus(s, "p2", C086, 0)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス2")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: guren.instanceId, effectId: "BS49-XX02-e1" }) === null, "【神技：3】ネクサス破壊")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNx.instanceId), "相手ネクサスが破壊された")

    // 対象不在（BP8000スピリットのみ・ネクサスなし）では発動不可
    guren.cores = 3
    putSpirit(s, "p2", T_BIG_SP, 1)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス3")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: guren.instanceId, effectId: "BS49-XX02-e1" }) !== null, "BP6000超のみ・ネクサスなしでは【神技：3】発動不可")
}

console.log("=== 6. BS49-XX02-e2 (WSB-14): 相手白マジック/アクセル全無効（3形態 Q23018・不戻 Q23019・後出し可 Q23020） ===")
{
    const s = game("cxx02-e2-all3")
    s.players.p2.reserve = 30
    s.players.p2.soulCore = { zone: "reserve" }
    const guren = putNexus(s, "p1", CXX02, 3) // Lv2
    putSpirit(s, "p1", DOLL_SP, 1) // 白晶防壁のバウンス受け役（配列先頭に置く）
    const koryu = putSpirit(s, "p1", KORYU_SP, 1) // 古竜（コスト5）
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand.push(T_W_MAGIC_BATTLE)
    s.players.p2.hand.push(T_W_MAGIC_BATTLE, HAKUSHO, ZEKOU, T_W_MAGIC_BEND, T_R_MAGIC_TURN, T_W_ACCEL)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: koryu.instanceId }) === null, "古竜アタック")

    // p2が3形態の白マジック/アクセル＋赤マジックを発揮、p1も自分の白マジックを発揮
    const useHand = (pid: PlayerId, cid: string, paySoulCore = false): void => {
        const idx = s.players[pid].hand.indexOf(cid)
        assert(idx >= 0, `${pid}手札に${cid}あり`)
        const res = cid === T_W_ACCEL
            ? handleAction(s, pid, { type: "useHandAbility", handIndex: idx, effectId: `${T_W_ACCEL}-e1` })
            : handleAction(s, pid, { type: "castMagic", handIndex: idx, ...(paySoulCore ? { paySoulCoreFromReserve: true } : {}) })
        assert(res === null, `${pid}が${cid}を使用成功 (err=${res})`)
    }
    useHand("p2", HAKUSHO, true) // このターンの間 ライフ減少1まで（ソウルコア支払い）
    useHand("p1", T_W_MAGIC_BATTLE) // 自分の白マジック（無効化されない）
    useHand("p2", T_W_MAGIC_BATTLE) // このバトルの間 BP+3000
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    useHand("p2", ZEKOU) // このバトルが終了したとき アタックステップ終了
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    useHand("p2", T_W_MAGIC_BEND) // このバトルが終了したとき 1ドロー
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    useHand("p2", T_R_MAGIC_TURN) // 相手の赤マジック BP+3000（無効化されない）
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    useHand("p2", T_W_ACCEL) // 白【アクセル】 このバトルの間 BP+5000

    assert(effectiveBp(s, "p2", oppSp) === 12000, `無効化前p2 BPは1000+3000+3000+5000=12000 (実際:${effectiveBp(s, "p2", oppSp)})`)
    assert(effectiveBp(s, "p1", koryu) === 8000, `無効化前p1 BPは5000+3000=8000 (実際:${effectiveBp(s, "p1", koryu)})`)
    assert(s.timedEffects.some((r) => r.ownerPid === "p2" && r.sourceCardId === HAKUSHO), "無効化前は白晶防壁（このターンの間）が有効")
    assert(s.endAttackStepAfterBattle === true, "無効化前は絶甲氷盾の終了予約あり")
    assert((s.battleEndActions?.length ?? 0) === 1, "無効化前はbattleEndActions予約あり")

    // p1 が BS49-XX02-e2 を起動（疲労させてすべて無効化）
    const gurenRes = handleAction(s, "p1", { type: "activateAbility", instanceId: guren.instanceId, effectId: "BS49-XX02-e2" })
    assert(gurenRes === null, `創界神グレン【神域】起動 (err=${gurenRes})`)
    assert(guren.isRested === true, "創界神グレンが疲労した")
    assert(s.endAttackStepAfterBattle === false, "Q23018: 絶甲氷盾のアタックステップ終了予約が無効になった")
    assert((s.battleEndActions?.length ?? 0) === 0, "Q23018: バトル終了時マジックの予約が無効になった")
    assert(!s.timedEffects.some((r) => r.ownerPid === "p2" && r.sourceCardId === HAKUSHO), "Q23018: 白晶防壁（このターンの間）が無効になった")
    assert(effectiveBp(s, "p2", oppSp) === 4000, `Q23018: 白バトルマジック/白アクセルは無効・赤マジックは残存 BP=1000+3000=4000 (実際:${effectiveBp(s, "p2", oppSp)})`)
    assert(effectiveBp(s, "p1", koryu) === 8000, "自分の白マジックは無効にならない")

    // Q23019: この後グレンをLv1にする・場から離しても無効になった効果は戻らない
    guren.cores = 0
    s.players.p1.field.grandwalkers = []
    refreshLevelAsOverrides(s)
    assert(s.endAttackStepAfterBattle === false && effectiveBp(s, "p2", oppSp) === 4000, "Q23019: グレンが場を離れても無効になった効果は戻らない")

    // Q23020: 無効化発揮後に相手が新たに白マジックを使えば通常どおり発揮できる
    s.players.p2.hand.push(ZEKOU)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1 }) === null, "Q23020: 後から絶甲氷盾を使用できる")
    assert(s.endAttackStepAfterBattle === true, "Q23020: 後から使った白マジックの効果が有効になる")
}

console.log("=== 6b. 白と赤の「アタックステップを終了する」が両方あるとき、白だけが無効になる（後から赤・後から白の両順） ===")
for (const order of [[ZEKOU, FIREWALL], [FIREWALL, ZEKOU]]) {
    const s = game(`cxx02-e2-two-${order[0]}`)
    s.players.p2.reserve = 30
    const guren = putNexus(s, "p1", CXX02, 3)
    const koryu = putSpirit(s, "p1", KORYU_SP, 1)
    putSpirit(s, "p2", VANILLA, 1) // ファイアーウォールで破壊する赤のスピリット
    s.players.p2.hand = [...order]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: koryu.instanceId }) === null, "古竜アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "1枚目を使用できる")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "2枚目を使用できる")
    assert(s.endAttackStepReservations?.length === 2, "予約が2件ある")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: guren.instanceId, effectId: "BS49-XX02-e2" }) === null, "創界神グレン【神域】起動")
    assert(s.endAttackStepAfterBattle === true && s.endAttackStepReservations?.length === 1 && s.endAttackStepReservations[0]!.sourceCardId === FIREWALL, "赤のマジックの予約は残る")
}

console.log("=== 7. BS49-XX02-e2 不成立条件（非古竜アタック・Lv1・疲労済み・相手アタックステップ） ===")
{
    // 非古竜スピリットがアタック中
    const s1 = game("cxx02-e2-nonkoryu")
    const guren1 = putNexus(s1, "p1", CXX02, 3)
    const van1 = putSpirit(s1, "p1", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: van1.instanceId }) === null, "非古竜アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: guren1.instanceId, effectId: "BS49-XX02-e2" }) !== null, "非古竜アタック中は起動不可")

    // Lv1（コア2個）では起動不可
    const s2 = game("cxx02-e2-lv1")
    const guren2 = putNexus(s2, "p1", CXX02, 2)
    const koryu2 = putSpirit(s2, "p1", KORYU_SP, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: koryu2.instanceId }) === null, "古竜アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: guren2.instanceId, effectId: "BS49-XX02-e2" }) !== null, "Lv1では起動不可")

    // 疲労済みでは起動不可
    guren2.cores = 3
    guren2.isRested = true
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: guren2.instanceId, effectId: "BS49-XX02-e2" }) !== null, "疲労済みでは起動不可")

    // 相手のアタックステップでは起動不可
    const s3 = game("cxx02-e2-oppturn")
    const guren3 = putNexus(s3, "p1", CXX02, 3)
    putSpirit(s3, "p1", KORYU_SP, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.priorityPlayer = "p2"
    const p2Att = putSpirit(s3, "p2", KORYU_SP, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: p2Att.instanceId }) === null, "相手アタック")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: guren3.instanceId, effectId: "BS49-XX02-e2" }) !== null, "相手アタックステップ中は起動不可")
}

console.log("すべてのチェックに合格しました 🎉（part2215）")
