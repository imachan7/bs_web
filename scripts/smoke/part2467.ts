// smoke パート2467：BS55 u12（BS55-063 表裏・BS55-RV006・BS55-X05・BS55-X07・BS55-X09）＋ F55C-2 / F55C-12 / F55C-13 / F55C-14
import { act as rawAct, assert, createGame, getCard, placeBurst, putOnField, type GameState, type PlayerId } from "./helpers"
const act = (s: GameState, pid: PlayerId, action: Parameters<typeof rawAct>[2]): { ok: boolean; error: string } => {
    const err = rawAct(s, pid, action)
    return { ok: err === null, error: err ?? "" }
}
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { currentLevel } from "../../shared/rules/level"
import { countSymbols, instanceSymbolFaces, ownSymbolColorCount } from "../../shared/rules/symbols"
import { effectiveCost } from "../../shared/cost"
import type { CardData } from "../../server/src/type"

const registerTemp = (card: CardData) => {
    CARD_DB.set(card.cardId, card)
}

const mkSpirit = (id: string, opts: Record<string, unknown> = {}): CardData =>
    ({
        cardId: id,
        name: (opts.name as string) ?? id,
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 6000 },
            { level: 3, cores: 5, bp: 9000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...opts,
    }) as CardData

const mkNexus = (id: string, opts: Record<string, unknown> = {}): CardData =>
    ({
        cardId: id,
        name: (opts.name as string) ?? id,
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...opts,
    }) as CardData

const mkMagic = (id: string, opts: Record<string, unknown> = {}): CardData =>
    ({
        cardId: id,
        name: (opts.name as string) ?? id,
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
        effect: "",
        effects: [],
        ...opts,
    }) as CardData

// テスト用架空カード登録
registerTemp(mkSpirit("T2467-JIKAN", { name: "時冠テスト", family: ["時冠"], colors: ["blue"], cost: 4 }))
registerTemp(mkSpirit("T2467-NON-JIKAN-8", { name: "非時冠8", family: ["闘神"], colors: ["red"], cost: 8, levels: [{ level: 1, cores: 1, bp: 8000 }] }))
registerTemp(mkSpirit("T2467-NON-JIKAN-9", { name: "非時冠9", family: ["闘神"], colors: ["red"], cost: 9, levels: [{ level: 1, cores: 1, bp: 9000 }] }))
registerTemp({
    cardId: "T2467-ULT-7",
    name: "非時冠U7",
    type: "ultimate",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerTemp(
    mkMagic("T2467-MAGIC-PLAIN", {
        name: "テストマジック",
        colors: ["red"],
        cost: 2,
        effects: [
            {
                id: "T2467-MAGIC-PLAIN-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkMagic("T2467-MAGIC-DESTROY-SP", {
        name: "破壊マジック",
        colors: ["red"],
        cost: 1,
        effects: [
            {
                id: "T2467-MAGIC-DESTROY-SP-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkMagic("T2467-MAGIC-DESTROY-NX", {
        name: "ネクサス破壊マジック",
        colors: ["red"],
        cost: 1,
        effects: [
            {
                id: "T2467-MAGIC-DESTROY-NX-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkNexus("T2467-HAND-IMMUNE", {
        name: "手札耐性ネクサス",
        colors: ["white"],
        effects: [
            {
                id: "T2467-HAND-IMMUNE-e1",
                kind: "globalConstraint",
                levels: [1, 2],
                constraint: { type: "handImmuneForPid", includeNexus: true },
            },
        ],
    }),
)
// 転醒前ネクサス（BS55-RV006 の相手ネクサス転醒テスト用）
registerTemp({
    ...mkNexus("T2467-FLIP-NX", {
        name: "転醒テストネクサス",
        colors: ["blue"],
        cost: 3,
        face: "front",
        backFace: "T2467-FLIP-NX_B",
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 3,
                when: [{ on: "selfLeavesField", by: "opponent" }],
                cores: { type: "none" },
                pay: null,
            },
        ],
    }),
})
registerTemp({
    ...mkNexus("T2467-FLIP-NX_B", {
        name: "転醒テストネクサス裏",
        colors: ["blue"],
        cost: 4,
        face: "back",
        frontFace: "T2467-FLIP-NX",
        countOnFlip: 1,
    }),
})
// 【重装甲：緑】スピリット（Q8717）と【重装甲：黄】スピリット（BS55-X07 貫通テスト）
registerTemp(
    mkSpirit("T2467-ARMOR-GREEN", {
        name: "重装甲緑",
        colors: ["white"],
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [{ id: "T2467-ARMOR-GREEN-e1", kind: "keyword", keyword: "heavyArmor", colors: ["green"], levels: [1] }],
    }),
)
registerTemp(
    mkSpirit("T2467-ARMOR-YELLOW", {
        name: "重装甲黄",
        colors: ["white"],
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [{ id: "T2467-ARMOR-YELLOW-e1", kind: "keyword", keyword: "heavyArmor", colors: ["yellow"], levels: [1] }],
    }),
)
// 自分の場のコア1個をリザーブへ移す効果を持つマジック（Q8715 相手自身の効果による移動テスト）
registerTemp(
    mkMagic("T2467-SELF-CORE-MOVE", {
        name: "自コア移動マジック",
        colors: ["blue"],
        cost: 0,
        effects: [
            {
                id: "T2467-SELF-CORE-MOVE-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "own", from: ["field"], to: "reserve", target: "single", count: 1 },
            },
        ],
    }),
)
// 相手の場のコア1個をリザーブへ移すマジック（Q8716 ガウル・シダー側の効果による移動テスト）
registerTemp(
    mkMagic("T2467-OPP-CORE-REMOVE", {
        name: "相手コア除去マジック",
        colors: ["purple"],
        cost: 0,
        effects: [
            {
                id: "T2467-OPP-CORE-REMOVE-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "single", count: 1 },
            },
        ],
    }),
)
// ライフ回復テスト用スピリット各種（BS55-X07 F55C-13）
registerTemp(
    mkSpirit("T2467-YLW-KIGEN-LIFE", {
        name: "黄起幻ライフ回復",
        colors: ["yellow"],
        family: ["起幻"],
        cost: 3,
        effects: [
            {
                id: "T2467-YLW-KIGEN-LIFE-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "placeCores", from: "void", to: "life", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkSpirit("T2467-YLW-NONKIGEN-LIFE", {
        name: "黄非起幻ライフ回復",
        colors: ["yellow"],
        family: ["想獣"],
        cost: 3,
        effects: [
            {
                id: "T2467-YLW-NONKIGEN-LIFE-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "placeCores", from: "void", to: "life", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkSpirit("T2467-BLU-KIGEN-LIFE", {
        name: "青起幻ライフ回復",
        colors: ["blue"],
        family: ["起幻"],
        cost: 3,
        effects: [
            {
                id: "T2467-BLU-KIGEN-LIFE-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "placeCores", from: "void", to: "life", count: 1 },
            },
        ],
    }),
)
registerTemp(
    mkMagic("T2467-MAGIC-LIFE", {
        name: "ライフ回復マジック",
        colors: ["yellow"],
        cost: 0,
        effects: [
            {
                id: "T2467-MAGIC-LIFE-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "placeCores", from: "void", to: "life", count: 1 },
            },
        ],
    }),
)
// 創界神イザナギ＆イザナミ用テストカード
registerTemp(mkSpirit("T2467-REIJUU-3", { name: "黄泉テスト3", colors: ["purple"], family: ["霊獣"], cost: 3 }))
registerTemp(mkSpirit("T2467-JUMAG-5", { name: "神産テスト5", colors: ["green"], family: ["樹魔"], cost: 5 }))
registerTemp(mkSpirit("T2467-YOMI-4", { name: "黄泉テスト4", colors: ["purple"], family: ["霊獣"], cost: 4 }))
registerTemp(mkSpirit("T2467-REIJUU-2", { name: "霊獣コスト2", colors: ["purple"], family: ["霊獣"], cost: 2 }))
registerTemp(mkSpirit("T2467-OTHER-5", { name: "別系統コスト5", colors: ["red"], family: ["古竜"], cost: 5 }))
// 軽減検証用カード
registerTemp(mkSpirit("T2467-RED-GG", { name: "緑緑軽減", colors: ["green"], cost: 5, reduction: ["green", "green"] }))
registerTemp(mkSpirit("T2467-RED-GP", { name: "緑紫軽減", colors: ["green", "purple"], cost: 5, reduction: ["green", "purple"] }))
registerTemp(mkSpirit("T2467-RED-GOD2", { name: "神神軽減", colors: ["purple"], cost: 5, reduction: ["god", "god"] }))
registerTemp(mkSpirit("T2467-RED-GGOD", { name: "緑神軽減", colors: ["green"], cost: 5, reduction: ["green", "god"] }))
// バースト発動検証用カード（ライフ減少後バースト）
registerTemp(
    mkSpirit("T2467-BURST-LIFE", {
        name: "ライフ減少バースト",
        colors: ["red"],
        cost: 4,
        effects: [
            {
                id: "T2467-BURST-LIFE-e1",
                kind: "burst",
                event: "ownLifeDamaged",
                levels: null,
                action: { type: "draw", count: 1 },
            },
        ],
    }),
)
// 相手創界神テスト用（【神技：1】）
registerTemp({
    cardId: "T2467-OPP-GW",
    name: "テスト創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    coreLimit: null,
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    oracle: { targets: [{ cardType: "spirit", family: ["古竜"], cost: { min: 1 } }], limit: null },
    effects: [
        {
            id: "T2467-OPP-GW-e1",
            kind: "activated",
            ability: "skill",
            timing: "flash",
            levels: [1],
            phaseTurn: { phase: "attack", turn: "both" },
            action: {
                type: "pay",
                cost: { type: "grandwalkerCores", count: 1 },
                then: { type: "draw", count: 1 },
            },
        },
    ],
} as unknown as CardData)

const setupMain = (turnPlayer: PlayerId = "p1"): GameState => {
    const s = createGame("r2467", { p1: "P1", p2: "P2" }, { p1: { "T2467-OTHER-5": 40 }, p2: { "T2467-OTHER-5": 40 } })
    s.turnPlayer = turnPlayer
    s.phase = "main"
    s.turn = 2
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

const acceptChoice = (c: NonNullable<GameState["pendingChoice"]>): Record<string, unknown> => {
    if (c.kind === "option") return { option: c.options?.[0] }
    if (c.kind === "card") return { cardIndex: 0 }
    if (c.kind === "target") return { instanceId: c.candidates[0] }
    return {}
}

const resolveAllChoices = (s: GameState, decide: (c: NonNullable<GameState["pendingChoice"]>) => Record<string, unknown>) => {
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 20) {
        const c = s.pendingChoice
        const r = act(s, c.pid, { type: "resolveChoice", ...decide(c) })
        assert(r.ok, `resolveChoice 失敗 (${c.prompt}): ${r.error ?? ""}`)
    }
}

// =========================================================================
// 1. BS55-063（時の番犬クロノ・ベロス）召喚時 & 転醒
// =========================================================================
{
    // 1a: 召喚時、自身(+1)と他の「時冠」(+1)にボイドから置く（非時冠には置かない）
    const s = setupMain("p1")
    const otherJikan = putOnField(s, "p1", "T2467-JIKAN", 1)
    const nonJikan = putOnField(s, "p1", "T2467-NON-JIKAN-8", 1)
    s.players.p1.hand = ["BS55-063"]
    const r = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(r.ok, `BS55-063 召喚失敗: ${r.error ?? ""}`)
    const chrono = s.players.p1.field.spirits.find((x) => x.cardId === "BS55-063")!
    assert(chrono.cores === 2, `BS55-063 召喚時コア+1 期待 2、実際 ${chrono.cores}`)
    assert(otherJikan.cores === 2, `他の時冠スピリット コア+1 期待 2、実際 ${otherJikan.cores}`)
    assert(nonJikan.cores === 1, `非時冠スピリットは増えない 期待 1、実際 ${nonJikan.cores}`)

    // 1a-2: 他の時冠がいなくても自身には+1される（Q8690）
    const s2 = setupMain("p1")
    s2.players.p1.hand = ["BS55-063"]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "単独召喚")
    const chrono2 = s2.players.p1.field.spirits.find((x) => x.cardId === "BS55-063")!
    assert(chrono2.cores === 2, `他の時冠不在でも自身+1 期待 2、実際 ${chrono2.cores}`)
}

{
    // 1b: Lv2・カウント3以下で「時冠」スピリットが相手ライフを減らすと転醒（Q8691）
    const s = setupMain("p1")
    s.phase = "attack"
    s.interactiveTargets = true
    putOnField(s, "p1", "BS55-063", 3) // Lv2
    const jikan = putOnField(s, "p1", "T2467-JIKAN", 1)
    assert(act(s, "p1", { type: "attack", instanceId: jikan.instanceId }).ok, "時冠アタック")
    assert(act(s, "p2", { type: "pass" }).ok && act(s, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(s, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "転醒の確認が出る")
    resolveAllChoices(s, acceptChoice)
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === "BS55-063_B"), "時の狭間へ転醒した")
    assert(countOf(s, "p1") === 1, `カウント+1 期待 1、実際 ${countOf(s, "p1")}`)

    // 1b-2: カウント4以上では転醒しない
    const s4 = setupMain("p1")
    s4.phase = "attack"
    addCount(s4, "p1", 4)
    putOnField(s4, "p1", "BS55-063", 3) // Lv2
    const jikan4 = putOnField(s4, "p1", "T2467-JIKAN", 1)
    assert(act(s4, "p1", { type: "attack", instanceId: jikan4.instanceId }).ok, "アタック")
    assert(act(s4, "p2", { type: "pass" }).ok && act(s4, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(s4, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(s4.players.p1.field.spirits.some((x) => x.cardId === "BS55-063"), "カウント4では転醒しない")

    // 1b-3: Lv1 では転醒しない
    const sLv1 = setupMain("p1")
    sLv1.phase = "attack"
    putOnField(sLv1, "p1", "BS55-063", 1) // Lv1
    const jikan1 = putOnField(sLv1, "p1", "T2467-JIKAN", 1)
    assert(act(sLv1, "p1", { type: "attack", instanceId: jikan1.instanceId }).ok, "アタック")
    assert(act(sLv1, "p2", { type: "pass" }).ok && act(sLv1, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(sLv1, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(sLv1.players.p1.field.spirits.some((x) => x.cardId === "BS55-063"), "Lv1では転醒しない")

    // 1c: 相手効果で場を離れるときも転醒できる
    const sLeave = setupMain("p2")
    putOnField(sLeave, "p1", "BS55-063", 3) // Lv2
    sLeave.players.p2.hand = ["T2467-MAGIC-DESTROY-SP"]
    assert(act(sLeave, "p2", { type: "castMagic", handIndex: 0 }).ok, "破壊マジック使用")
    assert(sLeave.players.p1.field.nexuses.some((n) => n.cardId === "BS55-063_B"), "相手効果離脱で転醒した")
}

// =========================================================================
// 2. BS55-063_B（時の狭間）転醒/破壊時 & Lv2残存
// =========================================================================
{
    // 2a: 転醒時、相手がマジックを破棄しない→お互いの非時冠コスト8以下S/Uすべて破壊（時冠・コスト9は残る）
    const s = setupMain("p2")
    s.interactiveTargets = true
    const chrono = putOnField(s, "p1", "BS55-063", 3)
    const ownJikan = putOnField(s, "p1", "T2467-JIKAN", 1)
    const ownNon8 = putOnField(s, "p1", "T2467-NON-JIKAN-8", 1)
    const oppNon8 = putOnField(s, "p2", "T2467-NON-JIKAN-8", 1)
    const oppNon9 = putOnField(s, "p2", "T2467-NON-JIKAN-9", 1)
    const oppUlt7 = putOnField(s, "p2", "T2467-ULT-7", 1)
    s.players.p2.hand = ["T2467-MAGIC-DESTROY-SP", "T2467-MAGIC-PLAIN"]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }).ok, "破壊マジック")
    resolveAllChoices(s, (c) => {
        if (c.kind === "target" && c.candidates.includes(chrono.instanceId)) return { instanceId: chrono.instanceId }
        if (c.pid === "p2" && c.optional) return {} // Q8692：破棄しない選択
        return acceptChoice(c)
    })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === "BS55-063_B"), "転醒した")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownJikan.instanceId), "自分の時冠は残る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownNon8.instanceId), "自分の非時冠コスト8は破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppNon8.instanceId), "相手の非時冠コスト8は破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppNon9.instanceId), "相手のコスト9は残る")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt7.instanceId), "相手の非時冠U7は破壊")

    // 2b: 相手がマジック1枚を破棄したら破壊は起きない（Q8692）
    const sPay = setupMain("p2")
    sPay.interactiveTargets = true
    const chronoPay = putOnField(sPay, "p1", "BS55-063", 3)
    const oppTarget = putOnField(sPay, "p2", "T2467-NON-JIKAN-8", 1)
    sPay.players.p2.hand = ["T2467-MAGIC-DESTROY-SP", "T2467-MAGIC-PLAIN"]
    assert(act(sPay, "p2", { type: "castMagic", handIndex: 0 }).ok, "破壊マジック")
    resolveAllChoices(sPay, (c) => {
        if (c.kind === "target" && c.candidates.includes(chronoPay.instanceId)) return { instanceId: chronoPay.instanceId }
        return acceptChoice(c)
    })
    assert(sPay.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "マジック破棄で破壊されず残る")
    assert(sPay.players.p2.trashCards.includes("T2467-MAGIC-PLAIN"), "マジックがトラッシュへ")

    // 2c: 相手手札耐性があるなら破棄できず全破壊（Q8693）
    const sImm = setupMain("p2")
    putOnField(sImm, "p1", "BS55-063", 3)
    putOnField(sImm, "p2", "T2467-HAND-IMMUNE", 1)
    const oppImmVictim = putOnField(sImm, "p2", "T2467-NON-JIKAN-8", 1)
    sImm.players.p2.hand = ["T2467-MAGIC-DESTROY-SP", "T2467-MAGIC-PLAIN"]
    assert(act(sImm, "p2", { type: "castMagic", handIndex: 0 }).ok, "破壊マジック")
    assert(!sImm.players.p2.field.spirits.some((x) => x.instanceId === oppImmVictim.instanceId), "手札耐性で破棄できず破壊")
    assert(sImm.players.p2.hand.includes("T2467-MAGIC-PLAIN"), "手札マジックは残ったまま")

    // 2d: 破壊時（BS55-063_B-e1b）でも発揮する
    const sDes = setupMain("p2")
    putOnField(sDes, "p1", "BS55-063_B", 1)
    const oppDesVictim = putOnField(sDes, "p2", "T2467-NON-JIKAN-8", 1)
    sDes.players.p2.hand = ["T2467-MAGIC-DESTROY-NX"]
    assert(act(sDes, "p2", { type: "castMagic", handIndex: 0 }).ok, "ネクサス破壊マジック")
    assert(!sDes.players.p2.field.spirits.some((x) => x.instanceId === oppDesVictim.instanceId), "破壊時効果で非時冠8が破壊された")

    // 2e: Lv2『自分のアタックステップ』自分の時冠スピリットが相手効果で破壊→手札1枚破棄で疲労残存
    const sRev = setupMain("p1")
    sRev.phase = "attack"
    putOnField(sRev, "p1", "BS55-063_B", 1) // Lv2
    const jikanRev = putOnField(sRev, "p1", "T2467-JIKAN", 1)
    const nonJikanRev = putOnField(sRev, "p1", "T2467-NON-JIKAN-8", 1)
    sRev.players.p1.hand = ["T2467-OTHER-5"]
    sRev.players.p2.hand = ["T2467-MAGIC-DESTROY-SP"]
    assert(act(sRev, "p1", { type: "attack", instanceId: nonJikanRev.instanceId }).ok, "アタック開始")
    sRev.interactiveTargets = true
    assert(act(sRev, "p2", { type: "castMagic", handIndex: 0 }).ok, "相手フラッシュ破壊")
    resolveAllChoices(sRev, (c) => {
        if (c.kind === "target" && c.candidates.includes(jikanRev.instanceId)) return { instanceId: jikanRev.instanceId }
        return acceptChoice(c)
    })
    assert(sRev.players.p1.field.spirits.some((x) => x.instanceId === jikanRev.instanceId && x.isRested), "時冠が手札1枚破棄で疲労残存")
    assert(sRev.players.p1.hand.length === 0, "手札1枚を破棄した")
}

// =========================================================================
// 3. BS55-RV006（ティンダロ・ハウンド）F55C-2 転醒誘発・召喚時・最高Lv
// =========================================================================
{
    // 3a: 自分の転醒前スピリットが転醒→手札から無償召喚＆召喚時コア+1
    const s = setupMain("p2")
    putOnField(s, "p1", "BS55-063", 3)
    s.players.p1.hand = ["BS55-RV006"]
    s.players.p2.hand = ["T2467-MAGIC-DESTROY-SP"]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }).ok, "破壊→転醒")
    const hound = s.players.p1.field.spirits.find((x) => x.cardId === "BS55-RV006")
    assert(hound !== undefined, "自分の転醒で手札から無償召喚された")
    assert(hound!.cores === 2, `召喚時コア+1 期待 2、実際 ${hound!.cores}`)

    // 3b: 相手の転醒前ネクサスが転醒→自分の手札から無償召喚
    const sOpp = setupMain("p1")
    putOnField(sOpp, "p2", "T2467-FLIP-NX", 1)
    sOpp.players.p1.hand = ["T2467-MAGIC-DESTROY-NX", "BS55-RV006"]
    assert(act(sOpp, "p1", { type: "castMagic", handIndex: 0 }).ok, "相手ネクサス破壊→転醒")
    assert(sOpp.players.p2.field.nexuses.some((n) => n.cardId === "T2467-FLIP-NX_B"), "相手ネクサスが転醒した")
    assert(sOpp.players.p1.field.spirits.some((x) => x.cardId === "BS55-RV006"), "相手ネクサス転醒で自分の手札から無償召喚")

    // 3c: 〔重複不可〕手札に2枚あっても1枚しか出ない
    const sDup = setupMain("p1")
    putOnField(sDup, "p2", "T2467-FLIP-NX", 1)
    sDup.players.p1.hand = ["T2467-MAGIC-DESTROY-NX", "BS55-RV006", "BS55-RV006"]
    assert(act(sDup, "p1", { type: "castMagic", handIndex: 0 }).ok, "相手ネクサス転醒")
    const hounds = sDup.players.p1.field.spirits.filter((x) => x.cardId === "BS55-RV006")
    assert(hounds.length === 1, `重複不可で1体のみ召喚 期待 1、実際 ${hounds.length}`)

    // 3d: Lv2/3＆カウント2以上で自分の「時冠」スピリットすべてが最高Lv扱い
    const sLv = setupMain("p1")
    const houndLv = putOnField(sLv, "p1", "BS55-RV006", 3) // Lv2
    const jikanLv = putOnField(sLv, "p1", "T2467-JIKAN", 1) // 素Lv1、最高Lv3
    const nonJikanLv = putOnField(sLv, "p1", "T2467-OTHER-5", 1)
    const oppJikanLv = putOnField(sLv, "p2", "T2467-JIKAN", 1)
    refreshLevelAsOverrides(sLv)
    assert(currentLevel(jikanLv).level === 1, "カウント0では素Lv1")
    addCount(sLv, "p1", 1)
    refreshLevelAsOverrides(sLv)
    assert(currentLevel(jikanLv).level === 1, "カウント1では素Lv1")
    addCount(sLv, "p1", 1) // カウント2
    refreshLevelAsOverrides(sLv)
    assert(currentLevel(jikanLv).level === 3, `カウント2・Lv2で時冠は最高Lv3 実際 ${currentLevel(jikanLv).level}`)
    assert(currentLevel(houndLv).level === 3, `自身も時冠なので最高Lv3 実際 ${currentLevel(houndLv).level}`)
    assert(currentLevel(nonJikanLv).level === 1, "非時冠はLv1のまま")
    assert(currentLevel(oppJikanLv).level === 1, "相手の時冠はLv1のまま")
    houndLv.cores = 1 // Lv1へ下げる
    refreshLevelAsOverrides(sLv)
    assert(currentLevel(jikanLv).level === 1, "Lv1では効かない")
}

// =========================================================================
// 4. BS55-X05（億年樹ガウル・シダー）旋風2 & Cブレイク4（F55C-12）
// =========================================================================
{
    const s = setupMain("p1")
    s.phase = "attack"
    addCount(s, "p1", 8) // 2回目テスト用に8
    const cedar = putOnField(s, "p1", "BS55-X05", 4) // Lv2
    const oppSp1 = putOnField(s, "p2", "T2467-NON-JIKAN-8", 3)
    const oppUlt = putOnField(s, "p2", "T2467-ULT-7", 2)
    const oppArmorG = putOnField(s, "p2", "T2467-ARMOR-GREEN", 3) // Q8717：緑耐性
    const oppNx = putOnField(s, "p2", "T2467-HAND-IMMUNE", 2)
    const oppGw = putOnField(s, "p2", "T2467-OPP-GW", 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp1.instanceId }
    oppSp1.soulCoreOn = true

    assert(act(s, "p1", { type: "attack", instanceId: cedar.instanceId }).ok, "ガウル・シダーアタック")
    // 4a: 旋風2で相手2体が重疲労
    const heavyCount = [oppSp1, oppUlt, oppArmorG].filter((x) => x.heavyRested === true).length
    assert(heavyCount === 2, `旋風2で2体重疲労 期待 2、実際 ${heavyCount}`)
    // 4b: Cブレイク4が発動しカウントが8→4
    assert(countOf(s, "p1") === 4, `Cブレイク4でカウント-4 期待 4、実際 ${countOf(s, "p1")}`)

    // 相手フラッシュ：創界神の【神技：1】が使えない（Q8715）
    const gwSkillTry = act(s, "p2", { type: "activateAbility", instanceId: oppGw.instanceId, effectId: "T2467-OPP-GW-e1" })
    assert(!gwSkillTry.ok, "Cブレイク中は相手創界神の【神技】のコア移動不可（Q8715）")

    const oppSpNoSoul = putOnField(s, "p2", "T2467-NON-JIKAN-9", 3)
    // 相手自身の効果による自分の場のコア移動が効かない（Q8715）
    s.players.p2.hand = ["T2467-SELF-CORE-MOVE"]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }).ok, "相手自身コア移動マジック使用")
    assert(oppSpNoSoul.cores === 3, `相手自身の効果では通常コアは動かない（Q8715）期待 3、実際 ${oppSpNoSoul.cores}`)

    // 自分（ガウル・シダー側）の効果では相手のコアを移動できる（Q8716）
    s.players.p1.hand = ["T2467-OPP-CORE-REMOVE"]
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }).ok, "自分側のコア除去マジック")
    resolveAllChoices(s, (c) => (c.candidates.includes(oppSpNoSoul.instanceId) ? { instanceId: oppSpNoSoul.instanceId } : acceptChoice(c)))
    s.interactiveTargets = false
    assert(oppSpNoSoul.cores === 2, `ガウル・シダー側の効果では相手コアを移動できる（Q8716）期待 2、実際 ${oppSpNoSoul.cores}`)

    // バトル終了→相手ターンメインステップへ進める
    assert(act(s, "p2", { type: "pass" }).ok && act(s, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(s, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(act(s, "p1", { type: "endTurn" }).ok, "p1 ターン終了→p2 メイン")
    assert(s.turnPlayer === "p2" && (s.phase as string) === "main", `p2 メイン期待、実際 ${s.turnPlayer}/${s.phase}`)

    // Q8715：相手メインステップの手動コア移動（通常コア）はスピリット・ネクサスとも不可
    assert(!act(s, "p2", { type: "moveCore", instanceId: oppSpNoSoul.instanceId, direction: "remove" }).ok, "相手スピリットの通常コア手動移動不可")
    assert(!act(s, "p2", { type: "moveCore", instanceId: oppNx.instanceId, direction: "remove" }).ok, "相手ネクサスの通常コア手動移動不可")

    // Q8718：[ソウルコア]は移動できる
    const beforeSp1Cores = oppSp1.cores
    const moveSoul = act(s, "p2", { type: "moveCore", instanceId: oppSp1.instanceId, direction: "remove", soulCore: true })
    assert(moveSoul.ok, `ソウルコアは移動できる（Q8718）: ${moveSoul.error ?? ""}`)
    assert(oppSp1.cores === beforeSp1Cores - 1, "ソウルコア1個分減った")

    // Q8718：リザーブからフィールドへの移動はできる
    assert(act(s, "p2", { type: "moveCore", instanceId: oppSpNoSoul.instanceId, direction: "add" }).ok, "リザーブ→フィールドは移動できる")

    // Q8717：緑耐性（【重装甲：緑】）を持つ相手スピリットのコアは移動できる
    assert(act(s, "p2", { type: "moveCore", instanceId: oppArmorG.instanceId, direction: "remove" }).ok, "緑耐性スピリットのコアは移動できる（Q8717）")

    // Q8715：コスト支払い（リザーブ0にしてスピリット上の通常コアから払おうとする）は不可
    const savedReserve = s.players.p2.reserve
    s.players.p2.reserve = 0
    s.players.p2.trashCores = Math.max(1, s.players.p2.trashCores)
    s.players.p2.soulCore = { zone: "trash" }
    s.players.p2.hand = ["T2467-MAGIC-PLAIN"]
    const payTry = act(s, "p2", { type: "castMagic", handIndex: 0, paySources: [{ instanceId: oppSpNoSoul.instanceId, count: 2 }] })
    assert(!payTry.ok, "相手スピリットの通常コアからコスト支払い不可（Q8715）")
    s.players.p2.reserve = savedReserve

    // 次の相手のエンドステップを超えると解除される
    assert(act(s, "p2", { type: "endTurn" }).ok, "p2 ターン終了→p1 メイン")
    assert(act(s, "p1", { type: "nextPhase" }).ok, "p1 アタックへ")
    // 【Cブレイク】はゲーム中1回なので、2回目のアタックではカウントが減らない
    cedar.isRested = false
    assert(act(s, "p1", { type: "attack", instanceId: cedar.instanceId }).ok, "2回目アタック")
    assert(countOf(s, "p1") === 4, `Cブレイクはゲーム中1回なので減らない 期待 4、実際 ${countOf(s, "p1")}`)
    assert(act(s, "p2", { type: "pass" }).ok && act(s, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(s, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(act(s, "p1", { type: "endTurn" }).ok, "次のp2ターンへ")
    assert(act(s, "p2", { type: "moveCore", instanceId: oppSpNoSoul.instanceId, direction: "remove" }).ok, "期間終了後は移動できる")
}

// =========================================================================
// 5. BS55-X07（五英雄 星霊の乙女メルティアナ）召喚/アタック時 & F55C-13
// =========================================================================
{
    // 5a: カウント1以下では黄耐性で防がれる／カウント2以上では貫通して破壊
    const sNoPierce = setupMain("p1")
    addCount(sNoPierce, "p1", 1)
    const oppArmorY1 = putOnField(sNoPierce, "p2", "T2467-ARMOR-YELLOW", 1)
    sNoPierce.players.p1.hand = ["BS55-X07"]
    assert(act(sNoPierce, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "カウント1召喚")
    assert(sNoPierce.players.p2.field.spirits.some((x) => x.instanceId === oppArmorY1.instanceId), "カウント1では黄耐性を貫通しない")
    assert(sNoPierce.players.p1.life === 6, "効果発揮後ライフ+1")

    const sPierce = setupMain("p1")
    addCount(sPierce, "p1", 2)
    const oppArmorY2 = putOnField(sPierce, "p2", "T2467-ARMOR-YELLOW", 1)
    sPierce.players.p1.hand = ["BS55-X07"]
    assert(act(sPierce, "p1", { type: "summon", handIndex: 0, cores: 2 }).ok, "カウント2召喚")
    assert(!sPierce.players.p2.field.spirits.some((x) => x.instanceId === oppArmorY2.instanceId), "カウント2以上で黄耐性を貫通して破壊")

    // 5b: ターンに1回（召喚時とアタック時で共有）。召喚時に使ったらアタック時では2回目が出ない（BP-12000は出る）
    const sOnce = setupMain("p1")
    sOnce.interactiveTargets = true
    const oppA = putOnField(sOnce, "p2", "T2467-NON-JIKAN-8", 1) // BP8000
    const oppB = putOnField(sOnce, "p2", "T2467-NON-JIKAN-9", 1) // BP9000
    sOnce.players.p1.hand = ["BS55-X07"]
    assert(act(sOnce, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "召喚")
    resolveAllChoices(sOnce, (c) => (c.kind === "target" ? { instanceId: oppA.instanceId } : acceptChoice(c)))
    assert(!sOnce.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "召喚時BP-で破壊")
    assert(sOnce.players.p1.life === 6, "召喚時ライフ+1")

    const meltiana = sOnce.players.p1.field.spirits.find((x) => x.cardId === "BS55-X07")!
    sOnce.phase = "attack"
    assert(act(sOnce, "p1", { type: "attack", instanceId: meltiana.instanceId }).ok, "同ターンアタック")
    resolveAllChoices(sOnce, (c) => (c.kind === "target" ? { instanceId: oppB.instanceId } : acceptChoice(c)))
    assert(!sOnce.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "アタック時BP-は発揮する")
    assert(sOnce.players.p1.life === 6, `ライフ+1はターン1回共有なので増えない 期待 6、実際 ${sOnce.players.p1.life}`)

    // 5b-2: 召喚時にライフ+1を断れば、同ターンのアタック時に使える
    const sDecline = setupMain("p1")
    sDecline.interactiveTargets = true
    sDecline.players.p1.hand = ["BS55-X07"]
    assert(act(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "召喚")
    resolveAllChoices(sDecline, () => ({})) // 断る
    assert(sDecline.players.p1.life === 5, "断ったので増えない")
    const mDec = sDecline.players.p1.field.spirits.find((x) => x.cardId === "BS55-X07")!
    sDecline.phase = "attack"
    assert(act(sDecline, "p1", { type: "attack", instanceId: mDec.instanceId }).ok, "同ターンアタック")
    resolveAllChoices(sDecline, acceptChoice)
    assert(sDecline.players.p1.life === 6, "召喚時に断っていればアタック時に使える")

    // 5c & 5d: Lv2/3『自分のアタックステップ』黄「起幻」はブロックされず、そのスピリットの効果のライフ増加を相手ライフ1トラッシュへ置換（F55C-13）
    const sRep = setupMain("p1")
    sRep.phase = "attack"
    putOnField(sRep, "p1", "BS55-X07", 2) // Lv2
    putOnField(sRep, "p1", "BS55-X07", 2) // 2体目（Q8723：2体いても1個のみ）
    const yKigen = putOnField(sRep, "p1", "T2467-YLW-KIGEN-LIFE", 1)
    const oppBlocker = putOnField(sRep, "p2", "T2467-NON-JIKAN-8", 1)
    const p2TrashBefore = sRep.players.p2.trashCores
    assert(act(sRep, "p1", { type: "attack", instanceId: yKigen.instanceId }).ok, "黄起幻アタック")
    assert(sRep.players.p1.life === 5, `置換したので自分ライフは増えない 期待 5、実際 ${sRep.players.p1.life}`)
    assert(sRep.players.p2.life === 4, `相手ライフ-1（2体でも1個のみ Q8723）期待 4、実際 ${sRep.players.p2.life}`)
    assert(sRep.players.p2.trashCores === p2TrashBefore + 1, "相手ライフのコアがトラッシュへ置かれた")
    // 黄「起幻」スピリットはブロックされない
    assert(act(sRep, "p2", { type: "pass" }).ok && act(sRep, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(!act(sRep, "p2", { type: "block", instanceId: oppBlocker.instanceId }).ok, "黄起幻はブロックされない")
    assert(act(sRep, "p2", { type: "takeLife" }).ok, "ライフ受け")

    // 5d-2: 非「起幻」黄スピリット・青「起幻」スピリット・マジックによるライフ増加は置換されない
    const sNoRep = setupMain("p1")
    sNoRep.phase = "attack"
    putOnField(sNoRep, "p1", "BS55-X07", 2)
    const yNonKigen = putOnField(sNoRep, "p1", "T2467-YLW-NONKIGEN-LIFE", 1)
    const bKigen = putOnField(sNoRep, "p1", "T2467-BLU-KIGEN-LIFE", 1)
    assert(act(sNoRep, "p1", { type: "attack", instanceId: yNonKigen.instanceId }).ok, "黄非起幻アタック")
    assert(sNoRep.players.p1.life === 6 && sNoRep.players.p2.life === 5, "非起幻黄スピリットは置換されない")
    assert(act(sNoRep, "p2", { type: "pass" }).ok && act(sNoRep, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(sNoRep, "p2", { type: "takeLife" }).ok, "ライフ受け")

    assert(act(sNoRep, "p1", { type: "attack", instanceId: bKigen.instanceId }).ok, "青起幻アタック")
    assert(sNoRep.players.p1.life === 7 && sNoRep.players.p2.life === 4, "青起幻スピリットは置換されない")
    // マジックによるライフ増加も置換されない
    sNoRep.players.p1.hand = ["T2467-MAGIC-LIFE"]
    assert(act(sNoRep, "p2", { type: "pass" }).ok, "相手フラッシュパス")
    assert(act(sNoRep, "p1", { type: "castMagic", handIndex: 0 }).ok, "ライフ回復マジック")
    assert(sNoRep.players.p1.life === 8 && sNoRep.players.p2.life === 4, "マジックのライフ増加は置換されない")
}

// =========================================================================
// 6. BS55-X09（創界神イザナギ＆イザナミ）神託・F55C-14・神技4・神域
// =========================================================================
{
    // 6a: 配置時《神託》（霊獣/樹魔＆コスト3以上のみコア+1）
    const s = setupMain("p1")
    s.players.p1.hand = ["BS55-X09"]
    s.players.p1.deck = ["T2467-REIJUU-3", "T2467-REIJUU-2", "T2467-JUMAG-5", "T2467-OTHER-5"]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }).ok, "創界神配置")
    const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === "BS55-X09")!
    assert(gw.cores === 2, `配置時神託（霊獣3・樹魔5の2枚ヒット、霊獣2は外れ）期待 2、実際 ${gw.cores}`)

    // 召喚時《神託》
    s.players.p1.hand = ["T2467-REIJUU-3", "T2467-REIJUU-2"]
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "霊獣コスト3召喚")
    assert(gw.cores === 3, `召喚時神託+1 期待 3、実際 ${gw.cores}`)
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }).ok, "霊獣コスト2召喚")
    assert(gw.cores === 3, "コスト2では神託しない")

    // 6b: F55C-14（本来のシンボル2つを緑1・紫1としても扱う：軽減・色数・UI面）
    const sSym = setupMain("p1")
    const gwSym = putOnField(sSym, "p1", "BS55-X09", 0)
    refreshLevelAsOverrides(sSym)
    const faces = instanceSymbolFaces(gwSym)
    assert(faces.length === 2, `シンボル数 期待 2、実際 ${faces.length}`)
    assert(faces[0]!.includes("god") && faces[0]!.includes("green") && !faces[0]!.includes("purple"), `1つ目は神/緑: ${JSON.stringify(faces[0])}`)
    assert(faces[1]!.includes("god") && faces[1]!.includes("purple") && !faces[1]!.includes("green"), `2つ目は神/紫: ${JSON.stringify(faces[1])}`)
    assert(ownSymbolColorCount(sSym.players.p1) === 2, `単体でシンボル2色 期待 2、実際 ${ownSymbolColorCount(sSym.players.p1)}`)
    assert(effectiveCost(sSym, "p1", getCard("T2467-RED-GG")) === 4, `緑緑軽減は緑1のみ軽減（5-1=4）実際 ${effectiveCost(sSym, "p1", getCard("T2467-RED-GG"))}`)
    assert(effectiveCost(sSym, "p1", getCard("T2467-RED-GP")) === 3, `緑紫軽減は2軽減（5-2=3）実際 ${effectiveCost(sSym, "p1", getCard("T2467-RED-GP"))}`)
    assert(effectiveCost(sSym, "p1", getCard("T2467-RED-GOD2")) === 3, `神神軽減は2軽減（5-2=3）実際 ${effectiveCost(sSym, "p1", getCard("T2467-RED-GOD2"))}`)
    assert(effectiveCost(sSym, "p1", getCard("T2467-RED-GGOD")) === 3, `緑神軽減は2軽減（5-2=3）実際 ${effectiveCost(sSym, "p1", getCard("T2467-RED-GGOD"))}`)
    assert(countSymbols(sSym.players.p1, ["green"]) === 1, "緑シンボル数は1")
    assert(countSymbols(sSym.players.p1, ["purple"]) === 1, "紫シンボル数は1")
    assert(countSymbols(sSym.players.p1, ["god"]) === 2, "神シンボル数は2")

    // 6c: 【神技：4】お互いのアタックステップのフラッシュでコア4個をボイドへ置き、トラッシュのコスト3/5/7「黄泉」/「神産」を無償召喚（神託なし・ターン1回）
    const sSkill = setupMain("p1")
    sSkill.phase = "attack"
    const gwSk = putOnField(sSkill, "p1", "BS55-X09", 8)
    const attacker = putOnField(sSkill, "p1", "T2467-OTHER-5", 1)
    sSkill.players.p1.trashCards = ["T2467-YOMI-4", "T2467-REIJUU-3"]
    assert(act(sSkill, "p1", { type: "attack", instanceId: attacker.instanceId }).ok, "アタック")
    assert(act(sSkill, "p2", { type: "pass" }).ok, "相手フラッシュパス")
    assert(act(sSkill, "p1", { type: "activateAbility", instanceId: gwSk.instanceId, effectId: "BS55-X09-e2" }).ok, "神技4起動")
    assert(sSkill.players.p1.field.spirits.some((x) => x.cardId === "T2467-REIJUU-3"), "コスト3「黄泉」が無償召喚された")
    assert(gwSk.cores === 4, `コア4個支払い＋神託なし 期待 4、実際 ${gwSk.cores}`)
    sSkill.players.p1.trashCards.push("T2467-JUMAG-5")
    assert(act(sSkill, "p2", { type: "pass" }).ok, "相手フラッシュパスで優先権戻す")
    const skill2 = act(sSkill, "p1", { type: "activateAbility", instanceId: gwSk.instanceId, effectId: "BS55-X09-e2" })
    assert(!skill2.ok && skill2.error.includes("すでに使いました"), `神技はターン1回: ${skill2.error}`)

    // 6d: 【神域】Lv2『自分のアタックステップ』霊獣/樹魔アタック中は相手バースト発揮不可（Q23210）
    const sDom = setupMain("p1")
    sDom.phase = "attack"
    putOnField(sDom, "p1", "BS55-X09", 2) // Lv2
    const reijuu = putOnField(sDom, "p1", "T2467-REIJUU-3", 1)
    placeBurst(sDom, "p2", "T2467-BURST-LIFE")
    sDom.players.p2.hand = []
    assert(act(sDom, "p1", { type: "attack", instanceId: reijuu.instanceId }).ok, "霊獣アタック")
    assert(act(sDom, "p2", { type: "pass" }).ok && act(sDom, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(sDom, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(sDom.players.p2.hand.length === 0, "神域により相手バースト効果は発揮できずドローしない（Q23210）")

    // 6d-2: 別系統のアタックでは相手バーストが発揮する
    const sDomOther = setupMain("p1")
    sDomOther.phase = "attack"
    putOnField(sDomOther, "p1", "BS55-X09", 2)
    const otherAtk = putOnField(sDomOther, "p1", "T2467-OTHER-5", 1)
    placeBurst(sDomOther, "p2", "T2467-BURST-LIFE")
    sDomOther.players.p2.hand = []
    assert(act(sDomOther, "p1", { type: "attack", instanceId: otherAtk.instanceId }).ok, "別系統アタック")
    assert(act(sDomOther, "p2", { type: "pass" }).ok && act(sDomOther, "p1", { type: "pass" }).ok, "フラッシュ通過")
    assert(act(sDomOther, "p2", { type: "takeLife" }).ok, "ライフ受け")
    assert(!sDomOther.players.p2.burstSet && sDomOther.players.p2.hand.length === 1, "別系統アタックではバーストが発揮する")
}

console.log("part2467 ok")
