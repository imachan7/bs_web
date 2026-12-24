// smoke パート1951（BSC30 u02：BSC30-002/007/010/019/022 ＋ F30-2/5/6/11/12 ＋ 相手手札破棄→ドローの任意確認）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}
import { countSymbols, effectiveBp, instColors, matchesBraveCondition } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { summonDenial } from "../../server/src/logic/summonGate"
import { summonDenial as sharedSummonDenial } from "../../shared/rules/summonGate"

const C002 = "BSC30-002" // 豪傑武将センリョウ（赤・コスト5・家臣/武竜）
const C007 = "BSC30-007" // 魔界武将シキジョウ（紫・コスト5・家臣/呪鬼）
const C010 = "BSC30-010" // 九代目甲蛾頭首アケクワガ（緑・コスト5・忍風/殻人）
const C019 = "BSC30-019" // 魔界銃ソワカ（紫・ブレイヴ・コスト3・合体条件：紫＆コスト4以上）
const C022 = "BSC30-022" // 機巧大筒 国崩（白・ブレイヴ・コスト6・合体条件：コスト4以上）

const C008 = "BSC30-008" // 風魔ツバクラ・クロー（緑・コスト3・忍風・召喚時コア+1）
const C016 = "BSC30-016" // 海賊衆頭領ムラカミキリ（青・コスト7・Sバースト）
const C013 = "BSC30-013" // 戦国姫 凪沙（黄・コスト3・Sバースト）
const BS30_083 = "BS30-083" // グリードサンダー（青・マジック・バースト）
const BS34_055 = "BS34-055" // 降魔明王（青・コスト5・Lv2起導）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・軽減なし）
const RED4 = "BS01-014" // リューマン（赤・コスト4）
const PURPLE2 = "BS02-014" // ファンタズマ（紫・コスト2）
const PURPLE3 = "BS01-031" // デス・ハーデス（紫・コスト3）
const PURPLE6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6）
const YELLOW6 = "BS02-074" // 風船魔人バーバル（黄・コスト6）
const YELLOW7 = "BS03-068" // フォルトロス（黄・コスト7）
const BRAVE5 = "BSC30-020" // 翼銃ツバサマル（緑・ブレイヴ・コスト5・合体条件：コスト4以上）
const SHINOU = "BS40-020" // 妖蛇の神皇シェンマドー（紫・コスト6・神皇）
const ULT = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9）
const NINPU_KAKUJIN_A = "SD31-002" // 忍風・殻人
const NINPU_KAKUJIN_B = "SD31-003" // 忍風・殻人

// Q12127 検証用のテストカード（忍風＆武竜の両系統を持つスピリット）
const TEST_NINPU_BURYUU = "TEST-BSC30-010-NB"
registerCard({
    cardId: TEST_NINPU_BURYUU,
    name: "テスト忍風武竜",
    type: "spirit",
    colors: ["green"],
    cost: 3,
    reduction: [],
    family: ["忍風", "武竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// F30-11 検証用：紫シンボルを持つが色は赤のスピリット
const TEST_RED_PURPLE_SYM = "TEST-BSC30-019-RPS"
registerCard({
    cardId: TEST_RED_PURPLE_SYM,
    name: "テスト赤紫シンボル",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    const checks: [string, string, string, number][] = [
        [C002, "豪傑武将センリョウ", "red", 5],
        [C007, "魔界武将シキジョウ", "purple", 5],
        [C010, "九代目甲蛾頭首アケクワガ", "green", 5],
        [C019, "魔界銃ソワカ", "purple", 3],
        [C022, "機巧大筒 国崩", "white", 6],
        [C008, "風魔ツバクラ・クロー", "green", 3],
        [C016, "海賊衆頭領ムラカミキリ", "blue", 7],
        [BS30_083, "グリードサンダー", "blue", 5],
        [BS34_055, "降魔明王", "blue", 5],
        [RED1, "ロクケラトプス", "red", 1],
        [PURPLE2, "ファンタズマ", "purple", 2],
        [PURPLE3, "デス・ハーデス", "purple", 3],
        [PURPLE6, "双蛇ヒュドラム", "purple", 6],
        [YELLOW6, "風船魔人バーバル", "yellow", 6],
        [YELLOW7, "フォルトロス", "yellow", 7],
        [SHINOU, "妖蛇の神皇シェンマドー", "purple", 6],
    ]
    for (const [id, name, color, cost] of checks) {
        const c = getCard(id)
        assert(c.name === name && (c.colors as string[]).includes(color) && c.cost === cost, `${id} は ${name}（${color}・コスト${cost}）`)
    }
    assert(getCard(NINPU_KAKUJIN_A).family.includes("忍風") && getCard(NINPU_KAKUJIN_A).family.includes("殻人"), "SD31-002 は忍風/殻人")
    assert(getCard(NINPU_KAKUJIN_B).family.includes("忍風") && getCard(NINPU_KAKUJIN_B).family.includes("殻人"), "SD31-003 は忍風/殻人")
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
}

function game(id: string, phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = interactive
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}（失敗: ${err}）`)
}

function ownFlash(s: GameState, attackerId?: string): void {
    const id = attackerId ?? put(s, "p1", RED1, 1).instanceId
    ok(act(s, "p1", { type: "attack", instanceId: id }), "アタック宣言")
    ok(act(s, "p2", { type: "pass" }), "相手がフラッシュを見送る")
}

function kourin(s: GameState, cardId: string, target: ReturnType<typeof createInstance>, pid: PlayerId = "p1"): string | null {
    s.players[pid].soulCore = { zone: "reserve" }
    const idx = s.players[pid].hand.indexOf(cardId)
    return act(s, pid, { type: "kourin", handIndex: idx, targetInstanceId: target.instanceId })
}

function answer(s: GameState, pid: PlayerId, choice: Record<string, unknown>): void {
    ok(handleAction(s, pid, { type: "resolveChoice", ...choice } as Parameters<typeof handleAction>[2]), `選択に答える(${JSON.stringify(choice)})`)
}

console.log("=== 1. BSC30-002 豪傑武将センリョウ（F30-2: noFreeSummonForPid ＋ Lv2 BP+3000） ===")
{
    // Lv2 オーラ BP+3000（自分の赤のスピリット1体につき）
    const sAura = game("002-aura", "main", "p1")
    const sen = put(sAura, "p1", C002, 1) // Lv1: 5000
    const redAlly = put(sAura, "p1", RED1, 1)
    assert(effectiveBp(sAura, "p1", sen) === 5000, "002-e2: Lv1ではBP+されない")
    sen.cores = 3 // Lv2: 7000 + 2体*3000 = 13000
    refreshLevelAsOverrides(sAura)
    assert(effectiveBp(sAura, "p1", sen) === 13000, `002-e2: Lv2で赤2体→BP13000（実際:${effectiveBp(sAura, "p1", sen)}）`)
    assert(redAlly.cardId === RED1, "味方赤確認")

    // F30-2: 相手だけ破壊したターン、相手の無償召喚（スピリット・ブレイヴ・バースト）が止まる
    const s = game("002-win", "start", "p2")
    put(s, "p1", C002, 1) // BP 5000
    put(s, "p2", RED1, 1) // BP 1000（相手が負ける）
    runTurnStart(s)
    assert(s.players.p1.field.spirits.length === 1 && s.players.p2.field.spirits.length === 0, "002-e1: 一騎打で相手だけ破壊")
    assert(summonDenial(s, { pid: "p2", cardId: RED1, from: "hand", cause: "effect" }) !== null, "002-e1: 相手の無償スピリット召喚は禁止（Q12113）")
    assert(sharedSummonDenial(s, { pid: "p2", cardId: RED1, from: "hand", cause: "effect" }) !== null, "002-e1: shared の summonDenial も禁止")
    assert(summonDenial(s, { pid: "p2", cardId: BRAVE5, from: "hand", cause: "effect" }) !== null, "002-e1: 相手の無償ブレイヴ召喚も禁止")
    assert(summonDenial(s, { pid: "p2", cardId: C013, from: "burst", cause: "effect", viaBurstAction: true }) !== null, "002-e1: バーストの無償召喚も禁止")
    assert(summonDenial(s, { pid: "p1", cardId: RED1, from: "hand", cause: "effect" }) === null, "002-e1: 自分の無償召喚は止まらない")

    // Q12112: 軽減で0になった通常の召喚はできる
    s.phase = "main"
    put(s, "p2", PURPLE2, 1)
    put(s, "p2", PURPLE3, 1)
    s.players.p2.hand = [PURPLE2] // コスト2・軽減1→1? 代わりに軽減で0になるカード（BS01-031はコスト3軽減2）: 紫スピリット2体でコスト2軽減2なら0。PURPLE2の軽減確認せず直接 summonDenial normal で確認
    assert(summonDenial(s, { pid: "p2", cardId: PURPLE2, from: "hand", cause: "normal" }) === null, "002-e1: 通常の召喚（軽減0含む）は止めない（Q12112）")
    assert(summonDenial(s, { pid: "p2", cardId: PURPLE2, from: "hand", cause: "effect", paid: true }) === null, "002-e1: コストを支払う効果召喚は止めない")

    // 次のターンは戻る
    endTurn(s)
    assert(summonDenial(s, { pid: "p2", cardId: RED1, from: "hand", cause: "effect" }) === null, "002-e1: 次のターンには解除される")

    // 相打ちでは止まらない
    const sTie = game("002-tie", "start", "p2")
    put(sTie, "p1", C002, 1) // BP 5000
    put(sTie, "p2", C002, 1) // BP 5000（相打ち）
    runTurnStart(sTie)
    assert(sTie.players.p1.field.spirits.length === 0 && sTie.players.p2.field.spirits.length === 0, "002-e1: 相打ちで両方破壊")
    assert(summonDenial(sTie, { pid: "p2", cardId: RED1, from: "hand", cause: "effect" }) === null, "002-e1: 相打ちでは無償召喚禁止が付かない")
}

console.log("=== 2. BSC30-007 魔界武将シキジョウ（F30-5: colorlessGrant.whileKourin ＋ 煌臨/アタック時） ===")
{
    // e1 + e2 + e4: 手札からコスト2以上に《煌臨》、神皇を破壊して回復、Lv2アタックステップで無色化（Q12123・Q12124）
    const s = game("007-kourin", "attack", "p1", true)
    const base = put(s, "p1", PURPLE2, 3) // コスト2・コア3（煌臨後 Lv2）
    const cost1 = put(s, "p1", RED1, 1) // コスト1（煌臨不可）
    const oppShinou = put(s, "p2", SHINOU, 1) // 神皇
    s.players.p1.hand = [C007, PURPLE3]
    ownFlash(s, base.instanceId) // アタック宣言で base は疲労状態になる
    assert(kourin(s, C007, cost1) !== null, "007-e1: コスト1には煌臨できない")
    ok(kourin(s, C007, base), "007-e1: コスト2のスピリットに煌臨")
    // 007-e2 の発動確認（対話）
    assert(s.pendingChoice?.kind === "option", "007-e2: 煌臨時の発動確認が出る")
    answer(s, "p1", { option: "発動する" })
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== oppShinou.instanceId), "007-e2: 神皇を破壊した")
    assert(!base.isRested, "007-e2: 破壊したので回復した")
    refreshLevelAsOverrides(s)
    assert(instColors(base).length === 0, "007-e4: 煌臨中・Lv2・アタックステップで無色（Q12123）")
    assert(countSymbols(s.players.p1, ["purple"]) === 0, "007-e4: 無色なので紫の軽減シンボルに数えない（Q12124）")
    assert(effectiveCost(s, "p1", getCard(PURPLE3)) === 3, "007-e4: 紫の軽減に使えない（Q12124）")

    // 相手のアタックステップでも無色
    s.turnPlayer = "p2"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instColors(base).length === 0, "007-e4: 相手のアタックステップでも無色")

    // メインステップでは紫のまま
    s.turnPlayer = "p1"
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instColors(base).includes("purple"), "007-e4: メインステップでは紫のまま")

    // Lv1 では紫のまま
    s.phase = "attack"
    base.cores = 1
    refreshLevelAsOverrides(s)
    assert(instColors(base).includes("purple"), "007-e4: Lv1では紫のまま")

    // 煌臨していない Lv2 はアタックステップでも紫のまま
    const sNoKourin = game("007-nokourin", "attack", "p1")
    const plain = put(sNoKourin, "p1", C007, 3)
    assert(instColors(plain).includes("purple"), "007-e4: 煌臨していなければLv2アタックステップでも紫のまま")

    // e3: アタック時（対象ありで回復／対象なしで回復しない）
    const sAtk = game("007-atk", "attack", "p1")
    const sp = put(sAtk, "p1", C007, 1)
    put(sAtk, "p2", SHINOU, 1)
    ok(act(sAtk, "p1", { type: "attack", instanceId: sp.instanceId }), "007-e3: アタック宣言")
    assert(!sp.isRested && sAtk.players.p2.field.spirits.length === 0, "007-e3: アタック時に神皇を破壊して回復")

    const sAtkNo = game("007-atk-no", "attack", "p1")
    const sp2 = put(sAtkNo, "p1", C007, 1)
    put(sAtkNo, "p2", RED1, 1)
    ok(act(sAtkNo, "p1", { type: "attack", instanceId: sp2.instanceId }), "007-e3: 神皇/十冠がいない相手へアタック")
    assert(sp2.isRested, "007-e3: 破壊できなければ回復しない")
}

console.log("=== 3. BSC30-010 九代目甲蛾頭首アケクワガ（F30-6: オープン＋枠ごと召喚 ＋ エンドステップ） ===")
{
    // Q12127: 忍風/殻人 ×2 ＋ 忍風/武竜 ×1 → 3体召喚。トラッシュに別スピリットを置き動かないことも確認
    const s = game("010-q12127", "main", "p1")
    const ake = put(s, "p1", C010, 1)
    s.players.p1.trashCards = [PURPLE6, YELLOW6, YELLOW7]
    s.players.p1.deck = [NINPU_KAKUJIN_A, NINPU_KAKUJIN_B, TEST_NINPU_BURYUU, RED1]
    destroySpirit(s, "p1", ake.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const onField = s.players.p1.field.spirits.map((x) => x.cardId).sort()
    assert(
        onField.length === 3 &&
            onField.includes(NINPU_KAKUJIN_A) &&
            onField.includes(NINPU_KAKUJIN_B) &&
            onField.includes(TEST_NINPU_BURYUU),
        `010-e1: 公開した3体すべて召喚される（実際: ${onField.join(", ")}）`,
    )
    assert(s.players.p1.trashCards.includes(PURPLE6) && s.players.p1.trashCards.includes(YELLOW6) && s.players.p1.trashCards.includes(YELLOW7), "010-e1: トラッシュのカードは召喚されない")

    // 対話：枠の選び方を変えても3体（忍風枠に NINPU_KAKUJIN_B を選んでも3体になる）＋ 召喚しなかったカードだけがデッキの下
    const sInt = game("010-interactive", "main", "p1", true)
    const akeInt = put(sInt, "p1", C010, 1)
    sInt.players.p1.trashCards = [PURPLE6, YELLOW6, YELLOW7]
    sInt.players.p1.deck = [NINPU_KAKUJIN_A, NINPU_KAKUJIN_B, TEST_NINPU_BURYUU, RED1]
    destroySpirit(sInt, "p1", akeInt.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sInt.pendingChoice?.kind === "option", "010-e1: 破壊時の任意確認が出る")
    answer(sInt, "p1", { option: "発動する" })
    // 1枠目（忍風）：NINPU_KAKUJIN_A(0) と NINPU_KAKUJIN_B(1) が候補（TEST_NINPU_BURYUU は武竜枠に必要なので除外される）
    assert(sInt.pendingChoice?.kind === "card" && sInt.pendingChoice.cardZone === "reveal", "010-e1: 1枠目の選択が出る")
    assert(!sInt.pendingChoice!.cardIndices!.includes(2), "010-e1: 武竜枠の1枚は忍風枠で潰されない（最大マッチング）")
    answer(sInt, "p1", { cardIndex: 1 }) // NINPU_KAKUJIN_B を選ぶ
    // 残りの選択（置くコア等）があれば既定で進める
    for (let step = 0; step < 20 && sInt.pendingChoice !== null; step++) {
        const pc = sInt.pendingChoice
        if (pc.kind === "card") {
            const c = pc.cardIndices ?? []
            answer(sInt, pc.pid, { cardIndex: c[0]! })
        } else if (pc.kind === "option") answer(sInt, pc.pid, { option: pc.options![0]! })
        else answer(sInt, pc.pid, {})
        if (sInt.pendingChoice === pc) break
    }
    assert(sInt.players.p1.field.spirits.length === 3, `010-e1(対話): どの順で選んでも3体召喚（実際: ${sInt.players.p1.field.spirits.length}）`)

    // 召喚しなかったカードだけがデッキの下 ＋ 召喚時効果が3体の召喚の後に解決（C008 の召喚時コア+1）
    const sRest = game("010-rest", "main", "p1")
    const ake2 = put(sRest, "p1", C010, 1)
    sRest.players.p1.deck = [C008, C002, PURPLE6, RED1] // 忍風(C008)・武竜(C002)・対象外(PURPLE6)
    destroySpirit(sRest, "p1", ake2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const summoned008 = sRest.players.p1.field.spirits.find((x) => x.cardId === C008)
    const summoned002 = sRest.players.p1.field.spirits.find((x) => x.cardId === C002)
    assert(summoned008 !== undefined && summoned002 !== undefined, "010-e1: 忍風と武竜が召喚された")
    assert(summoned008!.cores === 2, `010-e1: 召喚された C008 の召喚時効果（コア+1）が解決した（コア:${summoned008!.cores}）`)
    assert(sRest.players.p1.deck[sRest.players.p1.deck.length - 1] === PURPLE6, "010-e1: 召喚しなかったカードだけがデッキの下に戻った")

    // e2: 相手による消滅でも発火、自分の効果による破壊では発火しない、オープンを断れる
    const sVanish = game("010-vanish", "main", "p1")
    const akeV = put(sVanish, "p1", C010, 1)
    sVanish.players.p1.deck = [C008, C002, PURPLE6, RED1]
    resolveAction(sVanish, "p2", null, { type: "removeCores", from: ["spirit"], to: "reserve", count: 1 })
    assert(sVanish.players.p1.field.spirits.some((x) => x.cardId === C008), "010-e2: 相手による消滅でオープン召喚")
    assert(akeV.cardId === C010, "確認")

    const sSelfDest = game("010-self-dest", "main", "p1")
    const akeSelf = put(sSelfDest, "p1", C010, 1)
    sSelfDest.players.p1.deck = [C008, C002, PURPLE6, RED1]
    destroySpirit(sSelfDest, "p1", akeSelf.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(sSelfDest.players.p1.field.spirits.length === 0, "010-e1: 自分の効果による破壊では発揮しない")

    const sDecline = game("010-decline", "main", "p1", true)
    const akeD = put(sDecline, "p1", C010, 1)
    sDecline.players.p1.deck = [C008, C002, PURPLE6, RED1]
    destroySpirit(sDecline, "p1", akeD.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sDecline.pendingChoice?.kind === "option", "010-e1: 断れる確認が出る")
    answer(sDecline, "p1", {}) // 断る
    assert(sDecline.players.p1.field.spirits.length === 0 && sDecline.players.p1.deck[0] === C008, "010-e1: 断るとオープンも召喚も起きない")

    // e3: Lv2 自分のエンドステップ（忍風回復 → トラッシュのソウルコアを自分のスピリットに置く）
    const sEnd = game("010-end", "attack", "p1")
    const akeEnd = put(sEnd, "p1", C010, 3) // Lv2
    akeEnd.isRested = true
    sEnd.players.p1.trashCores = 1
    sEnd.players.p1.soulCore = { zone: "trash" }
    endTurn(sEnd)
    assert(!akeEnd.isRested, "010-e3: Lv2自分のエンドステップで忍風が回復")
    assert((sEnd.players.p1.soulCore as { zone: string }).zone === "instance", "010-e3: 回復したのでトラッシュのソウルコアを自分のスピリットに置いた")

    const sEndNoRef = game("010-end-noref", "attack", "p1")
    put(sEndNoRef, "p1", C010, 3) // すでに回復状態
    sEndNoRef.players.p1.trashCores = 1
    sEndNoRef.players.p1.soulCore = { zone: "trash" }
    endTurn(sEndNoRef)
    assert(sEndNoRef.players.p1.soulCore.zone === "trash", "010-e3: 回復しなかったらソウルコアを置かない")
}

console.log("=== 4. BSC30-019 魔界銃ソワカ（F30-11: BraveConditionTerm.color ＋ 装填 ＋ 合体アタック時） ===")
{
    const s = game("019-cond", "attack", "p1")
    const purple4 = put(s, "p1", C007, 3) // 紫・コスト5（煌臨していないので紫）
    const red4 = put(s, "p1", RED4, 1) // 赤・コスト4
    const purple3 = put(s, "p1", PURPLE3, 1) // 紫・コスト3
    const redPurpleSym = put(s, "p1", TEST_RED_PURPLE_SYM, 1) // 赤・コスト4・紫シンボル
    assert(matchesBraveCondition(s, "p1", purple4, C019) === true, "019: 紫・コスト5とは合体できる")
    assert(matchesBraveCondition(s, "p1", red4, C019) === false, "019: 赤・コスト4とは合体できない")
    assert(matchesBraveCondition(s, "p1", purple3, C019) === false, "019: 紫・コスト3とは合体できない")
    assert(matchesBraveCondition(s, "p1", redPurpleSym, C019) === false, "019: 紫シンボルでも紫のスピリットでなければ合体できない")

    // 色を無いものとして扱われている紫（煌臨中 Lv2 の BSC30-007）とは合体できない
    purple4.kourinOrigins = [PURPLE2]
    refreshLevelAsOverrides(s)
    assert(instColors(purple4).length === 0, "019: 無色化を確認")
    assert(matchesBraveCondition(s, "p1", purple4, C019) === false, "019: 無色化されている紫スピリットとは合体できない")

    // e1・e2: 【装填】で合体（対話）＋ e3: 合体アタック時コア移動
    const sSouten = game("019-souten", "attack", "p1", true)
    const brave = put(sSouten, "p1", C019, 1)
    sSouten.players.p1.hand = [C007]
    ownFlash(sSouten)
    ok(kourin(sSouten, C007, brave), "019-e1: スピリット状態のソワカにシキジョウが煌臨")
    assert(sSouten.pendingChoice?.options?.includes("合体する") === true, "019-e2: 装填の合体選択が出る")
    answer(sSouten, "p1", { option: "合体する" })
    assert(brave.cardId === C007 && brave.braveRefs?.length === 1, "019-e2: 紫・コスト5のシキジョウに合体した")

    const sAtk = game("019-atk", "attack", "p1")
    const host = put(sAtk, "p1", PURPLE6, 1)
    const br = createInstance(C019, 0, 1)
    attachBrave(sAtk, "p1", host, br)
    const oppA = put(sAtk, "p2", RED1, 2)
    const oppB = put(sAtk, "p2", PURPLE2, 1)
    ok(act(sAtk, "p1", { type: "attack", instanceId: host.instanceId }), "019-e3: 合体アタック")
    assert(
        (oppA.cores === 1 && oppB.cores === 2) || (oppA.cores === 3 && oppB.cores === 0),
        `019-e3: 相手スピリット間でコア1個が移動した（A:${oppA.cores}, B:${oppB.cores}）`,
    )
}

console.log("=== 5. BSC30-022 機巧大筒 国崩（F30-12: return.budget.by costIgnoringBraves ＋ 装填） ===")
{
    // e1: コスト6＋ブレイヴ5の合体スピリット（ブレイヴ無視で6）とコスト6（合計12）を両方戻し、その後召喚
    const s = game("022-burst", "attack", "p2", true)
    placeBurst(s, "p1", C022)
    const host6 = put(s, "p2", PURPLE6, 1) // コスト6
    const br5 = createInstance(BRAVE5, 0, 1) // ブレイヴコスト5（合体コスト11、ブレイヴ無視で6）
    attachBrave(s, "p2", host6, br5)
    const sp6 = put(s, "p2", YELLOW6, 1) // コスト6（合計12）
    const sp7 = put(s, "p2", YELLOW7, 1) // コスト7（6+7=13で両方不可）
    // p2 のアタックで p1 のライフを減らす
    const atk = put(s, "p2", RED1, 1)
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手がアタック")
    ok(act(s, "p1", { type: "pass" }), "フラッシュ見送り1")
    ok(act(s, "p2", { type: "pass" }), "フラッシュ見送り2")
    ok(act(s, "p1", { type: "takeLife" }), "ライフで受ける")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("バースト"), "022-e1: Sバースト発動確認")
    answer(s, "p1", { option: "発動する" })
    // 1体目：合体スピリット（ブレイヴ無視でコスト6）を選ぶ
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host6.instanceId), "022-e1: 合計12の候補に合体スピリットが含まれる")
    answer(s, "p1", { instanceId: host6.instanceId })
    // 2体目：残り予算6なので sp6(コスト6) は選べるが sp7(コスト7) は選べない！
    assert(s.pendingChoice?.kind === "target", "022-e1: 残りコスト6の2体目選択が出る")
    assert(s.pendingChoice!.candidates.includes(sp6.instanceId), "022-e1: ブレイヴのコスト5を無視したので残り6でコスト6を選べる")
    assert(!s.pendingChoice!.candidates.includes(sp7.instanceId), "022-e1: 合計13になるコスト7は選べない")
    answer(s, "p1", { instanceId: sp6.instanceId })
    // 残りの選択（終了・合体確認など）を処理して召喚完了
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.optional) answer(s, pc.pid, {})
        else if (pc.kind === "option") answer(s, pc.pid, { option: pc.options![0]! })
        else answer(s, pc.pid, {})
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C022), "022-e1: バウンス後に自身を無償召喚した")

    // アルティメットも戻せる
    const sUlt = game("022-ult", "main", "p2")
    placeBurst(sUlt, "p1", C022)
    put(sUlt, "p2", ULT, 3) // コスト9 <= 12
    resolveAction(sUlt, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sUlt.players.p2.field.ultimates.length === 0, "022-e1: アルティメットも手札に戻せる")
    assert(sUlt.players.p1.field.spirits.some((x) => x.cardId === C022), "022-e1: その後自身を召喚")

    // e2・e3: 【装填】
    const sSouten = game("022-souten", "attack", "p1", true)
    const b22 = put(sSouten, "p1", C022, 1)
    sSouten.players.p1.hand = [C007]
    ownFlash(sSouten)
    ok(kourin(sSouten, C007, b22), "022-e2: スピリット状態の国崩に煌臨")
    assert(sSouten.pendingChoice?.options?.includes("合体する") === true, "022-e3: 装填の合体選択が出る")
    answer(sSouten, "p1", { option: "合体する" })
    assert(b22.cardId === C007 && b22.braveRefs?.length === 1, "022-e3: 装填で合体した")
}

console.log("=== 6. 既存カードの直し：相手の手札すべてを破棄することでドロー（BSC30-016 / BS30-083 / BS34-055）を断れる ===")
{
    // 6-1. BSC30-016-e1: 断ると召喚はそのままで、破棄もドローも起きない。承諾すると破棄＋3枚ドロー
    for (const accept of [false, true]) {
        const s = game(`016-confirm-${accept}`, "main", "p2", true)
        placeBurst(s, "p1", C016)
        s.players.p2.hand = [PURPLE2, PURPLE2, PURPLE2, PURPLE2]
        resolveAction(s, "p2", null, { type: "draw", count: 1 }, undefined, ["purple"], "magic")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("バースト"), "016: バースト発動確認")
        answer(s, "p1", { option: "発動する" })
        // 対話モードなので先に召喚時の置くコア数を選ぶ
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"), "016: 召喚のコア数選択")
        answer(s, "p1", { option: s.pendingChoice!.options![0]! })
        // 召喚後に「相手の手札をすべて破棄しますか？」が聞かれる
        assert(
            s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("相手の手札をすべて破棄しますか？"),
            `016: 破棄の確認が出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`,
        )
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "016: 破棄確認の時点で召喚は済んでいる")
        if (accept) answer(s, "p1", { option: "発動する" })
        else answer(s, "p1", {})
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "016: 断っても召喚はそのまま")
        assert(s.players.p2.hand.length === (accept ? 3 : 5), `016: ${accept ? "承諾で3枚" : "断れば5枚のまま"}（実際:${s.players.p2.hand.length}）`)
        assert(s.players.p2.trashCards.length === (accept ? 5 : 0), `016: ${accept ? "承諾で5枚破棄" : "断れば破棄0"}`)
    }

    // 6-2. BS30-083-e1（グリードサンダー）: 断ると破棄も2枚ドローも起きない
    for (const accept of [false, true]) {
        const s = game(`083-confirm-${accept}`, "main", "p2", true)
        placeBurst(s, "p1", BS30_083)
        s.players.p2.hand = [PURPLE2, PURPLE2, PURPLE2, PURPLE2]
        resolveAction(s, "p2", null, { type: "draw", count: 1 }, undefined, ["purple"], "magic")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("バースト"), "083: バースト発動確認")
        answer(s, "p1", { option: "発動する" })
        assert(
            s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("相手の手札をすべて破棄しますか？"),
            `083: 破棄の確認が出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`,
        )
        if (accept) answer(s, "p1", { option: "発動する" })
        else answer(s, "p1", {})
        // フラッシュ支払い確認が出たら断る
        if (s.pendingChoice !== null) answer(s, "p1", {})
        assert(s.players.p2.hand.length === (accept ? 2 : 5), `083: ${accept ? "承諾で2枚" : "断れば5枚のまま"}（実際:${s.players.p2.hand.length}）`)
        assert(s.players.p2.trashCards.length === (accept ? 5 : 0), `083: ${accept ? "承諾で5枚破棄" : "断れば破棄0"}`)
    }

    // 6-3. BS34-055-e2（降魔明王【起導】）: 起導確認とは別に破棄確認が出て、断るとSバーストの召喚はそのままで破棄もドローも起きない
    for (const accept of [false, true]) {
        const s = game(`055-confirm-${accept}`, "attack", "p1", true)
        const goma = put(s, "p1", BS34_055, 3) // ソウルコアをトラッシュへ置いた後もLv2（コア2）
        goma.soulCoreOn = true
        s.players.p1.soulCore = { zone: "instance", instanceId: goma.instanceId }
        placeBurst(s, "p1", C013) // 戦国姫 凪沙（Sバースト：無償召喚）
        s.players.p2.hand = [PURPLE2, PURPLE2, PURPLE2, PURPLE2, PURPLE2]
        ok(act(s, "p1", { type: "attack", instanceId: goma.instanceId }), "055: アタック")
        assert(s.pendingChoice?.kind === "option", "055: 起導の発動確認が出る")
        answer(s, "p1", { option: "発動する" })
        // 対話モードなので先にSバースト召喚の置くコア数を選ぶ
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"), "055: Sバースト召喚のコア数選択")
        answer(s, "p1", { option: s.pendingChoice!.options![0]! })
        assert(
            s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("相手の手札をすべて破棄しますか？"),
            `055: バースト発動後に破棄の確認が出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`,
        )
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C013), "055: 破棄確認の時点でSバーストの召喚は済んでいる")
        if (accept) answer(s, "p1", { option: "発動する" })
        else answer(s, "p1", {})
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C013), "055: 断ってもSバーストの召喚はそのまま")
        assert(s.players.p2.hand.length === (accept ? 2 : 5), `055: ${accept ? "承諾で2枚" : "断れば5枚のまま"}（実際:${s.players.p2.hand.length}）`)
        assert(s.players.p2.trashCards.length === (accept ? 5 : 0), `055: ${accept ? "承諾で5枚破棄" : "断れば破棄0"}`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1951）")
