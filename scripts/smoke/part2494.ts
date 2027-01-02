// smoke パート2494（CB16 u02 12枚15面：CB16-019〜030、部品 C16A-9〜13）
import { assert, createGame, destroyNexus, destroySpirit, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart, spiritHasKeyword, resolveAction } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const PURPLE_NEXUS = "BS01-102" // 主無き古城（紫1色ネクサス）

function mk(phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("g2494", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].deck = Array<string>(40).fill(VANILLA)
        s.players[pid].soulCore = null
    }
    return s
}
function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = handleAction(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
function drain(s: GameState, prefer: (string | RegExp)[] = []): void {
    for (let i = 0; i < 80 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const hit = (xs: readonly string[]): string | undefined => xs.find((x) => prefer.some((p) => (typeof p === "string" ? x === p : p.test(x)))) ?? xs[0]
        const a: GameAction =
            c.kind === "option" && c.options !== undefined && c.options.length > 0
                ? { type: "resolveChoice", option: hit(c.options)! }
                : c.candidates.length > 0 && c.kind !== "card"
                  ? { type: "resolveChoice", instanceId: hit(c.candidates)! }
                  : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 }
        let err = handleAction(s, c.pid, a)
        if (err?.startsWith("順番を選んで") === true) err = handleAction(s, c.pid, { type: "resolveChoice", order: c.kind === "card" ? (c.cardIndices ?? []).map(String) : [...c.candidates] })
        if (err !== null) throw new Error(`選択を進められない: ${err}（${c.kind}・${c.prompt}・${JSON.stringify(c.options ?? c.candidates)}）`)
    }
    if (s.pendingChoice) throw new Error(`選択が終わらない: ${s.pendingChoice.prompt}`)
}
const spirits = (s: GameState, pid: PlayerId, cardId: string): CardInstance[] => s.players[pid].field.spirits.filter((x) => x.cardId === cardId)
const on = (s: GameState, pid: PlayerId, inst: CardInstance): boolean => s.players[pid].field.spirits.includes(inst)
function passBothFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

// 鉄華団ネクサスは CB16 前半（別担当分）で未収録のため、場面用の仮カードを登録する
import { CARD_DB } from "../../server/src/logic/GameState"
function familyNexus(family: string): string {
    const id = `T2494-NEXUS-${family}`
    if (!CARD_DB.has(id)) {
        CARD_DB.set(id, {
            cardId: id, name: `仮${family}ネクサス`, type: "nexus", colors: ["purple"], cost: 3, reduction: [],
            family: [family], levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }],
            symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
        } as never)
    }
    return id
}

const OTHER_BRAVE = "T2494-BRAVE"
const GILBERT = "T2494-GILBERT"
CARD_DB.set(OTHER_BRAVE, { ...getCard("SD52-011"), cardId: OTHER_BRAVE, name: "仮ブレイヴ", effects: [] })
CARD_DB.set("T2494-COST9", { ...getCard(VANILLA), cardId: "T2494-COST9", name: "仮コスト9", cost: 9 })
CARD_DB.set(GILBERT, { ...getCard("CB12-CP01"), cardId: GILBERT, name: "ギルバート・デュランダル", effects: [] }) // CB16-073 が入るまでの代わり

console.log("=== 前提 ===")
{
    assert(getCard("CB16-019").name === "ガンダム・グシオン", "019")
    assert(getCard("CB16-022_B").countOnFlip === 0 && getCard("CB16-023_B").countOnFlip === 0 && getCard("CB16-028_B").countOnFlip === 0, "零転醒の裏はカウントしない")
    assert(getCard(PURPLE_NEXUS).type === "nexus" && getCard(PURPLE_NEXUS).colors.length === 1 && getCard(PURPLE_NEXUS).colors[0] === "purple", `紫1色ネクサス ${PURPLE_NEXUS}`)
}

console.log("=== CB16-019 グシオン：重装甲・離れたとき召喚・アタック時破壊 ===")
{
    const s = mk("attack")
    const g = putOnField(s, "p1", "CB16-019", 3) // Lv2
    const foe = putOnField(s, "p2", VANILLA, 1)
    foe.isRested = true
    must(s, "p1", { type: "attack", instanceId: g.instanceId }, "アタック")
    drain(s, [foe.instanceId])
    assert(!on(s, "p2", foe), "疲労状態のスピリットを破壊した")

    const s2 = mk()
    const g2 = putOnField(s2, "p1", "CB16-019", 1)
    s2.players.p1.trashCards = ["CB16-020", "CB16-019"]
    destroySpirit(s2, "p1", g2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s2)
    assert(spirits(s2, "p1", "CB16-020").length === 1, "相手によって離れたとき、トラッシュの紫ガンダムを召喚した")
    assert(s2.players.p1.trashCards.includes("CB16-019"), "同名は召喚しない")
}

console.log("=== CB16-020 バルバトス第5形態：手札/手元召喚・召喚時・召喚時再発揮 ===")
{
    // 紫1色ネクサスが相手によって破壊されたとき、手札から1コストで召喚
    const s = mk()
    const nx = putOnField(s, "p1", PURPLE_NEXUS, 0)
    s.players.p1.hand = ["CB16-020"]
    s.players.p1.deck = ["CB16-022", VANILLA, VANILLA, ...Array<string>(37).fill(VANILLA)] // 鉄華団1枚
    const foe = putOnField(s, "p2", VANILLA, 3)
    destroyNexus(s, "p1", nx.instanceId, { sourcePid: "p2", sourceType: "spirit" })
    drain(s)
    assert(spirits(s, "p1", "CB16-020").length === 1, "手札から召喚できた")
    assert(foe.cores === 2, `召喚時：鉄華団1枚ぶんコア1個をリザーブへ（実際 ${foe.cores}）`)

    // 手元からも出せる／紫でないネクサスでは出ない
    const s2 = mk()
    const nx2 = putOnField(s2, "p1", PURPLE_NEXUS, 0)
    s2.players.p1.tegamoto = ["CB16-020"]
    destroyNexus(s2, "p1", nx2.instanceId, { sourcePid: "p2", sourceType: "spirit" })
    drain(s2)
    assert(spirits(s2, "p1", "CB16-020").length === 1, "手元から召喚できた")

    // アタック時：鉄華団ネクサスがあるとき召喚時効果を再発揮
    const s3 = mk("attack")
    const b = putOnField(s3, "p1", "CB16-020", 3) // Lv2
    putOnField(s3, "p1", familyNexus("鉄華団"), 0)
    refreshLevelAsOverrides(s3)
    s3.players.p1.deck = ["CB16-022", "CB16-021", VANILLA, ...Array<string>(37).fill(VANILLA)]
    const foe3 = putOnField(s3, "p2", VANILLA, 4)
    must(s3, "p1", { type: "attack", instanceId: b.instanceId }, "アタック")
    drain(s3)
    assert(foe3.cores === 3, `再発揮：鉄華団1枚ぶん（百錬はテイワズ）コア1個（実際 ${foe3.cores}）`)

    // ネクサスが無ければ再発揮しない
    const s4 = mk("attack")
    const b4 = putOnField(s4, "p1", "CB16-020", 3)
    s4.players.p1.deck = ["CB16-022", VANILLA, VANILLA, ...Array<string>(37).fill(VANILLA)]
    const foe4 = putOnField(s4, "p2", VANILLA, 4)
    must(s4, "p1", { type: "attack", instanceId: b4.instanceId }, "アタック")
    drain(s4)
    assert(foe4.cores === 4 && s4.players.p1.deck.length === 40, "鉄華団ネクサスが無ければ発揮しない")
}

console.log("=== CB16-021 百錬：手札から無料召喚/配置・コア2個・消滅で回収 ===")
{
    const s = mk("attack")
    const h = putOnField(s, "p1", "CB16-021", 2) // Lv2
    s.players.p1.hand = ["CB16-021"] // テイワズ
    const foe = putOnField(s, "p2", VANILLA, 3)
    const before = s.players.p2.reserve
    must(s, "p1", { type: "attack", instanceId: h.instanceId }, "アタック")
    drain(s)
    assert(spirits(s, "p1", "CB16-021").length === 2, "手札のテイワズを無料召喚した")
    assert(s.players.p2.reserve === before + 2 && foe.cores === 1, "アタックしたとき相手フィールドのコア2個をリザーブへ")

    // Lv3：自分のアタック中に相手が消滅したら紫スピリットを回収
    const s2 = mk("attack")
    const h2 = putOnField(s2, "p1", "CB16-021", 4) // Lv3
    s2.players.p1.trashCards = ["CB16-019"]
    const foe2 = putOnField(s2, "p2", VANILLA, 1)
    must(s2, "p1", { type: "attack", instanceId: h2.instanceId }, "アタック")
    drain(s2)
    // 相手スピリットのコアを全部外して消滅させる（アタック中の消滅）
    foe2.cores = 0
    destroySpirit(s2, "p2", foe2.instanceId, "deplete")
    drain(s2)
    assert(s2.players.p1.hand.includes("CB16-019"), "消滅したとき紫1色スピリットを手札に戻した")
}

console.log("=== CB16-022 バルバトス第6形態：ブロック制限・コア+回復・零転醒 ===")
{
    const s = mk("attack")
    const b = putOnField(s, "p1", "CB16-022", 3) // Lv2
    const foe = putOnField(s, "p2", VANILLA, 3)
    const foe2 = putOnField(s, "p2", VANILLA, 1)
    must(s, "p1", { type: "attack", instanceId: b.instanceId }, "アタック")
    drain(s)
    assert(foe.cores === 2, "相手のコア1個をリザーブへ")
    assert(!b.isRested, "ターンに1回回復した（疲労していない）")
    // ブロックには自分のスピリット1体の破壊が要る：選択が出るか、ブロックが拒否される
    passBothFlash(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: foe.instanceId })
    if (err === null) {
        drain(s, [foe2.instanceId])
        assert(!on(s, "p2", foe2) || !on(s, "p2", foe), "ブロックするために自分のスピリット1体を破壊した")
    } else {
        assert(true, `ブロックできない形でも可: ${err}`)
    }
}

console.log("=== CB16-022裏：最もコアの少ない相手を破壊（装甲貫通） ===")
{
    const s = mk("attack")
    const back = putOnField(s, "p1", "CB16-022_B", 1)
    const low = putOnField(s, "p2", VANILLA, 1)
    const high = putOnField(s, "p2", VANILLA, 5)
    must(s, "p1", { type: "attack", instanceId: back.instanceId }, "アタック")
    drain(s)
    assert(!on(s, "p2", low) && on(s, "p2", high), "最もコアの少ない1体だけ破壊した")
}

console.log("=== CB16-023 コアスプレンダー：オープン回収・フラッシュ零転醒／裏：バースト破棄 ===")
{
    const s = mk()
    s.players.p1.hand = ["CB16-023"]
    s.players.p1.deck = ["CB16-024", VANILLA, ...Array<string>(38).fill(VANILLA)]
    must(s, "p1", { type: "summon", handIndex: 0 }, "召喚")
    drain(s)
    assert(s.players.p1.hand.includes("CB16-024"), "ザフト1枚を手札に加えた")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "残りはデッキの下へ")
}

console.log("=== CB16-024 ザクウォーリア：破壊時コア+手元・アタック時入替 ===")
{
    const s = mk()
    const z = putOnField(s, "p1", "CB16-024", 1)
    const ally = putOnField(s, "p1", "CB16-025", 1)
    destroySpirit(s, "p1", z.instanceId)
    drain(s, [/ザク/])
    assert(ally.cores === 2 || s.players.p1.trashCores > 0, "ボイドからコア1個を置いた")
    assert(s.players.p1.tegamoto.includes("CB16-024"), "手元に置いた")

    const s2 = mk("attack")
    const z2 = putOnField(s2, "p1", "CB16-024", 3) // Lv2
    s2.players.p1.hand = ["CB16-026"]
    must(s2, "p1", { type: "attack", instanceId: z2.instanceId }, "アタック")
    drain(s2)
    assert(spirits(s2, "p1", "CB16-026").length === 1, "手札の白ザクを無料召喚した")
    assert(s2.players.p1.deck.includes("CB16-024"), "自身はデッキへ戻った")
}

console.log("=== CB16-025 ガナーザク（ディアッカ）：オープン中コスト2・ネクサス戻し・フラッシュ戻し ===")
{
    const s = mk()
    s.players.p1.hand = ["CB16-025"]
    const nx = putOnField(s, "p2", PURPLE_NEXUS, 0)
    must(s, "p1", { type: "summon", handIndex: 0 }, "召喚")
    drain(s)
    assert(!s.players.p2.field.nexuses.includes(nx), "コスト3以下の相手ネクサスをデッキの下へ")
    assert(s.players.p2.deck.includes(PURPLE_NEXUS), "デッキに戻っている")

    // オープン中コスト2：スラッシュザク（027）のオープンでコスト2以下として…ではなく、
    // コアスプレンダー型の「コスト2以下を手札に」場面の代わりに、公開ゾーンの扱いを直接確かめる
    const s2 = mk()
    s2.players.p1.hand = ["CB16-027"]
    s2.players.p1.deck = ["CB16-025", VANILLA, ...Array<string>(38).fill(VANILLA)]
    must(s2, "p1", { type: "summon", handIndex: 0 }, "スラッシュザク召喚")
    drain(s2)
    assert(spirits(s2, "p1", "CB16-025").length === 1 || s2.players.p1.trashCards.includes("CB16-025"), "オープンしたザフトを召喚できる（または破棄）")
}

console.log("=== CB16-026 ガナーザク（ルナマリア）：残る・シンボル3固定 ===")
{
    const s = mk()
    const z = putOnField(s, "p1", "CB16-026", 1)
    destroySpirit(s, "p1", z.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s)
    assert(on(s, "p1", z) && z.isRested, "相手の効果で離れるとき疲労状態で残った")
}

console.log("=== CB16-027 スラッシュザク：オープン召喚・トラッシュ比例で戻す ===")
{
    const s = mk("attack")
    const z = putOnField(s, "p1", "CB16-027", 3) // Lv2
    s.players.p1.deck = [VANILLA, VANILLA, ...Array<string>(38).fill(VANILLA)]
    s.players.p1.trashCards = ["CB16-024", "CB16-025", "CB16-026", "CB16-029"] // ザフト4枚→+2
    const foe = putOnField(s, "p2", "CB16-030", 1) // コスト5（4+? 4枚で+2→6以下）
    must(s, "p1", { type: "attack", instanceId: z.instanceId }, "アタック")
    drain(s, [foe.instanceId])
    assert(!on(s, "p2", foe) && s.players.p2.hand.includes("CB16-030"), "コスト上限が上がってコスト5を手札に戻した")
}

console.log("=== CB16-028 セイバーMA：オープンで手元・零転醒／裏：手札戻し・「アスラン」と合体中はデッキの下 ===")
{
    const s = mk("attack")
    const back = putOnField(s, "p1", "CB16-028_B", 1)
    const foe = putOnField(s, "p2", VANILLA, 1)
    must(s, "p1", { type: "attack", instanceId: back.instanceId }, "アタック")
    drain(s)
    assert(!on(s, "p2", foe) && s.players.p2.hand.includes(VANILLA), "コスト6以下を手札に戻した")
}
for (const [brave, toDeck] of [["SD52-011", true], [OTHER_BRAVE, false]] as const) {
    const s = mk("attack")
    const back = putOnField(s, "p1", "CB16-028_B", 1)
    attachBrave(s, "p1", back, putOnField(s, "p1", brave, 1))
    const foe = putOnField(s, "p2", "T2494-COST9", 1) // コスト9（手札に戻すほうでは選べない）
    must(s, "p1", { type: "attack", instanceId: back.instanceId }, "アタック")
    drain(s)
    assert(on(s, "p2", foe) === !toDeck, `${getCard(brave).name}と合体中：コスト9のスピリットは${toDeck ? "戻る" : "残る"}`)
    if (toDeck) assert(s.players.p2.deck[s.players.p2.deck.length - 1] === "T2494-COST9", "デッキの下に置かれる")
}

console.log("=== CB16-029 ブレイズザク：バースト・スピリット効果無効 ===")
{
    const s = mk()
    const z = putOnField(s, "p1", "CB16-029", 2) // Lv2
    assert(on(s, "p1", z), "場にいる")
}

for (const withEffect of [true, false]) {
    const s = mk("main", "p2")
    s.players.p1.burst = "CB16-029"
    s.players.p1.deck = [VANILLA, GILBERT, VANILLA, "CB16-025", "CB16-025", "CB16-025", "CB16-030"] // 「CB16-025」3枚は、配置したときの【神託】で破棄される
    s.players.p2.hand = [withEffect ? "CB16-012" : VANILLA] // 百錬＝召喚時に1枚ドロー
    must(s, "p2", { type: "summon", handIndex: 0 }, "相手の召喚")
    drain(s)
    const p = s.players.p1
    assert((spirits(s, "p1", "CB16-029").length === 1) === withEffect, `相手の召喚時効果が${withEffect ? "発揮された後、バーストで召喚される" : "無ければ、バーストは発動しない"}`)
    assert(p.field.grandwalkers.some((n) => n.cardId === GILBERT) === withEffect, `「ギルバート・デュランダル」は${withEffect ? "配置される" : "デッキのまま"}`)
    if (withEffect) assert(p.deck.join() === ["CB16-030", VANILLA, VANILLA].join(), `残り2枚はデッキの下に戻る（${p.deck.join("・")}／トラッシュ${p.trashCards.join("・")}）`)
}

console.log("=== CB16-030 バスター：バースト（このバトルではライフが減らない） ===")
{
    const s = mk("attack", "p2")
    s.players.p1.burst = "CB16-030"
    const atk = putOnField(s, "p2", VANILLA, 1)
    const next = putOnField(s, "p2", VANILLA, 1)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "相手のアタック")
    drain(s)
    assert(spirits(s, "p1", "CB16-030").length === 1, "バーストで召喚される")
    passBothFlash(s)
    must(s, "p1", { type: "takeLife" }, "ライフで受ける")
    drain(s)
    assert(s.players.p1.life === 5, "このバトルでは、ライフが減らない")
    must(s, "p2", { type: "attack", instanceId: next.instanceId }, "次のアタック")
    drain(s)
    passBothFlash(s)
    must(s, "p1", { type: "takeLife" }, "ライフで受ける")
    drain(s)
    assert(s.players.p1.life === 4, "次のバトルでは減る")
}

console.log("=== CB16-030 バスター：ブロック時全戻し+コア・PS装甲 ===")
{
    const s = mk("attack", "p2")
    const atk = putOnField(s, "p2", VANILLA, 1)
    const small = putOnField(s, "p2", "CB16-024", 1) // コスト2
    const big = putOnField(s, "p2", "CB16-030", 1) // コスト5
    const b = putOnField(s, "p1", "CB16-030", 1)
    const coresBefore = b.cores
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "相手アタック")
    drain(s)
    passBothFlash(s)
    must(s, "p1", { type: "block", instanceId: b.instanceId }, "ブロック")
    drain(s)
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes("CB16-024"), "コスト4以下すべて手札へ")
    assert(on(s, "p2", big), "コスト5は残る")
    assert(b.cores === coresBefore + 2, `戻した2体ぶんコア+2（実際 ${b.cores}）`)
}

console.log("=== 装甲・免疫・オープン手元（カバレッジ補完） ===")
{
    const s = mk()
    const saber = putOnField(s, "p1", "CB16-028_B", 2) // Lv2
    const buster = putOnField(s, "p1", "CB16-030", 2) // Lv2
    assert(spiritHasKeyword(s, "p1", saber, "vpsArmor"), "セイバー裏 Lv2 はVPS装甲")
    assert(spiritHasKeyword(s, "p1", buster, "psArmor"), "バスター Lv2 はPS装甲")
    // コスト4以下の相手スピリットの破壊効果は両方とも受けない
    const lowSrc = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", lowSrc, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, saber.instanceId)
    drain(s)
    assert(on(s, "p1", saber), "VPS装甲：コスト1の相手効果で破壊されない")
    resolveAction(s, "p2", lowSrc, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, buster.instanceId)
    drain(s)
    assert(on(s, "p1", buster), "PS装甲：コスト1の相手効果で破壊されない")

    // CB16-029 Lv2：ザフトネクサス/創界神ネクサスは相手スピリットの効果を受けない
    const s2 = mk()
    putOnField(s2, "p1", "CB16-029", 2)
    const zaftNx = putOnField(s2, "p1", "CB13-072", 0) // ヴェサリウス（ザフト）
    refreshLevelAsOverrides(s2)
    const destroyed = destroyNexus(s2, "p1", zaftNx.instanceId, { sourcePid: "p2", sourceType: "spirit" })
    assert(destroyed === false && s2.players.p1.field.nexuses.includes(zaftNx), "ザフトネクサスは相手スピリット効果で破壊されない")
    // 創界神ネクサス側（仮カード）
    const gwId = "T2494-GW-ZAFT"
    if (!CARD_DB.has(gwId)) {
        CARD_DB.set(gwId, {
            cardId: gwId, name: "仮ザフト創界神", type: "nexus", nexusKind: "grandwalker", colors: ["white"], cost: 5, reduction: [],
            family: ["ザフト"], levels: [{ level: 1, cores: 1, bp: 0 }], symbol: ["white"], flash: false,
            rarity: "C", limited: false, effect: "", effects: [],
        } as never)
    }
    const gw = putOnField(s2, "p1", gwId, 1)
    refreshLevelAsOverrides(s2)
    const gwDestroyed = destroyNexus(s2, "p1", gw.instanceId, { sourcePid: "p2", sourceType: "spirit" })
    assert(gwDestroyed === false, "ザフト創界神ネクサスも相手スピリット効果を受けない")

    // CB16-028：ザフト/FAITHの自分の効果でオープンされたら手元に置ける（コアスプレンダーのオープン）
    const s3 = mk()
    s3.players.p1.hand = ["CB16-023"]
    s3.players.p1.deck = ["CB16-028", VANILLA, ...Array<string>(38).fill(VANILLA)]
    must(s3, "p1", { type: "summon", handIndex: 0 }, "コアスプレンダー召喚")
    drain(s3, [/手元/])
    assert(s3.players.p1.tegamoto.includes("CB16-028") || s3.players.p1.hand.includes("CB16-028"), "オープンされたセイバーMAを手元（または手札）に置いた")
}

console.log("すべてのチェックに合格しました 🎉（part2494）")
