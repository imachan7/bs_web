// smoke パート2508：CB17 u03（CB17-033〜046・14枚15面）と部品 C17A-8・C17A-9・C16A-2 の検証
import { act as rawAct, assert, createGame, getCard, putOnField, type GameState, type PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { boardResistanceAgainst, instColors, matchesTarget, symbolUnitsForInstance } from "../../shared/rules"
import type { CardData, CardInstance, GameAction } from "../../server/src/type"

const VANILLA = "BS01-001"

const TEST_CARDS: CardData[] = [
    {
        cardId: "T2508-VANILLA",
        name: "テストバニラ",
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
        effect: "",
        effects: [],
    },
    {
        cardId: "T2508-BIG",
        name: "テスト高BP",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 15000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2508-RIDER-METSU",
        name: "テスト滅ライダー",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["仮面", "冥主"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの召喚時』自分はデッキから1枚ドローする。",
        effects: [
            {
                id: "T2508-RIDER-METSU-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2508-DOUMA-MAGIC",
        name: "テスト導魔マジック",
        type: "magic",
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["導魔"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2508-DOUMA-MAGIC-f1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2508-ZEROONE-5",
        name: "ゼロワン5",
        type: "spirit",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2508-ZEROONE-6",
        name: "ゼロワン6",
        type: "spirit",
        colors: ["green"],
        cost: 6,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2508-NAKI-NO-KAMEN",
        name: "亡テスト",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["仇敵"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2508-GW",
        name: "テスト創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    } as unknown as CardData,
    {
        cardId: "T2508-IMMUNE-SP",
        name: "テスト耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2508-IMMUNE-SP-e1",
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"],
                },
            },
        ],
    },
    {
        cardId: "T2508-COST0",
        name: "テストコスト0",
        type: "spirit",
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of TEST_CARDS) {
    if (!CARD_DB.has(c.cardId)) CARD_DB.set(c.cardId, c)
}

function act(s: GameState, pid: PlayerId, a: GameAction): string | null {
    return rawAct(s, pid, a)
}

function makeGame(seed: string, interactive = false): GameState {
    const s = createGame(
        seed,
        { p1: "P1", p2: "P2" },
        {
            p1: { [VANILLA]: 40 },
            p2: { [VANILLA]: 40 },
        },
    )
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainChoices(s: GameState): void {
    for (let guard = 0; guard < 30 && s.pendingChoice !== null; guard += 1) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.optional) {
            act(s, pc.pid, { type: "resolveChoice" })
        } else {
            break
        }
    }
}

function runEff(s: GameState, owner: PlayerId, self: CardInstance | null, cardId: string, effId: string): void {
    const card = getCard(cardId)
    const e = card.effects.find((x) => x.id === effId)
    assert(e !== undefined, `${cardId}: effect ${effId} がある`)
    if (e!.kind === "triggered" || e!.kind === "burst") {
        resolveAction(
            s,
            owner,
            self,
            e!.action,
            undefined,
            card.colors,
            card.type,
            undefined,
            undefined,
            cardId,
            undefined,
            e!.kind === "burst" ? true : undefined,
        )
        drainChoices(s)
    } else {
        assert(false, `${cardId}: ${effId} は triggered/burst ではない (${e!.kind})`)
    }
}

// CB17-033 仮面ライダー滅 アークスコーピオン
{
    const s = makeGame("cb17-033")
    const c = getCard("CB17-033")
    assert(c.effects.length === 2, "CB17-033: 効果2節")
    const self = putOnField(s, "p1", "CB17-033", 2)
    const opp1 = putOnField(s, "p2", "T2508-VANILLA", 3) // 消滅する
    const opp2 = putOnField(s, "p2", "T2508-VANILLA", 4) // 1コア残る
    s.players.p1.trashCards = ["T2508-RIDER-METSU"]
    s.players.p1.deck = ["T2508-VANILLA", "T2508-VANILLA"]
    s.players.p1.reserve = 5
    runEff(s, "p1", self, "CB17-033", "CB17-033-e1")
    assert(opp1.cores === 0 || !s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB17-033-e1: opp1 3コア除去で消滅")
    assert(opp2.cores === 1, `CB17-033-e1: opp2は4→1コア残る (got ${opp2.cores})`)

    // e2: シンボル追加（最大3個・自身除く・自アタックステップLv2以上）
    const sE2 = makeGame("cb17-033-e2")
    const selfE2 = putOnField(sE2, "p1", "CB17-033", 2)
    sE2.turnPlayer = "p1"
    sE2.phase = "attack"
    refreshLevelAsOverrides(sE2)
    assert(symbolUnitsForInstance(selfE2).length === 1, `CB17-033-e2: 他該当0体なら1シンボル (got ${symbolUnitsForInstance(selfE2).length})`)
    putOnField(sE2, "p1", "T2508-RIDER-METSU", 1)
    putOnField(sE2, "p1", "T2508-RIDER-METSU", 1)
    refreshLevelAsOverrides(sE2)
    assert(symbolUnitsForInstance(selfE2).length === 3, `CB17-033-e2: 他該当2体なら+2で計3シンボル (got ${symbolUnitsForInstance(selfE2).length})`)
    putOnField(sE2, "p1", "T2508-RIDER-METSU", 1)
    putOnField(sE2, "p1", "T2508-RIDER-METSU", 1)
    refreshLevelAsOverrides(sE2)
    assert(symbolUnitsForInstance(selfE2).length === 4, `CB17-033-e2: 他該当4体でも上限+3で計4シンボル (got ${symbolUnitsForInstance(selfE2).length})`)
    sE2.phase = "main"
    refreshLevelAsOverrides(sE2)
    assert(symbolUnitsForInstance(selfE2).length === 1, "CB17-033-e2: メインステップでは増えない")
    sE2.phase = "attack"
    selfE2.cores = 1
    refreshLevelAsOverrides(sE2)
    assert(symbolUnitsForInstance(selfE2).length === 1, "CB17-033-e2: Lv1では増えない")
}

// CB17-034 クレイドールエクストリーム
{
    const s = makeGame("cb17-034")
    const c = getCard("CB17-034")
    assert(c.effects.length === 4, "CB17-034: 効果4節")
    const e1 = c.effects.find((e) => e.id === "CB17-034-e1")!
    assert(e1.kind === "kourin" && e1.window.timing === "flash" && e1.window.phase === "attack" && e1.window.turn === "both", "CB17-034-e1 kourin window")
    const self = putOnField(s, "p1", "CB17-034", 3)
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", self, { nameContains: "ドーパント" }), "CB17-034-e2: 場で「ドーパント」扱い")
    const opp = putOnField(s, "p2", "T2508-VANILLA", 4)
    const trashBefore = s.players.p2.trashCores
    runEff(s, "p1", self, "CB17-034", "CB17-034-e3")
    assert(opp.cores === 1, `CB17-034-e3: 相手3コアをトラッシュへ (got ${opp.cores})`)
    assert(s.players.p2.trashCores === trashBefore + 3, `CB17-034-e3: トラッシュ+3 (got ${s.players.p2.trashCores - trashBefore})`)
}

// CB17-035 仮面ライダー滅亡迅雷
{
    const s = makeGame("cb17-035")
    const c = getCard("CB17-035")
    assert(c.effects.length === 2, "CB17-035: 効果2節")
    const e1 = c.effects.find((e) => e.id === "CB17-035-e1")!
    assert(e1.kind === "burst" && e1.event === "ownSpiritDestroyed" && e1.byOpponentEffectOnly === true, "CB17-035-e1 burst")
    const opp = putOnField(s, "p2", "T2508-VANILLA", 4)
    s.players.p1.trashCards = Array(6).fill("T2508-RIDER-METSU") // 冥主6枚 → 6/3 = 2コア
    runEff(s, "p1", null, "CB17-035", "CB17-035-e1")
    assert(opp.cores === 2, `CB17-035-e1: 6枚/3=2コア除去 (got ${opp.cores})`)

    // e2: 他自スピリット破壊→相手ライフ1個リザーブ
    const s2 = makeGame("cb17-035-e2")
    const self = putOnField(s2, "p1", "CB17-035", 2)
    const ally = putOnField(s2, "p1", "T2508-VANILLA", 1)
    const lifeBefore = s2.players.p2.life
    runEff(s2, "p1", self, "CB17-035", "CB17-035-e2")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "CB17-035-e2: 味方破壊")
    assert(s2.players.p2.life === lifeBefore - 1, "CB17-035-e2: 相手ライフ-1")
}

// CB17-036 仮面ライダーW ヒートメタル ［2］（C16A-2 含む）
{
    const s = makeGame("cb17-036")
    const c = getCard("CB17-036")
    assert(c.effects.length === 3, "CB17-036: 効果3節")
    const self = putOnField(s, "p1", "CB17-036", 1)
    const resBefore = s.players.p1.reserve
    runEff(s, "p1", self, "CB17-036", "CB17-036-e1")
    assert(s.players.p1.reserve === resBefore + 1, "CB17-036-e1: リザーブ+1")
    const e3 = c.effects.find((e) => e.id === "CB17-036-e3")!
    assert(e3.kind === "treatCountAsZeroForRebirth" && e3.zeroRebirthOnly === true, "CB17-036-e3 C16A-2")
    assert(e3.kind === "treatCountAsZeroForRebirth" && Array.isArray(e3.levels) && !e3.levels.includes(1) && e3.levels.includes(2), "CB17-036-e3 Lv2-3のみ")
}

// CB17-037 仮面ライダーW ルナトリガー ［2］
{
    const s = makeGame("cb17-037")
    const self = putOnField(s, "p1", "CB17-037", 1)
    const gw = putOnField(s, "p2", "T2508-GW", 5)
    runEff(s, "p1", self, "CB17-037", "CB17-037-e1")
    assert(gw.cores === 0, "CB17-037-e1: 創界神5コア→0")
    assert(self.cores === 3, `CB17-037-e1: 5個ボイド送りで自身+2コア (1→3, got ${self.cores})`)

    // 動かない: 4個以下では増えない
    const s2 = makeGame("cb17-037-b")
    const self2 = putOnField(s2, "p1", "CB17-037", 1)
    const gw2 = putOnField(s2, "p2", "T2508-GW", 4)
    runEff(s2, "p1", self2, "CB17-037", "CB17-037-e1")
    assert(gw2.cores === 0, "CB17-037-e1: 創界神4コア→0")
    assert(self2.cores === 1, `CB17-037-e1: 4個以下では増えない (got ${self2.cores})`)
}

// CB17-038 仮面ライダーゼロワン リアライジングホッパー
{
    const s = makeGame("cb17-038")
    const self = putOnField(s, "p1", "CB17-038", 3)
    const oppRested = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppRested.isRested = true
    runEff(s, "p1", self, "CB17-038", "CB17-038-e2")
    assert(s.players.p2.field.spirits.length === 0, "CB17-038-e2: 疲労相手をデッキ下へ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === "T2508-VANILLA", "CB17-038-e2: デッキ下に入った")
}

// CB17-039 仮面ライダージョーカー ［2］
{
    const s = makeGame("cb17-039")
    const c = getCard("CB17-039")
    const self = putOnField(s, "p1", "CB17-039", 3)
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", self, { nameContains: "仮面ライダーW" }), "CB17-039-e1: 仮面ライダーW 扱い")
    const e2 = c.effects.find((e) => e.id === "CB17-039-e2")!
    assert(e2.kind === "burst" && e2.event === "ownLifeDamaged", "CB17-039-e2 burst ownLifeDamaged")
    s.players.p1.life = 3
    const oppRested = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppRested.isRested = true
    const oppFresh1 = putOnField(s, "p2", "T2508-VANILLA", 1)
    const oppFresh2 = putOnField(s, "p2", "T2508-VANILLA", 1)
    runEff(s, "p1", null, "CB17-039", "CB17-039-e2")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB17-039-e2: 元から疲労の相手はデッキ下")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh1.instanceId) && oppFresh1.isRested, "CB17-039-e2: 新規疲労1は場に残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh2.instanceId) && oppFresh2.isRested, "CB17-039-e2: 新規疲労2は場に残る")
}

// CB17-040 仮面ライダーゼロツー（イズ）
{
    const s = makeGame("cb17-040")
    const self = putOnField(s, "p1", "CB17-040", 3)
    const z1 = putOnField(s, "p1", "T2508-ZEROONE-6", 1)
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", self, { nameContains: "飛電インテリジェンス社長秘書・イズ" }), "CB17-040-e1: 社長秘書・イズ扱い")
    s.turnPlayer = "p1"
    const spiritAttempt = { actorPid: "p2" as PlayerId, sourceType: "spirit" as const, sourceColors: ["red" as const], op: "destroy" as const, scope: "targeted" as const }
    const magicAttempt = { actorPid: "p2" as PlayerId, sourceType: "magic" as const, sourceColors: ["red" as const], op: "destroy" as const, scope: "targeted" as const }
    assert(boardResistanceAgainst(s, "p1", z1, spiritAttempt) !== null, "CB17-040-e2b: 自ターンはゼロワンにスピリット耐性")
    assert(boardResistanceAgainst(s, "p1", self, spiritAttempt) !== null, "CB17-040-e2a: 自ターンは自身にもスピリット耐性")
    assert(boardResistanceAgainst(s, "p1", z1, magicAttempt) === null, "CB17-040-e2: マジックには耐性なし")
    s.turnPlayer = "p2"
    assert(boardResistanceAgainst(s, "p1", z1, spiritAttempt) === null, "CB17-040-e2: 相手ターンは耐性なし")

    // e3: リアライジング疲労→疲労相手デッキ下＆相手ライフ2個トラッシュ
    s.turnPlayer = "p1"
    const real = putOnField(s, "p1", "CB17-038", 1)
    const oppR = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppR.isRested = true
    const lifeBefore = s.players.p2.life
    runEff(s, "p1", self, "CB17-040", "CB17-040-e3")
    assert(real.isRested, "CB17-040-e3: リアライジングを疲労")
    assert(s.players.p2.life === lifeBefore - 2, `CB17-040-e3: 相手ライフ-2 (got ${s.players.p2.life})`)
}

// CB17-041 仮面ライダーアクセルブースター ［2］
{
    const s = makeGame("cb17-041")
    const self = putOnField(s, "p1", "CB17-041", 3)
    const oppR = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppR.isRested = true
    runEff(s, "p1", self, "CB17-041", "CB17-041-e2")
    assert(s.players.p2.field.spirits.length === 0, "CB17-041-e2: 疲労相手デッキ下")
    assert(self.cores === 5, `CB17-041-e2: 戻したとき自身+2コア (3→5, got ${self.cores})`)

    // 動かない: 疲労相手なしなら増えない
    runEff(s, "p1", self, "CB17-041", "CB17-041-e2")
    assert(self.cores === 5, "CB17-041-e2: 戻せなければ増えない")
}

// CB17-042 仮面ライダーオルトロスバルカン
{
    const s = makeGame("cb17-042")
    const c = getCard("CB17-042")
    const e1 = c.effects.find((e) => e.id === "CB17-042-e1")!
    const nakiNoKamen = putOnField(s, "p1", "T2508-NAKI-NO-KAMEN", 1)
    assert(e1.kind === "kourin" && !matchesTarget(s, "p1", nakiNoKamen, e1.filter as Parameters<typeof matchesTarget>[3]), "CB17-042-e1: 仮面を持たない「亡」には煌臨不可")
    const self = putOnField(s, "p1", "CB17-042", 3)
    const opp1 = putOnField(s, "p2", "T2508-VANILLA", 3)
    runEff(s, "p1", self, "CB17-042", "CB17-042-e2")
    assert(opp1.isRested, "CB17-042-e2: 相手全疲労")
    assert(opp1.cores === 0 || !s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB17-042-e2: 疲労相手から3コアリザーブで消滅")
}

// CB17-043 仮面ライダーブラーボ キングドリアンアームズ（C17A-8）
{
    const s = makeGame("cb17-043")
    const self = putOnField(s, "p1", "CB17-043", 3)
    refreshLevelAsOverrides(s)
    const colors = instColors(self)
    assert(colors.length === 1 && colors[0] === "green", `CB17-043-e1: 色自体は緑1色のまま (got ${colors.join(",")})`)
    const ally = putOnField(s, "p1", "T2508-VANILLA", 1)
    const oppFresh = putOnField(s, "p2", "T2508-VANILLA", 1)
    const oppRested = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppRested.isRested = true
    const oppAlreadyHeavy = putOnField(s, "p2", "T2508-VANILLA", 1)
    oppAlreadyHeavy.isRested = true
    oppAlreadyHeavy.heavyRested = true
    const oppImmune = putOnField(s, "p2", "T2508-IMMUNE-SP", 1)
    runEff(s, "p1", self, "CB17-043", "CB17-043-e2")
    assert(!self.isRested, "C17A-8 CB17-043-e2: 自身は重疲労しない")
    assert(ally.heavyRested === true, "C17A-8 CB17-043-e2: 自軍他スピリットも重疲労")
    assert(oppFresh.heavyRested === true, "C17A-8 CB17-043-e2: 相手回復→重疲労")
    assert(oppRested.heavyRested === true, "C17A-8 CB17-043-e2: 相手通常疲労→重疲労")
    assert(oppImmune.isRested !== true, "C17A-8 CB17-043-e2: 耐性持ちは重疲労しない")
    assert(self.cores === 5, `C17A-8 CB17-043-e2: 新規重疲労相手2体分で+2コア (3→5, got ${self.cores})`)
}

// CB17-044 仮面ライダーゼロワン ヘルライジングホッパー
{
    const s = makeGame("cb17-044")
    const c = getCard("CB17-044")
    const e1 = c.effects.find((e) => e.id === "CB17-044-e1")!
    const z5 = putOnField(s, "p1", "T2508-ZEROONE-5", 1)
    const z6 = putOnField(s, "p1", "T2508-ZEROONE-6", 1)
    assert(e1.kind === "kourin" && !matchesTarget(s, "p1", z5, e1.filter as Parameters<typeof matchesTarget>[3]), "CB17-044-e1: コスト5は煌臨不可")
    assert(e1.kind === "kourin" && matchesTarget(s, "p1", z6, e1.filter as Parameters<typeof matchesTarget>[3]), "CB17-044-e1: コスト6は煌臨可")
    const self = putOnField(s, "p1", "CB17-044", 3)
    s.players.p1.trashCores = 2
    const oppR = putOnField(s, "p2", "T2508-VANILLA", 4)
    oppR.isRested = true
    runEff(s, "p1", self, "CB17-044", "CB17-044-e2")
    assert(oppR.cores === 1, `CB17-044-e2: 疲労相手から3コアトラッシュ (4→1, got ${oppR.cores})`)
}

// CB17-045(A)(B) 白い魔法使い / ワイズマン（C17A-9）
{
    const s = makeGame("cb17-045")
    const front = getCard("CB17-045")
    const back = getCard("CB17-045_B")
    assert(front.colors[0] === "yellow" && back.colors[0] === "purple", "CB17-045: A黄/B紫")
    assert(Boolean(front.rebirth && front.rebirth.length === 1 && front.rebirth[0]!.pay?.type === "destroySpirit"), "C17A-9 CB17-045 rebirth pay")
    const self = putOnField(s, "p1", "CB17-045", 2)
    // A-e1: トラッシュの導魔マジックを無償発揮して手札に戻す
    s.players.p1.trashCards = ["T2508-DOUMA-MAGIC"]
    s.players.p1.deck = ["T2508-VANILLA", "T2508-VANILLA"]
    runEff(s, "p1", self, "CB17-045", "CB17-045-e1a")
    assert(s.players.p1.hand.includes("T2508-DOUMA-MAGIC"), "C17A-9 CB17-045-e1a: 発揮した導魔マジックを手札に戻す")
    assert(!s.players.p1.trashCards.includes("T2508-DOUMA-MAGIC"), "C17A-9 CB17-045-e1a: トラッシュから無くなっている")
    // ターン1回共有: 同じターンにアタック時 e1b は発揮しない
    s.players.p1.trashCards = ["T2508-DOUMA-MAGIC"]
    runEff(s, "p1", self, "CB17-045", "CB17-045-e1b")
    assert(s.players.p1.trashCards.includes("T2508-DOUMA-MAGIC"), "CB17-045-e1b: 同一ターン2回目は不発")

    // B-e1: 転醒時 相手3コアリザーブ→消滅で2ドロー
    s.players.p1.deck = ["T2508-VANILLA", "T2508-VANILLA", "T2508-VANILLA"]
    const backInst = putOnField(s, "p1", "CB17-045_B", 2)
    const opp1 = putOnField(s, "p2", "T2508-VANILLA", 2)
    const handBefore = s.players.p1.hand.length
    runEff(s, "p1", backInst, "CB17-045_B", "CB17-045_B-e1")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB17-045_B-e1: 相手消滅")
    assert(s.players.p1.hand.length === handBefore + 2, `CB17-045_B-e1: 消滅で2ドロー (got ${s.players.p1.hand.length - handBefore})`)
}

// CB17-046 仮面ライダービーストハイパー
{
    const s = makeGame("cb17-046")
    const self = putOnField(s, "p1", "CB17-046", 3)
    // e2: デッキ上コスト5 → BP-10000 で低BP相手破壊＆公開札手札へ
    s.players.p1.deck = ["T2508-BIG"] // cost 5 -> -10000
    const oppLow = putOnField(s, "p2", "T2508-VANILLA", 1) // BP3000 -> -7000 破壊
    const oppHigh = putOnField(s, "p2", "T2508-BIG", 1) // BP15000 -> 5000 生存
    runEff(s, "p1", self, "CB17-046", "CB17-046-e2")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "CB17-046-e2: BP0以下で破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "CB17-046-e2: 高BPは生存")
    assert(s.players.p1.hand.includes("T2508-BIG"), "CB17-046-e2: 公開札は手札へ")

    // 動かない: コスト0ならBP-0で破壊されない
    s.players.p1.deck = ["T2508-COST0"]
    const oppLow2 = putOnField(s, "p2", "T2508-VANILLA", 1)
    runEff(s, "p1", self, "CB17-046", "CB17-046-e2")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow2.instanceId), "CB17-046-e2: コスト0では破壊されない")
    assert(s.players.p1.hand.includes("T2508-COST0"), "CB17-046-e2: コスト0でも手札へ加わる")
}

console.log("=== CB17-045_B：フラッシュ『このスピリットのアタック時』 ===")
for (const [attacking, take] of [[true, 2], [true, 3], [false, 0]] as const) {
    const s = createGame("g2508-wise", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = true
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p2.reserve = 5
    const wise = putOnField(s, "p1", "CB17-045_B", getCard("CB17-045_B").levels[1]!.cores)
    const other = putOnField(s, "p1", "T2508-VANILLA", 1)
    refreshLevelAsOverrides(s)
    const symbols = (): number => symbolUnitsForInstance(wise, s.players.p1).length
    const before = symbols()
    const attacker = attacking ? wise : other
    assert(rawAct(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    if (s.priorityPlayer !== "p1") rawAct(s, s.priorityPlayer, { type: "pass" })
    const err = rawAct(s, "p1", { type: "activateAbility", instanceId: wise.instanceId, effectId: "CB17-045_B-e2" })
    assert((err === null) === attacking, attacking ? "アタックしている間は使える" : `ほかのスピリットのアタック中は使えない（${err}）`)
    if (!attacking) continue
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const want = c.options?.find((o) => o.startsWith(String(take)) || o.includes(`${take}個`)) ?? c.options?.[0]
        rawAct(s, c.pid, want !== undefined ? { type: "resolveChoice", option: want } : { type: "resolveChoice", instanceId: c.candidates[0]! })
    }
    assert(s.players.p2.reserve === 5 - take, `相手のリザーブのコア${take}個をトラッシュへ（残り${s.players.p2.reserve}）`)
    assert(symbols() === before + 1, `置いた数によらず、シンボルは1つだけ増える（${before}→${symbols()}）`)
    if (s.priorityPlayer !== "p1") rawAct(s, s.priorityPlayer, { type: "pass" })
    const again = rawAct(s, "p1", { type: "activateAbility", instanceId: wise.instanceId, effectId: "CB17-045_B-e2" })
    assert(s.priorityPlayer === "p1" && again !== null && again.includes("ターン"), `優先権があっても、同じターンに2回目は使えない（${again}）`)
    for (let i = 0; i < 6 && s.battle; i++) if (rawAct(s, s.priorityPlayer, { type: "pass" }) !== null) break
    rawAct(s, "p2", { type: "takeLife" })
    assert(s.battle === null && symbols() === before, "バトルが終わると、増えたシンボルはなくなる")
}

console.log("すべてのチェックに合格しました 🎉（part2508）")
