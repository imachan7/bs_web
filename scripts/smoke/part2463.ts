// smoke パート2463（BS55 u08：【覇導】仕組み・BS55-TCP04〜TCP09 表裏12面・F55C-3 destroyGrandwalker keepTotal・F55C-4 CardPick.usedInCurrentBattle）
import {
    act,
    assert,
    createGame as rawCreateGame,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { handleAction } from "../../server/src/logic/GameEngine"
import { countOf } from "../../server/src/logic/count"
import { effectiveBp, spiritHasKeyword } from "../../shared/rules"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { beginMagicFlipToSpirit } from "../../server/src/logic/flipMagicToSpirit"
import { finishMagicUseOrDefer } from "../../server/src/logic/magic/inUse"
import { recordMagicUse } from "../../server/src/logic/record"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"
import { fireTrigger } from "../../server/src/logic/EffectModules"
import type { CardData, CardInstance } from "../../server/src/type"

const TCP04 = "BS55-TCP04"
const TCP04_B = "BS55-TCP04_B"
const TCP05 = "BS55-TCP05"
const TCP05_B = "BS55-TCP05_B"
const TCP06 = "BS55-TCP06"
const TCP06_B = "BS55-TCP06_B"
const TCP07 = "BS55-TCP07"
const TCP07_B = "BS55-TCP07_B"
const TCP08 = "BS55-TCP08"
const TCP08_B = "BS55-TCP08_B"
const TCP09 = "BS55-TCP09"
const TCP09_B = "BS55-TCP09_B"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const DECK: Record<string, number> = { [VANILLA]: 40 }

// テスト用架空カード（本物と同じ必須欄を揃える）
const T_NX_C3_ONDESTROY = "TEST-P2463-NX-C3"
const T_NX_C4_ONDESTROY = "TEST-P2463-NX-C4"
const T_GW_A = "TEST-P2463-GW-A"
const T_GW_B = "TEST-P2463-GW-B"
const T_GW_C = "TEST-P2463-GW-C"
const T_PURPLE_C5_SUMMON = "TEST-P2463-P-C5"
const T_PURPLE_C8 = "TEST-P2463-P-C8"
const T_MULTI_C4 = "TEST-P2463-MULTI-C4"
const T_SP_BP7000_ONDESTROY = "TEST-P2463-SP-7K"
const T_SP_BP12000 = "TEST-P2463-SP-12K"
const T_BURST_SP = "TEST-P2463-BURST-SP"
const T_SUMMON_TRIGGER_SP = "TEST-P2463-SUMMON-SP"
const T_NO_FREE_CAST_NX = "TEST-P2463-NO-FREE-NX"
const T_SIMPLE_MAGIC = "TEST-P2463-SIMPLE-MAGIC"
const T_PRIOR_MAGIC = "TEST-P2463-PRIOR-MAGIC"
const T_NORMAL_MAGIC = "TEST-P2463-NORMAL-MAGIC"

const TEST_CARDS: CardData[] = [
    {
        cardId: T_NX_C3_ONDESTROY,
        name: "テスト低コストネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時ドロー",
        effects: [
            {
                id: `${T_NX_C3_ONDESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_NX_C4_ONDESTROY,
        name: "テスト高コストネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時ドロー",
        effects: [
            {
                id: `${T_NX_C4_ONDESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_GW_A,
        name: "テスト創界神A",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GW_B,
        name: "テスト創界神B",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GW_C,
        name: "テスト創界神C",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PURPLE_C5_SUMMON,
        name: "テスト紫単色C5",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時ドロー",
        effects: [
            {
                id: `${T_PURPLE_C5_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_PURPLE_C8,
        name: "テスト紫C8",
        type: "spirit",
        colors: ["purple"],
        cost: 8,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MULTI_C4,
        name: "テスト多色C4",
        type: "spirit",
        colors: ["purple", "red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SP_BP7000_ONDESTROY,
        name: "テストBP7000破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時ドロー",
        effects: [
            {
                id: `${T_SP_BP7000_ONDESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SP_BP12000,
        name: "テストBP12000",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 12000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BURST_SP,
        name: "テストバーストスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【バースト：自分のライフ減少後】",
        effects: [
            {
                id: `${T_BURST_SP}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SUMMON_TRIGGER_SP,
        name: "テスト召喚時発揮スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "召喚時ドロー",
        effects: [
            {
                id: `${T_SUMMON_TRIGGER_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_NO_FREE_CAST_NX,
        name: "テスト無償マジック禁止ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "相手はコストを支払わずにマジックカードを使用できない。",
        effects: [
            {
                id: `${T_NO_FREE_CAST_NX}-e1`,
                kind: "magicRestriction",
                levels: [1],
                restriction: "noFreeCastOpponent",
            },
        ],
    },
    {
        cardId: T_SIMPLE_MAGIC,
        name: "テストフラッシュマジック",
        type: "magic",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：1ドロー",
        effects: [
            {
                id: `${T_SIMPLE_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_PRIOR_MAGIC,
        name: "テスト前バトルマジック",
        type: "magic",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：1ドロー",
        effects: [
            {
                id: `${T_PRIOR_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_NORMAL_MAGIC,
        name: "テスト通常マジック",
        type: "magic",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：1ドロー",
        effects: [
            {
                id: `${T_NORMAL_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function createGame(interactive = false): GameState {
    const s = rawCreateGame("p2463", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1")
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turnPlayer = "p1"
    s.turn = 2
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function answerChoice(s: GameState, pid: PlayerId, pick: (c: NonNullable<GameState["pendingChoice"]>) => string): void {
    const pc = s.pendingChoice
    assert(pc !== null, "pendingChoice が存在する")
    assert(pc!.pid === pid, `pendingChoice.pid が ${pid} (実際: ${pc!.pid})`)
    const val = pick(pc!)
    const res = handleAction(
        s,
        pid,
        pc!.kind === "option"
            ? { type: "resolveChoice", option: val }
            : { type: "resolveChoice", instanceId: val },
    )
    assert(res === null, `resolveChoice 失敗: ${res ?? ""}`)
}

function flashPassBoth(s: GameState): void {
    // フラッシュタイミングの優先権を双方パスして次段階（ブロック／ライフ受け等）へ進める
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function toAttackStep(s: GameState, pid: PlayerId): void {
    s.turnPlayer = pid
    s.phase = "attack"
}

// ── 1. 系統付与（手札・トラッシュ含む）──
console.log("=== 1. BS55-TCP04/TCP08/TCP09 系統付与 ===")
{
    const sFam = createGame()
    for (const cid of [TCP04, TCP08, TCP09]) {
        const card = CARD_DB.get(cid)!
        assert(cardHasFamily(sFam, "p1", card, "起幻"), `${cid}: 起幻を持つ`)
        assert(cardHasFamily(sFam, "p1", card, "覇皇"), `${cid}: 覇皇を持つ`)
        assert(!cardHasFamily(sFam, "p1", card, "皇獣"), `${cid}: 他系統は持たない`)
    }
}

// ── 2. BS55-TCP04 空牙一閃：【覇導】基本・コスト3以下抑止・転醒・ターン1回（Q25750）・無償禁止（Q21976）・フラッシュ不可（Q25751）──
console.log("=== 2. BS55-TCP04 空牙一閃 ===")
{
    // 動く：相手アタック時に【覇導】→コスト3以下ネクサス破壊（破壊時ドロー不発）→2コスト支払って転醒→カウント+1
    const s = createGame()
    s.players.p2.hand.push(TCP04)
    const p1Nx3 = putOnField(s, "p1", T_NX_C3_ONDESTROY, 0)
    const atk = putOnField(s, "p1", VANILLA, 1)
    const p1HandBefore = s.players.p1.hand.length
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p1.field.nexuses.every((n) => n.instanceId !== p1Nx3.instanceId), "TCP04: 相手ネクサスが破壊された")
    assert(s.players.p1.hand.length === p1HandBefore, "TCP04: コスト3以下ネクサスの破壊時ドローは抑止される")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TCP04_B), "TCP04: B面へ転醒した")
    assert(countOf(s, "p2") === 1, "TCP04: 転醒でカウント+1")
    assert(s.players.p2.hadouUsedThisTurn === s.turn, "TCP04: hadouUsedThisTurn が記録された")

    // 動かない（Q25750）：同じターンに2枚目の【覇導】（別カード TCP06 でも）は使えない
    flashPassBoth(s)
    if (s.battle) act(s, "p2", { type: "takeLife" })
    s.players.p2.hand.push(TCP04, TCP06)
    const p1Nx4 = putOnField(s, "p1", T_NX_C4_ONDESTROY, 0)
    const atk2 = putOnField(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === p1Nx4.instanceId), "Q25750: 同ターン2回目の【覇導】は発動しない")

    // 動かない（Q21976）：「コストを支払わずに使用できない」で止まる
    const sBlock = createGame()
    sBlock.players.p2.hand.push(TCP04)
    putOnField(sBlock, "p1", T_NO_FREE_CAST_NX, 0)
    const p1AtkB = putOnField(sBlock, "p1", VANILLA, 1)
    toAttackStep(sBlock, "p1")
    act(sBlock, "p1", { type: "attack", instanceId: p1AtkB.instanceId })
    assert(sBlock.players.p2.hand.includes(TCP04), "Q21976: 無償マジック禁止下では【覇導】を使えない")
    assert(sBlock.players.p2.field.spirits.every((sp) => sp.cardId !== TCP04_B), "Q21976: 転醒しない")

    // 動かない（Q25751）：フラッシュ効果で使用した場合は転醒しない
    const sFlash = createGame()
    sFlash.players.p1.hand.push(TCP04)
    const t1 = putOnField(sFlash, "p2", T_SP_BP7000_ONDESTROY, 1)
    const t2 = putOnField(sFlash, "p2", VANILLA, 1)
    const t3 = putOnField(sFlash, "p2", T_SP_BP12000, 1)
    act(sFlash, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!sFlash.players.p2.field.spirits.some((sp) => sp.instanceId === t1.instanceId), "TCP04 フラッシュ: BP7000破壊")
    assert(!sFlash.players.p2.field.spirits.some((sp) => sp.instanceId === t2.instanceId), "TCP04 フラッシュ: BP1000破壊")
    assert(sFlash.players.p2.field.spirits.some((sp) => sp.instanceId === t3.instanceId), "TCP04 フラッシュ: BP12000は残る")
    assert(sFlash.players.p1.field.spirits.every((sp) => sp.cardId !== TCP04_B), "Q25751: フラッシュ使用後は転醒しない")

    // コスト4ネクサスの破壊時ドローは抑止されない
    const sC4 = createGame()
    sC4.players.p2.hand.push(TCP04)
    const nx4 = putOnField(sC4, "p1", T_NX_C4_ONDESTROY, 0)
    const hBefore = sC4.players.p1.hand.length
    const atk4 = putOnField(sC4, "p1", VANILLA, 1)
    toAttackStep(sC4, "p1")
    act(sC4, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(sC4.players.p1.field.nexuses.every((n) => n.instanceId !== nx4.instanceId), "TCP04: コスト4ネクサスも破壊")
    assert(sC4.players.p1.hand.length === hBefore + 1, "TCP04: コスト4ネクサスの破壊時ドローは発揮する")
}

// ── 3. BS55-TCP04_B ムサシード・アシュライガー・オリジン ──
console.log("=== 3. BS55-TCP04_B ムサシード・アシュライガー・オリジン ===")
{
    const s = createGame()
    const self = putOnField(s, "p1", TCP04_B, 3) // Lv2
    const oppWeak = putOnField(s, "p2", T_SP_BP7000_ONDESTROY, 1)
    const oppStrong = putOnField(s, "p2", T_SP_BP12000, 1)
    const p2HandBefore = s.players.p2.hand.length
    // 転醒時：BP7000以下を破壊し破壊時ドローを抑止
    fireTrigger(s, "p1", self, "onFlip")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppWeak.instanceId), "TCP04_B onFlip: BP7000以下を破壊")
    assert(s.players.p2.hand.length === p2HandBefore, "TCP04_B onFlip: 破壊時ドロー抑止")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppStrong.instanceId), "TCP04_B onFlip: BP12000は残る")

    // Lv2アタック時：BP+10000、ブロッカー破壊（onBattleWin）でライフ-1＋バトル終了時ライフ-1
    // onAttack の BP7000以下破壊で消えない BP12000 ブロッカー（BP20000 の TCP04_B にバトル負け）
    const blocker = putOnField(s, "p2", T_SP_BP12000, 1)
    const lifeBefore = s.players.p2.life
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: self.instanceId })
    assert(effectiveBp(s, "p1", self) === 20000, `TCP04_B: Lv2アタック中BP+10000 (実際: ${effectiveBp(s, "p1", self)})`)
    flashPassBoth(s)
    act(s, "p2", { type: "block", instanceId: blocker.instanceId })
    flashPassBoth(s)
    assert(s.players.p2.life === lifeBefore - 2, `TCP04_B: バトル勝利+終了時でライフ-2 (before=${lifeBefore}, after=${s.players.p2.life})`)
}

// ── 4. BS55-TCP05 キャバルリースラッシュ & BS55-TCP05_B ソーディアス・アーサー・オリジン ──
console.log("=== 4. BS55-TCP05 / TCP05_B ===")
{
    // 動く：ライフ減少時に3コア除去→消滅→転醒
    const s = createGame()
    s.players.p2.hand.push(TCP05)
    const atk = putOnField(s, "p1", VANILLA, 2)
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    flashPassBoth(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== atk.instanceId), "TCP05: 3コア除去で消滅")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TCP05_B), "TCP05: 消滅成功でB面へ転醒")

    // 動かない：コア4個以上乗っていて消滅しない場合は転醒しない
    const sNo = createGame()
    sNo.players.p2.hand.push(TCP05)
    const big = putOnField(sNo, "p1", VANILLA, 4)
    toAttackStep(sNo, "p1")
    act(sNo, "p1", { type: "attack", instanceId: big.instanceId })
    flashPassBoth(sNo)
    act(sNo, "p2", { type: "takeLife" })
    assert(sNo.players.p1.field.spirits.some((sp) => sp.instanceId === big.instanceId && sp.cores === 1), "TCP05: 4→1コアで消滅しない")
    assert(sNo.players.p2.field.spirits.every((sp) => sp.cardId !== TCP05_B), "TCP05: 消滅しなかったら転醒しない")

    // フラッシュ：コア3以下を2体破壊
    const sFl = createGame()
    sFl.players.p1.hand.push(TCP05)
    const c3a = putOnField(sFl, "p2", VANILLA, 3)
    const c3b = putOnField(sFl, "p2", VANILLA, 1)
    const c4 = putOnField(sFl, "p2", VANILLA, 4)
    act(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sFl.players.p2.field.spirits.every((sp) => sp.instanceId !== c3a.instanceId && sp.instanceId !== c3b.instanceId), "TCP05 フラッシュ: コア3以下2体破壊")
    assert(sFl.players.p2.field.spirits.some((sp) => sp.instanceId === c4.instanceId), "TCP05 フラッシュ: コア4は残る")
    assert(sFl.players.p1.field.spirits.every((sp) => sp.cardId !== TCP05_B), "Q25757: フラッシュ使用では転醒しない")

    // TCP05_B：onFlip で紫単色C5を召喚時不発で召喚（C8・多色C4は対象外）、Lv2アタック時ターン1回疲労破壊＋カウント3以上で相手ライフ通常コア1個ボイド
    const sB = createGame()
    sB.players.p1.trashCards = [T_PURPLE_C8, T_MULTI_C4, T_PURPLE_C5_SUMMON]
    const arthur = putOnField(sB, "p1", TCP05_B, 3) // Lv2
    const hBefore = sB.players.p1.hand.length
    fireTrigger(sB, "p1", arthur, "onFlip")
    assert(sB.players.p1.field.spirits.some((sp) => sp.cardId === T_PURPLE_C5_SUMMON), "TCP05_B: 紫単色C5をトラッシュから無償召喚")
    assert(sB.players.p1.hand.length === hBefore, "TCP05_B: 召喚時効果は発揮されない")
    assert(!sB.players.p1.field.spirits.some((sp) => sp.cardId === T_PURPLE_C8 || sp.cardId === T_MULTI_C4), "TCP05_B: C8/多色は召喚対象外")

    sB.players.p1.count = 3
    const restedOpp = putOnField(sB, "p2", VANILLA, 1)
    restedOpp.isRested = true
    const p2LifeBefore = sB.players.p2.life
    toAttackStep(sB, "p1")
    act(sB, "p1", { type: "attack", instanceId: arthur.instanceId })
    assert(sB.players.p2.field.spirits.every((sp) => sp.instanceId !== restedOpp.instanceId), "TCP05_B: 疲労相手破壊")
    assert(sB.players.p2.life === p2LifeBefore - 1, "TCP05_B: カウント3以上で相手ライフ1個ボイド")
    // ターンに1回：2回目のアタックでは不発
    flashPassBoth(sB)
    if (sB.battle) act(sB, "p2", { type: "takeLife" })
    arthur.isRested = false
    const restedOpp2 = putOnField(sB, "p2", VANILLA, 1)
    restedOpp2.isRested = true
    act(sB, "p1", { type: "attack", instanceId: arthur.instanceId })
    assert(sB.players.p2.field.spirits.some((sp) => sp.instanceId === restedOpp2.instanceId), "TCP05_B: ターン1回なので2回目は不発")
}

// ── 5. BS55-TCP06 風蟲円舞 & BS55-TCP06_B ドルクス・ウシワカ・オリジン（F55C-3 keepTotal）──
console.log("=== 5. BS55-TCP06 / TCP06_B（F55C-3 keepTotal）===")
{
    const s = createGame()
    s.players.p2.hand.push(TCP06)
    const oppSp = putOnField(s, "p1", VANILLA, 1)
    const mySp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== mySp.instanceId), "TCP06: 自分スピリットが破壊された")
    assert(oppSp.heavyRested === true, "TCP06: 相手スピリットが重疲労")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TCP06_B), "TCP06: 重疲労成功でB面へ転醒")

    // フラッシュ：疲労/重疲労の相手をデッキ下へ
    const sFl = createGame()
    sFl.players.p1.hand.push(TCP06)
    const heavy = putOnField(sFl, "p2", VANILLA, 1)
    heavy.isRested = true
    heavy.heavyRested = true
    const deckBefore = sFl.players.p2.deck.length
    act(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sFl.players.p2.field.spirits.every((sp) => sp.instanceId !== heavy.instanceId), "TCP06 フラッシュ: 重疲労をデッキ下へ")
    assert(sFl.players.p2.deck.length === deckBefore + 1, "TCP06 フラッシュ: デッキ枚数+1")
    assert(sFl.players.p1.field.spirits.every((sp) => sp.cardId !== TCP06_B), "Q25763: フラッシュ使用では転醒しない")

    // TCP06_B（F55C-3 keepTotal: 1）：相手創界神3つ→1つだけ残して2つ破壊＋相手トラッシュのネクサス全除外
    const sGw = createGame()
    const ushi = putOnField(sGw, "p1", TCP06_B, 3) // Lv2
    putOnField(sGw, "p2", T_GW_A, 1)
    putOnField(sGw, "p2", T_GW_B, 1)
    putOnField(sGw, "p2", T_GW_C, 1)
    sGw.players.p2.trashCards = [T_NX_C3_ONDESTROY, T_GW_A, VANILLA]
    fireTrigger(sGw, "p1", ushi, "onFlip")
    assert(sGw.players.p2.field.grandwalkers.length === 1, `F55C-3: 創界神3→1 (実際: ${sGw.players.p2.field.grandwalkers.length})`)
    assert(sGw.players.p2.trashCards.includes(VANILLA) && !sGw.players.p2.trashCards.includes(T_NX_C3_ONDESTROY), "TCP06_B: 相手トラッシュのネクサス全除外")

    // 相手創界神1つ以下なら破壊せず除外も不発
    const sGw1 = createGame()
    const ushi1 = putOnField(sGw1, "p1", TCP06_B, 1)
    putOnField(sGw1, "p2", T_GW_A, 1)
    sGw1.players.p2.trashCards = [T_NX_C3_ONDESTROY]
    fireTrigger(sGw1, "p1", ushi1, "onFlip")
    assert(sGw1.players.p2.field.grandwalkers.length === 1, "F55C-3: 1つ以下では破壊されない")
    assert(sGw1.players.p2.trashCards.includes(T_NX_C3_ONDESTROY), "TCP06_B: 破壊しなかったら除外も不発")

    // TCP06_B Lv2アタック時：手札戻し＋相手2体疲労
    const oppA = putOnField(sGw, "p2", VANILLA, 1)
    const oppB = putOnField(sGw, "p2", VANILLA, 1)
    toAttackStep(sGw, "p1")
    act(sGw, "p1", { type: "attack", instanceId: ushi.instanceId })
    assert(sGw.players.p1.hand.includes(TCP06), "TCP06_B: アタック時任意で手札に戻る（表のTCP06へ戻る）")
    assert(oppA.isRested && oppB.isRested, "TCP06_B: 相手2体を疲労")
}

// ── 6. BS55-TCP07 氷刃血解 & BS55-TCP07_B ミブロック・バラガン・オリジン ──
console.log("=== 6. BS55-TCP07 / TCP07_B ===")
{
    const s = createGame()
    s.players.p2.hand.push(TCP07)
    const atk = putOnField(s, "p1", VANILLA, 1)
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    flashPassBoth(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== atk.instanceId), "TCP07: 相手を手札に戻す")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TCP07_B), "TCP07: B面へ転醒")
    assert(s.phase !== "attack", "TCP07_B onFlip: バトル終了時にアタックステップが終了した")

    // フラッシュ：このバトルの間、自分のライフは減らない
    const sFl = createGame()
    sFl.players.p2.hand.push(TCP07)
    const atk2 = putOnField(sFl, "p1", VANILLA, 1)
    const lifeB = sFl.players.p2.life
    toAttackStep(sFl, "p1")
    act(sFl, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(sFl, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    flashPassBoth(sFl)
    act(sFl, "p2", { type: "takeLife" })
    assert(sFl.players.p2.life === lifeB, "TCP07 フラッシュ: ライフは減らない")
    assert(sFl.players.p2.field.spirits.every((sp) => sp.cardId !== TCP07_B), "Q25770: フラッシュ使用では転醒しない")

    // TCP07_B Lv2 相手アタックステップ開始時：バーストセット＋相手1体デッキ下
    const sStep = createGame()
    putOnField(sStep, "p2", TCP07_B, 2) // Lv2
    sStep.players.p2.hand.push(T_BURST_SP)
    const p1Sp = putOnField(sStep, "p1", VANILLA, 1)
    act(sStep, "p1", { type: "nextPhase" }) // main -> attack（p1アタックステップ開始）
    assert(sStep.players.p2.burst === T_BURST_SP, "TCP07_B: 相手アタックステップ開始時にバーストセット")
    assert(sStep.players.p1.field.spirits.every((sp) => sp.instanceId !== p1Sp.instanceId), "TCP07_B: 相手1体をデッキ下へ")
}

// ── 7. BS55-TCP08 ギフト・オブ・ザ・ナイル & BS55-TCP08_B クレオパトラス・オリジン（F55C-4）──
console.log("=== 7. BS55-TCP08 / TCP08_B（F55C-4 usedInCurrentBattle）===")
{
    // 動く：ライフ7以下でボイド→ライフ+1→2コストで転醒
    const s = createGame()
    s.players.p2.life = 5
    s.players.p2.hand.push(TCP08)
    const atk = putOnField(s, "p1", VANILLA, 1)
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    flashPassBoth(s)
    act(s, "p2", { type: "takeLife" }) // 5 -> 4 -> 【覇導】で 5
    assert(s.players.p2.life === 5, `TCP08: ライフ4→5 (実際: ${s.players.p2.life})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TCP08_B), "TCP08: ライフ増加で転醒")

    // 動かない：ライフ8以上（減った後も8）ではライフ増えず転醒しない
    const s8 = createGame()
    s8.players.p2.life = 9
    s8.players.p2.hand.push(TCP08)
    const atk8 = putOnField(s8, "p1", VANILLA, 1)
    toAttackStep(s8, "p1")
    act(s8, "p1", { type: "attack", instanceId: atk8.instanceId })
    flashPassBoth(s8)
    act(s8, "p2", { type: "takeLife" }) // 9 -> 8（7以下でない）
    assert(s8.players.p2.life === 8, "TCP08: ライフ8では回復しない")
    assert(s8.players.p2.field.spirits.every((sp) => sp.cardId !== TCP08_B), "TCP08: 回復しなかったら転醒しない")

    // フラッシュ：相手2体アタック/ブロック不可
    const sFl = createGame()
    sFl.players.p1.hand.push(TCP08)
    const o1 = putOnField(sFl, "p2", VANILLA, 1)
    const o2 = putOnField(sFl, "p2", VANILLA, 1)
    act(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sFl.players.p1.field.spirits.every((sp) => sp.cardId !== TCP08_B), "Q25777: フラッシュ使用では転醒しない")
    assert(o1.instanceId !== o2.instanceId, "sanity")

    // TCP08_B onFlip：ギフト・オブ・ザ・ナイル以外の転醒マジックを手札回収
    const sB = createGame()
    const cleo = putOnField(sB, "p1", TCP08_B, 2) // Lv2
    sB.players.p1.trashCards = [TCP08, T_NORMAL_MAGIC, TCP07]
    fireTrigger(sB, "p1", cleo, "onFlip")
    assert(sB.players.p1.hand.includes(TCP07), "TCP08_B onFlip: 氷刃血解を回収")
    assert(!sB.players.p1.hand.includes(TCP08) && !sB.players.p1.hand.includes(T_NORMAL_MAGIC), "TCP08_B onFlip: ギフト・オブ・ザ・ナイルと通常マジックは回収不可")

    // TCP08_B Lv2 onAttack（F55C-4）：ブロック不可＋手札フラッシュ使用＋バトル終了時、このバトルで使用したマジックだけ回収
    sB.players.p1.hand = [T_SIMPLE_MAGIC]
    sB.players.p1.trashCards = [T_PRIOR_MAGIC]
    sB.players.p1.reserve = 5
    toAttackStep(sB, "p1")
    act(sB, "p1", { type: "attack", instanceId: cleo.instanceId })
    flashPassBoth(sB)
    act(sB, "p2", { type: "takeLife" })
    assert(sB.players.p1.hand.includes(T_SIMPLE_MAGIC), "F55C-4: このバトルで使用したマジックをバトル終了時に回収")
    assert(!sB.players.p1.hand.includes(T_PRIOR_MAGIC), "F55C-4: 前のバトルで使用したマジックは回収されない")
}

// ── 8. BS55-TCP09 轟覇天翔 & BS55-TCP09_B サイゴード・ゴレム・オリジン ──
console.log("=== 8. BS55-TCP09 / TCP09_B ===")
{
    // 動く：相手の召喚時効果発揮後→5枚破棄→創界神が落ちたら2コストで転醒
    const s = createGame()
    s.players.p2.hand.push(TCP09)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, T_GW_A, VANILLA]
    const sp = putOnField(s, "p1", T_SUMMON_TRIGGER_SP, 1)
    fireFieldEventTriggers(s, "p2", "opponentSummonEffectResolved", { pid: "p1", inst: sp }, ["red"], undefined, undefined, { summonSourceType: "spirit" })
    assert(s.players.p1.deck.length === 1, `TCP09: 相手デッキ5枚破棄 (残: ${s.players.p1.deck.length})`)
    assert(s.players.p2.field.spirits.some((x) => x.cardId === TCP09_B), "TCP09: 創界神破棄でB面へ転醒")

    // 動かない：創界神が落ちなかったら転醒しない
    const sNo = createGame()
    sNo.players.p2.hand.push(TCP09)
    sNo.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const spNo = putOnField(sNo, "p1", T_SUMMON_TRIGGER_SP, 1)
    fireFieldEventTriggers(sNo, "p2", "opponentSummonEffectResolved", { pid: "p1", inst: spNo }, ["red"], undefined, undefined, { summonSourceType: "spirit" })
    assert(sNo.players.p1.deck.length === 1, "TCP09: 5枚破棄")
    assert(sNo.players.p2.field.spirits.every((x) => x.cardId !== TCP09_B), "TCP09: 創界神が無ければ転醒しない")

    // フラッシュ：最もコストの高い相手1体を破壊
    const sFl = createGame()
    sFl.players.p1.hand.push(TCP09)
    const low = putOnField(sFl, "p2", VANILLA, 1)
    const high = putOnField(sFl, "p2", T_SP_BP12000, 1)
    act(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sFl.players.p2.field.spirits.every((x) => x.instanceId !== high.instanceId), "TCP09 フラッシュ: 最高コスト破壊")
    assert(sFl.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "TCP09 フラッシュ: 低コストは残る")
    assert(sFl.players.p1.field.spirits.every((x) => x.cardId !== TCP09_B), "Q25784: フラッシュ使用では転醒しない")

    // TCP09_B：onFlip で1体破壊、Lv1アタック時【大粉砕】5枚破棄＋バースト落ちで1体破壊
    const sB = createGame()
    const saigo = putOnField(sB, "p1", TCP09_B, 1) // Lv1
    const target1 = putOnField(sB, "p2", T_SP_BP12000, 1)
    fireTrigger(sB, "p1", saigo, "onFlip")
    assert(sB.players.p2.field.spirits.every((x) => x.instanceId !== target1.instanceId), "TCP09_B onFlip: 相手1体破壊")

    const target2 = putOnField(sB, "p2", VANILLA, 1)
    sB.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, T_BURST_SP, VANILLA]
    toAttackStep(sB, "p1")
    act(sB, "p1", { type: "attack", instanceId: saigo.instanceId })
    assert(sB.players.p2.deck.length === 1, `TCP09_B 大粉砕: Lv1で5枚破棄 (残: ${sB.players.p2.deck.length})`)
    assert(sB.players.p2.field.spirits.every((x) => x.instanceId !== target2.instanceId), "TCP09_B 大粉砕: バースト落ちで相手1体破壊")
}

// ── 9. 対話あり（interactiveTargets: true）：【覇導】→ 転醒 → 2コスト → コア置き 0個（消滅）& F55C-3 選択 ──
console.log("=== 9. 対話あり：F55C-3 keepTotal 選択 ===")
{
    const s = createGame(true)
    const ushi = putOnField(s, "p1", TCP06_B, 1)
    const gwA = putOnField(s, "p2", T_GW_A, 1)
    const gwB = putOnField(s, "p2", T_GW_B, 1)
    const gwC = putOnField(s, "p2", T_GW_C, 1)
    fireTrigger(s, "p1", ushi, "onFlip")
    // optional confirm（"破壊する" / "しない"）
    answerChoice(s, "p1", (pc) => pc.options![0]!)
    // pick gwB to keep
    answerChoice(s, "p1", (pc) => {
        assert(pc.candidates.includes(gwB.instanceId), "F55C-3 対話: gwB が候補にある")
        return gwB.instanceId
    })
    assert(s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.grandwalkers[0]!.instanceId === gwB.instanceId, "F55C-3 対話: 選んだ gwB だけ残った")
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwA.instanceId || g.instanceId === gwC.instanceId), "F55C-3 対話: 他2つは破壊された")
}

// ── 10. §3 の追加決まり：Q25749（相手が場に残しても転醒可）＆ コア0個で消滅（Q1315）──
console.log("=== 10. §3 Q25749 ＆ コア0個消滅（Q1315）===")
{
    // Q25749：破壊対象のネクサスが「破壊されたとき、フィールドに残る」効果で場に残っても【覇導】転醒できる
    const T_NX_REMAIN = "TEST-P2463-NX-REMAIN"
    CARD_DB.set(T_NX_REMAIN, {
        cardId: T_NX_REMAIN,
        name: "テスト場に残るネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "このネクサスが相手の効果で破壊されるとき、フィールドに残る。",
        effects: [
            {
                id: `${T_NX_REMAIN}-e1`,
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "ownNexus",
                when: { byOpponentEffect: true },
                revived: { rested: false },
                optional: true,
            },
        ],
    })
    const sQ = createGame()
    sQ.players.p2.hand.push(TCP04)
    const remainNx = putOnField(sQ, "p1", T_NX_C4_ONDESTROY, 0)
    putOnField(sQ, "p1", T_NX_REMAIN, 0) // 別のネクサスが「フィールドに残す」で remainNx を守る
    const atkQ = putOnField(sQ, "p1", VANILLA, 1)
    toAttackStep(sQ, "p1")
    act(sQ, "p1", { type: "attack", instanceId: atkQ.instanceId })
    assert(sQ.players.p1.field.nexuses.some((n) => n.instanceId === remainNx.instanceId), "Q25749: ネクサスは効果で場に残った")
    assert(sQ.players.p2.field.spirits.some((sp) => sp.cardId === TCP04_B), "Q25749: 打ち消されても【覇導】はB面へ転醒できる")
    assert(countOf(sQ, "p2") === 1, "Q25749: カウント+1")

    // Q1315：2コスト支払い後にフィールド/リザーブにコア0個なら消滅し、トラッシュへ置かれて転醒時・カウント+1は起きない
    const sDep = createGame()
    sDep.players.p2.reserve = 2 // 2コスト支払いちょうどで残り0個
    sDep.players.p2.hand.push(TCP04)
    putOnField(sDep, "p1", T_NX_C3_ONDESTROY, 0)
    const atkD = putOnField(sDep, "p1", VANILLA, 1)
    toAttackStep(sDep, "p1")
    act(sDep, "p1", { type: "attack", instanceId: atkD.instanceId })
    assert(sDep.players.p2.field.spirits.every((sp) => sp.cardId !== TCP04_B), "Q1315: 最低Lvコア不足で消滅し場に残らない")
    assert(sDep.players.p2.trashCards.includes(TCP04), "Q1315: 消滅したカードはトラッシュへ")
    assert(countOf(sDep, "p2") === 0, "Q1315: 消滅時はカウントが増えない")
}

// ── 11. ムサシード：バトル中の相手を「消滅/破壊したとき」は、BPの比べ合い・効果の破壊・効果の消滅のどれでも。ブロックのときは出ない ──
console.log("=== 11. TCP04_B 消滅/破壊の3とおり ===")
{
    const setup = (): { s: GameState; self: CardInstance; blocker: CardInstance; life: number } => {
        const s = createGame()
        const self = putOnField(s, "p1", TCP04_B, 3)
        const blocker = putOnField(s, "p2", T_SP_BP12000, 1)
        toAttackStep(s, "p1")
        act(s, "p1", { type: "attack", instanceId: self.instanceId })
        flashPassBoth(s)
        act(s, "p2", { type: "block", instanceId: blocker.instanceId })
        return { s, self, blocker, life: s.players.p2.life }
    }
    for (const how of ["destroy", "vanish"] as const) {
        const { s, self, blocker, life } = setup()
        const other = putOnField(s, "p2", VANILLA, 1)
        // バトルしていない相手を破壊しても減らない
        resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, other.instanceId, ["red"], "magic")
        assert(!s.players.p2.field.spirits.includes(other) && s.players.p2.life === life, `${how}: バトルしていない相手の破壊では減らない`)
        if (how === "destroy") resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, blocker.instanceId, ["red"], "magic")
        else resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, blocker.instanceId, ["purple"], "magic")
        assert(!s.players.p2.field.spirits.includes(blocker), `${how}: ブロッカーが場を離れた`)
        assert(s.players.p2.life === life - 1, `${how}: バトルしている相手を自分の効果で離したのでライフ-1（実際 ${s.players.p2.life - life}）`)
        flashPassBoth(s)
        assert(s.battle === null && s.players.p2.life === life - 2, `${how}: バトル終了時にさらに-1（実際 ${s.players.p2.life - life}）`)
        assert(s.players.p1.field.spirits.includes(self), `${how}: 本人は場にいる`)
    }
    // ブロックしたときは『アタック時』ではないので減らない
    const sB = createGame()
    const me = putOnField(sB, "p1", TCP04_B, 3)
    const atk = putOnField(sB, "p2", VANILLA, 1)
    toAttackStep(sB, "p2")
    act(sB, "p2", { type: "attack", instanceId: atk.instanceId })
    flashPassBoth(sB)
    act(sB, "p1", { type: "block", instanceId: me.instanceId })
    const lifeB = sB.players.p2.life
    flashPassBoth(sB)
    assert(sB.battle === null && !sB.players.p2.field.spirits.includes(atk) && sB.players.p2.life === lifeB, "ブロックで勝っても、バトルが終わってもライフは減らない")
}

{
    const s = createGame()
    const sai = putOnField(s, "p1", "BS55-TCP09_B", 1)
    assert(spiritHasKeyword(s, "p1", sai, "daifunsai"), "TCP09_B は【大粉砕】を持つ")
}

// ── 12. 対話：使うか→転醒するか→コアを1個ずつ。同じ名前の2体も別々に選べる ──
console.log("=== 12. 対話でコアを置く ===")
{
    const s = createGame()
    s.interactiveTargets = true
    s.players.p2.hand.push(TCP04)
    s.players.p2.reserve = 3
    const a = putOnField(s, "p2", VANILLA, 2)
    const b = putOnField(s, "p2", VANILLA, 2)
    putOnField(s, "p1", T_NX_C3_ONDESTROY, 0)
    const atk = putOnField(s, "p1", VANILLA, 1)
    toAttackStep(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    const wants = [/［1］/, /［2］/, /［2］/, /リザーブ/, /置き終える/]
    let seen = ""
    for (let i = 0; i < 25 && s.pendingChoice?.pid === "p2"; i++) {
        const pc = s.pendingChoice
        const opts = pc.options ?? []
        if (opts.some((o) => o.includes("置き終える"))) {
            if (seen === "") seen = opts.join("／")
            const w = wants.shift()
            const o = opts.find((x) => w !== undefined && w.test(x))
            assert(o !== undefined, `コアの選択肢に ${String(w)} がある（${opts.join("／")}）`)
            act(s, "p2", { type: "resolveChoice", option: o ?? opts[opts.length - 1]! })
        } else if (pc.kind === "option") act(s, "p2", { type: "resolveChoice", option: opts[0]! })
        else if (pc.kind === "target") act(s, "p2", { type: "resolveChoice", instanceId: pc.candidates![0]! })
        else break
    }
    const back = s.players.p2.field.spirits.find((sp) => sp.cardId === TCP04_B)
    assert(back?.cores === 4, `選んだ4個が置かれた（実際 ${back?.cores}。選択肢 ${seen}）`)
    assert(a.cores === 1 && !s.players.p2.field.spirits.includes(b), "1体目から1個、2体目から2個（2体目はコアが無くなり消滅）")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === 2, "2コストはトラッシュへ、残り1個も置いた")
}

// ── 13. 【覇導】は「コストを支払わずに使用する」効果（Q25748）：無効にできる／「マジックを使用したとき」が働く ──
console.log("=== 13. 使用として扱う（無効化・使用したとき）===")
{
    const attackWith = (interactive: boolean, prep: (s: GameState) => void): GameState => {
        const s = createGame(interactive)
        s.players.p2.hand.push(TCP04)
        putOnField(s, "p1", T_NX_C3_ONDESTROY, 0)
        const atk = putOnField(s, "p1", VANILLA, 1)
        prep(s)
        toAttackStep(s, "p1")
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        for (let i = 0; i < 20 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
            else if (pc.kind === "card") act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
            else if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
            else break
        }
        return s
    }
    // BS55-071 リバースジャマー：自分のアタックステップに相手がマジックを使用したとき、効果発揮前に無効にする
    const sN = attackWith(true, (s) => { s.players.p1.hand.push("BS55-071") })
    assert(sN.players.p1.trashCards.includes("BS55-071"), "無効化：リバースジャマーを【覇導】に対して使えた")
    assert(sN.players.p1.field.nexuses.length === 1, "無効化：ネクサスは破壊されない")
    assert(sN.players.p2.trashCards.includes(TCP04) && !sN.players.p2.field.spirits.some((x) => x.cardId === TCP04_B), "無効化：【覇導】のマジックは転醒せずトラッシュへ")
    assert(countOf(sN, "p2") === 0, "無効化：カウントは増えない")
    // BS55-TX03：相手がマジックカードを使用したとき、回復して裏返せる
    const sU = attackWith(true, (s) => { putOnField(s, "p1", "BS55-TX03", 1).isRested = true })
    assert(sU.players.p1.field.spirits.some((x) => x.cardId === "BS55-TX03_B" && !x.isRested), "使用したとき：相手の【覇導】でロンバルディアが回復して転醒する")
    assert(sU.players.p2.field.spirits.some((x) => x.cardId === TCP04_B), "使用したとき：【覇導】の側も転醒している")
    assert((sU.magicsInUse ?? []).length === 0, "使い終わったマジックが残らない")
}

console.log("=== パート2463：すべて通過 ✅ ===")
