// smoke パート1375（BS31 u13 / F13：mustBeAttackTarget のアタッカー絞り込み＋アタック強制・
// 指定アタック化・無効化（BS31-048-3、Q5304〜Q5309）／091-1 最初の召喚条件（Q22674・Q22675）／
// 079-3 keyword の condition。issue #1154）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { validateAttack, validateEndTurn } from "../../server/src/logic/RuleValidator"
import { hasSuperArmorAgainst } from "../../shared/rules"

const RAKAN = "BS31-048" // 巨腕の機巧武者ラカン（白・コスト8・Lv2:2コア BP13000）
const MOROKU = "BS31-046" // モロクリザード（白・コスト6・Lv1 BP11000）
const BP10000 = "BS31-009" // ヨロイステゴ（赤・コスト5・Lv1 BP10000・効果なし）
const HITTA = "BS31-079" // 鎧戦車ヒッターカブト（白ブレイヴ・コスト4）
const NORTH = "BS31-091" // No.1 ノースシーロード（白ネクサス・コスト3）
const WHITE1 = "BS31-037" // アシガルウォーリアー（白・コスト1・Lv1:1コア）
const HOST = "BS31-045" // 機巧将ギョウテン（白・コスト5。079 の合体先）
const BILL = "BS18-035" // バッファロング・ビル（白・コスト7。mustBeAttackTarget コスト下限のみ）
const PLAIN6 = "BS17-007" // ヴァジュランガ（コスト6・効果なし）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const REDBRAVE = "SD26-009" // 火槍アルタイル（赤ブレイヴ・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト用：『アタック時』BP+2000（Lv1 BP9000 → 11000）
const BPUP = "TEST-U13-BPUP"
CARD_DB.set(BPUP, {
    ...getCard(VANILLA),
    cardId: BPUP,
    name: "アタック時BP上昇テスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        {
            id: "TEST-U13-BPUP-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", content: [{ type: "bp", amount: 2000 }], duration: "battle", target: "self" },
        },
    ],
} as never)
// テスト用：『アタック時』ブロックされない（Lv1 BP9000）
const UNBLOCKABLE = "TEST-U13-UNBLOCKABLE"
CARD_DB.set(UNBLOCKABLE, {
    ...getCard(VANILLA),
    cardId: UNBLOCKABLE,
    name: "アタック時ブロックされないテスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        {
            id: "TEST-U13-UNBLOCKABLE-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", content: [{ type: "unblockable" }], duration: "battle", target: "self" },
        },
    ],
} as never)
// テスト用：指定アタック（canDirectAttack）＋『アタック時』BP+2000（回帰用）
const DIRECT = "TEST-U13-DIRECT"
CARD_DB.set(DIRECT, {
    ...getCard(VANILLA),
    cardId: DIRECT,
    name: "指定アタックBP上昇テスト",
    cost: 5,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    effects: [
        { id: "TEST-U13-DIRECT-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any" } },
        {
            id: "TEST-U13-DIRECT-e2",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "timedEffect", content: [{ type: "bp", amount: 2000 }], duration: "battle", target: "self" },
        },
    ],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAKAN).name === "巨腕の機巧武者ラカン" && getCard(RAKAN).levels[1]?.bp === 13000, "RAKANは巨腕の機巧武者ラカン Lv2 BP13000")
    assert(getCard(MOROKU).levels[0]?.bp === 11000, "MOROKUはLv1 BP11000")
    assert(getCard(BP10000).levels[0]?.bp === 10000 && getCard(BP10000).effects.length === 0, "BP10000はLv1 BP10000・効果なし")
    assert(getCard(HITTA).type === "brave" && getCard(NORTH).type === "nexus", "HITTAはブレイヴ、NORTHはネクサス")
    assert(getCard(WHITE1).colors.includes("white") && getCard(WHITE1).cost === 1, "WHITE1は白・コスト1")
    assert(getCard(BILL).name === "バッファロング・ビル" && getCard(PLAIN6).cost === 6, "BILL／PLAIN6")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(REDBRAVE).type === "brave", "ULTIMATE／REDBRAVE")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function timedCantBlock(s: GameState, inst: { instanceId: string }): void {
    s.timedEffects = [
        ...s.timedEffects,
        { content: [{ type: "cantBlock" }], target: { kind: "instance", instanceId: inst.instanceId }, until: "turn", ownerPid: "p1" },
    ] as never
    refreshLevelAsOverrides(s)
}

console.log("=== 1. F13 動く（BP10000はターン終了できず、疲労状態の048へ指定アタックしフラッシュ①が飛ぶ） ===")
{
    const s = game("f13-forced")
    const rakan = put(s, "p2", RAKAN, 2) // Lv2
    rakan.isRested = true
    const atk = put(s, "p1", BP10000, 1)
    s.phase = "attack"
    assert(validateEndTurn(s, "p1") !== null, "BP10000のスピリットがいる間はターンを終えられない（Q5304）")
    assert(validateAttack(s, "p1", atk.instanceId) !== null, "ライフへの通常アタックはできない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: rakan.instanceId }) === null, "疲労状態の048を指定してアタックできる（Q5307）")
    assert(s.battle?.blockerInstanceId === rakan.instanceId, "ブロック前のフラッシュを飛ばしてブロックが確定する（Q5306）")
}

console.log("=== 2. F13 動かない（BP11000・アルティメット・Lv1の048では強制されない） ===")
{
    const s1 = game("f13-bp11000")
    put(s1, "p2", RAKAN, 2)
    const big = put(s1, "p1", MOROKU, 1) // Lv1 BP11000
    s1.phase = "attack"
    assert(validateEndTurn(s1, "p1") === null, "BP11000はアタックしなくてよい")
    assert(validateAttack(s1, "p1", big.instanceId) === null, "BP11000はライフへアタックできる")

    const s2 = game("f13-ultimate")
    put(s2, "p2", RAKAN, 2)
    const ult = createInstance(ULTIMATE, s2.turn, 1)
    s2.players.p1.field.ultimates.push(ult)
    refreshLevelAsOverrides(s2)
    s2.phase = "attack"
    assert(validateEndTurn(s2, "p1") === null, "アルティメットはアタックしなくてよい")
    assert(validateAttack(s2, "p1", ult.instanceId) === null, "アルティメットはライフへアタックできる")

    const s3 = game("f13-lv1")
    put(s3, "p2", RAKAN, 1) // Lv1
    const atk = put(s3, "p1", BP10000, 1)
    s3.phase = "attack"
    assert(validateEndTurn(s3, "p1") === null, "048がLv1なら強制されない")
    assert(validateAttack(s3, "p1", atk.instanceId) === null, "048がLv1ならライフへアタックできる")
}

console.log("=== 3. F13 動かない（048が破壊された後・ブロックできない状態の後はアタックしなくてよい） ===")
{
    const s1 = game("f13-destroyed")
    const rakan = put(s1, "p2", RAKAN, 2)
    put(s1, "p1", BP10000, 1)
    s1.phase = "attack"
    assert(validateEndTurn(s1, "p1") !== null, "前提：048がいる間は終えられない")
    s1.players.p2.field.spirits = s1.players.p2.field.spirits.filter((x) => x.instanceId !== rakan.instanceId)
    refreshLevelAsOverrides(s1)
    assert(validateEndTurn(s1, "p1") === null, "048が破壊された後はアタックしなくてよい（Q5305）")

    const s2 = game("f13-cantblock")
    const rakan2 = put(s2, "p2", RAKAN, 2)
    put(s2, "p1", BP10000, 1)
    s2.phase = "attack"
    assert(validateEndTurn(s2, "p1") !== null, "前提：048がいる間は終えられない")
    timedCantBlock(s2, rakan2)
    assert(validateEndTurn(s2, "p1") === null, "048がブロックできない状態の後はアタックしなくてよい（Q5308）")
}

console.log("=== 4. F13 無効化（アタック時効果でBP11000・ブロックされない効果で通常アタックに戻る） ===")
{
    const s1 = game("f13-invalid-bp")
    const rakan = put(s1, "p2", RAKAN, 2)
    const other = put(s1, "p2", VANILLA, 1)
    const atk = put(s1, "p1", BPUP, 1) // BP9000 → アタック時+2000
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: rakan.instanceId }) === null, "048を指定してアタック")
    assert(s1.battle !== null && s1.battle.blockerInstanceId === null, "BPが上限を超えたら指定アタックは無効でブロックは確定しない（Q5309）")
    assert(s1.isFlashTiming, "ブロック前フラッシュのある通常アタックに戻る")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "アタック側パスでフラッシュ①終了")
    assert(handleAction(s1, "p2", { type: "block", instanceId: other.instanceId }) === null, "048以外のスピリットでブロックできる")
    assert(s1.battle?.blockerInstanceId === other.instanceId, "他のスピリットがブロッカーになる")

    const s2 = game("f13-invalid-unblockable")
    const rakan2 = put(s2, "p2", RAKAN, 2)
    const atk2 = put(s2, "p1", UNBLOCKABLE, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId, targetSpiritInstanceId: rakan2.instanceId }) === null, "048を指定してアタック")
    assert(s2.battle !== null && s2.battle.blockerInstanceId === null, "ブロックされない効果が発揮したら指定アタックは無効（Q5309）")
}

console.log("=== 5. F13 回帰（BS18-035型・通常の指定アタックは変わらない） ===")
{
    const s1 = game("f13-regress-bill")
    const bill = put(s1, "p2", BILL, 1)
    const atk = put(s1, "p1", PLAIN6, 1) // コスト6
    s1.phase = "attack"
    assert(validateEndTurn(s1, "p1") === null, "BS18-035型ではアタックしないでターン終了できる")
    timedCantBlock(s1, bill)
    // Q320（#1198）：ブロックできない指定先は指定できない。縛りが果たせない間は通常のアタックができる
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: bill.instanceId }) !== null, "指定先がブロックできない状態では指定アタックできない（Q320）")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "指定できない間は通常のアタックができる")

    const s2 = game("f13-regress-direct")
    const target = put(s2, "p2", VANILLA, 1)
    const atk2 = put(s2, "p1", DIRECT, 1) // BP9000 → アタック時+2000
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId, targetSpiritInstanceId: target.instanceId }) === null, "通常の指定アタック")
    assert(s2.battle?.blockerInstanceId === target.instanceId, "通常の指定アタックはBPが上がっても無効化しない")
}

console.log("=== 6. 091-1 動く（最初に召喚した白のスピリットにコア1個） ===")
{
    const s = game("first-white")
    const north = putNexus(s, "p1", NORTH, 0) // Lv1
    s.players.p1.soulCore = { zone: "instance", instanceId: north.instanceId }
    north.soulCoreOn = true
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [WHITE1, WHITE1]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "白のスピリットを最初に召喚")
    const first = s.players.p1.field.spirits[0]!
    assert(first.cores === 2, `最初の白の召喚でボイドからコア1個が置かれる（実測: ${first.cores}）`)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === north.instanceId, "ソウルコアはネクサスの上のまま（通常のコアが置かれる）")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2体目の白を召喚")
    const second = s.players.p1.field.spirits[1]!
    assert(second.cores === 1, `2体目の白の召喚では置かれない（実測: ${second.cores}）`)
}

console.log("=== 7. 091-1 動かない（先に赤・ブレイヴ・アルティメットを召喚／配置前に召喚済み） ===")
{
    const s1 = game("first-red")
    putNexus(s1, "p1", NORTH, 0)
    s1.players.p1.hand = [VANILLA, WHITE1]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "赤のスピリットを最初に召喚")
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "その後白を召喚")
    const white = s1.players.p1.field.spirits.find((x) => x.cardId === WHITE1)!
    assert(white.cores === 1, "赤を先に召喚した後の白では置かれない（Q22674）")

    const s2 = game("first-brave")
    putNexus(s2, "p1", NORTH, 0)
    s2.players.p1.hand = [REDBRAVE, WHITE1]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "ブレイヴを最初に召喚")
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "その後白を召喚")
    const white2 = s2.players.p1.field.spirits.find((x) => x.cardId === WHITE1)!
    assert(white2.cores === 1, "ブレイヴを先に召喚した後の白では置かれない（Q22674）")

    const s3 = game("first-ultimate")
    putNexus(s3, "p1", NORTH, 0)
    put(s3, "p1", VANILLA, 1) // 召喚条件の赤スピリット（このターン召喚したものではない）
    s3.players.p1.hand = [ULTIMATE, WHITE1]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "アルティメットを最初に召喚")
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "その後白を召喚")
    const white3 = s3.players.p1.field.spirits.find((x) => x.cardId === WHITE1)!
    assert(white3.cores === 1, "アルティメットを先に召喚した後の白では置かれない（Q22674）")

    const s4 = game("first-before-nexus")
    s4.players.p1.hand = [WHITE1, WHITE1]
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0 }) === null, "ネクサス配置前に白を召喚")
    putNexus(s4, "p1", NORTH, 0)
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0 }) === null, "配置後に白を召喚")
    const white4 = s4.players.p1.field.spirits[1]!
    assert(white4.cores === 1, "配置前に召喚していたら置かれない（Q22675）")
}

console.log("=== 8. 079-3（合体＋ソウルコアの間だけ超装甲：紫。白・黄は残る） ===")
{
    const s = game("hitta-soulcore")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(HITTA, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(hasSuperArmorAgainst(s, host, ["white"]), "合体中は超装甲：白を持つ")
    assert(!hasSuperArmorAgainst(s, host, ["purple"]), "ソウルコアが無ければ紫は受けない")
    assert(spiritHasKeyword(s, "p1", host, "superArmor"), "超装甲を持つ（白・黄の分）")
    s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    host.soulCoreOn = true
    refreshLevelAsOverrides(s)
    assert(hasSuperArmorAgainst(s, host, ["purple"]), "ホストにソウルコアが置かれている間は超装甲：紫も持つ")
    s.players.p1.soulCore = { zone: "reserve" }
    delete host.soulCoreOn
    refreshLevelAsOverrides(s)
    assert(!hasSuperArmorAgainst(s, host, ["purple"]), "ソウルコアが離れたら紫の分だけ切れる")
    assert(hasSuperArmorAgainst(s, host, ["yellow"]), "白・黄の超装甲はソウルコアの有無に関係なく残る")
}

// テスト用：条件つき超装甲だけを持つブレイヴ（spiritHasKeyword の走査確認用）
const COND_BRAVE = "TEST-U13-COND-BRAVE"
CARD_DB.set(COND_BRAVE, {
    ...getCard(HITTA),
    cardId: COND_BRAVE,
    name: "条件つき超装甲テスト",
    effects: [
        {
            id: "TEST-U13-COND-BRAVE-e1",
            kind: "keyword",
            keyword: "superArmor",
            levels: null,
            whileCombined: true,
            colors: ["purple"],
            condition: { selfHasSoulCore: true },
        },
    ],
} as never)

console.log("=== 9. 079-3 spiritHasKeyword（条件を満たさない間は持つと判定しない） ===")
{
    const s = game("hitta-keyword")
    const host = put(s, "p1", HOST, 1)
    const brave = createInstance(COND_BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(!spiritHasKeyword(s, "p1", host, "superArmor"), "ソウルコアが無ければ超装甲を持つと判定しない")
    s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    host.soulCoreOn = true
    refreshLevelAsOverrides(s)
    assert(spiritHasKeyword(s, "p1", host, "superArmor"), "ソウルコアが置かれている間は超装甲を持つ")
}

console.log("すべてのチェックに合格しました 🎉（part1375）")
