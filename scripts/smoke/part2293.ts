// smoke パート2293（BS50 gw12 ほか：【闇界放】の色の枚数（G50-32）と【界放】でボイドに置くコアの数（G50-21・G51-2））
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { nexusKindRules } from "../../shared/rules"

const X01 = "BS50-X01" // 闇輝石六将 冥恐斬神ディノヴェンジ（赤・Lv1〜3の【闇界放】）
const M068 = "BS50-068" // 三ツ首恐竜ロマレオノアラガミ（青・赤・Lv2で【天界放】の数を変える）
const A004 = "BS51-004" // 刃鎧竜ヤイバノスケリド（赤・トラッシュにあるとき【闇界放】のボイド数を0〜2個にする）
const MURAKUMO = "BS49-X01" // 恐龍武神ムラクモレックス（赤・【天界放】）
const GW_RED = "BS44-X07" // 創界神アポローン（赤）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫）
const GW_6COLOR = "BS47-10thX02" // 創界神ダン（6色）
const RED_CARD = "BS49-008" // 星弓龍アリギュロスドラゴン（赤）
const LOW = "BS01-001" // ゴラドン（コスト0・赤）
const YAMATA = "BS49-X06" // 轟海覇神ヤマタハイドラノカミ（青。青シンボルの供給元として使う）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "闇輝石六将 冥恐斬神ディノヴェンジ" && getCard(X01).type === "spirit", "BS50-X01")
    assert(getCard(M068).name === "三ツ首恐竜ロマレオノアラガミ" && getCard(M068).colors.includes("blue"), "BS50-068")
    assert(getCard(A004).name === "刃鎧竜ヤイバノスケリド" && getCard(A004).colors.includes("red"), "BS51-004")
    assert(getCard(MURAKUMO).name === "恐龍武神ムラクモレックス" && getCard(MURAKUMO).type === "spirit", "BS49-X01")
    assert(getCard(GW_RED).colors.includes("red") && getCard(GW_PURPLE).colors.includes("purple"), "創界神の色")
    assert(getCard(GW_6COLOR).colors.length === 6 && getCard(GW_6COLOR).colors.includes("red"), "創界神ダンは赤を含む6色")
    assert(getCard(RED_CARD).colors.includes("red") && getCard(LOW).type === "spirit", "赤のカード")
    assert(getCard(YAMATA).name === "轟海覇神ヤマタハイドラノカミ" && getCard(YAMATA).colors.includes("blue"), "青のスピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function attack(s: GameState, inst: CardInstance): void {
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId })
    passFlash(s)
}

// X01 の【闇界放】の条件を満たす赤の枚数：場の X01・赤の創界神（2枚）＋トラッシュ
const TRASH_RED_5 = [GW_6COLOR, RED_CARD, RED_CARD, RED_CARD, RED_CARD] // 多色1枚＋赤4枚 → 合計7枚

console.log("=== 1. BS50-X01：赤のカードが7枚以上（G50-32。多色も数える） ===")
{
    // 1a. 7枚（場2＋トラッシュ5）→ 赤の創界神のコア2個を置いて、相手のライフを1つボイドへ
    const s = game("x01-7")
    const x = putSpirit(s, "p1", X01, 1)
    const gw = putGw(s, "p1", GW_RED, 3)
    s.players.p1.trashCards = [...TRASH_RED_5]
    attack(s, x)
    assert(s.players.p2.life === 4, `X01 1a: 赤7枚で相手のライフが1つボイドへ（life=${s.players.p2.life}）`)
    assert(gw.cores === 1, `X01 1a: 支払いは2個のまま（3→1。cores=${gw.cores}）`)
}
{
    // 1b. 6枚（場2＋トラッシュ4）→ 後続は発揮できず、支払いも起きない
    const s = game("x01-6")
    const x = putSpirit(s, "p1", X01, 1)
    const gw = putGw(s, "p1", GW_RED, 3)
    s.players.p1.trashCards = TRASH_RED_5.slice(1)
    attack(s, x)
    assert(s.players.p2.life === 5, `X01 1b: 赤6枚では相手のライフは減らない（life=${s.players.p2.life}）`)
    assert(gw.cores === 3, `X01 1b: 赤6枚では支払いもしない（cores=${gw.cores}）`)
}

console.log("=== 2. BS51-004（トラッシュにあるとき、名前指定の【闇界放】でボイドに置くライフのコアを0〜2個にする） ===")
{
    // 2a. トラッシュにあるとき：対話で0個を選ぶと、相手のライフは減らない
    const s = game("x01-004-zero", true)
    const x = putSpirit(s, "p1", X01, 1)
    putGw(s, "p1", GW_RED, 3)
    s.players.p1.trashCards = [...TRASH_RED_5, A004]
    attack(s, x)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.join(",") === "発動する", "004 2a: 支払いの確認（発動する）が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.join(",") === "0,1,2", "004 2a: 支払いを済ませると、ボイドに置く数（0〜2）の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "0" })
    assert(s.players.p2.life === 5, `004 2a: 0個を選ぶと相手のライフは減らない（life=${s.players.p2.life}）`)
}
{
    // 2b. トラッシュにあるとき：2個を選ぶと、相手のライフが2つボイドへ
    const s = game("x01-004-two", true)
    const x = putSpirit(s, "p1", X01, 1)
    putGw(s, "p1", GW_RED, 3)
    s.players.p1.trashCards = [...TRASH_RED_5, A004]
    attack(s, x)
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    handleAction(s, "p1", { type: "resolveChoice", option: "2" })
    assert(s.players.p2.life === 3, `004 2b: 2個を選ぶと相手のライフが2つボイドへ（life=${s.players.p2.life}）`)
}
{
    // 2c. 手札にあるとき（トラッシュには無い）：数は1個のまま。選択も出ない
    const s = game("x01-004-hand")
    const x = putSpirit(s, "p1", X01, 1)
    putGw(s, "p1", GW_RED, 3)
    s.players.p1.trashCards = [...TRASH_RED_5]
    s.players.p1.hand = [A004]
    attack(s, x)
    assert(s.players.p2.life === 4, `004 2c: 手札にある間は1個のまま（life=${s.players.p2.life}）`)
}

console.log("=== 3. BS50-068（Lv2・自分のアタックステップ：ムラクモレックスの【天界放】でボイドに置くコアを5個） ===")
{
    // 3a. 068がLv2：BS49-X01の【天界放】で相手の創界神のコアを5個ボイドへ。支払いは2個のまま
    const s = game("068-lv2")
    const m = putSpirit(s, "p1", MURAKUMO, 1)
    putSpirit(s, "p1", M068, 2)
    const own = putGw(s, "p1", GW_RED, 3)
    const opp = putGw(s, "p2", GW_PURPLE, 5)
    attack(s, m)
    assert(opp.cores === 0, `068 3a: Lv2で相手の創界神のコアが5個ボイドへ（cores=${opp.cores}）`)
    assert(own.cores === 1, `068 3a: 支払いは2個のまま（3→1。cores=${own.cores}）`)
}
{
    // 3b. 068がLv1：数は変わらず2個
    const s = game("068-lv1")
    const m = putSpirit(s, "p1", MURAKUMO, 1)
    putSpirit(s, "p1", M068, 1)
    putGw(s, "p1", GW_RED, 3)
    const opp = putGw(s, "p2", GW_PURPLE, 5)
    attack(s, m)
    assert(opp.cores === 3, `068 3b: Lv1では2個のまま（cores=${opp.cores}）`)
}
{
    // 3c. 068がいない：2個のまま
    const s = game("068-none")
    const m = putSpirit(s, "p1", MURAKUMO, 1)
    putSpirit(s, "p1", YAMATA, 1) // 青シンボルの供給元（068 ではない）
    putGw(s, "p1", GW_RED, 3)
    const opp = putGw(s, "p2", GW_PURPLE, 5)
    attack(s, m)
    assert(opp.cores === 3, `068 3c: 068がいなければ2個（cores=${opp.cores}）`)
}

console.log("=== 4. BS50-068 Lv1〜3のアタック時（相手の創界神のコアをボイド・コスト4以下を破壊・赤シンボルがあれば1枚ドロー） ===")
{
    // 4a. 赤シンボル（場の赤の創界神）があるとき：コア1個をボイド、コスト4以下の相手スピリットを破壊、1枚ドロー
    const s = game("068-attack")
    const m = putSpirit(s, "p1", M068, 1)
    putGw(s, "p1", GW_RED, 3)
    const opp = putGw(s, "p2", GW_PURPLE, 2)
    const low = putSpirit(s, "p2", LOW, 1)
    attack(s, m)
    assert(opp.cores === 1, `068 4a: 相手の創界神のコアを1個ボイドへ（cores=${opp.cores}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "068 4a: コスト4以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === 1, `068 4a: 赤シンボルがあれば1枚ドロー（hand=${s.players.p1.hand.length}）`)
}
{
    // 4b. 赤シンボルが無いとき：ドローしない
    const s = game("068-attack-nored")
    const m = putSpirit(s, "p1", M068, 1)
    putGw(s, "p1", GW_PURPLE, 3)
    putGw(s, "p2", GW_PURPLE, 2)
    attack(s, m)
    assert(s.players.p1.hand.length === 0, `068 4b: 赤シンボルが無ければドローしない（hand=${s.players.p1.hand.length}）`)
}

console.log("=== 5. BS51-004：創界神アヌビスと地竜のスピリットの「BP破壊効果」の上限+1000（場・トラッシュ） ===")
{
    const DINO = "BS26-004" // アタック時にBP4000以下の相手のスピリット1体を破壊する地竜
    const DINO_OTHER = "ZTEST2293-NOT-DINO" // 同じ効果で系統だけ違う
    const ANUBIS = "ZTEST2293-ANUBIS" // BS50-X10 が未収録なので、同じカード名の創界神ネクサスで代える
    const TARGET = "ZTEST2293-BP5000"
    assert(getCard(DINO).family.includes("地竜") && JSON.stringify(getCard(DINO).effects).includes('"maxBp":4000'), "BS26-004 は地竜・BP4000以下を破壊")
    CARD_DB.set(DINO_OTHER, { ...getCard(DINO), cardId: DINO_OTHER, name: "テスト地竜以外", family: [] })
    CARD_DB.set(TARGET, { ...getCard(LOW), cardId: TARGET, name: "テストBP5000", levels: [{ level: 1, cores: 0, bp: 5000 }], effects: [] })
    CARD_DB.set(ANUBIS, {
        ...getCard(GW_RED),
        cardId: ANUBIS,
        name: "創界神アヌビス",
        effects: [
            {
                id: "ZTEST2293-ANUBIS-e1",
                kind: "activated",
                ability: "skill",
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "own" },
                levels: null,
                action: { type: "pay", cost: { type: "grandwalkerCores", count: 1 }, then: { type: "destroy", count: 1, filter: { maxBp: 4000, kinds: ["spirit"] } } },
            },
        ],
    } as unknown as CardData)
    const dinoDestroys = (attacker: string, at: "field" | "trash" | "none"): boolean => {
        const s = game(`004-dino-${attacker}-${at}`)
        const a = putSpirit(s, "p1", attacker, 1)
        const t = putSpirit(s, "p2", TARGET, 1)
        if (at === "field") putSpirit(s, "p1", A004, 1)
        if (at === "trash") s.players.p1.trashCards = [A004]
        attack(s, a)
        return !s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId)
    }
    assert(!dinoDestroys(DINO, "none"), "004 5a: BS51-004 が無ければBP5000は破壊できない")
    assert(dinoDestroys(DINO, "field"), "004 5b: 場にあれば地竜のBP破壊の上限が5000になる")
    assert(dinoDestroys(DINO, "trash"), "004 5c: トラッシュにあっても上限が5000になる")
    assert(!dinoDestroys(DINO_OTHER, "field") && !dinoDestroys(DINO_OTHER, "trash"), "004 5d: 地竜以外のスピリットの上限は変わらない")

    const skillDestroys = (gwId: string, effectId: string, at: "field" | "trash" | "none"): boolean => {
        const s = game(`004-gw-${gwId}-${at}`)
        const gw = putGw(s, "p1", gwId, 3)
        const a = putSpirit(s, "p1", LOW, 1)
        const t = putSpirit(s, "p2", TARGET, 1)
        if (at === "field") putSpirit(s, "p1", A004, 1)
        if (at === "trash") s.players.p1.trashCards = [A004]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: a.instanceId })
        for (let i = 0; i < 3 && s.priorityPlayer !== "p1"; i++) handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId })
        return !s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId)
    }
    const OTHER_GW = "ZTEST2293-OTHER-GW"
    CARD_DB.set(OTHER_GW, { ...getCard(ANUBIS), cardId: OTHER_GW, name: "テスト別の創界神" })
    assert(!skillDestroys(ANUBIS, "ZTEST2293-ANUBIS-e1", "none"), "004 5e: BS51-004 が無ければ創界神アヌビスもBP5000は破壊できない")
    assert(skillDestroys(ANUBIS, "ZTEST2293-ANUBIS-e1", "field"), "004 5f: 場にあれば創界神アヌビスの上限が5000になる")
    assert(skillDestroys(ANUBIS, "ZTEST2293-ANUBIS-e1", "trash"), "004 5g: トラッシュにあっても上限が5000になる")
    assert(!skillDestroys(OTHER_GW, "ZTEST2293-ANUBIS-e1", "field"), "004 5h: ほかの名前の創界神の上限は変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part2293）")
