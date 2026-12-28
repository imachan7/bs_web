// smoke パート2173（SD52 u13 / SD54 u13：SD52-013 ハロ・SD54-015 宇宙世紀憲章 と F5054-11・21・22）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"

const HARO = "SD52-013" // ハロ（白・ネクサス・コスト3・Lv1:0/Lv2:1）
const CHARTER = "SD54-015" // 宇宙世紀憲章（赤・マジック・コスト4・【タイプ：フィールド】）
const UNICORN_UM = "SD54-007" // ユニコーンガンダム［ユニコーンモード］（赤・スピリット・コスト5・【NT-D】）
const STRONG_DRAW = "SD02-017" // ストロングドロー（青・マジック・3枚ドローして2枚破棄）
const WHITE_MS = "SD52-002" // デュエルガンダム（白・スピリット・系統MS）
const RED_MS = "SD54-007" // 赤・系統MS（白ではない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（創界神ネクサス・神託:星竜/界渡/化神＆コスト3以上）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（創界神ネクサス・神託:妖蛇/界渡/化神＆コスト3以上）
const KAIWATARI = "BS44-024" // 死蠍王メネスコルピオ（紫・コスト6・系統:界渡/妖蛇・アポローンとオシリス両方の神託対象）
const NORMAL_NEXUS = "BS01-101" // 通常のネクサス確認用（下で存在チェック）

// 「デストロイモード」・シンボル2つスピリットの仮カード（part2167 と同形式）
const TEST_DM = "TEST-P2173-DM"
const TEST_TWO_SYM = "TEST-P2173-TWO-SYM"
const TEST_WHITE_NON_MS = "TEST-P2173-WHITE-NON-MS"

{
    const base = {
        type: "spirit" as const,
        colors: ["red" as const],
        cost: 3,
        reduction: ["red" as const],
        family: ["MS"],
        symbol: ["red" as const],
        flash: false,
        rarity: "C" as const,
        limited: false,
        effect: "",
        effects: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
    }
    CARD_DB.set(TEST_DM, { ...base, cardId: TEST_DM, name: "テスト［デストロイモード］", cost: 8 })
    CARD_DB.set(TEST_TWO_SYM, { ...base, cardId: TEST_TWO_SYM, name: "テストWシンボル", symbol: ["red", "red"] })
    CARD_DB.set(TEST_WHITE_NON_MS, { ...base, cardId: TEST_WHITE_NON_MS, name: "テスト白非MS", colors: ["white"], family: ["機人"], symbol: ["white"] })
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HARO).name === "ハロ" && getCard(HARO).type === "nexus" && getCard(HARO).effects.length === 2, "SD52-013 は2節")
    assert(getCard(CHARTER).name === "宇宙世紀憲章" && getCard(CHARTER).type === "magic" && getCard(CHARTER).effects.length === 3, "SD54-015 は3節")
    assert(getCard(UNICORN_UM).name === "ユニコーンガンダム［ユニコーンモード］", "SD54-007 はユニコーンモード")
    assert(getCard(STRONG_DRAW).name === "ストロングドロー", "SD02-017 はストロングドロー")
    assert(getCard(WHITE_MS).colors.includes("white") && getCard(WHITE_MS).family.includes("MS"), "SD52-002 は白・MS")
    assert(getCard(GW_APOLLO).nexusKind === "grandwalker" && getCard(GW_OSIRIS).nexusKind === "grandwalker", "アポローン/オシリスは創界神")
    assert(getCard(KAIWATARI).family.includes("界渡") && getCard(KAIWATARI).cost >= 3, "BS44-024 は界渡コスト3以上")
    assert(getCard(NORMAL_NEXUS).type === "nexus" && getCard(NORMAL_NEXUS).nexusKind !== "grandwalker", "BS01-101 は通常ネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. SD52-013-e1: 配置時2枚オープン（あり／合わないカードのみ／任意で断る） ===")
{
    // 1a. 白MS 1枚を手札に加え、残りを破棄
    const s1 = game("haro-e1-hit")
    s1.players.p1.hand = [HARO]
    s1.players.p1.deck = [WHITE_MS, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s1, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    assert(err === null, "ハロ配置受理")
    assert(s1.players.p1.hand.includes(WHITE_MS), "白MSのデュエルガンダムを手札に加えた")
    assert(s1.players.p1.trashCards.includes(VANILLA), "残ったカードは破棄された")

    // 1b. 条件に合わないカードのみ（赤MS＋白非MS）→手札に加えず2枚とも破棄
    const s2 = game("haro-e1-miss")
    s2.players.p1.hand = [HARO]
    s2.players.p1.deck = [RED_MS, TEST_WHITE_NON_MS, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    assert(s2.players.p1.hand.length === 0, "条件不一致の2枚は手札に加えない")
    assert(s2.players.p1.trashCards.length === 2, "2枚とも破棄された")

    // 1c. 任意なので対話モードで断れる
    const s3 = game("haro-e1-decline", true)
    s3.players.p1.hand = [HARO]
    s3.players.p1.deck = [WHITE_MS, VANILLA, VANILLA, VANILLA]
    handleAction(s3, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    assert(s3.pendingChoice !== null && s3.pendingChoice.optional === true, "配置時オープンの任意確認が出る")
    handleAction(s3, "p1", { type: "resolveChoice" })
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.length === 0, "断ればオープンも破棄もしない")
}

console.log("=== 2. SD52-013-e2: 3枚増えたら3枚破棄して1回だけ手札に戻る（Q24259） ===")
{
    const s = game("haro-e2-strong-draw")
    putNexus(s, "p1", HARO, 1) // Lv2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    // 相手手札: ストロングドロー + 4枚（計5枚）。使用後: 5 - 1 + 3 - 2 = 5枚残り → ハロで3枚破棄 → 2枚残り
    s.players.p2.hand = [STRONG_DRAW, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "相手がストロングドロー使用")
    assert(s.players.p2.hand.length === 2, `3枚ドロー2枚破棄の後にハロで3枚破棄し残り2枚 (hand=${s.players.p2.hand.length})`)
    assert(s.players.p1.field.nexuses.length === 0, "ハロは場から離れた")
    assert(s.players.p1.hand.filter((id) => id === HARO).length === 1, "ハロが1回だけ手札に戻った")
}

console.log("=== 3. SD52-013-e2: ハロ2つあればそれぞれ3枚ずつ破棄し両方戻る（Q24260） ===")
{
    const s = game("haro-e2-two")
    putNexus(s, "p1", HARO, 1)
    putNexus(s, "p1", HARO, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    // ストロングドロー + 7枚（計8枚）→ 使用後8枚残り → ハロ2つで合計6枚破棄 → 2枚残り
    s.players.p2.hand = [STRONG_DRAW, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.hand.length === 2, `ハロ2つで合計6枚破棄し残り2枚 (hand=${s.players.p2.hand.length})`)
    assert(s.players.p1.field.nexuses.length === 0, "ハロ2つとも場から離れた")
    assert(s.players.p1.hand.filter((id) => id === HARO).length === 2, "ハロ2つとも手札に戻った")
}

console.log("=== 4. SD52-013-e2: 手札不足（2枚）と0枚（破棄できなければ戻らない）＋対話再開 ===")
{
    // 4a. 対話モードで3枚増えたが相手の手札が2枚しかない→2枚破棄してハロは1回だけ手札に戻る
    const s1 = game("haro-e2-short-interactive", true)
    putNexus(s1, "p1", HARO, 1)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    s1.phase = "main"
    // 相手手札: ストロングドロー + 1枚 → 3ドロー2破棄で2枚残り → ハロが3枚破棄を要求
    s1.players.p2.hand = [STRONG_DRAW, VANILLA]
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    // ストロングドローの2枚破棄を対話で回答
    for (let i = 0; i < 2; i++) {
        assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p2", `ストロングドロー破棄選択${i + 1}`)
        handleAction(s1, "p2", { type: "resolveChoice", cardIndex: 0 })
    }
    // ハロによる破棄選択（手札2枚→1枚目は選択、残り1枚は候補1枚のため自動破棄）
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p2", "ハロ破棄選択1")
    handleAction(s1, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(s1.pendingChoice === null, "すべての選択が完了した")
    assert(s1.players.p2.hand.length === 0, "相手手札2枚をすべて破棄した")
    assert(s1.players.p1.field.nexuses.length === 0 && s1.players.p1.hand.includes(HARO), "手札が足りなくても破棄できたのでハロは手札に戻る")

    // 4b. ハロ2つあり、1つ目で相手手札が0枚になった→2つ目は破棄できないので場に残る
    const s2 = game("haro-e2-zero")
    putNexus(s2, "p1", HARO, 1)
    putNexus(s2, "p1", HARO, 1)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    // ストロングドロー + 2枚 → 使用後2枚残り → 1つ目のハロで2枚破棄して戻る → 2つ目のハロ時は0枚なので戻らない
    s2.players.p2.hand = [STRONG_DRAW, VANILLA, VANILLA]
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p2.hand.length === 0, "相手手札が0枚になった")
    assert(s2.players.p1.hand.filter((id) => id === HARO).length === 1, "破棄できた1つ目だけ手札に戻った")
    assert(s2.players.p1.field.nexuses.length === 1, "手札0枚で破棄できなかった2つ目は場に残る")
}

console.log("=== 5. SD52-013-e2: ドローステップ・自分の効果・Lv1では発揮しない ===")
{
    // 5a. ドローステップのドローでは発揮しない
    const s1 = game("haro-e2-drawstep")
    putNexus(s1, "p1", HARO, 1)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    s1.players.p2.hand = [VANILLA, VANILLA]
    runTurnStart(s1)
    assert(s1.players.p2.hand.length === 3, "ドローステップのドローではハロが発揮せず手札3枚のまま")
    assert(s1.players.p1.field.nexuses.length === 1, "ハロは場に残る")

    // 5b. 自分（ハロの持ち主）の効果で相手の手札が増えても発揮しない
    const s2 = game("haro-e2-own-effect")
    putNexus(s2, "p1", HARO, 1)
    const p1Sp = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p2.hand = [VANILLA]
    resolveAction(s2, "p1", p1Sp, { type: "draw", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s2.players.p2.hand.length === 3, "自分の効果で相手が引いてもハロは発揮しない")
    assert(s2.players.p1.field.nexuses.length === 1, "ハロは場に残る")

    // 5c. Lv1（コア0個）では発揮しない
    const s3 = game("haro-e2-lv1")
    putNexus(s3, "p1", HARO, 0) // Lv1
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.hand = [STRONG_DRAW, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p2.hand.length === 5, "Lv1のハロでは発揮しない")
    assert(s3.players.p1.field.nexuses.length === 1, "Lv1のハロは場に残る")
}

console.log("=== 6. SD54-015-e3: メイン効果（2枚ドロー＋自分のフィールドに置く） ===")
{
    const s = game("charter-e3")
    s.players.p1.hand = [CHARTER]
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "宇宙世紀憲章のメイン効果受理")
    assert(s.players.p1.hand.length === 2 && s.players.p1.deck.length === deckBefore - 2, "デッキから2枚ドローした")
    assert(s.players.p1.field.magics.some((m) => m.cardId === CHARTER), "宇宙世紀憲章が自分のフィールドに置かれた")
    assert(!s.players.p1.trashCards.includes(CHARTER), "トラッシュには置かれていない")
}

console.log("=== 7. SD54-015-e1: 創界神コア上限（お互い・同じ創界神に2個目不可・2つに1個ずつ可・通常ネクサス/スピリットは無制限・次ターン復活） ===")
{
    const s = game("charter-e1")
    putFieldMagic(s, "p1", CHARTER)
    const p1Gw1 = putGrandwalker(s, "p1", GW_APOLLO, 0)
    const p1Gw2 = putGrandwalker(s, "p1", GW_OSIRIS, 0)
    const p2Gw1 = putGrandwalker(s, "p2", GW_APOLLO, 0)
    const p1Nx = putNexus(s, "p1", NORMAL_NEXUS, 0)
    const p1Sp = putSpirit(s, "p1", VANILLA, 1)

    // 7a. 同じ神託条件を満たす創界神2つに《神託》で1個ずつ置ける（Q26658）
    s.players.p1.hand = [KAIWATARI, KAIWATARI]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(p1Gw1.cores === 1 && p1Gw2.cores === 1, `1回目の召喚で創界神2つに1個ずつ置けた (gw1=${p1Gw1.cores}, gw2=${p1Gw2.cores})`)

    // 7b. 同ターン2回目の召喚では、すでに1個置いた創界神2つにはもう置けない
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(p1Gw1.cores === 1 && p1Gw2.cores === 1, `同ターン2回目の《神託》では2個目が置けない (gw1=${p1Gw1.cores}, gw2=${p1Gw2.cores})`)

    // 7c. 効果（placeGrandwalkerCores：ボイド・ライフから）でも2個目は置けず、ライフも消費しない
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", p1Sp, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 2, share: "one" }, undefined, ["red"], "spirit")
    resolveAction(s, "p1", p1Sp, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "ownLife", count: 2, share: "one" }, undefined, ["red"], "spirit")
    assert(p1Gw1.cores === 1 && p1Gw2.cores === 1, "効果でも同ターン2個目は置けない")
    assert(s.players.p1.life === lifeBefore, "上限到達の創界神にライフから置こうとしてもライフが減らない")

    // 7d. 相手側（p2）にも掛かる（配置時《神託》3ヒットや効果で2個置こうとしても1個まで）
    resolveAction(s, "p2", p2Gw1, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 3, share: "one" }, undefined, ["red"], "spirit")
    assert(p2Gw1.cores === 1, `相手の創界神にも掛かり3個指定でも1個まで (p2Gw1=${p2Gw1.cores})`)

    // 7e. 普通のネクサス・スピリットへのコア増加は制限されない
    resolveAction(s, "p1", p1Sp, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 3 }, undefined, ["red"], "spirit")
    assert(p1Sp.cores === 4, `スピリットへのコア増加は制限されない (p1Sp=${p1Sp.cores})`)
    resolveAction(s, "p1", p1Nx, { type: "placeCores", from: "void", to: "nexus", target: "self", count: 2 }, undefined, ["red"], "nexus")
    assert(p1Nx.cores === 2, `通常ネクサスへのコア増加は制限されない (p1Nx=${p1Nx.cores})`)

    // 7f. 次のターンになれば、また創界神ごとに1個置ける
    endTurn(s)
    resolveAction(s, "p2", p2Gw1, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 2, share: "one" }, undefined, ["red"], "spirit")
    assert(p2Gw1.cores === 2, `次のターンは再び1個まで置ける (p2Gw1=${p2Gw1.cores})`)
}

console.log("=== 8. SD54-015-e2: 自分の【NT-D】で戻せる・断れる／相手の【NT-D】・他キーワードでは戻せない ===")
{
    // 8a. 自分の【NT-D】で場の宇宙世紀憲章が手札に戻る（非対話）
    const s1 = game("charter-e2-own-ntd")
    putFieldMagic(s1, "p1", CHARTER)
    const u1 = putSpirit(s1, "p1", UNICORN_UM, 1)
    putSpirit(s1, "p2", TEST_TWO_SYM, 1)
    s1.players.p1.hand = [TEST_DM]
    const err1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: u1.instanceId, effectId: "SD54-007-e2" })
    assert(err1 === null, "自分の【NT-D】起動受理")
    assert(s1.players.p1.field.magics.length === 0, "宇宙世紀憲章が場から離れた")
    assert(s1.players.p1.hand.includes(CHARTER), "自分の【NT-D】で宇宙世紀憲章が手札に戻った")

    // 8b. 対話モードで任意を断れる・受諾できる
    const s2 = game("charter-e2-decline", true)
    putFieldMagic(s2, "p1", CHARTER)
    const u2 = putSpirit(s2, "p1", UNICORN_UM, 1)
    putSpirit(s2, "p2", TEST_TWO_SYM, 1)
    s2.players.p1.hand = [TEST_DM]
    handleAction(s2, "p1", { type: "activateAbility", instanceId: u2.instanceId, effectId: "SD54-007-e2" })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1" && s2.pendingChoice.optional === true && s2.pendingChoice.prompt.includes("宇宙世紀憲章"), "宇宙世紀憲章の任意確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.field.magics.some((m) => m.cardId === CHARTER), "断れば宇宙世紀憲章は場に残る")
    assert(!s2.players.p1.hand.includes(CHARTER), "断れば手札に戻らない")

    const s2b = game("charter-e2-accept", true)
    putFieldMagic(s2b, "p1", CHARTER)
    const u2b = putSpirit(s2b, "p1", UNICORN_UM, 1)
    putSpirit(s2b, "p2", TEST_TWO_SYM, 1)
    s2b.players.p1.hand = [TEST_DM]
    handleAction(s2b, "p1", { type: "activateAbility", instanceId: u2b.instanceId, effectId: "SD54-007-e2" })
    assert(s2b.pendingChoice !== null && s2b.pendingChoice.options?.[0] !== undefined, "受諾用の任意確認が出る")
    handleAction(s2b, "p1", { type: "resolveChoice", option: s2b.pendingChoice!.options![0]! })
    assert(s2b.players.p1.field.magics.length === 0 && s2b.players.p1.hand.includes(CHARTER), "受諾すれば宇宙世紀憲章が手札に戻る")

    // 8c. 相手の【NT-D】では戻らない
    const s3 = game("charter-e2-opp-ntd")
    putFieldMagic(s3, "p1", CHARTER)
    const u3 = putSpirit(s3, "p2", UNICORN_UM, 1)
    putSpirit(s3, "p1", TEST_TWO_SYM, 1)
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.hand = [TEST_DM]
    const err3 = handleAction(s3, "p2", { type: "activateAbility", instanceId: u3.instanceId, effectId: "SD54-007-e2" })
    assert(err3 === null, "相手の【NT-D】起動受理")
    assert(s3.players.p1.field.magics.some((m) => m.cardId === CHARTER), "相手の【NT-D】では宇宙世紀憲章は戻らない")

    // 8d. 自分のほかのキーワード（accel 等）では戻らない
    const s4 = game("charter-e2-other-kw")
    putFieldMagic(s4, "p1", CHARTER)
    const sp4 = putSpirit(s4, "p1", VANILLA, 1)
    fireFieldEventTriggers(s4, "p1", "ownKeywordActivated", { pid: "p1", inst: sp4 }, undefined, undefined, undefined, { keyword: "accel" })
    assert(s4.players.p1.field.magics.some((m) => m.cardId === CHARTER), "【NT-D】以外のキーワードでは戻らない")
}

console.log("✅ part2173 完了")
