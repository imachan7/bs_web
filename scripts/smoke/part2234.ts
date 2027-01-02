// smoke パート2234（CB10・CB12 u02：既存部品14枚の効果確認。CB1012_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const CB027 = "CB10-027" // 仮面ライダーナイト ［2］（紫・コスト5・仮面/戦騎）
const CB033 = "CB10-033" // 仮面ライダー滅 スティングスコーピオン（紫・コスト6・仮面/冥主）
const CB034 = "CB10-034" // 仮面ライダー王蛇（紫・コスト7・仮面/戦騎）
const CB035 = "CB10-035" // 仮面ライダーゴースト グレイトフル魂（紫・コスト7・仮面/魔影）
const CB036 = "CB10-036" // 仮面ライダーネクロム サンゾウ魂（紫・コスト7・仮面/魔影）
const CB037 = "CB10-037" // 仮面ライダーバールクス（紫・コスト7・仮面）
const CB040 = "CB10-040" // タウラス・ゾディアーツ（紫・コスト8・光導/冥主）
const CB041 = "CB10-041" // 仮面ライダーインペラー（緑・コスト3・仮面/戦騎）
const CB042 = "CB10-042" // 仮面ライダーゼロワン（緑・コスト3・仮面）
const CB043 = "CB10-043" // 仮面ライダーバルカン シューティングウルフ（緑・コスト3・仮面）
const CB044 = "CB10-044" // 仮面ライダーゼロワン フレイミングタイガー（緑・コスト4・仮面）
const CB045 = "CB10-045" // 仮面ライダーバルキリー ラッシングチーター（緑・コスト4・仮面/戦姫）
const CB046 = "CB10-046" // 仮面ライダーゼロワン バイティングシャーク（緑・コスト4・仮面）
const CB047 = "CB10-047" // 仮面ライダーバルキリー ライトニングホーネット（緑・コスト5・仮面/戦姫）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE_S = "BS01-030" // グリプ・ハンズ（紫・コスト3・幽魔）
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・コスト8・軽減赤3）
const COST10 = "BS24-X01" // 断罪の滅龍ジャッジメント・ドラゴニス（赤・コスト10）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CB027).deckName === "仮面ライダーナイト ［2］" && getCard(CB027).cost === 5, "CB027確認")
    assert(getCard(CB033).name === "仮面ライダー滅 スティングスコーピオン" && getCard(CB033).cost === 6, "CB033確認")
    assert(getCard(CB034).name === "仮面ライダー王蛇" && getCard(CB034).cost === 7, "CB034確認")
    assert(getCard(CB035).name === "仮面ライダーゴースト グレイトフル魂" && getCard(CB035).cost === 7, "CB035確認")
    assert(getCard(CB036).name === "仮面ライダーネクロム サンゾウ魂" && getCard(CB036).cost === 7, "CB036確認")
    assert(getCard(CB037).name === "仮面ライダーバールクス" && getCard(CB037).cost === 7, "CB037確認")
    assert(getCard(CB040).name === "タウラス・ゾディアーツ" && getCard(CB040).cost === 8, "CB040確認")
    assert(getCard(CB041).name === "仮面ライダーインペラー" && getCard(CB041).cost === 3, "CB041確認")
    assert(getCard(CB042).name === "仮面ライダーゼロワン" && getCard(CB042).cost === 3, "CB042確認")
    assert(getCard(CB043).name === "仮面ライダーバルカン シューティングウルフ" && getCard(CB043).cost === 3, "CB043確認")
    assert(getCard(CB044).name === "仮面ライダーゼロワン フレイミングタイガー" && getCard(CB044).cost === 4, "CB044確認")
    assert(getCard(CB045).name === "仮面ライダーバルキリー ラッシングチーター" && getCard(CB045).cost === 4, "CB045確認")
    assert(getCard(CB046).name === "仮面ライダーゼロワン バイティングシャーク" && getCard(CB046).cost === 4, "CB046確認")
    assert(getCard(CB047).name === "仮面ライダーバルキリー ライトニングホーネット" && getCard(CB047).cost === 5, "CB047確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(PURPLE_S).name === "グリプ・ハンズ" && getCard(PURPLE_S).cost === 3, "PURPLE_S確認")
    assert(getCard(NOVA).name === "超神星龍ジークヴルム・ノヴァ" && getCard(NOVA).cost === 8, "NOVA確認")
    assert(getCard(COST10).name === "断罪の滅龍ジャッジメント・ドラゴニス" && getCard(COST10).cost === 10, "COST10確認")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate" && getCard(ULT).cost === 4, "ULT確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function toAttackStep(s: GameState, pid: PlayerId): void {
    while (s.phase !== "attack") {
        const err = handleAction(s, pid, { type: "nextPhase" })
        assert(err === null, `アタックステップ移行失敗: ${err}`)
    }
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass失敗: ${err}`)
    }
}

console.log("=== 1. CB10-027 仮面ライダーナイト ［2］ ===")
{
    // e1a / e1b: 赤シンボル・赤軽減としても扱う
    const s = game("cb027-e1")
    put(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(CB027)) === 4, "赤シンボル1で軽減されコスト4")
    put(s, "p1", CB027, 1)
    assert(effectiveCost(s, "p1", getCard(NOVA)) === 6, "CB027のシンボルも赤として数えNOVAがコスト6")
}
{
    // e2: 召喚時 コア2個除去→消滅で1ドロー（成立）／消滅しないとドローしない（不成立）
    const s1 = game("cb027-e2-hit")
    put(s1, "p2", VANILLA, 2)
    s1.players.p1.hand = [CB027]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err1 === null, `CB027召喚成立: ${err1}`)
    assert(s1.players.p2.field.spirits.length === 0, "コア2個除去で消滅")
    assert(s1.players.p1.hand.length === 1, "消滅したので1ドロー")

    const s2 = game("cb027-e2-no-vanish")
    const opp = put(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [CB027]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err2 === null, `CB027召喚成立2: ${err2}`)
    assert(opp.cores === 1 && s2.players.p2.field.spirits.length === 1, "コア1残り消滅しない")
    assert(s2.players.p1.hand.length === 0, "消滅していないのでドローしない")
}
{
    // e3: Lv2アタック時 コア2個以下のスピリット/アルティメット破壊（成立・アルティメット・不成立）
    const s1 = game("cb027-e3-ult")
    const me = put(s1, "p1", CB027, 2)
    put(s1, "p2", ULT, 2)
    toAttackStep(s1, "p1")
    const err1 = handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err1 === null, `CB027 Lv2アタック成立: ${err1}`)
    assert(s1.players.p2.field.ultimates.length === 0, "コア2個以下の相手アルティメットを破壊")

    const s2 = game("cb027-e3-no")
    const me2 = put(s2, "p1", CB027, 2)
    put(s2, "p2", VANILLA, 3)
    toAttackStep(s2, "p1")
    const err2 = handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(err2 === null, `CB027 Lv2アタック成立2: ${err2}`)
    assert(s2.players.p2.field.spirits.length === 1, "コア3個は破壊されない")
}

console.log("=== 2. CB10-033 仮面ライダー滅 スティングスコーピオン ===")
{
    // e1: 召喚時 他の自分スピリット1体破壊で3ドロー・ターン1回（同名）
    const s = game("cb033-e1")
    put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CB033, CB033]
    const err1 = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err1 === null, `CB033召喚1成立: ${err1}`)
    assert(s.players.p1.field.spirits.length === 2, "他のスピリット1体が破壊され2体残る")
    assert(s.players.p1.hand.length === 4, "残り1枚+3ドロー=4枚")
    const idx2 = s.players.p1.hand.indexOf(CB033)
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: idx2, cores: 1 })
    assert(err2 === null, `CB033召喚2成立: ${err2}`)
    assert(s.players.p1.field.spirits.length === 3, "同名ターン1回のため2回目は破壊されない")
    assert(s.players.p1.hand.length === 3, "2回目はドローしない")

    // 不成立：他の自分スピリットがいない
    const s2 = game("cb033-e1-alone")
    s2.players.p1.hand = [CB033]
    const err3 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err3 === null, `CB033単体召喚成立: ${err3}`)
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.length === 0, "自身は破壊できずドローしない")
}
{
    // e2: Lv2・Lv3 自分のアタックステップ開始時 相手スピリットすべてのコア1個ずつ除去
    const s1 = game("cb033-e2-hit")
    put(s1, "p1", CB033, 3)
    const o1 = put(s1, "p2", VANILLA, 2)
    const o2 = put(s1, "p2", VANILLA, 2)
    toAttackStep(s1, "p1")
    assert(o1.cores === 1 && o2.cores === 1, "Lv2開始時で相手全員からコア1個ずつ除去")

    const s2 = game("cb033-e2-lv1")
    put(s2, "p1", CB033, 1)
    const o3 = put(s2, "p2", VANILLA, 2)
    toAttackStep(s2, "p1")
    assert(o3.cores === 2, "Lv1では発揮しない")
}

console.log("=== 3. CB10-034 仮面ライダー王蛇 ===")
{
    // e1a/e1b: 赤シンボル・軽減
    const s = game("cb034-e1")
    put(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(CB034)) === 6, "赤シンボル1で王蛇がコスト6")
    put(s, "p1", CB034, 1)
    assert(effectiveCost(s, "p1", getCard(NOVA)) === 6, "王蛇のシンボルも赤扱いでNOVAがコスト6")
}
{
    // e2: バースト召喚 + e3: 召喚時 疲労相手1体破壊しLv個ボイドへ
    const s = game("cb034-e2-e3")
    s.turnPlayer = "p2"
    s.phase = "main"
    placeBurst(s, "p1", CB034)
    const opp = put(s, "p2", VANILLA, 4) // Lv3(コア4)
    toAttackStep(s, "p2")
    const errA = handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    assert(errA === null, `相手アタック成立: ${errA}`)
    closeFlash(s)
    const oppReserveBefore = s.players.p2.reserve
    const errL = handleAction(s, "p1", { type: "takeLife" })
    assert(errL === null, `ライフ減少成立: ${errL}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB034), "バーストで王蛇が召喚された")
    assert(s.players.p2.field.spirits.length === 0, "王蛇の召喚時で疲労状態の相手Lv3を破壊")
    // コア4個のうちLv3ぶん3個がボイドへ、1個だけがリザーブへ戻る
    assert(s.players.p2.reserve === oppReserveBefore + 1, `リザーブ+1のはずが ${s.players.p2.reserve - oppReserveBefore}`)

    // e3不成立：回復状態の相手しかいない
    const s2 = game("cb034-e3-no")
    put(s2, "p2", VANILLA, 2, false)
    s2.players.p1.hand = [CB034]
    const errS = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(errS === null, `王蛇召喚成立: ${errS}`)
    assert(s2.players.p2.field.spirits.length === 1, "回復状態は破壊されない")
}
{
    // e4: Lv2アタック時 相手のスピリットのコア2個配分除去
    const s1 = game("cb034-e4-hit")
    const me = put(s1, "p1", CB034, 3)
    put(s1, "p2", VANILLA, 1)
    put(s1, "p2", VANILLA, 1)
    toAttackStep(s1, "p1")
    const err = handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err === null, `王蛇Lv2アタック成立: ${err}`)
    assert(s1.players.p2.field.spirits.length === 0, "2個配分で相手2体とも消滅")

    const s2 = game("cb034-e4-lv1")
    const me2 = put(s2, "p1", CB034, 1)
    put(s2, "p2", VANILLA, 1)
    toAttackStep(s2, "p1")
    const err2 = handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(err2 === null, `王蛇Lv1アタック成立: ${err2}`)
    assert(s2.players.p2.field.spirits.length === 1, "Lv1では除去されない")
}

console.log("=== 4. CB10-035 仮面ライダーゴースト グレイトフル魂 ===")
{
    // e1: チェンジ コア2以下すべて破壊＋仮面コスト6以下と回復入れ替え
    const s = game("cb035-e1")
    const host = put(s, "p1", CB042, 2, false) // 仮面・コスト3
    put(s, "p2", VANILLA, 2)
    put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [CB035]
    toAttackStep(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス成立")
    const errC = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-035-e1" })
    assert(errC === null, `CB035チェンジ成立: ${errC}`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cores === 3, "コア2以下だけ破壊されコア3は残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB035 && !sp.isRested), "仮面コスト6以下と回復状態で入れ替わった")
}
{
    // e2: Lv2アタック時フラッシュ ターン1回 トラッシュの仮面スピリット回収で回復（成立・2回目不成立・非仮面のみ不成立）
    const s = game("cb035-e2")
    s.players.p1.hand = []
    const me = put(s, "p1", CB035, 2)
    s.players.p1.trashCards = [CB042, CB045]
    toAttackStep(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB035アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス成立")
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB10-035-e2" })
    assert(err1 === null, `CB035-e2起動成立: ${err1}`)
    assert(!me.isRested, "CB035が回復した")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "トラッシュから仮面1枚回収")
    me.isRested = true
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス2成立")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB10-035-e2" })
    assert(err2 !== null, "ターン1回のため2回目は起動不可")

    // 不成立：トラッシュに非仮面のみ
    const s2 = game("cb035-e2-no-family")
    const me2 = put(s2, "p1", CB035, 2)
    s2.players.p1.trashCards = [VANILLA]
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタック成立")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス成立")
    const err3 = handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "CB10-035-e2" })
    assert(err3 !== null, "非仮面のみでは起動不可")
}

console.log("=== 5. CB10-036 仮面ライダーネクロム サンゾウ魂 ===")
{
    // e1: チェンジ コア3個配分除去＋入れ替え
    const s = game("cb036-e1")
    const host = put(s, "p1", CB042, 1)
    put(s, "p2", VANILLA, 2)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CB036]
    toAttackStep(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス成立")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-036-e1" })
    assert(err === null, `CB036チェンジ成立: ${err}`)
    assert(s.players.p2.field.spirits.length === 0, "コア3個配分で相手2体とも消滅")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB036), "入れ替え成立")
}
{
    // e2: Lv2 自分のアタックステップ 相手ライフ減少をトラッシュへ（成立）／Lv1はリザーブ（不成立）
    const s1 = game("cb036-e2-hit")
    put(s1, "p1", CB036, 3)
    const atk = put(s1, "p1", VANILLA, 1)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック成立")
    closeFlash(s1)
    const oppTrashBefore = s1.players.p2.trashCores
    const oppResBefore = s1.players.p2.reserve
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフ減少成立")
    assert(s1.players.p2.trashCores === oppTrashBefore + 1 && s1.players.p2.reserve === oppResBefore, "ライフのコアがトラッシュへ")

    const s2 = game("cb036-e2-lv1")
    put(s2, "p1", CB036, 1)
    const atk2 = put(s2, "p1", VANILLA, 1)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック成立")
    closeFlash(s2)
    const oppTrash2 = s2.players.p2.trashCores
    const oppRes2 = s2.players.p2.reserve
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフ減少成立")
    assert(s2.players.p2.trashCores === oppTrash2 && s2.players.p2.reserve === oppRes2 + 1, "Lv1なら通常どおりリザーブへ")
}

console.log("=== 6. CB10-037 仮面ライダーバールクス ===")
{
    // e1: 召喚時 相手スピリット1体のコア3個除去
    const s = game("cb037-e1")
    const opp = put(s, "p2", VANILLA, 4)
    s.players.p1.hand = [CB037]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `CB037召喚成立: ${err}`)
    assert(opp.cores === 1, "召喚時で相手コア3個除去され1残り")
}
{
    // e2: 自分のアタックステップ 紫・仮面の自分スピリットがアタックで相手コア1個除去（成立・色違い不成立・系統違い不成立）
    const s1 = game("cb037-e2-hit")
    put(s1, "p1", CB037, 1)
    const atk = put(s1, "p1", CB027, 1) // 紫・仮面（Lv1なのでCB027のe3は発動しない）
    const opp = put(s1, "p2", VANILLA, 3)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "紫仮面アタック成立")
    assert(opp.cores === 2, "紫仮面アタックでコア1個除去")

    const s2 = game("cb037-e2-wrong-color")
    put(s2, "p1", CB037, 1)
    const atkG = put(s2, "p1", CB042, 1) // 緑・仮面
    const opp2 = put(s2, "p2", VANILLA, 3)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atkG.instanceId }) === null, "緑仮面アタック成立")
    assert(opp2.cores === 3, "緑の仮面では発揮しない")

    const s3 = game("cb037-e2-wrong-family")
    put(s3, "p1", CB037, 1)
    const atkP = put(s3, "p1", PURPLE_S, 1) // 紫・非仮面
    const opp3 = put(s3, "p2", VANILLA, 3)
    toAttackStep(s3, "p1")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atkP.instanceId }) === null, "紫非仮面アタック成立")
    assert(opp3.cores === 3, "非仮面では発揮しない")
}
{
    // e3: Lv2・Lv3 相手のアタックステップ 仮面・コスト9以下の相手スピリット/アルティメットの効果無効
    const s = game("cb037-e3")
    s.turnPlayer = "p2"
    s.phase = "main"
    put(s, "p1", CB037, 3) // Lv2
    const oppKamen = put(s, "p2", CB027, 2) // 仮面・コスト5・Lv2
    const oppOther = put(s, "p2", VANILLA, 2) // 非仮面
    const p1Target = put(s, "p1", VANILLA, 2)
    assert(!oppKamen.effectsDisabledContinuous, "メインステップ中は無効にならない")
    toAttackStep(s, "p2")
    assert(oppKamen.effectsDisabledContinuous === true, "相手アタックステップ中は仮面コスト9以下が無効")
    assert(!oppOther.effectsDisabledContinuous, "非仮面は無効にならない")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppKamen.instanceId }) === null, "CB027アタック成立")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Target.instanceId), "効果無効のためCB027のアタック時破壊が発揮しない")
}

console.log("=== 7. CB10-040 タウラス・ゾディアーツ ===")
{
    // e1: お互いのアタックステップ開始時 相手1体はアタック/ブロックできない
    const s = game("cb040-e1")
    s.turnPlayer = "p2"
    s.phase = "main"
    put(s, "p1", CB040, 1)
    const opp = put(s, "p2", VANILLA, 1)
    toAttackStep(s, "p2")
    const err = handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    assert(err !== null, "アタック不可が掛かりアタックできない")
}
{
    // e2: 自分のアタックステップ ゾディアーツ/ノヴァがアタックで相手コア1個除去（成立・不成立）
    const s1 = game("cb040-e2-nova")
    put(s1, "p1", CB040, 1)
    const nova = put(s1, "p1", NOVA, 1)
    const opp = put(s1, "p2", VANILLA, 3)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: nova.instanceId }) === null, "ノヴァアタック成立")
    assert(opp.cores === 2, "ノヴァのアタックで相手コア1個除去")

    const s2 = game("cb040-e2-no")
    put(s2, "p1", CB040, 1)
    const other = put(s2, "p1", VANILLA, 1)
    const opp2 = put(s2, "p2", VANILLA, 3)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: other.instanceId }) === null, "関係ないスピリットアタック成立")
    assert(opp2.cores === 3, "対象外スピリットでは除去しない")
}
{
    // e3: Lv2・Lv3 アタック時 コア3個以下の相手スピリット1体破壊（成立・不成立）
    const s1 = game("cb040-e3-hit")
    const me = put(s1, "p1", CB040, 2) // Lv2
    put(s1, "p2", VANILLA, 3)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB040アタック成立")
    assert(s1.players.p2.field.spirits.length === 0, "コア3個以下を破壊")

    const s2 = game("cb040-e3-no")
    const me2 = put(s2, "p1", CB040, 2)
    put(s2, "p2", VANILLA, 4)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "CB040アタック2成立")
    assert(s2.players.p2.field.spirits.length === 1, "コア4個は破壊されない")
}

console.log("=== 8. CB10-041 仮面ライダーインペラー ===")
{
    // e1a/e1b: 赤シンボル・軽減
    const s = game("cb041-e1")
    put(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(CB041)) === 2, "赤シンボル1でインペラーがコスト2")
    put(s, "p1", CB041, 1)
    assert(effectiveCost(s, "p1", getCard(NOVA)) === 6, "インペラーも赤シンボル扱いでNOVAがコスト6")
}
{
    // e2: 召喚時 自身+1、他の仮面＆戦騎+1（成立・片方系統のみ不成立）
    const s1 = game("cb041-e2-hit")
    const ally = put(s1, "p1", CB027, 1) // 仮面・戦騎
    s1.players.p1.hand = [CB041]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "インペラー召喚成立")
    const me = s1.players.p1.field.spirits.find((sp) => sp.cardId === CB041)!
    assert(me.cores === 2 && ally.cores === 2, "自身と仮面＆戦騎に1個ずつブースト")

    const s2 = game("cb041-e2-half")
    const allyHalf = put(s2, "p1", CB042, 1) // 仮面のみ（戦騎なし）
    s2.players.p1.hand = [CB041]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "インペラー召喚2成立")
    const me2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === CB041)!
    assert(me2.cores === 2 && allyHalf.cores === 1, "仮面のみにはブーストしない")
}
{
    // e3: 自分のアタックステップ開始時 ライフが相手より少ないと疲労（成立・同数不成立）
    const s1 = game("cb041-e3-less")
    s1.players.p1.life = 4
    s1.players.p2.life = 5
    const me1 = put(s1, "p1", CB041, 1)
    toAttackStep(s1, "p1")
    assert(me1.isRested === true, "ライフが少ないので疲労")

    const s2 = game("cb041-e3-eq")
    s2.players.p1.life = 5
    s2.players.p2.life = 5
    const me2 = put(s2, "p1", CB041, 1)
    toAttackStep(s2, "p1")
    assert(me2.isRested === false, "ライフ同数なら疲労しない")
}
{
    // e4: Lv2アタック時 疲労相手1体をデッキ下へ（成立・回復状態不成立）
    const s1 = game("cb041-e4-hit")
    const me1 = put(s1, "p1", CB041, 5) // Lv2
    put(s1, "p2", VANILLA, 1, true)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId }) === null, "インペラーLv2アタック成立")
    assert(s1.players.p2.field.spirits.length === 0, "疲労相手をデッキ下へ")

    const s2 = game("cb041-e4-no")
    const me2 = put(s2, "p1", CB041, 5)
    put(s2, "p2", VANILLA, 1, false)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "インペラーLv2アタック2成立")
    assert(s2.players.p2.field.spirits.length === 1, "回復状態は戻らない")
}

console.log("=== 9. CB10-042 仮面ライダーゼロワン ===")
{
    // e1: 召喚時 任意+1コア、手札3枚以下で5枚オープン→仮面スピリット1枚手札、ターン1回（同名）
    const s1 = game("cb042-e1-hit")
    s1.players.p1.deck = [VANILLA, VANILLA, CB045, VANILLA, VANILLA, ...s1.players.p1.deck]
    s1.players.p1.hand = [CB042, CB042]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ゼロワン召喚1成立")
    const me1 = s1.players.p1.field.spirits[0]!
    assert(me1.cores === 2, "ボイドから1コア増えた")
    assert(s1.players.p1.hand.includes(CB045), "オープンから仮面スピリットを手札に加えた")
    // 同名2回目
    const idx2 = s1.players.p1.hand.indexOf(CB042)
    const handBefore2 = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "summon", handIndex: idx2, cores: 1 }) === null, "ゼロワン召喚2成立")
    const me2 = s1.players.p1.field.spirits[1]!
    assert(me2.cores === 1 && s1.players.p1.hand.length === handBefore2 - 1, "同名ターン1回で2回目は不発")

    // 手札4枚以上ではオープンしない
    const s2 = game("cb042-e1-hand4")
    s2.players.p1.deck = [CB045, VANILLA, VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    s2.players.p1.hand = [CB042, VANILLA, VANILLA, VANILLA, VANILLA] // 召喚後手札4枚
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ゼロワン手札4召喚成立")
    assert(s2.players.p1.field.spirits[0]?.cores === 2, "前半のコア追加は発揮")
    assert(!s2.players.p1.hand.includes(CB045), "手札4枚なので後半オープンしない")
}
{
    // e2: Lv2 相手の効果でフィールドを離れるときボイドから1コア置いて疲労状態で残る（成立・Lv1不成立）
    const s1 = game("cb042-e2-hit")
    s1.turnPlayer = "p2"
    s1.phase = "main"
    const me = put(s1, "p1", CB042, 3, true) // Lv2・疲労
    s1.players.p2.hand = [CB034] // 召喚時 疲労相手1体破壊
    assert(handleAction(s1, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手CB034召喚成立")
    assert(s1.players.p1.field.spirits.length === 1 && me.isRested && me.cores === 4, "ボイド+1コアで疲労状態で残った")

    const s2 = game("cb042-e2-lv1")
    s2.turnPlayer = "p2"
    s2.phase = "main"
    put(s2, "p1", CB042, 1, true) // Lv1・疲労
    s2.players.p2.hand = [CB034]
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手CB034召喚2成立")
    assert(s2.players.p1.field.spirits.length === 0, "Lv1では残れない")
}

console.log("=== 10. CB10-043 仮面ライダーバルカン シューティングウルフ ===")
{
    // e1: 召喚時 4枚オープン→ゼロワン/バルカン/バルキリー1枚手札、ターン1回（成立・対象なし・2回目不成立）
    const s1 = game("cb043-e1-hit")
    s1.players.p1.deck = [VANILLA, CB045, VANILLA, VANILLA, ...s1.players.p1.deck]
    s1.players.p1.hand = [CB043, CB043]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "バルカン召喚1成立")
    assert(s1.players.p1.hand.includes(CB045), "バルキリーを手札に加えた")
    const idx2 = s1.players.p1.hand.indexOf(CB043)
    s1.players.p1.deck = [CB042, VANILLA, VANILLA, VANILLA, ...s1.players.p1.deck]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: idx2, cores: 1 }) === null, "バルカン召喚2成立")
    assert(!s1.players.p1.hand.includes(CB042), "同名ターン1回で2回目はオープンしない")

    const s2 = game("cb043-e1-miss")
    s2.players.p1.hand = [CB043]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "バルカン外れ召喚成立")
    assert(s2.players.p1.hand.length === 0, "該当名なしで手札増えず")
}
{
    // e2: Lv2アタック時 ボイドから1コアを自分トラッシュへ（成立・Lv1不成立）
    const s1 = game("cb043-e2-hit")
    const me = put(s1, "p1", CB043, 3) // Lv2
    const trashBefore = s1.players.p1.trashCores
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId }) === null, "バルカンLv2アタック成立")
    assert(s1.players.p1.trashCores === trashBefore + 1, "トラッシュにコア+1")

    const s2 = game("cb043-e2-lv1")
    const me2 = put(s2, "p1", CB043, 1)
    const trashBefore2 = s2.players.p1.trashCores
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "バルカンLv1アタック成立")
    assert(s2.players.p1.trashCores === trashBefore2, "Lv1では増えない")
}

console.log("=== 11. CB10-044 仮面ライダーゼロワン フレイミングタイガー ===")
{
    // e1: チェンジ 相手トラッシュすべて除外＋入れ替え
    const s = game("cb044-e1")
    const host = put(s, "p1", CB042, 3)
    s.players.p2.trashCards = [VANILLA, PURPLE_S]
    s.players.p1.hand = [CB044]
    toAttackStep(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス成立")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-044-e1" }) === null, "CB044チェンジ成立")
    assert(s.players.p2.trashCards.length === 0 && s.players.p2.excludedCards.length === 2, "相手トラッシュすべて除外")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB044), "CB044と入れ替え成立")
}
{
    // e2: Lv2アタック時 バトル終了時に疲労相手1体をデッキ下へ（成立・Lv1不成立）
    const s1 = game("cb044-e2-hit")
    const me = put(s1, "p1", CB044, 3) // Lv2
    put(s1, "p2", VANILLA, 1, true)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB044 Lv2アタック成立")
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "バトル終了成立")
    assert(s1.players.p2.field.spirits.length === 0, "バトル終了時に疲労相手をデッキ下へ")

    const s2 = game("cb044-e2-lv1")
    const me2 = put(s2, "p1", CB044, 1) // Lv1
    put(s2, "p2", VANILLA, 1, true)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "CB044 Lv1アタック成立")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "バトル終了2成立")
    assert(s2.players.p2.field.spirits.length === 1, "Lv1では戻らない")
}

console.log("=== 12. CB10-045 仮面ライダーバルキリー ラッシングチーター ===")
{
    // e1: 召喚時 自身+1、他の仮面+1（成立・非仮面のみ不成立）
    const s1 = game("cb045-e1-hit")
    const ally = put(s1, "p1", CB042, 1)
    s1.players.p1.hand = [CB045]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "CB045召喚成立")
    const me = s1.players.p1.field.spirits.find((sp) => sp.cardId === CB045)!
    assert(me.cores === 2 && ally.cores === 2, "自身と仮面1体にブースト")

    const s2 = game("cb045-e1-no")
    const nonKamen = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [CB045]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "CB045召喚2成立")
    assert(nonKamen.cores === 1, "非仮面にはブーストしない")
}
{
    // e2: 常時 自分の仮面スピリットすべてのコアは相手の効果で1個より少なくならない（成立・非仮面不成立）
    const s1 = game("cb045-e2-hit")
    s1.turnPlayer = "p2"
    s1.phase = "main"
    put(s1, "p1", CB045, 2)
    const kamen = put(s1, "p1", CB042, 2)
    s1.players.p2.hand = [CB037] // 召喚時 1体から3個除去
    assert(handleAction(s1, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手CB037召喚成立")
    assert(kamen.cores >= 1 && s1.players.p1.field.spirits.length === 2, "仮面は1個より少なくならず消滅しない")

    const s2 = game("cb045-e2-non-kamen")
    s2.turnPlayer = "p2"
    s2.phase = "main"
    put(s2, "p1", CB045, 1)
    put(s2, "p1", NOVA, 2) // 非仮面（高BPなので自動選択される）
    s2.players.p2.hand = [CB037]
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手CB037召喚2成立")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === NOVA), "非仮面は保護されず消滅")
}

console.log("=== 13. CB10-046 仮面ライダーゼロワン バイティングシャーク ===")
{
    // e1: チェンジ 疲労相手1体を手札戻し＋入れ替え（成立・回復状態のみ不成立）
    const s1 = game("cb046-e1-hit")
    const host = put(s1, "p1", CB042, 1)
    put(s1, "p2", VANILLA, 1, true)
    s1.players.p1.hand = [CB046]
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック成立")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "相手パス成立")
    assert(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-046-e1" }) === null, "CB046チェンジ成立")
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.hand.includes(VANILLA), "疲労相手を手札に戻した")

    const s2 = game("cb046-e1-no")
    const host2 = put(s2, "p1", CB042, 1)
    put(s2, "p2", VANILLA, 1, false)
    s2.players.p1.hand = [CB046]
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "アタック2成立")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス2成立")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-046-e1" }) === null, "CB046チェンジ2成立")
    assert(s2.players.p2.field.spirits.length === 1, "回復状態は手札に戻らない")
}
{
    // e2: Lv2アタック時 相手のバースト発動不可（成立・Lv1不成立）
    const s1 = game("cb046-e2-hit")
    const me = put(s1, "p1", CB046, 3) // Lv2
    placeBurst(s1, "p2", CB034)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB046 Lv2アタック成立")
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフ減少成立")
    assert(s1.players.p2.burst !== null && !s1.players.p2.field.spirits.some((sp) => sp.cardId === CB034), "Lv2アタック中はバースト発動不可")

    const s2 = game("cb046-e2-lv1")
    const me2 = put(s2, "p1", CB046, 1) // Lv1
    placeBurst(s2, "p2", CB034)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "CB046 Lv1アタック成立")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフ減少2成立")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === CB034), "Lv1ではバーストが発動する")
}

console.log("=== 14. CB10-047 仮面ライダーバルキリー ライトニングホーネット ===")
{
    // e1: チェンジ コスト合計10まで相手スピリット/アルティメットを好きなだけ疲労＋入れ替え
    const s = game("cb047-e1")
    const host = put(s, "p1", CB042, 1)
    const oppU = put(s, "p2", ULT, 1) // コスト4
    const oppS = put(s, "p2", VANILLA, 1) // コスト1
    const oppBig = put(s, "p2", COST10, 1) // コスト10（合計超え確認用）
    s.players.p1.hand = [CB047]
    toAttackStep(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス成立")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-047-e1" }) === null, "CB047チェンジ成立")
    const restedCostSum = [oppU, oppS, oppBig].filter((sp) => sp.isRested).reduce((sum, sp) => sum + getCard(sp.cardId).cost, 0)
    assert(restedCostSum > 0 && restedCostSum <= 10, `コスト合計10まで疲労（合計 ${restedCostSum}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB047), "CB047と入れ替え成立")
}
{
    // e2: Lv2・Lv3 お互いのアタックステップフラッシュ 疲労相手1体を手札戻しで回復（成立・回復状態のみ不成立）
    const s1 = game("cb047-e2-hit")
    const me = put(s1, "p1", CB047, 3) // Lv2
    put(s1, "p2", VANILLA, 1, true)
    toAttackStep(s1, "p1")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB047アタック成立")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "相手パス成立")
    const err1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB10-047-e2" })
    assert(err1 === null, `CB047-e2起動成立: ${err1}`)
    assert(!me.isRested && s1.players.p2.field.spirits.length === 0, "疲労相手を手札に戻して回復")

    const s2 = game("cb047-e2-no")
    const me2 = put(s2, "p1", CB047, 3)
    put(s2, "p2", VANILLA, 1, false)
    toAttackStep(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "CB047アタック2成立")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス2成立")
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "CB10-047-e2" })
    assert(err2 !== null, "疲労相手がいないので起動不可")
}

console.log("すべてのチェックに合格しました 🎉（part2234）")
