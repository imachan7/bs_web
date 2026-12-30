// smoke パート2118（BS50 u02 14枚・全29効果エントリの検証）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { isBurstSetImmune } from "../../shared/rules/level"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { attachBrave as engineAttachBrave } from "../../server/src/logic/brave"

const VISHNU = "BS50-083"        // ヴィシュヌの維持神殿（白・ネクサス・コスト4）
const MOON_SALAM = "BS50-RV004"  // ムーンショウウオ（白・スピリット・コスト3・天渡/甲竜）
const CHOCHIN = "BS50-050"       // ちょうちんゴースト（黄・スピリット・コスト0・天渡/妖戒・バニラ）
const HENJO = "BS50-054"         // 十王ヘンジョウ（黄紫・スピリット・コスト4・天渡/魔影/妖戒）
const SHOKO = "BS50-059"         // 十王ショコウ（黄紫・スピリット・コスト5・天渡/魔影/妖戒）
const ZASHIKI = "BS50-RV005"     // 座敷ガール（黄・スピリット・コスト3・妖戒）
const NURIKABE = "BS50-RV006"    // ヌリカベ（黄・スピリット・コスト3・天渡/家臣/妖戒・バニラ）
const KASHANEKO = "BS50-RV007"   // カシャネコ（黄・スピリット・コスト4・天渡/家臣/妖戒）
const CINNABAR = "BS50-067"      // シンナバー・ゴレム（青・スピリット・コスト4・造兵）
const OKIGONDORF = "BS50-070"    // 神海賊 魔銃士オキゴンドルフ（青・スピリット・コスト5・界渡/異合）
const CELESTITE = "BS50-073"     // セレスタイト・ゴレム（青・スピリット・コスト8・天渡/造兵）
const HEPHAESTUS = "BS50-084"    // ヘファイストスの鍛冶神殿（青・ネクサス・コスト4・天渡/造兵）
const KOJIROND = "BS50-RV008"    // コジロンド・ゴレム（青・スピリット・コスト6・天渡/造兵）
const TSUBAME = "BS50-RV014"     // 秘剣燕返（青・マジック・コスト4）

const VANILLA = "BS01-002"       // ロクケラトプス（赤・コスト1・バニラ）
const DRAW_SPIRIT = "BS01-030"   // ボーン・バード（紫・コスト2・召喚時1ドロー）
const SILENT_WALL = "BS01-144"   // サイレントウォール（白・コスト4・フラッシュでアタックステップ終了）
const NO_MILL_NEXUS = "BS08-064" // 黄金の鐘楼（黄・ネクサス・配置ターン中デッキ破棄無効）
const BRAVE_VANILLA = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・バニラ合体）
const BURST_DESTROY = "BS14-092" // ライフ減少後バースト：BP3000以下全破壊
const LIFE_CRUSH_SP = "BS15-027" // ライフ減少時lifeCrush 1
const ULT_COST4 = "BS24-058"     // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const ULT_COST3 = "BS24-065"     // アルティメット・ジガワスプ（緑・コスト3・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VISHNU).name === "ヴィシュヌの維持神殿" && getCard(VISHNU).type === "nexus", "BS50-083はネクサス")
    assert(getCard(MOON_SALAM).name === "ムーンショウウオ" && getCard(MOON_SALAM).cost === 3, "BS50-RV004はコスト3")
    assert(getCard(CHOCHIN).name === "ちょうちんゴースト" && getCard(CHOCHIN).cost === 0 && getCard(CHOCHIN).effects.length === 0, "BS50-050はコスト0バニラ")
    assert(getCard(HENJO).name === "十王ヘンジョウ" && getCard(HENJO).cost === 4, "BS50-054はコスト4")
    assert(getCard(SHOKO).name === "十王ショコウ" && getCard(SHOKO).cost === 5, "BS50-059はコスト5")
    assert(getCard(ZASHIKI).name === "座敷ガール" && getCard(ZASHIKI).cost === 3, "BS50-RV005はコスト3")
    assert(getCard(NURIKABE).name === "ヌリカベ" && getCard(NURIKABE).cost === 3 && getCard(NURIKABE).effects.length === 0, "BS50-RV006はコスト3バニラ")
    assert(getCard(KASHANEKO).name === "カシャネコ" && getCard(KASHANEKO).cost === 4, "BS50-RV007はコスト4")
    assert(getCard(CINNABAR).name === "シンナバー・ゴレム" && getCard(CINNABAR).cost === 4, "BS50-067はコスト4")
    assert(getCard(OKIGONDORF).name === "神海賊 魔銃士オキゴンドルフ" && getCard(OKIGONDORF).cost === 5, "BS50-070はコスト5")
    assert(getCard(CELESTITE).name === "セレスタイト・ゴレム" && getCard(CELESTITE).cost === 8, "BS50-073はコスト8")
    assert(getCard(HEPHAESTUS).name === "ヘファイストスの鍛冶神殿" && getCard(HEPHAESTUS).type === "nexus", "BS50-084はネクサス")
    assert(getCard(KOJIROND).name === "コジロンド・ゴレム" && getCard(KOJIROND).cost === 6, "BS50-RV008はコスト6")
    assert(getCard(TSUBAME).name === "秘剣燕返" && getCard(TSUBAME).type === "magic", "BS50-RV014はマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(ULT_COST3).type === "ultimate" && getCard(ULT_COST3).cost === 3, "ULT_COST3はコスト3アルティメット")
    assert(getCard(ULT_COST4).type === "ultimate" && getCard(ULT_COST4).cost === 4, "ULT_COST4はコスト4アルティメット")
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
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    if (soul) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brv = createInstance(braveCardId, s.turn, 0)
    engineAttachBrave(s, pid, host, brv)
    refreshLevelAsOverrides(s)
    return brv
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS50-083 ヴィシュヌの維持神殿（e1/e2/e3） ===")
{
    // e1: フィールドだけでなく手札/トラッシュ等でも系統「天渡」を持つ
    const s1 = game("bs50-083-e1")
    const nx = putNexus(s1, "p1", VISHNU, 0)
    assert(spiritHasFamily(s1, "p1", nx, "天渡"), "e1: フィールド上のヴィシュヌの維持神殿は天渡を持つ")
    assert(cardHasFamily(s1, "p1", getCard(VISHNU), "天渡"), "e1: 手札/トラッシュ等のカード参照でも天渡を持つ")

    // e2: 相手ターンに相手のスピリット効果で手札が増えたとき、1枚につき相手は手札1枚破棄
    const s2 = game("bs50-083-e2-pos")
    s2.turnPlayer = "p2"
    s2.phase = "main"
    putNexus(s2, "p1", VISHNU, 0)
    s2.players.p2.hand = [DRAW_SPIRIT, VANILLA, VANILLA]
    handleAction(s2, "p2", { type: "summon", handIndex: 0 })
    assert(s2.players.p2.hand.length === 2, "e2成立: 相手ターンに相手スピリット効果で1枚増→相手手札1枚破棄")
    assert(s2.players.p2.trashCards.length === 1, "e2成立: 破棄された1枚がトラッシュへ")

    // e2 repeatPerCount: 2枚増えたら2枚破棄（BS50-067のアタック時2ドロー→1破棄）
    const s2b = game("bs50-083-e2-repeat")
    s2b.turnPlayer = "p2"
    s2b.phase = "attack"
    putNexus(s2b, "p1", VISHNU, 0)
    const cin = putSpirit(s2b, "p2", CINNABAR, 1)
    s2b.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    handleAction(s2b, "p2", { type: "attack", instanceId: cin.instanceId })
    assert(s2b.players.p2.hand.length === 2, "e2 repeatPerCount: 2枚増えたら2枚破棄")

    // e2不成立（自分のターン）
    const s2n = game("bs50-083-e2-ownturn")
    s2n.turnPlayer = "p1"
    s2n.phase = "main"
    putNexus(s2n, "p1", VISHNU, 0)
    s2n.players.p2.hand = [VANILLA, VANILLA]
    s2n.players.p1.hand = [DRAW_SPIRIT]
    handleAction(s2n, "p1", { type: "summon", handIndex: 0 })
    assert(s2n.players.p2.trashCards.length === 0, "e2不成立: 自分ターンには反応しない")

    // e3: Lv2 系統「甲竜」を持つ自分のスピリットすべてに【重装甲：白/青】
    const s3 = game("bs50-083-e3")
    const nxLv1 = putNexus(s3, "p1", VISHNU, 0)
    const koryu = putSpirit(s3, "p1", MOON_SALAM, 1)
    const other = putSpirit(s3, "p1", VANILLA, 1)
    assert(!hasHeavyArmorAgainst(koryu, ["white"], s3) && !hasHeavyArmorAgainst(koryu, ["blue"], s3), "e3不成立: Lv1では重装甲：白/青を与えない")
    nxLv1.cores = 2
    refreshLevelAsOverrides(s3)
    assert(hasHeavyArmorAgainst(koryu, ["white"], s3) && hasHeavyArmorAgainst(koryu, ["blue"], s3), "e3成立: Lv2で甲竜に重装甲：白/青を付与")
    assert(!hasHeavyArmorAgainst(other, ["white"], s3) && !hasHeavyArmorAgainst(other, ["blue"], s3), "e3不成立: 甲竜以外には付与しない")
}

console.log("=== 2. BS50-RV004 ムーンショウウオ（e1/e2/e3） ===")
{
    // e1: Lv1-2【重装甲：赤/緑】
    const s1 = game("bs50-rv004-e1")
    const m = putSpirit(s1, "p1", MOON_SALAM, 1)
    assert(hasHeavyArmorAgainst(m, ["red"], s1) && hasHeavyArmorAgainst(m, ["green"], s1), "e1成立: 重装甲：赤/緑")
    assert(!hasHeavyArmorAgainst(m, ["purple"], s1), "e1対象外: 紫には耐性なし")

    // e2: 相手アタックステップ開始時、自身を手札に戻すことで相手1体はライフを減らせない（効果含む）
    const s2 = game("bs50-rv004-e2-pos", true)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    putSpirit(s2, "p1", MOON_SALAM, 1)
    const oppAtk = putSpirit(s2, "p2", LIFE_CRUSH_SP, 1)
    handleAction(s2, "p2", { type: "nextPhase" })
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.pid === "p1", "e2成立: 相手アタックステップ開始時に任意確認が出る")
    const opt2 = s2.pendingChoice?.options?.[0]
    if (opt2 !== undefined) handleAction(s2, "p1", { type: "resolveChoice", option: opt2 })
    assert(s2.players.p1.field.spirits.length === 0 && s2.players.p1.hand.includes(MOON_SALAM), "e2成立: ムーンショウウオが手札へ戻る")
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppAtk.instanceId })
    }
    handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    closeFlash(s2)
    handleAction(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.life === 5, `e2成立: 選ばれた相手スピリットのアタックでライフが減らない（実際=${s2.players.p1.life}）`)

    // e2任意断り
    const s2d = game("bs50-rv004-e2-decline", true)
    s2d.turnPlayer = "p2"
    s2d.phase = "main"
    putSpirit(s2d, "p1", MOON_SALAM, 1)
    const oppAtkD = putSpirit(s2d, "p2", VANILLA, 1)
    handleAction(s2d, "p2", { type: "nextPhase" })
    assert(s2d.pendingChoice?.kind === "option", "e2任意: 確認が出る")
    const opt2d = s2d.pendingChoice?.options?.[1]
    handleAction(s2d, "p1", opt2d !== undefined ? { type: "resolveChoice", option: opt2d } : { type: "resolveChoice" })
    assert(s2d.players.p1.field.spirits.length === 1, "e2断り: フィールドに残る")
    handleAction(s2d, "p2", { type: "attack", instanceId: oppAtkD.instanceId })
    closeFlash(s2d)
    handleAction(s2d, "p1", { type: "takeLife" })
    assert(s2d.players.p1.life === 4, "e2断り: 通常通りライフが減る")

    // e2払えない（後半の対象となる相手スピリットがいない）
    const s2u = game("bs50-rv004-e2-unpayable", true)
    s2u.turnPlayer = "p2"
    s2u.phase = "main"
    putSpirit(s2u, "p1", MOON_SALAM, 1)
    handleAction(s2u, "p2", { type: "nextPhase" })
    assert(!s2u.pendingChoice && s2u.players.p1.field.spirits.length === 1, "e2払えない: 相手スピリット不在ではコストを払えず場に残る")

    // e2不成立（自分アタックステップ）
    const s2n = game("bs50-rv004-e2-ownturn", true)
    s2n.turnPlayer = "p1"
    s2n.phase = "main"
    putSpirit(s2n, "p1", MOON_SALAM, 1)
    putSpirit(s2n, "p2", VANILLA, 1)
    handleAction(s2n, "p1", { type: "nextPhase" })
    assert(!s2n.pendingChoice, "e2不成立: 自分のアタックステップ開始時には誘発しない")

    // e3: Lv2 相手アタックステップ中、相手の効果では自分のライフは減らない
    const s3 = game("bs50-rv004-e3-pos")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    putSpirit(s3, "p1", MOON_SALAM, 3) // Lv2
    const crush = putSpirit(s3, "p2", LIFE_CRUSH_SP, 1) // ライフ減少時lifeCrush 1
    handleAction(s3, "p2", { type: "attack", instanceId: crush.instanceId })
    closeFlash(s3)
    handleAction(s3, "p1", { type: "takeLife" })
    assert(s3.players.p1.life === 4, "e3成立: Lv2で相手の効果によるライフ減少を無効化（ライフ4のまま）")

    // e3不成立（Lv1）
    const s3n = game("bs50-rv004-e3-lv1")
    s3n.turnPlayer = "p2"
    s3n.phase = "attack"
    putSpirit(s3n, "p1", MOON_SALAM, 1) // Lv1
    const crushN = putSpirit(s3n, "p2", LIFE_CRUSH_SP, 1)
    handleAction(s3n, "p2", { type: "attack", instanceId: crushN.instanceId })
    closeFlash(s3n)
    handleAction(s3n, "p1", { type: "takeLife" })
    assert(s3n.players.p1.life === 3, "e3不成立: Lv1では効果によるライフ減少を止められずライフ3")
}

console.log("=== 3. BS50-054 十王ヘンジョウ（e1/e2/e3） ===")
{
    // e1: 【不死：コスト0/3/8】
    const s1 = game("bs50-054-e1-pos", true)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    s1.players.p1.trashCards.push(HENJO)
    const c0 = putSpirit(s1, "p1", CHOCHIN, 1) // コスト0
    const opp = putSpirit(s1, "p2", SHOKO, 1)
    handleAction(s1, "p2", { type: "attack", instanceId: opp.instanceId })
    closeFlash(s1)
    handleAction(s1, "p1", { type: "block", instanceId: c0.instanceId })
    closeFlash(s1)
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.pid === "p1", "e1成立: コスト0破壊で十王ヘンジョウの不死が誘発")
    const optFushi = s1.pendingChoice?.options?.[0]
    if (optFushi !== undefined) handleAction(s1, "p1", { type: "resolveChoice", option: optFushi })
    while (s1.pendingChoice) {
        const ch = s1.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) {
            handleAction(s1, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        } else if (ch.kind === "target" && ch.candidates[0] !== undefined) {
            handleAction(s1, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        } else {
            break
        }
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === HENJO), "e1成立: トラッシュから召喚される")

    // e1不成立（コスト1破壊）
    const s1n = game("bs50-054-e1-neg", true)
    s1n.turnPlayer = "p2"
    s1n.phase = "attack"
    s1n.players.p1.trashCards.push(HENJO)
    const c1 = putSpirit(s1n, "p1", VANILLA, 1) // コスト1
    const oppN = putSpirit(s1n, "p2", SHOKO, 1)
    handleAction(s1n, "p2", { type: "attack", instanceId: oppN.instanceId })
    closeFlash(s1n)
    handleAction(s1n, "p1", { type: "block", instanceId: c1.instanceId })
    closeFlash(s1n)
    assert(!s1n.pendingChoice, "e1不成立: コスト1破壊では不死が誘発しない")

    // e2: 自分アタックステップ中、コスト4以下の魔影/妖戒スピリットすべては相手のバースト効果を受けない
    const s2 = game("bs50-054-e2-pos")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    putSpirit(s2, "p1", HENJO, 1)
    const yokai = putSpirit(s2, "p1", CHOCHIN, 1) // コスト0・妖戒・BP1000
    const nonYokai = putSpirit(s2, "p1", VANILLA, 1) // コスト1・非妖戒・BP1000
    placeBurst(s2, "p2", BURST_DESTROY) // ライフ減少後BP3000以下全破壊
    handleAction(s2, "p1", { type: "attack", instanceId: yokai.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === yokai.instanceId), "e2成立: コスト4以下の妖戒は相手バースト破壊を受けない")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === nonYokai.instanceId), "e2対象外: 非妖戒は相手バーストで破壊される")

    // e3: Lv2-3 自分アタックステップ中、魔影/妖戒スピリットがアタックしている間、相手は効果でアタックステップを終了できない
    const s3 = game("bs50-054-e3-pos")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    putSpirit(s3, "p1", HENJO, 2) // Lv2
    const atkY = putSpirit(s3, "p1", CHOCHIN, 1)
    s3.players.p2.hand = [SILENT_WALL]
    handleAction(s3, "p1", { type: "attack", instanceId: atkY.instanceId })
    if (s3.isFlashTiming && s3.priorityPlayer === "p1") handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s3)
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.phase === "attack", "e3成立: Lv2+妖戒アタック中はサイレントウォールでアタックステップが終了しない")

    // e3不成立1（Lv1）
    const s3lv1 = game("bs50-054-e3-lv1")
    s3lv1.turnPlayer = "p1"
    s3lv1.phase = "attack"
    putSpirit(s3lv1, "p1", HENJO, 1) // Lv1
    const atkY1 = putSpirit(s3lv1, "p1", CHOCHIN, 1)
    s3lv1.players.p2.hand = [SILENT_WALL]
    handleAction(s3lv1, "p1", { type: "attack", instanceId: atkY1.instanceId })
    if (s3lv1.isFlashTiming && s3lv1.priorityPlayer === "p1") handleAction(s3lv1, "p1", { type: "pass" })
    handleAction(s3lv1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s3lv1)
    handleAction(s3lv1, "p2", { type: "takeLife" })
    assert(s3lv1.phase !== "attack" || s3lv1.turnPlayer !== "p1", `e3不成立: Lv1ではアタックステップが終了する（phase=${s3lv1.phase}, turn=${s3lv1.turnPlayer}）`)

    // e3不成立2（非魔影/妖戒がアタック）
    const s3non = game("bs50-054-e3-non")
    s3non.turnPlayer = "p1"
    s3non.phase = "attack"
    putSpirit(s3non, "p1", HENJO, 2) // Lv2
    const atkV = putSpirit(s3non, "p1", VANILLA, 1)
    s3non.players.p2.hand = [SILENT_WALL]
    handleAction(s3non, "p1", { type: "attack", instanceId: atkV.instanceId })
    if (s3non.isFlashTiming && s3non.priorityPlayer === "p1") handleAction(s3non, "p1", { type: "pass" })
    handleAction(s3non, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    closeFlash(s3non)
    handleAction(s3non, "p2", { type: "takeLife" })
    assert(s3non.phase !== "attack" || s3non.turnPlayer !== "p1", `e3不成立: 魔影/妖戒以外のアタックではアタックステップが終了する（phase=${s3non.phase}, turn=${s3non.turnPlayer}）`)
}

console.log("=== 4. BS50-059 十王ショコウ（e1/e2/e3） ===")
{
    // e1: 自分のトラッシュに魔影/妖戒スピリットがある間、セット中の自身は相手効果を受けない
    const s1 = game("bs50-059-e1")
    placeBurst(s1, "p1", SHOKO)
    assert(isBurstSetImmune(s1, "p1", SHOKO, "p2") === false, "e1不成立: トラッシュ空では相手効果を受ける")
    s1.players.p1.trashCards.push(VANILLA)
    assert(isBurstSetImmune(s1, "p1", SHOKO, "p2") === false, "e1不成立: 非魔影/妖戒のみでは耐性なし")
    s1.players.p1.trashCards.push(CHOCHIN)
    assert(isBurstSetImmune(s1, "p1", SHOKO, "p2") === true, "e1成立: 魔影/妖戒スピリットがトラッシュにあれば相手効果を受けない")
    assert(isBurstSetImmune(s1, "p1", SHOKO, "p1") === false, "e1自他: 自分の効果は受ける")

    // e2: バースト（相手の効果で自分のスピリット破壊/消滅後）：トラッシュからコスト4以下の魔影/妖戒1体を無料召喚→自身召喚
    const s2 = game("bs50-059-e2-pos")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    placeBurst(s2, "p1", SHOKO)
    s2.players.p1.trashCards.push(CHOCHIN)
    putSpirit(s2, "p1", VANILLA, 1)
    const cel = putSpirit(s2, "p2", CELESTITE, 3) // Lv2アタック時コスト7以下破壊
    handleAction(s2, "p2", { type: "attack", instanceId: cel.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CHOCHIN), "e2成立: トラッシュからコスト4以下の妖戒を召喚")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SHOKO), "e2成立: バーストの十王ショコウを召喚")

    // e2不成立（自分の効果による破壊では発動しない）
    const s2n = game("bs50-059-e2-self")
    s2n.turnPlayer = "p1"
    s2n.phase = "attack"
    placeBurst(s2n, "p1", SHOKO)
    s2n.players.p1.trashCards.push(CHOCHIN)
    const ownSp = putSpirit(s2n, "p1", VANILLA, 1)
    destroySpirit(s2n, "p1", ownSp.instanceId, "destroy")
    assert(s2n.players.p1.burst === SHOKO, "e2不成立: 自分起因の破壊ではバースト発動しない")

    // e3: Lv2-3アタック時、相手スピリット/アルティメット1体のコア1個をリザーブへ→Lv1の相手スピリット1体を手札に戻す
    const s3 = game("bs50-059-e3-pos")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    const sh = putSpirit(s3, "p1", SHOKO, 2) // Lv2
    putSpirit(s3, "p2", NURIKABE, 2) // ヌリカベ Lv2はコア2個→1個除去でLv1になり手札へ戻る
    const oppResBefore = s3.players.p2.reserve
    handleAction(s3, "p1", { type: "attack", instanceId: sh.instanceId })
    assert(s3.players.p2.field.spirits.length === 0, "e3成立: コア1個除去でLv1になった相手スピリットを手札に戻す")
    assert(s3.players.p2.hand.includes(NURIKABE), "e3成立: 手札に戻っている")
    assert(s3.players.p2.reserve === oppResBefore + 2, "e3成立: 除去1個+バウンス時1個がリザーブへ")

    // e3不成立（Lv1）
    const s3n = game("bs50-059-e3-lv1")
    s3n.turnPlayer = "p1"
    s3n.phase = "attack"
    const sh1 = putSpirit(s3n, "p1", SHOKO, 1) // Lv1
    putSpirit(s3n, "p2", VANILLA, 1)
    handleAction(s3n, "p1", { type: "attack", instanceId: sh1.instanceId })
    assert(s3n.players.p2.field.spirits.length === 1, "e3不成立: Lv1では発揮しない")
}

console.log("=== 5. BS50-RV005 座敷ガール（e1/e2） ===")
{
    // e1: 自分メインステップ中、自身にソウルコアが置かれている間、魔影/妖戒召喚時に1ドロー
    const s1 = game("bs50-rv005-e1-pos")
    s1.turnPlayer = "p1"
    s1.phase = "main"
    putSpirit(s1, "p1", ZASHIKI, 1, true) // ソウルコアあり
    s1.players.p1.hand = [CHOCHIN, VANILLA]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 2, "e1成立: ソウルコアあり+妖戒召喚で1ドロー")
    // 非妖戒召喚ではドローしない
    handleAction(s1, "p1", { type: "summon", handIndex: 0 }) // VANILLA
    assert(s1.players.p1.hand.length === 1, "e1不成立: 非魔影/妖戒召喚ではドローしない")

    // e1不成立（ソウルコアなし）
    const s1n = game("bs50-rv005-e1-nosoul")
    s1n.turnPlayer = "p1"
    s1n.phase = "main"
    putSpirit(s1n, "p1", ZASHIKI, 1, false)
    s1n.players.p1.hand = [CHOCHIN]
    handleAction(s1n, "p1", { type: "summon", handIndex: 0 })
    assert(s1n.players.p1.hand.length === 0, "e1不成立: ソウルコアなしではドローしない")

    // e2: Lv2 自分メインステップ中、効果の記述を持たないスピリット召喚時、ライフ5以下ならボイドからライフ+1（同名ターン1）
    const s2 = game("bs50-rv005-e2-pos")
    s2.turnPlayer = "p1"
    s2.phase = "main"
    putSpirit(s2, "p1", ZASHIKI, 2) // Lv2
    putSpirit(s2, "p1", ZASHIKI, 2) // 2体目（同名ターン1確認用）
    s2.players.p1.life = 4
    s2.players.p1.hand = [VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.life === 5, "e2成立: バニラ召喚でライフ4→5")
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.life === 5, "e2同名ターン1: 2回目のバニラ召喚では増えない")

    // e2不成立（ライフ6以上）
    const s2hi = game("bs50-rv005-e2-life6")
    s2hi.turnPlayer = "p1"
    s2hi.phase = "main"
    putSpirit(s2hi, "p1", ZASHIKI, 2)
    s2hi.players.p1.life = 6
    s2hi.players.p1.hand = [VANILLA]
    handleAction(s2hi, "p1", { type: "summon", handIndex: 0 })
    assert(s2hi.players.p1.life === 6, "e2不成立: ライフ6では増えない")

    // e2不成立（Lv1）
    const s2lv1 = game("bs50-rv005-e2-lv1")
    s2lv1.turnPlayer = "p1"
    s2lv1.phase = "main"
    putSpirit(s2lv1, "p1", ZASHIKI, 1) // Lv1
    s2lv1.players.p1.life = 4
    s2lv1.players.p1.hand = [VANILLA]
    handleAction(s2lv1, "p1", { type: "summon", handIndex: 0 })
    assert(s2lv1.players.p1.life === 4, "e2不成立: Lv1では発揮しない")
}

console.log("=== 6. BS50-RV007 カシャネコ（e1/e2） ===")
{
    // e1: 召喚時、トラッシュの「カシャネコ」以外の魔影/妖戒スピリット2枚まで手札回収（同名ターン1・任意）
    const s1 = game("bs50-rv007-e1-pos")
    s1.turnPlayer = "p1"
    s1.phase = "main"
    s1.players.p1.trashCards = [CHOCHIN, NURIKABE, KASHANEKO, VANILLA]
    s1.players.p1.hand = [KASHANEKO, KASHANEKO]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.includes(CHOCHIN) && s1.players.p1.hand.includes(NURIKABE), "e1成立: 妖戒2枚を回収")
    assert(s1.players.p1.trashCards.includes(KASHANEKO) && s1.players.p1.trashCards.includes(VANILLA), "e1対象外: 同名カシャネコと非妖戒は回収されない")
    // 同名ターン1確認
    s1.players.p1.trashCards.push(CHOCHIN)
    const handBefore2 = s1.players.p1.hand.length
    handleAction(s1, "p1", { type: "summon", handIndex: 0 }) // 2体目のカシャネコ
    assert(s1.players.p1.hand.length === handBefore2 - 1, "e1同名ターン1: 2体目召喚では回収しない")

    // e1任意断り
    const s1d = game("bs50-rv007-e1-decline", true)
    s1d.turnPlayer = "p1"
    s1d.phase = "main"
    s1d.players.p1.trashCards = [CHOCHIN]
    s1d.players.p1.hand = [KASHANEKO]
    handleAction(s1d, "p1", { type: "summon", handIndex: 0 })
    assert(s1d.pendingChoice?.kind === "option" || s1d.pendingChoice?.kind === "card", "e1任意: 確認または選択が出る")
    if (s1d.pendingChoice?.kind === "option") {
        const opt1d = s1d.pendingChoice.options?.[1]
        handleAction(s1d, "p1", opt1d !== undefined ? { type: "resolveChoice", option: opt1d } : { type: "resolveChoice" })
    } else if (s1d.pendingChoice?.kind === "card") {
        handleAction(s1d, "p1", { type: "resolveChoice" })
    }
    assert(s1d.players.p1.trashCards.includes(CHOCHIN), "e1断り: トラッシュのまま")

    // e2: Lv2-3アタック時、自身のソウルコアをトラッシュに置くことで、「カシャネコ」以外の魔影/妖戒スピリット2体まで回復
    const s2 = game("bs50-rv007-e2-pos")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const k = putSpirit(s2, "p1", KASHANEKO, 2, true) // Lv2・ソウルコアあり
    const y1 = putSpirit(s2, "p1", CHOCHIN, 1)
    const y2 = putSpirit(s2, "p1", NURIKABE, 1)
    const otherK = putSpirit(s2, "p1", KASHANEKO, 1)
    y1.isRested = true
    y2.isRested = true
    otherK.isRested = true
    handleAction(s2, "p1", { type: "attack", instanceId: k.instanceId })
    assert(!k.soulCoreOn && s2.players.p1.soulCore?.zone === "trash", "e2成立: ソウルコアがトラッシュへ")
    assert(!y1.isRested && !y2.isRested, "e2成立: 他の妖戒2体が回復")
    assert(otherK.isRested, "e2対象外: 同名カシャネコは回復しない")

    // e2払えない（ソウルコアなし）
    const s2n = game("bs50-rv007-e2-nosoul")
    s2n.turnPlayer = "p1"
    s2n.phase = "attack"
    const kN = putSpirit(s2n, "p1", KASHANEKO, 2, false)
    const yN = putSpirit(s2n, "p1", CHOCHIN, 1)
    yN.isRested = true
    handleAction(s2n, "p1", { type: "attack", instanceId: kN.instanceId })
    assert(yN.isRested, "e2不成立: ソウルコアなしでは払えず回復しない")

    // e2払えない2（回復対象となる他の魔影/妖戒スピリットが場にいない）
    const s2u = game("bs50-rv007-e2-notarget", true)
    s2u.turnPlayer = "p1"
    s2u.phase = "attack"
    const kU = putSpirit(s2u, "p1", KASHANEKO, 2, true)
    handleAction(s2u, "p1", { type: "attack", instanceId: kU.instanceId })
    assert(!s2u.pendingChoice && kU.soulCoreOn === true, "e2払えない: 回復対象不在ではコストを払えない")

    // e2任意断り
    const s2d = game("bs50-rv007-e2-decline", true)
    s2d.turnPlayer = "p1"
    s2d.phase = "attack"
    const kD = putSpirit(s2d, "p1", KASHANEKO, 2, true)
    const yD = putSpirit(s2d, "p1", CHOCHIN, 1)
    yD.isRested = true
    handleAction(s2d, "p1", { type: "attack", instanceId: kD.instanceId })
    assert(s2d.pendingChoice?.kind === "option", "e2任意: 確認が出る")
    const optK2d = s2d.pendingChoice?.options?.[1]
    handleAction(s2d, "p1", optK2d !== undefined ? { type: "resolveChoice", option: optK2d } : { type: "resolveChoice" })
    assert(kD.soulCoreOn === true && yD.isRested, "e2断り: ソウルコアを払わず疲労のまま")
}

console.log("=== 7. BS50-067 シンナバー・ゴレム（e1/e2） ===")
{
    // e1: アタック時2ドローして手札1枚破棄
    const s1 = game("bs50-067-e1")
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    const cin = putSpirit(s1, "p1", CINNABAR, 1)
    s1.players.p1.hand = [VANILLA]
    handleAction(s1, "p1", { type: "attack", instanceId: cin.instanceId })
    assert(s1.players.p1.hand.length === 2 && s1.players.p1.trashCards.length === 1, "e1成立: 2ドロー1破棄で手札2・トラッシュ1")

    // e2: Lv2-3 自分アタックステップ中、相手がバースト発動するときリザーブのコア2個をトラッシュに置かなければ発動できない
    const s2 = game("bs50-067-e2-blocked", false)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const cin2 = putSpirit(s2, "p1", CINNABAR, 2) // Lv2
    placeBurst(s2, "p2", BURST_DESTROY)
    s2.players.p2.reserve = 0
    handleAction(s2, "p1", { type: "attack", instanceId: cin2.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" }) // ライフ→リザーブでreserve=1 (< 2)
    assert(s2.players.p2.burst === BURST_DESTROY && !s2.pendingChoice, "e2成立: リザーブ1個ではバースト発動不可")

    // e2成立（リザーブ2個以上なら払って発動）
    const s2ok = game("bs50-067-e2-paid")
    s2ok.turnPlayer = "p1"
    s2ok.phase = "attack"
    const cin2ok = putSpirit(s2ok, "p1", CINNABAR, 2) // Lv2
    placeBurst(s2ok, "p2", BURST_DESTROY)
    s2ok.players.p2.reserve = 2 // ライフ+1で3個→2個支払って残り1個
    handleAction(s2ok, "p1", { type: "attack", instanceId: cin2ok.instanceId })
    closeFlash(s2ok)
    handleAction(s2ok, "p2", { type: "takeLife" })
    assert(!s2ok.players.p2.burst && s2ok.players.p2.trashCores >= 2, "e2成立: 2個支払ってバースト発動")

    // e2不成立（Lv1なら0個でも発動できる）
    const s2lv1 = game("bs50-067-e2-lv1")
    s2lv1.turnPlayer = "p1"
    s2lv1.phase = "attack"
    const cin1 = putSpirit(s2lv1, "p1", CINNABAR, 1) // Lv1
    placeBurst(s2lv1, "p2", BURST_DESTROY)
    s2lv1.players.p2.reserve = 0
    handleAction(s2lv1, "p1", { type: "attack", instanceId: cin1.instanceId })
    closeFlash(s2lv1)
    handleAction(s2lv1, "p2", { type: "takeLife" })
    assert(!s2lv1.players.p2.burst, "e2不成立: Lv1では追加コストなしでバースト発動")
}

console.log("=== 8. BS50-070 神海賊 魔銃士オキゴンドルフ（e1/e2） ===")
{
    // e1: アタック時、相手デッキ上から3枚破棄し、このバトルの間、自身のシンボルを0に固定
    const s1 = game("bs50-070-e1")
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    const oki = putSpirit(s1, "p1", OKIGONDORF, 1)
    const deckBefore = s1.players.p2.deck.length
    handleAction(s1, "p1", { type: "attack", instanceId: oki.instanceId })
    assert(s1.players.p2.deck.length === deckBefore - 3 && s1.players.p2.trashCards.length === 3, "e1成立: 相手デッキ3枚破棄")
    closeFlash(s1)
    handleAction(s1, "p2", { type: "takeLife" })
    assert(s1.players.p2.life === 5, "e1成立: バトル中シンボル0のためライフが減らない")

    // e2: Lv2 自分アタックステップ中、デッキ破棄が防がれたとき相手デッキ上から2枚をゲームから除外（重複不可）
    const s2 = game("bs50-070-e2-pos")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const oki2 = putSpirit(s2, "p1", OKIGONDORF, 3) // Lv2
    putSpirit(s2, "p1", OKIGONDORF, 3) // 2体目（重複不可確認）
    putNexus(s2, "p2", NO_MILL_NEXUS, 0) // 配置ターン中デッキ破棄無効
    const deckBefore2 = s2.players.p2.deck.length
    handleAction(s2, "p1", { type: "attack", instanceId: oki2.instanceId })
    assert(s2.players.p2.trashCards.length === 0, "e2前提: デッキ破棄は防がれている")
    assert(s2.players.p2.excludedCards.length === 2 && s2.players.p2.deck.length === deckBefore2 - 2, "e2成立+重複不可: 相手デッキ上から2枚のみ除外")

    // e2不成立（Lv1）
    const s2n = game("bs50-070-e2-lv1")
    s2n.turnPlayer = "p1"
    s2n.phase = "attack"
    const oki1 = putSpirit(s2n, "p1", OKIGONDORF, 1) // Lv1
    putNexus(s2n, "p2", NO_MILL_NEXUS, 0)
    handleAction(s2n, "p1", { type: "attack", instanceId: oki1.instanceId })
    assert(s2n.players.p2.excludedCards.length === 0, "e2不成立: Lv1では除外しない")
}

console.log("=== 9. BS50-073 セレスタイト・ゴレム（e1/e2/e3） ===")
{
    // e1: トラッシュに造兵がある間、セット中の自身は相手効果を受けない
    const s1 = game("bs50-073-e1")
    placeBurst(s1, "p1", CELESTITE)
    assert(isBurstSetImmune(s1, "p1", CELESTITE, "p2") === false, "e1不成立: トラッシュ空では耐性なし")
    s1.players.p1.trashCards.push(VANILLA)
    assert(isBurstSetImmune(s1, "p1", CELESTITE, "p2") === false, "e1不成立: 非造兵では耐性なし")
    s1.players.p1.trashCards.push(CINNABAR)
    assert(isBurstSetImmune(s1, "p1", CELESTITE, "p2") === true, "e1成立: 造兵がトラッシュにあれば相手効果を受けない")
    assert(isBurstSetImmune(s1, "p1", CELESTITE, "p1") === false, "e1自他: 自分の効果は受ける")

    // e2: バースト（ライフ減少後）：このターン、合体していない相手のスピリット/アルティメットはアタック不可→自身召喚
    const s2 = game("bs50-073-e2")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    placeBurst(s2, "p1", CELESTITE)
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    const oppUncomb = putSpirit(s2, "p2", VANILLA, 1)
    const oppUlt = putSpirit(s2, "p2", ULT_COST3, 1)
    const oppComb = putSpirit(s2, "p2", VANILLA, 1)
    attachBrave(s2, "p2", oppComb, BRAVE_VANILLA)
    handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    closeFlash(s2)
    handleAction(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CELESTITE), "e2成立: セレスタイト・ゴレムがバースト召喚")
    const resUncomb = handleAction(s2, "p2", { type: "attack", instanceId: oppUncomb.instanceId })
    assert(!!resUncomb, "e2成立: 合体していない相手スピリットはアタックできない")
    const resUlt = handleAction(s2, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(!!resUlt, "e2成立: 合体していない相手アルティメットはアタックできない")
    const resComb = handleAction(s2, "p2", { type: "attack", instanceId: oppComb.instanceId })
    assert(!resComb, "e2対象外: 合体している相手スピリットはアタックできる")

    // e3: Lv2-3アタック時、コスト7以下の相手スピリット/アルティメット1体を破壊
    const s3 = game("bs50-073-e3-pos")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    const cel = putSpirit(s3, "p1", CELESTITE, 3) // Lv2
    putSpirit(s3, "p2", ULT_COST4, 1) // コスト4アルティメット
    handleAction(s3, "p1", { type: "attack", instanceId: cel.instanceId })
    assert(s3.players.p2.field.ultimates.length === 0, "e3成立: コスト7以下の相手アルティメットを破壊")

    // e3不成立（コスト8のみ）
    const s3hi = game("bs50-073-e3-cost8")
    s3hi.turnPlayer = "p1"
    s3hi.phase = "attack"
    const celHi = putSpirit(s3hi, "p1", CELESTITE, 3)
    putSpirit(s3hi, "p2", CELESTITE, 1) // コスト8
    handleAction(s3hi, "p1", { type: "attack", instanceId: celHi.instanceId })
    assert(s3hi.players.p2.field.spirits.length === 1, "e3不成立: コスト8は破壊できない")

    // e3不成立（Lv1）
    const s3lv1 = game("bs50-073-e3-lv1")
    s3lv1.turnPlayer = "p1"
    s3lv1.phase = "attack"
    const cel1 = putSpirit(s3lv1, "p1", CELESTITE, 1) // Lv1
    putSpirit(s3lv1, "p2", VANILLA, 1)
    handleAction(s3lv1, "p1", { type: "attack", instanceId: cel1.instanceId })
    assert(s3lv1.players.p2.field.spirits.length === 1, "e3不成立: Lv1では破壊しない")
}

console.log("=== 10. BS50-084 ヘファイストスの鍛冶神殿（e1/e2） ===")
{
    // e1: Lv1-2 自分の手札は相手の効果を受けない
    const s1 = game("bs50-084-e1")
    s1.turnPlayer = "p1"
    s1.phase = "main"
    putNexus(s1, "p1", HEPHAESTUS, 0) // Lv1
    putNexus(s1, "p2", VISHNU, 0) // 相手ターンに相手スピリット効果で手札が増えたら相手手札1枚破棄
    s1.players.p1.hand = [DRAW_SPIRIT, VANILLA, VANILLA]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 3 && s1.players.p1.trashCards.length === 0, "e1成立: 自分の手札が相手の効果で破棄されない")

    // e2: Lv2 相手アタックステップ中、コスト3以下の相手スピリット/アルティメットはリザーブのコア1個をトラッシュに置かなければアタックできない
    const s2 = game("bs50-084-e2-pos")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    putNexus(s2, "p1", HEPHAESTUS, 1) // Lv2
    const oppC1 = putSpirit(s2, "p2", VANILLA, 1) // コスト1スピリット
    const oppU3 = putSpirit(s2, "p2", ULT_COST3, 1) // コスト3アルティメット
    const oppC4 = putSpirit(s2, "p2", CINNABAR, 1) // コスト4スピリット
    s2.players.p2.reserve = 0
    assert(!!handleAction(s2, "p2", { type: "attack", instanceId: oppC1.instanceId }), "e2成立: リザーブ0ではコスト1スピリットはアタック不可")
    assert(!!handleAction(s2, "p2", { type: "attack", instanceId: oppU3.instanceId }), "e2成立: リザーブ0ではコスト3アルティメットはアタック不可")
    assert(!handleAction(s2, "p2", { type: "attack", instanceId: oppC4.instanceId }), "e2対象外: コスト4は支払い不要でアタック可")
    closeFlash(s2)
    handleAction(s2, "p1", { type: "takeLife" })
    s2.players.p2.reserve = 1
    assert(!handleAction(s2, "p2", { type: "attack", instanceId: oppU3.instanceId }), "e2成立: リザーブ1個をトラッシュに置いてコスト3アルティメットがアタック")
    assert(s2.players.p2.reserve === 0 && s2.players.p2.trashCores >= 1, "e2成立: リザーブから1個トラッシュへ移動")

    // e2不成立（Lv1）
    const s2lv1 = game("bs50-084-e2-lv1")
    s2lv1.turnPlayer = "p2"
    s2lv1.phase = "attack"
    putNexus(s2lv1, "p1", HEPHAESTUS, 0) // Lv1
    const oppC1n = putSpirit(s2lv1, "p2", VANILLA, 1)
    s2lv1.players.p2.reserve = 0
    assert(!handleAction(s2lv1, "p2", { type: "attack", instanceId: oppC1n.instanceId }), "e2不成立: Lv1では支払い不要")
}

console.log("=== 11. BS50-RV008 コジロンド・ゴレム（e1/e2/e3） ===")
{
    // e1: バースト（相手スピリット/アルティメットのアタック後）：自身召喚→相手デッキ上から3枚破棄
    const s1 = game("bs50-rv008-e1-pos")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    placeBurst(s1, "p1", KOJIROND)
    const oppAtk = putSpirit(s1, "p2", ULT_COST3, 1)
    const deckBefore = s1.players.p2.deck.length
    handleAction(s1, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === KOJIROND), "e1成立: コジロンド・ゴレムがバースト召喚")
    assert(s1.players.p2.deck.length === deckBefore - 3, "e1成立: 相手デッキ上から3枚破棄")

    // e1不成立（自分スピリットのアタック）
    const s1n = game("bs50-rv008-e1-own")
    s1n.turnPlayer = "p1"
    s1n.phase = "attack"
    placeBurst(s1n, "p1", KOJIROND)
    const ownAtk = putSpirit(s1n, "p1", VANILLA, 1)
    handleAction(s1n, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    assert(s1n.players.p1.burst === KOJIROND, "e1不成立: 自分のアタックでは発動しない")

    // e2: 【粉砕】Lv1は1枚・Lv2は2枚破棄 + e3: Lv2-3 自分の効果で相手デッキからコスト4以上破棄時に相手1体を重疲労
    const s2 = game("bs50-rv008-e2-e3-pos")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const koj = putSpirit(s2, "p1", KOJIROND, 2) // Lv2
    const oppTarget = putSpirit(s2, "p2", ULT_COST3, 1)
    s2.players.p2.deck = [CINNABAR, VANILLA, VANILLA, VANILLA] // 先頭にコスト4
    handleAction(s2, "p1", { type: "attack", instanceId: koj.instanceId })
    assert(s2.players.p2.trashCards.length === 2, "e2成立: Lv2粉砕で2枚破棄")
    assert(oppTarget.isRested && oppTarget.heavyRested === true, "e3成立: コスト4以上破棄で相手アルティメットを重疲労")

    // e3不成立1（破棄カードがすべてコスト3以下）
    const s3low = game("bs50-rv008-e3-low")
    s3low.turnPlayer = "p1"
    s3low.phase = "attack"
    const kojLow = putSpirit(s3low, "p1", KOJIROND, 2) // Lv2
    const oppT2 = putSpirit(s3low, "p2", VANILLA, 1)
    s3low.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    handleAction(s3low, "p1", { type: "attack", instanceId: kojLow.instanceId })
    assert(!oppT2.isRested && !oppT2.heavyRested, "e3不成立: コスト4以上が破棄されなければ重疲労しない")

    // e3不成立2（Lv1）
    const s3lv1 = game("bs50-rv008-e3-lv1")
    s3lv1.turnPlayer = "p1"
    s3lv1.phase = "attack"
    const koj1 = putSpirit(s3lv1, "p1", KOJIROND, 1) // Lv1
    const oppT3 = putSpirit(s3lv1, "p2", VANILLA, 1)
    s3lv1.players.p2.deck = [CINNABAR, VANILLA, VANILLA]
    handleAction(s3lv1, "p1", { type: "attack", instanceId: koj1.instanceId })
    assert(s3lv1.players.p2.trashCards.length === 1, "e2成立: Lv1粉砕で1枚破棄")
    assert(!oppT3.isRested && !oppT3.heavyRested, "e3不成立: Lv1では重疲労しない")
}

console.log("=== 12. BS50-RV014 秘剣燕返（e1/e2） ===")
{
    // e1: バースト（相手のスピリット/アルティメット召喚時効果発揮後）：相手手札5枚以上なら2枚になるよう破棄
    const s1 = game("bs50-rv014-e1-pos")
    s1.turnPlayer = "p2"
    s1.phase = "main"
    placeBurst(s1, "p1", TSUBAME)
    s1.players.p1.reserve = 0
    s1.players.p2.hand = [DRAW_SPIRIT, VANILLA, VANILLA, VANILLA, VANILLA] // 召喚-1 + ドロー+1 = 5枚
    handleAction(s1, "p2", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.hand.length === 2, "e1成立: 相手手札5枚以上→2枚になるよう破棄")

    // e1不成立（相手手札4枚以下）
    const s1n = game("bs50-rv014-e1-low")
    s1n.turnPlayer = "p2"
    s1n.phase = "main"
    placeBurst(s1n, "p1", TSUBAME)
    s1n.players.p1.reserve = 0
    s1n.players.p2.hand = [DRAW_SPIRIT, VANILLA, VANILLA, VANILLA] // 召喚-1 + ドロー+1 = 4枚
    handleAction(s1n, "p2", { type: "summon", handIndex: 0 })
    assert(s1n.players.p2.hand.length === 4, "e1不成立: 相手手札4枚以下では破棄しない")

    // e2: フラッシュ：相手合体ブレイヴ1つ破壊→その後コスト4以下の相手スピリット/アルティメット1体破壊
    const s2 = game("bs50-rv014-e2-pos")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    const oppSp = putSpirit(s2, "p2", VANILLA, 1) // バニラ（コスト1）+ ブレイヴコスト3 = 合体中コスト4
    attachBrave(s2, "p2", oppSp, BRAVE_VANILLA)
    s2.players.p1.hand = [TSUBAME]
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    if (s2.isFlashTiming && s2.priorityPlayer === "p2") handleAction(s2, "p2", { type: "pass" })
    const castErr = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!castErr, `e2前提: 秘剣燕返のフラッシュ使用成功（err=${castErr}）`)
    assert(s2.players.p2.field.spirits.length === 0, `e2成立: 合体ブレイヴ破壊後、コスト4以下のスピリットも破壊（残=${s2.players.p2.field.spirits.length}）`)
    assert(s2.players.p2.trashCards.includes(BRAVE_VANILLA) && s2.players.p2.trashCards.includes(VANILLA), `e2成立: ブレイヴとスピリット両方がトラッシュへ（trash=${JSON.stringify(s2.players.p2.trashCards)}）`)

    // e2不成立（合体なし・コスト5のみ）
    const s2n = game("bs50-rv014-e2-neg")
    s2n.turnPlayer = "p1"
    s2n.phase = "attack"
    const atkN = putSpirit(s2n, "p1", VANILLA, 1)
    putSpirit(s2n, "p2", SHOKO, 1) // コスト5・合体なし
    s2n.players.p1.hand = [TSUBAME]
    handleAction(s2n, "p1", { type: "attack", instanceId: atkN.instanceId })
    if (s2n.isFlashTiming && s2n.priorityPlayer === "p2") handleAction(s2n, "p2", { type: "pass" })
    handleAction(s2n, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2n.players.p2.field.spirits.length === 1, "e2不成立: コスト5の非合体スピリットは破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part2118）")
