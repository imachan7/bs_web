// smoke パート1961（CB01 u02 青・多色25枚：既存部品での全エントリ発火・条件不成立・対話選択）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    destroyTargetsBatch,
    effectiveBp,
    effectiveCost,
    fireBurstOnEvent,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    validateDeckCards,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { battleLockedByConstraint } from "../../shared/rules"
import { cardNameIs } from "../../shared/rules/targetFilter"
import { instanceSymbolUnits } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"

const spiritHasName = (_s: GameState, _pid: PlayerId, inst: CardInstance, name: string): boolean => cardNameIs(inst, name)
const effectiveSymbols = (_s: GameState, _pid: PlayerId, inst: CardInstance): string[] => instanceSymbolUnits(inst).flat()

const C032 = "CB01-032" // 超古代怨霊翼獣シビトゾイガー（青・コスト2）
const C033 = "CB01-033" // ウルトラマンビクトリー（青・コスト3）
const C034 = "CB01-034" // ウルトラマンジャック（青・コスト3）
const C035 = "CB01-035" // 月光怪獣再生エレキング（青・コスト3・怪獣・バニラ）
const C036 = "CB01-036" // ウルトラマンギンガ（青・コスト4）
const C037 = "CB01-037" // ミサイル超獣ベロクロン（青・コスト4・超獣）
const C039 = "CB01-039" // ウルトラマンエックス（青・コスト5）
const C044 = "CB01-044" // ウルトラマンメビウス（青・コスト6）
const C045 = "CB01-045" // ウルトラマンゼロ（青・コスト7）
const C047 = "CB01-047" // ウルトラマンオーブ オーブオリジン（青・コスト9）
const C056 = "CB01-056" // 光の国（青・ネクサス・コスト4）
const C061 = "CB01-061" // ゼペリオン光線（青・マジック・コスト4）
const C062 = "CB01-062" // トリニティウム光輪（青・マジック・コスト5）
const CX05 = "CB01-X05" // ウルトラマンティガ（青・コスト8）

const C014 = "CB01-014" // 無幻魔人ジャグラス ジャグラー（魔人態）（赤紫・コスト4）
const C015 = "CB01-015" // 合体魔王獣ゼッパンドン（赤紫・コスト8）
const C025 = "CB01-025" // 閻魔獣罪業苦（紫赤・コスト7）
const C026 = "CB01-026" // バルタン星人（緑紫・コスト3）
const C027 = "CB01-027" // 奇機械改竜ギャラクトロン（白紫・コスト4）
const C029 = "CB01-029" // 奇機械怪獣デアボリック（白紫・コスト10）
const C030 = "CB01-030" // 愛憎戦士カミーラ（紫青・コスト5）
const C031 = "CB01-031" // 邪悪なる暗黒破壊神ダークザギ（紫青・コスト7）
const C048 = "CB01-048" // 水ノ魔王獣マガジャッパ（青紫・コスト4）
const C050 = "CB01-050" // 銀河皇帝カイザーベリアル（紫赤・コスト7）
const CX03 = "CB01-X03" // 超科学星人ダークバルタン（緑紫・コスト8）

const COST0 = "BS01-001" // ゴラドン（赤・コスト0）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN2 = "BS01-053" // リーヴォルフ（緑・コスト2）
const SILENT = "BS01-144" // サイレントウォール（白・マジック・コスト4）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・Lv3/4）
const ENMA5 = "BSC24-007" // 閻魔分身獣ゴーグファイヤーゴルザ（赤・コスト5）
const GATANO = "BSC24-X05" // 邪神ガタノゾーア（青・コスト9）

console.log("=== 前提: カードの機械確認 ===")
{
    const targets: [string, string][] = [
        [C032, "超古代怨霊翼獣シビトゾイガー"],
        [C033, "ウルトラマンビクトリー"],
        [C034, "ウルトラマンジャック"],
        [C035, "月光怪獣再生エレキング"],
        [C036, "ウルトラマンギンガ"],
        [C037, "ミサイル超獣ベロクロン"],
        [C039, "ウルトラマンエックス"],
        [C044, "ウルトラマンメビウス"],
        [C045, "ウルトラマンゼロ"],
        [C047, "ウルトラマンオーブ オーブオリジン"],
        [C056, "光の国"],
        [C061, "ゼペリオン光線"],
        [C062, "トリニティウム光輪"],
        [CX05, "ウルトラマンティガ"],
        [C014, "無幻魔人ジャグラス ジャグラー（魔人態）"],
        [C015, "合体魔王獣ゼッパンドン"],
        [C025, "閻魔獣罪業苦"],
        [C026, "バルタン星人"],
        [C027, "奇機械改竜ギャラクトロン"],
        [C029, "奇機械怪獣デアボリック"],
        [C030, "愛憎戦士カミーラ"],
        [C031, "邪悪なる暗黒破壊神ダークザギ"],
        [C048, "水ノ魔王獣マガジャッパ"],
        [C050, "銀河皇帝カイザーベリアル"],
        [CX03, "超科学星人ダークバルタン"],
    ]
    for (const [id, name] of targets) {
        assert(getCard(id).name === name, `${id} === ${name}`)
    }
    assert(getCard(COST0).cost === 0, "BS01-001 コスト0")
    assert(getCard(VANILLA).cost === 1, "BS01-002 コスト1")
    assert(getCard(GREEN2).cost === 2, "BS01-053 コスト2")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "BS24-058 アルティメット")
    assert(getCard(ENMA5).cost === 5 && getCard(ENMA5).name.includes("閻魔"), "BSC24-007 閻魔コスト5")
    assert(getCard(GATANO).name.includes("ガタノゾーア"), "BSC24-X05 ガタノゾーア")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function lvCores(cardId: string, level: number): number {
    const found = getCard(cardId).levels.find((l) => l.level === level)
    if (!found) throw new Error(`${cardId} に Lv${level} がありません`)
    return found.cores
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CB01-032 超古代怨霊翼獣シビトゾイガー ===")
{
    // e1: 4枚以上デッキ投入可
    assert(validateDeckCards({ [C032]: 40 }) === null, "032-e1: 40枚デッキが通る")
    assert(validateDeckCards({ [C033]: 4, [VANILLA]: 36 }) !== null, "032-e1(比較): 通常カード4枚は不可")

    // e2: カード名を「超古代尖兵怪獣ゾイガー」としても扱う
    const s = game("cb01-032")
    const sp = put(s, "p1", C032, 1)
    assert(spiritHasName(s, "p1", sp, "超古代尖兵怪獣ゾイガー"), "032-e2: 場で「超古代尖兵怪獣ゾイガー」扱い")

    // e3: 破壊時デッキ上2枚オープン→ガタノゾーア/ゾイガー手札・残り破棄
    s.players.p1.deck = [GATANO, GREEN2, VANILLA, VANILLA]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(GATANO), "032-e3: ガタノゾーアを手札に加えた")
    assert(s.players.p1.trashCards.includes(GREEN2), "032-e3: 残りのカードを破棄した")
}

console.log("=== 2. CB01-033 ウルトラマンビクトリー ===")
{
    // e1: 召喚時デッキ上3枚オープン→ウルトラマン1枚手札・残り破棄
    const s = game("cb01-033")
    s.players.p1.deck = [VANILLA, C034, GREEN2, VANILLA, VANILLA]
    s.players.p1.hand = [C033]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "033召喚")
    assert(s.players.p1.hand.includes(C034), "033-e1: ウルトラマンジャックを手札に加えた")
    assert(s.players.p1.trashCards.includes(GREEN2), "033-e1: 残りのカードを破棄した")

    // e2: Lv3アタック中、相手は手札のマジックを使用できない（Lv2では使える）
    const vic = s.players.p1.field.spirits.find((x) => x.cardId === C033)!
    vic.cores = lvCores(C033, 3)
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [SILENT]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: vic.instanceId }) === null, "033 Lv3アタック")
    assert(battleLockedByConstraint(s, "p2", "magic", SILENT, true), "033-e2: Lv3アタック中は相手手札マジック不可")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "033-e2: 相手がマジック使用できない")

    // Lv2は不発
    const s2 = game("cb01-033-lv2")
    const vic2 = put(s2, "p1", C033, lvCores(C033, 2))
    s2.players.p2.hand = [SILENT]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: vic2.instanceId })
    assert(!battleLockedByConstraint(s2, "p2", "magic", SILENT, true), "033-e2(動かない): Lv2ではロックされない")
}

console.log("=== 3. CB01-034 ウルトラマンジャック ===")
{
    // e1: 相手による破壊で手札に戻る（自分の破壊では戻らない）
    const s = game("cb01-034")
    const jack = put(s, "p1", C034, 1)
    destroySpirit(s, "p1", jack.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(C034), "034-e1: 相手破壊で手札に戻る")

    const sSelf = game("cb01-034-self")
    const jackSelf = put(sSelf, "p1", C034, 1)
    destroySpirit(sSelf, "p1", jackSelf.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!sSelf.players.p1.hand.includes(C034) && sSelf.players.p1.trashCards.includes(C034), "034-e1(動かない): 自分の破壊ではトラッシュへ")

    // e2: 相手による消滅で手札に戻る
    const sVan = game("cb01-034-van")
    put(sVan, "p1", C034, 1)
    const opp = put(sVan, "p2", VANILLA, 1)
    resolveAction(sVan, "p2", opp, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(sVan.players.p1.hand.includes(C034), "034-e2: 相手による消滅で手札に戻る")

    // e3: Lv3アタック時コスト6以下破壊（Lv2は不発、コスト7は対象外）
    const sAtk = game("cb01-034-atk")
    const jack3 = put(sAtk, "p1", C034, lvCores(C034, 3))
    const opp6 = put(sAtk, "p2", C044, 1) // コスト6
    const opp7 = put(sAtk, "p2", C045, 1) // コスト7
    sAtk.phase = "attack"
    handleAction(sAtk, "p1", { type: "attack", instanceId: jack3.instanceId })
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "034-e3: コスト6を破壊")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "034-e3: コスト7は破壊されない")

    const sLv2 = game("cb01-034-lv2")
    const jack2 = put(sLv2, "p1", C034, lvCores(C034, 2))
    const opp1 = put(sLv2, "p2", VANILLA, 1)
    sLv2.phase = "attack"
    handleAction(sLv2, "p1", { type: "attack", instanceId: jack2.instanceId })
    assert(sLv2.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "034-e3(動かない): Lv2では破壊しない")
}

console.log("=== 4. CB01-035 月光怪獣再生エレキング（バニラ） ===")
{
    assert(getCard(C035).effects.length === 0, "035: 効果なし")
    const s = game("cb01-035")
    s.players.p1.hand = [C035]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "035: 通常召喚できる")
}

console.log("=== 5. CB01-036 ウルトラマンギンガ ===")
{
    const s = game("cb01-036")
    const ginga = put(s, "p1", C036, lvCores(C036, 1))
    const vic = put(s, "p1", C033, lvCores(C033, 1))
    const nonUltra = put(s, "p1", VANILLA, 1)
    const baseVicBp = getCard(C033).levels[0]!.bp
    const baseVanBp = getCard(VANILLA).levels[0]!.bp
    assert(effectiveBp(s, "p1", vic) === baseVicBp + 3000, "036-e1: 自分のウルトラマンBP+3000")
    assert(effectiveBp(s, "p1", nonUltra) === baseVanBp, "036-e1(動かない): 非ウルトラマンは上がらない")

    // e2: Lv1は不発、Lv3アタック時2ドロー1破棄
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: ginga.instanceId })
    assert(s.players.p1.hand.length === handBefore, "036-e2(動かない): Lv1ではドローしない")

    const s3 = game("cb01-036-lv3")
    const ginga3 = put(s3, "p1", C036, lvCores(C036, 3))
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: ginga3.instanceId })
    assert(s3.players.p1.hand.length === 1 && s3.players.p1.trashCards.length === 1, "036-e2: Lv3アタック時2ドロー1破棄")
}

console.log("=== 6. CB01-037 ミサイル超獣ベロクロン ===")
{
    const s = game("cb01-037")
    const vero = put(s, "p1", C037, 1)
    const o0 = put(s, "p2", COST0, 1)
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", GREEN2, 1)
    const o3 = put(s, "p2", C035, 1) // コスト3
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: vero.instanceId })
    const left = s.players.p2.field.spirits.map((x) => x.instanceId)
    assert(!left.includes(o0.instanceId) && !left.includes(o1.instanceId) && !left.includes(o2.instanceId), "037-e1: コスト0/1/2を1体ずつ破壊")
    assert(left.includes(o3.instanceId), "037-e1: コスト3は残る")
}

console.log("=== 7. CB01-039 ウルトラマンエックス ===")
{
    // e1: 召喚時トラッシュの赤/青スピリット1枚手札（緑のみは戻らない）
    const s = game("cb01-039")
    s.players.p1.trashCards = [GREEN2, VANILLA]
    s.players.p1.hand = [C039]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "039召喚")
    assert(s.players.p1.hand.includes(VANILLA) && !s.players.p1.hand.includes(GREEN2), "039-e1: 赤スピリットのみ手札回収")

    // e2: Lv2アタック時、手札の怪獣(コスト3)破棄→コスト3以下全破壊（コスト4は残る）
    const xSp = s.players.p1.field.spirits.find((x) => x.cardId === C039)!
    xSp.cores = lvCores(C039, 2)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [C035] // 怪獣・コスト3
    const o1 = put(s, "p2", VANILLA, 1) // コスト1
    const o3 = put(s, "p2", C033, 1) // コスト3
    const o4 = put(s, "p2", C036, 1) // コスト4
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: xSp.instanceId })
    assert(s.players.p1.trashCards.includes(C035), "039-e2: 手札の怪獣を破棄")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId || x.instanceId === o3.instanceId), "039-e2: コスト3以下全破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === o4.instanceId), "039-e2: コスト4は残る")

    // Lv1は不発
    const sLv1 = game("cb01-039-lv1")
    const x1 = put(sLv1, "p1", C039, lvCores(C039, 1))
    sLv1.players.p1.hand = [C035]
    const opp1 = put(sLv1, "p2", VANILLA, 1)
    sLv1.phase = "attack"
    handleAction(sLv1, "p1", { type: "attack", instanceId: x1.instanceId })
    assert(sLv1.players.p1.hand.includes(C035) && sLv1.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "039-e2(動かない): Lv1では不発")
}

console.log("=== 8. CB01-044 ウルトラマンメビウス ===")
{
    // e1: 相手の効果で相手手札が増えた後のバースト→2ドロー1破棄して召喚
    const s = game("cb01-044")
    placeBurst(s, "p1", C044)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "draw", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C044), "044-e1: 相手効果ドローでバースト召喚")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "044-e1: 2ドロー1破棄した")

    // e2: Lv2アタック時、コスト(4+自分のウルトラマン数)以下のスピリット/アルティメット破壊
    const meb = s.players.p1.field.spirits.find((x) => x.cardId === C044)!
    meb.cores = lvCores(C044, 2)
    put(s, "p1", C033, 1) // ウルトラマン2体 → コスト6以下破壊可
    refreshLevelAsOverrides(s)
    const oppUlt = putUlt(s, "p2", ULT4, 1) // コスト4アルティメット
    const opp7 = put(s, "p2", C045, 1) // コスト7
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: meb.instanceId })
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "044-e2: コスト6以下のアルティメットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "044-e2: コスト7は破壊されない")

    // Lv1は不発
    const s1 = game("cb01-044-lv1")
    const meb1 = put(s1, "p1", C044, lvCores(C044, 1))
    const opp1 = put(s1, "p2", VANILLA, 1)
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: meb1.instanceId })
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "044-e2(動かない): Lv1では破壊しない")
}

console.log("=== 9. CB01-045 ウルトラマンゼロ ===")
{
    // e1/e2: 【強襲：2】ネクサス疲労でターン2回まで回復（3回目は回復しない）
    const s = game("cb01-045")
    const zero = put(s, "p1", C045, lvCores(C045, 1))
    const n1 = putNexus(s, "p1", C056, 0)
    const n2 = putNexus(s, "p1", C056, 0)
    const n3 = putNexus(s, "p1", C056, 0)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    assert(!zero.isRested && n1.isRested, "045-e1/e2: 強襲1回目で回復")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    assert(!zero.isRested && n2.isRested, "045-e1/e2: 強襲2回目で回復")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    assert(zero.isRested && !n3.isRested, "045-e1/e2(上限): 3回目は強襲できず疲労のまま")

    // e3: Lv2アタック時、相手バースト(コスト4)確認→コスト4以下破壊→バースト破棄
    const s3 = game("cb01-045-e3")
    const zero2 = put(s3, "p1", C045, lvCores(C045, 2))
    placeBurst(s3, "p2", C061) // コスト4バースト
    const opp3 = put(s3, "p2", C035, 1) // コスト3
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: zero2.instanceId })
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "045-e3: バーストコスト以下の相手スピリット破壊")
    assert(s3.players.p2.burst === null && s3.players.p2.trashCards.includes(C061), "045-e3: 破壊成立でバースト破棄")

    // 破壊できなかった場合はバースト破棄されない
    const sNo = game("cb01-045-e3-no")
    const zeroNo = put(sNo, "p1", C045, lvCores(C045, 2))
    placeBurst(sNo, "p2", C061) // コスト4
    put(sNo, "p2", C045, 1) // コスト7（破壊不可）
    sNo.phase = "attack"
    handleAction(sNo, "p1", { type: "attack", instanceId: zeroNo.instanceId })
    assert(sNo.players.p2.burst === C061, "045-e3(動かない): 破壊できないときはバースト破棄されない")
}

console.log("=== 10. CB01-047 ウルトラマンオーブ オーブオリジン ===")
{
    // e1: 手札《煌臨：「ウルトラマンオーブ」》アタックステップフラッシュ
    const s = game("cb01-047")
    const hostOrb = put(s, "p1", C047, lvCores(C047, 2))
    const nonOrb = put(s, "p1", C033, 2)
    s.players.p1.hand = [C047]
    // メインステップでは煌臨不可
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOrb.instanceId }) !== null, "047-e1(動かない): メインステップは煌臨不可")

    // アタックステップのフラッシュへ入る
    const atkSp = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atkSp.instanceId })
    handleAction(s, "p2", { type: "pass" }) // p1 フラッシュ優先権
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonOrb.instanceId }) !== null, "047-e1(動かない): 非オーブには煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOrb.instanceId }) === null, "047-e1: オーブに手札から煌臨成功")
    const kourinOrb = s.players.p1.field.spirits.find((x) => x.instanceId === hostOrb.instanceId)!
    assert((kourinOrb.kourinOrigins?.length ?? 0) === 1, "047-e1: 煌臨元が1枚ある")

    // e2: 煌臨中は相手の効果で破壊されない
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === kourinOrb.instanceId), "047-e2: 煌臨中は相手効果破壊耐性あり")

    // バトルを終えて e3: Lv2アタック時 煌臨元数(1)だけコスト7以下破壊
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    kourinOrb.cores = lvCores(C047, 2)
    refreshLevelAsOverrides(s)
    const opp7a = put(s, "p2", C045, 1) // コスト7
    const opp8 = put(s, "p2", CX05, 1) // コスト8
    assert(handleAction(s, "p1", { type: "attack", instanceId: kourinOrb.instanceId }) === null, "047-e3: 煌臨後のアタックが通る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp7a.instanceId), "047-e3: 煌臨元1枚でコスト7以下を1体破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId), "047-e3: コスト8は破壊されない")

    // 煌臨元0枚の通常召喚個体は e2 耐性なし＆e3 破壊0体
    const sPlain = game("cb01-047-plain")
    const plainOrb = put(sPlain, "p1", C047, lvCores(C047, 2))
    const opp1 = put(sPlain, "p2", VANILLA, 1)
    sPlain.phase = "attack"
    handleAction(sPlain, "p1", { type: "attack", instanceId: plainOrb.instanceId })
    assert(sPlain.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "047-e3(動かない): 煌臨元0枚なら破壊0体")
    resolveAction(sPlain, "p2", opp1, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!sPlain.players.p1.field.spirits.some((x) => x.instanceId === plainOrb.instanceId), "047-e2(動かない): 非煌臨時は相手効果で破壊される")
}

console.log("=== 11. CB01-056 光の国 ===")
{
    // e1: メインステップ疲労でウルトラマンの軽減をすべて満たす
    const s = game("cb01-056")
    const land = putNexus(s, "p1", C056, lvCores(C056, 2))
    const costBefore = effectiveCost(s, "p1", getCard(C045)) // コスト7 軽減4 → 場の青1で実効6
    s.players.p1.hand = [C045]
    const resBefore = s.players.p1.reserve
    assert(
        handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            payOffInstanceId: land.instanceId,
        }) === null,
        "056-e1: 光の国を疲労させてウルトラマンゼロを軽減最大で召喚",
    )
    const zero = s.players.p1.field.spirits.find((x) => x.cardId === C045)!
    assert(land.isRested, "056-e1: 光の国が疲労した")
    // 支払ったコスト(7-4=3) + 配置コア1 = 4消費（通常6+1=7消費より3少ない）
    assert(resBefore - s.players.p1.reserve === 4 && costBefore === 6, "056-e1: 全軽減が満たされた")

    // e2: Lv2 自分の効果で相手スピリット破壊時ボイドから自分のスピリットに+1コア
    const opp = put(s, "p2", VANILLA, 1)
    const coresBefore = zero.cores
    resolveAction(s, "p1", zero, { type: "destroy", count: 1 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "相手スピリットを効果破壊")
    assert(zero.cores === coresBefore + 1, "056-e2: Lv2で効果破壊時にボイドから+1コア")

    // Lv1は不発
    const s1 = game("cb01-056-lv1")
    putNexus(s1, "p1", C056, lvCores(C056, 1))
    const sp1 = put(s1, "p1", VANILLA, 1)
    put(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p1", sp1, { type: "destroy", count: 1 })
    assert(sp1.cores === 1, "056-e2(動かない): Lv1ではコアが増えない")
}

console.log("=== 12. CB01-061 ゼペリオン光線 ===")
{
    // e1: バースト（相手召喚時効果発揮後）コスト6以下破壊＋コスト支払いでメイン発揮
    const s = game("cb01-061")
    placeBurst(s, "p1", C061)
    put(s, "p1", C033, 1) // ウルトラマンあり → メイン破棄1枚
    s.turnPlayer = "p2"
    const opp6 = put(s, "p2", C044, 1) // コスト6
    s.players.p2.hand = [C039] // 召喚時効果あり（コスト5）
    s.players.p2.trashCards = [VANILLA]
    handleAction(s, "p2", { type: "summon", handIndex: 0 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "061-e1: バーストでコスト6破壊")
    assert(s.players.p1.hand.length === 2, "061-e1/e2: thenPayでメイン発揮(3ドロー1破棄で手札2)")

    // e2: メイン単体（ウルトラマンなし → 3ドロー3破棄）
    const sNo = game("cb01-061-no")
    sNo.players.p1.hand = [C061]
    assert(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "061-e2: メイン使用")
    assert(sNo.players.p1.hand.length === 0, "061-e2(動かない分岐): ウルトラマンなしでは3枚破棄")
}

console.log("=== 13. CB01-062 トリニティウム光輪 ===")
{
    // ウルトラマンオーブアタック中：コスト5以下1体＋コスト問わず1体の計2体破壊
    const s = game("cb01-062")
    const orb = put(s, "p1", C047, 1)
    const opp5 = put(s, "p2", C039, 1) // コスト5
    const opp8 = put(s, "p2", CX05, 1) // コスト8
    s.players.p1.hand = [C062]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: orb.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "062-e1: オーブアタック中フラッシュ使用")
    assert(
        !s.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId) &&
            !s.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId),
        "062-e1: コスト5以下＋コスト問わずの計2体破壊",
    )

    // 通常スピリットアタック中：コスト5以下1体のみ（コスト8は残る）
    const s2 = game("cb01-062-normal")
    const atk = put(s2, "p1", VANILLA, 1)
    const o5 = put(s2, "p2", C039, 1)
    const o8 = put(s2, "p2", CX05, 1)
    s2.players.p1.hand = [C062]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "062-e1: 通常フラッシュ使用")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === o5.instanceId), "062-e1: コスト5以下を破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === o8.instanceId), "062-e1(動かない分岐): オーブ不在でコスト8は残る")
}

console.log("=== 14. CB01-X05 ウルトラマンティガ ===")
{
    // e1: Lv1のみ 最もコストが高い相手スピリット/アルティメット破壊
    const s1 = game("cb01-x05-lv1")
    const tiga1 = put(s1, "p1", CX05, lvCores(CX05, 1))
    const o1 = put(s1, "p2", VANILLA, 1)
    const oUlt4 = putUlt(s1, "p2", ULT4, 1)
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: tiga1.instanceId })
    assert(!s1.players.p2.field.ultimates.some((x) => x.instanceId === oUlt4.instanceId), "X05-e1: Lv1で最高コストのアルティメット破壊")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "X05-e1: 低コストは残る")

    // e2: Lv2のみ 青シンボル+1＆最高Lvでないスピリットからブロック不可（最高Lvはブロック可）
    const s2 = game("cb01-x05-lv2")
    const tiga2 = put(s2, "p1", CX05, lvCores(CX05, 2))
    const lowLvBlocker = put(s2, "p2", C033, lvCores(C033, 1)) // Lv1（最高Lv3でない）
    const maxLvBlocker = put(s2, "p2", C033, lvCores(C033, 3)) // Lv3（最高Lv）
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: tiga2.instanceId })
    assert(effectiveSymbols(s2, "p1", tiga2).filter((c) => c === "blue").length >= 2, "X05-e2: Lv2アタック時青シンボル+1")
    assert(canBlock(s2, "p2", lowLvBlocker, "p1", tiga2) !== null, "X05-e2: 最高Lvでないスピリットはブロック不可")
    assert(canBlock(s2, "p2", maxLvBlocker, "p1", tiga2) === null, "X05-e2: 最高Lvスピリットはブロック可")

    // e3: Lv3のみ コスト8以上全破壊（コスト7は残る）
    const s3 = game("cb01-x05-lv3")
    const tiga3 = put(s3, "p1", CX05, lvCores(CX05, 3))
    const o8a = put(s3, "p2", CX05, 1) // コスト8
    const o10 = put(s3, "p2", C029, 1) // コスト10
    const o7 = put(s3, "p2", C045, 1) // コスト7
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: tiga3.instanceId })
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === o8a.instanceId || x.instanceId === o10.instanceId), "X05-e3: Lv3でコスト8以上全破壊")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === o7.instanceId), "X05-e3: コスト7は残る")
}

console.log("=== 15. CB01-014 無幻魔人ジャグラス ジャグ���ー（魔人態） ===")
{
    // e1: 召喚時デッキ上5枚オープン→魔王獣1枚手札・残り破棄
    const s = game("cb01-014")
    s.players.p1.deck = [VANILLA, C048, GREEN2, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C014]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "014召喚")
    assert(s.players.p1.hand.includes(C048), "014-e1: 魔王獣(マガジャッパ)を手札に加えた")

    // e2: Lv2 自分の魔王獣2体が同時破壊されても手札1枚破棄で1体だけ疲労状態で残る(Q12821)
    const jug = s.players.p1.field.spirits.find((x) => x.cardId === C014)!
    jug.cores = lvCores(C014, 2)
    refreshLevelAsOverrides(s)
    const mao1 = put(s, "p1", C048, 1)
    const mao2 = put(s, "p1", C048, 1)
    s.players.p1.hand = [VANILLA, GREEN2]
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: mao1.instanceId },
            { pid: "p1", instanceId: mao2.instanceId },
        ],
        { sourcePid: "p2", sourceType: "magic" },
    )
    const survived = s.players.p1.field.spirits.filter((x) => x.cardId === C048)
    assert(survived.length === 1 && survived[0]!.isRested, "014-e2: 同時破壊でも1体だけ疲労状態で残る")
    assert(s.players.p1.hand.length === 1, "014-e2: 手札を1枚破棄した")
}

console.log("=== 16. CB01-015 合体魔王獣ゼッパンドン ===")
{
    // e1: カード名を「ゼットン」としても扱う
    const s = game("cb01-015")
    const zep = put(s, "p1", C015, lvCores(C015, 1))
    assert(spiritHasName(s, "p1", zep, "ゼットン"), "015-e1: 「ゼットン」としても扱う")

    // e2: アタック時シンボル1つの相手破壊＋リザーブ/スピリットのソウルコアをトラッシュで自分1体回復
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zep.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "015-e2: シンボル1つの相手を破壊")
    const scZone: string | undefined = s.players.p1.soulCore?.zone
    assert(scZone === "trash" && !zep.isRested, "015-e2: ソウルコアをトラッシュに置いて回復")

    // ソウルコアがネクサス上にある場合は支払えず回復しない
    const sNex = game("cb01-015-nex")
    const zepN = put(sNex, "p1", C015, lvCores(C015, 1))
    const nex = putNexus(sNex, "p1", C056, 1)
    sNex.players.p1.soulCore = { zone: "instance", instanceId: nex.instanceId }
    sNex.phase = "attack"
    handleAction(sNex, "p1", { type: "attack", instanceId: zepN.instanceId })
    assert(zepN.isRested, "015-e2(動かない): ネクサス上のソウルコアは支払えず回復しない")
}

console.log("=== 17. CB01-025 閻魔獣罪業苦 ===")
{
    // e1: 「閻魔獣ザイゴーグ」扱い + e2: 召喚時デッキ上5枚破棄→閻魔スピリット枚数ぶん相手全スピリットからコア除去
    const s = game("cb01-025")
    s.players.p1.deck = [ENMA5, C025, VANILLA, VANILLA, VANILLA, VANILLA] // 閻魔2枚
    const opp1 = put(s, "p2", VANILLA, 3)
    const opp2 = put(s, "p2", GREEN2, 3)
    s.players.p1.hand = [C025]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "025召喚")
    const zaig = s.players.p1.field.spirits.find((x) => x.cardId === C025)!
    assert(spiritHasName(s, "p1", zaig, "閻魔獣ザイゴーグ"), "025-e1: 「閻魔獣ザイゴーグ」としても扱う")
    assert(opp1.cores === 1 && opp2.cores === 1, "025-e2: 破棄された閻魔2枚ぶん相手全スピリットから2コアずつ除去")

    // e3: Lv2アタック時 トラッシュのコスト6以下「閻魔」スピリット(ENMA5 コスト5)を無償召喚（コスト7のC025は不可）
    zaig.cores = lvCores(C025, 2)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zaig.instanceId })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ENMA5), "025-e3: トラッシュのコスト5閻魔を無償召喚")
    assert(s.players.p1.trashCards.includes(C025), "025-e3: コスト7の閻魔は召喚されない")
}

console.log("=== 18. CB01-026 バルタン星人 ===")
{
    // e1: 召喚時【分身：1】 + e2: 自分メインステップ中緑シンボル+1（元シンボル紫1）
    const s = game("cb01-026")
    s.players.p1.hand = [C026]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "026召喚")
    const baltan = s.players.p1.field.spirits.find((x) => x.cardId === C026)!
    assert(s.players.p1.field.spirits.some((x) => x.bunshinOf !== undefined), "026-e1: 分身スピリットが1体召喚された")
    assert(effectiveSymbols(s, "p1", baltan).filter((c) => c === "green").length === 1, "026-e2: メインステップ中は緑シンボル+1")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveSymbols(s, "p1", baltan).filter((c) => c === "green").length === 0, "026-e2(動かない): アタックステップ中は増えない")
}

console.log("=== 19. CB01-027 奇機械改竜ギャラクトロン ===")
{
    // e1: 召喚時 疲労コスト6以下破壊でボイドから自身+1コア + e2: 白シンボル扱い
    const s = game("cb01-027")
    const rested = put(s, "p2", C044, 1) // コスト6
    rested.isRested = true
    s.players.p1.hand = [C027]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "027召喚")
    const gala = s.players.p1.field.spirits.find((x) => x.cardId === C027)!
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "027-e1: 疲労コスト6を破壊")
    assert(gala.cores === 2, "027-e1: 破壊成立でボイドから自身に+1コア")
    assert(effectiveSymbols(s, "p1", gala).includes("white"), "027-e2: シンボルを白としても扱う")

    // 対象なしでは増えない
    const sNo = game("cb01-027-no")
    put(sNo, "p2", VANILLA, 1) // 回復状態
    sNo.players.p1.hand = [C027]
    handleAction(sNo, "p1", { type: "summon", handIndex: 0 })
    const galaNo = sNo.players.p1.field.spirits.find((x) => x.cardId === C027)!
    assert(galaNo.cores === 1, "027-e1(動かない): 疲労対象なしではコアが増えない")
}

console.log("=== 20. CB01-029 奇機械怪獣デアボリック ===")
{
    // e1: 相手アタックステップにスピリットがアタックしたら自身回復（アルティメットアタックでは回復しない）
    const s = game("cb01-029")
    const dea = put(s, "p1", C029, lvCores(C029, 1))
    dea.isRested = true
    const oppUlt = putUlt(s, "p2", ULT4, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(dea.isRested, "029-e1(動かない): アルティメットのアタックでは回復しない")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId })
    assert(!dea.isRested, "029-e1: 相手スピリットのアタックで回復")

    // e2: Lv2アタック時 相手スピリット1体デッキ上へ戻し自身+1コア（Lv1は不発）
    const s2 = game("cb01-029-e2")
    const dea2 = put(s2, "p1", C029, lvCores(C029, 2))
    const opp2 = put(s2, "p2", C035, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: dea2.instanceId })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "029-e2: 相手スピリットをデッキ上へ")
    assert(s2.players.p2.deck[0] === C035 && dea2.cores === lvCores(C029, 2) + 1, "029-e2: デッキトップに戻り自身+1コア")

    // e3: Lv3相手破壊時に相手手札1枚ランダム破棄（Lv2は不発）
    const s3 = game("cb01-029-e3")
    const dea3 = put(s3, "p1", C029, lvCores(C029, 3))
    s3.players.p2.hand = [VANILLA, GREEN2]
    destroySpirit(s3, "p1", dea3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.players.p2.hand.length === 1, "029-e3: Lv3相手破壊で相手手札1枚ランダム破棄")

    const s3No = game("cb01-029-e3-lv2")
    const deaLv2 = put(s3No, "p1", C029, lvCores(C029, 2))
    s3No.players.p2.hand = [VANILLA]
    destroySpirit(s3No, "p1", deaLv2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3No.players.p2.hand.length === 1, "029-e3(動かない): Lv2では破棄しない")
}

console.log("=== 21. CB01-030 愛憎戦士カミーラ ===")
{
    // e1: 召喚時 手札のスピリット1枚破棄で2ドロー（スピリットなしでは不発）
    const s = game("cb01-030")
    s.players.p1.hand = [C030, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "030召喚")
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.hand.length === 2, "030-e1: スピリット破棄で2ドロー")

    // e2: Lv2相手破壊時 手札/トラッシュのガタノゾーアを無償召喚（Lv1は不発）
    const cam = s.players.p1.field.spirits.find((x) => x.cardId === C030)!
    cam.cores = lvCores(C030, 2)
    refreshLevelAsOverrides(s)
    s.players.p1.trashCards.push(GATANO)
    destroySpirit(s, "p1", cam.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GATANO), "030-e2: トラッシュからガタノゾーアを無償召喚")

    const s1 = game("cb01-030-lv1")
    const cam1 = put(s1, "p1", C030, lvCores(C030, 1))
    s1.players.p1.hand = [GATANO]
    destroySpirit(s1, "p1", cam1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s1.players.p1.field.spirits.some((x) => x.cardId === GATANO), "030-e2(動かない): Lv1では召喚しない")
}

console.log("=== 22. CB01-031 邪悪なる暗黒破壊神ダークザギ ===")
{
    // e1: 相手による破壊・消滅後のバースト召喚 + e2: 召喚時疲労スピリット/アルティメット破壊
    const s = game("cb01-031")
    placeBurst(s, "p1", C031)
    const victim = put(s, "p1", VANILLA, 1)
    const oppUlt = putUlt(s, "p2", ULT4, 1)
    oppUlt.isRested = true
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C031), "031-e1: 相手破壊でバースト召喚")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "031-e2: 召喚時に疲労アルティメット破壊")

    // 消滅でもバースト発動
    const sVan = game("cb01-031-van")
    placeBurst(sVan, "p1", C031)
    put(sVan, "p1", VANILLA, 1)
    const oppV = put(sVan, "p2", VANILLA, 1)
    resolveAction(sVan, "p2", oppV, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(sVan.players.p1.field.spirits.some((x) => x.cardId === C031), "031-e1: 相手消滅でもバースト召喚")

    // e3: Lv2アタック時 5枚破棄→マジックあれば相手スピリット1体破壊（マジックなしでは破壊しない）
    const zagi = s.players.p1.field.spirits.find((x) => x.cardId === C031)!
    zagi.cores = lvCores(C031, 2)
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [SILENT, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.deck = [SILENT, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const oppTgt = put(s, "p2", GREEN2, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zagi.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTgt.instanceId), "031-e3: マジック破棄で相手スピリット破壊")

    const sNoM = game("cb01-031-nom")
    const zagi2 = put(sNoM, "p1", C031, lvCores(C031, 2))
    const oppKeep = put(sNoM, "p2", GREEN2, 1)
    sNoM.phase = "attack"
    handleAction(sNoM, "p1", { type: "attack", instanceId: zagi2.instanceId })
    assert(sNoM.players.p2.field.spirits.some((x) => x.instanceId === oppKeep.instanceId), "031-e3(動かない): マジックなしでは破壊しない")
}

console.log("=== 23. CB01-048 水ノ魔王獣マガジャッパ ===")
{
    const s = game("cb01-048")
    const jappa = put(s, "p1", C048, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = []
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: jappa.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(declareBlock(s, "p2", blocker.instanceId) !== null, "048-e1: 手札0ではブロックできない")

    // 手札1枚あれば破棄してブロックできる
    const s2 = game("cb01-048-ok")
    const jappa2 = put(s2, "p1", C048, 1)
    const blocker2 = put(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [GREEN2]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: jappa2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(declareBlock(s2, "p2", blocker2.instanceId) === null, "048-e1: 手札1枚破棄してブロック成功")
    assert(s2.players.p2.hand.length === 0 && s2.players.p2.trashCards.includes(GREEN2), "048-e1: ブロック代償の手札が破棄された")
}

console.log("=== 24. CB01-050 銀河皇帝カイザーベリアル ===")
{
    // e1: ライフ減少バースト→コスト5以下全破壊→破壊体数ぶんリザーブ+コア→召喚
    const s = game("cb01-050")
    placeBurst(s, "p1", C050)
    const o1 = put(s, "p2", VANILLA, 1) // コスト1
    const o5 = put(s, "p2", C039, 1) // コスト5
    const o6 = put(s, "p2", C044, 1) // コスト6（残る）
    const resBefore = s.players.p1.reserve
    fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId || x.instanceId === o5.instanceId), "050-e1: コスト5以下全破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === o6.instanceId), "050-e1: コスト6は残る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C050), "050-e1: バースト召喚")
    // 破壊2体でボイドからリザーブ+2、召喚配置コアで-1 → 純増+1
    assert(s.players.p1.reserve === resBefore + 1, "050-e1: 破壊2体ぶんリザーブに+2コア（配置-1で純増+1）")

    // e2: Lv2アタック時 相手スピリット1体から2コアをリザーブへ（Lv1は不発）
    const bel = s.players.p1.field.spirits.find((x) => x.cardId === C050)!
    bel.cores = lvCores(C050, 2)
    refreshLevelAsOverrides(s)
    o6.cores = 4
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: bel.instanceId })
    assert(o6.cores === 2, "050-e2: Lv2アタック時相手スピリットから2コア除去")

    const s1 = game("cb01-050-lv1")
    const bel1 = put(s1, "p1", C050, lvCores(C050, 1))
    const opp4 = put(s1, "p2", VANILLA, 4)
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: bel1.instanceId })
    assert(opp4.cores === 4, "050-e2(動かない): Lv1では除去しない")
}

console.log("=== 25. CB01-X03 超科学星人ダークバルタン ===")
{
    // e1: 「バルタン星人」扱い + e2: アタック時(バルタン星人+分身+2)個をリザーブへ振り分け
    const s = game("cb01-x03")
    const dark = put(s, "p1", CX03, lvCores(CX03, 2))
    assert(spiritHasName(s, "p1", dark, "バルタン星人"), "X03-e1: 「バルタン星人」としても扱う")
    put(s, "p1", C026, 1) // バルタン星人2体目 → 2 + 2 = 4コア除去
    const opp = put(s, "p2", VANILLA, 5)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: dark.instanceId })
    assert(opp.cores === 1, "X03-e2: バルタン星人2体+2=4コア除去")

    // e3: Lv2 系統「冥主」アタック中バースト発動不可（Lv1や非対象は可）
    assert(battleLockedByConstraint(s, "p2", "burst"), "X03-e3: Lv2冥主アタック中は相手バースト発動不可")

    const sLv1 = game("cb01-x03-lv1")
    const dark1 = put(sLv1, "p1", CX03, lvCores(CX03, 1))
    sLv1.phase = "attack"
    handleAction(sLv1, "p1", { type: "attack", instanceId: dark1.instanceId })
    assert(!battleLockedByConstraint(sLv1, "p2", "burst"), "X03-e3(動かない): Lv1ではロックされない")
}

console.log("=== 26. 対話モード（途中停止→選択回答→再開） ===")
{
    // 26-1: CB01-045-e3 任意効果の辞退と実行
    const s = game("cb01-int-045")
    s.interactiveTargets = true
    const zero = put(s, "p1", C045, lvCores(C045, 2))
    placeBurst(s, "p2", C061)
    const opp = put(s, "p2", C035, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zero.instanceId })
    assert(s.pendingChoice !== null, "対話045: 任意確認で停止した")
    const decline045 = s.pendingChoice!.optional ? { type: "resolveChoice" as const } : { type: "resolveChoice" as const, option: s.pendingChoice!.options![1]! }
    assert(handleAction(s, "p1", decline045) === null, "対話045: 辞退を回答")
    assert(s.pendingChoice === null, "対話045: 辞退後に再開完了")
    assert(s.players.p2.burst === C061 && s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "対話045: 辞退時は破壊もバースト破棄も起きない")

    // 26-2: CB01-031-e3 モード選択（自分デッキ破棄 vs 相手デッキ破棄）
    const s2 = game("cb01-int-031")
    s2.interactiveTargets = true
    const zagi = put(s2, "p1", C031, lvCores(C031, 2))
    s2.players.p2.deck = [SILENT, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const opp2 = put(s2, "p2", GREEN2, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: zagi.instanceId })
    assert(s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options?.length ?? 0) >= 2, "対話031: モード選択で停止した")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! }) === null, "対話031: 相手デッキ5枚破棄を選択")
    assert(s2.pendingChoice === null, "対話031: 解決完了")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "対話031: 相手デッキのマジック破棄でスピリット破壊")

    // 26-3: CB01-014-e2 破壊時残しの対話確認（辞退）
    const s3 = game("cb01-int-014")
    s3.interactiveTargets = true
    put(s3, "p1", C014, lvCores(C014, 2))
    const mao = put(s3, "p1", C048, 1)
    s3.players.p1.hand = [VANILLA]
    destroySpirit(s3, "p1", mao.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.pendingChoice !== null, "対話014: 破壊時残し確認で停止した")
    const decline014 = s3.pendingChoice!.optional ? { type: "resolveChoice" as const } : { type: "resolveChoice" as const, option: s3.pendingChoice!.options![1]! }
    assert(handleAction(s3, "p1", decline014) === null, "対話014: 残さないを選択")
    assert(s3.pendingChoice === null, "対話014: 再開完了")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === mao.instanceId) && s3.players.p1.hand.includes(VANILLA), "対話014: 辞退すると破壊され手札も残る")
}

console.log("すべてのチェックに合格しました 🎉（part1961）")
